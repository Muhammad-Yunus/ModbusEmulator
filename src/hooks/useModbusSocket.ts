import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  EmulatorSnapshot,
  ModbusServerStatus,
  NetworkInterfaceOption,
  PlcId,
  PlcLayoutMap,
  PlcLayoutState,
  PlcProfile,
  RegisterItem,
  ServerConfig,
  TransactionLogItem,
  WsEvent,
} from '../../shared/types';

export interface ModbusEmulatorState {
  connected: boolean;
  loading: boolean;
  profiles: PlcProfile[];
  config: ServerConfig | null;
  registers: RegisterItem[];
  layouts: PlcLayoutMap;
  status: ModbusServerStatus | null;
  logs: TransactionLogItem[];
  interfaces: NetworkInterfaceOption[];
  activeClientFlash: number;
  lastError: string | null;
  clearError: () => void;
  refreshState: () => Promise<void>;
  switchPlc: (plcId: PlcId) => Promise<void>;
  startServer: () => Promise<void>;
  stopServer: () => Promise<void>;
  saveConfig: (cfg: { bindIp: string; port: number; unitId: number }) => Promise<boolean>;
  saveRelaySound: (enabled: boolean) => Promise<void>;
  saveLayout: (plcId: PlcId, layout: PlcLayoutState) => Promise<void>;
  resetLayout: (plcId: PlcId) => Promise<void>;
  toggleRegister: (id: number) => Promise<void>;
  updateRegister: (id: number, patch: Partial<RegisterItem>) => Promise<boolean>;
  createRegister: (payload: Omit<RegisterItem, 'id' | 'updatedAt'>) => Promise<boolean>;
  deleteRegister: (id: number) => Promise<boolean>;
  clearLogs: () => Promise<void>;
  sendProbe: (opts: {
    fc: 1 | 2 | 3 | 4 | 5 | 6;
    address: number;
    quantityOrValue: number;
  }) => Promise<{ ok: boolean; requestHex: string; responseHex: string; latencyMs: number; summary: string }>;
}

