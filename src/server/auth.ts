// Admin authentication: email + password (PBKDF2-SHA256), server-side
// sessions stored hashed in D1, HttpOnly + Secure + SameSite=Strict cookie.
// There is no registration: admins are created with `npm run admin:create` (see README).
import { getDb } from './db';
import { nowIso, randomToken, sha256Hex } from './util';

export const SESSION_COOKIE = '__Host-ns_admin';
const SESSION_HOURS = 12;
// 30k iterations (~5 ms) fits the Workers free plan CPU limit (100k ≈ 15 ms). Passwords are
// long and random by default (see scripts/create-admin.mjs), so this stays strong. The count is
// stored in each hash, so it can be raised later without breaking existing logins.
export const ITERATIONS = 30_000;

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${ITERATIONS}$${b64(salt)}$${b64(await pbkdf2(password, salt, ITERATIONS))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, iter, salt, hash] = stored.split('$');
  if (alg !== 'pbkdf2-sha256' || !iter || !salt || !hash) return false;
  const got = new Uint8Array(await pbkdf2(password, unb64(salt), Number(iter)));
  const want = unb64(hash);
  if (got.length !== want.length) return false;
  let diff = 0; for (let i = 0; i < got.length; i++) diff |= got[i]! ^ want[i]!;
  return diff === 0;
}

export interface Admin { id: string; email: string; role: string }

export async function createSession(env: Env, adminId: string): Promise<string> {
  const db = await getDb(env);
  const token = randomToken(32);
  const expires = new Date(Date.now() + SESSION_HOURS * 3600_000).toISOString();
  await db.batch([
    db.prepare('INSERT INTO admin_sessions (token_hash, admin_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256Hex(token), adminId, nowIso(), expires),
    db.prepare('UPDATE admins SET last_login_at = ? WHERE id = ?').bind(nowIso(), adminId),
  ]);
  return token;
}

export function sessionCookie(token: string, secure: boolean): string {
  // __Host- prefix requires Secure; on plain-http localhost we fall back to a non-prefixed name.
  const name = secure ? SESSION_COOKIE : 'ns_admin';
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}${secure ? '; Secure' : ''}`;
}

export function clearCookie(secure: boolean): string {
  return `${secure ? SESSION_COOKIE : 'ns_admin'}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

function readCookie(req: Request): string | null {
  const c = req.headers.get('cookie') ?? '';
  const m = c.match(/(?:^|;\s*)(?:__Host-ns_admin|ns_admin)=([A-Za-z0-9_-]{20,})/);
  return m ? m[1]! : null;
}

export async function getAdmin(env: Env, req: Request): Promise<Admin | null> {
  const token = readCookie(req);
  if (!token) return null;
  const db = await getDb(env);
  return db.prepare(
    'SELECT a.id, a.email, a.role FROM admin_sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ? AND s.expires_at > ?',
  ).bind(await sha256Hex(token), nowIso()).first<Admin>();
}

export async function destroySession(env: Env, req: Request) {
  const token = readCookie(req);
  if (!token) return;
  const db = await getDb(env);
  await db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
}
