import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ParsedErrorDetails {
  code?: number;
  status?: string;
  message: string;
}

function extractErrorDetails(err: unknown, fallbackMessage: string): ParsedErrorDetails {
  const rawMessage = err instanceof Error ? err.message : String(err ?? fallbackMessage);
  const obj = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : {};
  let code = typeof obj.status === 'number' ? obj.status : typeof obj.code === 'number' ? obj.code : undefined;
  let status = typeof obj.statusText === 'string' ? obj.statusText : undefined;
  let message = rawMessage || fallbackMessage;

  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; status?: string; message?: string };
        code?: number;
        status?: string;
        message?: string;
      };
      const inner = parsed.error ?? parsed;
      if (typeof inner.code === 'number') code = inner.code;
      if (typeof inner.status === 'string') status = inner.status;
      if (typeof inner.message === 'string' && inner.message.trim()) {
        message = inner.message.trim();
      }
    } catch {
      // Keep original rawMessage if not valid JSON
    }
  }

  return { code, status, message };
}

function isTransientGeminiError(err: unknown): boolean {
  const details = extractErrorDetails(err, '');
  const combined = `${details.status ?? ''} ${details.message}`.toLowerCase();
  if (details.code && [429, 500, 502, 503, 504].includes(details.code)) {
    return true;
  }
  return (
    combined.includes('unavailable') ||
    combined.includes('high demand') ||
    combined.includes('overloaded') ||
    combined.includes('resource_exhausted') ||
    combined.includes('try again later') ||
    combined.includes('econnreset') ||
    combined.includes('etimedout') ||
    combined.includes('fetch failed')
  );
}

