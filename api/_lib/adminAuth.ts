import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { VercelLikeRequest, VercelLikeResponse } from './http.js';
import { parseJsonBody } from './http.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const ADMIN_AUTH_CONFIG_KEY = 'kmc_admin_auth_hash';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const MIN_PASSWORD_LEN = 6;
const MAX_PASSWORD_LEN = 128;

const SUPABASE_URL =
  process.env.SUPABASE_URL?.trim() ||
  process.env.VITE_SUPABASE_URL?.trim() ||
  'https://olxjethiofxiqsdlaoij.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim() ||
  process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  'sb_publishable_idDGIXx_oeNNrVQqOD7pbA_R77fVuCc';

export type AdminAuthMode = 'env' | 'stored' | 'unconfigured';

interface StoredAdminCredential {
  salt: string;
  hash: string;
  updatedAt: string;
}

interface FailedAttemptBucket {
  count: number;
  resetAt: number;
}

const failedAttempts = new Map<string, FailedAttemptBucket>();
const MAX_FAILED_ATTEMPTS = 6;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;

let cachedCredential: StoredAdminCredential | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function supabaseHeaders(): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
    'Cache-Control': 'no-cache',
  };
}

function getEnvPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || '';
}

function getClientKey(req: VercelLikeRequest): string {
  const fwd = req.headers?.['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(',')[0].trim().slice(0, 64);
  }
  return 'default';
}

function isRateLimited(clientKey: string): number {
  const now = Date.now();
  const bucket = failedAttempts.get(clientKey);
  if (!bucket) return 0;
  if (now >= bucket.resetAt) {
    failedAttempts.delete(clientKey);
    return 0;
  }
  if (bucket.count >= MAX_FAILED_ATTEMPTS) {
    return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  }
  return 0;
}

function recordFailedAttempt(clientKey: string): void {
  const now = Date.now();
  const existing = failedAttempts.get(clientKey);
  if (!existing || now >= existing.resetAt) {
    failedAttempts.set(clientKey, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return;
  }
  existing.count += 1;
}

function clearFailedAttempts(clientKey: string): void {
  failedAttempts.delete(clientKey);
}

function parseCredentialRecord(raw: unknown): StoredAdminCredential | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.salt === 'string' &&
    obj.salt.length >= 16 &&
    typeof obj.hash === 'string' &&
    obj.hash.length >= 64
  ) {
    return {
      salt: obj.salt,
      hash: obj.hash,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
    };
  }
  return null;
}

