import React, { useState } from 'react';
import {
  ShieldCheck,
  UserCheck,
  ArrowRight,
  Copy,
  Check,
  Users,
  MessageCircle,
  QrCode,
} from 'lucide-react';
import type { LangCode } from '../types';
import { KMC_LOGO_PATH } from '../constants/programa';
import { TRANSLATIONS } from '../i18n/translations';
import { copyTextToClipboard } from '../utils/clipboard';
import { buildVolunteerLinkShareUrl } from '../utils/whatsapp';
import { FlagIcon } from './FlagIcon';
import { VolunteerQrModal } from './VolunteerQrModal';
import { PWAInstallButton } from './PWAInstallButton';

interface PortalEntryViewProps {
  lang: LangCode;
  activeVolunteersCount: number;
  pendingVolunteersCount: number;
  onSetLang: (lang: LangCode) => void;
  onEnterAdmin: () => void;
  onEnterVolunteer: () => void;
}

const LANG_OPTIONS: { code: LangCode; name: string }[] = [
  { code: 'pt', name: 'Português' },
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
  { code: 'ca', name: 'Català' },
];

const PORTAL_TEXT: Record<
  LangCode,
  {
    title: string;
    adminTag: string;
    adminTitle: string;
    adminDesc: string;
    adminBtn: string;
    volTag: string;
    volTitle: string;
    volDesc: string;
    volBtn: string;
    copyVolLink: string;
    copiedLink: string;
    sendWa: string;
    waInvitePrefix: string;
    activeVols: string;
    pendingVols: string;
  }
> = {
  pt: {
    title: 'Portal de Acesso',
    adminTag: 'Administração',
    adminTitle: 'Painel Admin',
    adminDesc:
      'Gestão de voluntários, aprovações, tarefas, escalas com IA, horários, programa semanal e mensagens.',
    adminBtn: 'Entrar no Admin',
    volTag: 'Voluntários',
    volTitle: 'Área do Voluntário',
    volDesc:
      'Atividades diárias, horários, programa semanal e mensagens.',
    volBtn: 'Entrar como Voluntário',
    copyVolLink: 'Copiar link (/voluntario)',
    copiedLink: 'Copiado',
    sendWa: 'WhatsApp',
    waInvitePrefix: 'Olá! Acesse a Área do Voluntário do KMC Barcelona por este link:',
    activeVols: 'ativos',
    pendingVols: 'pendente(s)',
  },
  es: {
    title: 'Portal de Acceso',
    adminTag: 'Administración',
    adminTitle: 'Panel Admin',
    adminDesc:
      'Gestión de voluntarios, aprobaciones, tareas, planificaciones con IA, horarios, programa semanal y mensajes.',
    adminBtn: 'Entrar al Admin',
    volTag: 'Voluntarios',
    volTitle: 'Área del Voluntario',
    volDesc:
      'Actividades diarias, horarios, programa semanal y mensajes.',
    volBtn: 'Entrar como Voluntario',
    copyVolLink: 'Copiar enlace (/voluntario)',
    copiedLink: 'Copiado',
    sendWa: 'WhatsApp',
    waInvitePrefix: '¡Hola! Accede al Área del Voluntario de KMC Barcelona con este enlace:',
    activeVols: 'activos',
    pendingVols: 'pendiente(s)',
  },
  en: {
    title: 'Access Portal',
    adminTag: 'Administration',
    adminTitle: 'Admin Panel',
    adminDesc:
      'Manage volunteers, approvals, tasks, AI schedules, timetables, weekly programme, and messages.',
    adminBtn: 'Open Admin',
    volTag: 'Volunteers',
    volTitle: 'Volunteer Area',
    volDesc:
      'Daily activities, timetables, weekly programme, and messages.',
    volBtn: 'Enter as Volunteer',
    copyVolLink: 'Copy link (/voluntario)',
    copiedLink: 'Copied',
    sendWa: 'WhatsApp',
    waInvitePrefix: 'Hello! Access the KMC Barcelona Volunteer Area using this link:',
    activeVols: 'active',
    pendingVols: 'pending',
  },
  ca: {
    title: 'Portal d’Accés',
    adminTag: 'Administració',
    adminTitle: 'Panell Admin',
    adminDesc:
      'Gestió de voluntaris, aprovacions, tasques, planificacions amb IA, horaris, programa setmanal i missatges.',
    adminBtn: 'Entrar a l’Admin',
    volTag: 'Voluntaris',
    volTitle: 'Àrea del Voluntari',
    volDesc:
      'Activitats diàries, horaris, programa setmanal i missatges.',
    volBtn: 'Entrar com a Voluntari',
    copyVolLink: 'Copia l’enllaç (/voluntario)',
    copiedLink: 'Copiat',
    sendWa: 'WhatsApp',
    waInvitePrefix: 'Hola! Accedeix a l’Àrea del Voluntari de KMC Barcelona amb aquest enllaç:',
    activeVols: 'actius',
    pendingVols: 'pendent(s)',
  },
};

