/**
 * Kudula File Storage Abstraction (Supabase Storage + Automatic Local Fallback)
 *
 * Exclusively server-side: uses process.env.SUPABASE_URL and
 * process.env.SUPABASE_SERVICE_ROLE_KEY to store:
 * - Uploaded Smart Library documents in the private `documents` bucket
 * - User profile avatars in the `avatars` bucket
 *
 * Automatically falls back to confined local disk storage (.kudula-data/) ONLY
 * when SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { assertSafeExternalUrl } from './urlSafety.ts';

export type StorageBucketName = 'documents' | 'avatars' | 'payment-proofs';

const BUCKET_CONFIG: Record<StorageBucketName, { isPublic: boolean; localSubdir: string }> = {
  documents: { isPublic: false, localSubdir: 'uploads' },
  avatars: { isPublic: false, localSubdir: 'avatars' },
  'payment-proofs': { isPublic: false, localSubdir: 'payment-proofs' },
};

const DATA_ROOT = path.resolve(process.cwd(), '.kudula-data');
const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]{1,160}$/;
const STORAGE_TIMEOUT_MS = 30_000;

const ensuredBuckets = new Set<StorageBucketName>();

interface SupabaseStorageConfig {
  baseUrl: string;
  serviceRoleKey: string;
}

function resolveSupabaseStorageConfig(): SupabaseStorageConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (
    !rawUrl ||
    !rawKey ||
    rawUrl === 'MY_SUPABASE_URL' ||
    rawKey === 'MY_SUPABASE_SERVICE_ROLE_KEY'
  ) {
    return null;
  }

  try {
    const parsed = assertSafeExternalUrl(rawUrl, { allowLocalHttpInDev: true });
    let baseUrl = parsed.origin + parsed.pathname.replace(/\/+$/, '');

    // Handle accidental Supabase dashboard URL: https://supabase.com/dashboard/project/<ref>
    if (parsed.hostname === 'supabase.com') {
      const match = parsed.pathname.match(/\/dashboard\/project\/([a-z0-9_-]+)/i);
      if (match?.[1]) {
        baseUrl = `https://${match[1]}.supabase.co`;
      }
    } else if (parsed.hostname.endsWith('.storage.supabase.co')) {
      // Handle S3 endpoint host: https://<ref>.storage.supabase.co/storage/v1/s3 -> https://<ref>.supabase.co
      const normalizedHost = parsed.hostname.replace(/\.storage\.supabase\.co$/i, '.supabase.co');
      baseUrl = `${parsed.protocol}//${normalizedHost}`;
    } else if (
      parsed.hostname.endsWith('.supabase.co') ||
      parsed.hostname.endsWith('.supabase.in')
    ) {
      // Standard Supabase project host always serves Storage API at origin + /storage/v1/...
      baseUrl = parsed.origin;
    } else {
      // Custom self-hosted Supabase URL: strip trailing /storage/v1 or /rest/v1 if appended
      baseUrl = baseUrl.replace(/\/(storage|rest)\/v1(\/.*)?$/i, '').replace(/\/+$/, '');
    }

    // Re-verify final normalized URL against SSRF / metadata endpoints
    assertSafeExternalUrl(baseUrl, { allowLocalHttpInDev: true });

    return {
      baseUrl,
      serviceRoleKey: rawKey,
    };
  } catch {
    return null;
  }
}

export function isSupabaseStorageConfigured(): boolean {
  return resolveSupabaseStorageConfig() !== null;
}

export function getStorageMode(): 'supabase' | 'local' {
  return isSupabaseStorageConfigured() ? 'supabase' : 'local';
}

/**
 * Validates and normalizes a storage object key (1..3 safe segments, no traversal).
 */
function normalizeSafeObjectKey(objectKey: string): string {
  const trimmed = objectKey.replace(/^\/+|\/+$/g, '');
  const segments = trimmed.split('/').filter(Boolean);
  if (segments.length === 0 || segments.length > 3) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_STORAGE_KEY',
      title: 'Identificador de ficheiro inválido',
      detail: 'A chave de armazenamento solicitada não é válida.',
    });
  }
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || !SAFE_SEGMENT_RE.test(seg)) {
      throw new ApiProblemError({
        status: 400,
        code: 'INVALID_STORAGE_KEY',
        title: 'Identificador de ficheiro inválido',
        detail: 'A chave de armazenamento contém caracteres não permitidos.',
      });
    }
  }
  return segments.join('/');
}

