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
import { start, transport } from '../references/playwright/document-transport.mjs';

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
  await key('Tab');
  await expect(page.getByLabel('Journey name (optional)')).toBeFocused();
  await page.keyboard.type('Meadow <West>');
  await activate('Review plan');
  await title('Clarify step 1');
  await expect(page.locator('#identity')).toHaveText('Private name — Meadow <West> · Revision 1');
  await key('Tab');
  await key('Space');
  await activate('Replace this step');
  await title('Review your plan');
  await activate('Approve and save plan');
  await title('Allow one Playwright run?');
  await expect(page.locator('#title')).toHaveAccessibleDescription(/Meadow <West> · Revision 1/);
  assert.equal(visits, 0);
  await activate('Allow one run');
  await title('Journey results');
  assert.equal(visits, 1);
  await expect(page.getByText('Attempt 1 · Playwright · Completed')).toBeVisible();
  await activate('Revise journey');
  await title('Revise your journey');
  await expect(page.locator('#identity')).toHaveText('Private name — Meadow <West> · Revision 2');
  await expect(page.getByLabel('Journey name (optional)')).toHaveCount(0);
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
  await expect(page.locator('#title')).toHaveAccessibleDescription(/Meadow <West> · Revision 2/);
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
  assert.ok(!contents.includes('Meadow'));
  assert.ok(contents.includes('"value": "Product"'));
  await expect(page.getByRole('status')).toContainText(filename);
  assert.equal(visits, 1);
  await activate('Saved journeys');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: /Meadow <West> · Revision [12] Test topics/ })).toHaveCount(2);
  await key('Escape');
  await expect(button('Saved journeys')).toBeFocused();
  await activate('Help');
  await expect(page.getByRole('dialog')).toBeVisible();
  await key('Escape');
  await expect(button('Help')).toBeFocused();
  assert.deepEqual(errors, []);
});

