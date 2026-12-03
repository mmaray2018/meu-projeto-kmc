import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface ParsedErrorDetails {
  code?: number;
  status?: string;
  message: string;
}

export function getAiClient(): GoogleGenAI {
  const rawKey = process.env.GEMINI_API_KEY || '';
  const apiKey = rawKey.trim().replace(/^["']+|["']+$/g, '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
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

export function extractErrorDetails(err: unknown, fallbackMessage: string): ParsedErrorDetails {
  const rawMessage = err instanceof Error ? err.message : String(err ?? fallbackMessage);
  const obj = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : {};
  let code =
    typeof obj.status === 'number'
      ? obj.status
      : typeof obj.code === 'number'
      ? obj.code
      : undefined;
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

export function isTransientGeminiError(err: unknown): boolean {
  const details = extractErrorDetails(err, '');
  const combined = `${details.status ?? ''} ${details.message}`.toLowerCase();
  if (details.code && [429, 500, 502, 503, 504].includes(details.code)) {
    return true;
  }
  return (
    combined.includes('unavailable') ||
    combined.includes('no disponible') ||
    combined.includes('indispon') ||
    combined.includes('high demand') ||
    combined.includes('alta demanda') ||
    combined.includes('overloaded') ||
    combined.includes('resource_exhausted') ||
    combined.includes('try again later') ||
    combined.includes('econnreset') ||
    combined.includes('etimedout') ||
    combined.includes('timeout') ||
    combined.includes('fetch failed')
  );
}

export function formatGeminiHttpError(
  err: unknown,
  fallbackMessage: string
): { statusCode: number; error: string } {
  const details = extractErrorDetails(err, fallbackMessage);
  const lower = `${details.status ?? ''} ${details.message}`.toLowerCase();

  if (lower.includes('gemini_api_key não configurada')) {
    return {
      statusCode: 500,
      error:
        'A variável GEMINI_API_KEY está vazia ou não foi ativada em Production na Vercel (marque Production e clique em Redeploy).',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return {
      statusCode: 500,
      error:
        'O Google recusou a GEMINI_API_KEY configurada. Verifique se você colou uma chave Gemini válida (começa com AQ. ou AIza...) de aistudio.google.com/apikey.',
    };
  }
  if (details.code === 403 || lower.includes('permission_denied')) {
    return {
      statusCode: 403,
      error: 'Permissão negada pela API Gemini. Verifique sua chave GEMINI_API_KEY.',
    };
  }
  if (
    details.code === 503 ||
    lower.includes('unavailable') ||
    lower.includes('no disponible') ||
    lower.includes('high demand') ||
    lower.includes('alta demanda') ||
    lower.includes('overloaded')
  ) {
    return {
      statusCode: 503,
      error:
        'Os servidores de IA estão com pico temporário de demanda (erro 503). Tentamos automaticamente e também os modelos alternativos — aguarde alguns segundos e tente novamente.',
    };
  }
  if (details.code === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      statusCode: 429,
      error:
        'Limite temporário de requisições da IA atingido (erro 429). Aguarde um momento antes de tentar novamente.',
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

export function isModelFallbackError(err: unknown): boolean {
  if (isTransientGeminiError(err)) return true;
  const details = extractErrorDetails(err, '');
  const combined = `${details.status ?? ''} ${details.message}`.toLowerCase();
  return details.code === 404 || combined.includes('not_found') || combined.includes('not found');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Gemini request timeout (503 unavailable)'));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function withExponentialBackoff<T>(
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
      const jitter = Math.floor(Math.random() * 200);
      const delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      await sleep(delay);
    }
  }
  throw lastError;
}

export async function transcribeAudioBase64(
  audioBase64: string,
  mimeType?: string
): Promise<string> {
  const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
  const safeMimeType =
    typeof mimeType === 'string' && mimeType.trim()
      ? mimeType.split(';')[0].trim()
      : 'audio/webm';

  const ai = getAiClient();
  const transcribeWithModel = (model: string) =>
    withTimeout(
      ai.models.generateContent({
        model,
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
      12000
    );

  let response;
  try {
    response = await transcribeWithModel('gemini-3.5-transcribe');
  } catch (primaryErr) {
    if (!isModelFallbackError(primaryErr)) {
      throw primaryErr;
    }
    try {
      response = await transcribeWithModel('gemini-4-hydrogen');
    } catch (secondaryErr) {
      if (!isModelFallbackError(secondaryErr)) {
        throw secondaryErr;
      }
      response = await withExponentialBackoff(
        () => transcribeWithModel('gemini-3.1-flash-lite'),
        2,
        600
      );
    }
  }

  return (response.text ?? '').trim();
}

export async function parseTasksWithAi(params: {
  text: string;
  volunteers?: unknown[];
  dayLabel?: string;
  selectedVolunteer?: string;
}) {
  const { text, volunteers = [], dayLabel = '', selectedVolunteer = '' } = params;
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

  const generateForModel = (model: string, useLowThinking: boolean) =>
    withTimeout(
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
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
      }),
      9000
    );

  let response;
  try {
    response = await generateForModel('gemini-4-hydrogen', true);
  } catch (primaryErr) {
    if (!isModelFallbackError(primaryErr)) {
      throw primaryErr;
    }
    response = await withExponentialBackoff(
      () => generateForModel('gemini-3.1-flash-lite', false),
      2,
      650
    );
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

  return {
    dayLabel: parsed.dayLabel || dayLabel || '',
    plans: Array.isArray(parsed.plans) ? parsed.plans : [],
  };
}
