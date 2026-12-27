import { useEffect, useRef, useState } from 'react';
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
import { playRelayClick, unlockRelayAudio } from './utils/relaySound';
import type { RegisterItem } from '../shared/types';

const RELAY_SOUND_KEY = 'modbus-emulator-relay-sound';

function isOutputRelay(reg: RegisterItem): boolean {
  return reg.modbusType === 'COIL' && /^Y\d+$/i.test(reg.tag);
}

export default function App() {
  const emulator = useModbusSocket();
  const [registersOpen, setRegistersOpen] = useState(false);
  const [networkOpen, setNetworkOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [inspectedRegister, setInspectedRegister] = useState<RegisterItem | null>(null);
  const [serverBusy, setServerBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(RELAY_SOUND_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const activePlcId = emulator.config?.activePlcId ?? 'mitsubishi-fx5u-32mr';
  const activeProfile =
    emulator.profiles.find((p) => p.id === activePlcId) ?? emulator.profiles[0];

  const prevPlcIdRef = useRef<string | null>(null);
  const prevRelayValuesRef = useRef<Map<number, number>>(new Map());

  // Unlock AudioContext on first user interaction so Modbus TCP master writes can also click
  useEffect(() => {
    const unlock = () => unlockRelayAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Play mechanical relay "klek" whenever any Y output coil toggles state
  useEffect(() => {
    if (emulator.loading) return;

    const currentPlcId = emulator.config?.activePlcId ?? activePlcId;
    const isInitialOrSwitch =
      prevPlcIdRef.current === null || prevPlcIdRef.current !== currentPlcId;

    const nextMap = new Map<number, number>();
    const transitions: boolean[] = [];

    for (const reg of emulator.registers) {
      if (!isOutputRelay(reg)) continue;
      const val = reg.value ? 1 : 0;
      nextMap.set(reg.id, val);
      if (!isInitialOrSwitch) {
        const prevVal = prevRelayValuesRef.current.get(reg.id);
        if (prevVal !== undefined && prevVal !== val) {
          transitions.push(val === 1);
        }
      }
    }

    prevPlcIdRef.current = currentPlcId;
    prevRelayValuesRef.current = nextMap;

    if (soundEnabled && transitions.length > 0) {
      // Stagger up to 4 simultaneous relay clicks by 18ms so FC15 bursts sound authentic
      transitions.slice(0, 4).forEach((energized, idx) => {
        playRelayClick(energized, idx * 0.018);
      });
    }
  }, [emulator.registers, emulator.loading, emulator.config?.activePlcId, activePlcId, soundEnabled]);

  const handleToggleSound = () => {
    unlockRelayAudio();
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(RELAY_SOUND_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      if (next) {
        // Tactile confirmation click when unmuting
        playRelayClick(true);
      }
      return next;
    });
  };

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
          soundEnabled={soundEnabled}
          busy={serverBusy}
          onSwitchPlc={(id) => void emulator.switchPlc(id)}
          onToggleServer={() => void handleToggleServer()}
          onToggleLog={() => setLogOpen((v) => !v)}
          onToggleSound={handleToggleSound}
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
