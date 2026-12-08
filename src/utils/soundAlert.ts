import { lsGet, lsRemove, lsSet } from './storage';

export type SoundScope = 'volunteer' | 'admin';

export interface CustomSoundConfig {
  source: 'default' | 'file' | 'url';
  fileName?: string;
  mimeType?: string;
  url?: string;
  updatedAt?: string;
}

const SOUND_DB_NAME = 'kmc_barcelona_sound_db';
const SOUND_STORE = 'custom_sounds';
const SOUND_DB_VERSION = 1;

function metaKey(scope: SoundScope): string {
  return `kmc_custom_sound_meta_${scope}`;
}

let sharedAudioCtx: AudioContext | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
const playbackListeners = new Set<(playing: boolean) => void>();

function notifyPlaybackChange(playing: boolean): void {
  playbackListeners.forEach((fn) => {
    try {
      fn(playing);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeSoundPlayback(listener: (playing: boolean) => void): () => void {
  playbackListeners.add(listener);
  listener(isCustomAudioPlaying());
  return () => {
    playbackListeners.delete(listener);
  };
}

export function isCustomAudioPlaying(): boolean {
  return Boolean(activeAudio && !activeAudio.paused && !activeAudio.ended);
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
  }
  return sharedAudioCtx;
}

export function unlockAudioContext(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context errors
  }
}

export function stopNotificationSound(): void {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio.src = '';
    } catch {
      // Ignore cleanup errors
    }
    activeAudio = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore revoke errors
    }
    activeObjectUrl = null;
  }
  notifyPlaybackChange(false);
}

function openSoundDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(SOUND_DB_NAME, SOUND_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SOUND_STORE)) {
          db.createObjectStore(SOUND_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveSoundBlob(scope: SoundScope, blob: Blob): Promise<boolean> {
  const db = await openSoundDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SOUND_STORE, 'readwrite');
      tx.objectStore(SOUND_STORE).put(blob, scope);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function loadSoundBlob(scope: SoundScope): Promise<Blob | null> {
  const db = await openSoundDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SOUND_STORE, 'readonly');
      const req = tx.objectStore(SOUND_STORE).get(scope);
      req.onsuccess = () => resolve((req.result as Blob | undefined) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function deleteSoundBlob(scope: SoundScope): Promise<void> {
  const db = await openSoundDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(SOUND_STORE, 'readwrite');
      tx.objectStore(SOUND_STORE).delete(scope);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getCustomSoundConfig(scope: SoundScope): CustomSoundConfig {
  try {
    const raw = lsGet(metaKey(scope));
    if (!raw) return { source: 'default' };
    const parsed = JSON.parse(raw) as CustomSoundConfig;
    if (parsed && (parsed.source === 'file' || parsed.source === 'url')) {
      return parsed;
    }
  } catch {
    // Ignore parse errors
  }
  return { source: 'default' };
}

export async function saveCustomSoundFile(scope: SoundScope, file: File): Promise<boolean> {
  const ok = await saveSoundBlob(scope, file);
  if (!ok) {
    // Fallback to Data URL inside localStorage for small files when IndexedDB is unavailable
    try {
      if (file.size <= 2 * 1024 * 1024) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(reader.error || new Error('read_error'));
          reader.readAsDataURL(file);
        });
        if (dataUrl) {
          lsSet(
            metaKey(scope),
            JSON.stringify({
              source: 'url',
              url: dataUrl,
              fileName: file.name,
              mimeType: file.type,
              updatedAt: new Date().toISOString(),
            } satisfies CustomSoundConfig)
          );
          return true;
        }
      }
    } catch {
      return false;
    }
    return false;
  }

  const meta: CustomSoundConfig = {
    source: 'file',
    fileName: file.name,
    mimeType: file.type || 'audio/mpeg',
    updatedAt: new Date().toISOString(),
  };
  lsSet(metaKey(scope), JSON.stringify(meta));
  return true;
}

export async function saveCustomSoundUrl(
  scope: SoundScope,
  url: string,
  fileName?: string
): Promise<void> {
  await deleteSoundBlob(scope);
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    lsRemove(metaKey(scope));
    return;
  }
  const meta: CustomSoundConfig = {
    source: 'url',
    url: cleanUrl,
    fileName: fileName || cleanUrl,
    updatedAt: new Date().toISOString(),
  };
  lsSet(metaKey(scope), JSON.stringify(meta));
}

export async function clearCustomSound(scope: SoundScope): Promise<void> {
  await deleteSoundBlob(scope);
  lsRemove(metaKey(scope));
}

export function parseGlobalCustomSound(rawValue?: string | null): {
  url: string;
  name: string;
} {
  const raw = String(rawValue || '').trim();
  if (!raw) return { url: '', name: '' };
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { url?: string; name?: string };
      return {
        url: String(parsed.url || '').trim(),
        name: String(parsed.name || parsed.url || '').trim(),
      };
    } catch {
      return { url: '', name: '' };
    }
  }
  return { url: raw, name: raw };
}

async function playAudioSrc(src: string, isObjectUrl = false): Promise<boolean> {
  if (!src) return false;
  stopNotificationSound();
  return new Promise((resolve) => {
    try {
      const audio = new Audio(src);
      audio.preload = 'auto';
      activeAudio = audio;
      if (isObjectUrl) activeObjectUrl = src;

      let settled = false;
      const finish = (ok: boolean) => {
        if (!settled) {
          settled = true;
          resolve(ok);
        }
      };

      audio.onended = () => {
        if (activeAudio === audio) {
          stopNotificationSound();
        }
      };

      audio.onerror = () => {
        if (activeAudio === audio) {
          stopNotificationSound();
        }
        finish(false);
      };

      notifyPlaybackChange(true);
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => finish(true)).catch(() => {
          if (activeAudio === audio) {
            stopNotificationSound();
          }
          finish(false);
        });
      } else {
        finish(true);
      }
    } catch {
      stopNotificationSound();
      resolve(false);
    }
  });
}

export async function playBellChime(): Promise<void> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const now = ctx.currentTime;
    const notes: [number, number][] = [
      [587.33, 0],
      [880, 0.14],
    ];
    for (const [freq, delay] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.14, now + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.6);
    }
  } catch {
    // Ignore audio playback errors
  }
}

export async function previewCustomAudio(
  source:
    | { type: 'file'; file: File }
    | { type: 'url'; url: string }
    | { type: 'default' }
): Promise<boolean> {
  unlockAudioContext();
  if (source.type === 'default') {
    stopNotificationSound();
    await playBellChime();
    return true;
  }
  if (source.type === 'file') {
    const objectUrl = URL.createObjectURL(source.file);
    return playAudioSrc(objectUrl, true);
  }
  return playAudioSrc(source.url.trim(), false);
}

export async function playNotificationSound(
  scope: SoundScope,
  globalFallbackRaw?: string | null
): Promise<void> {
  const cfg = getCustomSoundConfig(scope);

  if (cfg.source === 'file') {
    const blob = await loadSoundBlob(scope);
    if (blob) {
      const objectUrl = URL.createObjectURL(blob);
      const played = await playAudioSrc(objectUrl, true);
      if (played) return;
    }
  }

  if (cfg.source === 'url' && cfg.url) {
    const played = await playAudioSrc(cfg.url, false);
    if (played) return;
  }

  const globalCfg = parseGlobalCustomSound(globalFallbackRaw);
  if (globalCfg.url) {
    const played = await playAudioSrc(globalCfg.url, false);
    if (played) return;
  }

  await playBellChime();
}
