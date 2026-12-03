import type { VercelLikeRequest, VercelLikeResponse } from '../_lib/http';
import { readSubscriptions, writeSubscriptions } from '../_lib/push';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      endpoint?: unknown;
    };
    if (typeof body.endpoint !== 'string' || !body.endpoint.trim()) {
      res.status(400).json({ error: 'Endpoint obrigatório.' });
      return;
    }

    const remaining = (await readSubscriptions()).filter(
      (item) => item.endpoint !== body.endpoint
    );
    await writeSubscriptions(remaining);
    res.status(200).json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Erro ao remover subscrição Push.' });
  }
}
