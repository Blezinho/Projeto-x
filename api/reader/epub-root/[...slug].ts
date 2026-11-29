import type { IncomingMessage, ServerResponse } from 'http';
import { getEpubAssetForReader, HttpError } from '../../_readerService.js';

interface VercelReq extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

interface VercelRes extends ServerResponse {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
  send: (body: Buffer) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  try {
    const slugParam = req.query?.slug;
    let segments = Array.isArray(slugParam)
      ? slugParam
      : typeof slugParam === 'string'
        ? slugParam.split('/').filter(Boolean)
        : [];
    if (segments.length === 0 && req.url) {
      const cleanPath = req.url.split('?')[0].replace(/^\/api\/reader\/epub-root\/?/, '');
      segments = cleanPath.split('/').filter(Boolean);
    }
    const ebookId = decodeURIComponent(segments[0] || '');
    const assetPath = segments.slice(1).map((s) => decodeURIComponent(s)).join('/');

    const { data, contentType } = await getEpubAssetForReader(
      req.headers.authorization,
      ebookId,
      assetPath
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(data);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message =
      err instanceof Error ? err.message : 'Erro ao entregar secção EPUB.';
    res.status(status).json({ error: message });
  }
}
