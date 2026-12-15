const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { setTimeout: sleep } = require('node:timers/promises');

async function run() {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      recordVideo: { dir: '/tmp/demo', size: { width: 1440, height: 900 } },
    });
    await page.goto('http://127.0.0.1:8080');
    await page.waitForFunction(() => document.querySelector('#online').textContent === '55');
    const summary = await (await fetch('http://127.0.0.1:8080/api/fleet/summary')).json();
    assert.equal(summary.unregistered, 5);
    await sleep(1200);
    await page.fill('#serialNumber', 'SIM-0001');
    const row = page.locator('tbody tr:visible');
    assert.equal(await row.count(), 1);
    const url = process.env.REGISTRY_URL + '/devices';
    const [device] = await (await fetch(url + '?serialNumber=SIM-0001')).json();
    const response = await fetch(url + '/' + device.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'MAINTENANCE' }),
    });
    assert.equal(response.status, 200);
    await row.getByText('MAINTENANCE').waitFor({ timeout: 12000 });
    assert.equal(await page.inputValue('#serialNumber'), 'SIM-0001');
    await sleep(1800);
    const start = Date.now();
    process.kill(Number(readFileSync('/tmp/stage4-sim.pid', 'utf8')), 'SIGTERM');
    await row.getByText('Offline').waitFor({ timeout: 30000 });
    console.log('SIM-0001 offline ms', Date.now() - start);
    await sleep(2000);
    await page.context().close();
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
