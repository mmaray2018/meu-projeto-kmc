import type {
  AiPlanningStep,
  LangCode,
  MultilingualTaskMap,
  MultilingualTextMap,
  Task,
  Volunteer,
} from '../types';
import type { ExportablePlan } from './planPngExport';
import { normalizeText, taskBelongsToVolunteer } from './volunteerScope';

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

const ALL_LANGS: LangCode[] = ['pt', 'es', 'en', 'ca'];

export function normalizeTitleForMatch(value?: string | null): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[·•–—:;|/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitSchedulePrefix(text: string): { prefix: string; body: string } {
  const raw = String(text || '').trim();
  const match = raw.match(
    /^(\d{1,2}(?::\d{2})?\s*(?:[-–aà]\s*\d{1,2}(?::\d{2})?)?\s*h?(?:\s*[-–·•:])\s*)(.+)$/i
  );
  if (match) {
    return { prefix: match[1], body: match[2].trim() };
  }
  const spaceMatch = raw.match(
    /^(\d{1,2}(?::\d{2})?(?:\s*[-–aà]\s*\d{1,2}(?::\d{2})?)?\s*h\s+)(.+)$/i
  );
  if (spaceMatch) {
    return { prefix: spaceMatch[1], body: spaceMatch[2].trim() };
  }
  return { prefix: '', body: raw };
}

function getStepCandidateTitleNorms(step: LocalizableStepLike): Set<string> {
  const norms = new Set<string>();
  const addCandidate = (title?: string | null) => {
    const clean = String(title || '').trim();
    if (!clean) return;
    norms.add(normalizeTitleForMatch(clean));
    if (step.horario) {
      norms.add(normalizeTitleForMatch(`${step.horario} ${clean}`));
      norms.add(normalizeTitleForMatch(`${step.horario} · ${clean}`));
    }
  };
  addCandidate(step.titulo);
  if (step.translations) {
    ALL_LANGS.forEach((code) => {
      addCandidate(step.translations?.[code]?.titulo);
    });
  }
  return norms;
}

export function findLiveTaskForStep(
  step: AiPlanningStep,
  tasks: Task[],
  volunteer: Volunteer | null,
  volId: string
): Task | undefined {
  const scopedTasks = tasks.filter((tk) => taskBelongsToVolunteer(tk, volunteer, volId));
  if (step.taskId != null && String(step.taskId).trim() !== '') {
    const byId = scopedTasks.find((tk) => String(tk.id) === String(step.taskId));
    if (byId) return byId;
  }
  const candidates = getStepCandidateTitleNorms(step);
  return scopedTasks.find((tk) => {
    const tkFull = normalizeTitleForMatch(tk.titulo);
    if (candidates.has(tkFull)) return true;
    const { body } = splitSchedulePrefix(tk.titulo || '');
    const tkBody = normalizeTitleForMatch(body);
    return Boolean(tkBody) && candidates.has(tkBody);
  });
}

export function findMatchingTasksForStepByVolunteer(
  step: AiPlanningStep,
  tasks: Task[],
  volunteerName: string
): Task[] {
  const matches: Task[] = [];
  const seen = new Set<string>();
  if (step.taskId != null && String(step.taskId).trim() !== '') {
    const exact = tasks.find((tk) => String(tk.id) === String(step.taskId));
    if (exact) {
      seen.add(String(exact.id));
      matches.push(exact);
    }
  }
  const volNorm = normalizeText(volunteerName);
  const candidates = getStepCandidateTitleNorms(step);
  for (const tk of tasks) {
    const tid = String(tk.id);
    if (seen.has(tid)) continue;
    const respNorm = normalizeText(tk.responsavel);
    const sameVolunteer =
      volNorm === 'todos' ? !respNorm || respNorm === 'todos' : respNorm === volNorm;
    if (!sameVolunteer) continue;
    const tkFull = normalizeTitleForMatch(tk.titulo);
    const { body } = splitSchedulePrefix(tk.titulo || '');
    const tkBody = normalizeTitleForMatch(body);
    if (candidates.has(tkFull) || (tkBody && candidates.has(tkBody))) {
      seen.add(tid);
      matches.push(tk);
    }
  }
  return matches;
}

type QuadEntry = Record<LangCode, string>;

const DAY_WORD_ENTRIES: QuadEntry[] = [
  { pt: 'Domingo', es: 'Domingo', en: 'Sunday', ca: 'Diumenge' },
  { pt: 'Segunda-feira', es: 'Lunes', en: 'Monday', ca: 'Dilluns' },
  { pt: 'Segunda', es: 'Lunes', en: 'Monday', ca: 'Dilluns' },
  { pt: 'Terça-feira', es: 'Martes', en: 'Tuesday', ca: 'Dimarts' },
  { pt: 'Terça', es: 'Martes', en: 'Tuesday', ca: 'Dimarts' },
  { pt: 'Quarta-feira', es: 'Miércoles', en: 'Wednesday', ca: 'Dimecres' },
  { pt: 'Quarta', es: 'Miércoles', en: 'Wednesday', ca: 'Dimecres' },
  { pt: 'Quinta-feira', es: 'Jueves', en: 'Thursday', ca: 'Dijous' },
  { pt: 'Quinta', es: 'Jueves', en: 'Thursday', ca: 'Dijous' },
  { pt: 'Sexta-feira', es: 'Viernes', en: 'Friday', ca: 'Divendres' },
  { pt: 'Sexta', es: 'Viernes', en: 'Friday', ca: 'Divendres' },
  { pt: 'Sábado', es: 'Sábado', en: 'Saturday', ca: 'Dissabte' },
  { pt: 'Hoje', es: 'Hoy', en: 'Today', ca: 'Avui' },
  { pt: 'Amanhã', es: 'Mañana', en: 'Tomorrow', ca: 'Demà' },
  {
    pt: 'Planejamento do dia',
    es: 'Planificación del día',
    en: 'Day schedule',
    ca: 'Planificació del dia',
  },
  { pt: 'Escala do dia', es: 'Horario del día', en: 'Daily schedule', ca: 'Horari del dia' },
];

const DAY_LOOKUP = (() => {
  const map = new Map<string, QuadEntry>();
  for (const entry of DAY_WORD_ENTRIES) {
    for (const c of ALL_LANGS) {
      const k = normalizeTitleForMatch(entry[c]);
      if (!map.has(k)) map.set(k, entry);
    }
  }
  const abbrevs: Array<[string, QuadEntry]> = [
    ['dom', DAY_WORD_ENTRIES[0]],
    ['sun', DAY_WORD_ENTRIES[0]],
    ['dg', DAY_WORD_ENTRIES[0]],
    ['seg', DAY_WORD_ENTRIES[2]],
    ['lun', DAY_WORD_ENTRIES[2]],
    ['mon', DAY_WORD_ENTRIES[2]],
    ['dl', DAY_WORD_ENTRIES[2]],
    ['ter', DAY_WORD_ENTRIES[4]],
    ['mar', DAY_WORD_ENTRIES[4]],
    ['tue', DAY_WORD_ENTRIES[4]],
    ['dt', DAY_WORD_ENTRIES[4]],
    ['qua', DAY_WORD_ENTRIES[6]],
    ['mie', DAY_WORD_ENTRIES[6]],
    ['wed', DAY_WORD_ENTRIES[6]],
    ['dc', DAY_WORD_ENTRIES[6]],
    ['qui', DAY_WORD_ENTRIES[8]],
    ['jue', DAY_WORD_ENTRIES[8]],
    ['thu', DAY_WORD_ENTRIES[8]],
    ['dj', DAY_WORD_ENTRIES[8]],
    ['sex', DAY_WORD_ENTRIES[10]],
    ['vie', DAY_WORD_ENTRIES[10]],
    ['fri', DAY_WORD_ENTRIES[10]],
    ['dv', DAY_WORD_ENTRIES[10]],
    ['sab', DAY_WORD_ENTRIES[11]],
    ['sat', DAY_WORD_ENTRIES[11]],
    ['ds', DAY_WORD_ENTRIES[11]],
  ];
  for (const [abbr, entry] of abbrevs) {
    if (!map.has(abbr)) map.set(abbr, entry);
  }
  return map;
})();

export function translateDayLabelFallback(rawDayLabel: string, lang: LangCode): string {
  const raw = String(rawDayLabel || '').trim();
  if (!raw) return '';
  const normFull = normalizeTitleForMatch(raw);
  const direct = DAY_LOOKUP.get(normFull);
  if (direct) return direct[lang];

  const m = raw.match(/^([A-Za-zÀ-ÿçÇ-]+)(.*)$/);
  if (m) {
    const headNorm = normalizeTitleForMatch(m[1]);
    const entry = DAY_LOOKUP.get(headNorm);
    if (entry) {
      return `${entry[lang]}${m[2]}`;
    }
  }
  return raw;
}

const EXACT_TASK_ENTRIES: QuadEntry[] = [
  { pt: 'Ajudante de Cozinha', es: 'Ayudante de Cocina', en: 'Kitchen Helper', ca: 'Ajudant de Cuina' },
  { pt: 'Ajudante Cozinha', es: 'Ayudante Cocina', en: 'Kitchen Helper', ca: 'Ajudant Cuina' },
  { pt: 'Lavar e secar panelas', es: 'Lavar y secar ollas', en: 'Wash and dry pots', ca: 'Rentar i eixugar olles' },
  { pt: 'Lavar panelas', es: 'Lavar ollas', en: 'Wash pots', ca: 'Rentar olles' },
  { pt: 'Secar panelas', es: 'Secar ollas', en: 'Dry pots', ca: 'Eixugar olles' },
  { pt: 'Limpar cozinha', es: 'Limpiar cocina', en: 'Clean kitchen', ca: 'Netejar cuina' },
  { pt: 'Limpar a cozinha', es: 'Limpiar la cocina', en: 'Clean the kitchen', ca: 'Netejar la cuina' },
  { pt: 'Lavar louça', es: 'Lavar platos', en: 'Wash dishes', ca: 'Rentar plats' },
  { pt: 'Exteriores', es: 'Exteriores', en: 'Outdoors', ca: 'Exteriors' },
  { pt: 'Limpar e organizar Pátio exterior', es: 'Limpiar y organizar Patio exterior', en: 'Clean and organize Outdoor patio', ca: 'Netejar i organitzar Pati exterior' },
  { pt: 'Limpar pátio exterior', es: 'Limpiar patio exterior', en: 'Clean outdoor patio', ca: 'Netejar pati exterior' },
  { pt: 'Programação', es: 'Programación', en: 'Scheduling', ca: 'Programació' },
  { pt: 'Programar', es: 'Programar', en: 'Programming', ca: 'Programar' },
  { pt: 'Limpar Templo A FUNDO', es: 'Limpiar Templo A FONDO', en: 'Deep clean Temple', ca: 'Netejar Temple A FONS' },
  { pt: 'Limpar Templo', es: 'Limpiar Templo', en: 'Clean Temple', ca: 'Netejar Temple' },
  { pt: 'Entrada Templo + escadas', es: 'Entrada Templo + escaleras', en: 'Temple entrance + stairs', ca: 'Entrada Temple + escales' },
  { pt: 'Limpar tapetes', es: 'Limpiar esterillas', en: 'Clean mats', ca: 'Netejar estoretes' },
  { pt: 'Limpar tapetes de meditação', es: 'Limpiar esterillas de meditación', en: 'Clean meditation mats', ca: 'Netejar estoretes de meditació' },
  { pt: 'Organizar altar', es: 'Organizar altar', en: 'Organize shrine', ca: 'Organitzar altar' },
  { pt: 'Banheiros do Templo', es: 'Baños del Templo', en: 'Temple Bathrooms', ca: 'Banys del Temple' },
  { pt: 'Limpar banheiros do Templo', es: 'Limpiar baños del Templo', en: 'Clean Temple bathrooms', ca: 'Netejar banys del Temple' },
  { pt: 'Banheiros camping', es: 'Baños camping', en: 'Camping Bathrooms', ca: 'Banys càmping' },
  { pt: 'Limpar banheiros', es: 'Limpiar baños', en: 'Clean bathrooms', ca: 'Netejar banys' },
  { pt: 'Limpar escritório', es: 'Limpiar oficina', en: 'Clean office', ca: 'Netejar oficina' },
  { pt: 'Limpeza refeitório A FUNDO', es: 'Limpieza comedor A FONDO', en: 'Deep clean dining room', ca: 'Neteja menjador A FONS' },
  { pt: 'Limpar refeitório', es: 'Limpiar comedor', en: 'Clean dining room', ca: 'Netejar menjador' },
  { pt: 'Montar refeitório', es: 'Montar comedor', en: 'Set up dining room', ca: 'Muntar menjador' },
  { pt: 'Recolher refeitório e despensa', es: 'Recoger comedor y despensa', en: 'Clear dining room and pantry', ca: 'Recollir menjador i rebost' },
  { pt: 'Recolher refeitório', es: 'Recoger comedor', en: 'Clear dining room', ca: 'Recollir menjador' },
  { pt: 'Limpar Quarto', es: 'Limpiar Habitación', en: 'Clean Room', ca: 'Netejar Habitació' },
  { pt: 'Limpar Quartos', es: 'Limpiar Habitaciones', en: 'Clean Rooms', ca: 'Netejar Habitacions' },
  { pt: 'Estender roupa em Tushita', es: 'Tender ropa en Tushita', en: 'Hang laundry at Tushita', ca: 'Estendre roba a Tushita' },
  { pt: 'Recolher roupa em Tushita e guardar', es: 'Recoger ropa en Tushita y guardar', en: 'Collect and put away laundry at Tushita', ca: 'Recollir roba a Tushita i desar' },
  { pt: 'Limpar lavanderia e guardar panos', es: 'Limpiar lavandería y guardar paños', en: 'Clean laundry room and store cloths', ca: 'Netejar bugaderia i desar draps' },
  { pt: 'Capela', es: 'Capilla', en: 'Shrine room', ca: 'Capella' },
  { pt: 'Terraço, corredor, biblioteca', es: 'Terraza, pasillo, biblioteca', en: 'Terrace, hallway, library', ca: 'Terrassa, passadís, biblioteca' },
  { pt: 'Limpar biblioteca', es: 'Limpiar biblioteca', en: 'Clean library', ca: 'Netejar biblioteca' },
  { pt: 'Escadas', es: 'Escaleras', en: 'Stairs', ca: 'Escales' },
  { pt: 'Limpar escadas', es: 'Limpiar escaleras', en: 'Clean stairs', ca: 'Netejar escales' },
  { pt: 'Café da Paz', es: 'Café de la Paz', en: 'Peace Café', ca: 'Cafè de la Pau' },
  { pt: 'Técnica / Áudio', es: 'Técnica / Audio', en: 'Tech / Audio', ca: 'Tècnica / Àudio' },
  { pt: 'Técnica', es: 'Técnica', en: 'Tech', ca: 'Tècnica' },
  // Categories
  { pt: 'Cozinha', es: 'Cocina', en: 'Kitchen', ca: 'Cuina' },
  { pt: 'Limpeza', es: 'Limpieza', en: 'Cleaning', ca: 'Neteja' },
  { pt: 'Templo', es: 'Templo', en: 'Temple', ca: 'Temple' },
  { pt: 'Banheiros', es: 'Baños', en: 'Bathrooms', ca: 'Banys' },
  { pt: 'Quartos', es: 'Habitaciones', en: 'Rooms', ca: 'Habitacions' },
  { pt: 'Lavanderia', es: 'Lavandería', en: 'Laundry', ca: 'Bugaderia' },
  { pt: 'Refeitório', es: 'Comedor', en: 'Dining Room', ca: 'Menjador' },
  { pt: 'Jardim / Exteriores', es: 'Jardín / Exteriores', en: 'Garden / Outdoors', ca: 'Jardí / Exteriors' },
  { pt: 'Biblioteca', es: 'Biblioteca', en: 'Library', ca: 'Biblioteca' },
  { pt: 'Escritório', es: 'Oficina', en: 'Office', ca: 'Oficina' },
  { pt: 'Recepção', es: 'Recepción', en: 'Reception', ca: 'Recepció' },
  { pt: 'Geral', es: 'General', en: 'General', ca: 'General' },
  { pt: 'Café', es: 'Cafetería', en: 'Café', ca: 'Cafeteria' },
  { pt: 'Compras', es: 'Compras', en: 'Shopping', ca: 'Compres' },
  { pt: 'Manutenção', es: 'Mantenimiento', en: 'Maintenance', ca: 'Manteniment' },
];

const PHRASE_REPLACEMENTS: QuadEntry[] = [
  { pt: 'a fundo', es: 'a fondo', en: 'deep clean', ca: 'a fons' },
  { pt: 'lavar e secar', es: 'lavar y secar', en: 'wash and dry', ca: 'rentar i eixugar' },
  { pt: 'limpar e organizar', es: 'limpiar y organizar', en: 'clean and organize', ca: 'netejar i organitzar' },
  { pt: 'ajudante de', es: 'ayudante de', en: 'helper for', ca: 'ajudant de' },
  { pt: 'ajudante', es: 'ayudante', en: 'helper', ca: 'ajudant' },
  { pt: 'banheiros do', es: 'baños del', en: 'bathrooms of', ca: 'banys del' },
  { pt: 'banheiros', es: 'baños', en: 'bathrooms', ca: 'banys' },
  { pt: 'banheiro', es: 'baño', en: 'bathroom', ca: 'bany' },
  { pt: 'cozinha', es: 'cocina', en: 'kitchen', ca: 'cuina' },
  { pt: 'panelas', es: 'ollas', en: 'pots', ca: 'olles' },
  { pt: 'louça', es: 'platos', en: 'dishes', ca: 'plats' },
  { pt: 'refeitório', es: 'comedor', en: 'dining room', ca: 'menjador' },
  { pt: 'despensa', es: 'despensa', en: 'pantry', ca: 'rebost' },
  { pt: 'templo', es: 'templo', en: 'temple', ca: 'temple' },
  { pt: 'tapetes', es: 'esterillas', en: 'mats', ca: 'estoretes' },
  { pt: 'escadas', es: 'escaleras', en: 'stairs', ca: 'escales' },
  { pt: 'entrada', es: 'entrada', en: 'entrance', ca: 'entrada' },
  { pt: 'pátio exterior', es: 'patio exterior', en: 'outdoor patio', ca: 'pati exterior' },
  { pt: 'exteriores', es: 'exteriores', en: 'outdoors', ca: 'exteriors' },
  { pt: 'quartos', es: 'habitaciones', en: 'rooms', ca: 'habitacions' },
  { pt: 'quarto', es: 'habitación', en: 'room', ca: 'habitació' },
  { pt: 'lavanderia', es: 'lavandería', en: 'laundry room', ca: 'bugaderia' },
  { pt: 'roupas', es: 'ropa', en: 'laundry', ca: 'roba' },
  { pt: 'roupa', es: 'ropa', en: 'laundry', ca: 'roba' },
  { pt: 'panos', es: 'paños', en: 'cloths', ca: 'draps' },
  { pt: 'terraço', es: 'terraza', en: 'terrace', ca: 'terrassa' },
  { pt: 'corredor', es: 'pasillo', en: 'hallway', ca: 'passadís' },
  { pt: 'escritório', es: 'oficina', en: 'office', ca: 'oficina' },
  { pt: 'biblioteca', es: 'biblioteca', en: 'library', ca: 'biblioteca' },
  { pt: 'capela', es: 'capilla', en: 'shrine room', ca: 'capella' },
  { pt: 'recepção', es: 'recepción', en: 'reception', ca: 'recepció' },
  { pt: 'jardim', es: 'jardín', en: 'garden', ca: 'jardí' },
  { pt: 'plantas', es: 'plantas', en: 'plants', ca: 'plantes' },
  { pt: 'lixo', es: 'basura', en: 'trash', ca: 'escombraries' },
  { pt: 'almoço', es: 'almuerzo', en: 'lunch', ca: 'dinar' },
  { pt: 'jantar', es: 'cena', en: 'dinner', ca: 'sopar' },
  { pt: 'café da manhã', es: 'desayuno', en: 'breakfast', ca: 'esmorzar' },
  { pt: 'limpeza', es: 'limpieza', en: 'cleaning', ca: 'neteja' },
  { pt: 'limpar', es: 'limpiar', en: 'clean', ca: 'netejar' },
  { pt: 'lavar', es: 'lavar', en: 'wash', ca: 'rentar' },
  { pt: 'secar', es: 'secar', en: 'dry', ca: 'eixugar' },
  { pt: 'organizar', es: 'organizar', en: 'organize', ca: 'organitzar' },
  { pt: 'montar', es: 'montar', en: 'set up', ca: 'muntar' },
  { pt: 'recolher', es: 'recoger', en: 'collect', ca: 'recollir' },
  { pt: 'guardar', es: 'guardar', en: 'put away', ca: 'desar' },
  { pt: 'estender', es: 'tender', en: 'hang', ca: 'estendre' },
  { pt: 'varrer', es: 'barrer', en: 'sweep', ca: 'escombrar' },
  { pt: 'regar', es: 'regar', en: 'water', ca: 'regar' },
  { pt: 'ajudar', es: 'ayudar', en: 'help', ca: 'ajudar' },
  { pt: 'preparar', es: 'preparar', en: 'prepare', ca: 'preparar' },
  { pt: 'fazer', es: 'hacer', en: 'make', ca: 'fer' },
  { pt: 'abrir', es: 'abrir', en: 'open', ca: 'obrir' },
  { pt: 'fechar', es: 'cerrar', en: 'close', ca: 'tancar' },
  { pt: 'revisar', es: 'revisar', en: 'check', ca: 'revisar' },
  { pt: 'aspirar', es: 'aspirar', en: 'vacuum', ca: 'aspirar' },
  { pt: 'geral', es: 'general', en: 'general', ca: 'general' },
];

const EXACT_TASK_MAP = (() => {
  const map = new Map<string, QuadEntry>();
  for (const entry of EXACT_TASK_ENTRIES) {
    for (const c of ALL_LANGS) {
      const k = normalizeTitleForMatch(entry[c]);
      if (k && !map.has(k)) {
        map.set(k, entry);
      }
    }
  }
  return map;
})();

const PHRASE_RULES_BY_TARGET = (() => {
  const result = {} as Record<LangCode, Array<{ srcNorm: string; target: string }>>;
  for (const targetLang of ALL_LANGS) {
    const list: Array<{ srcNorm: string; target: string }> = [];
    const seen = new Set<string>();
    for (const entry of PHRASE_REPLACEMENTS) {
      for (const srcLang of ALL_LANGS) {
        const srcNorm = normalizeTitleForMatch(entry[srcLang]);
        const target = entry[targetLang];
        if (!srcNorm || srcNorm === normalizeTitleForMatch(target)) continue;
        if (!seen.has(srcNorm)) {
          seen.add(srcNorm);
          list.push({ srcNorm, target });
        }
      }
    }
    list.sort((a, b) => b.srcNorm.length - a.srcNorm.length);
    result[targetLang] = list;
  }
  return result;
})();

function capitalizeFirst(str: string): string {
  const trimmed = str.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function translateTaskTextFallback(
  text: string,
  lang: LangCode,
  _kind: 'titulo' | 'categoria' | 'descricao' = 'titulo'
): string {
  const raw = String(text || '').trim();
  if (!raw) return '';

  const { prefix, body } = splitSchedulePrefix(raw);
  const bodyNorm = normalizeTitleForMatch(body);
  const exact = EXACT_TASK_MAP.get(bodyNorm);
  if (exact) {
    return prefix ? `${prefix}${exact[lang]}` : exact[lang];
  }

  let translated = body;
  const rules = PHRASE_RULES_BY_TARGET[lang];
  const tokens: Array<{ placeholder: string; value: string }> = [];

  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];
    const escaped = rule.srcNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const accentAware = escaped
      .replace(/a/g, '[aàáâãä]')
      .replace(/e/g, '[eèéêë]')
      .replace(/i/g, '[iìíîï]')
      .replace(/o/g, '[oòóôõö]')
      .replace(/u/g, '[uùúûü]')
      .replace(/c/g, '[cç]')
      .replace(/n/g, '[nñ]');
    const rx = new RegExp(`(?<![\\p{L}\\p{N}])${accentAware}(?![\\p{L}\\p{N}])`, 'giu');
    if (rx.test(translated)) {
      const placeholder = `@@T${tokens.length}@@`;
      translated = translated.replace(rx, placeholder);
      tokens.push({ placeholder, value: rule.target });
    }
  }

  if (tokens.length > 0) {
    for (const tk of tokens) {
      translated = translated.replace(new RegExp(tk.placeholder, 'g'), tk.value);
    }
    // Fix minor connectors when translating to EN/ES/CA
    if (lang === 'en') {
      translated = translated
        .replace(/\be\b/gi, 'and')
        .replace(/\bem\b/gi, 'at')
        .replace(/\bdo\b|\bda\b|\bde\b/gi, 'of');
    } else if (lang === 'es') {
      translated = translated.replace(/\be\b/gi, 'y').replace(/\bem\b/gi, 'en');
    } else if (lang === 'ca') {
      translated = translated
        .replace(/\be\b|\by\b/gi, 'i')
        .replace(/\bem\b|\ben\b/gi, 'a');
    } else if (lang === 'pt') {
      translated = translated.replace(/\band\b|\by\b/gi, 'e');
    }
    translated = capitalizeFirst(translated.replace(/\s+/g, ' ').trim());
    return prefix ? `${prefix}${translated}` : translated;
  }

  return raw;
}

