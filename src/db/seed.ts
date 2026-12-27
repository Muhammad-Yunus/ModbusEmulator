import { count } from 'drizzle-orm';
import { db } from './index';
import { plcProfiles, registers, serverConfigs } from './schema';
import type {
  ModbusRegisterType,
  PlcId,
  RegisterDataType,
  RegisterPermission,
  SimulationMode,
} from '../../shared/types';

interface SeedRegister {
  plcId: PlcId;
  tag: string;
  modbusType: ModbusRegisterType;
  address: number;
  name: string;
  description: string;
  unit: string;
  dataType: RegisterDataType;
  permission: RegisterPermission;
  enabled: boolean;
  pinned: boolean;
  callout: boolean;
  value: number;
  simMode: SimulationMode;
  simMin: number;
  simMax: number;
  simStep: number;
  simIntervalMs: number;
  simEnabled: boolean;
}

function buildHaiwellRegisters(): SeedRegister[] {
  const list: SeedRegister[] = [];
  // X0 - X7 Discrete Inputs (FC02)
  const xNames = [
    'Start Sensor',
    'Stop Pushbutton',
    'Safety Gate',
    'Proximity A',
    'Limit Switch 1',
    'Limit Switch 2',
    'Photoelectric Eye',
    'Thermal Overload',
  ];
  for (let i = 0; i < 8; i++) {
    list.push({
      plcId: 'haiwell-ac10-s0r',
      tag: `X${i}`,
      modbusType: 'DISCRETE_INPUT',
      address: i,
      name: xNames[i],
      description: `Digital input terminal X${i}`,
      unit: '',
      dataType: 'BOOL',
      permission: 'RW',
      enabled: true,
      pinned: i === 0,
      callout: i === 0,
      value: i === 0 ? 1 : 0,
      simMode: 'PULSE',
      simMin: 0,
      simMax: 1,
      simStep: 1,
      simIntervalMs: 3000,
      simEnabled: false,
    });
  }

  // Y0 - Y7 Output Coils (FC01 / FC05 / FC15)
  const yNames = [
    'Motor Contactor',
    'Status Lamp',
    'Conveyor Relay',
    'Coolant Valve',
    'Alarm Buzzer',
    'Clamp Solenoid',
    'Fan Drive',
    'Spare Relay',
  ];
  for (let i = 0; i < 8; i++) {
    list.push({
      plcId: 'haiwell-ac10-s0r',
      tag: `Y${i}`,
      modbusType: 'COIL',
      address: i,
      name: yNames[i],
      description: `Relay output terminal Y${i}`,
      unit: '',
      dataType: 'BOOL',
      permission: 'RW',
      enabled: true,
      pinned: i === 0,
      callout: i === 0 || i === 1,
      value: i === 0 ? 1 : 0,
      simMode: 'PULSE',
      simMin: 0,
      simMax: 1,
      simStep: 1,
      simIntervalMs: 2500,
      simEnabled: false,
    });
  }

  // Internal Memory Coils M0 - M3 (addresses 16..19)
  const mNames = ['System Active', 'Auto Mode', 'Batch Ready', 'Maintenance Flag'];
  for (let i = 0; i < 4; i++) {
    list.push({
      plcId: 'haiwell-ac10-s0r',
      tag: `M${i}`,
      modbusType: 'COIL',
      address: 16 + i,
      name: mNames[i],
      description: `Internal relay coil M${i}`,
      unit: '',
      dataType: 'BOOL',
      permission: 'RW',
      enabled: true,
      pinned: i === 0,
      callout: false,
      value: i === 0 ? 1 : 0,
      simMode: 'STATIC',
      simMin: 0,
      simMax: 1,
      simStep: 1,
      simIntervalMs: 2000,
      simEnabled: false,
    });
  }

  // Holding Registers D (FC03 / FC06 / FC16)
  list.push(
    {
      plcId: 'haiwell-ac10-s0r',
      tag: 'D0',
      modbusType: 'HOLDING_REGISTER',
      address: 0,
      name: 'Motor Speed',
      description: 'Main spindle RPM setpoint/feedback',
      unit: 'RPM',
      dataType: 'UINT16',
      permission: 'RW',
      enabled: true,
      pinned: true,
      callout: false,
      value: 1450,
      simMode: 'SINE',
      simMin: 1410,
      simMax: 1490,
      simStep: 5,
      simIntervalMs: 1200,
      simEnabled: true,
    },
    {
      plcId: 'haiwell-ac10-s0r',
      tag: 'D10',
      modbusType: 'HOLDING_REGISTER',
      address: 10,
      name: 'Bearing Temp',
      description: 'IEEE-754 float temperature (D10-D11)',
      unit: '°C',
      dataType: 'FLOAT32',
      permission: 'RW',
      enabled: true,
      pinned: true,
      callout: false,
      value: 42.8,
      simMode: 'RANDOM',
      simMin: 41.2,
      simMax: 44.6,
      simStep: 0.2,
      simIntervalMs: 1800,
      simEnabled: true,
    },
    {
      plcId: 'haiwell-ac10-s0r',
      tag: 'D100',
      modbusType: 'HOLDING_REGISTER',
      address: 100,
      name: 'Cycle Counter',
      description: 'Production cycle totalizer',
      unit: '',
      dataType: 'UINT16',
      permission: 'RW',
      enabled: true,
      pinned: true,
      callout: false,
      value: 314,
      simMode: 'INCREMENT',
      simMin: 300,
      simMax: 999,
      simStep: 1,
      simIntervalMs: 2500,
      simEnabled: true,
    },
    {
      plcId: 'haiwell-ac10-s0r',
      tag: 'D20',
      modbusType: 'HOLDING_REGISTER',
      address: 20,
      name: 'Line Voltage',
      description: 'AC supply RMS voltage',
      unit: 'V',
      dataType: 'UINT16',
      permission: 'RW',
      enabled: true,
      pinned: false,
      callout: false,
      value: 230,
      simMode: 'STATIC',
      simMin: 220,
      simMax: 240,
      simStep: 1,
      simIntervalMs: 2000,
      simEnabled: false,
    },
    {
      plcId: 'haiwell-ac10-s0r',
      tag: 'D30',
      modbusType: 'HOLDING_REGISTER',
      address: 30,
      name: 'Fault Word',
      description: 'Hexadecimal status/fault bitmask',
      unit: '',
      dataType: 'HEX',
      permission: 'RW',
      enabled: true,
      pinned: false,
      callout: false,
      value: 0,
      simMode: 'STATIC',
      simMin: 0,
      simMax: 255,
      simStep: 1,
      simIntervalMs: 2000,
      simEnabled: false,
    },
    // Input Registers (FC04)
    {
      plcId: 'haiwell-ac10-s0r',
      tag: 'IR0',
      modbusType: 'INPUT_REGISTER',
      address: 0,
      name: 'DC Bus Voltage',
      description: 'Read-only 24V supply monitor',
      unit: 'VDC',
      dataType: 'FLOAT32',
      permission: 'RO',
      enabled: true,
      pinned: false,
      callout: false,
      value: 24.1,
      simMode: 'RANDOM',
      simMin: 23.8,
      simMax: 24.4,
      simStep: 0.1,
      simIntervalMs: 2000,
      simEnabled: false,
    },
    {
      plcId: 'haiwell-ac10-s0r',
      tag: 'IR2',
      modbusType: 'INPUT_REGISTER',
      address: 2,
      name: 'CPU Load',
      description: 'PLC scan utilization percentage',
      unit: '%',
      dataType: 'UINT16',
      permission: 'RO',
      enabled: true,
      pinned: false,
      callout: false,
      value: 38,
      simMode: 'SINE',
      simMin: 25,
      simMax: 65,
      simStep: 2,
      simIntervalMs: 1500,
      simEnabled: true,
    }
  );

  return list;
}

