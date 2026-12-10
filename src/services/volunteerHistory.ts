import type {
  Task,
  Volunteer,
  VolunteerHistoryRecord,
  VolunteerHistoryStatus,
} from '../types';
import { getConfigKey, isPendenteVol, postSeguro, upsertConfigKey } from './supabase';
import { normalizeText, taskBelongsToVolunteer } from '../utils/volunteerScope';

export const VOL_HISTORY_KEY = 'voluntarios_historico_admin';

function extractNoteToken(notas?: string | null, keys: string[] = []): string | null {
  if (!notas || keys.length === 0) return null;
  for (const part of String(notas).split('|')) {
    const trimmed = part.trim();
    for (const key of keys) {
      const prefix = `${key}:`;
      if (trimmed.toLowerCase().startsWith(prefix.toLowerCase())) {
        const val = trimmed.slice(prefix.length).trim();
        if (val) return val;
      }
    }
  }
  return null;
}

export function extractVolunteerPhotos(notas?: string | null): {
  fotoPerfil: string | null;
  fotoDocumento: string | null;
} {
  const fotoPerfil = extractNoteToken(notas, ['foto_perfil', 'foto']);
  const fotoDocumento = extractNoteToken(notas, ['foto_documento', 'documento']);
  return { fotoPerfil, fotoDocumento };
}

export function cleanVolunteerReadableNotes(notas?: string | null): string {
  if (!notas) return '';
  return String(notas)
    .split('|')
    .map((p) => p.trim())
    .filter((p) => {
      if (!p) return false;
      const lower = p.toLowerCase();
      return (
        p !== 'PENDENTE_APROVACAO' &&
        p !== 'APROVADO' &&
        !lower.startsWith('foto_perfil:') &&
        !lower.startsWith('foto:') &&
        !lower.startsWith('foto_documento:') &&
        !lower.startsWith('documento:') &&
        !lower.startsWith('aprovado:') &&
        !lower.startsWith('ativo:') &&
        !lower.startsWith('status_aprovacao:') &&
        !lower.startsWith('data_entrada:') &&
        !lower.startsWith('data_saida:') &&
        !lower.startsWith('email:') &&
        !lower.startsWith('telefone:') &&
        !lower.startsWith('whatsapp:') &&
        !lower.startsWith('funcao:') &&
        !lower.startsWith('google_auth:') &&
        !lower.startsWith('cadastro_em:')
      );
    })
    .join(' · ');
}

export interface VolunteerFullMetadata {
  nome: string;
  funcao: string;
  telefone: string;
  email: string;
  dataEntrada: string;
  dataSaida: string;
  fotoPerfil: string | null;
  fotoDocumento: string | null;
  googleVerified: boolean;
  origem: 'auto_cadastro' | 'admin';
  registeredAt: string | null;
  cleanNotes: string;
}

export function extractVolunteerMetadata(
  v: Partial<Volunteer>,
  historyRec?: VolunteerHistoryRecord | null
): VolunteerFullMetadata {
  const photos = extractVolunteerPhotos(v.notas);
  const nome = String(v.nome || v.name || historyRec?.nome || '—').trim() || '—';
  const funcao =
    String(v.funcao || extractNoteToken(v.notas, ['funcao']) || historyRec?.funcao || 'Voluntário').trim() ||
    'Voluntário';
  const telefone =
    String(
      v.telefone ||
        v.whatsapp ||
        extractNoteToken(v.notas, ['telefone', 'whatsapp']) ||
        historyRec?.telefone ||
        historyRec?.whatsapp ||
        ''
    ).trim();
  const email =
    String(v.email || extractNoteToken(v.notas, ['email']) || historyRec?.email || '').trim();
  const dataEntrada =
    String(
      v.data_entrada || extractNoteToken(v.notas, ['data_entrada']) || historyRec?.dataEntrada || ''
    ).trim();
  const dataSaida =
    String(
      v.data_saida || extractNoteToken(v.notas, ['data_saida']) || historyRec?.dataSaida || ''
    ).trim();
  const fotoPerfil = photos.fotoPerfil || historyRec?.fotoPerfil || null;
  const fotoDocumento = photos.fotoDocumento || historyRec?.fotoDocumento || null;
  const googleVerified =
    String(v.notas || '').includes('google_auth:1') ||
    String(historyRec?.notas || '').includes('google_auth:1');
  const origem: 'auto_cadastro' | 'admin' =
    historyRec?.origem ||
    (String(v.notas || '').includes('PENDENTE_APROVACAO') ||
    String(v.notas || '').includes('APROVADO') ||
    v.status_aprovacao === 'pendente'
      ? 'auto_cadastro'
      : 'admin');
  const registeredAt =
    extractNoteToken(v.notas, ['cadastro_em']) ||
    v.created_at ||
    historyRec?.registeredAt ||
    null;
  const cleanNotes = cleanVolunteerReadableNotes(v.notas || historyRec?.notas);

  return {
    nome,
    funcao,
    telefone,
    email,
    dataEntrada,
    dataSaida,
    fotoPerfil,
    fotoDocumento,
    googleVerified,
    origem,
    registeredAt,
    cleanNotes,
  };
}

