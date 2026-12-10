import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Sparkles,
  Bell,
  BellPlus,
  BellRing,
  FileText,
  AlertCircle,
  MessageSquarePlus,
  Send,
  Star,
  X,
} from 'lucide-react';
import { EXPERIENCE_TAB_LABELS } from './VolunteerReviewsModal';
import type {
  AiPlanningCardData,
  Conteudos,
  Horario,
  LangCode,
  Message,
  Task,
  Volunteer,
} from '../types';
import type { TranslationKeys } from '../i18n/translations';
import { DIA_LABELS, FUNCAO_LABELS } from '../i18n/adminTranslations';
import { AiPlanningSection, collectPlanningTaskIds } from './AiPlanningCard';
import {
  buildTaskTranslationLookup,
  planNeedsAiTranslation,
  resolveLocalizedDirectTask,
  translateDayLabelFallback,
} from '../utils/planI18n';
import {
  getCachedRealtimeTranslation,
  hasCachedRealtimeTranslation,
  requestRealtimeTranslations,
} from '../utils/realtimeTranslate';
import { WeeklyProgramme } from './WeeklyProgramme';
import {
  getCurrentPushState,
  subscribeToWebPush,
  syncExistingPushSubscription,
  unsubscribeFromWebPush,
  type PushState,
} from '../utils/pushNotifications';
import {
  horarioBelongsToVolunteer,
  messageBelongsToVolunteer,
  taskBelongsToVolunteer,
} from '../utils/volunteerScope';
import { extractVolunteerPhotos } from '../services/volunteerHistory';

interface DashboardViewProps {
  volunteer: Volunteer | null;
  volId: string;
  tasks: Task[];
  horarios: Horario[];
  messages: Message[];
  conteudos: Conteudos;
  lang: LangCode;
  t: (key: TranslationKeys) => string;
  unreadCount: number;
  onSeenMessages: () => void;
  onMarkTask: (id: string | number, done: boolean) => Promise<'synced' | 'offline' | void>;
  onSendNote?: (text: string, taskTitle?: string) => Promise<void>;
  onOpenReviews?: () => void;
}