function buildMitsubishiRegisters(): SeedRegister[] {
  const list: SeedRegister[] = [];
  // FX5U octal input labels X0-X7 (0..7), X10-X17 (8..15)
  const xOctalLabels = [
    'X0', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7',
    'X10', 'X11', 'X12', 'X13', 'X14', 'X15', 'X16', 'X17',
  ];
  const xNames = [
    'Start Sensor', 'Stop Button', 'E-Stop Ready', 'Door Interlock',
    'Part Present', 'Index Home', 'Air Pressure OK', 'Drive Ready',
    'Clamp Open', 'Clamp Closed', 'Tank High', 'Tank Low',
    'Feed Gate', 'Exit Clear', 'Thermal OK', 'Aux Input',
  ];

  xOctalLabels.forEach((tag, i) => {
    list.push({
      plcId: 'mitsubishi-fx5u-32mr',
      tag,
      modbusType: 'DISCRETE_INPUT',
      address: i,
      name: xNames[i],
      description: `FX5U digital input terminal ${tag}`,
      unit: '',
      dataType: 'BOOL',
      permission: 'RW',
      enabled: true,
      pinned: i === 0,
      callout: i === 0,
      value: i === 0 ? 1 : 0,
      simMode: 'PULSE',
      simMin: 0,
      simMax: 1,
      simStep: 1,
      simIntervalMs: 3000,
      simEnabled: false,
    });
  });

  // FX5U octal output labels Y0-Y7 (0..7), Y10-Y17 (8..15)
  const yOctalLabels = [
    'Y0', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7',
    'Y10', 'Y11', 'Y12', 'Y13', 'Y14', 'Y15', 'Y16', 'Y17',
  ];
  const yNames = [
    'Motor Contactor', 'Status Lamp', 'Conveyor Drive', 'Solenoid A',
    'Solenoid B', 'Cooling Fan', 'Tower Green', 'Tower Amber',
    'Tower Red', 'Buzzer Horn', 'Pump Relay', 'Heater SSR',
    'Valve Open', 'Valve Close', 'Brake Release', 'Spare Relay',
  ];

  yOctalLabels.forEach((tag, i) => {
    list.push({
      plcId: 'mitsubishi-fx5u-32mr',
      tag,
      modbusType: 'COIL',
      address: i,
      name: yNames[i],
      description: `FX5U relay output terminal ${tag}`,
      unit: '',
      dataType: 'BOOL',
      permission: 'RW',
      enabled: true,
      pinned: i === 0,
      callout: i === 0 || i === 1,
      value: i === 0 ? 1 : 0,
      simMode: 'PULSE',
      simMin: 0,
      simMax: 1,
      simStep: 1,
      simIntervalMs: 2500,
      simEnabled: false,
    });
  });

  // M0 - M3 internal coils at Modbus offset 16..19
  const mNames = ['System Active', 'Auto Cycle', 'Recipe Loaded', 'Remote Lock'];
  for (let i = 0; i < 4; i++) {
    list.push({
      plcId: 'mitsubishi-fx5u-32mr',
      tag: `M${i}`,
      modbusType: 'COIL',
      address: 16 + i,
      name: mNames[i],
      description: `FX5U internal relay M${i}`,
      unit: '',
      dataType: 'BOOL',
      permission: 'RW',
      enabled: true,
      pinned: i === 0,
      callout: false,
      value: i === 0 ? 1 : 0,
      simMode: 'STATIC',
      simMin: 0,
      simMax: 1,
      simStep: 1,
      simIntervalMs: 2000,
      simEnabled: false,
    });
  }

  // Holding Registers D (FC03 / FC06 / FC16)
  list.push(
    {
      plcId: 'mitsubishi-fx5u-32mr',
      tag: 'D0',
      modbusType: 'HOLDING_REGISTER',
      address: 0,
      name: 'Motor Speed',
      description: 'Inverter target/actual RPM',
      unit: 'RPM',
      dataType: 'UINT16',
      permission: 'RW',
      enabled: true,
      pinned: true,
      callout: false,
      value: 1450,
      simMode: 'SINE',
      simMin: 1400,
      simMax: 1500,
      simStep: 5,
      simIntervalMs: 1200,
      simEnabled: true,
    },
    {
      plcId: 'mitsubishi-fx5u-32mr',
      tag: 'D10',
      modbusType: 'HOLDING_REGISTER',
      address: 10,
      name: 'Heater Temp',
      description: 'IEEE-754 float zone temp (D10-D11)',
      unit: '°C',
      dataType: 'FLOAT32',
      permission: 'RW',
      enabled: true,
      pinned: true,
      callout: false,
      value: 42.8,
      simMode: 'RANDOM',
      simMin: 41.4,
      simMax: 44.5,
      simStep: 0.2,
      simIntervalMs: 1800,
      simEnabled: true,
    },
    {
      plcId: 'mitsubishi-fx5u-32mr',
      tag: 'D100',
      modbusType: 'HOLDING_REGISTER',
      address: 100,
      name: 'Part Counter',
      description: 'Accumulated good parts count',
      unit: '',
      dataType: 'UINT16',
      permission: 'RW',
      enabled: true,
      pinned: true,
      callout: false,
      value: 314,
      simMode: 'INCREMENT',
      simMin: 300,
      simMax: 999,
      simStep: 1,
      simIntervalMs: 2500,
      simEnabled: true,
    },
    {
      plcId: 'mitsubishi-fx5u-32mr',
      tag: 'D20',
      modbusType: 'HOLDING_REGISTER',
      address: 20,
      name: 'Torque Offset',
      description: 'Signed torque trim value',
      unit: 'Nm',
      dataType: 'INT16',
      permission: 'RW',
      enabled: true,
      pinned: false,
      callout: false,
      value: -12,
      simMode: 'STATIC',
      simMin: -50,
      simMax: 50,
      simStep: 1,
      simIntervalMs: 2000,
      simEnabled: false,
    },
    {
      plcId: 'mitsubishi-fx5u-32mr',
      tag: 'D30',
      modbusType: 'HOLDING_REGISTER',
      address: 30,
      name: 'Alarm Word',
      description: 'Hexadecimal alarm bitmask',
      unit: '',
      dataType: 'HEX',
      permission: 'RW',
      enabled: true,
      pinned: false,
      callout: false,
      value: 0x00a4,
      simMode: 'STATIC',
      simMin: 0,
      simMax: 65535,
      simStep: 1,
      simIntervalMs: 2000,
      simEnabled: false,
    },
    // Input Registers (FC04)
    {
      plcId: 'mitsubishi-fx5u-32mr',
      tag: 'IR0',
      modbusType: 'INPUT_REGISTER',
      address: 0,
      name: 'Line Pressure',
      description: 'Analog transducer 4-20mA input',
      unit: 'bar',
      dataType: 'FLOAT32',
      permission: 'RO',
      enabled: true,
      pinned: false,
      callout: false,
      value: 6.4,
      simMode: 'RANDOM',
      simMin: 6.1,
      simMax: 6.8,
      simStep: 0.1,
      simIntervalMs: 2000,
      simEnabled: false,
    },
    {
      plcId: 'mitsubishi-fx5u-32mr',
      tag: 'IR2',
      modbusType: 'INPUT_REGISTER',
      address: 2,
      name: 'Scan Load',
      description: 'FX5U CPU utilization',
      unit: '%',
      dataType: 'UINT16',
      permission: 'RO',
      enabled: true,
      pinned: false,
      callout: false,
      value: 41,
      simMode: 'SINE',
      simMin: 28,
      simMax: 62,
      simStep: 2,
      simIntervalMs: 1500,
      simEnabled: true,
    }
  );

  return list;
}

