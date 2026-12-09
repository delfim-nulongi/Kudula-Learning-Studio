/**
 * Kudula Smart Library Document Service
 * Handles real PDF, TXT, Excel & PowerPoint validation, safe server-side file
 * storage in Supabase Storage private `documents` bucket (with automatic local
 * fallback when Supabase Storage env vars are not configured), text extraction
 * via unpdf / multimodal OCR, reprocessing, download, and deletion.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { extractText, getDocumentProxy } from 'unpdf';
import type {
  DocumentFormat,
  DocumentPipelineStage,
  LibraryDocument,
} from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { foundationStore, type StoredDocument } from '../repositories/store.ts';
import { aiOrchestrator } from './ai/modelRegistry.ts';
import {
  indexDocumentChunksAndEmbeddings,
  parseOcrPageMarkers,
  type DocumentPageText,
} from './documentChunkingService.ts';
import { structuredLogger } from './logger.ts';
import {
  assertDocumentPageQuota,
  assertDocumentUploadQuota,
  recordBillingUsageEvent,
} from './monetizationService.ts';
import {
  deleteStorageObject,
  getStorageObject,
  putStorageObject,
} from './storageService.ts';
import {
  deleteDocumentFromSupabaseOrPostgres,
  fetchDocumentByIdForOwnerFromSupabaseOrPostgres,
  fetchDocumentsByOwnerFromSupabaseOrPostgres,
  upsertDocumentToSupabaseOrPostgres,
} from './supabaseDocumentPersistence.ts';

export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_INLINE_OCR_BYTES = 18 * 1024 * 1024; // Fallback cap if a malformed PDF cannot be split
const MAX_OCR_BATCH_BYTES = 10 * 1024 * 1024; // Per-batch sub-PDF cap for fast, reliable Gemini OCR
const OCR_FAST_START_PAGES = 18; // Pages extracted synchronously (3x6 pages) for fast ~15-20s readiness well under proxy timeouts
const OCR_FAST_BATCH_SIZE = 6; // Pages per synchronous fast-start batch
const OCR_BG_BATCH_SIZE = 8; // Pages per background continuation batch (high throughput & zero timeouts)
const OCR_FAST_CONCURRENCY = 3; // Concurrent fast-start Gemini OCR batches
const OCR_BG_CONCURRENCY = 2; // Gentle concurrency for background full-book completion
const MAX_STORED_TEXT_CHARS = 350_000; // Bounds extracted text for fast API responses on large books

// Tracks active background OCR enrichment jobs so delete/reprocess can cancel cleanly
const activeBackgroundOcrJobs = new Map<string, { cancelled: boolean }>();

function cancelBackgroundOcrJob(docId: string): void {
  const existing = activeBackgroundOcrJobs.get(docId);
  if (existing) {
    existing.cancelled = true;
    activeBackgroundOcrJobs.delete(docId);
  }
}

/**
 * Builds a tenant-scoped object key for the private `documents` bucket (e.g. `usr_abc/doc_123.pdf`)
 * along with its legacy flat filename fallback for pre-migration records.
 */
function buildDocumentStorageKeys(
  ownerId: string,
  storageFilename: string,
): { objectKey: string; legacyFallbackKeys: string[] } {
  const safeBase = path.basename(storageFilename);
  const safeOwner = ownerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'owner';
  return {
    objectKey: `${safeOwner}/${safeBase}`,
    legacyFallbackKeys: [safeBase],
  };
}

function toPublicDocument(doc: StoredDocument): LibraryDocument {
  // Strip internal server storage fields before returning over API
  const { storageFilename: _hidden, pageTexts: _pageTexts, ...publicDoc } = doc;
  return publicDoc;
}

/**
 * Multer/busboy decodes multipart filenames as latin1 by default, turning UTF-8
 * Portuguese accents (ç, ã, é, í, õ, ó) into mojibake ("ApresentaÃ§Ã£o").
 * Safely recovers UTF-8 without corrupting already-valid Unicode names.
 */
export function normalizeUploadedFilename(rawFilename: string): string {
  const base = path.basename(rawFilename || 'documento').trim();
  if (!base) return 'documento';

  const looksLikeLatin1Mojibake = /Ã[\x80-\xBF]|Â[\x80-\xBF]/.test(base);
  if (looksLikeLatin1Mojibake) {
    try {
      const recovered = Buffer.from(base, 'latin1').toString('utf8');
      if (recovered && !recovered.includes('\uFFFD')) {
        return recovered.normalize('NFC');
      }
    } catch {
      // Keep original if conversion fails
    }
  }
  return base.normalize('NFC');
}

function sanitizeDisplayTitle(filename: string): string {
  const base = normalizeUploadedFilename(filename).replace(
    /\.(pdf|txt|md|xlsx|xlsm|xls|csv|pptx)$/i,
    '',
  );
  const cleaned = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 120) || 'Documento sem título';
}

function sanitizeDownloadFilename(originalFilename: string, format: DocumentFormat): string {
  const normalized = normalizeUploadedFilename(originalFilename);
  const base = normalized
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 100);
  if (!base) return `documento.${format}`;
  if (base.toLowerCase().endsWith(`.${format}`)) return base;
  return `${base}.${format}`;
}

function resolveMimeTypeForFormat(format: DocumentFormat): string {
  switch (format) {
    case 'pdf':
      return 'application/pdf';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case 'txt':
    default:
      return 'text/plain; charset=utf-8';
  }
}

function hasZipSignature(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)
  );
}

function hasOle2Signature(buffer: Buffer): boolean {
  return (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  );
}

function findPdfHeaderOffset(buffer: Buffer): number {
  const scanLen = Math.min(buffer.length, 1024);
  if (scanLen < 5) return -1;
  return buffer.subarray(0, scanLen).indexOf('%PDF-');
}

function normalizePdfBufferHeader(buffer: Buffer): Buffer {
  const offset = findPdfHeaderOffset(buffer);
  if (offset > 0) {
    return buffer.subarray(offset);
  }
  return buffer;
}

function detectDocumentFormat(originalFilename: string, mimeType: string, buffer: Buffer): DocumentFormat {
  const ext = path.extname(originalFilename).toLowerCase();
  const hasPdfMagic = findPdfHeaderOffset(buffer) >= 0;

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    if (!hasPdfMagic) {
      throw new ApiProblemError({
        status: 415,
        code: 'INVALID_PDF_HEADER',
        title: 'Ficheiro PDF inválido',
        detail:
          'O ficheiro indicado tem extensão PDF mas não apresenta um cabeçalho PDF válido (%PDF-). Verifique o ficheiro e tente novamente.',
      });
    }
    return 'pdf';
  }

  if (
    ext === '.xlsx' ||
    ext === '.xlsm' ||
    ext === '.xls' ||
    ext === '.csv' ||
    ext === '.tsv' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mimeType === 'application/vnd.ms-excel.sheet.macroenabled.12' ||
    mimeType === 'application/vnd.ms-excel' ||
    mimeType === 'text/csv' ||
    mimeType === 'text/tab-separated-values'
  ) {
    if ((ext === '.xlsx' || ext === '.xlsm') && !hasZipSignature(buffer)) {
      if (hasOle2Signature(buffer)) {
        throw new ApiProblemError({
          status: 415,
          code: 'ENCRYPTED_EXCEL_FILE',
          title: 'Ficheiro Excel protegido por palavra-passe',
          detail:
            'Este ficheiro Excel parece estar encriptado/protegido por palavra-passe. Remova a protecção no Excel e volte a importar.',
        });
      }
      throw new ApiProblemError({
        status: 415,
        code: 'INVALID_EXCEL_FILE',
        title: 'Ficheiro Excel (.xlsx) inválido',
        detail:
          'O ficheiro .xlsx não apresenta uma estrutura OpenXML válida. Exporte novamente no Excel ou LibreOffice e tente de novo.',
      });
    }
    if (ext === '.xls' && !hasOle2Signature(buffer) && !hasZipSignature(buffer)) {
      // Allow text-based TSV/HTML-saved .xls exports if non-binary, otherwise reject
      const sampleLen = Math.min(buffer.length, 4096);
      let hasNul = false;
      for (let i = 0; i < sampleLen; i++) {
        if (buffer[i] === 0) {
          hasNul = true;
          break;
        }
      }
      if (hasNul) {
        throw new ApiProblemError({
          status: 415,
          code: 'INVALID_EXCEL_FILE',
          title: 'Ficheiro Excel (.xls) corrompido',
          detail: 'Não foi possível validar o cabeçalho binário do ficheiro Excel (.xls).',
        });
      }
    }
    return 'xlsx';
  }

  if (
    ext === '.pptx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    if (!hasZipSignature(buffer)) {
      throw new ApiProblemError({
        status: 415,
        code: 'INVALID_PPTX_FILE',
        title: 'Ficheiro PowerPoint (.pptx) inválido',
        detail:
          'O ficheiro .pptx não apresenta um pacote OpenXML válido. Certifique-se de que está gravado no formato moderno .pptx (não .ppt antigo).',
      });
    }
    return 'pptx';
  }

  if (ext === '.txt' || ext === '.md' || mimeType === 'text/plain' || mimeType === 'text/markdown') {
    // Reject binary files disguised as .txt (check for NUL bytes)
    const sampleLen = Math.min(buffer.length, 8192);
    for (let i = 0; i < sampleLen; i++) {
      if (buffer[i] === 0) {
        throw new ApiProblemError({
          status: 415,
          code: 'INVALID_TEXT_FILE',
          title: 'Ficheiro de texto inválido',
          detail: 'O ficheiro contém dados binários e não pode ser processado como texto (.txt).',
        });
      }
    }
    return 'txt';
  }

  throw new ApiProblemError({
    status: 415,
    code: 'UNSUPPORTED_MEDIA_TYPE',
    title: 'Formato não suportado',
    detail:
      'A Smart Library suporta ficheiros PDF (.pdf), Texto (.txt/.md), Excel (.xlsx/.xls/.csv) e PowerPoint (.pptx) até 25 MB.',
  });
}