function encodeObjectKeyForUrl(safeKey: string): string {
  return safeKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function getLocalBucketDir(bucket: StorageBucketName): string {
  return path.resolve(DATA_ROOT, BUCKET_CONFIG[bucket].localSubdir);
}

/**
 * Resolves a confined local filesystem path for fallback mode, strictly enforcing
 * the directory boundary via path.resolve + path.sep.
 */
function resolveConfinedLocalPath(bucket: StorageBucketName, safeKey: string): string {
  const baseDir = getLocalBucketDir(bucket);
  const flatFilename = path.basename(safeKey);
  if (!SAFE_SEGMENT_RE.test(flatFilename) || flatFilename === '.' || flatFilename === '..') {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_STORAGE_PATH',
      title: 'Caminho de ficheiro inválido',
      detail: 'Não foi possível validar o nome do ficheiro local.',
    });
  }
  const resolved = path.resolve(baseDir, flatFilename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_STORAGE_PATH',
      title: 'Caminho de ficheiro inválido',
      detail: 'Caminho fora do directório de armazenamento permitido.',
    });
  }
  return resolved;
}

function buildAuthHeaders(
  cfg: SupabaseStorageConfig,
  extra?: Record<string, string>,
): Record<string, string> {
  return {
    Authorization: `Bearer ${cfg.serviceRoleKey}`,
    apikey: cfg.serviceRoleKey,
    ...(extra ?? {}),
  };
}

/**
 * Ensures the target bucket exists in Supabase Storage (idempotent).
 * Never alters visibility of an already-existing bucket created by the project owner.
 */
