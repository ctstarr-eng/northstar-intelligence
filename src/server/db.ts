import { MIGRATIONS } from './schema';

let schemaReady: Promise<void> | null = null;

/** Apply any pending schema migrations once per isolate. Safe to call on every request. */
export function ensureSchema(db: D1Database): Promise<void> {
  schemaReady ??= (async () => {
    await db.prepare('CREATE TABLE IF NOT EXISTS schema_meta (version INTEGER NOT NULL)').run();
    const row = await db.prepare('SELECT version FROM schema_meta LIMIT 1').first<{ version: number }>();
    let version = row?.version ?? 0;
    if (!row) await db.prepare('INSERT INTO schema_meta (version) VALUES (0)').run();
    while (version < MIGRATIONS.length) {
      const stmts = MIGRATIONS[version]!.map((s) => db.prepare(s));
      stmts.push(db.prepare('UPDATE schema_meta SET version = ?').bind(version + 1));
      await db.batch(stmts);
      version++;
    }
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

export async function getDb(env: Env): Promise<D1Database> {
  await ensureSchema(env.DB);
  return env.DB;
}
