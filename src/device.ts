import mqtt from 'mqtt';
import type { Random } from './random';
import type { DeviceProfile, ProfileState } from './profiles/types';

export interface DeviceOptions {
  brokerUrl: string;
  intervalMs: number;
  reconnectMs: number;
  dropProbability: number;
  alarmProbability: number;
  batteryDrainPerTick: number;
}

export class Device {
  private readonly state: ProfileState;
  private client: mqtt.MqttClient | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private started = false;
  private stopping = false;
  private sentCount = 0;
  private readonly statusTopic: string;

  constructor(
    readonly serialNumber: string,
    private readonly options: DeviceOptions,
    private readonly random: Random,
    private readonly profile: DeviceProfile,
  ) {
    this.state = profile.createInitialState(serialNumber);
    this.statusTopic = `${profile.topicPrefix}/${serialNumber}/status`;
  }

  start(): void {
    if (this.started || this.stopping) return;
    this.started = true;

    const client = mqtt.connect(this.options.brokerUrl, {
      clientId: `fleet-${this.serialNumber}`,
      reconnectPeriod: this.options.reconnectMs,
      will: { topic: this.statusTopic, payload: 'offline', qos: 1, retain: true },
    });
    this.client = client;

    client.on('connect', () => {
      if (this.stopping) return;
      client.publish(this.statusTopic, 'online', { qos: 1, retain: true }, (error) => {
        if (error) console.error(`${this.serialNumber}: online durumu yayınlanamadı:`, error.message);
        else console.log(`${this.serialNumber} MQTT bağlantısı başarılı`);
      });
    });
    client.on('error', (error: Error) => {
      if (!this.stopping) console.error(`${this.serialNumber} MQTT hatası:`, error.message);
    });

    this.timer = setInterval(() => this.tick(), this.options.intervalMs);
  }

  private tick(): void {
    this.profile.updateState(
      this.state,
      this.options.batteryDrainPerTick,
      this.options.alarmProbability,
      this.random,
    );

    if (this.state.battery === 0) {
      console.log(`${this.serialNumber}: batarya bitti, cihaz kapatılıyor`);
      void this.stop();
      return;
    }

    const client = this.client;
    if (!client?.connected || this.stopping) return;

    if (this.random() < this.options.dropProbability) {
      console.log(`${this.serialNumber}: beklenmedik bağlantı kesintisi simüle edildi`);
      client.stream.destroy();
      return;
    }

    const topic = `${this.profile.topicPrefix}/${this.serialNumber}/telemetry`;
    client.publish(topic, JSON.stringify(this.profile.toPayload(this.state)), { qos: 0 }, (error) => {
      if (error) console.error(`${this.serialNumber}: telemetri hatası:`, error.message);
      else this.sentCount += 1;
    });
  }

  get online(): boolean {
    return this.client?.connected ?? false;
  }

  get messagesSent(): number {
    return this.sentCount;
  }

  get alarmActive(): boolean {
    return this.state.alarmActive;
  }

  get lowBattery(): boolean {
    return this.state.lowBattery;
  }

  async stop(): Promise<void> {
    if (this.stopping) return;
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    const client = this.client;
    if (!client) return;

    await new Promise<void>((resolve) => {
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(deadline);
        console.log(`${this.serialNumber} bağlantısı kapatıldı`);
        resolve();
      };
      const deadline = setTimeout(() => client.end(true, done), 3000);

      if (client.connected) {
        client.publish(this.statusTopic, 'offline', { qos: 1, retain: true }, (error) => {
          if (finished) return;
          if (error) console.error(`${this.serialNumber}: offline durumu yayınlanamadı:`, error.message);
          client.end(false, done);
        });
      } else {
        client.end(true, done);
      }
    });
  }
}
