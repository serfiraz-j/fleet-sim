import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'vitest';
import { seedDevices } from '../src/seed';

test('seed makes real HTTP POST requests and is idempotent', async () => {
  const existing = new Set<string>();
  const server = createServer(async (request, response) => {
    assert.equal(request.method, 'POST');
    assert.equal(request.url, '/devices');
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
      serialNumber: string;
      name: string;
      status: string;
    };
    assert.equal(input.status, 'ACTIVE');
    assert.ok(input.name.includes(input.serialNumber));
    const isDuplicate = existing.has(input.serialNumber);
    existing.add(input.serialNumber);
    response.setHeader('Content-Type', 'application/json');
    response.writeHead(isDuplicate ? 409 : 201);
    response.end(JSON.stringify(isDuplicate ? { error: { code: 'DUPLICATE_SERIAL_NUMBER' } } : { id: existing.size }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No server port');
    const url = `http://127.0.0.1:${address.port}`;
    const first = await seedDevices(50, url);
    const second = await seedDevices(50, url);
    assert.deepEqual(first, { created: 50, existing: 0, errors: 0 });
    assert.deepEqual(second, { created: 0, existing: 50, errors: 0 });
  } finally {
    server.close();
    await once(server, 'close');
  }
});
