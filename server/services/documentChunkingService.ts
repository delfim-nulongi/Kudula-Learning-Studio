/**
 * Kudula Page-Accurate Document Chunking & Vector Embedding Indexing Service
 *
 * Responsibilities:
 * - Splits extracted PDF/PPTX/XLSX/TXT content into verifiable chunks while
 *   strictly preserving real per-page numbers extracted page-by-page (never
 *   relying on proportional character-offset estimates when real pages exist).
 * - Parses `[Página N]` / `[Page N]` markers emitted by multimodal OCR batches.
 * - Generates 768-dimensional semantic embeddings via `gemini-embedding-2` in
 *   safe batches and persists chunks + vectors atomically to PostgreSQL (`pgvector`).
 */
import type { DocumentChunk, LibraryDocument } from '../../src/types/contracts.ts';
import {
  foundationStore,
  type PersistableDocumentChunk,
  type StoredDocument,
  type StoredDocumentPageText,
} from '../repositories/store.ts';
import { aiOrchestrator } from './ai/modelRegistry.ts';

import {
  replaceDocumentChunksInSupabaseOrPostgres,
} from './supabaseDocumentPersistence.ts';

export type DocumentPageText = StoredDocumentPageText;

const TARGET_MAX_CHARS = 780;
const MIN_MERGE_CHARS = 260;
const EMBEDDING_BATCH_SIZE = 16;
const EMBEDDING_MODEL_ID = 'gemini-embedding-2';

function detectHeading(paragraph: string): string | null {
  const firstLine = paragraph.split('\n')[0]?.trim() ?? '';
  if (!firstLine || firstLine.length > 90) return null;
  if (
    /^(cap[ií]tulo|m[óo]dulo|unidade|sec[çc][ãa]o|tema|parte|aula|li[çc][ãa]o|folha|diapositivo|slide|\d+(\.\d+)*[.)]?\s+[A-ZÁÀÂÃÉÈÊÍÏÓÔÕÖÚÇ])/i.test(
      firstLine,
    )
  ) {
    return firstLine.replace(/[:\-]+$/, '').trim();
  }
  if (firstLine.length <= 64 && !/[.!?]$/.test(firstLine) && paragraph.includes('\n')) {
    return firstLine;
  }
  return null;
}

/**
 * Extracts explicit page segments from OCR outputs that include markers such as
 * `[Página 3]`, `[Page 3]`, `--- Página 3 ---`, or `## Página 3`.
 */
