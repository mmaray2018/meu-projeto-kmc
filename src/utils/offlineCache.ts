import type {
  AiPlanningCardData,
  Conteudos,
  Horario,
  Message,
  Task,
  Volunteer,
} from '../types';
import { lsGet, lsRemove, lsSet } from './storage';
import {
  horarioBelongsToVolunteer,
  messageBelongsToVolunteer,
  normalizeText,
  planningBelongsToVolunteer,
  taskBelongsToVolunteer,
} from './volunteerScope';

const DB_NAME = 'kmc_barcelona_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'volunteer_cache';

const LS_PREFIX = 'kmc_offline_v1:';
const ENTRY_LIST_KEY = 'entry_volunteers';
const SNAPSHOT_PREFIX = 'snapshot:';
const QUEUE_PREFIX = 'task_queue:';

export interface VolunteerOfflineSnapshot {
  volId: string;
  volNome: string;
  volunteer: Volunteer;
  tasks: Task[];
  horarios: Horario[];
  messages: Message[];
  conteudos: Conteudos;
  cachedAt: string;
}

export interface VolunteerEntryOption {
  id: string | number;
  nome?: string;
  name?: string;
  funcao?: string;
  aprovado?: boolean;
  status_aprovacao?: string;
}

export interface PendingTaskToggle {
  taskId: string;
  done: boolean;
  queuedAt: string;
}

