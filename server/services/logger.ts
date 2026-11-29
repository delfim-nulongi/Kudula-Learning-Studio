/**
 * Kudula Structured JSON Operational Logger
 *
 * Emits single-line JSON log entries for unhandled errors, document ingestion failures,
 * AI/SSE timeouts, and critical endpoint latencies.
 *
 * Privacy & Security Guarantee:
 * - Strictly redacts passwords, session tokens, API keys, OTP codes, cookies,
 *   and private document/prompt/chunk contents before serialization.
 */
import type { NextFunction, Request, Response } from 'express';

export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|pwd|secret|token|authorization|cookie|apikey|api_key|service_role|otp|verification_code|preview_code|reset_token|private_key|content|extractedtext|extracted_text|rawtext|chunk|excerpt|prompt|transcript|audio|base64|buffer|html|body|^message$|message_?text|message_?body)/i;

const SECRET_VALUE_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, replacement: 'Bearer [REDACTED]' },
  { pattern: /\bre_[A-Za-z0-9_]{12,}\b/g, replacement: '[REDACTED_RESEND_KEY]' },
  { pattern: /\bAIza[0-9A-Za-z_-]{20,}\b/g, replacement: '[REDACTED_GEMINI_KEY]' },
  { pattern: /\bsb_secret_[A-Za-z0-9_-]{12,}\b/g, replacement: '[REDACTED_SUPABASE_KEY]' },
  { pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, replacement: '[REDACTED_JWT]' },
  { pattern: /postgres(?:ql)?:\/\/[^\s"'`]+/gi, replacement: '[REDACTED_DB_URL]' },
];

const CRITICAL_ENDPOINT_PREFIXES = [
  '/api/health',
  '/api/v1/auth/',
  '/api/v1/documents',
  '/api/v1/studio/',
  '/api/v1/courses',
  '/api/v1/exercises',
  '/api/v1/tasks',
  '/api/v1/ai/',
];

const SLOW_REQUEST_THRESHOLD_MS = 1500;
const MAX_STRING_LEN = 320;
const MAX_DEPTH = 4;

export function sanitizeLogString(input: string): string {
  let clean = input.replace(/[\r\n]+/g, ' ').trim();
  for (const { pattern, replacement } of SECRET_VALUE_PATTERNS) {
    clean = clean.replace(pattern, replacement);
  }
  if (clean.length > MAX_STRING_LEN) {
    clean = `${clean.slice(0, MAX_STRING_LEN)}...`;
  }
  return clean;
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value as number) || typeof value === 'boolean' ? value : null;
  }
  if (typeof value === 'string') {
    return sanitizeLogString(value);
  }
  if (value instanceof Error) {
    return {
      name: sanitizeLogString(value.name || 'Error'),
      message: sanitizeLogString(value.message || 'Unknown error'),
    };
  }
  if (depth >= MAX_DEPTH) {
    return '[TRUNCATED]';
  }
  if (Array.isArray(value)) {
    return value.slice(0, 12).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else if (val !== undefined) {
        out[key] = sanitizeValue(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export interface StructuredLogInput {
  level: LogLevel;
  event: string;
  message?: string;
  requestId?: string;
  userId?: string;
  method?: string;
  path?: string;
  status?: number;
  latencyMs?: number;
  errorCode?: string;
  meta?: Record<string, unknown>;
}

export function emitStructuredLog(entry: StructuredLogInput): void {
  const payload: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level: entry.level,
    service: 'kudula-web-api',
    event: sanitizeLogString(entry.event),
  };

  if (entry.message) payload.message = sanitizeLogString(entry.message);
  if (entry.requestId) payload.requestId = sanitizeLogString(entry.requestId);
  if (entry.userId) payload.userId = sanitizeLogString(entry.userId);
  if (entry.method) payload.method = entry.method;
  if (entry.path) payload.path = sanitizeLogString(entry.path.split('?')[0]);
  if (typeof entry.status === 'number') payload.status = entry.status;
  if (typeof entry.latencyMs === 'number') payload.latencyMs = Math.max(0, Math.round(entry.latencyMs));
  if (entry.errorCode) payload.errorCode = sanitizeLogString(entry.errorCode);
  if (entry.meta && Object.keys(entry.meta).length > 0) {
    payload.meta = sanitizeValue(entry.meta, 0);
  }

  const line = JSON.stringify(payload);
  if (entry.level === 'error') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export const structuredLogger = {
  info(event: string, data?: Omit<StructuredLogInput, 'level' | 'event'>): void {
    emitStructuredLog({ level: 'info', event, ...data });
  },
  warn(event: string, data?: Omit<StructuredLogInput, 'level' | 'event'>): void {
    emitStructuredLog({ level: 'warn', event, ...data });
  },
  error(event: string, data?: Omit<StructuredLogInput, 'level' | 'event'>): void {
    emitStructuredLog({ level: 'error', event, ...data });
  },
};

function isCriticalApiPath(pathname: string): boolean {
  return CRITICAL_ENDPOINT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Express middleware that records structured JSON latency logs for critical API endpoints,
 * slow requests (>= 1500ms), and server errors (HTTP 5xx).
 */
export function apiLatencyLoggingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const cleanPath = (req.originalUrl || req.path || '').split('?')[0];
  if (!cleanPath.startsWith('/api/')) {
    next();
    return;
  }

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const status = res.statusCode;
    const critical = isCriticalApiPath(cleanPath);
    const isSlow = latencyMs >= SLOW_REQUEST_THRESHOLD_MS;
    const isServerErr = status >= 500;

    if (!critical && !isSlow && !isServerErr) {
      return;
    }

    const level: LogLevel = isServerErr ? 'error' : isSlow ? 'warn' : 'info';
    emitStructuredLog({
      level,
      event: isSlow ? 'http.request.slow' : 'http.request.completed',
      requestId: req.requestId,
      userId: req.authUser?.id,
      method: req.method,
      path: cleanPath,
      status,
      latencyMs,
      meta: {
        critical,
        slow: isSlow,
      },
    });
  });

  next();
}
