#!/usr/bin/env node
// Create (or reset the password of) an admin account.
//
//   npm run admin:create -- --email you@example.com            # production D1 (remote)
//   npm run admin:create -- --email you@example.com --local    # local dev database
//   npm run admin:create -- --email you@example.com --sql-only # just print the SQL
//   npm run admin:create -- --remove you@example.com           # remove an admin and their sessions
//
// A strong random password is generated and printed once. To choose your own, add --prompt
// (it is read from the terminal, so it never lands in shell history; minimum 14 characters).
import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';

const ITERATIONS = 30_000; // keep in step with src/server/auth.ts
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const fail = (m) => { console.error(`\n  ${m}\n`); process.exit(1); };

function run(sql) {
  if (flag('sql-only')) { console.log(`\n${sql}\n`); return; }
  const target = flag('local') ? '--local' : '--remote';
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', target, '--command', sql], { stdio: ['ignore', 'ignore', 'inherit'] });
}

async function promptPassword() {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  process.stdout.write('Password (min 14 characters): ');
  rl._writeToOutput = () => {}; // hide typed characters
  const p = await new Promise((r) => rl.question('', r));
  rl.close();
  process.stdout.write('\n');
  return p;
}

const removeEmail = opt('remove');
if (removeEmail) {
  const e = q(removeEmail.trim().toLowerCase());
  run(`DELETE FROM admin_sessions WHERE admin_id IN (SELECT id FROM admins WHERE email = ${e}); DELETE FROM admins WHERE email = ${e};`);
  console.log(`\n  Removed admin ${removeEmail} (if it existed).\n`);
  process.exit(0);
}

const email = (opt('email') ?? '').trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Usage: npm run admin:create -- --email you@example.com [--local] [--prompt] [--sql-only]');

let password;
if (flag('prompt')) {
  password = await promptPassword();
  if (password.length < 14) fail('Password must be at least 14 characters.');
} else {
  password = randomBytes(18).toString('base64url'); // 24 characters, ~144 bits of randomness
}

const salt = randomBytes(16);
const hash = pbkdf2Sync(password, salt, ITERATIONS, 32, 'sha256');
const stored = `pbkdf2-sha256$${ITERATIONS}$${salt.toString('base64')}$${hash.toString('base64')}`;
const now = new Date().toISOString();

// Tables are normally created on the site's first request; create the two used here as well so
// this also works against a brand-new database. Resetting a password signs out existing sessions.
run(`CREATE TABLE IF NOT EXISTS admins (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', created_at TEXT NOT NULL, last_login_at TEXT);
CREATE TABLE IF NOT EXISTS admin_sessions (token_hash TEXT PRIMARY KEY, admin_id TEXT NOT NULL REFERENCES admins(id), created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
INSERT INTO admins (id, email, password_hash, role, created_at) VALUES (${q(randomUUID())}, ${q(email)}, ${q(stored)}, 'admin', ${q(now)})
  ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash;
DELETE FROM admin_sessions WHERE admin_id IN (SELECT id FROM admins WHERE email = ${q(email)});`);

if (!flag('sql-only')) {
  console.log(`\n  Admin ready: ${email}`);
  if (!flag('prompt')) console.log(`  Password:    ${password}\n\n  Save it in a password manager now. It is not stored anywhere in readable form.`);
  console.log(`  Sign in at /admin/login\n`);
} else if (!flag('prompt')) {
  console.log(`Password for ${email}: ${password}\n`);
}
