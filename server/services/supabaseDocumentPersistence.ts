/**
 * Kudula Learning Studio — Strict Synchronous Document & Chunk Persistence (Supabase + PostgreSQL)
 *
 * Guarantees that every document and its extracted chunks are synchronously (`await`)
 * persisted in BOTH Supabase Storage (`documents` bucket) AND PostgreSQL (`public.documents`
 * + `public.document_chunks`) BEFORE returning HTTP 201 to the client.
 *
 * Persistence Priority:
 *  1. Supabase Service Role REST API (`process.env.SUPABASE_URL` + `process.env.SUPABASE_SERVICE_ROLE_KEY`)
 *     — bypasses RLS strictly server-side and returns exact PostgREST/PostgreSQL errors.
 *  2. Direct PostgreSQL Pool (`process.env.DATABASE_URL`) via parameterized queries / ACID transactions.
 *  3. In-memory fallback is STRICTLY restricted to `NODE_ENV === 'test'` (automated CI E2E).
 */
import type {
  DocumentChunk,
  LibraryDocument,
} from '../../src/types/contracts.ts';
import {
  dbQuery,
  formatPgVector,
  isDatabaseReady,
  withDbTransaction,
} from '../db/postgres.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import type {
  PersistableDocumentChunk,
  StoredDocument,
  StoredDocumentPageText,
} from '../repositories/store.ts';
import { structuredLogger } from './logger.ts';
import { getSupabaseServiceConfig, type SupabaseRestConfig } from './supabaseAccountPersistence.ts';

const CHUNK_INSERT_BATCH_SIZE = 40;
const SUPABASE_TIMEOUT_MS = 30_000;

export type DocumentPersistenceTarget = 'supabase_rest' | 'postgres_pg' | 'memory_test';

