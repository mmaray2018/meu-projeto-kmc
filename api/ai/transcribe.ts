import { formatGeminiHttpError, transcribeAudioBase64 } from '../_lib/ai';
import type { VercelLikeRequest, VercelLikeResponse } from '../_lib/http';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      audioBase64?: unknown;
      mimeType?: unknown;
    };
    const { audioBase64, mimeType } = body;

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'Áudio em base64 é obrigatório.' });
      return;
    }

    const text = await transcribeAudioBase64(
      audioBase64,
      typeof mimeType === 'string' ? mimeType : undefined
    );

    if (!text) {
      res.status(422).json({ error: 'Não foi possível transcrever o áudio.' });
      return;
    }

    res.status(200).json({ text });
  } catch (err) {
    const formatted = formatGeminiHttpError(err, 'Erro ao transcrever áudio.');
    res.status(formatted.statusCode).json({ error: formatted.error });
  }
}
