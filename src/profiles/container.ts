import type { Random } from '../random';
import { randomWalk, round2 } from './ventilator';
import type { DeviceProfile, ProfileState } from './types';

export type TransportStatus = 'waiting' | 'in_transit' | 'delivered';

export interface ContainerTelemetry {
  serialNumber: string;
  ts: string;
  battery: number;
  temperature: number;
  transportStatus: TransportStatus;
  lowBattery?: true;
  alarm?: { type: 'TEMPERATURE_OUT_OF_RANGE'; metric: 'temperature' };
}

// Simülasyon aralığıdır; gerçek Bioguard cihazının teknik sınırı değildir.
export const exampleTemperatureRange = { min: 2, max: 8, step: 0.35 };

export class ContainerModel implements ProfileState {
  readonly payload: ContainerTelemetry;
  private ticks = 0;
  private alarmTicks = 0;

  constructor(serial: string, battery = 85) {
    this.payload = {
      serialNumber: serial,
      ts: new Date().toISOString(),
      battery: round2(battery),
      temperature: 5,
      transportStatus: 'waiting',
    };
  }

  tick(drain: number, alarmChance: number, random: Random): void {
    const p = this.payload;
    this.ticks += 1;
    p.ts = new Date().toISOString();
    p.battery = round2(Math.max(0, p.battery - drain));
    if (p.battery < 20) p.lowBattery = true;
    else delete p.lowBattery;

    if (this.ticks >= 180) p.transportStatus = 'delivered';
    else if (this.ticks >= 60) p.transportStatus = 'in_transit';

    if (this.alarmTicks > 0) {
      this.alarmTicks -= 1;
      if (this.alarmTicks === 0) {
        delete p.alarm;
        p.temperature = 5;
      }
    }

    if (!p.alarm) {
      p.temperature = randomWalk(
        p.temperature,
        exampleTemperatureRange.step,
        exampleTemperatureRange.min,
        exampleTemperatureRange.max,
        random,
      );
      if (this.alarmTicks === 0 && random() < alarmChance) {
        p.temperature = 11;
        p.alarm = { type: 'TEMPERATURE_OUT_OF_RANGE', metric: 'temperature' };
        this.alarmTicks = 3;
      }
    }
  }

  get battery(): number {
    return this.payload.battery;
  }

  get lowBattery(): boolean {
    return this.payload.battery < 20;
  }

  get alarmActive(): boolean {
    return this.alarmTicks > 0;
  }
}

function asContainer(state: ProfileState): ContainerModel {
  if (!(state instanceof ContainerModel)) throw new Error('Konteyner durumu bekleniyordu');
  return state;
}

export const containerProfile: DeviceProfile = {
  family: 'container',
  displayName: 'Container',
  topicPrefix: 'sim/container',
  createInitialState: (serialNumber) => new ContainerModel(serialNumber),
  updateState: (state, drain, alarmChance, random) =>
    asContainer(state).tick(drain, alarmChance, random),
  toPayload: (state) => asContainer(state).payload,
};
