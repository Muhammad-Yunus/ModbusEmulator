import { useMemo, useState } from 'react';
import {
  Switch,
  Input,
  Select,
} from '@fluentui/react-components';
import {
  Pin,
  Plus,
  Sparkles,
  Trash2,
  X,
  Save,
} from 'lucide-react';
import type {
  ModbusRegisterType,
  PlcId,
  RegisterDataType,
  RegisterItem,
  RegisterPermission,
  SimulationMode,
} from '../../shared/types';
import { formatModiconAddress, formatRegisterValue } from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';

interface RegisterDrawerProps {
  open: boolean;
  plcId: PlcId;
  plcName: string;
  registers: RegisterItem[];
  onClose: () => void;
  onToggleRegister: (id: number) => void;
  onUpdateRegister: (id: number, patch: Partial<RegisterItem>) => Promise<boolean>;
  onCreateRegister: (payload: Omit<RegisterItem, 'id' | 'updatedAt'>) => Promise<boolean>;
  onDeleteRegister: (id: number) => Promise<boolean>;
}

type FilterTab = 'ALL' | ModbusRegisterType;

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'DISCRETE_INPUT', label: 'Inputs (X)' },
  { id: 'COIL', label: 'Coils (Y/M)' },
  { id: 'HOLDING_REGISTER', label: 'Holding (D)' },
  { id: 'INPUT_REGISTER', label: 'Input Reg (IR)' },
];

const SIM_MODES: SimulationMode[] = ['STATIC', 'SINE', 'RANDOM', 'INCREMENT', 'PULSE'];