export async function ensureSupabaseBucket(bucket: StorageBucketName): Promise<boolean> {
  const cfg = resolveSupabaseStorageConfig();
  if (!cfg) return false;
  if (ensuredBuckets.has(bucket)) return true;

  try {
    const checkRes = await fetch(
      `${cfg.baseUrl}/storage/v1/bucket/${encodeURIComponent(bucket)}`,
      {
        method: 'GET',
        headers: buildAuthHeaders(cfg),
        signal: AbortSignal.timeout(15_000),
      },
    );

    if (checkRes.ok) {
      ensuredBuckets.add(bucket);
      return true;
    }

    // Attempt to create the bucket if missing (private for documents)
    const createRes = await fetch(`${cfg.baseUrl}/storage/v1/bucket`, {
      method: 'POST',
      headers: buildAuthHeaders(cfg, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        id: bucket,
        name: bucket,
        public: BUCKET_CONFIG[bucket].isPublic,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (createRes.ok || createRes.status === 409) {
      ensuredBuckets.add(bucket);
      return true;
    }

    const detail = await createRes.text().catch(() => '');
    if (/already exists|duplicate/i.test(detail)) {
      ensuredBuckets.add(bucket);
      return true;
    }

    console.warn(
      `[Kudula Storage] Não foi possível verificar/criar o bucket "${bucket}" (HTTP ${createRes.status}).`,
    );
    return false;
  } catch (err) {
    console.warn(
      `[Kudula Storage] Falha de ligação ao verificar bucket "${bucket}":`,
      err instanceof Error ? err.message : String(err),
    );
    return false;
  }
}

/**
 * Called at server boot to log active storage backend and pre-verify buckets when configured.
 */
export async function initializeStorageBackend(): Promise<{
  mode: 'supabase' | 'local';
  bucketsReady: Record<StorageBucketName, boolean>;
}> {
  if (!isSupabaseStorageConfigured()) {
    console.log(
      '[Kudula Storage] SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY não definidas; a usar armazenamento local (.kudula-data/) como fallback.',
    );
    return {
      mode: 'local',
      bucketsReady: { documents: true, avatars: true, 'payment-proofs': true },
    };
  }

  const [documentsReady, avatarsReady, paymentProofsReady] = await Promise.all([
    ensureSupabaseBucket('documents'),
    ensureSupabaseBucket('avatars'),
    ensureSupabaseBucket('payment-proofs'),
  ]);

  console.log(
    `[Kudula Storage] Supabase Storage activo (documents=${documentsReady ? 'ok' : 'pendente'}, avatars=${avatarsReady ? 'ok' : 'pendente'}, payment-proofs=${paymentProofsReady ? 'ok' : 'pendente'}).`,
  );

  return {
    mode: 'supabase',
    bucketsReady: {
      documents: documentsReady,
      avatars: avatarsReady,
      'payment-proofs': paymentProofsReady,
    },
  };
}

/**
 * Performs an active connectivity check against Supabase Storage (when configured)
 * or verifies local fallback directory readiness. Never exposes secrets or raw keys.
 */
export async function checkStorageHealth(timeoutMs = 5_000): Promise<{
  mode: 'supabase' | 'local';
  configured: boolean;
  status: 'ok' | 'error';
  latencyMs: number;
  buckets: Record<StorageBucketName, 'ok' | 'missing' | 'error'>;
  detail?: string;
}> {
  const startedAt = Date.now();
  const cfg = resolveSupabaseStorageConfig();

  if (!cfg) {
    try {
      fs.mkdirSync(getLocalBucketDir('documents'), { recursive: true });
      fs.mkdirSync(getLocalBucketDir('avatars'), { recursive: true });
      fs.mkdirSync(getLocalBucketDir('payment-proofs'), { recursive: true });
      return {
        mode: 'local',
        configured: false,
        status: 'ok',
        latencyMs: Date.now() - startedAt,
        buckets: { documents: 'ok', avatars: 'ok', 'payment-proofs': 'ok' },
      };
    } catch (err) {
      return {
        mode: 'local',
        configured: false,
        status: 'error',
        latencyMs: Date.now() - startedAt,
        buckets: { documents: 'error', avatars: 'error', 'payment-proofs': 'error' },
        detail: err instanceof Error ? err.message.slice(0, 120) : 'Directório local indisponível.',
      };
    }
  }

  const probeBucket = async (bucket: StorageBucketName): Promise<'ok' | 'missing' | 'error'> => {
    try {
      const res = await fetch(`${cfg.baseUrl}/storage/v1/bucket/${encodeURIComponent(bucket)}`, {
        method: 'GET',
        headers: buildAuthHeaders(cfg),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return 'ok';
      if (res.status === 404 || res.status === 400) return 'missing';
      return 'error';
    } catch {
      return 'error';
    }
  };

  const [documentsStatus, avatarsStatus, paymentProofsStatus] = await Promise.all([
    probeBucket('documents'),
    probeBucket('avatars'),
    probeBucket('payment-proofs'),
  ]);

  const allOk =
    documentsStatus === 'ok' && avatarsStatus === 'ok' && paymentProofsStatus === 'ok';
  return {
    mode: 'supabase',
    configured: true,
    status: allOk ? 'ok' : 'error',
    latencyMs: Date.now() - startedAt,
    buckets: {
      documents: documentsStatus,
      avatars: avatarsStatus,
      'payment-proofs': paymentProofsStatus,
    },
    ...(allOk
      ? {}
      : {
          detail: `Supabase Storage buckets indisponíveis (documents=${documentsStatus}, avatars=${avatarsStatus}, payment-proofs=${paymentProofsStatus}).`,
        }),
  };
}

/**
 * Stores a binary object in Supabase Storage (when configured) or confined local disk fallback.
 */
export async function putStorageObject(params: {
  bucket: StorageBucketName;
  objectKey: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ backend: 'supabase' | 'local'; objectKey: string }> {
  const safeKey = normalizeSafeObjectKey(params.objectKey);
  const cfg = resolveSupabaseStorageConfig();

  if (cfg) {
    await ensureSupabaseBucket(params.bucket);
    const url = `${cfg.baseUrl}/storage/v1/object/${encodeURIComponent(params.bucket)}/${encodeObjectKeyForUrl(safeKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: buildAuthHeaders(cfg, {
        'Content-Type': params.contentType || 'application/octet-stream',
        'x-upsert': 'true',
      }),
      body: new Uint8Array(params.buffer),
      signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
    });

    if (!response.ok) {
      const status = response.status;
      const errBody = await response.text().catch(() => '');
      let upstreamReason = `HTTP ${status}`;
      try {
        const parsedErr = JSON.parse(errBody) as { message?: string; error?: string };
        const msg = parsedErr.message || parsedErr.error;
        if (msg) upstreamReason = `HTTP ${status} (${msg.slice(0, 120)})`;
      } catch {
        if (errBody.trim()) upstreamReason = `HTTP ${status} (${errBody.trim().slice(0, 120)})`;
      }
      console.error(
        `[Kudula Storage] Upload falhou no bucket "${params.bucket}" (${upstreamReason})`,
      );
      throw new ApiProblemError({
        status: 502,
        code: 'STORAGE_UPLOAD_FAILED',
        title: 'Falha ao guardar ficheiro no armazenamento',
        detail:
          'Não foi possível guardar o ficheiro no Supabase Storage. Verifique a configuração do bucket e tente novamente.',
      });
    }

    return { backend: 'supabase', objectKey: safeKey };
  }

  // Automatic local fallback ONLY when Supabase Storage env vars are not defined
  const localDir = getLocalBucketDir(params.bucket);
  fs.mkdirSync(localDir, { recursive: true });
  const localPath = resolveConfinedLocalPath(params.bucket, safeKey);
  fs.writeFileSync(localPath, params.buffer);
  return { backend: 'local', objectKey: safeKey };
}

/**
 * Downloads a binary object from Supabase Storage (when configured) or confined local disk fallback.
 * Returns null if the object does not exist.
 */
export async function getStorageObject(params: {
  bucket: StorageBucketName;
  objectKey: string;
  legacyFallbackKeys?: string[];
}): Promise<Buffer | null> {
  const primaryKey = normalizeSafeObjectKey(params.objectKey);
  const candidateKeys = [
    primaryKey,
    ...(params.legacyFallbackKeys ?? []).map((k) => normalizeSafeObjectKey(k)),
  ];
  const uniqueKeys = Array.from(new Set(candidateKeys));

  const cfg = resolveSupabaseStorageConfig();

  if (cfg) {
    for (const key of uniqueKeys) {
      const url = `${cfg.baseUrl}/storage/v1/object/${encodeURIComponent(params.bucket)}/${encodeObjectKeyForUrl(key)}`;
      try {
        const response = await fetch(url, {
          method: 'GET',
          headers: buildAuthHeaders(cfg),
          signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
        });
        if (response.ok) {
          const arr = await response.arrayBuffer();
          return Buffer.from(arr);
        }
        if (response.status === 404 || response.status === 400) {
          continue;
        }
        console.warn(
          `[Kudula Storage] Leitura de "${params.bucket}/${key}" devolveu HTTP ${response.status}.`,
        );
      } catch (err) {
        console.warn(
          `[Kudula Storage] Erro ao ler "${params.bucket}/${key}":`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }

    // Read-only migration bridge: if a file was uploaded locally before Supabase Storage was enabled,
    // allow reading it seamlessly without breaking existing documents or avatars.
    for (const key of uniqueKeys) {
      try {
        const localPath = resolveConfinedLocalPath(params.bucket, key);
        if (fs.existsSync(localPath)) {
          return fs.readFileSync(localPath);
        }
      } catch {
        // Ignore invalid legacy local path
      }
    }
    return null;
  }

  // Local fallback when Supabase Storage env vars are not defined
  for (const key of uniqueKeys) {
    const localPath = resolveConfinedLocalPath(params.bucket, key);
    if (fs.existsSync(localPath)) {
      return fs.readFileSync(localPath);
    }
  }
  return null;
}

/**
 * Deletes one or more object keys from Supabase Storage (when configured) and cleans up
 * any confined local fallback copy if present.
 */
export async function deleteStorageObject(params: {
  bucket: StorageBucketName;
  objectKey: string;
  legacyFallbackKeys?: string[];
}): Promise<void> {
  const primaryKey = normalizeSafeObjectKey(params.objectKey);
  const candidateKeys = Array.from(
    new Set([
      primaryKey,
      ...(params.legacyFallbackKeys ?? []).map((k) => normalizeSafeObjectKey(k)),
    ]),
  );

  const cfg = resolveSupabaseStorageConfig();

  if (cfg) {
    try {
      const url = `${cfg.baseUrl}/storage/v1/object/${encodeURIComponent(params.bucket)}`;
      const response = await fetch(url, {
        method: 'DELETE',
        headers: buildAuthHeaders(cfg, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefixes: candidateKeys }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok && response.status !== 404) {
        console.warn(
          `[Kudula Storage] Remoção no bucket "${params.bucket}" devolveu HTTP ${response.status}.`,
        );
      }
    } catch (err) {
      console.warn(
        `[Kudula Storage] Erro ao remover objecto no bucket "${params.bucket}":`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // Always clean up any local fallback copy if it exists on disk
  for (const key of candidateKeys) {
    try {
      const localPath = resolveConfinedLocalPath(params.bucket, key);
      if (fs.existsSync(localPath)) {
        fs.unlinkSync(localPath);
      }
    } catch {
      // Best-effort local cleanup
    }
  }
}
