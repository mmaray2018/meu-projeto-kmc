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
      const response = await ai.models.generateContent({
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
      });

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(422).json({ error: 'Não foi possível transcrever o áudio.' });
        return;
      }

      res.json({ text });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao transcrever áudio.';
      res.status(500).json({ error: message });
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

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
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
      const message = err instanceof Error ? err.message : 'Erro ao organizar tarefas com IA.';
      res.status(500).json({ error: message });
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
