import type { VercelLikeRequest, VercelLikeResponse } from '../_lib/http.js';
import { getVapidKeys } from '../_lib/push.js';

export default function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const keys = getVapidKeys();
    res.status(200).json({ publicKey: keys.publicKey, supported: true });
  } catch {
    res.status(500).json({ error: 'Não foi possível inicializar as chaves Push.' });
  }
}
