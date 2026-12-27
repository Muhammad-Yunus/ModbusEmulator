import { useState } from 'react';
import {
  Activity,
  Check,
  Download,
  Gauge,
  Hash,
  Monitor,
  Network,
  Thermometer,
  ToggleRight,
} from 'lucide-react';
import type {
  ModbusRegisterType,
  ModbusServerStatus,
  RegisterItem,
  ServerConfig,
} from '../../shared/types';
import { formatModiconAddress, formatRegisterValue } from '../utils/format';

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

interface FlatRegisterExportItem {
  plcId: string;
  tag: string;
  label: string;
  description: string;
  category: 'GPIO_INPUT' | 'GPIO_OUTPUT' | 'MEMORY_COIL' | 'HOLDING_REG' | 'INPUT_REG';
  modbusType: ModbusRegisterType;
  functionCode: string;
  address: number;
  modbusAddress: number;
  dataType: string;
  wordCount: number;
  byteOrder: string;
  unit: string;
  permission: string;
  enabled: boolean;
  mappedOn2D: boolean;
  pinned: boolean;
  value: number;
}

function isPhysicalGpioTag(tag: string): boolean {
  return /^(X|Y)\d+$/i.test(tag);
}

function getFunctionCode(type: ModbusRegisterType): string {
  switch (type) {
    case 'COIL':
      return 'FC01/FC05/FC15';
    case 'DISCRETE_INPUT':
      return 'FC02';
    case 'HOLDING_REGISTER':
      return 'FC03/FC06/FC16';
    case 'INPUT_REGISTER':
      return 'FC04';
  }
}

