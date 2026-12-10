import { Buffer } from 'node:buffer';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface ParsedErrorDetails {
  code?: number;
  status?: string;
  message: string;
}

export type SupportedLang = 'pt' | 'es' | 'en' | 'ca';

export interface LocalizedTaskFields {
  titulo: string;
  categoria: string;
  descricao: string;
}

export interface ParsedTaskItem {
  horario?: string;
  titulo: string;
  categoria?: string;
  iconKey?: string;
  descricao?: string;
  translations?: Partial<Record<SupportedLang, Partial<LocalizedTaskFields>>>;
}

export interface ParsedPlanOutput {
  dayLabel: string;
  dayLabelTranslations: Record<SupportedLang, string>;
  plans: Array<{
    volunteer: string;
    tasks: Array<{
      horario: string;
      titulo: string;
      categoria: string;
      iconKey: string;
      descricao: string;
      translations: Record<SupportedLang, LocalizedTaskFields>;
    }>;
  }>;
}

const VALID_ICON_KEYS = new Set([
  'pots',
  'kitchen',
  'dining',
  'temple',
  'mats',
  'shrine',
  'bath',
  'rooms',
  'laundry',
  'garden',
  'office',
  'library',
  'cafe',
  'stairs',
  'tech',
  'general',
]);

function readEnvKey(name: string): string {
  const raw = process.env[name] || '';
  return raw.trim().replace(/^["']+|["']+$/g, '').trim();
}

function getGeminiApiKey(): string {
  const key = readEnvKey('GEMINI_API_KEY');
  return key && key !== 'MY_GEMINI_API_KEY' ? key : '';
}

function getGroqApiKey(): string {
  return readEnvKey('GROQ_API_KEY');
}

function getXaiApiKey(): string {
  return readEnvKey('XAI_API_KEY');
}

export function getConfiguredAiProviders() {
  return {
    gemini: Boolean(getGeminiApiKey()),
    groq: Boolean(getGroqApiKey()),
    xai: Boolean(getXaiApiKey()),
  };
}

export function getAiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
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

  if (lower.includes('nenhuma chave de ia configurada') || lower.includes('gemini_api_key não configurada')) {
    return {
      statusCode: 500,
      error:
        'Nenhuma chave de IA está configurada em Production na Vercel (configure GEMINI_API_KEY ou GROQ_API_KEY e faça Redeploy).',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('invalid api key')) {
    return {
      statusCode: 500,
      error:
        'A chave de IA configurada foi recusada pelo provedor. Verifique GEMINI_API_KEY / GROQ_API_KEY / XAI_API_KEY na Vercel.',
    };
  }
  if (details.code === 403 || lower.includes('permission_denied')) {
    return {
      statusCode: 403,
      error: 'Permissão negada pela API de IA. Verifique sua chave nas variáveis de ambiente.',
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
      reject(new Error('AI request timeout (503 unavailable)'));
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

function extensionFromMimeType(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  return 'webm';
}

async function transcribeWithGroqWhisper(
  cleanBase64: string,
  safeMimeType: string,
  groqKey: string
): Promise<string> {
  const audioBuffer = Buffer.from(cleanBase64, 'base64');
  const ext = extensionFromMimeType(safeMimeType);
  let lastErr: unknown;

  for (const whisperModel of ['whisper-large-v3-turbo', 'whisper-large-v3']) {
    const form = new FormData();
    const audioBlob = new Blob([audioBuffer], { type: safeMimeType });
    form.append('file', audioBlob, `audio.${ext}`);
    form.append('model', whisperModel);
    form.append('response_format', 'json');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
        },
        body: form,
        signal: controller.signal,
      });
      const raw = await resp.text();
      if (!resp.ok) {
        const err = new Error(raw || `Groq Whisper HTTP ${resp.status}`) as Error & {
          status?: number;
        };
        err.status = resp.status;
        throw err;
      }
      const parsed = JSON.parse(raw) as { text?: string };
      return (parsed.text ?? '').trim();
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Erro ao transcrever áudio na Groq.');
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

  const geminiKey = getGeminiApiKey();
  const groqKey = getGroqApiKey();

  if (!geminiKey && !groqKey) {
    throw new Error('Nenhuma chave de IA configurada no servidor.');
  }

  let lastErr: unknown;

  if (geminiKey) {
    const ai = getAiClient();
    const geminiTimeoutMs = groqKey ? 6000 : 10000;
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
        geminiTimeoutMs
      );

    try {
      const response = await transcribeWithModel('gemini-3.5-transcribe');
      return (response.text ?? '').trim();
    } catch (primaryErr) {
      lastErr = primaryErr;
      if (isModelFallbackError(primaryErr)) {
        try {
          const response = await transcribeWithModel('gemini-4-hydrogen');
          return (response.text ?? '').trim();
        } catch (secondaryErr) {
          lastErr = secondaryErr;
          if (isModelFallbackError(secondaryErr)) {
            try {
              const response = await transcribeWithModel('gemini-3.1-flash-lite');
              return (response.text ?? '').trim();
            } catch (tertiaryErr) {
              lastErr = tertiaryErr;
            }
          }
        }
      }
    }
  }

  if (groqKey) {
    return await transcribeWithGroqWhisper(cleanBase64, safeMimeType, groqKey);
  }

  throw lastErr instanceof Error ? lastErr : new Error('Erro ao transcrever áudio.');
}

function normalizeLangCode(lang?: string): SupportedLang {
  return lang === 'es' || lang === 'en' || lang === 'ca' ? lang : 'pt';
}

function normalizeParsedPlans(
  rawJsonText: string,
  fallbackDayLabel: string,
  preferredLang: SupportedLang = 'pt'
): ParsedPlanOutput {
  const cleaned = rawJsonText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned || '{}') as {
    dayLabel?: string;
    dayLabelTranslations?: Partial<Record<SupportedLang, string>>;
    plans?: Array<{
      volunteer?: string;
      tasks?: ParsedTaskItem[];
    }>;
  };

  const baseDay = String(parsed.dayLabel || fallbackDayLabel || '').trim();
  const rawDayTrans = parsed.dayLabelTranslations || {};
  const dayLabelTranslations: Record<SupportedLang, string> = {
    pt: String(rawDayTrans.pt || baseDay).trim(),
    es: String(rawDayTrans.es || baseDay).trim(),
    en: String(rawDayTrans.en || baseDay).trim(),
    ca: String(rawDayTrans.ca || baseDay).trim(),
  };

  const plans = Array.isArray(parsed.plans)
    ? parsed.plans
        .filter((p) => p && Array.isArray(p.tasks) && p.tasks.length > 0)
        .map((p) => ({
          volunteer: String(p.volunteer || 'Todos').trim() || 'Todos',
          tasks: (p.tasks || [])
            .filter((t) => t && String(t.titulo || t.translations?.[preferredLang]?.titulo || '').trim() !== '')
            .map((t) => {
              const iconCandidate = String(t.iconKey || 'general').trim().toLowerCase();
              const baseTitle = String(t.titulo || t.translations?.[preferredLang]?.titulo || '').trim();
              const baseCat = String(t.categoria || t.translations?.[preferredLang]?.categoria || 'Geral').trim() || 'Geral';
              const baseDesc = String(t.descricao || t.translations?.[preferredLang]?.descricao || '').trim();
              const rawTr = t.translations || {};
              const buildLangCopy = (code: SupportedLang): LocalizedTaskFields => {
                const entry = rawTr[code];
                return {
                  titulo: String(entry?.titulo || baseTitle).trim() || baseTitle,
                  categoria: String(entry?.categoria || baseCat).trim() || baseCat,
                  descricao: String(entry?.descricao ?? baseDesc).trim(),
                };
              };
              const translations: Record<SupportedLang, LocalizedTaskFields> = {
                pt: buildLangCopy('pt'),
                es: buildLangCopy('es'),
                en: buildLangCopy('en'),
                ca: buildLangCopy('ca'),
              };
              const preferredCopy = translations[preferredLang];
              return {
                horario: String(t.horario || '').trim(),
                titulo: preferredCopy.titulo || baseTitle,
                categoria: preferredCopy.categoria || baseCat,
                iconKey: VALID_ICON_KEYS.has(iconCandidate) ? iconCandidate : 'general',
                descricao: preferredCopy.descricao || baseDesc,
                translations,
              };
            }),
        }))
        .filter((p) => p.tasks.length > 0)
    : [];

  return {
    dayLabel: dayLabelTranslations[preferredLang] || baseDay,
    dayLabelTranslations,
    plans,
  };
}

async function callOpenAiCompatibleJson(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs?: number;
}): Promise<string> {
  const { endpoint, apiKey, model, systemPrompt, userPrompt, timeoutMs = 10000 } = params;

  const attemptRequest = async (useJsonFormat: boolean): Promise<string> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const bodyPayload: Record<string, unknown> = {
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      };
      if (useJsonFormat) {
        bodyPayload.response_format = { type: 'json_object' };
      }
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });
      const raw = await resp.text();
      if (!resp.ok) {
        const err = new Error(raw || `HTTP ${resp.status}`) as Error & { status?: number };
        err.status = resp.status;
        throw err;
      }
      const data = JSON.parse(raw) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return (data.choices?.[0]?.message?.content ?? '{}').trim();
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await attemptRequest(true);
  } catch (err) {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: number }).status)
        : 0;
    if (status === 400) {
      return await attemptRequest(false);
    }
    throw err;
  }
}

