import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { Problem } from './author.mjs';
import { workspace } from './workspace.mjs';
import { sites } from './sites.mjs';

const files = new Map([['/', ['index.html', 'text/html']], ['/app.js', ['app.js', 'text/javascript']],
  ['/guided.js', ['guided.js', 'text/javascript']],
  ['/site.css', ['site.css', 'text/css']]]);

export async function serve(root, options) {
  return listen(workspace(root, { allowDiscovery: true, ...options }));
}

// Share the same authenticated local transport with the author-only study.
export async function listen(handle) {
  const access = randomBytes(32).toString('hex');
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'");
    const host = '127.0.0.1:' + server.address().port;
    const deny = () => { res.writeHead(403); res.end(); };
    if (req.headers.host !== host) return deny();
    try {
      if (req.method === 'GET' && files.has(req.url)) {
        const [name, type] = files.get(req.url);
        res.setHeader('Content-Type', type + '; charset=utf-8');
        return res.end(readFileSync(new URL(name, import.meta.url)));
      }
      if (req.method !== 'POST' || !/^\/api\/[a-z]+$/.test(req.url) ||
          req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json' ||
          req.headers['x-workspace'] !== access) return deny();
      const length = Number(req.headers['content-length']);
      if (!(length > 0 && length <= 32768)) return deny();
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const operation = ['/api/visitallow', '/api/providersend', '/api/exploreallow', '/api/explorefilter', '/api/exploreanswer', '/api/explorefollow']
        .includes(req.url) && new AbortController();
      if (operation) res.once('close', () => { if (!res.writableEnded) operation.abort(); });
      const response = await handle(req.url.slice(5), JSON.parse(Buffer.concat(chunks)), operation?.signal);
      if (req.url === '/api/download') {
        res.setHeader('Content-Disposition', 'attachment; filename="' + response.filename + '"');
        res.setHeader('Content-Type', 'application/zip');
        return res.end(response.bytes);
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(response));
    } catch (error) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(error instanceof Problem ? { error: error.message, field: error.field, step: error.step } :
        { error: 'This action could not be verified. Check Saved journeys before trying again or ask your operator to check setup.' }));
    }
  });
  server.once('close', () => handle.close?.());
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/#' + access };
}

if (import.meta.main) {
  const { A11YQUEST_HOME, A11YQUEST_SITES, A11YQUEST_BINDINGS } = process.env;
  let config = {};
  if (A11YQUEST_SITES) {
    try { config = JSON.parse(readFileSync(A11YQUEST_SITES)); }
    catch { throw new Error('Check the private sites configuration file.'); }
  }
  const prepared = [...sites, ...(config.sites ?? [])];
  if (new Set(prepared.map(s => s.url)).size !== prepared.length) throw new Error('Use distinct starting addresses.');
  const { url } = await serve(resolve(A11YQUEST_HOME || join(homedir(), '.a11yquest')), {
    prepared, guestMode: config.guestMode, stylesheetRules: config.stylesheetRules, menuDataRule: config.menuDataRule,
    project: config.project, bindings: A11YQUEST_BINDINGS && resolve(A11YQUEST_BINDINGS),
    provider: process.env.A11YQUEST_PROVIDER,
  });
  console.log('Open this private link on this computer. Keep it out of messages and recordings.\n' + url);
}
