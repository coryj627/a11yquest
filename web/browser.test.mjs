import assert from 'node:assert/strict';
import { mkdtempDisposableSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { chromium, expect } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { serve } from './server.mjs';
import { sites } from './sites.mjs';

test('keyboard authoring, real execution, revision, history and download at narrow width', async t => {
  const folder = mkdtempDisposableSync(join(tmpdir(), 'web-ui-'));
  t.after(() => folder.remove());
  let visits = 0;
  const fixture = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    if (req.url === '/') visits++;
    res.end('<label>Topic<select><option>None</option><option>Media</option><option>Product</option></select></label>');
  });
  await new Promise(resolve => fixture.listen(0, '127.0.0.1', resolve));
  t.after(() => fixture.close());
  const site = { name: 'Test topics', url: 'http://127.0.0.1:' + fixture.address().port + '/',
    example: ['Change Topic'], forbid: ['Submit a pitch'],
    actions: ['Media', 'Product'].map(value => ({ id: 'topic', action: 'Change selection', value,
      label: 'Choose ' + value, control: { role: 'combobox', name: 'Topic' }, outcome: 'Topic changes.' })) };
  const { server, url } = await serve(folder.path, { prepared: [...sites, site] });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 700 }, forcedColors: 'active' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const key = code => page.keyboard.press(code);
  const button = name => page.getByRole('button', { name, exact: true });
  const title = async name => {
    await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.equal(await page.locator('[aria-current=step]').count(), 1);
  };
  async function activate(name) {
    const target = button(name);
    await expect(target).toBeVisible();
    for (let n = 0; n < 24 && !await target.evaluate(node => node === document.activeElement); n++) await key('Tab');
    await expect(target).toBeFocused();
    await key('Enter');
  }
  await page.goto(url);
  await expect(button('Review plan')).toBeVisible();
  await expect(page.getByText('Previous errors')).toBeHidden();
  await key('Tab');
  await expect(page.getByRole('link', { name: 'Skip to this step' })).toBeFocused();
  await key('Enter');
  await title('Describe your journey');
  await activate('Review plan');
  await expect(page.locator('#error')).toBeFocused();
  await key('Tab');
  await key('Enter');
  await expect(page.getByRole('textbox', { name: 'Starting URL' })).toBeFocused();
  await activate('Test topics ' + site.url);
  await expect(page.getByRole('textbox', { name: 'Steps to follow' })).toBeFocused();
  await activate('Review plan');
  await title('Clarify step 1');
  await key('Tab');
  await key('Space');
  await activate('Replace this step');
  await title('Review your plan');
  await activate('Approve and save plan');
  await title('Allow one Playwright run?');
  assert.equal(visits, 0);
  await activate('Allow one run');
  await title('Journey results');
  assert.equal(visits, 1);
  await expect(page.getByText('Attempt 1 · Playwright · Completed')).toBeVisible();
  await activate('Revise journey');
  await title('Revise your journey');
  await key('Tab');
  await key('Tab');
  await key('ControlOrMeta+a');
  await page.keyboard.type('Choose Product');
  await activate('Review plan');
  await title('Review your plan');
  await expect(page.getByText(/Step 1 was .*Media.*Product/)).toBeVisible();
  await activate('Approve and save plan');
  await title('Allow one Playwright run?');
  await activate('View results without running');
  await title('Journey results');
  await activate('Review export');
  await title('Review your export');
  const ready = page.waitForEvent('download');
  await activate('Download journey');
  const downloaded = await ready;
  const bytes = gunzipSync(readFileSync(await downloaded.path()));
  assert.ok(!bytes.includes('Choose Product'));
  assert.ok(bytes.includes('"value": "Product"'));
  assert.equal(visits, 1);
  await activate('Saved journeys');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: /Test topics · Revision/ })).toHaveCount(2);
  await key('Escape');
  await expect(button('Saved journeys')).toBeFocused();
  await activate('Help');
  await expect(page.getByRole('dialog')).toBeVisible();
  await key('Escape');
  await expect(button('Help')).toBeFocused();
  assert.deepEqual(errors, []);
});

test('Guidepup Virtual can discover the authoring headings and form controls', async t => {
  const folder = mkdtempDisposableSync(join(tmpdir(), 'web-reader-'));
  t.after(() => folder.remove());
  const { server, url } = await serve(folder.path);
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const require = createRequire(new URL('../references/ilts-04/package.json', import.meta.url));
  const path = require.resolve('@guidepup/virtual-screen-reader/browser.js');
  // Instrument the app only inside this isolated test browser.
  await page.route('**/test-reader.js', route => route.fulfill({ path, contentType: 'text/javascript' }));
  await page.goto(url);
  await expect(page.getByRole('button', { name: 'Review plan' })).toBeVisible();
  const log = await page.evaluate(async () => {
    const { virtual } = await import('/test-reader.js');
    await virtual.start({ container: document.body });
    for (let i = 0; i < 90; i++) {
      if ((await virtual.lastSpokenPhrase()).includes('Review plan') && (await virtual.lastSpokenPhrase()).includes('button')) break;
      await virtual.next();
    }
    const phrases = await virtual.spokenPhraseLog();
    await virtual.stop();
    return phrases.join('\n');
  });
  assert.match(log, /Describe your journey[\s\S]*Starting URL[\s\S]*Steps to follow[\s\S]*button, Review plan/);
});