async function listActiveGroqChatModels(groqKey: string): Promise<string[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${groqKey}` },
        signal: controller.signal,
      });
      if (!resp.ok) return [];
      const data = (await resp.json()) as { data?: Array<{ id?: string; active?: boolean }> };
      return (data.data || [])
        .filter((m) => m && m.id && m.active !== false)
        .map((m) => String(m.id))
        .filter(
          (id) =>
            !/whisper|guard|orpheus|tts|speech|audio|embed|compound/i.test(id)
        );
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return [];
  }
}

export async function parseTasksWithAi(params: {
  text: string;
  volunteers?: unknown[];
  dayLabel?: string;
  selectedVolunteer?: string;
  lang?: string;
}): Promise<ParsedPlanOutput> {
  const { text, volunteers = [], dayLabel = '', selectedVolunteer = '', lang } = params;
  const targetLang = normalizeLangCode(lang);

  const geminiKey = getGeminiApiKey();
  const groqKey = getGroqApiKey();
  const xaiKey = getXaiApiKey();

  if (!geminiKey && !groqKey && !xaiKey) {
    throw new Error('Nenhuma chave de IA configurada no servidor.');
  }

  const volunteerList = Array.isArray(volunteers) ? volunteers.filter(Boolean) : [];
  const targetNote =
    typeof selectedVolunteer === 'string' && selectedVolunteer.trim()
      ? `O administrador pré-selecionou o voluntário "${selectedVolunteer.trim()}". Se o texto não especificar outros nomes claramente, atribua todas as tarefas a "${selectedVolunteer.trim()}".`
      : 'Detecte os nomes dos voluntários no texto. Se não houver nome específico para uma tarefa, use "Todos".';

  const systemPrompt =
    'Você é um assistente de organização de voluntariado do KMC Barcelona. Converta instruções informais ou transcrições de voz em planos estruturados por voluntário e traduza naturalmente cada título, categoria, descrição e rótulo do dia para os 4 idiomas do app (pt = Português do Brasil, es = Español, en = English, ca = Català). Responda estritamente em JSON válido no formato {"dayLabel": string, "dayLabelTranslations": {"pt": string, "es": string, "en": string, "ca": string}, "plans": [{"volunteer": string, "tasks": [{"horario": string, "titulo": string, "categoria": string, "iconKey": string, "descricao": string, "translations": {"pt": {"titulo": string, "categoria": string, "descricao": string}, "es": {"titulo": string, "categoria": string, "descricao": string}, "en": {"titulo": string, "categoria": string, "descricao": string}, "ca": {"titulo": string, "categoria": string, "descricao": string}}}]}]}.';

  const prompt = [
    'Organize o texto abaixo em cartazes diários de tarefas por voluntário para o centro KMC Barcelona.',
    `Idioma principal selecionado no painel: "${targetLang}"`,
    `Rótulo do dia sugerido: "${dayLabel || ''}"`,
    `Voluntários cadastrados: ${volunteerList.length ? volunteerList.join(', ') : 'nenhum informado'}`,
    targetNote,
    'Regras:',
    '- Extraia cada tarefa com: horario (ex: "10-14h", "15h", "19:15h", ou "" se não houver horário), titulo curto e claro, categoria, iconKey e descricao curta.',
    '- TRADUÇÃO AUTOMÁTICA OBRIGATÓRIA: Preencha "dayLabelTranslations" e "translations" de CADA tarefa nos 4 idiomas: pt (Português), es (Espanhol), en (Inglês) e ca (Catalão), mantendo nomes próprios de voluntários e horários sem alteração.',
    `- Coloque em "dayLabel", "titulo", "categoria" e "descricao" principais a versão no idioma "${targetLang}".`,
    '- Escolha iconKey estritamente entre: pots, kitchen, dining, temple, mats, shrine, bath, rooms, laundry, garden, office, library, cafe, stairs, tech, general.',
    '- Se um nome citado se parecer com um voluntário cadastrado, use o nome exato do voluntário cadastrado.',
    '- Retorne apenas JSON válido.',
    '',
    'Texto de entrada:',
    text.trim(),
  ].join('\n');

  let lastErr: unknown;

  const localizedTaskSchema = {
    type: Type.OBJECT,
    properties: {
      titulo: { type: Type.STRING },
      categoria: { type: Type.STRING },
      descricao: { type: Type.STRING },
    },
    required: ['titulo', 'categoria', 'descricao'],
  };

  if (geminiKey) {
    const ai = getAiClient();
    const geminiTimeoutMs = groqKey || xaiKey ? 6000 : 9000;
    const generateForModel = (model: string, useLowThinking: boolean) =>
      withTimeout(
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                dayLabel: { type: Type.STRING },
                dayLabelTranslations: {
                  type: Type.OBJECT,
                  properties: {
                    pt: { type: Type.STRING },
                    es: { type: Type.STRING },
                    en: { type: Type.STRING },
                    ca: { type: Type.STRING },
                  },
                  required: ['pt', 'es', 'en', 'ca'],
                },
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
                            translations: {
                              type: Type.OBJECT,
                              properties: {
                                pt: localizedTaskSchema,
                                es: localizedTaskSchema,
                                en: localizedTaskSchema,
                                ca: localizedTaskSchema,
                              },
                              required: ['pt', 'es', 'en', 'ca'],
                            },
                          },
                          required: [
                            'horario',
                            'titulo',
                            'categoria',
                            'iconKey',
                            'descricao',
                            'translations',
                          ],
                        },
                      },
                    },
                    required: ['volunteer', 'tasks'],
                  },
                },
              },
              required: ['dayLabel', 'dayLabelTranslations', 'plans'],
            },
          },
        }),
        geminiTimeoutMs
      );

    try {
      const response = await generateForModel('gemini-4-hydrogen', true);
      return normalizeParsedPlans(response.text ?? '{}', dayLabel, targetLang);
    } catch (primaryErr) {
      lastErr = primaryErr;
      if (isModelFallbackError(primaryErr)) {
        try {
          const response = await generateForModel('gemini-3.1-flash-lite', false);
          return normalizeParsedPlans(response.text ?? '{}', dayLabel, targetLang);
        } catch (secondaryErr) {
          lastErr = secondaryErr;
        }
      } else if (!groqKey && !xaiKey) {
        throw primaryErr;
      }
    }
  }

  if (groqKey) {
    const preferredGroqModels = [
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
    ];
    for (const groqModel of preferredGroqModels) {
      try {
        const raw = await callOpenAiCompatibleJson({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: groqKey,
          model: groqModel,
          systemPrompt,
          userPrompt: prompt,
        });
        return normalizeParsedPlans(raw, dayLabel, targetLang);
      } catch (groqErr) {
        lastErr = groqErr;
      }
    }

    const discoveredModels = await listActiveGroqChatModels(groqKey);
    for (const dynamicModel of discoveredModels.filter((m) => !preferredGroqModels.includes(m)).slice(0, 3)) {
      try {
        const raw = await callOpenAiCompatibleJson({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: groqKey,
          model: dynamicModel,
          systemPrompt,
          userPrompt: prompt,
        });
        return normalizeParsedPlans(raw, dayLabel, targetLang);
      } catch (groqErr) {
        lastErr = groqErr;
      }
    }
  }

  if (xaiKey) {
    try {
      const raw = await callOpenAiCompatibleJson({
        endpoint: 'https://api.x.ai/v1/chat/completions',
        apiKey: xaiKey,
        model: 'grok-3-mini',
        systemPrompt,
        userPrompt: prompt,
      });
      return normalizeParsedPlans(raw, dayLabel, targetLang);
    } catch (xaiErr) {
      lastErr = xaiErr;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Erro ao organizar tarefas com IA.');
}

export interface PlanToTranslateInput {
  id: string;
  dayLabel?: string;
  steps: Array<{
    titulo: string;
    categoria?: string;
    descricao?: string;
  }>;
}

export interface TranslatedPlanResult {
  id: string;
  dayLabelTranslations: Record<SupportedLang, string>;
  steps: Array<{
    translations: Record<SupportedLang, LocalizedTaskFields>;
  }>;
}

function normalizeTranslatedPlansResponse(
  rawJsonText: string,
  inputPlans: PlanToTranslateInput[]
): { plans: TranslatedPlanResult[] } {
  const cleaned = rawJsonText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned || '{}') as {
    plans?: Array<{
      id?: string;
      dayLabelTranslations?: Partial<Record<SupportedLang, string>>;
      steps?: Array<{
        translations?: Partial<Record<SupportedLang, Partial<LocalizedTaskFields>>>;
      }>;
    }>;
  };

  const outList = Array.isArray(parsed.plans) ? parsed.plans : [];

  return {
    plans: inputPlans.map((src, pIdx) => {
      const candidate =
        outList.find((item) => item && String(item.id || '') === String(src.id)) ||
        outList[pIdx] ||
        {};
      const rawDay = src.dayLabel || '';
      const rawDayTr = candidate.dayLabelTranslations || {};
      const dayLabelTranslations: Record<SupportedLang, string> = {
        pt: String(rawDayTr.pt || rawDay).trim(),
        es: String(rawDayTr.es || rawDay).trim(),
        en: String(rawDayTr.en || rawDay).trim(),
        ca: String(rawDayTr.ca || rawDay).trim(),
      };
      const candidateSteps = Array.isArray(candidate.steps) ? candidate.steps : [];
      const steps = src.steps.map((st, sIdx) => {
        const candStep = candidateSteps[sIdx] || {};
        const tr = candStep.translations || {};
        const buildLang = (code: SupportedLang): LocalizedTaskFields => ({
          titulo: String(tr[code]?.titulo || st.titulo).trim() || st.titulo,
          categoria: String(tr[code]?.categoria || st.categoria || 'Geral').trim() || 'Geral',
          descricao: String(tr[code]?.descricao ?? st.descricao ?? '').trim(),
        });
        return {
          translations: {
            pt: buildLang('pt'),
            es: buildLang('es'),
            en: buildLang('en'),
            ca: buildLang('ca'),
          },
        };
      });

      return {
        id: src.id,
        dayLabelTranslations,
        steps,
      };
    }),
  };
}

export async function translatePlansWithAi(
  plans: PlanToTranslateInput[]
): Promise<{ plans: TranslatedPlanResult[] }> {
  const safePlans = plans
    .filter((p) => p && p.id && Array.isArray(p.steps) && p.steps.length > 0)
    .slice(0, 12);

  if (safePlans.length === 0) {
    return { plans: [] };
  }

  const geminiKey = getGeminiApiKey();
  const groqKey = getGroqApiKey();
  const xaiKey = getXaiApiKey();

  if (!geminiKey && !groqKey && !xaiKey) {
    throw new Error('Nenhuma chave de IA configurada no servidor.');
  }

  const systemPrompt =
    'Você é um tradutor especializado do centro budista Kadampa KMC Barcelona. Traduza naturalmente rótulos de dia, títulos, categorias e descrições de tarefas de voluntariado para os 4 idiomas (pt = Português do Brasil, es = Español, en = English, ca = Català). Preserve números, datas e nomes próprios de lugares/programas (ex: Tushita, KMC, Café de la Paz). Nunca devolva o texto sem traduzir nos idiomas diferentes do idioma de origem. Responda estritamente em JSON válido no formato {"plans": [{"id": string, "dayLabelTranslations": {"pt": string, "es": string, "en": string, "ca": string}, "steps": [{"translations": {"pt": {"titulo": string, "categoria": string, "descricao": string}, "es": {"titulo": string, "categoria": string, "descricao": string}, "en": {"titulo": string, "categoria": string, "descricao": string}, "ca": {"titulo": string, "categoria": string, "descricao": string}}}]}]}.';

  const userPrompt = [
    'Traduza fielmente TODOS os planos abaixo para pt, es, en e ca mantendo exatamente os mesmos "id" e a mesma quantidade e ordem de "steps":',
    JSON.stringify(
      safePlans.map((p) => ({
        id: p.id,
        dayLabel: p.dayLabel || '',
        steps: p.steps.map((st) => ({
          titulo: st.titulo,
          categoria: st.categoria || '',
          descricao: st.descricao || '',
        })),
      }))
    ),
  ].join('\n');

  let lastErr: unknown;

  const localizedTaskSchema = {
    type: Type.OBJECT,
    properties: {
      titulo: { type: Type.STRING },
      categoria: { type: Type.STRING },
      descricao: { type: Type.STRING },
    },
    required: ['titulo', 'categoria', 'descricao'],
  };

  if (geminiKey) {
    const ai = getAiClient();
    const geminiTimeoutMs = groqKey || xaiKey ? 6000 : 9000;
    const runGemini = (model: string, useLowThinking: boolean) =>
      withTimeout(
        ai.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                plans: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      dayLabelTranslations: {
                        type: Type.OBJECT,
                        properties: {
                          pt: { type: Type.STRING },
                          es: { type: Type.STRING },
                          en: { type: Type.STRING },
                          ca: { type: Type.STRING },
                        },
                        required: ['pt', 'es', 'en', 'ca'],
                      },
                      steps: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            translations: {
                              type: Type.OBJECT,
                              properties: {
                                pt: localizedTaskSchema,
                                es: localizedTaskSchema,
                                en: localizedTaskSchema,
                                ca: localizedTaskSchema,
                              },
                              required: ['pt', 'es', 'en', 'ca'],
                            },
                          },
                          required: ['translations'],
                        },
                      },
                    },
                    required: ['id', 'dayLabelTranslations', 'steps'],
                  },
                },
              },
              required: ['plans'],
            },
          },
        }),
        geminiTimeoutMs
      );

    try {
      const response = await runGemini('gemini-4-hydrogen', true);
      return normalizeTranslatedPlansResponse(response.text ?? '{}', safePlans);
    } catch (primaryErr) {
      lastErr = primaryErr;
      if (isModelFallbackError(primaryErr)) {
        try {
          const response = await runGemini('gemini-3.1-flash-lite', false);
          return normalizeTranslatedPlansResponse(response.text ?? '{}', safePlans);
        } catch (secondaryErr) {
          lastErr = secondaryErr;
        }
      } else if (!groqKey && !xaiKey) {
        throw primaryErr;
      }
    }
  }

  if (groqKey) {
    const preferredGroqModels = [
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
    ];
    for (const groqModel of preferredGroqModels) {
      try {
        const raw = await callOpenAiCompatibleJson({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: groqKey,
          model: groqModel,
          systemPrompt,
          userPrompt,
        });
        return normalizeTranslatedPlansResponse(raw, safePlans);
      } catch (groqErr) {
        lastErr = groqErr;
      }
    }
    const discoveredModels = await listActiveGroqChatModels(groqKey);
    for (const dynamicModel of discoveredModels.filter((m) => !preferredGroqModels.includes(m)).slice(0, 2)) {
      try {
        const raw = await callOpenAiCompatibleJson({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: groqKey,
          model: dynamicModel,
          systemPrompt,
          userPrompt,
        });
        return normalizeTranslatedPlansResponse(raw, safePlans);
      } catch (groqErr) {
        lastErr = groqErr;
      }
    }
  }

  if (xaiKey) {
    try {
      const raw = await callOpenAiCompatibleJson({
        endpoint: 'https://api.x.ai/v1/chat/completions',
        apiKey: xaiKey,
        model: 'grok-3-mini',
        systemPrompt,
        userPrompt,
      });
      return normalizeTranslatedPlansResponse(raw, safePlans);
    } catch (xaiErr) {
      lastErr = xaiErr;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Erro ao traduzir tarefas com IA.');
}

const TARGET_LANG_DISPLAY: Record<SupportedLang, string> = {
  pt: 'Português (Brasil)',
  es: 'Español',
  en: 'English',
  ca: 'Català',
};

function normalizeSupportedLangCode(raw?: string): SupportedLang {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'es' || clean === 'en' || clean === 'ca' || clean === 'pt') {
    return clean;
  }
  return 'pt';
}

function normalizeBatchTextTranslationsResponse(
  rawJsonText: string,
  uniqueTexts: string[]
): { translations: Record<string, string> } {
  const cleaned = rawJsonText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned || '{}') as {
    items?: Array<{ i?: number; dst?: string }>;
  };

  const out: Record<string, string> = {};
  uniqueTexts.forEach((src) => {
    out[src] = src;
  });

  if (Array.isArray(parsed.items)) {
    for (const item of parsed.items) {
      if (!item || typeof item.i !== 'number') continue;
      const idx = Math.trunc(item.i);
      if (idx < 0 || idx >= uniqueTexts.length) continue;
      const dst = typeof item.dst === 'string' ? item.dst.trim() : '';
      if (dst) {
        out[uniqueTexts[idx]] = dst;
      }
    }
  }

  return { translations: out };
}

export async function translateTextsBatchWithAi(params: {
  lang?: string;
  texts: string[];
}): Promise<{ translations: Record<string, string> }> {
  const targetLang = normalizeSupportedLangCode(params.lang);
  const uniqueTexts: string[] = [];
  const seen = new Set<string>();

  for (const raw of params.texts || []) {
    const clean = String(raw || '').trim().slice(0, 1200);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    uniqueTexts.push(clean);
    if (uniqueTexts.length >= 28) break;
  }

  if (uniqueTexts.length === 0) {
    return { translations: {} };
  }

  const geminiKey = getGeminiApiKey();
  const groqKey = getGroqApiKey();
  const xaiKey = getXaiApiKey();

  if (!geminiKey && !groqKey && !xaiKey) {
    throw new Error('Nenhuma chave de IA configurada no servidor.');
  }

  const targetLangName = TARGET_LANG_DISPLAY[targetLang];
  const systemPrompt =
    `Você é um tradutor especializado do centro budista Kadampa KMC Barcelona. ` +
    `Traduza cada item para ${targetLangName} (${targetLang}) de forma natural, acolhedora e fiel. ` +
    `Se o texto já estiver em ${targetLangName}, mantenha-o natural nesse idioma. ` +
    `Preserve horários, datas, números, URLs, quebras de linha e nomes próprios (ex: Tushita, KMC Barcelona, Kadampa, nomes de pessoas). ` +
    `Responda estritamente em JSON válido no formato {"items": [{"i": number, "dst": string}]}.`;

  const userPrompt = [
    `Traduza todos os itens abaixo para ${targetLangName} (${targetLang}), mantendo exatamente o índice "i":`,
    JSON.stringify(uniqueTexts.map((text, i) => ({ i, text }))),
  ].join('\n');

  let lastErr: unknown;

  if (geminiKey) {
    const ai = getAiClient();
    const geminiTimeoutMs = groqKey || xaiKey ? 6000 : 9000;
    const runGemini = (model: string, useLowThinking: boolean) =>
      withTimeout(
        ai.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      i: { type: Type.INTEGER },
                      dst: { type: Type.STRING },
                    },
                    required: ['i', 'dst'],
                  },
                },
              },
              required: ['items'],
            },
          },
        }),
        geminiTimeoutMs
      );

    try {
      const response = await runGemini('gemini-4-hydrogen', true);
      return normalizeBatchTextTranslationsResponse(response.text ?? '{}', uniqueTexts);
    } catch (primaryErr) {
      lastErr = primaryErr;
      if (isModelFallbackError(primaryErr)) {
        try {
          const response = await runGemini('gemini-3.1-flash-lite', false);
          return normalizeBatchTextTranslationsResponse(response.text ?? '{}', uniqueTexts);
        } catch (secondaryErr) {
          lastErr = secondaryErr;
        }
      } else if (!groqKey && !xaiKey) {
        throw primaryErr;
      }
    }
  }

  if (groqKey) {
    const preferredGroqModels = [
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
    ];
    for (const groqModel of preferredGroqModels) {
      try {
        const raw = await callOpenAiCompatibleJson({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: groqKey,
          model: groqModel,
          systemPrompt,
          userPrompt,
        });
        return normalizeBatchTextTranslationsResponse(raw, uniqueTexts);
      } catch (groqErr) {
        lastErr = groqErr;
      }
    }
    const discoveredModels = await listActiveGroqChatModels(groqKey);
    for (const dynamicModel of discoveredModels.filter((m) => !preferredGroqModels.includes(m)).slice(0, 2)) {
      try {
        const raw = await callOpenAiCompatibleJson({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: groqKey,
          model: dynamicModel,
          systemPrompt,
          userPrompt,
        });
        return normalizeBatchTextTranslationsResponse(raw, uniqueTexts);
      } catch (groqErr) {
        lastErr = groqErr;
      }
    }
  }

  if (xaiKey) {
    try {
      const raw = await callOpenAiCompatibleJson({
        endpoint: 'https://api.x.ai/v1/chat/completions',
        apiKey: xaiKey,
        model: 'grok-3-mini',
        systemPrompt,
        userPrompt,
      });
      return normalizeBatchTextTranslationsResponse(raw, uniqueTexts);
    } catch (xaiErr) {
      lastErr = xaiErr;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Erro ao traduzir textos com IA.');
}


