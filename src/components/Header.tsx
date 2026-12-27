import { Check, Power, Terminal, Volume2, VolumeX } from 'lucide-react';
import type { ModbusServerStatus, PlcId, PlcProfile } from '../../shared/types';

interface HeaderProps {
  profiles: PlcProfile[];
  activePlcId: PlcId;
  status: ModbusServerStatus | null;
  logOpen: boolean;
  soundEnabled: boolean;
  busy: boolean;
  onSwitchPlc: (plcId: PlcId) => void;
  onToggleServer: () => void;
  onToggleLog: () => void;
  onToggleSound: () => void;
  onOpenNetwork: () => void;
}

function SmileyGearLogo() {
  return (
    <svg
      width="38"
      height="38"
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M21 3h6l1.3 5.2c1.2.3 2.4.8 3.5 1.4l4.7-2.6 4.2 4.2-2.6 4.7c.6 1.1 1.1 2.3 1.4 3.5L45 21v6l-5.2 1.3c-.3 1.2-.8 2.4-1.4 3.5l2.6 4.7-4.2 4.2-4.7-2.6c-1.1.6-2.3 1.1-3.5 1.4L27 45h-6l-1.3-5.2c-1.2-.3-2.4-.8-3.5-1.4l-4.7 2.6-4.2-4.2 2.6-4.7c-.6-1.1-1.1-2.3-1.4-3.5L3 27v-6l5.2-1.3c.3-1.2.8-2.4 1.4-3.5l-2.6-4.7 4.2-4.2 4.7 2.6c1.1-.6 2.3-1.1 3.5-1.4L21 3z"
        fill="#F7CB46"
        stroke="#000000"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="24" r="10.5" fill="#F7CB46" stroke="#000000" strokeWidth="2.5" />
      <circle cx="20.2" cy="22" r="1.8" fill="#000000" />
      <circle cx="27.8" cy="22" r="1.8" fill="#000000" />
      <path
        d="M19.2 26.8c1.2 2.1 3 3.1 4.8 3.1 1.8 0 3.6-1 4.8-3.1"
        stroke="#000000"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Header({
  profiles,
  activePlcId,
  status,
  logOpen,
  soundEnabled,
  busy,
  onSwitchPlc,
  onToggleServer,
  onToggleLog,
  onToggleSound,
  onOpenNetwork,
}: HeaderProps) {
  const isRunning = Boolean(status?.running);

  return (
    <header className="relative mx-auto w-full max-w-[1400px] shrink-0">
      <div className="nb-card relative flex flex-wrap items-center justify-between gap-3 rounded-[4px] px-4 py-2 lg:flex-nowrap">
        {/* Corner square frame handles */}
        <span className="pointer-events-none absolute -top-[5px] -left-[5px] h-2.5 w-2.5 border-[2.5px] border-black bg-white" />
        <span className="pointer-events-none absolute -top-[5px] -right-[5px] h-2.5 w-2.5 border-[2.5px] border-black bg-white" />
        <span className="pointer-events-none absolute -bottom-[5px] -left-[5px] h-2.5 w-2.5 border-[2.5px] border-black bg-white" />
        <span className="pointer-events-none absolute -bottom-[5px] -right-[5px] h-2.5 w-2.5 border-[2.5px] border-black bg-white" />

        {/* Left: Brand Logo + Live Server Status Pill */}
        <div className="flex items-center gap-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <SmileyGearLogo />
            <div className="flex flex-col leading-[0.94]">
              <span className="font-display nb-logo-stroke text-[18px] tracking-tight text-[#F7CB46] whitespace-nowrap">
                MODBUS
              </span>
              <span className="font-display nb-logo-stroke text-[18px] tracking-tight text-[#F7CB46] whitespace-nowrap">
                EMULATOR
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenNetwork}
            title="Configure Bind IP, TCP Port, and Unit ID"
            className="nb-pill flex items-center gap-2 px-3.5 py-1 text-[12px] font-extrabold uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer transition-transform hover:-translate-y-0.5"
            style={{ backgroundColor: isRunning ? '#99E885' : '#FFDC8B' }}
          >
            <span>{isRunning ? 'SERVER RUNNING' : 'STOPPED'}</span>
            <span
              className="inline-block h-2.5 w-2.5 rounded-full border-[1.5px] border-black"
              style={{ backgroundColor: isRunning ? '#29B63E' : '#E05252' }}
            />
          </button>
        </div>

        {/* Center: Mutually Exclusive PLC Switcher */}
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <span className="text-[12px] font-extrabold uppercase tracking-wide text-black whitespace-nowrap shrink-0">
            TARGET PLC:
          </span>
          {profiles.map((profile) => {
            const selected = profile.id === activePlcId;
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => onSwitchPlc(profile.id)}
                className="nb-pill flex items-center gap-1.5 px-3.5 py-1 text-[13px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-transform hover:-translate-y-0.5"
                style={{
                  backgroundColor: selected ? '#FE90E8' : '#FFFFFF',
                  boxShadow: selected ? '3px 3px 0 #000000' : '2px 2px 0 #000000',
                }}
                aria-pressed={selected}
              >
                <span>{profile.shortName}</span>
                {selected && (
                  <>
                    <Check className="h-3.5 w-3.5 stroke-[3.2]" />
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">
                      SELECTED
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Clean Power Button + Terminal Toggle */}
        <div className="flex items-center gap-2.5 shrink-0 border-l-0 pl-0 lg:border-l-[2.5px] lg:border-black lg:pl-3.5">
          <button
            type="button"
            onClick={onToggleServer}
            disabled={busy}
            className="nb-btn flex h-9 items-center gap-2 px-3.5 text-[12px] font-extrabold uppercase tracking-wide whitespace-nowrap shrink-0"
            style={{ backgroundColor: isRunning ? '#FFDC8B' : '#99E885' }}
          >
            <Power className="h-4 w-4 stroke-[2.75]" />
            <span>{isRunning ? 'STOP SERVER' : 'START SERVER'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="nb-btn flex h-9 w-9 items-center justify-center shrink-0"
            style={{
              backgroundColor: soundEnabled ? '#99E885' : '#FFFFFF',
              color: '#000000',
            }}
            title={soundEnabled ? 'Relay click sound: ON (click to mute)' : 'Relay click sound: OFF (click to enable)'}
            aria-label={soundEnabled ? 'Mute relay click sound' : 'Enable relay click sound'}
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 stroke-[2.6]" />
            ) : (
              <VolumeX className="h-4 w-4 stroke-[2.6]" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleLog}
            className="nb-btn flex h-9 w-9 items-center justify-center shrink-0"
            style={{
              backgroundColor: logOpen ? '#F7CB46' : '#000000',
              color: logOpen ? '#000000' : '#FFFFFF',
            }}
            title="Toggle Raw Modbus TCP Frame Log"
            aria-label="Toggle Raw Modbus TCP Frame Log"
            aria-pressed={logOpen}
          >
            <Terminal className="h-4 w-4 stroke-[2.75]" />
          </button>
        </div>
      </div>
    </header>
  );
}
