import { expect, test, vi } from 'vitest';
import { parseMessage } from '../services/fleet-state/schemas';
import { FleetStateService } from '../services/fleet-state/service';
import { RegistryClient } from '../services/fleet-state/registry';
import type Redis from 'ioredis';

class FakeRedis {
  readonly hash = new Map<string, Record<string, string>>();
  readonly strings = new Map<string, { value: string; until: number }>();
  readonly sets = new Map<string, Set<string>>();
  constructor(readonly now: () => number) {}
  async sadd(key: string, serial: string) {
    const set = this.sets.get(key) ?? new Set<string>();
    set.add(serial);
    this.sets.set(key, set);
    return 1;
  }
  async smembers(key: string) {
    return Array.from(this.sets.get(key) ?? []);
  }
  async hset(key: string, field: string | Record<string, string>, value?: string) {
    const current = this.hash.get(key) ?? {};
    Object.assign(current, typeof field === 'string' ? { [field]: value } : field);
    this.hash.set(key, current);
    return 1;
  }
  async hgetall(key: string) {
    return { ...this.hash.get(key) };
  }
  async get(key: string) {
    const x = this.strings.get(key);
    if (!x || x.until <= this.now()) return null;
    return x.value;
  }
  async set(key: string, value: string, ...args: (string | number)[]) {
    if (args.includes('NX') && (await this.get(key)) !== null) return null;
    const pos = args.indexOf('EX');
    const seconds = pos === -1 ? Infinity : Number(args[pos + 1]);
    this.strings.set(key, { value, until: this.now() + seconds * 1000 });
    return 'OK';
  }
  async del(key: string) {
    return Number(this.strings.delete(key));
  }
}

const vent = (serial: string) =>
  JSON.stringify({
    serialNumber: serial,
    ts: '2026-12-15T12:00:00Z',
    battery: 74.55,
    metrics: { pressure: 18, flow: 30, volume: 450, spo2: 97 },
  });
const container = (serial: string) =>
  JSON.stringify({
    serialNumber: serial,
    ts: '2026-12-15T12:00:00Z',
    battery: 81,
    temperature: 5,
    transportStatus: 'in_transit',
  });

test('payload doğrulaması hatalı JSON ve yanlış aileyi atlar', () => {
  expect(parseMessage('sim/ventilator/SIM-0001/telemetry', '{not-json')).toBeNull();
  expect(parseMessage('sim/other/SIM-0001/status', 'online')).toBeNull();
  expect(parseMessage('sim/container/SIM-0001/telemetry', vent('SIM-0001'))).toBeNull();
  expect(parseMessage('sim/ventilator/SIM-0001/telemetry', vent('SIM-0002'))).toBeNull();
  expect(parseMessage('sim/container/SIM-0001/status', 'offline')).toMatchObject({ connection: 'offline' });
});

