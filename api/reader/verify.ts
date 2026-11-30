import type { IncomingMessage, ServerResponse } from 'http';
import { authorizeReaderRequest, HttpError } from '../_readerService.js';

interface VercelReq extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

interface VercelRes extends ServerResponse {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
}

function getQueryParam(req: VercelReq, key: string): string {
  const direct = req.query?.[key];
  if (Array.isArray(direct)) return String(direct[0] || '');
  if (typeof direct === 'string') return direct;
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    return parsed.searchParams.get(key) || '';
  } catch {
    return '';
  }
}

export default async function handler(req: VercelReq, res: VercelRes) {
  try {
    const ebookId = getQueryParam(req, 'ebookId');
    const ctx = await authorizeReaderRequest(req.headers.authorization, ebookId);
    res.setHeader('Cache-Control', 'no-store, private');
    res.status(200).json({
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
    const message = err instanceof Error ? err.message : 'Erro ao verificar acesso.';
    res.status(status).json({ error: message });
  }
}
