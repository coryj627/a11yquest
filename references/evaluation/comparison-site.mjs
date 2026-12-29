// Opt-in trusted owner build only. Run Next in a child with a disposable
// working directory and a stripped environment. No application source edits.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { once } from 'node:events';

if (!process.send || !process.connected) throw Error('Start via the comparison trial');
process.once('disconnect', () => process.exit(0));
const next = createRequire(process.cwd() + '/package.json')('next');
const app = next({ dev: false, dir: process.cwd(), hostname: '127.0.0.1' });
const handle = app.getRequestHandler();
const routes = new Set(['/', '/blog', '/stats', '/outreach', '/shop', ...readdirSync('.next/server/app/blog')
  .filter(file => /^[a-z-]+\.html$/.test(file)).map(file => '/blog/' + file.slice(0, -5))]);
const assets = new Set(['chunks', 'media'].flatMap(dir => readdirSync('.next/static/' + dir)
  .filter(file => /^[\w.-]+\.(?:woff2|js|css)$/.test(file)).map(file => '/_next/static/' + dir + '/' + file)));

function allowed({ method, headers, url }) {
  if (method !== 'GET' || headers.host !== host || headers.cookie || headers.authorization ||
      headers['next-action'] || headers['transfer-encoding'] || headers['content-length']) return false;
  if (url === '/' || assets.has(url)) return true;
  if (/^\/_next\/image\?url=%2Fassets%2Fimages%2Fgallery%2F(?:city-deluge|supercell-plains|mountain-lightning)\.png&w=1080&q=75$/.test(url)) return true;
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
