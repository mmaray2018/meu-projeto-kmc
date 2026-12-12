import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let capturedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let capturedAppInstalled = false;
const promptListeners = new Set<() => void>();

function notifyListeners() {
  promptListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    capturedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    capturedAppInstalled = true;
    capturedDeferredPrompt = null;
    notifyListeners();
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    capturedAppInstalled ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectPlatform() {
  if (typeof window === 'undefined') {
    return {
      isIOS: false,
      isAndroid: false,
      isMobile: false,
      isInAppBrowser: false,
    };
  }
  const ua = window.navigator.userAgent || '';
  const lower = ua.toLowerCase();
  const isIPadOS =
    navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(lower) || isIPadOS;
  const isAndroid = /android/.test(lower);
  const isMobile = isIOS || isAndroid || /mobile|tablet/.test(lower);
  const isInAppBrowser =
    /whatsapp|instagram|fbav|fban|line\/|micromessenger|snapchat|tiktok|gsa\//.test(lower);

  return { isIOS, isAndroid, isMobile, isInAppBrowser };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => capturedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [platform] = useState(() => detectPlatform());

  useEffect(() => {
    const syncState = () => {
      setDeferredPrompt(capturedDeferredPrompt);
      setIsInstalled(detectStandalone());
    };

    promptListeners.add(syncState);
    syncState();

    const mq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => setIsInstalled(detectStandalone());
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleDisplayChange);
    }

    return () => {
      promptListeners.delete(syncState);
      if (typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', handleDisplayChange);
      }
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const activePrompt = capturedDeferredPrompt || deferredPrompt;
    if (!activePrompt) return false;
    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      if (outcome === 'accepted') {
        capturedAppInstalled = true;
        capturedDeferredPrompt = null;
        setDeferredPrompt(null);
        setIsInstalled(true);
        notifyListeners();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS: platform.isIOS,
    isAndroid: platform.isAndroid,
    isMobile: platform.isMobile,
    isInAppBrowser: platform.isInAppBrowser,
    install,
  };
}
