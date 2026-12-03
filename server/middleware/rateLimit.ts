/**
 * Kudula In-Memory Sliding-Window Rate Limiter Middleware
 *
 * Protects authentication, OTP recovery, file uploads, voice sessions,
 * and Gemini AI generation routes from brute-force attacks and quota abuse.
 */
import type { NextFunction, Request, Response } from 'express';
import { ApiProblemError } from './errorHandler.ts';
import { structuredLogger } from '../services/logger.ts';

interface RateBucket {
  timestamps: number[];
  lastSeen: number;
}

export interface RateLimitOptions {
  /** Logical bucket identifier (e.g. 'auth_login', 'ai_generate') */
  name: string;
  /** Window length in milliseconds */
  windowMs: number;
  /** Maximum requests allowed within the sliding window */
  maxRequests: number;
  /** Key strategy: IP address or authenticated userId (with IP fallback) */
  keyBy?: 'ip' | 'userOrIp';
  /** Custom user-facing Portuguese error detail */
  detail?: string;
}

const MAX_TRACKED_KEYS_PER_LIMITER = 10_000;

function extractClientIp(req: Request): string {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return ip.replace(/^::ffff:/, '').slice(0, 64);
}

export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, RateBucket>();
  let lastPruneMs = Date.now();

  const pruneExpired = (now: number) => {
    if (now - lastPruneMs < Math.min(options.windowMs, 60_000) && buckets.size < MAX_TRACKED_KEYS_PER_LIMITER) {
      return;
    }
    lastPruneMs = now;
    const cutoff = now - options.windowMs;
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.lastSeen < cutoff) {
        buckets.delete(key);
      }
    }
    // Hard cap to prevent memory exhaustion under distributed IP flooding
    if (buckets.size > MAX_TRACKED_KEYS_PER_LIMITER) {
      const overflow = buckets.size - MAX_TRACKED_KEYS_PER_LIMITER;
      let removed = 0;
      for (const key of buckets.keys()) {
        buckets.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  };

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    pruneExpired(now);

    const ip = extractClientIp(req);
    const key =
      options.keyBy === 'userOrIp' && req.authUser?.id
        ? `u:${req.authUser.id}`
        : `ip:${ip}`;

    const windowStart = now - options.windowMs;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [], lastSeen: now };
      buckets.set(key, bucket);
    }

    // Evict timestamps outside the sliding window
    if (bucket.timestamps.length > 0) {
      bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);
    }
    bucket.lastSeen = now;

    if (bucket.timestamps.length >= options.maxRequests) {
      const oldestInWindow = bucket.timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestInWindow + options.windowMs - now) / 1000));
      const resetEpochSeconds = Math.ceil((oldestInWindow + options.windowMs) / 1000);

      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(resetEpochSeconds));
      res.setHeader('Retry-After', String(retryAfterSeconds));

      structuredLogger.warn('security.rate_limit.exceeded', {
        requestId: req.requestId,
        userId: req.authUser?.id,
        method: req.method,
        path: req.originalUrl || req.path,
        status: 429,
        errorCode: 'RATE_LIMIT_EXCEEDED',
        meta: {
          limiter: options.name,
          limit: options.maxRequests,
          windowSeconds: Math.round(options.windowMs / 1000),
          retryAfterSeconds,
        },
      });

      next(
        new ApiProblemError({
          status: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          title: 'Demasiados pedidos num curto intervalo',
          detail:
            options.detail ??
            `Atingiu o limite temporário de pedidos. Aguarde ${retryAfterSeconds} segundos e tente novamente.`,
          meta: {
            limiter: options.name,
            retryAfterSeconds,
          },
        }),
      );
      return;
    }

    bucket.timestamps.push(now);
    const remaining = Math.max(0, options.maxRequests - bucket.timestamps.length);
    const resetEpochSeconds = Math.ceil((now + options.windowMs) / 1000);

    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(resetEpochSeconds));
    next();
  };
}

// --- Pre-configured Kudula Rate Limiters ---

/** Protects login & password reset endpoints against credential stuffing / brute-force */
export const authLoginRateLimit = createRateLimiter({
  name: 'auth_login',
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  keyBy: 'ip',
  detail: 'Demasiadas tentativas de autenticação. Aguarde alguns minutos antes de tentar novamente.',
});

/** Protects registration & public waitlist against automated account spam */
export const authRegisterRateLimit = createRateLimiter({
  name: 'auth_register',
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyBy: 'ip',
  detail: 'Demasiados registos efectuados a partir desta rede. Tente novamente mais tarde.',
});

/** Protects OTP email dispatch (Resend quota) and OTP verification against brute-force */
export const authOtpRateLimit = createRateLimiter({
  name: 'auth_otp',
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyBy: 'ip',
  detail: 'Demasiados pedidos de código de verificação. Aguarde alguns minutos antes de pedir outro código.',
});

/** Protects Gemini AI text, studio, course, quiz, TTS & voice ticket routes against quota abuse */
export const aiGenerationRateLimit = createRateLimiter({
  name: 'ai_generation',
  windowMs: 10 * 60 * 1000,
  maxRequests: 45,
  keyBy: 'userOrIp',
  detail: 'Atingiu o limite temporário de pedidos de IA. Aguarde alguns instantes e tente novamente.',
});

/** Protects file & avatar upload routes against storage/CPU abuse */
export const uploadRateLimit = createRateLimiter({
  name: 'file_upload',
  windowMs: 10 * 60 * 1000,
  maxRequests: 35,
  keyBy: 'userOrIp',
  detail: 'Demasiados envios de ficheiros num curto período. Aguarde alguns minutos.',
});

/** Protects Welcome Member Pass e-mail resend (1 request per authenticated user per 24h) */
export const welcomeCardResendRateLimit = createRateLimiter({
  name: 'welcome_card_resend',
  windowMs: 24 * 60 * 60 * 1000,
  maxRequests: 1,
  keyBy: 'userOrIp',
  detail:
    'Já enviámos uma cópia do teu Passe de Membro recentemente. Podes pedir um novo envio por e-mail dentro de 24 horas.',
});