export function parseVolunteerHistory(raw?: string | null): VolunteerHistoryRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is VolunteerHistoryRecord => Boolean(item && typeof item.nome === 'string'))
      .sort((a, b) => {
        const tA = new Date(a.updatedAt || a.registeredAt || 0).getTime();
        const tB = new Date(b.updatedAt || b.registeredAt || 0).getTime();
        return tB - tA;
      });
  } catch {
    return [];
  }
}

function phoneDigits(val?: string | null): string {
  return String(val || '').replace(/\D+/g, '');
}

function findHistoryMatchIndex(
  list: VolunteerHistoryRecord[],
  candidate: {
    id?: string | number | null;
    nome?: string | null;
    telefone?: string | null;
    whatsapp?: string | null;
    email?: string | null;
  }
): number {
  if (candidate.id != null && String(candidate.id).trim() !== '' && !String(candidate.id).startsWith('nome:')) {
    const byId = list.findIndex(
      (r) => r.volunteerId != null && String(r.volunteerId) === String(candidate.id)
    );
    if (byId >= 0) return byId;
  }

  const candName = normalizeText(candidate.nome);
  if (!candName) return -1;
  const candPhone = phoneDigits(candidate.telefone || candidate.whatsapp);
  const candEmail = normalizeText(candidate.email);

  return list.findIndex((r) => {
    if (normalizeText(r.nome) !== candName) return false;
    if (r.status === 'concluido' || r.status === 'removido') return false;
    const rPhone = phoneDigits(r.telefone || r.whatsapp);
    const rEmail = normalizeText(r.email);
    if (candPhone && rPhone) return candPhone === rPhone;
    if (candEmail && rEmail) return candEmail === rEmail;
    return !candPhone && !candEmail;
  });
}

function computeTasksSummary(volunteer: Volunteer, tasks: Task[]) {
  const mine = tasks.filter((tk) => taskBelongsToVolunteer(tk, volunteer, String(volunteer.id)));
  const doneCount = mine.filter((tk) => tk.status === 'concluida' || tk.concluida === true).length;
  const snapshot = mine.slice(0, 20).map((tk) => {
    const done = tk.status === 'concluida' || tk.concluida === true;
    return `${done ? '✓' : '○'} ${tk.titulo}`;
  });
  return {
    tasksCompletedCount: doneCount,
    tasksTotalCount: mine.length,
    tasksSnapshot: snapshot,
  };
}

async function readRemoteHistory(): Promise<VolunteerHistoryRecord[]> {
  const row = await getConfigKey(VOL_HISTORY_KEY).catch(() => null);
  return parseVolunteerHistory(row?.valor);
}

function compactHistoryPhoto(val?: string | null): string | null {
  if (!val) return null;
  if (val.startsWith('data:') && val.length > 28000) return null;
  if (val.startsWith('blob:')) return null;
  return val;
}

function sanitizeHistoryNotas(notas?: string | null): string | null {
  if (!notas) return null;
  const cleaned = String(notas)
    .split('|')
    .map((p) => p.trim())
    .filter((p) => {
      if (!p) return false;
      const lower = p.toLowerCase();
      const colonIdx = p.indexOf(':');
      if (colonIdx > 0) {
        const key = lower.slice(0, colonIdx);
        const val = p.slice(colonIdx + 1).trim();
        if (
          (key === 'foto_perfil' || key === 'foto' || key === 'foto_documento' || key === 'documento') &&
          (val.startsWith('blob:') || (val.startsWith('data:') && val.length > 28000))
        ) {
          return false;
        }
      }
      return p.length <= 29000;
    })
    .join(' | ');
  return cleaned || null;
}

async function persistRemoteHistory(records: VolunteerHistoryRecord[]): Promise<VolunteerHistoryRecord[]> {
  const trimmed = records.slice(0, 500).map((rec) => ({
    ...rec,
    fotoPerfil: compactHistoryPhoto(rec.fotoPerfil),
    fotoDocumento: compactHistoryPhoto(rec.fotoDocumento),
    notas: sanitizeHistoryNotas(rec.notas),
  }));
  await upsertConfigKey(VOL_HISTORY_KEY, JSON.stringify(trimmed));
  return trimmed;
}

