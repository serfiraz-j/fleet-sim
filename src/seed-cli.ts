import 'dotenv/config';
import { deviceCount } from './config';
import { seedDevices } from './seed';

async function main(): Promise<void> {
  const registryUrl = process.env.REGISTRY_URL;
  if (!registryUrl) throw new Error('REGISTRY_URL .env dosyasında tanımlı değil');
  const count = deviceCount(process.argv.slice(2), process.env);
  const result = await seedDevices(count, registryUrl);
  console.log(`[seed] yeni=${result.created} zatenKayıtlı=${result.existing} hata=${result.errors}`);
  if (result.errors > 0) process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error('[seed] çalıştırma hatası:', error);
  process.exitCode = 1;
});
