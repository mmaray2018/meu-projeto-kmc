import { formatGeminiHttpError, parseTasksWithAi } from '../_lib/ai';
import type { VercelLikeRequest, VercelLikeResponse } from '../_lib/http';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      text?: unknown;
      volunteers?: unknown;
      dayLabel?: unknown;
      selectedVolunteer?: unknown;
    };
    const { text, volunteers = [], dayLabel = '', selectedVolunteer = '' } = body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Texto das tarefas é obrigatório.' });
      return;
    }

    const result = await parseTasksWithAi({
      text,
      volunteers: Array.isArray(volunteers) ? volunteers : [],
      dayLabel: typeof dayLabel === 'string' ? dayLabel : '',
      selectedVolunteer: typeof selectedVolunteer === 'string' ? selectedVolunteer : '',
    });

    res.status(200).json(result);
  } catch (err) {
    const formatted = formatGeminiHttpError(err, 'Erro ao organizar tarefas com IA.');
    res.status(formatted.statusCode).json({ error: formatted.error });
  }
}
