import { createApiHandler } from './api.ts';
import { D1RoomStore } from './d1-store.ts';
import type { D1Database } from './d1-store.ts';

export interface EmbeddedAsset { body: string; contentType: string }
export interface WorkerEnvironment { DB?: D1Database }
export function createWorker(assets: Record<string, EmbeddedAsset>) {
  return {
    async fetch(request: Request, env: WorkerEnvironment): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/api/')) {
        if (!env.DB) return new Response(JSON.stringify({ error: 'Kho lưu phòng chưa được kết nối. Hãy thử lại sau.', code: 'DATABASE_UNAVAILABLE' }), { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
        return createApiHandler(new D1RoomStore(env.DB))(request);
      }
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
      let path: string;
      try { path = decodeURIComponent(url.pathname); }
      catch { return new Response('Bad request', { status: 400 }); }
      const asset = assets[path] ?? ((path === '/' || !path.split('/').at(-1)?.includes('.')) ? assets['/index.html'] : undefined);
      if (!asset) return new Response('Not found', { status: 404 });
      const headers = {
        'Content-Type': asset.contentType,
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      };
      const bytes = request.method === 'HEAD' ? null : Uint8Array.from(atob(asset.body), c => c.charCodeAt(0));
      return new Response(bytes, { headers });
    },
  };
}