function getCategory(reg: RegisterItem): FlatRegisterExportItem['category'] {
  if (/^X\d+$/i.test(reg.tag)) return 'GPIO_INPUT';
  if (/^Y\d+$/i.test(reg.tag)) return 'GPIO_OUTPUT';
  if (reg.modbusType === 'COIL') return 'MEMORY_COIL';
  if (reg.modbusType === 'INPUT_REGISTER') return 'INPUT_REG';
  return 'HOLDING_REG';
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
  const [exported, setExported] = useState(false);

  const enabledCount = registers.filter((r) => r.enabled).length;
  const masterCount = status?.clients.length ?? 0;

  // 1) Physical GPIO pills strictly synced with the 2D PLC canvas overlays & drawer pin!
  const gpioOverlayRegs = registers
    .filter((r) => r.enabled && (r.callout || r.pinned) && isPhysicalGpioTag(r.tag))
    .sort((a, b) => {
      // Inputs (X) first or outputs (Y) first? Keep Y before X or natural type order matching PLC
      if (a.modbusType !== b.modbusType) {
        return a.modbusType === 'COIL' ? -1 : 1;
      }
      return a.address - b.address;
    });

  // 2) Virtual / Memory registers (D, M, IR) that have no physical screw terminal on 2D PLC
  const memoryPinnedRegs = registers
    .filter((r) => r.enabled && r.pinned && !isPhysicalGpioTag(r.tag))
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

  const handleExportJson = () => {
    const plcId = config?.activePlcId ?? registers[0]?.plcId ?? 'plc';
    const order: Record<string, number> = {
      DISCRETE_INPUT: 0,
      COIL: 1,
      HOLDING_REGISTER: 2,
      INPUT_REGISTER: 3,
    };

    const flatPayload: FlatRegisterExportItem[] = [...registers]
      .sort((a, b) => {
        if (order[a.modbusType] !== order[b.modbusType]) {
          return order[a.modbusType] - order[b.modbusType];
        }
        return a.address - b.address;
      })
      .map((reg) => ({
        plcId: reg.plcId,
        tag: reg.tag,
        label: reg.name,
        description: reg.description,
        category: getCategory(reg),
        modbusType: reg.modbusType,
        functionCode: getFunctionCode(reg.modbusType),
        address: reg.address,
        modbusAddress: Number(formatModiconAddress(reg.modbusType, reg.address)),
        dataType: reg.dataType,
        wordCount: reg.dataType === 'FLOAT32' ? 2 : 1,
        byteOrder: reg.dataType === 'FLOAT32' ? 'BIG_ENDIAN' : '',
        unit: reg.unit,
        permission: reg.permission,
        enabled: reg.enabled,
        mappedOn2D: Boolean((reg.callout || reg.pinned) && isPhysicalGpioTag(reg.tag)),
        pinned: isPhysicalGpioTag(reg.tag) ? Boolean(reg.callout || reg.pinned) : reg.pinned,
        value: reg.value,
      }));

    const blob = new Blob([JSON.stringify(flatPayload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `modbus-mapping-${plcId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setExported(true);
    window.setTimeout(() => setExported(false), 1600);
  };

  return (
    <div className="relative shrink-0 rounded-b-[5px] border-t-[3px] border-black bg-white px-5 py-2.5">
      {/* Row 1: Summary Stat Pills + Export JSON */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenRegisters}
          className="nb-btn flex items-center gap-2 px-3.5 py-1 text-[13px] font-extrabold whitespace-nowrap"
          style={{ backgroundColor: '#F7CB46' }}
          title={`${enabledCount} total active Modbus registers (${gpioOverlayRegs.length} mapped on 2D PLC) — Click to configure`}
        >
          <Activity className="h-4 w-4 stroke-[2.6]" />
          <span className="font-mono-tabular">
            Active Registers: {enabledCount}
          </span>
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

        <button
          type="button"
          onClick={handleExportJson}
          className="nb-btn flex items-center gap-1.5 px-3.5 py-1 text-[13px] font-extrabold whitespace-nowrap"
          style={{ backgroundColor: exported ? '#99E885' : '#C0F7FE' }}
          title="Export flat JSON array of register mappings (address, FC, label, unit, enabled, mappedOn2D)"
        >
          {exported ? (
            <Check className="h-4 w-4 stroke-[2.8]" />
          ) : (
            <Download className="h-4 w-4 stroke-[2.6]" />
          )}
          <span>{exported ? 'Exported!' : 'Export JSON'}</span>
        </button>
      </div>

      {/* Row 2: Clearly Separated — 2D GPIO (synced with canvas) | MEM (virtual registers) */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {/* Group 1: Physical GPIO mapped on 2D PLC */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono-tabular text-[10px] font-extrabold uppercase tracking-wider text-black/60 mr-0.5">
            2D GPIO:
          </span>
          {gpioOverlayRegs.map((reg) => (
            <button
              key={reg.id}
              type="button"
              onClick={() =>
                reg.dataType === 'BOOL' ? onToggleRegister(reg.id) : onInspectRegister(reg)
              }
              className="nb-btn flex items-center gap-1.5 px-2.5 py-0.5 text-[12px] font-extrabold whitespace-nowrap"
              style={{ backgroundColor: getRegisterPillBg(reg) }}
              title={`[2D Pin Overlay] ${reg.name} — Click to toggle`}
            >
              <span className="font-mono-tabular font-bold">
                {reg.tag}: {formatRegisterValue(reg)}
              </span>
            </button>
          ))}
          {gpioOverlayRegs.length === 0 && (
            <span className="text-[11px] font-bold text-black/45">
              Click any pin on PLC above
            </span>
          )}
        </div>

        {memoryPinnedRegs.length > 0 && (
          <>
            <span className="hidden h-5 w-[2px] bg-black/20 sm:inline-block" aria-hidden="true" />
            {/* Group 2: Memory / Internal Registers (no physical terminal on 2D unit) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-tabular text-[10px] font-extrabold uppercase tracking-wider text-black/60 mr-0.5">
                MEM:
              </span>
              {memoryPinnedRegs.map((reg) => (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() =>
                    reg.dataType === 'BOOL' ? onToggleRegister(reg.id) : onInspectRegister(reg)
                  }
                  className="nb-btn flex items-center gap-1.5 px-2.5 py-0.5 text-[12px] font-extrabold whitespace-nowrap"
                  style={{ backgroundColor: getRegisterPillBg(reg) }}
                  title={`[Virtual Memory Register] ${reg.name} — Click to ${
                    reg.dataType === 'BOOL' ? 'toggle' : 'edit / simulate'
                  }`}
                >
                  {getRegisterIcon(reg)}
                  <span className="font-mono-tabular font-bold">
                    {reg.tag}: {formatRegisterValue(reg)}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