function formatGeminiHttpError(err: unknown, fallbackMessage: string): { statusCode: number; error: string } {
  const details = extractErrorDetails(err, fallbackMessage);
  const lower = `${details.status ?? ''} ${details.message}`.toLowerCase();

  if (lower.includes('gemini_api_key não configurada') || lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return {
      statusCode: 500,
      error: 'Chave da API Gemini não configurada ou inválida em Settings > Secrets.',
    };
  }
  if (details.code === 403 || lower.includes('permission_denied')) {
    return {
      statusCode: 403,
      error: 'Permissão negada pela API Gemini. Verifique sua chave em Settings > Secrets.',
    };
  }
  if (details.code === 503 || lower.includes('unavailable') || lower.includes('high demand') || lower.includes('overloaded')) {
    return {
      statusCode: 503,
      error: 'Os servidores de IA estão com pico temporário de demanda (erro 503). Tentamos automaticamente e também o modelo alternativo — aguarde alguns segundos e tente novamente.',
    };
  }
  if (details.code === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      statusCode: 429,
      error: 'Limite temporário de requisições da IA atingido (erro 429). Aguarde um momento antes de tentar novamente.',
    };
  }
  if (details.code === 404 || lower.includes('not_found')) {
    return {
      statusCode: 502,
      error: 'Modelo de IA temporariamente indisponível.',
    };
  }

  return {
    statusCode: details.code && details.code >= 400 && details.code < 600 ? details.code : 500,
    error: details.message || fallbackMessage,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withExponentialBackoff<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 850
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !isTransientGeminiError(err)) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 250);
      const delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      await sleep(delay);
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body ?? {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'Áudio em base64 é obrigatório.' });
        return;
      }

      const cleanBase64 = audioBase64.includes(',')
        ? audioBase64.split(',')[1]
        : audioBase64;
      const safeMimeType =
        typeof mimeType === 'string' && mimeType.trim()
          ? mimeType.split(';')[0].trim()
          : 'audio/webm';

      const ai = getAiClient();
      const response = await withExponentialBackoff(
        () =>
          ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: safeMimeType,
                    data: cleanBase64,
                  },
                },
                {
                  text: 'Transcreva exatamente o que foi falado neste áudio (em português ou espanhol), preservando nomes de voluntários, horários e tarefas. Retorne apenas a transcrição.',
                },
              ],
            },
          }),
        3,
        900
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(422).json({ error: 'Não foi possível transcrever o áudio.' });
        return;
      }

      res.json({ text });
    } catch (err) {
      const formatted = formatGeminiHttpError(err, 'Erro ao transcrever áudio.');
      res.status(formatted.statusCode).json({ error: formatted.error });
    }
  });

  app.post('/api/ai/parse-tasks', async (req, res) => {
    try {
      const { text, volunteers = [], dayLabel = '', selectedVolunteer = '' } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Texto das tarefas é obrigatório.' });
        return;
      }

      const ai = getAiClient();
      const volunteerList = Array.isArray(volunteers) ? volunteers.filter(Boolean) : [];
      const targetNote =
        typeof selectedVolunteer === 'string' && selectedVolunteer.trim()
          ? `O administrador pré-selecionou o voluntário "${selectedVolunteer.trim()}". Se o texto não especificar outros nomes claramente, atribua todas as tarefas a "${selectedVolunteer.trim()}".`
          : 'Detecte os nomes dos voluntários no texto. Se não houver nome específico para uma tarefa, use "Todos".';

      const prompt = [
        'Organize o texto abaixo em cartazes diários de tarefas por voluntário para o centro KMC Barcelona.',
        `Rótulo do dia sugerido: "${dayLabel || ''}"`,
        `Voluntários cadastrados: ${volunteerList.length ? volunteerList.join(', ') : 'nenhum informado'}`,
        targetNote,
        'Regras:',
        '- Extraia cada tarefa com: horario (ex: "10-14h", "15h", "19:15h", ou "" se não houver horário), titulo curto e claro, categoria (ex: Cozinha, Panelas, Templo, Tapetes, Banheiros, Quartos, Lavandería, Comedor, Exteriores, Capela, Oficina, Limpeza Geral, Café de la Paz, Técnica), iconKey e descricao curta.',
        '- Escolha iconKey estritamente entre: pots, kitchen, dining, temple, mats, shrine, bath, rooms, laundry, garden, office, library, cafe, stairs, tech, general.',
        '- Se um nome citado se parecer com um voluntário cadastrado, use o nome exato do voluntário cadastrado.',
        '',
        'Texto de entrada:',
        text.trim(),
      ].join('\n');

      const generateForModel = (model: string) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'Você é um assistente de organização de voluntariado do KMC Barcelona. Converta instruções informais ou transcrições de voz em planos estruturados por voluntário.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                dayLabel: { type: Type.STRING },
                plans: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      volunteer: { type: Type.STRING },
                      tasks: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            horario: { type: Type.STRING },
                            titulo: { type: Type.STRING },
                            categoria: { type: Type.STRING },
                            iconKey: { type: Type.STRING },
                            descricao: { type: Type.STRING },
                          },
                          required: ['horario', 'titulo', 'categoria', 'iconKey', 'descricao'],
                        },
                      },
                    },
                    required: ['volunteer', 'tasks'],
                  },
                },
              },
              required: ['dayLabel', 'plans'],
            },
          },
        });

      let response;
      try {
        response = await withExponentialBackoff(() => generateForModel('gemini-4-hydrogen'), 2, 800);
      } catch (primaryErr) {
        if (!isTransientGeminiError(primaryErr)) {
          throw primaryErr;
        }
        // Fallback to secondary free-tier model when primary model hits transient 503/429 high demand
        response = await withExponentialBackoff(() => generateForModel('gemini-3.1-flash-lite'), 2, 700);
      }

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        dayLabel?: string;
        plans?: Array<{
          volunteer: string;
          tasks: Array<{
            horario?: string;
            titulo: string;
            categoria?: string;
            iconKey?: string;
            descricao?: string;
          }>;
        }>;
      };

      res.json({
        dayLabel: parsed.dayLabel || dayLabel || '',
        plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      });
    } catch (err) {
      const formatted = formatGeminiHttpError(err, 'Erro ao organizar tarefas com IA.');
      res.status(formatted.statusCode).json({ error: formatted.error });
    }
  });

  app.use(express.static(path.resolve(__dirname, 'public')));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