async function authoringPage(t, options, host = { guestMode: 'restricted' }) {
  const folder = mkdtempDisposableSync(join(tmpdir(), 'web-author-'));
  t.after(() => folder.remove());
  const { server, url } = await serve(folder.path, host);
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
  const name = page.getByRole('textbox', { name: 'Journey name (optional)' });
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription(/local workspace.*site, AI or the ZIP/);
  await page.keyboard.type('Meadow <West>');
  await key('Tab');
  const load = page.getByRole('button', { name: /Use Story pitch example/ });
  await expect(load).toBeFocused();
  await expect(load).toHaveAccessibleDescription(/replaces the URL and steps/);
  await key('Enter');
  await expect(url).toHaveValue(story.url);
  await expect(name).toHaveValue('Meadow <West>');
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

test('keyboard revision keeps the dialog check and removes only a confirmed repeated line', async t => {
  const page = await authoringPage(t, { viewport: { width: 320, height: 500 }, forcedColors: 'active' });
  const pressed = key => page.keyboard.press(key);
  const button = name => page.getByRole('button', { name, exact: true });
  const title = name => expect(page.getByRole('heading', { level: 1, name })).toBeFocused();
  const brief = page.locator('#brief');
  const requests = [];
  page.on('request', req => requests.push(req.url()));
  await page.locator('#url').fill(sites[0].url);
  await brief.fill(sites[0].example.join('\n'));
  await button('Review plan').press('Enter');
  await button('Approve and save plan').press('Enter');
  await button('Revise journey').press('Enter');
  const lines = ['Activate the story pitch button', 'The form loads', 'Change Topic to Product question', 'Activate Cancel'];
  await brief.fill(lines.join('\n \n'));
  await button('Review plan').press('Enter');
  await title('Clarify step 2');
  await expect(page.locator('#journeyName')).toHaveText('New revision');
  const group = page.getByRole('group');
  await expect(group).toHaveAccessibleDescription(/The form loads.*Open the story pitch form.*story pitch dialog opens/);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(button('Approve and save plan')).toHaveCount(0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await pressed('Tab');
  await pressed('ArrowUp');
  const repeat = page.getByRole('radio', { name: /Keep the result of step 1/ });
  await expect(repeat).toBeFocused();
  await expect(repeat).toBeChecked();
  await pressed('Tab');
  await pressed('Tab');
  await expect(button('Apply choice')).toBeFocused();
  await pressed('Enter');
  await title('Review your plan');
  await expect(page.getByText(/Removed .*The form loads.*step 1/)).toBeVisible();
  const steps = page.locator('.route li');
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toContainText('Activate Pitch a storm story.');
  await expect(steps.nth(0)).toContainText('The story pitch dialog opens.');
  await expect(steps.nth(1)).toContainText('The selected topic changes to Product question.');
  await expect(steps.nth(2)).toContainText('Activate Cancel.');
  await expect(steps.nth(2)).toContainText('The dialog closes. Stop here.');
  await expect(page.getByText('Submit a pitch', { exact: true })).toBeVisible();
  await button('Edit brief').press('Enter');
  await expect(brief).toHaveValue(lines[0] + '\n \n \n' + lines.slice(2).join('\n \n'));
  await button('Review plan').press('Enter');
  await button('Approve and save plan').press('Enter');
  await expect(page.locator('#journeyName')).toHaveText('Story pitch · Revision 2');
  await button('Saved journeys').press('Enter');
  const original = page.getByRole('dialog').getByRole('button', { name: /Story pitch · Revision 1/ });
  await expect(original).toContainText('Media request');
  await expect(original).not.toContainText('Product question');
  assert.ok(requests.every(url => new URL(url).origin === new URL(page.url()).origin && !url.endsWith('/api/run')));
});

test('a repeated-result decision survives a failed preview and expires when its action changes', async t => {
  const page = await authoringPage(t);
  const press = name => page.getByRole('button', { name, exact: true }).press('Enter');
  const brief = page.locator('#brief');
  await page.locator('#url').fill(sites[0].url);
  await brief.fill('Activate the pitch button\nMedia request\nMedia is selected\nPress Cancel');
  await press('Review plan');
  await page.getByRole('radio', { name: /Keep the result of step 2/ }).press('Space');
  await page.route('**/api/preview', route => route.abort(), { times: 1 });
  await press('Apply choice');
  await expect(page.locator('#error')).toBeFocused();
  await expect(brief).toHaveValue('Activate the pitch button\nMedia request\nPress Cancel');
  await press('Review plan');
  await expect(page.getByText(/Removed .*Media is selected.*step 2/)).toBeVisible();
  await press('Edit brief');
  await brief.fill('Activate the pitch button\nProduct question\nPress Cancel');
  await press('Review plan');
  await expect(page.locator('.route')).toContainText('The selected topic changes to Product question.');
  await expect(page.locator('#work')).not.toContainText('Media is selected');
});

test('an unsupported result stays editable with no default or approval', async t => {
  const page = await authoringPage(t);
  const brief = page.locator('#brief');
  const lines = 'Activate the pitch button\nA confirmation email arrives\nMedia request\nActivate Cancel';
  await page.locator('#url').fill(sites[0].url);
  await brief.fill(lines);
  await page.getByRole('button', { name: 'Review plan' }).press('Enter');
  await expect(page.getByRole('group')).toHaveAccessibleDescription(/Edit brief.*keep your line.*person who set up a11yQuest/);
  await page.getByRole('button', { name: 'Apply choice' }).press('Enter');
  await expect(page.locator('#error')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Approve and save plan' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit brief' }).press('Enter');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(lines);
  assert.equal(await brief.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), 'A confirmation email arrives');
  await page.getByRole('button', { name: 'Saved journeys' }).press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Approve a plan to save your first journey');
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
    await press('Apply choice');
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
  await press('Apply choice');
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

async function reader(page, limit = 110) {
  const require = createRequire(new URL('../references/ilts-04/package.json', import.meta.url));
  const path = require.resolve('@guidepup/virtual-screen-reader/browser.js');
  // Instrument the app only inside this isolated test browser.
  await page.route('**/test-reader.js', route => route.fulfill({ path, contentType: 'text/javascript' }));
  return (until = 'Review plan') => page.evaluate(async ({ until, limit }) => {
    const { virtual } = await import('/test-reader.js');
    await virtual.start({ container: document.body });
    for (let i = 0; i < limit; i++) {
      const phrase = await virtual.lastSpokenPhrase();
      if (phrase.includes(until) && phrase.includes('button')) break;
      await virtual.next();
    }
    const phrases = await virtual.spokenPhraseLog();
    await virtual.stop();
    return phrases.join('\n');
  }, { until, limit });
}

async function guestEditor(t, saves = 0, host) {
  const net = transport(t.mock);
  const page = await authoringPage(t, { viewport: { width: 320, height: 200 }, forcedColors: 'active' }, host);
  page.setDefaultTimeout(4000);
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => requests.push(r.url()));
  const origin = new URL(page.url()).origin;
  t.after(() => {
    assert.deepEqual(errors, []);
    assert.deepEqual(requests.filter(url => new URL(url).origin !== origin || /\/api\/(approve|run|provider|download)/.test(url)),
      Array(saves).fill(origin + '/api/approve'));
  });
  const key = code => page.keyboard.press(code);
  const button = name => page.getByRole('button', { name, exact: true });
  const brief = page.getByLabel('Steps to follow');
  const input = page.getByLabel('Starting URL');
  async function press(name) {
    const target = button(name);
    await expect(target).toBeVisible();
    for (let i = 0; i < 20 && !await target.evaluate(el => el === document.activeElement); i++) await key('Tab');
    await expect(target).toBeFocused();
    await key('Enter');
  }
  async function heading(name) {
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeFocused();
    await expect(page.locator('[aria-current=step]')).toHaveCount(1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await expect(button('Approve and save plan')).toHaveCount(name === 'Review your new plan' ? 1 : 0);
  }
  return { net, page, key, button, brief, input, press, heading };
}

test('keyboard and Virtual distinguish similar private journey names through a guest edit and export', async t => {
  const { net, page, key, brief, input, press, heading } = await guestEditor(t, 3);
  const read = await reader(page);
  const name = page.getByRole('textbox', { name: 'Journey name (optional)' });
  const check = async (title, label, revision) => {
    await heading(title);
    const identity = label + ' · Revision ' + revision;
    await expect(page.locator('#title')).toHaveAccessibleDescription(new RegExp(identity));
    await expect(page.locator('#identity')).toBeVisible();
    assert.ok(!(await page.title()).includes('Meadow'));
  };
  const north = 'Meadow North', south = 'Meadow South';
  net.body = '<a href="/article">Article</a><a href="/news">News</a>';
  net.onRequest = () => { if (net.requests.at(-1) === '/news') net.body = '<h1>News</h1>'; };
  const save = async (label, revision) => {
    await check('Allow the starting visit?', label, revision);
    await press('Allow starting visit');
    await press('Allow this action');
    await check('Review your new plan', label, revision);
    assert.ok((await read('Approve and save plan')).includes(label));
    await press('Approve and save plan');
    await check('Revision ' + revision + ' saved', label, revision);
  };
  for (const label of [north, south]) {
    await expect(name).toHaveValue('');
    await input.fill(start);
    await brief.fill('Follow Article. Stop when the linked page opens.');
    await key('Tab');
    await expect(name).toBeFocused();
    await page.keyboard.type(label);
    await press('Review new site');
    if (label === north) {
      await press('Return without visiting');
      await expect(brief).toBeFocused();
      await expect(name).toHaveValue(north);
      await press('Review new site');
    }
    await save(label, 1);
    if (label === north) await press('Start a new journey');
  }
  await press('Saved journeys');
  const library = page.getByRole('dialog');
  await expect(library.getByRole('button', { name: /Meadow South · Revision 1/ })).toBeFocused();
  const spoken = await read('Close saved journeys');
  assert.match(spoken, /Meadow South[\s\S]*Revision 1[\s\S]*Meadow North[\s\S]*Revision 1/);
  await key('Tab');
  await expect(library.getByRole('button', { name: /Meadow North · Revision 1/ })).toBeFocused();
  await key('Enter');
  await check('Revision 1 saved', north, 1);
  await press('Revise journey');
  await check('Revise your journey', north, 1);
  await page.getByLabel('What should change?').fill('Open News instead');
  await press('Review change');
  await save(north, 2);
  await press('Review export');
  await check('Review your export', north, 2);
  assert.match(await read('Download journey ZIP'), /Meadow North[\s\S]*Revision 2[\s\S]*journey-revision-2-[a-f0-9]{10}\.zip/);
  await expect(page.locator('#downloadName')).not.toContainText('Meadow');
  assert.deepEqual(net.requests, ['/', '/article', '/', '/article', '/', '/news']);
});

for (const guestMode of ['interactive', 'restricted']) {
  test('keyboard and Virtual distinguish a verified click in ' + guestMode + ' mode', async t => {
    const { net, page, brief, input, press, heading } = await guestEditor(t, 1, { guestMode });
    const read = await reader(page);
    net.body = '<a tabindex="-1" href="/article">Article</a>';
    net.article = '<h1>Article</h1>';
    await input.fill(start);
    await brief.fill('Follow Article. Stop when the linked page opens.');
    await press('Review new site');
    if (guestMode === 'interactive') await press('Allow exploration');
    else {
      await press('Allow starting visit');
      await press('Allow this action');
    }
    await heading('Review your new plan');
    const mode = guestMode === 'interactive' ? /Interactive guest mode allows some page scripts/ :
      /Restricted guest mode blocks page scripts/;
    for (const button of ['Approve and save plan', 'Download journey ZIP']) {
      const spoken = await read(button);
      assert.match(spoken, mode);
      assert.match(spoken, /did not test[\s\S]*Tab[\s\S]*keyboard[\s\S]*Article[\s\S]*Verified by click/);
      await expect(page.getByText('Verified by click.', { exact: true })).toHaveCount(1);
      if (button === 'Approve and save plan') {
        await press(button);
        await heading('Revision 1 saved');
        await press('Review export');
        await heading('Review your export');
      }
    }
    assert.deepEqual(net.requests, ['/', '/article']);
  });
}

test('keyboard and Virtual review the default interactive visit before a single permission', async t => {
  const { net, page, brief, input, press, heading, button } = await guestEditor(t, 1, {});
  const read = await reader(page);
  net.body = '<nav><button type="button" onfocus="panel.hidden=false">Trails</button></nav>' +
    '<label hidden id="panel"><input type="checkbox">Accessible</label>';
  await input.fill('field-station.example.org');
  await brief.fill('Focus on Trails in the top nav, then check the box for Accessible');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Trails[\s\S]*Accessible[\s\S]*Visit limits[\s\S]*short version number[\s\S]*Decline visit[\s\S]*Allow exploration/);
  assert.deepEqual(net.requests, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  await expect(button('Allow this action')).toHaveCount(0);
  await expect(page.getByText('Verified by click.', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/The checkbox changes to checked\. This verifies only the selection/)).toBeVisible();
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await expect(button('Allow one run')).toHaveCount(0);
  await expect(page.locator('#progress')).not.toContainText(/run|Results/);
  assert.match(await read('Review Playwright run'), /Revision 1 saved[\s\S]*checked the steps during exploration[\s\S]*No separate test has run[\s\S]*Revise journey[\s\S]*Review export[\s\S]*Optional test/);
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  await expect(page.getByText(/Versioned stylesheets must match/)).toBeVisible();
  assert.deepEqual(net.requests, ['/']);
});

for (const changing of [false, true]) test('keyboard and Virtual explain the ' +
  (changing ? 'changing menu' : 'reviewed menu file') + ' within the one guest decision', async t => {
  const publicLinks = [{ section: 'Fruit', label: 'Pears', href: '/article' }];
  const data = changing ? JSON.stringify(publicLinks) : '{"name":"Pears"}';
  const path = '/menu.json?locale=en';
  const host = { menuDataRule: { page: start, url: new URL(path, start).href,
    ...(changing ? { publicLinks } : { sha256: hash('sha256', data) }) } };
  const { net, page, brief, input, press, heading, button } = await guestEditor(t, 1, host);
  const read = await reader(page);
  net.body = '<nav aria-label="Main"><button type="button" onfocus="panel.hidden=false">Guide</button>' +
    '<section hidden id="panel" aria-label="Fruit"><a href="/article"></a></section></nav>' +
    '<script>fetch("' + path + '").then(r=>r.json()).then(item=>document.querySelector("a").textContent=' +
    (changing ? 'item[0].label' : 'item.name') + ')</script>';
  net.scripts = { [path]: { body: data, headers: { 'content-type': 'application/json' } } };
  net.article = '<h1>Pears</h1>';
  await input.fill(start);
  await brief.fill('Focus on Guide in the top nav, activate “Pears” under “Fruit”');
  await press('Review new site');
  await heading('Allow this guest journey?');
  const review = await read('Allow exploration');
  if (changing) assert.match(review, /Visit limits[\s\S]*one changing menu[\s\S]*Only reviewed public links[\s\S]*Decline visit[\s\S]*Allow exploration/);
  else assert.match(review, /Visit limits[\s\S]*one reviewed menu file[\s\S]*Decline visit[\s\S]*Allow exploration/);
  assert.doesNotMatch(review, /locale=en|menu\.json/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  await expect(button('Allow this action')).toHaveCount(0);
  assert.deepEqual(net.requests, ['/', path, '/article']);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  await expect(page.getByText(changing ? /Other menu links can change/ : /Each run must load the same file/)).toBeVisible();
});

test('keyboard and Virtual disclose operator styles in the same guest decision without revealing the address', async t => {
  const css = 'label{display:block}';
  const host = { stylesheetRules: [{ url: start + 'styles?media=screen', sha256: hash('sha256', css) }] };
  const { net, page, brief, input, press, heading, button } = await guestEditor(t, 1, host);
  const read = await reader(page);
  net.body = '<style>label{display:none}</style><label><input type="checkbox">Accessible</label>' +
    '<link rel="stylesheet" href="/styles?media=screen">';
  net.styles = { '/styles?media=screen': css };
  await input.fill('field-station.example.org');
  await brief.fill('Check the Accessible checkbox');
  await press('Review new site');
  await heading('Allow this guest journey?');
  const review = await read('Allow exploration');
  assert.match(review, /Visit limits[\s\S]*theme or display setting[\s\S]*Decline visit[\s\S]*Allow exploration/);
  assert.doesNotMatch(review, /media=screen/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  await expect(button('Allow this action')).toHaveCount(0);
  assert.deepEqual(net.requests, ['/', '/styles?media=screen']);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  await expect(page.getByText(/display setting must match/)).toBeVisible();
});

test('keyboard and Virtual review identify both list items before permission to follow the replacement', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1);
  const read = await reader(page);
  const index = '<h1>Exhibits</h1><ol><li aria-label="West"><a href="/art">Art</a></li>' +
    '<li aria-label="East"><a href="/article">Music</a></li></ol>';
  net.onRequest = () => { net.body = net.requests.at(-1) === '/' ? index : '<h1>Art</h1>'; };
  await input.fill(start);
  await brief.fill('Follow Art. Stop when the linked page opens.');
  await press('Review new site');
  await press('Allow starting visit');
  await press('Allow this action');
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Revise journey');
  await page.getByLabel('What should change?').fill('Open Music instead');
  await press('Review change');
  await press('Allow starting visit');
  await heading('Allow action 1?');
  assert.match(await read('Allow this action'),
    /Music[\s\S]*both links in the same list[\s\S]*from “West” to “East”[\s\S]*Expected result[\s\S]*Allow this action/);
  await press('Stop exploring');
  await heading('Exploration stopped');
  assert.deepEqual(net.requests, ['/', '/art', '/']);
});

test('keyboard and Virtual authorize one selected link and separately keep an observed check', async t => {
  const { net, page, key, button, brief, input, press, heading } = await guestEditor(t);
  net.body += '<a href="/article"><svg role="img" aria-label="Read article"></svg></a>';
  const read = await reader(page);
  await key('Tab');
  await key('Enter');
  await key('Tab');
  await expect(input).toBeFocused();
  await page.keyboard.type(start);
  await key('Tab');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveAccessibleDescription(/goal or write one action per line/);
  const text = '1. Open Read article\n2. The Article heading appears\n3. Stop when the article opens.\nNever submit.';
  await page.keyboard.type(text);
  await press('Review new site');
  await heading('Allow the starting visit?');
  assert.match(await read('Allow starting visit'), /signed-out guest[\s\S]*Your request[\s\S]*Return without visiting[\s\S]*Allow starting visit/);
  await press('Return without visiting');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(text);
  assert.deepEqual(net.lookups, []);
  await press('Review new site');
  await press('Allow starting visit');
  await heading('Which control did you mean?');
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  const follow = 'Follow selected link once';
  const offer = await read(follow);
  assert.match(offer, /Welcome[\s\S]*opens it immediately[\s\S]*text link[\s\S]*Destination[\s\S]*Expected result[\s\S]*image link[\s\S]*Stop exploring[\s\S]*Follow selected link once/);
  await expect(button('Apply choice')).toHaveCount(0);
  await press(follow);
  await expect(page.locator('#error')).toBeFocused();
  assert.match(await read(follow), /Select an option[\s\S]*Go to choices/);
  await key('Tab');
  await key('Enter');
  const title = page.getByRole('radio', { name: /text link/ });
  await expect(title).toBeFocused();
  await expect(title).toHaveAccessibleName(/text link.*field-station\.example\.org\/article.*Expected result/);
  await key('Space');
  await key('ArrowDown');
  await expect(page.getByRole('radio', { name: /image link/ })).toBeChecked();
  await key('ArrowUp');
  await expect(title).toBeChecked();
  assert.deepEqual(net.requests, ['/']);
  await press(follow);
  await heading('Does this line repeat the last result?');
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(button('Review AI request')).toHaveCount(0);
  assert.match(await read('Apply choice'), /Verified result[\s\S]*heading “Article”[\s\S]*Keep the last check/);
  await key('Tab');
  await key('Space');
  await press('Apply choice');
  await heading('Review your new plan');
  await expect(page.locator('#progress [aria-current]')).toContainText('Review plan');
  await expect(page.locator('.route li')).toHaveCount(1);
  assert.match(await read('Start a new journey'), /Your clarifications[\s\S]*Kept[\s\S]*Confirmed actions[\s\S]*text link[\s\S]*heading “Article”[\s\S]*Never do these actions[\s\S]*Submit[\s\S]*Stopping point/);
  assert.deepEqual(net.requests, ['/', '/article']);
  await press('Edit brief');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(text);
  await press('Review new site');
  await expect(page.getByText('Earlier choices to check again')).toBeVisible();
  await press('Return without visiting');
  await expect(brief).toBeFocused();
  await key('ControlOrMeta+a');
  await page.keyboard.type('Open Another link');
  await press('Review new site');
  await expect(page.getByText('Earlier choices to check again')).toHaveCount(0);
  await press('Return without visiting');
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('keyboard and Virtual review expose unsupported actions in order before offering a visit', async t => {
  const { net, page, brief, input, press, heading, button } = await guestEditor(t);
  const read = await reader(page);
  const line = 'Focus on Poetry in the sidebar, activate Read under Recommendations, then check the box for Audio.';
  const text = 'Open Library\n' + line + '\nNever submit.';
  await input.fill(start);
  await brief.fill(text);
  await press('Review new site');
  await heading('Some actions are unavailable');
  await expect(button('Allow starting visit')).toHaveCount(0);
  assert.match(await read('Edit brief'), /No page was requested[\s\S]*Poetry in the sidebar[\s\S]*move focus[\s\S]*Read under Recommendations[\s\S]*Audio[\s\S]*checkbox[\s\S]*Never submit/);
  await press('Edit brief');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(text);
  assert.equal(await brief.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), line);
  assert.deepEqual(net.lookups, []);
});

test('blocked instructions, a failed preview and a different result retain the original and remaining lines', async t => {
  const { net, page, key, brief, input, press, heading } = await guestEditor(t);
  const read = await reader(page);
  await input.fill('https://127.0.0.1/');
  await brief.fill('Open Read article');
  await press('Review new site');
  await expect(page.locator('#error')).toBeFocused();
  await key('Tab');
  await key('Enter');
  await expect(input).toBeFocused();
  await input.fill(start);
  await brief.fill('Open Read article\nStop at payment.');
  await press('Review new site');
  await heading('Check your instructions');
  await press('Edit brief');
  await expect(brief).toBeFocused();
  assert.equal(await brief.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), 'Stop at payment.');
  const text = 'Open Read article\n\nThe Wrong heading appears\nOpen More';
  await brief.fill(text);
  await page.route('**/api/explorepreview', async route => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await press('Review new site');
  await expect(page.locator('#error')).toBeFocused();
  await expect(brief).toHaveValue(text);
  assert.deepEqual(net.lookups, []);
  await press('Review new site');
  await press('Allow starting visit');
  await press('Allow this action');
  await heading('Exploration stopped');
  await expect(page.getByText('Last verified view — page “Article” with 0 controls.')).toBeVisible();
  assert.match(await read('Start a new journey'), /First unconfirmed instruction[\s\S]*Wrong heading[\s\S]*Not reached[\s\S]*Open More[\s\S]*Confirmed actions[\s\S]*Article/);
  await press('Edit brief');
  await expect(brief).toBeFocused();
  assert.equal(await brief.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), 'The Wrong heading appears');
  await expect(brief).toHaveValue(text);
  await key('ControlOrMeta+a');
  await page.keyboard.type('Open Read article');
  await press('Review new site');
  await press('Allow starting visit');
  await heading('Allow action 1?');
  await press('Stop exploring');
  await heading('Exploration stopped');
  await expect(page.getByText(/You stopped exploring/)).toBeVisible();
  assert.deepEqual(net.requests, ['/', '/article', '/']);
});

test('a pending action can be stopped by keyboard with the original guest attempt intact', async t => {
  const { net, page, button, key, brief, input, press, heading } = await guestEditor(t);
  const read = await reader(page);
  await input.fill(start);
  await brief.fill('Open Read article\nOpen Next');
  await press('Review new site');
  await press('Allow starting visit');
  await heading('Allow action 1?');
  const started = Promise.withResolvers();
  net.hold = started.resolve;
  await press('Allow this action');
  await heading('Checking the result');
  await started.promise;
  assert.match(await read('Stop exploring'), /Checking the result[\s\S]*cannot be recalled[\s\S]*Stop exploring/);
  await key('Tab');
  await expect(button('Stop exploring')).toBeFocused();
  await key('Enter');
  await heading('Exploration stopped');
  await expect(page.getByText(/effect is uncertain/)).toBeVisible();
  assert.match(await read('Start a new journey'), /You stopped exploring[\s\S]*effect is uncertain[\s\S]*Open Next/);
  await press('Edit brief');
  await expect(brief).toHaveValue('Open Read article\nOpen Next');
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('Stop retires a decision in transit and a delayed response cannot advance the next draft', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t);
  await input.fill(start);
  await brief.fill('Open Read article');
  const waiting = Promise.withResolvers();
  const release = Promise.withResolvers();
  await page.route('**/api/exploreallow', async route => {
    const response = await route.fetch();
    waiting.resolve();
    await release.promise;
    await route.fulfill({ response });
  }, { times: 1 });
  await press('Review new site');
  await press('Allow starting visit');
  await waiting.promise;
  await press('Stop exploring');
  await heading('Exploration stopped');
  await press('Edit brief');
  await brief.fill('Open Another link');
  await press('Review new site');
  release.resolve();
  await heading('Allow the starting visit?');
  await expect(page.locator('.briefCopy')).toHaveText('Open Another link');
  await press('Return without visiting');
  assert.deepEqual(net.requests, ['/']);
});

test('Guidepup Virtual finds the previous check, repeat choice, reviewed result and route boundary', async t => {
  const page = await authoringPage(t);
  const readForm = await reader(page);
  const initial = await readForm();
  assert.match(initial, /Describe your journey[\s\S]*Starting URL[\s\S]*Steps to follow[\s\S]*button, Review plan/);
  assert.match(initial, /one action per line[\s\S]*Use Story pitch example[\s\S]*Preview example steps/);
  const books = sites[1];
  await page.locator('#url').fill(books.url);
  await page.locator('#brief').fill('Open Travel\nThe category loads\nFollow the title link for A Year in Provence');
  await page.getByRole('button', { name: 'Review plan' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Clarify step 2' })).toBeFocused();
  const question = await readForm('Apply choice');
  assert.match(question, /The category loads[\s\S]*Open Travel[\s\S]*The Travel heading appears/);
  assert.match(question, /keep your line.*person who set up a11yQuest/);
  assert.match(question, /Keep the result of step 1[\s\S]*Apply choice/);
  await page.getByRole('radio', { name: /Keep the result/ }).press('Space');
  await page.getByRole('button', { name: 'Apply choice' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Review your plan' })).toBeFocused();
  const review = await readForm('Approve and save plan');
  assert.match(review, /Removed .*The category loads[\s\S]*The Travel heading appears[\s\S]*book page opens[\s\S]*Stop here/);
  await page.getByRole('button', { name: 'Edit brief' }).press('Enter');
  await page.locator('#brief').fill([...books.example, 'Choose another book'].join('\n'));
  await page.getByRole('button', { name: 'Review plan' }).press('Enter');
  await expect(page.locator('#error')).toBeFocused();
  const log = await readForm();
  assert.match(log, /Step 3 goes beyond[\s\S]*Last action[\s\S]*Expected result[\s\S]*Go to step 3/);
  assert.ok(log.includes(books.actions[1].outcome));
  assert.ok(log.includes('add the missing action or check before you continue'));
  await expect(page.locator('#brief')).toHaveValue(/Choose another book$/);
});

test('keyboard correction returns to an unclear restriction and keeps the stop through final review', async t => {
  const { net, page, input, brief, press, heading, button } = await guestEditor(t);
  const read = await reader(page);
  await input.fill(start);
  await brief.fill('Open Read article\nNever click anything.');
  await press('Review new site');
  await heading('Check your instructions');
  assert.match(await read('Edit brief'), /Line 2.*Which link should the journey end on\?[\s\S]*No page was requested/);
  await expect(button('Allow starting visit')).toHaveCount(0);
  await press('Edit brief');
  await expect(brief).toBeFocused();
  assert.equal(await brief.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), 'Never click anything.');
  await page.keyboard.type('Do not click anything on that page.');
  await press('Review new site');
  await heading('Allow the starting visit?');
  assert.match(await read('Allow starting visit'), /Never do these actions[\s\S]*Click anything on that page/);
  assert.deepEqual(net.lookups, []);
  await press('Allow starting visit');
  await heading('Allow action 1?');
  await press('Allow this action');
  await heading('Review your new plan');
  await expect(page.locator('#work')).toContainText('Click anything on that page');
  await expect(button('Allow this action')).toHaveCount(0);
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('keyboard review keeps the stop and prohibition while correcting a conflicting heading', async t => {
  const { net, page, input, brief, press, heading, button } = await guestEditor(t);
  const read = await reader(page);
  const wrong = 'Stop when the Summer atlas heading appears.';
  const restriction = 'Never interact with that page.';
  await input.fill(start);
  await brief.fill(['Open Read article', wrong, restriction].join('\n'));
  await press('Review new site');
  await heading('Check your instructions');
  assert.match(await read('Edit brief'), /Line 2[\s\S]*main heading[\s\S]*No page was requested/);
  await expect(button('Allow starting visit')).toHaveCount(0);
  await press('Edit brief');
  await expect(brief).toBeFocused();
  assert.equal(await brief.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), wrong);
  await page.keyboard.type('Stop when its main heading appears.');
  await press('Review new site');
  await heading('Allow the starting visit?');
  await expect(page.locator('#work')).toContainText(restriction);
  assert.deepEqual(net.lookups, []);
  await press('Allow starting visit');
  await press('Allow this action');
  await heading('Review your new plan');
  await expect(page.locator('#work')).toContainText('The page opens with the heading “Article”');
  await expect(page.locator('#work')).toContainText('Stop when its main heading appears');
  await expect(button('Allow this action')).toHaveCount(0);
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('keyboard and Virtual disclose the limited rendering before permission, saving, replay and export', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  net.body = '<link rel="stylesheet" href="/palette?scheme=canary"><label><input type="checkbox">Coastal</label>' +
    '<script>fetch("/extra?item=private-marker").catch(() => {})</script>';
  await input.fill('field-station.example.org');
  await brief.fill('Check the Coastal checkbox');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /block background requests[\s\S]*block an unsupported stylesheet[\s\S]*Allow exploration/);
  assert.deepEqual(net.lookups, []);
  assert.match(await read('Allow exploration'), /temporary storage[\s\S]*discards this storage/);
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  assert.match(review, /blocked 1 stylesheet[\s\S]*Layout and available controls[\s\S]*Coastal/);
  assert.match(review, /blocked 1 background request[\s\S]*Some content may be missing/);
  assert.doesNotMatch(review, /palette|canary|extra\?|private-marker/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  assert.match(await read('Allow one run'), /block the same request[\s\S]*blocked 1 stylesheet[\s\S]*same files on the same pages/);
  await press('Back to saved journey');
  await heading('Revision 1 saved');
  await expect(page.getByText(/blocked 1 stylesheet/)).toBeVisible();
  await press('Review export');
  await heading('Review your export');
  assert.match(await read('Download journey ZIP'), /blocked 1 background request[\s\S]*blocked 1 stylesheet/);
  assert.deepEqual(net.requests, ['/']);
});

test('keyboard and Virtual explain the script check without an extra authorization', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  net.body = '<script defer src="/pond.js"></script><label hidden><input type="checkbox">Coastal</label>';
  net.scripts = { '/pond.js': { headers: { 'content-type': 'application/x-javascript' },
    body: 'document.querySelector("label").hidden=false' } };
  await input.fill('field-station.example.org');
  await brief.fill('Check the Coastal checkbox');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  assert.match(review, /same scripts[\s\S]*Coastal/);
  assert.doesNotMatch(review, /pond\.js/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  assert.match(await read('Allow one run'), /empty temporary storage[\s\S]*external scripts change/);
  assert.deepEqual(net.requests, ['/', '/pond.js']);
});

test('keyboard and Virtual users hear why a blocked data request stopped the visit', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  net.body = '<label><input type="checkbox">Woodland</label>' +
    '<script>const x=new XMLHttpRequest();x.open("GET","/lookup-marker?key=private-marker");x.send()</script>';
  await input.fill(start);
  await brief.fill('Check the Woodland checkbox');
  await press('Review new site');
  await heading('Allow this guest journey?');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const message = await read('Start a new journey');
  assert.match(message, /blocked a request for more data[\s\S]*work without it[\s\S]*First unconfirmed instruction[\s\S]*Woodland/);
  assert.match(message, /Earlier requests may have reached the site/);
  assert.doesNotMatch(message, /private-marker|lookup-marker|XMLHttpRequest|A request may have been sent/);
  assert.deepEqual(net.requests, ['/']);
});

test('keyboard and Virtual distinguish a matching list from a checked box with the wrong items', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  const pageBody = `<fieldset><legend>Surface</legend>
    <label><input type="checkbox" aria-controls="routes">Paved</label></fieldset>
    <ol id="routes" aria-label="Routes">
      <li><a href="/a">Village</a><dl><dt>Surface</dt><dd>Paved</dd></dl></li>
      <li><a href="/b">Hills</a><dl><dt>Surface</dt><dd>Gravel</dd></dl></li>
    </ol><script>document.querySelector("input").onchange=()=>routes.children[0].hidden=true</script>`;
  net.body = pageBody;
  await input.fill(start);
  await brief.fill('Filter the results by Paved');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Check “Paved” and verify which items remain visible/);
  await press('Allow exploration');
  await heading('Exploration stopped');
  assert.match(await read('Start a new journey'), /box was checked[\s\S]*1 of 2 visible items[\s\S]*including 0 of the original matches/);
  await press('Edit brief');
  net.body = pageBody.replace('children[0]', 'children[1]');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  assert.match(review, /Every matching item[\s\S]*1 of 2 visible items[\s\S]*including 1 of the original matches/);
  assert.doesNotMatch(review, /Village|Hills/);
  assert.deepEqual(net.requests, ['/', '/']);
});

test('keyboard and Virtual carry the starting list limitation from visit review to export', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  net.body = `<fieldset><legend>Access</legend>
    <label><input type="checkbox" aria-controls="parks">Free</label></fieldset>
    <ul id="parks" aria-label="Parks">
      <li><a href="/p">Park</a><dl><dt>Access</dt><dd>Free</dd></dl></li>
      <li><a href="/g">Garden</a><dl><dt>Access</dt><dd>Paid</dd></dl></li>
    </ul><script>
      const x = new XMLHttpRequest();
      x.open('GET', '/data-marker?sort=private-marker');
      x.send();
      document.querySelector('input').onchange = () => parks.children[1].hidden = true;
    </script>`;
  await input.fill(start);
  await brief.fill('Filter by Free');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Some items may be missing from the start/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  assert.match(review, /blocked 1 background request[\s\S]*only the items visible before selection[\s\S]*1 of 2 visible items/);
  assert.doesNotMatch(review, /data-marker|private-marker/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  assert.match(await read('Allow one run'), /block the same request[\s\S]*only the items visible before selection/);
  await press('Back to saved journey');
  await heading('Revision 1 saved');
  await press('Review export');
  await heading('Review your export');
  assert.match(await read('Download journey ZIP'), /only the items visible before selection/);
  assert.deepEqual(net.requests, ['/']);
});

for (const bag of [false, true]) test('keyboard and Virtual explain the menu check with a blocked ' +
  (bag ? 'shopping bag' : 'ordinary') + ' request', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  net.body = `<nav aria-label="Primary">
    <button type="button" onfocus="topics.hidden=false">Field notes</button>
    <section hidden id="topics" aria-label="Coast"><a href="/article">Sea birds</a></section>
    </nav><script>
      const x = new XMLHttpRequest();
      x.open('GET', '/data-marker?sort=private-marker');
      x.send();
    </script>`;
  if (bag) net.body = net.body.replace('/data-marker', '/bag/data-marker')
    .replace('<button type="button"', '<a href="/buy-guides"').replace('</button>', '</a>');
  net.article = '<main><h1>Sea birds</h1></main>';
  await input.fill(start);
  await brief.fill('Focus on Field notes in the top nav\nFollow Sea birds under Coast');
  await press('Review new site');
  await heading('Allow this guest journey?');
  const limits = await read('Allow exploration');
  assert.match(limits, /including one for a shopping bag[\s\S]*menu opens, the requested link appears/);
  assert.match(limits, /Focus and hover[\s\S]*Protected destinations stay blocked/);
  assert.match(limits, /up to three seconds for the menu[\s\S]*repeat the action/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  assert.match(review, /blocked 1 background request[\s\S]*other menu items are missing[\s\S]*Coast[\s\S]*Sea birds/);
  assert.equal(/link stays unopened/.test(review), bag);
  assert.doesNotMatch(review, /This filter check|data-marker|private-marker|buy-guides/);
  const limitation = /blocked a shopping bag request before sending it[\s\S]*missing or out of date/;
  assert.equal(limitation.test(review), bag);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  const run = await read('Allow one run');
  assert.equal(limitation.test(run), bag);
  assert.match(run, /block the same request[\s\S]*other menu items are missing/);
  await press('Back to saved journey');
  await heading('Revision 1 saved');
  await press('Review export');
  await heading('Review your export');
  const download = await read('Download journey ZIP');
  assert.equal(limitation.test(download), bag);
  assert.match(download, /other menu items are missing/);
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('keyboard and Virtual explain a protected shopping address without claiming a bag change', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  net.body = `<nav aria-label="Primary">
    <button type="button" onfocus="topics.hidden=false">Field notes</button>
    <section hidden id="topics" aria-label="Coast"><a href="/article">Sea birds</a></section>
    </nav><script>
      const x = new XMLHttpRequest();
      x.open('GET', '/basket/update/hidden-marker?view=private-marker');
      x.send();
    </script>`;
  await input.fill(start);
  await brief.fill('Focus on Field notes in the top nav\nFollow Sea birds under Coast');
  await press('Review new site');
  await heading('Allow this guest journey?');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const message = await read('Start a new journey');
  assert.match(message, /blocked a background request before sending it[\s\S]*rule for shopping bags/);
  assert.match(message, /cannot tell us whether[\s\S]*Earlier requests may have reached[\s\S]*First unconfirmed instruction[\s\S]*Field notes/);
  assert.doesNotMatch(message, /private-marker|hidden-marker|basket|XMLHttpRequest|shoppingBag|work without it/);
  assert.deepEqual(net.requests, ['/']);
});

test('keyboard and Virtual distinguish an unclear destination from a header link before visiting', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  net.body = '<header><nav><a href="/article">Exhibits</a></nav></header>';
  net.article = '<h1>Exhibits</h1>';
  await input.fill(start);
  await brief.fill('Go to Exhibits in navigation');
  await press('Review new site');
  await heading('Check your instructions');
  assert.match(await read('Edit brief'), /Line 1[\s\S]*link name[\s\S]*No page was requested[\s\S]*Go to Exhibits/);
  await press('Edit brief');
  await brief.fill('Go to Exhibits using the header navigation');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Follow the link “Exhibits” in the header navigation/);
  assert.deepEqual(net.requests, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /Exhibits[\s\S]*header navigation/);
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('keyboard and Virtual explain a literal navigation label, a possible dialog and a competing button', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  const text = 'Activate Calendar Dialog under Widgets in the side navigation';
  const link = '<a href="/article">Calendar Dialog</a>';
  const button = '<button aria-haspopup="dialog">Calendar</button>';
  net.body = '<aside><nav><section aria-label="Widgets">' + link + button + '</section></nav></aside>';
  net.article = '<h1>Calendar Dialog</h1>';
  await input.fill(start);
  await brief.fill('Open Calendar Dialog');
  await press('Review new site');
  await heading('Check your instructions');
  assert.match(await read('Edit brief'), /link name[\s\S]*open a dialog[\s\S]*No page was requested[\s\S]*Open Calendar Dialog/);
  await press('Edit brief');
  await brief.fill(text);
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Follow the link “Calendar Dialog” under “Widgets” in the side navigation[\s\S]*only a link/);
  assert.deepEqual(net.requests, []);
  await press('Allow exploration');
  await heading('Exploration stopped');
  assert.match(await read('Start a new journey'), /another control[\s\S]*Calendar Dialog/);
  assert.deepEqual(net.requests, ['/']);
  await press('Edit brief');
  assert.equal(await brief.inputValue(), text);
  net.body = net.body.replace(button, '');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /Calendar Dialog[\s\S]*Widgets[\s\S]*side navigation/);
  assert.deepEqual(net.requests, ['/', '/', '/article']);
});

test('keyboard and Virtual review a heading choice, explain a missing scope and confirm the result', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  const request = 'Pick Compact under the Layout heading';
  net.body = '<section aria-label="Layout"><h2 id="layout">Layout</h2>' +
    '<label><input type="radio" name="density">Compact</label></section>';
  await input.fill(start);
  await brief.fill(request);
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Pick “Compact” under the “Layout” heading[\s\S]*selected/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Exploration stopped');
  assert.match(await read('Start a new journey'), /could not verify[\s\S]*heading[\s\S]*Compact/);
  await press('Edit brief');
  assert.equal(await brief.inputValue(), request);
  net.body = net.body.replace('aria-label="Layout"', 'aria-labelledby="layout"');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /radio button “Compact”[\s\S]*Layout[\s\S]*selected/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  assert.deepEqual(net.requests, ['/', '/']);
});

test('keyboard and Virtual review a dialog launcher and explain the limit on a following action', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  const request = 'Activate Preview Dialog';
  net.body = '<button type="button" aria-haspopup="dialog" aria-controls="notes" onclick="notes.showModal()">Preview Dialog</button>' +
    '<dialog aria-label="Reading notes" id="notes"><button>Proceed</button></dialog>';
  await input.fill(start);
  await brief.fill(request + '\nActivate Confirm');
  await press('Review new site');
  await heading('Check your instructions');
  assert.match(await read('Edit brief'), /cannot take the next action[\s\S]*No page was requested[\s\S]*Activate Confirm/);
  await press('Edit brief');
  await expect(brief).toHaveValue(request + '\nActivate Confirm');
  await brief.fill(request + '\nStop when the dialog opens');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /button “Preview Dialog”[\s\S]*focus moves inside[\s\S]*cannot press/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /Preview Dialog[\s\S]*Reading notes[\s\S]*focus moves inside/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  assert.deepEqual(net.requests, ['/']);
});

