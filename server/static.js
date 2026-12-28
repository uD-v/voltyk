import { readdirSync, readFileSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

// Файли читаються один раз під час старту: шляхи із запиту ніколи не торкаються диска.
export function loadStatic(root) {
  const files = new Map();
  for (const e of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !MIME[extname(e.name)]) continue;
    const p = join(e.parentPath, e.name), body = readFileSync(p), url = '/' + relative(root, p).split(sep).join('/');
    files.set(url, { body, type: MIME[extname(e.name)], etag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"`, cache: /^\/(fonts|vendor)\//.test(url) ? 'public, max-age=2592000' : 'no-cache' });
  }
  return files;
}
