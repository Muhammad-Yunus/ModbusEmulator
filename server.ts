import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { desc, eq, lt, sql } from 'drizzle-orm';
import { WebSocket, WebSocketServer } from 'ws';
import { db } from './src/db/index';
import { plcLayouts, plcProfiles, registers, serverConfigs, transactionLogs } from './src/db/schema';
import { seedDatabaseIfEmpty } from './src/db/seed';
import { ModbusTcpServer, sendModbusTcpProbe } from './server/modbusServer';
import { RegisterSimulator } from './server/simulator';
import type {
  EmulatorSnapshot,
  ModbusRegisterType,
  NetworkInterfaceOption,
  PlcBadgePos,
  PlcId,
  PlcLayoutMap,
  PlcLayoutState,
  PlcProfile,
  PlcWireOverride,
  RegisterDataType,
  RegisterItem,
  RegisterPermission,
  ServerConfig,
  SimulationMode,
  TransactionLogItem,
  WireMode,
  WsEvent,
} from './shared/types';

const VALID_PLC_IDS = new Set<PlcId>(['haiwell-ac10-s0r', 'mitsubishi-fx5u-32mr']);
const VALID_MODBUS_TYPES = new Set<ModbusRegisterType>([
  'COIL',
  'DISCRETE_INPUT',
  'HOLDING_REGISTER',
  'INPUT_REGISTER',
]);
const VALID_DATA_TYPES = new Set<RegisterDataType>(['BOOL', 'UINT16', 'INT16', 'FLOAT32', 'HEX']);
const VALID_PERMISSIONS = new Set<RegisterPermission>(['RW', 'RO']);
const VALID_SIM_MODES = new Set<SimulationMode>(['STATIC', 'SINE', 'RANDOM', 'INCREMENT', 'PULSE']);

function getNetworkInterfaces(): NetworkInterfaceOption[] {
  const options: NetworkInterfaceOption[] = [
    { name: 'all', address: '0.0.0.0', label: '0.0.0.0 (All Interfaces)' },
    { name: 'lo', address: '127.0.0.1', label: '127.0.0.1 (Localhost)' },
  ];
  const ifaces = os.networkInterfaces();
  for (const [name, list] of Object.entries(ifaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        options.push({
          name,
          address: info.address,
          label: `${info.address} (${name})`,
        });
      }
    }
  }
  return options;
}

function getAllProfiles(): PlcProfile[] {
  return db
    .select()
    .from(plcProfiles)
    .all()
    .map((p) => ({
      id: p.id as PlcId,
      name: p.name,
      shortName: p.shortName,
      manufacturer: p.manufacturer,
      description: p.description,
      orientation: p.orientation as 'vertical' | 'horizontal',
      imageUrl: p.imageUrl,
      isActive: Boolean(p.isActive),
    }));
}

function getServerConfig(): ServerConfig {
  const row = db.select().from(serverConfigs).where(eq(serverConfigs.id, 1)).get();
  if (!row) {
    throw new Error('Server config row missing after seed.');
  }
  return {
    id: row.id,
    bindIp: row.bindIp,
    port: row.port,
    unitId: row.unitId,
    activePlcId: row.activePlcId as PlcId,
    autoStart: Boolean(row.autoStart),
    relaySoundEnabled: row.relaySoundEnabled !== undefined ? Boolean(row.relaySoundEnabled) : true,
    updatedAt: row.updatedAt,
  };
}

const VALID_WIRE_MODES = new Set<WireMode>(['vh', 'hv', 'z-h', 'z-v']);

