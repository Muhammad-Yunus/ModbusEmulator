import net from 'net';
import type {
  ConnectedClientInfo,
  ModbusRegisterType,
  ModbusServerStatus,
  PlcId,
  RegisterItem,
  TransactionLogItem,
} from '../shared/types';

export interface ModbusCallbacks {
  onStatusChange: (status: ModbusServerStatus) => void;
  onRegisterWrite: (updates: Array<{ id: number; value: number; updatedAt: number }>) => void;
  onTransaction: (entry: Omit<TransactionLogItem, 'id'>) => void;
}

const FC_NAMES: Record<number, string> = {
  1: 'FC01 Read Coils',
  2: 'FC02 Read Discrete Inputs',
  3: 'FC03 Read Holding Registers',
  4: 'FC04 Read Input Registers',
  5: 'FC05 Write Single Coil',
  6: 'FC06 Write Single Register',
  15: 'FC15 Write Multiple Coils',
  16: 'FC16 Write Multiple Registers',
};

const MAX_MBAP_FRAME_BYTES = 260;
const MAX_CLIENTS = 50;

function toHex(buf: Buffer): string {
  return buf.toString('hex').toUpperCase().match(/.{1,2}/g)?.join(' ') ?? '';
}

function cleanRemoteIp(ip?: string): string {
  if (!ip) return 'unknown';
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  if (ip === '::1') return '127.0.0.1';
  return ip;
}

function floatToWords(value: number): [number, number] {
  const buf = Buffer.alloc(4);
  buf.writeFloatBE(Number.isFinite(value) ? value : 0, 0);
  return [buf.readUInt16BE(0), buf.readUInt16BE(2)];
}

function wordsToFloat(high: number, low: number): number {
  const buf = Buffer.alloc(4);
  buf.writeUInt16BE(high & 0xffff, 0);
  buf.writeUInt16BE(low & 0xffff, 2);
  const val = buf.readFloatBE(0);
  return Number.isFinite(val) ? Number(val.toFixed(3)) : 0;
}

function encodeRegisterWord(reg: RegisterItem, wordIndex = 0): number {
  if (reg.dataType === 'FLOAT32') {
    const [hi, lo] = floatToWords(reg.value);
    return wordIndex === 1 ? lo : hi;
  }
  if (reg.dataType === 'INT16') {
    const clamped = Math.max(-32768, Math.min(32767, Math.round(reg.value)));
    return clamped & 0xffff;
  }
  if (reg.dataType === 'BOOL') {
    return reg.value ? 1 : 0;
  }
  // UINT16 / HEX
  return Math.max(0, Math.min(65535, Math.round(reg.value))) & 0xffff;
}

export class ModbusTcpServer {
  private server: net.Server | null = null;
  private sockets = new Map<string, { socket: net.Socket; info: ConnectedClientInfo }>();
  private registersById = new Map<number, RegisterItem>();
  private activePlcId: PlcId = 'mitsubishi-fx5u-32mr';
  private bindIp = '0.0.0.0';
  private port = 5020;
  private unitId = 1;
  private running = false;
  private error: string | null = null;
  private startedAt: number | null = null;
  private rxPackets = 0;
  private txPackets = 0;
  private latencyMs = 0;
  private callbacks: ModbusCallbacks;
  private nextClientSeq = 1;

  constructor(callbacks: ModbusCallbacks) {
    this.callbacks = callbacks;
  }

  public setRegisters(plcId: PlcId, regs: RegisterItem[]) {
    this.activePlcId = plcId;
    this.registersById.clear();
    for (const r of regs) {
      this.registersById.set(r.id, { ...r });
    }
  }

  public upsertRegister(reg: RegisterItem) {
    if (reg.plcId !== this.activePlcId) return;
    this.registersById.set(reg.id, { ...reg });
  }

  public updateRegisterValue(id: number, value: number, updatedAt: number) {
    const existing = this.registersById.get(id);
    if (existing) {
      existing.value = value;
      existing.updatedAt = updatedAt;
    }
  }

  public deleteRegister(id: number) {
    this.registersById.delete(id);
  }

  public setUnitId(unitId: number) {
    this.unitId = unitId;
    this.emitStatus();
  }

