import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  authorizeReaderRequest,
  getEpubAssetForReader,
  getFullBookForReader,
  getPdfInfoForReader,
  getPdfSinglePageBuffer,
  HttpError,
} from './server/readerService.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  // Verificar direito de leitura em tempo real
  app.get('/api/reader/verify', async (req, res) => {
    try {
      const ebookId = String(req.query.ebookId || '');
      const ctx = await authorizeReaderRequest(req.headers.authorization, ebookId);
      res.setHeader('Cache-Control', 'no-store, private');
      res.json({
        authorized: true,
        isAdmin: ctx.isAdmin,
        isAdminPreview: ctx.isAdminPreview,
        watermarkLabel: ctx.email,
        fileType: ctx.ebook.fileType,
        title: ctx.ebook.title,
        author: ctx.ebook.author,
      });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message =
        err instanceof Error ? err.message : 'Erro ao verificar acesso.';
      res.status(status).json({ error: message });
    }
  });

  // Transferência única do ficheiro autorizado para cache local protegido
  app.get('/api/reader/book-file', async (req, res) => {
    try {
      const ebookId = String(req.query.ebookId || '');
      const { data, contentType } = await getFullBookForReader(
        req.headers.authorization,
        ebookId
      );
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(data);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message =
        err instanceof Error ? err.message : 'Erro ao transferir e-book.';
      res.status(status).json({ error: message });
    }
  });

  // Metadados do PDF autorizado
  app.get('/api/reader/pdf-info', async (req, res) => {
    try {
      const ebookId = String(req.query.ebookId || '');
      const info = await getPdfInfoForReader(req.headers.authorization, ebookId);
      res.setHeader('Cache-Control', 'no-store, private');
      res.json(info);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message =
        err instanceof Error ? err.message : 'Erro ao carregar informações do PDF.';
      res.status(status).json({ error: message });
    }
  });

  // Entrega de uma única página PDF autorizada
  app.get('/api/reader/pdf-page', async (req, res) => {
    try {
      const ebookId = String(req.query.ebookId || '');
      const page = Number(req.query.page || '1');
      const pageBuf = await getPdfSinglePageBuffer(
        req.headers.authorization,
        ebookId,
        page
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(pageBuf);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message =
        err instanceof Error ? err.message : 'Erro ao entregar página PDF.';
      res.status(status).json({ error: message });
    }
  });

  // Entrega protegida de secções/recursos EPUB (epub.js)
  app.get(/^\/api\/reader\/epub-root\/([^/]+)\/(.+)$/, async (req, res) => {
    try {
      const ebookId = req.params[0];
      const assetPath = req.params[1];
      const { data, contentType } = await getEpubAssetForReader(
        req.headers.authorization,
        ebookId,
        assetPath
      );
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(data);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message =
        err instanceof Error ? err.message : 'Erro ao entregar secção EPUB.';
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor Pagefy activo na porta ${PORT}`);
  });
}

void startServer();