test('keyboard and Virtual review the dialog action limit, a stop and the verified focus return', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  const request = 'Activate Preview Dialog\nActivate Proceed\nStop when the dialog closes\nNever submit';
  const open = '<button type="button" aria-haspopup="dialog" aria-controls="demo" commandfor="demo" command="show-modal">Preview Dialog</button>';
  net.body = open + '<dialog aria-label="Demo" id="demo"><button type="button" commandfor="demo" command="request-close">Proceed</button></dialog>';
  await input.fill(start);
  await brief.fill(request);
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Preview Dialog[\s\S]*Proceed[\s\S]*only if[\s\S]*blocks site scripts[\s\S]*cannot give consent/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Exploration stopped');
  assert.match(await read('Start a new journey'), /could not verify that the button only closes[\s\S]*Proceed/);
  await press('Edit brief');
  await expect(brief).toHaveValue(request);
  net.body = net.body.replace('request-close', 'close');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  assert.match(review, /Demo[\s\S]*focus moves inside[\s\S]*Proceed[\s\S]*focus returns/);
  assert.doesNotMatch(review, /No control inside is activated/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  assert.deepEqual(net.requests, ['/', '/']);
});

test('keyboard and Virtual distinguish stylesheet stages before and after a local write', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  const path = '/hidden-marker.css';
  net.body = '<link rel="stylesheet" href="' + path + '"><a href="/article">Read article</a>';
  await input.fill(start);
  await brief.fill('Follow Read article');
  for (const [stage, pattern] of [
    ['lookup', /look up or verify the site address[\s\S]*did not send this stylesheet request/],
    ['connection', /establish a verified connection[\s\S]*did not send this stylesheet request/],
    ['dispatch', /tried to send the stylesheet request[\s\S]*could not confirm how much was sent/],
    ['waiting', /finished sending the stylesheet request[\s\S]*could not confirm that the site received it/],
  ]) {
    net.onLookup = net.hold = undefined;
    net.authorized = true;
    net.onRequest = () => {
      if (net.requests.at(-1) === '/') {
        if (stage === 'lookup') net.onLookup = () => { throw new Error('private-marker'); };
        if (stage === 'connection') net.authorized = false;
      } else net.hold = req => {
        if (stage === 'waiting') req.emit('finish');
        req.emit('error', new Error('private-marker'));
      };
    };
    if (stage !== 'lookup') await press('Edit brief');
    await press('Review new site');
    await heading('Allow this guest journey?');
    assert.deepEqual(net.requests, []);
    await press('Allow exploration');
    await heading('Exploration stopped');
    const message = await read('Start a new journey');
    assert.match(message, /stopped while loading a stylesheet/);
    assert.match(message, pattern);
    assert.match(message, /Earlier requests may have reached the site[\s\S]*First unconfirmed instruction[\s\S]*Read article/);
    assert.doesNotMatch(message, /hidden-marker|private-marker|stylesheetStage|outside this guest journey|A request may have been sent/);
    const attempted = stage === 'dispatch' || stage === 'waiting';
    if (attempted) assert.doesNotMatch(message, /did not send/);
    assert.deepEqual(net.requests.splice(0), attempted ? ['/', path] : ['/']);
  }
});