export function resolveLocalizedDayLabel(
  plan: Pick<LocalizablePlanLike, 'dayLabel' | 'dayLabelTranslations'> & { date?: string },
  lang: LangCode = 'pt',
  fallbackDay?: string
): string {
  const rawFallback = String(fallbackDay || plan.dayLabel || plan.date || '').trim();
  const translated = plan.dayLabelTranslations?.[lang]?.trim();
  if (translated) {
    const normTranslated = normalizeTitleForMatch(translated);
    const fallbackResult = translateDayLabelFallback(translated, lang);
    const otherSame = ALL_LANGS.some(
      (c) => c !== lang && normalizeTitleForMatch(plan.dayLabelTranslations?.[c]) === normTranslated
    );
    if (otherSame && normalizeTitleForMatch(fallbackResult) !== normTranslated) {
      return fallbackResult;
    }
    return translated;
  }
  return translateDayLabelFallback(rawFallback, lang);
}

export function resolveLocalizedStep<T extends LocalizableStepLike>(
  step: T,
  lang: LangCode = 'pt'
): { titulo: string; categoria: string; descricao: string } {
  const copy = step.translations?.[lang];
  const rawTitle = String(step.titulo || '').trim();
  const rawCat = String(step.categoria || '').trim();
  const rawDesc = String(step.descricao || '').trim();

  let titulo = String(copy?.titulo || rawTitle).trim();
  let categoria = String(copy?.categoria || rawCat).trim();
  let descricao = String(copy?.descricao ?? rawDesc).trim();

  const normTitle = normalizeTitleForMatch(titulo);
  const titleFromFallback = translateTaskTextFallback(titulo, lang, 'titulo');
  const missingTitleCopy = !copy?.titulo?.trim();
  const identicalToOtherLangTitle =
    Boolean(step.translations) &&
    ALL_LANGS.some(
      (c) =>
        c !== lang &&
        normalizeTitleForMatch(step.translations?.[c]?.titulo) === normTitle
    );

  if (
    (missingTitleCopy || identicalToOtherLangTitle) &&
    normalizeTitleForMatch(titleFromFallback) !== normTitle
  ) {
    titulo = titleFromFallback;
  }

  const normCat = normalizeTitleForMatch(categoria);
  const catFromFallback = translateTaskTextFallback(categoria, lang, 'categoria');
  const missingCatCopy = !copy?.categoria?.trim();
  const identicalToOtherLangCat =
    Boolean(step.translations) &&
    ALL_LANGS.some(
      (c) =>
        c !== lang &&
        normalizeTitleForMatch(step.translations?.[c]?.categoria) === normCat
    );
  if (
    (missingCatCopy || identicalToOtherLangCat) &&
    normalizeTitleForMatch(catFromFallback) !== normCat
  ) {
    categoria = catFromFallback;
  }

  if (!copy?.descricao?.trim() && rawDesc) {
    const descFromFallback = translateTaskTextFallback(rawDesc, lang, 'descricao');
    if (normalizeTitleForMatch(descFromFallback) !== normalizeTitleForMatch(rawDesc)) {
      descricao = descFromFallback;
    }
  }

  return { titulo, categoria, descricao };
}

