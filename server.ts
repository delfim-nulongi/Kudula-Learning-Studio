import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeDatabasePool, pingDatabase } from './server/db/postgres.ts';
import { notFoundApiHandler, rfc9457ErrorHandler } from './server/middleware/errorHandler.ts';
import { welcomeCardResendRateLimit } from './server/middleware/rateLimit.ts';
import { requestContextMiddleware, sendEnvelope } from './server/middleware/requestContext.ts';
import {
  corsPolicyMiddleware,
  csrfOriginProtectionMiddleware,
  securityHeadersMiddleware,
} from './server/middleware/security.ts';
import { foundationStore } from './server/repositories/store.ts';
import { createV1Router } from './server/routes/v1.ts';
import { aiOrchestrator } from './server/services/ai/modelRegistry.ts';
import {
  assertSessionSecretReady,
  markWelcomeCardSeenForUser,
  requireAuth,
  resendWelcomeCardEmailForUser,
} from './server/services/authService.ts';
import { isResendEmailConfigured } from './server/services/emailService.ts';
import { apiLatencyLoggingMiddleware, structuredLogger } from './server/services/logger.ts';
import { checkStorageHealth, initializeStorageBackend } from './server/services/storageService.ts';
import { attachKuduVoiceWebSocketServer } from './server/services/voice/voiceWebSocketServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

process.on('unhandledRejection', (reason) => {
  structuredLogger.error('process.unhandled_rejection', {
    errorCode: 'UNHANDLED_REJECTION',
    meta: {
      reason:
        reason instanceof Error ? { name: reason.name, message: reason.message } : { type: typeof reason },
    },
  });
});

process.on('uncaughtException', (err) => {
  structuredLogger.error('process.uncaught_exception', {
    errorCode: 'UNCAUGHT_EXCEPTION',
    meta: {
      error: { name: err.name, message: err.message },
    },
  });
});

async function startServer(): Promise<void> {
  // Fail fast in production if SESSION_SECRET is missing or weak
  assertSessionSecretReady();

  // Initialize Supabase/PostgreSQL connection, pgvector extension, unified schema & hydration
  await foundationStore.initialize();
  await initializeStorageBackend();

  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use(requestContextMiddleware);
  app.use(corsPolicyMiddleware);
  app.use(csrfOriginProtectionMiddleware);
  app.use(express.json({ limit: '2mb' }));
  app.use(apiLatencyLoggingMiddleware);

  // Operational Health Endpoint — actively verifies PostgreSQL & Supabase Storage connectivity
  app.get('/api/health', async (req, res) => {
    const startedAt = Date.now();
    const [postgresql, storage] = await Promise.all([
      pingDatabase(5_000),
      checkStorageHealth(5_000),
    ]);

    const postgresDegraded = postgresql.configured && postgresql.status !== 'ok';
    const storageDegraded = storage.status !== 'ok';
    const healthy = !postgresDegraded && !storageDegraded;
    const statusCode = healthy ? 200 : 503;

    if (!healthy) {
      structuredLogger.warn('health.check.degraded', {
        requestId: req.requestId,
        status: statusCode,
        latencyMs: Date.now() - startedAt,
        meta: {
          postgresqlStatus: postgresql.status,
          storageMode: storage.mode,
          storageStatus: storage.status,
        },
      });
    }

    res.status(statusCode).json({
      status: healthy ? 'ok' : 'degraded',
      service: 'kudula-web-api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      latencyMs: Date.now() - startedAt,
      checks: {
        postgresql,
        storage,
        email: {
          provider: 'resend',
          configured: isResendEmailConfigured(),
          mode: isResendEmailConfigured() ? 'resend' : 'preview_fallback',
        },
        ai: {
          provider: 'gemini',
          configured: aiOrchestrator.isPrimaryConfigured(),
        },
      },
    });
  });

  // Authenticated Member Pass dismissal route (protected by CORS + CSRF Origin + Session verification)
  app.patch('/api/user/welcome-card-seen', requireAuth, (req, res, next) => {
    try {
      const updated = markWelcomeCardSeenForUser(req.authUser!.id);
      sendEnvelope(res, 200, updated);
    } catch (err) {
      next(err);
    }
  });

  // Authenticated & rate-limited (1 per user / 24h) Member Pass e-mail resend route
  app.post(
    '/api/user/resend-welcome-card',
    requireAuth,
    welcomeCardResendRateLimit,
    async (req, res, next) => {
      try {
        const originHeader = req.header('origin');
        const forwardedProto = req.header('x-forwarded-proto')?.split(',')[0]?.trim();
        const hostHeader = req.header('x-forwarded-host') || req.header('host');
        const derivedBaseUrl =
          originHeader && /^https?:\/\//i.test(originHeader)
            ? originHeader
            : hostHeader
              ? `${forwardedProto || req.protocol}://${hostHeader}`
              : undefined;
        const headerLoc = req.header('X-Kudula-Locale');
        const locale =
          headerLoc === 'pt-AO' || headerLoc === 'pt-PT' || headerLoc === 'en-US' || headerLoc === 'fr-FR'
            ? headerLoc
            : undefined;
        const result = await resendWelcomeCardEmailForUser(req.authUser!.id, {
          appBaseUrl: derivedBaseUrl,
          locale,
        });
        sendEnvelope(res, 200, result);
      } catch (err) {
        next(err);
      }
    },
  );

  // Versioned REST + SSE API
  app.use('/api/v1', createV1Router());
  app.use('/api', notFoundApiHandler);
  app.use('/api', rfc9457ErrorHandler);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Kudula build não encontrado. Execute npm run build.');
      }
    });
  }

  app.use(rfc9457ErrorHandler);

  const server = app.listen(PORT, '0.0.0.0', () => {
    structuredLogger.info('server.started', {
      meta: {
        port: PORT,
        env: isProduction ? 'production' : 'development',
      },
    });
  });

  // Mount authenticated Kudu Voice WebSocket relay (/api/v1/voice/live)
  attachKuduVoiceWebSocketServer(server);

  // Align Node HTTP timeouts above Cloud Run / reverse-proxy idle timeouts to avoid premature connection resets
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 180_000;

  const shutdown = () => {
    void (async () => {
      try {
        await foundationStore.waitForPendingWrites();
        await closeDatabasePool();
      } catch {
        // Non-fatal on exit
      } finally {
        process.exit(0);
      }
    })();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  structuredLogger.error('server.boot_failed', {
    errorCode: 'SERVER_BOOT_FAILED',
    meta: {
      error: err instanceof Error ? { name: err.name, message: err.message } : { type: typeof err },
    },
  });
  process.exit(1);
});