function fallbackExtractMinimalPdfText(buffer: Buffer): { text: string; pageCount: number } {
  const raw = buffer.toString('latin1');
  const pageMatches = raw.match(/\/Type\s*\/Page\b/g);
  const pageCount = Math.max(1, pageMatches ? pageMatches.length : 1);

  const chunks: string[] = [];
  const tjRegex = /\(([^()]*)\)\s*Tj/g;
  let match: RegExpExecArray | null = tjRegex.exec(raw);
  while (match !== null) {
    const cleaned = match[1]
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\')
      .trim();
    if (cleaned) chunks.push(cleaned);
    match = tjRegex.exec(raw);
  }

  return {
    text: chunks.join('\n').trim(),
    pageCount,
  };
}

interface PageRange {
  startPage: number; // 1-indexed inclusive
  endPage: number; // 1-indexed inclusive
}

interface PendingBackgroundPdfOcr {
  totalPages: number;
  originalFilename: string;
  completedRanges: Array<{ range: PageRange; text: string }>;
  remainingRanges: PageRange[];
  localTextFallbackByPage?: Map<number, string>;
}

interface ExtractedDocumentContent {
  text: string;
  pageCount: number | null;
  pageTexts?: DocumentPageText[];
  usedMultimodalOcr?: boolean;
  ocrExtractedPages?: number;
  pendingBackgroundOcr?: PendingBackgroundPdfOcr;
}

function estimatePdfPageCount(buffer: Buffer): number {
  const raw = buffer.toString('latin1');
  const pageMatches = raw.match(/\/Type\s*\/Page\b/g);
  return Math.max(1, pageMatches ? pageMatches.length : 1);
}

function buildPageRanges(startPage: number, endPage: number, batchSize: number): PageRange[] {
  const ranges: PageRange[] = [];
  for (let p = startPage; p <= endPage; p += batchSize) {
    ranges.push({
      startPage: p,
      endPage: Math.min(endPage, p + batchSize - 1),
    });
  }
  return ranges;
}

async function buildSubPdfBuffer(srcDoc: PDFDocument, range: PageRange): Promise<Buffer> {
  const subDoc = await PDFDocument.create();
  const indices: number[] = [];
  for (let p = range.startPage; p <= range.endPage; p++) {
    indices.push(p - 1);
  }
  const copiedPages = await subDoc.copyPages(srcDoc, indices);
  for (const page of copiedPages) {
    subDoc.addPage(page);
  }
  const bytes = await subDoc.save({ useObjectStreams: true });
  return Buffer.from(bytes);
}

/**
 * Extracts text for a single page range via pdf-lib sub-PDF + Gemini multimodal OCR.
 * Automatically subdivides the range if the sub-PDF exceeds MAX_OCR_BATCH_BYTES (e.g. high-DPI scans).
 */
async function extractPdfRangeWithOcr(params: {
  srcDoc: PDFDocument;
  range: PageRange;
  totalPages: number;
  originalFilename: string;
  timeoutMs?: number;
}): Promise<string> {
  const { srcDoc, range, totalPages, originalFilename, timeoutMs = 55_000 } = params;
  const subBuffer = await buildSubPdfBuffer(srcDoc, range);

  if (subBuffer.length > MAX_OCR_BATCH_BYTES && range.endPage > range.startPage) {
    const mid = Math.floor((range.startPage + range.endPage) / 2);
    const leftText = await extractPdfRangeWithOcr({
      srcDoc,
      range: { startPage: range.startPage, endPage: mid },
      totalPages,
      originalFilename,
      timeoutMs,
    });
    const rightText = await extractPdfRangeWithOcr({
      srcDoc,
      range: { startPage: mid + 1, endPage: range.endPage },
      totalPages,
      originalFilename,
      timeoutMs,
    });
    return [leftText, rightText].filter(Boolean).join('\n\n').trim();
  }

  const res = await aiOrchestrator.extractPdfTextMultimodal({
    pdfBuffer: subBuffer,
    filename: originalFilename,
    pageStart: range.startPage,
    pageEnd: range.endPage,
    totalPages,
    maxOutputTokens: 8192,
    timeoutMs,
  });

  return res.text.trim();
}

function assembleOrderedOcrText(
  completedRanges: Array<{ range: PageRange; text: string }>,
  headerPrefix?: string,
): string {
  const sorted = [...completedRanges].sort((a, b) => a.range.startPage - b.range.startPage);
  const parts: string[] = [];
  if (headerPrefix && headerPrefix.trim()) {
    parts.push(headerPrefix.trim());
  }
  for (const item of sorted) {
    const cleaned = item.text.trim();
    if (cleaned) parts.push(cleaned);
  }
  return parts.join('\n\n').trim();
}

function assembleOrderedOcrPages(
  completedRanges: Array<{ range: PageRange; text: string }>,
): DocumentPageText[] {
  const sorted = [...completedRanges].sort((a, b) => a.range.startPage - b.range.startPage);
  const byPage = new Map<number, string[]>();
  for (const item of sorted) {
    const parsed = parseOcrPageMarkers(item.text, item.range.startPage);
    for (const page of parsed) {
      const safePageNum = Math.max(1, page.pageNumber);
      const bucket = byPage.get(safePageNum) ?? [];
      bucket.push(page.text);
      byPage.set(safePageNum, bucket);
    }
  }
  return Array.from(byPage.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([pageNumber, parts]) => ({
      pageNumber,
      text: parts.join('\n\n').trim(),
    }))
    .filter((p) => p.text.length > 0);
}

function countPagesInRanges(ranges: Array<{ range: PageRange }>): number {
  return ranges.reduce((sum, item) => sum + (item.range.endPage - item.range.startPage + 1), 0);
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIdx = 0;

  const runner = async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) return;
      results[idx] = await worker(items[idx], idx);
    }
  };

  const count = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: count }, () => runner()));
  return results;
}

/**
 * Fault-tolerant per-page PDF text extraction using unpdf/pdfjs.
 * Prevents a single malformed page or font object from failing an entire 300-page document.
 */
async function extractPdfLocalTextResilient(buffer: Buffer): Promise<{
  pageTexts: string[];
  totalPages: number;
  pagesWithText: number;
  totalChars: number;
  error?: string;
}> {
  let pdfProxy: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdfProxy = await getDocumentProxy(new Uint8Array(buffer));
    const totalPages = Math.max(1, pdfProxy.numPages || 1);
    const pageTexts: string[] = [];
    let pagesWithText = 0;
    let totalChars = 0;

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      try {
        const page = await pdfProxy.getPage(pageNum);
        const content = await page.getTextContent();
        let pageBuf = '';
        for (const rawItem of content.items as Array<{ str?: string; hasEOL?: boolean }>) {
          const piece = typeof rawItem?.str === 'string' ? rawItem.str : '';
          if (piece) {
            pageBuf += piece;
            pageBuf += rawItem.hasEOL ? '\n' : ' ';
          } else if (rawItem?.hasEOL) {
            pageBuf += '\n';
          }
        }
        const cleanedPage = pageBuf
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .replace(/[ \t]{2,}/g, ' ')
          .trim();
        pageTexts.push(cleanedPage);
        if (cleanedPage.length >= 25) {
          pagesWithText += 1;
        }
        totalChars += cleanedPage.length;
      } catch {
        pageTexts.push('');
      }
    }

    return { pageTexts, totalPages, pagesWithText, totalChars };
  } catch (proxyErr) {
    // Fallback to high-level unpdf extractText if direct proxy failed
    try {
      const result = await extractText(new Uint8Array(buffer), { mergePages: false });
      const rawPages = Array.isArray(result.text) ? result.text : [String(result.text ?? '')];
      const pageTexts = rawPages.map((p) => p.replace(/\s+\n/g, '\n').trim());
      const totalPages = Math.max(1, result.totalPages || pageTexts.length || 1);
      const pagesWithText = pageTexts.filter((p) => p.length >= 25).length;
      const totalChars = pageTexts.reduce((acc, p) => acc + p.length, 0);
      return { pageTexts, totalPages, pagesWithText, totalChars };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : proxyErr instanceof Error
            ? proxyErr.message
            : 'Estrutura PDF ilegível ou encriptada.';
      return { pageTexts: [], totalPages: 0, pagesWithText: 0, totalChars: 0, error: msg };
    }
  } finally {
    const destroyFn = (pdfProxy as { destroy?: () => Promise<void> } | null)?.destroy;
    if (typeof destroyFn === 'function') {
      try {
        await destroyFn.call(pdfProxy);
      } catch {
        // Non-fatal cleanup
      }
    }
  }
}

