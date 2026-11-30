import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Mic,
  Square,
  Lightbulb,
  Download,
  Rocket,
  Trash2,
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Copy,
  BookmarkPlus,
  MessageCircle,
} from 'lucide-react';
import type { AiPlanTemplate, AiPlanningCardData, Task, Volunteer } from '../../types';
import { deleteRow, getTable, postSeguro, upsertConfigKey } from '../../services/supabase';
import { normalizeText } from '../../utils/volunteerScope';
import { PLAN_STEP_PALETTE, SVG_ICONS, getTaskVisual } from '../../utils/taskVisuals';
import {
  downloadAiPlanPng,
  getDefaultAiDayLabel,
  renderAiPlanPngBlob,
  triggerBlobDownload,
  type ExportablePlan,
} from '../../utils/planPngExport';
import { sendPushNotification } from '../../utils/pushNotifications';
import { buildWhatsAppShareUrl } from '../../utils/whatsapp';

interface GeneratedPlanTask {
  horario: string;
  titulo: string;
  categoria: string;
  iconKey: string;
  descricao: string;
}

interface GeneratedPlan {
  volunteer: string;
  tasks: GeneratedPlanTask[];
}

interface AdminAiTabProps {
  volunteers: Volunteer[];
  tasks: Task[];
  publishedPlannings: AiPlanningCardData[];
  planTemplates: AiPlanTemplate[];
  onReload: () => Promise<void>;
}

async function readAiJsonResponse<T>(resp: Response): Promise<T & { error?: string }> {
  const raw = await resp.text();
  try {
    const parsed = JSON.parse(raw) as T & { error?: unknown };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim().startsWith('{')) {
      try {
        const inner = JSON.parse(parsed.error) as {
          error?: { code?: number; status?: string; message?: string };
        };
        const code = inner.error?.code;
        if (code === 503 || resp.status === 503) {
          return {
            ...parsed,
            error:
              'Os servidores de IA estão com pico temporário de demanda (erro 503). Aguarde alguns segundos e tente novamente.',
          };
        }
        if (inner.error?.message) {
          return { ...parsed, error: inner.error.message };
        }
      } catch {
        // Keep parsed.error as string
      }
    }
    return parsed as T & { error?: string };
  } catch {
    if (resp.status === 503) {
      throw new Error(
        'Os servidores de IA estão com pico temporário de demanda (503). Aguarde alguns segundos e tente novamente.'
      );
    }
    throw new Error(`Erro HTTP ${resp.status} ao comunicar com o servidor de IA.`);
  }
}

const ARROWS_DOWN_SVG = (
  <svg
    width="16"
    height="18"
    viewBox="0 0 16 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="8" y1="2" x2="8" y2="15" />
    <polyline points="3,10 8,15 13,10" />
  </svg>
);