export async function recordVolunteerHistory(
  volunteer: Partial<Volunteer> & { nome?: string; name?: string },
  opts?: {
    status?: VolunteerHistoryStatus;
    origem?: 'auto_cadastro' | 'admin';
    fotoPerfil?: string | null;
    fotoDocumento?: string | null;
    tasks?: Task[];
    reason?: string | null;
  }
): Promise<VolunteerHistoryRecord[]> {
  const nome = String(volunteer.nome || volunteer.name || '').trim();
  if (!nome) return readRemoteHistory();

  const existingList = await readRemoteHistory();
  const idx = findHistoryMatchIndex(existingList, {
    id: volunteer.id,
    nome,
    telefone: volunteer.telefone,
    whatsapp: volunteer.whatsapp,
    email: volunteer.email,
  });

  const nowIso = new Date().toISOString();
  const photosFromNotes = extractVolunteerPhotos(volunteer.notas);
  const statusResolved: VolunteerHistoryStatus =
    opts?.status || (isPendenteVol(volunteer as Volunteer) ? 'pendente' : 'ativo');

  const taskStats =
    opts?.tasks && volunteer.id != null
      ? computeTasksSummary(volunteer as Volunteer, opts.tasks)
      : undefined;

  const prev = idx >= 0 ? existingList[idx] : undefined;
  const nextRecord: VolunteerHistoryRecord = {
    historyId: prev?.historyId || `vh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    volunteerId: volunteer.id ?? prev?.volunteerId ?? null,
    nome,
    funcao: volunteer.funcao || prev?.funcao || 'Voluntário',
    telefone: volunteer.telefone ?? volunteer.whatsapp ?? prev?.telefone ?? null,
    whatsapp: volunteer.whatsapp ?? volunteer.telefone ?? prev?.whatsapp ?? null,
    email: volunteer.email ?? prev?.email ?? null,
    fotoPerfil: opts?.fotoPerfil || photosFromNotes.fotoPerfil || prev?.fotoPerfil || null,
    fotoDocumento: opts?.fotoDocumento || photosFromNotes.fotoDocumento || prev?.fotoDocumento || null,
    notas: volunteer.notas ?? prev?.notas ?? null,
    dataEntrada: volunteer.data_entrada ?? prev?.dataEntrada ?? null,
    dataSaida: volunteer.data_saida ?? prev?.dataSaida ?? null,
    status: statusResolved,
    origem: prev?.origem || opts?.origem || 'admin',
    registeredAt: prev?.registeredAt || nowIso,
    updatedAt: nowIso,
    archivedAt:
      statusResolved === 'concluido' || statusResolved === 'removido'
        ? prev?.archivedAt || nowIso
        : null,
    archivedReason:
      statusResolved === 'concluido' || statusResolved === 'removido'
        ? opts?.reason ?? prev?.archivedReason ?? null
        : null,
    tasksCompletedCount: taskStats?.tasksCompletedCount ?? prev?.tasksCompletedCount ?? 0,
    tasksTotalCount: taskStats?.tasksTotalCount ?? prev?.tasksTotalCount ?? 0,
    tasksSnapshot: taskStats?.tasksSnapshot ?? prev?.tasksSnapshot ?? [],
  };

  const nextList =
    idx >= 0
      ? existingList.map((item, i) => (i === idx ? nextRecord : item))
      : [nextRecord, ...existingList];

  return persistRemoteHistory(nextList);
}

export async function syncVolunteersToHistory(
  volunteers: Volunteer[],
  tasks: Task[],
  currentRaw?: string
): Promise<{ list: VolunteerHistoryRecord[]; changed: boolean }> {
  const existingList =
    currentRaw !== undefined ? parseVolunteerHistory(currentRaw) : await readRemoteHistory();
  if (volunteers.length === 0) {
    return { list: existingList, changed: false };
  }

  let changed = false;
  const working = [...existingList];
  const nowIso = new Date().toISOString();

  for (const v of volunteers) {
    const nome = String(v.nome || v.name || '').trim();
    if (!nome) continue;

    const idx = findHistoryMatchIndex(working, {
      id: v.id,
      nome,
      telefone: v.telefone,
      whatsapp: v.whatsapp,
      email: v.email,
    });

    const liveStatus: VolunteerHistoryStatus = isPendenteVol(v) ? 'pendente' : 'ativo';
    const photos = extractVolunteerPhotos(v.notas);
    const stats = computeTasksSummary(v, tasks);

    if (idx < 0) {
      changed = true;
      working.unshift({
        historyId: `vh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        volunteerId: v.id,
        nome,
        funcao: v.funcao || 'Voluntário',
        telefone: v.telefone ?? v.whatsapp ?? null,
        whatsapp: v.whatsapp ?? v.telefone ?? null,
        email: v.email ?? null,
        fotoPerfil: photos.fotoPerfil,
        fotoDocumento: photos.fotoDocumento,
        notas: v.notas ?? null,
        dataEntrada: v.data_entrada ?? null,
        dataSaida: v.data_saida ?? null,
        status: liveStatus,
        origem: String(v.notas || '').includes('PENDENTE_APROVACAO') || v.status_aprovacao === 'pendente'
          ? 'auto_cadastro'
          : 'admin',
        registeredAt: nowIso,
        updatedAt: nowIso,
        archivedAt: null,
        archivedReason: null,
        tasksCompletedCount: stats.tasksCompletedCount,
        tasksTotalCount: stats.tasksTotalCount,
        tasksSnapshot: stats.tasksSnapshot,
      });
    } else {
      const prev = working[idx];
      const nextFotoPerfil = photos.fotoPerfil || prev.fotoPerfil || null;
      const nextFotoDoc = photos.fotoDocumento || prev.fotoDocumento || null;
      const snapshotEqual =
        JSON.stringify(prev.tasksSnapshot || []) === JSON.stringify(stats.tasksSnapshot);
      const isDifferent =
        String(prev.volunteerId ?? '') !== String(v.id ?? '') ||
        prev.nome !== nome ||
        (prev.funcao || '') !== (v.funcao || '') ||
        (prev.telefone || '') !== (v.telefone ?? v.whatsapp ?? '') ||
        (prev.email || '') !== (v.email || '') ||
        (prev.dataEntrada || '') !== (v.data_entrada || '') ||
        (prev.dataSaida || '') !== (v.data_saida || '') ||
        (prev.fotoPerfil || '') !== (nextFotoPerfil || '') ||
        (prev.fotoDocumento || '') !== (nextFotoDoc || '') ||
        prev.status !== liveStatus ||
        (prev.tasksCompletedCount ?? 0) !== stats.tasksCompletedCount ||
        (prev.tasksTotalCount ?? 0) !== stats.tasksTotalCount ||
        !snapshotEqual;

      if (isDifferent) {
        changed = true;
        working[idx] = {
          ...prev,
          volunteerId: v.id,
          nome,
          funcao: v.funcao || prev.funcao || 'Voluntário',
          telefone: v.telefone ?? v.whatsapp ?? prev.telefone ?? null,
          whatsapp: v.whatsapp ?? v.telefone ?? prev.whatsapp ?? null,
          email: v.email ?? prev.email ?? null,
          fotoPerfil: nextFotoPerfil,
          fotoDocumento: nextFotoDoc,
          notas: v.notas ?? prev.notas ?? null,
          dataEntrada: v.data_entrada ?? prev.dataEntrada ?? null,
          dataSaida: v.data_saida ?? prev.dataSaida ?? null,
          status: liveStatus,
          updatedAt: nowIso,
          archivedAt: null,
          archivedReason: null,
          tasksCompletedCount: stats.tasksCompletedCount,
          tasksTotalCount: stats.tasksTotalCount,
          tasksSnapshot: stats.tasksSnapshot,
        };
      }
    }
  }

  if (!changed) {
    return { list: working, changed: false };
  }

  const saved = await persistRemoteHistory(working);
  return { list: saved, changed: true };
}