test('keyboard and Virtual distinguish a withheld external script from earlier requests and clicks', async t => {
  const { net, page, input, brief, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page, 155);
  const goal = 'Go to Guides, find Alpine Trails and open the article.';
  const script = '<script src="https://other.example.org/hidden-marker.js"></script>';
  await input.fill(start);
  await brief.fill(goal);
  for (const initial of [true, false]) {
    net.body = (initial ? script : '') + '<a href="/article">Guides</a>';
    net.article = '<h1>Guides</h1>' + (initial ? '' : script);
    await press('Review new site');
    await heading('Allow this guest journey?');
    assert.deepEqual(net.requests, []);
    await press('Allow exploration');
    await heading('Exploration stopped');
    const message = await read('Start a new journey');
    assert.match(message, /script from outside the allowed site[\s\S]*blocked the script request before sending it/);
    assert.match(message, /could change how the page works[\s\S]*Keep your instructions as written/);
    if (initial) {
      assert.match(message, /requested the starting page[\s\S]*before trying any of your steps/);
    } else {
      assert.doesNotMatch(message, /before trying any of your steps/);
      assert.match(message, /Earlier requests may have reached the site/);
    }
    assert.match(message, /No journey was saved[\s\S]*First unconfirmed instruction[\s\S]*Guides[\s\S]*Not reached[\s\S]*Alpine Trails/);
    assert.match(message, /Stopping point[\s\S]*No separate test or screen reader run/);
    assert.doesNotMatch(message, /outside this guest journey|A request may have been sent|other\.example|hidden-marker/);
    await press('Edit brief');
    await expect(brief).toBeFocused();
    await expect(brief).toHaveValue(goal);
    assert.deepEqual(net.requests.splice(0), initial ? ['/'] : ['/', '/article']);
  }

  // A same-site script denied by the server was actually requested.
  net.body = '<script src="/hidden-marker.js"></script><a href="/article">Guides</a>';
  net.scripts = { '/hidden-marker.js': { status: 403, body: 'hidden-response' } };
  await press('Review new site');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const denied = await read('Start a new journey');
  assert.match(denied, /Script blocked[\s\S]*sent the request and stopped before using the response/);
  assert.doesNotMatch(denied, /before sending it|outside the allowed site|hidden-marker|hidden-response/);
  assert.deepEqual(net.requests, ['/', '/hidden-marker.js']);
});