export const AdminAiTab: React.FC<AdminAiTabProps> = ({
  volunteers,
  tasks,
  publishedPlannings,
  planTemplates,
  onReload,
}) => {
  const [selectedVolunteer, setSelectedVolunteer] = useState<string>('');
  const [dayLabel, setDayLabel] = useState<string>(() => getDefaultAiDayLabel());
  const [dateIso, setDateIso] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [promptInput, setPromptInput] = useState<string>('');
  const [generatedPlans, setGeneratedPlans] = useState<GeneratedPlan[]>([]);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmDelPlanId, setConfirmDelPlanId] = useState<string | null>(null);
  const [clonePlanId, setClonePlanId] = useState<string | null>(null);
  const [cloneTargetVol, setCloneTargetVol] = useState<string>('');
  const [cloneDateIso, setCloneDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [cloneDayLabel, setCloneDayLabel] = useState<string>(() => getDefaultAiDayLabel());
  const [saveTplPlanId, setSaveTplPlanId] = useState<string | null>(null);
  const [tplNameInput, setTplNameInput] = useState<string>('');
  const [sharingWaKey, setSharingWaKey] = useState<string | null>(null);
  const [waShareNotice, setWaShareNotice] = useState<{
    key: string;
    ok: boolean;
    msg: string;
    waUrl?: string;
    previewUrl?: string;
    filename?: string;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const pngCacheRef = useRef<
    Map<string, { signature: string; blob: Blob; filename: string; previewUrl: string }>
  >(new Map());

  useEffect(() => {
    const cache = pngCacheRef.current;
    return () => {
      cache.forEach((entry) => URL.revokeObjectURL(entry.previewUrl));
      cache.clear();
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (mounted) setAiOnline(Boolean(d && d.ok));
      })
      .catch(() => {
        if (mounted) setAiOnline(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleUseExample = () => {
    if (selectedVolunteer) {
      setPromptInput(
        '10-14h Ayudante Cocina, 15h Lavar y secar ollas, 19:15h Limpiar cocina'
      );
    } else {
      setPromptInput(
        'Diego 10-14h Ayudante Cocina, 15h Lavar y secar ollas, 19:15h Limpiar cocina. Junior 10-13h Exteriores, 13h Lavar y secar ollas, 15-17h Programar.'
      );
    }
  };

  const handleToggleVoice = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus({
        ok: false,
        msg: 'Gravação de voz não suportada neste navegador. Escreva no campo acima.',
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const mimePref = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimePref
        ? new MediaRecorder(stream, { mimeType: mimePref })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setStatus({ ok: true, msg: '🎙️ Ouvindo... fale os horários e tarefas.' });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        setIsRecording(false);
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
          mediaStreamRef.current = null;
        }
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 400) {
          setStatus({ ok: false, msg: '⚠️ Áudio muito curto. Tente falar novamente.' });
          return;
        }
        setStatus({ ok: true, msg: '⏳ Transcrevendo voz com IA...' });
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => {
              const res = String(fr.result || '');
              resolve(res.includes(',') ? res.split(',')[1] : res);
            };
            fr.onerror = () => reject(fr.error);
            fr.readAsDataURL(blob);
          });
          const resp = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
            }),
          });
          const data = await readAiJsonResponse<{ text?: string }>(resp);
          if (!resp.ok) {
            throw new Error(data.error || `Erro HTTP ${resp.status}`);
          }
          if (data.text) {
            setPromptInput((prev) =>
              prev.trim() ? `${prev.trim()}\n${data.text}` : String(data.text)
            );
          }
          setStatus({
            ok: true,
            msg: '✅ Voz transcrita! Clique em "Gerar Tarefas & Figuras com IA".',
          });
        } catch (err) {
          setStatus({
            ok: false,
            msg: `❌ ${err instanceof Error ? err.message : 'Falha na transcrição.'}`,
          });
        }
      };

      recorder.start();
    } catch {
      setIsRecording(false);
      setStatus({
        ok: false,
        msg: '❌ Permita o uso do microfone ou escreva as tarefas diretamente.',
      });
    }
  };

  const handleGenerate = async () => {
    const txt = promptInput.trim();
    if (!txt) {
      setStatus({ ok: false, msg: '⚠️ Escreva ou fale as tarefas primeiro.' });
      return;
    }
    const labelToUse = dayLabel.trim() || getDefaultAiDayLabel();
    setIsGenerating(true);
    setStatus({ ok: true, msg: '✨ A IA está organizando os horários, ícones e figuras...' });

    try {
      const volNames = volunteers.map((v) => v.nome || v.name).filter(Boolean) as string[];
      const resp = await fetch('/api/ai/parse-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: txt,
          volunteers: volNames,
          dayLabel: labelToUse,
          selectedVolunteer,
        }),
      });
      const data = await readAiJsonResponse<{
        dayLabel?: string;
        plans?: GeneratedPlan[];
      }>(resp);
      if (!resp.ok) {
        throw new Error(data.error || `Erro HTTP ${resp.status}`);
      }
      const nextPlans = Array.isArray(data.plans) ? data.plans : [];
      if (data.dayLabel) setDayLabel(data.dayLabel);
      setGeneratedPlans(nextPlans);
      const total = nextPlans.reduce((acc, p) => acc + p.tasks.length, 0);
      setStatus({
        ok: true,
        msg: `✅ ${nextPlans.length} figura(s) e ${total} tarefa(s) geradas! Confira os horários e envie para o app.`,
      });
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Falha ao gerar tarefas.'}`,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const resolveExactVolunteer = (name: string): string | null => {
    const n = normalizeText(name);
    if (!n || n === 'todos') return null;
    const match = volunteers.find((v) => normalizeText(v.nome || v.name) === n);
    return match ? match.nome || match.name || name : name;
  };

  const parseHourBounds = (horario: string): { inicio: string | null; fim: string | null } => {
    const m = horario.match(/(\d{1,2}(?::\d{2})?)\s*[-a]\s*(\d{1,2}(?::\d{2})?)/i);
    if (m) {
      const fmt = (raw: string) => {
        if (raw.includes(':')) return raw.padStart(5, '0');
        return `${raw.padStart(2, '0')}:00`;
      };
      return { inicio: fmt(m[1]), fim: fmt(m[2]) };
    }
    const single = horario.match(/(\d{1,2}(?::\d{2})?)/);
    if (single) {
      const raw = single[1];
      const f = raw.includes(':') ? raw.padStart(5, '0') : `${raw.padStart(2, '0')}:00`;
      return { inicio: f, fim: null };
    }
    return { inicio: null, fim: null };
  };

  const publishPlansList = async (
    plansToPublish: GeneratedPlan[],
    overrideDateIso?: string,
    overrideDayLabel?: string
  ) => {
    const dataIso = overrideDateIso || dateIso || new Date().toISOString().slice(0, 10);
    const labelFinal = (overrideDayLabel ?? dayLabel).trim() || getDefaultAiDayLabel();
    setIsPublishing(true);
    try {
      let count = 0;
      const newCards: AiPlanningCardData[] = [];

      for (const plan of plansToPublish) {
        const respName = resolveExactVolunteer(plan.volunteer);
        const validTasks = plan.tasks.filter((tk) => tk.titulo.trim().length > 0);
        const steps = await Promise.all(
          validTasks.map(async (task, i) => {
            const baseTitle = task.titulo.trim();
            const horario = (task.horario || '').trim();
            const tituloSaved = horario ? `${horario} · ${baseTitle}` : baseTitle;
            const vis = getTaskVisual(baseTitle, task.categoria, task.iconKey);
            const bounds = parseHourBounds(horario);

            const createdRows = await postSeguro<Task>('tarefas', {
              titulo: tituloSaved,
              categoria: task.categoria || vis.catAuto || null,
              responsavel: respName,
              data_limite: dataIso,
              data: dataIso,
              hora_inicio: bounds.inicio,
              hora_fim: bounds.fim,
              descricao: task.descricao || vis.descAuto || null,
              status: 'pendente',
              concluida: false,
            });
            const createdId =
              Array.isArray(createdRows) && createdRows[0] ? createdRows[0].id : null;
            return {
              taskId: createdId,
              horario,
              titulo: baseTitle,
              categoria: task.categoria || vis.catAuto || 'Geral',
              iconKey: vis.key || task.iconKey || 'general',
              descricao: task.descricao || vis.descAuto || '',
              paletteIdx: i % PLAN_STEP_PALETTE.length,
            };
          })
        );
        count += steps.length;
        if (steps.length > 0) {
          newCards.push({
            id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            dayLabel: labelFinal,
            date: dataIso,
            volunteer: respName || 'Todos',
            createdAt: new Date().toISOString(),
            steps,
          });
        }
      }

      if (newCards.length > 0) {
        const cfg = await getTable<{ id?: number | string; chave?: string; valor?: string }>(
          'configuracoes'
        ).catch(() => []);
        const row = cfg.find((r) => r.chave === 'ai_plannings');
        let existing: AiPlanningCardData[] = [];
        if (row?.valor) {
          try {
            const parsed = JSON.parse(row.valor);
            if (Array.isArray(parsed)) existing = parsed;
          } catch {
            // Keep empty
          }
        }
        const merged = [...newCards, ...existing].slice(0, 40);
        await upsertConfigKey('ai_plannings', JSON.stringify(merged));
        newCards.forEach((card) => {
          void sendPushNotification({
            targetType: card.volunteer === 'Todos' ? 'group' : 'individual',
            volunteerName: card.volunteer,
            title: 'KMC Barcelona · Novas atividades',
            body: `${card.dayLabel || 'Planejamento'}: ${card.steps.length} atividade(s) publicada(s).`,
            url: '/voluntario',
            tag: `kmc-tasks-${card.volunteer}`,
          });
        });
      }

      setStatus({
        ok: true,
        msg: `🚀 Figuras + ${count} tarefa(s) enviadas para o app! Quando o voluntário marcar a caixinha, você verá aqui em tempo real.`,
      });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao publicar.'}`,
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDeletePublishedPlan = async (planId: string) => {
    setConfirmDelPlanId(null);
    try {
      const target = publishedPlannings.find((p) => p.id === planId);
      if (target && Array.isArray(target.steps)) {
        const taskIds = target.steps
          .map((st) => st.taskId)
          .filter((id) => id != null && String(id).trim() !== '');
        await Promise.all(
          taskIds.map((tid) => deleteRow('tarefas', tid as string | number).catch(() => {}))
        );
      }
      const next = publishedPlannings.filter((p) => p.id !== planId);
      await upsertConfigKey('ai_plannings', JSON.stringify(next.slice(0, 40)));
      setStatus({
        ok: true,
        msg: '🗑️ Cartaz e tarefas removidos também do aplicativo do voluntário.',
      });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao remover figura.'}`,
      });
    }
  };

  const handleOpenClone = (plan: AiPlanningCardData) => {
    setSaveTplPlanId(null);
    setConfirmDelPlanId(null);
    setClonePlanId(plan.id);
    setCloneTargetVol(plan.volunteer === 'Todos' ? '' : plan.volunteer);
    setCloneDateIso(dateIso || new Date().toISOString().slice(0, 10));
    setCloneDayLabel(plan.dayLabel || getDefaultAiDayLabel());
  };

  const handleConfirmClone = async (plan: AiPlanningCardData) => {
    const clonedPlan: GeneratedPlan = {
      volunteer: cloneTargetVol.trim() || 'Todos',
      tasks: (plan.steps || []).map((st) => ({
        horario: st.horario || '',
        titulo: st.titulo || '',
        categoria: st.categoria || 'Geral',
        iconKey: st.iconKey || 'general',
        descricao: st.descricao || '',
      })),
    };
    setClonePlanId(null);
    await publishPlansList([clonedPlan], cloneDateIso, cloneDayLabel);
  };

  const handleOpenSaveTemplate = (plan: AiPlanningCardData) => {
    setClonePlanId(null);
    setConfirmDelPlanId(null);
    setSaveTplPlanId(plan.id);
    setTplNameInput(plan.dayLabel ? `${plan.dayLabel} (${plan.volunteer})` : `Modelo ${plan.volunteer}`);
  };

  const handleConfirmSaveTemplate = async (plan: AiPlanningCardData) => {
    const name = tplNameInput.trim();
    if (!name) return;
    try {
      const nextTpl: AiPlanTemplate = {
        id: `tpl-${Date.now()}`,
        name,
        dayLabel: plan.dayLabel,
        createdAt: new Date().toISOString(),
        steps: (plan.steps || []).map((st) => ({
          horario: st.horario || '',
          titulo: st.titulo,
          categoria: st.categoria,
          iconKey: st.iconKey,
          descricao: st.descricao,
          paletteIdx: st.paletteIdx,
        })),
      };
      const updated = [nextTpl, ...planTemplates].slice(0, 20);
      await upsertConfigKey('ai_plan_templates', JSON.stringify(updated));
      setSaveTplPlanId(null);
      setTplNameInput('');
      setStatus({ ok: true, msg: `✅ Modelo "${name}" salvo para reutilização!` });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao salvar modelo.'}`,
      });
    }
  };

  const handleApplyTemplate = (tpl: AiPlanTemplate) => {
    const targetVol = selectedVolunteer.trim() || 'Todos';
    const nextPlan: GeneratedPlan = {
      volunteer: targetVol,
      tasks: (tpl.steps || []).map((st) => ({
        horario: st.horario || '',
        titulo: st.titulo || '',
        categoria: st.categoria || 'Geral',
        iconKey: st.iconKey || 'general',
        descricao: st.descricao || '',
      })),
    };
    if (tpl.dayLabel) setDayLabel(tpl.dayLabel);
    setGeneratedPlans([nextPlan]);
    setStatus({
      ok: true,
      msg: `✅ Modelo "${tpl.name}" carregado na prévia para ${targetVol}. Ajuste se precisar e clique em Enviar.`,
    });
  };

  const handleDeleteTemplate = async (tplId: string) => {
    try {
      const next = planTemplates.filter((t) => t.id !== tplId);
      await upsertConfigKey('ai_plan_templates', JSON.stringify(next));
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao remover modelo.'}`,
      });
    }
  };

  const updateStepField = (
    pIdx: number,
    tIdx: number,
    field: 'horario' | 'titulo',
    value: string
  ) => {
    setGeneratedPlans((prev) =>
      prev.map((plan, i) => {
        if (i !== pIdx) return plan;
        return {
          ...plan,
          tasks: plan.tasks.map((tk, j) => (j === tIdx ? { ...tk, [field]: value } : tk)),
        };
      })
    );
  };

  const removeStep = (pIdx: number, tIdx: number) => {
    setGeneratedPlans((prev) =>
      prev
        .map((plan, i) =>
          i === pIdx
            ? { ...plan, tasks: plan.tasks.filter((_, j) => j !== tIdx) }
            : plan
        )
        .filter((plan) => plan.tasks.length > 0)
    );
  };

  const findVolunteerPhone = (volunteerName: string): string => {
    const norm = normalizeText(volunteerName);
    if (!norm || norm === 'todos') return '';
    const match = volunteers.find((v) => normalizeText(v.nome || v.name) === norm);
    return (match?.telefone || match?.whatsapp || '').trim();
  };

  const openExternalWhatsAppTab = (url: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getPlanSignature = (plan: ExportablePlan, customDay?: string): string => {
    const dayText = customDay || plan.dayLabel || getDefaultAiDayLabel();
    const steps = plan.tasks || plan.steps || [];
    return JSON.stringify({
      v: plan.volunteer || '',
      d: dayText,
      s: steps.map((st) => [st.horario || '', st.titulo || '', st.iconKey || '']),
    });
  };

  const getOrCreatePlanPng = async (
    cardKey: string,
    plan: ExportablePlan,
    customDay?: string
  ): Promise<{ blob: Blob; filename: string; previewUrl: string }> => {
    const signature = getPlanSignature(plan, customDay);
    const cached = pngCacheRef.current.get(cardKey);
    if (cached && cached.signature === signature) {
      return cached;
    }
    const { blob, filename } = await renderAiPlanPngBlob(plan, customDay);
    const previewUrl = URL.createObjectURL(blob);
    if (cached) {
      URL.revokeObjectURL(cached.previewUrl);
    }
    const entry = { signature, blob, filename, previewUrl };
    pngCacheRef.current.set(cardKey, entry);
    return entry;
  };

  const prewarmPlanPng = (cardKey: string, plan: ExportablePlan, customDay?: string) => {
    void getOrCreatePlanPng(cardKey, plan, customDay).catch(() => {});
  };

  const handleSendPlanWhatsApp = async (
    cardKey: string,
    plan: ExportablePlan,
    customDay?: string
  ) => {
    setSharingWaKey(cardKey);
    setWaShareNotice(null);
    const dayText = customDay || plan.dayLabel || getDefaultAiDayLabel();
    const volLabel = (plan.volunteer || '').trim();
    const phone = findVolunteerPhone(volLabel);
    const waUrl = buildWhatsAppShareUrl(phone);

    try {
      const signature = getPlanSignature(plan, dayText);
      const cached = pngCacheRef.current.get(cardKey);
      const { blob, filename, previewUrl } =
        cached && cached.signature === signature
          ? cached
          : await getOrCreatePlanPng(cardKey, plan, dayText);
      const imageFile = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [imageFile] })
      ) {
        try {
          await navigator.share({
            files: [imageFile],
            title: `${volLabel || 'Voluntários'} · ${dayText}`,
          });
          setWaShareNotice({
            key: cardKey,
            ok: true,
            msg: '✅ Imagem enviada para o compartilhamento! Selecione o WhatsApp.',
            waUrl,
            previewUrl,
            filename,
          });
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') {
            return;
          }
          // Fall through to clipboard / PNG preview fallback
        }
      }

      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function' &&
        typeof ClipboardItem !== 'undefined'
      ) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          openExternalWhatsAppTab(waUrl);
          setWaShareNotice({
            key: cardKey,
            ok: true,
            msg: phone
              ? `✅ Imagem PNG copiada! Na conversa de ${volLabel} no WhatsApp, aperte Ctrl+V (ou ⌘+V) para enviar a figura.`
              : '✅ Imagem PNG copiada! Escolha o contato no WhatsApp, aperte Ctrl+V (ou ⌘+V) para enviar a figura.',
            waUrl,
            previewUrl,
            filename,
          });
          return;
        } catch {
          // Fall through to PNG download + inline image preview
        }
      }

      triggerBlobDownload(blob, filename);
      setWaShareNotice({
        key: cardKey,
        ok: true,
        msg: `📥 Figura PNG baixada (${filename})! Em conexões HTTP sem HTTPS o navegador bloqueia o envio automático da imagem: clique com o botão direito na figura abaixo → "Copiar imagem" e cole no WhatsApp, ou anexe o PNG baixado.`,
        waUrl,
        previewUrl,
        filename,
      });
    } catch (err) {
      setWaShareNotice({
        key: cardKey,
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Não foi possível gerar a imagem PNG da figura.'}`,
        waUrl,
      });
    } finally {
      setSharingWaKey(null);
    }
  };

  const totalGeneratedTasks = generatedPlans.reduce((acc, p) => acc + p.tasks.length, 0);

  return (
    <div className="space-y-5">
      {/* AI Creation Panel */}
      <div className="rounded-2xl border border-[#BBD6DC] bg-gradient-to-br from-[#EFF7F9] via-[#FFFBF2] to-[#FDF2F8] p-4 sm:p-5">
        {aiOnline === false && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#FAB80E] bg-[#FFF8E1] p-3 text-xs text-[#6E4D00]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B37E00]" />
            <span>
              Servidor de IA offline ou sem chave Gemini configurada no backend (`/api/ai/*`).
            </span>
          </div>
        )}

        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-[#3E7480]">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              Assistente IA — Selecione o Voluntário, Dite/Escreva com Horários e Crie a Figura
            </span>
          </h3>
          <p className="mt-1 text-xs text-[#5A6E71]">
            Clique na aba do voluntário cadastrado, informe as tarefas e horários (ex.:
            &quot;10-14h Ayudante Cocina, 15h Lavar ollas, 19:15h Limpiar cocina&quot;) e envie ao
            app com caixinha de conclusão em tempo real.
          </p>
        </div>

        <label className="mt-3 block text-xs font-bold text-[#1E2E2E]">
          1. Selecione o Voluntário Cadastrado (clique na aba ou na lista):
        </label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedVolunteer('')}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
              selectedVolunteer === ''
                ? 'border-[#3E7480] bg-[#3E7480] text-white'
                : 'border-[#E6DDD6] bg-white text-[#1E2E2E] hover:border-[#3E7480] hover:bg-[#EAF2F4]'
            }`}
          >
            ✨ Detectar no texto
          </button>
          {volunteers.map((v) => {
            const name = (v.nome || v.name || '').trim();
            if (!name) return null;
            const active = normalizeText(selectedVolunteer) === normalizeText(name);
            return (
              <button
                key={String(v.id)}
                type="button"
                onClick={() => setSelectedVolunteer(name)}
                className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'border-[#3E7480] bg-[#3E7480] text-white'
                    : 'border-[#E6DDD6] bg-white text-[#1E2E2E] hover:border-[#3E7480] hover:bg-[#EAF2F4]'
                }`}
              >
                👤 {name}
              </button>
            );
          })}
        </div>

        <select
          value={selectedVolunteer}
          onChange={(e) => setSelectedVolunteer(e.target.value)}
          className="mt-2.5 w-full max-w-sm rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-xs font-medium text-[#1E2E2E]"
        >
          <option value="">✨ Detectar automaticamente pelo texto</option>
          {volunteers.map((v) => {
            const name = (v.nome || v.name || '').trim();
            return (
              <option key={String(v.id)} value={name}>
                {name}
              </option>
            );
          })}
        </select>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#1E2E2E]">
              Cabeçalho do Dia na Figura (ex: Lunes 16)
            </label>
            <input
              type="text"
              value={dayLabel}
              onChange={(e) => setDayLabel(e.target.value)}
              placeholder="Ex: Lunes 16"
              className="w-full rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-sm text-[#1E2E2E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#1E2E2E]">
              Data no App (padrão hoje)
            </label>
            <input
              type="date"
              value={dateIso}
              onChange={(e) => setDateIso(e.target.value)}
              className="w-full rounded-xl border border-[#E6DDD6] bg-white px-3 py-2 text-sm text-[#1E2E2E]"
            />
          </div>
        </div>

        <label className="mt-3 mb-1 block text-xs font-bold text-[#1E2E2E]">
          2. Digite ou fale as Tarefas e Horários *
        </label>
        <textarea
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          rows={4}
          placeholder={
            selectedVolunteer
              ? `Ex para ${selectedVolunteer}: 10-14h Ayudante Cocina, 15h Lavar y secar ollas, 19:15h Limpiar cocina`
              : 'Ex: Diego 10-14h Ayudante Cocina, 15h Lavar y secar ollas. Junior 10-13h Exteriores, 15-17h Programar.'
          }
          className="w-full rounded-xl border border-[#E6DDD6] bg-white px-3.5 py-2.5 text-sm text-[#1E2E2E]"
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleVoice()}
            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${
              isRecording
                ? 'animate-pulse border-red-600 bg-red-600 text-white'
                : 'border-[#3E7480] bg-white text-[#3E7480] hover:bg-[#EAF2F4]'
            }`}
          >
            {isRecording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            <span>{isRecording ? 'Parar & Transcrever' : '🎙️ Falar Tarefas (Voz)'}</span>
          </button>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleGenerate()}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl bg-[#3E7480] px-4 py-2 text-xs font-bold text-white hover:bg-[#325f69] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {isGenerating ? '⏳ Gerando com IA...' : '✨ Gerar Tarefas & Figuras com IA'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleUseExample}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3.5 py-2 text-xs font-bold text-[#1E2E2E] hover:bg-[#FFFBF2]"
          >
            <Lightbulb className="h-3.5 w-3.5 text-[#B37E00]" />
            <span>Preencher Exemplo</span>
          </button>
        </div>

        {status && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              status.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {status.msg}
          </div>
        )}
      </div>

      {/* Reusable Saved Planning Templates */}
      {planTemplates.length > 0 && (
        <div className="rounded-2xl border border-[#E6DDD6] bg-white p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold tracking-wide text-[#3E7480] uppercase">
                Modelos de Escala Salvos ({planTemplates.length})
              </h4>
              <p className="text-xs text-[#5A6E71]">
                Selecione um voluntário acima e clique em Aplicar para carregar a rotina pronta.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {planTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-2.5 py-1.5 text-xs"
              >
                <span className="font-bold text-[#1E2E2E]">{tpl.name}</span>
                <span className="text-[11px] text-[#5A6E71]">({tpl.steps.length})</span>
                <button
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="ml-1 cursor-pointer rounded-lg bg-[#3E7480] px-2 py-0.5 text-[11px] font-bold text-white hover:bg-[#315d67]"
                >
                  Aplicar
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteTemplate(tpl.id)}
                  title="Remover modelo"
                  className="cursor-pointer rounded-lg px-1 py-0.5 text-[11px] text-red-700 hover:bg-red-50"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Generated Editable Flowchart Previews */}
      {generatedPlans.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3D17A] bg-[#FFFBF2] p-3.5">
            <div>
              <b className="text-sm text-[#1E2E2E]">
                🖼️ {generatedPlans.length} Figura(s) Pronta(s) • {totalGeneratedTasks} Tarefa(s)
              </b>
              <p className="text-xs text-[#5A6E71]">
                Edite o horário ou título se quiser antes de enviar ao aplicativo do voluntário ou
                baixar em PNG.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setGeneratedPlans([])}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold text-[#1E2E2E]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Limpar Prévia</span>
              </button>
              <button
                type="button"
                disabled={isPublishing}
                onClick={() => void publishPlansList(generatedPlans)}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#FAB80E] px-4 py-1.5 text-xs font-bold text-[#1E2E2E] hover:bg-[#eab00c] disabled:opacity-60"
              >
                <Rocket className="h-3.5 w-3.5" />
                <span>Enviar Tudo ao Voluntário ({totalGeneratedTasks})</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {generatedPlans.map((plan, pIdx) => (
              <div
                key={`${plan.volunteer}-${pIdx}`}
                className="flex flex-col rounded-[22px] border border-[#E6DDD6] bg-white p-4 shadow-xs"
              >
                <div className="flex items-baseline justify-between gap-2 pb-3">
                  <span
                    className="text-xl font-bold italic text-[#2B6CB0]"
                    style={{ fontFamily: '"Segoe Script", "Bradley Hand", Georgia, cursive' }}
                  >
                    {dayLabel || getDefaultAiDayLabel()}
                  </span>
                  <span className="text-xl font-black tracking-wider text-[#D81B60] uppercase">
                    {plan.volunteer}
                  </span>
                </div>

                <div className="flex flex-col items-stretch">
                  {plan.tasks.map((task, tIdx) => {
                    const pal = PLAN_STEP_PALETTE[tIdx % PLAN_STEP_PALETTE.length];
                    const vis = getTaskVisual(task.titulo, task.categoria, task.iconKey);
                    return (
                      <React.Fragment key={tIdx}>
                        <div
                          className="flex items-center gap-3 rounded-2xl border p-3"
                          style={{ backgroundColor: pal.bg, borderColor: pal.border }}
                        >
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/55"
                            style={{ color: pal.iconColor }}
                            dangerouslySetInnerHTML={{
                              __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <input
                              type="text"
                              value={task.horario}
                              onChange={(e) =>
                                updateStepField(pIdx, tIdx, 'horario', e.target.value)
                              }
                              placeholder="Horário (opcional, ex: 10-14h)"
                              className="w-full rounded bg-transparent px-1 text-sm font-black text-[#1E2E2E] focus:bg-white/85 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={task.titulo}
                              onChange={(e) =>
                                updateStepField(pIdx, tIdx, 'titulo', e.target.value)
                              }
                              className="mt-0.5 w-full rounded bg-transparent px-1 text-xs font-bold text-[#1E2E2E] focus:bg-white/85 focus:outline-none"
                            />
                            <div className="px-1 text-[11px] font-semibold text-[#1E2E2E]/70">
                              {task.categoria || vis.catAuto || 'Geral'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeStep(pIdx, tIdx)}
                            title="Remover tarefa"
                            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white/75 text-red-700 hover:bg-white"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="flex h-6 items-center justify-center text-[#94A3B8]">
                          {ARROWS_DOWN_SVG}
                        </div>
                      </React.Fragment>
                    );
                  })}

                  <div className="flex items-center gap-3 rounded-2xl border border-[#4A9A9A] bg-gradient-to-br from-[#74C2C2] to-[#5DAFAF] p-3.5">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center text-[#1C6B6B]"
                      dangerouslySetInnerHTML={{ __html: SVG_ICONS.lotus }}
                    />
                    <div>
                      <h4 className="text-sm font-black tracking-wide text-white">GRACIAS!</h4>
                      <p className="text-[11px] font-semibold leading-snug text-[#0D3333]">
                        Dedica los méritos de haber trabajado por el beneficio de los demás, para
                        cumplir un deseo virtuoso.
                      </p>
                    </div>
                  </div>
                </div>

                {waShareNotice?.key === `preview-${pIdx}` && (
                  <div
                    className={`mt-3 space-y-2 rounded-xl border p-3 text-xs font-medium ${
                      waShareNotice.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex-1">{waShareNotice.msg}</span>
                      {waShareNotice.waUrl && (
                        <a
                          href={waShareNotice.waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803D]"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>Abrir WhatsApp</span>
                        </a>
                      )}
                    </div>
                    {waShareNotice.previewUrl && (
                      <div className="flex items-center gap-3 rounded-lg border border-emerald-200/80 bg-white p-2">
                        <img
                          src={waShareNotice.previewUrl}
                          alt={`Figura PNG ${plan.volunteer}`}
                          className="h-24 w-auto rounded border border-[#E6DDD6] object-contain"
                        />
                        <div className="text-[11px] text-[#5A6E71]">
                          Imagem PNG pronta para enviar no WhatsApp (arraste, copie com botão direito
                          ou anexe o arquivo baixado).
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2 border-t border-dashed border-[#E6DDD6] pt-3">
                  <button
                    type="button"
                    onClick={() => void downloadAiPlanPng(plan, dayLabel)}
                    className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold whitespace-nowrap text-[#1E2E2E] hover:bg-[#FFFBF2]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar PNG</span>
                  </button>
                  <button
                    type="button"
                    disabled={sharingWaKey === `preview-${pIdx}`}
                    onMouseEnter={() => prewarmPlanPng(`preview-${pIdx}`, plan, dayLabel)}
                    onTouchStart={() => prewarmPlanPng(`preview-${pIdx}`, plan, dayLabel)}
                    onClick={() => void handleSendPlanWhatsApp(`preview-${pIdx}`, plan, dayLabel)}
                    className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white hover:bg-[#15803D] disabled:opacity-60"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>
                      {sharingWaKey === `preview-${pIdx}` ? 'Preparando...' : 'WhatsApp'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isPublishing}
                    onClick={() => void publishPlansList([plan])}
                    className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#3E7480] px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white hover:bg-[#325f69] disabled:opacity-60"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    <span>Enviar ao Voluntário</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Published Plannings Real-Time Tracker */}
      {publishedPlannings.length > 0 && (
        <div className="space-y-3 border-t border-dashed border-[#E6DDD6] pt-5">
          <div>
            <h4 className="text-sm font-bold text-[#3E7480]">
              📡 Figuras Enviadas aos Voluntários (Acompanhamento em Tempo Real)
            </h4>
            <p className="text-xs text-[#5A6E71]">
              Assim que o voluntário marcar a caixinha na figura do app dele, o status muda para ✅
              Feita aqui automaticamente.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {publishedPlannings.slice(0, 12).map((p) => {
              const steps = Array.isArray(p.steps) ? p.steps : [];
              let doneCount = 0;
              const rows = steps.map((st, idx) => {
                const pal = PLAN_STEP_PALETTE[idx % PLAN_STEP_PALETTE.length];
                const vis = getTaskVisual(st.titulo, st.categoria, st.iconKey);
                const liveTask =
                  st.taskId != null
                    ? tasks.find((tk) => String(tk.id) === String(st.taskId))
                    : undefined;
                const isDone = Boolean(
                  liveTask && (liveTask.status === 'concluida' || liveTask.concluida === true)
                );
                if (isDone) doneCount++;
                return { st, pal, vis, isDone, idx };
              });
              const perc = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;

              return (
                <div
                  key={p.id}
                  className="flex flex-col rounded-[22px] border border-[#E6DDD6] bg-white p-4 shadow-xs"
                >
                  <div className="flex items-baseline justify-between gap-2 pb-1">
                    <span
                      className="text-lg font-bold italic text-[#2B6CB0]"
                      style={{ fontFamily: '"Segoe Script", "Bradley Hand", Georgia, cursive' }}
                    >
                      {p.dayLabel || ''}
                    </span>
                    <span className="text-lg font-black tracking-wider text-[#D81B60] uppercase">
                      {p.volunteer || 'Todos'}
                    </span>
                  </div>

                  <p className="mb-2.5 text-xs font-bold text-[#5A6E71] tabular-nums">
                    Progresso em tempo real: {doneCount}/{steps.length} ({perc}%)
                  </p>

                  <div className="space-y-1.5">
                    {rows.map(({ st, pal, vis, isDone, idx }) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 rounded-xl border p-2.5"
                        style={{
                          backgroundColor: isDone ? '#E9F7EE' : pal.bg,
                          borderColor: isDone ? '#86EFAC' : pal.border,
                        }}
                      >
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/60"
                          style={{ color: isDone ? '#1E6B3A' : pal.iconColor }}
                          dangerouslySetInnerHTML={{
                            __html: SVG_ICONS[vis.key] || SVG_ICONS.general,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          {st.horario && (
                            <div className="text-xs font-black text-[#1E2E2E]">{st.horario}</div>
                          )}
                          <div
                            className={`text-xs font-bold text-[#1E2E2E] ${
                              isDone ? 'line-through opacity-75' : ''
                            }`}
                          >
                            {st.titulo}
                          </div>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                            isDone
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-[#F3D17A] bg-[#FFF8E1] text-[#8A6200]'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Feita
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" /> Pendente
                            </>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>

                  {clonePlanId === p.id && (
                    <div className="mt-3 space-y-2 rounded-xl border border-[#BBD6DC] bg-[#F7FAFB] p-3 text-xs">
                      <div className="font-bold text-[#3E7480]">Duplicar escala para outro dia/voluntário</div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          value={cloneTargetVol}
                          onChange={(e) => setCloneTargetVol(e.target.value)}
                          className="rounded-lg border border-[#E6DDD6] bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="">Todos</option>
                          {volunteers.map((v) => {
                            const n = (v.nome || v.name || '').trim();
                            return (
                              <option key={String(v.id)} value={n}>
                                {n}
                              </option>
                            );
                          })}
                        </select>
                        <input
                          type="text"
                          value={cloneDayLabel}
                          onChange={(e) => setCloneDayLabel(e.target.value)}
                          placeholder="Dia (ex: Martes 17)"
                          className="rounded-lg border border-[#E6DDD6] bg-white px-2 py-1.5 text-xs"
                        />
                        <input
                          type="date"
                          value={cloneDateIso}
                          onChange={(e) => setCloneDateIso(e.target.value)}
                          className="rounded-lg border border-[#E6DDD6] bg-white px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isPublishing}
                          onClick={() => void handleConfirmClone(p)}
                          className="cursor-pointer rounded-lg bg-[#3E7480] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#315d67] disabled:opacity-60"
                        >
                          Criar cópia
                        </button>
                        <button
                          type="button"
                          onClick={() => setClonePlanId(null)}
                          className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-3 py-1.5 text-xs font-bold text-[#1E2E2E]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  {saveTplPlanId === p.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#F3D17A] bg-[#FFFBF2] p-2.5 text-xs">
                      <input
                        type="text"
                        value={tplNameInput}
                        onChange={(e) => setTplNameInput(e.target.value)}
                        placeholder="Nome do modelo (ex: Cozinha padrão)"
                        className="min-w-[160px] flex-1 rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => void handleConfirmSaveTemplate(p)}
                        className="cursor-pointer rounded-lg bg-[#FAB80E] px-3 py-1.5 text-xs font-bold text-[#1E2E2E]"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setSaveTplPlanId(null)}
                        className="cursor-pointer rounded-lg border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}

                  {waShareNotice?.key === p.id && (
                    <div
                      className={`mt-3 space-y-2 rounded-xl border p-3 text-xs font-medium ${
                        waShareNotice.ok
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex-1">{waShareNotice.msg}</span>
                        {waShareNotice.waUrl && (
                          <a
                            href={waShareNotice.waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803D]"
                          >
                            <MessageCircle className="h-3 w-3" />
                            <span>Abrir WhatsApp</span>
                          </a>
                        )}
                      </div>
                      {waShareNotice.previewUrl && (
                        <div className="flex items-center gap-3 rounded-lg border border-emerald-200/80 bg-white p-2">
                          <img
                            src={waShareNotice.previewUrl}
                            alt={`Figura PNG ${p.volunteer}`}
                            className="h-24 w-auto rounded border border-[#E6DDD6] object-contain"
                          />
                          <div className="text-[11px] text-[#5A6E71]">
                            Imagem PNG pronta para enviar no WhatsApp (arraste, copie com botão
                            direito ou anexe o arquivo baixado).
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-dashed border-[#E6DDD6] pt-3">
                    <button
                      type="button"
                      disabled={sharingWaKey === p.id}
                      onMouseEnter={() => prewarmPlanPng(p.id, p, p.dayLabel)}
                      onTouchStart={() => prewarmPlanPng(p.id, p, p.dayLabel)}
                      onClick={() => void handleSendPlanWhatsApp(p.id, p, p.dayLabel)}
                      title="Enviar figura direto para o WhatsApp"
                      className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white hover:bg-[#15803D] disabled:opacity-60"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>{sharingWaKey === p.id ? 'Preparando...' : 'WhatsApp'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadAiPlanPng(p, p.dayLabel)}
                      className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-[#1E2E2E] hover:bg-[#FFFBF2]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenClone(p)}
                      className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-[#1E2E2E] hover:border-[#3E7480]"
                    >
                      <Copy className="h-3.5 w-3.5 text-[#3E7480]" />
                      <span>Duplicar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenSaveTemplate(p)}
                      className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#E6DDD6] bg-[#FFFBF2] px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-[#1E2E2E] hover:border-[#3E7480]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 text-[#B37E00]" />
                      <span>Modelo</span>
                    </button>
                    {confirmDelPlanId === p.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDeletePublishedPlan(p.id)}
                          className="min-h-[38px] cursor-pointer rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-red-800"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelPlanId(null)}
                          className="min-h-[38px] cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-[#1E2E2E]"
                        >
                          Não
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelPlanId(p.id)}
                        className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
