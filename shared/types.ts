export type PlcId = 'haiwell-ac10-s0r' | 'mitsubishi-fx5u-32mr';

export type ModbusRegisterType =
  | 'COIL'
  | 'DISCRETE_INPUT'
  | 'HOLDING_REGISTER'
  | 'INPUT_REGISTER';

export type RegisterDataType = 'BOOL' | 'UINT16' | 'INT16' | 'FLOAT32' | 'HEX';

export type RegisterPermission = 'RW' | 'RO';

export type SimulationMode = 'STATIC' | 'SINE' | 'RANDOM' | 'INCREMENT' | 'PULSE';

export interface PlcProfile {
  id: PlcId;
  name: string;
  shortName: string;
  manufacturer: string;
  description: string;
  orientation: 'vertical' | 'horizontal';
  imageUrl: string;
  isActive: boolean;
}

export interface ServerConfig {
  id: number;
  bindIp: string;
  port: number;
  unitId: number;
  activePlcId: PlcId;
  autoStart: boolean;
  relaySoundEnabled: boolean;
  updatedAt: number;
}

export interface PlcBadgePos {
  x: number;
  y: number;
}

export type WireMode = 'vh' | 'hv' | 'z-h' | 'z-v';

export interface PlcWireOverride {
  mode: WireMode;
  midPct?: number;
}

export interface PlcLayoutState {
  badges: Record<string, PlcBadgePos>;
  wires: Record<string, PlcWireOverride>;
}

export type PlcLayoutMap = Partial<Record<PlcId, PlcLayoutState>>;

export interface RegisterItem {
  id: number;
  plcId: PlcId;
  tag: string;
  modbusType: ModbusRegisterType;
  address: number;
  name: string;
  description: string;
  unit: string;
  dataType: RegisterDataType;
  permission: RegisterPermission;
  enabled: boolean;
  pinned: boolean;
  callout: boolean;
  value: number;
  simMode: SimulationMode;
  simMin: number;
  simMax: number;
  simStep: number;
  simIntervalMs: number;
  simEnabled: boolean;
  updatedAt: number;
}

export interface TransactionLogItem {
  id: number;
  timestamp: number;
  clientIp: string;
  clientPort: number;
  unitId: number;
  fc: number;
  fcName: string;
  direction: 'R' | 'W';
  address: number;
  quantity: number;
  tag: string;
  valueSummary: string;
  rawHex: string;
  latencyMs: number;
  status: 'OK' | 'ERR';
}

export interface ConnectedClientInfo {
  id: string;
  ip: string;
  port: number;
  connectedAt: number;
  lastActivity: number;
  packetsRx: number;
  packetsTx: number;
  lastLatencyMs: number;
}

export interface ModbusServerStatus {
  running: boolean;
  bindIp: string;
  port: number;
  unitId: number;
  error: string | null;
  startedAt: number | null;
  rxPackets: number;
  txPackets: number;
  latencyMs: number;
  clients: ConnectedClientInfo[];
}

export interface NetworkInterfaceOption {
  name: string;
  address: string;
  label: string;
}

export interface EmulatorSnapshot {
  profiles: PlcProfile[];
  config: ServerConfig;
  registers: RegisterItem[];
  layouts: PlcLayoutMap;
  status: ModbusServerStatus;
  logs: TransactionLogItem[];
  interfaces: NetworkInterfaceOption[];
}

export type WsEvent =
  | { type: 'snapshot'; payload: EmulatorSnapshot }
  | { type: 'status'; payload: ModbusServerStatus }
  | { type: 'registers:delta'; payload: { plcId: PlcId; updates: Array<{ id: number; value: number; updatedAt: number }> } }
  | { type: 'register:updated'; payload: RegisterItem }
  | { type: 'register:created'; payload: RegisterItem }
  | { type: 'register:deleted'; payload: { id: number; plcId: PlcId } }
  | { type: 'plc:switched'; payload: { config: ServerConfig; profiles: PlcProfile[]; registers: RegisterItem[] } }
  | { type: 'config:updated'; payload: ServerConfig }
  | { type: 'layout:updated'; payload: { plcId: PlcId; layout: PlcLayoutState } }
  | { type: 'log:added'; payload: TransactionLogItem }
  | { type: 'logs:cleared' };
