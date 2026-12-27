import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Cog,
  GripVertical,
  Lightbulb,
  Link2,
  Minus,
  Plus,
  Radio,
  Scan,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  ModbusServerStatus,
  PlcId,
  PlcProfile,
  RegisterItem,
  ServerConfig,
} from '../../shared/types';
import { getDisplayHost } from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';

interface PlcStageProps {
  profile: PlcProfile | undefined;
  config: ServerConfig | null;
  registers: RegisterItem[];
  status: ModbusServerStatus | null;
  activeClientFlash: number;
  onToggleRegister: (id: number) => void;
  onUpdateRegister: (id: number, patch: Partial<RegisterItem>) => Promise<boolean>;
  onInspectRegister: (reg: RegisterItem) => void;
  onOpenNetwork: () => void;
  children?: React.ReactNode;
}

const ETHERNET_CABLE_URL = '/assets/plc/rj45-ethernet-cable.png';

const LAYOUT_STORAGE_KEY = 'modbus-emulator-layout-v3';
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.15;

interface BadgePos {
  x: number; // center X as % of plcBodyRef width
  y: number; // center Y as % of plcBodyRef height
}

type WireMode = 'vh' | 'hv' | 'z-h' | 'z-v';

interface WireOverride {
  mode: WireMode;
  midPct?: number; // X% for z-h, Y% for z-v (in plcBodyRef coordinate space)
}

interface PlcLayoutState {
  badges: Record<string, BadgePos>;
  wires: Record<string, WireOverride>;
}

type LayoutMap = Partial<Record<PlcId, PlcLayoutState>>;

function loadLayoutMap(): LayoutMap {
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as LayoutMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLayoutMap(map: LayoutMap): void {
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function SparkleStar({ className = '' }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 1.5C12.7 7.5 16.5 11.3 22.5 12C16.5 12.7 12.7 16.5 12 22.5C11.3 16.5 7.5 12.7 1.5 12C7.5 11.3 11.3 7.5 12 1.5Z"
        fill="#FFFFFF"
        stroke="#000000"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ── Haiwell AC10-S0R EXACT pixel-measured coordinates ────────────────────────
const HAIWELL_LEDS: Array<{ tag: string; left: number; top: number }> = [
  { tag: 'X0', left: 39.84, top: 5.42 },
  { tag: 'X1', left: 47.02, top: 5.42 },
  { tag: 'X2', left: 53.9, top: 5.41 },
  { tag: 'X3', left: 60.8, top: 5.42 },
  { tag: 'X4', left: 39.84, top: 9.02 },
  { tag: 'X5', left: 47.03, top: 9.01 },
  { tag: 'X6', left: 53.91, top: 9.01 },
  { tag: 'X7', left: 60.8, top: 9.01 },
  { tag: 'Y0', left: 39.83, top: 12.79 },
  { tag: 'Y1', left: 47.03, top: 12.78 },
  { tag: 'Y2', left: 53.91, top: 12.78 },
  { tag: 'Y3', left: 60.8, top: 12.76 },
  { tag: 'Y4', left: 39.84, top: 16.57 },
  { tag: 'Y5', left: 47.02, top: 16.57 },
  { tag: 'Y6', left: 53.91, top: 16.59 },
  { tag: 'Y7', left: 60.8, top: 16.56 },
];

const HAIWELL_TERMINALS: Array<{ tag: string; left: number; top: number }> = [
  { tag: 'Y0', left: 60.5, top: 29.85 },
  { tag: 'Y1', left: 60.5, top: 33.62 },
  { tag: 'Y2', left: 60.5, top: 37.35 },
  { tag: 'Y3', left: 60.5, top: 41.04 },
  { tag: 'Y4', left: 60.5, top: 48.51 },
  { tag: 'Y5', left: 60.5, top: 52.2 },
  { tag: 'Y6', left: 60.5, top: 55.64 },
  { tag: 'Y7', left: 60.5, top: 59.52 },
  { tag: 'X0', left: 60.5, top: 68.55 },
  { tag: 'X1', left: 60.5, top: 71.88 },
  { tag: 'X2', left: 60.5, top: 75.51 },
  { tag: 'X3', left: 60.5, top: 79.08 },
  { tag: 'X4', left: 60.5, top: 82.42 },
  { tag: 'X5', left: 60.5, top: 86.23 },
  { tag: 'X6', left: 60.5, top: 89.55 },
  { tag: 'X7', left: 60.5, top: 93.14 },
];

// ── Mitsubishi FX5U-32MR/ES EXACT pixel-measured coordinates ─────────────────
const FX5U_LED_COLS = [72.85, 74.85, 76.84, 78.84, 80.85, 82.86, 84.85, 86.85];

const FX5U_IN_LEDS: Array<{ tag: string; left: number; top: number }> = [
  ...['X0', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7'].map((tag, i) => ({
    tag,
    left: FX5U_LED_COLS[i],
    top: 38.02,
  })),
  ...['X10', 'X11', 'X12', 'X13', 'X14', 'X15', 'X16', 'X17'].map((tag, i) => ({
    tag,
    left: FX5U_LED_COLS[i],
    top: 42.13,
  })),
];

const FX5U_OUT_LEDS: Array<{ tag: string; left: number; top: number }> = [
  ...['Y0', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7'].map((tag, i) => ({
    tag,
    left: FX5U_LED_COLS[i],
    top: 67.65,
  })),
  ...['Y10', 'Y11', 'Y12', 'Y13', 'Y14', 'Y15', 'Y16', 'Y17'].map((tag, i) => ({
    tag,
    left: FX5U_LED_COLS[i],
    top: 71.38,
  })),
];

const FX5U_TOP_TERMINALS: Array<{ tag: string; left: number; top: number }> = [
  { tag: 'X0', left: 49.0, top: 29.48 },
  { tag: 'X2', left: 53.67, top: 29.48 },
  { tag: 'X4', left: 58.33, top: 29.48 },
  { tag: 'X6', left: 63.0, top: 29.48 },
  { tag: 'X10', left: 67.68, top: 29.48 },
  { tag: 'X12', left: 72.33, top: 29.48 },
  { tag: 'X14', left: 77.0, top: 29.48 },
  { tag: 'X16', left: 81.69, top: 29.48 },
  { tag: 'X1', left: 51.32, top: 31.22 },
  { tag: 'X3', left: 55.99, top: 31.22 },
  { tag: 'X5', left: 60.68, top: 31.22 },
  { tag: 'X7', left: 65.34, top: 31.22 },
  { tag: 'X11', left: 70.01, top: 31.22 },
  { tag: 'X13', left: 74.7, top: 31.22 },
  { tag: 'X15', left: 79.36, top: 31.22 },
  { tag: 'X17', left: 84.01, top: 31.22 },
];

const FX5U_BOTTOM_TERMINALS: Array<{ tag: string; left: number; top: number }> = [
  { tag: 'Y0', left: 35.02, top: 74.12 },
  { tag: 'Y2', left: 39.68, top: 74.12 },
  { tag: 'Y4', left: 49.02, top: 74.12 },
  { tag: 'Y6', left: 53.67, top: 74.12 },
  { tag: 'Y10', left: 63.02, top: 74.12 },
  { tag: 'Y12', left: 67.69, top: 74.12 },
  { tag: 'Y14', left: 77.01, top: 74.12 },
  { tag: 'Y16', left: 81.68, top: 74.12 },
  { tag: 'Y1', left: 37.34, top: 75.84 },
  { tag: 'Y3', left: 42.01, top: 75.84 },
  { tag: 'Y5', left: 51.35, top: 75.84 },
  { tag: 'Y7', left: 56.03, top: 75.84 },
  { tag: 'Y11', left: 65.34, top: 75.84 },
  { tag: 'Y13', left: 70.01, top: 75.84 },
  { tag: 'Y15', left: 79.35, top: 75.84 },
  { tag: 'Y17', left: 84.01, top: 75.84 },
];

const HAIWELL_TERMINAL_TAG_SET = new Set(HAIWELL_TERMINALS.map((t) => t.tag));
const FX5U_TERMINAL_TAG_SET = new Set([
  ...FX5U_TOP_TERMINALS.map((t) => t.tag),
  ...FX5U_BOTTOM_TERMINALS.map((t) => t.tag),
]);

interface WireSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  orientation: 'h' | 'v';
  isMovable: boolean;
}

