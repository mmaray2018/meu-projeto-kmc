import type {
  AiPlanningStep,
  LangCode,
  MultilingualTaskMap,
  MultilingualTextMap,
} from '../types';
import type { ExportablePlan } from './planPngExport';

export interface LocalizableStepLike {
  horario?: string;
  titulo: string;
  categoria?: string;
  iconKey?: string;
  descricao?: string;
  translations?: MultilingualTaskMap;
}

export interface LocalizablePlanLike {
  volunteer: string;
  dayLabel?: string;
  dayLabelTranslations?: MultilingualTextMap;
  steps?: LocalizableStepLike[];
  tasks?: LocalizableStepLike[];
}

export function resolveLocalizedDayLabel(
  plan: Pick<LocalizablePlanLike, 'dayLabel' | 'dayLabelTranslations'> & { date?: string },
  lang: LangCode = 'pt',
  fallbackDay?: string
): string {
  const translated = plan.dayLabelTranslations?.[lang]?.trim();
  if (translated) return translated;
  const fallback = String(fallbackDay || plan.dayLabel || plan.date || '').trim();
  return fallback;
}

export function resolveLocalizedStep<T extends LocalizableStepLike>(
  step: T,
  lang: LangCode = 'pt'
): { titulo: string; categoria: string; descricao: string } {
  const copy = step.translations?.[lang];
  return {
    titulo: String(copy?.titulo || step.titulo || '').trim(),
    categoria: String(copy?.categoria || step.categoria || '').trim(),
    descricao: String(copy?.descricao ?? step.descricao ?? '').trim(),
  };
}

export function localizeExportablePlan(
  plan: LocalizablePlanLike,
  lang: LangCode = 'pt',
  customDay?: string
): ExportablePlan {
  const resolvedDay =
    plan.dayLabelTranslations?.[lang]?.trim() ||
    String(customDay || plan.dayLabel || '').trim();
  const rawSteps = plan.tasks || plan.steps || [];
  const localizedSteps = rawSteps.map((st) => {
    const loc = resolveLocalizedStep(st, lang);
    return {
      horario: st.horario || '',
      titulo: loc.titulo,
      categoria: loc.categoria,
      iconKey: st.iconKey,
    };
  });

  return {
    volunteer: plan.volunteer,
    dayLabel: resolvedDay,
    steps: localizedSteps,
    tasks: localizedSteps,
  };
}

export function buildTaskTranslationLookup(
  plannings: Array<{ steps?: AiPlanningStep[] }>
): Map<string, MultilingualTaskMap> {
  const map = new Map<string, MultilingualTaskMap>();
  for (const plan of plannings) {
    for (const st of plan.steps || []) {
      if (st.taskId != null && st.translations) {
        map.set(String(st.taskId), st.translations);
      }
    }
  }
  return map;
}