export function useModbusSocket(): ModbusEmulatorState {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profiles, setProfiles] = useState<PlcProfile[]>([]);
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const [registers, setRegisters] = useState<RegisterItem[]>([]);
  const [layouts, setLayouts] = useState<PlcLayoutMap>({});
  const [status, setStatus] = useState<ModbusServerStatus | null>(null);
  const [logs, setLogs] = useState<TransactionLogItem[]>([]);
  const [interfaces, setInterfaces] = useState<NetworkInterfaceOption[]>([]);
  const [activeClientFlash, setActiveClientFlash] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | null>(null);

  const applySnapshot = useCallback((snap: EmulatorSnapshot) => {
    setProfiles(snap.profiles);
    setConfig(snap.config);
    setRegisters(snap.registers);
    setLayouts(snap.layouts ?? {});
    setStatus(snap.status);
    setLogs(snap.logs);
    setInterfaces(snap.interfaces);
    setLoading(false);
    if (snap.status.error) {
      setLastError(snap.status.error);
    }
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const snap = (await res.json()) as EmulatorSnapshot;
      applySnapshot(snap);
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Failed to load emulator state.');
      setLoading(false);
    }
  }, [applySnapshot]);

  useEffect(() => {
    void refreshState();

    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!disposed) setConnected(true);
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnected(false);
        reconnectTimer.current = window.setTimeout(connect, 1500);
      };

      ws.onerror = () => {
        ws.close();
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as WsEvent;
          switch (msg.type) {
            case 'snapshot':
              applySnapshot(msg.payload);
              break;
            case 'status':
              setStatus(msg.payload);
              if (msg.payload.error) setLastError(msg.payload.error);
              break;
            case 'config:updated':
              setConfig(msg.payload);
              break;
            case 'layout:updated':
              setLayouts((prev) => ({
                ...prev,
                [msg.payload.plcId]: msg.payload.layout,
              }));
              break;
            case 'plc:switched':
              setConfig(msg.payload.config);
              setProfiles(msg.payload.profiles);
              setRegisters(msg.payload.registers);
              break;
            case 'registers:delta':
              setRegisters((prev) => {
                const map = new Map(msg.payload.updates.map((u) => [u.id, u]));
                return prev.map((r) => {
                  const hit = map.get(r.id);
                  return hit ? { ...r, value: hit.value, updatedAt: hit.updatedAt } : r;
                });
              });
              break;
            case 'register:updated':
              setRegisters((prev) => {
                const exists = prev.some((r) => r.id === msg.payload.id);
                if (!exists) return prev;
                return prev.map((r) => (r.id === msg.payload.id ? msg.payload : r));
              });
              break;
            case 'register:created':
              setRegisters((prev) => {
                // Idempotent guard against duplicate create broadcasts
                if (prev.some((r) => r.id === msg.payload.id)) return prev;
                return [...prev, msg.payload];
              });
              break;
            case 'register:deleted':
              setRegisters((prev) => prev.filter((r) => r.id !== msg.payload.id));
              break;
            case 'log:added':
              setActiveClientFlash(Date.now());
              setLogs((prev) => {
                if (prev.some((l) => l.id === msg.payload.id)) return prev;
                return [msg.payload, ...prev].slice(0, 150);
              });
              break;
            case 'logs:cleared':
              setLogs([]);
              break;
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer.current !== null) {
        window.clearTimeout(reconnectTimer.current);
      }
      wsRef.current?.close();
    };
  }, [applySnapshot, refreshState]);

  const switchPlc = useCallback(async (plcId: PlcId) => {
    setLastError(null);
    const res = await fetch('/api/plc/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plcId }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setLastError(data.error || 'Failed to switch PLC profile.');
    }
  }, []);

  const startServer = useCallback(async () => {
    setLastError(null);
    const res = await fetch('/api/server/start', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (data.status) {
      setStatus(data.status);
      if (data.status.error) setLastError(data.status.error);
    }
  }, []);

  const stopServer = useCallback(async () => {
    setLastError(null);
    const res = await fetch('/api/server/stop', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (data.status) setStatus(data.status);
  }, []);

  const saveConfig = useCallback(
    async (cfg: { bindIp: string; port: number; unitId: number }): Promise<boolean> => {
      setLastError(null);
      const res = await fetch('/api/server/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLastError(data.error || 'Failed to update network configuration.');
        return false;
      }
      if (data.config) setConfig(data.config);
      if (data.status) {
        setStatus(data.status);
        if (data.status.error) setLastError(data.status.error);
      }
      return true;
    },
    []
  );

  const toggleRegister = useCallback(async (id: number) => {
    // Optimistic update reconciled by WebSocket broadcast
    setRegisters((prev) =>
      prev.map((r) => (r.id === id ? { ...r, value: r.value ? 0 : 1 } : r))
    );
    const res = await fetch(`/api/registers/${id}/toggle`, { method: 'POST' });
    if (!res.ok) {
      await refreshState();
      setLastError('Failed to toggle register.');
    }
  }, [refreshState]);

  const updateRegister = useCallback(
    async (id: number, patch: Partial<RegisterItem>): Promise<boolean> => {
      setLastError(null);
      setRegisters((prev) =>
        prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
      );
      const res = await fetch(`/api/registers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await refreshState();
        setLastError(data.error || 'Failed to update register.');
        return false;
      }
      setRegisters((prev) => prev.map((r) => (r.id === id ? (data as RegisterItem) : r)));
      return true;
    },
    [refreshState]
  );

  const createRegister = useCallback(
    async (payload: Omit<RegisterItem, 'id' | 'updatedAt'>): Promise<boolean> => {
      setLastError(null);
      const res = await fetch('/api/registers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLastError(data.error || 'Failed to create register.');
        return false;
      }
      const created = data as RegisterItem;
      setRegisters((prev) => (prev.some((r) => r.id === created.id) ? prev : [...prev, created]));
      return true;
    },
    []
  );

  const deleteRegister = useCallback(async (id: number): Promise<boolean> => {
    setLastError(null);
    const res = await fetch(`/api/registers/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setLastError(data.error || 'Failed to delete register.');
      return false;
    }
    setRegisters((prev) => prev.filter((r) => r.id !== id));
    return true;
  }, []);

  const clearLogs = useCallback(async () => {
    await fetch('/api/logs', { method: 'DELETE' });
    setLogs([]);
  }, []);

  const sendProbe = useCallback(
    async (opts: { fc: 1 | 2 | 3 | 4 | 5 | 6; address: number; quantityOrValue: number }) => {
      const res = await fetch('/api/modbus/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opts),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          requestHex: '',
          responseHex: '',
          latencyMs: 0,
          summary: data.error || 'Probe failed',
        };
      }
      return data;
    },
    []
  );

  const saveRelaySound = useCallback(async (enabled: boolean) => {
    setConfig((prev) => (prev ? { ...prev, relaySoundEnabled: enabled } : prev));
    const res = await fetch('/api/server/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ relaySoundEnabled: enabled }),
    });
    if (!res.ok) {
      await refreshState();
      setLastError('Failed to save sound preference.');
    }
  }, [refreshState]);

  const saveLayout = useCallback(async (plcId: PlcId, layout: PlcLayoutState) => {
    setLayouts((prev) => ({ ...prev, [plcId]: layout }));
    const res = await fetch(`/api/layouts/${plcId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(layout),
    });
    if (!res.ok) {
      setLastError('Failed to save canvas layout to database.');
    }
  }, []);

  const resetLayout = useCallback(async (plcId: PlcId) => {
    const empty: PlcLayoutState = { badges: {}, wires: {} };
    setLayouts((prev) => ({ ...prev, [plcId]: empty }));
    const res = await fetch(`/api/layouts/${plcId}`, { method: 'DELETE' });
    if (!res.ok) {
      await refreshState();
      setLastError('Failed to reset canvas layout.');
    }
  }, [refreshState]);

  return {
    connected,
    loading,
    profiles,
    config,
    registers,
    layouts,
    status,
    logs,
    interfaces,
    activeClientFlash,
    lastError,
    clearError: () => setLastError(null),
    refreshState,
    switchPlc,
    startServer,
    stopServer,
    saveConfig,
    saveRelaySound,
    saveLayout,
    resetLayout,
    toggleRegister,
    updateRegister,
    createRegister,
    deleteRegister,
    clearLogs,
    sendProbe,
  };
}