export function seedDatabaseIfEmpty() {
  const now = Date.now();
  const profileCount = db.select({ value: count() }).from(plcProfiles).get()?.value ?? 0;

  if (profileCount === 0) {
    db.insert(plcProfiles)
      .values([
        {
          id: 'haiwell-ac10-s0r',
          name: 'Haiwell AC10-S0R',
          shortName: 'Haiwell AC10-S0R',
          manufacturer: 'Haiwell',
          description: 'Compact vertical Ethernet PLC with 8DI / 8DO relay outputs',
          orientation: 'vertical',
          imageUrl: '/assets/aistudio/Gemini_Generated_Image_b1750e6b29beab93_9f8c3435.png',
          isActive: false,
        },
        {
          id: 'mitsubishi-fx5u-32mr',
          name: 'Mitsubishi FX5U-32MR/ES',
          shortName: 'FX5U-32MR/ES',
          manufacturer: 'Mitsubishi Electric',
          description: 'MELSEC iQ-F horizontal PLC with 16DI / 16DO relay outputs',
          orientation: 'horizontal',
          imageUrl: '/assets/aistudio/Gemini_Generated_Image_b1750e6b29beab93__1__260ffa09.png',
          isActive: true,
        },
      ])
      .run();
  }

  const configCount = db.select({ value: count() }).from(serverConfigs).get()?.value ?? 0;
  if (configCount === 0) {
    db.insert(serverConfigs)
      .values({
        id: 1,
        bindIp: '0.0.0.0',
        port: 5020,
        unitId: 1,
        activePlcId: 'mitsubishi-fx5u-32mr',
        autoStart: true,
        updatedAt: now,
      })
      .run();
  }

  const regCount = db.select({ value: count() }).from(registers).get()?.value ?? 0;
  if (regCount === 0) {
    const allSeeds = [...buildHaiwellRegisters(), ...buildMitsubishiRegisters()].map((r) => ({
      ...r,
      updatedAt: now,
    }));
    db.insert(registers).values(allSeeds).run();
  }
}