export function parseOcrPageMarkers(
  rawText: string,
  fallbackStartPage = 1,
): DocumentPageText[] {
  const normalized = (rawText ?? '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const markerRegex =
    /(?:^|\n)\s*(?:(?:#{1,3}\s*)?(?:[-—=]{2,}\s*)?\[?\s*(?:p[aá]gina|page|p[aá]g\.?)\s+(\d{1,5})\s*(?:de\s+\d+|\/\s*\d+)?\s*\]?(?:\s*[-—=]{2,})?\s*:?)\s*(?=\n|$)/gi;

  const matches: Array<{ pageNumber: number; matchStart: number; contentStart: number }> = [];
  let m: RegExpExecArray | null = markerRegex.exec(normalized);
  while (m !== null) {
    const pageNum = Number.parseInt(m[1], 10);
    if (Number.isFinite(pageNum) && pageNum >= 1) {
      matches.push({
        pageNumber: pageNum,
        matchStart: m.index,
        contentStart: m.index + m[0].length,
      });
    }
    m = markerRegex.exec(normalized);
  }

  if (matches.length === 0) {
    return [{ pageNumber: Math.max(1, fallbackStartPage), text: normalized }];
  }

  const byPage = new Map<number, string[]>();

  // Preserve any leading preamble before the first explicit page marker on the first matched page
  const preamble = normalized.slice(0, matches[0].matchStart).trim();
  if (preamble) {
    const firstPage = matches[0].pageNumber;
    byPage.set(firstPage, [preamble]);
  }

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].matchStart : normalized.length;
    const body = normalized.slice(current.contentStart, nextStart).trim();
    if (!body) continue;
    const existing = byPage.get(current.pageNumber) ?? [];
    existing.push(body);
    byPage.set(current.pageNumber, existing);
  }

  return Array.from(byPage.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([pageNumber, parts]) => ({
      pageNumber,
      text: parts.join('\n\n').trim(),
    }))
    .filter((entry) => entry.text.length > 0);
}

/**
 * Splits a single page's text into verifiable chunks, keeping the exact pageNumber
 * intact on every emitted chunk so citations always match the true document page.
 */
function chunkSinglePage(params: {
  doc: LibraryDocument;
  pageNumber: number;
  pageText: string;
  baseOffset: number;
  startChunkIndex: number;
  initialHeading: string;
}): { chunks: DocumentChunk[]; lastHeading: string } {
  const { doc, pageNumber, pageText, baseOffset, startChunkIndex, initialHeading } = params;
  const cleanedPage = pageText.replace(/\r\n/g, '\n').trim();
  if (!cleanedPage) {
    return { chunks: [], lastHeading: initialHeading };
  }

  const blocks: Array<{ text: string; start: number; end: number }> = [];
  const regex = /[^\n]+(?:\n(?!\n)[^\n]+)*/g;
  let match: RegExpExecArray | null = regex.exec(cleanedPage);
  while (match !== null) {
    const cleaned = match[0].trim();
    if (cleaned.length > 0) {
      blocks.push({
        text: cleaned,
        start: baseOffset + match.index,
        end: baseOffset + match.index + match[0].length,
      });
    }
    match = regex.exec(cleanedPage);
  }

  if (blocks.length === 0) {
    return {
      chunks: [
        {
          id: `chk_${doc.id}_${startChunkIndex}`,
          documentId: doc.id,
          documentTitle: doc.title,
          index: startChunkIndex,
          pageNumber,
          sectionHeading: initialHeading,
          text: cleanedPage,
          startOffset: baseOffset,
          endOffset: baseOffset + cleanedPage.length,
        },
      ],
      lastHeading: initialHeading,
    };
  }

  const chunks: DocumentChunk[] = [];
  let currentHeading = initialHeading;
  let accText = '';
  let accStart = blocks[0].start;
  let accEnd = blocks[0].end;

  const flushChunk = () => {
    const trimmed = accText.trim();
    if (!trimmed) return;
    const index = startChunkIndex + chunks.length;
    chunks.push({
      id: `chk_${doc.id}_${index}`,
      documentId: doc.id,
      documentTitle: doc.title,
      index,
      pageNumber,
      sectionHeading: currentHeading,
      text: trimmed,
      startOffset: accStart,
      endOffset: accEnd,
    });
    accText = '';
  };

  for (const block of blocks) {
    const maybeHeading = detectHeading(block.text);
    const isShortStandaloneHeading =
      maybeHeading !== null && block.text.length <= 95 && !block.text.includes('\n');

    if (isShortStandaloneHeading) {
      if (accText.trim().length >= MIN_MERGE_CHARS) {
        flushChunk();
        accStart = block.start;
      }
      currentHeading = maybeHeading;
      accText = accText ? `${accText}\n\n${block.text}` : block.text;
      accEnd = block.end;
      continue;
    }

    if (maybeHeading) {
      if (accText.trim().length >= MIN_MERGE_CHARS) {
        flushChunk();
        accStart = block.start;
      }
      currentHeading = maybeHeading;
    }

    if (accText && accText.length + block.text.length + 2 > TARGET_MAX_CHARS) {
      flushChunk();
      accStart = block.start;
    }

    if (!accText) {
      accStart = block.start;
    }
    accText = accText ? `${accText}\n\n${block.text}` : block.text;
    accEnd = block.end;

    // Split overly long single blocks cleanly on sentence boundaries while keeping exact pageNumber
    while (accText.length > TARGET_MAX_CHARS + 240) {
      const slicePoint = accText.lastIndexOf('. ', TARGET_MAX_CHARS);
      const cutAt = slicePoint > 300 ? slicePoint + 1 : TARGET_MAX_CHARS;
      const head = accText.slice(0, cutAt).trim();
      const tail = accText.slice(cutAt).trim();
      const headEnd = accStart + cutAt;
      const index = startChunkIndex + chunks.length;
      chunks.push({
        id: `chk_${doc.id}_${index}`,
        documentId: doc.id,
        documentTitle: doc.title,
        index,
        pageNumber,
        sectionHeading: currentHeading,
        text: head,
        startOffset: accStart,
        endOffset: headEnd,
      });
      accStart = headEnd;
      accText = tail;
    }
  }

  flushChunk();
  return { chunks, lastHeading: currentHeading };
}

/**
 * Builds deterministic chunks for a document:
 * 1. If real per-page texts are available (from PDF unpdf page-by-page extraction,
 *    OCR page markers, PPTX slides, or XLSX sheets), chunks strictly page-by-page
 *    so EVERY chunk stores its exact real page number.
 * 2. Otherwise (plain TXT notes without pagination), chunks by paragraph blocks.
 */
export function buildDocumentChunks(
  doc: LibraryDocument & { pageTexts?: DocumentPageText[] },
  explicitPages?: DocumentPageText[],
): DocumentChunk[] {
  const raw = (doc.extractedText ?? '').replace(/\r\n/g, '\n').trim();
  const providedPages = (explicitPages ?? doc.pageTexts ?? [])
    .filter((p) => p && typeof p.text === 'string' && p.text.trim().length > 0)
    .map((p) => ({
      pageNumber: Math.max(1, Math.round(p.pageNumber)),
      text: p.text.replace(/\r\n/g, '\n').trim(),
    }))
    .sort((a, b) => a.pageNumber - b.pageNumber);

  // If no explicit page array was passed, check if extractedText contains explicit [Página N] markers (OCR)
  let resolvedPages = providedPages;
  if (resolvedPages.length === 0 && raw) {
    const parsedFromMarkers = parseOcrPageMarkers(raw);
    if (
      parsedFromMarkers.length > 1 ||
      (parsedFromMarkers.length === 1 && /(?:^|\n)\s*\[?\s*(?:p[aá]gina|page)\s+\d+/i.test(raw))
    ) {
      resolvedPages = parsedFromMarkers;
    }
  }

  // Real page-by-page chunking path (guarantees exact PDF/slide/sheet page numbers)
  if (resolvedPages.length > 0) {
    const allChunks: DocumentChunk[] = [];
    let currentHeading = doc.discipline ? `${doc.discipline} · Início` : 'Introdução';
    let searchCursor = 0;

    for (const page of resolvedPages) {
      // Locate actual character offset inside doc.extractedText when present
      let baseOffset = searchCursor;
      if (raw) {
        const probe = page.text.slice(0, Math.min(80, page.text.length));
        const foundAt = probe ? raw.indexOf(probe, searchCursor) : -1;
        if (foundAt >= 0) {
          baseOffset = foundAt;
          searchCursor = foundAt + page.text.length;
        } else {
          searchCursor = baseOffset + page.text.length + 2;
        }
      }

      const { chunks: pageChunks, lastHeading } = chunkSinglePage({
        doc,
        pageNumber: page.pageNumber,
        pageText: page.text,
        baseOffset,
        startChunkIndex: allChunks.length + 1,
        initialHeading: currentHeading,
      });

      allChunks.push(...pageChunks);
      currentHeading = lastHeading;
    }

    if (allChunks.length > 0) {
      return allChunks;
    }
  }

  // Fallback for pageless plain-text documents (.txt / .md notes)
  if (!raw) return [];
  const totalChars = Math.max(1, raw.length);
  const totalPages = Math.max(1, doc.pageCount ?? Math.ceil(totalChars / 2600));
  const initialHeading = doc.discipline ? `${doc.discipline} · Início` : 'Introdução';
  const { chunks } = chunkSinglePage({
    doc,
    pageNumber: 1,
    pageText: raw,
    baseOffset: 0,
    startChunkIndex: 1,
    initialHeading,
  });

  if (totalPages <= 1) return chunks;
  return chunks.map((chunk) => ({
    ...chunk,
    pageNumber: Math.min(totalPages, Math.max(1, Math.floor((chunk.startOffset / totalChars) * totalPages) + 1)),
  }));
}

/**
 * Generates page-accurate chunks + 768-dim `gemini-embedding-2` vectors and
 * persists them atomically into PostgreSQL `document_chunks` (`pgvector`).
 * Gracefully degrades to lexical-only chunks if embeddings API is temporarily unavailable.
 */
export async function indexDocumentChunksAndEmbeddings(
  doc: StoredDocument,
  explicitPages?: DocumentPageText[],
): Promise<{ chunkCount: number; embeddedCount: number; chunks: DocumentChunk[] }> {
  const chunks = buildDocumentChunks(doc, explicitPages ?? doc.pageTexts);
  if (chunks.length === 0) {
    await replaceDocumentChunksInSupabaseOrPostgres(doc.id, doc.ownerId, []);
    foundationStore.cacheDocumentChunks(doc.id, []);
    return { chunkCount: 0, embeddedCount: 0, chunks: [] };
  }

  const embeddingsByIndex: Array<number[] | null> = new Array(chunks.length).fill(null);
  let embeddedCount = 0;

  if (aiOrchestrator.isPrimaryConfigured()) {
    for (let i = 0; i < chunks.length; i += EMBEDDING_BATCH_SIZE) {
      const batch = chunks.slice(i, i + EMBEDDING_BATCH_SIZE);
      const texts = batch.map((chunk) =>
        `${chunk.documentTitle} · ${chunk.sectionHeading} (p. ${chunk.pageNumber})\n${chunk.text}`,
      );
      try {
        const res = await aiOrchestrator.embedTexts(texts, EMBEDDING_MODEL_ID);
        for (let j = 0; j < batch.length; j++) {
          const vec = res.embeddings[j];
          if (Array.isArray(vec) && vec.length > 0) {
            embeddingsByIndex[i + j] = vec;
            embeddedCount += 1;
          }
        }
      } catch (err) {
        console.warn(
          `[Kudula Embeddings] Lote ${i + 1}-${i + batch.length} de ${doc.id} falhou (a prosseguir com índice lexical):`,
          err instanceof Error ? err.message.slice(0, 180) : err,
        );
      }
    }
  }

  const persistable: PersistableDocumentChunk[] = chunks.map((chunk, idx) => ({
    ...chunk,
    embedding: embeddingsByIndex[idx],
    embeddingModel: embeddingsByIndex[idx] ? EMBEDDING_MODEL_ID : null,
  }));

  await replaceDocumentChunksInSupabaseOrPostgres(doc.id, doc.ownerId, persistable);
  foundationStore.cacheDocumentChunks(doc.id, chunks);

  return {
    chunkCount: chunks.length,
    embeddedCount,
    chunks,
  };
}
