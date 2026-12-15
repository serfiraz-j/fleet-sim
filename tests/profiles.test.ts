import assert from 'node:assert/strict';
import { test } from 'vitest';
import { profileFor, profiles, validateProfile } from '../src/profiles';
import { ContainerModel, exampleTemperatureRange } from '../src/profiles/container';
import { TelemetryModel } from '../src/profiles/ventilator';
import { deriveSeed, seededRandom } from '../src/random';
import { seedDevices } from '../src/seed';

test('two families have different topics and payloads', () => {
  const ventilator = profiles.ventilator!;
  const container = profiles.container!;
  const v = ventilator.createInitialState('SIM-0001');
  const c = container.createInitialState('SIM-0002');
  assert.ok(v instanceof TelemetryModel);
  assert.ok(c instanceof ContainerModel);
  assert.equal(ventilator.topicPrefix, 'sim/ventilator');
  assert.equal(container.topicPrefix, 'sim/container');
  assert.ok('metrics' in ventilator.toPayload(v));
  assert.ok('temperature' in container.toPayload(c));
});

test('mixed mode alternates families and invalid names are rejected', () => {
  assert.deepEqual(
    Array.from({ length: 6 }, (_, i) => profileFor(i + 1, 'mixed').family),
    ['ventilator', 'container', 'ventilator', 'container', 'ventilator', 'container'],
  );
  assert.throws(() => validateProfile('unknown'));
});

test('1000 ticks keep sample ranges and battery never increases', () => {
  for (const [index, profile] of Object.values(profiles).entries()) {
    const state = profile.createInitialState('SIM-0001');
    const random = seededRandom(deriveSeed(42, index + 1));
    let battery = state.battery;
    for (let tick = 0; tick < 1000; tick++) {
      profile.updateState(state, 0.02, 0, random);
      assert.ok(state.battery <= battery);
      battery = state.battery;
      if (state instanceof ContainerModel) {
        assert.ok(state.payload.temperature >= exampleTemperatureRange.min);
        assert.ok(state.payload.temperature <= exampleTemperatureRange.max);
      } else if (state instanceof TelemetryModel) {
        const m = state.payload.metrics;
        assert.ok(m.pressure >= 10 && m.pressure <= 30);
        assert.ok(m.flow >= 20 && m.flow <= 60);
        assert.ok(m.volume >= 300 && m.volume <= 700);
        assert.ok(m.spo2 >= 95 && m.spo2 <= 100);
      }
    }
  }
});

test('same seed reproduces both families excluding timestamps', () => {
  for (const profile of Object.values(profiles)) {
    const a = profile.createInitialState('SIM-0001');
    const b = profile.createInitialState('SIM-0001');
    const ra = seededRandom(42);
    const rb = seededRandom(42);
    for (let i = 0; i < 1000; i++) {
      profile.updateState(a, 0.02, 0.01, ra);
      profile.updateState(b, 0.02, 0.01, rb);
      const pa = { ...profile.toPayload(a), ts: null };
      const pb = { ...profile.toPayload(b), ts: null };
      assert.deepEqual(pa, pb);
    }
  }
});

test('mixed seed creates alternating labels', async () => {
  const sent: Array<{ name: string; serialNumber: string }> = [];
  const fakeFetch = (async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { name: string; serialNumber: string };
    sent.push(body);
    return { status: 201 } as Response;
  }) as typeof fetch;
  const result = await seedDevices(4, 'http://localhost:3000', fakeFetch, 'mixed');
  assert.deepEqual(result, { created: 4, existing: 0, errors: 0 });
  assert.deepEqual(
    sent.map((item) => item.name),
    [
      'Simulated Ventilator SIM-0001',
      'Simulated Container SIM-0002',
      'Simulated Ventilator SIM-0003',
      'Simulated Container SIM-0004',
    ],
  );
});