test('keyboard and Virtual distinguish a denied starting page from a denied destination or stylesheet', async t => {
  const { net, page, input, brief, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page, 155);
  const goal = 'Follow Read article\nOpen Photos';
  await input.fill(start);
  await brief.fill(goal);
  for (const [path, status] of [['/', 401], ['/', 403], ['/article', 403], ['/style.css', 401]]) {
    net.body = (path.endsWith('.css') ? '<link rel="stylesheet" href="/style.css">' : '') +
      '<a href="/article">Read article</a>';
    net.scripts = { [path]: { status, body: 'private-marker', headers: { 'x-info': 'hidden-marker' } } };
    await press('Review new site');
    await heading('Allow this guest journey?');
    assert.deepEqual(net.requests, []);
    await press('Allow exploration');
    await heading('Exploration stopped');
    const message = await read('Start a new journey');
    if (path === '/') {
      assert.match(message, /site denied this guest access to the starting page[\s\S]*before trying any of your steps/);
      assert.match(message, /Check the starting address[\s\S]*Changing the steps won’t grant access/);
    } else {
      assert.doesNotMatch(message, /access to the starting page|before trying any of your steps/);
      assert.match(message, path === '/article' ? /Page blocked/ : /Stylesheet blocked/);
    }
    assert.match(message, /No journey was saved[\s\S]*sent the request[\s\S]*First unconfirmed instruction[\s\S]*Read article[\s\S]*Not reached[\s\S]*Photos/);
    assert.match(message, /Stopping point[\s\S]*No separate test or screen reader run/);
    assert.doesNotMatch(message, /outside this guest journey|private-marker|hidden-marker|401|403|accessDenied/);
    await press('Edit brief');
    await expect(brief).toBeFocused();
    await expect(brief).toHaveValue(goal);
    assert.deepEqual(net.requests.splice(0), path === '/' ? ['/'] : ['/', path]);
  }
});

