import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { notFoundApiHandler, rfc9457ErrorHandler } from './server/middleware/errorHandler.ts';
import { requestContextMiddleware } from './server/middleware/requestContext.ts';
import { createV1Router } from './server/routes/v1.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(requestContextMiddleware);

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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Kudula Web] Servidor activo em http://0.0.0.0:${PORT} (${isProduction ? 'prod' : 'dev'})`);
  });
}

startServer().catch((err) => {
  console.error('[Kudula Web] Falha crítica ao iniciar servidor:', err);
  process.exit(1);
});
