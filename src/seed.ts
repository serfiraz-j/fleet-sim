import { serialNumber } from './config';
import { profileFor } from './profiles';

export interface SeedResult {
  created: number;
  existing: number;
  errors: number;
}

export async function seedDevices(
  count: number,
  registryUrl: string,
  fetchImpl: typeof fetch = fetch,
  profileMode = 'ventilator',
): Promise<SeedResult> {
  const result: SeedResult = { created: 0, existing: 0, errors: 0 };
  const endpoint = `${registryUrl.replace(/\/+$/, '')}/devices`;
  let nextDevice = 1;

  async function worker(): Promise<void> {
    while (nextDevice <= count) {
      const index = nextDevice++;
      const serial = serialNumber(index);
      const profile = profileFor(index, profileMode);
      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: `Simulated ${profile.displayName} ${serial}`,
            serialNumber: serial,
            status: 'ACTIVE',
            family: profile.family,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (response.status === 201) {
          result.created++;
        } else if (response.status === 409) {
          const body: unknown = await response.json().catch(() => null);
          if (isDuplicateSerialError(body)) result.existing++;
          else {
            result.errors++;
            console.error(`[seed] ${serial}: beklenmeyen 409 yanıtı`);
          }
        } else {
          result.errors++;
          console.error(`[seed] ${serial}: HTTP ${response.status}`);
        }
      } catch (error) {
        result.errors++;
        console.error(`[seed] ${serial}: API erişim hatası:`, error);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(count, 5) }, () => worker()));
  return result;
}

function isDuplicateSerialError(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const error = value.error;
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'DUPLICATE_SERIAL_NUMBER';
}
