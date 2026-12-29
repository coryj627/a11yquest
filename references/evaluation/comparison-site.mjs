// Opt-in trusted local builds only. Run Next in a child with a disposable
// working directory and a stripped environment. No application source edits.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readdirSync } from 'node:fs';
import { once } from 'node:events';
import { imageName, raster, routeAllowed } from './first-party.mjs';

if (!process.send || !process.connected) throw Error('Start via the comparison trial');
process.once('disconnect', () => process.exit(0));
const next = createRequire(process.cwd() + '/package.json')('next');
const app = next({ dev: false, dir: process.cwd(), hostname: '127.0.0.1' });
const handle = app.getRequestHandler();
// Server-side fixture boundary only. No manifest or path list crosses
// to the controller. Never forward to a handler for an unknown endpoint.
const routes = new Set(['/']);
for (const file of readdirSync('.next/server/app', { recursive: true })) {
  if (!/^[a-z-]+(?:\/[a-z-]+)?\.html$/.test(file) || file === 'index.html') continue;
  const path = '/' + file.slice(0, -5);
  const parent = path.slice(0, path.lastIndexOf('/')) || '/';
  if (routeAllowed(parent) && routeAllowed(path, parent)) routes.add(path);
}
const assets = new Set(readdirSync('.next/static', { recursive: true })
  .filter(file => /^(?:chunks\/[\w-]+\.(?:js|css)|media\/[\w.-]+\.woff2)$/.test(file))
  .map(file => '/_next/static/' + file));

function allowed({ method, headers, url }) {
  if (method !== 'GET' || headers.host !== host || headers.cookie || headers.authorization ||
      headers['next-action'] || headers['transfer-encoding'] || headers['content-length']) return false;
  if (url === '/' || assets.has(url)) return true;
  if (url.length <= 256 && raster.test(url)) {
    try { imageName(url); } catch { return false; }
    return existsSync('public' + new URLSearchParams(url.split('?')[1]).get('url'));
  }
  const [path, query, ...rest] = url.split('?');
  return headers.rsc === '1' && headers['next-router-prefetch'] === '1' && routes.has(path) &&
    !rest.length && /^_rsc=[A-Za-z0-9_-]{16}$/.test(query);
}

await app.prepare();
const server = createServer((req, res) => {
  if (!allowed(req)) return res.writeHead(403).end();
  handle(req, res);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const { address, port } = server.address();
const host = address + ':' + port;
process.send('http://' + host);
