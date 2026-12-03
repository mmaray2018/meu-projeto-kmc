import React from 'react';
import { Check } from 'lucide-react';
import type { AiPlanningCardData, AiPlanningStep, LangCode, Task, Volunteer } from '../types';
import type { TranslationKeys } from '../i18n/translations';
import { resolveLocalizedDayLabel, resolveLocalizedStep } from '../utils/planI18n';
import { getScopedTaskSvg, getTaskVisual } from '../utils/taskVisuals';
import {
  normalizeText,
  planningBelongsToVolunteer,
  taskBelongsToVolunteer,
} from '../utils/volunteerScope';

interface AiPlanningSectionProps {
  sectionId?: string;
  plannings: AiPlanningCardData[];
  tasks: Task[];
  volunteer: Volunteer | null;
  volId: string;
  busyTaskId: string | null;
  lang?: LangCode;
  t: (key: TranslationKeys) => string;
  onToggleTask: (taskId: string | number, done: boolean) => Promise<void>;
}

// Exact pastel palette matching the Admin AI PNG figure & PDF design
const STEP_PALETTE = [
  { bg: '#FAD6CB', border: '#F3B9A8', iconColor: '#BA5A3C' },
  { bg: '#CBE0F4', border: '#A7C8E8', iconColor: '#3D6C99' },
  { bg: '#CBE2BD', border: '#A7CE91', iconColor: '#4C7D38' },
  { bg: '#FAECA6', border: '#EBD573', iconColor: '#9A7417' },
  { bg: '#E5D3EF', border: '#CEB0E0', iconColor: '#6E4A8C' },
  { bg: '#FADCC1', border: '#F1BE93', iconColor: '#AD6329' },
];

function findMatchingTask(
  step: AiPlanningStep,
  tasks: Task[],
  volunteer: Volunteer | null,
  volId: string
): Task | undefined {
  const scopedTasks = tasks.filter((tk) => taskBelongsToVolunteer(tk, volunteer, volId));
  if (step.taskId != null && String(step.taskId).trim() !== '') {
    return scopedTasks.find((tk) => String(tk.id) === String(step.taskId));
  }
  const stepTitleNorm = normalizeText(step.titulo);
  const fullNorm = normalizeText(
    step.horario ? `${step.horario} ${step.titulo}` : step.titulo
  );
  return scopedTasks.find((tk) => {
    const tkNorm = normalizeText(tk.titulo);
    return tkNorm === stepTitleNorm || tkNorm === fullNorm;
  });
}

export function collectPlanningTaskIds(
  plannings: AiPlanningCardData[],
  tasks: Task[],
  volunteer: Volunteer | null,
  volId: string
): Set<string> {
  const ids = new Set<string>();
  for (const plan of plannings) {
    if (!planningBelongsToVolunteer(plan.volunteer, volunteer, volId)) continue;
    const steps = Array.isArray(plan.steps) ? plan.steps : [];
    for (const st of steps) {
      const match = findMatchingTask(st, tasks, volunteer, volId);
      if (match) ids.add(String(match.id));
    }
  }
  return ids;
}

const FlowArrow: React.FC = () => (
  <div className="flex justify-center py-1 text-[#94A3B8]" aria-hidden="true">
    <svg
      width="18"
      height="20"
      viewBox="0 0 18 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="9" y1="2" x2="9" y2="17" />
      <polyline points="4,12 9,17 14,12" />
    </svg>
  </div>
);

