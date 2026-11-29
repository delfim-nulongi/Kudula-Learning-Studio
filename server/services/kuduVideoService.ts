import fs from 'node:fs';
import path from 'node:path';
import type { KuduVideoAssetItem, KuduVideoCatalogResponse } from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';

const KUDU_VIDEOS_DIR = path.resolve(process.cwd(), '.kudula-data', 'kudu-videos');
export const MAX_KUDU_VIDEO_BYTES = 8 * 1024 * 1024; // 8 MB per short 3s-4s state clip

export const KUDU_CANONICAL_STATE_IDS = [
  'WELCOME',
  'ACTIVE_LISTENING',
  'SOCRATIC_REFLECTION',
  'CELEBRATION',
  'GENTLE_GUIDANCE',
  'COGNITIVE_ALERT',
  'RESTING_ZEN',
  'DIALECTICAL_CHALLENGE',
  'DISCOVERY',
  'EPISTEMIC_RIGOUR',
  'SILENT_MENTOR',
  'CERTIFIED_PRIDE',
] as const;

export type ValidKuduStateId = (typeof KUDU_CANONICAL_STATE_IDS)[number];

const VALID_STATE_SET = new Set<string>(KUDU_CANONICAL_STATE_IDS);

function ensureVideosDir(): void {
  if (!fs.existsSync(KUDU_VIDEOS_DIR)) {
    fs.mkdirSync(KUDU_VIDEOS_DIR, { recursive: true });
  }
}

export function assertValidKuduStateId(raw: string): ValidKuduStateId {
  const normalized = (raw ?? '').trim().toUpperCase();
  if (!VALID_STATE_SET.has(normalized)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_KUDU_STATE',
      title: 'Estado KUDU inválido',
      detail: `O estado "${raw}" não pertence aos 12 estados canónicos do KUDU.`,
    });
  }
  return normalized as ValidKuduStateId;
}

function resolveConfinedVideoPath(stateId: ValidKuduStateId, ext: 'mp4' | 'webm'): string {
  const resolved = path.resolve(KUDU_VIDEOS_DIR, `${stateId}.${ext}`);
  if (!resolved.startsWith(KUDU_VIDEOS_DIR + path.sep)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_VIDEO_PATH',
      title: 'Caminho de vídeo inválido',
      detail: 'Caminho fora do directório permitido.',
    });
  }
  return resolved;
}

/**
 * Validate binary container signature for MP4 (ISO BMFF `ftyp`) or WebM (EBML header).
 */
function detectVerifiedVideoFormat(buffer: Buffer): { ext: 'mp4' | 'webm'; mimeType: string } | null {
  if (buffer.length < 16) return null;
  // MP4 / ISO BMFF: bytes 4..7 === 'ftyp'
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { ext: 'mp4', mimeType: 'video/mp4' };
  }
  // WebM / Matroska EBML header: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { ext: 'webm', mimeType: 'video/webm' };
  }
  return null;
}

export function resolveKuduStateVideoFile(
  rawStateId: string,
): { stateId: ValidKuduStateId; filePath: string; mimeType: string; sizeBytes: number; updatedAt: string } | null {
  const stateId = assertValidKuduStateId(rawStateId);
  for (const candidate of [
    { ext: 'mp4' as const, mimeType: 'video/mp4' },
    { ext: 'webm' as const, mimeType: 'video/webm' },
  ]) {
    const filePath = resolveConfinedVideoPath(stateId, candidate.ext);
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      return {
        stateId,
        filePath,
        mimeType: candidate.mimeType,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    }
  }
  return null;
}

export function listKuduVideoCatalog(): KuduVideoCatalogResponse {
  ensureVideosDir();
  const items: KuduVideoAssetItem[] = KUDU_CANONICAL_STATE_IDS.map((stateId) => {
    const found = resolveKuduStateVideoFile(stateId);
    if (!found) {
      return {
        stateId,
        status: 'missing',
        videoUrl: null,
        mimeType: null,
        fileSizeBytes: null,
        updatedAt: null,
      };
    }
    const cacheBust = encodeURIComponent(found.updatedAt);
    return {
      stateId,
      status: 'ready',
      videoUrl: `/api/v1/kudu/videos/${stateId}/media?v=${cacheBust}`,
      mimeType: found.mimeType,
      fileSizeBytes: found.sizeBytes,
      updatedAt: found.updatedAt,
    };
  });

  return {
    items,
    readyCount: items.filter((item) => item.status === 'ready').length,
    totalStates: items.length,
  };
}

export function saveKuduStateVideo(rawStateId: string, buffer: Buffer): KuduVideoAssetItem {
  const stateId = assertValidKuduStateId(rawStateId);
  if (!buffer || buffer.length === 0) {
    throw new ApiProblemError({
      status: 400,
      code: 'EMPTY_VIDEO_FILE',
      title: 'Vídeo vazio',
      detail: 'Envie um clipe curto em formato MP4 ou WebM (até 8 MB).',
    });
  }
  if (buffer.length > MAX_KUDU_VIDEO_BYTES) {
    throw new ApiProblemError({
      status: 413,
      code: 'VIDEO_TOO_LARGE',
      title: 'Clipe de vídeo demasiado grande',
      detail: 'Cada clipe comportamental do KUDU deve ter no máximo 8 MB.',
    });
  }

  const verified = detectVerifiedVideoFormat(buffer);
  if (!verified) {
    throw new ApiProblemError({
      status: 400,
      code: 'UNSUPPORTED_VIDEO_FORMAT',
      title: 'Formato de vídeo não suportado',
      detail: 'Apenas ficheiros MP4 ou WebM válidos são suportados para os clipes do KUDU.',
    });
  }

  ensureVideosDir();
  // Remove alternate extension if replacing (e.g., webm -> mp4)
  for (const ext of ['mp4', 'webm'] as const) {
    const existing = resolveConfinedVideoPath(stateId, ext);
    if (fs.existsSync(existing)) {
      fs.unlinkSync(existing);
    }
  }

  const targetPath = resolveConfinedVideoPath(stateId, verified.ext);
  fs.writeFileSync(targetPath, buffer);
  const stat = fs.statSync(targetPath);
  const updatedAt = stat.mtime.toISOString();

  return {
    stateId,
    status: 'ready',
    videoUrl: `/api/v1/kudu/videos/${stateId}/media?v=${encodeURIComponent(updatedAt)}`,
    mimeType: verified.mimeType,
    fileSizeBytes: stat.size,
    updatedAt,
  };
}

export function deleteKuduStateVideo(rawStateId: string): { stateId: ValidKuduStateId; deleted: boolean } {
  const stateId = assertValidKuduStateId(rawStateId);
  let deleted = false;
  for (const ext of ['mp4', 'webm'] as const) {
    const existing = resolveConfinedVideoPath(stateId, ext);
    if (fs.existsSync(existing)) {
      fs.unlinkSync(existing);
      deleted = true;
    }
  }
  return { stateId, deleted };
}
