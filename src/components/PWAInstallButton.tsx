import React, { useState } from 'react';
import { Download, MoreVertical, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import type { LangCode } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  lang: LangCode;
  compact?: boolean;
}

const PWA_LABELS: Record<
  LangCode,
  {
    installBtn: string;
    installShort: string;
    iosTitle: string;
    iosSubtitle: string;
    iosInAppWarn: string;
    iosStep1: string;
    iosStep2: string;
    iosStep3: string;
    androidTitle: string;
    androidSubtitle: string;
    androidInAppWarn: string;
    androidStep1: string;
    androidStep2: string;
    androidStep3: string;
    closeBtn: string;
    offlineBadge: string;
  }
> = {
  pt: {
    installBtn: 'Instalar App',
    installShort: 'App',
    iosTitle: 'Instalar no iPhone / iPad',
    iosSubtitle: 'Adicione o KMC Barcelona à tela inicial para abrir em tela cheia e receber avisos.',
    iosInAppWarn: 'Se estiver dentro do WhatsApp ou Instagram, toque primeiro em "Abrir no Safari".',
    iosStep1: 'Toque no botão Partilhar (ícone com seta para cima) na barra do Safari.',
    iosStep2: 'Deslize e selecione "Adicionar à Tela de Início" (ou "Ecrã principal").',
    iosStep3: 'Toque em "Adicionar" no canto superior direito.',
    androidTitle: 'Instalar no Telemóvel (Android)',
    androidSubtitle: 'Instale como aplicativo no seu Android para acesso rápido e modo offline.',
    androidInAppWarn: 'Se abriu pelo WhatsApp, toque nos 3 pontos e escolha "Abrir no Chrome".',
    androidStep1: 'Toque no menu (⋮) no canto superior direito do Chrome.',
    androidStep2: 'Selecione "Instalar aplicação" ou "Adicionar ao ecrã inicial".',
    androidStep3: 'Confirme tocando em "Instalar".',
    closeBtn: 'Fechar',
    offlineBadge: 'Sem internet — a usar dados guardados',
  },
  es: {
    installBtn: 'Instalar App',
    installShort: 'App',
    iosTitle: 'Instalar en iPhone / iPad',
    iosSubtitle: 'Añade KMC Barcelona a tu pantalla de inicio para abrirlo a pantalla completa.',
    iosInAppWarn: 'Si abriste desde WhatsApp o Instagram, pulsa primero "Abrir en Safari".',
    iosStep1: 'Pulsa el botón Compartir (icono con flecha hacia arriba) en Safari.',
    iosStep2: 'Desliza y selecciona "Añadir a pantalla de inicio".',
    iosStep3: 'Pulsa "Añadir" arriba a la derecha.',
    androidTitle: 'Instalar en Android',
    androidSubtitle: 'Instálalo como aplicación en tu Android para acceso rápido y uso sin conexión.',
    androidInAppWarn: 'Si abriste desde WhatsApp, pulsa los 3 puntos y elige "Abrir en Chrome".',
    androidStep1: 'Pulsa el menú (⋮) arriba a la derecha en Chrome.',
    androidStep2: 'Selecciona "Instalar aplicación" o "Añadir a pantalla de inicio".',
    androidStep3: 'Confirma pulsando "Instalar".',
    closeBtn: 'Cerrar',
    offlineBadge: 'Sin conexión — usando datos guardados',
  },
  en: {
    installBtn: 'Install App',
    installShort: 'App',
    iosTitle: 'Install on iPhone / iPad',
    iosSubtitle: 'Add KMC Barcelona to your Home Screen for full-screen access and alerts.',
    iosInAppWarn: 'If opened inside WhatsApp or Instagram, tap "Open in Safari" first.',
    iosStep1: 'Tap the Share button (arrow pointing up) in the Safari toolbar.',
    iosStep2: 'Scroll down and tap "Add to Home Screen".',
    iosStep3: 'Tap "Add" in the top-right corner.',
    androidTitle: 'Install on Android',
    androidSubtitle: 'Install as an app on your Android phone for instant access and offline support.',
    androidInAppWarn: 'If opened in WhatsApp, tap the 3-dot menu and choose "Open in Chrome".',
    androidStep1: 'Tap the menu (⋮) in the top-right corner of Chrome.',
    androidStep2: 'Select "Install app" or "Add to Home screen".',
    androidStep3: 'Confirm by tapping "Install".',
    closeBtn: 'Close',
    offlineBadge: 'Offline Mode — Cached data active',
  },
  ca: {
    installBtn: 'Instal·lar App',
    installShort: 'App',
    iosTitle: 'Instal·lar a l’iPhone / iPad',
    iosSubtitle: 'Afegeix KMC Barcelona a la pantalla d’inici per obrir-lo a pantalla completa.',
    iosInAppWarn: 'Si ets dins de WhatsApp o Instagram, toca primer "Obre a Safari".',
    iosStep1: 'Toca el botó Compartir (icona amb fletxa cap amunt) a Safari.',
    iosStep2: 'Llisca i selecciona "Afegeix a la pantalla d’inici".',
    iosStep3: 'Toca "Afegeix" a dalt a la dreta.',
    androidTitle: 'Instal·lar a Android',
    androidSubtitle: 'Instal·la l’aplicació al mòbil per tenir accés directe i mode fora de línia.',
    androidInAppWarn: 'Si has obert des de WhatsApp, toca els 3 punts i tria "Obre a Chrome".',
    androidStep1: 'Toca el menú (⋮) a dalt a la dreta de Chrome.',
    androidStep2: 'Selecciona "Instal·la l’aplicació" o "Afegeix a la pantalla d’inici".',
    androidStep3: 'Confirma tocant "Instal·la".',
    closeBtn: 'Tancar',
    offlineBadge: 'Sense connexió — dades desades actives',
  },
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang, compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isMobile, isInAppBrowser, install } =
    usePWAInstall();
  const [guideKind, setGuideKind] = useState<'ios' | 'android' | null>(null);
  const txt = PWA_LABELS[lang] || PWA_LABELS.pt;

  if (isInstalled) {
    return null;
  }

  const canShowFallbackGuide = !isInstallable && (isIOS || isAndroid || isMobile);
  if (!isInstallable && !canShowFallbackGuide) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    if (isIOS) {
      setGuideKind('ios');
    } else if (isAndroid || isMobile) {
      setGuideKind('android');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={txt.installBtn}
        aria-label={txt.installBtn}
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#006D79]/30 bg-[#006D79] font-semibold text-white shadow-xs transition-all hover:bg-[#005862] active:scale-[0.98] ${
          compact ? 'h-8 px-2.5 text-xs' : 'h-8 px-3 text-xs'
        }`}
      >
        {isInstallable ? (
          <Download className="h-3.5 w-3.5 shrink-0 text-[#FAB80E]" />
        ) : (
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#FAB80E]" />
        )}
        <span className={compact ? 'hidden sm:inline' : ''}>{txt.installBtn}</span>
        {compact && <span className="sm:hidden">{txt.installShort}</span>}
      </button>

      {guideKind && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2E2E]/55 p-4 backdrop-blur-xs"
          onClick={() => setGuideKind(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E6DDD6] bg-white p-5 shadow-2xl"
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
                  <h3 className="text-base font-bold text-[#1E2E2E]">
                    {guideKind === 'ios' ? txt.iosTitle : txt.androidTitle}
                  </h3>
                  <p className="text-xs text-[#5A6E71]">KMC Barcelona</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideKind(null)}
                aria-label={txt.closeBtn}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E6DDD6] text-[#5A6E71] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#5A6E71]">
              {guideKind === 'ios' ? txt.iosSubtitle : txt.androidSubtitle}
            </p>

            {isInAppBrowser && (
              <div className="mt-3 rounded-xl border border-[#F3D17A] bg-[#FFF8E1] px-3 py-2 text-xs font-medium text-[#6B4B00]">
                {guideKind === 'ios' ? txt.iosInAppWarn : txt.androidInAppWarn}
              </div>
            )}

            <ol className="mt-4 space-y-2.5 text-xs text-[#1E2E2E]">
              <li className="flex items-start gap-2.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#E6F3F5] text-[#006D79]">
                  {guideKind === 'ios' ? (
                    <Share className="h-3.5 w-3.5" />
                  ) : (
                    <MoreVertical className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="leading-relaxed">
                  <strong>1.</strong> {guideKind === 'ios' ? txt.iosStep1 : txt.androidStep1}
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#E6F3F5] text-[#006D79]">
                  {guideKind === 'ios' ? (
                    <PlusSquare className="h-3.5 w-3.5" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                </span>
                <span className="leading-relaxed">
                  <strong>2.</strong> {guideKind === 'ios' ? txt.iosStep2 : txt.androidStep2}
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-[#E6DDD6] bg-[#FAF6F0]/70 p-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#006D79] text-xs font-bold text-white">
                  3
                </span>
                <span className="leading-relaxed">
                  <strong>3.</strong> {guideKind === 'ios' ? txt.iosStep3 : txt.androidStep3}
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setGuideKind(null)}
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