function getVolunteerCacheKey(volId: string, volNome?: string): string {
  const cleanId = String(volId || '').trim();
  if (cleanId && !cleanId.startsWith('nome:')) {
    return `id:${cleanId}`;
  }
  const norm = normalizeText(cleanId.startsWith('nome:') ? cleanId.slice(5) : volNome || '');
  return norm ? `nome:${norm}` : '';
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function readStoreValue<T>(key: string): Promise<T | null> {
  const fromIdb = await idbGet<T>(key);
  if (fromIdb !== null) return fromIdb;

  const raw = lsGet(`${LS_PREFIX}${key}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function writeStoreValue<T>(key: string, value: T): Promise<void> {
  await idbSet(key, value);
  try {
    lsSet(`${LS_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore localStorage quota exceeded when IndexedDB succeeded
  }
}

async function removeStoreValue(key: string): Promise<void> {
  await idbDelete(key);
  lsRemove(`${LS_PREFIX}${key}`);
}

function scopeConteudosForVolunteer(
  conteudos: Conteudos,
  volunteer: Volunteer,
  volId: string
): Conteudos {
  let scopedAiPlannings = '';
  if (conteudos.ai_plannings) {
    try {
      const parsed = JSON.parse(conteudos.ai_plannings) as AiPlanningCardData[];
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter((plan) =>
          planningBelongsToVolunteer(plan.volunteer, volunteer, volId)
        );
        scopedAiPlannings = JSON.stringify(filtered);
      }
    } catch {
      scopedAiPlannings = '';
    }
  }

  return {
    bienvenida: conteudos.bienvenida,
    recomendacoes: conteudos.recomendacoes,
    nota: conteudos.nota,
    horarios_subtitle: conteudos.horarios_subtitle,
    programa: conteudos.programa,
    programa_semanal: conteudos.programa_semanal,
    ...(scopedAiPlannings ? { ai_plannings: scopedAiPlannings } : {}),
  };
}

export async function saveVolunteerOfflineSnapshot(params: {
  volId: string;
  volNome: string;
  volunteer: Volunteer;
  tasks: Task[];
  horarios: Horario[];
  messages: Message[];
  conteudos: Conteudos;
}): Promise<string | null> {
  const key = getVolunteerCacheKey(params.volId, params.volNome);
  if (!key) return null;

  const cachedAt = new Date().toISOString();
  const scopedSnapshot: VolunteerOfflineSnapshot = {
    volId: params.volId,
    volNome: params.volNome || params.volunteer.nome || params.volunteer.name || '',
    volunteer: params.volunteer,
    tasks: params.tasks.filter((tk) =>
      taskBelongsToVolunteer(tk, params.volunteer, params.volId)
    ),
    horarios: params.horarios.filter((h) =>
      horarioBelongsToVolunteer(h, params.volunteer, params.volId)
    ),
    messages: params.messages
      .filter((m) => messageBelongsToVolunteer(m, params.volunteer, params.volId))
      .slice(0, 40),
    conteudos: scopeConteudosForVolunteer(
      params.conteudos,
      params.volunteer,
      params.volId
    ),
    cachedAt,
  };

  if (params.conteudos.programa_semanal) {
    lsSet('kmc_programa_semanal', params.conteudos.programa_semanal);
  }

  await writeStoreValue(`${SNAPSHOT_PREFIX}${key}`, scopedSnapshot);
  return cachedAt;
}

export async function loadVolunteerOfflineSnapshot(
  volId: string,
  volNome?: string
): Promise<VolunteerOfflineSnapshot | null> {
  const key = getVolunteerCacheKey(volId, volNome);
  if (!key) return null;
  const snap = await readStoreValue<VolunteerOfflineSnapshot>(`${SNAPSHOT_PREFIX}${key}`);
  if (!snap && volNome) {
    const byNameKey = getVolunteerCacheKey('', volNome);
    if (byNameKey && byNameKey !== key) {
      return readStoreValue<VolunteerOfflineSnapshot>(`${SNAPSHOT_PREFIX}${byNameKey}`);
    }
  }
  return snap;
}

export async function saveVolunteerEntryList(volunteers: VolunteerEntryOption[]): Promise<void> {
  const minimal: VolunteerEntryOption[] = volunteers.map((v) => ({
    id: v.id,
    nome: v.nome,
    name: v.name,
    funcao: v.funcao,
    aprovado: v.aprovado,
    status_aprovacao: v.status_aprovacao,
  }));
  await writeStoreValue(ENTRY_LIST_KEY, minimal);
}

export async function loadVolunteerEntryList(): Promise<Volunteer[]> {
  const list = await readStoreValue<VolunteerEntryOption[]>(ENTRY_LIST_KEY);
  return Array.isArray(list) ? (list as Volunteer[]) : [];
}

export async function loadPendingTaskQueue(
  volId: string,
  volNome?: string
): Promise<PendingTaskToggle[]> {
  const key = getVolunteerCacheKey(volId, volNome);
  if (!key) return [];
  const queue = await readStoreValue<PendingTaskToggle[]>(`${QUEUE_PREFIX}${key}`);
  return Array.isArray(queue) ? queue : [];
}

export async function queueOfflineTaskToggle(
  volId: string,
  volNome: string,
  taskId: string | number,
  done: boolean
): Promise<PendingTaskToggle[]> {
  const key = getVolunteerCacheKey(volId, volNome);
  if (!key) return [];
  const existing = await loadPendingTaskQueue(volId, volNome);
  const tid = String(taskId);
  const next = [
    ...existing.filter((item) => item.taskId !== tid),
    { taskId: tid, done, queuedAt: new Date().toISOString() },
  ];
  await writeStoreValue(`${QUEUE_PREFIX}${key}`, next);

  // Also keep the offline snapshot's task status up to date
  const snap = await loadVolunteerOfflineSnapshot(volId, volNome);
  if (snap) {
    const updatedTasks = snap.tasks.map((tk) =>
      String(tk.id) === tid
        ? { ...tk, status: done ? 'concluida' : 'pendente', concluida: done }
        : tk
    );
    await writeStoreValue(`${SNAPSHOT_PREFIX}${key}`, {
      ...snap,
      tasks: updatedTasks,
    });
  }

  return next;
}

export async function setPendingTaskQueue(
  volId: string,
  volNome: string,
  queue: PendingTaskToggle[]
): Promise<void> {
  const key = getVolunteerCacheKey(volId, volNome);
  if (!key) return;
  if (queue.length === 0) {
    await removeStoreValue(`${QUEUE_PREFIX}${key}`);
  } else {
    await writeStoreValue(`${QUEUE_PREFIX}${key}`, queue);
  }
}

export function applyPendingTogglesToTasks(
  tasks: Task[],
  queue: PendingTaskToggle[]
): Task[] {
  if (!queue.length) return tasks;
  const map = new Map(queue.map((q) => [q.taskId, q.done]));
  return tasks.map((tk) => {
    const queuedDone = map.get(String(tk.id));
    if (queuedDone === undefined) return tk;
    return {
      ...tk,
      status: queuedDone ? 'concluida' : 'pendente',
      concluida: queuedDone,
    };
  });
}
