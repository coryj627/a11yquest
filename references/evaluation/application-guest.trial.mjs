import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { extract, temporary } from '../playwright/zip.mjs';
import { preview } from './application-guest.mjs';
import { application, guest } from './application-runtime.mjs';

const start = 'https://atlas.example.org/';
const assets = 'https://static.example.org/';
const brief = 'Go to Guides, find Alpine Trails and open the article.';
const extended = 'Go to Guides\nOpen Alpine Trails\nActivate Preview Dialog';
const isolated = { skip: !process.env.A11YQUEST_TEST_SECCOMP };

// The first link needs two modules, data and a cross-origin stylesheet.
// The last button requires a script and moves focus inside a real modal.
function inventory(extra = '') {
  const policy = "default-src 'self'; style-src https://static.example.org; object-src 'none'";
  const document = (path, body) => ({
    url: start + path, type: 'document', policy,
    body: '<!doctype html><html lang="en"><title>Field atlas</title><main>' + body + '</main></html>',
  });
  return [
    document('', `<link rel="stylesheet" href="${assets}layout.css"><h1>Atlas</h1>
      <nav hidden></nav><script type="module" src="/app.js"></script>`),
    { url: assets + 'layout.css', type: 'stylesheet', body: '.ready nav[hidden] { display: block }' },
    { url: start + 'app.js', type: 'script', body: `
      if (localStorage.length || sessionStorage.length || document.cookie) throw Error('Used profile');
      localStorage.setItem('atlas', 'fresh');
      const { mount } = await import('./navigation.js');
      const { label } = await (await fetch('/content.json')).json();
      // render asynchronously, after the document load event
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      mount(label);
      ${extra}` },
    { url: start + 'navigation.js', type: 'script', body: `
      export function mount(label) {
        const link = document.createElement('a');
        link.href = '/guides';
        link.textContent = label;
        document.querySelector('nav').append(link);
        document.body.classList.add('ready');
      }` },
    { url: start + 'content.json', type: 'fetch', body: '{"label":"Guides"}' },
    document('guides', '<h1>Guides</h1><a href="/trails">Alpine Trails</a>'),
    document('trails', `<h1>Alpine Trails</h1>
      <button type="button" aria-controls="detail" aria-haspopup="dialog">Preview Dialog</button>
      <dialog id="detail" aria-label="Trail map"><button type="button">Close</button></dialog>
      <script src="/detail.js"></script>`),
    { url: start + 'detail.js', type: 'script', body: `
      document.querySelector('button').onclick = () => {
        const modal = document.querySelector('dialog');
        if (matchMedia('(max-width: 400px)').matches) modal.setAttribute('aria-label', 'Region map');
        if (localStorage.getItem('atlas') === 'fresh') modal.showModal();
      };` },
  ];
}

async function explore(responses, instructions = extended) {
  const review = preview(start, instructions, responses);
  const result = await review.explore(review.key);
  await assert.rejects(review.explore(review.key), /Review required/);
  return result;
}

test('operator review rejects changed inventory, wrong grants and consequential actions', async () => {
  const files = inventory();
  assert.throws(() => application(start, Array(65).fill(files[0])), /Inventory limit/);
  const large = Array.from({ length: 7 }, (_, n) => ({ ...files[0], url: start + n, body: 'x'.repeat(2 ** 21) }));
  assert.throws(() => application(start, large), /Response limit/);
  const review = preview(start, brief, files);
  await assert.rejects(review.explore(''), /Review required/);
  await assert.rejects(review.explore(preview(start, brief, files).key), /Review required/);
  files[0].body += ' ';
  await assert.rejects(review.explore(review.key), /Review required/);
  for (const text of ['Activate Submit', 'Go to Checkout', 'Open Delete', 'Open Guides\nActivate Buy']) {
    assert.throws(() => preview(start, text, files), /Outside application journey/);
  }
  for (const change of [{ url: start + 'checkout' }, { url: assets + 'page' }, { url: start + 'guides' },
    { body: 'x'.repeat(2 ** 21 + 1) }, { policy: 'x\r\n' }, { headers: {} }]) {
    assert.throws(() => application(start, [...files, { ...files[0], url: start + 'other', ...change }]));
  }
});

