/**
 * Kudula F1 Smart Library Document Service
 * Handles real PDF & TXT file validation, safe server-side persistence inside
 * .kudula-data/uploads/, text extraction via unpdf (with fallback), reprocessing,
 * filtering, reading progress updates, download, and deletion.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { extractText } from 'unpdf';
import type {
  DocumentFormat,
  DocumentPipelineStage,
  LibraryDocument,
} from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { foundationStore, type StoredDocument } from '../repositories/store.ts';
import { aiOrchestrator } from './ai/modelRegistry.ts';

export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_INLINE_OCR_BYTES = 18 * 1024 * 1024; // Safe cap for inline multimodal PDF OCR

const UPLOADS_DIR = path.resolve(process.cwd(), '.kudula-data', 'uploads');

function ensureUploadsDir(): void {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

/**
 * Resolves a server-generated filename strictly inside UPLOADS_DIR,
 * preventing any path traversal outside the confinement boundary.
 */
function resolveSafeUploadPath(storageFilename: string): string {
  const safeBase = path.basename(storageFilename);
  const resolved = path.resolve(UPLOADS_DIR, safeBase);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_STORAGE_PATH',
      title: 'Caminho de ficheiro inválido',
      detail: 'Não foi possível validar o caminho de armazenamento interno do documento.',
    });
  }
  return resolved;
}

