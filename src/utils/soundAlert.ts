import type { LangCode } from '../types';
import { lsGet, lsRemove, lsSet } from './storage';

export type SoundScope = 'volunteer' | 'admin';

export interface CustomSoundConfig {
  source: 'default' | 'file' | 'url';
  fileName?: string;
  mimeType?: string;
  url?: string;
  updatedAt?: string;
}

export type AudioPreviewFailureReason =
  | 'web_streaming_page'
  | 'not_direct_audio'
  | 'too_large'
  | 'unsupported_file_format'
  | 'network_or_url'
  | 'autoplay_blocked';

export interface AudioPreviewResult {
  ok: boolean;
  resolvedUrl?: string;
  reason?: AudioPreviewFailureReason;
}

const SOUND_DB_NAME = 'kmc_barcelona_sound_db';
const SOUND_STORE = 'custom_sounds';
const SOUND_DB_VERSION = 1;

function metaKey(scope: SoundScope): string {
  return `kmc_custom_sound_meta_${scope}`;
}

let sharedAudioCtx: AudioContext | null = null;
let activeAudio: HTMLMediaElement | null = null;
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
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    }
  } catch {
    // Ignore speech synthesis unlock errors
  }
}

export function stopNotificationSound(): void {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore speech synthesis cancel errors
  }
  if (activeAudio) {
    try {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio.removeAttribute('src');
      activeAudio.load();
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

export function normalizeExternalAudioUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();

    // Dropbox share link -> direct raw stream
    if (host === 'dropbox.com' || host.endsWith('.dropbox.com')) {
      u.searchParams.delete('dl');
      u.searchParams.set('raw', '1');
      return u.toString();
    }

    // Google Drive share link -> direct download URL
    if (host === 'drive.google.com') {
      const fileMatch = u.pathname.match(/\/file\/d\/([^/]+)/);
      const id = fileMatch?.[1] || u.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
      }
    }

    // GitHub blob link -> raw file URL
    if (host === 'github.com' && u.pathname.includes('/blob/')) {
      const rawPath = u.pathname.replace('/blob/', '/');
      return `https://raw.githubusercontent.com${rawPath}`;
    }

    return u.toString();
  } catch {
    return trimmed;
  }
}

export function isWebStreamingPageUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    return (
      host === 'youtu.be' ||
      host.endsWith('youtube.com') ||
      host.endsWith('spotify.com') ||
      host === 'spotify.link' ||
      host === 'music.apple.com' ||
      host.endsWith('deezer.com') ||
      host.endsWith('soundcloud.com') ||
      host.endsWith('tiktok.com') ||
      host.endsWith('instagram.com') ||
      host.endsWith('facebook.com') ||
      host === 'fb.watch'
    );
  } catch {
    return false;
  }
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
  const cleanUrl = normalizeExternalAudioUrl(url);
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

async function playElementSrc(
  src: string,
  kind: 'audio' | 'video',
  isObjectUrl = false
): Promise<{ ok: boolean; errorName?: string }> {
  if (!src) return { ok: false };
  stopNotificationSound();
  return new Promise((resolve) => {
    let settled = false;
    let timeoutId: number | null = null;

    const finish = (ok: boolean, errorName?: string) => {
      if (timeoutId !== null && typeof window !== 'undefined') {
        window.clearTimeout(timeoutId);
      }
      if (!settled) {
        settled = true;
        resolve({ ok, errorName });
      }
    };

    try {
      const media: HTMLMediaElement =
        kind === 'video' && typeof document !== 'undefined'
          ? (() => {
              const v = document.createElement('video');
              v.playsInline = true;
              v.muted = false;
              return v;
            })()
          : new Audio();

      media.preload = 'auto';
      media.src = src;
      activeAudio = media;
      if (isObjectUrl) activeObjectUrl = src;

      if (typeof window !== 'undefined') {
        timeoutId = window.setTimeout(() => {
          if (!settled) {
            if (activeAudio === media) stopNotificationSound();
            finish(false, 'TimeoutError');
          }
        }, 12000);
      }

      media.onended = () => {
        if (activeAudio === media) {
          stopNotificationSound();
        }
      };

      media.onerror = () => {
        if (activeAudio === media) {
          stopNotificationSound();
        }
        finish(false, 'MediaError');
      };

      notifyPlaybackChange(true);
      const p = media.play();
      if (p && typeof p.then === 'function') {
        p.then(() => finish(true)).catch((err: unknown) => {
          const name = err instanceof Error ? err.name : 'PlayError';
          if (activeAudio === media) {
            stopNotificationSound();
          }
          finish(false, name);
        });
      } else {
        finish(true);
      }
    } catch (err: unknown) {
      stopNotificationSound();
      finish(false, err instanceof Error ? err.name : 'Exception');
    }
  });
}

