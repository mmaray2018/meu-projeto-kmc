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

export type SyncTableName =
  | 'voluntarios'
  | 'tarefas'
  | 'categoria'
  | 'mensagens'
  | 'horarios'
  | 'configuracoes';

export const ALL_SYNC_TABLES: SyncTableName[] = [
  'voluntarios',
  'tarefas',
  'categoria',
  'mensagens',
  'horarios',
  'configuracoes',
];

export const CORE_SYNC_TABLES: SyncTableName[] = [
  'voluntarios',
  'tarefas',
  'mensagens',
  'horarios',
];

const CLIENT_INSTANCE_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `kmc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const SYNC_CHANNEL_NAME = 'kmc-barcelona-live-sync';
const SYNC_LS_KEY = 'kmc_live_sync_pulse';
const GLOBAL_BROADCAST_TOPIC = 'kmc-global-sync-v2';

let globalBroadcastChannel: ReturnType<SupabaseClient['channel']> | null = null;
let globalBroadcastJoined = false;
let pendingBroadcastTables = new Set<SyncTableName | '*'>();
let broadcastFlushTimer: number | null = null;
const broadcastSyncListeners = new Set<(table?: SyncTableName) => void>();

function parseSyncTableName(raw: unknown): SyncTableName | undefined {
  if (
    raw === 'voluntarios' ||
    raw === 'tarefas' ||
    raw === 'categoria' ||
    raw === 'mensagens' ||
    raw === 'horarios' ||
    raw === 'configuracoes'
  ) {
    return raw;
  }
  return undefined;
}

function resetAndCreateGlobalBroadcastChannel() {
  if (typeof window === 'undefined') return null;
  if (globalBroadcastChannel) {
    try {
      void supabaseClient.removeChannel(globalBroadcastChannel);
    } catch {
      // Ignore cleanup error
    }
    globalBroadcastChannel = null;
    globalBroadcastJoined = false;
  }
  return ensureGlobalBroadcastChannel();
}

function ensureGlobalBroadcastChannel() {
  if (typeof window === 'undefined') return null;
  if (!globalBroadcastChannel) {
    globalBroadcastChannel = supabaseClient
      .channel(GLOBAL_BROADCAST_TOPIC, {
        config: {
          broadcast: { self: false, ack: false },
        },
      })
      .on('broadcast', { event: 'sync' }, (msg) => {
        const payload = (msg?.payload || {}) as { table?: unknown; sender?: unknown };
        if (payload.sender && payload.sender === CLIENT_INSTANCE_ID) return;
        const table = parseSyncTableName(payload.table);
        broadcastSyncListeners.forEach((cb) => {
          try {
            cb(table);
          } catch {
            // Ignore listener failure
          }
        });
      })
      .subscribe((status) => {
        globalBroadcastJoined = status === 'SUBSCRIBED';
        if (globalBroadcastJoined && pendingBroadcastTables.size > 0) {
          const queued = Array.from(pendingBroadcastTables);
          pendingBroadcastTables.clear();
          queued.forEach((tbl) => {
            void globalBroadcastChannel
              ?.send({
                type: 'broadcast',
                event: 'sync',
                payload: {
                  table: tbl,
                  ts: Date.now(),
                  sender: CLIENT_INSTANCE_ID,
                },
              })
              .catch(() => {});
          });
        }
      });
  }
  return globalBroadcastChannel;
}

function sendGlobalBroadcastPulse(table?: SyncTableName): void {
  if (typeof window === 'undefined') return;
  const target: SyncTableName | '*' = table || '*';
  pendingBroadcastTables.add(target);
  if (broadcastFlushTimer !== null) return;

  broadcastFlushTimer = window.setTimeout(() => {
    broadcastFlushTimer = null;
    const ch = ensureGlobalBroadcastChannel();
    if (!ch || !globalBroadcastJoined) return;
    const tables = Array.from(pendingBroadcastTables);
    pendingBroadcastTables.clear();
    tables.forEach((tbl) => {
      void ch
        .send({
          type: 'broadcast',
          event: 'sync',
          payload: {
            table: tbl,
            ts: Date.now(),
            sender: CLIENT_INSTANCE_ID,
          },
        })
        .catch(() => {});
    });
  }, 40);
}

export function broadcastSync(table?: SyncTableName): void {
  if (typeof window === 'undefined') return;
  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.postMessage({ ts: Date.now(), table: table || '*' });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel unavailability
  }
  try {
    window.localStorage.setItem(
      SYNC_LS_KEY,
      JSON.stringify({ ts: Date.now(), table: table || '*' })
    );
  } catch {
    // Ignore storage errors
  }
  sendGlobalBroadcastPulse(table);
}

export function subscribeToLocalSync(
  onSync: (table?: SyncTableName) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let ch: BroadcastChannel | null = null;
  const parseTable = (raw: unknown): SyncTableName | undefined => {
    if (
      raw === 'voluntarios' ||
      raw === 'tarefas' ||
      raw === 'categoria' ||
      raw === 'mensagens' ||
      raw === 'horarios' ||
      raw === 'configuracoes'
    ) {
      return raw;
    }
    return undefined;
  };
  try {
    if ('BroadcastChannel' in window) {
      ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.onmessage = (ev: MessageEvent<{ table?: unknown }>) => {
        onSync(parseTable(ev.data?.table));
      };
    }
  } catch {
    ch = null;
  }
  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== SYNC_LS_KEY) return;
    let table: SyncTableName | undefined;
    if (ev.newValue) {
      try {
        const parsed = JSON.parse(ev.newValue) as { table?: unknown };
        table = parseTable(parsed?.table);
      } catch {
        table = undefined;
      }
    }
    onSync(table);
  };
  window.addEventListener('storage', onStorage);
  return () => {
    try {
      ch?.close();
    } catch {
      // Ignore close error
    }
    window.removeEventListener('storage', onStorage);
  };
}

function supabaseHeaders(minimal = false): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: minimal ? 'return=minimal' : 'return=representation',
    'Cache-Control': 'no-cache',
  };
}

function isStatementTimeoutText(text: string): boolean {
  return (
    text.includes('57014') ||
    text.toLowerCase().includes('statement timeout') ||
    text.includes('504') ||
    text.includes('502')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export async function getTable<T>(
  table: string,
  timeoutMs = 10000,
  options?: { filterQuery?: string }
): Promise<T[]> {
  let lastErr: Error | null = null;
  const extraFilter = options?.filterQuery ? `&${options.filterQuery}` : '';
  const url = `${SUPABASE_URL}/rest/v1/${table}?select=*${extraFilter}&order=id.desc`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: supabaseHeaders(),
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        const txt = await res.text();
        if (attempt === 0 && isStatementTimeoutText(txt)) {
          lastErr = new Error(txt);
          await sleep(300);
          continue;
        }
        throw new Error(txt);
      }
      return (await res.json()) as T[];
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      if (attempt === 0 && isStatementTimeoutText(lastErr.message)) {
        await sleep(300);
        continue;
      }
      throw lastErr;
    } finally {
      window.clearTimeout(timer);
    }
  }
  throw lastErr || new Error(`Erro ao carregar ${table}`);
}

export async function getVolunteersTable(timeoutMs = 9500): Promise<Volunteer[]> {
  try {
    return await getTable<Volunteer>('voluntarios', timeoutMs);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTimeoutOrAbort =
      isStatementTimeoutText(msg) ||
      (err instanceof DOMException && err.name === 'AbortError') ||
      msg.toLowerCase().includes('abort');
    if (!isTimeoutOrAbort) {
      throw err;
    }

    // Fallback: fetch core columns without heavy `notas` column so a single poisoned row never breaks loading
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    let baseRows: Volunteer[] = [];
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/voluntarios?select=id,nome,funcao,telefone,whatsapp,email,data_entrada,data_saida,ativo,aprovado,status_aprovacao&order=id.desc`,
        { headers: supabaseHeaders(), cache: 'no-store', signal: controller.signal }
      );
      if (!res.ok) {
        throw new Error(await res.text());
      }
      baseRows = (await res.json()) as Volunteer[];
    } finally {
      window.clearTimeout(timer);
    }

    await Promise.allSettled(
      baseRows.slice(0, 30).map(async (row) => {
        if (row.id === undefined || row.id === null) return;
        const rowCtrl = new AbortController();
        const rowTimer = window.setTimeout(() => rowCtrl.abort(), 3200);
        try {
          const r = await fetch(
            `${SUPABASE_URL}/rest/v1/voluntarios?id=eq.${encodeURIComponent(String(row.id))}&select=id,notas`,
            { headers: supabaseHeaders(), cache: 'no-store', signal: rowCtrl.signal }
          );
          if (r.ok) {
            const arr = (await r.json()) as Array<{ id?: string | number; notas?: string | null }>;
            if (arr[0] && 'notas' in arr[0]) {
              row.notas = arr[0].notas ?? null;
            }
          }
        } catch {
          // Skip timed-out row notas while keeping core volunteer record intact
        } finally {
          window.clearTimeout(rowTimer);
        }
      })
    );
    return baseRows;
  }
}

