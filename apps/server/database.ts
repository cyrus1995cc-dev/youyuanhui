import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { INITIAL_GIFTS } from '../../packages/gift-catalog.ts';

export type Query = (sql: string, values?: any[]) => Promise<{ rows: any[] }>;
export type Database = { query: Query; transaction<T>(fn: (query: Query) => Promise<T>): Promise<T>; close(): Promise<void>; mode: string };

export async function openDatabase(location = process.env.DATABASE_URL): Promise<Database> {
  if (location?.startsWith('postgres')) {
    const pool = new pg.Pool({ connectionString: location, max: 12 });
    return {
      query: (text, values) => pool.query(text, values), mode: 'PostgreSQL',
      async transaction(fn) { const client = await pool.connect(); try { await client.query('BEGIN'); const value = await fn((text, values) => client.query(text, values)); await client.query('COMMIT'); return value; } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); } },
      close: () => pool.end(),
    };
  }
  const directory = location === ':memory:' ? undefined : resolve('.local-data/postgres');
  if (directory) await mkdir(directory, { recursive: true });
  const local = new PGlite(directory);
  await local.waitReady;
  return { query: (text, values) => local.query(text, values), mode: 'PGlite / 本地 PostgreSQL', transaction: fn => local.transaction(tx => fn((text, values) => tx.query(text, values))), close: () => local.close() };
}

