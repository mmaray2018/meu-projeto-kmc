import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Download,
  Copy,
  Check,
  MessageCircle,
  X,
  UserPlus,
  UserCheck,
} from 'lucide-react';
import type { LangCode, Volunteer } from '../types';
import { KMC_LOGO_PATH } from '../constants/programa';
import { copyTextToClipboard } from '../utils/clipboard';
import { buildVolunteerLinkShareUrl, getWhatsAppLinkTarget } from '../utils/whatsapp';
import { isPendenteVol } from '../services/supabase';

interface VolunteerQrModalProps {
  open: boolean;
  onClose: () => void;
  lang: LangCode;
  volunteers?: Volunteer[];
  initialVolunteerId?: string;
}

const QR_TEXT: Record<
  LangCode,
  {
    modalTitle: string;
    modalSubtitle: string;
    modeGeneral: string;
    modeSpecific: string;
    selectVolLabel: string;
    selectVolPh: string;
    generalTitle: string;
    generalDesc: string;
    specificDesc: string;
    step1: string;
    step2: string;
    step3: string;
    downloadPng: string;
    downloading: string;
    copyLink: string;
    copied: string;
    sendWa: string;
    waGeneralPrefix: string;
    waSpecificPrefix: string;
    posterHeaderSub: string;
    posterGeneralHeadline: string;
    posterSpecificHeadline: string;
    posterFooterHint: string;
    closeLabel: string;
    pendingTag: string;
  }