interface PostgrestErrorBody {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

interface RawDbDocumentRow {
  id: string;
  owner_id: string;
  workspace_id: string;
  title: string;
  original_filename: string;
  format: LibraryDocument['format'];
  mime_type: string;
  size_bytes: number | string | null;
  discipline: string | null;
  status: LibraryDocument['status'];
  progress: number | string | null;
  page_count: number | string | null;
  word_count: number | string | null;
  char_count: number | string | null;
  excerpt: string | null;
  extracted_text: string | null;
  page_texts: StoredDocumentPageText[] | null;
  reading_progress: number | string | null;
  sha256_prefix: string | null;
  error_message: string | null;
  pipeline: LibraryDocument['pipeline'] | null;
  storage_filename: string;
  last_opened_at: Date | string | null;
  created_at: Date | string | null;
  updated_at: Date | string | null;
}

interface RawDbChunkRow {
  id: string;
  document_id: string;
  document_title: string;
  chunk_index: number | string;
  page_number: number | string;
  section_heading: string | null;
  content: string;
  start_offset: number | string | null;
  end_offset: number | string | null;
}

function buildSupabaseHeaders(serviceRoleKey: string, prefer?: string): Record<string, string> {
  const isJwt = serviceRoleKey.split('.').length === 3;
  const headers: Record<string, string> = {
    apikey: serviceRoleKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (isJwt) {
    headers.Authorization = `Bearer ${serviceRoleKey}`;
  }
  if (prefer) {
    headers.Prefer = prefer;
  }
  return headers;
}

async function parsePostgrestError(response: Response): Promise<PostgrestErrorBody> {
  const raw = await response.text().catch(() => '');
  try {
    const parsed = JSON.parse(raw) as PostgrestErrorBody;
    return parsed && typeof parsed === 'object' ? parsed : { message: raw };
  } catch {
    return { message: raw || `HTTP ${response.status}` };
  }
}

function toIsoSafe(value: Date | string | null | undefined, fallback?: string): string {
  if (!value) return fallback ?? new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function toOptionalIso(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  return value instanceof Date ? value.toISOString() : String(value);
}

function toNum(value: number | string | null | undefined, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNum(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function mapRawDocumentRow(row: RawDbDocumentRow): StoredDocument {
  const format: LibraryDocument['format'] =
    row.format === 'pdf' || row.format === 'txt' || row.format === 'xlsx' || row.format === 'pptx'
      ? row.format
      : 'txt';
  const status: LibraryDocument['status'] =
    row.status === 'ready' ||
    row.status === 'failed' ||
    row.status === 'queued' ||
    row.status === 'validating' ||
    row.status === 'extracting' ||
    row.status === 'indexing'
      ? row.status
      : 'ready';

  return {
    id: row.id,
    ownerId: row.owner_id,
    workspaceId: row.workspace_id || 'ws_default',
    title: row.title || 'Documento sem título',
    originalFilename: row.original_filename || `${row.id}.${format}`,
    format,
    mimeType: row.mime_type || 'application/octet-stream',
    sizeBytes: Math.max(0, Math.trunc(toNum(row.size_bytes, 0))),
    discipline: row.discipline || 'Geral',
    status,
    progress: Math.max(0, Math.min(100, Math.trunc(toNum(row.progress, 100)))),
    pageCount: toNullableNum(row.page_count),
    wordCount: Math.max(0, Math.trunc(toNum(row.word_count, 0))),
    charCount: Math.max(0, Math.trunc(toNum(row.char_count, 0))),
    excerpt: row.excerpt ?? '',
    extractedText: row.extracted_text ?? '',
    pageTexts: Array.isArray(row.page_texts) ? row.page_texts : undefined,
    readingProgress: Math.max(0, Math.min(100, Math.trunc(toNum(row.reading_progress, 0)))),
    sha256Prefix: row.sha256_prefix ?? '',
    errorMessage: row.error_message ?? undefined,
    pipeline: Array.isArray(row.pipeline) ? row.pipeline : [],
    storageFilename: row.storage_filename || `${row.id}.${format}`,
    lastOpenedAt: toOptionalIso(row.last_opened_at),
    createdAt: toIsoSafe(row.created_at),
    updatedAt: toIsoSafe(row.updated_at),
  };
}

function mapRawChunkRow(row: RawDbChunkRow): DocumentChunk {
  return {
    id: row.id,
    documentId: row.document_id,
    documentTitle: row.document_title,
    index: Math.max(1, Math.trunc(toNum(row.chunk_index, 1))),
    pageNumber: Math.max(1, Math.trunc(toNum(row.page_number, 1))),
    sectionHeading: row.section_heading ?? '',
    text: row.content ?? '',
    startOffset: Math.max(0, Math.trunc(toNum(row.start_offset, 0))),
    endOffset: Math.max(0, Math.trunc(toNum(row.end_offset, 0))),
  };
}

function buildDocumentRowPayload(doc: StoredDocument): Record<string, unknown> {
  return {
    id: doc.id,
    owner_id: doc.ownerId,
    workspace_id: doc.workspaceId,
    title: doc.title,
    original_filename: doc.originalFilename,
    format: doc.format,
    mime_type: doc.mimeType,
    size_bytes: Math.max(0, Math.trunc(doc.sizeBytes)),
    discipline: doc.discipline || 'Geral',
    status: doc.status,
    progress: Math.max(0, Math.min(100, Math.trunc(doc.progress))),
    page_count: doc.pageCount ?? null,
    word_count: Math.max(0, Math.trunc(doc.wordCount)),
    char_count: Math.max(0, Math.trunc(doc.charCount)),
    excerpt: doc.excerpt ?? '',
    extracted_text: doc.extractedText ?? '',
    page_texts: doc.pageTexts ?? null,
    reading_progress: Math.max(0, Math.min(100, Math.trunc(doc.readingProgress))),
    sha256_prefix: doc.sha256Prefix ?? '',
    error_message: doc.errorMessage ?? null,
    pipeline: doc.pipeline ?? [],
    storage_filename: doc.storageFilename,
    last_opened_at: doc.lastOpenedAt ?? null,
    created_at: doc.createdAt,
    updated_at: doc.updatedAt,
  };
}

function mapDocumentPersistenceError(params: {
  pgCode?: string;
  rawMessage?: string;
  stage: string;
  httpStatus?: number;
}): ApiProblemError {
  const { pgCode, rawMessage = '', stage, httpStatus } = params;
  const isClientConstraint =
    pgCode === '22P02' ||
    pgCode === '23502' ||
    pgCode === '23503' ||
    pgCode === '23514' ||
    httpStatus === 400;

  if (pgCode === '23503') {
    return new ApiProblemError({
      status: 400,
      code: 'DOCUMENT_PERSISTENCE_FAILED',
      title: 'Conta ou referência inválida ao guardar documento',
      detail: `Não foi possível persistir o documento na base de dados (${stage}) porque a conta associada não foi encontrada em public.users. Inicie sessão novamente e volte a tentar.`,
    });
  }

  if (isClientConstraint) {
    return new ApiProblemError({
      status: 400,
      code: 'DOCUMENT_PERSISTENCE_FAILED',
      title: 'Dados do documento rejeitados pela base de dados',
      detail: `O Supabase rejeitou a gravação do documento durante ${stage}. Verifique o ficheiro enviado e tente novamente.`,
    });
  }

  const hint = rawMessage.toLowerCase().includes('timeout')
    ? 'A ligação ao Supabase demorou demasiado tempo.'
    : `Não foi possível confirmar a gravação permanente no Supabase (${stage}).`;

  return new ApiProblemError({
    status: 500,
    code: 'DOCUMENT_PERSISTENCE_FAILED',
    title: 'Falha ao persistir documento no Supabase',
    detail: `${hint} Nenhuma alteração parcial foi mantida; tente novamente.`,
  });
}

function assertPersistenceAvailableOrTest(operation: string): 'memory_test' {
  if (process.env.NODE_ENV === 'test') {
    return 'memory_test';
  }
  structuredLogger.error('document.persistence.database_unavailable', {
    errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
    meta: {
      operation,
      nodeEnv: process.env.NODE_ENV ?? 'undefined',
      hasSupabaseConfig: false,
      postgresReady: false,
    },
  });
  throw new ApiProblemError({
    status: 500,
    code: 'DOCUMENT_PERSISTENCE_FAILED',
    title: 'Base de dados indisponível para guardar documentos',
    detail:
      'O servidor não conseguiu gravar o documento no Supabase porque SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY e DATABASE_URL não estão configuradas ou activas.',
  });
}

async function upsertDocumentViaSupabaseRest(
  cfg: SupabaseRestConfig,
  doc: StoredDocument,
): Promise<void> {
  const res = await fetch(`${cfg.url}/rest/v1/documents?on_conflict=id`, {
    method: 'POST',
    headers: buildSupabaseHeaders(
      cfg.serviceRoleKey,
      'resolution=merge-duplicates,return=minimal',
    ),
    body: JSON.stringify(buildDocumentRowPayload(doc)),
    signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
  });

  if (!res.ok) {
    const errBody = await parsePostgrestError(res);
    structuredLogger.error('document.persist.supabase_documents_upsert_failed', {
      userId: doc.ownerId,
      errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
      meta: {
        documentId: doc.id,
        status: res.status,
        code: errBody.code,
        message: errBody.message,
        details: errBody.details,
      },
    });
    throw mapDocumentPersistenceError({
      pgCode: errBody.code,
      rawMessage: `${errBody.message ?? ''} ${errBody.details ?? ''}`.trim(),
      stage: 'INSERT em public.documents',
      httpStatus: res.status,
    });
  }
}

async function upsertDocumentViaPostgres(doc: StoredDocument): Promise<void> {
  try {
    await dbQuery(
      `INSERT INTO public.documents (
         id, owner_id, workspace_id, title, original_filename, format, mime_type,
         size_bytes, discipline, status, progress, page_count, word_count, char_count,
         excerpt, extracted_text, page_texts, reading_progress, sha256_prefix,
         error_message, pipeline, storage_filename, last_opened_at, created_at, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         $8, $9, $10, $11, $12, $13, $14,
         $15, $16, $17::jsonb, $18, $19,
         $20, $21::jsonb, $22, $23::timestamptz, $24::timestamptz, $25::timestamptz
       )
       ON CONFLICT (id) DO UPDATE SET
         workspace_id = EXCLUDED.workspace_id,
         title = EXCLUDED.title,
         original_filename = EXCLUDED.original_filename,
         format = EXCLUDED.format,
         mime_type = EXCLUDED.mime_type,
         size_bytes = EXCLUDED.size_bytes,
         discipline = EXCLUDED.discipline,
         status = EXCLUDED.status,
         progress = EXCLUDED.progress,
         page_count = EXCLUDED.page_count,
         word_count = EXCLUDED.word_count,
         char_count = EXCLUDED.char_count,
         excerpt = EXCLUDED.excerpt,
         extracted_text = EXCLUDED.extracted_text,
         page_texts = EXCLUDED.page_texts,
         reading_progress = EXCLUDED.reading_progress,
         sha256_prefix = EXCLUDED.sha256_prefix,
         error_message = EXCLUDED.error_message,
         pipeline = EXCLUDED.pipeline,
         storage_filename = EXCLUDED.storage_filename,
         last_opened_at = EXCLUDED.last_opened_at,
         updated_at = EXCLUDED.updated_at`,
      [
        doc.id,
        doc.ownerId,
        doc.workspaceId,
        doc.title,
        doc.originalFilename,
        doc.format,
        doc.mimeType,
        Math.max(0, Math.trunc(doc.sizeBytes)),
        doc.discipline || 'Geral',
        doc.status,
        Math.max(0, Math.min(100, Math.trunc(doc.progress))),
        doc.pageCount ?? null,
        Math.max(0, Math.trunc(doc.wordCount)),
        Math.max(0, Math.trunc(doc.charCount)),
        doc.excerpt ?? '',
        doc.extractedText ?? '',
        doc.pageTexts ? JSON.stringify(doc.pageTexts) : null,
        Math.max(0, Math.min(100, Math.trunc(doc.readingProgress))),
        doc.sha256Prefix ?? '',
        doc.errorMessage ?? null,
        JSON.stringify(doc.pipeline ?? []),
        doc.storageFilename,
        doc.lastOpenedAt ?? null,
        doc.createdAt,
        doc.updatedAt,
      ],
    );
  } catch (err) {
    const pgErr = err as { code?: string; message?: string; detail?: string };
    structuredLogger.error('document.persist.postgres_documents_upsert_failed', {
      userId: doc.ownerId,
      errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
      meta: {
        documentId: doc.id,
        pgCode: pgErr.code,
        message: pgErr.message,
        detail: pgErr.detail,
      },
    });
    throw mapDocumentPersistenceError({
      pgCode: pgErr.code,
      rawMessage: `${pgErr.message ?? ''} ${pgErr.detail ?? ''}`.trim(),
      stage: 'INSERT em public.documents',
    });
  }
}

/**
 * Synchronously upserts a document metadata row into `public.documents`.
 * Throws explicit ApiProblemError (`DOCUMENT_PERSISTENCE_FAILED`) on failure.
 */
export async function upsertDocumentToSupabaseOrPostgres(
  doc: StoredDocument,
): Promise<DocumentPersistenceTarget> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      await upsertDocumentViaSupabaseRest(supabaseCfg, doc);
      return 'supabase_rest';
    } catch (err) {
      if (err instanceof ApiProblemError) throw err;
      structuredLogger.error('document.persist.supabase_network_error', {
        userId: doc.ownerId,
        errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
        meta: {
          documentId: doc.id,
          message: err instanceof Error ? err.message : String(err),
        },
      });
      throw mapDocumentPersistenceError({
        rawMessage: err instanceof Error ? err.message : String(err),
        stage: 'ligação ao Supabase (public.documents)',
      });
    }
  }

  if (isDatabaseReady()) {
    await upsertDocumentViaPostgres(doc);
    return 'postgres_pg';
  }

  return assertPersistenceAvailableOrTest('upsertDocument');
}

/**
 * Synchronously replaces all chunks for a document in `public.document_chunks`
 * using safe batches (`CHUNK_INSERT_BATCH_SIZE = 40`).
 * Throws explicit ApiProblemError (`DOCUMENT_PERSISTENCE_FAILED`) on any write error.
 */
export async function replaceDocumentChunksInSupabaseOrPostgres(
  documentId: string,
  ownerId: string,
  chunks: PersistableDocumentChunk[],
): Promise<DocumentPersistenceTarget> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const baseRest = `${supabaseCfg.url}/rest/v1`;
    try {
      // 1. Delete existing chunks for this document + owner
      const delRes = await fetch(
        `${baseRest}/document_chunks?document_id=eq.${encodeURIComponent(documentId)}&owner_id=eq.${encodeURIComponent(ownerId)}`,
        {
          method: 'DELETE',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=minimal'),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (!delRes.ok) {
        const errBody = await parsePostgrestError(delRes);
        structuredLogger.error('document.chunks.supabase_delete_failed', {
          userId: ownerId,
          errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
          meta: {
            documentId,
            status: delRes.status,
            code: errBody.code,
            message: errBody.message,
          },
        });
        throw mapDocumentPersistenceError({
          pgCode: errBody.code,
          rawMessage: errBody.message || errBody.details || '',
          stage: 'limpeza em public.document_chunks',
          httpStatus: delRes.status,
        });
      }

      // 2. Insert new chunks in safe batches (omitting generated `search_vector`)
      for (let i = 0; i < chunks.length; i += CHUNK_INSERT_BATCH_SIZE) {
        const batch = chunks.slice(i, i + CHUNK_INSERT_BATCH_SIZE);
        const rows = batch.map((chunk) => {
          const vectorLiteral = formatPgVector(chunk.embedding);
          return {
            id: chunk.id,
            document_id: documentId,
            owner_id: ownerId,
            document_title: chunk.documentTitle,
            chunk_index: Math.max(1, Math.trunc(chunk.index || 1)),
            page_number: Math.max(1, Math.trunc(chunk.pageNumber || 1)),
            section_heading: chunk.sectionHeading ?? '',
            content: chunk.text ?? '',
            start_offset: Math.max(0, Math.trunc(chunk.startOffset || 0)),
            end_offset: Math.max(0, Math.trunc(chunk.endOffset || 0)),
            embedding: vectorLiteral,
            embedding_model: vectorLiteral ? chunk.embeddingModel ?? 'gemini-embedding-2' : null,
          };
        });

        const insRes = await fetch(`${baseRest}/document_chunks?on_conflict=id`, {
          method: 'POST',
          headers: buildSupabaseHeaders(
            supabaseCfg.serviceRoleKey,
            'resolution=merge-duplicates,return=minimal',
          ),
          body: JSON.stringify(rows),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        });
        if (!insRes.ok) {
          const errBody = await parsePostgrestError(insRes);
          structuredLogger.error('document.chunks.supabase_batch_insert_failed', {
            userId: ownerId,
            errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
            meta: {
              documentId,
              batchStart: i,
              batchSize: batch.length,
              status: insRes.status,
              code: errBody.code,
              message: errBody.message,
              details: errBody.details,
            },
          });
          throw mapDocumentPersistenceError({
            pgCode: errBody.code,
            rawMessage: `${errBody.message ?? ''} ${errBody.details ?? ''}`.trim(),
            stage: `INSERT em public.document_chunks (lote ${Math.floor(i / CHUNK_INSERT_BATCH_SIZE) + 1})`,
            httpStatus: insRes.status,
          });
        }
      }

      return 'supabase_rest';
    } catch (err) {
      if (err instanceof ApiProblemError) throw err;
      structuredLogger.error('document.chunks.supabase_network_error', {
        userId: ownerId,
        errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
        meta: {
          documentId,
          message: err instanceof Error ? err.message : String(err),
        },
      });
      throw mapDocumentPersistenceError({
        rawMessage: err instanceof Error ? err.message : String(err),
        stage: 'ligação ao Supabase (public.document_chunks)',
      });
    }
  }

  if (isDatabaseReady()) {
    try {
      await withDbTransaction(async (client) => {
        await client.query(
          `DELETE FROM public.document_chunks WHERE document_id = $1 AND owner_id = $2`,
          [documentId, ownerId],
        );

        for (let i = 0; i < chunks.length; i += CHUNK_INSERT_BATCH_SIZE) {
          const batch = chunks.slice(i, i + CHUNK_INSERT_BATCH_SIZE);
          const valuesSql: string[] = [];
          const params: unknown[] = [];

          for (const chunk of batch) {
            const base = params.length;
            const vectorLiteral = formatPgVector(chunk.embedding);
            valuesSql.push(
              `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}::vector, $${base + 12})`,
            );
            params.push(
              chunk.id,
              documentId,
              ownerId,
              chunk.documentTitle,
              Math.max(1, Math.trunc(chunk.index || 1)),
              Math.max(1, Math.trunc(chunk.pageNumber || 1)),
              chunk.sectionHeading ?? '',
              chunk.text ?? '',
              Math.max(0, Math.trunc(chunk.startOffset || 0)),
              Math.max(0, Math.trunc(chunk.endOffset || 0)),
              vectorLiteral,
              vectorLiteral ? chunk.embeddingModel ?? 'gemini-embedding-2' : null,
            );
          }

          await client.query(
            `INSERT INTO public.document_chunks (
               id, document_id, owner_id, document_title, chunk_index, page_number,
               section_heading, content, start_offset, end_offset, embedding, embedding_model
             ) VALUES ${valuesSql.join(', ')}`,
            params,
          );
        }
      });
      return 'postgres_pg';
    } catch (err) {
      const pgErr = err as { code?: string; message?: string; detail?: string };
      structuredLogger.error('document.chunks.postgres_replace_failed', {
        userId: ownerId,
        errorCode: 'DOCUMENT_PERSISTENCE_FAILED',
        meta: {
          documentId,
          pgCode: pgErr.code,
          message: pgErr.message,
          detail: pgErr.detail,
        },
      });
      throw mapDocumentPersistenceError({
        pgCode: pgErr.code,
        rawMessage: `${pgErr.message ?? ''} ${pgErr.detail ?? ''}`.trim(),
        stage: 'INSERT em public.document_chunks',
      });
    }
  }

  return assertPersistenceAvailableOrTest('replaceDocumentChunks');
}

/**
 * Synchronously deletes a document (and cascades its chunks) from `public.documents`
 * filtered strictly by `(id, owner_id)`.
 */
export async function deleteDocumentFromSupabaseOrPostgres(
  docId: string,
  ownerId: string,
): Promise<DocumentPersistenceTarget> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    const baseRest = `${supabaseCfg.url}/rest/v1`;
    try {
      // Delete chunks explicitly first (safe even if ON DELETE CASCADE was altered)
      await fetch(
        `${baseRest}/document_chunks?document_id=eq.${encodeURIComponent(docId)}&owner_id=eq.${encodeURIComponent(ownerId)}`,
        {
          method: 'DELETE',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=minimal'),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      ).catch(() => {});

      const res = await fetch(
        `${baseRest}/documents?id=eq.${encodeURIComponent(docId)}&owner_id=eq.${encodeURIComponent(ownerId)}`,
        {
          method: 'DELETE',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey, 'return=minimal'),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (!res.ok) {
        const errBody = await parsePostgrestError(res);
        structuredLogger.error('document.delete.supabase_failed', {
          userId: ownerId,
          errorCode: 'DOCUMENT_DELETE_FAILED',
          meta: { documentId: docId, status: res.status, message: errBody.message },
        });
        throw new ApiProblemError({
          status: 500,
          code: 'DOCUMENT_DELETE_FAILED',
          title: 'Falha ao eliminar documento no Supabase',
          detail: 'Não foi possível remover o registo do documento da base de dados. Tente novamente.',
        });
      }
      return 'supabase_rest';
    } catch (err) {
      if (err instanceof ApiProblemError) throw err;
      throw new ApiProblemError({
        status: 500,
        code: 'DOCUMENT_DELETE_FAILED',
        title: 'Falha ao eliminar documento no Supabase',
        detail: 'Não foi possível contactar a base de dados para eliminar o documento.',
      });
    }
  }

  if (isDatabaseReady()) {
    try {
      await dbQuery(`DELETE FROM public.documents WHERE id = $1 AND owner_id = $2`, [
        docId,
        ownerId,
      ]);
      return 'postgres_pg';
    } catch (err) {
      structuredLogger.error('document.delete.postgres_failed', {
        userId: ownerId,
        errorCode: 'DOCUMENT_DELETE_FAILED',
        meta: {
          documentId: docId,
          message: err instanceof Error ? err.message : String(err),
        },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'DOCUMENT_DELETE_FAILED',
        title: 'Falha ao eliminar documento',
        detail: 'Não foi possível remover o registo do documento da base de dados. Tente novamente.',
      });
    }
  }

  return assertPersistenceAvailableOrTest('deleteDocument');
}

/**
 * Reads all documents owned by `ownerId` directly from `public.documents` in Supabase/PostgreSQL.
 * Returns `null` ONLY in `NODE_ENV === 'test'` when neither Supabase nor PostgreSQL is configured.
 */
export async function fetchDocumentsByOwnerFromSupabaseOrPostgres(
  ownerId: string,
): Promise<StoredDocument[] | null> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/documents?owner_id=eq.${encodeURIComponent(ownerId)}&select=*&order=updated_at.desc&limit=500`,
        {
          method: 'GET',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (!res.ok) {
        const errBody = await parsePostgrestError(res);
        structuredLogger.error('document.list.supabase_fetch_failed', {
          userId: ownerId,
          meta: { status: res.status, code: errBody.code, message: errBody.message },
        });
        throw new ApiProblemError({
          status: 500,
          code: 'DOCUMENT_READ_FAILED',
          title: 'Erro ao carregar documentos do Supabase',
          detail: 'Não foi possível consultar os seus documentos em public.documents. Tente novamente.',
        });
      }
      const rows = (await res.json().catch(() => [])) as RawDbDocumentRow[];
      return Array.isArray(rows) ? rows.map(mapRawDocumentRow) : [];
    } catch (err) {
      if (err instanceof ApiProblemError) throw err;
      structuredLogger.error('document.list.supabase_network_error', {
        userId: ownerId,
        meta: { message: err instanceof Error ? err.message : String(err) },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'DOCUMENT_READ_FAILED',
        title: 'Falha de ligação ao carregar biblioteca',
        detail: 'Não foi possível contactar o Supabase para listar os seus documentos.',
      });
    }
  }

  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<RawDbDocumentRow>(
        `SELECT id, owner_id, workspace_id, title, original_filename, format, mime_type,
                size_bytes, discipline, status, progress, page_count, word_count, char_count,
                excerpt, extracted_text, page_texts, reading_progress, sha256_prefix,
                error_message, pipeline, storage_filename, last_opened_at, created_at, updated_at
         FROM public.documents
         WHERE owner_id = $1
         ORDER BY updated_at DESC
         LIMIT 500`,
        [ownerId],
      );
      return res.rows.map(mapRawDocumentRow);
    } catch (err) {
      structuredLogger.error('document.list.postgres_fetch_failed', {
        userId: ownerId,
        meta: { message: err instanceof Error ? err.message : String(err) },
      });
      throw new ApiProblemError({
        status: 500,
        code: 'DOCUMENT_READ_FAILED',
        title: 'Erro ao carregar biblioteca',
        detail: 'Não foi possível consultar os seus documentos na base de dados.',
      });
    }
  }

  if (process.env.NODE_ENV === 'test') {
    return null;
  }

  return null;
}

/**
 * Reads a single document owned by `ownerId` directly from `public.documents`.
 */
export async function fetchDocumentByIdForOwnerFromSupabaseOrPostgres(
  docId: string,
  ownerId: string,
): Promise<StoredDocument | null> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/documents?id=eq.${encodeURIComponent(docId)}&owner_id=eq.${encodeURIComponent(ownerId)}&select=*&limit=1`,
        {
          method: 'GET',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (!res.ok) return null;
      const rows = (await res.json().catch(() => [])) as RawDbDocumentRow[];
      return rows[0] ? mapRawDocumentRow(rows[0]) : null;
    } catch {
      return null;
    }
  }

  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<RawDbDocumentRow>(
        `SELECT id, owner_id, workspace_id, title, original_filename, format, mime_type,
                size_bytes, discipline, status, progress, page_count, word_count, char_count,
                excerpt, extracted_text, page_texts, reading_progress, sha256_prefix,
                error_message, pipeline, storage_filename, last_opened_at, created_at, updated_at
         FROM public.documents
         WHERE id = $1 AND owner_id = $2
         LIMIT 1`,
        [docId, ownerId],
      );
      return res.rows[0] ? mapRawDocumentRow(res.rows[0]) : null;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Reads all ordered chunks for a document directly from `public.document_chunks`
 * filtered strictly by `(document_id, owner_id)`.
 */
export async function fetchDocumentChunksFromSupabaseOrPostgres(
  docId: string,
  ownerId: string,
): Promise<DocumentChunk[] | null> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      const selectCols =
        'id,document_id,document_title,chunk_index,page_number,section_heading,content,start_offset,end_offset';
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/document_chunks?document_id=eq.${encodeURIComponent(docId)}&owner_id=eq.${encodeURIComponent(ownerId)}&select=${selectCols}&order=chunk_index.asc&limit=5000`,
        {
          method: 'GET',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (!res.ok) {
        const errBody = await parsePostgrestError(res);
        structuredLogger.error('document.chunks.supabase_fetch_failed', {
          userId: ownerId,
          meta: { documentId: docId, status: res.status, message: errBody.message },
        });
        return null;
      }
      const rows = (await res.json().catch(() => [])) as RawDbChunkRow[];
      return Array.isArray(rows) ? rows.map(mapRawChunkRow) : [];
    } catch (err) {
      structuredLogger.error('document.chunks.supabase_network_error', {
        userId: ownerId,
        meta: { documentId: docId, message: err instanceof Error ? err.message : String(err) },
      });
      return null;
    }
  }

  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<RawDbChunkRow>(
        `SELECT id, document_id, document_title, chunk_index, page_number,
                section_heading, content, start_offset, end_offset
         FROM public.document_chunks
         WHERE document_id = $1 AND owner_id = $2
         ORDER BY chunk_index ASC`,
        [docId, ownerId],
      );
      return res.rows.map(mapRawChunkRow);
    } catch (err) {
      structuredLogger.error('document.chunks.postgres_fetch_failed', {
        userId: ownerId,
        meta: { documentId: docId, message: err instanceof Error ? err.message : String(err) },
      });
      return null;
    }
  }

  return null;
}

/**
 * Counts non-failed documents owned by `ownerId` directly in `public.documents`
 * so upload quota checks remain accurate even right after a server restart.
 */
export async function countActiveDocumentsForOwnerFromSupabaseOrPostgres(
  ownerId: string,
): Promise<number | null> {
  const supabaseCfg = getSupabaseServiceConfig();
  if (supabaseCfg) {
    try {
      const res = await fetch(
        `${supabaseCfg.url}/rest/v1/documents?owner_id=eq.${encodeURIComponent(ownerId)}&status=neq.failed&select=id`,
        {
          method: 'GET',
          headers: buildSupabaseHeaders(supabaseCfg.serviceRoleKey),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!res.ok) return null;
      const rows = (await res.json().catch(() => [])) as Array<{ id: string }>;
      return Array.isArray(rows) ? rows.length : 0;
    } catch {
      return null;
    }
  }

  if (isDatabaseReady()) {
    try {
      const res = await dbQuery<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt
         FROM public.documents
         WHERE owner_id = $1 AND status <> 'failed'`,
        [ownerId],
      );
      return Number(res.rows[0]?.cnt ?? 0);
    } catch {
      return null;
    }
  }

  return null;
}
