import { z } from 'zod';

export type Family = 'ventilator' | 'container';

const serial = z.string().regex(/^[A-Z0-9-]+$/);
const common = {
  serialNumber: serial,
  ts: z.iso.datetime({ offset: true }),
  battery: z.number().min(0).max(100),
  lowBattery: z.literal(true).optional(),
};
const ventilator = z.strictObject({
  ...common,
  metrics: z.strictObject({
    pressure: z.number(),
    flow: z.number(),
    volume: z.number(),
    spo2: z.number(),
  }),
  alarm: z
    .strictObject({
      type: z.literal('OUT_OF_RANGE'),
      metric: z.enum(['pressure', 'flow', 'volume', 'spo2']),
    })
    .optional(),
});
const container = z.strictObject({
  ...common,
  temperature: z.number(),
  transportStatus: z.enum(['waiting', 'in_transit', 'delivered']),
  alarm: z
    .strictObject({
      type: z.literal('TEMPERATURE_OUT_OF_RANGE'),
      metric: z.literal('temperature'),
    })
    .optional(),
});

export type Incoming =
  | { kind: 'status'; family: Family; serial: string; connection: 'online' | 'offline' }
  | { kind: 'telemetry'; family: Family; serial: string; battery: number; lowBattery: boolean; alarm?: object };

const pattern = /^sim\/(ventilator|container)\/([A-Z0-9-]+)\/(telemetry|status)$/;

export function parseMessage(topic: string, bytes: Buffer | string): Incoming | null {
  const match = pattern.exec(topic);
  if (!match) return null;
  const family = match[1] as Family;
  const serialNumber = match[2]!;
  const kind = match[3]!;

  const text = typeof bytes === 'string' ? bytes : bytes.toString('utf8');
  if (kind === 'status') {
    if (text !== 'online' && text !== 'offline') return null;
    return { kind: 'status', family, serial: serialNumber, connection: text };
  }

  try {
    const payload: unknown = JSON.parse(text);
    const result = (family === 'ventilator' ? ventilator : container).safeParse(payload);
    if (!result.success || result.data.serialNumber !== serialNumber) return null;
    return {
      kind: 'telemetry',
      family,
      serial: serialNumber,
      battery: result.data.battery,
      lowBattery: result.data.lowBattery === true || result.data.battery < 20,
      ...(result.data.alarm === undefined ? {} : { alarm: result.data.alarm }),
    };
  } catch {
    return null;
  }
}