  public getStatus(): ModbusServerStatus {
    return {
      running: this.running,
      bindIp: this.bindIp,
      port: this.port,
      unitId: this.unitId,
      error: this.error,
      startedAt: this.startedAt,
      rxPackets: this.rxPackets,
      txPackets: this.txPackets,
      latencyMs: Number(this.latencyMs.toFixed(1)),
      clients: Array.from(this.sockets.values()).map((entry) => ({ ...entry.info })),
    };
  }

  public async start(bindIp: string, port: number, unitId: number): Promise<ModbusServerStatus> {
    await this.stop();
    this.bindIp = bindIp;
    this.port = port;
    this.unitId = unitId;
    this.error = null;

    return new Promise((resolve) => {
      const srv = net.createServer((socket) => this.handleConnection(socket));
      this.server = srv;

      srv.once('error', (err: NodeJS.ErrnoException) => {
        this.running = false;
        this.startedAt = null;
        if (err.code === 'EACCES') {
          this.error = `Port ${port} requires elevated privileges. Try 1502 or 5020.`;
        } else if (err.code === 'EADDRINUSE') {
          this.error = `Port ${port} is already in use on ${bindIp}.`;
        } else {
          this.error = err.message || `Failed to bind ${bindIp}:${port}`;
        }
        try {
          srv.close();
        } catch {
          // ignore
        }
        this.server = null;
        this.emitStatus();
        resolve(this.getStatus());
      });

      srv.listen({ host: bindIp, port, exclusive: true }, () => {
        this.running = true;
        this.startedAt = Date.now();
        this.error = null;
        this.emitStatus();
        resolve(this.getStatus());
      });
    });
  }

  public async stop(): Promise<ModbusServerStatus> {
    for (const entry of this.sockets.values()) {
      try {
        entry.socket.destroy();
      } catch {
        // ignore
      }
    }
    this.sockets.clear();

    if (!this.server) {
      this.running = false;
      this.startedAt = null;
      this.emitStatus();
      return this.getStatus();
    }

    const srv = this.server;
    this.server = null;
    await new Promise<void>((resolve) => {
      srv.close(() => resolve());
    });
    this.running = false;
    this.startedAt = null;
    this.emitStatus();
    return this.getStatus();
  }

  private emitStatus() {
    this.callbacks.onStatusChange(this.getStatus());
  }

  private handleConnection(socket: net.Socket) {
    if (this.sockets.size >= MAX_CLIENTS) {
      socket.destroy();
      return;
    }

    const clientId = `c-${this.nextClientSeq++}`;
    const info: ConnectedClientInfo = {
      id: clientId,
      ip: cleanRemoteIp(socket.remoteAddress),
      port: socket.remotePort ?? 0,
      connectedAt: Date.now(),
      lastActivity: Date.now(),
      packetsRx: 0,
      packetsTx: 0,
      lastLatencyMs: 0,
    };

    this.sockets.set(clientId, { socket, info });
    this.emitStatus();

    let rxBuffer = Buffer.alloc(0);

    socket.on('data', (chunk: Buffer) => {
      rxBuffer = Buffer.concat([rxBuffer, chunk]);

      while (rxBuffer.length >= 6) {
        const protocolId = rxBuffer.readUInt16BE(2);
        const pduLenWithUnit = rxBuffer.readUInt16BE(4);

        if (protocolId !== 0 || pduLenWithUnit < 2 || pduLenWithUnit > MAX_MBAP_FRAME_BYTES - 6) {
          // Malformed MBAP frame: drop buffer cleanly to avoid unbounded growth
          rxBuffer = Buffer.alloc(0);
          return;
        }

        const totalFrameLen = 6 + pduLenWithUnit;
        if (rxBuffer.length < totalFrameLen) {
          // Wait for remaining fragmented TCP bytes
          break;
        }

        const frame = rxBuffer.subarray(0, totalFrameLen);
        rxBuffer = rxBuffer.subarray(totalFrameLen);
        this.processFrame(socket, info, frame);
      }
    });

    socket.on('close', () => {
      this.sockets.delete(clientId);
      this.emitStatus();
    });

    socket.on('error', () => {
      this.sockets.delete(clientId);
      this.emitStatus();
    });
  }