async function tryMultimodalPdfFallback(
  buffer: Buffer,
  originalFilename: string,
  knownPageCount: number | null,
): Promise<ExtractedDocumentContent | null> {
  if (!aiOrchestrator.isPrimaryConfigured()) {
    return null;
  }

  // Prefer splitting via pdf-lib so multi-page scanned books (e.g. 298-page JBIG2 Google Books PDFs)
  // are processed in small, fast, reliable sub-PDF batches instead of timing out in one giant request.
  let srcDoc: PDFDocument | null = null;
  try {
    srcDoc = await PDFDocument.load(buffer, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
  } catch (loadErr) {
    console.warn(
      '[Kudula PDF OCR] pdf-lib could not parse PDF for batching, falling back to single-shot:',
      loadErr instanceof Error ? loadErr.message : loadErr,
    );
  }

  if (srcDoc) {
    const totalPages = Math.max(1, srcDoc.getPageCount());
    const fastEndPage = Math.min(totalPages, OCR_FAST_START_PAGES);
    const fastRanges = buildPageRanges(1, fastEndPage, OCR_FAST_BATCH_SIZE);
    const remainingRanges =
      totalPages > fastEndPage
        ? buildPageRanges(fastEndPage + 1, totalPages, OCR_BG_BATCH_SIZE)
        : [];

    const completedRanges: Array<{ range: PageRange; text: string }> = [];
    const failedFastRanges: PageRange[] = [];
    let firstError: unknown = null;

    await runWithConcurrency(fastRanges, OCR_FAST_CONCURRENCY, async (range) => {
      try {
        const text = await extractPdfRangeWithOcr({
          srcDoc: srcDoc!,
          range,
          totalPages,
          originalFilename,
          timeoutMs: 50_000,
        });
        if (text) {
          completedRanges.push({ range, text });
        }
      } catch (err) {
        if (!firstError) firstError = err;
        failedFastRanges.push(range);
        console.warn(
          `[Kudula PDF OCR] Fast batch ${range.startPage}-${range.endPage}/${totalPages} failed:`,
          err instanceof Error ? err.message.slice(0, 200) : err,
        );
      }
    });

    // If all initial fast batches failed, retry the first 6 pages once before giving up
    if (completedRanges.length === 0) {
      const microRange: PageRange = { startPage: 1, endPage: Math.min(totalPages, 6) };
      try {
        const microText = await extractPdfRangeWithOcr({
          srcDoc,
          range: microRange,
          totalPages,
          originalFilename,
          timeoutMs: 55_000,
        });
        if (microText) {
          completedRanges.push({ range: microRange, text: microText });
          // Rebuild remaining ranges cleanly from page 7 onward
          const retryRemaining =
            totalPages > microRange.endPage
              ? buildPageRanges(microRange.endPage + 1, totalPages, OCR_BG_BATCH_SIZE)
              : [];
          const assembled = assembleOrderedOcrText(completedRanges);
          const pageTexts = assembleOrderedOcrPages(completedRanges);
          return {
            text: assembled,
            pageCount: totalPages,
            pageTexts,
            usedMultimodalOcr: true,
            ocrExtractedPages: countPagesInRanges(completedRanges),
            pendingBackgroundOcr:
              retryRemaining.length > 0
                ? {
                    totalPages,
                    originalFilename,
                    completedRanges,
                    remainingRanges: retryRemaining,
                  }
                : undefined,
          };
        }
      } catch (microErr) {
        throw firstError ?? microErr;
      }

      if (firstError) throw firstError;
      return null;
    }

    // Queue any failed fast ranges ahead of remaining ranges for background retry
    const allRemaining = [...failedFastRanges, ...remainingRanges].sort(
      (a, b) => a.startPage - b.startPage,
    );

    const assembled = assembleOrderedOcrText(completedRanges);
    const pageTexts = assembleOrderedOcrPages(completedRanges);
    return {
      text: assembled,
      pageCount: totalPages,
      pageTexts,
      usedMultimodalOcr: true,
      ocrExtractedPages: countPagesInRanges(completedRanges),
      pendingBackgroundOcr:
        allRemaining.length > 0
          ? {
              totalPages,
              originalFilename,
              completedRanges,
              remainingRanges: allRemaining,
            }
          : undefined,
    };
  }

  // Last-resort single-shot path only when pdf-lib failed to open a malformed PDF
  if (buffer.length > MAX_INLINE_OCR_BYTES) {
    throw new Error(
      'Este PDF não pôde ser segmentado por páginas e excede 18 MB para leitura multimodal directa. Comprima ou reexporte o PDF e tente novamente.',
    );
  }

  const detectedPages = knownPageCount ?? estimatePdfPageCount(buffer);
  const ocrResult = await aiOrchestrator.extractPdfTextMultimodal({
    pdfBuffer: buffer,
    filename: originalFilename,
    totalPages: detectedPages,
    maxOutputTokens: 8192,
    timeoutMs: 70_000,
  });

  const cleaned = ocrResult.text.trim();
  if (!cleaned) {
    return null;
  }

  return {
    text: cleaned,
    pageCount: detectedPages,
    pageTexts: parseOcrPageMarkers(cleaned, 1),
    usedMultimodalOcr: true,
    ocrExtractedPages: detectedPages,
  };
}

function scheduleBackgroundPdfOcr(
  docId: string,
  ownerId: string,
  storageFilename: string,
  pending: PendingBackgroundPdfOcr,
): void {
  cancelBackgroundOcrJob(docId);
  const jobToken = { cancelled: false };
  activeBackgroundOcrJobs.set(docId, jobToken);

  void (async () => {
    try {
      const keys = buildDocumentStorageKeys(ownerId, storageFilename);
      const storedBuffer = await getStorageObject({
        bucket: 'documents',
        objectKey: keys.objectKey,
        legacyFallbackKeys: keys.legacyFallbackKeys,
      });
      if (!storedBuffer) return;
      const rawBuffer = normalizePdfBufferHeader(storedBuffer);
      const srcDoc = await PDFDocument.load(rawBuffer, {
        ignoreEncryption: true,
        updateMetadata: false,
      });

      const allCompleted = [...pending.completedRanges];
      let currentCharEstimate = assembleOrderedOcrText(allCompleted).length;

      const persistProgress = async (isFinal: boolean) => {
        if (jobToken.cancelled) return;
        const latest = foundationStore.documentRepo.findById(docId);
        if (!latest || latest.ownerId !== ownerId) {
          jobToken.cancelled = true;
          return;
        }
        const merged = cleanExtractedText(assembleOrderedOcrText(allCompleted));
        if (!merged) return;

        const pageTexts = assembleOrderedOcrPages(allCompleted);
        const stats = computeStats(merged);
        const extractedPages = Math.min(pending.totalPages, countPagesInRanges(allCompleted));
        const detail = isFinal
          ? `OCR multimodal · ${extractedPages} de ${pending.totalPages} páginas indexadas`
          : `OCR multimodal progressivo · ${extractedPages}/${pending.totalPages} páginas indexadas (a completar em segundo plano)`;

        const updated: StoredDocument = {
          ...latest,
          wordCount: stats.wordCount,
          charCount: stats.charCount,
          excerpt: stats.excerpt,
          extractedText: merged,
          pageTexts,
          pipeline: buildPipelineStages({
            state: 'ready',
            sha256Prefix: latest.sha256Prefix,
            format: latest.format,
            pageCount: pending.totalPages,
            wordCount: stats.wordCount,
            usedMultimodalOcr: true,
            ocrDetailOverride: detail,
          }),
          updatedAt: new Date().toISOString(),
        };
        await upsertDocumentToSupabaseOrPostgres(updated);
        foundationStore.cacheDocument(updated);

        if (isFinal) {
          try {
            const idxStats = await indexDocumentChunksAndEmbeddings(updated, pageTexts);
            const finalUpdated: StoredDocument = {
              ...updated,
              pipeline: buildPipelineStages({
                state: 'ready',
                sha256Prefix: latest.sha256Prefix,
                format: latest.format,
                pageCount: pending.totalPages,
                wordCount: stats.wordCount,
                usedMultimodalOcr: true,
                ocrDetailOverride: detail,
                chunkCount: idxStats.chunkCount,
                embeddedCount: idxStats.embeddedCount,
              }),
              updatedAt: new Date().toISOString(),
            };
            await upsertDocumentToSupabaseOrPostgres(finalUpdated);
            foundationStore.cacheDocument(finalUpdated);
          } catch {
            // Non-fatal in background OCR continuation; primary document is already persisted
          }
        }
      };

      // Process remaining batches in small waves so the event loop stays responsive and store updates every wave
      const remaining = [...pending.remainingRanges];
      for (let i = 0; i < remaining.length; i += OCR_BG_CONCURRENCY) {
        if (jobToken.cancelled) return;
        if (currentCharEstimate >= MAX_STORED_TEXT_CHARS) {
          break;
        }

        const wave = remaining.slice(i, i + OCR_BG_CONCURRENCY);
        await Promise.all(
          wave.map(async (range) => {
            if (jobToken.cancelled) return;
            try {
              const text = await extractPdfRangeWithOcr({
                srcDoc,
                range,
                totalPages: pending.totalPages,
                originalFilename: pending.originalFilename,
                timeoutMs: 65_000,
              });
              if (text && !jobToken.cancelled) {
                allCompleted.push({ range, text });
                currentCharEstimate += text.length + 2;
              }
            } catch (err) {
              console.warn(
                `[Kudula PDF OCR BG] doc=${docId} pages ${range.startPage}-${range.endPage} skipped:`,
                err instanceof Error ? err.message.slice(0, 180) : err,
              );
            }
          }),
        );

        await persistProgress(false);
      }

      await persistProgress(true);
      console.info(
        `[Kudula PDF OCR BG] doc=${docId} finished progressive indexing (${countPagesInRanges(allCompleted)}/${pending.totalPages} pages, ~${currentCharEstimate} chars).`,
      );
    } catch (err) {
      console.warn(
        `[Kudula PDF OCR BG] doc=${docId} background loop exited early:`,
        err instanceof Error ? err.message.slice(0, 200) : err,
      );
    } finally {
      if (activeBackgroundOcrJobs.get(docId) === jobToken) {
        activeBackgroundOcrJobs.delete(docId);
      }
    }
  })();
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = Number(dec);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    });
}

function cleanExtractedText(raw: string): string {
  // Strip control characters except newlines and tabs; bound huge textbooks cleanly
  const sanitized = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
  if (sanitized.length <= MAX_STORED_TEXT_CHARS) return sanitized;
  return `${sanitized.slice(0, MAX_STORED_TEXT_CHARS).trimEnd()}\n\n[Nota Kudula: documento extenso indexado até ${MAX_STORED_TEXT_CHARS.toLocaleString('pt-PT')} caracteres para máxima fluidez; o ficheiro original completo permanece guardado na sua biblioteca.]`;
}

