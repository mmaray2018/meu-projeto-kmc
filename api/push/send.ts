import {
  parseJsonBody,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../_lib/http.js';
import { dispatchWebPushNotifications } from '../_lib/push.js';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const bodyObj = parseJsonBody<{
      targetType?: unknown;
      volunteerId?: unknown;
      volunteerName?: unknown;
      title?: unknown;
      body?: unknown;
      url?: unknown;
      tag?: unknown;
    }>(req);

    if (typeof bodyObj.body !== 'string' || !bodyObj.body.trim()) {
      res.status(400).json({ error: 'Mensagem da notificação é obrigatória.' });
      return;
    }

    const result = await dispatchWebPushNotifications({
      targetType: typeof bodyObj.targetType === 'string' ? bodyObj.targetType : 'group',
      volunteerId: typeof bodyObj.volunteerId === 'string' ? bodyObj.volunteerId : '',
      volunteerName: typeof bodyObj.volunteerName === 'string' ? bodyObj.volunteerName : '',
      title: typeof bodyObj.title === 'string' ? bodyObj.title : 'KMC Barcelona',
      body: bodyObj.body,
      url: typeof bodyObj.url === 'string' ? bodyObj.url : '/voluntario',
      tag: typeof bodyObj.tag === 'string' ? bodyObj.tag : 'kmc-aviso',
    });

    res.status(200).json(result);
  } catch {
    res.status(500).json({ error: 'Erro ao disparar notificações Push.' });
  }
}