test('keyboard and Virtual explain a blocked guest response without exposing response data', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  net.body = '<link rel="stylesheet" href="/hidden-marker.css"><a href="/article">Read article</a>';
  net.scripts = { '/hidden-marker.css': { headers: { 'content-type': 'text/css', 'content-disposition': 'inline; filename=private-marker' } } };
  await input.fill(start);
  await brief.fill('Follow Read article');
  await press('Review new site');
  await heading('Allow this guest journey?');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const message = await read('Start a new journey');
  assert.match(message, /Stylesheet blocked[\s\S]*display the file inline[\s\S]*sent the request and stopped before using the response/);
  assert.match(message, /First unconfirmed instruction[\s\S]*Read article/);
  assert.doesNotMatch(message, /hidden-marker|private-marker|inlineDisposition|before sending it/);
  assert.deepEqual(net.requests, ['/', '/hidden-marker.css']);
  function respond(disposition) {
    net.scripts['/hidden-marker.css'] = { body: 'a{color:navy}',
      headers: { 'content-type': 'text/css', 'content-disposition': disposition },
      fields: { 'content-type': ['text/css'], 'content-disposition': [disposition] } };
  }
  respond('inline; filename=private-marker.css');
  await press('Edit brief');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const mismatch = await read('Start a new journey');
  assert.match(mismatch, /could not match the suggested filename to the requested file/);
  assert.doesNotMatch(mismatch, /hidden-marker|private-marker|inlineNameMismatch/);
  respond('inline; filename=hidden-marker.css');
  net.article = '<h1>Read article</h1>';
  await press('Edit brief');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /ignored the display instruction[\s\S]*verify the same stylesheets/);
});

test('keyboard and Virtual explain inline script verification without exposing files or adding a decision', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  const path = '/hidden-marker.js';
  const header = 'inline; filename=hidden-marker.js';
  net.scripts = { [path]: { headers: { 'content-type': 'text/javascript', 'content-disposition': header },
    fields: { 'content-type': ['text/javascript'], 'content-disposition': [header] },
    body: 'document.querySelector("label").hidden=false' } };
  const label = '<label hidden><input type="checkbox">Coastal</label>';
  net.body = label + '<script>document.head.append(Object.assign(document.createElement("script"),{src:"' + path + '"}))</script>';
  await input.fill(start);
  await brief.fill('Check the Coastal checkbox');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const stop = await read('Start a new journey');
  assert.match(stop, /no matching script entry on the original page[\s\S]*sent the request and stopped before using the response/);
  assert.match(stop, /First unconfirmed instruction[\s\S]*Coastal/);
  assert.match(stop, /Code in the original page requested the file/);
  assert.doesNotMatch(stop, /hidden-marker|scriptSource|scriptInitiator|documentScript/);
  // Keep the load-blocking request. A preload alone can outlive the load event.
  net.body = '<link rel="preload" as="script" href="' + path + '">' + net.body;
  await press('Edit brief');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const early = await read('Start a new journey');
  assert.match(early, /early loading without a matching instruction to run it[\s\S]*First unconfirmed instruction[\s\S]*Coastal/);
  assert.match(early, /requested the file for early loading/);
  assert.doesNotMatch(early, /hidden-marker|scriptSource|preload/);
  net.scripts['/parent-marker.js'] = { headers: { 'content-type': 'text/javascript' },
    body: 'document.head.append(Object.assign(document.createElement("script"),{src:"' + path + '"}))' };
  net.body = '<script src="/parent-marker.js"></script>' + label;
  await press('Edit brief');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const parent = await read('Start a new journey');
  assert.match(parent, /script the browser had already checked on this page requested the file[\s\S]*First unconfirmed instruction/);
  assert.match(parent, /add content at the end of a page section \(append\)/);
  assert.doesNotMatch(parent, /parent-marker|hidden-marker|externalScript|scriptInitiator|importOperation/);
  net.scripts['/parent-marker.js'] = { body: 'true?import("' + path + '"):null',
    headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
    fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } };
  await press('Edit brief');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const uncertain = await read('Start a new journey');
  assert.match(uncertain, /could not tell how the script requested this file[\s\S]*First unconfirmed instruction/);
  assert.doesNotMatch(uncertain, /parent-marker|hidden-marker|importOperation|page section \(append\)/);
  net.body = '<script defer src="' + path + '"></script>' + label;
  await press('Edit brief');
  await press('Review new site');
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  assert.match(review, /ignored the display instruction[\s\S]*same external scripts[\s\S]*Coastal/);
  assert.doesNotMatch(review, /hidden-marker|older label/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  assert.match(await read('Allow one run'), /same external scripts/);
  assert.deepEqual(net.requests, ['/', path, '/', path, '/', '/parent-marker.js', path, '/', '/parent-marker.js', path, '/', path]);
});

test('keyboard and Virtual separate an unverified page stop from browser operation diagnostics', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  await input.fill(start);
  await brief.fill('Follow Read article');
  for (const [index, trigger] of [
    "console.warn('a11yQuest:scope-stop')",
    "try{eval('1')}catch{}",
    "document.body.append(document.createElement('iframe'))",
  ].entries()) {
    net.body = '<a href="/article">Read article</a><script>' + trigger + '</script>';
    if (index) await press('Edit brief');
    await press('Review new site');
    await press('Allow exploration');
    await heading('Exploration stopped');
    const speech = await read('Start a new journey');
    assert.match(speech, /First unconfirmed instruction[\s\S]*Read article/);
    assert.doesNotMatch(speech, /scope-stop|operationRule|a11yQuest:|frameattached|pageSignal/);
    if (index === 2) assert.match(speech, /another frame inside the page/);
    else assert.match(speech, /message alone cannot tell us/);
    assert.equal(speech.includes('security rule blocked running text as code'), index === 1);
    assert.deepEqual(net.requests.splice(0), ['/']);
  }
});

