import {
  formatGeminiHttpError,
  parseTasksWithAi,
  translatePlansWithAi,
  translateTextsBatchWithAi,
  type PlanToTranslateInput,
} from '../_lib/ai.js';
import {
  parseJsonBody,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../_lib/http.js';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = parseJsonBody<{
      mode?: unknown;
      plans?: unknown;
      texts?: unknown;
      text?: unknown;
      volunteers?: unknown;
      dayLabel?: unknown;
      selectedVolunteer?: unknown;
      lang?: unknown;
    }>(req);

    if (body.mode === 'translate') {
      const plansInput = Array.isArray(body.plans)
        ? (body.plans as PlanToTranslateInput[])
        : [];
      const translated = await translatePlansWithAi(plansInput);
      res.status(200).json(translated);
      return;
    }

    if (body.mode === 'translate_texts') {
      const textsInput = Array.isArray(body.texts)
        ? body.texts.filter((item): item is string => typeof item === 'string')
        : [];
      const translated = await translateTextsBatchWithAi({
        lang: typeof body.lang === 'string' ? body.lang : 'pt',
        texts: textsInput,
      });
      res.status(200).json(translated);
      return;
    }

    const { text, volunteers = [], dayLabel = '', selectedVolunteer = '', lang = 'pt' } = body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Texto das tarefas é obrigatório.' });
      return;
    }

    const result = await parseTasksWithAi({
      text,
      volunteers: Array.isArray(volunteers) ? volunteers : [],
      dayLabel: typeof dayLabel === 'string' ? dayLabel : '',
      selectedVolunteer: typeof selectedVolunteer === 'string' ? selectedVolunteer : '',
      lang: typeof lang === 'string' ? lang : 'pt',
    });

    res.status(200).json(result);
  } catch (err) {
    const formatted = formatGeminiHttpError(err, 'Erro ao organizar tarefas com IA.');
    res.status(formatted.statusCode).json({ error: formatted.error });
  }
}