interface ConnectorLine {
  id: string;
  points: string;
  segments: WireSegment[];
  anchorX: number;
  anchorY: number;
  color: string;
  mode: WireMode;
  cornerHandle: { x: number; y: number } | null;
  slideHandle: { x: number; y: number; orientation: 'h' | 'v' } | null;
}

interface RectInfo {
  cx: number;
  cy: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

function clampZoom(v: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(v.toFixed(2))));
}

function formatCalloutLabel(reg: RegisterItem, isHaiwell: boolean): string {
  const state = reg.value ? 'ON' : 'OFF';
  const tag = reg.tag.toUpperCase();
  if (isHaiwell) {
    if (tag === 'Y0') return `Y0: MOTOR ${state}`;
    if (tag === 'Y1') return `Y1: LAMP ${state}`;
    if (tag === 'X0') return `X0: ${state}`;
    const shortName = reg.name.split(/\s+/)[0]?.toUpperCase() ?? '';
    return shortName ? `${tag}: ${shortName} ${state}` : `${tag}: ${state}`;
  }
  if (tag === 'Y0') return `OUTPUT Y0 (MOTOR ${state})`;
  if (tag === 'Y1') return `OUTPUT Y1 (LAMP ${state})`;
  if (tag === 'X0') return `INPUT X0 (${state})`;
  const prefix = tag.startsWith('X') ? 'INPUT' : 'OUTPUT';
  return `${prefix} ${tag} (${state})`;
}

/** Smart default badge center positions (% of plcBodyRef width/height) */
function computeDefaultBadgePositions(
  isHaiwell: boolean,
  activeTags: string[]
): Record<string, BadgePos> {
  const map: Record<string, BadgePos> = {};

  if (isHaiwell) {
    map.TCP = { x: -34, y: 75.73 };
    map.Y0 = { x: 140, y: 24 };
    map.Y1 = { x: 140, y: 40 };
    map.X0 = { x: 140, y: 74 };

    // Extra user-added pins stack cleanly without colliding with Y0, Y1, X0
    const extraOutputs = activeTags.filter(
      (t) => t.startsWith('Y') && t !== 'Y0' && t !== 'Y1'
    );
    const extraInputs = activeTags.filter((t) => t.startsWith('X') && t !== 'X0');

    extraOutputs.sort((a, b) => {
      const ta = HAIWELL_TERMINALS.find((p) => p.tag === a)?.top ?? 50;
      const tb = HAIWELL_TERMINALS.find((p) => p.tag === b)?.top ?? 50;
      return ta - tb;
    });
    extraInputs.sort((a, b) => {
      const ta = HAIWELL_TERMINALS.find((p) => p.tag === a)?.top ?? 50;
      const tb = HAIWELL_TERMINALS.find((p) => p.tag === b)?.top ?? 50;
      return ta - tb;
    });

    const usedRight: number[] = [];
    if (activeTags.includes('Y0')) usedRight.push(24);
    if (activeTags.includes('Y1')) usedRight.push(40);
    if (activeTags.includes('X0')) usedRight.push(74);

    const pickFreeY = (preferredY: number, startX: number): BadgePos => {
      const step = 14;
      let y = preferredY;
      let col = 0;
      while (col < 3) {
        const collision = usedRight.some((uy) => col === 0 && Math.abs(uy - y) < 12);
        if (!collision) {
          if (col === 0) usedRight.push(y);
          return { x: startX + col * 48, y: round1(y) };
        }
        if (y + step <= 112) {
          y += step;
        } else {
          y = Math.max(8, preferredY - step);
          const upCollision = usedRight.some((uy) => Math.abs(uy - y) < 12);
          if (!upCollision) {
            usedRight.push(y);
            return { x: startX, y: round1(y) };
          }
          col += 1;
          y = preferredY;
        }
      }
      return { x: startX + 48, y: round1(preferredY) };
    };

    extraOutputs.forEach((tag) => {
      const pin = HAIWELL_TERMINALS.find((p) => p.tag === tag);
      map[tag] = pickFreeY(pin?.top ?? 52, 140);
    });
    extraInputs.forEach((tag) => {
      const pin = HAIWELL_TERMINALS.find((p) => p.tag === tag);
      map[tag] = pickFreeY(pin?.top ?? 86, 140);
    });
  } else {
    // Mitsubishi FX5U-32MR/ES (calibrated default coordinates)
    map.TCP = { x: -19, y: 87.4 };
    map.X0 = { x: 49.0, y: 2.5 };
    map.Y1 = { x: 64, y: 95 };
    map.Y0 = { x: 64, y: 105 };

    const extraInputs = activeTags.filter((t) => t.startsWith('X') && t !== 'X0');
    const extraOutputs = activeTags.filter(
      (t) => t.startsWith('Y') && t !== 'Y0' && t !== 'Y1'
    );

    const occupiedTop: BadgePos[] = activeTags.includes('X0') ? [{ x: 49.0, y: 2.5 }] : [];
    extraInputs.forEach((tag) => {
      const pin = FX5U_TOP_TERMINALS.find((p) => p.tag === tag);
      const px = pin?.left ?? 55;
      const candidateYs = [2.5, -7.5, -17.5];
      let chosen: BadgePos = { x: round1(px), y: -7.5 };
      for (const cy of candidateYs) {
        const hit = occupiedTop.some(
          (o) => Math.abs(o.y - cy) < 8 && Math.abs(o.x - px) < 28
        );
        if (!hit) {
          chosen = { x: round1(px), y: cy };
          break;
        }
      }
      occupiedTop.push(chosen);
      map[tag] = chosen;
    });

    const occupiedBot: BadgePos[] = [];
    if (activeTags.includes('Y1')) occupiedBot.push({ x: 66, y: 95 });
    if (activeTags.includes('Y0')) occupiedBot.push({ x: 66, y: 105 });
    extraOutputs.forEach((tag, idx) => {
      const pin = FX5U_BOTTOM_TERMINALS.find((p) => p.tag === tag);
      const preferredX = Math.max(66, (pin?.left ?? 55) + 14);
      const candidateYs = [95, 105, 115, 125, 135];
      let chosen: BadgePos = { x: round1(preferredX), y: 95 + (idx + 2) * 10 };
      for (const cy of candidateYs) {
        const hit = occupiedBot.some(
          (o) => Math.abs(o.y - cy) < 8 && Math.abs(o.x - preferredX) < 34
        );
        if (!hit) {
          chosen = { x: round1(preferredX), y: cy };
          break;
        }
      }
      occupiedBot.push(chosen);
      map[tag] = chosen;
    });
  }

  return map;
}

/** Pick clean edge attachment point on a badge facing an incoming orthogonal direction */
function attachToBadge(
  badge: RectInfo,
  side: 'left' | 'right' | 'top' | 'bottom'
): { x: number; y: number } {
  switch (side) {
    case 'left':
      return { x: badge.left, y: badge.cy };
    case 'right':
      return { x: badge.right, y: badge.cy };
    case 'top':
      return { x: badge.cx, y: badge.top };
    case 'bottom':
      return { x: badge.cx, y: badge.bottom };
  }
}

