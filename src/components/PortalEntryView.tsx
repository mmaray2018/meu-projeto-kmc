import React, { useState } from 'react';
import {
  ShieldCheck,
  UserCheck,
  Lock,
  ArrowRight,
  Copy,
  Check,
  Users,
  Sparkles,
  EyeOff,
} from 'lucide-react';
import type { LangCode } from '../types';
import { KMC_LOGO_PATH } from '../constants/programa';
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
    subtitle: string;
    title: string;
    desc: string;
    step1Badge: string;
    adminTitle: string;
    adminDesc: string;
    adminBullets: [string, string, string];
    adminBtn: string;
    step2Badge: string;
    volTitle: string;
    volDesc: string;
    volBullets: [string, string, string];
    volBtn: string;
    copyVolLink: string;
    copiedLink: string;
    activeVols: string;
    pendingVols: string;
  }
> = {
  pt: {
    subtitle: 'KMC Barcelona • Sistema Unificado com Separação Total',
    title: 'Escolha o Painel de Acesso',
    desc: 'O Painel Admin vem primeiro com controle completo de tudo. A Área do Voluntário vem depois, totalmente isolada: cada voluntário vê apenas as suas próprias atividades e não tem acesso a nada do Admin.',
    step1Badge: '1º • ADMINISTRAÇÃO (ACESSO TOTAL)',
    adminTitle: 'Painel Admin',
    adminDesc:
      'Acesso completo a todos os voluntários, aprovações, tarefas, figuras da IA, horários, programa semanal, mensagens e conteúdos.',
    adminBullets: [
      'Gere todos os voluntários e aprovações',
      'Cria tarefas, escalas com IA, horários e avisos',
      'Vê e pré-visualiza tudo de cada voluntário',
    ],
    adminBtn: 'ENTRAR NO PAINEL ADMIN',
    step2Badge: '2º • VOLUNTÁRIO (SOMENTE SUA PARTE)',
    volTitle: 'Área do Voluntário',
    volDesc:
      'Ambiente exclusivo e privado de cada voluntário. Sem acesso ao painel Admin e sem ver atividades de outros voluntários.',
    volBullets: [
      'Cada voluntário vê apenas as suas tarefas e figuras da IA',
      'Zero visibilidade de tarefas ou mensagens de outros voluntários',
      'Sem botão, link ou acesso ao Painel Admin',
    ],
    volBtn: 'ENTRAR NA ÁREA DO VOLUNTÁRIO',
    copyVolLink: 'Copiar link direto dos voluntários (/voluntario)',
    copiedLink: 'Link copiado!',
    activeVols: 'voluntários ativos',
    pendingVols: 'pendente(s)',
  },
  es: {
    subtitle: 'KMC Barcelona • Sistema Unificado con Separación Total',
    title: 'Elige el Panel de Acceso',
    desc: 'El Panel Admin va primero con control completo de todo. El Área del Voluntario va después, totalmente aislada: cada voluntario ve solo sus propias actividades y no tiene acceso a nada del Admin.',
    step1Badge: '1º • ADMINISTRACIÓN (ACCESO TOTAL)',
    adminTitle: 'Panel Admin',
    adminDesc:
      'Acceso completo a todos los voluntarios, aprobaciones, tareas, figuras de IA, horarios, programa semanal, mensajes y contenidos.',
    adminBullets: [
      'Gestiona todos los voluntarios y aprobaciones',
      'Crea tareas, planificaciones con IA, horarios y avisos',
      'Ve y previsualiza todo de cada voluntario',
    ],
    adminBtn: 'ENTRAR AL PANEL ADMIN',
    step2Badge: '2º • VOLUNTARIO (SOLO TU PARTE)',
    volTitle: 'Área del Voluntario',
    volDesc:
      'Entorno exclusivo y privado de cada voluntario. Sin acceso al Panel Admin y sin ver actividades de otros voluntarios.',
    volBullets: [
      'Cada voluntario ve solo sus tareas y figuras de IA',
      'Cero visibilidad de tareas o mensajes de otros voluntarios',
      'Sin botón, enlace ni acceso al Panel Admin',
    ],
    volBtn: 'ENTRAR AL ÁREA DEL VOLUNTARIO',
    copyVolLink: 'Copiar enlace directo de voluntarios (/voluntario)',
    copiedLink: '¡Enlace copiado!',
    activeVols: 'voluntarios activos',
    pendingVols: 'pendiente(s)',
  },
  en: {
    subtitle: 'KMC Barcelona • Unified System with Strict Separation',
    title: 'Choose Access Portal',
    desc: 'Admin Panel comes first with full control over everything. Volunteer Area comes second, strictly isolated: each volunteer only sees their own activities and has zero access to Admin.',
    step1Badge: '1ST • ADMIN (FULL ACCESS)',
    adminTitle: 'Admin Panel',
    adminDesc:
      'Full access to every volunteer, approvals, tasks, AI planning figures, timetables, weekly programme, messages, and contents.',
    adminBullets: [
      'Manage all volunteers and pending approvals',
      'Create tasks, AI visual schedules, timetables, and messages',
      'Full visibility and preview of every volunteer',
    ],
    adminBtn: 'OPEN ADMIN PANEL',
    step2Badge: '2ND • VOLUNTEER (YOUR PART ONLY)',
    volTitle: 'Volunteer Area',
    volDesc:
      'Private workspace for each individual volunteer. Zero access to Admin and zero visibility into other volunteers’ activities.',
    volBullets: [
      'Each volunteer sees only their own tasks & AI figures',
      'Zero access to other volunteers’ tasks or private messages',
      'No button, link, or route to Admin inside the Volunteer app',
    ],
    volBtn: 'OPEN VOLUNTEER AREA',
    copyVolLink: 'Copy direct volunteer link (/voluntario)',
    copiedLink: 'Link copied!',
    activeVols: 'active volunteers',
    pendingVols: 'pending',
  },
  ca: {
    subtitle: 'KMC Barcelona • Sistema Unificat amb Separació Total',
    title: 'Tria el Panell d’Accés',
    desc: 'El Panell Admin va primer amb control complet de tot. L’Àrea del Voluntari va després, totalment aïllada: cada voluntari veu només les seves pròpies activitats i no té accés a res de l’Admin.',
    step1Badge: '1R • ADMINISTRACIÓ (ACCÉS TOTAL)',
    adminTitle: 'Panell Admin',
    adminDesc:
      'Accés complet a tots els voluntaris, aprovacions, tasques, figures d’IA, horaris, programa setmanal, missatges i continguts.',
    adminBullets: [
      'Gestiona tots els voluntaris i aprovacions',
      'Crea tasques, planificacions amb IA, horaris i avisos',
      'Veu i previsualitza tot de cada voluntari',
    ],
    adminBtn: 'ENTRAR AL PANELL ADMIN',
    step2Badge: '2N • VOLUNTARI (NOMÉS LA TEVA PART)',
    volTitle: 'Àrea del Voluntari',
    volDesc:
      'Entorn exclusiu i privat de cada voluntari. Sense accés al Panell Admin i sense veure activitats d’altres voluntaris.',
    volBullets: [
      'Cada voluntari veu només les seves tasques i figures d’IA',
      'Zero visibilitat de tasques o missatges d’altres voluntaris',
      'Sense botó, enllaç ni accés al Panell Admin',
    ],
    volBtn: 'ENTRAR A L’ÀREA DEL VOLUNTARI',
    copyVolLink: 'Copia l’enllaç directe dels voluntaris (/voluntario)',
    copiedLink: 'Enllaç copiat!',
    activeVols: 'voluntaris actius',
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
    const url = `${window.location.origin}/voluntario`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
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
              className="h-10 w-10 rounded-lg bg-[#F6F6F6] object-contain p-0.5"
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
                  className={`flex h-8 min-w-[36px] cursor-pointer items-center justify-center rounded-lg px-2 transition-colors ${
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

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-7 flex flex-col items-center text-center">
          <img
            src={KMC_LOGO_PATH}
            alt="Budisme Kadampa NKT-IKBU Barcelona"
            referrerPolicy="no-referrer"
            className="mb-4 h-24 w-24 rounded-2xl border border-[#E6DDD6] bg-[#F6F6F6] object-contain p-1 shadow-xs"
          />
          <p className="text-xs font-bold tracking-wide text-[#3E7480] uppercase">
            {txt.subtitle}
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#1E2E2E] sm:text-3xl">
            {txt.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#5A6E71]">{txt.desc}</p>
        </div>

        {/* STRICT ORDER: 1st ADMIN, 2nd VOLUNTEER */}
        <div className="space-y-5">
          {/* 1ST: ADMIN PANEL */}
          <section
            aria-label={txt.adminTitle}
            className="rounded-2xl border-2 border-[#3E7480] bg-white p-5 shadow-[0_10px_28px_rgba(30,46,46,0.08)] sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#3E7480] px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-[#FAB80E]" />
                <span>{txt.step1Badge}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6E71]">
                <Users className="h-3.5 w-3.5 text-[#3E7480]" />
                <span>
                  {activeVolunteersCount} {txt.activeVols}
                  {pendingVolunteersCount > 0
                    ? ` • ${pendingVolunteersCount} ${txt.pendingVols}`
                    : ''}
                </span>
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2">
                <h2 className="text-xl font-extrabold text-[#1E2E2E]">{txt.adminTitle}</h2>
                <p className="text-sm leading-relaxed text-[#5A6E71]">{txt.adminDesc}</p>
                <ul className="space-y-1.5 pt-1 text-xs font-medium text-[#384B4E]">
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#3E7480]" />
                    <span>{txt.adminBullets[0]}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 shrink-0 text-[#3E7480]" />
                    <span>{txt.adminBullets[1]}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 shrink-0 text-[#3E7480]" />
                    <span>{txt.adminBullets[2]}</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={onEnterAdmin}
                className="flex min-h-[52px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#3E7480] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#315d67]"
              >
                <span>{txt.adminBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>

          {/* 2ND: VOLUNTEER AREA */}
          <section
            aria-label={txt.volTitle}
            className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#FAB80E] bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAB80E]/20 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-[#7A5600]">
                <Lock className="h-3.5 w-3.5" />
                <span>{txt.step2Badge}</span>
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2">
                <h2 className="text-xl font-extrabold text-[#1E2E2E]">{txt.volTitle}</h2>
                <p className="text-sm leading-relaxed text-[#5A6E71]">{txt.volDesc}</p>
                <ul className="space-y-1.5 pt-1 text-xs font-medium text-[#384B4E]">
                  <li className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 shrink-0 text-[#B37E00]" />
                    <span>{txt.volBullets[0]}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <EyeOff className="h-4 w-4 shrink-0 text-[#B37E00]" />
                    <span>{txt.volBullets[1]}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Lock className="h-4 w-4 shrink-0 text-[#B37E00]" />
                    <span>{txt.volBullets[2]}</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={onEnterVolunteer}
                className="flex min-h-[52px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FAB80E] px-6 py-3 text-sm font-extrabold text-[#1E2E2E] shadow-xs transition-colors hover:bg-[#e5a80b]"
              >
                <span>{txt.volBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE4] pt-3">
              <code className="rounded-md bg-[#F6F5F3] px-2 py-1 text-xs text-[#5A6E71]">
                /voluntario
              </code>
              <button
                type="button"
                onClick={() => void handleCopyVolLink()}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6DDD6] bg-[#FFFBF2] px-3 py-1.5 text-xs font-bold text-[#1E2E2E] transition-colors hover:border-[#3E7480] hover:bg-[#EAF2F4]/40"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    <span className="text-emerald-800">{txt.copiedLink}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#3E7480]" />
                    <span>{txt.copyVolLink}</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </div>

        <footer className="mt-10 border-t border-[#E6DDD6] pt-6 text-center">
          <blockquote className="mx-auto max-w-xl font-display text-lg font-medium leading-relaxed text-[#1E2E2E]">
            “El propósito de la meditación es pacificar y calmar la mente”
          </blockquote>
          <p className="mt-2 text-sm italic text-[#3E7480]">
            Por el maestro de meditación budista
          </p>
          <p className="mt-0.5 text-sm font-bold italic text-[#3E7480]">
            venerable Gueshe Kelsang Gyatso Rimpoché
          </p>
        </footer>
      </main>
    </div>
  );
};
