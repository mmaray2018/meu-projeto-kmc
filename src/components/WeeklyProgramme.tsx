import React, { useEffect, useMemo, useState } from 'react';
import { Calendar } from 'lucide-react';
import type { Conteudos, LangCode, ProgramaSemanal } from '../types';
import type { TranslationKeys } from '../i18n/translations';
import { PROGRAMA_PADRAO } from '../constants/programa';
import { translateDayLabelFallback } from '../utils/planI18n';
import {
  getCachedRealtimeTranslation,
  hasCachedRealtimeTranslation,
  requestRealtimeTranslations,
} from '../utils/realtimeTranslate';
import { lsGet } from '../utils/storage';

interface WeeklyProgrammeProps {
  conteudos: Conteudos;
  lang?: LangCode;
  t: (key: TranslationKeys) => string;
}

function getCellVariant(txt: string): 'meal' | 'dark' | 'name' | 'default' {
  const s = (txt || '').trim().toLowerCase();
  if (s.startsWith('comida') || s.startsWith('cena')) return 'meal';
  if (
    s.includes('pfm') ||
    s === '19.30h\npf' ||
    (s.includes('19.30h') && s.includes('pf'))
  ) {
    return 'dark';
  }
  if (s === 'esteve' || s === 'joaquin' || s === 'nacho') return 'name';
  return 'default';
}

function localizeMealInstant(cell: string, lang: LangCode): string {
  const clean = cell.trim();
  const lower = clean.toLowerCase();
  if (lower.startsWith('comida')) {
    const label = lang === 'pt' ? 'Almoço' : lang === 'en' ? 'Lunch' : lang === 'ca' ? 'Dinar' : 'Comida';
    return clean.replace(/^comida/i, label);
  }
  if (lower.startsWith('cena')) {
    const label = lang === 'pt' ? 'Jantar' : lang === 'en' ? 'Dinner' : lang === 'ca' ? 'Sopar' : 'Cena';
    return clean.replace(/^cena/i, label);
  }
  return cell;
}

function shouldBatchTranslateCell(cell: string): boolean {
  const clean = cell.trim();
  if (!clean || clean.length < 4) return false;
  const variant = getCellVariant(clean);
  if (variant === 'name' || variant === 'meal') return false;
  // Skip short acronyms like PFM, PF, PGB or pure times
  if (/^[A-Z0-9\s.:h/-]{1,12}$/.test(clean)) return false;
  return true;
}

export const WeeklyProgramme: React.FC<WeeklyProgrammeProps> = ({
  conteudos,
  lang = 'pt',
  t,
}) => {
  const [rtTick, setRtTick] = useState(0);

  const data = useMemo<ProgramaSemanal>(() => {
    try {
      if (conteudos.programa_semanal) {
        const parsed = JSON.parse(conteudos.programa_semanal) as ProgramaSemanal;
        if (parsed && Array.isArray(parsed.headers) && Array.isArray(parsed.rows)) {
          return parsed;
        }
      }
    } catch {
      // Fallback below
    }
    try {
      const cached = lsGet('kmc_programa_semanal');
      if (cached) {
        const parsed = JSON.parse(cached) as ProgramaSemanal;
        if (parsed && Array.isArray(parsed.headers) && Array.isArray(parsed.rows)) {
          return parsed;
        }
      }
    } catch {
      // Fallback below
    }
    return PROGRAMA_PADRAO;
  }, [conteudos.programa_semanal]);

  const translatableCells = useMemo(() => {
    const items: string[] = [];
    data.rows.forEach((row) => {
      row.forEach((cell) => {
        if (shouldBatchTranslateCell(cell)) {
          items.push(cell.trim());
        }
      });
    });
    return items;
  }, [data]);

  const cellsSignature = translatableCells.join('\n');

  useEffect(() => {
    if (translatableCells.length === 0) return;
    let active = true;
    void requestRealtimeTranslations(translatableCells, lang).then((res) => {
      if (active && Object.keys(res).length > 0) {
        setRtTick((n) => n + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [lang, cellsSignature, translatableCells]);

  void rtTick;

  return (
    <section
      id="section-programa"
      className="kmc-glass rounded-2xl border-[#528e9b]/35 border-t-[3px] border-t-[#528e9b] p-4 sm:p-5"
    >
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#528e9b]/35 bg-[#528e9b]/12 text-[#528e9b]">
          <Calendar className="h-4 w-4 shrink-0" />
        </div>
        <h2 className="text-base font-semibold text-[#1E2E2E]">{t('programaTitle')}</h2>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#528e9b]/30">
        <table className="w-full min-w-[740px] border-collapse text-center text-xs sm:text-[13px]">
          <thead>
            <tr>
              {data.headers.map((h, idx) => (
                <th
                  key={`${h.dia}-${idx}`}
                  className="border border-white/25 bg-[#528e9b] px-2 py-2.5 font-semibold leading-tight text-white"
                >
                  <div className="uppercase drop-shadow-[0_1px_1px_rgba(15,38,43,0.18)]">
                    {translateDayLabelFallback(h.dia, lang)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] font-medium text-white/90 tabular-nums">
                    {h.data}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => {
                  const variant = getCellVariant(cell);
                  const cellClasses =
                    variant === 'meal'
                      ? 'bg-[#EFECE6] font-semibold italic text-[#1E2E2E]'
                      : variant === 'dark'
                      ? 'bg-[#2B4649] font-semibold text-white'
                      : variant === 'name'
                      ? 'bg-white font-bold text-[#1E2E2E]'
                      : 'bg-white/95 text-[#1E2E2E]';

                  const displayCell =
                    variant === 'meal'
                      ? localizeMealInstant(cell, lang)
                      : shouldBatchTranslateCell(cell) && hasCachedRealtimeTranslation(cell, lang)
                      ? getCachedRealtimeTranslation(cell, lang)
                      : cell;

                  return (
                    <td
                      key={cIdx}
                      className={`min-h-[40px] whitespace-pre-wrap border border-[#E6DDD6] px-2 py-2 align-middle leading-snug tabular-nums ${cellClasses}`}
                    >
                      {displayCell}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