function sanitizeLayout(raw: unknown): PlcLayoutState {
  const badges: Record<string, PlcBadgePos> = {};
  const wires: Record<string, PlcWireOverride> = {};

  if (raw && typeof raw === 'object') {
    const obj = raw as { badges?: unknown; wires?: unknown };
    if (obj.badges && typeof obj.badges === 'object') {
      for (const [key, val] of Object.entries(obj.badges as Record<string, unknown>)) {
        if (val && typeof val === 'object') {
          const p = val as { x?: unknown; y?: unknown };
          const x = Number(p.x);
          const y = Number(p.y);
          if (Number.isFinite(x) && Number.isFinite(y)) {
            badges[key.slice(0, 24)] = {
              x: Math.round(Math.max(-300, Math.min(400, x)) * 10) / 10,
              y: Math.round(Math.max(-300, Math.min(400, y)) * 10) / 10,
            };
          }
        }
      }
    }
    if (obj.wires && typeof obj.wires === 'object') {
      for (const [key, val] of Object.entries(obj.wires as Record<string, unknown>)) {
        if (val && typeof val === 'object') {
          const w = val as { mode?: unknown; midPct?: unknown };
          if (typeof w.mode === 'string' && VALID_WIRE_MODES.has(w.mode as WireMode)) {
            const entry: PlcWireOverride = { mode: w.mode as WireMode };
            if (w.midPct !== undefined) {
              const mid = Number(w.midPct);
              if (Number.isFinite(mid)) {
                entry.midPct = Math.round(Math.max(-300, Math.min(400, mid)) * 10) / 10;
              }
            }
            wires[key.slice(0, 24)] = entry;
          }
        }
      }
    }
  }

  return { badges, wires };
}

function getAllLayouts(): PlcLayoutMap {
  const rows = db.select().from(plcLayouts).all();
  const map: PlcLayoutMap = {};
  for (const row of rows) {
    if (!VALID_PLC_IDS.has(row.plcId as PlcId)) continue;
    try {
      map[row.plcId as PlcId] = sanitizeLayout(JSON.parse(row.layoutJson));
    } catch {
      map[row.plcId as PlcId] = { badges: {}, wires: {} };
    }
  }
  return map;
}

function getRegistersByPlc(plcId: PlcId): RegisterItem[] {
  return db
    .select()
    .from(registers)
    .where(eq(registers.plcId, plcId))
    .all()
    .map((r) => ({
      id: r.id,
      plcId: r.plcId as PlcId,
      tag: r.tag,
      modbusType: r.modbusType as ModbusRegisterType,
      address: r.address,
      name: r.name,
      description: r.description,
      unit: r.unit,
      dataType: r.dataType as RegisterDataType,
      permission: r.permission as RegisterPermission,
      enabled: Boolean(r.enabled),
      pinned: Boolean(r.pinned),
      callout: Boolean(r.callout),
      value: Number(r.value),
      simMode: r.simMode as SimulationMode,
      simMin: Number(r.simMin),
      simMax: Number(r.simMax),
      simStep: Number(r.simStep),
      simIntervalMs: Number(r.simIntervalMs),
      simEnabled: Boolean(r.simEnabled),
      updatedAt: Number(r.updatedAt),
    }));
}

function getRecentLogs(limit = 120): TransactionLogItem[] {
  return db
    .select()
    .from(transactionLogs)
    .orderBy(desc(transactionLogs.id))
    .limit(limit)
    .all()
    .map((l) => ({
      id: l.id,
      timestamp: l.timestamp,
      clientIp: l.clientIp,
      clientPort: l.clientPort,
      unitId: l.unitId,
      fc: l.fc,
      fcName: l.fcName,
      direction: l.direction as 'R' | 'W',
      address: l.address,
      quantity: l.quantity,
      tag: l.tag,
      valueSummary: l.valueSummary,
      rawHex: l.rawHex,
      latencyMs: Number(l.latencyMs),
      status: l.status as 'OK' | 'ERR',
    }));
}

function isValidIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    if (!/^\d+$/.test(p)) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
}

