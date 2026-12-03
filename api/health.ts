import { getConfiguredAiProviders } from './_lib/ai.js';
import type { VercelLikeRequest, VercelLikeResponse } from './_lib/http.js';

export default function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  res.status(200).json({
    ok: true,
    providers: getConfiguredAiProviders(),
  });
}
