import type { LangCode } from '../types';
import { lsGet } from './storage';

const SUPPORTED_LANGS = new Set<LangCode>(['pt', 'es', 'en', 'ca']);

export function normalizeBrowserLangTag(raw?: string | null): LangCode | null {
  const tag = String(raw || '').trim().toLowerCase();
  if (!tag) return null;
  if (tag === 'ca' || tag.startsWith('ca-') || tag.startsWith('ca_')) return 'ca';
  if (
    tag === 'es' ||
    tag.startsWith('es-') ||
    tag.startsWith('es_') ||
    tag === 'gl' ||
    tag.startsWith('gl-') ||
    tag === 'eu' ||
    tag.startsWith('eu-')
  ) {
    return 'es';
  }
  if (tag === 'pt' || tag.startsWith('pt-') || tag.startsWith('pt_')) return 'pt';
  if (tag === 'en' || tag.startsWith('en-') || tag.startsWith('en_')) return 'en';
  return null;
}

export function getUrlLangParam(): LangCode | null {
  if (typeof window === 'undefined') return null;
  try {
    const param = new URLSearchParams(window.location.search).get('lang');
    const norm = normalizeBrowserLangTag(param);
    return norm && SUPPORTED_LANGS.has(norm) ? norm : null;
  } catch {
    return null;
  }
}

/**
 * Resolves the initial interface language globally:
 * 1. Explicit ?lang= query param (if present)
 * 2. User's manual flag choice stored in localStorage ('kmc_lang')
 * 3. Visitor's device/country browser locales (navigator.languages / navigator.language),
 *    defaulting international countries outside pt/es/ca to English ('en').
 */
export function detectGlobalPreferredLanguage(): LangCode {
  const urlLang = getUrlLangParam();
  if (urlLang) return urlLang;

  const saved = lsGet('kmc_lang');
  if (saved === 'pt' || saved === 'es' || saved === 'en' || saved === 'ca') {
    return saved;
  }

  if (typeof navigator !== 'undefined') {
    const candidates = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ].filter(Boolean);

    for (const candidate of candidates) {
      const mapped = normalizeBrowserLangTag(candidate);
      if (mapped) return mapped;
    }

    // Any other country/language worldwide (fr, de, it, ja, nl, zh, etc.)
    if (candidates.length > 0) {
      return 'en';
    }
  }

  return 'pt';
}
