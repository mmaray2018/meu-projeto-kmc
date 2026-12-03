import type { VercelLikeRequest, VercelLikeResponse } from '../_lib/http';
import {
  isValidPushEndpoint,
  normalizeVolText,
  readSubscriptions,
  type StoredPushSubscription,
  writeSubscriptions,
} from '../_lib/push';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      volunteerId?: unknown;
      volunteerName?: unknown;
      subscription?: {
        endpoint?: unknown;
        expirationTime?: unknown;
        keys?: { p256dh?: unknown; auth?: unknown };
      };
    };
    const { volunteerId = '', volunteerName = '', subscription } = body;

    if (
      !subscription ||
      typeof subscription !== 'object' ||
      typeof subscription.endpoint !== 'string' ||
      !isValidPushEndpoint(subscription.endpoint) ||
      !subscription.keys ||
      typeof subscription.keys.p256dh !== 'string' ||
      typeof subscription.keys.auth !== 'string' ||
      !subscription.keys.p256dh.trim() ||
      !subscription.keys.auth.trim()
    ) {
      res.status(400).json({ error: 'Subscrição Push inválida.' });
      return;
    }

    const cleanVolId = String(volunteerId || '').trim().slice(0, 120);
    const cleanVolName = String(volunteerName || '').trim().slice(0, 160);
    if (!cleanVolId && !cleanVolName) {
      res.status(400).json({ error: 'Identificação do voluntário é obrigatória.' });
      return;
    }

    const nextEntry: StoredPushSubscription = {
      endpoint: subscription.endpoint,
      expirationTime:
        typeof subscription.expirationTime === 'number' ? subscription.expirationTime : null,
      keys: {
        p256dh: subscription.keys.p256dh.trim().slice(0, 512),
        auth: subscription.keys.auth.trim().slice(0, 512),
      },
      volunteerId: cleanVolId,
      volunteerName: cleanVolName,
      volunteerNorm: normalizeVolText(cleanVolName),
      updatedAt: new Date().toISOString(),
    };

    const existing = (await readSubscriptions()).filter(
      (item) => item.endpoint !== nextEntry.endpoint
    );
    existing.push(nextEntry);
    await writeSubscriptions(existing);

    res.status(200).json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Erro ao salvar subscrição Push.' });
  }
}
