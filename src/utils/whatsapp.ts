import type { LangCode } from '../types';

export type WhatsAppOpenMode = 'web' | 'app';

const WA_CONTACTED_STORAGE_KEY = 'kmc_wa_contacted_phones_v1';
const WA_OPEN_MODE_STORAGE_KEY = 'kmc_wa_open_mode_v1';
export const WA_WINDOW_NAME = 'kmc_whatsapp_chat';

export function formatWhatsAppPhone(phone?: string | null): string {
  return String(phone || '').replace(/[^0-9]/g, '');
}

function getPhoneMemoryKey(phone?: string | null): string {
  const digits = formatWhatsAppPhone(phone);
  if (!digits) return '';
  return digits.length > 9 ? digits.slice(-9) : digits;
}

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || ''
  );
}

export function getWhatsAppOpenMode(): WhatsAppOpenMode {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(WA_OPEN_MODE_STORAGE_KEY);
      if (saved === 'web' || saved === 'app') return saved;
    } catch {
      // Ignore storage access errors
    }
  }
  return isMobileBrowser() ? 'app' : 'web';
}

export function setWhatsAppOpenMode(mode: WhatsAppOpenMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WA_OPEN_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
}

function readContactedSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(WA_CONTACTED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.map((item) => String(item || '').trim()).filter(Boolean));
    }
  } catch {
    // Ignore parse errors
  }
  return new Set();
}

export function hasContactedWhatsApp(phone?: string | null): boolean {
  const key = getPhoneMemoryKey(phone);
  if (!key) return false;
  return readContactedSet().has(key);
}

export function markWhatsAppContacted(phone?: string | null): void {
  const key = getPhoneMemoryKey(phone);
  if (!key || typeof window === 'undefined') return;
  try {
    const set = readContactedSet();
    set.add(key);
    window.localStorage.setItem(
      WA_CONTACTED_STORAGE_KEY,
      JSON.stringify(Array.from(set).slice(-300))
    );
  } catch {
    // Ignore storage write errors
  }
}

export function getWhatsAppLinkTarget(url: string): string | undefined {
  if (!url || url.startsWith('whatsapp://')) return undefined;
  return WA_WINDOW_NAME;
}

export function openWhatsAppDirect(url: string): void {
  if (!url || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  const target = getWhatsAppLinkTarget(url);
  if (target) {
    link.target = target;
    link.rel = 'noopener noreferrer';
  }
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function buildWhatsAppUrl(
  phone?: string | null,
  message?: string,
  modeOverride?: WhatsAppOpenMode
): string {
  const digits = formatWhatsAppPhone(phone);
  if (!digits) return '';
  const mode = modeOverride || getWhatsAppOpenMode();
  const textParam =
    message && message.trim() ? `&text=${encodeURIComponent(message.trim())}` : '';
  if (mode === 'app') {
    return `whatsapp://send?phone=${digits}${textParam}`;
  }
  return `https://web.whatsapp.com/send?phone=${digits}${textParam}`;
}

export function buildWhatsAppShareUrl(
  phone?: string | null,
  message?: string,
  modeOverride?: WhatsAppOpenMode
): string {
  const digits = formatWhatsAppPhone(phone);
  const mode = modeOverride || getWhatsAppOpenMode();
  if (digits) {
    return buildWhatsAppUrl(digits, message, mode);
  }
  const textParam =
    message && message.trim() ? `?text=${encodeURIComponent(message.trim())}` : '';
  if (mode === 'app') {
    return `whatsapp://send${textParam}`;
  }
  return `https://web.whatsapp.com/send${textParam}`;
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