function extractParagraphsFromPptxXml(xml: string): string[] {
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<(?:a|c):p\b[\s\S]*?<\/(?:a|c):p>/g) ?? [];
  for (const pXml of pMatches) {
    const runs: string[] = [];
    const tRegex = /<(?:a|c):t\b[^>]*>([\s\S]*?)<\/(?:a|c):t>/g;
    let tMatch: RegExpExecArray | null = tRegex.exec(pXml);
    while (tMatch !== null) {
      const piece = decodeXmlEntities(tMatch[1]);
      if (piece) runs.push(piece);
      tMatch = tRegex.exec(pXml);
    }
    const line = runs.join('').replace(/\s+/g, ' ').trim();
    if (line) paragraphs.push(line);
  }
  // Also capture standalone chart string cache labels (<c:v>) if no <a:p> paragraphs matched
  if (paragraphs.length === 0 && xml.includes('<c:v>')) {
    const vRegex = /<c:v>([^<]+)<\/c:v>/g;
    let vMatch: RegExpExecArray | null = vRegex.exec(xml);
    while (vMatch !== null) {
      const val = decodeXmlEntities(vMatch[1]).replace(/\s+/g, ' ').trim();
      if (val && !/^-?\d+(\.\d+)?$/.test(val)) {
        paragraphs.push(val);
      }
      vMatch = vRegex.exec(xml);
    }
  }
  return paragraphs;
}

function parseDelimitedRows(text: string, delimiter: string, maxRows: number): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.replace(/\s+/g, ' ').trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field.replace(/\s+/g, ' ').trim());
      field = '';
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
        if (rows.length >= maxRows) break;
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (rows.length < maxRows && (field.length > 0 || row.length > 0)) {
    row.push(field.replace(/\s+/g, ' ').trim());
    if (row.some((c) => c.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function decodeBasicXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    const code = letters.charCodeAt(i) - 64;
    if (code < 1 || code > 26) break;
    idx = idx * 26 + code;
  }
  return Math.max(0, idx - 1);
}

function parseSharedStringsXml(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
  let siMatch: RegExpExecArray | null = siRegex.exec(xml);
  while (siMatch !== null) {
    const inner = siMatch[1];
    const parts: string[] = [];
    tRegex.lastIndex = 0;
    let tMatch: RegExpExecArray | null = tRegex.exec(inner);
    while (tMatch !== null) {
      parts.push(decodeBasicXmlEntities(tMatch[1]));
      tMatch = tRegex.exec(inner);
    }
    strings.push(parts.join('').replace(/\s+/g, ' ').trim());
    siMatch = siRegex.exec(xml);
  }
  return strings;
}

function parseWorksheetXmlRows(
  xml: string,
  sharedStrings: string[],
  maxRows: number,
): string[][] {
  const rows: string[][] = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
  let rowMatch: RegExpExecArray | null = rowRegex.exec(xml);

  while (rowMatch !== null && rows.length < maxRows) {
    const rowXml = rowMatch[1];
    const cells: string[] = [];
    cellRegex.lastIndex = 0;
    let cellMatch: RegExpExecArray | null = cellRegex.exec(rowXml);

    while (cellMatch !== null) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const cellType = typeMatch?.[1] ?? '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tMatches = body.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) ?? [];
        value = tMatches
          .map((seg) => decodeBasicXmlEntities(seg.replace(/^<t\b[^>]*>|<\/t>$/g, '')))
          .join('');
      } else {
        const vMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawVal = vMatch ? decodeBasicXmlEntities(vMatch[1]).trim() : '';
        if (cellType === 's') {
          const sIdx = Number.parseInt(rawVal, 10);
          value = Number.isInteger(sIdx) && sIdx >= 0 && sIdx < sharedStrings.length ? sharedStrings[sIdx] : '';
        } else if (cellType === 'b') {
          value = rawVal === '1' ? 'TRUE' : 'FALSE';
        } else {
          value = rawVal;
        }
      }

      const cleanVal = value.replace(/\s+/g, ' ').trim();
      if (refMatch?.[1]) {
        const colIdx = Math.min(200, columnLettersToIndex(refMatch[1].toUpperCase()));
        while (cells.length <= colIdx) cells.push('');
        cells[colIdx] = cleanVal;
      } else if (cells.length < 200) {
        cells.push(cleanVal);
      }

      cellMatch = cellRegex.exec(rowXml);
    }

    if (cells.some((c) => c.length > 0)) {
      rows.push(cells);
    }
    rowMatch = rowRegex.exec(xml);
  }

  return rows;
}

async function extractExcelFromBuffer(
  buffer: Buffer,
  originalFilename: string,
): Promise<ExtractedDocumentContent> {
  const ext = path.extname(originalFilename).toLowerCase();
  const isDelimitedText = ext === '.csv' || ext === '.tsv';
  const MAX_ROWS_PER_SHEET = 450;
  const parsedSheets: Array<{ name: string; rows: string[][]; truncated: boolean }> = [];

  if (isDelimitedText) {
    let text = buffer.toString('utf8');
    if (text.includes('\uFFFD')) {
      text = buffer.toString('latin1');
    }
    text = text.replace(/^\uFEFF/, '');
    const delimiter =
      ext === '.tsv'
        ? '\t'
        : text.includes(';') && !text.includes(',')
          ? ';'
          : ',';
    const rows = parseDelimitedRows(text, delimiter, MAX_ROWS_PER_SHEET + 2);
    if (rows.length > 0) {
      parsedSheets.push({
        name: sanitizeDisplayTitle(originalFilename),
        rows: rows.slice(0, MAX_ROWS_PER_SHEET + 1),
        truncated: rows.length > MAX_ROWS_PER_SHEET + 1,
      });
    }
  } else {
    if (!hasZipSignature(buffer)) {
      if (hasOle2Signature(buffer)) {
        throw new Error(
          'Ficheiros Excel antigos (.xls binário) ou protegidos por palavra-passe não são suportados directamente. Exporte como .xlsx ou .csv e tente novamente.',
        );
      }
      throw new Error('O ficheiro Excel não apresenta um pacote OpenXML (.xlsx) válido.');
    }

    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(buffer);
    } catch {
      throw new Error(
        'Não foi possível abrir o ficheiro Excel (.xlsx). Verifique se não está corrompido ou protegido por palavra-passe.',
      );
    }

    const fileMap = new Map<string, JSZip.JSZipObject>();
    for (const [rawKey, entry] of Object.entries(zip.files)) {
      fileMap.set(rawKey.replace(/\\/g, '/').toLowerCase(), entry);
    }

    const sharedStringsEntry = fileMap.get('xl/sharedstrings.xml');
    const sharedStrings = sharedStringsEntry
      ? parseSharedStringsXml(await sharedStringsEntry.async('text'))
      : [];

    // Resolve sheet names & targets via xl/workbook.xml + xl/_rels/workbook.xml.rels
    const relTargetById = new Map<string, string>();
    const relsEntry = fileMap.get('xl/_rels/workbook.xml.rels');
    if (relsEntry) {
      const relsXml = await relsEntry.async('text');
      const relRegex = /<Relationship\b([^>]+)\/?>/g;
      let relMatch: RegExpExecArray | null = relRegex.exec(relsXml);
      while (relMatch !== null) {
        const attrs = relMatch[1];
        const id = attrs.match(/\bId="([^"]+)"/)?.[1];
        const target = attrs.match(/\bTarget="([^"]+)"/)?.[1];
        if (id && target) {
          const cleanTarget = target.replace(/^\/+/, '').replace(/^\.\.\//, '');
          const normalized = cleanTarget.toLowerCase().startsWith('xl/')
            ? cleanTarget.toLowerCase()
            : `xl/${cleanTarget.toLowerCase()}`;
          relTargetById.set(id, normalized);
        }
        relMatch = relRegex.exec(relsXml);
      }
    }

    const orderedSheets: Array<{ name: string; path: string }> = [];
    const workbookEntry = fileMap.get('xl/workbook.xml');
    if (workbookEntry) {
      const wbXml = await workbookEntry.async('text');
      const sheetRegex = /<sheet\b([^>]+)\/?>/g;
      let sheetMatch: RegExpExecArray | null = sheetRegex.exec(wbXml);
      let fallbackIndex = 1;
      while (sheetMatch !== null && orderedSheets.length < 30) {
        const attrs = sheetMatch[1];
        const name = decodeBasicXmlEntities(
          attrs.match(/\bname="([^"]+)"/)?.[1] ?? `Folha ${fallbackIndex}`,
        );
        const rId = attrs.match(/\br:id="([^"]+)"/)?.[1];
        const targetPath =
          (rId ? relTargetById.get(rId) : undefined) ?? `xl/worksheets/sheet${fallbackIndex}.xml`;
        orderedSheets.push({ name, path: targetPath });
        fallbackIndex += 1;
        sheetMatch = sheetRegex.exec(wbXml);
      }
    }

    if (orderedSheets.length === 0) {
      const fallbackKeys = Array.from(fileMap.keys())
        .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
        .sort((a, b) => {
          const numA = Number(a.match(/sheet(\d+)\.xml$/)?.[1] ?? 0);
          const numB = Number(b.match(/sheet(\d+)\.xml$/)?.[1] ?? 0);
          return numA - numB;
        })
        .slice(0, 30);
      fallbackKeys.forEach((p, idx) => orderedSheets.push({ name: `Folha ${idx + 1}`, path: p }));
    }

    for (const sheetMeta of orderedSheets) {
      const entry = fileMap.get(sheetMeta.path);
      if (!entry) continue;
      const sheetXml = await entry.async('text');
      const rows = parseWorksheetXmlRows(sheetXml, sharedStrings, MAX_ROWS_PER_SHEET + 2);
      if (rows.length > 0) {
        parsedSheets.push({
          name: sheetMeta.name,
          rows: rows.slice(0, MAX_ROWS_PER_SHEET + 1),
          truncated: rows.length > MAX_ROWS_PER_SHEET + 1,
        });
      }
    }
  }

  if (parsedSheets.length === 0) {
    throw new Error('O livro Excel não contém folhas de cálculo legíveis.');
  }

  const sections: string[] = [];
  const pageTexts: DocumentPageText[] = [];

  parsedSheets.forEach((sheet, idx) => {
    const headerRow = sheet.rows[0];
    const dataRows = sheet.rows.slice(1, MAX_ROWS_PER_SHEET + 1);
    const lines: string[] = [`Folha ${idx + 1}: ${sheet.name}`];

    if (headerRow.some((h) => h.length > 0)) {
      lines.push(`Colunas: ${headerRow.filter(Boolean).join(' | ')}`);
    }

    dataRows.forEach((cells, rIdx) => {
      const pairs = cells
        .map((val, cIdx) => {
          if (!val) return '';
          const colLabel = headerRow[cIdx] ? `${headerRow[cIdx]}: ` : '';
          return `${colLabel}${val}`;
        })
        .filter(Boolean);
      if (pairs.length > 0) {
        lines.push(`Linha ${rIdx + 1}: ${pairs.join(' · ')}`);
      }
    });

    if (sheet.truncated) {
      lines.push(
        `[Nota: exibidas as primeiras ${MAX_ROWS_PER_SHEET} linhas desta folha.]`,
      );
    }

    const sheetText = lines.join('\n');
    sections.push(sheetText);
    pageTexts.push({ pageNumber: idx + 1, text: sheetText });
  });

  const combined = cleanExtractedText(sections.join('\n\n'));
  if (!combined) {
    throw new Error('O ficheiro Excel não contém células com dados legíveis.');
  }

  return {
    text: combined,
    pageCount: Math.max(1, parsedSheets.length),
    pageTexts,
  };
}

