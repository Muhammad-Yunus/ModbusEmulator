import type { PlcId, RegisterItem } from '../shared/types';

export type SimulatorUpdateHandler = (
  plcId: PlcId,
  updates: Array<{ id: number; value: number; updatedAt: number }>
) => void;

export class RegisterSimulator {
  private timer: NodeJS.Timeout | null = null;
  private registers = new Map<number, RegisterItem>();
  private lastTickAt = new Map<number, number>();
  private activePlcId: PlcId = 'mitsubishi-fx5u-32mr';
  private phase = 0;
  private onUpdate: SimulatorUpdateHandler;

  constructor(onUpdate: SimulatorUpdateHandler) {
    this.onUpdate = onUpdate;
  }

  public start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 250);
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public setRegisters(plcId: PlcId, regs: RegisterItem[]) {
    this.activePlcId = plcId;
    this.registers.clear();
    this.lastTickAt.clear();
    for (const r of regs) {
      this.registers.set(r.id, { ...r });
    }
  }

  public upsertRegister(reg: RegisterItem) {
    if (reg.plcId !== this.activePlcId) return;
    this.registers.set(reg.id, { ...reg });
  }

  public updateValue(id: number, value: number, updatedAt: number) {
    const r = this.registers.get(id);
    if (r) {
      r.value = value;
      r.updatedAt = updatedAt;
    }
  }

  public deleteRegister(id: number) {
    this.registers.delete(id);
    this.lastTickAt.delete(id);
  }

  private tick() {
    const now = Date.now();
    this.phase += 0.18;
    const updates: Array<{ id: number; value: number; updatedAt: number }> = [];

    for (const reg of this.registers.values()) {
      if (!reg.enabled || !reg.simEnabled || reg.simMode === 'STATIC') continue;
      const interval = Math.max(250, reg.simIntervalMs || 1000);
      const last = this.lastTickAt.get(reg.id) ?? 0;
      if (now - last < interval) continue;
      this.lastTickAt.set(reg.id, now);

      const min = Number.isFinite(reg.simMin) ? reg.simMin : 0;
      const max = Number.isFinite(reg.simMax) ? reg.simMax : 100;
      const step = Number.isFinite(reg.simStep) && reg.simStep > 0 ? reg.simStep : 1;
      const span = Math.max(0.0001, max - min);
      const isFloat = reg.dataType === 'FLOAT32';
      let nextVal = reg.value;

      switch (reg.simMode) {
        case 'SINE': {
          const mid = min + span / 2;
          const amp = span / 2;
          const raw = mid + Math.sin(this.phase + reg.address * 0.6) * amp;
          nextVal = isFloat ? Number(raw.toFixed(1)) : Math.round(raw);
          break;
        }
        case 'RANDOM': {
          const raw = min + Math.random() * span;
          nextVal = isFloat ? Number(raw.toFixed(1)) : Math.round(raw);
          break;
        }
        case 'INCREMENT': {
          const candidate = reg.value + step;
          nextVal = candidate > max ? min : candidate;
          if (isFloat) {
            nextVal = Number(nextVal.toFixed(2));
          } else {
            nextVal = Math.round(nextVal);
          }
          break;
        }
        case 'PULSE': {
          nextVal = reg.value ? 0 : 1;
          break;
        }
      }

      if (reg.dataType === 'BOOL') {
        nextVal = nextVal ? 1 : 0;
      }

      if (nextVal !== reg.value) {
        reg.value = nextVal;
        reg.updatedAt = now;
        updates.push({ id: reg.id, value: nextVal, updatedAt: now });
      }
    }

    if (updates.length > 0) {
      this.onUpdate(this.activePlcId, updates);
    }
  }
}