async function playAudioSrc(
  src: string,
  isObjectUrl = false,
  preferVideoFallback = false
): Promise<{ ok: boolean; errorName?: string }> {
  const first = await playElementSrc(src, 'audio', isObjectUrl);
  if (first.ok || first.errorName === 'NotAllowedError') {
    return first;
  }
  if (
    preferVideoFallback ||
    /\.(mp4|m4v|mov|webm|3gp)(?:\?|$)/i.test(src)
  ) {
    return playElementSrc(src, 'video', isObjectUrl);
  }
  return first;
}

async function probeAudioUrlViaServer(
  normalizedUrl: string
): Promise<{ ok: boolean; code?: string }> {
  try {
    const res = await fetch(
      `/api/audio-proxy?probe=1&url=${encodeURIComponent(normalizedUrl)}`,
      { cache: 'no-store' }
    );
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { code?: string };
    return { ok: false, code: body.code };
  } catch {
    return { ok: false };
  }
}

async function playExternalUrlWithFallback(rawUrl: string): Promise<AudioPreviewResult> {
  const normalized = normalizeExternalAudioUrl(rawUrl);
  if (!normalized) {
    return { ok: false, reason: 'network_or_url' };
  }

  if (isWebStreamingPageUrl(normalized)) {
    return { ok: false, reason: 'web_streaming_page' };
  }

  // 1) Try direct playback first (works natively on CORS-friendly / direct audio URLs)
  const directRes = await playAudioSrc(normalized, false);
  if (directRes.ok) {
    return { ok: true, resolvedUrl: normalized };
  }
  if (directRes.errorName === 'NotAllowedError') {
    return { ok: false, reason: 'autoplay_blocked' };
  }

  // 2) Try server-side proxy fallback for HTTP/CORS/hotlink/redirect/Drive/og:audio URLs
  if (/^https?:\/\//i.test(normalized)) {
    const probe = await probeAudioUrlViaServer(normalized);
    if (probe.ok) {
      const proxyUrl = `/api/audio-proxy?url=${encodeURIComponent(normalized)}`;
      const proxyPlay = await playAudioSrc(proxyUrl, false);
      if (proxyPlay.ok) {
        return { ok: true, resolvedUrl: normalized };
      }
      if (proxyPlay.errorName === 'NotAllowedError') {
        return { ok: false, reason: 'autoplay_blocked' };
      }
      return { ok: false, reason: 'unsupported_file_format' };
    }
    if (probe.code === 'not_direct_audio') {
      return { ok: false, reason: 'not_direct_audio' };
    }
    if (probe.code === 'too_large') {
      return { ok: false, reason: 'too_large' };
    }
  }

  return { ok: false, reason: 'network_or_url' };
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
): Promise<AudioPreviewResult> {
  unlockAudioContext();
  if (source.type === 'default') {
    stopNotificationSound();
    await playBellChime();
    return { ok: true };
  }
  if (source.type === 'file') {
    const objectUrl = URL.createObjectURL(source.file);
    const isVideoContainer =
      source.file.type.startsWith('video/') ||
      /\.(mp4|m4v|mov|webm|3gp)$/i.test(source.file.name);
    const res = await playAudioSrc(objectUrl, true, isVideoContainer);
    if (res.ok) {
      return { ok: true };
    }
    return {
      ok: false,
      reason:
        res.errorName === 'NotAllowedError'
          ? 'autoplay_blocked'
          : 'unsupported_file_format',
    };
  }
  return playExternalUrlWithFallback(source.url);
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
      const isVideoContainer =
        (cfg.mimeType || blob.type || '').startsWith('video/') ||
        /\.(mp4|m4v|mov|webm|3gp)$/i.test(cfg.fileName || '');
      const played = await playAudioSrc(objectUrl, true, isVideoContainer);
      if (played.ok) return;
    }
  }

  if (cfg.source === 'url' && cfg.url) {
    const res = await playExternalUrlWithFallback(cfg.url);
    if (res.ok) return;
  }

  const globalCfg = parseGlobalCustomSound(globalFallbackRaw);
  if (globalCfg.url) {
    const res = await playExternalUrlWithFallback(globalCfg.url);
    if (res.ok) return;
  }

  await playBellChime();
}

