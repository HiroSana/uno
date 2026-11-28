import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { SqliteRoomStore } from './sqlite-store.ts';
import { createApiHandler } from './api.ts';

export interface DevApiOptions { databasePath?: string }
export interface DevApiMiddleware {
  (request: IncomingMessage, response: ServerResponse, next: () => void): void;
  close(): void;
}
/** Call once in Vite's configureServer. SQLite persists across local preview restarts. */
export function createDevApiMiddleware(options: DevApiOptions = {}): DevApiMiddleware {
  const filename = options.databasePath ?? resolve(process.cwd(), '.sites-runtime/rooms.sqlite');
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const store = new SqliteRoomStore(filename);
  store.migrate();
  const handler = createApiHandler(store);
  const middleware = ((req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/')) { next(); return; }
    void (async () => {
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of req) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > 16_384) {
          res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ error: 'Yêu cầu quá lớn.', code: 'BODY_TOO_LARGE' }));
          return;
        }
        chunks.push(bytes);
      }
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
      const protocol = (headers.get('x-forwarded-proto') || 'http').split(',')[0].trim();
      const host = (headers.get('x-forwarded-host') || headers.get('host') || 'localhost').split(',')[0].trim();
      const request = new Request(`${protocol === 'https' ? 'https' : 'http'}://${host}${req.url}`, {
        method: req.method,
        headers,
        ...(req.method !== 'GET' && req.method !== 'HEAD' ? { body: Buffer.concat(chunks) } : {}),
      });
      const result = await handler(request);
      result.headers.forEach((value, key) => res.setHeader(key, value));
      res.statusCode = result.status;
      res.end(Buffer.from(await result.arrayBuffer()));
    })().catch(() => {
      if (res.headersSent) { res.end(); return; }
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error: 'Máy chủ xem trước chưa xử lý được yêu cầu.', code: 'DEV_SERVER_ERROR' }));
    });
  }) as DevApiMiddleware;
  middleware.close = () => store.close();
  return middleware;
}
