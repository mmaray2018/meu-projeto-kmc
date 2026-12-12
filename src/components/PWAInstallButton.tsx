import React, { useState } from 'react';
import {
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import type { LangCode } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  lang: LangCode;
  compact?: boolean;
}

type GuideTab = 'android' | 'ios' | 'desktop';

const PWA_LABELS: Record<
  LangCode,
  {
    installBtn: string;
    installShort: string;
    modalSubtitle: string;
    tabAndroid: string;
    tabIos: string;
    tabDesktop: string;
    iframeWarn: string;
    iosInAppWarn: string;
    iosStep1: string;
    iosStep2: string;
    iosStep3: string;
    androidInAppWarn: string;
    androidStep1: string;
    androidStep2: string;
    androidStep3: string;
    desktopStep1: string;
    desktopStep2: string;
    desktopStep3: string;
    closeBtn: string;
    offlineBadge: string;
  }
> = {
  pt: {
    installBtn: 'Instalar App',
    installShort: 'Instalar',
    modalSubtitle: 'Adicione o KMC Barcelona no seu aparelho para abrir como aplicativo.',
    tabAndroid: 'Android',
    tabIos: 'iPhone / iPad',
    tabDesktop: 'PC / Mac',
    iframeWarn:
      'No modo pré-visualização, o navegador bloqueia a instalação direta. Abra o link publicado diretamente no Chrome ou Safari para instalar.',
    iosInAppWarn: 'Se abriu pelo WhatsApp ou Instagram, toque primeiro em "Abrir no Safari".',
    iosStep1: 'Toque no botão Partilhar (ícone com seta para cima) na barra do Safari.',
    iosStep2: 'Deslize e toque em "Adicionar à Tela de Início" (ou "Ecrã principal").',
    iosStep3: 'Toque em "Adicionar" no canto superior direito.',
    androidInAppWarn: 'Se abriu pelo WhatsApp, toque nos 3 pontos e escolha "Abrir no Chrome".',
    androidStep1: 'Toque no menu (⋮) no canto superior direito do Chrome.',
    androidStep2: 'Selecione "Instalar aplicação" ou "Adicionar ao ecrã inicial".',
    androidStep3: 'Confirme tocando em "Instalar".',
    desktopStep1: 'Abra o link publicado no Google Chrome ou Microsoft Edge.',
    desktopStep2: 'Clique no ícone de instalar (⊕) na barra de endereço ou no menu (⋮).',
    desktopStep3: 'Clique em "Instalar" para criar o atalho de aplicativo.',
    closeBtn: 'Fechar',
    offlineBadge: 'Sem internet — a usar dados guardados',
  },
  es: {
    installBtn: 'Instalar App',
    installShort: 'Instalar',
    modalSubtitle: 'Añade KMC Barcelona a tu dispositivo para abrirlo como aplicación.',
    tabAndroid: 'Android',
    tabIos: 'iPhone / iPad',
    tabDesktop: 'PC / Mac',
    iframeWarn:
      'En la vista previa el navegador bloquea la instalación directa. Abre el enlace publicado directamente en Chrome o Safari.',
    iosInAppWarn: 'Si abriste desde WhatsApp o Instagram, pulsa primero "Abrir en Safari".',
    iosStep1: 'Pulsa el botón Compartir (icono con flecha hacia arriba) en Safari.',
    iosStep2: 'Desliza y pulsa "Añadir a pantalla de inicio".',
    iosStep3: 'Pulsa "Añadir" arriba a la derecha.',
    androidInAppWarn: 'Si abriste desde WhatsApp, pulsa los 3 puntos y elige "Abrir en Chrome".',
    androidStep1: 'Pulsa el menú (⋮) arriba a la derecha en Chrome.',
    androidStep2: 'Selecciona "Instalar aplicación" o "Añadir a pantalla de inicio".',
    androidStep3: 'Confirma pulsando "Instalar".',
    desktopStep1: 'Abre el enlace publicado en Google Chrome o Microsoft Edge.',
    desktopStep2: 'Haz clic en el icono de instalar (⊕) en la barra de direcciones o en el menú (⋮).',
    desktopStep3: 'Haz clic en "Instalar" para crear la aplicación.',
    closeBtn: 'Cerrar',
    offlineBadge: 'Sin conexión — usando datos guardados',
  },
  en: {
    installBtn: 'Install App',
    installShort: 'Install',
    modalSubtitle: 'Add KMC Barcelona to your device to launch it like a native app.',
    tabAndroid: 'Android',
    tabIos: 'iPhone / iPad',
    tabDesktop: 'Desktop',
    iframeWarn:
      'Browser preview frames block one-tap installation. Open your published URL directly in Chrome or Safari to install.',
    iosInAppWarn: 'If opened inside WhatsApp or Instagram, tap "Open in Safari" first.',
    iosStep1: 'Tap the Share button (arrow pointing up) in the Safari toolbar.',
    iosStep2: 'Scroll down and tap "Add to Home Screen".',
    iosStep3: 'Tap "Add" in the top-right corner.',
    androidInAppWarn: 'If opened in WhatsApp, tap the 3-dot menu and choose "Open in Chrome".',
    androidStep1: 'Tap the menu (⋮) in the top-right corner of Chrome.',
    androidStep2: 'Select "Install app" or "Add to Home screen".',
    androidStep3: 'Confirm by tapping "Install".',
    desktopStep1: 'Open the published URL in Google Chrome or Microsoft Edge.',
    desktopStep2: 'Click the install icon (⊕) in the address bar or open the browser menu (⋮).',
    desktopStep3: 'Click "Install" to add KMC Barcelona as an app.',
    closeBtn: 'Close',
    offlineBadge: 'Offline Mode — Cached data active',
  },
  ca: {
    installBtn: 'Instal·lar App',
    installShort: 'Instal·lar',
    modalSubtitle: 'Afegeix KMC Barcelona al dispositiu per obrir-lo com una aplicació.',
    tabAndroid: 'Android',
    tabIos: 'iPhone / iPad',
    tabDesktop: 'PC / Mac',
    iframeWarn:
      'A la previsualització, el navegador bloqueja la instal·lació directa. Obre l’enllaç publicat directament a Chrome o Safari.',
    iosInAppWarn: 'Si has obert des de WhatsApp o Instagram, toca primer "Obre a Safari".',
    iosStep1: 'Toca el botó Compartir (icona amb fletxa cap amunt) a Safari.',
    iosStep2: 'Llisca i toca "Afegeix a la pantalla d’inici".',
    iosStep3: 'Toca "Afegeix" a dalt a la dreta.',
    androidInAppWarn: 'Si has obert des de WhatsApp, toca els 3 punts i tria "Obre a Chrome".',
    androidStep1: 'Toca el menú (⋮) a dalt a la dreta de Chrome.',
    androidStep2: 'Selecciona "Instal·la l’aplicació" o "Afegeix a la pantalla d’inici".',
    androidStep3: 'Confirma tocant "Instal·la".',
    desktopStep1: 'Obre l’enllaç publicat a Google Chrome o Microsoft Edge.',
    desktopStep2: 'Fes clic a la icona d’instal·lar (⊕) a la barra d’adreces o al menú (⋮).',
    desktopStep3: 'Fes clic a "Instal·la" per crear l’aplicació.',
    closeBtn: 'Tancar',
    offlineBadge: 'Sense connexió — dades desades actives',
  },
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang, compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInAppBrowser, install } =
    usePWAInstall();
  const [guideTab, setGuideTab] = useState<GuideTab | null>(null);
  const txt = PWA_LABELS[lang] || PWA_LABELS.pt;

  if (isInstalled) {
    return null;
  }

  const isInsideIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    if (isIOS) {
      setGuideTab('ios');
    } else if (isAndroid) {
      setGuideTab('android');
    } else {
      setGuideTab('desktop');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={txt.installBtn}
        aria-label={txt.installBtn}
        className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#006D79]/30 bg-[#006D79] px-2.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#005862] active:scale-[0.98] sm:px-3"
      >
        {isInstallable ? (
          <Download className="h-3.5 w-3.5 shrink-0 text-[#FAB80E]" />
        ) : (
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#FAB80E]" />
        )}
        <span className={compact ? 'hidden sm:inline' : ''}>{txt.installBtn}</span>
        {compact && <span className="sm:hidden">{txt.installShort}</span>}
      </button>

      {guideTab && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2E2E]/55 p-4 backdrop-blur-xs"
          onClick={() => setGuideTab(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E6DDD6] bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="KMC Barcelona"
                  className="h-10 w-10 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0] object-contain p-0.5"
                />
                <div>
                  <h3 className="text-base font-bold text-[#1E2E2E]">{txt.installBtn}</h3>
                  <p className="text-xs text-[#5A6E71]">KMC Barcelona — PWA</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideTab(null)}
                aria-label={txt.closeBtn}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] text-[#5A6E71] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#5A6E71]">{txt.modalSubtitle}</p>

            {/* Device selector tabs */}
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0] p-1">
              <button
                type="button"
                onClick={() => setGuideTab('android')}
                className={`flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors ${
                  guideTab === 'android'
                    ? 'bg-white text-[#006D79] shadow-xs ring-1 ring-[#9ECBD0]'
                    : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>{txt.tabAndroid}</span>
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('ios')}
                className={`flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors ${
                  guideTab === 'ios'
                    ? 'bg-white text-[#006D79] shadow-xs ring-1 ring-[#9ECBD0]'
                    : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                }`}
              >
                <Share className="h-3.5 w-3.5" />
                <span>{txt.tabIos}</span>
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('desktop')}
                className={`flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors ${
                  guideTab === 'desktop'
                    ? 'bg-white text-[#006D79] shadow-xs ring-1 ring-[#9ECBD0]'
                    : 'text-[#5A6E71] hover:text-[#1E2E2E]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>{txt.tabDesktop}</span>
              </button>
            </div>

            {isInsideIframe && (
              <div className="mt-3 rounded-xl border border-[#9ECBD0] bg-[#E6F3F5]/70 px-3 py-2 text-xs font-medium text-[#005862]">
                {txt.iframeWarn}
              </div>
            )}

            {isInAppBrowser && guideTab !== 'desktop' && (
              <div className="mt-3 rounded-xl border border-[#F3D17A] bg-[#FFF8E1] px-3 py-2 text-xs font-medium text-[#6B4B00]">
                {guideTab === 'ios' ? txt.iosInAppWarn : txt.androidInAppWarn}
              </div>
            )}

            <ol className="mt-3 space-y-2 text-xs text-[#1E2E2E]">
              <li className="flex items-start gap-2.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#E6F3F5] text-[#006D79]">
                  {guideTab === 'ios' ? (
                    <Share className="h-3.5 w-3.5" />
                  ) : guideTab === 'android' ? (
                    <MoreVertical className="h-3.5 w-3.5" />
                  ) : (
                    <Monitor className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="leading-relaxed">
                  <strong>1.</strong>{' '}
                  {guideTab === 'ios'
                    ? txt.iosStep1
                    : guideTab === 'android'
                    ? txt.androidStep1
                    : txt.desktopStep1}
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#E6F3F5] text-[#006D79]">
                  {guideTab === 'ios' ? (
                    <PlusSquare className="h-3.5 w-3.5" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="leading-relaxed">
                  <strong>2.</strong>{' '}
                  {guideTab === 'ios'
                    ? txt.iosStep2
                    : guideTab === 'android'
                    ? txt.androidStep2
                    : txt.desktopStep2}
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#006D79] text-xs font-bold text-white">
                  3
                </span>
                <span className="leading-relaxed">
                  <strong>3.</strong>{' '}
                  {guideTab === 'ios'
                    ? txt.iosStep3
                    : guideTab === 'android'
                    ? txt.androidStep3
                    : txt.desktopStep3}
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setGuideTab(null)}
              className="mt-4 h-10 w-full cursor-pointer rounded-xl bg-[#006D79] text-xs font-semibold text-white transition-colors hover:bg-[#005862]"
            >
              {txt.closeBtn}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{ lang: LangCode }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  const txt = PWA_LABELS[lang] || PWA_LABELS.pt;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 left-4 z-50 flex items-center gap-2 rounded-xl border border-[#F3D17A] bg-[#FFF8E1]/95 px-3 py-2 text-xs font-semibold text-[#6B4B00] shadow-lg backdrop-blur-md md:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#B47800]" />
      <span>{txt.offlineBadge}</span>
    </div>
  );
};