> = {
  pt: {
    modalTitle: 'QR Code do Voluntário',
    modalSubtitle: 'Escaneie com a câmera do celular para ir direto à Área do Voluntário.',
    modeGeneral: 'Cadastro & Acesso Geral',
    modeSpecific: 'Voluntário Específico',
    selectVolLabel: 'Selecione o voluntário',
    selectVolPh: '-- Escolha um voluntário --',
    generalTitle: 'Cadastro e Acesso do Voluntário',
    generalDesc:
      'Leva direto para a Área do Voluntário com o formulário de cadastro aberto até a aprovação da ADM.',
    specificDesc:
      'Leva diretamente para o perfil individual deste voluntário (aguardando aprovação ou acesso total).',
    step1: '1. Escaneia o QR Code pelo celular',
    step2: '2. Faz o cadastro com dados e fotos',
    step3: '3. Liberação da ADM abre acesso total',
    downloadPng: 'Baixar Cartaz PNG',
    downloading: 'Gerando...',
    copyLink: 'Copiar Link',
    copied: 'Copiado',
    sendWa: 'WhatsApp',
    waGeneralPrefix:
      'Olá! Escaneie o QR Code ou acesse este link para fazer seu cadastro e entrar na Área do Voluntário do KMC Barcelona:',
    waSpecificPrefix:
      'Olá! Acesse diretamente a sua Área do Voluntário no KMC Barcelona por este link:',
    posterHeaderSub: 'Centro de Meditação Kadampa · Barcelona',
    posterGeneralHeadline: 'Área do Voluntário · Cadastro',
    posterSpecificHeadline: 'Acesso Direto do Voluntário',
    posterFooterHint: 'Aponte a câmera do celular para escanear',
    closeLabel: 'Fechar',
    pendingTag: 'Pendente',
  },
  es: {
    modalTitle: 'Código QR del Voluntario',
    modalSubtitle: 'Escanea con la cámara del móvil para ir directo al Área del Voluntario.',
    modeGeneral: 'Registro y Acceso General',
    modeSpecific: 'Voluntario Específico',
    selectVolLabel: 'Selecciona el voluntario',
    selectVolPh: '-- Elige un voluntario --',
    generalTitle: 'Registro y Acceso del Voluntario',
    generalDesc:
      'Lleva directo al Área del Voluntario con el formulario de registro abierto hasta la aprobación de ADM.',
    specificDesc:
      'Lleva directamente al perfil individual de este voluntario (pendiente de aprobación o acceso total).',
    step1: '1. Escanea el código QR con el móvil',
    step2: '2. Completa el registro con datos y fotos',
    step3: '3. La aprobación de ADM abre acceso total',
    downloadPng: 'Descargar Cartel PNG',
    downloading: 'Generando...',
    copyLink: 'Copiar Enlace',
    copied: 'Copiado',
    sendWa: 'WhatsApp',
    waGeneralPrefix:
      '¡Hola! Escanea el QR o abre este enlace para registrarte y acceder al Área del Voluntario de KMC Barcelona:',
    waSpecificPrefix:
      '¡Hola! Accede directamente a tu Área del Voluntario en KMC Barcelona con este enlace:',
    posterHeaderSub: 'Centro de Meditación Kadampa · Barcelona',
    posterGeneralHeadline: 'Área del Voluntario · Registro',
    posterSpecificHeadline: 'Acceso Directo del Voluntario',
    posterFooterHint: 'Apunta con la cámara de tu móvil para escanear',
    closeLabel: 'Cerrar',
    pendingTag: 'Pendiente',
  },
  en: {
    modalTitle: 'Volunteer QR Code',
    modalSubtitle: 'Scan with a phone camera to go straight to the Volunteer Area.',
    modeGeneral: 'Sign-Up & General Access',
    modeSpecific: 'Specific Volunteer',
    selectVolLabel: 'Select volunteer',
    selectVolPh: '-- Choose a volunteer --',
    generalTitle: 'Volunteer Sign-Up & Access',
    generalDesc:
      'Opens the Volunteer Area directly with the sign-up form ready until Admin approves full access.',
    specificDesc:
      'Opens this volunteer’s personal profile directly (pending approval screen or full dashboard).',
    step1: '1. Scan QR code with phone camera',
    step2: '2. Complete sign-up & optional photos',
    step3: '3. Admin approval unlocks full access',
    downloadPng: 'Download PNG Poster',
    downloading: 'Generating...',
    copyLink: 'Copy Link',
    copied: 'Copied',
    sendWa: 'WhatsApp',
    waGeneralPrefix:
      'Hello! Scan the QR or open this link to register and enter the KMC Barcelona Volunteer Area:',
    waSpecificPrefix:
      'Hello! Open your personal KMC Barcelona Volunteer Area directly via this link:',
    posterHeaderSub: 'Kadampa Meditation Centre · Barcelona',
    posterGeneralHeadline: 'Volunteer Area · Sign-Up',
    posterSpecificHeadline: 'Direct Volunteer Access',
    posterFooterHint: 'Point your phone camera to scan',
    closeLabel: 'Close',
    pendingTag: 'Pending',
  },
  ca: {
    modalTitle: 'Codi QR del Voluntari',
    modalSubtitle: 'Escaneja amb la càmera del mòbil per anar directe a l’Àrea del Voluntari.',
    modeGeneral: 'Registre i Accés General',
    modeSpecific: 'Voluntari Específic',
    selectVolLabel: 'Selecciona el voluntari',
    selectVolPh: '-- Tria un voluntari --',
    generalTitle: 'Registre i Accés del Voluntari',
    generalDesc:
      'Porta directe a l’Àrea del Voluntari amb el formulari de registre obert fins a l’aprovació d’ADM.',
    specificDesc:
      'Porta directament al perfil individual d’aquest voluntari (pendent d’aprovació o accés total).',
    step1: '1. Escaneja el codi QR amb el mòbil',
    step2: '2. Completa el registre amb dades i fotos',
    step3: '3. L’aprovació d’ADM obre l’accés total',
    downloadPng: 'Descarrega Cartell PNG',
    downloading: 'Generant...',
    copyLink: 'Copia l’Enllaç',
    copied: 'Copiat',
    sendWa: 'WhatsApp',
    waGeneralPrefix:
      'Hola! Escaneja el QR o obre aquest enllaç per registrar-te i accedir a l’Àrea del Voluntari de KMC Barcelona:',
    waSpecificPrefix:
      'Hola! Accedeix directament a la teva Àrea del Voluntari a KMC Barcelona amb aquest enllaç:',
    posterHeaderSub: 'Centre de Meditació Kadampa · Barcelona',
    posterGeneralHeadline: 'Àrea del Voluntari · Registre',
    posterSpecificHeadline: 'Accés Directe del Voluntari',
    posterFooterHint: 'Apunta amb la càmera del mòbil per escanejar',
    closeLabel: 'Tanca',
    pendingTag: 'Pendent',
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const VolunteerQrModal: React.FC<VolunteerQrModalProps> = ({
  open,
  onClose,
  lang,
  volunteers = [],
  initialVolunteerId = '',
}) => {
  const txt = QR_TEXT[lang] || QR_TEXT.pt;
  const [mode, setMode] = useState<'general' | 'specific'>(
    initialVolunteerId ? 'specific' : 'general'
  );
  const [selectedVolId, setSelectedVolId] = useState<string>(initialVolunteerId);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [showManualUrl, setShowManualUrl] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialVolunteerId) {
        setMode('specific');
        setSelectedVolId(initialVolunteerId);
      } else {
        setMode('general');
      }
      setCopied(false);
      setShowManualUrl(false);
    }
  }, [open, initialVolunteerId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const sortedVolunteers = useMemo(() => {
    return [...volunteers].sort((a, b) =>
      (a.nome || a.name || '').localeCompare(b.nome || b.name || '', 'pt')
    );
  }, [volunteers]);

  const activeSelectedVol = useMemo(() => {
    if (mode !== 'specific' || !selectedVolId) return null;
    return volunteers.find((v) => String(v.id) === String(selectedVolId)) || null;
  }, [mode, selectedVolId, volunteers]);

  const targetUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    if (mode === 'specific' && activeSelectedVol) {
      return `${origin}/voluntario?vid=${encodeURIComponent(String(activeSelectedVol.id))}`;
    }
    return `${origin}/voluntario?qr=1`;
  }, [mode, activeSelectedVol]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void QRCode.toDataURL(targetUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 600,
      color: {
        dark: '#1E2E2E',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, targetUrl]);

  if (!open) return null;

  const waUrl = buildVolunteerLinkShareUrl(
    targetUrl,
    mode === 'specific' && activeSelectedVol ? txt.waSpecificPrefix : txt.waGeneralPrefix,
    activeSelectedVol?.telefone || activeSelectedVol?.whatsapp || ''
  );

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(targetUrl);
    if (ok) {
      setCopied(true);
      setShowManualUrl(false);
      window.setTimeout(() => setCopied(false), 2400);
    } else {
      setCopied(false);
      setShowManualUrl((prev) => !prev);
    }
  };

  const handleDownloadPoster = async () => {
    if (!qrDataUrl) return;
    setDownloading(true);
    try {
      const W = 1080;
      const H = 1380;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Warm KMC parchment canvas background
      ctx.fillStyle = '#FAF6F0';
      ctx.fillRect(0, 0, W, H);

      // Subtle atmospheric teal & gold glow circles
      const g1 = ctx.createRadialGradient(180, 180, 10, 180, 180, 420);
      g1.addColorStop(0, 'rgba(62, 116, 128, 0.10)');
      g1.addColorStop(1, 'rgba(62, 116, 128, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, W, H);

      const g2 = ctx.createRadialGradient(900, 1200, 10, 900, 1200, 440);
      g2.addColorStop(0, 'rgba(250, 184, 14, 0.10)');
      g2.addColorStop(1, 'rgba(250, 184, 14, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, W, H);

      // Header Obsidian-Teal Command Card
      const headerGrad = ctx.createLinearGradient(56, 48, W - 56, 300);
      headerGrad.addColorStop(0, '#172629');
      headerGrad.addColorStop(0.6, '#1E3C42');
      headerGrad.addColorStop(1, '#2D5A64');
      drawRoundedRect(ctx, 56, 48, W - 112, 232, 32);
      ctx.fillStyle = headerGrad;
      ctx.fill();

      // Gold accent line inside header
      ctx.fillStyle = '#FAB80E';
      drawRoundedRect(ctx, W / 2 - 48, 250, 96, 4, 2);
      ctx.fill();

      const logoImg = await loadImageSafe(KMC_LOGO_PATH);
      if (logoImg) {
        drawRoundedRect(ctx, 96, 86, 120, 120, 24);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.drawImage(logoImg, 106, 96, 100, 100);
      }

      const textStartX = logoImg ? 244 : 104;
      ctx.fillStyle = '#F3D17A';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(txt.posterHeaderSub, textStartX, 122);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 42px system-ui, -apple-system, sans-serif';
      ctx.fillText('KMC Barcelona', textStartX, 174);

      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = '600 26px system-ui, -apple-system, sans-serif';
      const subHeadline =
        mode === 'specific' && activeSelectedVol
          ? `${txt.posterSpecificHeadline} · ${activeSelectedVol.nome || activeSelectedVol.name || ''}`
          : txt.posterGeneralHeadline;
      ctx.fillText(subHeadline.slice(0, 44), textStartX, 218);

      // Main QR Frosted Card
      drawRoundedRect(ctx, 110, 320, W - 220, 740, 36);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#E6DDD6';
      ctx.stroke();

      const qrImg = await loadImageSafe(qrDataUrl);
      if (qrImg) {
        ctx.drawImage(qrImg, W / 2 - 280, 368, 560, 560);
        if (logoImg) {
          // Small center emblem inside QR H-error zone
          drawRoundedRect(ctx, W / 2 - 48, 368 + 280 - 48, 96, 96, 20);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#3E7480';
          ctx.stroke();
          ctx.drawImage(logoImg, W / 2 - 36, 368 + 280 - 36, 72, 72);
        }
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = '#1E2E2E';
      ctx.font = '700 28px system-ui, -apple-system, sans-serif';
      ctx.fillText(txt.posterFooterHint, W / 2, 990);

      ctx.fillStyle = '#3E7480';
      ctx.font = '600 20px monospace';
      ctx.fillText(targetUrl.replace(/^https?:\/\//, '').slice(0, 58), W / 2, 1028);

      // 3-step onboarding instructions block
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1E2E2E';
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(txt.step1, 130, 1135);
      ctx.fillText(txt.step2, 130, 1185);
      ctx.fillText(txt.step3, 130, 1235);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#5A6E71';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('Kadampa Meditation Centre Barcelona', W / 2, 1320);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const slug =
        mode === 'specific' && activeSelectedVol
          ? (activeSelectedVol.nome || activeSelectedVol.name || 'voluntario')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
          : 'cadastro-voluntario';
      a.href = pngUrl;
      a.download = `kmc-barcelona-qr-${slug}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172629]/55 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kmc-glass relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#BBD6DC] bg-[#EBF4F6] text-[#3E7480]">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 id="qr-modal-title" className="text-base font-bold text-[#1E2E2E]">
                {txt.modalTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[#5A6E71]">{txt.modalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={txt.closeLabel}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E6DDD6] bg-white text-[#5A6E71] transition-colors hover:border-[#BBD6DC] hover:text-[#1E2E2E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher (only shown if volunteers list is passed) */}
        {volunteers.length > 0 && (
          <div className="mt-4">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/90 p-1">
              <button
                type="button"
                onClick={() => setMode('general')}
                className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-all ${
                  mode === 'general'
                    ? 'bg-white text-[#1E2E2E] shadow-xs ring-1 ring-[#BBD6DC]/70'
                    : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5 text-[#3E7480]" />
                <span className="truncate">{txt.modeGeneral}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('specific');
                  if (!selectedVolId && sortedVolunteers[0]) {
                    setSelectedVolId(String(sortedVolunteers[0].id));
                  }
                }}
                className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-all ${
                  mode === 'specific'
                    ? 'bg-white text-[#1E2E2E] shadow-xs ring-1 ring-[#BBD6DC]/70'
                    : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5 text-[#B47800]" />
                <span className="truncate">{txt.modeSpecific}</span>
              </button>
            </div>

            {mode === 'specific' && (
              <div className="mt-3">
                <label className="mb-1 block text-xs font-medium text-[#1E2E2E]">
                  {txt.selectVolLabel}
                </label>
                <select
                  value={selectedVolId}
                  onChange={(e) => setSelectedVolId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/80 px-3 text-xs font-medium text-[#1E2E2E] focus:border-[#3E7480] focus:bg-white focus:outline-none"
                >
                  <option value="">{txt.selectVolPh}</option>
                  {sortedVolunteers.map((v) => {
                    const n = v.nome || v.name || '—';
                    const pend = isPendenteVol(v);
                    return (
                      <option key={String(v.id)} value={String(v.id)}>
                        {n}
                        {pend ? ` (${txt.pendingTag})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Scannable QR Frame */}
        <div className="mt-4 flex flex-col items-center rounded-2xl border border-[#E6DDD6] bg-white p-5">
          <div className="relative flex h-56 w-56 items-center justify-center rounded-xl bg-white p-2">
            {qrDataUrl ? (
              <>
                <img
                  src={qrDataUrl}
                  alt={txt.modalTitle}
                  className="h-full w-full rounded-lg object-contain"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#3E7480] bg-white p-1 shadow-xs"
                >
                  <img
                    src={KMC_LOGO_PATH}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full rounded-md object-contain"
                  />
                </div>
              </>
            ) : (
              <div className="h-44 w-44 animate-pulse rounded-xl bg-[#EFECE6]" />
            )}
          </div>

          <div className="mt-3 text-center">
            <div className="text-sm font-bold text-[#1E2E2E]">
              {mode === 'specific' && activeSelectedVol
                ? activeSelectedVol.nome || activeSelectedVol.name
                : txt.generalTitle}
            </div>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#5A6E71]">
              {mode === 'specific' && activeSelectedVol ? txt.specificDesc : txt.generalDesc}
            </p>
          </div>
        </div>

        {/* 3-Step Flow Summary */}
        <div className="mt-3.5 space-y-1 border-t border-[#E6DDD6] pt-3 text-xs text-[#5A6E71]">
          <div>{txt.step1}</div>
          <div>{txt.step2}</div>
          <div className="font-medium text-[#3E7480]">{txt.step3}</div>
        </div>

        {showManualUrl && (
          <input
            type="text"
            readOnly
            value={targetUrl}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            className="mt-3 w-full rounded-xl border border-[#E6DDD6] bg-[#FAF6F0] px-3 py-1.5 font-mono text-xs text-[#1E2E2E]"
          />
        )}

        {/* Action Bar */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!qrDataUrl || downloading}
            onClick={() => void handleDownloadPoster()}
            className="kmc-btn-primary inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap text-white disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{downloading ? txt.downloading : txt.downloadPng}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3.5 text-xs font-semibold whitespace-nowrap text-[#1E2E2E] transition-colors hover:border-[#BBD6DC] hover:bg-[#FAF6F0]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">{txt.copied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#3E7480]" />
                <span>{txt.copyLink}</span>
              </>
            )}
          </button>

          <a
            href={waUrl}
            target={getWhatsAppLinkTarget(waUrl)}
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#15803D]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>{txt.sendWa}</span>
          </a>
        </div>
      </div>
    </div>
  );
};
