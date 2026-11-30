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
