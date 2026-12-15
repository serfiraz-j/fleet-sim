import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type Redis from 'ioredis';
import { liveState, registry, snapshot } from './fleet';

const assets = new Map([
  ['/', ['index.html', 'text/html'] as const],
  ['/style.css', ['style.css', 'text/css'] as const],
  ['/app.js', ['app.js', 'text/javascript'] as const],
]);

export function startServer(redis: Redis, url: string, port: number) {
  const reader = redis.duplicate({ enableOfflineQueue: false, commandTimeout: 2000, maxRetriesPerRequest: 1 });
  reader.on('error', (error) => console.error('Redis okuma hatası:', error.message));
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'");
    const path = req.url?.split('?')[0] ?? '';
    try {
      if (req.method !== 'GET') return res.writeHead(405).end();
      const asset = assets.get(path);
      if (asset) {
        const body = await readFile(join(__dirname, 'public', asset[0]));
        return res.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8' }).end(body);
      }
      if (path !== '/api/fleet' && path !== '/api/fleet/summary') return res.writeHead(404).end();
      const [devices, live] = await Promise.all([registry(url).catch(() => null), liveState(reader).catch(() => null)]);
      const data = snapshot(devices, live);
      res.writeHead(devices || live ? 200 : 503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(path === '/api/fleet' ? data : { ...data.summary, sources: data.sources }));
    } catch (error) {
      console.error(error);
      res.writeHead(500).end();
    }
  });
  server.on('close', () => reader.disconnect());
  return server.listen(port);
}
