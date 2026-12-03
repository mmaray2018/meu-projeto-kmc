import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AiPlanningCardData, ConfigRow, Task, Volunteer } from '../types';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL?.trim() || 'https://olxjethiofxiqsdlaoij.supabase.co';
export const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  'sb_publishable_idDGIXx_oeNNrVQqOD7pbA_R77fVuCc';

export const supabaseClient: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
  realtime: { params: { eventsPerSecond: 10 } },
});

function supabaseHeaders(): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
    'Cache-Control': 'no-cache',
  };
}

export async function getTable<T>(table: string, timeoutMs = 10000): Promise<T[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*&order=id.desc`, {
      headers: supabaseHeaders(),
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(await res.text());
    }
    return (await res.json()) as T[];
  } finally {
    window.clearTimeout(timer);
  }
}

export async function postSeguro<T>(
  table: string,
  payload: Record<string, unknown>
): Promise<T[]> {
  let atual: Record<string, unknown> = { ...payload };
  for (let tentativa = 0; tentativa < 12; tentativa++) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
      method: 'POST',
      headers: supabaseHeaders(),
      cache: 'no-store',
      body: JSON.stringify(atual),
    });
    if (res.ok) {
      return (await res.json()) as T[];
    }
    const txt = await res.text();
    if (txt.includes('null value in column "id"') || txt.includes('23502')) {
      let maxId = 1;
      try {
        const all = await getTable<{ id?: number | string }>(table);
        if (all.length) {
          maxId = Math.max(...all.map((x) => Number(x.id) || 0)) + 1;
        }
      } catch {
        // Keep maxId = 1
      }
      atual = { ...atual, id: maxId };
      continue;
    }
    const match =
      txt.match(/Could not find the '([^']+)' column/) ||
      txt.match(/column[^"]*?"([^"]+)"/i);
    if (match) {
      const col = match[1];
      if (col in atual) {
        const valor = atual[col];
        delete atual[col];
        if (
          valor !== null &&
          valor !== undefined &&
          valor !== '' &&
          col !== 'notas' &&
          Object.prototype.hasOwnProperty.call(atual, 'notas')
        ) {
          atual.notas = `${atual.notas ? `${String(atual.notas)} | ` : ''}${col}:${String(valor)}`;
        }
        if (Object.keys(atual).length === 0) {
          throw new Error(`Tabela ${table} sem colunas compatíveis`);
        }
        continue;
      }
    }
    throw new Error(txt);
  }
  throw new Error(`Não foi possível salvar em ${table}`);
}

export const postSeguroVol = postSeguro;

export async function patchSeguro<T>(
  table: string,
  id: string | number,
  payload: Record<string, unknown>
): Promise<T[]> {
  const atual: Record<string, unknown> = {
    ...payload,
    updated_at: new Date().toISOString(),
  };
  for (let tentativa = 0; tentativa < 12; tentativa++) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}`,
      {
        method: 'PATCH',
        headers: supabaseHeaders(),
        cache: 'no-store',
        body: JSON.stringify(atual),
      }
    );
    if (res.ok) {
      return (await res.json()) as T[];
    }
    const txt = await res.text();
    const match =
      txt.match(/Could not find the '([^']+)' column/) ||
      txt.match(/column[^"]*?"([^"]+)"/i);
    if (match) {
      const col = match[1];
      if (col in atual) {
        const valor = atual[col];
        delete atual[col];
        if (
          valor !== null &&
          valor !== undefined &&
          valor !== '' &&
          col !== 'notas' &&
          Object.prototype.hasOwnProperty.call(atual, 'notas')
        ) {
          atual.notas = `${atual.notas ? `${String(atual.notas)} | ` : ''}${col}:${String(valor)}`;
        }
        if (Object.keys(atual).length === 0) {
          return [] as T[];
        }
        continue;
      }
    }
    throw new Error(txt);
  }
  throw new Error(`Não foi possível atualizar ${table}`);
}

export async function patchTarefa(
  id: string | number,
  payload: { status: string; concluida: boolean }
): Promise<Task> {
  const rows = await patchSeguro<Task>('tarefas', id, payload);
  if (Array.isArray(rows) && rows.length > 0) {
    return rows[0];
  }
  return {
    id,
    titulo: '',
    status: payload.status,
    concluida: payload.concluida,
  };
}

export async function upsertConfigKey(chave: string, valor: string): Promise<void> {
  const existing = await getTable<ConfigRow>('configuracoes').catch(() => []);
  const found = existing.find((r) => r.chave === chave);
  if (found && found.id !== undefined) {
    await patchSeguro('configuracoes', found.id, { valor });
  } else {
    await postSeguro('configuracoes', { chave, valor, descricao: chave });
  }
}

export async function deleteRow(table: string, id: string | number): Promise<void> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}`,
    {
      method: 'DELETE',
      headers: supabaseHeaders(),
      cache: 'no-store',
    }
  );
  if (!res.ok) {
    throw new Error(await res.text());
  }
  if (table === 'tarefas') {
    try {
      const cfg = await getTable<ConfigRow>('configuracoes').catch(() => []);
      const row = cfg.find((r) => r.chave === 'ai_plannings');
      if (row?.valor) {
        const list = JSON.parse(row.valor) as AiPlanningCardData[];
        if (Array.isArray(list)) {
          let changed = false;
          const updated = list
            .map((plan) => {
              const steps = Array.isArray(plan.steps) ? plan.steps : [];
              const kept = steps.filter((st) => String(st.taskId ?? '') !== String(id));
              if (kept.length !== steps.length) changed = true;
              return { ...plan, steps: kept };
            })
            .filter((plan) => plan.steps.length > 0);
          if (changed) {
            await upsertConfigKey('ai_plannings', JSON.stringify(updated.slice(0, 40)));
          }
        }
      }
    } catch {
      // Ignore secondary cleanup error
    }
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(fr.error || new Error('Erro ao ler arquivo'));
    fr.readAsDataURL(file);
  });
}

export async function uploadFoto(file: File, allowDataUrlFallback = false): Promise<string> {
  try {
    const nomeArquivo = `${Date.now()}-${String(file.name || 'foto.jpg').replace(/\s/g, '_')}`;
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/fotos/${nomeArquivo}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': file.type || 'image/jpeg',
        'x-upsert': 'true',
      },
      body: file,
    });
    if (!res.ok) {
      throw new Error(await res.text());
    }
    const url = `${SUPABASE_URL}/storage/v1/object/public/fotos/${nomeArquivo}`;
    try {
      await postSeguro('arquivos', {
        nome_original: file.name,
        nome_arquivo: nomeArquivo,
        tipo: 'foto',
        bucket: 'fotos',
        caminho: nomeArquivo,
        url_publica: url,
        tamanho_bytes: file.size,
      });
    } catch {
      // Optional log in arquivos table
    }
    return url;
  } catch (err) {
    if (allowDataUrlFallback) {
      return readFileAsDataUrl(file);
    }
    throw err;
  }
}

export async function uploadFotoVol(file: File): Promise<string> {
  return uploadFoto(file, true);
}

export async function uploadAiPlanImage(blob: Blob, filename: string): Promise<string> {
  const cleanName = String(filename || `plan-${Date.now()}.png`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `ai-plans/${Date.now()}-${cleanName}`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/fotos/${storagePath}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': blob.type || 'image/png',
      'x-upsert': 'true',
    },
    body: blob,
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return `${SUPABASE_URL}/storage/v1/object/public/fotos/${storagePath}`;
}

export function isPendenteVol(v?: Volunteer | null): boolean {
  if (!v) return false;
  if (v.status_aprovacao === 'pendente') return true;
  if (v.aprovado === false) return true;
  if (String(v.notas || '').includes('PENDENTE_APROVACAO')) return true;
  return false;
}

export function subscribeToRealtimeChanges(onChange: () => void): () => void {
  const channel = supabaseClient
    .channel('kmc-unified-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'voluntarios' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tarefas' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'categoria' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'mensagens' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'horarios' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracoes' }, onChange)
    .subscribe();

  return () => {
    void supabaseClient.removeChannel(channel);
  };
}