export function RegisterDrawer({
  open,
  plcId,
  plcName,
  registers,
  onClose,
  onToggleRegister,
  onUpdateRegister,
  onCreateRegister,
  onDeleteRegister,
}: RegisterDrawerProps) {
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Partial<RegisterItem>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RegisterItem | null>(null);
  const [newReg, setNewReg] = useState<{
    tag: string;
    modbusType: ModbusRegisterType;
    address: string;
    name: string;
    unit: string;
    dataType: RegisterDataType;
    permission: RegisterPermission;
    value: string;
  }>({
    tag: 'D50',
    modbusType: 'HOLDING_REGISTER',
    address: '50',
    name: 'Custom Setpoint',
    unit: '',
    dataType: 'UINT16',
    permission: 'RW',
    value: '100',
  });

  const filtered = useMemo(() => {
    const list = filter === 'ALL' ? registers : registers.filter((r) => r.modbusType === filter);
    return [...list].sort((a, b) => {
      if (a.modbusType !== b.modbusType) return a.modbusType.localeCompare(b.modbusType);
      return a.address - b.address;
    });
  }, [registers, filter]);

  if (!open) return null;

  const startEdit = (reg: RegisterItem) => {
    setEditingId(reg.id);
    setDraft({ ...reg });
  };

  const commitEdit = async (id: number) => {
    const ok = await onUpdateRegister(id, draft);
    if (ok) {
      setEditingId(null);
      setDraft({});
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onCreateRegister({
      plcId,
      tag: newReg.tag.trim() || 'D50',
      modbusType: newReg.modbusType,
      address: Math.max(0, parseInt(newReg.address, 10) || 0),
      name: newReg.name.trim() || 'Custom Register',
      description: 'User-defined register',
      unit: newReg.unit.trim(),
      dataType: newReg.dataType,
      permission: newReg.permission,
      enabled: true,
      pinned: true,
      callout: false,
      value: parseFloat(newReg.value) || 0,
      simMode: 'STATIC',
      simMin: 0,
      simMax: 100,
      simStep: 1,
      simIntervalMs: 1500,
      simEnabled: false,
    });
    if (ok) {
      setShowAdd(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35">
      <div
        className="fixed inset-0"
        aria-hidden="true"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-[920px] flex-col border-l-[4px] border-black bg-[#E9FCFF] shadow-[-8px_0_0_rgba(0,0,0,0.2)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-black bg-white px-5 py-3.5">
          <div>
            <h2 className="font-display text-[18px] uppercase text-black">
              Pin &amp; Register Configurator
            </h2>
            <p className="text-[12px] font-bold text-black/70">
              {plcName} · Live values sync immediately with Modbus TCP Masters
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="nb-btn flex items-center gap-1.5 px-3 py-1.5 text-[12px] uppercase"
              style={{ backgroundColor: '#99E885' }}
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add Register</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="nb-btn flex h-9 w-9 items-center justify-center bg-white"
              aria-label="Close Register Configurator"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Add Register Form */}
        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="border-b-[3px] border-black bg-[#F7CB46] px-5 py-3.5"
          >
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase">Tag</label>
                <Input
                  size="small"
                  className="nb-input"
                  value={newReg.tag}
                  onChange={(_, d) => setNewReg((p) => ({ ...p, tag: d.value }))}
                  required
                />
              </div>
              <div className="flex flex-col gap-1 col-span-1 sm:col-span-2">
                <label className="text-[10px] font-extrabold uppercase">Type</label>
                <Select
                  size="small"
                  className="nb-input"
                  value={newReg.modbusType}
                  onChange={(_, d) => {
                    const t = d.value as ModbusRegisterType;
                    const isBool = t === 'COIL' || t === 'DISCRETE_INPUT';
                    setNewReg((p) => ({
                      ...p,
                      modbusType: t,
                      dataType: isBool ? 'BOOL' : 'UINT16',
                    }));
                  }}
                >
                  <option value="HOLDING_REGISTER">Holding (FC03/06)</option>
                  <option value="INPUT_REGISTER">Input Reg (FC04)</option>
                  <option value="COIL">Coil (FC01/05)</option>
                  <option value="DISCRETE_INPUT">Discrete In (FC02)</option>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase">Offset</label>
                <Input
                  size="small"
                  type="number"
                  className="nb-input font-mono-tabular"
                  value={newReg.address}
                  onChange={(_, d) => setNewReg((p) => ({ ...p, address: d.value }))}
                  required
                />
              </div>
              <div className="flex flex-col gap-1 col-span-2">
                <label className="text-[10px] font-extrabold uppercase">Label</label>
                <Input
                  size="small"
                  className="nb-input"
                  value={newReg.name}
                  onChange={(_, d) => setNewReg((p) => ({ ...p, name: d.value }))}
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase">Unit</label>
                <Input
                  size="small"
                  className="nb-input"
                  value={newReg.unit}
                  placeholder="RPM"
                  onChange={(_, d) => setNewReg((p) => ({ ...p, unit: d.value }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase">Value</label>
                <Input
                  size="small"
                  type="number"
                  step="any"
                  className="nb-input font-mono-tabular"
                  value={newReg.value}
                  onChange={(_, d) => setNewReg((p) => ({ ...p, value: d.value }))}
                />
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Select
                  size="small"
                  className="nb-input"
                  value={newReg.dataType}
                  onChange={(_, d) =>
                    setNewReg((p) => ({ ...p, dataType: d.value as RegisterDataType }))
                  }
                >
                  <option value="BOOL">BOOL</option>
                  <option value="UINT16">UINT16</option>
                  <option value="INT16">INT16</option>
                  <option value="FLOAT32">FLOAT32</option>
                  <option value="HEX">HEX</option>
                </Select>
                <Select
                  size="small"
                  className="nb-input"
                  value={newReg.permission}
                  onChange={(_, d) =>
                    setNewReg((p) => ({ ...p, permission: d.value as RegisterPermission }))
                  }
                >
                  <option value="RW">Read / Write</option>
                  <option value="RO">Read Only</option>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="nb-btn bg-white px-3 py-1 text-[12px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="nb-btn bg-black px-3.5 py-1 text-[12px] text-white"
                >
                  Create Register
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b-[3px] border-black bg-[#DCF8FF] px-5 py-2.5">
          {FILTER_TABS.map((t) => {
            const active = filter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className="nb-btn px-3 py-1 text-[12px] whitespace-nowrap"
                style={{
                  backgroundColor: active ? '#FE90E8' : '#FFFFFF',
                }}
              >
                {t.label}
              </button>
            );
          })}
          <span className="ml-auto font-mono-tabular text-[12px] font-bold text-black/75">
            {filtered.length} registers
          </span>
        </div>

        {/* Register List */}
        <div className="nb-scroll flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-col gap-3">
            {filtered.map((reg) => {
              const isEditing = editingId === reg.id;
              const isBool = reg.dataType === 'BOOL';

              return (
                <div
                  key={reg.id}
                  className="nb-card rounded-[10px] px-4 py-3"
                  style={{ opacity: reg.enabled ? 1 : 0.65 }}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Tag + Address Badge */}
                    <div className="flex min-w-[116px] flex-col">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="rounded-md border-2 border-black px-2 py-0.5 font-mono-tabular text-[12px] font-bold"
                          style={{
                            backgroundColor:
                              reg.modbusType === 'COIL'
                                ? '#FE90E8'
                                : reg.modbusType === 'DISCRETE_INPUT'
                                ? '#99E885'
                                : reg.modbusType === 'HOLDING_REGISTER'
                                ? '#F7CB46'
                                : '#FFDC8B',
                          }}
                        >
                          {reg.tag}
                        </span>
                        <span className="text-[11px] font-bold text-black/60 font-mono-tabular">
                          #{formatModiconAddress(reg.modbusType, reg.address)}
                        </span>
                      </div>
                      <span className="mt-0.5 text-[10px] font-bold uppercase text-black/60">
                        {reg.dataType} · {reg.permission}
                      </span>
                    </div>

                    {/* Name & Description */}
                    <div className="min-w-[150px] flex-1">
                      <div className="text-[14px] font-extrabold text-black leading-tight">
                        {reg.name}
                      </div>
                      <div className="text-[11px] font-medium text-black/65">
                        Offset {reg.address}
                        {reg.simEnabled && reg.simMode !== 'STATIC'
                          ? ` · Sim: ${reg.simMode} (${reg.simIntervalMs}ms)`
                          : ''}
                      </div>
                    </div>

                    {/* Live Value Control */}
                    <div className="flex items-center gap-2">
                      {isBool ? (
                        <button
                          type="button"
                          onClick={() => onToggleRegister(reg.id)}
                          className="nb-btn min-w-[92px] px-3 py-1 font-mono-tabular text-[12px]"
                          style={{ backgroundColor: reg.value ? '#99E885' : '#FE90E8' }}
                        >
                          {reg.value ? 'ON (1)' : 'OFF (0)'}
                        </button>
                      ) : (
                        <div className="nb-pill-rect flex items-center bg-[#F6FCFF] px-3 py-1 font-mono-tabular text-[13px] font-bold min-w-[100px] justify-center">
                          {formatRegisterValue(reg)}
                        </div>
                      )}
                    </div>

                    {/* Quick Flags */}
                    <div className="flex items-center gap-1.5">
                      {(() => {
                        const isGpio = /^(X|Y)\d+$/i.test(reg.tag);
                        const isPinned = isGpio
                          ? Boolean(reg.pinned || reg.callout)
                          : Boolean(reg.pinned);
                        const nextPinned = !isPinned;
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateRegister(
                                reg.id,
                                isGpio
                                  ? { pinned: nextPinned, callout: nextPinned }
                                  : { pinned: nextPinned }
                              )
                            }
                            title={
                              isGpio
                                ? isPinned
                                  ? 'Unpin from 2D PLC overlay & telemetry strip'
                                  : 'Pin to 2D PLC overlay & telemetry strip'
                                : isPinned
                                ? 'Unpin from MEM telemetry strip'
                                : 'Pin to MEM telemetry strip'
                            }
                            className="nb-btn flex h-8 w-8 items-center justify-center"
                            style={{ backgroundColor: isPinned ? '#F7CB46' : '#FFFFFF' }}
                          >
                            <Pin className="h-3.5 w-3.5 stroke-[2.5]" />
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingId(null) : startEdit(reg))}
                        className="nb-btn flex h-8 items-center gap-1 px-2.5 text-[11px] uppercase"
                        style={{
                          backgroundColor: isEditing
                            ? '#000000'
                            : reg.simEnabled
                            ? '#99E885'
                            : '#FFFFFF',
                          color: isEditing ? '#FFFFFF' : '#000000',
                        }}
                        title="Edit label, live value, and dummy data generator"
                      >
                        <Sparkles className="h-3.5 w-3.5 stroke-[2.5]" />
                        <span>{isEditing ? 'Close' : 'Edit / Sim'}</span>
                      </button>

                      <Switch
                        checked={reg.enabled}
                        onChange={(_, d) => onUpdateRegister(reg.id, { enabled: d.checked })}
                        aria-label={`Enable ${reg.tag}`}
                      />

                      <button
                        type="button"
                        onClick={() => setPendingDelete(reg)}
                        className="nb-btn flex h-8 w-8 items-center justify-center bg-white hover:bg-[#FF8E8E]"
                        title={`Delete ${reg.tag}`}
                        aria-label={`Delete ${reg.tag}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Edit & Dummy Data Generator */}
                  {isEditing && (
                    <div className="mt-3 border-t-2 border-dashed border-black pt-3">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-extrabold uppercase">Label</label>
                          <Input
                            size="small"
                            className="nb-input"
                            value={draft.name ?? ''}
                            onChange={(_, d) => setDraft((p) => ({ ...p, name: d.value }))}
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-extrabold uppercase">Unit</label>
                          <Input
                            size="small"
                            className="nb-input"
                            value={draft.unit ?? ''}
                            onChange={(_, d) => setDraft((p) => ({ ...p, unit: d.value }))}
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-extrabold uppercase">Live Value</label>
                          <Input
                            size="small"
                            type="number"
                            step="any"
                            className="nb-input font-mono-tabular"
                            value={String(draft.value ?? 0)}
                            onChange={(_, d) =>
                              setDraft((p) => ({ ...p, value: parseFloat(d.value) || 0 }))
                            }
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-extrabold uppercase">Data Type</label>
                          <Select
                            size="small"
                            className="nb-input"
                            value={draft.dataType ?? reg.dataType}
                            onChange={(_, d) =>
                              setDraft((p) => ({ ...p, dataType: d.value as RegisterDataType }))
                            }
                          >
                            <option value="BOOL">BOOL</option>
                            <option value="UINT16">UINT16</option>
                            <option value="INT16">INT16</option>
                            <option value="FLOAT32">FLOAT32</option>
                            <option value="HEX">HEX</option>
                          </Select>
                        </div>
                      </div>

                      {/* Dummy Data Generator Row */}
                      <div className="mt-3 rounded-lg border-2 border-black bg-[#F7CB46]/35 p-3">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wide">
                            Dummy Data Generator
                          </span>
                          <Switch
                            label={draft.simEnabled ? 'Auto-Sim ON' : 'Auto-Sim OFF'}
                            checked={Boolean(draft.simEnabled)}
                            onChange={(_, d) => setDraft((p) => ({ ...p, simEnabled: d.checked }))}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-extrabold uppercase">Mode</label>
                            <Select
                              size="small"
                              className="nb-input"
                              value={draft.simMode ?? reg.simMode}
                              onChange={(_, d) =>
                                setDraft((p) => ({ ...p, simMode: d.value as SimulationMode }))
                              }
                            >
                              {SIM_MODES.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </Select>
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-extrabold uppercase">Min</label>
                            <Input
                              size="small"
                              type="number"
                              step="any"
                              className="nb-input font-mono-tabular"
                              value={String(draft.simMin ?? 0)}
                              onChange={(_, d) =>
                                setDraft((p) => ({ ...p, simMin: parseFloat(d.value) || 0 }))
                              }
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-extrabold uppercase">Max</label>
                            <Input
                              size="small"
                              type="number"
                              step="any"
                              className="nb-input font-mono-tabular"
                              value={String(draft.simMax ?? 100)}
                              onChange={(_, d) =>
                                setDraft((p) => ({ ...p, simMax: parseFloat(d.value) || 0 }))
                              }
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-extrabold uppercase">Step</label>
                            <Input
                              size="small"
                              type="number"
                              step="any"
                              className="nb-input font-mono-tabular"
                              value={String(draft.simStep ?? 1)}
                              onChange={(_, d) =>
                                setDraft((p) => ({ ...p, simStep: parseFloat(d.value) || 1 }))
                              }
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-extrabold uppercase">Interval ms</label>
                            <Input
                              size="small"
                              type="number"
                              min={250}
                              step={100}
                              className="nb-input font-mono-tabular"
                              value={String(draft.simIntervalMs ?? 1000)}
                              onChange={(_, d) =>
                                setDraft((p) => ({
                                  ...p,
                                  simIntervalMs: parseInt(d.value, 10) || 1000,
                                }))
                              }
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <Select
                          size="small"
                          className="nb-input"
                          value={draft.permission ?? reg.permission}
                          onChange={(_, d) =>
                            setDraft((p) => ({ ...p, permission: d.value as RegisterPermission }))
                          }
                        >
                          <option value="RW">Read / Write (RW)</option>
                          <option value="RO">Read Only (RO)</option>
                        </Select>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="nb-btn bg-white px-3 py-1.5 text-[12px]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => commitEdit(reg.id)}
                            className="nb-btn flex items-center gap-1.5 px-4 py-1.5 text-[12px]"
                            style={{ backgroundColor: '#99E885' }}
                          >
                            <Save className="h-3.5 w-3.5 stroke-[2.5]" />
                            <span>Save Changes</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete Register?"
        message={
          pendingDelete
            ? `Are you sure you want to delete register ${pendingDelete.tag} (${pendingDelete.name})? This action cannot be undone.`
            : ''
        }
        confirmLabel="Yes, Delete"
        cancelLabel="Cancel"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            void onDeleteRegister(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