export async function getConfiguracoesTable(
  _isAdmin: boolean,
  timeoutMs = 10000
): Promise<ConfigRow[]> {
  try {
    return await getTable<ConfigRow>('configuracoes', timeoutMs, {
      filterQuery:
        'chave=not.in.(voluntarios_historico_admin,ai_plan_templates,auto_renew_weekly_vols,kmc_admin_auth_hash,kmc_push_subscriptions)',
    });
  } catch {
    return getTable<ConfigRow>('configuracoes', timeoutMs);
  }
}

export async function getConfigKey(
  chave: string,
  timeoutMs = 15000
): Promise<ConfigRow | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/configuracoes?chave=eq.${encodeURIComponent(chave)}&select=id,chave,valor&order=id.desc&limit=1`,
        {
          headers: supabaseHeaders(),
          cache: 'no-store',
          signal: controller.signal,
        }
      );
      if (!res.ok) {
        const txt = await res.text();
        if (attempt === 0 && isStatementTimeoutText(txt)) {
          await sleep(350);
          continue;
        }
        throw new Error(txt);
      }
      const rows = (await res.json()) as ConfigRow[];
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt === 0 && isStatementTimeoutText(msg)) {
        await sleep(350);
        continue;
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  }
  return null;
}

async function getConfigRowId(chave: string, timeoutMs = 12000): Promise<string | number | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/configuracoes?chave=eq.${encodeURIComponent(chave)}&select=id&order=id.desc&limit=1`,
        {
          headers: supabaseHeaders(),
          cache: 'no-store',
          signal: controller.signal,
        }
      );
      if (!res.ok) {
        const txt = await res.text();
        if (attempt === 0 && isStatementTimeoutText(txt)) {
          await sleep(350);
          continue;
        }
        throw new Error(txt);
      }
      const rows = (await res.json()) as { id?: string | number }[];
      return Array.isArray(rows) && rows.length > 0 && rows[0].id !== undefined
        ? rows[0].id
        : null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt === 0 && isStatementTimeoutText(msg)) {
        await sleep(350);
        continue;
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  }
  return null;
}