/** Build an orthogonal polyline + interactive drag/flip handles */
function buildOrthogonalWire(params: {
  id: string;
  pin: { x: number; y: number };
  badge: RectInfo;
  color: string;
  mode: WireMode;
  midCoord?: number; // in unscaled worldRef pixels
}): ConnectorLine {
  const { id, pin, badge, color, mode, midCoord } = params;
  let pts: Array<{ x: number; y: number }> = [];
  let cornerHandle: { x: number; y: number } | null = null;
  let slideHandle: { x: number; y: number; orientation: 'h' | 'v' } | null = null;

  if (mode === 'vh') {
    const goRight = badge.cx >= pin.x;
    const nearVertical =
      pin.x >= badge.left + 8 &&
      pin.x <= badge.right - 8 &&
      (pin.y > badge.bottom || pin.y < badge.top);
    if (nearVertical) {
      const targetY = badge.cy < pin.y ? badge.bottom : badge.top;
      pts = [
        { x: pin.x, y: pin.y },
        { x: pin.x, y: targetY },
      ];
      slideHandle = {
        x: pin.x,
        y: (pin.y + targetY) / 2,
        orientation: 'v',
      };
    } else {
      const end = attachToBadge(badge, goRight ? 'left' : 'right');
      pts = [
        { x: pin.x, y: pin.y },
        { x: pin.x, y: end.y },
        { x: end.x, y: end.y },
      ];
      cornerHandle = { x: pin.x, y: end.y };
      slideHandle = {
        x: (pin.x + end.x) / 2,
        y: end.y,
        orientation: 'h',
      };
    }
  } else if (mode === 'hv') {
    const goDown = badge.cy >= pin.y;
    const nearHorizontal =
      pin.y >= badge.top + 6 &&
      pin.y <= badge.bottom - 6 &&
      (pin.x > badge.right || pin.x < badge.left);
    if (nearHorizontal) {
      const targetX = badge.cx < pin.x ? badge.right : badge.left;
      pts = [
        { x: pin.x, y: pin.y },
        { x: targetX, y: pin.y },
      ];
      slideHandle = {
        x: (pin.x + targetX) / 2,
        y: pin.y,
        orientation: 'h',
      };
    } else {
      const end = attachToBadge(badge, goDown ? 'top' : 'bottom');
      pts = [
        { x: pin.x, y: pin.y },
        { x: end.x, y: pin.y },
        { x: end.x, y: end.y },
      ];
      cornerHandle = { x: end.x, y: pin.y };
      slideHandle = {
        x: end.x,
        y: (pin.y + end.y) / 2,
        orientation: 'v',
      };
    }
  } else if (mode === 'z-h') {
    const mx = midCoord ?? (pin.x + (badge.cx >= pin.x ? badge.left : badge.right)) / 2;
    const attachLeft = mx <= badge.cx;
    const end = attachToBadge(badge, attachLeft ? 'left' : 'right');
    pts = [
      { x: pin.x, y: pin.y },
      { x: mx, y: pin.y },
      { x: mx, y: end.y },
      { x: end.x, y: end.y },
    ];
    slideHandle = {
      x: mx,
      y: (pin.y + end.y) / 2,
      orientation: 'v',
    };
  } else {
    // z-v
    const my = midCoord ?? (pin.y + (badge.cy >= pin.y ? badge.top : badge.bottom)) / 2;
    const attachTop = my <= badge.cy;
    const end = attachToBadge(badge, attachTop ? 'top' : 'bottom');
    pts = [
      { x: pin.x, y: pin.y },
      { x: pin.x, y: my },
      { x: end.x, y: my },
      { x: end.x, y: end.y },
    ];
    slideHandle = {
      x: (pin.x + end.x) / 2,
      y: my,
      orientation: 'h',
    };
  }

  const segments: WireSegment[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    if (dx < 0.5 && dy < 0.5) continue;
    const orientation: 'h' | 'v' = dx >= dy ? 'h' : 'v';
    segments.push({
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      orientation,
      isMovable: true,
    });
  }

  return {
    id,
    points: pts.map((p) => `${p.x},${p.y}`).join(' '),
    segments,
    anchorX: pin.x,
    anchorY: pin.y,
    color,
    mode,
    cornerHandle,
    slideHandle,
  };
}

