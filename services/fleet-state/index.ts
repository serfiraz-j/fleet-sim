import { startServer } from './http';
import 'dotenv/config';
import mqtt from 'mqtt';
import Redis from 'ioredis';
import { RegistryClient } from './registry';
import { FleetStateService } from './service';

function positiveSeconds(key: string, fallback: number): number {
  const raw = process.env[key] ?? String(fallback);
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${key} pozitif tam sayı olmalı`);
  return value;
}

async function main(): Promise<void> {
  const brokerUrl = process.env.BROKER_URL;
  const redisUrl = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
  const registryUrl = process.env.REGISTRY_URL;
  if (!brokerUrl || !registryUrl) throw new Error('BROKER_URL ve REGISTRY_URL gerekli');

  const redis = new Redis(redisUrl, { maxRetriesPerRequest: null });
  redis.on('error', (error) => console.error('Redis hatası:', error.message));
  const service = new FleetStateService(redis, new RegistryClient(registryUrl), {
    offlineAfterSeconds: positiveSeconds('OFFLINE_AFTER_SECONDS', 30),
    registrySyncSeconds: positiveSeconds('REGISTRY_SYNC_SECONDS', 30),
  });

  const server = startServer(redis, registryUrl, positiveSeconds('FLEET_PORT', 8080));
  const client = mqtt.connect(brokerUrl, { reconnectPeriod: 3000, clientId: 'fleet-state-service' });
  client.on('connect', () => {
    client.subscribe(['sim/+/+/telemetry', 'sim/+/+/status'], { qos: 1 }, (error) => {
      if (error) console.error('MQTT abonelik hatası:', error);
      else console.log('Fleet State MQTT aboneliği hazır');
    });
  });
  client.on('error', (error) => console.error('MQTT hatası:', error.message));
  client.on('message', (topic, payload) => {
    void service.handleMessage(topic, payload);
  });

  const sweepTimer = setInterval(() => {
    void service.markOffline();
  }, 1000);
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    clearInterval(sweepTimer);
    server.close();
    await new Promise<void>((resolve) => client.end(true, () => resolve()));
    try {
      await redis.quit();
    } catch {
      redis.disconnect();
    }
    console.log('Fleet State kapatıldı');
  };
  process.on('SIGINT', () => {
    void stop();
  });
  process.on('SIGTERM', () => {
    void stop();
  });
}

void main().catch((error: unknown) => {
  console.error('Fleet State başlatılamadı:', error);
  process.exitCode = 1;
});
