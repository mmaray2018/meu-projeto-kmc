import React, { useEffect, useState } from 'react';
import { Calendar, RotateCcw, Save } from 'lucide-react';
import type { Conteudos, ProgramaSemanal } from '../../types';
import { PROGRAMA_PADRAO } from '../../constants/programa';
import { upsertConfigKey } from '../../services/supabase';

interface AdminProgramaTabProps {
  conteudos: Conteudos;
  onReload: () => Promise<void>;
}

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
    return 'bg-[#EAEAEA] font-bold italic text-[#1E2E2E]';
  }
  if (s.includes('pfm') || (s.includes('19.30h') && s.includes('pf'))) {
    return 'bg-[#666666] font-bold text-white';
  }
  if (s === 'esteve' || s === 'joaquin' || s === 'nacho') {
    return 'bg-white font-extrabold text-[#1E2E2E]';
  }
  return 'bg-white text-[#1E2E2E]';
}

export const AdminProgramaTab: React.FC<AdminProgramaTabProps> = ({
  conteudos,
  onReload,
}) => {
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
        msg: '✅ SALVOU! Programa Semanal guardado e publicado para os Voluntários.',
      });
      await onReload();
    } catch (err) {
      setStatus({
        ok: false,
        msg: `❌ ${err instanceof Error ? err.message : 'Erro ao guardar programa.'}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setProgData(clonePadrao());
    setStatus({
      ok: true,
      msg: 'Modelo padrão da foto reposto. Clique em Guardar Programa para publicar.',
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6DDD6] border-l-4 border-l-[#31B9B0] bg-gradient-to-br from-white to-[#EFFBFB] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#99F6E4] bg-[#EFFBFB] text-[#0F766E]">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1E2E2E]">Programa Semanal</h2>
            <p className="text-xs text-[#5A6E71]">
              Calendário semanal oficial sincronizado em tempo real com o app do voluntário.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-white px-3.5 py-2 text-xs font-bold text-[#1E2E2E] hover:bg-[#FFFBF2]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Repor modelo</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#3E7480] px-4 py-2 text-xs font-bold text-white hover:bg-[#325f69] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'A guardar...' : 'Guardar Programa'}</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E6DDD6] border-t-4 border-t-[#3E7480] bg-white p-4 sm:p-5">
        <h3 className="text-base font-bold text-[#3E7480]">📅 Tabela Editável da Semana</h3>
        <p className="mt-1 text-xs text-[#5A6E71]">
          Clique em qualquer célula para editar diretamente e depois clique em Guardar Programa.
          Células com PF / PFM ficam escuras e refeições (comida/cena) ficam cinzentas claras.
        </p>

        <div className="mt-3 overflow-x-auto rounded-xl border border-[#E6DDD6]">
          <table className="w-full min-w-[760px] border-collapse text-center text-xs">
            <thead>
              <tr>
                {progData.headers.map((h, ci) => (
                  <th
                    key={ci}
                    className="border border-white bg-[#555555] px-1.5 py-2 align-top text-white"
                  >
                    <input
                      type="text"
                      value={h.dia}
                      onChange={(e) => updateHeader(ci, 'dia', e.target.value)}
                      className="w-full bg-transparent text-center text-xs font-extrabold text-white uppercase focus:bg-white/20 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={h.data}
                      onChange={(e) => updateHeader(ci, 'data', e.target.value)}
                      className="mt-0.5 w-full bg-transparent text-center text-[11px] font-semibold text-white/90 focus:bg-white/20 focus:outline-none"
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
                      className={`border border-[#DCDCDC] p-1 align-middle ${getCellClass(cell)}`}
                    >
                      <textarea
                        rows={Math.max(1, (cell || '').split('\n').length)}
                        value={cell}
                        onChange={(e) => updateCell(ri, ci, e.target.value)}
                        className="w-full resize-none bg-transparent text-center text-xs leading-snug focus:bg-[#EAF2F4]/60 focus:text-[#1E2E2E] focus:outline-none"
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
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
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
