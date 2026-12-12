export interface PushState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  isIOSNeedsInstall: boolean;
}

export interface PushStats {
  totalDevices: number;
  volunteerNames: string[];
}

export interface PushSendResult {
  ok: boolean;
  targeted: number;
  sent: number;
  failed: number;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushEnvironmentSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIOSBrowserNotInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isIOS && !isStandalone;
}

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) {
      return existing;
    }
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch {
    return null;
  }
}

export async function getCurrentPushState(): Promise<PushState> {
  const isIOSNeedsInstall = isIOSBrowserNotInstalled();
  if (!isPushEnvironmentSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      isIOSNeedsInstall,
    };
  }

  const permission = Notification.permission;
  try {
    const reg = await registerAppServiceWorker();
    if (!reg) {
      return {
        supported: false,
        permission,
        subscribed: false,
        isIOSNeedsInstall,
      };
    }
    const existing = await reg.pushManager.getSubscription();
    return {
      supported: true,
      permission,
      subscribed: Boolean(existing),
      isIOSNeedsInstall,
    };
  } catch {
    return {
      supported: true,
      permission,
      subscribed: false,
      isIOSNeedsInstall,
    };
  }
}

async function fetchVapidPublicKey(): Promise<string> {
  const resp = await fetch('/api/push/public-key', { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error('Falha ao obter chave pública Push.');
  }
  const data = (await resp.json()) as { publicKey?: string };
  if (!data.publicKey) {
    throw new Error('Chave pública Push indisponível.');
  }
  return data.publicKey;
}

async function postSubscriptionToServer(
  subscription: PushSubscription,
  volunteerId: string,
  volunteerName: string
): Promise<void> {
  const json = subscription.toJSON();
  const resp = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      volunteerId,
      volunteerName,
      subscription: json,
    }),
  });
  if (!resp.ok) {
    throw new Error('Falha ao registrar dispositivo para notificações Push.');
  }
}

export async function subscribeToWebPush(
  volunteerId: string,
  volunteerName: string
): Promise<PushState> {
  if (!isPushEnvironmentSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      isIOSNeedsInstall: isIOSBrowserNotInstalled(),
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      supported: true,
      permission,
      subscribed: false,
      isIOSNeedsInstall: isIOSBrowserNotInstalled(),
    };
  }

  const reg = await registerAppServiceWorker();
  if (!reg) {
    throw new Error('Service Worker indisponível neste navegador.');
  }

  const readyReg = await navigator.serviceWorker.ready;
  const publicKey = await fetchVapidPublicKey();

  let sub = await readyReg.pushManager.getSubscription();
  if (!sub) {
    sub = await readyReg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  await postSubscriptionToServer(sub, volunteerId, volunteerName);

  return {
    supported: true,
    permission: 'granted',
    subscribed: true,
    isIOSNeedsInstall: false,
  };
}

export async function syncExistingPushSubscription(
  volunteerId: string,
  volunteerName: string
): Promise<PushState> {
  const state = await getCurrentPushState();
  if (!state.supported || state.permission !== 'granted') {
    return state;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const publicKey = await fetchVapidPublicKey();
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    await postSubscriptionToServer(sub, volunteerId, volunteerName);
    return { ...state, subscribed: true };
  } catch {
    return state;
  }
}

export async function unsubscribeFromWebPush(): Promise<PushState> {
  if (!isPushEnvironmentSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      isIOSNeedsInstall: isIOSBrowserNotInstalled(),
    };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch(() => undefined);
    }
  } catch {
    // Ignore unsubscribe errors
  }

  return getCurrentPushState();
}

export async function getPushStats(): Promise<PushStats> {
  try {
    const resp = await fetch('/api/push/stats', { cache: 'no-store' });
    if (!resp.ok) return { totalDevices: 0, volunteerNames: [] };
    const data = (await resp.json()) as Partial<PushStats>;
    return {
      totalDevices: Number(data.totalDevices || 0),
      volunteerNames: Array.isArray(data.volunteerNames) ? data.volunteerNames : [],
    };
  } catch {
    return { totalDevices: 0, volunteerNames: [] };
  }
}

export async function sendPushNotification(params: {
  targetType: 'individual' | 'group' | 'tasks';
  volunteerId?: string | number;
  volunteerName?: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<PushSendResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const resp = await fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { ok: false, targeted: 0, sent: 0, failed: 0 };
    }
    const data = (await resp.json()) as Partial<PushSendResult>;
    return {
      ok: Boolean(data.ok),
      targeted: Number(data.targeted || 0),
      sent: Number(data.sent || 0),
      failed: Number(data.failed || 0),
    };
  } catch {
    return { ok: false, targeted: 0, sent: 0, failed: 0 };
  } finally {
    window.clearTimeout(timer);
  }
}
