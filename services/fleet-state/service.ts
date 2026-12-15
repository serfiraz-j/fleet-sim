import type Redis from 'ioredis';
import { parseMessage } from './schemas';
import { RegistryClient } from './registry';

export interface StateOptions {
  offlineAfterSeconds: number;
  registrySyncSeconds: number;
  now?: () => number;
  log?: Pick<Console, 'warn' | 'error' | 'info'>;
}

export class FleetStateService {
  private readonly inFlight = new Set<string>();
  private readonly now: () => number;
  private readonly log: Pick<Console, 'warn' | 'error' | 'info'>;

  constructor(
    private readonly redis: Redis,
    private readonly registry: RegistryClient,
    private readonly options: StateOptions,
  ) {
    this.now = options.now ?? Date.now;
    this.log = options.log ?? console;
  }

  async handleMessage(topic: string, bytes: Buffer | string): Promise<void> {
    const message = parseMessage(topic, bytes);
    if (!message) {
      this.log.warn(`Geçersiz MQTT mesajı atlandı: ${topic}`);
      return;
    }

    const key = `device:${message.serial}`;
    const observedAt = new Date(this.now()).toISOString();
    try {
      await this.redis.sadd('devices', message.serial);
      if (message.kind === 'status') {
        await this.redis.hset(key, {
          family: message.family,
          connection: message.connection,
          ...(message.connection === 'online' ? { lastSeen: observedAt } : {}),
        });
      } else {
        await this.redis.hset(key, {
          family: message.family,
          connection: 'online',
          battery: String(message.battery),
          lastSeen: observedAt,
          lowBattery: String(message.lowBattery),
          alarmActive: String(message.alarm !== undefined),
          ...(message.alarm === undefined ? {} : { lastAlarm: JSON.stringify(message.alarm) }),
        });
      }

      await this.handleRegistry(
        message.serial,
        message.kind === 'telemetry' ? { battery: message.battery, lastSeen: observedAt } : null,
      );
    } catch (error) {
      this.log.error(`Fleet State mesaj hatası: ${message.serial}`, error);
    }
  }

  private async handleRegistry(serial: string, telemetry: { battery: number; lastSeen: string } | null): Promise<void> {
    if (this.inFlight.has(serial)) return;
    this.inFlight.add(serial);
    try {
      const key = `device:${serial}`;
      const cacheKey = `registry:id:${serial}`;
      let cachedId = await this.redis.get(cacheKey);
      const checked = await this.redis.get(`registry:checked:${serial}`);
      let status: string | undefined;

      if (!checked) {
        try {
          const device = await this.registry.lookup(serial);
          await this.redis.set(`registry:checked:${serial}`, '1', 'EX', 30);
          if (device === null) {
            await this.redis.del(cacheKey);
            await this.redis.hset(key, { registered: 'false', lifecycleStatus: '' });
            this.log.warn(`Kayıtsız cihaz: ${serial}`);
            cachedId = null;
          } else {
            cachedId = String(device.id);
            status = device.status;
            await this.redis.set(cacheKey, cachedId);
            await this.redis.hset(key, { registered: 'true', lifecycleStatus: status });
          }
        } catch (error) {
          await this.redis.set(`registry:checked:${serial}`, '1', 'EX', 5);
          this.log.error(`Registry erişilemedi: ${serial}`, error);
          if (!cachedId) await this.redis.hset(key, 'registered', 'unknown');
        }
      }

      if (!cachedId) return;
      if (status === undefined) {
        const state = await this.redis.hgetall(key);
        status = state.lifecycleStatus;
      }
      if (status === 'DECOMMISSIONED' && telemetry) {
        const first = await this.redis.set(`registry:anomaly:${serial}`, '1', 'EX', 30, 'NX');
        if (first === 'OK') this.log.warn(`DECOMMISSIONED cihaz telemetri gönderdi: ${serial}`);
      }
      if (!telemetry) return;

      const lockKey = `registry:sync:${serial}`;
      const acquired = await this.redis.set(lockKey, '1', 'EX', this.options.registrySyncSeconds, 'NX');
      if (acquired !== 'OK') return;
      try {
        await this.registry.sync(Number(cachedId), telemetry.battery, telemetry.lastSeen);
      } catch (error) {
        await this.redis.del(lockKey);
        await this.redis.set(lockKey, '1', 'EX', 5);
        this.log.error(`Registry güncellenemedi: ${serial}`, error);
      }
    } finally {
      this.inFlight.delete(serial);
    }
  }

  async markOffline(): Promise<void> {
    try {
      const serials = await this.redis.smembers('devices');
      const cutoff = this.now() - this.options.offlineAfterSeconds * 1000;
      for (const serial of serials) {
        const key = `device:${serial}`;
        const state = await this.redis.hgetall(key);
        if (state.connection !== 'online') continue;
        const seen = Date.parse(state.lastSeen ?? '');
        if (!Number.isFinite(seen) || seen < cutoff) {
          await this.redis.hset(key, 'connection', 'offline');
        }
      }
    } catch (error) {
      this.log.error('Offline kontrolü başarısız', error);
    }
  }
}
