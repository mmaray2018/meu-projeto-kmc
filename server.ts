import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type * as WebPush from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPush;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, '.data');
const VAPID_FILE = path.resolve(DATA_DIR, 'vapid-keys.json');
const SUBSCRIPTIONS_FILE = path.resolve(DATA_DIR, 'push-subscriptions.json');

interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  volunteerId: string;
  volunteerName: string;
  volunteerNorm: string;
  updatedAt: string;
}

function normalizeVolText(value?: string | null): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

let cachedVapid: VapidKeys | null = null;

function getVapidKeys(): VapidKeys {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@kmcbarcelona.org';

  if (envPublic && envPrivate) {
    cachedVapid = { publicKey: envPublic, privateKey: envPrivate, subject };
    webpush.setVapidDetails(subject, envPublic, envPrivate);
    return cachedVapid;
  }

  if (cachedVapid) {
    return cachedVapid;
  }

  try {
    ensureDataDir();
    if (
      VAPID_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(VAPID_FILE)
    ) {
      const parsed = JSON.parse(
        fs.readFileSync(VAPID_FILE, 'utf8')
      ) as Partial<VapidKeys>;
      if (parsed.publicKey && parsed.privateKey) {
        cachedVapid = {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: parsed.subject || subject,
        };
        webpush.setVapidDetails(
          cachedVapid.subject,
          cachedVapid.publicKey,
          cachedVapid.privateKey
        );
        return cachedVapid;
      }
    }
  } catch {
    // Regenerate below if disk read failed
  }

  const generated = webpush.generateVAPIDKeys();
  cachedVapid = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
  };
  try {
    ensureDataDir();
    if (VAPID_FILE.startsWith(DATA_DIR + path.sep)) {
      fs.writeFileSync(VAPID_FILE, JSON.stringify(cachedVapid, null, 2), {
        mode: 0o600,
      });
    }
  } catch {
    // Keep in-memory VAPID keys if disk is read-only
  }
  webpush.setVapidDetails(
    cachedVapid.subject,
    cachedVapid.publicKey,
    cachedVapid.privateKey
  );
  return cachedVapid;
}

let memorySubscriptions: StoredPushSubscription[] = [];

function readSubscriptions(): StoredPushSubscription[] {
  try {
    ensureDataDir();
    if (
      SUBSCRIPTIONS_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(SUBSCRIPTIONS_FILE)
    ) {
      const parsed = JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        memorySubscriptions = parsed as StoredPushSubscription[];
        return memorySubscriptions;
      }
    }
  } catch {
    // Fallback to memory cache
  }
  return memorySubscriptions;
}

function writeSubscriptions(list: StoredPushSubscription[]): void {
  memorySubscriptions = list;
  try {
    ensureDataDir();
    if (SUBSCRIPTIONS_FILE.startsWith(DATA_DIR + path.sep)) {
      fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(list, null, 2), {
        mode: 0o600,
      });
    }
  } catch {
    // Keep in-memory list if disk write fails
  }
}

