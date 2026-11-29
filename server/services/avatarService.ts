import path from 'node:path';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import {
  deleteStorageObject,
  getStorageObject,
  putStorageObject,
} from './storageService.ts';

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

const SAFE_AVATAR_FILENAME_RE = /^avatar_[a-zA-Z0-9_-]{4,80}\.(png|jpg|webp)$/;

function validateAvatarFilename(filename: string): string {
  if (!SAFE_AVATAR_FILENAME_RE.test(filename)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_AVATAR_FILENAME',
      title: 'Nome de ficheiro inválido',
      detail: 'O identificador do avatar solicitado não é válido.',
    });
  }
  return filename;
}

/**
 * Validate real image binary signature (magic bytes) rather than trusting client MIME header alone.
 */
function detectVerifiedImageFormat(buffer: Buffer): { ext: 'png' | 'jpg' | 'webp'; mime: string } | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export async function saveUserAvatarFile(
  userId: string,
  buffer: Buffer,
  previousAvatarUrl?: string | null,
): Promise<{ avatarUrl: string; filename: string; mimeType: string }> {
  if (!buffer || buffer.length === 0) {
    throw new ApiProblemError({
      status: 400,
      code: 'EMPTY_AVATAR_FILE',
      title: 'Imagem vazia',
      detail: 'Seleccione um ficheiro de imagem PNG, JPEG ou WebP.',
    });
  }
  if (buffer.length > MAX_AVATAR_BYTES) {
    throw new ApiProblemError({
      status: 413,
      code: 'AVATAR_TOO_LARGE',
      title: 'Imagem demasiado grande',
      detail: 'A fotografia de perfil deve ter no máximo 2 MB.',
    });
  }

  const verified = detectVerifiedImageFormat(buffer);
  if (!verified) {
    throw new ApiProblemError({
      status: 400,
      code: 'UNSUPPORTED_AVATAR_FORMAT',
      title: 'Formato de imagem não suportado',
      detail: 'Apenas imagens PNG, JPG ou WebP válidas são aceites.',
    });
  }

  const safeUserSlug = userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'user';
  const filename = validateAvatarFilename(`avatar_${safeUserSlug}_${Date.now()}.${verified.ext}`);

  await putStorageObject({
    bucket: 'avatars',
    objectKey: filename,
    buffer,
    contentType: verified.mime,
  });

  // Clean up previous custom avatar file safely if present
  if (previousAvatarUrl) {
    await deleteUserAvatarFileByUrl(previousAvatarUrl);
  }

  return {
    avatarUrl: `/api/v1/avatars/${filename}`,
    filename,
    mimeType: verified.mime,
  };
}

export async function deleteUserAvatarFileByUrl(
  avatarUrl: string | null | undefined,
): Promise<void> {
  if (!avatarUrl || !avatarUrl.startsWith('/api/v1/avatars/')) return;
  const filename = avatarUrl.slice('/api/v1/avatars/'.length).split('?')[0];
  if (!SAFE_AVATAR_FILENAME_RE.test(filename)) return;
  try {
    await deleteStorageObject({
      bucket: 'avatars',
      objectKey: filename,
    });
  } catch {
    // Best-effort cleanup
  }
}

export async function resolveUserAvatarFile(
  filename: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const safeName = validateAvatarFilename(filename);
  const buffer = await getStorageObject({
    bucket: 'avatars',
    objectKey: safeName,
  });
  if (!buffer) return null;
  const ext = path.extname(safeName).toLowerCase();
  const mimeType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return { buffer, mimeType };
}
