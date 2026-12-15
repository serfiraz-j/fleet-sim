import assert from 'node:assert/strict';
import { test } from 'vitest';
import { TelemetryModel, randomWalk } from '../src/telemetry';
import { deviceCount, serialNumber, simulatorConfig } from '../src/config';

const midpoint = () => 0.5;

test('serial numbers are deterministic and valid', () => {
  assert.equal(serialNumber(1), 'SIM-0001');
  assert.equal(serialNumber(50), 'SIM-0050');
  assert.equal(serialNumber(9999), 'SIM-9999');
});

test('CLI overrides env and validates count, interval and chance', () => {
  const result = simulatorConfig(['--devices', '50', '--interval', '2000'], {
    BROKER_URL: 'mqtt://localhost:1883',
    DEVICES: '3',
    INTERVAL_MS: '1000',
  });
  assert.equal(result.devices, 50);
  assert.equal(result.intervalMs, 2000);
  assert.equal(deviceCount([], { DEVICES: '8' }), 8);
  assert.throws(() => deviceCount(['--devices', '-3'], {}));
  assert.throws(() => simulatorConfig([], { BROKER_URL: 'mqtt://localhost', DROP_PROBABILITY: '2' }));
});

test('random walk stays in bounds with at most 2 decimals', () => {
  let current = 18.4;
  for (let i = 0; i < 1000; i++) {
    current = randomWalk(current, 0.5, 10, 30, () => (i % 17) / 17);
    assert.ok(current >= 10 && current <= 30);
    assert.equal(current, Number(current.toFixed(2)));
  }
});

test('battery never increases; lowBattery appears below 20 and reaches zero', () => {
  const model = new TelemetryModel('SIM-0001', 20.01);
  let previous = model.payload.battery;
  for (let i = 0; i < 210; i++) {
    model.tick(0.1, 0, midpoint);
    assert.ok(model.payload.battery <= previous);
    previous = model.payload.battery;
  }
  assert.equal(model.payload.battery, 0);
  assert.equal(model.payload.lowBattery, true);
});

test('alarm temporarily exceeds normal range, then recovers', () => {
  const model = new TelemetryModel('SIM-0001');
  model.tick(0.02, 1, () => 0);
  assert.equal(model.payload.alarm?.metric, 'pressure');
  assert.equal(model.payload.metrics.pressure, 35);
  model.tick(0.02, 0, midpoint);
  model.tick(0.02, 0, midpoint);
  assert.equal(model.payload.metrics.pressure, 35);
  model.tick(0.02, 0, midpoint);
  assert.equal(model.payload.alarm, undefined);
  assert.ok(model.payload.metrics.pressure >= 10 && model.payload.metrics.pressure <= 30);
});
