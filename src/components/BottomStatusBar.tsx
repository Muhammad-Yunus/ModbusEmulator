import type { ModbusServerStatus, ServerConfig } from '../../shared/types';
import { getDisplayHost } from '../utils/format';

interface BottomStatusBarProps {
  status: ModbusServerStatus | null;
  config: ServerConfig | null;
  wsConnected: boolean;
}

export function BottomStatusBar({ status, config, wsConnected }: BottomStatusBarProps) {
  const isRunning = Boolean(status?.running);
  const client = status?.clients[0];
  const rxTxTotal = (status?.rxPackets ?? 0) + (status?.txPackets ?? 0);
  const latency = status?.latencyMs ?? 0;

  return (
    <footer className="relative mx-auto w-full max-w-[1400px] shrink-0">
      <div className="nb-card flex flex-wrap items-center justify-between gap-2 rounded-[8px] px-4 py-1.5 text-[13px] font-bold text-black">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-tabular">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full border-[1.5px] border-black"
            style={{
              backgroundColor: isRunning ? '#29B63E' : '#E05252',
            }}
          />
          <span>
            {client
              ? `Client IP: ${client.ip} connected`
              : isRunning
              ? `Listening: ${getDisplayHost(config?.bindIp ?? '0.0.0.0')}:${config?.port ?? 5020}`
              : 'TCP Server stopped'}
          </span>
          <span aria-hidden="true">•</span>
          <span>Rx/Tx {rxTxTotal} Pkts</span>
          <span aria-hidden="true">•</span>
          <span>TCP Mode: Server</span>
          <span aria-hidden="true">•</span>
          <span>Latency: {latency > 0 ? `${latency}ms` : '—'}</span>
        </div>

        <div className="text-[12px] font-extrabold text-black/80">
          {wsConnected ? 'Live Stream Active' : 'Reconnecting…'}
        </div>
      </div>
    </footer>
  );
}
