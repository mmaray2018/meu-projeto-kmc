import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Sparkles,
  Bell,
  BellRing,
  FileText,
  LogOut,
  AlertCircle,
} from 'lucide-react';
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
import { AiPlanningSection, collectPlanningTaskIds } from './AiPlanningCard';
import { WeeklyProgramme } from './WeeklyProgramme';
import {
  horarioBelongsToVolunteer,
  messageBelongsToVolunteer,
  taskBelongsToVolunteer,
} from '../utils/volunteerScope';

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
  onMarkTask: (id: string | number, done: boolean) => Promise<void>;
  onSwitchVolunteer: () => void;
}

const LOCALE_MAP: Record<LangCode, string> = {
  pt: 'pt-PT',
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
  onSwitchVolunteer,
}) => {
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskSuccess, setTaskSuccess] = useState<string | null>(null);

  const aiPlannings = useMemo<AiPlanningCardData[]>(() => {
    try {
      if (!conteudos.ai_plannings) return [];
      const parsed = JSON.parse(conteudos.ai_plannings);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [conteudos.ai_plannings]);

  if (!volunteer) {
    return (
      <div className="rounded-2xl border border-[#E6DDD6] bg-white p-6 text-sm text-[#5A6E71]">
        {t('loadingData')}
      </div>
    );
  }

  const nome = volunteer.nome || volunteer.name || '';
  const minhas = tasks.filter((x) => taskBelongsToVolunteer(x, volunteer, volId));
  const aiPlanTaskIds = collectPlanningTaskIds(aiPlannings, minhas, volunteer, volId);
  const nonAiTasks = minhas.filter((tk) => !aiPlanTaskIds.has(String(tk.id)));
  const hasAiPlannings = aiPlanTaskIds.size > 0;
  const feitas = minhas.filter(
    (x) => x.status === 'concluida' || x.concluida === true
  ).length;
  const perc = minhas.length > 0 ? Math.round((feitas / minhas.length) * 100) : 0;

  const meusHorarios = horarios.filter((h) =>
    horarioBelongsToVolunteer(h, volunteer, volId)
  );

  const minhasMsgs = messages.filter((m) =>
    messageBelongsToVolunteer(m, volunteer, volId)
  );

  const handleToggleTask = async (taskId: string | number, done: boolean) => {
    setTaskError(null);
    setTaskSuccess(null);
    setBusyTaskId(String(taskId));
    try {
      await onMarkTask(taskId, done);
      if (done) {
        setTaskSuccess(t('markedOk'));
      }
    } catch {
      setTaskError(t('errorMark'));
    } finally {
      setBusyTaskId(null);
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
        {/* Volunteer Summary Card */}
        <section
          id="volMyCard"
          className="scroll-mt-20 rounded-2xl border border-[#E6DDD6] bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#3E7480]">
                {volunteer.funcao || t('volunteerRoleFallback')}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1E2E2E]">
                {t('hello')} {nome}
              </h1>
            </div>
          </div>

          {contactParts.length > 0 && (
            <p className="mt-1.5 text-sm text-[#5A6E71]">{contactParts.join(' · ')}</p>
          )}

          <div className="mt-5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE8]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#3E7480] to-[#FAB80E] transition-[width] duration-300"
                style={{ width: `${perc}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs font-medium text-[#5A6E71] tabular-nums">
              <span>
                {feitas}/{minhas.length} {t('tasksWord')}
              </span>
              <span className="font-mono font-semibold text-[#1E2E2E]">{perc}%</span>
            </div>
          </div>
        </section>

        {/* Exclusively AI-Generated Visual Planning Cards + Direct Tasks (with Live Checkboxes) */}
        {taskSuccess && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{taskSuccess}</span>
          </div>
        )}

        {taskError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"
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
            t={t}
            onToggleTask={handleToggleTask}
          />
        )}

        {(nonAiTasks.length > 0 || !hasAiPlannings) && (
          <section
            id={!hasAiPlannings || nonAiTasks.length > 0 ? 'volMyTasks' : undefined}
            className="scroll-mt-20 rounded-2xl border border-[#E6DDD6] bg-white p-5 sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#BBD6DC] bg-[#EAF2F4]">
                <Sparkles className="h-5 w-5 text-[#3E7480]" />
              </div>
              <h2 className="text-lg font-bold text-[#1E2E2E]">{t('atividadesTitle')}</h2>
            </div>

            {nonAiTasks.length === 0 ? (
              <p className="mt-3 text-sm text-[#6B7E80]">{t('noTasks')}</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {nonAiTasks.map((tk) => {
                  const feita = tk.status === 'concluida' || tk.concluida === true;
                  const isBusy = busyTaskId === String(tk.id);
                  const horarioLabel =
                    tk.hora_inicio || tk.hora_fim
                      ? `${tk.hora_inicio || ''}${tk.hora_fim ? ` - ${tk.hora_fim}` : ''}`
                      : '';
                  return (
                    <li
                      key={String(tk.id)}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                        feita
                          ? 'border-emerald-200 bg-emerald-50/70'
                          : 'border-[#E6DDD6] bg-[#FFFBF2]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {tk.categoria && (
                            <span className="rounded-md bg-[#EAF2F4] px-2 py-0.5 text-[11px] font-bold text-[#3E7480]">
                              {tk.categoria}
                            </span>
                          )}
                          {(tk.data_limite || tk.data) && (
                            <span className="font-mono text-[11px] text-[#5A6E71]">
                              {tk.data_limite || tk.data}
                            </span>
                          )}
                          {horarioLabel && (
                            <span className="font-mono text-[11px] font-semibold text-[#3E7480]">
                              {horarioLabel}
                            </span>
                          )}
                        </div>
                        <p
                          className={`mt-1 text-sm font-bold text-[#1E2E2E] ${
                            feita ? 'line-through opacity-65' : ''
                          }`}
                        >
                          {tk.titulo}
                        </p>
                        {tk.descricao && (
                          <p className="mt-0.5 text-xs text-[#5A6E71]">{tk.descricao}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleTask(tk.id, !feita)}
                        className={`min-h-[40px] shrink-0 cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-55 ${
                          feita
                            ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                            : 'bg-[#FAB80E] text-[#1E2E2E] hover:bg-[#e5a80b]'
                        }`}
                      >
                        {isBusy ? t('marking') : feita ? t('reopen') : t('markDone')}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* Weekly Programme */}
        <WeeklyProgramme conteudos={conteudos} t={t} />
      </div>

      {/* Right / Secondary Column */}
      <div className="space-y-5 lg:col-span-4">
        {/* Timetables */}
        <section
          id="volMyHorarios"
          className="scroll-mt-20 rounded-2xl border border-[#E6DDD6] bg-white p-5 sm:p-6"
        >
          <div className="mb-3 flex items-center gap-2.5">
            <Clock className="h-5 w-5 shrink-0 text-[#3E7480]" />
            <div>
              <h2 className="text-lg font-bold text-[#1E2E2E]">{t('horariosTitle')}</h2>
              {conteudos.horarios_subtitle && (
                <p className="text-xs font-medium text-[#5A6E71]">
                  {conteudos.horarios_subtitle}
                </p>
              )}
            </div>
          </div>

          {meusHorarios.length === 0 ? (
            <p className="py-2 text-sm text-[#6B7E80]">{t('noHor')}</p>
          ) : (
            <ul className="divide-y divide-[#E6DDD6]">
              {meusHorarios.map((h) => {
                const timeRange =
                  h.hora_inicio || h.hora_fim
                    ? `${h.hora_inicio || ''} - ${h.hora_fim || ''}`
                    : '';
                const parts = [h.dia_semana || '', timeRange].filter(Boolean);
                return (
                  <li key={String(h.id)} className="py-3 first:pt-1 last:pb-1">
                    <div className="text-sm font-bold text-[#1E2E2E]">{h.titulo}</div>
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
          className="scroll-mt-20 rounded-2xl border border-[#E6DDD6] bg-white p-5 sm:p-6"
        >
          <div className="mb-3 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 ? (
                <BellRing className="h-5 w-5 shrink-0 text-[#B37E00]" />
              ) : (
                <Bell className="h-5 w-5 shrink-0 text-[#3E7480]" />
              )}
              <h2 className="text-lg font-bold text-[#1E2E2E]">{t('mensagensTitle')}</h2>
            </div>
            {unreadCount > 0 && (
              <span className="font-mono text-xs font-bold text-[#B37E00] tabular-nums">
                +{unreadCount}
              </span>
            )}
          </div>

          {minhasMsgs.length === 0 ? (
            <p className="py-2 text-sm text-[#6B7E80]">{t('noMsg')}</p>
          ) : (
            <ul className="divide-y divide-[#E6DDD6]">
              {minhasMsgs.slice(0, 10).map((m) => (
                <li key={String(m.id)} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-bold text-[#1E2E2E]">
                      {m.recipient_name || t('groupFallback')}
                    </span>
                    {m.created_at && (
                      <span className="font-mono text-[11px] text-[#6B7E80] tabular-nums">
                        {new Date(m.created_at).toLocaleString(LOCALE_MAP[lang])}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[#384B4E]">
                    {m.message || m.content || ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Contents & Notes */}
        <section className="rounded-2xl border border-[#E6DDD6] bg-white p-5 sm:p-6">
          <div className="mb-3 flex items-center gap-2.5">
            <FileText className="h-5 w-5 shrink-0 text-[#3E7480]" />
            <h2 className="text-lg font-bold text-[#1E2E2E]">{t('conteudosTitle')}</h2>
          </div>

          <div className="space-y-2.5 text-sm leading-relaxed text-[#384B4E]">
            <p className="font-bold text-[#1E2E2E]">
              {conteudos.bienvenida || t('welcomeFallback')}
            </p>
            {conteudos.recomendacoes && (
              <p className="whitespace-pre-wrap">{conteudos.recomendacoes}</p>
            )}
            {conteudos.nota && (
              <p className="whitespace-pre-wrap border-t border-[#E6DDD6] pt-2.5 text-xs text-[#5A6E71]">
                {conteudos.nota}
              </p>
            )}
          </div>
        </section>

        {/* Switch Volunteer Button */}
        <button
          type="button"
          onClick={onSwitchVolunteer}
          className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1E2E2E] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#2c4242]"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{t('trocarVol')}</span>
        </button>
      </div>
    </div>
  );
};
