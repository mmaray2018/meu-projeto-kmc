import type { Horario, Message, Task, Volunteer } from '../types';

export function normalizeText(value?: string | null): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function getVolunteerNormName(volunteer: Volunteer | null, volId: string): string {
  if (volunteer) {
    return normalizeText(volunteer.nome || volunteer.name);
  }
  if (volId.startsWith('nome:')) {
    return normalizeText(volId.slice(5));
  }
  return '';
}

function getResolvedVolId(volunteer: Volunteer | null, volId: string): string {
  if (volunteer && volunteer.id != null && !String(volunteer.id).startsWith('nome:')) {
    return String(volunteer.id);
  }
  if (volId && !volId.startsWith('nome:')) {
    return String(volId);
  }
  return '';
}

export function taskBelongsToVolunteer(
  task: Task,
  volunteer: Volunteer | null,
  volId: string
): boolean {
  const resp = normalizeText(task.responsavel);
  if (!resp || resp === 'todos') return true;
  const volName = getVolunteerNormName(volunteer, volId);
  return Boolean(volName) && resp === volName;
}

export function horarioBelongsToVolunteer(
  horario: Horario,
  volunteer: Volunteer | null,
  volId: string
): boolean {
  const resolvedId = getResolvedVolId(volunteer, volId);
  if (horario.volunteer_id != null && String(horario.volunteer_id).trim() !== '') {
    return Boolean(resolvedId) && String(horario.volunteer_id) === resolvedId;
  }
  const resp = normalizeText(horario.responsavel);
  if (!resp || resp === 'todos') return true;
  const volName = getVolunteerNormName(volunteer, volId);
  return Boolean(volName) && resp === volName;
}

export function messageBelongsToVolunteer(
  message: Message,
  volunteer: Volunteer | null,
  volId: string
): boolean {
  const resolvedId = getResolvedVolId(volunteer, volId);
  const volName = getVolunteerNormName(volunteer, volId);

  if (message.type === 'vol_admin') {
    if (message.volunteer_id != null && String(message.volunteer_id).trim() !== '') {
      return Boolean(resolvedId) && String(message.volunteer_id) === resolvedId;
    }
    const rec = normalizeText(message.recipient_name);
    return Boolean(volName) && rec === volName;
  }

  if (message.volunteer_id != null && String(message.volunteer_id).trim() !== '') {
    return Boolean(resolvedId) && String(message.volunteer_id) === resolvedId;
  }

  if (message.is_group || message.type === 'group') {
    return true;
  }
  const rec = normalizeText(message.recipient_name);
  if (rec === 'todos' || rec.startsWith('todos -') || rec.includes('todos')) {
    return true;
  }
  if (!rec) return false;
  return Boolean(volName) && rec === volName;
}

export function isIndividualAdminMessage(message: Message): boolean {
  if (message.type === 'vol_admin') return false;
  if (message.is_group || message.type === 'group') return false;
  const rec = normalizeText(message.recipient_name);
  if (rec === 'todos' || rec.startsWith('todos -') || rec.includes('todos')) {
    return false;
  }
  return (
    (message.volunteer_id != null && String(message.volunteer_id).trim() !== '') ||
    Boolean(rec)
  );
}

export function planningBelongsToVolunteer(
  planVolunteer: string,
  volunteer: Volunteer | null,
  volId: string
): boolean {
  const p = normalizeText(planVolunteer);
  if (!p) return false;
  if (p === 'todos') return true;
  const volName = getVolunteerNormName(volunteer, volId);
  return Boolean(volName) && p === volName;
}
