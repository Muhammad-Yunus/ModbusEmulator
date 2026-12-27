import { useEffect, useState } from 'react';
import { Input, Select, Switch } from '@fluentui/react-components';
import { Save, X } from 'lucide-react';
import type { RegisterItem, SimulationMode } from '../../shared/types';
import { formatModiconAddress } from '../utils/format';

interface InspectorPopoverProps {
  register: RegisterItem | null;
  onClose: () => void;
  onSave: (id: number, patch: Partial<RegisterItem>) => Promise<boolean>;
}

export function InspectorPopover({ register, onClose, onSave }: InspectorPopoverProps) {
  const [value, setValue] = useState('0');
  const [simEnabled, setSimEnabled] = useState(false);
  const [simMode, setSimMode] = useState<SimulationMode>('STATIC');
  const [simMin, setSimMin] = useState('0');
  const [simMax, setSimMax] = useState('100');
  const [simIntervalMs, setSimIntervalMs] = useState('1500');

  useEffect(() => {
    if (register) {
      setValue(String(register.value));
      setSimEnabled(register.simEnabled);
      setSimMode(register.simMode);
      setSimMin(String(register.simMin));
      setSimMax(String(register.simMax));
      setSimIntervalMs(String(register.simIntervalMs));
    }
  }, [register]);

  if (!register) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSave(register.id, {
      value: parseFloat(value) || 0,
      simEnabled,
      simMode,
      simMin: parseFloat(simMin) || 0,
      simMax: parseFloat(simMax) || 100,
      simIntervalMs: Math.max(250, parseInt(simIntervalMs, 10) || 1500),
    });
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="nb-panel relative z-10 w-full max-w-[380px] overflow-hidden rounded-[12px]"
      >
        <div className="flex items-center justify-between border-b-[3px] border-black bg-[#F7CB46] px-4 py-3">
          <div>
            <div className="font-display text-[16px] text-black">
              {register.tag} · {register.name}
            </div>
            <div className="font-mono-tabular text-[11px] font-bold text-black/75">
              Addr #{formatModiconAddress(register.modbusType, register.address)} · {register.dataType}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nb-btn flex h-8 w-8 items-center justify-center bg-white"
            aria-label="Close Inspector"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        <div className="space-y-3 bg-white p-4">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-extrabold uppercase">
              Value {register.unit ? `(${register.unit})` : ''}
            </label>
            <Input
              type="number"
              step="any"
              className="nb-input font-mono-tabular"
              value={value}
              onChange={(_, d) => setValue(d.value)}
            />
          </div>

          <div className="rounded-lg border-2 border-black bg-[#E9FCFF] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase">Dummy Data Sim</span>
              <Switch
                checked={simEnabled}
                onChange={(_, d) => setSimEnabled(d.checked)}
                label={simEnabled ? 'ON' : 'OFF'}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase">Mode</label>
                <Select
                  size="small"
                  className="nb-input"
                  value={simMode}
                  onChange={(_, d) => setSimMode(d.value as SimulationMode)}
                >
                  <option value="STATIC">STATIC</option>
                  <option value="SINE">SINE</option>
                  <option value="RANDOM">RANDOM</option>
                  <option value="INCREMENT">INCREMENT</option>
                  <option value="PULSE">PULSE</option>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase">Interval ms</label>
                <Input
                  size="small"
                  type="number"
                  min={250}
                  className="nb-input font-mono-tabular"
                  value={simIntervalMs}
                  onChange={(_, d) => setSimIntervalMs(d.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase">Min</label>
                <Input
                  size="small"
                  type="number"
                  step="any"
                  className="nb-input font-mono-tabular"
                  value={simMin}
                  onChange={(_, d) => setSimMin(d.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-extrabold uppercase">Max</label>
                <Input
                  size="small"
                  type="number"
                  step="any"
                  className="nb-input font-mono-tabular"
                  value={simMax}
                  onChange={(_, d) => setSimMax(d.value)}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="nb-btn bg-white px-3.5 py-1.5 text-[12px] uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="nb-btn flex items-center gap-1.5 px-4 py-1.5 text-[12px] uppercase"
              style={{ backgroundColor: '#99E885' }}
            >
              <Save className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Write Value</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