export const AiPlanningSection: React.FC<AiPlanningSectionProps> = ({
  sectionId = 'volAiPlannings',
  plannings,
  tasks,
  volunteer,
  volId,
  busyTaskId,
  lang = 'pt',
  t,
  onToggleTask,
}) => {
  const myPlannings = plannings.filter((plan) => {
    if (!planningBelongsToVolunteer(plan.volunteer, volunteer, volId)) return false;
    const steps = Array.isArray(plan.steps) ? plan.steps : [];
    return steps.some((st) => Boolean(findMatchingTask(st, tasks, volunteer, volId)));
  });

  if (myPlannings.length === 0) {
    return null;
  }

  return (
    <section id={sectionId} className="scroll-mt-20 space-y-4">
      <div
        className={`grid grid-cols-1 gap-5 ${
          myPlannings.length > 1 ? 'md:grid-cols-2' : 'max-w-[440px] mx-auto'
        }`}
      >
        {myPlannings.map((plan) => {
          const visibleSteps = (plan.steps || []).filter((st) =>
            Boolean(findMatchingTask(st, tasks, volunteer, volId))
          );
          if (visibleSteps.length === 0) return null;
          const localizedDay = resolveLocalizedDayLabel(plan, lang);

          return (
            <article
              key={plan.id}
              className="rounded-[22px] border border-[#E6DDD6] bg-white px-5 py-5 shadow-[0_6px_22px_rgba(30,46,46,0.07)]"
            >
              {/* Exact header matching Admin AI PNG/PDF: cursive blue dayLabel + uppercase magenta name */}
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 px-1">
                <span
                  className="text-[24px] font-bold italic leading-none text-[#2B6CB0]"
                  style={{ fontFamily: '"Segoe Script", "Bradley Hand", Georgia, cursive' }}
                >
                  {localizedDay}
                </span>
                <span className="text-[24px] font-black tracking-wider text-[#D81B60] uppercase leading-none">
                  {plan.volunteer}
                </span>
              </div>

              {/* Pastel flowchart blocks matching Admin PNG */}
              <div className="flex flex-col items-stretch">
                {visibleSteps.map((step, idx) => {
                  const liveTask = findMatchingTask(step, tasks, volunteer, volId);
                  const taskId = liveTask ? liveTask.id : step.taskId;
                  const feita = Boolean(
                    liveTask && (liveTask.status === 'concluida' || liveTask.concluida === true)
                  );
                  const isBusy = taskId != null && busyTaskId === String(taskId);
                  const pal = STEP_PALETTE[(step.paletteIdx ?? idx) % STEP_PALETTE.length];
                  const locStep = resolveLocalizedStep(step, lang);
                  const vis = getTaskVisual(locStep.titulo, locStep.categoria, step.iconKey);

                  return (
                    <React.Fragment key={`${plan.id}-${idx}-${String(taskId ?? locStep.titulo)}`}>
                      <div
                        className="flex items-center gap-3.5 rounded-[18px] border-2 px-4 py-3.5 transition-opacity"
                        style={{
                          backgroundColor: pal.bg,
                          borderColor: pal.border,
                        }}
                      >
                        {/* Detailed realistic color illustration framed cleanly on pastel box */}
                        <div
                          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/80 bg-white/90 p-1.5 shadow-xs"
                          aria-hidden="true"
                          dangerouslySetInnerHTML={{
                            __html: getScopedTaskSvg(vis.key, `vol-${plan.id}-${idx}`),
                          }}
                        />

                        <div className="min-w-0 flex-1">
                          {step.horario && (
                            <div className="text-[19px] font-black leading-tight text-[#1E2E2E] tabular-nums">
                              {step.horario}
                            </div>
                          )}
                          <div
                            className={`text-[15px] font-bold leading-snug text-[#1E2E2E] ${
                              feita ? 'line-through opacity-65' : ''
                            }`}
                          >
                            {locStep.titulo}
                          </div>
                        </div>

                        {/* Interactive Checkbox ("caixinha") syncing live with Admin */}
                        {taskId != null && (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={feita}
                            aria-label={`${step.horario ? step.horario + ' ' : ''}${locStep.titulo} - ${
                              feita ? t('doneLabel') : t('markDone')
                            }`}
                            disabled={isBusy}
                            onClick={() => onToggleTask(taskId, !feita)}
                            className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 transition-all disabled:opacity-55 ${
                              feita
                                ? 'border-[#1E6B3A] bg-[#1E6B3A] text-white shadow-xs'
                                : 'border-[#1E2E2E]/35 bg-white/85 text-transparent hover:border-[#1E6B3A] hover:bg-white'
                            }`}
                          >
                            <Check className="h-6 w-6 stroke-[3]" />
                          </button>
                        )}
                      </div>

                      <FlowArrow />
                    </React.Fragment>
                  );
                })}

                {/* Turquoise appreciation card matching selected language */}
                <div className="flex items-center gap-3.5 rounded-[18px] border-2 border-[#5DAFAF] bg-[#74C2C2] px-4 py-3.5">
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/65 bg-white/88 p-1 shadow-xs"
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: getScopedTaskSvg('lotus', `vol-lot-${plan.id}`) }}
                  />
                  <div className="min-w-0">
                    <h3 className="text-[20px] font-black tracking-wide text-white leading-tight drop-shadow-[0_1px_0_rgba(15,46,46,0.25)]">
                      {t('thanksTitle')}
                    </h3>
                    <p className="mt-0.5 text-[11.5px] font-semibold leading-snug text-[#0F3535]">
                      {t('thanksDedication')}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