const VOICE_ALERT_PREF_KEY = 'kmc_voice_alert_enabled';

export const VOICE_MESSAGE_ALERT_TEXT: Record<
  LangCode,
  { phrase: string; bcp47: string; voicePrefixes: string[] }
> = {
  pt: {
    phrase: 'Você tem uma mensagem',
    bcp47: 'pt-BR',
    voicePrefixes: ['pt-br', 'pt-pt', 'pt'],
  },
  es: {
    phrase: 'Tienes un mensaje',
    bcp47: 'es-ES',
    voicePrefixes: ['es-es', 'es-419', 'es-mx', 'es'],
  },
  en: {
    phrase: 'You have a message',
    bcp47: 'en-US',
    voicePrefixes: ['en-us', 'en-gb', 'en'],
  },
  ca: {
    phrase: 'Tens un missatge',
    bcp47: 'ca-ES',
    voicePrefixes: ['ca-es', 'ca', 'es-es', 'es'],
  },
};

export function isVoiceAlertEnabled(): boolean {
  return lsGet(VOICE_ALERT_PREF_KEY) !== 'false';
}

export function setVoiceAlertEnabled(enabled: boolean): void {
  lsSet(VOICE_ALERT_PREF_KEY, String(enabled));
}

export function hasCustomToneConfigured(
  scope: SoundScope,
  globalFallbackRaw?: string | null
): boolean {
  const cfg = getCustomSoundConfig(scope);
  if (cfg.source === 'file') return true;
  if (cfg.source === 'url' && Boolean(cfg.url)) return true;
  const globalCfg = parseGlobalCustomSound(globalFallbackRaw);
  return Boolean(globalCfg.url);
}

function pickBestSpeechVoice(
  voices: SpeechSynthesisVoice[],
  prefixes: string[]
): SpeechSynthesisVoice | null {
  for (const prefix of prefixes) {
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) return match;
  }
  return null;
}

export async function speakMessageAlert(lang: LangCode): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const spec = VOICE_MESSAGE_ALERT_TEXT[lang] || VOICE_MESSAGE_ALERT_TEXT.pt;
  return new Promise((resolve) => {
    let settled = false;
    let timerId: number | null = null;
    const finish = (ok: boolean) => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };

    try {
      const synth = window.speechSynthesis;
      synth.cancel();

      const utter = new SpeechSynthesisUtterance(spec.phrase);
      utter.lang = spec.bcp47;
      utter.rate = 0.98;
      utter.pitch = 1.0;
      utter.volume = 1.0;

      const voices = synth.getVoices();
      const chosen = pickBestSpeechVoice(voices, spec.voicePrefixes);
      if (chosen) {
        utter.voice = chosen;
        utter.lang = chosen.lang;
      }

      utter.onend = () => finish(true);
      utter.onerror = () => finish(false);

      // Safety timeout so alert audio never stalls if browser TTS hangs
      timerId = window.setTimeout(() => finish(false), 3200);
      synth.speak(utter);
    } catch {
      finish(false);
    }
  });
}

export async function playIncomingMessageAlert(options: {
  scope: SoundScope;
  lang: LangCode;
  isIndividual: boolean;
  globalFallbackRaw?: string | null;
}): Promise<void> {
  const { scope, lang, isIndividual, globalFallbackRaw } = options;

  if (!isIndividual || !isVoiceAlertEnabled()) {
    await playNotificationSound(scope, globalFallbackRaw);
    return;
  }

  const hasCustom = hasCustomToneConfigured(scope, globalFallbackRaw);
  if (hasCustom) {
    // Speak short localized alert first so a custom song doesn't drown out the voice
    await speakMessageAlert(lang);
    await playNotificationSound(scope, globalFallbackRaw);
    return;
  }

  // Default chime + short localized spoken announcement
  await playBellChime();
  await new Promise<void>((resolve) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    window.setTimeout(resolve, 480);
  });
  await speakMessageAlert(lang);
}
