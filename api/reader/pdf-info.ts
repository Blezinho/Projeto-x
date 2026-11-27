import type { IncomingMessage, ServerResponse } from 'http';
import { getPdfInfoForReader, HttpError } from '../../server/readerService.js';

interface VercelReq extends IncomingMessage {
  query: Record<string, string | string[] | undefined>;
}

interface VercelRes extends ServerResponse {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  try {
    const ebookId = String(req.query.ebookId || '');
    const info = await getPdfInfoForReader(req.headers.authorization, ebookId);
    res.setHeader('Cache-Control', 'no-store, private');
    res.status(200).json(info);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message =
      err instanceof Error ? err.message : 'Erro ao carregar informações do PDF.';
    res.status(status).json({ error: message });
  }
}
