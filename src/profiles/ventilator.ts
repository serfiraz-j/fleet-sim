import type { Random } from '../random';

export interface Metrics {
  pressure: number;
  flow: number;
  volume: number;
  spo2: number;
}

export type MetricName = keyof Metrics;

export interface Telemetry {
  serialNumber: string;
  ts: string;
  battery: number;
  metrics: Metrics;
  lowBattery?: true;
  alarm?: { type: 'OUT_OF_RANGE'; metric: MetricName };
}

const initialMetrics: Metrics = { pressure: 18.4, flow: 32.1, volume: 480, spo2: 97 };
const metricNames: MetricName[] = ['pressure', 'flow', 'volume', 'spo2'];
const normalRanges: Record<MetricName, { step: number; min: number; max: number }> = {
  pressure: { step: 0.5, min: 10, max: 30 },
  flow: { step: 1, min: 20, max: 60 },
  volume: { step: 5, min: 300, max: 700 },
  spo2: { step: 0.3, min: 95, max: 100 },
};
const alarmValues: Record<MetricName, number> = {
  pressure: 35,
  flow: 70,
  volume: 750,
  spo2: 90,
};

export function round2(value: number): number {
  return Number(value.toFixed(2));
}

export function randomWalk(
  current: number,
  step: number,
  min: number,
  max: number,
  random: Random,
): number {
  const next = current + (random() * 2 - 1) * step;
  return round2(Math.max(min, Math.min(max, next)));
}

export class TelemetryModel {
  readonly payload: Telemetry;
  private alarmTicksRemaining = 0;

  constructor(serial: string, initialBattery = 85) {
    this.payload = {
      serialNumber: serial,
      ts: new Date().toISOString(),
      battery: round2(initialBattery),
      metrics: { ...initialMetrics },
    };
  }

  tick(batteryDrain: number, alarmProbability: number, random: Random): void {
    const telemetry = this.payload;
    telemetry.ts = new Date().toISOString();
    telemetry.battery = round2(Math.max(0, telemetry.battery - batteryDrain));
    if (telemetry.battery < 20) telemetry.lowBattery = true;
    else delete telemetry.lowBattery;

    let alarmEndedThisTick = false;
    if (this.alarmTicksRemaining > 0) {
      this.alarmTicksRemaining -= 1;
      if (this.alarmTicksRemaining === 0 && telemetry.alarm) {
        const metric = telemetry.alarm.metric;
        telemetry.metrics[metric] = initialMetrics[metric];
        delete telemetry.alarm;
        alarmEndedThisTick = true;
      }
    }

    for (const name of metricNames) {
      if (telemetry.alarm?.metric === name) continue;
      const range = normalRanges[name];
      telemetry.metrics[name] = randomWalk(
        telemetry.metrics[name], range.step, range.min, range.max, random,
      );
    }

    if (!telemetry.alarm && !alarmEndedThisTick && random() < alarmProbability) {
      const metric = metricNames[Math.floor(random() * metricNames.length)] ?? 'pressure';
      telemetry.metrics[metric] = alarmValues[metric];
      telemetry.alarm = { type: 'OUT_OF_RANGE', metric };
      this.alarmTicksRemaining = 3;
    }
  }

  get alarmActive(): boolean {
    return this.alarmTicksRemaining > 0;
  }

  get battery(): number {
    return this.payload.battery;
  }

  get lowBattery(): boolean {
    return this.payload.battery < 20;
  }
}

import type { DeviceProfile, ProfileState } from './types';

function asVentilator(state: ProfileState): TelemetryModel {
  if (!(state instanceof TelemetryModel)) throw new Error('Ventilatör durumu bekleniyordu');
  return state;
}

export const ventilatorProfile: DeviceProfile = {
  family: 'ventilator',
  displayName: 'Ventilator',
  topicPrefix: 'sim/ventilator',
  createInitialState: (serialNumber) => new TelemetryModel(serialNumber),
  updateState: (state, drain, alarmChance, random) =>
    asVentilator(state).tick(drain, alarmChance, random),
  toPayload: (state) => asVentilator(state).payload,
};