export function PlcStage({
  profile,
  config,
  registers,
  status,
  activeClientFlash,
  onToggleRegister,
  onUpdateRegister,
  onInspectRegister,
  onOpenNetwork,
  children,
}: PlcStageProps) {
  const isRunning = Boolean(status?.running);
  const plcId: PlcId = profile?.id ?? 'mitsubishi-fx5u-32mr';
  const isHaiwell = plcId === 'haiwell-ac10-s0r';
  const activeClient = status?.clients[0];
  const displayIp = getDisplayHost(config?.bindIp ?? '0.0.0.0', activeClient?.ip);
  const displayPort = config?.port ?? 5020;
  const isRecentTx = Date.now() - activeClientFlash < 900;

  const regByTag = useMemo(() => {
    const map = new Map<string, RegisterItem>();
    for (const r of registers) {
      map.set(r.tag.toUpperCase(), r);
    }
    return map;
  }, [registers]);

  const validTerminalTags = isHaiwell ? HAIWELL_TERMINAL_TAG_SET : FX5U_TERMINAL_TAG_SET;

  // Dynamic callouts: every enabled physical I/O register pinned/mapped to 2D PLC
  const calloutRegisters = useMemo(() => {
    return registers.filter(
      (r) => r.enabled && (r.callout || r.pinned) && validTerminalTags.has(r.tag.toUpperCase())
    );
  }, [registers, validTerminalTags]);

  const calloutTagList = useMemo(
    () => calloutRegisters.map((r) => r.tag.toUpperCase()),
    [calloutRegisters]
  );

  // ── Persisted Custom Badge & Wire Layout ───────────────────────────────────
  const [layoutMap, setLayoutMap] = useState<LayoutMap>(() =>
    typeof window !== 'undefined' ? loadLayoutMap() : {}
  );
  const currentLayout = useMemo<PlcLayoutState>(
    () => layoutMap[plcId] ?? { badges: {}, wires: {} },
    [layoutMap, plcId]
  );
  const hasCustomLayout =
    Object.keys(currentLayout.badges).length > 0 ||
    Object.keys(currentLayout.wires).length > 0;

  const defaultBadgePositions = useMemo(
    () => computeDefaultBadgePositions(isHaiwell, calloutTagList),
    [isHaiwell, calloutTagList]
  );

  const getBadgePos = useCallback(
    (tag: string): BadgePos => {
      return (
        currentLayout.badges[tag] ??
        defaultBadgePositions[tag] ?? { x: 135, y: 50 }
      );
    },
    [currentLayout.badges, defaultBadgePositions]
  );

  const updateLayout = useCallback(
    (updater: (prev: PlcLayoutState) => PlcLayoutState) => {
      setLayoutMap((prev) => {
        const cur = prev[plcId] ?? { badges: {}, wires: {} };
        const next: LayoutMap = {
          ...prev,
          [plcId]: updater(cur),
        };
        saveLayoutMap(next);
        return next;
      });
    },
    [plcId]
  );

  const resetCustomLayout = useCallback(() => {
    setLayoutMap((prev) => {
      const next = { ...prev };
      delete next[plcId];
      saveLayoutMap(next);
      return next;
    });
  }, [plcId]);

  // ── Pan & Zoom Canvas State ────────────────────────────────────────────────
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [hoveredWire, setHoveredWire] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const panStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(
    null
  );
  const badgeDragRef = useRef<{
    tag: string;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    moved: boolean;
    onClick: () => void;
  } | null>(null);
  const wireDragRef = useRef<{
    tag: string;
    orientation: 'h' | 'v';
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    resetView();
  }, [plcId, resetView]);

  // ── DOM Refs ───────────────────────────────────────────────────────────────
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const plcBodyRef = useRef<HTMLDivElement | null>(null);
  const cableAnchorRef = useRef<HTMLSpanElement | null>(null);
  const pinRefs = useRef<Map<string, HTMLElement>>(new Map());
  const badgeRefs = useRef<Map<string, HTMLElement>>(new Map());

  const [lines, setLines] = useState<ConnectorLine[]>([]);

  // Mouse-wheel zoom (50%–250%)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((prev) => clampZoom(prev + delta));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Global window pointer move/up for smooth badge & wire dragging even outside SVG bounds
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      // 1) Badge dragging
      const bd = badgeDragRef.current;
      if (bd && plcBodyRef.current) {
        const dx = e.clientX - bd.startClientX;
        const dy = e.clientY - bd.startClientY;
        if (Math.hypot(dx, dy) > 4) {
          bd.moved = true;
        }
        if (bd.moved) {
          const pr = plcBodyRef.current.getBoundingClientRect();
          if (pr.width > 0 && pr.height > 0) {
            const newX = round1(bd.startX + (dx / pr.width) * 100);
            const newY = round1(bd.startY + (dy / pr.height) * 100);
            updateLayout((prev) => ({
              ...prev,
              badges: {
                ...prev.badges,
                [bd.tag]: { x: newX, y: newY },
              },
            }));
          }
        }
        return;
      }

      // 2) Wire segment dragging (strict orthogonal bend rearranging!)
      const wd = wireDragRef.current;
      if (wd && plcBodyRef.current) {
        const dx = e.clientX - wd.startClientX;
        const dy = e.clientY - wd.startClientY;
        if (Math.hypot(dx, dy) > 2) {
          wd.moved = true;
        }
        const pr = plcBodyRef.current.getBoundingClientRect();
        if (pr.width > 0 && pr.height > 0) {
          if (wd.orientation === 'v') {
            // Dragging a vertical leg left/right => z-h channel at new X%
            const midXPct = round1(((e.clientX - pr.left) / pr.width) * 100);
            updateLayout((prev) => ({
              ...prev,
              wires: {
                ...prev.wires,
                [wd.tag]: { mode: 'z-h', midPct: midXPct },
              },
            }));
          } else {
            // Dragging a horizontal leg up/down => z-v channel at new Y%
            const midYPct = round1(((e.clientY - pr.top) / pr.height) * 100);
            updateLayout((prev) => ({
              ...prev,
              wires: {
                ...prev.wires,
                [wd.tag]: { mode: 'z-v', midPct: midYPct },
              },
            }));
          }
        }
        return;
      }
    };

    const onUp = () => {
      if (badgeDragRef.current) {
        const bd = badgeDragRef.current;
        badgeDragRef.current = null;
        setDraggingId(null);
        if (!bd.moved) {
          bd.onClick();
        }
      }
      if (wireDragRef.current) {
        wireDragRef.current = null;
        setDraggingId(null);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [updateLayout]);

  const startBadgeDrag = (
    e: React.PointerEvent<HTMLElement>,
    tag: string,
    onClick: () => void
  ) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('[data-badge-close]')) return;
    e.stopPropagation();
    const pos = getBadgePos(tag);
    badgeDragRef.current = {
      tag,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: pos.x,
      startY: pos.y,
      moved: false,
      onClick,
    };
    setDraggingId(`badge:${tag}`);
  };

  const startWireDrag = (
    e: React.PointerEvent<SVGElement>,
    tag: string,
    orientation: 'h' | 'v'
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    wireDragRef.current = {
      tag,
      orientation,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
    };
    setDraggingId(`wire:${tag}`);
  };

  const flipWireElbow = (e: React.MouseEvent<SVGElement>, tag: string, curMode: WireMode) => {
    e.stopPropagation();
    const nextMode: WireMode = curMode === 'vh' ? 'hv' : 'vh';
    updateLayout((prev) => ({
      ...prev,
      wires: {
        ...prev.wires,
        [tag]: { mode: nextMode },
      },
    }));
  };

  const resetSingleWire = (e: React.MouseEvent<SVGElement>, tag: string) => {
    e.stopPropagation();
    updateLayout((prev) => {
      const wires = { ...prev.wires };
      delete wires[tag];
      return { ...prev, wires };
    });
  };

  // Background pan handlers
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button') || target?.closest('[data-interactive-wire]')) return;
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    setIsPanning(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setPan({
      x: panStartRef.current.originX + dx,
      y: panStartRef.current.originY + dy,
    });
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panStartRef.current) return;
    panStartRef.current = null;
    setIsPanning(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // ── Compute Orthogonal Connector Wires in Unscaled Local worldRef Space ────
  const recomputeLines = useCallback(() => {
    const worldEl = worldRef.current;
    const plcEl = plcBodyRef.current;
    if (!worldEl || !plcEl) return;
    const wr = worldEl.getBoundingClientRect();
    const pr = plcEl.getBoundingClientRect();
    const scale = zoomRef.current || 1;
    if (wr.width === 0 || wr.height === 0 || pr.width === 0 || pr.height === 0) return;

    const pt = (el: HTMLElement | null | undefined): RectInfo | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return null;
      return {
        cx: (r.left + r.width / 2 - wr.left) / scale,
        cy: (r.top + r.height / 2 - wr.top) / scale,
        left: (r.left - wr.left) / scale,
        right: (r.right - wr.left) / scale,
        top: (r.top - wr.top) / scale,
        bottom: (r.bottom - wr.top) / scale,
        width: r.width / scale,
        height: r.height / scale,
      };
    };

    const pctToLocalX = (pct: number) => (pr.left - wr.left) / scale + (pct / 100) * (pr.width / scale);
    const pctToLocalY = (pct: number) => (pr.top - wr.top) / scale + (pct / 100) * (pr.height / scale);

    const next: ConnectorLine[] = [];

    if (isHaiwell) {
      // Default PCB non-crossing channel assignment for Haiwell pins without custom wire overrides
      const autoItems = calloutRegisters
        .map((reg) => {
          const tag = reg.tag.toUpperCase();
          return {
            tag,
            reg,
            pin: pt(pinRefs.current.get(tag)),
            badge: pt(badgeRefs.current.get(tag)),
            override: currentLayout.wires[tag],
          };
        })
        .filter((it) => it.pin && it.badge) as Array<{
          tag: string;
          reg: RegisterItem;
          pin: RectInfo;
          badge: RectInfo;
          override?: WireOverride;
        }>;

      // Auto-channel allocator for Haiwell pins going rightward without explicit override
      const autoRight = autoItems.filter((it) => !it.override && it.badge.cx >= it.pin.cx);
      const minBadgeLeft =
        autoRight.length > 0 ? Math.min(...autoRight.map((i) => i.badge.left)) : 0;
      const maxPinX = autoRight.length > 0 ? Math.max(...autoRight.map((i) => i.pin.cx)) : 0;
      const channelGap = 16;
      const baseChannelX = maxPinX + Math.max(22, (minBadgeLeft - maxPinX) * 0.32);

      const goingDown = autoRight.filter((i) => i.badge.cy > i.pin.cy + 1);
      const goingUp = autoRight.filter((i) => i.badge.cy <= i.pin.cy + 1);

      const autoMidXMap = new Map<string, number>();
      goingDown.forEach((item, idx) => {
        const rev = goingDown.length - 1 - idx;
        autoMidXMap.set(
          item.tag,
          Math.min(item.badge.left - 10, baseChannelX + rev * channelGap)
        );
      });
      goingUp.forEach((item, idx) => {
        autoMidXMap.set(
          item.tag,
          Math.min(item.badge.left - 10, baseChannelX + idx * channelGap)
        );
      });

      for (const item of autoItems) {
        const color = item.reg.value ? '#46EC3F' : '#FE90E8';
        if (item.override) {
          const midCoord =
            item.override.midPct !== undefined
              ? item.override.mode === 'z-h'
                ? pctToLocalX(item.override.midPct)
                : pctToLocalY(item.override.midPct)
              : undefined;
          next.push(
            buildOrthogonalWire({
              id: item.tag,
              pin: { x: item.pin.cx, y: item.pin.cy },
              badge: item.badge,
              color,
              mode: item.override.mode,
              midCoord,
            })
          );
        } else if (autoMidXMap.has(item.tag)) {
          next.push(
            buildOrthogonalWire({
              id: item.tag,
              pin: { x: item.pin.cx, y: item.pin.cy },
              badge: item.badge,
              color,
              mode: 'z-h',
              midCoord: autoMidXMap.get(item.tag),
            })
          );
        } else {
          next.push(
            buildOrthogonalWire({
              id: item.tag,
              pin: { x: item.pin.cx, y: item.pin.cy },
              badge: item.badge,
              color,
              mode: 'z-h',
            })
          );
        }
      }
    } else {
      // Mitsubishi FX5U-32MR/ES: strict 90° orthogonal L-bends & straight X0 vertical lead
      for (const reg of calloutRegisters) {
        const tag = reg.tag.toUpperCase();
        const pin = pt(pinRefs.current.get(tag));
        const badge = pt(badgeRefs.current.get(tag));
        if (!pin || !badge) continue;
        const override = currentLayout.wires[tag];
        const mode: WireMode = override?.mode ?? 'vh';
        const midCoord =
          override?.midPct !== undefined
            ? mode === 'z-h'
              ? pctToLocalX(override.midPct)
              : pctToLocalY(override.midPct)
            : undefined;
        next.push(
          buildOrthogonalWire({
            id: tag,
            pin: { x: pin.cx, y: pin.cy },
            badge,
            color: reg.value ? '#46EC3F' : '#FE90E8',
            mode,
            midCoord,
          })
        );
      }
    }

    // MODBUS TCP badge wire (connected to RJ45 cable shaft — also draggable!)
    const tcpBadge = pt(badgeRefs.current.get('TCP'));
    const cablePt = pt(cableAnchorRef.current);
    if (tcpBadge && cablePt) {
      const override = currentLayout.wires.TCP;
      const mode: WireMode = override?.mode ?? 'hv';
      const midCoord =
        override?.midPct !== undefined
          ? mode === 'z-h'
            ? pctToLocalX(override.midPct)
            : pctToLocalY(override.midPct)
          : undefined;
      next.push(
        buildOrthogonalWire({
          id: 'TCP',
          pin: { x: cablePt.cx, y: cablePt.cy },
          badge: tcpBadge,
          color: '#F7CB46',
          mode,
          midCoord,
        })
      );
    }

    setLines((prev) => {
      if (
        prev.length === next.length &&
        prev.every((p, idx) => {
          const n = next[idx];
          return (
            p.id === n.id &&
            p.points === n.points &&
            p.anchorX === n.anchorX &&
            p.anchorY === n.anchorY &&
            p.color === n.color &&
            p.mode === n.mode
          );
        })
      ) {
        return prev;
      }
      return next;
    });
  }, [isHaiwell, calloutRegisters, currentLayout]);

  useLayoutEffect(() => {
    recomputeLines();
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => recomputeLines());
    ro.observe(el);
    window.addEventListener('resize', recomputeLines);
    const raf = window.requestAnimationFrame(recomputeLines);
    const timer = window.setTimeout(recomputeLines, 120);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', recomputeLines);
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [recomputeLines, plcId, displayIp, displayPort, zoom, currentLayout, calloutTagList.length]);

  // ── Pin & Badge Click Actions ──────────────────────────────────────────────
  // Clicking a pin WITHOUT a label overlay immediately adds its overlay & pins it
  // so 2D canvas, Active Registers drawer, and bottom strip stay in sync.
  const handleTerminalClick = (reg: RegisterItem | undefined) => {
    if (!reg) return;
    if (!reg.enabled || !(reg.callout || reg.pinned)) {
      void onUpdateRegister(reg.id, { callout: true, pinned: true, enabled: true });
      return;
    }
    if (reg.dataType === 'BOOL') {
      onToggleRegister(reg.id);
    } else {
      onInspectRegister(reg);
    }
  };

  const handleLedClick = (reg: RegisterItem | undefined) => {
    if (!reg) return;
    if (reg.dataType === 'BOOL') {
      onToggleRegister(reg.id);
    } else {
      onInspectRegister(reg);
    }
  };

  const [pendingRemoveCallout, setPendingRemoveCallout] = useState<RegisterItem | null>(null);

  const handleRemoveCallout = (e: React.MouseEvent, reg: RegisterItem) => {
    e.stopPropagation();
    setPendingRemoveCallout(reg);
  };

  const confirmRemoveCallout = () => {
    const reg = pendingRemoveCallout;
    if (!reg) return;
    setPendingRemoveCallout(null);
    const tag = reg.tag.toUpperCase();
    void onUpdateRegister(reg.id, { callout: false, pinned: false });
    updateLayout((prev) => {
      const badges = { ...prev.badges };
      const wires = { ...prev.wires };
      delete badges[tag];
      delete wires[tag];
      return { badges, wires };
    });
  };

  const handleFitToPage = () => {
    const stageEl = stageRef.current;
    const worldEl = worldRef.current;
    const plcEl = plcBodyRef.current;
    if (!stageEl || !worldEl || !plcEl) {
      resetView();
      return;
    }

    const sr = stageEl.getBoundingClientRect();
    const wr = worldEl.getBoundingClientRect();
    const scale = zoomRef.current || 1;

    const toLocal = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return {
        left: (r.left - wr.left) / scale,
        top: (r.top - wr.top) / scale,
        right: (r.right - wr.left) / scale,
        bottom: (r.bottom - wr.top) / scale,
      };
    };

    const pBox = toLocal(plcEl);
    let minX = pBox.left;
    let minY = pBox.top;
    let maxX = pBox.right;
    let maxY = pBox.bottom;

    badgeRefs.current.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      const b = toLocal(el);
      minX = Math.min(minX, b.left);
      minY = Math.min(minY, b.top);
      maxX = Math.max(maxX, b.right);
      maxY = Math.max(maxY, b.bottom);
    });

    if (cableAnchorRef.current) {
      const c = toLocal(cableAnchorRef.current);
      minX = Math.min(minX, c.left - 12);
      maxY = Math.max(maxY, c.bottom + 12);
    }

    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const pad = 44;
    const fitZoom = clampZoom(
      Math.min((sr.width - pad) / contentW, (sr.height - pad) / contentH, 1.35)
    );

    const worldCenterX = wr.width / scale / 2;
    const worldCenterY = wr.height / scale / 2;
    const contentCenterX = (minX + maxX) / 2;
    const contentCenterY = (minY + maxY) / 2;

    setZoom(fitZoom);
    setPan({
      x: Math.round((worldCenterX - contentCenterX) * fitZoom),
      y: Math.round((worldCenterY - contentCenterY) * fitZoom),
    });
  };

  const renderCalloutBadge = (reg: RegisterItem) => {
    const tag = reg.tag.toUpperCase();
    const pos = getBadgePos(tag);
    const on = Boolean(reg.value);
    const isOutput = tag.startsWith('Y');
    const isDraggingThis = draggingId === `badge:${tag}`;
    const label = formatCalloutLabel(reg, isHaiwell);

    return (
      <div
        key={`badge-${tag}`}
        className={`absolute -translate-x-1/2 -translate-y-1/2 group ${
          isDraggingThis ? 'z-40' : 'z-30'
        }`}
        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
      >
        <button
          ref={(el) => {
            if (el) badgeRefs.current.set(tag, el);
            else badgeRefs.current.delete(tag);
          }}
          type="button"
          onPointerDown={(e) =>
            startBadgeDrag(e, tag, () =>
              reg.dataType === 'BOOL' ? onToggleRegister(reg.id) : onInspectRegister(reg)
            )
          }
          title={`${reg.tag}: ${reg.name} (${on ? 'ON' : 'OFF'}) — Click to toggle · Drag to rearrange`}
          className={`nb-callout relative flex items-center gap-1.5 pl-2 pr-3 py-1.5 text-[13px] whitespace-nowrap select-none ${
            isDraggingThis ? 'cursor-grabbing scale-[1.03]' : 'cursor-grab'
          }`}
          style={{ backgroundColor: on ? '#99E885' : '#FE90E8' }}
        >
          <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-45 group-hover:opacity-90 stroke-[2.6]" />

          {isHaiwell ? (
            <>
              {tag === 'Y0' ? (
                <Cog
                  className={`h-4 w-4 shrink-0 stroke-[2.6] ${on ? 'animate-spin' : ''}`}
                  style={{ animationDuration: '4s' }}
                />
              ) : tag === 'Y1' ? (
                <Lightbulb className="h-4 w-4 shrink-0 stroke-[2.6]" />
              ) : !isOutput ? (
                <span
                  className="inline-block h-3 w-3 shrink-0 rounded-full border-[2px] border-black"
                  style={{ backgroundColor: on ? '#2EDB3C' : '#FF5FC4' }}
                />
              ) : (
                <span
                  className="inline-block h-3 w-3 shrink-0 rounded-[2px] border-[2px] border-black"
                  style={{ backgroundColor: on ? '#2EDB3C' : '#FF5FC4' }}
                />
              )}
              <span>{label}</span>
            </>
          ) : (
            <>
              {tag === 'Y0' ? (
                <Cog
                  className={`h-4 w-4 shrink-0 stroke-[2.6] ${on ? 'animate-spin' : ''}`}
                  style={{ animationDuration: '4s' }}
                />
              ) : tag === 'Y1' ? (
                <Lightbulb className="h-4 w-4 shrink-0 stroke-[2.6]" />
              ) : isOutput ? (
                <span
                  className="inline-block h-3 w-3 shrink-0 rounded-[2px] border-[2px] border-black"
                  style={{ backgroundColor: on ? '#2EDB3C' : '#FF5FC4' }}
                />
              ) : null}
              <span>{label}</span>
              {!isOutput && (
                <span
                  className="inline-block h-3 w-3 shrink-0 rounded-full border-[2px] border-black"
                  style={{ backgroundColor: on ? '#2EDB3C' : '#FF5FC4' }}
                />
              )}
            </>
          )}

          {/* Subtle close handle to remove overlay from the canvas */}
          <span
            data-badge-close="true"
            role="button"
            tabIndex={0}
            aria-label={`Hide ${tag} label`}
            title={`Hide ${tag} label overlay`}
            onClick={(e) => handleRemoveCallout(e, reg)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleRemoveCallout(e as unknown as React.MouseEvent, reg);
              }
            }}
            className="absolute -right-2 -top-2 flex h-4.5 w-4.5 items-center justify-center rounded-full border-2 border-black bg-white text-black opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[#FF8E8E] cursor-pointer"
          >
            <X className="h-2.5 w-2.5 stroke-[3.2]" />
          </span>
        </button>
      </div>
    );
  };

  const renderTcpBadge = () => {
    const pos = getBadgePos('TCP');
    const isDraggingThis = draggingId === 'badge:TCP';

    return (
      <div
        className={`absolute hidden -translate-x-1/2 -translate-y-1/2 sm:block group ${
          isDraggingThis ? 'z-40' : 'z-30'
        }`}
        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
      >
        <button
          ref={(el) => {
            if (el) badgeRefs.current.set('TCP', el);
            else badgeRefs.current.delete('TCP');
          }}
          type="button"
          onPointerDown={(e) => startBadgeDrag(e, 'TCP', onOpenNetwork)}
          title="Click to configure Bind IP, TCP Port & Unit ID · Drag to rearrange"
          className={`nb-callout flex items-center gap-2 pl-2 pr-4 py-2 text-left select-none ${
            isDraggingThis ? 'cursor-grabbing scale-[1.03]' : 'cursor-grab'
          }`}
          style={{ backgroundColor: '#F7CB46' }}
        >
          <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-45 group-hover:opacity-90 stroke-[2.6]" />
          <Link2 className="h-4 w-4 shrink-0 stroke-[2.75]" />
          <div className="leading-tight whitespace-nowrap">
            <div className="text-[10px] font-extrabold uppercase tracking-wider">
              MODBUS TCP:
            </div>
            <div className="font-mono-tabular text-[14px] font-extrabold">
              {displayIp}:{displayPort}
            </div>
          </div>
        </button>
      </div>
    );
  };

  return (
    <section className="relative mx-auto flex w-full max-w-[1400px] flex-1 flex-col min-h-0">
      {/* Decorative Neo-Brutalism 4-point sparkle stars outside card frame */}
      <SparkleStar className="pointer-events-none absolute -top-2 -left-3.5 z-20 hidden md:block" />
      <SparkleStar className="pointer-events-none absolute top-14 -right-3 z-20 hidden md:block" />
      <SparkleStar className="pointer-events-none absolute -bottom-2 right-12 z-20 hidden md:block" />

      <div className="nb-panel relative flex flex-1 flex-col rounded-[8px] min-h-0">
        {/* Corner square frame handles on Hero Card */}
        <span className="pointer-events-none absolute -top-[5px] -left-[5px] z-30 h-2.5 w-2.5 border-[2.5px] border-black bg-white" />
        <span className="pointer-events-none absolute -top-[5px] -right-[5px] z-30 h-2.5 w-2.5 border-[2.5px] border-black bg-white" />
        <span className="pointer-events-none absolute -bottom-[5px] -left-[5px] z-30 h-2.5 w-2.5 border-[2.5px] border-black bg-white" />
        <span className="pointer-events-none absolute -bottom-[5px] -right-[5px] z-30 h-2.5 w-2.5 border-[2.5px] border-black bg-white" />

        {/* Hero Title Bar */}
        <div className="flex shrink-0 flex-wrap items-center gap-3 rounded-t-[5px] border-b-[3px] border-black bg-white px-5 py-2.5">
          <h1 className="font-display text-[17px] md:text-[19px] uppercase tracking-tight text-black">
            LIVE HARDWARE EMULATOR: {profile?.name ?? 'MITSUBISHI FX5U-32MR/ES'}
          </h1>
          <span
            className="nb-pill px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-black whitespace-nowrap shrink-0"
            style={{ backgroundColor: isRunning ? '#99E885' : '#FFDC8B' }}
          >
            EMULATED HARDWARE VIEW
          </span>
          {activeClient && (
            <span className="ml-auto flex items-center gap-1.5 font-mono-tabular text-[12px] font-bold text-black whitespace-nowrap">
              <Radio className="h-3.5 w-3.5 text-[#1fa031]" />
              MASTER {activeClient.ip}:{activeClient.port}
            </span>
          )}
        </div>

        {/* Interactive Pan & Zoom Cyan Dotted Hardware Canvas */}
        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          className={`nb-dot-stage relative flex flex-1 w-full items-center justify-center overflow-hidden min-h-[360px] select-none touch-none ${
            isPanning ? 'cursor-grabbing' : draggingId ? 'cursor-default' : 'cursor-grab'
          }`}
          title="Click any pin to add its label overlay · Drag labels or wire segments to rearrange · Scroll to zoom"
        >
          {/* Floating Neo-Brutalist Pan & Zoom Toolbar (Top-Right of Canvas) */}
          <div className="absolute right-3 top-3 z-40 flex items-center gap-1.5 rounded-[10px] border-[2.5px] border-black bg-white p-1 shadow-[3px_3px_0_#000000]">
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - ZOOM_STEP))}
              disabled={zoom <= MIN_ZOOM}
              className="flex h-7 w-7 items-center justify-center rounded-[6px] border-2 border-black bg-white font-bold text-black cursor-pointer hover:bg-[#FFDC8B] disabled:opacity-40 disabled:cursor-not-allowed"
              title="Zoom Out"
              aria-label="Zoom out"
            >
              <Minus className="h-3.5 w-3.5 stroke-[3]" />
            </button>

            <span className="min-w-[46px] text-center font-mono-tabular text-[12px] font-extrabold text-black">
              {Math.round(zoom * 100)}%
            </span>

            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + ZOOM_STEP))}
              disabled={zoom >= MAX_ZOOM}
              className="flex h-7 w-7 items-center justify-center rounded-[6px] border-2 border-black bg-white font-bold text-black cursor-pointer hover:bg-[#99E885] disabled:opacity-40 disabled:cursor-not-allowed"
              title="Zoom In"
              aria-label="Zoom in"
            >
              <Plus className="h-3.5 w-3.5 stroke-[3]" />
            </button>

            {hasCustomLayout && (
              <button
                type="button"
                onClick={resetCustomLayout}
                className="flex h-7 items-center gap-1 rounded-[6px] border-2 border-black bg-[#FE90E8] px-2 text-[11px] font-extrabold uppercase text-black cursor-pointer hover:bg-[#ffa8ee]"
                title="Reset dragged labels & wire bends to default layout"
                aria-label="Reset layout"
              >
                <SlidersHorizontal className="h-3 w-3 stroke-[2.75]" />
                <span>Layout</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleFitToPage}
              className="flex h-7 w-7 items-center justify-center rounded-[6px] border-2 border-black bg-[#F7CB46] text-black cursor-pointer hover:bg-[#ffd863]"
              title="Fit to page"
              aria-label="Fit to page"
            >
              <Scan className="h-3.5 w-3.5 stroke-[2.75]" />
            </button>
          </div>

          {/* Transformable Infinite World Container */}
          <div
            ref={worldRef}
            className="relative flex h-full w-full items-center justify-center px-4 py-3 will-change-transform"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
            {/* Interactive Orthogonal SVG Connector Layer */}
            <svg className="pointer-events-none absolute inset-0 z-[25] h-full w-full overflow-visible">
              {lines.map((l) => {
                const isActive = hoveredWire === l.id || draggingId === `wire:${l.id}`;
                return (
                  <g
                    key={l.id}
                    onMouseEnter={() => setHoveredWire(l.id)}
                    onMouseLeave={() => setHoveredWire((cur) => (cur === l.id ? null : cur))}
                  >
                    {/* Crisp visible Neo-Brutalist orthogonal wire */}
                    <polyline
                      points={l.points}
                      fill="none"
                      stroke={isActive ? '#000000' : '#000000'}
                      strokeWidth={isActive ? 4 : 3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {isActive && (
                      <polyline
                        points={l.points}
                        fill="none"
                        stroke={l.color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray="4 3"
                      />
                    )}

                    {/* Wide invisible drag-hit segments along every orthogonal leg */}
                    {l.segments.map((seg, si) => (
                      <line
                        key={`${l.id}-seg-${si}`}
                        data-interactive-wire="true"
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke="transparent"
                        strokeWidth="14"
                        strokeLinecap="round"
                        className={`pointer-events-auto ${
                          seg.orientation === 'v' ? 'cursor-ew-resize' : 'cursor-ns-resize'
                        }`}
                        onPointerDown={(e) => startWireDrag(e, l.id, seg.orientation)}
                        onDoubleClick={(e) => resetSingleWire(e, l.id)}
                      >
                        <title>
                          {l.id} wire — Drag to slide bend · Double-click to reset bend
                        </title>
                      </line>
                    ))}

                    {/* Draggable midpoint bend handle (visible on hover / drag) */}
                    {l.slideHandle && isActive && (
                      <rect
                        data-interactive-wire="true"
                        x={l.slideHandle.x - 5}
                        y={l.slideHandle.y - 5}
                        width={10}
                        height={10}
                        rx={2}
                        fill="#FFFFFF"
                        stroke="#000000"
                        strokeWidth={2}
                        className={`pointer-events-auto ${
                          l.slideHandle.orientation === 'v'
                            ? 'cursor-ew-resize'
                            : 'cursor-ns-resize'
                        }`}
                        onPointerDown={(e) =>
                          startWireDrag(e, l.id, l.slideHandle!.orientation)
                        }
                        onDoubleClick={(e) => resetSingleWire(e, l.id)}
                      >
                        <title>Drag to shift this wire leg</title>
                      </rect>
                    )}

                    {/* Clickable L-bend elbow handle to flip vh ↔ hv */}
                    {l.cornerHandle && isActive && (
                      <circle
                        data-interactive-wire="true"
                        cx={l.cornerHandle.x}
                        cy={l.cornerHandle.y}
                        r={5}
                        fill="#F7CB46"
                        stroke="#000000"
                        strokeWidth={2}
                        className="pointer-events-auto cursor-pointer"
                        onClick={(e) => flipWireElbow(e, l.id, l.mode)}
                      >
                        <title>Click elbow to flip L-bend direction</title>
                      </circle>
                    )}

                    {/* Pin anchor dot */}
                    <circle
                      cx={l.anchorX}
                      cy={l.anchorY}
                      r="5.5"
                      fill={l.color}
                      stroke="#000000"
                      strokeWidth="2.5"
                    />
                  </g>
                );
              })}
            </svg>

            {isHaiwell ? (
              /* ── HAIWELL AC10-S0R VERTICAL LAYOUT ───────────────────────── */
              <div className="relative flex h-full w-full items-center justify-center pb-8">
                <div
                  ref={plcBodyRef}
                  className="relative h-full max-h-[385px] aspect-square shrink-0 select-none mb-7"
                >
                  {/* Matching DIN Rail behind Haiwell AC10-S0R unit */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-[2%] right-[2%] top-1/2 flex h-[62px] -translate-y-1/2 flex-col justify-between rounded-[2px] border-[3px] border-black bg-[#b9c4cd]"
                  >
                    <div className="h-2.5 w-full border-b-2 border-black bg-[#d8e0e6]" />
                    <div className="flex items-center justify-between px-4">
                      <div className="h-4 w-9 rounded-full border-2 border-black bg-[#8e9aa3]" />
                      <div className="h-4 w-9 rounded-full border-2 border-black bg-[#8e9aa3]" />
                    </div>
                    <div className="h-2.5 w-full border-t-2 border-black bg-[#939fa9]" />
                  </div>

                  {profile?.imageUrl && (
                    <img
                      src={profile.imageUrl}
                      alt="Haiwell AC10-S0R PLC hardware unit"
                      referrerPolicy="no-referrer"
                      onLoad={recomputeLines}
                      draggable={false}
                      className="relative h-full w-full object-contain"
                    />
                  )}

                  {/* System LEDs */}
                  <span
                    className={`absolute h-[2.5%] w-[2.5%] -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      isRunning ? 'nb-led-on' : 'nb-led-off'
                    }`}
                    style={{ left: '31.83%', top: '5.42%' }}
                    title="PWR"
                  />
                  <span
                    className={`absolute h-[2.5%] w-[2.5%] -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      isRunning ? 'nb-led-on' : 'nb-led-off'
                    }`}
                    style={{ left: '31.83%', top: '9.02%' }}
                    title="RUN"
                  />
                  <span
                    className={`absolute h-[2.5%] w-[2.5%] -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      isRunning && (isRecentTx || activeClient)
                        ? 'nb-led-on nb-led-blink'
                        : 'nb-led-off'
                    }`}
                    style={{ left: '31.83%', top: '12.79%' }}
                    title="COM"
                  />
                  <span
                    className={`absolute h-[2.5%] w-[2.5%] -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      status?.error ? 'nb-led-err' : 'nb-led-off'
                    }`}
                    style={{ left: '31.83%', top: '16.59%' }}
                    title="ERR"
                  />

                  {HAIWELL_LEDS.map((led) => {
                    const reg = regByTag.get(led.tag);
                    const on = Boolean(reg?.value);
                    return (
                      <button
                        key={led.tag}
                        type="button"
                        onClick={() => handleLedClick(reg)}
                        title={`${led.tag}: ${reg?.name ?? ''} — ${on ? 'ON' : 'OFF'} (click to toggle)`}
                        className={`absolute h-[2.6%] w-[2.6%] -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer transition-transform hover:scale-150 ${
                          on ? 'nb-led-on' : 'nb-led-off'
                        }`}
                        style={{ left: `${led.left}%`, top: `${led.top}%` }}
                      />
                    );
                  })}

                  {HAIWELL_TERMINALS.map((term) => {
                    const reg = regByTag.get(term.tag);
                    const on = Boolean(reg?.value);
                    const hasCallout = Boolean(reg?.callout);
                    const showDot = hasCallout || on;
                    return (
                      <button
                        key={`t-${term.tag}`}
                        ref={(el) => {
                          if (el) pinRefs.current.set(term.tag, el);
                          else pinRefs.current.delete(term.tag);
                        }}
                        type="button"
                        onClick={() => handleTerminalClick(reg)}
                        title={
                          hasCallout
                            ? `${term.tag}: ${reg?.name ?? ''} — ${on ? 'ON' : 'OFF'} (click to toggle)`
                            : `${term.tag}: ${reg?.name ?? ''} — Click to add label overlay`
                        }
                        className={`absolute h-[3.0%] w-[3.0%] -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer transition-transform hover:scale-150 ${
                          on
                            ? 'nb-led-on'
                            : showDot
                            ? 'border-[1.5px] border-black bg-[#FE90E8]'
                            : 'border-0 bg-transparent hover:border-[1.5px] hover:border-black hover:bg-[#F7CB46]/90'
                        }`}
                        style={{ left: `${term.left}%`, top: `${term.top}%` }}
                      />
                    );
                  })}

                  {/* Horizontal RJ45 Ethernet cable plugged into Haiwell AC10-S0R from the left */}
                  <div
                    className="pointer-events-none absolute z-20"
                    style={{
                      width: '62%',
                      height: '62%',
                      left: '-4.51%',
                      top: '44.30%',
                    }}
                  >
                    <button
                      type="button"
                      onClick={onOpenNetwork}
                      title={`RJ45 Ethernet Connected — ${displayIp}:${displayPort}`}
                      className="pointer-events-auto relative h-full w-full cursor-pointer border-0 bg-transparent p-0"
                    >
                      <img
                        src={ETHERNET_CABLE_URL}
                        alt="Horizontal RJ45 Ethernet cable plugged into Haiwell PLC"
                        referrerPolicy="no-referrer"
                        onLoad={recomputeLines}
                        draggable={false}
                        className="h-full w-full object-contain"
                        style={{
                          transform: 'rotate(90deg)',
                          transformOrigin: 'center center',
                        }}
                      />
                    </button>
                    <span
                      ref={cableAnchorRef}
                      className="pointer-events-none absolute h-1 w-1"
                      style={{ left: '28%', top: '50.7%' }}
                    />
                  </div>

                  {/* Draggable MODBUS TCP + Dynamic Callout Badges */}
                  {renderTcpBadge()}
                  {calloutRegisters.map((reg) => renderCalloutBadge(reg))}
                </div>
              </div>
            ) : (
              /* ── MITSUBISHI FX5U-32MR/ES HORIZONTAL LAYOUT ──────────────── */
              <div className="relative flex h-full w-full items-center justify-center pb-8 pt-2">
                <div className="relative flex h-[430px] sm:h-[470px] items-center justify-center shrink-0 sm:ml-24">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-12 -right-12 top-1/2 hidden h-[68px] -translate-y-1/2 flex-col justify-between rounded-[2px] border-[3px] border-black bg-[#b9c4cd] md:flex"
                  >
                    <div className="h-3 w-full border-b-2 border-black bg-[#d8e0e6]" />
                    <div className="flex items-center justify-between px-3">
                      <div className="h-4 w-8 rounded-full border-2 border-black bg-[#8e9aa3]" />
                      <div className="h-4 w-8 rounded-full border-2 border-black bg-[#8e9aa3]" />
                    </div>
                    <div className="h-3 w-full border-t-2 border-black bg-[#939fa9]" />
                  </div>

                  <div
                    ref={plcBodyRef}
                    className="relative h-full aspect-[4/3] w-auto select-none"
                  >
                    {profile?.imageUrl && (
                      <img
                        src={profile.imageUrl}
                        alt="Mitsubishi FX5U-32MR/ES PLC hardware unit"
                        referrerPolicy="no-referrer"
                        onLoad={recomputeLines}
                        draggable={false}
                        className="h-full w-full object-contain"
                      />
                    )}

                    {/* Top-view RJ45 Ethernet cable seated cleanly inside FX5U LAN port */}
                    <div
                      className="pointer-events-none absolute z-20"
                      style={{
                        width: '36%',
                        height: '48%',
                        left: `${32.62 - 0.507 * 36}%`,
                        top: `${59.8 - 0.145 * 48}%`,
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        type="button"
                        onClick={onOpenNetwork}
                        title={`LAN Ethernet Connected — ${displayIp}:${displayPort}`}
                        className="pointer-events-auto relative h-full w-full cursor-pointer border-0 bg-transparent p-0"
                        style={{ clipPath: 'inset(0 0 8% 0)' }}
                      >
                        <img
                          src={ETHERNET_CABLE_URL}
                          alt="RJ45 Ethernet cable plugged into Mitsubishi FX5U LAN port"
                          referrerPolicy="no-referrer"
                          onLoad={recomputeLines}
                          draggable={false}
                          className="h-full w-full object-contain"
                        />
                      </button>
                      <span
                        ref={cableAnchorRef}
                        className="pointer-events-none absolute h-1 w-1"
                        style={{ left: '50.7%', top: '72%' }}
                      />
                    </div>

                    {/* System LEDs: PWR, ERR, P.RUN, BAT */}
                    <span
                      className={`absolute h-[2.1%] w-[1.8%] -translate-x-1/2 -translate-y-1/2 rounded-[1px] ${
                        isRunning ? 'nb-led-on' : 'nb-led-off'
                      }`}
                      style={{ left: '73.2%', top: '48.06%' }}
                      title="PWR"
                    />
                    <span
                      className={`absolute h-[2.1%] w-[1.8%] -translate-x-1/2 -translate-y-1/2 rounded-[1px] ${
                        status?.error ? 'nb-led-err' : 'nb-led-off'
                      }`}
                      style={{ left: '73.2%', top: '51.27%' }}
                      title="ERR"
                    />
                    <span
                      className={`absolute h-[2.1%] w-[1.8%] -translate-x-1/2 -translate-y-1/2 rounded-[1px] ${
                        isRunning && (isRecentTx || activeClient)
                          ? 'nb-led-on nb-led-blink'
                          : isRunning
                          ? 'nb-led-on'
                          : 'nb-led-off'
                      }`}
                      style={{ left: '73.2%', top: '54.51%' }}
                      title="P.RUN"
                    />
                    <span
                      className="absolute h-[2.1%] w-[1.8%] -translate-x-1/2 -translate-y-1/2 rounded-[1px] nb-led-off"
                      style={{ left: '73.2%', top: '57.81%' }}
                      title="BAT"
                    />

                    {FX5U_IN_LEDS.map((led) => {
                      const reg = regByTag.get(led.tag);
                      const on = Boolean(reg?.value);
                      return (
                        <button
                          key={led.tag}
                          type="button"
                          onClick={() => handleLedClick(reg)}
                          title={`${led.tag}: ${reg?.name ?? ''} — ${on ? 'ON' : 'OFF'} (click to toggle)`}
                          className={`absolute h-[2.0%] w-[1.45%] -translate-x-1/2 -translate-y-1/2 rounded-[1px] cursor-pointer transition-transform hover:scale-[1.7] ${
                            on ? 'nb-led-on' : 'nb-led-off'
                          }`}
                          style={{ left: `${led.left}%`, top: `${led.top}%` }}
                        />
                      );
                    })}

                    {FX5U_OUT_LEDS.map((led) => {
                      const reg = regByTag.get(led.tag);
                      const on = Boolean(reg?.value);
                      return (
                        <button
                          key={led.tag}
                          type="button"
                          onClick={() => handleLedClick(reg)}
                          title={`${led.tag}: ${reg?.name ?? ''} — ${on ? 'ON' : 'OFF'} (click to toggle)`}
                          className={`absolute h-[2.0%] w-[1.45%] -translate-x-1/2 -translate-y-1/2 rounded-[1px] cursor-pointer transition-transform hover:scale-[1.7] ${
                            on ? 'nb-led-on' : 'nb-led-off'
                          }`}
                          style={{ left: `${led.left}%`, top: `${led.top}%` }}
                        />
                      );
                    })}

                    {FX5U_TOP_TERMINALS.map((term) => {
                      const reg = regByTag.get(term.tag);
                      const on = Boolean(reg?.value);
                      const hasCallout = Boolean(reg?.callout);
                      return (
                        <button
                          key={`top-${term.tag}`}
                          ref={(el) => {
                            if (el) pinRefs.current.set(term.tag, el);
                            else pinRefs.current.delete(term.tag);
                          }}
                          type="button"
                          onClick={() => handleTerminalClick(reg)}
                          title={
                            hasCallout
                              ? `${term.tag}: ${reg?.name ?? ''} (${on ? 'ON' : 'OFF'}) — Click to toggle`
                              : `${term.tag}: ${reg?.name ?? ''} — Click to add label overlay`
                          }
                          className={`absolute h-[1.72%] w-[4.5%] -translate-x-1/2 -translate-y-1/2 rounded-[2px] cursor-pointer border transition-all ${
                            on
                              ? 'border-black bg-[#46EC3F]/65'
                              : hasCallout
                              ? 'border-black bg-[#FE90E8]/60'
                              : 'border-transparent hover:border-black hover:bg-[#F7CB46]/75'
                          }`}
                          style={{ left: `${term.left}%`, top: `${term.top}%` }}
                        />
                      );
                    })}

                    {FX5U_BOTTOM_TERMINALS.map((term) => {
                      const reg = regByTag.get(term.tag);
                      const on = Boolean(reg?.value);
                      const hasCallout = Boolean(reg?.callout);
                      return (
                        <button
                          key={`bot-${term.tag}`}
                          ref={(el) => {
                            if (el) pinRefs.current.set(term.tag, el);
                            else pinRefs.current.delete(term.tag);
                          }}
                          type="button"
                          onClick={() => handleTerminalClick(reg)}
                          title={
                            hasCallout
                              ? `${term.tag}: ${reg?.name ?? ''} (${on ? 'ON' : 'OFF'}) — Click to toggle`
                              : `${term.tag}: ${reg?.name ?? ''} — Click to add label overlay`
                          }
                          className={`absolute h-[1.72%] w-[4.5%] -translate-x-1/2 -translate-y-1/2 rounded-[2px] cursor-pointer border transition-all ${
                            on
                              ? 'border-black bg-[#46EC3F]/65'
                              : hasCallout
                              ? 'border-black bg-[#FE90E8]/60'
                              : 'border-transparent hover:border-black hover:bg-[#F7CB46]/75'
                          }`}
                          style={{ left: `${term.left}%`, top: `${term.top}%` }}
                        />
                      );
                    })}

                    {/* Draggable MODBUS TCP + Dynamic Callout Badges */}
                    {renderTcpBadge()}
                    {calloutRegisters.map((reg) => renderCalloutBadge(reg))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Subtle diagonal striped corner accent */}
          <div
            aria-hidden="true"
            className="nb-stripes pointer-events-none absolute -bottom-3 -left-3 h-11 w-11 rounded-full opacity-90"
          />
        </div>

        {/* Docked Telemetry Strip */}
        {children}
      </div>

      <ConfirmDialog
        open={pendingRemoveCallout !== null}
        title="Remove Label Overlay?"
        message={
          pendingRemoveCallout
            ? `Are you sure you want to remove the ${pendingRemoveCallout.tag} (${pendingRemoveCallout.name}) label overlay from the 2D PLC? It will also be unpinned from the bottom telemetry strip.`
            : ''
        }
        confirmLabel="Yes, Remove"
        cancelLabel="Cancel"
        tone="warning"
        onCancel={() => setPendingRemoveCallout(null)}
        onConfirm={confirmRemoveCallout}
      />
    </section>
  );
}