test('exploration verifies both destinations, CSS, JS and focused modal', isolated, async t => {
  const result = await explore(inventory());
  assert.deepEqual(result.steps.map(step => step.shows.name), ['Guides', 'Alpine Trails', 'Trail map']);
  assert.equal(result.received.length, inventory().length);
  assert.deepEqual(result.steps.map(step => step.control.name), ['Guides', 'Alpine Trails', 'Preview Dialog']);
  assert.throws(() => result.bundle(''), /Plan review required/);
  const zip = result.bundle(result.review);
  const { cwd, contents } = await extract(t, () => zip, zip);
  for (const privateValue of ['Used profile', 'node:https', 'connectOverCDP', 'deployment.json', 'mount(label)', extended]) {
    assert.equal(contents.includes(privateValue), false);
  }
  const { PATH, HOME, TMPDIR, A11YQUEST_TEST_SECCOMP } = process.env;
  const opts = { cwd, env: { PATH, HOME, TMPDIR, A11YQUEST_TEST_SECCOMP }, encoding: 'utf8', stdio: 'pipe' };
  execFileSync('npm', ['ci', '--ignore-scripts', '--offline', '--no-audit', '--no-fund'], opts);
  const file = join(temporary(t), 'deployment.json');
  const run = (...args) => execFileSync(process.execPath, ['references/evaluation/application-replay.mjs', ...args], opts);
  const replay = (...args) => run('--allow-once', zip.review, file, ...args);
  writeFileSync(file, JSON.stringify(inventory().reverse()));
  assert.throws(() => run(), /Application replay stopped/);
  assert.throws(() => run('--allow-once', 'other', file), /Application replay stopped/);
  assert.deepEqual(JSON.parse(replay()), { verified: 3, responses: 8, input: 'click', width: 1280 });
  // Every file is identical. The responsive application opens a differently named modal.
  assert.throws(() => replay('--probe-320'), /Application replay stopped at effect 3/);
  writeFileSync(file, JSON.stringify(inventory('/* changed */')));
  assert.throws(replay, /Application replay stopped at application/);
});

test('one keyboard interaction exposes a barrier that the same successful clicks missed', isolated, async () => {
  for (const blocked of [false, true]) {
    const files = inventory(blocked ? "document.onkeydown = event => { if (event.key === 'Enter') event.preventDefault(); };" : '');
    const result = await explore(files, brief);
    assert.equal(result.steps[1].shows.name, 'Alpine Trails');
    // A separate probe. Only the first link is in scope for this fresh guest.
    const first = files.filter(file => ![start + 'trails', start + 'detail.js'].includes(file.url));
    const probe = guest(chromium, start, first, undefined, async ({ page, guard }) => {
      const link = page.getByRole('link', { name: 'Guides', exact: true });
      await link.waitFor({ state: 'visible' });
      await page.keyboard.press('Tab');
      assert.ok(await link.evaluate(element => element === document.activeElement));
      guard.arm(start + 'guides');
      await page.keyboard.press('Enter');
      await page.waitForURL(start + 'guides');
      await page.getByRole('heading', { name: 'Guides', level: 1 }).waitFor();
      return ['Guides'];
    });
    if (blocked) await assert.rejects(probe, error => error.name === 'TimeoutError' && error.message.includes('waitForURL'));
    else assert.deepEqual((await probe).steps, ['Guides']);
  }
});

test('no fallthrough for writes, unknown dependencies, sockets or unexpected navigation', isolated, async t => {
  for (const [name, script, error] of [
    ['POST via handler', "document.querySelector('a').onclick = event => { event.preventDefault(); fetch('/content.json', { method:'POST', body:'sample' }); };", /Request refused/],
    ['unlisted script', "import('/unexpected.js');", /Request refused/],
    ['outside read', "fetch('https://other.example.org/');", /Request refused/],
    ['socket', "new WebSocket('wss://atlas.example.org/socket');", /Socket refused/],
    ['scripted jump', "location.assign('/guides');", /Unexpected navigation|Request refused/],
    ['link substitution', "document.querySelector('a').onclick = event => { event.currentTarget.href = '/trails'; };", /Unexpected navigation|Request refused/],
  ]) {
    await t.test(name, async () => {
      const files = inventory(script);
      // Let these attempts reach the host instead of failing the page's CSP first.
      if (['outside read', 'socket'].includes(name)) files[0].policy += '; connect-src https: wss:';
      await assert.rejects(explore(files), error);
    });
  }
});

test('failed dependencies, obscured targets, incorrect headings and unsafe controls stop exploration', isolated, async t => {
  for (const [name, change, error] of [
    ['missing dependency', files => files.splice(3, 1), /Request refused/],
    ['missing delivery', files => files[6].body = '<h1>Alpine Trails</h1>', /Incomplete delivery/],
    ['hidden link', files => files[1].body = 'nav { display:none }', /Unresolved action/],
    ['wrong destination heading', files => files[5].body = files[5].body.replace('Guides', 'Rivers'), /Unconfirmed interaction/],
    ['native submit', files => files[6].body = files[6].body.replace('type="button"', 'type="submit"'), /Unresolved action|launcher/],
    ['policy retained', files => files[0].policy += "; script-src 'none'", /Failed request|Unresolved action/],
    ['runtime failure', files => files[7].body += "throw Error('broken');", /Unexpected pageerror/],
  ]) {
    await t.test(name, async () => {
      const files = inventory();
      change(files);
      await assert.rejects(explore(files, name === 'missing delivery' ? brief : extended), error);
    });
  }
});
