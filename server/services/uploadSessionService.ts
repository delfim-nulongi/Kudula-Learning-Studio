/**
 * Kudula Resumable Chunked Upload Session Service
 * Enables fast, proxy-safe document uploads (PDF, Excel, PowerPoint, TXT up to 25 MB)
 * over small JSON chunks (~384 KB binary each), eliminating multipart/form-data proxy
 * interception, Cloud Run body-size resets, and browser file-lock errors.
 *
 * Security invariants:
 * - Strict owner isolation (every chunk/complete/abort checks session.ownerId === req.authUser.id)
 * - Server-generated upload IDs confined strictly inside .kudula-data/tmp-uploads/
 * - Cumulative byte & chunk bounds validated on every write
 * - Automatic TTL cleanup of expired or aborted sessions
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { LibraryDocument } from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import {
  MAX_DOCUMENT_BYTES,
  normalizeUploadedFilename,
  uploadDocumentFile,
} from './documentService.ts';

export const RECOMMENDED_UPLOAD_CHUNK_BYTES = 384 * 1024; // 384 KB raw (~512 KB base64 JSON)
export const MAX_UPLOAD_CHUNK_BYTES = 768 * 1024; // 768 KB safety ceiling per chunk
const MAX_CHUNKS_PER_UPLOAD = Math.ceil(MAX_DOCUMENT_BYTES / (64 * 1024)) + 4;
const SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ACTIVE_SESSIONS_PER_USER = 8;

const TMP_UPLOADS_DIR = path.resolve(process.cwd(), '.kudula-data', 'tmp-uploads');

interface ChunkUploadSession {
  id: string;
  ownerId: string;
  workspaceId: string;
  originalFilename: string;
  mimeType: string;
  discipline: string;
  title?: string;
  simulateError: boolean;
  totalBytes: number;
  totalChunks: number;
  receivedChunkBytes: Map<number, number>;
  createdAtMs: number;
  updatedAtMs: number;
}

const activeSessions = new Map<string, ChunkUploadSession>();

function ensureTmpDir(): void {
  fs.mkdirSync(TMP_UPLOADS_DIR, { recursive: true });
}

function resolveSessionDir(uploadId: string): string {
  const safeId = path.basename(uploadId);
  if (!/^upl_[a-f0-9]{16,32}$/.test(safeId)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_UPLOAD_ID',
      title: 'Sessão de carregamento inválida',
      detail: 'Identificador de sessão de envio inválido.',
    });
  }
  const resolved = path.resolve(TMP_UPLOADS_DIR, safeId);
  if (!resolved.startsWith(TMP_UPLOADS_DIR + path.sep)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_UPLOAD_PATH',
      title: 'Caminho de carregamento inválido',
      detail: 'Não foi possível validar o directório temporário de carregamento.',
    });
  }
  return resolved;
}

function resolveChunkFilePath(uploadId: string, chunkIndex: number): string {
  const sessionDir = resolveSessionDir(uploadId);
  const chunkName = `chunk_${String(chunkIndex).padStart(5, '0')}.bin`;
  const resolved = path.resolve(sessionDir, chunkName);
  if (!resolved.startsWith(sessionDir + path.sep)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_CHUNK_PATH',
      title: 'Índice de bloco inválido',
      detail: 'Não foi possível validar o caminho do bloco enviado.',
    });
  }
  return resolved;
}

function cleanupSessionDisk(uploadId: string): void {
  try {
    const dir = resolveSessionDir(uploadId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  } catch {
    // Non-fatal cleanup error
  }
}

function sweepExpiredSessions(): void {
  const now = Date.now();
  for (const [id, session] of activeSessions.entries()) {
    if (now - session.updatedAtMs > SESSION_TTL_MS) {
      activeSessions.delete(id);
      cleanupSessionDisk(id);
    }
  }
}

function getOwnedSession(uploadId: string, ownerId: string): ChunkUploadSession {
  sweepExpiredSessions();
  const session = activeSessions.get(uploadId);
  if (!session || session.ownerId !== ownerId) {
    throw new ApiProblemError({
      status: 404,
      code: 'UPLOAD_SESSION_NOT_FOUND',
      title: 'Sessão de envio expirada ou inexistente',
      detail:
        'A sessão de carregamento em blocos expirou ou não pertence à sua conta. Tente enviar o ficheiro novamente.',
    });
  }
  return session;
}

export function initChunkedUploadSession(input: {
  ownerId: string;
  workspaceId: string;
  originalFilename: string;
  mimeType: string;
  totalBytes: number;
  totalChunks: number;
  discipline?: string;
  title?: string;
  simulateError?: boolean;
}): {
  uploadId: string;
  chunkSizeBytes: number;
  totalChunks: number;
  expiresInMs: number;
} {
  sweepExpiredSessions();

  if (!Number.isFinite(input.totalBytes) || input.totalBytes <= 0) {
    throw new ApiProblemError({
      status: 400,
      code: 'EMPTY_FILE',
      title: 'Ficheiro vazio',
      detail: 'O ficheiro seleccionado está vazio (0 bytes) e não pode ser importado.',
    });
  }

  if (input.totalBytes > MAX_DOCUMENT_BYTES) {
    const maxMb = Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024));
    throw new ApiProblemError({
      status: 413,
      code: 'FILE_TOO_LARGE',
      title: `Ficheiro excede ${maxMb} MB`,
      detail: `O ficheiro ultrapassa o limite máximo permitido de ${maxMb} MB por documento.`,
    });
  }

  if (
    !Number.isInteger(input.totalChunks) ||
    input.totalChunks < 1 ||
    input.totalChunks > MAX_CHUNKS_PER_UPLOAD
  ) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_CHUNK_COUNT',
      title: 'Número de blocos inválido',
      detail: 'A segmentação do ficheiro para envio não é válida.',
    });
  }

  // Enforce per-user active session cap by evicting oldest stale session if needed
  const userSessions = Array.from(activeSessions.values())
    .filter((s) => s.ownerId === input.ownerId)
    .sort((a, b) => a.updatedAtMs - b.updatedAtMs);
  while (userSessions.length >= MAX_ACTIVE_SESSIONS_PER_USER) {
    const oldest = userSessions.shift();
    if (oldest) {
      activeSessions.delete(oldest.id);
      cleanupSessionDisk(oldest.id);
    }
  }

  const uploadId = `upl_${crypto.randomBytes(12).toString('hex')}`;
  ensureTmpDir();
  const sessionDir = resolveSessionDir(uploadId);
  fs.mkdirSync(sessionDir, { recursive: true });

  const now = Date.now();
  const normalizedFilename = normalizeUploadedFilename(input.originalFilename);

  const session: ChunkUploadSession = {
    id: uploadId,
    ownerId: input.ownerId,
    workspaceId: input.workspaceId,
    originalFilename: normalizedFilename,
    mimeType: input.mimeType || 'application/octet-stream',
    discipline: input.discipline?.trim().slice(0, 64) || 'Geral',
    title: input.title?.trim().slice(0, 120) || undefined,
    simulateError: Boolean(input.simulateError),
    totalBytes: input.totalBytes,
    totalChunks: input.totalChunks,
    receivedChunkBytes: new Map(),
    createdAtMs: now,
    updatedAtMs: now,
  };

  activeSessions.set(uploadId, session);

  return {
    uploadId,
    chunkSizeBytes: RECOMMENDED_UPLOAD_CHUNK_BYTES,
    totalChunks: session.totalChunks,
    expiresInMs: SESSION_TTL_MS,
  };
}

export function appendChunkToUploadSession(input: {
  uploadId: string;
  ownerId: string;
  chunkIndex: number;
  dataBase64: string;
}): {
  uploadId: string;
  chunkIndex: number;
  chunkBytes: number;
  receivedChunks: number;
  totalChunks: number;
} {
  const session = getOwnedSession(input.uploadId, input.ownerId);

  if (
    !Number.isInteger(input.chunkIndex) ||
    input.chunkIndex < 0 ||
    input.chunkIndex >= session.totalChunks
  ) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_CHUNK_INDEX',
      title: 'Bloco fora do intervalo',
      detail: `O índice do bloco (${input.chunkIndex}) é inválido para este ficheiro.`,
    });
  }

  const cleanedB64 = input.dataBase64.trim();
  if (!cleanedB64) {
    throw new ApiProblemError({
      status: 400,
      code: 'EMPTY_CHUNK',
      title: 'Bloco vazio',
      detail: 'O bloco de dados enviado está vazio.',
    });
  }

  const chunkBuffer = Buffer.from(cleanedB64, 'base64');
  if (chunkBuffer.length === 0) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_CHUNK_BASE64',
      title: 'Bloco de dados inválido',
      detail: 'Não foi possível descodificar os bytes do bloco enviado.',
    });
  }

  if (chunkBuffer.length > MAX_UPLOAD_CHUNK_BYTES) {
    throw new ApiProblemError({
      status: 413,
      code: 'CHUNK_TOO_LARGE',
      title: 'Bloco demasiado grande',
      detail: 'Um bloco excedeu o limite máximo por pedido.',
    });
  }

  // Check cumulative size excluding any prior write of this exact chunkIndex (idempotent retry safe)
  let existingOtherBytes = 0;
  for (const [idx, size] of session.receivedChunkBytes.entries()) {
    if (idx !== input.chunkIndex) existingOtherBytes += size;
  }
  if (existingOtherBytes + chunkBuffer.length > MAX_DOCUMENT_BYTES) {
    throw new ApiProblemError({
      status: 413,
      code: 'FILE_TOO_LARGE',
      title: 'Ficheiro excede 25 MB',
      detail: 'O volume acumulado de blocos ultrapassa o limite máximo de 25 MB.',
    });
  }

  const chunkPath = resolveChunkFilePath(session.id, input.chunkIndex);
  fs.writeFileSync(chunkPath, chunkBuffer);
  session.receivedChunkBytes.set(input.chunkIndex, chunkBuffer.length);
  session.updatedAtMs = Date.now();

  return {
    uploadId: session.id,
    chunkIndex: input.chunkIndex,
    chunkBytes: chunkBuffer.length,
    receivedChunks: session.receivedChunkBytes.size,
    totalChunks: session.totalChunks,
  };
}

export async function completeChunkedUploadSession(input: {
  uploadId: string;
  ownerId: string;
}): Promise<LibraryDocument> {
  const session = getOwnedSession(input.uploadId, input.ownerId);

  if (session.receivedChunkBytes.size < session.totalChunks) {
    const missing: number[] = [];
    for (let i = 0; i < session.totalChunks; i++) {
      if (!session.receivedChunkBytes.has(i)) missing.push(i);
    }
    throw new ApiProblemError({
      status: 400,
      code: 'INCOMPLETE_UPLOAD',
      title: 'Carregamento incompleto',
      detail: `Faltam ${missing.length} bloco(s) para completar o ficheiro "${session.originalFilename}". Tente novamente.`,
    });
  }

  try {
    const parts: Buffer[] = [];
    let assembledBytes = 0;
    for (let i = 0; i < session.totalChunks; i++) {
      const chunkPath = resolveChunkFilePath(session.id, i);
      if (!fs.existsSync(chunkPath)) {
        throw new ApiProblemError({
          status: 400,
          code: 'MISSING_CHUNK_FILE',
          title: 'Bloco temporário indisponível',
          detail: 'Um dos blocos temporários não foi encontrado em disco. Reenvie o ficheiro.',
        });
      }
      const part = fs.readFileSync(chunkPath);
      assembledBytes += part.length;
      if (assembledBytes > MAX_DOCUMENT_BYTES) {
        throw new ApiProblemError({
          status: 413,
          code: 'FILE_TOO_LARGE',
          title: 'Ficheiro excede 25 MB',
          detail: 'O ficheiro montado excede o limite de 25 MB.',
        });
      }
      parts.push(part);
    }

    const fullBuffer = Buffer.concat(parts, assembledBytes);

    return await uploadDocumentFile({
      ownerId: session.ownerId,
      workspaceId: session.workspaceId,
      buffer: fullBuffer,
      originalFilename: session.originalFilename,
      mimeType: session.mimeType,
      discipline: session.discipline,
      title: session.title,
      simulateError: session.simulateError,
    });
  } finally {
    activeSessions.delete(session.id);
    cleanupSessionDisk(session.id);
  }
}

export function abortChunkedUploadSession(uploadId: string, ownerId: string): { aborted: boolean } {
  const session = activeSessions.get(uploadId);
  if (session && session.ownerId === ownerId) {
    activeSessions.delete(uploadId);
    cleanupSessionDisk(uploadId);
    return { aborted: true };
  }
  return { aborted: false };
}