async function readStoredCredentialFromSupabase(): Promise<StoredAdminCredential | null | undefined> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/configuracoes?chave=eq.${encodeURIComponent(
          ADMIN_AUTH_CONFIG_KEY
        )}&select=id,valor&order=id.desc&limit=1`,
        {
          headers: supabaseHeaders(),
          cache: 'no-store',
          signal: controller.signal,
        }
      );
      if (!res.ok) return undefined;
      const rows = (await res.json()) as Array<{ id?: number | string; valor?: string }>;
      if (!Array.isArray(rows) || rows.length === 0) return null;
      const rawValor = rows[0]?.valor;
      if (!rawValor) return null;
      return parseCredentialRecord(JSON.parse(rawValor));
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return undefined;
  }
}

async function writeStoredCredentialToSupabase(
  cred: StoredAdminCredential,
  requireEmptyFirst = false
): Promise<boolean> {
  try {
    const checkRes = await fetch(
      `${SUPABASE_URL}/rest/v1/configuracoes?chave=eq.${encodeURIComponent(
        ADMIN_AUTH_CONFIG_KEY
      )}&select=id,valor&order=id.desc&limit=1`,
      { headers: supabaseHeaders(), cache: 'no-store' }
    );
    if (!checkRes.ok) return false;
    const rows = (await checkRes.json()) as Array<{ id?: number | string; valor?: string }>;
    const existingRow = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    const existingParsed = existingRow?.valor
      ? parseCredentialRecord(
          (() => {
            try {
              return JSON.parse(existingRow.valor);
            } catch {
              return null;
            }
          })()
        )
      : null;

    if (requireEmptyFirst && existingParsed) {
      cachedCredential = existingParsed;
      return false;
    }

    const valor = JSON.stringify(cred);
    if (existingRow && existingRow.id !== undefined) {
      const patchRes = await fetch(
        `${SUPABASE_URL}/rest/v1/configuracoes?id=eq.${encodeURIComponent(String(existingRow.id))}`,
        {
          method: 'PATCH',
          headers: supabaseHeaders(),
          body: JSON.stringify({ valor, updated_at: new Date().toISOString() }),
        }
      );
      return patchRes.ok;
    }

    const postRes = await fetch(`${SUPABASE_URL}/rest/v1/configuracoes`, {
      method: 'POST',
      headers: supabaseHeaders(),
      body: JSON.stringify({
        chave: ADMIN_AUTH_CONFIG_KEY,
        valor,
        descricao: 'Admin panel scrypt password hash',
      }),
    });
    return postRes.ok;
  } catch {
    return false;
  }
}

async function readStoredCredential(): Promise<StoredAdminCredential | null> {
  const remote = await readStoredCredentialFromSupabase();
  if (remote !== undefined) {
    if (remote) cachedCredential = remote;
    return remote;
  }

  if (cachedCredential) return cachedCredential;

  try {
    ensureDataDir();
    if (ADMIN_AUTH_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(ADMIN_AUTH_FILE)) {
      const parsed = parseCredentialRecord(
        JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf8'))
      );
      if (parsed) {
        cachedCredential = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore local read errors
  }

  return null;
}

async function persistStoredCredential(
  cred: StoredAdminCredential,
  requireEmptyFirst = false
): Promise<{ saved: boolean; conflict: boolean }> {
  const supabaseSaved = await writeStoredCredentialToSupabase(cred, requireEmptyFirst);
  if (!supabaseSaved && requireEmptyFirst && cachedCredential) {
    return { saved: false, conflict: true };
  }

  let diskSaved = false;
  try {
    ensureDataDir();
    if (ADMIN_AUTH_FILE.startsWith(DATA_DIR + path.sep)) {
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(cred, null, 2), { mode: 0o600 });
      diskSaved = true;
    }
  } catch {
    // ignore read-only disk environments
  }

  if (supabaseSaved || diskSaved) {
    cachedCredential = cred;
    return { saved: true, conflict: false };
  }
  return { saved: false, conflict: false };
}

function hashPassword(password: string): StoredAdminCredential {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return {
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
}

function verifyScryptPassword(password: string, cred: StoredAdminCredential): boolean {
  try {
    const derived = crypto.scryptSync(password, cred.salt, 64);
    const storedBuf = Buffer.from(cred.hash, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function verifyConstantTimeString(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function getSigningKey(material: string): Buffer {
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return crypto
    .createHmac('sha256', crypto.createHash('sha256').update(SUPABASE_KEY).digest())
    .update(`kmc-admin-session:${material}`)
    .digest();
}

function signAdminToken(material: string): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      iat: now,
      exp: now + TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey(material)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string, material: string): boolean {
  if (!token || !material) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey(material))
    .update(payloadB64)
    .digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: unknown;
      exp?: unknown;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function extractBearerToken(req: VercelLikeRequest): string {
  const rawAuth = req.headers?.authorization ?? req.headers?.Authorization;
  const header = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  if (typeof header !== 'string') return '';
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

async function resolveAuthState(): Promise<{
  mode: AdminAuthMode;
  material: string;
  stored: StoredAdminCredential | null;
}> {
  const envPass = getEnvPasscode();
  if (envPass) {
    return {
      mode: 'env',
      material: crypto.createHash('sha256').update(`env:${envPass}`).digest('hex'),
      stored: null,
    };
  }
  const stored = await readStoredCredential();
  if (stored) {
    return {
      mode: 'stored',
      material: `${stored.salt}:${stored.hash}`,
      stored,
    };
  }
  return {
    mode: 'unconfigured',
    material: '',
    stored: null,
  };
}

export async function handleAdminAuthRequest(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'GET') {
    const state = await resolveAuthState();
    const token = extractBearerToken(req);
    const authenticated =
      state.mode !== 'unconfigured' && Boolean(token) && verifyAdminToken(token, state.material);

    res.status(200).json({
      configured: state.mode !== 'unconfigured',
      mode: state.mode,
      authenticated,
      minLength: MIN_PASSWORD_LEN,
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = parseJsonBody<{
    action?: unknown;
    password?: unknown;
    currentPassword?: unknown;
    newPassword?: unknown;
  }>(req);

  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'login';
  const clientKey = getClientKey(req);

  if (action === 'setup') {
    const state = await resolveAuthState();
    if (state.mode !== 'unconfigured') {
      res.status(409).json({ error: 'A senha de administrador já foi configurada.' });
      return;
    }
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    if (password.length < MIN_PASSWORD_LEN || password.length > MAX_PASSWORD_LEN) {
      res.status(400).json({
        error: `A senha deve ter entre ${MIN_PASSWORD_LEN} e ${MAX_PASSWORD_LEN} caracteres.`,
      });
      return;
    }

    const cred = hashPassword(password);
    const result = await persistStoredCredential(cred, true);
    if (result.conflict) {
      res.status(409).json({ error: 'A senha de administrador já foi configurada.' });
      return;
    }
    if (!result.saved) {
      res.status(500).json({ error: 'Não foi possível salvar a senha de administrador.' });
      return;
    }

    const material = `${cred.salt}:${cred.hash}`;
    const token = signAdminToken(material);
    clearFailedAttempts(clientKey);
    res.status(200).json({
      ok: true,
      configured: true,
      mode: 'stored',
      token,
      expiresInMs: TOKEN_TTL_MS,
    });
    return;
  }

  if (action === 'login') {
    const retryAfter = isRateLimited(clientKey);
    if (retryAfter > 0) {
      res.status(429).json({
        error: `Muitas tentativas inválidas. Aguarde ${retryAfter}s para tentar novamente.`,
        retryAfterSeconds: retryAfter,
      });
      return;
    }

    const state = await resolveAuthState();
    if (state.mode === 'unconfigured') {
      res.status(400).json({ error: 'Senha de administrador ainda não configurada.' });
      return;
    }

    const password = typeof body.password === 'string' ? body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: 'Informe a senha de administrador.' });
      return;
    }

    const valid =
      state.mode === 'env'
        ? verifyConstantTimeString(password, getEnvPasscode())
        : Boolean(state.stored && verifyScryptPassword(password, state.stored));

    if (!valid) {
      recordFailedAttempt(clientKey);
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }

    clearFailedAttempts(clientKey);
    const token = signAdminToken(state.material);
    res.status(200).json({
      ok: true,
      configured: true,
      mode: state.mode,
      token,
      expiresInMs: TOKEN_TTL_MS,
    });
    return;
  }

  if (action === 'change') {
    const state = await resolveAuthState();
    const token = extractBearerToken(req);
    if (state.mode === 'unconfigured' || !verifyAdminToken(token, state.material)) {
      res.status(401).json({ error: 'Sessão de administrador inválida ou expirada.' });
      return;
    }
    if (state.mode === 'env') {
      res.status(400).json({
        error: 'A senha é controlada pela variável ADMIN_PASSCODE no servidor.',
      });
      return;
    }

    const currentPassword =
      typeof body.currentPassword === 'string' ? body.currentPassword.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';
    if (!currentPassword || !state.stored || !verifyScryptPassword(currentPassword, state.stored)) {
      res.status(401).json({ error: 'A senha atual está incorreta.' });
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LEN || newPassword.length > MAX_PASSWORD_LEN) {
      res.status(400).json({
        error: `A nova senha deve ter entre ${MIN_PASSWORD_LEN} e ${MAX_PASSWORD_LEN} caracteres.`,
      });
      return;
    }

    const nextCred = hashPassword(newPassword);
    const result = await persistStoredCredential(nextCred, false);
    if (!result.saved) {
      res.status(500).json({ error: 'Não foi possível atualizar a senha de administrador.' });
      return;
    }

    const nextMaterial = `${nextCred.salt}:${nextCred.hash}`;
    const nextToken = signAdminToken(nextMaterial);
    res.status(200).json({
      ok: true,
      configured: true,
      mode: 'stored',
      token: nextToken,
      expiresInMs: TOKEN_TTL_MS,
    });
    return;
  }

  res.status(400).json({ error: 'Ação inválida.' });
}
