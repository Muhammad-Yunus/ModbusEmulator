import { useEffect, useState } from 'react';
import { Input, Select } from '@fluentui/react-components';
import { Play, Save, X, Network } from 'lucide-react';
import type {
  ModbusServerStatus,
  NetworkInterfaceOption,
  ServerConfig,
} from '../../shared/types';

interface NetworkModalProps {
  open: boolean;
  config: ServerConfig | null;
  status: ModbusServerStatus | null;
  interfaces: NetworkInterfaceOption[];
  onClose: () => void;
  onSaveConfig: (cfg: { bindIp: string; port: number; unitId: number }) => Promise<boolean>;
  onSendProbe: (opts: {
    fc: 1 | 2 | 3 | 4 | 5 | 6;
    address: number;
    quantityOrValue: number;
  }) => Promise<{
    ok: boolean;
    requestHex: string;
    responseHex: string;
    latencyMs: number;
    summary: string;
  }>;
}

export function NetworkModal({
  open,
  config,
  status,
  interfaces,
  onClose,
  onSaveConfig,
  onSendProbe,
}: NetworkModalProps) {
  const [bindIp, setBindIp] = useState('0.0.0.0');
  const [port, setPort] = useState('5020');
  const [unitId, setUnitId] = useState('1');
  const [saving, setSaving] = useState(false);

  const [probeFc, setProbeFc] = useState<1 | 2 | 3 | 4 | 5 | 6>(3);
  const [probeAddr, setProbeAddr] = useState('0');
  const [probeVal, setProbeVal] = useState('4');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<{
    ok: boolean;
    requestHex: string;
    responseHex: string;
    latencyMs: number;
    summary: string;
  } | null>(null);

  useEffect(() => {
    if (open && config) {
      setBindIp(config.bindIp);
      setPort(String(config.port));
      setUnitId(String(config.unitId));
      setProbeResult(null);
    }
  }, [open, config]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSaveConfig({
      bindIp,
      port: parseInt(port, 10) || 5020,
      unitId: parseInt(unitId, 10) || 1,
    });
    setSaving(false);
    if (ok) {
      onClose();
    }
  };

  const handleProbe = async () => {
    setProbing(true);
    const res = await onSendProbe({
      fc: probeFc,
      address: parseInt(probeAddr, 10) || 0,
      quantityOrValue: parseInt(probeVal, 10) || 1,
    });
    setProbeResult(res);
    setProbing(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />
      <div className="nb-panel relative z-10 w-full max-w-[560px] overflow-hidden rounded-[12px]">
        <div className="flex items-center justify-between border-b-[3px] border-black bg-[#F7CB46] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Network className="h-5 w-5 stroke-[2.75]" />
            <h2 className="font-display text-[17px] uppercase text-black">
              Network &amp; TCP Socket Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nb-btn flex h-8 w-8 items-center justify-center bg-white"
            aria-label="Close Network Settings"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 bg-white p-5">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-extrabold uppercase tracking-wide">
              Bind Interface IP
            </label>
            <Select
              className="nb-input"
              value={bindIp}
              onChange={(_, d) => setBindIp(d.value)}
            >
              {interfaces.map((iface) => (
                <option key={iface.address} value={iface.address}>
                  {iface.label}
                </option>
              ))}
              {!interfaces.some((i) => i.address === bindIp) && (
                <option value={bindIp}>{bindIp}</option>
              )}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-extrabold uppercase tracking-wide">
                TCP Port
              </label>
              <Input
                type="number"
                min={1}
                max={65535}
                className="nb-input font-mono-tabular"
                value={port}
                onChange={(_, d) => setPort(d.value)}
                required
              />
              <div className="flex gap-1.5">
                {['502', '1502', '5020'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPort(p)}
                    className="nb-btn px-2 py-0.5 font-mono-tabular text-[11px]"
                    style={{ backgroundColor: port === p ? '#FE90E8' : '#FFFFFF' }}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-semibold text-black/60">
                Port 502 requires admin/root on Linux/macOS; 5020 works non-root.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-extrabold uppercase tracking-wide">
                Unit ID (1–247)
              </label>
              <Input
                type="number"
                min={1}
                max={247}
                className="nb-input font-mono-tabular"
                value={unitId}
                onChange={(_, d) => setUnitId(d.value)}
                required
              />
              <span className="text-[11px] font-semibold text-black/60">
                Broadcast ID 0 and bridge ID 255 are also accepted automatically.
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t-2 border-dashed border-black pt-3">
            <button
              type="button"
              onClick={onClose}
              className="nb-btn bg-white px-4 py-2 text-[12px] uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="nb-btn flex items-center gap-1.5 px-4 py-2 text-[12px] uppercase"
              style={{ backgroundColor: '#99E885' }}
            >
              <Save className="h-4 w-4 stroke-[2.5]" />
              <span>{saving ? 'Applying…' : 'Save & Rebind'}</span>
            </button>
          </div>
        </form>

        {/* Real TCP Loopback Frame Tester */}
        <div className="border-t-[3px] border-black bg-[#DCF8FF] p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] font-extrabold uppercase tracking-wide">
              Live TCP Socket Probe (Real MBAP Frame)
            </span>
            <span className="font-mono-tabular text-[11px] font-bold">
              {status?.running ? `Target :${status.port}` : 'Server Stopped'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Select
              size="small"
              className="nb-input"
              value={String(probeFc)}
              onChange={(_, d) => setProbeFc(Number(d.value) as 1 | 2 | 3 | 4 | 5 | 6)}
            >
              <option value="1">FC01 Read Coils</option>
              <option value="2">FC02 Read Inputs</option>
              <option value="3">FC03 Read Holding</option>
              <option value="4">FC04 Read InputReg</option>
              <option value="5">FC05 Write Coil</option>
              <option value="6">FC06 Write Reg</option>
            </Select>
            <Input
              size="small"
              type="number"
              className="nb-input font-mono-tabular"
              value={probeAddr}
              onChange={(_, d) => setProbeAddr(d.value)}
              placeholder="Addr"
            />
            <Input
              size="small"
              type="number"
              className="nb-input font-mono-tabular"
              value={probeVal}
              onChange={(_, d) => setProbeVal(d.value)}
              placeholder={probeFc <= 4 ? 'Qty' : 'Val'}
            />
          </div>
          <button
            type="button"
            disabled={!status?.running || probing}
            onClick={handleProbe}
            className="nb-btn mt-2.5 flex w-full items-center justify-center gap-2 py-2 text-[12px] uppercase"
            style={{ backgroundColor: '#FE90E8' }}
          >
            <Play className="h-3.5 w-3.5 stroke-[2.75]" />
            <span>{probing ? 'Sending TCP Frame…' : 'Send Real Modbus TCP Request'}</span>
          </button>

          {probeResult && (
            <div
              className="mt-3 rounded-lg border-2 border-black p-2.5 font-mono-tabular text-[11px]"
              style={{ backgroundColor: probeResult.ok ? '#99E885' : '#FF8E8E' }}
            >
              <div className="font-bold">
                {probeResult.summary} ({probeResult.latencyMs}ms)
              </div>
              {probeResult.requestHex && (
                <div className="mt-1 break-all">TX: {probeResult.requestHex}</div>
              )}
              {probeResult.responseHex && (
                <div className="break-all">RX: {probeResult.responseHex}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
