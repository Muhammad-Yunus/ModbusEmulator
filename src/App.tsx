import { useState } from 'react';
import { FluentProvider } from '@fluentui/react-components';
import { AlertTriangle, X } from 'lucide-react';
import { neoBrutalTheme } from './theme';
import { useModbusSocket } from './hooks/useModbusSocket';
import { Header } from './components/Header';
import { PlcStage } from './components/PlcStage';
import { TelemetryStrip } from './components/TelemetryStrip';
import { BottomStatusBar } from './components/BottomStatusBar';
import { RegisterDrawer } from './components/RegisterDrawer';
import { NetworkModal } from './components/NetworkModal';
import { TerminalLogDrawer } from './components/TerminalLogDrawer';
import { InspectorPopover } from './components/InspectorPopover';
import type { RegisterItem } from '../shared/types';

export default function App() {
  const emulator = useModbusSocket();
  const [registersOpen, setRegistersOpen] = useState(false);
  const [networkOpen, setNetworkOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [inspectedRegister, setInspectedRegister] = useState<RegisterItem | null>(null);
  const [serverBusy, setServerBusy] = useState(false);

  const activePlcId = emulator.config?.activePlcId ?? 'mitsubishi-fx5u-32mr';
  const activeProfile =
    emulator.profiles.find((p) => p.id === activePlcId) ?? emulator.profiles[0];

  const handleToggleServer = async () => {
    setServerBusy(true);
    try {
      if (emulator.status?.running) {
        await emulator.stopServer();
      } else {
        await emulator.startServer();
      }
    } finally {
      setServerBusy(false);
    }
  };

  const handleQuickProbe = () => {
    void emulator.sendProbe({ fc: 3, address: 0, quantityOrValue: 4 });
  };

  return (
    <FluentProvider theme={neoBrutalTheme}>
      <div className="flex min-h-screen flex-col gap-3 px-4 py-3 md:px-6 md:py-3.5 lg:h-screen lg:overflow-hidden">
        {/* Clean Framed Top Header */}
        <Header
          profiles={emulator.profiles}
          activePlcId={activePlcId}
          status={emulator.status}
          logOpen={logOpen}
          busy={serverBusy}
          onSwitchPlc={(id) => void emulator.switchPlc(id)}
          onToggleServer={() => void handleToggleServer()}
          onToggleLog={() => setLogOpen((v) => !v)}
          onOpenNetwork={() => setNetworkOpen(true)}
        />

        {/* Inline Error Alert Banner (e.g. privileged port 502 EACCES) */}
        {emulator.lastError && (
          <div className="mx-auto w-full max-w-[1400px] shrink-0">
            <div className="nb-card flex items-center justify-between gap-3 rounded-[8px] bg-[#FF8E8E] px-4 py-2 text-[13px] font-bold text-black">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 stroke-[2.5]" />
                <span>{emulator.lastError}</span>
              </div>
              <button
                type="button"
                onClick={emulator.clearError}
                className="nb-btn flex h-7 w-7 items-center justify-center bg-white"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          </div>
        )}

        {/* Loading State */}
        {emulator.loading ? (
          <div className="mx-auto flex w-full max-w-[1400px] flex-1 items-center justify-center">
            <div className="nb-card rounded-[12px] bg-white px-8 py-6 text-center">
              <div className="font-display text-[18px] uppercase text-black">
                Starting Modbus Emulator…
              </div>
              <div className="mt-1 text-[13px] font-semibold text-black/70">
                Loading SQLite register banks and binding TCP socket listener.
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Main Interactive 2D PLC Hero Stage + Docked Telemetry Strip (Fits 100% viewport) */}
            <main className="flex flex-1 flex-col min-h-0">
              <PlcStage
                profile={activeProfile}
                config={emulator.config}
                registers={emulator.registers}
                status={emulator.status}
                activeClientFlash={emulator.activeClientFlash}
                onToggleRegister={(id) => void emulator.toggleRegister(id)}
                onUpdateRegister={emulator.updateRegister}
                onInspectRegister={(reg) => setInspectedRegister(reg)}
                onOpenNetwork={() => setNetworkOpen(true)}
              >
                <TelemetryStrip
                  registers={emulator.registers}
                  config={emulator.config}
                  status={emulator.status}
                  onOpenRegisters={() => setRegistersOpen(true)}
                  onOpenNetwork={() => setNetworkOpen(true)}
                  onOpenLogs={() => setLogOpen(true)}
                  onToggleRegister={(id) => void emulator.toggleRegister(id)}
                  onInspectRegister={(reg) => setInspectedRegister(reg)}
                />
              </PlcStage>
            </main>

            {/* Bottom Live Connection & Rx/Tx Status Bar */}
            <BottomStatusBar
              status={emulator.status}
              config={emulator.config}
              wsConnected={emulator.connected}
            />
          </>
        )}

        {/* Slide-Up Raw Modbus TCP Frame Log Overlay */}
        <TerminalLogDrawer
          open={logOpen}
          logs={emulator.logs}
          status={emulator.status}
          onClose={() => setLogOpen(false)}
          onClearLogs={() => void emulator.clearLogs()}
          onQuickProbe={handleQuickProbe}
        />

        {/* Pin & Register Configurator Slide-Over Drawer */}
        <RegisterDrawer
          open={registersOpen}
          plcId={activePlcId}
          plcName={activeProfile?.name ?? 'PLC'}
          registers={emulator.registers}
          onClose={() => setRegistersOpen(false)}
          onToggleRegister={(id) => void emulator.toggleRegister(id)}
          onUpdateRegister={emulator.updateRegister}
          onCreateRegister={emulator.createRegister}
          onDeleteRegister={emulator.deleteRegister}
        />

        {/* Network Interface, TCP Port, Unit ID & Real Loopback Probe Modal */}
        <NetworkModal
          open={networkOpen}
          config={emulator.config}
          status={emulator.status}
          interfaces={emulator.interfaces}
          onClose={() => setNetworkOpen(false)}
          onSaveConfig={emulator.saveConfig}
          onSendProbe={emulator.sendProbe}
        />

        {/* Quick Register Inspector Popover */}
        <InspectorPopover
          register={inspectedRegister}
          onClose={() => setInspectedRegister(null)}
          onSave={emulator.updateRegister}
        />
      </div>
    </FluentProvider>
  );
}
