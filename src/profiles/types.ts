import type { Random } from '../random';

export interface ProfileState {
  readonly battery: number;
  readonly lowBattery: boolean;
  readonly alarmActive: boolean;
}

export interface DeviceProfile {
  readonly family: string;
  readonly topicPrefix: string;
  readonly displayName: string;
  createInitialState(serialNumber: string): ProfileState;
  updateState(state: ProfileState, drain: number, alarmChance: number, random: Random): void;
  toPayload(state: ProfileState): object;
}
