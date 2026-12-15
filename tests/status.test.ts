import { describe, expect, it } from 'vitest';
import { snapshot } from '../services/fleet-state/fleet';

const device = { serialNumber: 'A', name: 'Demo', status: 'MAINTENANCE', family: null, battery: 51, lastSeen: null };
const live = new Map([
  ['A', { connection: 'online', battery: '0', lowBattery: 'true', alarmActive: 'false', lastAlarm: '{}' }],
  ['B', { connection: 'online', alarmActive: 'true' }],
]);

describe('Fleet Status', () => {
  it('joins by serial and counts only current alarms', () => {
    const result = snapshot([device, { ...device, serialNumber: 'C' }], live);
    expect(result.summary).toEqual({ total: 3, online: 2, offline: 1, lowBattery: 1, alarm: 1, unregistered: 1 });
    expect(result.devices[0]).toMatchObject({ status: 'MAINTENANCE', battery: 0 });
  });

  it('distinguishes missing sources from an empty fleet', () => {
    expect(snapshot(null, live).devices[0]?.registered).toBeNull();
    expect(snapshot([device], null).summary.offline).toBeNull();
    expect(snapshot([], new Map()).summary.total).toBe(0);
  });
});
