import { containerProfile } from './container';
import { ventilatorProfile } from './ventilator';
import type { DeviceProfile } from './types';

export const profiles: Record<string, DeviceProfile> = {
  ventilator: ventilatorProfile,
  container: containerProfile,
};

export function validateProfile(value: string): string {
  if (value !== 'mixed' && !Object.hasOwn(profiles, value)) {
    throw new Error(`--profile geçersiz: ${value}. Seçenekler: ${Object.keys(profiles).join(', ')}, mixed`);
  }
  return value;
}

export function profileFor(index: number, mode: string): DeviceProfile {
  if (mode !== 'mixed') {
    const profile = profiles[mode];
    if (!profile) throw new Error(`Bilinmeyen profil: ${mode}`);
    return profile;
  }
  const all = Object.values(profiles);
  const profile = all[(index - 1) % all.length];
  if (!profile) throw new Error('Kayıtlı profil yok');
  return profile;
}
