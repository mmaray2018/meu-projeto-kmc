import type { LangCode } from '../types';

export function formatWhatsAppPhone(phone?: string | null): string {
  return String(phone || '').replace(/[^0-9]/g, '');
}

export function buildWhatsAppUrl(phone?: string | null, message?: string): string {
  const digits = formatWhatsAppPhone(phone);
  if (!digits) return '';
  if (!message || !message.trim()) {
    return `https://wa.me/${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message.trim())}`;
}

export function buildWhatsAppShareUrl(phone?: string | null, message?: string): string {
  const digits = formatWhatsAppPhone(phone);
  const textParam = message && message.trim() ? `?text=${encodeURIComponent(message.trim())}` : '';
  if (digits) {
    return `https://wa.me/${digits}${textParam}`;
  }
  return `https://wa.me/${textParam}`;
}

export function buildVolunteerLinkShareUrl(
  volUrl: string,
  messagePrefix: string,
  phone?: string | null
): string {
  const fullMessage = `${messagePrefix.trim()}\n${volUrl}`;
  return buildWhatsAppShareUrl(phone, fullMessage);
}

export interface AiPlanWhatsAppMessageParams {
  volunteerName?: string;
  dayLabel?: string;
  tasks?: Array<{ horario?: string; titulo: string }>;
  imageUrl?: string | null;
  volunteerAppUrl?: string;
  lang?: LangCode;
}

export function buildAiPlanWhatsAppMessage({
  volunteerName,
  dayLabel,
  tasks = [],
  imageUrl,
  volunteerAppUrl,
  lang = 'pt',
}: AiPlanWhatsAppMessageParams): string {
  const name = String(volunteerName || '').trim();
  const norm = name.toLowerCase();
  const isGroup = !name || norm === 'todos' || norm === 'everyone' || norm === 'tothom';

  const copy = {
    pt: {
      greeting: isGroup ? 'Olá equipe!' : `Olá, ${name}!`,
      scheduleTitle: dayLabel
        ? `📋 *Escala — ${dayLabel}*`
        : '📋 *Escala de Atividades — KMC Barcelona*',
      appLinkLabel: '📱 App do Voluntário:',
      imageLabel: '🖼️ *Figura da escala:*',
    },
    es: {
      greeting: isGroup ? '¡Hola equipo!' : `¡Hola, ${name}!`,
      scheduleTitle: dayLabel
        ? `📋 *Planificación — ${dayLabel}*`
        : '📋 *Planificación de Tareas — KMC Barcelona*',
      appLinkLabel: '📱 App del Voluntario:',
      imageLabel: '🖼️ *Imagen de la planificación:*',
    },
    en: {
      greeting: isGroup ? 'Hello team!' : `Hello, ${name}!`,
      scheduleTitle: dayLabel
        ? `📋 *Schedule — ${dayLabel}*`
        : '📋 *Task Schedule — KMC Barcelona*',
      appLinkLabel: '📱 Volunteer App:',
      imageLabel: '🖼️ *Schedule image:*',
    },
    ca: {
      greeting: isGroup ? 'Hola equip!' : `Hola, ${name}!`,
      scheduleTitle: dayLabel
        ? `📋 *Planificació — ${dayLabel}*`
        : '📋 *Planificació de Tasques — KMC Barcelona*',
      appLinkLabel: '📱 App del Voluntari:',
      imageLabel: '🖼️ *Imatge de la planificació:*',
    },
  }[lang];

  const lines: string[] = [copy.greeting, copy.scheduleTitle];

  const cleanTasks = tasks.filter((t) => String(t.titulo || '').trim() !== '');
  if (cleanTasks.length > 0) {
    lines.push(
      cleanTasks
        .map((t) => {
          const h = String(t.horario || '').trim();
          return h ? `• *${h}* — ${t.titulo.trim()}` : `• ${t.titulo.trim()}`;
        })
        .join('\n')
    );
  }

  const cleanAppUrl = String(volunteerAppUrl || '').trim();
  if (cleanAppUrl && /^https?:\/\//i.test(cleanAppUrl)) {
    lines.push(`${copy.appLinkLabel}\n${cleanAppUrl}`);
  }

  const cleanImageUrl = String(imageUrl || '').trim();
  if (cleanImageUrl && /^https?:\/\//i.test(cleanImageUrl)) {
    // Own line with no trailing punctuation so WhatsApp parses the image URL and previews it cleanly
    lines.push(`${copy.imageLabel}\n${cleanImageUrl}`);
  }

  return lines.join('\n\n');
}