export async function migrate(db: Database) {
  // One SQL dialect for the local embedded Postgres and the production server.
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_activity (
    id INTEGER PRIMARY KEY CHECK (id = 1), total INTEGER NOT NULL CHECK (total >= 0),
    paused BOOLEAN NOT NULL DEFAULT FALSE, deadline BIGINT NOT NULL, demo BOOLEAN NOT NULL
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_employees (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, invite_hash TEXT UNIQUE,
    created_at BIGINT NOT NULL
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_sessions (
    token_hash TEXT PRIMARY KEY, employee_id TEXT NOT NULL REFERENCES carnival_employees(id), expires_at BIGINT NOT NULL
  )`);
  await db.query('CREATE INDEX IF NOT EXISTS carnival_sessions_employee ON carnival_sessions(employee_id)');
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_allocations (
    employee_id TEXT PRIMARY KEY REFERENCES carnival_employees(id),
    status TEXT NOT NULL CHECK (status IN ('temporary','active','complete')),
    reserved_until BIGINT NOT NULL, created_at BIGINT NOT NULL
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_awards (
    employee_id TEXT NOT NULL REFERENCES carnival_employees(id),
    game_id TEXT NOT NULL, piece TEXT NOT NULL CHECK (piece IN ('A','B','C','D')),
    created_at BIGINT NOT NULL,
    PRIMARY KEY (employee_id, piece), UNIQUE (employee_id, game_id)
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_challenges (
    id TEXT PRIMARY KEY, employee_id TEXT NOT NULL REFERENCES carnival_employees(id),
    game_id TEXT NOT NULL, seed BIGINT NOT NULL, started_at BIGINT NOT NULL,
    eligible BOOLEAN NOT NULL, practice BOOLEAN NOT NULL,
    response JSONB, finished_at BIGINT
  )`);
  await db.query(`CREATE INDEX IF NOT EXISTS carnival_challenges_employee ON carnival_challenges(employee_id, started_at)`);
  await db.query(`ALTER TABLE carnival_challenges ADD COLUMN IF NOT EXISTS rules_version INTEGER NOT NULL DEFAULT 1`);
  await db.query(`ALTER TABLE carnival_challenges ADD COLUMN IF NOT EXISTS reward_policy JSONB`);
  await db.query(`ALTER TABLE carnival_challenges ADD COLUMN IF NOT EXISTS resume_clock JSONB`);
  await db.query(`ALTER TABLE carnival_awards DROP CONSTRAINT IF EXISTS carnival_awards_employee_id_game_id_key`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_drop_config(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL,rate INTEGER NOT NULL CHECK(rate BETWEEN 0 AND 100),pity INTEGER NOT NULL CHECK(pity BETWEEN 0 AND 10),duplicates INTEGER NOT NULL CHECK(duplicates BETWEEN 1 AND 10))`);
  await db.query(`INSERT INTO carnival_drop_config(id,version,rate,pity,duplicates) VALUES(1,1,65,2,3) ON CONFLICT(id) DO NOTHING`);
  await db.query(`ALTER TABLE carnival_drop_config ADD COLUMN IF NOT EXISTS max_misses INTEGER CHECK(max_misses BETWEEN 0 AND 1)`);
  await db.query(`UPDATE carnival_drop_config SET max_misses=1,version=version+1 WHERE max_misses IS NULL`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_drop_progress(employee_id TEXT PRIMARY KEY REFERENCES carnival_employees(id),dry INTEGER NOT NULL DEFAULT 0,duplicates INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL DEFAULT 0)`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_drop_log(challenge_id TEXT PRIMARY KEY REFERENCES carnival_challenges(id),employee_id TEXT NOT NULL REFERENCES carnival_employees(id),result JSONB NOT NULL,created_at BIGINT NOT NULL)`);
  await db.query(`CREATE INDEX IF NOT EXISTS carnival_drop_log_employee ON carnival_drop_log(employee_id,created_at)`);
  await db.query(`ALTER TABLE carnival_drop_progress ADD COLUMN IF NOT EXISTS misses INTEGER NOT NULL DEFAULT 0`);
  // Include bad luck already experienced under the old rules, without touching
  // awards, gift stock or the existing per-round settlement records.
  await db.query(`UPDATE carnival_drop_progress p SET misses=GREATEST(p.misses,l.count) FROM (SELECT employee_id,COUNT(*)::int AS count FROM carnival_drop_log WHERE result->>'kind' IN ('none','duplicate') GROUP BY employee_id) l WHERE p.employee_id=l.employee_id AND p.misses<l.count`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_redemptions (
    employee_id TEXT PRIMARY KEY REFERENCES carnival_employees(id), code TEXT NOT NULL UNIQUE,
    redeemed_at BIGINT, operator TEXT
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_audit (
    id TEXT PRIMARY KEY, action TEXT NOT NULL, operator TEXT NOT NULL, detail JSONB NOT NULL, created_at BIGINT NOT NULL
  )`);
  const production = process.env.NODE_ENV === 'production';
  if (production && db.mode !== 'PostgreSQL') throw new Error('正式活动必须配置独立 PostgreSQL DATABASE_URL');
  await db.query(`INSERT INTO carnival_activity (id,total,deadline,demo) VALUES (1,$1,$2,$3) ON CONFLICT (id) DO NOTHING`, [production ? 0 : 24, new Date('2027-01-01T23:59:59+08:00').getTime(), !production]);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_gift_types (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, total INTEGER NOT NULL CHECK(total>=0),
    allocated INTEGER NOT NULL DEFAULT 0 CHECK(allocated>=0 AND allocated<=total), updated_at BIGINT NOT NULL
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS carnival_gift_assignments (
    employee_id TEXT PRIMARY KEY REFERENCES carnival_employees(id),
    gift_id TEXT NOT NULL REFERENCES carnival_gift_types(id), gift_name TEXT NOT NULL, drawn_at BIGINT NOT NULL
  )`);
  await db.query(`CREATE INDEX IF NOT EXISTS carnival_gift_assignments_gift ON carnival_gift_assignments(gift_id,drawn_at)`);
  await db.transaction(async query=>{
    // Same lock as drawing/configuration: first-time seed is atomic, and a
    // restart must never replenish stock or rewrite previous assignments.
    await query('SELECT id FROM carnival_activity WHERE id=1 FOR UPDATE');
    if((await query('SELECT COUNT(*)::int AS count FROM carnival_gift_types')).rows[0].count)return;
    for(const gift of INITIAL_GIFTS)await query('INSERT INTO carnival_gift_types (id,name,total,updated_at) VALUES ($1,$2,$3,$4)',[gift.id,gift.name,production?0:gift.total,Date.now()]);
    const total=production?0:INITIAL_GIFTS.reduce((sum,g)=>sum+g.total,0);
    await query('UPDATE carnival_activity SET total=$1 WHERE id=1',[total]);
    await query(`INSERT INTO carnival_audit VALUES ($1,'seed-gifts','系统',$2::jsonb,$3)`,['initial-gift-catalog-20261109',JSON.stringify({source:'2026双旦礼物选品（11.6）(2).xlsx',sheet:'选品',estimated:true,total}),Date.now()]);
  });
}
