import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  formatGeminiHttpError,
  getConfiguredAiProviders,
  parseTasksWithAi,
  transcribeAudioBase64,
  translatePlansWithAi,
  translateTextsBatchWithAi,
  type PlanToTranslateInput,
} from './api/_lib/ai.ts';
import {
  dispatchWebPushNotifications,
  getVapidKeys,
  isValidPushEndpoint,
  normalizeVolText,
  readSubscriptions,
  type StoredPushSubscription,
  writeSubscriptions,
} from './api/_lib/push.ts';
import { resolveAndFetchAudio } from './api/_lib/audioProxy.ts';
import { handleAdminAuthRequest } from './api/_lib/adminAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, providers: getConfiguredAiProviders() });
  });

  app.get('/api/admin/auth', async (req, res) => {
    await handleAdminAuthRequest(
      { method: req.method, body: req.body, headers: req.headers },
      res
    );
  });

  app.post('/api/admin/auth', async (req, res) => {
    await handleAdminAuthRequest(
      { method: req.method, body: req.body, headers: req.headers },
      res
    );
  });

  app.get('/api/audio-proxy', async (req, res) => {
    const rawParam = req.query?.url;
    const targetUrl = Array.isArray(rawParam)
      ? String(rawParam[0] || '')
      : String(rawParam || '');
    const probeOnly = String(req.query?.probe || '') === '1';

    const result = await resolveAndFetchAudio(targetUrl);
    if (!result.ok) {
      res.status(result.statusCode).json({
        error: result.message,
        code: result.code,
      });
      return;
    }

    if (probeOnly) {
      res.json({ ok: true, contentType: result.contentType });
      return;
    }

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Content-Length', String(result.buffer.byteLength));
    res.status(200).send(Buffer.from(result.buffer));
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body ?? {};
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

      res.json({ text });
    } catch (err) {
      const formatted = formatGeminiHttpError(err, 'Erro ao transcrever áudio.');
      res.status(formatted.statusCode).json({ error: formatted.error });
    }
  });

  app.post('/api/ai/parse-tasks', async (req, res) => {
    try {
      const {
        mode,
        plans,
        texts,
        text,
        volunteers = [],
        dayLabel = '',
        selectedVolunteer = '',
        lang = 'pt',
      } = req.body ?? {};

      if (mode === 'translate') {
        const plansInput = Array.isArray(plans) ? (plans as PlanToTranslateInput[]) : [];
        const translated = await translatePlansWithAi(plansInput);
        res.json(translated);
        return;
      }

      if (mode === 'translate_texts') {
        const textsInput = Array.isArray(texts)
          ? texts.filter((item): item is string => typeof item === 'string')
          : [];
        const translated = await translateTextsBatchWithAi({
          lang: typeof lang === 'string' ? lang : 'pt',
          texts: textsInput,
        });
        res.json(translated);
        return;
      }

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

      res.json(result);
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

  app.post('/api/push/subscribe', async (req, res) => {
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

      const existing = (await readSubscriptions()).filter(
        (item) => item.endpoint !== nextEntry.endpoint
      );
      existing.push(nextEntry);
      await writeSubscriptions(existing);

      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Erro ao salvar subscrição Push.' });
    }
  });

  app.post('/api/push/unsubscribe', async (req, res) => {
    try {
      const { endpoint } = req.body ?? {};
      if (typeof endpoint !== 'string' || !endpoint.trim()) {
        res.status(400).json({ error: 'Endpoint obrigatório.' });
        return;
      }
      const remaining = (await readSubscriptions()).filter(
        (item) => item.endpoint !== endpoint
      );
      await writeSubscriptions(remaining);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Erro ao remover subscrição Push.' });
    }
  });

  app.get('/api/push/stats', async (_req, res) => {
    const subs = await readSubscriptions();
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

      const result = await dispatchWebPushNotifications({
        targetType,
        volunteerId,
        volunteerName,
        title,
        body,
        url,
        tag,
      });

      res.json(result);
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