export const PortalEntryView: React.FC<PortalEntryViewProps> = ({
  lang,
  activeVolunteersCount,
  pendingVolunteersCount,
  onSetLang,
  onEnterAdmin,
  onEnterVolunteer,
}) => {
  const [copied, setCopied] = useState(false);
  const [showManualLink, setShowManualLink] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const txt = PORTAL_TEXT[lang] || PORTAL_TEXT.pt;
  const volLinkUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/voluntario?inicio=1`
      : '/voluntario?inicio=1';
  const waVolShareUrl = buildVolunteerLinkShareUrl(volLinkUrl, txt.waInvitePrefix);

  const handleCopyVolLink = async () => {
    const ok = await copyTextToClipboard(volLinkUrl);
    if (ok) {
      setCopied(true);
      setShowManualLink(false);
      window.setTimeout(() => setCopied(false), 2400);
    } else {
      setCopied(false);
      setShowManualLink((prev) => !prev);
    }
  };

  return (
    <div className="min-h-dvh text-[#1E2E2E]">
      <header className="sticky top-0 z-30 border-b border-[#E6DDD6]/90 bg-white/80 backdrop-blur-xl pt-safe">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src={KMC_LOGO_PATH}
              alt="Budisme Kadampa NKT-IKBU Barcelona"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg border border-[#E6DDD6] bg-[#FAF6F0] object-contain p-0.5"
            />
            <span className="font-display text-sm font-bold tracking-tight text-[#1E2E2E]">
              KMC Barcelona
            </span>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton lang={lang} compact />
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center gap-0.5 rounded-lg border border-[#E6DDD6] bg-[#FAF6F0]/80 p-0.5"
            >
              {LANG_OPTIONS.map((opt) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    title={opt.name}
                    aria-label={opt.name}
                    aria-pressed={active}
                    onClick={() => onSetLang(opt.code)}
                    className={`flex h-7 min-w-[32px] cursor-pointer items-center justify-center rounded-md px-1.5 transition-all ${
                      active
                        ? 'bg-white shadow-xs ring-1 ring-[#9ECBD0]'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <FlagIcon code={opt.code} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Immersive Spatial Hero Emblem */}
        <div className="kmc-command-surface relative mb-6 overflow-hidden rounded-2xl border border-[#006D79]/30 px-6 py-8 text-center text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#FAB80E]/15 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-14 -left-10 h-44 w-44 rounded-full bg-[#68B4C4]/20 blur-2xl"
          />
          <div className="relative flex flex-col items-center">
            <div className="mb-4 rounded-2xl border border-white/20 bg-white/95 p-2 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.4)] ring-1 ring-[#FAB80E]/40">
              <img
                src={KMC_LOGO_PATH}
                alt="Budisme Kadampa NKT-IKBU Barcelona"
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-xl object-contain sm:h-20 sm:w-20"
              />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {txt.title}
            </h1>
            <div className="mt-2.5 h-0.5 w-16 rounded-full bg-gradient-to-r from-transparent via-[#FAB80E] to-transparent" />
          </div>
        </div>

        {/* 1st: Admin Panel, 2nd: Volunteer Area */}
        <div className="space-y-4">
          <section
            aria-label={txt.adminTitle}
            className="kmc-glass kmc-glass-hover rounded-2xl p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#006D79]">
                <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#9ECBD0] bg-[#E6F3F5] text-[#006D79]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <span>{txt.adminTag}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#5A6E71] tabular-nums">
                <Users className="h-3.5 w-3.5 text-[#006D79]" />
                <span>
                  {activeVolunteersCount} {txt.activeVols}
                  {pendingVolunteersCount > 0
                    ? ` · ${pendingVolunteersCount} ${txt.pendingVols}`
                    : ''}
                </span>
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[#1E2E2E]">{txt.adminTitle}</h2>
                <p className="mt-1 text-sm text-[#5A6E71]">{txt.adminDesc}</p>
              </div>
              <button
                type="button"
                onClick={onEnterAdmin}
                className="kmc-btn-primary flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white"
              >
                <span>{txt.adminBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>

          <section
            aria-label={txt.volTitle}
            className="kmc-glass kmc-glass-hover rounded-2xl p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#9A6700]">
                <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#F3D17A] bg-[#FFF8E1] text-[#B47800]">
                  <UserCheck className="h-3.5 w-3.5" />
                </span>
                <span>{txt.volTag}</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyVolLink()}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6DDD6] bg-[#FAF6F0]/80 px-2.5 text-xs font-medium whitespace-nowrap text-[#1E2E2E] transition-colors hover:border-[#9ECBD0] hover:bg-white"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-700">{txt.copiedLink}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#006D79]" />
                      <span>{txt.copyVolLink}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#9ECBD0] bg-[#E6F3F5] px-2.5 text-xs font-semibold whitespace-nowrap text-[#006D79] transition-colors hover:bg-[#dcecef]"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>QR Code</span>
                </button>
                <a
                  href={waVolShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E6DDD6] bg-[#FAF6F0]/80 px-2.5 text-xs font-medium whitespace-nowrap text-[#1E2E2E] transition-colors hover:border-emerald-200 hover:bg-emerald-50"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{txt.sendWa}</span>
                </a>
              </div>
            </div>
            {showManualLink && (
              <input
                type="text"
                readOnly
                value={volLinkUrl}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="mt-2.5 w-full rounded-lg border border-[#E6DDD6] bg-[#FAF6F0] px-2.5 py-1.5 font-mono text-xs text-[#1E2E2E]"
              />
            )}

            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[#1E2E2E]">{txt.volTitle}</h2>
                <p className="mt-1 text-sm text-[#5A6E71]">{txt.volDesc}</p>
              </div>
              <button
                type="button"
                onClick={onEnterVolunteer}
                className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#1E2E2E] bg-[#1E2E2E] px-5 text-sm font-semibold text-white shadow-[0_6px_16px_-6px_rgba(30,46,46,0.45)] transition-all hover:bg-[#132020] active:scale-[0.985]"
              >
                <span>{txt.volBtn}</span>
                <ArrowRight className="h-4 w-4 text-[#FAB80E]" />
              </button>
            </div>
          </section>
        </div>

        <footer className="mt-12 border-t border-[#E6DDD6] pt-6 text-center">
          <blockquote className="mx-auto max-w-xl font-display text-base font-medium leading-relaxed text-[#1E2E2E] sm:text-lg">
            {TRANSLATIONS[lang]?.quoteText ?? TRANSLATIONS.pt.quoteText}
          </blockquote>
          <p className="mt-2 text-xs italic text-[#5A6E71]">
            {TRANSLATIONS[lang]?.quoteAuthorPrefix ?? TRANSLATIONS.pt.quoteAuthorPrefix} ·{' '}
            <span className="font-semibold text-[#006D79]">
              {TRANSLATIONS[lang]?.quoteAuthorName ?? TRANSLATIONS.pt.quoteAuthorName}
            </span>
          </p>
        </footer>
      </main>

      <VolunteerQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        lang={lang}
      />
    </div>
  );
};