export function localizeExportablePlan(
  plan: LocalizablePlanLike,
  lang: LangCode = 'pt',
  customDay?: string
): ExportablePlan {
  const resolvedDay = resolveLocalizedDayLabel(plan, lang, customDay);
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

export function planNeedsAiTranslation(plan: LocalizablePlanLike): boolean {
  const steps = plan.steps || plan.tasks || [];
  if (!plan.dayLabelTranslations) {
    if (plan.dayLabel && plan.dayLabel.trim()) return true;
  } else {
    for (const c of ALL_LANGS) {
      if (!plan.dayLabelTranslations[c]?.trim()) return true;
    }
  }

  for (const st of steps) {
    if (!st.translations) return true;
    const distinctTitleLangs = new Set<string>();
    for (const c of ALL_LANGS) {
      const entry = st.translations[c];
      if (!entry || !entry.titulo?.trim()) return true;
      distinctTitleLangs.add(normalizeTitleForMatch(entry.titulo));
    }
    const rawBody = splitSchedulePrefix(st.titulo).body;
    const wordCount = rawBody.split(/\s+/).filter(Boolean).length;
    if (wordCount >= 2 && distinctTitleLangs.size === 1) {
      // Check if client fallback couldn't already localize it
      const esAttempt = normalizeTitleForMatch(translateTaskTextFallback(st.titulo, 'es'));
      const enAttempt = normalizeTitleForMatch(translateTaskTextFallback(st.titulo, 'en'));
      if (esAttempt === normalizeTitleForMatch(st.titulo) && enAttempt === normalizeTitleForMatch(st.titulo)) {
        return true;
      }
    }
  }
  return false;
}

export function buildTaskTranslationLookup(
  plannings: Array<{ steps?: AiPlanningStep[] }>
): Map<string, LocalizableStepLike> {
  const map = new Map<string, LocalizableStepLike>();
  for (const plan of plannings) {
    for (const st of plan.steps || []) {
      if (st.taskId != null && String(st.taskId).trim() !== '') {
        map.set(`id:${String(st.taskId)}`, st);
      }
      const candidates = getStepCandidateTitleNorms(st);
      candidates.forEach((norm) => {
        if (norm && !map.has(`title:${norm}`)) {
          map.set(`title:${norm}`, st);
        }
      });
    }
  }
  return map;
}

export function resolveLocalizedDirectTask(
  tk: Task,
  lookup: Map<string, LocalizableStepLike>,
  lang: LangCode
): { titulo: string; categoria: string; descricao: string } {
  const byId = lookup.get(`id:${String(tk.id)}`);
  const fullNorm = normalizeTitleForMatch(tk.titulo);
  const { prefix, body } = splitSchedulePrefix(tk.titulo || '');
  const bodyNorm = normalizeTitleForMatch(body);
  const matchedStep = byId || lookup.get(`title:${fullNorm}`) || (bodyNorm ? lookup.get(`title:${bodyNorm}`) : undefined);

  if (matchedStep) {
    const loc = resolveLocalizedStep(matchedStep, lang);
    const hasPrefixAlready = splitSchedulePrefix(loc.titulo).prefix.length > 0;
    return {
      titulo: !hasPrefixAlready && prefix ? `${prefix}${loc.titulo}` : loc.titulo,
      categoria: loc.categoria || translateTaskTextFallback(tk.categoria || '', lang, 'categoria'),
      descricao: loc.descricao || translateTaskTextFallback(tk.descricao || '', lang, 'descricao'),
    };
  }

  return {
    titulo: translateTaskTextFallback(tk.titulo || '', lang, 'titulo'),
    categoria: translateTaskTextFallback(tk.categoria || '', lang, 'categoria'),
    descricao: translateTaskTextFallback(tk.descricao || '', lang, 'descricao'),
  };
}
