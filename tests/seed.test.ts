import assert from 'node:assert/strict';
import { test } from 'vitest';
import { seedDevices } from '../src/seed';

const duplicate = { error: { code: 'DUPLICATE_SERIAL_NUMBER', statusCode: 409 } };

test('seed handles 201 and known duplicate 409 idempotently', async () => {
  const seen = new Set<string>();
  const fakeFetch = async (_url: string, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init?.body)) as { serialNumber: string; name: string; status: string };
    assert.match(body.serialNumber, /^SIM-\d{4}$/);
    assert.equal(body.status, 'ACTIVE');
    if (seen.has(body.serialNumber)) return Response.json(duplicate, { status: 409 });
    seen.add(body.serialNumber);
    return Response.json({ id: seen.size }, { status: 201 });
  };
  const first = await seedDevices(50, 'http://localhost:3000', fakeFetch as typeof fetch);
  const second = await seedDevices(50, 'http://localhost:3000', fakeFetch as typeof fetch);
  assert.deepEqual(first, { created: 50, existing: 0, errors: 0 });
  assert.deepEqual(second, { created: 0, existing: 50, errors: 0 });
});

test('seed distinguishes 400, 500, unknown 409 and unavailable API', async () => {
  let index = 0;
  const fakeFetch = async (): Promise<Response> => {
    index++;
    if (index === 1) return Response.json({}, { status: 400 });
    if (index === 2) return Response.json({}, { status: 500 });
    if (index === 3) return Response.json({ error: { code: 'OTHER_CONFLICT' } }, { status: 409 });
    throw new Error('ECONNREFUSED');
  };
  const result = await seedDevices(4, 'http://localhost:3000', fakeFetch as typeof fetch);
  assert.deepEqual(result, { created: 0, existing: 0, errors: 4 });
});
