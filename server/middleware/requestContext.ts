import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { ApiEnvelope } from '../../src/types/contracts.ts';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId: string;
      idempotencyKey?: string;
    }
  }
}

const API_VERSION = '2026.0.1-f0';

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('X-Request-ID');
  const sanitizedId =
    incomingId && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId)
      ? incomingId
      : `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

  req.requestId = sanitizedId;
  const idem = req.header('Idempotency-Key');
  if (idem && /^[a-zA-Z0-9_-]{8,128}$/.test(idem)) {
    req.idempotencyKey = idem;
  }

  res.setHeader('X-Request-ID', sanitizedId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  }
  next();
}

export function sendEnvelope<T>(res: Response, status: number, data: T): void {
  const req = res.req;
  const payload: ApiEnvelope<T> = {
    data,
    meta: {
      requestId: req?.requestId ?? 'req_unknown',
      timestamp: new Date().toISOString(),
      apiVersion: API_VERSION,
    },
  };
  res.status(status).json(payload);
}