  private findRegisterByAddress(type: ModbusRegisterType, addr: number): { reg: RegisterItem; wordOffset: number } | null {
    for (const reg of this.registersById.values()) {
      if (!reg.enabled || reg.modbusType !== type) continue;
      if (reg.address === addr) return { reg, wordOffset: 0 };
      if ((type === 'HOLDING_REGISTER' || type === 'INPUT_REGISTER') && reg.dataType === 'FLOAT32' && reg.address + 1 === addr) {
        return { reg, wordOffset: 1 };
      }
    }
    return null;
  }

  private buildException(txId: number, unitId: number, fc: number, code: number): Buffer {
    const resp = Buffer.alloc(9);
    resp.writeUInt16BE(txId, 0);
    resp.writeUInt16BE(0, 2);
    resp.writeUInt16BE(3, 4);
    resp.writeUInt8(unitId, 6);
    resp.writeUInt8(fc | 0x80, 7);
    resp.writeUInt8(code, 8);
    return resp;
  }

  private buildMbap(txId: number, unitId: number, pdu: Buffer): Buffer {
    const header = Buffer.alloc(7);
    header.writeUInt16BE(txId, 0);
    header.writeUInt16BE(0, 2);
    header.writeUInt16BE(pdu.length + 1, 4);
    header.writeUInt8(unitId, 6);
    return Buffer.concat([header, pdu]);
  }

  private processFrame(socket: net.Socket, client: ConnectedClientInfo, frame: Buffer) {
    const startNs = process.hrtime.bigint();
    const txId = frame.readUInt16BE(0);
    const unitId = frame.readUInt8(6);
    const fc = frame.readUInt8(7);
    const data = frame.subarray(8);

    this.rxPackets++;
    client.packetsRx++;
    client.lastActivity = Date.now();

    // Accept configured Unit ID, broadcast 0, or TCP bridge default 255
    if (unitId !== this.unitId && unitId !== 0 && unitId !== 255) {
      const ex = this.buildException(txId, unitId, fc, 0x0b);
      socket.write(ex);
      this.txPackets++;
      client.packetsTx++;
      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      this.callbacks.onTransaction({
        timestamp: Date.now(),
        clientIp: client.ip,
        clientPort: client.port,
        unitId,
        fc,
        fcName: FC_NAMES[fc] ?? `FC${String(fc).padStart(2, '0')}`,
        direction: fc === 5 || fc === 6 || fc === 15 || fc === 16 ? 'W' : 'R',
        address: data.length >= 2 ? data.readUInt16BE(0) : 0,
        quantity: 0,
        tag: '',
        valueSummary: `Unit ID mismatch (expected ${this.unitId})`,
        rawHex: toHex(frame),
        latencyMs: Number(elapsedMs.toFixed(2)),
        status: 'ERR',
      });
      this.emitStatus();
      return;
    }

    let response: Buffer;
    let direction: 'R' | 'W' = 'R';
    let address = 0;
    let quantity = 1;
    let tagSummary = '';
    let valueSummary = '';
    let status: 'OK' | 'ERR' = 'OK';
    const writeUpdates: Array<{ id: number; value: number; updatedAt: number }> = [];
    const now = Date.now();

    try {
      switch (fc) {
        case 1: // Read Coils
        case 2: { // Read Discrete Inputs
          if (data.length < 4) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = 'Malformed request';
            break;
          }
          address = data.readUInt16BE(0);
          quantity = data.readUInt16BE(2);
          if (quantity < 1 || quantity > 2000) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = `Invalid quantity ${quantity}`;
            break;
          }
          const regType: ModbusRegisterType = fc === 1 ? 'COIL' : 'DISCRETE_INPUT';
          const byteCount = Math.ceil(quantity / 8);
          const payload = Buffer.alloc(byteCount, 0);
          const bits: string[] = [];
          const tags: string[] = [];

          for (let i = 0; i < quantity; i++) {
            const hit = this.findRegisterByAddress(regType, address + i);
            const bit = hit && hit.reg.value ? 1 : 0;
            if (bit) {
              payload[Math.floor(i / 8)] |= 1 << (i % 8);
            }
            if (i < 8) bits.push(String(bit));
            if (hit && i < 4) tags.push(hit.reg.tag);
          }

          const pdu = Buffer.alloc(2 + byteCount);
          pdu.writeUInt8(fc, 0);
          pdu.writeUInt8(byteCount, 1);
          payload.copy(pdu, 2);
          response = this.buildMbap(txId, unitId, pdu);
          tagSummary = tags.join(',') || `${regType === 'COIL' ? 'Y' : 'X'}${address}`;
          valueSummary = `[${bits.join('')}${quantity > 8 ? '…' : ''}]`;
          break;
        }

        case 3: // Read Holding Registers
        case 4: { // Read Input Registers
          if (data.length < 4) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = 'Malformed request';
            break;
          }
          address = data.readUInt16BE(0);
          quantity = data.readUInt16BE(2);
          if (quantity < 1 || quantity > 125) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = `Invalid quantity ${quantity}`;
            break;
          }
          const regType: ModbusRegisterType = fc === 3 ? 'HOLDING_REGISTER' : 'INPUT_REGISTER';
          const byteCount = quantity * 2;
          const pdu = Buffer.alloc(2 + byteCount);
          pdu.writeUInt8(fc, 0);
          pdu.writeUInt8(byteCount, 1);
          const vals: string[] = [];
          const tags: string[] = [];

