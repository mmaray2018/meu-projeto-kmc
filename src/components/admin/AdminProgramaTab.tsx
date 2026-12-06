import React, { useEffect, useState } from 'react';
import { Calendar, RotateCcw, Save } from 'lucide-react';
import type { Conteudos, LangCode, ProgramaSemanal } from '../../types';
import { PROGRAMA_PADRAO } from '../../constants/programa';
import { upsertConfigKey } from '../../services/supabase';

interface AdminProgramaTabProps {
  conteudos: Conteudos;
  lang?: LangCode;
  onReload: () => Promise<void>;
}

const PROG_TRAD: Record<
  LangCode,
  {
    title: string;
    subtitle: string;
    resetBtn: string;
    saveBtn: string;
    savingBtn: string;
    savedMsg: string;
    saveErr: string;
    resetMsg: string;
    tableTitle: string;
    tableHint: string;
  }
> = {
  pt: {
    title: 'Programa Semanal',
    subtitle: 'Calendário semanal oficial sincronizado em tempo real com o app do voluntário.',
    resetBtn: 'Restaurar modelo',
    saveBtn: 'Salvar Programa',
    savingBtn: 'Salvando...',
    savedMsg: '✅ Programa Semanal salvo e publicado.',
    saveErr: 'Erro ao salvar o programa.',
    resetMsg: 'Modelo padrão restaurado. Clique em "Salvar Programa" para publicar.',
    tableTitle: '📅 Tabela Editável da Semana',
    tableHint:
      'Clique em qualquer célula para editar diretamente e depois clique em Salvar Programa. Células com PF / PFM ficam escuras e refeições (comida/cena) ficam em cinza claro.',
  },
  es: {
    title: 'Programa Semanal',
    subtitle: 'Calendario semanal oficial sincronizado en tiempo real con la app del voluntario.',
    resetBtn: 'Restaurar modelo',
    saveBtn: 'Guardar Programa',
    savingBtn: 'Guardando...',
    savedMsg: '✅ Programa Semanal guardado y publicado.',
    saveErr: 'Error al guardar el programa.',
    resetMsg: 'Modelo predeterminado restaurado. Haz clic en "Guardar Programa" para publicar.',
    tableTitle: '📅 Tabla Editable de la Semana',
    tableHint:
      'Haz clic en cualquier celda para editar directamente y luego pulsa Guardar Programa. Las celdas con PF / PFM se muestran oscuras y las comidas (comida/cena) en gris claro.',
  },
  en: {
    title: 'Weekly Programme',
    subtitle: 'Official weekly calendar synced in real time with the volunteer app.',
    resetBtn: 'Reset template',
    saveBtn: 'Save Programme',
    savingBtn: 'Saving...',
    savedMsg: '✅ Weekly Programme saved and published.',
    saveErr: 'Error saving programme.',
    resetMsg: 'Default template restored. Click "Save Programme" to publish.',
    tableTitle: '📅 Editable Weekly Table',
    tableHint:
      'Click any cell to edit directly, then click Save Programme. Cells with PF / PFM appear dark and meals (comida/cena) appear light grey.',
  },
  ca: {
    title: 'Programa Setmanal',
    subtitle: 'Calendari setmanal oficial sincronitzat en temps real amb l’app del voluntari.',
    resetBtn: 'Restaura el model',
    saveBtn: 'Desa el Programa',
    savingBtn: 'Desant...',
    savedMsg: '✅ Programa Setmanal desat i publicat.',
    saveErr: 'Error en desar el programa.',
    resetMsg: 'Model predeterminat restaurat. Fes clic a "Desa el Programa" per publicar-lo.',
    tableTitle: '📅 Taula Editable de la Setmana',
    tableHint:
      'Fes clic a qualsevol cel·la per editar-la directament i després prem Desa el Programa. Les cel·les amb PF / PFM es mostren fosques i els àpats (comida/cena) en gris clar.',
  },
};

function clonePadrao(): ProgramaSemanal {
  return JSON.parse(JSON.stringify(PROGRAMA_PADRAO)) as ProgramaSemanal;
}

function getProgFromConteudos(conteudos: Conteudos): ProgramaSemanal {
  try {
    if (conteudos.programa_semanal) {
      const parsed = JSON.parse(conteudos.programa_semanal) as ProgramaSemanal;
      if (parsed && Array.isArray(parsed.headers) && Array.isArray(parsed.rows)) {
        return parsed;
      }
    }
  } catch {
    // Fallback
  }
  return clonePadrao();
}

