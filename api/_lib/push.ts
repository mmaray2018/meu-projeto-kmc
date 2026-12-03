import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import type * as WebPush from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof WebPush;

const DATA_DIR = path.resolve(process.cwd(), '.data');
const VAPID_FILE = path.resolve(DATA_DIR, 'vapid-keys.json');
const SUBSCRIPTIONS_FILE = path.resolve(DATA_DIR, 'push-subscriptions.json');

const SUPABASE_URL =
  process.env.SUPABASE_URL?.trim() ||
  process.env.VITE_SUPABASE_URL?.trim() ||
  'https://olxjethiofxiqsdlaoij.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim() ||
  process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  'sb_publishable_idDGIXx_oeNNrVQqOD7pbA_R77fVuCc';
const PUSH_CONFIG_KEY = 'kmc_push_subscriptions';

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  volunteerId: string;
  volunteerName: string;
  volunteerNorm: string;
  updatedAt: string;
}

export function normalizeVolText(value?: string | null): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

let cachedVapid: VapidKeys | null = null;

export function getVapidKeys(): VapidKeys {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@kmcbarcelona.org';

  if (envPublic && envPrivate) {
    cachedVapid = { publicKey: envPublic, privateKey: envPrivate, subject };
    webpush.setVapidDetails(subject, envPublic, envPrivate);
    return cachedVapid;
  }

  if (cachedVapid) {
    return cachedVapid;
  }

  try {
    ensureDataDir();
    if (VAPID_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(
        fs.readFileSync(VAPID_FILE, 'utf8')
      ) as Partial<VapidKeys>;
      if (parsed.publicKey && parsed.privateKey) {
        cachedVapid = {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: parsed.subject || subject,
        };
        webpush.setVapidDetails(
          cachedVapid.subject,
          cachedVapid.publicKey,
          cachedVapid.privateKey
        );
        return cachedVapid;
      }
    }
  } catch {
    // Regenerate below if disk read failed
  }

  const generated = webpush.generateVAPIDKeys();
  cachedVapid = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
  };
  try {
    ensureDataDir();
    if (VAPID_FILE.startsWith(DATA_DIR + path.sep)) {
      fs.writeFileSync(VAPID_FILE, JSON.stringify(cachedVapid, null, 2), {
        mode: 0o600,
      });
    }
  } catch {
    // Keep in-memory VAPID keys if disk is read-only (e.g. Vercel)
  }
  webpush.setVapidDetails(
    cachedVapid.subject,
    cachedVapid.publicKey,
    cachedVapid.privateKey
  );
  return cachedVapid;
}

let memorySubscriptions: StoredPushSubscription[] = [];

function supabaseHeaders(): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
    'Cache-Control': 'no-cache',
  };
}

async function readSubscriptionsFromSupabase(): Promise<StoredPushSubscription[] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/configuracoes?chave=eq.${encodeURIComponent(
          PUSH_CONFIG_KEY
        )}&select=id,valor`,
        {
          headers: supabaseHeaders(),
          cache: 'no-store',
          signal: controller.signal,
        }
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as Array<{ id?: number | string; valor?: string }>;
      if (!Array.isArray(rows) || rows.length === 0) return [];
      const raw = rows[0]?.valor;
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StoredPushSubscription[]) : [];
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

async function writeSubscriptionsToSupabase(list: StoredPushSubscription[]): Promise<void> {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/configuracoes?chave=eq.${encodeURIComponent(
        PUSH_CONFIG_KEY
      )}&select=id`,
      { headers: supabaseHeaders(), cache: 'no-store' }
    );
    if (!res.ok) return;
    const rows = (await res.json()) as Array<{ id?: number | string }>;
    const existingId = Array.isArray(rows) && rows[0]?.id !== undefined ? rows[0].id : null;
    const valor = JSON.stringify(list);
    if (existingId !== null) {
      await fetch(
        `${SUPABASE_URL}/rest/v1/configuracoes?id=eq.${encodeURIComponent(String(existingId))}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(),
          body: JSON.stringify({ valor, updated_at: new Date().toISOString() }),
        }
      );
    } else {
      await fetch(`${SUPABASE_URL}/rest/v1/configuracoes`, {
        method: 'POST',
        headers: supabaseHeaders(),
        body: JSON.stringify({
          chave: PUSH_CONFIG_KEY,
          valor,
          descricao: PUSH_CONFIG_KEY,
        }),
      });
    }
  } catch {
    // Ignore Supabase push persistence errors and keep local fallback
  }
}

export async function readSubscriptions(): Promise<StoredPushSubscription[]> {
  const remote = await readSubscriptionsFromSupabase();
  if (remote !== null) {
    memorySubscriptions = remote;
    return remote;
  }

  try {
    ensureDataDir();
    if (
      SUBSCRIPTIONS_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(SUBSCRIPTIONS_FILE)
    ) {
      const parsed = JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        memorySubscriptions = parsed as StoredPushSubscription[];
        return memorySubscriptions;
      }
    }
  } catch {
    // Fallback to memory cache
  }
  return memorySubscriptions;
}

export async function writeSubscriptions(list: StoredPushSubscription[]): Promise<void> {
  memorySubscriptions = list;
  try {
    ensureDataDir();
    if (SUBSCRIPTIONS_FILE.startsWith(DATA_DIR + path.sep)) {
      fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(list, null, 2), {
        mode: 0o600,
      });
    }
  } catch {
    // Keep in-memory list if disk is read-only (e.g. Vercel)
  }
  await writeSubscriptionsToSupabase(list);
}

export function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host === '0.0.0.0' ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function dispatchWebPushNotifications(params: {
  targetType?: string;
  volunteerId?: string;
  volunteerName?: string;
  title?: string;
  body: string;
  url?: string;
  tag?: string;
}) {
  const {
    targetType = 'group',
    volunteerId = '',
    volunteerName = '',
    title = 'KMC Barcelona',
    body,
    url = '/voluntario',
    tag = 'kmc-aviso',
  } = params;

  getVapidKeys();
  const allSubs = await readSubscriptions();
  const targetId = String(volunteerId || '').trim();
  const targetNorm = normalizeVolText(volunteerName);

  const recipients =
    targetType === 'group' || targetNorm === 'todos'
      ? allSubs
      : allSubs.filter((sub) => {
          if (targetId && !targetId.startsWith('nome:') && sub.volunteerId === targetId) {
            return true;
          }
          return Boolean(targetNorm) && sub.volunteerNorm === targetNorm;
        });

  if (recipients.length === 0) {
    return { ok: true, targeted: 0, sent: 0, failed: 0 };
  }

  const safeTitle = String(title || 'KMC Barcelona').trim().slice(0, 140);
  const safeBody = body.trim().slice(0, 500);
  const safeUrl = typeof url === 'string' && url.startsWith('/') ? url : '/voluntario';
  const safeTag = String(tag || 'kmc-aviso').trim().slice(0, 64);

  const payload = JSON.stringify({
    title: safeTitle,
    body: safeBody,
    url: safeUrl,
    tag: safeTag,
  });

  const expiredEndpoints = new Set<string>();
  let sent = 0;
  let failed = 0;

  await Promise.all(
    recipients.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            expirationTime: sub.expirationTime ?? null,
            keys: sub.keys,
          },
          payload,
          { TTL: 86400, urgency: 'high' }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    const cleaned = allSubs.filter((s) => !expiredEndpoints.has(s.endpoint));
    await writeSubscriptions(cleaned);
  }

  return {
    ok: true,
    targeted: recipients.length,
    sent,
    failed,
  };
}
