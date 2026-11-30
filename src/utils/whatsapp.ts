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

