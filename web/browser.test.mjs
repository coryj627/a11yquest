import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { mkdtempDisposableSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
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
  const site = { name: 'Test topics', exportLabel: 'test-topics', url: 'http://127.0.0.1:' + fixture.address().port + '/',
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
  await activate('Use Test topics example ' + site.url);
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
  const filename = await page.locator('#downloadName').innerText();
  assert.match(filename, /^test-topics-revision-2-[a-f0-9]{10}\.zip$/);
  await expect(button('Download journey ZIP')).toHaveAccessibleDescription(filename);
  const checksum = await page.locator('details code').textContent();
  const ready = page.waitForEvent('download');
  const response = page.waitForResponse('**/api/download');
  await activate('Download journey ZIP');
  const downloaded = await ready;
  const headers = (await response).headers();
  assert.equal(headers['content-type'], 'application/zip');
  assert.equal(headers['content-disposition'], 'attachment; filename="' + filename + '"');
  assert.equal(downloaded.suggestedFilename(), filename);
  const path = await downloaded.path();
  assert.equal(hash('sha256', readFileSync(path)), checksum);
  const contents = process.platform === 'win32'
    ? execFileSync('tar', ['-xOf', path]) : execFileSync('unzip', ['-p', path]);
  assert.ok(!contents.includes('Choose Product'));
  assert.ok(contents.includes('"value": "Product"'));
  await expect(page.getByRole('status')).toContainText(filename);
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

async function authoringPage(t, options) {
  const folder = mkdtempDisposableSync(join(tmpdir(), 'web-author-'));
  t.after(() => folder.remove());
  const { server, url } = await serve(folder.path);
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage(options);
  await page.goto(url);
  await expect(page.getByRole('button', { name: 'Review plan' })).toBeVisible();
  return page;
}

test('short, narrow editor keeps examples separate and the step instruction in view', async t => {
  const page = await authoringPage(t, { viewport: { width: 320, height: 200 } });
  const key = code => page.keyboard.press(code);
  const url = page.getByRole('textbox', { name: 'Starting URL' });
  const brief = page.getByRole('textbox', { name: 'Steps to follow' });
  const hint = page.locator('#briefHint');
  const story = sites[0];
  const example = story.example.map((step, i) => (i + 1) + '. ' + step).join('\n');
  for (const field of [url, brief]) {
    await expect(field).toHaveValue('');
    assert.equal(await field.getAttribute('placeholder'), null);
  }
  await key('Tab');
  await key('Enter');
  await key('Tab');
  await expect(url).toBeFocused();
  await key('Tab');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveAccessibleDescription(/one action per line/);
  await expect(hint).toBeInViewport({ ratio: 1 });
  await key('Tab');
  const load = page.getByRole('button', { name: /Use Story pitch example/ });
  await expect(load).toBeFocused();
  await expect(load).toHaveAccessibleDescription(/replaces both fields/);
  await key('Enter');
  await expect(url).toHaveValue(story.url);
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(example);
  assert.equal(await brief.evaluate(input => input.scrollTop), 0);
  await expect(hint).toBeInViewport({ ratio: 1 });
  await key('ControlOrMeta+a');
  const edit = 'Open the pitch form\nChange Topic to Product question\nCancel';
  await page.keyboard.type(edit + '\nCheck for the closed dialog');
  await expect(hint).toBeInViewport({ ratio: 1 });
  await key('Tab');
  await key('Tab');
  await key('Tab');
  const preview = page.locator('summary', { hasText: 'Preview example steps' });
  await expect(preview).toBeFocused();
  await key('Enter');
  await expect(page.getByText(story.example[1], { exact: true })).toBeVisible();
  await expect(brief).toHaveValue(edit + '\nCheck for the closed dialog');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await key('Enter');
  await key('Tab');
  await expect(page.getByRole('button', { name: 'Review plan' })).toBeFocused();
  await key('Enter');
  await expect(page.locator('#error')).toBeFocused();
  await expect(brief).toHaveAccessibleDescription(/one action per line.*Step 4 goes beyond/);
  await key('Tab');
  await key('Enter');
  await expect(brief).toBeFocused();
  await expect(hint).toBeInViewport({ ratio: 1 });
  await expect(url).toHaveValue(story.url);
  await key('Backspace');
  await expect(brief).toHaveValue(edit + '\n');
});

for (const revising of [false, true]) {
  test('recover from an extra outcome after clarification during ' + (revising ? 'revision' : 'creation'), async t => {
    const page = await authoringPage(t, { viewport: { width: 320, height: 700 } });
    const { origin } = new URL(page.url());
    const books = sites[1];
    const requests = [];
    page.on('request', request => requests.push(request.url()));
    const press = name => page.getByRole('button', { name, exact: true }).press('Enter');
    const brief = page.getByRole('textbox', { name: 'Steps to follow' });
    const error = page.locator('#error');
    const book = 'Follow the title link for A Year in Provence';
    await page.getByRole('textbox', { name: 'Starting URL' }).fill(books.url);
    if (revising) {
      await brief.fill('Open Travel');
      await press('Review plan');
      await press('Approve and save plan');
      await press('Revise journey');
      await expect(brief).toHaveValue('Open Travel');
    }
    const start = revising ? 'Open Travel\n' : '1. Open Travel\n \n';
    await brief.fill(start + 'Read the book title\nStop on the detail page');
    await press('Review plan');
    await expect(page.getByRole('heading', { name: 'Clarify step 2' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await expect(page.getByRole('radio', { name: book })).toBeChecked();
    await press('Replace this step');
    await expect(error).toBeFocused();
    await expect(error).toContainText('Step 3 goes beyond');
    await expect(error).toContainText(book);
    await expect(error).toContainText(books.actions[1].outcome);
    await expect(brief).toHaveValue(start + book + '\nStop on the detail page');
    await expect(brief).toHaveAttribute('aria-invalid', 'true');
    await expect(brief).toHaveAccessibleDescription(/one action per line.*Step 3 goes beyond.*book page opens/);
    await expect(page.getByRole('button', { name: 'Approve and save plan' })).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: /Go to step 3/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(brief).toBeFocused();
    await page.keyboard.press('Backspace');
    await expect(brief).toHaveValue(start + book + '\n');
    await press('Review plan');
    await expect(page.getByRole('heading', { name: 'Review your plan' })).toBeFocused();
    await expect(page.getByText(/Step 2 changed from .*Read the book title/)).toBeVisible();
    await expect(page.locator('.route li')).toHaveCount(2);
    await expect(page.locator('.route li').last()).toContainText(books.actions[1].outcome + ' Stop here.');
    await press('Approve and save plan');
    await expect(page.locator('#journeyName')).toHaveText('Book search · Revision ' + (revising ? 2 : 1));
    await press('Saved journeys');
    const versions = page.getByRole('dialog').getByRole('button', { name: /Book search/ });
    await expect(versions).toHaveCount(revising ? 2 : 1);
    if (revising) {
      await expect(versions.last()).toContainText('Revision 1');
      await expect(versions.last()).toContainText('Open Travel');
      await expect(versions.last()).not.toContainText('Provence');
    }
    assert.ok(requests.every(address => new URL(address).origin === origin && !address.endsWith('/api/run')));
  });
}

test('a lost preview retains the choice, and a later edit clears the superseded clarification', async t => {
  const page = await authoringPage(t);
  const press = name => page.getByRole('button', { name, exact: true }).press('Enter');
  const brief = page.locator('#brief');
  await page.locator('#url').fill(sites[0].url);
  await brief.fill('Open the pitch form\nChange Topic\nCancel');
  await press('Review plan');
  await page.getByRole('radio', { name: 'Change Topic to Media request' }).press('Space');
  await page.route('**/api/preview', route => route.abort(), { times: 1 });
  await press('Replace this step');
  await expect(page.locator('#error')).toBeFocused();
  await expect(brief).toHaveValue('Open the pitch form\nChange Topic to Media request\nCancel');
  await press('Review plan');
  await expect(page.getByRole('heading', { name: 'Your clarifications' })).toBeVisible();
  await press('Edit brief');
  await brief.fill('Open the pitch form\nChange Topic to Product question\nCancel');
  await press('Review plan');
  await expect(page.getByRole('heading', { name: 'Review your plan' })).toBeFocused();
  await expect(page.locator('#work')).not.toContainText('Media request');
  await expect(page.locator('.route')).toContainText('Product question');
});

test('Guidepup Virtual finds the authoring form, route boundary and correction link', async t => {
  const page = await authoringPage(t);
  const require = createRequire(new URL('../references/ilts-04/package.json', import.meta.url));
  const path = require.resolve('@guidepup/virtual-screen-reader/browser.js');
  // Instrument the app only inside this isolated test browser.
  await page.route('**/test-reader.js', route => route.fulfill({ path, contentType: 'text/javascript' }));
  const readForm = () => page.evaluate(async () => {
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
  const initial = await readForm();
  assert.match(initial, /Describe your journey[\s\S]*Starting URL[\s\S]*Steps to follow[\s\S]*button, Review plan/);
  assert.match(initial, /one action per line[\s\S]*Use Story pitch example[\s\S]*Preview example steps/);
  const books = sites[1];
  await page.locator('#url').fill(books.url);
  await page.locator('#brief').fill([...books.example, 'Choose another book'].join('\n'));
  await page.getByRole('button', { name: 'Review plan' }).press('Enter');
  await expect(page.locator('#error')).toBeFocused();
  const log = await readForm();
  assert.match(log, /Step 3 goes beyond[\s\S]*Last action[\s\S]*Expected result[\s\S]*Go to step 3/);
  assert.ok(log.includes(books.actions[1].outcome));
  await expect(page.locator('#brief')).toHaveValue(/Choose another book$/);
});
