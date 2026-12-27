import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const plcProfiles = sqliteTable('plc_profiles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  manufacturer: text('manufacturer').notNull(),
  description: text('description').notNull(),
  orientation: text('orientation').notNull(),
  imageUrl: text('image_url').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false),
});

export const serverConfigs = sqliteTable('server_configs', {
  id: integer('id').primaryKey(),
  bindIp: text('bind_ip').notNull().default('0.0.0.0'),
  port: integer('port').notNull().default(5020),
  unitId: integer('unit_id').notNull().default(1),
  activePlcId: text('active_plc_id')
    .notNull()
    .references(() => plcProfiles.id),
  autoStart: integer('auto_start', { mode: 'boolean' }).notNull().default(true),
  relaySoundEnabled: integer('relay_sound_enabled', { mode: 'boolean' }).notNull().default(true),
  updatedAt: integer('updated_at').notNull(),
});

export const plcLayouts = sqliteTable('plc_layouts', {
  plcId: text('plc_id')
    .primaryKey()
    .references(() => plcProfiles.id, { onDelete: 'cascade' }),
  layoutJson: text('layout_json').notNull().default('{"badges":{},"wires":{}}'),
  updatedAt: integer('updated_at').notNull(),
});

export const registers = sqliteTable('registers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  plcId: text('plc_id')
    .notNull()
    .references(() => plcProfiles.id, { onDelete: 'cascade' }),
  tag: text('tag').notNull(),
  modbusType: text('modbus_type').notNull(),
  address: integer('address').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  unit: text('unit').notNull().default(''),
  dataType: text('data_type').notNull().default('UINT16'),
  permission: text('permission').notNull().default('RW'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
  callout: integer('callout', { mode: 'boolean' }).notNull().default(false),
  value: real('value').notNull().default(0),
  simMode: text('sim_mode').notNull().default('STATIC'),
  simMin: real('sim_min').notNull().default(0),
  simMax: real('sim_max').notNull().default(100),
  simStep: real('sim_step').notNull().default(1),
  simIntervalMs: integer('sim_interval_ms').notNull().default(1000),
  simEnabled: integer('sim_enabled', { mode: 'boolean' }).notNull().default(false),
  updatedAt: integer('updated_at').notNull(),
});

export const transactionLogs = sqliteTable('transaction_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  timestamp: integer('timestamp').notNull(),
  clientIp: text('client_ip').notNull(),
  clientPort: integer('client_port').notNull().default(0),
  unitId: integer('unit_id').notNull().default(1),
  fc: integer('fc').notNull(),
  fcName: text('fc_name').notNull(),
  direction: text('direction').notNull(),
  address: integer('address').notNull(),
  quantity: integer('quantity').notNull().default(1),
  tag: text('tag').notNull().default(''),
  valueSummary: text('value_summary').notNull().default(''),
  rawHex: text('raw_hex').notNull().default(''),
  latencyMs: real('latency_ms').notNull().default(0),
  status: text('status').notNull().default('OK'),
});