async function extractPptxFromBuffer(buffer: Buffer): Promise<ExtractedDocumentContent> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error(
      'Não foi possível abrir o pacote PowerPoint (.pptx). Verifique se o ficheiro não está corrompido ou protegido por palavra-passe.',
    );
  }

  // Build normalized lookup map (case-insensitive & forward-slash normalized)
  const fileMap = new Map<string, JSZip.JSZipObject>();
  for (const [rawKey, entry] of Object.entries(zip.files)) {
    const normalized = rawKey.replace(/\\/g, '/').toLowerCase();
    fileMap.set(normalized, entry);
  }

  const slideKeys = Array.from(fileMap.keys())
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      const numB = Number(b.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      return numA - numB;
    });

  if (slideKeys.length === 0) {
    throw new Error('A apresentação PowerPoint (.pptx) não contém diapositivos legíveis.');
  }

  const slideBlocks: string[] = [];
  const slidePageTexts: DocumentPageText[] = [];

  for (let i = 0; i < slideKeys.length; i++) {
    const slideKey = slideKeys[i];
    const slideNum = Number(slideKey.match(/slide(\d+)\.xml$/)?.[1] ?? i + 1);
    const slideEntry = fileMap.get(slideKey);
    if (!slideEntry) continue;

    const slideXml = await slideEntry.async('string');
    const paragraphs = extractParagraphsFromPptxXml(slideXml);

    // Inspect slide relationships to discover true speaker notes, SmartArt diagrams, and charts
    let notesKey = `ppt/notesslides/notesslide${slideNum}.xml`;
    const linkedExtraKeys: string[] = [];
    const relsEntry = fileMap.get(`ppt/slides/_rels/slide${slideNum}.xml.rels`);
    if (relsEntry) {
      try {
        const relsXml = await relsEntry.async('string');
        const targetRegex = /Target="([^"]+)"/gi;
        let m: RegExpExecArray | null = targetRegex.exec(relsXml);
        while (m !== null) {
          const target = m[1].replace(/\\/g, '/');
          const resolved = path.posix
            .normalize(path.posix.join('ppt/slides', target))
            .toLowerCase();
          if (resolved.includes('notesslides/notesslide') && resolved.endsWith('.xml')) {
            notesKey = resolved;
          } else if (
            (resolved.includes('diagrams/data') || resolved.includes('charts/chart')) &&
            resolved.endsWith('.xml')
          ) {
            linkedExtraKeys.push(resolved);
          }
          m = targetRegex.exec(relsXml);
        }
      } catch {
        // Non-fatal if rels XML is absent/malformed
      }
    }

    // Extract text from SmartArt diagrams & charts linked to this slide
    for (const extraKey of linkedExtraKeys) {
      const extraEntry = fileMap.get(extraKey);
      if (!extraEntry) continue;
      try {
        const extraXml = await extraEntry.async('string');
        const extraParas = extractParagraphsFromPptxXml(extraXml);
        for (const p of extraParas) {
          if (!paragraphs.includes(p)) paragraphs.push(p);
        }
      } catch {
        // Non-fatal
      }
    }

    let notesText = '';
    const notesEntry = fileMap.get(notesKey);
    if (notesEntry) {
      try {
        const notesXml = await notesEntry.async('string');
        const notesParas = extractParagraphsFromPptxXml(notesXml).filter(
          (p) => !/^\d+$/.test(p),
        );
        if (notesParas.length > 0) {
          notesText = `Notas do apresentador: ${notesParas.join(' ')}`;
        }
      } catch {
        // Non-fatal
      }
    }

    if (paragraphs.length === 0 && !notesText) continue;

    const titleLine = paragraphs[0]
      ? `Diapositivo ${slideNum}: ${paragraphs[0]}`
      : `Diapositivo ${slideNum}`;
    const bodyLines = paragraphs.slice(1);
    const assembled = [titleLine, ...bodyLines, notesText].filter(Boolean).join('\n');
    slideBlocks.push(assembled);
    slidePageTexts.push({ pageNumber: Math.max(1, slideNum), text: assembled });
  }

  const combined = cleanExtractedText(slideBlocks.join('\n\n'));
  if (!combined) {
    // Multimodal fallback for image-only PowerPoint decks (e.g. Canva / exported screenshot slides)
    if (aiOrchestrator.isPrimaryConfigured()) {
      const mediaKeys = Array.from(fileMap.keys())
        .filter((name) => /^ppt\/media\/.*\.(png|jpe?g|webp)$/i.test(name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      const slideImages: Array<{ mimeType: string; data: Buffer; label: string }> = [];
      for (const mediaKey of mediaKeys) {
        if (slideImages.length >= 24) break;
        const entry = fileMap.get(mediaKey);
        if (!entry) continue;
        try {
          const data = Buffer.from(await entry.async('uint8array'));
          // Skip tiny decorative bullets/icons under 2 KB
          if (data.length < 2048 || data.length > 5 * 1024 * 1024) continue;
          const ext = path.extname(mediaKey).toLowerCase();
          const mimeType =
            ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
          slideImages.push({
            mimeType,
            data,
            label: `Imagem ${slideImages.length + 1}`,
          });
        } catch {
          // Non-fatal
        }
      }

      if (slideImages.length > 0) {
        const ocrBlocks: string[] = [];
        const IMG_BATCH = 6;
        for (let i = 0; i < slideImages.length; i += IMG_BATCH) {
          const batch = slideImages.slice(i, i + IMG_BATCH);
          try {
            const res = await aiOrchestrator.extractImagesTextMultimodal({
              images: batch,
              filename: 'Apresentação PowerPoint (.pptx)',
              maxOutputTokens: 8192,
              timeoutMs: 50_000,
            });
            if (res.text.trim()) ocrBlocks.push(res.text.trim());
          } catch {
            // Continue extracting remaining image batches
          }
        }
        const ocrCombined = cleanExtractedText(ocrBlocks.join('\n\n'));
        if (ocrCombined) {
          return {
            text: ocrCombined,
            pageCount: Math.max(1, slideKeys.length),
            usedMultimodalOcr: true,
          };
        }
      }
    }

    throw new Error(
      'Os diapositivos do ficheiro PowerPoint não contêm texto seleccionável nem imagens legíveis.',
    );
  }

  return {
    text: combined,
    pageCount: Math.max(1, slideKeys.length),
    pageTexts: slidePageTexts,
  };
}

async function extractContentFromBuffer(
  buffer: Buffer,
  format: DocumentFormat,
  originalFilename: string,
): Promise<ExtractedDocumentContent> {
  if (format === 'txt') {
    let rawText = buffer.toString('utf8');
    if (rawText.includes('\uFFFD')) {
      rawText = buffer.toString('latin1');
    }
    const decoded = cleanExtractedText(rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'));
    if (!decoded) {
      throw new Error('O ficheiro de texto está vazio e não contém conteúdo legível.');
    }
    const approxPages = Math.max(1, Math.ceil(decoded.length / 2600));
    return { text: decoded, pageCount: approxPages };
  }

  if (format === 'xlsx') {
    return extractExcelFromBuffer(buffer, originalFilename);
  }

  if (format === 'pptx') {
    return extractPptxFromBuffer(buffer);
  }

  const normalizedPdf = normalizePdfBufferHeader(buffer);

  // 1. Primary fault-tolerant per-page text-layer PDF extraction via unpdf
  const local = await extractPdfLocalTextResilient(normalizedPdf);
  const unpdfPageCount = local.totalPages > 0 ? local.totalPages : null;
  const unpdfError = local.error ?? null;
  const realPageTexts: DocumentPageText[] = local.pageTexts
    .map((pageText, idx) => ({
      pageNumber: idx + 1,
      text: pageText.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim(),
    }))
    .filter((entry) => entry.text.length > 0);
  const extractedText = realPageTexts.map((p) => p.text).join('\n\n').trim();

  // Decide whether the PDF has a genuine text layer vs. being scanned/image-only/mostly-image
  const effectivePages = Math.max(1, unpdfPageCount ?? 1);
  const minTextThreshold = effectivePages > 2 ? 40 : 10;
  const textCoverageRatio = local.pagesWithText / effectivePages;
  const avgCharsPerPage = local.totalChars / effectivePages;
  const hasGenuineTextLayer =
    extractedText.length >= minTextThreshold &&
    (effectivePages <= 3 || textCoverageRatio >= 0.3 || avgCharsPerPage >= 75);

  if (hasGenuineTextLayer) {
    return {
      text: cleanExtractedText(extractedText),
      pageCount: effectivePages,
      pageTexts: realPageTexts,
      usedMultimodalOcr: false,
    };
  }

  // 2. Minimal raw PDF string fallback for synthetic/simple PDFs (only if single/small doc or dense text)
  const fallback = fallbackExtractMinimalPdfText(normalizedPdf);
  if (
    fallback.text.length >= minTextThreshold &&
    (fallback.pageCount <= 3 || fallback.text.length / fallback.pageCount >= 75)
  ) {
    const cleanedFallback = cleanExtractedText(fallback.text);
    return {
      text: cleanedFallback,
      pageCount: fallback.pageCount,
      pageTexts:
        realPageTexts.length > 0
          ? realPageTexts
          : [{ pageNumber: 1, text: cleanedFallback }],
      usedMultimodalOcr: false,
    };
  }

  // 3. Batched Multimodal OCR (pdf-lib page splitting + Gemini 4 Hydrogen / 3.1 Flash Lite fallback)
  try {
    const ocr = await tryMultimodalPdfFallback(
      normalizedPdf,
      originalFilename,
      unpdfPageCount ?? fallback.pageCount,
    );
    if (ocr && ocr.text.length > 0) {
      return {
        ...ocr,
        text: cleanExtractedText(ocr.text),
      };
    }
  } catch (ocrErr) {
    const ocrDetail =
      ocrErr instanceof Error ? ocrErr.message : 'Falha na leitura multimodal assistida.';
    if (extractedText.length > 0) {
      return {
        text: cleanExtractedText(extractedText),
        pageCount: effectivePages,
        pageTexts: realPageTexts,
        usedMultimodalOcr: false,
      };
    }
    throw new Error(
      `Não foi possível extrair texto deste PDF (documento digitalizado sem camada de texto e leitura multimodal falhou: ${ocrDetail})`,
    );
  }

  if (extractedText.length > 0) {
    return {
      text: cleanExtractedText(extractedText),
      pageCount: effectivePages,
      pageTexts: realPageTexts,
      usedMultimodalOcr: false,
    };
  }

  if (unpdfError) {
    throw new Error(`Não foi possível extrair texto deste PDF: ${unpdfError}`);
  }

  throw new Error(
    'O PDF não contém camada de texto seleccionável (possivelmente livro digitalizado ou slides em imagem). Verifique se a IA multimodal está activa ou tente reprocessar.',
  );
}

function buildPipelineStages(params: {
  state: 'ready' | 'failed';
  sha256Prefix: string;
  format: DocumentFormat;
  pageCount: number | null;
  wordCount: number;
  usedMultimodalOcr?: boolean;
  ocrExtractedPages?: number;
  ocrDetailOverride?: string;
  chunkCount?: number;
  embeddedCount?: number;
  errorMessage?: string;
}): DocumentPipelineStage[] {
  const {
    state,
    sha256Prefix,
    format,
    pageCount,
    wordCount,
    usedMultimodalOcr,
    ocrExtractedPages,
    ocrDetailOverride,
    chunkCount,
    embeddedCount,
    errorMessage,
  } = params;
  const isReady = state === 'ready';

  const unitSingular =
    format === 'xlsx' ? 'folha' : format === 'pptx' ? 'diapositivo' : 'página';
  const unitPlural =
    format === 'xlsx' ? 'folhas' : format === 'pptx' ? 'diapositivos' : 'páginas';

  const totalUnits = pageCount ?? 1;
  const extractDetail = ocrDetailOverride
    ? ocrDetailOverride
    : isReady
      ? usedMultimodalOcr && ocrExtractedPages && ocrExtractedPages < totalUnits
        ? `OCR multimodal progressivo · ${ocrExtractedPages}/${totalUnits} ${unitPlural} lidas (restantes em curso em segundo plano)`
        : `${usedMultimodalOcr ? 'OCR multimodal · ' : ''}${totalUnits} ${totalUnits === 1 ? unitSingular : unitPlural} lido(s)`
      : errorMessage || 'Falha na extracção de texto';

  const indexDetail = !isReady
    ? 'A aguardar reprocessamento'
    : embeddedCount && embeddedCount > 0
      ? `Índice híbrido (pgvector + lexical) · ${embeddedCount}/${chunkCount ?? embeddedCount} vectores`
      : chunkCount && chunkCount > 0
        ? `Índice lexical activo · ${chunkCount} passagens`
        : 'Índice híbrido pronto';

  return [
    {
      step: 1,
      id: 'validate',
      title: 'Carregar e Validar',
      description: 'Verificação de integridade, formato PDF/TXT/Excel/PowerPoint e proteção do workspace.',
      status: 'completed',
      detail: `SHA-256 ${sha256Prefix}`,
    },
    {
      step: 2,
      id: 'extract',
      title: 'Extrair Conteúdo',
      description:
        format === 'pdf'
          ? usedMultimodalOcr
            ? 'Leitura multimodal assistida por lotes (OCR de PDF digitalizado/imagens) via Gemini.'
            : 'Leitura da camada textual e paginação real página-a-página do documento PDF.'
          : format === 'xlsx'
            ? 'Leitura estruturada de folhas de cálculo, cabeçalhos e registos Excel.'
            : format === 'pptx'
              ? usedMultimodalOcr
                ? 'Leitura multimodal (OCR) de diapositivos baseados em imagem PowerPoint.'
                : 'Extracção ordenada de diapositivos e notas do apresentador PowerPoint.'
              : 'Descodificação UTF-8 e normalização de parágrafos TXT.',
      status: isReady ? 'completed' : 'failed',
      detail: extractDetail,
    },
    {
      step: 3,
      id: 'structure',
      title: 'Compreender a Estrutura',
      description: 'Segmentação por página real, identificação de secções e blocos de leitura.',
      status: isReady ? 'completed' : 'pending',
      detail: isReady ? `${wordCount.toLocaleString('pt-PT')} palavras` : 'Interrompido na Etapa 02',
    },
    {
      step: 4,
      id: 'index',
      title: 'Indexar na Pesquisa',
      description: 'Geração de embeddings semânticos (gemini-embedding-2) e índice híbrido PostgreSQL/pgvector.',
      status: isReady ? 'completed' : 'pending',
      detail: indexDetail,
    },
    {
      step: 5,
      id: 'prepare',
      title: 'Preparar Leitor',
      description: 'Geração de excerto e marcadores de progresso de leitura.',
      status: isReady ? 'completed' : 'pending',
      detail: isReady ? 'Pronto para leitura' : 'Pendente',
    },
    {
      step: 6,
      id: 'persist',
      title: 'Guardar na Biblioteca',
      description: 'Persistência privada em PostgreSQL na conta para recuperação em sessões futuras.',
      status: isReady ? 'completed' : 'pending',
      detail: isReady ? 'Persistido em PostgreSQL' : 'Registo de erro guardado',
    },
  ];
}

function computeStats(text: string): { wordCount: number; charCount: number; excerpt: string } {
  const normalized = text.replace(/\s+/g, ' ').trim();
  const words = normalized ? normalized.split(' ').length : 0;
  const excerpt =
    normalized.length > 220 ? `${normalized.slice(0, 217).trimEnd()}...` : normalized;
  return {
    wordCount: words,
    charCount: text.length,
    excerpt,
  };
}

export async function uploadDocumentFile(input: {
  ownerId: string;
  workspaceId: string;
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
  discipline?: string;
  title?: string;
  simulateError?: boolean;
}): Promise<LibraryDocument> {
  if (!input.buffer || input.buffer.length === 0) {
    throw new ApiProblemError({
      status: 400,
      code: 'EMPTY_FILE',
      title: 'Ficheiro vazio',
      detail: 'O ficheiro enviado não contém dados. Escolha um PDF ou TXT válido.',
    });
  }

  if (input.buffer.length > MAX_DOCUMENT_BYTES) {
    throw new ApiProblemError({
      status: 413,
      code: 'FILE_TOO_LARGE',
      title: 'Ficheiro excede o limite permitido',
      detail: 'O limite máximo por documento nesta versão é de 25 MB.',
    });
  }

  // Authoritative plan quota check (Free: 3 docs, Exam Pass 7d: 15 docs, Monthly: 20-100 docs)
  await assertDocumentUploadQuota(input.ownerId);

  const normalizedOriginalFilename = normalizeUploadedFilename(input.originalFilename);
  const format = detectDocumentFormat(normalizedOriginalFilename, input.mimeType, input.buffer);
  const sha256Prefix = crypto
    .createHash('sha256')
    .update(input.buffer)
    .digest('hex')
    .slice(0, 12);

  const docId = `doc_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  const storageFilename = `${docId}.${format}`;
  const resolvedMimeType = resolveMimeTypeForFormat(format);

  const storageKeys = buildDocumentStorageKeys(input.ownerId, storageFilename);
  await putStorageObject({
    bucket: 'documents',
    objectKey: storageKeys.objectKey,
    buffer: input.buffer,
    contentType: resolvedMimeType,
  });

  const now = new Date().toISOString();
  const discipline = input.discipline?.trim() || 'Geral';
  const title = input.title?.trim() || sanitizeDisplayTitle(normalizedOriginalFilename);

  let status: 'ready' | 'failed' = 'ready';
  let extractedText = '';
  let pageCount: number | null = null;
  let pageTexts: DocumentPageText[] | undefined;
  let usedMultimodalOcr = false;
  let ocrExtractedPages: number | undefined;
  let pendingBackgroundOcr: PendingBackgroundPdfOcr | undefined;
  let errorMessage: string | undefined;

  if (input.simulateError) {
    status = 'failed';
    errorMessage =
      'Falha simulada na Etapa 02 (Extracção de Conteúdo). Clique em Reprocessar para executar novamente a leitura real do ficheiro.';
  } else {
    try {
      const extracted = await extractContentFromBuffer(
        input.buffer,
        format,
        normalizedOriginalFilename,
      );
      extractedText = extracted.text;
      pageCount = extracted.pageCount;
      pageTexts = extracted.pageTexts;
      usedMultimodalOcr = Boolean(extracted.usedMultimodalOcr);
      ocrExtractedPages = extracted.ocrExtractedPages;
      pendingBackgroundOcr = extracted.pendingBackgroundOcr;

      // Enforce per-file page limit (Free: 50 pages, Exam Pass 7d: 150 pages)
      await assertDocumentPageQuota(input.ownerId, pageCount);
      void recordBillingUsageEvent({
        userId: input.ownerId,
        eventType: 'document_upload',
        quantity: 1,
        referenceId: docId,
      });
    } catch (err) {
      if (err instanceof ApiProblemError && err.code === 'PLAN_LIMIT_PAGES_EXCEEDED') {
        await deleteStorageObject({
          bucket: 'documents',
          objectKey: storageKeys.objectKey,
          legacyFallbackKeys: storageKeys.legacyFallbackKeys,
        }).catch(() => {});
        throw err;
      }
      status = 'failed';
      errorMessage =
        err instanceof Error
          ? err.message
          : 'Não foi possível extrair o conteúdo textual do documento.';
      structuredLogger.error('document.ingestion.failed', {
        userId: input.ownerId,
        errorCode: 'DOCUMENT_EXTRACTION_FAILED',
        meta: {
          documentId: docId,
          workspaceId: input.workspaceId,
          format,
          sizeBytes: input.buffer.length,
          stage: 'extract_content',
          reason: errorMessage,
        },
      });
    }
  }

  const stats = computeStats(extractedText);
  let stored: StoredDocument = {
    id: docId,
    ownerId: input.ownerId,
    workspaceId: input.workspaceId,
    title,
    originalFilename: normalizedOriginalFilename.slice(0, 160),
    format,
    mimeType: resolveMimeTypeForFormat(format),
    sizeBytes: input.buffer.length,
    discipline,
    status,
    progress: status === 'ready' ? 100 : 28,
    pageCount,
    wordCount: stats.wordCount,
    charCount: stats.charCount,
    excerpt:
      status === 'ready'
        ? stats.excerpt
        : errorMessage || 'Ocorreu uma falha durante a extracção. Tente reprocessar.',
    extractedText,
    pageTexts,
    readingProgress: 0,
    sha256Prefix,
    errorMessage,
    pipeline: buildPipelineStages({
      state: status,
      sha256Prefix,
      format,
      pageCount,
      wordCount: stats.wordCount,
      usedMultimodalOcr,
      ocrExtractedPages,
      errorMessage,
    }),
    storageFilename,
    createdAt: now,
    updatedAt: now,
  };

  // 2. Synchronous INSERT of document metadata into public.documents (rollback Storage object on failure)
  try {
    await upsertDocumentToSupabaseOrPostgres(stored);
  } catch (persistErr) {
    await deleteStorageObject({
      bucket: 'documents',
      objectKey: storageKeys.objectKey,
      legacyFallbackKeys: storageKeys.legacyFallbackKeys,
    }).catch(() => {});
    foundationStore.evictDocumentFromCache(docId);
    throw persistErr;
  }

  // 3. Synchronous INSERT of extracted chunks into public.document_chunks (rollback public.documents + Storage on failure)
  if (status === 'ready') {
    try {
      const indexStats = await indexDocumentChunksAndEmbeddings(stored, pageTexts);
      stored = {
        ...stored,
        pipeline: buildPipelineStages({
          state: status,
          sha256Prefix,
          format,
          pageCount,
          wordCount: stats.wordCount,
          usedMultimodalOcr,
          ocrExtractedPages,
          chunkCount: indexStats.chunkCount,
          embeddedCount: indexStats.embeddedCount,
          errorMessage,
        }),
        updatedAt: new Date().toISOString(),
      };
      await upsertDocumentToSupabaseOrPostgres(stored);
    } catch (indexErr) {
      structuredLogger.error('document.persistence.chunks_rollback', {
        userId: input.ownerId,
        errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
        meta: {
          documentId: docId,
          reason: indexErr instanceof Error ? indexErr.message : String(indexErr),
        },
      });
      await deleteDocumentFromSupabaseOrPostgres(docId, input.ownerId).catch(() => {});
      await deleteStorageObject({
        bucket: 'documents',
        objectKey: storageKeys.objectKey,
        legacyFallbackKeys: storageKeys.legacyFallbackKeys,
      }).catch(() => {});
      foundationStore.evictDocumentFromCache(docId);
      if (indexErr instanceof ApiProblemError) {
        throw indexErr;
      }
      throw new ApiProblemError({
        status: 500,
        code: 'DOCUMENT_PERSISTENCE_FAILED',
        title: 'Falha ao gravar segmentos do documento no Supabase',
        detail:
          'Não foi possível persistir os segmentos do documento em public.document_chunks. O carregamento foi revertido; tente novamente.',
      });
    }
  }

  // Hydrate in-memory read cache ONLY after Storage + public.documents + public.document_chunks succeeded
  foundationStore.cacheDocument(stored);

  if (status === 'ready' && pendingBackgroundOcr) {
    scheduleBackgroundPdfOcr(docId, input.ownerId, storageFilename, pendingBackgroundOcr);
  }
  return toPublicDocument(stored);
}

export async function createPastedTextDocument(input: {
  ownerId: string;
  workspaceId: string;
  title: string;
  content: string;
  discipline?: string;
}): Promise<LibraryDocument> {
  const safeSlug =
    input.title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'apontamento';

  const buffer = Buffer.from(input.content.trim(), 'utf8');
  return uploadDocumentFile({
    ownerId: input.ownerId,
    workspaceId: input.workspaceId,
    buffer,
    originalFilename: `${safeSlug}.txt`,
    mimeType: 'text/plain',
    discipline: input.discipline,
    title: input.title.trim(),
  });
}

function applyDocumentListFilters(
  sourceDocs: LibraryDocument[],
  filters?: {
    q?: string;
    discipline?: string;
    format?: string;
    status?: string;
    sort?: string;
  },
): LibraryDocument[] {
  let docs = [...sourceDocs];

  if (filters?.q && filters.q.trim()) {
    const q = filters.q.trim().toLowerCase();
    docs = docs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.originalFilename.toLowerCase().includes(q) ||
        d.discipline.toLowerCase().includes(q) ||
        d.excerpt.toLowerCase().includes(q) ||
        d.extractedText.toLowerCase().includes(q),
    );
  }

  if (filters?.discipline && filters.discipline !== 'all') {
    docs = docs.filter((d) => d.discipline.toLowerCase() === filters.discipline!.toLowerCase());
  }

  if (
    filters?.format &&
    (filters.format === 'pdf' ||
      filters.format === 'txt' ||
      filters.format === 'xlsx' ||
      filters.format === 'pptx')
  ) {
    docs = docs.filter((d) => d.format === filters.format);
  }

  if (filters?.status && filters.status !== 'all') {
    docs = docs.filter((d) => d.status === filters.status);
  }

  switch (filters?.sort) {
    case 'title':
      docs.sort((a, b) => a.title.localeCompare(b.title, 'pt'));
      break;
    case 'progress':
      docs.sort((a, b) => b.readingProgress - a.readingProgress);
      break;
    case 'oldest':
      docs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      break;
    case 'recent':
    default:
      docs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      break;
  }

  return docs;
}

export function listDocumentsForUser(
  ownerId: string,
  filters?: {
    q?: string;
    discipline?: string;
    format?: string;
    status?: string;
    sort?: string;
  },
): LibraryDocument[] {
  const docs = foundationStore.documentRepo.listByOwner(ownerId).map(toPublicDocument);
  return applyDocumentListFilters(docs, filters);
}

/**
 * Authoritative live list reader for GET /api/v1/documents.
 * Queries `public.documents` directly from Supabase/PostgreSQL for `ownerId`,
 * reconciles the in-memory read cache, and returns the filtered/sorted documents.
 */
export async function listDocumentsForUserAsync(
  ownerId: string,
  filters?: {
    q?: string;
    discipline?: string;
    format?: string;
    status?: string;
    sort?: string;
  },
): Promise<LibraryDocument[]> {
  const liveDocs = await fetchDocumentsByOwnerFromSupabaseOrPostgres(ownerId);
  if (liveDocs !== null) {
    foundationStore.syncOwnerDocumentsCache(ownerId, liveDocs);
    return applyDocumentListFilters(liveDocs.map(toPublicDocument), filters);
  }
  return listDocumentsForUser(ownerId, filters);
}

function getOwnedStoredDocument(docId: string, ownerId: string): StoredDocument {
  const doc = foundationStore.documentRepo.findById(docId);
  if (!doc || doc.ownerId !== ownerId) {
    throw new ApiProblemError({
      status: 404,
      code: 'DOCUMENT_NOT_FOUND',
      title: 'Documento não encontrado',
      detail: 'O documento pedido não existe ou não pertence à sua biblioteca privada.',
    });
  }
  return doc;
}

/**
 * Authoritative owned-document loader: checks cache first, then queries `public.documents`
 * directly in Supabase/PostgreSQL when absent (e.g. after server cold start or restart).
 */
export async function getOwnedStoredDocumentAsync(
  docId: string,
  ownerId: string,
): Promise<StoredDocument> {
  const cached = foundationStore.documentRepo.findById(docId);
  if (cached && cached.ownerId === ownerId) {
    return cached;
  }

  const live = await fetchDocumentByIdForOwnerFromSupabaseOrPostgres(docId, ownerId);
  if (live && live.ownerId === ownerId) {
    foundationStore.cacheDocument(live);
    return live;
  }

  throw new ApiProblemError({
    status: 404,
    code: 'DOCUMENT_NOT_FOUND',
    title: 'Documento não encontrado',
    detail: 'O documento pedido não existe ou não pertence à sua biblioteca privada.',
  });
}

export function getDocumentForUser(docId: string, ownerId: string): LibraryDocument {
  return toPublicDocument(getOwnedStoredDocument(docId, ownerId));
}

export async function getDocumentForUserAsync(
  docId: string,
  ownerId: string,
): Promise<LibraryDocument> {
  return toPublicDocument(await getOwnedStoredDocumentAsync(docId, ownerId));
}

export async function updateDocumentForUser(
  docId: string,
  ownerId: string,
  patch: {
    title?: string;
    discipline?: string;
    readingProgress?: number;
    markOpened?: boolean;
    extractedText?: string;
  },
): Promise<LibraryDocument> {
  const existing = await getOwnedStoredDocumentAsync(docId, ownerId);
  const now = new Date().toISOString();

  let nextText = existing.extractedText;
  let nextWordCount = existing.wordCount;
  let nextCharCount = existing.charCount;
  let nextExcerpt = existing.excerpt;

  if (patch.extractedText !== undefined) {
    nextText = cleanExtractedText(patch.extractedText.replace(/\r\n/g, '\n'));
    const stats = computeStats(nextText);
    nextWordCount = stats.wordCount;
    nextCharCount = stats.charCount;
    nextExcerpt = stats.excerpt || existing.excerpt;
  }

  const textChanged = patch.extractedText !== undefined;
  const updated: StoredDocument = {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    discipline: patch.discipline !== undefined ? patch.discipline.trim() : existing.discipline,
    readingProgress:
      patch.readingProgress !== undefined
        ? Math.max(0, Math.min(100, Math.round(patch.readingProgress)))
        : existing.readingProgress,
    extractedText: nextText,
    pageTexts: textChanged ? undefined : existing.pageTexts,
    wordCount: nextWordCount,
    charCount: nextCharCount,
    excerpt: nextExcerpt,
    lastOpenedAt: patch.markOpened ? now : existing.lastOpenedAt,
    updatedAt: now,
  };

  await upsertDocumentToSupabaseOrPostgres(updated);
  foundationStore.cacheDocument(updated);

  if (textChanged && updated.status === 'ready') {
    await indexDocumentChunksAndEmbeddings(updated);
  }
  return toPublicDocument(updated);
}

export async function reprocessDocumentForUser(
  docId: string,
  ownerId: string,
): Promise<LibraryDocument> {
  const existing = await getOwnedStoredDocumentAsync(docId, ownerId);
  const storageKeys = buildDocumentStorageKeys(ownerId, existing.storageFilename);
  const buffer = await getStorageObject({
    bucket: 'documents',
    objectKey: storageKeys.objectKey,
    legacyFallbackKeys: storageKeys.legacyFallbackKeys,
  });

  if (!buffer) {
    const failedDoc: StoredDocument = {
      ...existing,
      status: 'failed',
      progress: 20,
      errorMessage:
        'O ficheiro original não foi encontrado no armazenamento. Importe o ficheiro novamente.',
      pipeline: buildPipelineStages({
        state: 'failed',
        sha256Prefix: existing.sha256Prefix,
        format: existing.format,
        pageCount: existing.pageCount,
        wordCount: 0,
        errorMessage: 'Ficheiro original indisponível no armazenamento.',
      }),
      updatedAt: new Date().toISOString(),
    };
    await upsertDocumentToSupabaseOrPostgres(failedDoc);
    foundationStore.cacheDocument(failedDoc);
    structuredLogger.error('document.reprocess.failed', {
      userId: ownerId,
      errorCode: 'DOCUMENT_SOURCE_MISSING',
      meta: {
        documentId: docId,
        format: existing.format,
        stage: 'storage_read',
      },
    });
    return toPublicDocument(failedDoc);
  }

  cancelBackgroundOcrJob(docId);
  const now = new Date().toISOString();

  try {
    const extracted = await extractContentFromBuffer(
      buffer,
      existing.format,
      existing.originalFilename,
    );
    const stats = computeStats(extracted.text);
    let updated: StoredDocument = {
      ...existing,
      status: 'ready',
      progress: 100,
      pageCount: extracted.pageCount,
      wordCount: stats.wordCount,
      charCount: stats.charCount,
      excerpt: stats.excerpt,
      extractedText: extracted.text,
      pageTexts: extracted.pageTexts,
      errorMessage: undefined,
      pipeline: buildPipelineStages({
        state: 'ready',
        sha256Prefix: existing.sha256Prefix,
        format: existing.format,
        pageCount: extracted.pageCount,
        wordCount: stats.wordCount,
        usedMultimodalOcr: Boolean(extracted.usedMultimodalOcr),
        ocrExtractedPages: extracted.ocrExtractedPages,
      }),
      updatedAt: now,
    };

    await upsertDocumentToSupabaseOrPostgres(updated);
    const indexStats = await indexDocumentChunksAndEmbeddings(updated, extracted.pageTexts);
    updated = {
      ...updated,
      pipeline: buildPipelineStages({
        state: 'ready',
        sha256Prefix: existing.sha256Prefix,
        format: existing.format,
        pageCount: extracted.pageCount,
        wordCount: stats.wordCount,
        usedMultimodalOcr: Boolean(extracted.usedMultimodalOcr),
        ocrExtractedPages: extracted.ocrExtractedPages,
        chunkCount: indexStats.chunkCount,
        embeddedCount: indexStats.embeddedCount,
      }),
      updatedAt: new Date().toISOString(),
    };
    await upsertDocumentToSupabaseOrPostgres(updated);
    foundationStore.cacheDocument(updated);

    if (extracted.pendingBackgroundOcr) {
      scheduleBackgroundPdfOcr(
        docId,
        ownerId,
        existing.storageFilename,
        extracted.pendingBackgroundOcr,
      );
    }
    return toPublicDocument(updated);
  } catch (err) {
    if (err instanceof ApiProblemError && err.code === 'DOCUMENT_PERSISTENCE_FAILED') {
      throw err;
    }
    const msg =
      err instanceof Error ? err.message : 'Falha persistente durante o reprocessamento do documento.';
    structuredLogger.error('document.reprocess.failed', {
      userId: ownerId,
      errorCode: 'DOCUMENT_REPROCESS_FAILED',
      meta: {
        documentId: docId,
        format: existing.format,
        stage: 'extract_content',
        reason: msg,
      },
    });
    const failedDoc: StoredDocument = {
      ...existing,
      status: 'failed',
      progress: 28,
      errorMessage: msg,
      excerpt: msg,
      pipeline: buildPipelineStages({
        state: 'failed',
        sha256Prefix: existing.sha256Prefix,
        format: existing.format,
        pageCount: existing.pageCount,
        wordCount: 0,
        errorMessage: msg,
      }),
      updatedAt: now,
    };
    await upsertDocumentToSupabaseOrPostgres(failedDoc).catch(() => {});
    foundationStore.cacheDocument(failedDoc);
    return toPublicDocument(failedDoc);
  }
}

export async function deleteDocumentForUser(
  docId: string,
  ownerId: string,
): Promise<{ deletedId: string }> {
  const existing = await getOwnedStoredDocumentAsync(docId, ownerId);
  cancelBackgroundOcrJob(docId);

  // 1. Synchronously delete metadata + chunks from Supabase/PostgreSQL first
  await deleteDocumentFromSupabaseOrPostgres(docId, ownerId);

  // 2. Delete original physical file from Supabase Storage (and local fallback if any)
  const storageKeys = buildDocumentStorageKeys(ownerId, existing.storageFilename);
  try {
    await deleteStorageObject({
      bucket: 'documents',
      objectKey: storageKeys.objectKey,
      legacyFallbackKeys: storageKeys.legacyFallbackKeys,
    });
  } catch {
    // Metadata is already deleted; ignore absent Storage object errors
  }

  // 3. Evict from in-memory read cache
  foundationStore.evictDocumentFromCache(docId);
  return { deletedId: docId };
}

/**
 * Cancels all background OCR jobs and deletes every stored physical document file
 * belonging to `ownerId` from Supabase Storage (and local fallback) for Right to Erasure.
 */
export async function purgeAllUserDocumentFiles(
  ownerId: string,
): Promise<{ deletedStorageFiles: number }> {
  const liveDocs = await fetchDocumentsByOwnerFromSupabaseOrPostgres(ownerId).catch(() => null);
  const docs = liveDocs ?? foundationStore.documentRepo.listByOwner(ownerId);
  let deletedStorageFiles = 0;
  for (const doc of docs) {
    cancelBackgroundOcrJob(doc.id);
    const storageKeys = buildDocumentStorageKeys(ownerId, doc.storageFilename);
    try {
      await deleteStorageObject({
        bucket: 'documents',
        objectKey: storageKeys.objectKey,
        legacyFallbackKeys: storageKeys.legacyFallbackKeys,
      });
      deletedStorageFiles += 1;
    } catch {
      // Best-effort cleanup so DB erasure still completes even if object was already gone
    }
  }
  return { deletedStorageFiles };
}

export async function getDocumentDownloadInfo(
  docId: string,
  ownerId: string,
): Promise<{
  buffer: Buffer;
  downloadName: string;
  utf8DownloadName: string;
  mimeType: string;
}> {
  const existing = await getOwnedStoredDocumentAsync(docId, ownerId);
  const storageKeys = buildDocumentStorageKeys(ownerId, existing.storageFilename);
  const buffer = await getStorageObject({
    bucket: 'documents',
    objectKey: storageKeys.objectKey,
    legacyFallbackKeys: storageKeys.legacyFallbackKeys,
  });
  if (!buffer) {
    throw new ApiProblemError({
      status: 404,
      code: 'DOCUMENT_FILE_MISSING',
      title: 'Ficheiro original indisponível',
      detail: 'O ficheiro físico não se encontra disponível para transferência.',
    });
  }
  const normalizedOriginal = normalizeUploadedFilename(existing.originalFilename);
  const utf8DownloadName = normalizedOriginal.toLowerCase().endsWith(`.${existing.format}`)
    ? normalizedOriginal
    : `${normalizedOriginal}.${existing.format}`;
  return {
    buffer,
    downloadName: sanitizeDownloadFilename(normalizedOriginal, existing.format),
    utf8DownloadName,
    mimeType: existing.mimeType,
  };
}
