/**
 * Kudula HTTP Security Middleware
 *
 * Enforces:
 * - Strict CORS allowlist (never wildcard `*` on authenticated endpoints)
 * - Defense-in-depth Security Headers (CSP, HSTS, X-Content-Type-Options,
 *   Referrer-Policy, Permissions-Policy, X-Frame-Options)
 * - Origin/Referer CSRF protection on state-changing API requests
 * - Constant-time HMAC-SHA256 webhook signature verification helper (prepared for future billing webhooks)
 */
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ApiProblemError } from './errorHandler.ts';
import { structuredLogger } from '../services/logger.ts';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function normalizeOrigin(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

function getConfiguredAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();

  const envSources = [
    process.env.APP_URL,
    ...(process.env.ALLOWED_ORIGINS?.split(',') ?? []),
  ];
  for (const item of envSources) {
    const origin = normalizeOrigin(item);
    if (origin) allowed.add(origin);
  }

  // Local development & Playwright loopback origins (only outside strict production)
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
    allowed.add('http://0.0.0.0:3000');
  }

  return allowed;
}

function getRequestHostOrigin(req: Request): string | null {
  const forwardedHost = req.header('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || req.header('host')?.trim();
  if (!host) return null;
  const proto =
    req.header('x-forwarded-proto')?.split(',')[0]?.trim() ||
    (req.secure ? 'https' : 'http');
  return normalizeOrigin(`${proto}://${host}`);
}

export function isOriginAllowedForRequest(req: Request, rawOrigin: string | undefined): boolean {
  const origin = normalizeOrigin(rawOrigin);
  if (!origin) return false;

  const sameHostOrigin = getRequestHostOrigin(req);
  if (sameHostOrigin && origin === sameHostOrigin) {
    return true;
  }

  // Also allow same hostname across http/https behind reverse proxies when host matches
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const reqHost = (req.header('x-forwarded-host')?.split(',')[0]?.trim() || req.header('host')?.trim() || '').toLowerCase();
    if (reqHost && originHost === reqHost) {
      return true;
    }
  } catch {
    // Ignore parse error
  }

  return getConfiguredAllowedOrigins().has(origin);
}

/**
 * Strict CORS middleware: reflects only explicitly allowlisted or same-origin callers.
 * Never returns `Access-Control-Allow-Origin: *`.
 */
