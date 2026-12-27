import type { ModbusRegisterType, RegisterItem } from '../../shared/types';

export function formatRegisterValue(reg: RegisterItem): string {
  if (reg.dataType === 'BOOL') {
    if (reg.tag.startsWith('M')) {
      return reg.value ? 'ACTIVE' : 'IDLE';
    }
    return reg.value ? '1 (ON)' : '0 (OFF)';
  }
  if (reg.dataType === 'HEX') {
    const val = Math.max(0, Math.min(65535, Math.round(reg.value)));
    return `0x${val.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  if (reg.dataType === 'FLOAT32') {
    const num = Number.isFinite(reg.value) ? reg.value.toFixed(1) : '0.0';
    return reg.unit ? `${num} ${reg.unit}` : num;
  }
  const intVal = Math.round(reg.value);
  return reg.unit ? `${intVal} ${reg.unit}` : `${intVal}`;
}

export function formatShortAddress(type: ModbusRegisterType, address: number): string {
  switch (type) {
    case 'COIL':
      return `0x${String(address + 1).padStart(4, '0')} · FC01/05`;
    case 'DISCRETE_INPUT':
      return `1x${String(address + 1).padStart(4, '0')} · FC02`;
    case 'HOLDING_REGISTER':
      return `4x${String(address + 1).padStart(4, '0')} · FC03/06`;
    case 'INPUT_REGISTER':
      return `3x${String(address + 1).padStart(4, '0')} · FC04`;
  }
}

export function formatModiconAddress(type: ModbusRegisterType, address: number): string {
  const base =
    type === 'COIL'
      ? 1
      : type === 'DISCRETE_INPUT'
      ? 10001
      : type === 'INPUT_REGISTER'
      ? 30001
      : 40001;
  return String(base + address);
}

export function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function getDisplayHost(bindIp: string, clientIp?: string): string {
  if (clientIp && clientIp !== 'unknown') return clientIp;
  return bindIp || '0.0.0.0';
}