function toPublicDocument(doc: StoredDocument): LibraryDocument {
  // Strip internal storage filename before returning over API
  const { storageFilename: _hidden, ...publicDoc } = doc;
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
  const base = normalizeUploadedFilename(filename).replace(/\.(pdf|txt)$/i, '');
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

function detectDocumentFormat(originalFilename: string, mimeType: string, buffer: Buffer): DocumentFormat {
  const ext = path.extname(originalFilename).toLowerCase();
  const startsWithPdfMagic = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    if (!startsWithPdfMagic) {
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

  if (ext === '.txt' || mimeType === 'text/plain' || mimeType === 'text/markdown') {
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
    title: 'Formato ainda não suportado na Fase F1',
    detail:
      'Nesta primeira versão da Smart Library são suportados ficheiros PDF (.pdf) e Texto (.txt). Outros formatos multimodais serão activados na Fase F2.',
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

interface ExtractedDocumentContent {
  text: string;
  pageCount: number | null;
  usedMultimodalOcr?: boolean;
}

function estimatePdfPageCount(buffer: Buffer): number {
  const raw = buffer.toString('latin1');
  const pageMatches = raw.match(/\/Type\s*\/Page\b/g);
  return Math.max(1, pageMatches ? pageMatches.length : 1);
}

async function tryMultimodalPdfFallback(
  buffer: Buffer,
  originalFilename: string,
  knownPageCount: number | null,
): Promise<ExtractedDocumentContent | null> {
  if (!aiOrchestrator.isPrimaryConfigured()) {
    return null;
  }
  if (buffer.length > MAX_INLINE_OCR_BYTES) {
    throw new Error(
      'Este PDF parece ser baseado em imagens/slides sem camada de texto e excede 18 MB para leitura multimodal assistida. Comprima o PDF ou exporte com camada de texto seleccionável.',
    );
  }

  const ocrResult = await aiOrchestrator.extractPdfTextMultimodal({
    pdfBuffer: buffer,
    filename: originalFilename,
    maxOutputTokens: 8192,
  });

  const cleaned = ocrResult.text.trim();
  if (!cleaned) {
    return null;
  }

  const detectedPages = knownPageCount ?? estimatePdfPageCount(buffer);
  return {
    text: cleaned,
    pageCount: detectedPages,
    usedMultimodalOcr: true,
  };
}

async function extractContentFromBuffer(
  buffer: Buffer,
  format: DocumentFormat,
  originalFilename: string,
): Promise<ExtractedDocumentContent> {
  if (format === 'txt') {
    const decoded = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
    if (!decoded) {
      throw new Error('O ficheiro de texto está vazio e não contém conteúdo legível.');
    }
    const approxPages = Math.max(1, Math.ceil(decoded.length / 2600));
    return { text: decoded, pageCount: approxPages };
  }

  let unpdfPageCount: number | null = null;
  let unpdfError: string | null = null;
  let extractedText = '';

  // 1. Primary deterministic text-layer PDF extraction via unpdf
  try {
    const result = await extractText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(result.text) ? result.text : [String(result.text ?? '')];
    unpdfPageCount = result.totalPages || pages.length || 1;
    extractedText = pages
      .map((p) => p.replace(/\s+\n/g, '\n').trim())
      .filter(Boolean)
      .join('\n\n')
      .trim();
  } catch (err) {
    unpdfError = err instanceof Error ? err.message : 'Estrutura PDF ilegível ou encriptada.';
  }

  // If unpdf extracted meaningful text (at least 40 chars, or >= 15 chars for a 1-page doc), use it directly
  const minTextThreshold = (unpdfPageCount ?? 1) > 2 ? 40 : 10;
  if (extractedText.length >= minTextThreshold) {
    return {
      text: extractedText,
      pageCount: unpdfPageCount || 1,
      usedMultimodalOcr: false,
    };
  }

  // 2. Minimal raw PDF string fallback for synthetic/simple PDFs
  const fallback = fallbackExtractMinimalPdfText(buffer);
  if (fallback.text.length >= minTextThreshold) {
    return {
      text: fallback.text,
      pageCount: fallback.pageCount,
      usedMultimodalOcr: false,
    };
  }

  // 3. Multimodal assisted extraction (Gemini 4 Hydrogen) for slide decks / image-based PDFs
  try {
    const ocr = await tryMultimodalPdfFallback(
      buffer,
      originalFilename,
      unpdfPageCount ?? fallback.pageCount,
    );
    if (ocr && ocr.text.length > 0) {
      return ocr;
    }
  } catch (ocrErr) {
    const ocrDetail =
      ocrErr instanceof Error ? ocrErr.message : 'Falha na leitura multimodal assistida.';
    if (extractedText.length > 0) {
      return { text: extractedText, pageCount: unpdfPageCount || 1, usedMultimodalOcr: false };
    }
    throw new Error(
      `Não foi possível extrair texto deste PDF (sem camada de texto seleccionável e leitura multimodal falhou: ${ocrDetail})`,
    );
  }

  if (extractedText.length > 0) {
    return { text: extractedText, pageCount: unpdfPageCount || 1, usedMultimodalOcr: false };
  }

  if (unpdfError) {
    throw new Error(`Não foi possível extrair texto deste PDF: ${unpdfError}`);
  }

  throw new Error(
    'O PDF não contém camada de texto seleccionável (possivelmente slides em imagem ou digitalização). Verifique se a IA multimodal está activa ou exporte o PDF com texto seleccionável.',
  );
}

function buildPipelineStages(params: {
  state: 'ready' | 'failed';
  sha256Prefix: string;
  format: DocumentFormat;
  pageCount: number | null;
  wordCount: number;
  usedMultimodalOcr?: boolean;
  errorMessage?: string;
}): DocumentPipelineStage[] {
  const { state, sha256Prefix, format, pageCount, wordCount, usedMultimodalOcr, errorMessage } = params;
  const isReady = state === 'ready';

  return [
    {
      step: 1,
      id: 'validate',
      title: 'Carregar e Validar',
      description: 'Verificação de integridade, formato PDF/TXT e proteção do workspace.',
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
            ? 'Leitura multimodal assistida (OCR de diapositivos/imagens) via Gemini 4 Hydrogen.'
            : 'Leitura da camada textual e paginação do documento PDF.'
          : 'Descodificação UTF-8 e normalização de parágrafos TXT.',
      status: isReady ? 'completed' : 'failed',
      detail: isReady
        ? `${usedMultimodalOcr ? 'OCR multimodal · ' : ''}${pageCount ?? 1} ${pageCount === 1 ? 'página' : 'páginas'} lidas`
        : errorMessage || 'Falha na extracção de texto',
    },
    {
      step: 3,
      id: 'structure',
      title: 'Compreender a Estrutura',
      description: 'Identificação de secções, blocos de leitura e densidade lexical.',
      status: isReady ? 'completed' : 'pending',
      detail: isReady ? `${wordCount.toLocaleString('pt-PT')} palavras` : 'Interrompido na Etapa 02',
    },
    {
      step: 4,
      id: 'index',
      title: 'Indexar na Pesquisa',
      description: 'Preparação de termos-chave para pesquisa imediata na Smart Library.',
      status: isReady ? 'completed' : 'pending',
      detail: isReady ? 'Índice lexical activo' : 'A aguardar reprocessamento',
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
      description: 'Persistência privada na conta para recuperação em sessões futuras.',
      status: isReady ? 'completed' : 'pending',
      detail: isReady ? 'Persistido no servidor' : 'Registo de erro guardado',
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

  const normalizedOriginalFilename = normalizeUploadedFilename(input.originalFilename);
  const format = detectDocumentFormat(normalizedOriginalFilename, input.mimeType, input.buffer);
  const sha256Prefix = crypto
    .createHash('sha256')
    .update(input.buffer)
    .digest('hex')
    .slice(0, 12);

  const docId = `doc_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  const storageFilename = `${docId}.${format}`;

  ensureUploadsDir();
  const safePath = resolveSafeUploadPath(storageFilename);
  fs.writeFileSync(safePath, input.buffer);

  const now = new Date().toISOString();
  const discipline = input.discipline?.trim() || 'Geral';
  const title = input.title?.trim() || sanitizeDisplayTitle(normalizedOriginalFilename);

  let status: 'ready' | 'failed' = 'ready';
  let extractedText = '';
  let pageCount: number | null = null;
  let usedMultimodalOcr = false;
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
      usedMultimodalOcr = Boolean(extracted.usedMultimodalOcr);
    } catch (err) {
      status = 'failed';
      errorMessage =
        err instanceof Error
          ? err.message
          : 'Não foi possível extrair o conteúdo textual do documento.';
    }
  }

  const stats = computeStats(extractedText);
  const stored: StoredDocument = {
    id: docId,
    ownerId: input.ownerId,
    workspaceId: input.workspaceId,
    title,
    originalFilename: normalizedOriginalFilename.slice(0, 160),
    format,
    mimeType: format === 'pdf' ? 'application/pdf' : 'text/plain; charset=utf-8',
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
      errorMessage,
    }),
    storageFilename,
    createdAt: now,
    updatedAt: now,
  };

  foundationStore.documentRepo.save(stored);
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
  let docs = foundationStore.documentRepo.listByOwner(ownerId).map(toPublicDocument);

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

  if (filters?.format && (filters.format === 'pdf' || filters.format === 'txt')) {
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

export function getDocumentForUser(docId: string, ownerId: string): LibraryDocument {
  return toPublicDocument(getOwnedStoredDocument(docId, ownerId));
}

export function updateDocumentForUser(
  docId: string,
  ownerId: string,
  patch: {
    title?: string;
    discipline?: string;
    readingProgress?: number;
    markOpened?: boolean;
  },
): LibraryDocument {
  const existing = getOwnedStoredDocument(docId, ownerId);
  const now = new Date().toISOString();
  const updated: StoredDocument = {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    discipline: patch.discipline !== undefined ? patch.discipline.trim() : existing.discipline,
    readingProgress:
      patch.readingProgress !== undefined
        ? Math.max(0, Math.min(100, Math.round(patch.readingProgress)))
        : existing.readingProgress,
    lastOpenedAt: patch.markOpened ? now : existing.lastOpenedAt,
    updatedAt: now,
  };
  foundationStore.documentRepo.save(updated);
  return toPublicDocument(updated);
}

export async function reprocessDocumentForUser(
  docId: string,
  ownerId: string,
): Promise<LibraryDocument> {
  const existing = getOwnedStoredDocument(docId, ownerId);
  const filePath = resolveSafeUploadPath(existing.storageFilename);

  if (!fs.existsSync(filePath)) {
    const failedDoc: StoredDocument = {
      ...existing,
      status: 'failed',
      progress: 20,
      errorMessage:
        'O ficheiro original não foi encontrado no armazenamento local. Importe o ficheiro novamente.',
      pipeline: buildPipelineStages({
        state: 'failed',
        sha256Prefix: existing.sha256Prefix,
        format: existing.format,
        pageCount: existing.pageCount,
        wordCount: 0,
        errorMessage: 'Ficheiro original indisponível em disco.',
      }),
      updatedAt: new Date().toISOString(),
    };
    foundationStore.documentRepo.save(failedDoc);
    return toPublicDocument(failedDoc);
  }

  const buffer = fs.readFileSync(filePath);
  const now = new Date().toISOString();

  try {
    const extracted = await extractContentFromBuffer(
      buffer,
      existing.format,
      existing.originalFilename,
    );
    const stats = computeStats(extracted.text);
    const updated: StoredDocument = {
      ...existing,
      status: 'ready',
      progress: 100,
      pageCount: extracted.pageCount,
      wordCount: stats.wordCount,
      charCount: stats.charCount,
      excerpt: stats.excerpt,
      extractedText: extracted.text,
      errorMessage: undefined,
      pipeline: buildPipelineStages({
        state: 'ready',
        sha256Prefix: existing.sha256Prefix,
        format: existing.format,
        pageCount: extracted.pageCount,
        wordCount: stats.wordCount,
        usedMultimodalOcr: Boolean(extracted.usedMultimodalOcr),
      }),
      updatedAt: now,
    };
    foundationStore.documentRepo.save(updated);
    return toPublicDocument(updated);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Falha persistente durante o reprocessamento do documento.';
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
    foundationStore.documentRepo.save(failedDoc);
    return toPublicDocument(failedDoc);
  }
}

export function deleteDocumentForUser(docId: string, ownerId: string): { deletedId: string } {
  const existing = getOwnedStoredDocument(docId, ownerId);
  const filePath = resolveSafeUploadPath(existing.storageFilename);
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Continue removing metadata record even if disk file was already absent
  }
  foundationStore.documentRepo.delete(docId, ownerId);
  return { deletedId: docId };
}

export function getDocumentDownloadInfo(
  docId: string,
  ownerId: string,
): { filePath: string; downloadName: string; utf8DownloadName: string; mimeType: string } {
  const existing = getOwnedStoredDocument(docId, ownerId);
  const filePath = resolveSafeUploadPath(existing.storageFilename);
  if (!fs.existsSync(filePath)) {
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
    filePath,
    downloadName: sanitizeDownloadFilename(normalizedOriginal, existing.format),
    utf8DownloadName,
    mimeType: existing.mimeType,
  };
}
