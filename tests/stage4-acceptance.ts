import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { openSync, writeFileSync, readFileSync } from 'node:fs';
import Redis from 'ioredis';

const redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379');
const apiUrl = process.env.REGISTRY_URL ?? 'http://127.0.0.1:3000';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(condition: () => Promise<boolean>, label: string, timeout = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (await condition()) return;
    } catch {
      // The API may be unavailable during the restart check.
    }
    await sleep(400);
  }
  throw new Error(`Zaman aşımı: ${label}`);
}

async function getDevice(serial: string): Promise<Record<string, unknown> | null> {
  const response = await fetch(`${apiUrl}/devices?serialNumber=${serial}`);
  assert.equal(response.status, 200);
  const body: unknown = await response.json();
  assert.ok(Array.isArray(body));
  return body.length === 0 ? null : (body[0] as Record<string, unknown>);
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  await until(async () => {
    const serials = await redis.smembers('devices');
    if (serials.length !== 55) return false;
    const records = await Promise.all(serials.map((serial) => redis.hgetall(`device:${serial}`)));
    return (
      records.filter((record) => record.registered === 'true').length === 50 &&
      records.filter((record) => record.registered === 'false').length === 5
    );
  }, '55 cihazdan 50 kayıtlı ve 5 kayıtsız');

  const serials = await redis.smembers('devices');
  assert.equal(serials.length, 55);
  const unknown = await Promise.all(
    Array.from({ length: 5 }, (_, index) => redis.hgetall(`device:SIM-${String(index + 51).padStart(4, '0')}`)),
  );
  assert.ok(unknown.every((record) => record.registered === 'false'));
  const container = await getDevice('SIM-0002');
  assert.equal(container?.family, 'container');

  await until(async () => {
    const device = await getDevice('SIM-0001');
    return typeof device?.lastSeen === 'string';
  }, 'API ilk PATCH');

  const beforeApi = String((await getDevice('SIM-0001'))?.lastSeen);
  const beforeRedis = String((await redis.hgetall('device:SIM-0001')).lastSeen);
  const oldApiPid = Number(readFileSync('/tmp/stage4-api.pid', 'utf8'));
  process.kill(oldApiPid, 'SIGTERM');
  await until(async () => {
    try {
      await fetch(apiUrl + '/health');
      return false;
    } catch {
      return true;
    }
  }, 'API kapanışı');

  await sleep(2_000);
  const afterRedis = String((await redis.hgetall('device:SIM-0001')).lastSeen);
  assert.ok(Date.parse(afterRedis) > Date.parse(beforeRedis));
  assert.ok(isAlive(Number(readFileSync('/tmp/stage4-state.pid', 'utf8'))));

  const log = openSync('/tmp/stage4-api-restarted.log', 'w');
  const api = spawn(process.execPath, ['src/index.js'], {
    cwd: process.env.API_REPO_DIR,
    env: process.env,
    stdio: ['ignore', log, log],
  });
  assert.ok(api.pid);
  api.unref();
  writeFileSync('/tmp/stage4-api-restarted.pid', String(api.pid));

  await until(async () => {
    const response = await fetch(apiUrl + '/health');
    return response.status === 200;
  }, 'API yeniden açılması');
  await until(
    async () => {
      const device = await getDevice('SIM-0001');
      return Date.parse(String(device?.lastSeen)) > Date.parse(beforeApi);
    },
    'API yeniden açılınca PATCH',
    30_000,
  );

  const simPid = Number(readFileSync('/tmp/stage4-sim.pid', 'utf8'));
  process.kill(simPid, 'SIGTERM');
  await until(
    async () => {
      const keys = await redis.smembers('devices');
      const records = await Promise.all(keys.map((serial) => redis.hgetall(`device:${serial}`)));
      return records.length === 55 && records.every((record) => record.connection === 'offline');
    },
    '55 cihazın offline olması',
    20_000,
  );

  console.log('Kabul testi: 55 cihaz / 5 kayıtsız / API kesinti-dönüş / 55 offline: başarılı');
}

void main()
  .catch((error: unknown) => {
    console.error('Stage 4 kabul testi hatası:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    redis.disconnect();
  });