for (const count of [1, 2]) test('keyboard and Virtual explain blocked evaluation recovery and independent replay with ' + count + ' report(s)', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  const header = '<header><nav><a href="/article">Exhibits</a></nav></header>';
  const attempt = 'try{eval("1")}catch{}';
  net.article = '<h1>Exhibits</h1>';
  net.body = header + '<script>' + attempt.repeat(3) + '</script>';
  await input.fill(start);
  await brief.fill('Go to Exhibits using the header navigation');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /blocks attempts to run text as code[\s\S]*header link[\s\S]*up to two verified blocks/);
  await press('Allow exploration');
  await heading('Exploration stopped');
  const firstStop = await read('Start a new journey');
  assert.match(firstStop, /third report exceeded the two-report limit[\s\S]*First unconfirmed instruction[\s\S]*Exhibits/);
  assert.doesNotMatch(firstStop, /evaluationReports|twice|two attempts|scriptId|columnNumber/);
  assert.deepEqual(net.requests.splice(0), ['/']);
  net.body = header + '<script>' + attempt + '</script>';
  net.headers['content-security-policy'] = "script-src 'unsafe-inline' https:";
  await press('Edit brief');
  await press('Review new site');
  await heading('Allow this guest journey?');
  await press('Allow exploration');
  await heading('Exploration stopped');
  const secondStop = await read('Start a new journey');
  assert.match(secondStop, /same place in the code[\s\S]*One attempt can trigger several reports[\s\S]*First unconfirmed instruction[\s\S]*Exhibits/);
  assert.doesNotMatch(secondStop, /script-src|evaluationReports|twice|two attempts/);
  assert.deepEqual(net.requests.splice(0), ['/']);
  net.headers = {};
  net.body = header + '<script>' + attempt.repeat(count) + '</script>';
  await press('Edit brief');
  await press('Review new site');
  await heading('Allow this guest journey?');
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  const message = count === 2 ? /two places[\s\S]*verify both blocks in the same order and check each step again/
    : /blocked one attempt to run text as code[\s\S]*verify the same block and check each step again/;
  assert.match(review, message);
  assert.doesNotMatch(review, /evaluationDigest|reportRefusal|blockedEvaluation|\b[a-f0-9]{64}\b/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  assert.match(await read('Allow one run'), message);
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('keyboard and Virtual explain a direct import on review and separate replay', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  const file = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
    fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
  net.scripts = { '/parent-marker.js': file('import("/child-marker.js")'),
    '/child-marker.js': file('document.querySelector("label").hidden=false') };
  net.body = '<label hidden><input type="checkbox">Coastal</label><script src="/parent-marker.js"></script>';
  await input.fill(start);
  await brief.fill('Check the Coastal checkbox');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /one extra same-site script/);
  assert.deepEqual(net.requests, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  const review = await read('Approve and save plan');
  assert.match(review, /directly requested another script[\s\S]*same page, request and files[\s\S]*Coastal/);
  assert.doesNotMatch(review, /parent-marker|child-marker|directImports|importRule/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Review Playwright run');
  await heading('Allow one Playwright run?');
  assert.match(await read('Allow one run'), /directly requested another script/);
  assert.deepEqual(net.requests, ['/', '/parent-marker.js', '/child-marker.js']);
});

test('keyboard and Virtual explain script insertion without disclosing the file or carrying over a reason', async t => {
  const { net, page, key, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  const file = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
    fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
  net.body = '<label hidden><input type="checkbox">Coastal</label><script src="/parent-marker.js"></script>';
  await input.fill(start);
  await brief.fill('Check the Coastal checkbox');
  for (const value of ['"/child-marker.js"', 'address']) {
    net.scripts = { '/parent-marker.js': file('function add(address){const s=document.createElement("script");s.src=' +
      value + ';document.head.appendChild(s)}add("/child-marker.js")'), '/child-marker.js': file('void 0;') };
    if (value === 'address') await press('Edit brief');
    await press('Review new site');
    await heading('Allow this guest journey?');
    assert.deepEqual(net.requests, []);
    await press('Allow exploration');
    await heading('Exploration stopped');
    const summary = page.locator('summary').filter({ hasText: 'Script check details' });
    const explanation = await read('Start a new journey');
    assert.match(explanation, /kept this script from running[\s\S]*work without it[\s\S]*Keep your instructions as written[\s\S]*First unconfirmed instruction[\s\S]*Coastal/);
    await expect(summary).toBeVisible();
    await expect(page.getByText(/add an element to the page/)).toBeHidden();
    for (let i = 0; i < 20 && !await summary.evaluate(el => el === document.activeElement); i++) await key('Tab');
    await expect(summary).toBeFocused();
    await key('Enter');
    await expect(page.getByText(/add an element to the page/)).toBeVisible();
    const speech = await read('Start a new journey');
    assert.match(speech, /add an element to the page[\s\S]*stopped before using the response[\s\S]*First unconfirmed instruction[\s\S]*Coastal/);
    assert.equal(speech.includes('could not confirm which element requested it'), value !== 'address');
    assert.equal(speech.includes('file address from another part of the code'), value === 'address');
    assert.equal(speech.includes('could not verify which file belonged to the new element'), value === 'address');
    await key('Space');
    await expect(summary).toBeFocused();
    await expect(page.getByText(/add an element to the page/)).toBeHidden();
    assert.equal(await page.getByRole('button', { name: 'Approve and save plan' }).count(), 0);
    assert.doesNotMatch(speech, /parent-marker|child-marker|insertionRule|importOperation|columnNumber/);
    assert.deepEqual(net.requests.splice(0), ['/', '/parent-marker.js', '/child-marker.js']);
  }
});

test('keyboard and Virtual explain a missing guest notification and keep the first action unconfirmed', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  net.body = '<header><nav><a href="/article">Exhibits</a></nav></header>' +
    '<script>addEventListener("securitypolicyviolation",e=>e.stopImmediatePropagation(),true);try{eval("1")}catch{}</script>';
  await input.fill(start);
  await brief.fill('Go to Exhibits using the header navigation');
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.deepEqual(net.requests, []);
  await press('Allow exploration');
  await heading('Exploration stopped');
  const stop = await read('Start a new journey');
  assert.match(stop, /guest session notification was still missing[\s\S]*before your first action[\s\S]*First unconfirmed instruction[\s\S]*Exhibits/);
  assert.doesNotMatch(stop, /evaluationMissing|evaluationRule|reportRefusal|scriptId|columnNumber|securitypolicyviolation/);
  assert.deepEqual(net.requests, ['/']);
});

test('keyboard and Virtual explain script timing and keep the first unconfirmed action', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page);
  const add = 'const node=document.createElement("script");node.type="module";' +
    'node.src="/private-marker.js";document.head.appendChild(node)';
  net.scripts = { '/private-marker.js': { headers: { 'content-type': 'application/x-javascript' }, body: 'void 0;' } };
  await input.fill(start);
  await brief.fill('Check the Coastal checkbox');
  for (const [index, [code, message]] of [
    ['addEventListener("load",()=>{import("/other.js")})', /script check was still in progress[\s\S]*waiting for a response/],
    [add, /same script again[\s\S]*before sending the repeated request/],
    ['document.querySelector("input").onchange=()=>{' + add.replace('private-marker', 'other') + '}',
      /another script after the browser finished checking/],
  ].entries()) {
    net.hold = undefined;
    net.onRequest = () => {
      if (net.requests.at(-1) === '/other.js') net.hold = req => req.emit('finish');
    };
    net.body = '<label><input type="checkbox">Coastal</label><script src="/private-marker.js"></script><script>' + code + '</script>';
    if (index) await press('Edit brief');
    await press('Review new site');
    await heading('Allow this guest journey?');
    assert.deepEqual(net.requests, []);
    await press('Allow exploration');
    await heading('Exploration stopped');
    const speech = await read('Start a new journey');
    assert.match(speech, message);
    assert.match(speech, /First unconfirmed instruction[\s\S]*Coastal/);
    assert.doesNotMatch(speech, /private-marker|other\.js|scriptRule|scriptStage|scriptChanged/);
    assert.equal(net.requests.splice(0).length, index === 0 ? 3 : 2);
  }
});

test('keyboard and Virtual review a paired edit before the visit, save and ZIP preview', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 2, {});
  const read = await reader(page);
  net.body = '<section aria-labelledby="layout"><h1 id="layout">Layout</h1>' +
    '<label><input type="radio" name="mode">Small</label><label><input type="radio" name="mode">Large</label></section>' +
    '<button type="button" aria-haspopup="dialog" aria-controls="demo" commandfor="demo" command="show-modal">Preview Dialog</button>' +
    '<dialog aria-label="Demo" id="demo"><button type="button" commandfor="demo" command="close">Done</button>' +
    '<button type="button" commandfor="demo" command="close">Cancel</button></dialog>';
  await input.fill(start);
  await brief.fill('Pick Small under the Layout heading\nActivate Preview Dialog\nActivate Done');
  await press('Review new site');
  await press('Allow exploration');
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Revise journey');
  await heading('Revise your journey');
  assert.match(await read('Review change'), /choice and the last dialog button together[\s\S]*Small[\s\S]*Done/);
  const field = page.getByLabel('What should change?');
  const request = 'Instead of picking Small pick Large, and instead of Done as the last step, activate Cancel';
  await field.fill(request.replace('Done', 'Other'));
  await press('Review change');
  await expect(page.locator('#error')).toBeFocused();
  await expect(page.locator('#error')).toContainText('Name the current choice');
  await page.getByRole('link', { name: 'Go to What should change?' }).press('Enter');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(request.replace('Done', 'Other'));
  await field.fill(request);
  await press('Review change');
  await heading('Allow this guest journey?');
  await press('Decline visit');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(request);
  await expect(page.getByRole('status')).toContainText('Visit declined. No page was requested. Choose Review change');
  const lines = 'Select the radio button "Large" instead of "Small"\nStop by activating Cancel instead of Done';
  const blocked = lines.replace('Large', 'Submit');
  await field.fill(blocked);
  await press('Review change');
  await expect(page.locator('#error')).toBeFocused();
  await expect(page.locator('#error')).toContainText('outside the visit rules');
  await page.getByRole('link', { name: 'Go to line 1 in What should change?' }).press('Enter');
  await expect(field).toBeFocused();
  assert.equal(await field.evaluate(f => f.value.slice(f.selectionStart, f.selectionEnd)), blocked.split('\n')[0]);
  const typo = lines.replace('Done', 'Other');
  await field.fill(typo);
  await press('Review change');
  await expect(page.locator('#error')).toBeFocused();
  await expect(page.locator('#error')).toContainText('Name the new button');
  await page.getByRole('link', { name: 'Go to line 2 in What should change?' }).press('Enter');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(typo);
  assert.equal(await field.evaluate(f => f.value.slice(f.selectionStart, f.selectionEnd)), typo.split('\n')[1]);
  await page.keyboard.type(lines.split('\n')[1]);
  await press('Review change');
  await heading('Allow this guest journey?');
  await expect(page.locator('p.briefCopy').filter({ hasText: 'Stop by activating' })).toHaveJSProperty('innerText', lines);
  await press('Decline visit');
  await expect(field).toHaveValue(lines);
  await press('Review change');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Steps to try[\s\S]*Large[\s\S]*Layout[\s\S]*Preview Dialog[\s\S]*Cancel/);
  assert.deepEqual(net.requests, ['/']);
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /Changes from revision 1 to revision 2[\s\S]*Small[\s\S]*Large[\s\S]*Done[\s\S]*Cancel/);
  await press('Approve and save plan');
  await heading('Revision 2 saved');
  await press('Review export');
  await heading('Review your export');
  assert.match(await read('Download journey ZIP'), /revision-2-[a-f0-9]{10}\.zip[\s\S]*Large[\s\S]*Cancel/);
  assert.deepEqual(net.requests, ['/', '/']);
});