async function bootstrap() {
  seedDatabaseIfEmpty();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const broadcast = (event: WsEvent) => {
    const payload = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  };

  let logInsertCount = 0;

  const persistRegisterValues = (
    updates: Array<{ id: number; value: number; updatedAt: number }>
  ) => {
    const updateStmt = db.update(registers);
    for (const u of updates) {
      db.update(registers)
        .set({ value: u.value, updatedAt: u.updatedAt })
        .where(eq(registers.id, u.id))
        .run();
    }
    void updateStmt;
  };

  const modbusServer = new ModbusTcpServer({
    onStatusChange: (status) => {
      broadcast({ type: 'status', payload: status });
    },
    onRegisterWrite: (updates) => {
      const cfg = getServerConfig();
      persistRegisterValues(updates);
      for (const u of updates) {
        simulator.updateValue(u.id, u.value, u.updatedAt);
      }
      broadcast({
        type: 'registers:delta',
        payload: { plcId: cfg.activePlcId, updates },
      });
    },
    onTransaction: (entry) => {
      const inserted = db.insert(transactionLogs).values(entry).returning().get();
      logInsertCount++;
      if (logInsertCount % 50 === 0) {
        const threshold = db
          .select({ id: transactionLogs.id })
          .from(transactionLogs)
          .orderBy(desc(transactionLogs.id))
          .offset(300)
          .limit(1)
          .get();
        if (threshold) {
          db.delete(transactionLogs).where(lt(transactionLogs.id, threshold.id)).run();
        }
      }
      broadcast({
        type: 'log:added',
        payload: {
          id: inserted.id,
          timestamp: inserted.timestamp,
          clientIp: inserted.clientIp,
          clientPort: inserted.clientPort,
          unitId: inserted.unitId,
          fc: inserted.fc,
          fcName: inserted.fcName,
          direction: inserted.direction as 'R' | 'W',
          address: inserted.address,
          quantity: inserted.quantity,
          tag: inserted.tag,
          valueSummary: inserted.valueSummary,
          rawHex: inserted.rawHex,
          latencyMs: Number(inserted.latencyMs),
          status: inserted.status as 'OK' | 'ERR',
        },
      });
    },
  });

  const simulator = new RegisterSimulator((plcId, updates) => {
    for (const u of updates) {
      modbusServer.updateRegisterValue(u.id, u.value, u.updatedAt);
    }
    // Persist simulated values lightly to SQLite so reloads stay consistent
    persistRegisterValues(updates);
    broadcast({ type: 'registers:delta', payload: { plcId, updates } });
  });

  // Load initial active PLC state into Modbus memory & simulator
  const initialConfig = getServerConfig();
  const initialRegs = getRegistersByPlc(initialConfig.activePlcId);
  modbusServer.setRegisters(initialConfig.activePlcId, initialRegs);
  simulator.setRegisters(initialConfig.activePlcId, initialRegs);
  simulator.start();

  // Start the real TCP server immediately on boot
  if (initialConfig.autoStart) {
    await modbusServer.start(initialConfig.bindIp, initialConfig.port, initialConfig.unitId);
  }

  function buildSnapshot(): EmulatorSnapshot {
    const config = getServerConfig();
    return {
      profiles: getAllProfiles(),
      config,
      registers: getRegistersByPlc(config.activePlcId),
      layouts: getAllLayouts(),
      status: modbusServer.getStatus(),
      logs: getRecentLogs(120),
      interfaces: getNetworkInterfaces(),
    };
  }

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'snapshot', payload: buildSnapshot() } satisfies WsEvent));
  });

  // ── API Routes ──────────────────────────────────────────────────────────────

  app.get('/api/state', (_req: Request, res: Response) => {
    res.json(buildSnapshot());
  });

  app.get('/api/network-interfaces', (_req: Request, res: Response) => {
    res.json(getNetworkInterfaces());
  });

  app.post('/api/plc/switch', async (req: Request, res: Response) => {
    const plcId = req.body?.plcId as PlcId;
    if (!VALID_PLC_IDS.has(plcId)) {
      res.status(400).json({ error: 'Invalid PLC profile id.' });
      return;
    }

    const now = Date.now();
    db.update(plcProfiles).set({ isActive: false }).run();
    db.update(plcProfiles).set({ isActive: true }).where(eq(plcProfiles.id, plcId)).run();
    db.update(serverConfigs)
      .set({ activePlcId: plcId, updatedAt: now })
      .where(eq(serverConfigs.id, 1))
      .run();

    const nextRegs = getRegistersByPlc(plcId);
    modbusServer.setRegisters(plcId, nextRegs);
    simulator.setRegisters(plcId, nextRegs);

    const payload = {
      config: getServerConfig(),
      profiles: getAllProfiles(),
      registers: nextRegs,
    };
    broadcast({ type: 'plc:switched', payload });
    res.json(payload);
  });

  app.put('/api/server/config', async (req: Request, res: Response) => {
    const rawBindIp = typeof req.body?.bindIp === 'string' ? req.body.bindIp.trim() : '';
    const port = Number(req.body?.port);
    const unitId = Number(req.body?.unitId);

    if (!isValidIpv4(rawBindIp)) {
      res.status(400).json({ error: 'Bind IP must be a valid IPv4 address.' });
      return;
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      res.status(400).json({ error: 'TCP Port must be an integer between 1 and 65535.' });
      return;
    }
    if (!Number.isInteger(unitId) || unitId < 1 || unitId > 247) {
      res.status(400).json({ error: 'Unit ID must be an integer between 1 and 247.' });
      return;
    }

    const wasRunning = modbusServer.getStatus().running;
    const prevCfg = getServerConfig();
    const bindChanged = prevCfg.bindIp !== rawBindIp || prevCfg.port !== port;

    db.update(serverConfigs)
      .set({ bindIp: rawBindIp, port, unitId, updatedAt: Date.now() })
      .where(eq(serverConfigs.id, 1))
      .run();

    const updatedConfig = getServerConfig();
    let status = modbusServer.getStatus();

    if (wasRunning && bindChanged) {
      status = await modbusServer.start(rawBindIp, port, unitId);
    } else {
      modbusServer.setUnitId(unitId);
      status = modbusServer.getStatus();
    }

    broadcast({ type: 'config:updated', payload: updatedConfig });
    res.json({ config: updatedConfig, status });
  });

  app.put('/api/server/preferences', (req: Request, res: Response) => {
    const relaySoundEnabled = Boolean(req.body?.relaySoundEnabled);
    db.update(serverConfigs)
      .set({ relaySoundEnabled, updatedAt: Date.now() })
      .where(eq(serverConfigs.id, 1))
      .run();

    const updatedConfig = getServerConfig();
    broadcast({ type: 'config:updated', payload: updatedConfig });
    res.json({ config: updatedConfig });
  });

  app.get('/api/layouts', (_req: Request, res: Response) => {
    res.json(getAllLayouts());
  });

  app.put('/api/layouts/:plcId', (req: Request, res: Response) => {
    const plcId = req.params.plcId as PlcId;
    if (!VALID_PLC_IDS.has(plcId)) {
      res.status(400).json({ error: 'Invalid plcId.' });
      return;
    }

    const layout = sanitizeLayout(req.body);
    const layoutJson = JSON.stringify(layout);
    const now = Date.now();

    db.insert(plcLayouts)
      .values({ plcId, layoutJson, updatedAt: now })
      .onConflictDoUpdate({
        target: plcLayouts.plcId,
        set: { layoutJson, updatedAt: now },
      })
      .run();

    broadcast({ type: 'layout:updated', payload: { plcId, layout } });
    res.json({ plcId, layout });
  });

  app.delete('/api/layouts/:plcId', (req: Request, res: Response) => {
    const plcId = req.params.plcId as PlcId;
    if (!VALID_PLC_IDS.has(plcId)) {
      res.status(400).json({ error: 'Invalid plcId.' });
      return;
    }

    db.delete(plcLayouts).where(eq(plcLayouts.plcId, plcId)).run();
    const layout: PlcLayoutState = { badges: {}, wires: {} };
    broadcast({ type: 'layout:updated', payload: { plcId, layout } });
    res.json({ plcId, layout });
  });

  app.post('/api/server/start', async (_req: Request, res: Response) => {
    const cfg = getServerConfig();
    db.update(serverConfigs).set({ autoStart: true, updatedAt: Date.now() }).where(eq(serverConfigs.id, 1)).run();
    const status = await modbusServer.start(cfg.bindIp, cfg.port, cfg.unitId);
    res.json({ status });
  });

  app.post('/api/server/stop', async (_req: Request, res: Response) => {
    db.update(serverConfigs).set({ autoStart: false, updatedAt: Date.now() }).where(eq(serverConfigs.id, 1)).run();
    const status = await modbusServer.stop();
    res.json({ status });
  });

  app.get('/api/registers', (req: Request, res: Response) => {
    const plcId = (req.query.plcId as PlcId) || getServerConfig().activePlcId;
    if (!VALID_PLC_IDS.has(plcId)) {
      res.status(400).json({ error: 'Invalid plcId.' });
      return;
    }
    res.json(getRegistersByPlc(plcId));
  });

  app.post('/api/registers', (req: Request, res: Response) => {
    const cfg = getServerConfig();
    const body = req.body ?? {};
    const plcId = (body.plcId || cfg.activePlcId) as PlcId;
    const modbusType = body.modbusType as ModbusRegisterType;
    const dataType = (body.dataType || 'UINT16') as RegisterDataType;
    const permission = (body.permission || 'RW') as RegisterPermission;
    const simMode = (body.simMode || 'STATIC') as SimulationMode;
    const tag = typeof body.tag === 'string' ? body.tag.trim().slice(0, 24) : '';
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 64) : '';
    const address = Number(body.address);

    if (!VALID_PLC_IDS.has(plcId)) {
      res.status(400).json({ error: 'Invalid plcId.' });
      return;
    }
    if (!VALID_MODBUS_TYPES.has(modbusType)) {
      res.status(400).json({ error: 'Invalid modbusType.' });
      return;
    }
    if (!VALID_DATA_TYPES.has(dataType) || !VALID_PERMISSIONS.has(permission) || !VALID_SIM_MODES.has(simMode)) {
      res.status(400).json({ error: 'Invalid register type/permission/simulation mode.' });
      return;
    }
    if (!tag || !name || !Number.isInteger(address) || address < 0 || address > 65535) {
      res.status(400).json({ error: 'Valid tag, name, and address (0-65535) are required.' });
      return;
    }

    const now = Date.now();
    const rawValue = Number(body.value ?? 0);
    const inserted = db
      .insert(registers)
      .values({
        plcId,
        tag,
        modbusType,
        address,
        name,
        description: typeof body.description === 'string' ? body.description.trim().slice(0, 160) : '',
        unit: typeof body.unit === 'string' ? body.unit.trim().slice(0, 16) : '',
        dataType,
        permission,
        enabled: body.enabled !== false,
        pinned: Boolean(body.pinned),
        callout: Boolean(body.callout),
        value: Number.isFinite(rawValue) ? (dataType === 'BOOL' ? (rawValue ? 1 : 0) : rawValue) : 0,
        simMode,
        simMin: Number.isFinite(Number(body.simMin)) ? Number(body.simMin) : 0,
        simMax: Number.isFinite(Number(body.simMax)) ? Number(body.simMax) : 100,
        simStep: Number.isFinite(Number(body.simStep)) && Number(body.simStep) > 0 ? Number(body.simStep) : 1,
        simIntervalMs: Math.max(250, Math.min(60000, Math.round(Number(body.simIntervalMs) || 1000))),
        simEnabled: Boolean(body.simEnabled),
        updatedAt: now,
      })
      .returning()
      .get();

    const item: RegisterItem = {
      ...inserted,
      plcId: inserted.plcId as PlcId,
      modbusType: inserted.modbusType as ModbusRegisterType,
      dataType: inserted.dataType as RegisterDataType,
      permission: inserted.permission as RegisterPermission,
      simMode: inserted.simMode as SimulationMode,
      enabled: Boolean(inserted.enabled),
      pinned: Boolean(inserted.pinned),
      callout: Boolean(inserted.callout),
      simEnabled: Boolean(inserted.simEnabled),
    };

    modbusServer.upsertRegister(item);
    simulator.upsertRegister(item);
    broadcast({ type: 'register:created', payload: item });
    res.status(201).json(item);
  });

  app.put('/api/registers/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid register id.' });
      return;
    }

    const existing = db.select().from(registers).where(eq(registers.id, id)).get();
    if (!existing) {
      res.status(404).json({ error: 'Register not found.' });
      return;
    }

    const body = req.body ?? {};
    const dataType = (body.dataType ?? existing.dataType) as RegisterDataType;
    const permission = (body.permission ?? existing.permission) as RegisterPermission;
    const simMode = (body.simMode ?? existing.simMode) as SimulationMode;

    if (!VALID_DATA_TYPES.has(dataType) || !VALID_PERMISSIONS.has(permission) || !VALID_SIM_MODES.has(simMode)) {
      res.status(400).json({ error: 'Invalid enum value.' });
      return;
    }

    const nextValueRaw = body.value !== undefined ? Number(body.value) : existing.value;
    const nextValue = Number.isFinite(nextValueRaw)
      ? dataType === 'BOOL'
        ? nextValueRaw
          ? 1
          : 0
        : nextValueRaw
      : existing.value;

    const isPhysicalGpio = /^(X|Y)\d+$/i.test(existing.tag);
    let nextPinned = body.pinned !== undefined ? Boolean(body.pinned) : existing.pinned;
    let nextCallout = body.callout !== undefined ? Boolean(body.callout) : existing.callout;
    if (isPhysicalGpio) {
      if (body.pinned !== undefined && body.callout === undefined) {
        nextCallout = Boolean(body.pinned);
      } else if (body.callout !== undefined && body.pinned === undefined) {
        nextPinned = Boolean(body.callout);
      } else if (body.pinned !== undefined && body.callout !== undefined) {
        const synced = Boolean(body.callout);
        nextPinned = synced;
        nextCallout = synced;
      }
    }

    const updated = db
      .update(registers)
      .set({
        name: typeof body.name === 'string' ? body.name.trim().slice(0, 64) : existing.name,
        description:
          typeof body.description === 'string'
            ? body.description.trim().slice(0, 160)
            : existing.description,
        unit: typeof body.unit === 'string' ? body.unit.trim().slice(0, 16) : existing.unit,
        dataType,
        permission,
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : existing.enabled,
        pinned: nextPinned,
        callout: nextCallout,
        value: nextValue,
        simMode,
        simMin: body.simMin !== undefined && Number.isFinite(Number(body.simMin)) ? Number(body.simMin) : existing.simMin,
        simMax: body.simMax !== undefined && Number.isFinite(Number(body.simMax)) ? Number(body.simMax) : existing.simMax,
        simStep:
          body.simStep !== undefined && Number.isFinite(Number(body.simStep)) && Number(body.simStep) > 0
            ? Number(body.simStep)
            : existing.simStep,
        simIntervalMs:
          body.simIntervalMs !== undefined
            ? Math.max(250, Math.min(60000, Math.round(Number(body.simIntervalMs))))
            : existing.simIntervalMs,
        simEnabled: body.simEnabled !== undefined ? Boolean(body.simEnabled) : existing.simEnabled,
        updatedAt: Date.now(),
      })
      .where(eq(registers.id, id))
      .returning()
      .get();

    const item: RegisterItem = {
      ...updated,
      plcId: updated.plcId as PlcId,
      modbusType: updated.modbusType as ModbusRegisterType,
      dataType: updated.dataType as RegisterDataType,
      permission: updated.permission as RegisterPermission,
      simMode: updated.simMode as SimulationMode,
      enabled: Boolean(updated.enabled),
      pinned: Boolean(updated.pinned),
      callout: Boolean(updated.callout),
      simEnabled: Boolean(updated.simEnabled),
    };

    modbusServer.upsertRegister(item);
    simulator.upsertRegister(item);
    broadcast({ type: 'register:updated', payload: item });
    res.json(item);
  });

  app.post('/api/registers/:id/toggle', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid register id.' });
      return;
    }

    const existing = db.select().from(registers).where(eq(registers.id, id)).get();
    if (!existing) {
      res.status(404).json({ error: 'Register not found.' });
      return;
    }

    const nextVal = existing.value ? 0 : 1;
    const now = Date.now();
    db.update(registers)
      .set({ value: nextVal, updatedAt: now })
      .where(eq(registers.id, id))
      .run();

    modbusServer.updateRegisterValue(id, nextVal, now);
    simulator.updateValue(id, nextVal, now);

    const cfg = getServerConfig();
    broadcast({
      type: 'registers:delta',
      payload: { plcId: cfg.activePlcId, updates: [{ id, value: nextVal, updatedAt: now }] },
    });

    res.json({ id, value: nextVal, updatedAt: now });
  });

  app.delete('/api/registers/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid register id.' });
      return;
    }
    const existing = db.select().from(registers).where(eq(registers.id, id)).get();
    if (!existing) {
      res.status(404).json({ error: 'Register not found.' });
      return;
    }
    db.delete(registers).where(eq(registers.id, id)).run();
    modbusServer.deleteRegister(id);
    simulator.deleteRegister(id);
    broadcast({ type: 'register:deleted', payload: { id, plcId: existing.plcId as PlcId } });
    res.json({ deleted: true, id });
  });

  app.get('/api/logs', (_req: Request, res: Response) => {
    res.json(getRecentLogs(150));
  });

  app.delete('/api/logs', (_req: Request, res: Response) => {
    db.delete(transactionLogs).run();
    broadcast({ type: 'logs:cleared' });
    res.json({ cleared: true });
  });

  app.post('/api/modbus/probe', async (req: Request, res: Response) => {
    const status = modbusServer.getStatus();
    if (!status.running) {
      res.status(409).json({ error: 'Modbus TCP server is stopped. Start it first.' });
      return;
    }
    const fc = Number(req.body?.fc ?? 3);
    if (![1, 2, 3, 4, 5, 6].includes(fc)) {
      res.status(400).json({ error: 'Probe supports FC01-FC06.' });
      return;
    }
    const address = Math.max(0, Math.min(65535, Math.round(Number(req.body?.address ?? 0))));
    const quantityOrValue = Math.max(
      0,
      Math.min(65535, Math.round(Number(req.body?.quantityOrValue ?? (fc <= 4 ? 4 : 1))))
    );
    const result = await sendModbusTcpProbe({
      host: status.bindIp,
      port: status.port,
      unitId: status.unitId,
      fc: fc as 1 | 2 | 3 | 4 | 5 | 6,
      address,
      quantityOrValue,
    });
    res.json(result);
  });

  // Quick health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    const regCount = db.select({ count: sql<number>`count(*)` }).from(registers).get()?.count ?? 0;
    res.json({ ok: true, modbusRunning: modbusServer.getStatus().running, regCount });
  });

  // ── Vite Dev Middleware / Production Static Serve ──────────────────────────

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const httpPort = Number(process.env.PORT || 3000);
  server.listen(httpPort, '0.0.0.0', () => {
    console.log(`[Modbus Emulator] Web UI listening on http://localhost:${httpPort}`);
    console.log(
      `[Modbus Emulator] Modbus TCP server ${
        modbusServer.getStatus().running
          ? `listening on ${initialConfig.bindIp}:${initialConfig.port} (Unit ID ${initialConfig.unitId})`
          : `stopped (${modbusServer.getStatus().error ?? 'ready'})`
      }`
    );
  });

  const shutdown = async () => {
    simulator.stop();
    await modbusServer.stop();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Modbus Emulator] Fatal boot error:', err);
  process.exit(1);
});
