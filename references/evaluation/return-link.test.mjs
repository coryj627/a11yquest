// Synthetic outcomes. No web server, application build or live network.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint, isolated } from './application-runtime.mjs';
import { virtual } from './comparison-browser.mjs';
import { returnLink } from './return-link.mjs';
import { receipt } from './on-demand-guest.mjs';
import { observed } from './on-demand-lab.mjs';
import { routerRequest } from './public-requirements.mjs';
import { witnessReturn } from './return-witness.mjs';

const task = { label: 'News', path: '/news', heading: 'Daily news', header: false };
const anchor = '<a href="/">Home</a>';

test('only one real, visible and unambiguous link back to the start supplies evidence',
  { skip: !process.env.A11YQUEST_TEST_SECCOMP }, async t => {
    await isolated(chromium, false, async (context, page) => {
      let requests = 0;
      const dest = virtual + task.path;
      await context.route('**/*', route => {
        if (++requests !== 1 || route.request().url() !== dest) return route.abort();
        return route.fulfill({ contentType: 'text/html', body: '<h1>Daily news</h1><main></main>' });
      });
      await page.goto(dest);
      const session = await context.newCDPSession(page);
      await session.send('Page.enable');
      const observe = () => returnLink(page, session, virtual, task);
      const render = markup => page.locator('main').evaluate((main, html) => { main.innerHTML = html; }, markup);
      await page.addScriptTag({ content: 'const other={href:"/"}; function unused(){return ' + JSON.stringify(anchor) + ';}' });
      await assert.rejects(observe());
      await render(anchor);
      const proof = await observe();
      assert.match(proof, /^[a-f0-9]{64}$/);
      assert.equal(await observe(), proof);
      await render(anchor.replace('Home', 'Start'));
      assert.notEqual(await observe(), proof);
      for (const [name, markup] of Object.entries({
        duplicate: anchor + anchor, hidden: anchor.replace('<a', '<a hidden'),
        transparent: anchor.replace('<a', '<a style="opacity:0"'), inert: '<div inert>' + anchor + '</div>',
        'wrong destination': '<a href="/other">Home</a>', query: '<a href="/?x">Home</a>',
        'new window': '<a target="_blank" href="/">Home</a>', 'protected label': '<a href="/">Buy now</a>',
        download: '<a download href="/">Home</a>', ping: '<a ping="/extra" href="/">Home</a>',
        'simulated role': '<div role="link">Home</div>', 'wrong name': '<a href="/" aria-label="Log out">Home</a>',
        'covered link': anchor + '<div style="position:fixed;inset:0"></div>',
        'unused template': '<template>' + anchor + '</template>', 'foreign base': '<base href="https://outside.invalid">' + anchor,
      })) {
        await t.test(name, async () => {
          await render(markup);
          await assert.rejects(observe());
        });
      }
      await render(anchor);
      await page.getByRole('heading').evaluate(el => { el.textContent = 'Wrong'; });
      await assert.rejects(observe());
      assert.equal(requests, 1);
      assert.equal(page.url(), dest);
    });
  });

// An independent mini-router. The approved click changes history and
// the page. The second link must never be activated or leave the browser.
function snapshot(content, path = '/') {
  const source = task.path;
  const { path: url } = routerRequest(source, path, '/_tree');
  const headers = { rsc: '1', 'next-router-prefetch': '1', 'next-router-segment-prefetch': '/_tree', 'next-url': source };
  const html = `<!doctype html><h1>Index</h1><a href="${source}">News</a><script>
    history.replaceState({}, '', '/');
    const unrelated = { href: '/' };
    function unused() { return '${anchor}'; }
    document.querySelector('a').onclick = e => {
      e.preventDefault();
      history.pushState({}, '', '${source}');
      document.body.innerHTML = ${JSON.stringify('<h1>Daily news</h1>' + content)};
      fetch(${JSON.stringify(url)}, { headers: ${JSON.stringify(headers)} });
    };
  </script>`;
  const key = fingerprint({ source: '/', path: '/', type: 'document' });
  const fields = { 'content-type': 'text/html' };
  const body = Buffer.from(html);
  const files = new Map([[key, { headers: fields, data: body.toString('base64') }]]);
  return { files, checkpoint: { required: fingerprint([key]), receipts: fingerprint([[key, receipt(key, fields, body)]]) } };
}

test('a held prefetch alone cannot supply a return link and a link cannot change the requested resource',
  { skip: !process.env.A11YQUEST_TEST_SECCOMP, timeout: 45000 }, async () => {
    const options = { height: 800, input: 'keyboard', task, external: null };
    const inspect = ({ files, checkpoint }) => observed(0, () => witnessReturn(files, checkpoint, options));
    const good = snapshot(anchor);
    const first = await inspect(good);
    assert.match(first, /^[a-f0-9]{64}$/);
    assert.equal(await inspect(good), first);
    assert.notEqual(await inspect(snapshot(anchor.replace('Home', 'Start'))), first);
    await assert.rejects(inspect(snapshot('')));
    await assert.rejects(inspect(snapshot(anchor + anchor)));
    await assert.rejects(inspect(snapshot('<a href="/other">Home</a>')));
    await assert.rejects(inspect(snapshot(anchor, '/other')), /Refused fetch/);
    await assert.rejects(inspect({ ...good, checkpoint: { ...good.checkpoint, receipts: 'changed' } }));
    await assert.rejects(inspect({ ...good, files: new Map() }));
  });
