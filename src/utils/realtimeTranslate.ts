import type { LangCode } from '../types';
import { lsGet, lsSet } from './storage';

const CACHE_KEY = 'kmc_rt_tr_v1';
const MAX_CACHE_ENTRIES = 450;

type TranslationCacheMap = Record<string, string>;

let memoryCache: TranslationCacheMap | null = null;
const inFlightKeys = new Set<string>();
const failedKeys = new Set<string>();

function loadCache(): TranslationCacheMap {
  if (memoryCache) return memoryCache;
  try {
    const raw = lsGet(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TranslationCacheMap;
      if (parsed && typeof parsed === 'object') {
        memoryCache = parsed;
        return memoryCache;
      }
    }
  } catch {
    // Ignore storage parse error
  }
  memoryCache = {};
  return memoryCache;
}

function saveCache(map: TranslationCacheMap) {
  memoryCache = map;
  try {
    const keys = Object.keys(map);
    if (keys.length > MAX_CACHE_ENTRIES) {
      const trimmed: TranslationCacheMap = {};
      keys.slice(keys.length - MAX_CACHE_ENTRIES).forEach((k) => {
        trimmed[k] = map[k];
      });
      memoryCache = trimmed;
      lsSet(CACHE_KEY, JSON.stringify(trimmed));
      return;
    }
    lsSet(CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota error
  }
}

export function makeTranslationCacheKey(lang: LangCode, text: string): string {
  return `${lang}::${text.trim()}`;
}

export function getCachedRealtimeTranslation(text: string | null | undefined, lang: LangCode): string {
  const clean = String(text || '').trim();
  if (!clean) return '';
  const cache = loadCache();
  return cache[makeTranslationCacheKey(lang, clean)] || clean;
}

export function hasCachedRealtimeTranslation(text: string | null | undefined, lang: LangCode): boolean {
  const clean = String(text || '').trim();
  if (!clean) return true;
  const cache = loadCache();
  return Boolean(cache[makeTranslationCacheKey(lang, clean)]);
}

function isTranslatableText(text: string): boolean {
  const clean = text.trim();
  if (!clean || clean.length < 2) return false;
  // Skip pure numbers, timestamps, URLs, or phone numbers
  if (/^[\d\s:./+\-–—()]+$/.test(clean)) return false;
  if (/^https?:\/\/\S+$/i.test(clean)) return false;
  return /[\p{L}]/u.test(clean);
}

export async function requestRealtimeTranslations(
  texts: Array<string | null | undefined>,
  targetLang: LangCode
): Promise<Record<string, string>> {
  const cache = loadCache();
  const uniqueMissing: string[] = [];
  const seen = new Set<string>();

  for (const raw of texts) {
    const clean = String(raw || '').trim();
    if (!isTranslatableText(clean)) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    const cacheKey = makeTranslationCacheKey(targetLang, clean);
    if (cache[cacheKey] || inFlightKeys.has(cacheKey) || failedKeys.has(cacheKey)) continue;
    uniqueMissing.push(clean);
  }

  if (uniqueMissing.length === 0) {
    return {};
  }

  const batch = uniqueMissing.slice(0, 24);
  batch.forEach((t) => inFlightKeys.add(makeTranslationCacheKey(targetLang, t)));

  try {
    const resp = await fetch('/api/ai/parse-tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'translate_texts',
        lang: targetLang,
        texts: batch,
      }),
    });

    if (!resp.ok) {
      batch.forEach((t) => failedKeys.add(makeTranslationCacheKey(targetLang, t)));
      return {};
    }

    const data = (await resp.json()) as { translations?: Record<string, string> };
    const resultMap = data?.translations || {};
    const updatedCache = { ...loadCache() };
    const output: Record<string, string> = {};

    for (const orig of batch) {
      const translated = typeof resultMap[orig] === 'string' && resultMap[orig].trim()
        ? resultMap[orig].trim()
        : orig;
      updatedCache[makeTranslationCacheKey(targetLang, orig)] = translated;
      output[orig] = translated;
    }

    saveCache(updatedCache);
    return output;
  } catch {
    batch.forEach((t) => failedKeys.add(makeTranslationCacheKey(targetLang, t)));
    return {};
  } finally {
    batch.forEach((t) => inFlightKeys.delete(makeTranslationCacheKey(targetLang, t)));
  }
}