export async function archiveVolunteerInHistory(
  volunteer: Volunteer,
  tasks: Task[],
  status: 'concluido' | 'removido',
  reason?: string
): Promise<VolunteerHistoryRecord[]> {
  return recordVolunteerHistory(volunteer, {
    status,
    tasks,
    reason: reason || null,
  });
}

export async function reactivateVolunteerFromHistory(
  record: VolunteerHistoryRecord
): Promise<VolunteerHistoryRecord[]> {
  const noteParts: string[] = [];
  const cleanText = cleanVolunteerReadableNotes(record.notas);
  if (cleanText) noteParts.push(cleanText);
  if (record.fotoPerfil) noteParts.push(`foto_perfil:${record.fotoPerfil}`);
  if (record.fotoDocumento) noteParts.push(`foto_documento:${record.fotoDocumento}`);

  const today = new Date().toISOString().slice(0, 10);
  const created = await postSeguro<Volunteer>('voluntarios', {
    nome: record.nome,
    funcao: record.funcao || 'Voluntário',
    telefone: record.telefone || record.whatsapp || null,
    whatsapp: record.whatsapp || record.telefone || null,
    email: record.email || null,
    data_entrada: record.dataEntrada || today,
    data_saida: record.dataSaida || null,
    notas: noteParts.join(' | ') || null,
    ativo: true,
    aprovado: true,
    status_aprovacao: 'aprovado',
  });

  const newVol = Array.isArray(created) && created[0] ? created[0] : null;
  const existingList = await readRemoteHistory();
  const nowIso = new Date().toISOString();
  const nextList = existingList.map((item) =>
    item.historyId === record.historyId
      ? {
          ...item,
          volunteerId: newVol?.id ?? item.volunteerId,
          status: 'ativo' as const,
          archivedAt: null,
          archivedReason: null,
          updatedAt: nowIso,
        }
      : item
  );
  return persistRemoteHistory(nextList);
}
