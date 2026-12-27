import {
  Activity,
  Gauge,
  Hash,
  Monitor,
  Network,
  Thermometer,
  ToggleRight,
} from 'lucide-react';
import type {
  ModbusServerStatus,
  RegisterItem,
  ServerConfig,
} from '../../shared/types';
import { formatRegisterValue } from '../utils/format';

interface TelemetryStripProps {
  registers: RegisterItem[];
  config: ServerConfig | null;
  status: ModbusServerStatus | null;
  onOpenRegisters: () => void;
  onOpenNetwork: () => void;
  onOpenLogs: () => void;
  onToggleRegister: (id: number) => void;
  onInspectRegister: (reg: RegisterItem) => void;
}

function getRegisterIcon(reg: RegisterItem) {
  if (reg.unit.includes('RPM')) return <Gauge className="h-4 w-4 shrink-0 stroke-[2.6]" />;
  if (reg.unit.includes('°C')) return <Thermometer className="h-4 w-4 shrink-0 stroke-[2.6]" />;
  if (reg.dataType === 'BOOL' && reg.tag.startsWith('M'))
    return <ToggleRight className="h-4 w-4 shrink-0 stroke-[2.6]" />;
  if (reg.dataType === 'BOOL') return null;
  return <Hash className="h-4 w-4 shrink-0 stroke-[2.6]" />;
}

function getRegisterPillBg(reg: RegisterItem): string {
  if (reg.dataType === 'BOOL') {
    return reg.value ? '#99E885' : '#FE90E8';
  }
  if (reg.tag === 'D0' || reg.tag === 'D10') {
    return '#F7CB46';
  }
  return '#FFFFFF';
}

export function TelemetryStrip({
  registers,
  config,
  status,
  onOpenRegisters,
  onOpenNetwork,
  onOpenLogs,
  onToggleRegister,
  onInspectRegister,
}: TelemetryStripProps) {
  const enabledCount = registers.filter((r) => r.enabled).length;
  const masterCount = status?.clients.length ?? 0;
  const pinnedRegs = registers
    .filter((r) => r.enabled && r.pinned)
    .sort((a, b) => {
      const order: Record<string, number> = {
        HOLDING_REGISTER: 0,
        INPUT_REGISTER: 1,
        COIL: 2,
        DISCRETE_INPUT: 3,
      };
      if (order[a.modbusType] !== order[b.modbusType]) {
        return order[a.modbusType] - order[b.modbusType];
      }
      return a.address - b.address;
    });

  return (
    <div className="relative shrink-0 rounded-b-[5px] border-t-[3px] border-black bg-white px-5 py-2.5">
      {/* Row 1: Summary Stat Pills */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenRegisters}
          className="nb-btn flex items-center gap-2 px-3.5 py-1 text-[13px] font-extrabold whitespace-nowrap"
          style={{ backgroundColor: '#F7CB46' }}
          title="Open Pin & Register Configurator + Dummy Data Generator"
        >
          <Activity className="h-4 w-4 stroke-[2.6]" />
          <span className="font-mono-tabular">Active Registers: {enabledCount}</span>
        </button>

        <button
          type="button"
          onClick={onOpenLogs}
          className="nb-btn flex items-center gap-2 px-3.5 py-1 text-[13px] font-extrabold whitespace-nowrap"
          style={{ backgroundColor: '#FE90E8' }}
          title="View connected Modbus TCP Masters and raw frame logs"
        >
          <Monitor className="h-4 w-4 stroke-[2.6]" />
          <span className="font-mono-tabular">Active Masters: {masterCount} Accessing</span>
        </button>

        <button
          type="button"
          onClick={onOpenNetwork}
          className="nb-btn flex items-center gap-2 bg-white px-3.5 py-1 text-[13px] font-extrabold whitespace-nowrap"
          title="Edit Bind IP, TCP Port, and Unit ID"
        >
          <Network className="h-4 w-4 stroke-[2.6]" />
          <span className="font-mono-tabular">
            Modbus Port: {config?.port ?? 5020} · Unit ID {config?.unitId ?? 1}
          </span>
        </button>
      </div>

      {/* Row 2: Live Pinned Register Value Pills */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {pinnedRegs.map((reg) => (
          <button
            key={reg.id}
            type="button"
            onClick={() =>
              reg.dataType === 'BOOL' ? onToggleRegister(reg.id) : onInspectRegister(reg)
            }
            className="nb-btn flex items-center gap-1.5 px-3 py-1 text-[13px] font-extrabold whitespace-nowrap"
            style={{ backgroundColor: getRegisterPillBg(reg) }}
            title={`${reg.name} — Click to ${reg.dataType === 'BOOL' ? 'toggle' : 'edit / simulate'}`}
          >
            {getRegisterIcon(reg)}
            <span className="font-mono-tabular font-bold">
              {reg.tag}: {formatRegisterValue(reg)}
            </span>
          </button>
        ))}

        {pinnedRegs.length === 0 && (
          <span className="text-[12px] font-bold text-black/60">
            No pinned registers yet. Click Active Registers to configure and pin live values.
          </span>
        )}
      </div>
    </div>
  );
}
