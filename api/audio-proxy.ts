import { resolveAndFetchAudio } from './_lib/audioProxy.js';
import type { VercelLikeRequest, VercelLikeResponse } from './_lib/http.js';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawParam = req.query?.url;
  const targetUrl = Array.isArray(rawParam) ? rawParam[0] || '' : String(rawParam || '');
  const probeOnly = String(req.query?.probe || '') === '1';

  const result = await resolveAndFetchAudio(targetUrl);
  if (!result.ok) {
    res.status(result.statusCode).json({
      error: result.message,
      code: result.code,
    });
    return;
  }

  if (probeOnly) {
    res.status(200).json({ ok: true, contentType: result.contentType });
    return;
  }

  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Content-Length', String(result.buffer.byteLength));
  res.status(200).end(result.buffer as unknown as string);
}
