import type Redis from 'ioredis';
import { z } from 'zod';

const registryPage = z.array(
  z.object({
    serialNumber: z.string(),
    name: z.string(),
    family: z.string().nullable(),
    status: z.string(),
    lastSeen: z.string().nullable(),
    battery: z.number().nullable(),
  }),
);
type Device = z.infer<typeof registryPage>[number];
type Live = Map<string, Record<string, string>>;

export async function registry(url: string): Promise<Device[]> {
  const devices: Device[] = [];
  const signal = AbortSignal.timeout(4000);
  const endpoint = new URL('/devices', url);
  endpoint.searchParams.set('limit', '200');
  for (;;) {
    endpoint.searchParams.set('offset', String(devices.length));
    const response = await fetch(endpoint, { signal });
    if (!response.ok) throw new Error('Registry unavailable');
    const page = registryPage.parse(await response.json());
    devices.push(...page);
    const total = response.headers.get('x-total-count');
    if (total === null || devices.length >= Number(total)) return devices;
    if (!page.length) throw new Error('Incomplete registry');
  }
}

export async function liveState(redis: Redis): Promise<Live> {
  if (redis.status !== 'ready') throw new Error('Redis unavailable');
  const serials = await redis.smembers('devices');
  const pipeline = redis.pipeline();
  for (const serial of serials) pipeline.hgetall(`device:${serial}`);
  const results = await pipeline.exec();
  const live: Live = new Map();
  serials.forEach((serial, index) => {
    const entry = results?.[index];
    if (!entry || entry[0]) throw new Error('Redis read failed');
    const state = entry[1] as Record<string, string>;
    if (state.connection) live.set(serial, state);
  });
  return live;
}

export function snapshot(devices: Device[] | null, live: Live | null) {
  const registered = new Map(devices?.map((device) => [device.serialNumber, device]));
  const serials = new Set([...registered.keys(), ...(live?.keys() ?? [])]);
  const rows = [...serials].sort().map((serialNumber) => {
    const device = registered.get(serialNumber);
    const state = live?.get(serialNumber);
    const connection = live ? (state?.connection ?? 'offline') : 'unknown';
    return {
      serialNumber,
      name: device?.name ?? null,
      family: device?.family ?? state?.family ?? null,
      status: device?.status ?? null,
      registered: devices ? Boolean(device) : null,
      connection,
      lastSeen: state?.lastSeen ?? device?.lastSeen ?? null,
      battery: state?.battery === undefined ? (device?.battery ?? null) : Number(state.battery),
      alarm: connection === 'online' && state?.alarmActive === 'true',
      lowBattery: state?.lowBattery === 'true',
    };
  });
  const sources = { registry: devices !== null, redis: live !== null };
  const summary = {
    total: rows.length,
    online: live ? rows.filter((row) => row.connection === 'online').length : null,
    offline: live ? rows.filter((row) => row.connection === 'offline').length : null,
    alarm: live ? rows.filter((row) => row.alarm).length : null,
    lowBattery: live ? rows.filter((row) => row.lowBattery).length : null,
    unregistered: devices && live ? rows.filter((row) => !row.registered).length : null,
  };
  return { devices: rows, sources, summary };
}
