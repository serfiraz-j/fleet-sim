import { randomInt } from 'node:crypto';
import { validateProfile } from './profiles';

export function cliValue(args: string[], flag: string): string | undefined {
  const position = args.indexOf(flag);
  if (position === -1) return undefined;
  const value = args[position + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`${flag} için bir değer gerekli`);
  }
  return value;
}

export function positiveInteger(value: string, name: string): number {
  if (!/^\d+$/.test(value)) throw new Error(`${name} pozitif bir tam sayı olmalı`);
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 1) {
    throw new Error(`${name} pozitif bir tam sayı olmalı`);
  }
  return result;
}

export function probability(value: string, name: string): number {
  const result = Number(value);
  if (value.trim() === '' || !Number.isFinite(result) || result < 0 || result > 1) {
    throw new Error(`${name} 0 ile 1 arasında olmalı`);
  }
  return result;
}

export function deviceCount(args: string[], env: NodeJS.ProcessEnv): number {
  const count = positiveInteger(cliValue(args, '--devices') ?? env.DEVICES ?? '1', '--devices');
  if (count > 10000) throw new Error('En fazla 10000 cihaz oluşturulabilir');
  return count;
}

export function simulationSeed(args: string[], env: NodeJS.ProcessEnv): number {
  const raw = cliValue(args, '--seed') ?? env.SEED;
  if (raw === undefined) return randomInt(0, 0x100000000);
  if (!/^\d+$/.test(raw)) throw new Error('--seed 0 ile 4294967295 arasında tam sayı olmalı');
  const seed = Number(raw);
  if (!Number.isSafeInteger(seed) || seed > 0xffffffff) {
    throw new Error('--seed 0 ile 4294967295 arasında tam sayı olmalı');
  }
  return seed;
}

export interface SimulatorConfig {
  devices: number;
  seed: number;
  profile: string;
  brokerUrl: string;
  intervalMs: number;
  reconnectMs: number;
  dropProbability: number;
  alarmProbability: number;
  batteryDrainPerTick: number;
}

export function simulatorConfig(args: string[], env: NodeJS.ProcessEnv): SimulatorConfig {
  const brokerUrl = env.BROKER_URL;
  if (!brokerUrl) throw new Error('BROKER_URL .env dosyasında tanımlı değil');

  const intervalMs = positiveInteger(cliValue(args, '--interval') ?? env.INTERVAL_MS ?? '1000', '--interval');
  const reconnectMs = positiveInteger(env.RECONNECT_MS ?? '3000', 'RECONNECT_MS');
  const batteryDrainPerTick = Number(env.BATTERY_DRAIN_PER_TICK ?? '0.02');
  if (!Number.isFinite(batteryDrainPerTick) || batteryDrainPerTick <= 0 || batteryDrainPerTick > 100) {
    throw new Error('BATTERY_DRAIN_PER_TICK 0 ile 100 arasında pozitif olmalı');
  }

  return {
    devices: deviceCount(args, env),
    seed: simulationSeed(args, env),
    profile: validateProfile(cliValue(args, '--profile') ?? env.PROFILE ?? 'ventilator'),
    brokerUrl,
    intervalMs,
    reconnectMs,
    dropProbability: probability(env.DROP_PROBABILITY ?? '0.0001', 'DROP_PROBABILITY'),
    alarmProbability: probability(env.ALARM_PROBABILITY ?? '0.002', 'ALARM_PROBABILITY'),
    batteryDrainPerTick,
  };
}

export function serialNumber(index: number): string {
  if (!Number.isSafeInteger(index) || index < 1) throw new Error('Geçersiz cihaz numarası');
  return `SIM-${String(index).padStart(4, '0')}`;
}
