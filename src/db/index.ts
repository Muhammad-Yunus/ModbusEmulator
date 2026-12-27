import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import fs from 'fs';
import path from 'path';
import * as schema from './schema';

const dbPath = path.resolve(
  process.cwd(),
  process.env.SQLITE_DB_PATH || 'data/modbus-emulator.db'
);
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const sqlite = new Database(dbPath);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

// Ensure schema exists on boot so the app runs cleanly out of the box
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS plc_profiles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_name TEXT NOT NULL,
    manufacturer TEXT NOT NULL,
    description TEXT NOT NULL,
    orientation TEXT NOT NULL,
    image_url TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS server_configs (
    id INTEGER PRIMARY KEY,
    bind_ip TEXT NOT NULL DEFAULT '0.0.0.0',
    port INTEGER NOT NULL DEFAULT 5020,
    unit_id INTEGER NOT NULL DEFAULT 1,
    active_plc_id TEXT NOT NULL REFERENCES plc_profiles(id),
    auto_start INTEGER NOT NULL DEFAULT 1,
    relay_sound_enabled INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS plc_layouts (
    plc_id TEXT PRIMARY KEY REFERENCES plc_profiles(id) ON DELETE CASCADE,
    layout_json TEXT NOT NULL DEFAULT '{"badges":{},"wires":{}}',
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS registers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plc_id TEXT NOT NULL REFERENCES plc_profiles(id) ON DELETE CASCADE,
    tag TEXT NOT NULL,
    modbus_type TEXT NOT NULL,
    address INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    data_type TEXT NOT NULL DEFAULT 'UINT16',
    permission TEXT NOT NULL DEFAULT 'RW',
    enabled INTEGER NOT NULL DEFAULT 1,
    pinned INTEGER NOT NULL DEFAULT 0,
    callout INTEGER NOT NULL DEFAULT 0,
    value REAL NOT NULL DEFAULT 0,
    sim_mode TEXT NOT NULL DEFAULT 'STATIC',
    sim_min REAL NOT NULL DEFAULT 0,
    sim_max REAL NOT NULL DEFAULT 100,
    sim_step REAL NOT NULL DEFAULT 1,
    sim_interval_ms INTEGER NOT NULL DEFAULT 1000,
    sim_enabled INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_registers_plc ON registers(plc_id);

  CREATE TABLE IF NOT EXISTS transaction_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp INTEGER NOT NULL,
    client_ip TEXT NOT NULL,
    client_port INTEGER NOT NULL DEFAULT 0,
    unit_id INTEGER NOT NULL DEFAULT 1,
    fc INTEGER NOT NULL,
    fc_name TEXT NOT NULL,
    direction TEXT NOT NULL,
    address INTEGER NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    tag TEXT NOT NULL DEFAULT '',
    value_summary TEXT NOT NULL DEFAULT '',
    raw_hex TEXT NOT NULL DEFAULT '',
    latency_ms REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'OK'
  );

  CREATE INDEX IF NOT EXISTS idx_logs_ts ON transaction_logs(timestamp DESC);
`);

// Migrate legacy /assets/aistudio/ image paths to tracked /assets/plc/ assets
sqlite
  .prepare(
    `UPDATE plc_profiles SET image_url = ? WHERE id = 'haiwell-ac10-s0r' AND image_url LIKE '/assets/aistudio/%'`
  )
  .run('/assets/plc/haiwell-ac10-s0r.png');
sqlite
  .prepare(
    `UPDATE plc_profiles SET image_url = ? WHERE id = 'mitsubishi-fx5u-32mr' AND image_url LIKE '/assets/aistudio/%'`
  )
  .run('/assets/plc/mitsubishi-fx5u-32mr.png');

// Align pinned and callout flags as a single source of truth for physical X/Y GPIO registers
sqlite.exec(`
  UPDATE registers
  SET pinned = 1
  WHERE upper(substr(tag, 1, 1)) IN ('X', 'Y')
    AND length(tag) > 1
    AND substr(tag, 2) NOT GLOB '*[^0-9]*'
    AND callout = 1
    AND pinned = 0;

  UPDATE registers
  SET callout = 1
  WHERE upper(substr(tag, 1, 1)) IN ('X', 'Y')
    AND length(tag) > 1
    AND substr(tag, 2) NOT GLOB '*[^0-9]*'
    AND pinned = 1
    AND callout = 0;
`);

// Migrate existing SQLite DBs to include relay_sound_enabled column in server_configs
const serverConfigCols = sqlite
  .prepare(`PRAGMA table_info(server_configs)`)
  .all() as Array<{ name: string }>;
if (!serverConfigCols.some((c) => c.name === 'relay_sound_enabled')) {
  sqlite.exec(`ALTER TABLE server_configs ADD COLUMN relay_sound_enabled INTEGER NOT NULL DEFAULT 1;`);
}

export const db = drizzle(sqlite, { schema });