          for (let i = 0; i < quantity; i++) {
            const hit = this.findRegisterByAddress(regType, address + i);
            const word = hit ? encodeRegisterWord(hit.reg, hit.wordOffset) : 0;
            pdu.writeUInt16BE(word, 2 + i * 2);
            if (i < 4) vals.push(String(word));
            if (hit && hit.wordOffset === 0 && i < 4) tags.push(hit.reg.tag);
          }

          response = this.buildMbap(txId, unitId, pdu);
          tagSummary = tags.join(',') || `${regType === 'HOLDING_REGISTER' ? 'D' : 'IR'}${address}`;
          valueSummary = `[${vals.join(', ')}${quantity > 4 ? ', …' : ''}]`;
          break;
        }

        case 5: { // Write Single Coil
          direction = 'W';
          if (data.length < 4) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = 'Malformed request';
            break;
          }
          address = data.readUInt16BE(0);
          const rawVal = data.readUInt16BE(2);
          if (rawVal !== 0xff00 && rawVal !== 0x0000) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = `Illegal coil value 0x${rawVal.toString(16)}`;
            break;
          }
          const boolVal = rawVal === 0xff00 ? 1 : 0;
          const hit = this.findRegisterByAddress('COIL', address);
          if (hit && hit.reg.permission === 'RO') {
            response = this.buildException(txId, unitId, fc, 0x02);
            status = 'ERR';
            valueSummary = `${hit.reg.tag} is read-only`;
            break;
          }
          if (hit) {
            hit.reg.value = boolVal;
            hit.reg.updatedAt = now;
            writeUpdates.push({ id: hit.reg.id, value: boolVal, updatedAt: now });
            tagSummary = hit.reg.tag;
          } else {
            tagSummary = `Coil ${address}`;
          }
          const pdu = Buffer.alloc(5);
          pdu.writeUInt8(fc, 0);
          pdu.writeUInt16BE(address, 1);
          pdu.writeUInt16BE(rawVal, 3);
          response = this.buildMbap(txId, unitId, pdu);
          valueSummary = boolVal ? 'ON (1)' : 'OFF (0)';
          break;
        }

        case 6: { // Write Single Register
          direction = 'W';
          if (data.length < 4) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = 'Malformed request';
            break;
          }
          address = data.readUInt16BE(0);
          const rawWord = data.readUInt16BE(2);
          const hit = this.findRegisterByAddress('HOLDING_REGISTER', address);
          if (hit && hit.reg.permission === 'RO') {
            response = this.buildException(txId, unitId, fc, 0x02);
            status = 'ERR';
            valueSummary = `${hit.reg.tag} is read-only`;
            break;
          }
          if (hit) {
            let newVal = rawWord;
            if (hit.reg.dataType === 'INT16') {
              newVal = rawWord >= 0x8000 ? rawWord - 0x10000 : rawWord;
            } else if (hit.reg.dataType === 'BOOL') {
              newVal = rawWord ? 1 : 0;
            } else if (hit.reg.dataType === 'FLOAT32') {
              const [hi, lo] = floatToWords(hit.reg.value);
              newVal = hit.wordOffset === 0 ? wordsToFloat(rawWord, lo) : wordsToFloat(hi, rawWord);
            }
            hit.reg.value = newVal;
            hit.reg.updatedAt = now;
            writeUpdates.push({ id: hit.reg.id, value: newVal, updatedAt: now });
            tagSummary = hit.reg.tag;
            valueSummary = `${newVal}${hit.reg.unit ? ' ' + hit.reg.unit : ''}`;
          } else {
            tagSummary = `D${address}`;
            valueSummary = `${rawWord}`;
          }
          const pdu = Buffer.alloc(5);
          pdu.writeUInt8(fc, 0);
          pdu.writeUInt16BE(address, 1);
          pdu.writeUInt16BE(rawWord, 3);
          response = this.buildMbap(txId, unitId, pdu);
          break;
        }

        case 15: { // Write Multiple Coils
          direction = 'W';
          if (data.length < 5) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = 'Malformed request';
            break;
          }
          address = data.readUInt16BE(0);
          quantity = data.readUInt16BE(2);
          const byteCount = data.readUInt8(4);
          if (quantity < 1 || quantity > 1968 || byteCount !== Math.ceil(quantity / 8) || data.length < 5 + byteCount) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = 'Invalid byte count/quantity';
            break;
          }
          const coilBytes = data.subarray(5, 5 + byteCount);
          const tags: string[] = [];
          const bits: string[] = [];
          for (let i = 0; i < quantity; i++) {
            const bit = (coilBytes[Math.floor(i / 8)] >> (i % 8)) & 1;
            if (i < 8) bits.push(String(bit));
            const hit = this.findRegisterByAddress('COIL', address + i);
            if (hit && hit.reg.permission !== 'RO') {
              hit.reg.value = bit;
              hit.reg.updatedAt = now;
              writeUpdates.push({ id: hit.reg.id, value: bit, updatedAt: now });
              if (i < 4) tags.push(hit.reg.tag);
            }
          }
          const pdu = Buffer.alloc(5);
          pdu.writeUInt8(fc, 0);
          pdu.writeUInt16BE(address, 1);
          pdu.writeUInt16BE(quantity, 3);
          response = this.buildMbap(txId, unitId, pdu);
          tagSummary = tags.join(',') || `Y${address}`;
          valueSummary = `Write ${quantity} [${bits.join('')}${quantity > 8 ? '…' : ''}]`;
          break;
        }

        case 16: { // Write Multiple Registers
          direction = 'W';
          if (data.length < 5) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = 'Malformed request';
            break;
          }
          address = data.readUInt16BE(0);
          quantity = data.readUInt16BE(2);
          const byteCount = data.readUInt8(4);
          if (quantity < 1 || quantity > 123 || byteCount !== quantity * 2 || data.length < 5 + byteCount) {
            response = this.buildException(txId, unitId, fc, 0x03);
            status = 'ERR';
            valueSummary = 'Invalid byte count/quantity';
            break;
          }
          const wordMap = new Map<number, number>();
          const vals: string[] = [];
          for (let i = 0; i < quantity; i++) {
            const w = data.readUInt16BE(5 + i * 2);
            wordMap.set(address + i, w);
            if (i < 4) vals.push(String(w));
          }
          const touched = new Set<number>();
          const tags: string[] = [];

          for (let i = 0; i < quantity; i++) {
            const curAddr = address + i;
            const hit = this.findRegisterByAddress('HOLDING_REGISTER', curAddr);
            if (!hit || hit.reg.permission === 'RO' || touched.has(hit.reg.id)) continue;
            touched.add(hit.reg.id);

            let newVal: number;
            if (hit.reg.dataType === 'FLOAT32') {
              const [origHi, origLo] = floatToWords(hit.reg.value);
              const hi = wordMap.has(hit.reg.address) ? wordMap.get(hit.reg.address)! : origHi;
              const lo = wordMap.has(hit.reg.address + 1) ? wordMap.get(hit.reg.address + 1)! : origLo;
              newVal = wordsToFloat(hi, lo);
            } else {
              const w = wordMap.get(hit.reg.address) ?? 0;
              if (hit.reg.dataType === 'INT16') {
                newVal = w >= 0x8000 ? w - 0x10000 : w;
              } else if (hit.reg.dataType === 'BOOL') {
                newVal = w ? 1 : 0;
              } else {
                newVal = w;
              }
            }
            hit.reg.value = newVal;
            hit.reg.updatedAt = now;
            writeUpdates.push({ id: hit.reg.id, value: newVal, updatedAt: now });
            if (tags.length < 4) tags.push(hit.reg.tag);
          }

          const pdu = Buffer.alloc(5);
          pdu.writeUInt8(fc, 0);
          pdu.writeUInt16BE(address, 1);
          pdu.writeUInt16BE(quantity, 3);
          response = this.buildMbap(txId, unitId, pdu);
          tagSummary = tags.join(',') || `D${address}`;
          valueSummary = `Write ${quantity} [${vals.join(', ')}${quantity > 4 ? ', …' : ''}]`;
          break;
        }

        default: {
          response = this.buildException(txId, unitId, fc, 0x01);
          status = 'ERR';
          valueSummary = `Unsupported function code ${fc}`;
          break;
        }
      }
    } catch (err) {
      response = this.buildException(txId, unitId, fc, 0x04);
      status = 'ERR';
      valueSummary = err instanceof Error ? err.message : 'Internal server failure';
    }

    socket.write(response);
    this.txPackets++;
    client.packetsTx++;
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    client.lastLatencyMs = Number(elapsedMs.toFixed(2));
    this.latencyMs = Math.max(0.2, Number(elapsedMs.toFixed(1)));

    if (writeUpdates.length > 0) {
      this.callbacks.onRegisterWrite(writeUpdates);
    }

    this.callbacks.onTransaction({
      timestamp: now,
      clientIp: client.ip,
      clientPort: client.port,
      unitId,
      fc,
      fcName: FC_NAMES[fc] ?? `FC${String(fc).padStart(2, '0')}`,
      direction,
      address,
      quantity,
      tag: tagSummary,
      valueSummary,
      rawHex: `RX: ${toHex(frame)} | TX: ${toHex(response)}`,
      latencyMs: Number(elapsedMs.toFixed(2)),
      status,
    });

    this.emitStatus();
  }
}

