import { Device, type DeviceOptions } from './device';
import { deriveSeed, seededRandom, type Random } from './random';
import type { DeviceProfile } from './profiles/types';

export class Fleet {
  private readonly devices: Device[] = [];
  private readonly startupTimers: Array<ReturnType<typeof setTimeout>> = [];
  private summaryTimer: ReturnType<typeof setInterval> | undefined;
  private started = false;
  private stopping = false;
  private readonly startupRandom: Random;

  constructor(private readonly options: DeviceOptions & { seed: number }) {
    this.startupRandom = seededRandom(deriveSeed(options.seed, 0));
  }

  addDevice(serialNumber: string, profile: DeviceProfile): void {
    if (this.started) throw new Error('Filo başlatıldıktan sonra cihaz eklenemez');
    const random = seededRandom(deriveSeed(this.options.seed, this.devices.length + 1));
    this.devices.push(new Device(serialNumber, this.options, random, profile));
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    console.log(`${this.devices.length} sanal cihaz başlatılıyor...`);

    for (const [index, device] of this.devices.entries()) {
      const delayMs = index * 25 + Math.floor(this.startupRandom() * 60);
      const timer = setTimeout(() => {
        if (!this.stopping) device.start();
      }, delayMs);
      this.startupTimers.push(timer);
    }

    this.summaryTimer = setInterval(() => this.logSummary(), 10000);
  }

  private logSummary(): void {
    const online = this.devices.filter((device) => device.online).length;
    const alarms = this.devices.filter((device) => device.alarmActive).length;
    const lowBattery = this.devices.filter((device) => device.lowBattery).length;
    const messages = this.devices.reduce((count, device) => count + device.messagesSent, 0);
    console.log(
      `[fleet] toplam=${this.devices.length} online=${online} mesaj=${messages} alarm=${alarms} düşükPil=${lowBattery}`,
    );
  }

  async stop(): Promise<void> {
    if (this.stopping) return;
    this.stopping = true;
    for (const timer of this.startupTimers) clearTimeout(timer);
    if (this.summaryTimer) clearInterval(this.summaryTimer);
    await Promise.all(this.devices.map((device) => device.stop()));
    this.logSummary();
  }
}