function getCellClass(txt: string): string {
  const s = (txt || '').trim().toLowerCase();
  if (s.startsWith('comida') || s.startsWith('cena')) {
    return 'bg-[#EFECE6] font-bold italic text-[#1E2E2E]';
  }
  if (s.includes('pfm') || (s.includes('19.30h') && s.includes('pf'))) {
    return 'bg-[#2B4649] font-bold text-white';
  }
  if (s === 'esteve' || s === 'joaquin' || s === 'nacho') {
    return 'bg-white font-extrabold text-[#1E2E2E]';
  }
  return 'bg-white text-[#1E2E2E]';
}

export const AdminProgramaTab: React.FC<AdminProgramaTabProps> = ({
  conteudos,
  lang = 'pt',
  onReload,
}) => {
  const pt = PROG_TRAD[lang] || PROG_TRAD.pt;
  const [progData, setProgData] = useState<ProgramaSemanal>(() =>
    getProgFromConteudos(conteudos)
  );
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    setProgData(getProgFromConteudos(conteudos));
  }, [conteudos.programa_semanal]);

  const updateHeader = (colIdx: number, field: 'dia' | 'data', value: string) => {
    setProgData((prev) => ({
      ...prev,
      headers: prev.headers.map((h, i) => (i === colIdx ? { ...h, [field]: value } : h)),
    }));
  };

  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    setProgData((prev) => ({
      ...prev,
      rows: prev.rows.map((r, ri) =>
        ri === rowIdx ? r.map((c, ci) => (ci === colIdx ? value : c)) : r
      ),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const json = JSON.stringify(progData);
      const txt =
        progData.headers.map((h) => `${h.dia} ${h.data}`).join(' | ') +
        '\n' +
        progData.rows.map((r) => r.join(' | ')).join('\n');
      try {
        localStorage.setItem('kmc_programa_semanal', json);
      } catch {
        // Ignore storage error
      }
      await upsertConfigKey('programa_semanal', json);
      await upsertConfigKey('programa', txt);
      setStatus({
        ok: true,
        msg: pt.savedMsg,
      });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : pt.saveErr}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setProgData(clonePadrao());
    setStatus({
      ok: true,
      msg: pt.resetMsg,
    });
  };

  return (
    <div className="space-y-5">
      <div className="kmc-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[#528e9b]/35 border-t-[3px] border-t-[#528e9b] p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#528e9b]/35 bg-[#528e9b]/12 text-[#528e9b]">
            <Calendar className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#1E2E2E]">{pt.title}</h2>
            <p className="text-xs text-[#5A6E71]">{pt.subtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3.5 text-xs font-medium text-[#1E2E2E] transition-colors hover:border-[#528e9b]/50 hover:bg-[#FAF6F0]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#5A6E71]" />
            <span>{pt.resetBtn}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#528e9b] px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#437884] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? pt.savingBtn : pt.saveBtn}</span>
          </button>
        </div>
      </div>

      <div className="kmc-glass rounded-2xl border-[#528e9b]/30 p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-[#1E2E2E]">
          {pt.tableTitle.replace(/^📅\s*/u, '')}
        </h3>
        <p className="mt-1 text-xs text-[#5A6E71]">{pt.tableHint}</p>

        <div className="mt-3 overflow-x-auto rounded-xl border border-[#528e9b]/30">
          <table className="w-full min-w-[760px] border-collapse text-center text-xs">
            <thead>
              <tr>
                {progData.headers.map((h, ci) => (
                  <th
                    key={ci}
                    className="border border-white/25 bg-[#528e9b] px-1.5 py-2 align-top text-white"
                  >
                    <input
                      type="text"
                      value={h.dia}
                      onChange={(e) => updateHeader(ci, 'dia', e.target.value)}
                      className="w-full bg-transparent text-center text-xs font-semibold text-white uppercase focus:bg-white/20 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={h.data}
                      onChange={(e) => updateHeader(ci, 'data', e.target.value)}
                      className="mt-0.5 w-full bg-transparent text-center font-mono text-[11px] font-medium text-white/85 focus:bg-white/20 focus:outline-none"
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {progData.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`border border-[#E6DDD6] p-1 align-middle ${getCellClass(cell)}`}
                    >
                      <textarea
                        rows={Math.max(1, (cell || '').split('\n').length)}
                        value={cell}
                        onChange={(e) => updateCell(ri, ci, e.target.value)}
                        className="w-full resize-none bg-transparent text-center text-xs leading-snug focus:bg-[#EBF4F6]/60 focus:text-[#1E2E2E] focus:outline-none"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {status && (
          <div
            className={`mt-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              status.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {status.msg}
          </div>
        )}
      </div>
    </div>
  );
};
