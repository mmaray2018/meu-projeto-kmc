import React, { useState } from 'react';
import {
  ShieldCheck,
  UserCheck,
  ArrowRight,
  Copy,
  Check,
  Users,
} from 'lucide-react';
import type { LangCode } from '../types';
import { KMC_LOGO_PATH } from '../constants/programa';
import { TRANSLATIONS } from '../i18n/translations';
import { FlagIcon } from './FlagIcon';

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
  const txt = PORTAL_TEXT[lang] || PORTAL_TEXT.pt;

  const handleCopyVolLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/voluntario`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F6F5F3] text-[#1E2E2E]">
      <header className="border-b border-white/15 bg-[#3E7480] text-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src={KMC_LOGO_PATH}
              alt="Budisme Kadampa NKT-IKBU Barcelona"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg bg-[#F6F6F6] object-contain p-0.5"
            />
            <span className="font-display text-base font-bold tracking-tight">
              KMC Barcelona
            </span>
          </div>

          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center gap-1 rounded-xl bg-white/10 p-1"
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
                  className={`flex h-8 min-w-[34px] cursor-pointer items-center justify-center rounded-lg px-2 transition-colors ${
                    active ? 'bg-[#FAB80E] shadow-xs' : 'hover:bg-white/15'
                  }`}
                >
                  <FlagIcon code={opt.code} />
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="mb-8 flex flex-col items-center text-center">
          <img
            src={KMC_LOGO_PATH}
            alt="Budisme Kadampa NKT-IKBU Barcelona"
            referrerPolicy="no-referrer"
            className="mb-4 h-24 w-24 rounded-2xl border border-[#E6DDD6] bg-[#F6F6F6] object-contain p-1"
          />
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1E2E2E] sm:text-3xl">
            {txt.title}
          </h1>
        </div>

        {/* 1st: Admin Panel, 2nd: Volunteer Area */}
        <div className="space-y-4">
          <section
            aria-label={txt.adminTitle}
            className="rounded-2xl border-2 border-[#3E7480] bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#3E7480] uppercase">
                <ShieldCheck className="h-4 w-4" />
                <span>{txt.adminTag}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A6E71]">
                <Users className="h-3.5 w-3.5 text-[#3E7480]" />
                <span>
                  {activeVolunteersCount} {txt.activeVols}
                  {pendingVolunteersCount > 0
                    ? ` · ${pendingVolunteersCount} ${txt.pendingVols}`
                    : ''}
                </span>
              </span>
            </div>

            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-xl font-extrabold text-[#1E2E2E]">{txt.adminTitle}</h2>
                <p className="mt-1 text-sm text-[#5A6E71]">{txt.adminDesc}</p>
              </div>
              <button
                type="button"
                onClick={onEnterAdmin}
                className="flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#3E7480] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#315d67]"
              >
                <span>{txt.adminBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>

          <section
            aria-label={txt.volTitle}
            className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#FAB80E] bg-white p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#8A6200] uppercase">
                <UserCheck className="h-4 w-4" />
                <span>{txt.volTag}</span>
              </span>
              <button
                type="button"
                onClick={() => void handleCopyVolLink()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#5A6E71] transition-colors hover:bg-[#F6F5F3] hover:text-[#1E2E2E]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    <span className="text-emerald-800">{txt.copiedLink}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{txt.copyVolLink}</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-xl font-extrabold text-[#1E2E2E]">{txt.volTitle}</h2>
                <p className="mt-1 text-sm text-[#5A6E71]">{txt.volDesc}</p>
              </div>
              <button
                type="button"
                onClick={onEnterVolunteer}
                className="flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FAB80E] px-5 py-2.5 text-sm font-bold text-[#1E2E2E] transition-colors hover:bg-[#e5a80b]"
              >
                <span>{txt.volBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        </div>

        <footer className="mt-12 border-t border-[#E6DDD6] pt-6 text-center">
          <blockquote className="mx-auto max-w-xl font-display text-base font-medium leading-relaxed text-[#1E2E2E] sm:text-lg">
            {TRANSLATIONS[lang]?.quoteText ?? TRANSLATIONS.pt.quoteText}
          </blockquote>
          <p className="mt-2 text-xs italic text-[#3E7480]">
            {TRANSLATIONS[lang]?.quoteAuthorPrefix ?? TRANSLATIONS.pt.quoteAuthorPrefix} ·{' '}
            <span className="font-bold">
              {TRANSLATIONS[lang]?.quoteAuthorName ?? TRANSLATIONS.pt.quoteAuthorName}
            </span>
          </p>
        </footer>
      </main>
    </div>
  );
};