function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host === '0.0.0.0' ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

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
    combined.includes('no disponible') ||
    combined.includes('indispon') ||
    combined.includes('high demand') ||
    combined.includes('alta demanda') ||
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
      error: 'Os servidores de IA estão com pico temporário de demanda (erro 503). Tentamos automaticamente e também os modelos alternativos — aguarde alguns segundos e tente novamente.',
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
      const transcribeWithModel = (model: string) =>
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
        });

      let response;
      try {
        response = await withExponentialBackoff(
          () => transcribeWithModel('gemini-3.5-transcribe'),
          2,
          800
        );
      } catch (primaryErr) {
        if (!isTransientGeminiError(primaryErr)) {
          throw primaryErr;
        }
        try {
          response = await withExponentialBackoff(
            () => transcribeWithModel('gemini-4-hydrogen'),
            2,
            700
          );
        } catch (secondaryErr) {
          if (!isTransientGeminiError(secondaryErr)) {
            throw secondaryErr;
          }
          response = await withExponentialBackoff(
            () => transcribeWithModel('gemini-3.1-flash-lite'),
            2,
            700
          );
        }
      }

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

      const generateForModel = (model: string, useLowThinking: boolean) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            ...(useLowThinking
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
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
        response = await withExponentialBackoff(
          () => generateForModel('gemini-4-hydrogen', true),
          2,
          800
        );
      } catch (primaryErr) {
        if (!isTransientGeminiError(primaryErr)) {
          throw primaryErr;
        }
        // Fallback to secondary free-tier model when primary model hits transient 503/429 high demand
        response = await withExponentialBackoff(
          () => generateForModel('gemini-3.1-flash-lite', false),
          3,
          800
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

      res.json({
        dayLabel: parsed.dayLabel || dayLabel || '',
        plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      });
    } catch (err) {
      const formatted = formatGeminiHttpError(err, 'Erro ao organizar tarefas com IA.');
      res.status(formatted.statusCode).json({ error: formatted.error });
    }
  });

  app.get('/api/push/public-key', (_req, res) => {
    try {
      const keys = getVapidKeys();
      res.json({ publicKey: keys.publicKey, supported: true });
    } catch {
      res.status(500).json({ error: 'Não foi possível inicializar as chaves Push.' });
    }
  });

  app.post('/api/push/subscribe', (req, res) => {
    try {
      const { volunteerId = '', volunteerName = '', subscription } = req.body ?? {};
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
          typeof subscription.expirationTime === 'number'
            ? subscription.expirationTime
            : null,
        keys: {
          p256dh: subscription.keys.p256dh.trim().slice(0, 512),
          auth: subscription.keys.auth.trim().slice(0, 512),
        },
        volunteerId: cleanVolId,
        volunteerName: cleanVolName,
        volunteerNorm: normalizeVolText(cleanVolName),
        updatedAt: new Date().toISOString(),
      };

      const existing = readSubscriptions().filter(
        (item) => item.endpoint !== nextEntry.endpoint
      );
      existing.push(nextEntry);
      writeSubscriptions(existing);

      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Erro ao salvar subscrição Push.' });
    }
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    try {
      const { endpoint } = req.body ?? {};
      if (typeof endpoint !== 'string' || !endpoint.trim()) {
        res.status(400).json({ error: 'Endpoint obrigatório.' });
        return;
      }
      const remaining = readSubscriptions().filter(
        (item) => item.endpoint !== endpoint
      );
      writeSubscriptions(remaining);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Erro ao remover subscrição Push.' });
    }
  });

  app.get('/api/push/stats', (_req, res) => {
    const subs = readSubscriptions();
    const volunteerNames = Array.from(
      new Set(subs.map((s) => s.volunteerName).filter(Boolean))
    );
    res.json({
      totalDevices: subs.length,
      volunteerNames,
    });
  });

  app.post('/api/push/send', async (req, res) => {
    try {
      const {
        targetType = 'group',
        volunteerId = '',
        volunteerName = '',
        title = 'KMC Barcelona',
        body = '',
        url = '/voluntario',
        tag = 'kmc-aviso',
      } = req.body ?? {};

      if (typeof body !== 'string' || !body.trim()) {
        res.status(400).json({ error: 'Mensagem da notificação é obrigatória.' });
        return;
      }

      getVapidKeys();
      const allSubs = readSubscriptions();
      const targetId = String(volunteerId || '').trim();
      const targetNorm = normalizeVolText(volunteerName);

      const recipients =
        targetType === 'group' || targetNorm === 'todos'
          ? allSubs
          : allSubs.filter((sub) => {
              if (targetId && !targetId.startsWith('nome:') && sub.volunteerId === targetId) {
                return true;
              }
              return Boolean(targetNorm) && sub.volunteerNorm === targetNorm;
            });

      if (recipients.length === 0) {
        res.json({ ok: true, targeted: 0, sent: 0, failed: 0 });
        return;
      }

      const safeTitle = String(title || 'KMC Barcelona').trim().slice(0, 140);
      const safeBody = body.trim().slice(0, 500);
      const safeUrl =
        typeof url === 'string' && url.startsWith('/') ? url : '/voluntario';
      const safeTag = String(tag || 'kmc-aviso').trim().slice(0, 64);

      const payload = JSON.stringify({
        title: safeTitle,
        body: safeBody,
        url: safeUrl,
        tag: safeTag,
      });

      const expiredEndpoints = new Set<string>();
      let sent = 0;
      let failed = 0;

      await Promise.all(
        recipients.map(async (sub) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                expirationTime: sub.expirationTime ?? null,
                keys: sub.keys,
              },
              payload,
              { TTL: 86400, urgency: 'high' }
            );
            sent += 1;
          } catch (err) {
            failed += 1;
            const statusCode =
              typeof err === 'object' && err !== null && 'statusCode' in err
                ? Number((err as { statusCode?: number }).statusCode)
                : 0;
            if (statusCode === 404 || statusCode === 410) {
              expiredEndpoints.add(sub.endpoint);
            }
          }
        })
      );

      if (expiredEndpoints.size > 0) {
        const cleaned = allSubs.filter((s) => !expiredEndpoints.has(s.endpoint));
        writeSubscriptions(cleaned);
      }

      res.json({
        ok: true,
        targeted: recipients.length,
        sent,
        failed,
      });
    } catch {
      res.status(500).json({ error: 'Erro ao disparar notificações Push.' });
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