test('keyboard and Virtual review sidebar focus and hover without allowing a click', async t => {
  const { net, page, input, brief, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page);
  net.body = '<aside aria-label="Subjects"><button type="button">Poetry</button><a href="/article">History</a></aside>' +
    '<main><button type="button">Poetry in the sidebar</button><a href="/other">History</a></main>';
  await input.fill(start);
  const request = 'Focus on Poetry in the sidebar\nHover over History in the sidebar';
  await brief.fill(request.replace('Focus on', 'Activate'));
  await press('Review new site');
  await heading('Check your instructions');
  assert.match(await read('Edit brief'), /For a sidebar[\s\S]*No page was requested/);
  await press('Edit brief');
  await brief.fill(request);
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Move focus to “Poetry” in the sidebar without activating it[\s\S]*Hover over “History” in the sidebar/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /Move focus to “Poetry” in the sidebar[\s\S]*Hover over “History” in the sidebar/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  assert.deepEqual(net.requests, ['/']);
});

test('keyboard and Virtual review both links in a named article request before any visit', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page, 175);
  const request = 'Go to Guides, find Alpine Trails and open the article.';
  await input.fill(start);
  await brief.fill(request);
  await press('Review new site');
  await heading('Allow this guest journey?');
  const review = await read('Allow exploration');
  assert.match(review, /This visit hasn’t started[\s\S]*Follow the link “Guides” on the current page[\s\S]*Follow the link “Alpine Trails” on the current page/);
  await press('Decline visit');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(request);
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(net.requests, []);
});

test('keyboard and Virtual can decline a named page link and correct the draft before a fresh decision', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  const read = await reader(page, 175);
  const name = page.getByLabel('Journey name (optional)');
  await name.fill('Museum trip');
  await input.fill(start);
  const request = 'Go to Exhibits, activate Arctic, open the Polar Guide, then expand Habitat.';
  await brief.fill(request);
  await press('Review new site');
  await heading('Allow this guest journey?');
  const review = await read('Allow exploration');
  assert.match(review, /This visit hasn’t started[\s\S]*Follow the link “Exhibits” on the current page[\s\S]*Arctic[\s\S]*Polar Guide[\s\S]*Expand “Habitat”/);
  assert.match(review, /Decline to edit your draft[\s\S]*exploration starts now[\s\S]*Decline visit[\s\S]*Allow exploration/);
  await press('Decline visit');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(request);
  await expect(input).toHaveValue(start);
  await expect(name).toHaveValue('Museum trip');
  await expect(page.getByRole('status')).toContainText('Visit declined. No page was requested. Choose Review new site');
  assert.deepEqual(net.lookups, []);
  await page.keyboard.type(request.replace('Habitat', 'Wildlife'));
  await press('Review new site');
  await heading('Allow this guest journey?');
  const next = await read('Allow exploration');
  assert.match(next, /Expand “Wildlife”/);
  assert.doesNotMatch(next, /Habitat|Visit declined/);
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(net.requests, []);
});

test('a lost decline reply keeps the review available without claiming a result or starting a visit', async t => {
  const { net, page, brief, input, press, heading } = await guestEditor(t, 0, {});
  await input.fill(start);
  await brief.fill('Open Read article');
  await press('Review new site');
  await heading('Allow this guest journey?');
  await page.route('**/api/explorestop', async route => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await press('Decline visit');
  await expect(page.locator('#error')).toBeFocused();
  await expect(page.locator('#error')).toContainText('Try declining the visit again');
  await expect(page.getByRole('status')).toBeEmpty();
  await press('Decline visit');
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue('Open Read article');
  await expect(page.getByRole('status')).toContainText('Visit declined');
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(net.requests, []);
});

test('keyboard and Virtual review a terminal disclosure and hear its boundary before allowing any visit', async t => {
  const { net, page, input, brief, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page, 175);
  net.body = '<a href="/article">Exhibits</a>';
  net.article = '<h1>Exhibits</h1><a href="/arctic">Arctic</a>';
  net.scripts = {
    '/arctic': { body: '<h1>Arctic</h1><a href="/polar">Polar Guide</a>' },
    '/polar': { body: '<h1>Polar Guide</h1><button type="button" id="label" aria-controls="details" aria-expanded="false" ' +
      'onclick="this.ariaExpanded=\'true\';details.hidden=false">Billing details</button>' +
      '<div role="region" hidden id="details" aria-labelledby="label">Past statements</div>' }
  };
  await input.fill(start);
  const goal = 'Go to Exhibits, activate Arctic, open the Polar Guide, then expand Billing details.';
  await brief.fill(goal.replace('Billing details', 'Habitat'));
  await press('Review new site');
  await press('Decline visit');
  await expect(brief).toBeFocused();
  await page.keyboard.type(goal);
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Follow the link “Exhibits”[\s\S]*Arctic[\s\S]*Polar Guide[\s\S]*Expand “Billing details”[\s\S]*Block further requests[\s\S]*then stop/);
  assert.deepEqual(net.lookups, []);
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /Expand “Billing details” with further requests blocked[\s\S]*labelled section becomes visible/);
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  assert.deepEqual(net.requests, ['/', '/article', '/arctic', '/polar']);
});

test('keyboard and Virtual review a section edit with the same request block and separate visit', async t => {
  const { net, page, input, brief, press, heading } = await guestEditor(t, 2, {});
  const read = await reader(page, 160);
  const panel = (id, title) => '<button type="button" id="toggle' + id + '" aria-expanded="false" aria-controls="' + id +
    '" onclick="this.ariaExpanded=\'true\';' + id + '.hidden=false">' + title + '</button>' +
    '<div role="region" hidden id="' + id + '" aria-labelledby="toggle' + id + '">Information</div>';
  net.body = '<h1>Library</h1>' + panel('archive', 'Billing summary') + panel('library', 'Public records');
  await input.fill(start);
  await brief.fill('Expand Billing summary');
  await press('Review new site');
  await heading('Allow this guest journey?');
  await press('Allow exploration');
  await heading('Review your new plan');
  await press('Approve and save plan');
  await heading('Revision 1 saved');
  await press('Revise journey');
  await heading('Revise your journey');
  assert.match(await read('Review change'), /Billing summary[\s\S]*Expand News instead/);
  const change = page.getByLabel('What should change?');
  await change.fill('Expand Public records instead of Other');
  await press('Review change');
  await expect(page.locator('#change')).toHaveValue('Expand Public records instead of Other');
  await expect(page.locator('#error')).toBeFocused();
  await expect(page.locator('#error')).toContainText('Name the new section to expand');
  await change.fill('Expand Public records instead');
  await press('Review change');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Public records[\s\S]*Block further requests[\s\S]*Billing summary/);
  assert.deepEqual(net.requests, ['/']);
  await press('Allow exploration');
  await heading('Review your new plan');
  assert.match(await read('Approve and save plan'), /Billing summary[\s\S]*Public records/);
  await press('Approve and save plan');
  await heading('Revision 2 saved');
  assert.deepEqual(net.requests, ['/', '/']);
});

test('keyboard and Virtual hear limited coverage before each restricted article decision and revision', async t => {
  const { net, page, key, button, input, brief, press, heading } = await guestEditor(t, 2, {});
  const read = await reader(page, 230);
  Object.assign(net, {
    body: '<h1>Home</h1><a href="/article">Guides</a>',
    article: '<h1>Guides</h1><a href="/alpine">Alpine Trails</a><a href="/forest">Forest Trails</a>',
    scripts: { '/alpine': { body: '<h1>Alpine Trails</h1>' }, '/forest': { body: '<h1>Forest Trails</h1>' } },
  });
  const option = page.getByRole('checkbox', { name: 'Use restricted mode for an article' });
  const wording = 'Go to Guides, find Alpine Trails and open the article.';
  await expect(option).toBeHidden();
  await input.fill(start);
  await brief.fill(wording);
  await expect(option).not.toBeChecked();
  await key('Tab');
  await expect(page.getByLabel('Journey name (optional)')).toBeFocused();
  await key('Tab');
  await expect(option).toBeFocused();
  await key('Space');
  await expect(button('Review AI interpretation')).toBeHidden();
  await press('Review new site');
  await heading('Allow the starting visit?');
  await press('Return without visiting');
  await expect(option).toBeChecked();
  await expect(brief).toHaveValue(wording);
  await input.fill('');
  await input.fill(start);
  await expect(option).toBeChecked();
  assert.deepEqual(net.lookups, []);
  await press('Review new site');
  for (const version of [1, 2]) {
    if (version === 2) {
      await heading('Revise your journey');
      await expect(button('Review AI interpretation')).toBeHidden();
      assert.match(await read('Review change'), /Limited coverage[\s\S]*first link and restricted mode stay the same/);
      await page.locator('#change').fill('Open Forest Trails instead.');
      await press('Review change');
    }
    for (const [title, action, count] of [
      ['Allow the starting visit?', 'Allow starting visit', 0],
      ['Allow action 1?', 'Allow this action', 1],
      ['Allow action 2?', 'Allow this action', 2],
      ['Review your new plan', 'Approve and save plan', 3],
      ['Revision ' + version + ' saved', 'Review Playwright run', 3],
      ['Allow one Playwright run?', 'Back to saved journey', 3],
      ['Revision ' + version + ' saved', version === 1 ? 'Revise journey' : 'Review export', 3],
      ...(version === 2 ? [['Review your export', 'Download journey ZIP', 3]] : []),
    ]) {
      await heading(title);
      const spoken = await read(action);
      assert.match(spoken, /Limited coverage[\s\S]*blocks page scripts and linked stylesheets[\s\S]*effect on each step is unknown[\s\S]*screen reader access were not tested/);
      assert(spoken.indexOf(action) > spoken.indexOf('access were not tested'));
      assert.deepEqual(net.requests, ['/', '/article', '/alpine', '/', '/article', '/forest'].slice(0, 3 * (version - 1) + count));
      if (action !== 'Download journey ZIP') await press(action);
    }
  }
});