export function corsPolicyMiddleware(req: Request, res: Response, next: NextFunction): void {
  const originHeader = req.header('origin');
  if (!originHeader) {
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
    return;
  }

  if (isOriginAllowedForRequest(req, originHeader)) {
    const safeOrigin = normalizeOrigin(originHeader);
    if (safeOrigin) {
      res.setHeader('Access-Control-Allow-Origin', safeOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Request-ID, Idempotency-Key, X-Kudula-Locale, Last-Event-ID, X-Requested-With',
      );
      res.setHeader(
        'Access-Control-Expose-Headers',
        'X-Request-ID, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After, Content-Disposition',
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
    return;
  }

  structuredLogger.warn('security.cors.blocked', {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl || req.path,
    status: 403,
    errorCode: 'CORS_ORIGIN_DENIED',
    meta: {
      origin: originHeader.slice(0, 120),
    },
  });

  if (req.method === 'OPTIONS') {
    res.status(403).end();
    return;
  }

  next(
    new ApiProblemError({
      status: 403,
      code: 'CORS_ORIGIN_DENIED',
      title: 'Origem não autorizada',
      detail: 'Este pedido cross-origin não pertence às origens oficiais autorizadas pela Kudula.',
    }),
  );
}

/**
 * CSRF protection for state-changing API requests (`POST`/`PUT`/`PATCH`/`DELETE`).
 * Verifies Origin / Referer when present (browsers always attach Origin on cross-origin
 * state-changing fetches, and same-site fetches carry matching Origin or Referer).
 */
export function csrfOriginProtectionMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (!req.path.startsWith('/api/') || !MUTATING_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const origin = req.header('origin');
  const referer = req.header('referer');
  const secFetchSite = req.header('sec-fetch-site')?.toLowerCase();

  if (origin && !isOriginAllowedForRequest(req, origin)) {
    structuredLogger.warn('security.csrf.origin_blocked', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl || req.path,
      status: 403,
      errorCode: 'CSRF_ORIGIN_DENIED',
      meta: { origin: origin.slice(0, 120), secFetchSite: secFetchSite ?? 'unknown' },
    });
    next(
      new ApiProblemError({
        status: 403,
        code: 'CSRF_ORIGIN_DENIED',
        title: 'Pedido bloqueado por protecção CSRF',
        detail: 'A origem deste pedido não corresponde ao domínio autorizado da Kudula.',
      }),
    );
    return;
  }

  if (!origin && referer && !isOriginAllowedForRequest(req, referer)) {
    // Allow if caller explicitly authenticated with a Bearer header (non-cookie API client)
    const hasBearer = Boolean(req.header('authorization')?.startsWith('Bearer '));
    if (!hasBearer) {
      structuredLogger.warn('security.csrf.referer_blocked', {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl || req.path,
        status: 403,
        errorCode: 'CSRF_ORIGIN_DENIED',
        meta: { secFetchSite: secFetchSite ?? 'unknown' },
      });
      next(
        new ApiProblemError({
          status: 403,
          code: 'CSRF_ORIGIN_DENIED',
          title: 'Pedido bloqueado por protecção CSRF',
          detail: 'O cabeçalho de origem do pedido não corresponde ao domínio autorizado.',
        }),
      );
      return;
    }
  }

  next();
}

/**
 * Defense-in-depth HTTP security headers (HSTS, CSP, X-Content-Type-Options,
 * Referrer-Policy, Permissions-Policy, X-Frame-Options).
 */
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  const isProduction = process.env.NODE_ENV === 'production';
  const isHttps = req.secure || req.header('x-forwarded-proto') === 'https';
  const host = (req.header('x-forwarded-host') || req.header('host') || '').toLowerCase();
  const isPreviewHost =
    !isProduction ||
    host.includes('.run.app') ||
    host.includes('localhost') ||
    host.includes('127.0.0.1');

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)',
  );
  res.setHeader('X-DNS-Prefetch-Control', 'off');

  if (isHttps || isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (req.path.startsWith('/api/')) {
    // API endpoints are never rendered inside frames
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    next();
    return;
  }

  // Allow AI Studio preview iframe hosts during preview/dev, lock to SAMEORIGIN in standalone production
  const frameAncestors = isPreviewHost
    ? "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com"
    : "frame-ancestors 'self'";

  if (!isPreviewHost) {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }

  // Compatible with React + Vite + Tailwind + Google Fonts + Gravatar + Supabase + Kudu Voice WS/Audio
  const scriptSrc = isProduction
    ? "script-src 'self'"
    : "script-src 'self' 'unsafe-inline'";

  const cspDirectives = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://www.gravatar.com https://*.supabase.co",
    "media-src 'self' blob: data: https://*.supabase.co",
    "connect-src 'self' ws: wss: https://*.supabase.co",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    frameAncestors,
  ];

  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
  next();
}

/**
 * Cryptographic HMAC-SHA256 webhook signature verifier (prepared for future payment/billing webhooks).
 * Always uses constant-time comparison to prevent timing side-channels.
 */
export function verifyWebhookSignature(params: {
  rawBody: Buffer | string;
  signatureHeader: string | undefined;
  secretEnvVar?: string;
}): boolean {
  const secret = process.env[params.secretEnvVar ?? 'WEBHOOK_SIGNING_SECRET']?.trim();
  if (!secret || !params.signatureHeader) {
    return false;
  }

  const incoming = params.signatureHeader.replace(/^sha256=/i, '').trim();
  if (!/^[a-f0-9]{64}$/i.test(incoming)) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(params.rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const incomingBuf = Buffer.from(incoming, 'hex');
  if (expectedBuf.length !== incomingBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, incomingBuf);
}
