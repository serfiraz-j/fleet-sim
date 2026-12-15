import assert from 'node:assert/strict';
import { test } from 'vitest';
import { seededRandom, deriveSeed } from '../src/random';
import { simulationSeed, simulatorConfig } from '../src/config';
import { TelemetryModel } from '../src/telemetry';

test('same seed produces the same random sequence', () => {
  const a = seededRandom(42);
  const b = seededRandom(42);
  const c = seededRandom(43);
  assert.deepEqual(
    Array.from({ length: 1000 }, () => a()),
    Array.from({ length: 1000 }, () => b()),
  );
  const again = seededRandom(42);
  assert.notDeepEqual(
    Array.from({ length: 10 }, () => again()),
    Array.from({ length: 10 }, () => c()),
  );
});

test('device streams are independent and reproducible', () => {
  const first = seededRandom(deriveSeed(42, 1));
  const second = seededRandom(deriveSeed(42, 2));
  const firstAgain = seededRandom(deriveSeed(42, 1));
  const streamA = Array.from({ length: 100 }, () => first());
  const streamB = Array.from({ length: 100 }, () => second());
  assert.deepEqual(
    streamA,
    Array.from({ length: 100 }, () => firstAgain()),
  );
  assert.notDeepEqual(streamA, streamB);
});

test('invalid seeds are rejected; CLI and env are supported', () => {
  assert.equal(simulationSeed(['--seed', '42'], { SEED: '99' }), 42);
  assert.equal(simulationSeed([], { SEED: '99' }), 99);
  assert.throws(() => simulationSeed(['--seed', '-1'], {}));
  assert.throws(() => simulationSeed(['--seed', '4294967296'], {}));
  assert.throws(() => seededRandom(Number.NaN));
  assert.equal(simulatorConfig(['--seed', '42'], { BROKER_URL: 'mqtt://localhost' }).seed, 42);
});

test('same seed generates the same readings for 1000 ticks', () => {
  const a = new TelemetryModel('SIM-0001');
  const b = new TelemetryModel('SIM-0001');
  const randomA = seededRandom(deriveSeed(42, 1));
  const randomB = seededRandom(deriveSeed(42, 1));
  for (let i = 0; i < 1000; i++) {
    a.tick(0.02, 0.002, randomA);
    b.tick(0.02, 0.002, randomB);
    assert.deepEqual(a.payload.metrics, b.payload.metrics);
    assert.deepEqual(a.payload.alarm, b.payload.alarm);
    assert.equal(a.payload.battery, b.payload.battery);
    assert.ok(a.payload.battery >= 0 && a.payload.battery <= 100);
  }
});