const LOCALE_MAP: Record<LangCode, string> = {
  pt: 'pt-BR',
  es: 'es-ES',
  en: 'en-GB',
  ca: 'ca-ES',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  volunteer,
  volId,
  tasks,
  horarios,
  messages,
  conteudos,
  lang,
  t,
  unreadCount,
  onSeenMessages,
  onMarkTask,
  onSendNote,
  onOpenReviews,
}) => {
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskSuccess, setTaskSuccess] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteTaskTitle, setNoteTaskTitle] = useState<string>('');
  const [noteText, setNoteText] = useState<string>('');
  const [sendingNote, setSendingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pushState, setPushState] = useState<PushState>({
    supported: false,
    permission: 'default',
    subscribed: false,
    isIOSNeedsInstall: false,
  });
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [rtTick, setRtTick] = useState(0);
  const [avatarBroken, setAvatarBroken] = useState(false);

  const volDisplayName = volunteer?.nome || volunteer?.name || '';
  const volProfilePhoto = useMemo(
    () => extractVolunteerPhotos(volunteer?.notas).fotoPerfil,
    [volunteer?.notas]
  );

  useEffect(() => {
    setAvatarBroken(false);
  }, [volProfilePhoto]);

  useEffect(() => {
    if (!volId || !volDisplayName) return;
    let active = true;
    void getCurrentPushState().then((st) => {
      if (!active) return;
      setPushState(st);
      if (st.supported && st.permission === 'granted') {
        void syncExistingPushSubscription(volId, volDisplayName).then((synced) => {
          if (active) setPushState(synced);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [volId, volDisplayName]);

  const [backfilledPlansById, setBackfilledPlansById] = useState<
    Record<string, Partial<AiPlanningCardData>>
  >({});
  const attemptedTranslateRef = useRef<Set<string>>(new Set());

  const rawAiPlannings = useMemo<AiPlanningCardData[]>(() => {
    try {
      if (!conteudos.ai_plannings) return [];
      const parsed = JSON.parse(conteudos.ai_plannings);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [conteudos.ai_plannings]);

  const aiPlannings = useMemo<AiPlanningCardData[]>(() => {
    return rawAiPlannings.map((plan) => {
      const patch = backfilledPlansById[plan.id];
      if (!patch) return plan;
      return {
        ...plan,
        dayLabelTranslations: patch.dayLabelTranslations || plan.dayLabelTranslations,
        steps: patch.steps || plan.steps,
      };
    });
  }, [rawAiPlannings, backfilledPlansById]);

  useEffect(() => {
    const missing = aiPlannings.filter((plan) => {
      if (!planNeedsAiTranslation(plan)) return false;
      const sig = `${plan.id}:${plan.dayLabel || ''}:${(plan.steps || []).map((s) => s.titulo).join('|')}`;
      return !attemptedTranslateRef.current.has(sig);
    });
    if (missing.length === 0) return;

    missing.forEach((plan) => {
      const sig = `${plan.id}:${plan.dayLabel || ''}:${(plan.steps || []).map((s) => s.titulo).join('|')}`;
      attemptedTranslateRef.current.add(sig);
    });

    let active = true;
    void fetch('/api/ai/parse-tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'translate',
        plans: missing.slice(0, 8).map((p) => ({
          id: p.id,
          dayLabel: p.dayLabel || '',
          steps: (p.steps || []).map((s) => ({
            titulo: s.titulo,
            categoria: s.categoria || '',
            descricao: s.descricao || '',
          })),
        })),
      }),
    })
      .then(async (resp) => {
        if (!resp.ok) return null;
        return (await resp.json()) as {
          plans?: Array<{
            id: string;
            dayLabelTranslations?: AiPlanningCardData['dayLabelTranslations'];
            steps?: Array<{
              translations?: AiPlanningCardData['steps'][number]['translations'];
            }>;
          }>;
        };
      })
      .then((data) => {
        if (!active || !data || !Array.isArray(data.plans)) return;
        setBackfilledPlansById((prev) => {
          const next = { ...prev };
          for (const trPlan of data.plans || []) {
            const orig = rawAiPlannings.find((p) => p.id === trPlan.id);
            if (!orig) continue;
            next[trPlan.id] = {
              dayLabelTranslations: trPlan.dayLabelTranslations || orig.dayLabelTranslations,
              steps: (orig.steps || []).map((st, idx) => ({
                ...st,
                translations: trPlan.steps?.[idx]?.translations || st.translations,
              })),
            };
          }
          return next;
        });
      })
      .catch(() => {
        // Silent fallback: client-side dictionary translations still apply
      });

    return () => {
      active = false;
    };
  }, [aiPlannings, rawAiPlannings]);

  const taskTranslationMap = useMemo(
    () => buildTaskTranslationLookup(aiPlannings),
    [aiPlannings]
  );

  const scopedTasks = useMemo(
    () => (volunteer ? tasks.filter((x) => taskBelongsToVolunteer(x, volunteer, volId)) : []),
    [tasks, volunteer, volId]
  );

  const aiPlanTaskIds = useMemo(
    () =>
      volunteer
        ? collectPlanningTaskIds(aiPlannings, scopedTasks, volunteer, volId)
        : new Set<string>(),
    [aiPlannings, scopedTasks, volunteer, volId]
  );

  const nonAiTasks = useMemo(
    () => scopedTasks.filter((tk) => !aiPlanTaskIds.has(String(tk.id))),
    [scopedTasks, aiPlanTaskIds]
  );

  const meusHorarios = useMemo(
    () => (volunteer ? horarios.filter((h) => horarioBelongsToVolunteer(h, volunteer, volId)) : []),
    [horarios, volunteer, volId]
  );

  const minhasMsgs = useMemo(
    () => (volunteer ? messages.filter((m) => messageBelongsToVolunteer(m, volunteer, volId)) : []),
    [messages, volunteer, volId]
  );

  const dynamicTextsForTranslation = useMemo(() => {
    if (!volunteer) return [];
    const list: string[] = [];
    if (volunteer.funcao && !FUNCAO_LABELS[lang]?.[volunteer.funcao]) {
      list.push(volunteer.funcao);
    }
    if (conteudos.horarios_subtitle) list.push(conteudos.horarios_subtitle);
    if (conteudos.bienvenida) list.push(conteudos.bienvenida);
    if (conteudos.recomendacoes) list.push(conteudos.recomendacoes);
    if (conteudos.nota) list.push(conteudos.nota);

    meusHorarios.forEach((h) => {
      if (h.titulo) list.push(h.titulo);
    });

    minhasMsgs.slice(0, 10).forEach((m) => {
      const txt = m.message || m.content || '';
      if (txt) list.push(txt);
    });

    nonAiTasks.forEach((tk) => {
      if (tk.titulo) list.push(tk.titulo);
      if (tk.categoria && !FUNCAO_LABELS[lang]?.[tk.categoria]) list.push(tk.categoria);
      if (tk.descricao) list.push(tk.descricao);
    });

    return list;
  }, [volunteer, lang, conteudos, meusHorarios, minhasMsgs, nonAiTasks]);

  const dynamicSignature = dynamicTextsForTranslation.join('\n');

  useEffect(() => {
    if (dynamicTextsForTranslation.length === 0) return;
    let active = true;
    void requestRealtimeTranslations(dynamicTextsForTranslation, lang).then((res) => {
      if (active && Object.keys(res).length > 0) {
        setRtTick((n) => n + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [lang, dynamicSignature, dynamicTextsForTranslation]);

  if (!volunteer) {
    return (
      <div className="kmc-glass rounded-2xl p-6 text-sm text-[#5A6E71]">
        {t('loadingData')}
      </div>
    );
  }

  void rtTick;
  const nome = volunteer.nome || volunteer.name || '';
  const minhas = scopedTasks;
  const hasAiPlannings = aiPlanTaskIds.size > 0;
  const feitas = minhas.filter(
    (x) => x.status === 'concluida' || x.concluida === true
  ).length;
  const perc = minhas.length > 0 ? Math.round((feitas / minhas.length) * 100) : 0;
  const displayRole = volunteer.funcao
    ? FUNCAO_LABELS[lang]?.[volunteer.funcao] ||
      getCachedRealtimeTranslation(volunteer.funcao, lang)
    : t('volunteerRoleFallback');

  const handleToggleTask = async (taskId: string | number, done: boolean) => {
    setTaskError(null);
    setTaskSuccess(null);
    setBusyTaskId(String(taskId));
    try {
      const result = await onMarkTask(taskId, done);
      if (result === 'offline') {
        setTaskSuccess(t('offlineSavedTask'));
      } else if (done) {
        setTaskSuccess(t('markedOk'));
      }
    } catch {
      setTaskError(t('errorMark'));
    } finally {
      setBusyTaskId(null);
    }
  };

  const openNoteComposer = (taskTitle = '') => {
    setNoteTaskTitle(taskTitle);
    setNoteOpen(true);
    setNoteFeedback(null);
  };

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendNote || !noteText.trim()) return;
    setSendingNote(true);
    setNoteFeedback(null);
    try {
      await onSendNote(noteText.trim(), noteTaskTitle || undefined);
      setNoteText('');
      setNoteTaskTitle('');
      setNoteFeedback({ ok: true, text: t('noteSentOk') });
      setNoteOpen(false);
    } catch {
      setNoteFeedback({ ok: false, text: t('noteSentErr') });
    } finally {
      setSendingNote(false);
    }
  };

  const handleTogglePush = async () => {
    if (!volId || !volDisplayName) return;
    setPushFeedback(null);
    if (pushState.permission === 'denied') {
      setPushFeedback({ ok: false, text: t('pushBlockedHint') });
      return;
    }
    setPushBusy(true);
    try {
      if (pushState.subscribed) {
        const next = await unsubscribeFromWebPush();
        setPushState(next);
        setPushFeedback({ ok: true, text: t('pushDisabledOk') });
      } else {
        const next = await subscribeToWebPush(volId, volDisplayName);
        setPushState(next);
        if (next.subscribed) {
          setPushFeedback({ ok: true, text: t('pushEnabledOk') });
        } else if (next.permission === 'denied') {
          setPushFeedback({ ok: false, text: t('pushBlockedHint') });
        }
      }
    } catch {
      setPushFeedback({ ok: false, text: t('pushEnableErr') });
    } finally {
      setPushBusy(false);
    }
  };

  const contactParts = [
    volunteer.telefone || volunteer.whatsapp || '',
    volunteer.email || '',
  ].filter(Boolean);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left / Main Column */}
      <div className="space-y-5 lg:col-span-8">
        {/* Volunteer Spatial Command Summary Card */}
        <section
          id="volMyCard"
          className="kmc-command-surface scroll-mt-20 relative overflow-hidden rounded-2xl border border-[#006D79]/40 p-5 text-white sm:p-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#FAB80E]/15 blur-2xl"
          />
          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3.5">
              {volProfilePhoto && !avatarBroken ? (
                <img
                  src={volProfilePhoto}
                  alt={nome}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarBroken(true)}
                  className="h-12 w-12 shrink-0 rounded-2xl border-2 border-white/25 bg-white object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 font-display text-sm font-bold text-white">
                  {(nome || '?')
                    .trim()
                    .split(/\s+/)
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wide text-[#F3D17A]">
                  {displayRole}
                </p>
                <h1 className="mt-0.5 truncate text-2xl font-bold tracking-tight text-white">
                  {t('hello')} {nome}
                </h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pushState.supported && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void handleTogglePush()}
                  className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold backdrop-blur-md transition-all disabled:opacity-60 ${
                    pushState.subscribed
                      ? 'border-emerald-300/40 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                      : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {pushState.subscribed ? (
                    <BellRing className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <BellPlus className="h-3.5 w-3.5 text-[#FAB80E]" />
                  )}
                  <span>
                    {pushState.subscribed ? t('pushActiveBtn') : t('pushEnableBtn')}
                  </span>
                </button>
              )}
              {onSendNote && (
                <button
                  type="button"
                  onClick={() => (noteOpen ? setNoteOpen(false) : openNoteComposer(''))}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white backdrop-blur-md transition-all hover:bg-white/20"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#FAB80E]" />
                  <span>{t('sendNoteBtn')}</span>
                </button>
              )}
              {onOpenReviews && (
                <button
                  type="button"
                  onClick={onOpenReviews}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#FAB80E]/45 bg-[#FAB80E]/15 px-3 text-xs font-semibold text-[#FFF4CC] backdrop-blur-md transition-all hover:bg-[#FAB80E]/25"
                >
                  <Star className="h-3.5 w-3.5 fill-[#FAB80E] text-[#FAB80E]" />
                  <span>{EXPERIENCE_TAB_LABELS[lang]?.button || 'Avaliar'}</span>
                </button>
              )}
            </div>
          </div>

          {contactParts.length > 0 && (
            <p className="relative mt-1.5 text-sm text-white/75">{contactParts.join(' · ')}</p>
          )}

          {!pushState.supported && pushState.isIOSNeedsInstall && (
            <p className="relative mt-2.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white/90">
              {t('pushIosHint')}
            </p>
          )}

          <div className="relative mt-5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="kmc-progress-fill h-full rounded-full transition-[width] duration-300"
                style={{ width: `${perc}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs font-medium text-white/80 tabular-nums">
              <span>
                {feitas}/{minhas.length} {t('tasksWord')}
              </span>
              <span className="font-mono font-semibold text-[#FAB80E]">{perc}%</span>
            </div>
          </div>

          {pushFeedback && (
            <div
              role="status"
              className={`relative mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                pushFeedback.ok
                  ? 'border-emerald-300/40 bg-emerald-950/60 text-emerald-100'
                  : 'border-[#F3D17A]/50 bg-amber-950/60 text-amber-100'
              }`}
            >
              {pushFeedback.text}
            </div>
          )}

          {noteFeedback && (
            <div
              role="status"
              className={`relative mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
                noteFeedback.ok
                  ? 'border-emerald-300/40 bg-emerald-950/60 text-emerald-100'
                  : 'border-red-300/40 bg-red-950/60 text-red-100'
              }`}
            >
              {noteFeedback.text}
            </div>
          )}

          {noteOpen && onSendNote && (
            <form
              onSubmit={(e) => void handleSubmitNote(e)}
              className="relative mt-4 space-y-2.5 rounded-xl border border-[#E6DDD6] bg-white/95 p-4 text-[#1E2E2E] shadow-lg"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1E2E2E]">
                  {t('noteCardTitle')}
                  {noteTaskTitle ? ` · ${noteTaskTitle}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setNoteOpen(false)}
                  aria-label={t('dismiss')}
                  className="cursor-pointer rounded-md p-1 text-[#5A6E71] hover:bg-[#FAF6F0] hover:text-[#1E2E2E]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[t('noteChipHelp'), t('noteChipSwap'), t('noteChipSupply')].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() =>
                      setNoteText((prev) => (prev.trim() ? `${prev.trim()} — ${chip}` : chip))
                    }
                    className="cursor-pointer rounded-lg border border-[#9ECBD0] bg-[#E6F3F5] px-2.5 py-1 text-[11px] font-semibold text-[#006D79] hover:bg-[#dcecef]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={t('notePlaceholder')}
                className="w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0] px-3 py-2 text-sm text-[#1E2E2E] focus:border-[#006D79] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingNote || !noteText.trim()}
                className="kmc-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-55"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sendingNote ? t('marking') : t('sendNoteSubmit')}</span>
              </button>
            </form>
          )}
        </section>

        {/* Exclusively AI-Generated Visual Planning Cards + Direct Tasks (with Live Checkboxes) */}
        {taskSuccess && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-sm text-emerald-900 backdrop-blur-sm"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{taskSuccess}</span>
          </div>
        )}

        {taskError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 p-3 text-sm text-red-900 backdrop-blur-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <span>{taskError}</span>
          </div>
        )}

        {hasAiPlannings && (
          <AiPlanningSection
            sectionId={nonAiTasks.length === 0 ? 'volMyTasks' : 'volAiPlannings'}
            plannings={aiPlannings}
            tasks={minhas}
            volunteer={volunteer}
            volId={volId}
            busyTaskId={busyTaskId}
            lang={lang}
            t={t}
            onToggleTask={handleToggleTask}
          />
        )}

        {(nonAiTasks.length > 0 || !hasAiPlannings) && (
          <section
            id={!hasAiPlannings || nonAiTasks.length > 0 ? 'volMyTasks' : undefined}
            className="kmc-glass scroll-mt-20 rounded-2xl border-[#fab80e]/45 border-t-[3px] border-t-[#fab80e] p-5 sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#fab80e]/50 bg-[#fab80e]/15 text-[#B47800]">
                <Sparkles className="h-4 w-4 text-[#D99B00]" />
              </div>
              <h2 className="text-base font-bold text-[#1E2E2E]">{t('atividadesTitle')}</h2>
            </div>

            {nonAiTasks.length === 0 ? (
              <p className="mt-3 text-sm text-[#5A6E71]">{t('noTasks')}</p>
            ) : (
              <ul className="mt-4 divide-y divide-[#E6DDD6]/75 rounded-xl border border-[#E6DDD6] bg-white/75">
                {nonAiTasks.map((tk) => {
                  const feita = tk.status === 'concluida' || tk.concluida === true;
                  const isBusy = busyTaskId === String(tk.id);
                  const locTask = resolveLocalizedDirectTask(tk, taskTranslationMap, lang);
                  const displayTitle = hasCachedRealtimeTranslation(tk.titulo, lang)
                    ? getCachedRealtimeTranslation(tk.titulo, lang)
                    : locTask.titulo || tk.titulo;
                  const displayCat =
                    (tk.categoria && FUNCAO_LABELS[lang]?.[tk.categoria]) ||
                    (tk.categoria && hasCachedRealtimeTranslation(tk.categoria, lang)
                      ? getCachedRealtimeTranslation(tk.categoria, lang)
                      : locTask.categoria || tk.categoria);
                  const displayDesc =
                    tk.descricao && hasCachedRealtimeTranslation(tk.descricao, lang)
                      ? getCachedRealtimeTranslation(tk.descricao, lang)
                      : locTask.descricao ?? tk.descricao;
                  const horarioLabel =
                    tk.hora_inicio || tk.hora_fim
                      ? `${tk.hora_inicio || ''}${tk.hora_fim ? ` - ${tk.hora_fim}` : ''}`
                      : '';
                  return (
                    <li
                      key={String(tk.id)}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#FAF6F0]/75"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-[#5A6E71] tabular-nums">
                          {[displayCat, tk.data_limite || tk.data, horarioLabel]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                        <p
                          className={`mt-0.5 text-sm font-semibold text-[#1E2E2E] ${
                            feita ? 'line-through opacity-55' : ''
                          }`}
                        >
                          {displayTitle}
                        </p>
                        {displayDesc && (
                          <p className="mt-0.5 text-xs text-[#5A6E71]">{displayDesc}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {onSendNote && (
                          <button
                            type="button"
                            onClick={() => openNoteComposer(displayTitle)}
                            className="h-9 cursor-pointer rounded-xl border border-[#E6DDD6] bg-white px-2.5 text-xs font-medium text-[#5A6E71] transition-colors hover:border-[#9ECBD0] hover:text-[#1E2E2E]"
                          >
                            {t('addTaskNoteBtn')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleTask(tk.id, !feita)}
                          className={`h-9 shrink-0 cursor-pointer rounded-xl px-3.5 text-xs font-bold transition-all disabled:opacity-55 ${
                            feita
                              ? 'border border-[#E6DDD6] bg-white text-[#5A6E71] hover:border-[#fab80e]/60 hover:text-[#1E2E2E]'
                              : 'bg-[#fab80e] text-[#1E2E2E] shadow-xs hover:bg-[#e5a605]'
                          }`}
                        >
                          {isBusy ? t('marking') : feita ? t('reopen') : t('markDone')}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* Weekly Programme */}
        <WeeklyProgramme conteudos={conteudos} lang={lang} t={t} />
      </div>

      {/* Right / Secondary Column */}
      <div className="space-y-5 lg:col-span-4">
        {/* Timetables */}
        <section
          id="volMyHorarios"
          className="kmc-glass scroll-mt-20 rounded-2xl p-5"
        >
          <div className="mb-3 flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#9ECBD0] bg-[#E6F3F5]">
              <Clock className="h-4 w-4 text-[#006D79]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1E2E2E]">{t('horariosTitle')}</h2>
              {conteudos.horarios_subtitle && (
                <p className="text-xs text-[#5A6E71]">
                  {getCachedRealtimeTranslation(conteudos.horarios_subtitle, lang)}
                </p>
              )}
            </div>
          </div>

          {meusHorarios.length === 0 ? (
            <p className="py-2 text-sm text-[#5A6E71]">{t('noHor')}</p>
          ) : (
            <ul className="divide-y divide-[#E6DDD6]/75">
              {meusHorarios.map((h) => {
                const timeRange =
                  h.hora_inicio || h.hora_fim
                    ? `${h.hora_inicio || ''} - ${h.hora_fim || ''}`
                    : '';
                const dayLabel = h.dia_semana
                  ? DIA_LABELS[lang]?.[h.dia_semana] ||
                    translateDayLabelFallback(h.dia_semana, lang)
                  : '';
                const parts = [dayLabel, timeRange].filter(Boolean);
                return (
                  <li key={String(h.id)} className="py-2.5 first:pt-1 last:pb-1">
                    <div className="text-sm font-semibold text-[#1E2E2E]">
                      {getCachedRealtimeTranslation(h.titulo, lang)}
                    </div>
                    {parts.length > 0 && (
                      <div className="mt-0.5 font-mono text-xs text-[#5A6E71] tabular-nums">
                        {parts.join(' · ')}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Messages */}
        <section
          id="volMyMsgs"
          onClick={unreadCount > 0 ? onSeenMessages : undefined}
          className="kmc-glass scroll-mt-20 rounded-2xl border-[#31b9b0]/45 border-t-[3px] border-t-[#31b9b0] p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                  unreadCount > 0
                    ? 'border-[#31b9b0] bg-[#31b9b0] text-[#092927]'
                    : 'border-[#31b9b0]/40 bg-[#31b9b0]/14 text-[#167E77]'
                }`}
              >
                {unreadCount > 0 ? (
                  <BellRing className="h-4 w-4" />
                ) : (
                  <Bell className="h-4 w-4" />
                )}
              </div>
              <h2 className="text-base font-bold text-[#1E2E2E]">{t('mensagensTitle')}</h2>
            </div>
            {unreadCount > 0 && (
              <span className="font-mono text-xs font-bold text-[#167E77] tabular-nums">
                +{unreadCount}
              </span>
            )}
          </div>

          {minhasMsgs.length === 0 ? (
            <p className="py-2 text-sm text-[#5A6E71]">{t('noMsg')}</p>
          ) : (
            <ul className="divide-y divide-[#E6DDD6]/75">
              {minhasMsgs.slice(0, 10).map((m) => (
                <li key={String(m.id)} className="py-2.5 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#1E2E2E]">
                      {m.type === 'vol_admin'
                        ? t('sendNoteSubmit')
                        : m.recipient_name || t('groupFallback')}
                    </span>
                    {m.created_at && (
                      <span className="font-mono text-[11px] text-[#5A6E71] tabular-nums">
                        {new Date(m.created_at).toLocaleString(LOCALE_MAP[lang])}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#5A6E71]">
                    {getCachedRealtimeTranslation(m.message || m.content || '', lang)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Contents & Notes */}
        <section className="kmc-glass rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#9ECBD0] bg-[#E6F3F5]">
              <FileText className="h-4 w-4 text-[#006D79]" />
            </div>
            <h2 className="text-base font-bold text-[#1E2E2E]">{t('conteudosTitle')}</h2>
          </div>

          <div className="space-y-2.5 text-sm leading-relaxed text-[#5A6E71]">
            <p className="font-semibold text-[#1E2E2E]">
              {conteudos.bienvenida
                ? getCachedRealtimeTranslation(conteudos.bienvenida, lang)
                : t('welcomeFallback')}
            </p>
            {conteudos.recomendacoes && (
              <p className="whitespace-pre-wrap">
                {getCachedRealtimeTranslation(conteudos.recomendacoes, lang)}
              </p>
            )}
            {conteudos.nota && (
              <p className="whitespace-pre-wrap border-t border-[#E6DDD6] pt-2.5 text-xs text-[#5A6E71]">
                {getCachedRealtimeTranslation(conteudos.nota, lang)}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