export async function postSeguro<T>(
  table: string,
  payload: Record<string, unknown>,
  options?: { minimal?: boolean; timeoutMs?: number }
): Promise<T[]> {
  let atual: Record<string, unknown> = { ...payload };
  let timeoutRetries = 0;
  const reqTimeoutMs = options?.timeoutMs ?? 12000;
  for (let tentativa = 0; tentativa < 12; tentativa++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), reqTimeoutMs);
    let res: Response;
    try {
      res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
        method: 'POST',
        headers: supabaseHeaders(options?.minimal),
        cache: 'no-store',
        body: JSON.stringify(atual),
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timer);
    }
    if (res.ok) {
      broadcastSync(parseSyncTableName(table));
      if (options?.minimal) return [] as T[];
      const text = await res.text();
      return text ? (JSON.parse(text) as T[]) : ([] as T[]);
    }
    const txt = await res.text();
    if (isStatementTimeoutText(txt) && timeoutRetries < 2) {
      timeoutRetries += 1;
      await sleep(400 * timeoutRetries);
      continue;
    }
    if (txt.includes('null value in column "id"') || txt.includes('23502')) {
      let maxId = 1;
      try {
        const resMax = await fetch(
          `${SUPABASE_URL}/rest/v1/${table}?select=id&order=id.desc&limit=1`,
          { headers: supabaseHeaders(), cache: 'no-store' }
        );
        if (resMax.ok) {
          const rows = (await resMax.json()) as { id?: number | string }[];
          if (rows.length && rows[0].id !== undefined) {
            maxId = (Number(rows[0].id) || 0) + 1;
          }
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
    throw new Error(
      isStatementTimeoutText(txt)
        ? 'O banco de dados demorou para responder (tempo limite excedido). Tente novamente em alguns segundos.'
        : txt
    );
  }
  throw new Error(`Não foi possível salvar em ${table}`);
}

export const postSeguroVol = postSeguro;

export async function patchSeguro<T>(
  table: string,
  id: string | number,
  payload: Record<string, unknown>,
  options?: { minimal?: boolean; timeoutMs?: number }
): Promise<T[]> {
  const atual: Record<string, unknown> = {
    ...payload,
    updated_at: new Date().toISOString(),
  };
  let timeoutRetries = 0;
  const reqTimeoutMs = options?.timeoutMs ?? 12000;
  for (let tentativa = 0; tentativa < 12; tentativa++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), reqTimeoutMs);
    let res: Response;
    try {
      res = await fetch(
        `${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(options?.minimal),
          cache: 'no-store',
          body: JSON.stringify(atual),
          signal: controller.signal,
        }
      );
    } finally {
      window.clearTimeout(timer);
    }
    if (res.ok) {
      broadcastSync(parseSyncTableName(table));
      if (options?.minimal) return [] as T[];
      const text = await res.text();
      return text ? (JSON.parse(text) as T[]) : ([] as T[]);
    }
    const txt = await res.text();
    if (isStatementTimeoutText(txt) && timeoutRetries < 2) {
      timeoutRetries += 1;
      await sleep(400 * timeoutRetries);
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
          return [] as T[];
        }
        continue;
      }
    }
    throw new Error(
      isStatementTimeoutText(txt)
        ? 'O banco de dados demorou para responder (tempo limite excedido). Tente novamente em alguns segundos.'
        : txt
    );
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
  const foundId = await getConfigRowId(chave).catch(() => null);
  if (foundId !== null) {
    await patchSeguro('configuracoes', foundId, { valor }, { minimal: true });
  } else {
    await postSeguro('configuracoes', { chave, valor, descricao: chave }, { minimal: true });
  }
}

export async function deleteRow(
  table: string,
  id: string | number,
  options?: { skipPlanCleanup?: boolean }
): Promise<void> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  let res: Response;
  try {
    res = await fetch(
      `${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(String(id))}`,
      {
        method: 'DELETE',
        headers: supabaseHeaders(true),
        cache: 'no-store',
        signal: controller.signal,
      }
    );
  } finally {
    window.clearTimeout(timer);
  }
  if (!res.ok) {
    throw new Error(await res.text());
  }
  if (table === 'tarefas' && !options?.skipPlanCleanup) {
    try {
      const row = await getConfigKey('ai_plannings').catch(() => null);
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
  broadcastSync(parseSyncTableName(table));
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(fr.error || new Error('Erro ao ler arquivo'));
    fr.readAsDataURL(file);
  });
}

async function loadBitmapOrImage(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // Ignore close error
          }
        },
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível decodificar a imagem selecionada'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function compressImageToJpegBlob(
  file: File,
  maxDimension = 960,
  quality = 0.82
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  let source: Awaited<ReturnType<typeof loadBitmapOrImage>> | null = null;
  try {
    source = await loadBitmapOrImage(file);
    const { width, height } = source;
    if (!width || !height) return null;
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    source.draw(ctx, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );
    return blob;
  } catch {
    return null;
  } finally {
    source?.cleanup();
  }
}

const MAX_COMPACT_DATA_URL_BYTES = 26000;
let storageUploadDeniedInSession = false;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(fr.error || new Error('Erro ao converter imagem'));
    fr.readAsDataURL(blob);
  });
}

export async function fileToCompactDataUrl(
  file: File,
  maxDimension = 300,
  quality = 0.68
): Promise<string> {
  const firstBlob = await compressImageToJpegBlob(file, maxDimension, quality);
  if (firstBlob) {
    const firstUrl = await blobToDataUrl(firstBlob);
    if (firstUrl.length <= MAX_COMPACT_DATA_URL_BYTES) {
      return firstUrl;
    }
    const smallerBlob = await compressImageToJpegBlob(
      file,
      Math.min(200, maxDimension),
      0.52
    );
    if (smallerBlob) {
      const smallerUrl = await blobToDataUrl(smallerBlob);
      if (smallerUrl.length <= MAX_COMPACT_DATA_URL_BYTES) {
        return smallerUrl;
      }
    }
    const microBlob = await compressImageToJpegBlob(file, 150, 0.45);
    if (microBlob) {
      const microUrl = await blobToDataUrl(microBlob);
      if (microUrl.length <= MAX_COMPACT_DATA_URL_BYTES) {
        return microUrl;
      }
    }
  }
  if (file.size <= 18000 && file.type.startsWith('image/')) {
    return readFileAsDataUrl(file);
  }
  return '';
}

function sanitizeStorageFileName(rawName: string, forceJpg = false): string {
  const ascii = String(rawName || 'foto.jpg')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  const cleaned = ascii.replace(/^_+|_+$/g, '') || 'foto.jpg';
  if (!forceJpg) return cleaned;
  const stem = cleaned.replace(/\.[^.]+$/, '') || 'foto';
  return `${stem}.jpg`;
}

export async function uploadFoto(file: File, allowDataUrlFallback = false): Promise<string> {
  if (allowDataUrlFallback && storageUploadDeniedInSession) {
    return fileToCompactDataUrl(file, 300, 0.68);
  }
  try {
    const compressedBlob = await compressImageToJpegBlob(file, 960, 0.8);
    const uploadBody: Blob = compressedBlob || file;
    const safeName = sanitizeStorageFileName(file.name || 'foto.jpg', Boolean(compressedBlob));
    const nomeArquivo = `${Date.now()}-${safeName}`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    let res: Response;
    try {
      res = await fetch(`${SUPABASE_URL}/storage/v1/object/fotos/${nomeArquivo}`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          'Content-Type': compressedBlob ? 'image/jpeg' : file.type || 'image/jpeg',
          'x-upsert': 'true',
        },
        body: uploadBody,
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timer);
    }
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        storageUploadDeniedInSession = true;
      }
      throw new Error(await res.text());
    }
    const url = `${SUPABASE_URL}/storage/v1/object/public/fotos/${nomeArquivo}`;
    void postSeguro(
      'arquivos',
      {
        nome_original: file.name,
        nome_arquivo: nomeArquivo,
        tipo: 'foto',
        bucket: 'fotos',
        caminho: nomeArquivo,
        url_publica: url,
        tamanho_bytes: uploadBody.size,
      },
      { minimal: true }
    ).catch(() => {});
    return url;
  } catch (err) {
    if (allowDataUrlFallback) {
      return fileToCompactDataUrl(file, 300, 0.68);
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

export async function uploadAudioFile(file: File): Promise<string | null> {
  try {
    const cleanName = String(file.name || `sound-${Date.now()}.mp3`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `audio/${Date.now()}-${cleanName}`;
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/fotos/${storagePath}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': file.type || 'audio/mpeg',
        'x-upsert': 'true',
      },
      body: file,
    });
    if (!res.ok) {
      return null;
    }
    return `${SUPABASE_URL}/storage/v1/object/public/fotos/${storagePath}`;
  } catch {
    return null;
  }
}

export function isPendenteVol(v?: Volunteer | null): boolean {
  if (!v) return false;
  if (v.status_aprovacao === 'pendente') return true;
  if (v.aprovado === false) return true;
  if (String(v.notas || '').includes('PENDENTE_APROVACAO')) return true;
  return false;
}

export interface RealtimeSubscriptionHandle {
  unsubscribe: () => void;
  ensureConnected: () => void;
}

export function subscribeToRealtimeChanges(
  onChange: (table?: SyncTableName) => void,
  onStatusChange?: (connected: boolean) => void
): RealtimeSubscriptionHandle {
  let disposed = false;
  let reconnectTimer: number | null = null;
  let retryDelayMs = 1500;
  let dbChannel: ReturnType<SupabaseClient['channel']> | null = null;

  broadcastSyncListeners.add(onChange);
  ensureGlobalBroadcastChannel();

  const clearReconnect = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (disposed || reconnectTimer !== null) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const wait = retryDelayMs;
    retryDelayMs = Math.min(8000, Math.round(retryDelayMs * 1.6));
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      if (disposed) return;
      connectDbChannel();
      resetAndCreateGlobalBroadcastChannel();
    }, wait);
  };

  const connectDbChannel = () => {
    if (disposed) return;
    if (dbChannel) {
      try {
        void supabaseClient.removeChannel(dbChannel);
      } catch {
        // Ignore removeChannel error
      }
      dbChannel = null;
    }

    dbChannel = supabaseClient
      .channel(`kmc-unified-realtime-${Date.now().toString(36)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'voluntarios' }, () =>
        onChange('voluntarios')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tarefas' }, () =>
        onChange('tarefas')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categoria' }, () =>
        onChange('categoria')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mensagens' }, () =>
        onChange('mensagens')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'horarios' }, () =>
        onChange('horarios')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'configuracoes' }, () =>
        onChange('configuracoes')
      )
      .subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          retryDelayMs = 1500;
          clearReconnect();
          onStatusChange?.(true);
        } else if (
          status === 'TIMED_OUT' ||
          status === 'CHANNEL_ERROR' ||
          status === 'CLOSED'
        ) {
          onStatusChange?.(false);
          scheduleReconnect();
        }
      });
  };

  connectDbChannel();

  const ensureConnected = () => {
    if (disposed) return;
    const dbState = (dbChannel as unknown as { state?: string } | null)?.state;
    if (!dbChannel || (dbState !== 'joined' && dbState !== 'joining')) {
      retryDelayMs = 1500;
      clearReconnect();
      connectDbChannel();
    }
    const bcState = (globalBroadcastChannel as unknown as { state?: string } | null)?.state;
    if (!globalBroadcastChannel || !globalBroadcastJoined || (bcState && bcState !== 'joined' && bcState !== 'joining')) {
      resetAndCreateGlobalBroadcastChannel();
    }
  };

  return {
    unsubscribe: () => {
      disposed = true;
      clearReconnect();
      broadcastSyncListeners.delete(onChange);
      if (dbChannel) {
        void supabaseClient.removeChannel(dbChannel);
        dbChannel = null;
      }
    },
    ensureConnected,
  };
}