function setup(known: number, status = 'ACTIVE') {
  let now = Date.parse('2026-12-15T12:00:00Z');
  const redis = new FakeRedis(() => now);
  const patches: Array<{ id: number; battery: number; lastSeen: string }> = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      const body = JSON.parse(String(init.body)) as { battery: number; lastSeen: string };
      patches.push({ id: Number(url.split('/').pop()), ...body });
      return new Response('{}', { status: 200 });
    }
    const serial = new URL(url).searchParams.get('serialNumber') ?? '';
    const number = Number(serial.split('-').pop());
    return Response.json(number <= known ? [{ id: number, status, serialNumber: serial }] : []);
  });
  const warnings: string[] = [];
  const errors: string[] = [];
  const service = new FleetStateService(
    redis as unknown as Redis,
    new RegistryClient('http://localhost:3000', fetchImpl as typeof fetch),
    {
      now: () => now,
      offlineAfterSeconds: 30,
      registrySyncSeconds: 30,
      log: {
        warn: (message: unknown) => {
          warnings.push(String(message));
        },
        error: (message: unknown) => {
          errors.push(String(message));
        },
        info: () => {},
      },
    },
  );
  return {
    redis,
    service,
    patches,
    warnings,
    errors,
    fetchImpl,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

test('iki aile Redis hash ve set içinde tutulur', async () => {
  const x = setup(2);
  await x.service.handleMessage('sim/ventilator/SIM-0001/telemetry', vent('SIM-0001'));
  await x.service.handleMessage('sim/container/SIM-0002/telemetry', container('SIM-0002'));
  expect((await x.redis.smembers('devices')).sort()).toEqual(['SIM-0001', 'SIM-0002']);
  expect(await x.redis.hgetall('device:SIM-0001')).toMatchObject({
    family: 'ventilator',
    connection: 'online',
    battery: '74.55',
    registered: 'true',
  });
  expect(await x.redis.hgetall('device:SIM-0002')).toMatchObject({
    family: 'container',
    lowBattery: 'false',
    registered: 'true',
  });
});

test('LWT gelmese de 30 saniyeyi aşan cihaz offline olur', async () => {
  const x = setup(1);
  await x.service.handleMessage('sim/ventilator/SIM-0001/telemetry', vent('SIM-0001'));
  x.advance(31_000);
  await x.service.markOffline();
  expect((await x.redis.hgetall('device:SIM-0001')).connection).toBe('offline');
});

test('50 kayıtlı cihazdan sonra gelen 5 cihaz kayıtsızdır', async () => {
  const x = setup(50);
  for (let i = 1; i <= 55; i++) {
    const serial = `SIM-${String(i).padStart(4, '0')}`;
    await x.service.handleMessage(`sim/ventilator/${serial}/telemetry`, vent(serial));
  }
  expect(x.warnings.filter((message) => message.includes('Kayıtsız cihaz')).length).toBe(5);
  expect((await x.redis.hgetall('device:SIM-0055')).registered).toBe('false');
});

test('API PATCH cihaz başına en fazla 30 saniyede bir', async () => {
  const x = setup(1);
  for (let i = 0; i < 10; i++) {
    await x.service.handleMessage('sim/ventilator/SIM-0001/telemetry', vent('SIM-0001'));
  }
  expect(x.patches.length).toBe(1);
  expect(x.patches[0]!.battery).toBe(75);
  x.advance(31_000);
  await x.service.handleMessage('sim/ventilator/SIM-0001/telemetry', vent('SIM-0001'));
  expect(x.patches.length).toBe(2);
});

test('DECOMMISSIONED cihazdan telemetri gelirse uyarı verilir', async () => {
  const x = setup(1, 'DECOMMISSIONED');
  await x.service.handleMessage('sim/ventilator/SIM-0001/telemetry', vent('SIM-0001'));
  expect(x.warnings.some((message) => message.includes('DECOMMISSIONED'))).toBe(true);
});

test('API ulaşılamasa bile Redis güncellenir', async () => {
  const clock = { value: Date.parse('2026-12-15T12:00:00Z') };
  const redis = new FakeRedis(() => clock.value);
  const errors: string[] = [];
  const fetchImpl = vi.fn(async () => {
    throw new Error('ECONNREFUSED');
  });
  const service = new FleetStateService(
    redis as unknown as Redis,
    new RegistryClient('http://localhost:3000', fetchImpl as typeof fetch),
    {
      now: () => clock.value,
      offlineAfterSeconds: 30,
      registrySyncSeconds: 30,
      log: {
        warn: () => {},
        info: () => {},
        error: (message: unknown) => {
          errors.push(String(message));
        },
      },
    },
  );
  await service.handleMessage('sim/container/SIM-0001/telemetry', container('SIM-0001'));
  expect(await redis.hgetall('device:SIM-0001')).toMatchObject({ connection: 'online', registered: 'unknown' });
  expect(errors.length).toBeGreaterThan(0);
});
