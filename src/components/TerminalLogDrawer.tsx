import { useMemo, useState } from 'react';
import { Trash2, X, Zap } from 'lucide-react';
import type { ModbusServerStatus, TransactionLogItem } from '../../shared/types';
import { formatTimestamp } from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';

interface TerminalLogDrawerProps {
  open: boolean;
  logs: TransactionLogItem[];
  status: ModbusServerStatus | null;
  onClose: () => void;
  onClearLogs: () => void;
  onQuickProbe: () => void;
}

export function TerminalLogDrawer({
  open,
  logs,
  status,
  onClose,
  onClearLogs,
  onQuickProbe,
}: TerminalLogDrawerProps) {
  const [dirFilter, setDirFilter] = useState<'ALL' | 'R' | 'W' | 'ERR'>('ALL');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const filtered = useMemo(() => {
    if (dirFilter === 'ALL') return logs;
    if (dirFilter === 'ERR') return logs.filter((l) => l.status === 'ERR');
    return logs.filter((l) => l.direction === dirFilter);
  }, [logs, dirFilter]);

  if (!open) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-3 md:px-6">
      <div className="mx-auto w-full max-w-[1400px]">
      <div className="nb-panel overflow-hidden rounded-[10px]">
        {/* Terminal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-black bg-black px-4 py-2.5 text-white">
          <div className="flex items-center gap-3">
            <span className="font-mono-tabular text-[13px] font-bold text-[#F7CB46]">
              MODBUS TCP FRAME LOG
            </span>
            <span className="font-mono-tabular text-[11px] text-white/75">
              {filtered.length} frames · {status?.clients.length ?? 0} masters connected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'R', 'W', 'ERR'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setDirFilter(f)}
                className="rounded border-2 border-white px-2 py-0.5 font-mono-tabular text-[11px] font-bold cursor-pointer"
                style={{
                  backgroundColor: dirFilter === f ? '#FE90E8' : 'transparent',
                  color: dirFilter === f ? '#000000' : '#FFFFFF',
                }}
              >
                {f}
              </button>
            ))}

            <button
              type="button"
              onClick={onQuickProbe}
              disabled={!status?.running}
              className="flex items-center gap-1 rounded border-2 border-white bg-[#99E885] px-2.5 py-0.5 text-[11px] font-extrabold text-black cursor-pointer disabled:opacity-40"
              title="Send a real FC03 loopback read frame"
            >
              <Zap className="h-3 w-3 stroke-[2.75]" />
              <span>Test FC03</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              disabled={logs.length === 0}
              className="flex items-center gap-1 rounded border-2 border-white bg-[#FFDC8B] px-2.5 py-0.5 text-[11px] font-extrabold text-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Clear log history"
            >
              <Trash2 className="h-3 w-3 stroke-[2.5]" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded border-2 border-white bg-white text-black cursor-pointer"
              aria-label="Close Frame Log"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Log Rows */}
        <div className="nb-scroll max-h-[250px] overflow-auto bg-[#0f1720] p-3 font-mono-tabular text-[12px] text-[#d8f8ff]">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-white/70">
              <div>
                No Modbus TCP frames recorded yet. Connect a master to port{' '}
                <strong className="text-[#F7CB46]">{status?.port ?? 5020}</strong> or click{' '}
                <strong className="text-[#99E885]">Test FC03</strong> to send a real TCP probe.
              </div>
            </div>
          ) : (
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/20 text-[10px] uppercase text-white/60">
                  <th className="pb-1.5 pr-3">Time</th>
                  <th className="pb-1.5 pr-3">Client</th>
                  <th className="pb-1.5 pr-3">FC</th>
                  <th className="pb-1.5 pr-3">Dir</th>
                  <th className="pb-1.5 pr-3">Tag / Addr</th>
                  <th className="pb-1.5 pr-3">Values</th>
                  <th className="pb-1.5 pr-3">Latency</th>
                  <th className="pb-1.5">Raw MBAP Frame</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-b border-white/10 hover:bg-white/5"
                  >
                    <td className="py-1.5 pr-3 text-white/70 whitespace-nowrap">
                      {formatTimestamp(entry.timestamp)}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-[#9de7ff]">
                      {entry.clientIp}:{entry.clientPort}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap font-bold text-[#F7CB46]">
                      FC{String(entry.fc).padStart(2, '0')}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-black"
                        style={{
                          backgroundColor:
                            entry.status === 'ERR'
                              ? '#FF8E8E'
                              : entry.direction === 'W'
                              ? '#FE90E8'
                              : '#99E885',
                        }}
                      >
                        {entry.status === 'ERR' ? 'ERR' : entry.direction}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      {entry.tag || '—'} <span className="text-white/50">@{entry.address}</span>
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-white">
                      {entry.valueSummary}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap text-white/70">
                      {entry.latencyMs}ms
                    </td>
                    <td className="py-1.5 text-[10px] text-white/55 truncate max-w-[320px]">
                      {entry.rawHex}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear Frame Logs?"
        message={`Are you sure you want to clear all ${logs.length} recorded Modbus TCP frame log entries? This action cannot be undone.`}
        confirmLabel="Yes, Clear All"
        cancelLabel="Cancel"
        tone="warning"
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          onClearLogs();
          setConfirmClearOpen(false);
        }}
      />
    </div>
  );
}
