import 'dotenv/config';
import { simulatorConfig, serialNumber } from './config';
import { Fleet } from './fleet';
import { profileFor } from './profiles';

const config = simulatorConfig(process.argv.slice(2), process.env);
console.log(`[sim] seed=${config.seed}`);
const fleet = new Fleet(config);
for (let i = 1; i <= config.devices; i++) {
  fleet.addDevice(serialNumber(i), profileFor(i, config.profile));
}
fleet.start();

let shuttingDown = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} alındı, filo kapatılıyor...`);
    void fleet.stop().catch((error: unknown) => {
      console.error('Filo kapatma hatası:', error);
      process.exitCode = 1;
    });
  });
}
