import type { IncomingMessage, ServerResponse } from 'http';
import { getPdfSinglePageBuffer, HttpError } from '../_readerService.js';

interface VercelReq extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

interface VercelRes extends ServerResponse {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
  send: (body: Buffer) => void;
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
    const page = Number(getQueryParam(req, 'page') || '1');
    const pageBuf = await getPdfSinglePageBuffer(
      req.headers.authorization,
      ebookId,
      page
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(pageBuf);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message =
      err instanceof Error ? err.message : 'Erro ao entregar página PDF.';
    res.status(status).json({ error: message });
  }
}
