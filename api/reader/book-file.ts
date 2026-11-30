import type { IncomingMessage, ServerResponse } from 'http';
import { getFullBookForReader, HttpError } from '../_readerService.js';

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
    const { data, contentType } = await getFullBookForReader(
      req.headers.authorization,
      ebookId
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(data);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message =
      err instanceof Error ? err.message : 'Erro ao transferir e-book.';
    res.status(status).json({ error: message });
  }
}
