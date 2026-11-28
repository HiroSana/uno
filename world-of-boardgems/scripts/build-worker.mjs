/** Run after the normal Vite build. Only generated deployment output is changed. */
import { build } from 'esbuild';
import { readFile, readdir, mkdir, writeFile, cp } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const manifest = JSON.parse(await readFile(join(root, '.openai/hosting.json'), 'utf8'));
if (!manifest.project_id) throw new Error('Keep the registered Site project_id before building the Worker.');
if (manifest.static) throw new Error('Root must review the Worker migration and remove static from the source manifest before this build.');
if (manifest.d1 !== 'DB') throw new Error('Declare d1: "DB" before building online rooms; the Worker reads env.DB.');
await readFile(join(dist, 'index.html'));
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};
const assets = {};
async function collect(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || (!prefix && entry.name === 'server')) continue;
    const relative = `${prefix}/${entry.name}`;
    const filename = join(directory, entry.name);
    if (entry.isDirectory()) await collect(filename, relative);
    else if (entry.isFile() && !entry.name.endsWith('.map')) {
      assets[relative] = { body: (await readFile(filename)).toString('base64'), contentType: types[extname(entry.name)] || 'application/octet-stream' };
    }
  }
}
await collect(dist);
await mkdir(join(dist, 'server'), { recursive: true });
await build({
  stdin: { contents: `import { createWorker } from './src/server/worker.ts';\nexport default createWorker(${JSON.stringify(assets)});\n`, resolveDir: root, sourcefile: 'embedded-worker.ts', loader: 'ts' },
  outfile: join(dist, 'server/index.js'), bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true,
  sourcemap: false, legalComments: 'none', logLevel: 'warning',
});
await mkdir(join(dist, '.openai'), { recursive: true });
await writeFile(join(dist, '.openai/hosting.json'), `${JSON.stringify(manifest, null, 2)}\n`);
await cp(join(root, 'drizzle'), join(dist, '.openai/drizzle'), { recursive: true });
console.log(`Worker built with ${Object.keys(assets).length} embedded assets; source manifest identity preserved.`);