export interface ProbeOptions {
  host: string;
  port: number;
  unitId: number;
  fc: 1 | 2 | 3 | 4 | 5 | 6;
  address: number;
  quantityOrValue: number;
}

export async function sendModbusTcpProbe(opts: ProbeOptions): Promise<{
  ok: boolean;
  requestHex: string;
  responseHex: string;
  latencyMs: number;
  summary: string;
}> {
  const connectHost = opts.host === '0.0.0.0' || !opts.host ? '127.0.0.1' : opts.host;
  const txId = Math.floor(Math.random() * 0xffff);
  const frame = Buffer.alloc(12);
  frame.writeUInt16BE(txId, 0);
  frame.writeUInt16BE(0, 2);
  frame.writeUInt16BE(6, 4);
  frame.writeUInt8(opts.unitId, 6);
  frame.writeUInt8(opts.fc, 7);
  frame.writeUInt16BE(opts.address, 8);
  const secondWord =
    opts.fc === 5 ? (opts.quantityOrValue ? 0xff00 : 0x0000) : opts.quantityOrValue;
  frame.writeUInt16BE(secondWord & 0xffff, 10);

  const started = process.hrtime.bigint();

  return new Promise((resolve) => {
    const sock = new net.Socket();
    let settled = false;
    let rx = Buffer.alloc(0);

    const finish = (ok: boolean, responseHex: string, summary: string) => {
      if (settled) return;
      settled = true;
      const latencyMs = Number(process.hrtime.bigint() - started) / 1e6;
      try {
        sock.destroy();
      } catch {
        // ignore
      }
      resolve({
        ok,
        requestHex: toHex(frame),
        responseHex,
        latencyMs: Number(latencyMs.toFixed(2)),
        summary,
      });
    };

    sock.setTimeout(2500);
    sock.on('timeout', () => finish(false, '', 'Connection timed out'));
    sock.on('error', (err) => finish(false, '', err.message));
    sock.on('data', (chunk) => {
      rx = Buffer.concat([rx, chunk]);
      if (rx.length >= 6) {
        const expected = 6 + rx.readUInt16BE(4);
        if (rx.length >= expected) {
          const respFc = rx.readUInt8(7);
          if (respFc & 0x80) {
            finish(false, toHex(rx), `Modbus Exception 0x${rx.readUInt8(8).toString(16).padStart(2, '0')}`);
          } else {
            finish(true, toHex(rx), `Received valid ${FC_NAMES[respFc] ?? 'FC' + respFc} response`);
          }
        }
      }
    });

    sock.connect(opts.port, connectHost, () => {
      sock.write(frame);
    });
  });
}
