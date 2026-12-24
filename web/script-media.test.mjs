import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempDisposableSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { chromium } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../references/playwright/zip.mjs';
import { scriptChecks } from '../skills/a11yquest-playwright/scripts/script-media.mjs';
import { observeScriptRequests } from '../skills/a11yquest-playwright/scripts/script-initiator.mjs';
import { protectInteractive } from '../skills/a11yquest-playwright/scripts/interactive.mjs';
import { stylesheetPolicy } from '../skills/a11yquest-playwright/scripts/static-styles.mjs';
import { render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { run } from './artifacts.mjs';
import { workspace } from './workspace.mjs';

const type = 'application/x-javascript';
const asset = '/assets/swallow.js';
const tag = '<script defer src="' + asset + '"></script>';
const label = '<label hidden><input type="checkbox">Nesting</label>';
const reveal = 'document.querySelector("label").hidden=false; /* synthetic-marker */';
const script = (media = type, body = reveal) => ({ headers: { 'content-type': media }, body });
const brief = 'Check the Nesting checkbox';

function setup(t) {
  const net = transport(t.mock);
  net.body = tag + label;
  net.scripts = { [asset]: script() };
  const dir = mkdtempDisposableSync(join(tmpdir(), 'guest-script-'));
  const app = workspace(dir.path, { allowDiscovery: true });
  t.after(async () => { await app.close(); dir.remove(); });
  const preview = (text = brief) => app('explorepreview', { url: start, brief: text });
  const allow = ({ token }) => app('exploreallow', { token });
  const explore = async text => allow(await preview(text));
  return { net, app, preview, allow, explore, root: dir.path };
}

// Independent browser comparison. Serve the supplied content type unchanged,
// with nosniff, without using the a11yQuest guard or any external network.
test('Chromium accepts the compatibility type under nosniff and refuses plain text', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
  for (const media of ['text/javascript', type, 'text/plain']) {
    await page.route('**/*', route => route.fulfill(route.request().url() === start
      ? { contentType: 'text/html', body: tag + label }
      : { headers: { 'content-type': media, 'x-content-type-options': 'nosniff' }, body: reveal }), { times: 2 });
    await page.goto(start);
    assert.equal(await page.getByRole('checkbox', { name: 'Nesting' }).isVisible(), media !== 'text/plain', media);
  }
});

test('one guest decision supports the compatibility type and independent ZIP verification', async t => {
  const { app, net, preview, allow, root } = setup(t);
  const visit = await preview();
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.boundary);
  assert.equal(result.confirmed[0].check, 'checked');
  assert.equal(result.legacyScripts, 1);
  await assert.rejects(allow(visit));
  assert.deepEqual(net.requests, ['/', asset]);
  assert(net.connections.every(c => c.method === 'GET' && !c.headers.Cookie && !c.headers.Authorization));
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.usesLegacyScripts, true);
  const offline = workspace(root);
  const { cwd, contents } = await extract(t, offline, await offline('export', saved));
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /external scripts/);
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(Object.keys(record.plan.scripts[0]).length, 1);
  assert.equal(record.plan.scriptPolicy, 2);
  for (const scriptPolicy of [1, 3, null, '2']) assert.throws(() => render({ ...record.plan, scriptPolicy }));
  for (const scripts of [null, [], [null, null], [{}], [{ address: 'invalid' }], [{ ['a'.repeat(64)]: 'raw' }]]) {
    assert.throws(() => render({ ...record.plan, scripts }));
  }
  simulateDocuments(cwd, net.body, '', false, {}, net.scripts);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.requests, 2);
  for (const value of [result, record, offline.handoff(saved.key), contents.toString(), replay]) {
    assert.doesNotMatch(JSON.stringify(value), /swallow\.js|synthetic-marker/);
  }
});

test('only the requested alias and the existing optional UTF-8 parameter are supported', async t => {
  const { net, explore } = setup(t);
  for (const media of ['APPLICATION/X-JAVASCRIPT', type + '; charset=UTF-8', 'text/javascript', 'application/ecmascript']) {
    net.scripts[asset] = script(media);
    const result = await explore();
    assert.equal(result.status, 'complete', media);
  }
  for (const media of ['', 'text/plain', 'text/html', 'text/x-javascript', 'application/x-ecmascript',
    type + '2', type + '+json', type + '; charset=latin1', type + ';charset=utf-8;foo=bar',
    type + ';charset=utf-8;charset=utf-8', type + ',text/plain']) {
    net.scripts[asset] = script(media);
    const result = await explore();
    assert.equal(result.boundary, 'response', media);
    assert.equal(result.approve, undefined);
  }
  for (const extra of [{ status: 302 }, { distinct: [type, 'text/plain'] },
    ...[{ location: start }, { refresh: '0' }, { 'content-disposition': 'attachment' },
      { 'content-encoding': 'gzip' }].map(headers => ({ headers: { ...script().headers, ...headers } }))]) {
    net.scripts[asset] = { ...script(), ...extra };
    assert.equal((await explore()).boundary, 'response');
  }
  net.scripts[asset] = script(type, ' '.repeat(2 * 1024 * 1024 + 1));
  assert.equal((await explore()).boundary, 'size');
});

test('script errors, blocked operations and out-of-scope requests cannot confirm a visible control', async t => {
  const { net, explore } = setup(t);
  net.body = tag + label.replace(' hidden', '');
  for (const code of ['throw Error("private-marker")', 'const =', 'void localStorage.length', 'fetch("/private-marker")',
    'window.open("/private-marker")', 'document.body.append(document.createElement("iframe"))']) {
    net.requests.length = 0;
    net.headers = code.includes('localStorage') ? { 'content-security-policy': 'sandbox allow-scripts' } : {};
    net.scripts[asset] = script(type, code);
    const result = await explore();
    assert.equal(result.reason, 'boundary', code);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, ['/', asset]);
    assert.doesNotMatch(JSON.stringify(result), /swallow\.js|private-marker/);
  }
  net.scripts[asset] = script();
  for (const path of [asset + '?a=b', '/other.bin', '/checkout/buy.js', 'https://other.example.org/file.js']) {
    net.body = tag.replace(asset, path) + label;
    net.requests.length = 0;
    assert.equal((await explore()).reason, 'boundary');
    assert.deepEqual(net.requests, ['/']);
  }
  net.body = '<link rel="stylesheet" href="/theme.css">' + label;
  net.scripts['/theme.css'] = script();
  assert.equal((await explore()).boundary, 'response');
  net.headers = { 'content-type': type };
  assert.equal((await explore()).boundary, 'response');
});

test('a legacy script stays bound to its page, media type, contents and independently checked control', async t => {
  const { app, net, explore, root } = setup(t);
  const page = '<h1>Meadow</h1>' + tag + label;
  net.body = '<a href="/article">Meadow</a>';
  net.article = page;
  const result = await explore('Follow Meadow, then check the Nesting checkbox');
  assert.equal(result.status, 'complete', result.reason);
  await app('approve', { token: result.approve });
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(record.plan.scripts[0], null);
  for (const [name, home, detail, response, requests] of [
    ['unchanged', net.body, page, script(), 3],
    ['changed', net.body, page, script(type, reveal + '/*changed*/'), 3],
    ['type', net.body, page, script('text/javascript'), 3],
    ['address', net.body, page.replace(asset, '/replaced.js'), script(), 2],
    ['removed', net.body, page.replace(tag, '').replace(' hidden', ''), script(), 2],
    ['added', net.body, page + tag.replace(asset, '/other.js'), script(), undefined],
    ['wrongPage', tag + net.body, page, script(), 2],
    ['label', net.body, page.replace('Nesting', 'Foraging'), script(), 3],
    ['effect', net.body, page.replace('<input ', '<input onclick="return false" '), script(), 3],
    ['exception', net.body, page + '<script>throw Error("private-marker")</script>', script(), undefined],
  ]) {
    const dir = join(root, name);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, home, detail, false, {}, { [asset]: response });
    const replay = await run(record, 'browser', dir);
    assert.equal(replay.outcome, name === 'unchanged' ? 'completed' : 'indeterminate', name);
    const runs = join(dir, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    if (requests !== undefined) assert.equal(log.requests, requests, name);
    if (['type', 'changed', 'address', 'added', 'removed', 'wrongPage'].includes(name)) {
      assert.equal(log.boundary, 'scriptChanged', name);
      const reasons = { type: 'response', changed: 'response', address: 'address', added: 'address',
        removed: 'missing', wrongPage: 'unexpected' };
      assert.equal(log.scriptRule, reasons[name], name);
      assert.equal(replay.scriptRule, log.scriptRule);
    }
    assert.doesNotMatch(JSON.stringify(log), /swallow\.js|synthetic-marker|private-marker/);
  }
});

test('an old interactive approval retains its original script response boundary', async t => {
  const { app, net, explore, root } = setup(t);
  net.scripts[asset] = script('application/javascript');
  const result = await explore();
  await app('approve', { token: result.approve });
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  delete record.plan.storagePolicy;
  delete record.plan.scriptPolicy;
  delete record.plan.scripts;
  assert.doesNotMatch(render(record.plan), /legacyScript|scriptChecks/);
  const dir = join(root, 'previous');
  mkdirSync(dir, { mode: 0o700 });
  simulateDocuments(dir, net.body, '', false, {}, { [asset]: script() });
  const replay = await run(record, 'browser', dir);
  assert.equal(replay.outcome, 'indeterminate');
  assert.equal(replay.confirmed, 0);
});

test('the guest guard forwards the original type with nosniff and strips response credentials', async t => {
  const net = transport(t.mock);
  const media = type + '; charset=UTF-8';
  net.body = tag + label;
  net.scripts = { [asset]: script(media) };
  net.scripts[asset].headers['set-cookie'] = 'sample=value';
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
  const guard = await protectInteractive(page, start, { blockedRequests: 0 });
  const response = page.waitForResponse(r => r.request().resourceType() === 'script');
  await page.goto(await guard.begin());
  guard.confirm();
  const headers = await (await response).allHeaders();
  assert.equal(headers['content-type'], media);
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['set-cookie'], undefined);
  assert.deepEqual(await page.context().cookies(), []);
  assert.equal(await page.getByRole('checkbox', { name: 'Nesting' }).isVisible(), true);
});

test('a companion script on a compatibility page must still match before replay can use it', async t => {
  const { app, net, explore, root } = setup(t);
  net.body = tag + '<script src="/color.js"></script>' + label;
  net.scripts['/color.js'] = script('text/javascript', 'document.title="Field";');
  const result = await explore();
  assert.equal(result.status, 'complete', result.boundary);
  await app('approve', { token: result.approve });
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(Object.keys(record.plan.scripts[0]).length, 2);
  net.scripts['/color.js'].body += '/* new build */';
  const dir = join(root, 'companion');
  mkdirSync(dir, { mode: 0o700 });
  simulateDocuments(dir, net.body, '', false, {}, net.scripts);
  const replay = await run(record, 'browser', dir);
  assert.equal(replay.outcome, 'indeterminate');
  assert.equal(replay.confirmed, 0);
});

const filename = 'inline; filename="swallow.js"';
function marked(disposition = 'inline', media = 'text/javascript', body = reveal) {
  const headers = { 'content-type': media, 'content-disposition': disposition };
  return { body, headers, fields: { 'content-type': [media], 'content-disposition': [disposition] } };
}

test('inline script verifies the requested control in fresh guests and an independently installed ZIP', async t => {
  const { app, net, preview, allow, root } = setup(t);
  net.body = '<a href="/article">Meadow</a><script>if(localStorage.length||sessionStorage.length||document.cookie)' +
    'document.querySelector("a").remove();localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes"</script>';
  const companion = '<script src="/color.js"></script>';
  net.article = '<h1>Meadow</h1>' + tag + companion + label;
  net.scripts = { [asset]: marked(filename), '/color.js': script('application/javascript', 'void 0;') };
  const request = 'Follow Meadow, then check the Nesting checkbox';
  const visit = await preview(request);
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.responseRule ?? result.boundary);
  assert.equal(result.inlineScripts, 1);
  assert.equal(result.legacyScripts, undefined);
  assert.deepEqual(result.confirmed.map(s => s.check), ['destination', 'checked']);
  assert.equal(result.commands, 3);
  assert.equal(result.requests, 4);
  await assert.rejects(allow(visit));
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.usesLegacyScripts, undefined);
  assert.equal((await allow(await preview(request))).status, 'complete');
  const fresh = workspace(root);
  t.after(fresh.close);
  const reopened = await fresh('open', saved);
  assert.equal(reopened.inlineScripts, 1);
  assert.equal(fresh.handoff(saved.key).inlineScripts, 1);
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  const { plan } = record;
  assert.equal(plan.scripts[0], null);
  assert.equal(Object.keys(plan.scripts[1]).length, 2);
  for (const inlineScripts of [0, 2, undefined, '1']) assert.throws(() => render({ ...plan, inlineScripts }));
  const privateData = /swallow\.js|color\.js|synthetic-marker|private-marker/;
  assert.doesNotMatch(JSON.stringify([record, result, reopened, fresh.handoff(saved.key)]), privateData);
  async function replay(files = net.scripts, detail = net.article, home = net.body) {
    const { cwd, contents } = await extract(t, fresh, await fresh('export', saved));
    assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /external scripts/);
    assert.doesNotMatch(contents.toString(), privateData);
    assert.doesNotMatch(readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8'), privateData);
    simulateDocuments(cwd, home, detail, false, {}, files);
    return replayExtraction(cwd);
  }
  const log = await replay();
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.requests, 4);
  assert.equal(log.inlineScripts, 1);
  assert.equal(log.modelCalls, 0);
  assert.doesNotMatch(JSON.stringify(log), privateData);
  const stop = { code: 1, stdout: /^indeterminate / };
  for (const file of [marked(), marked('inline; filename=swallow.js'), marked('inline; filename=other.js'),
    marked('attachment'), script('text/javascript'), marked(filename, 'application/javascript'),
    marked(filename, 'text/javascript', reveal + '/* changed */')]) {
    await assert.rejects(replay({ ...net.scripts, [asset]: file }), stop);
  }
  await assert.rejects(replay({ ...net.scripts, '/color.js': script('application/javascript', 'void 1;') }), stop);
  for (const page of [net.article.replace(companion, ''), net.article.replace(tag, '').replace(' hidden', ''),
    net.article.replace(asset, '/moved.js'), net.article.replace('Nesting', 'Foraging'),
    net.article.replace('<input ', '<input onclick="return false" '), net.article + '<script>throw Error()</script>']) {
    await assert.rejects(replay({ ...net.scripts, '/moved.js': marked() }, page), stop);
  }
  await assert.rejects(replay(net.scripts, net.article, net.body + tag), stop);
});

test('inline script stops on ambiguous fields, execution errors, undeclared sources or unverified effects', async t => {
  const { net, explore } = setup(t);
  const valid = marked(filename);
  const files = ['attachment', 'attachment; filename=swallow.js', 'inline;', 'inline; filename=', 'inline, attachment',
    'inline; filename="../swallow.js"', 'inline; filename=private-marker.js', 'inline; filename="swallow.js',
    'inline; filename=swallow.css', 'inline; filename=Swallow.js', 'inline; filename=swallow.js; filename=swallow.js',
    "inline; filename*=utf-8''swallow.js", filename + '; size=2', ''].map(raw => marked(raw));
  for (const fields of [undefined, {}, { ...valid.fields, 'content-type': ['text/javascript', 'text/html'] },
    { ...valid.fields, 'content-disposition': [filename, filename] }, { ...valid.fields, 'content-disposition': ['inline'] },
    { ...valid.fields, 'content-disposition': [filename, 'attachment'] }]) files.push({ ...valid, fields });
  files.push(marked('inline', 'text/plain'), marked(filename, 'application/javascript;charset=utf-16'),
    { ...valid, status: 403 }, { ...valid, status: 302 },
    ...[{ location: start }, { refresh: '0' }, { 'content-encoding': 'gzip' }]
      .map(headers => ({ ...valid, headers: { ...valid.headers, ...headers } })));
  for (const file of files) {
    net.scripts[asset] = file;
    const denied = await explore();
    assert.equal(denied.boundary, 'response');
    assert.equal(denied.resource, 'script');
    assert.equal(denied.scriptInitiator, undefined);
    assert.equal(denied.approve, undefined);
    assert.deepEqual(denied.confirmed, []);
    assert.deepEqual(net.requests.splice(0), ['/', asset]);
    assert.doesNotMatch(JSON.stringify(denied), /swallow\.js|private-marker/);
  }
  net.scripts[asset] = marked(filename, type, ' '.repeat(2 * 1024 * 1024 + 1));
  assert.equal((await explore()).boundary, 'size');
  net.scripts[asset] = marked('inline', type, 'void 0;');
  assert.equal((await explore()).reason, 'missing');
  for (const code of ['throw Error("private-marker")', 'window.open("/other")', 'fetch("/private-marker")']) {
    net.scripts[asset] = marked(filename, 'text/javascript', reveal + code);
    assert.equal((await explore()).reason, 'boundary');
  }
  net.scripts[asset] = valid;
  for (const inert of ['', '<noscript>' + tag + '</noscript>', '<template>' + tag + '</template>',
    tag.replace('defer', 'type="application/json"'), tag.replace('defer', 'nomodule')]) {
    net.body = label + inert + '<script>document.head.append(Object.assign(document.createElement("script"),' +
      '{src:"' + asset + '"}))</script>';
    const denied = await explore();
    assert.equal(denied.boundary, 'scriptSource');
    assert.equal(denied.approve, undefined);
  }
});

test('inline script keeps MIME, strips file handling and allows no script outside a declared source', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  net.body = tag + label;
  net.scripts = { [asset]: marked(filename) };
  net.scripts[asset].headers['set-cookie'] = 'sample=value';
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
  const guard = await protectInteractive(page, start, { blockedRequests: 0 });
  const response = page.waitForResponse(r => r.request().resourceType() === 'script');
  await page.goto(await guard.begin());
  guard.confirm();
  const headers = await (await response).allHeaders();
  assert.equal(headers['content-type'], 'text/javascript');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['content-disposition'], undefined);
  assert.equal(headers['set-cookie'], undefined);
  assert.deepEqual(await page.context().cookies(), []);
  assert.equal(await page.getByRole('checkbox', { name: 'Nesting' }).isVisible(), true);
});

test('inline script replay rejects new addresses before dispatch and changed code before delivery', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  let pins;
  for (const mode of ['original', 'moved', 'changed', 'injected']) {
    net.requests.length = 0;
    net.body = tag + label;
    net.scripts = { [asset]: marked() };
    if (mode === 'moved') net.body = net.body.replace(asset, '/other.js');
    if (mode === 'changed') net.scripts[asset].body += '/* drift */';
    if (mode === 'injected') net.body = label + '<script>document.head.append(Object.assign(document.createElement("script"),' +
      '{src:"' + asset + '"}))</script>';
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts);
    if (pins) guard.scripts.expect(pins);
    const delivered = [];
    page.on('response', response => { if (response.request().resourceType() === 'script') delivered.push(response.status()); });
    try {
      await page.goto(await guard.begin());
      guard.confirm();
    } catch (error) {
      if (mode === 'original') throw error;
    }
    assert.deepEqual(net.requests, mode === 'moved' ? ['/'] : ['/', asset]);
    assert.deepEqual(delivered, mode === 'original' ? [200] : []);
    if (mode === 'original') pins = guard.scripts.pins;
    else assert.equal(counts.boundary, mode === 'injected' ? 'scriptSource' : 'scriptChanged');
    assert.equal(counts.scriptSourceRule, mode === 'injected' ? 'missing' : undefined);
    await page.close();
  }
});

test('inline script preserves legacy and module checks alongside a named stylesheet and a fresh ZIP', async t => {
  const { app, net, explore } = setup(t);
  const module = '/assets/view.mjs';
  const style = '/assets/view.css';
  net.body = '<link rel="stylesheet" href="' + style + '">' + tag + label +
    '<script type="module" src="' + module + '"></script>';
  net.scripts = { [asset]: marked('INLINE', type), [module]: marked('Inline; FILENAME=view.mjs', 'text/javascript', 'export {};'),
    [style]: marked('inline; filename=view.css', 'text/css', 'label{color:navy}') };
  const result = await explore();
  assert.equal(result.status, 'complete', result.boundary);
  assert.equal(result.inlineStyles, 1);
  assert.equal(result.inlineScripts, 2);
  assert.equal(result.legacyScripts, 1);
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.usesLegacyScripts, true);
  const { cwd } = await extract(t, app, await app('export', saved));
  simulateDocuments(cwd, net.body, '', false, {}, net.scripts);
  const log = await replayExtraction(cwd);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.inlineStyles, 1);
  assert.equal(log.inlineScripts, 2);
  assert.equal(log.legacyScripts, 1);
});

const insertScript = '<script>document.head.append(Object.assign(document.createElement("script"),' +
  '{src:"' + asset + '"}))</script>';
const preload = '<link rel="preload" as="script" href="' + asset + '">';

test('script source diagnostics separate declarations, address spelling, preload and absence without delivery', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  net.scripts = { [asset]: marked(filename) };
  for (const [evidence, markup] of [
    ['missing', insertScript],
    ['missing', preload.replace('rel="preload"', 'rel="alternate"') + insertScript],
    ['missing', '<template>' + preload + '</template>' + insertScript],
    ['preload', preload],
    ['preload', preload.replace('rel="preload" as="script"', 'rel="modulepreload"')],
    ['ineligible', tag.replace('defer', 'type="application/json"') + insertScript],
    ['ineligible', '<template><template>' + tag + '</template></template>' + insertScript],
    ['ineligible', '<noscript>' + tag + '</noscript>' + insertScript],
    ['ineligible', tag.replace('defer', 'nomodule') + insertScript],
    ['ineligible', tag.replace('defer', 'language="javascript"')],
    ['ineligible', tag.replace('defer', 'type="application/json"') + preload],
    ['addressSpelling', tag.replace(asset, './assets/swallow.js')],
    ['addressSpelling', tag.replace(asset, asset + '#private-marker')],
  ]) {
    net.body = label + markup;
    net.requests.length = 0;
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts);
    const delivered = [];
    page.on('response', response => { if (response.request().resourceType() === 'script') delivered.push(response.status()); });
    // A preload need not delay the load event. Observe the guard closing the page.
    const closed = page.waitForEvent('close', { timeout: 5000 });
    await page.goto(await guard.begin()).catch(() => {});
    await closed;
    assert.throws(() => guard.confirm());
    assert.equal(counts.boundary, 'scriptSource', markup);
    assert.equal(counts.scriptSourceRule, evidence, markup);
    assert.equal(counts.operationRule, undefined);
    assert.equal(counts.operationPolicy, undefined);
    assert.equal(counts.resource, 'script');
    assert.equal(counts.responseRule, undefined);
    assert.equal(counts.blockedRequests, 1);
    assert.deepEqual(net.requests, ['/', asset]);
    assert.deepEqual(delivered, []);
    assert.doesNotMatch(JSON.stringify(counts), /swallow|private-marker|synthetic-marker/);
    await page.close();
  }
});

test('script source diagnostics preserve one-use grants, fresh isolation and independent ZIP refusal', async t => {
  const { app, net, root, preview, allow, explore } = setup(t);
  const state = '<script>if(localStorage.length||sessionStorage.length||document.cookie)document.querySelector("label").remove();' +
    'localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes"</script>';
  const blocked = label + state + insertScript;
  net.scripts[asset] = marked();
  net.body = blocked;
  const visit = await preview();
  const denied = await allow(visit);
  assert.equal(denied.scriptSourceRule, 'missing');
  assert.equal(denied.scriptInitiator, 'documentScript');
  assert.equal(denied.approve, undefined);
  assert.deepEqual(denied.confirmed, []);
  await assert.rejects(allow(visit));
  assert.deepEqual(net.requests.splice(0), ['/', asset]);
  assert.deepEqual((await app('home')).saved, []);
  const markers = /swallow\.js|synthetic-marker|filename=/;
  assert.doesNotMatch(JSON.stringify(denied), markers);
  for (const path of readdirSync(root, { recursive: true }).filter(p => p.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, path), 'utf8'), markers);
  }
  net.body = label + state + tag;
  const result = await explore();
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.scriptSourceRule, undefined);
  const saved = await app('approve', { token: result.approve });
  const fresh = workspace(root);
  t.after(fresh.close);
  assert.equal(result.scriptInitiator, undefined);
  const absent = /scriptInitiator|observeScriptRequests|Debugger\.scriptParsed|scriptSourceRule|diagnoseScriptSource|script-source-diagnostic|scriptHints|addressSpelling|swallow\.js|synthetic-marker/;
  assert.doesNotMatch(JSON.stringify(fresh.handoff(saved.key)), absent);
  async function replay(body) {
    const { cwd, contents } = await extract(t, fresh, await fresh('export', saved));
    assert.doesNotMatch(contents.toString(), absent);
    assert.doesNotMatch(readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8'), absent);
    simulateDocuments(cwd, body, '', false, {}, net.scripts);
    return replayExtraction(cwd);
  }
  const log = await replay(net.body);
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.modelCalls, 0);
  assert.doesNotMatch(JSON.stringify(log), absent);
  for (const changed of [blocked, preload + blocked, label + tag.replace('defer', 'nomodule') + insertScript]) {
    await assert.rejects(replay(changed), { code: 1, stdout: /^indeterminate / });
  }
});

test('script source diagnostics separate consumption, timing and a replaced document', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true });
  const policy = stylesheetPolicy(page, new AbortController().signal, assert.ok);
  const reasons = [];
  policy.onScriptStop = rule => reasons.push(rule);
  const check = () => policy.declaredScript(new URL(asset, start).href);
  const open = () => policy.document(start, Buffer.from(tag));
  await assert.rejects(check());
  open();
  await check();
  await assert.rejects(check());
  policy.confirm();
  await assert.rejects(check());
  open();
  const sealed = check();
  policy.confirm();
  await assert.rejects(sealed);
  open();
  const replaced = check();
  policy.confirm();
  open();
  await assert.rejects(replaced);
  await check();
  assert.deepEqual(reasons, ['noDocument', 'consumed', 'late', 'sealedDuringCheck', 'documentChanged']);
});

test('script initiator distinguishes parser, preload, import and matching code without delivering the refused file', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const source = '/parent.js';
  const external = '<script src="' + source + '"></script>';
  const insert = insertScript.slice(8, -9);
  const load = 'import("' + asset + '")';
  for (const [expected, markup, parent] of [
    ['parser', tag.replace('defer', 'language="javascript"')],
    ['preload', preload],
    ['preload', preload.replace('rel="preload" as="script"', 'rel="modulepreload"')],
    ['documentScript', '\n' + insertScript],
    ['documentScript', '<meta charset="utf-8"><script>\n/* Evening ☁ */\n' + insert + '\n</script>'],
    ['unknown', '<meta charset="windows-1252"><script>\n/* Evening ☁ */\n' + insert + '\n</script>'],
    ['externalScript', external, insert],
    ['externalScript', external, 'debugger;setTimeout(()=>{' + insert + '},0)'],
    ['externalScript', external, 'const child="' + asset + '";import(child)'],
    ['module', external.replace('<script ', '<script type="module" '), 'import "' + asset + '";'],
    ['module', '<script type="module">import "' + asset + '";</script>'],
    ['unknown', external, insert + '\n//# sourceURL=' + start + 'parent.js'],
  ]) {
    net.body = label + markup;
    net.scripts = { [asset]: marked(), [source]: marked('inline', 'text/javascript', parent) };
    const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts);
    const delivered = [];
    page.on('response', r => delivered.push(new URL(r.url()).pathname));
    const closed = page.waitForEvent('close', { timeout: 5000 });
    await page.goto(await guard.begin()).catch(() => {});
    await closed;
    assert.throws(() => guard.confirm());
    assert.equal(counts.boundary, 'scriptSource');
    assert.equal(counts.scriptInitiator, expected, markup);
    assert.equal(counts.blockedRequests, 1);
    assert.deepEqual(delivered, parent ? ['/', source] : ['/']);
    assert.deepEqual(net.requests.splice(0), [...delivered, asset]);
    assert.doesNotMatch(JSON.stringify(counts), /parent|swallow|synthetic-marker|scriptId|columnNumber|https:/);
  }
});

test('script initiator gives no attribution on conflicting, incomplete, repeated or stale evidence', async () => {
  const target = new URL(asset, start).href;
  const source = start + 'source.js';
  async function trial(change, reports = false) {
    const session = new EventEmitter();
    session.send = async () => {};
    const observer = await observeScriptRequests(session);
    const context = { loaderId: 'one', frameId: 'main', documentURL: start };
    function request(type, url, requestId, extra) {
      session.emit('Network.requestWillBeSent', { ...context, type, requestId, request: { url, method: 'GET' }, ...extra });
    }
    const original = Buffer.from(tag);
    function supply(type, url, requestId, body) {
      const early = change === 'early' && type === 'Script';
      if (early) observer.delivering(url, Buffer.from(body));
      request(type, url, requestId, type === 'Script' && change !== 'noParser' ?
        { initiator: { type: 'parser', url: start } } : {});
      if (!early && (change !== 'noDelivery' || type === 'Document')) observer.delivering(url, body);
      if (change === 'doubleDelivery' && type === 'Script') observer.delivering(url, Buffer.from(body));
      if (change !== 'noResponse' || type === 'Document') session.emit('Network.responseReceived',
        { ...context, type, requestId, response: { url, status: 200, fromDiskCache: change === 'cache' } });
    }
    supply('Document', start, 'doc', original);
    supply('Script', source, 'outer', Buffer.from('sample'));
    const frame = { scriptId: '7', url: source, lineNumber: 0, columnNumber: 1 };
    const parsed = { ...frame, startLine: 0, endLine: 0, startColumn: 0, endColumn: 6,
      hash: hash('sha256', change === 'bytes' ? 'different' : 'sample'),
      executionContextAuxData: { frameId: 'main', isDefault: change !== 'isolated' },
      scriptLanguage: 'JavaScript', hasSourceURL: change === 'alias' };
    if (change !== 'noParse') session.emit('Debugger.scriptParsed', parsed);
    if (change === 'duplicateSource') request('Script', source, 'another');
    if (change === 'nextDocument') supply('Document', start, 'next', Buffer.from(tag));
    if (change === 'wrongId') frame.scriptId = '8';
    if (change === 'wrongAddress') frame.url = start + 'other.js';
    if (reports) {
      const audit = (columnNumber, isReportOnly = false) => session.emit('Audits.issueAdded', { issue: { details: {
        contentSecurityPolicyIssueDetails: { isReportOnly, violatedDirective: 'script-src',
          contentSecurityPolicyViolationType: 'kEvalViolation', sourceCodeLocation: { ...frame, lineNumber: 0, columnNumber } },
      } } });
      audit(1);
      assert.equal(observer.compareReports(), 'unknown');
      const columnNumber = change === 'outside' ? 6 : change === 'different' ? 2 : 1;
      audit(columnNumber, change === 'advisory');
      if (change === 'sealed') observer.clear();
      const second = { ...frame, lineNumber: 0, columnNumber };
      assert.equal(observer.verifiedPosition(1, second), ['early', 'different'].includes(change), change);
      assert.equal(observer.verifiedPosition(1, { ...second, columnNumber: 0 }), false);
      assert.equal(observer.verifiedPosition(1, { ...second, scriptId: '9' }), false);
      if (change === 'different') assert.equal(observer.verifiedPosition(0, second), false);
      return observer.compareReports();
    }
    const initiator = { type: 'script', stack: { callFrames: [frame] } };
    if (change === 'conflict') initiator.url = source;
    const extra = { initiator };
    if (change === 'redirect') extra.redirectResponse = { status: 302 };
    if (change === 'otherLoader') extra.loaderId = 'two';
    if (change === 'otherFrame') extra.frameId = 'child';
    if (change === 'missing') delete extra.initiator;
    request('Script', target, 'inner', extra);
    if (change === 'duplicateTarget') request('Script', target, 'other', extra);
    if (change === 'sealed') observer.clear();
    const document = { url: start, body: original };
    assert.deepEqual(observer.importCaller(document, target), !change || change === 'early'
      ? { url: source, body: Buffer.from('sample'), line: 0, column: 1 } : undefined, change);
    assert.equal(observer.importCaller({ ...document, body: Buffer.from(original) }, target), undefined);
    assert.equal(observer.importCaller({ ...document, url: start + 'another' }, target), undefined);
    return observer.explain(target);
  }
  assert.equal(await trial(), 'externalScript');
  assert.equal(await trial('early'), 'externalScript');
  assert.equal(await trial('noParser'), 'externalScript');
  assert.equal(await trial('early', true), 'same');
  assert.equal(await trial('different', true), 'different');
  for (const change of ['advisory', 'outside', 'sealed', 'wrongId', 'wrongAddress', 'alias', 'bytes', 'isolated',
    'duplicateSource', 'noDelivery', 'noResponse', 'doubleDelivery', 'nextDocument', 'noParse', 'cache']) {
    assert.equal(await trial(change, true), 'unknown', change);
  }
  for (const change of ['noDelivery', 'noResponse', 'bytes', 'isolated', 'alias', 'noParse', 'duplicateSource',
    'nextDocument', 'wrongId', 'wrongAddress', 'conflict', 'redirect', 'otherLoader', 'otherFrame', 'missing',
    'duplicateTarget', 'doubleDelivery', 'cache', 'sealed']) assert.equal(await trial(change), 'unknown', change);
});

test('script initiator remains unknown without browser evidence, and never replaces the source refusal', async t => {
  const net = transport(t.mock);
  net.body = '<script>console.log("externalScript")</script>' + insertScript;
  net.scripts = { [asset]: marked() };
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
  t.mock.method(page.context(), 'newCDPSession', async () => { throw new Error('unavailable'); });
  const counts = { blockedRequests: 0 };
  const guard = await protectInteractive(page, start, counts);
  const closed = page.waitForEvent('close', { timeout: 5000 });
  await page.goto(await guard.begin()).catch(() => {});
  await closed;
  assert.throws(() => guard.confirm());
  assert.equal(counts.boundary, 'scriptSource');
  assert.equal(counts.scriptSourceRule, 'missing');
  assert.equal(counts.scriptInitiator, 'unknown');
  assert.equal(counts.importOperation, 'unknown');
  assert.deepEqual(net.requests, ['/', asset]);
});

const parentFile = '/assets/parent.js';
const importer = '<script src="' + parentFile + '"></script>';
const literal = 'import("./swallow.js")';
const parentScript = code => marked('inline', 'text/javascript', code);
const importPage = label + importer;
const createScript = 'const s=document.createElement("script");';
const setSource = 's.src="' + asset + '";';
const appendChild = 'document.head.appendChild(s);';
const insertChild = createScript + setSource + appendChild;
const insertParameter = 'function add(address){' + createScript + 's.src=address;' + appendChild + '}';

test('direct import needs a verified parent, literal position and the requested control through fresh ZIPs', async t => {
  const { net, app, root, preview, allow } = setup(t);
  const first = 'if(localStorage.length||sessionStorage.length||document.cookie)document.querySelector("label").remove();' +
    'localStorage.seen="yes";sessionStorage.seen="yes";document.cookie="seen=yes";\n';
  net.body = importPage;
  net.scripts = { [parentFile]: parentScript(first + insertChild), [asset]: marked(filename) };
  const refused = await preview();
  const stop = await allow(refused);
  assert.equal(stop.insertionRule, 'unlinked');
  assert.equal(stop.approve, undefined);
  assert.deepEqual(stop.confirmed, []);
  await assert.rejects(allow(refused));
  assert.deepEqual(net.requests.splice(0), ['/', parentFile, asset]);
  assert.deepEqual((await app('home')).saved, []);
  net.lookups.length = 0;
  net.scripts = { [parentFile]: parentScript(first + literal), [asset]: marked(filename) };
  const grant = await preview();
  assert.deepEqual(net.lookups, []);
  const result = await allow(grant);
  assert.equal(result.status, 'complete', JSON.stringify(result));
  assert.equal(result.directImports, 1);
  assert.equal(result.inlineScripts, 2);
  assert.equal(result.confirmed[0].check, 'checked');
  assert.deepEqual(net.requests, ['/', parentFile, asset]);
  await assert.rejects(allow(grant));
  const saved = await app('approve', { token: result.approve });
  const fresh = workspace(root);
  t.after(fresh.close);
  assert.equal((await fresh('open', saved)).directImports, 1);
  assert.equal(fresh.handoff(saved.key).directImports, 1);
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(record.plan.directImports, 1);
  assert.throws(() => render({ ...record.plan, directImports: 2 }));
  assert.throws(() => render({ ...record.plan, directImports: undefined }));
  const privateFields = /swallow\.js|parent\.js|synthetic-marker|columnNumber|filename=|importOperation|scriptLoadingOperation|explainImport|insertionRule|insertionReason/;
  assert.doesNotMatch(JSON.stringify([result, record, fresh.handoff(saved.key)]), privateFields);
  async function replay(html = importPage, scripts = net.scripts) {
    const { cwd } = await extract(t, fresh, await fresh('export', saved));
    assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /direct import/);
    assert.doesNotMatch(readFileSync(join(cwd, 'journey.spec.mjs'), 'utf8'),
      /swallow\.js|parent\.js|synthetic-marker|importOperation|scriptLoadingOperation|explainImport|insertionRule|insertionReason/);
    simulateDocuments(cwd, html, '', false, {}, scripts);
    return replayExtraction(cwd);
  }
  const log = await replay();
  assert.equal(log.unassisted.outcome, 'completed');
  assert.equal(log.directImports, 1);
  assert.equal(log.modelCalls, 0);
  assert.doesNotMatch(JSON.stringify(log), privateFields);
  for (const [html, files] of [
    [importPage + ' '], [label], [label + tag], [label + importer + tag],
    [importPage.replace('Nesting', 'Another')], [importPage.replace(parentFile, '/other.js')],
    [importPage, { ...net.scripts, [parentFile]: parentScript(first + 'void 0;') }],
    [importPage, { ...net.scripts, [parentFile]: parentScript(first + ' ' + literal) }],
    [importPage, { ...net.scripts, [parentFile]: parentScript(first + insertScript.slice(8, -9)) }],
    [importPage, { ...net.scripts, [parentFile]: parentScript(first + insertChild) }],
    [importPage, { ...net.scripts, [asset]: marked(filename, 'text/javascript', reveal + ' ') }],
    [importPage, { ...net.scripts, [asset]: marked() }],
    [importPage, { ...net.scripts, [asset]: { ...marked(), status: 404 } }],
  ]) await assert.rejects(replay(html, files), { code: 1, stdout: /^indeterminate / });
});

async function refusedImport(browser, net, html, source, viewport) {
  net.body = html;
  net.scripts = { [parentFile]: parentScript(source), [asset]: marked(filename) };
  const page = await browser.newPage({ viewport, offline: true, acceptDownloads: false, serviceWorkers: 'block' });
  const delivered = [];
  page.on('response', r => delivered.push(new URL(r.url()).pathname));
  const counts = { blockedRequests: 0 };
  const guard = await protectInteractive(page, start, counts);
  const closed = page.waitForEvent('close', { timeout: 5000 });
  await page.goto(await guard.begin()).catch(() => {});
  await closed;
  assert.throws(() => guard.confirm());
  assert.equal(counts.boundary, 'scriptSource', source);
  assert.equal(counts.directImports, undefined);
  assert.equal(counts.blockedRequests, 1);
  assert.deepEqual(delivered, ['/', parentFile]);
  assert.deepEqual(net.requests.splice(0), ['/', parentFile, asset]);
  assert.doesNotMatch(JSON.stringify(counts), /parent\.js|swallow|\.head|columnNumber|scriptId|\/assets\//);
  return counts;
}

test('a parameter dependency cannot replace a direct import in a fresh ZIP with identical files', async t => {
  const { net, app, explore } = setup(t);
  net.body = importPage;
  const source = insertParameter + 'if(innerWidth<600)add("' + asset + '");else ' + literal;
  net.scripts = { [parentFile]: parentScript(source), [asset]: marked(filename) };
  const result = await explore();
  assert.equal(result.directImports, 1);
  const saved = await app('approve', { token: result.approve });
  for (const width of [420, 800]) {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, net.body, '', false, {}, net.scripts, { width, height: 640 });
    const replay = replayExtraction(cwd);
    if (width === 800) {
      assert.equal((await replay).unassisted.outcome, 'completed');
      continue;
    }
    await assert.rejects(replay, { code: 1, stdout: /^indeterminate / });
    const folder = join(cwd, 'runs');
    const log = JSON.parse(readFileSync(join(folder, readdirSync(folder).find(f => f.endsWith('.json')))));
    assert.equal(log.environment.viewport.width, width);
    assert.equal(log.boundary, 'scriptSource');
    assert.equal(log.blockedRequests, 1);
    assert.equal(log.requests, 3);
    assert.deepEqual(log.unassisted.confirmed, []);
    assert.doesNotMatch(JSON.stringify(log), /parent\.js|swallow\.js|synthetic-marker|insertionRule|columnNumber/);
  }
});

// Only this independent, offline comparison inspects the actual element.
// Hold markup and parent bytes fixed. A different element can initiate the
// same request and Chromium can also share one request between two elements.
test('script insertion has the same caller and address for two different elements', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const html = '<script>if(innerWidth<600){const copy=document.createElement("script");copy.src="' + asset +
    '";document.head.appendChild=document.head.appendChild.bind(document.head,copy)}</script>' + importPage;
  const parent = insertChild + 'if(innerWidth>900){const extra=document.createElement("script");' +
    'extra.src="' + asset + '";document.head.appendChild(extra)}';
  const evidence = [];
  for (const width of [800, 500, 1000]) {
    const viewport = { width, height: 640 };
    const page = await browser.newPage({ viewport, offline: true, serviceWorkers: 'block' });
    const client = await page.context().newCDPSession(page);
    await client.send('Network.enable');
    client.on('Network.requestWillBeSent', ({ request, initiator, type }) => {
      if (request.url !== new URL(asset, start).href) return;
      const frames = initiator.stack?.callFrames.map(({ url, lineNumber, columnNumber }) => [url, lineNumber, columnNumber]);
      evidence.push({ type, caller: initiator.type, frames, request: request.url });
    });
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url === start) return route.fulfill({ contentType: 'text/html', body: html });
      if (url === new URL(parentFile, start).href) return route.fulfill({ contentType: 'text/javascript', body: parent });
      return route.abort('blockedbyclient');
    });
    await page.goto(start);
    assert.deepEqual(await page.evaluate(() => [s.isConnected, document.querySelectorAll('script[src$="swallow.js"]').length]),
      [width >= 600, width > 900 ? 2 : 1]);
    await page.close();
    const counts = await refusedImport(browser, net, html, parent, viewport);
    assert.equal(counts.insertionRule, 'unlinked');
  }
  assert.equal(evidence.length, 3);
  assert.equal(evidence[0].frames[0][0], new URL(parentFile, start).href);
  assert.deepEqual(evidence[0], evidence[1]);
  assert.deepEqual(evidence[0], evidence[2]);
});

// Test-only inventory, specified before the first visit. No site input can install one.
// The live element and argument are ground truth for this comparison only.
test('a parameter dependency can match the reviewed files and caller even after an element swap', { timeout: 20000 }, async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const other = '/assets/other.js';
  const integrity = 'sha256-' + hash('sha256', reveal, 'base64');
  const setIntegrity = 's.integrity="' + integrity + '";';
  const html = '<script>if(innerWidth>=400 && innerWidth<700){' + createScript + setIntegrity + setSource +
    'document.head.appendChild=document.head.appendChild.bind(document.head,s)}</script>' + importPage;
  const source = 'function add(address){' + createScript + setIntegrity + 's.src=address;' + appendChild +
    'window.sample=[address,s.isConnected]}' +
    'const path=innerWidth<500?"' + other + '":"' + asset + '";' +
    'function otherCaller(){add(path)}if(innerWidth===900)otherCaller();else add(path);';
  const parent = new URL(parentFile, start).href;
  const child = new URL(asset, start).href;
  const reviewed = {
    document: [start, hash('sha256', html)], parent: [parent, hash('sha256', source)],
    calls: [[parent, 0, source.indexOf('appendChild')], [parent, 0, source.lastIndexOf('add(path)')]],
    request: ['GET', child], response: [200, 'text/javascript', 'inline', hash('sha256', reveal)],
  };

  for (const [width, connected, difference] of [
    [800, true], [600, false], [400, false], // same request, even with a different parameter
    [300, true, 'request'], [900, true, 'calls'], [800, true, 'response'],
    [800, true, 'document'], [800, true, 'parent'],
  ]) {
    net.body = difference === 'document' ? html + ' ' : html;
    net.scripts = { [parentFile]: parentScript(difference === 'parent' ? source + ' ' : source) };
    const file = parentScript(difference === 'response' ? reveal + ' ' : reveal);
    const page = await browser.newPage({ viewport: { width, height: 640 }, offline: true,
      serviceWorkers: 'block', acceptDownloads: false });
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts);
    const session = await page.context().newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Debugger.enable');
    const parsed = new Map(), requests = [], delivered = [];
    session.on('Debugger.scriptParsed', e => parsed.set(e.scriptId, [e.url, e.hash]));
    session.on('Network.requestWillBeSent', e => {
      if (e.type === 'Script' && e.request.url !== parent) requests.push(e);
    });
    page.on('response', r => delivered.push(r.url()));
    const held = Promise.withResolvers();
    net.hold = undefined;
    net.onRequest = () => {
      if (net.requests.length === 3) net.hold = (_, respond) => held.resolve(respond);
    };
    await page.goto(await guard.begin(), { waitUntil: 'domcontentloaded' });
    const respond = await held.promise;
    const [sample, entries] = await page.evaluate(() => [window.sample,
      Array.from(document.scripts, s => s.integrity).filter(Boolean)]);
    assert.deepEqual(sample, [width < 500 ? other : asset, connected]);
    assert.deepEqual(entries, [integrity]);
    assert.equal(requests.length, 1);
    const [{ documentURL, request, initiator }] = requests;
    const frames = initiator.stack.callFrames;
    assert.equal(initiator.type, 'script');
    assert.ok(frames.every(frame => frame.scriptId === frames[0].scriptId));
    const observed = {
      document: [documentURL, hash('sha256', net.body)], parent: parsed.get(frames[0].scriptId),
      calls: frames.map(f => [f.url, f.lineNumber, f.columnNumber]),
      request: [request.method, request.url],
      response: [200, file.headers['content-type'], file.headers['content-disposition'], hash('sha256', file.body)],
    };
    if (difference === 'calls') assert.equal(frames[1].functionName, 'otherCaller');
    if (difference) assert.notDeepEqual(observed[difference], reviewed[difference]);
    assert.deepEqual(observed, difference ? { ...reviewed, [difference]: observed[difference] } : reviewed);
    const closed = page.waitForEvent('close', { timeout: 5000 });
    respond(Object.assign(Readable.from([Buffer.from(file.body)]), {
      statusCode: 200, headers: file.headers, headersDistinct: file.fields, complete: true,
    }));
    await closed;
    assert.throws(() => guard.confirm());
    assert.equal(counts.boundary, 'scriptSource');
    assert.equal(counts.scriptSourceRule, 'missing');
    assert.equal(counts.scriptInitiator, 'externalScript');
    assert.equal(counts.insertionRule, 'parameter');
    assert.equal(counts.blockedRequests, 1);
    assert.deepEqual(delivered, [start, parent]);
    assert.deepEqual(net.requests.splice(0), ['/', parentFile, new URL(request.url).pathname]);
  }
});

test('script insertion distinguishes missing evidence without treating a match as permission', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const ready = createScript + setSource;
  const cases = [
    [insertChild, 'unlinked'],
    [insertChild.replace('/assets/', 'assets/'), 'unlinked'],
    [createScript + 's.setAttribute("src","' + asset + '");' + appendChild, 'unlinked'],
    ['function f(x){' + createScript + 's.src=x;' + appendChild + '}f("' + asset + '")', 'parameter'],
    ['function f(x){let s;s=document.createElement("script");s.src=x;' + appendChild + '}f("' + asset + '")', 'parameter'],
    [createScript + 's.src="/assets/"+"swallow.js";' + appendChild, 'computed'],
    ['const x="' + asset + '";' + createScript + 's.src=x;' + appendChild, 'computed'],
    [ready + 'const b=s;document.head.appendChild(b)', 'element'],
    [ready + 'const b=s;' + appendChild, 'shared'],
    [insertChild + appendChild, 'shared'],
    ['let s=document.createElement("script");s=document.createElement("script");' + setSource + appendChild, 'multiple'],
    [createScript + 's.src="/other.js";' + setSource + appendChild, 'multiple'],
    ['function idle(){' + ready + '}' + createScript + 's["src"]="' + asset + '";' + appendChild, 'source'],
    [insertChild.replace(asset, '/other.js'), 'address', '<script>const copy=document.createElement("script");' +
      'copy.src="' + asset + '";document.head.appendChild=document.head.appendChild.bind(document.head,copy)</script>'],
  ];
  for (const [source, reason, prefix = ''] of cases) {
    const counts = await refusedImport(browser, net, prefix + importPage, source);
    assert.equal(counts.importOperation, 'appendChild', source);
    assert.equal(counts.insertionRule, reason, source);
  }
});

test('direct import withholds ambiguous, computed and unrelated requests before Chromium receives the response', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const insert = insertScript.slice(8, -9);
  const name = JSON.stringify(asset);
  const modulePage = importPage.replace('<script ', '<script type="module" ');
  const parameter = insertParameter + 'add(' + name + ')';
  const cases = [
    [importPage + '<template>' + importer + '</template>', parameter, 'parent'],
    [importPage + '<template>' + tag + '</template>', parameter, undefined],
    [importPage, 'const path=' + name + ';import(path)', 'computed'],
    [importPage, 'import("/assets/" + "swallow.js")', 'computed'],
    [importPage, 'import(' + String.fromCharCode(96) + asset + String.fromCharCode(96) + ')', 'computed'],
    [importPage, 'import("/assets/\\u0073wallow.js")', 'address'],
    [importPage, 'import("/assets/../assets/swallow.js")', 'address'],
    [importPage, 'import("' + start.slice(0, -1) + ':443' + asset + '")', 'address'],
    [importPage, 'const unused=()=>' + literal + ';' + insert, 'position'],
    [importPage, '/* ' + literal + ' */' + insert, 'position'],
    [importPage, 'const note=' + JSON.stringify(literal) + ';' + insert, 'position'],
    [modulePage, 'import ' + name + ';', undefined],
    [importPage, literal + '\n//# sourceURL=' + start + 'assets/parent.js', undefined],
    [importPage, ' '.repeat(65536) + literal, 'size'],
    [importPage + '<template>' + importer + '</template>', literal, 'parent'],
    [importPage + '<template><script src="' + parentFile + '#copy"></script></template>', literal, 'parent'],
    [importPage + '<template>' + tag + '</template>', literal, undefined],
    ['<script type="importmap">{"imports":{"/alternate.js":' + name + '}}</script>' + importPage,
      'import("/alternate.js")', 'address'],
  ];
  for (const [html, code, rule] of cases) {
    const counts = await refusedImport(browser, net, html, code);
    assert.equal(counts.importRule, rule, code.slice(0, 75));
    if (code === parameter) assert.equal(counts.insertionRule, undefined);
    if (counts.scriptSourceRule === 'missing' && !['position', 'computed'].includes(rule)) {
      assert.equal(counts.importOperation, 'unknown');
    }
  }
});

test('script loading operation needs a unique verified position and cannot release a refused file', async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const create = 'const s=document.createElement("script");';
  const ready = create + 's.src="' + asset + '";';
  const connected = create + 'document.head.appendChild(s);';
  const insert = 'document.head.appendChild(s)';
  const cases = [
    [ready + insert, 'appendChild'],
    [ready + 'document.head.append(s)', 'append'],
    [ready + 'document.head.prepend(s)', 'prepend'],
    [ready + 'document.head.insertBefore(s,null)', 'insertBefore'],
    [ready + 'document.head.replaceChildren(s)', 'replaceChildren'],
    [ready + 'document.body.replaceChild(s,document.body.firstChild)', 'replaceChild'],
    [ready + '/* end */\r\ndocument.documentElement.appendChild(s)', 'appendChild'],
    [connected + 's.src = "' + asset + '"', 'srcAssignment'],
    [connected + 's.setAttribute("src","' + asset + '")', 'srcAttribute'],
    ['document.write(\'<script src="' + asset + '"></script>\')', 'documentWrite'],
    ['function f(){return ' + literal + '}f()', 'returnImport'],
    ['Promise.resolve(' + literal + ')', 'argumentImport'],
    ['const v="' + asset + '";import(v)', 'computedImport'],
    ['const v={src:"' + asset + '"};import(v.src)', 'computedImport'],
    ['import("/assets/"+"swallow.js")', 'computedImport'],
    [ready + 'const idle=()=>' + literal + ';/* document.write() */' + insert, 'appendChild'],
    [ready + '\nconst note="document.head.append(s)";\n' + insert, 'appendChild'],
    [ready + 'function run(){return ' + insert + '}run()', 'appendChild'],
    [ready + 'const fn=document.head.appendChild.bind(document.head);fn(s)', 'unknown'],
    [ready + 'document.head["appendChild"](s)', 'unknown'],
    [ready + 'document.head.appendChild.call(document.head,s)', 'unknown'],
    [ready + 'const x={appendChild:document.head.appendChild.bind(document.head)};x.appendChild(s)', 'unknown'],
    ['true?' + literal + ':null', 'unknown'],
    ['false||' + literal, 'unknown'],
    [ready + insert + '\n//# sourceURL=' + start + 'assets/parent.js', 'unknown'],
  ];
  for (const [source, operation] of cases) {
    const counts = await refusedImport(browser, net, importPage, source);
    assert.equal(counts.scriptSourceRule, 'missing', source);
    assert.equal(counts.importOperation, operation, source);
    if (operation !== 'appendChild') assert.equal(counts.insertionRule, undefined);
  }
});

test('direct import keeps one level, the script restrictions and independent action evidence', async t => {
  const { explore, net, app } = setup(t);
  net.body = importPage;
  for (const [parent, child, reason] of [
    [literal, 'void 0;', 'missing'],
    [literal, 'throw Error("synthetic-marker")', 'boundary'],
    [literal, reveal + 'window.open()', 'boundary'],
    [literal, 'import("/third.js")', 'boundary'],
    [literal + ';import("/third.js")', reveal, 'boundary'],
    ['import("https://elsewhere.example.org/child.js")', reveal, 'boundary'],
    ['import("/checkout.js")', reveal, 'boundary'],
    ['import("/child.js?x=1")', reveal, 'boundary'],
  ]) {
    net.scripts = { [parentFile]: parentScript(parent), [asset]: parentScript(child), '/third.js': marked() };
    const result = await explore();
    assert.equal(result.reason, reason, parent + ' ' + child);
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.ok(net.requests.splice(0).every(p => ['/', parentFile, asset, '/third.js'].includes(p)));
  }
  assert.deepEqual((await app('home')).saved, []);
});

function headerFixture(net) {
  const blocked = 'try{eval("1")}catch{}';
  net.body = '<header><nav><a hidden href="/article">Exhibits</a></nav></header>' +
    importer.replace('<script ', '<script type="module" ');
  net.article = '<h1>Exhibits</h1>';
  net.scripts = { [parentFile]: parentScript(blocked.repeat(2) + '\nawait ' + literal),
    [asset]: parentScript('document.querySelector("a").hidden=false') };
}

// Delay only the observer's copy of the real child request notification.
// The same bytes reach the normal source check, with no permission to wait.
test('a late direct import notification cannot undo the first source refusal', { timeout: 15000 }, async t => {
  const net = transport(t.mock);
  headerFixture(net);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
  const context = page.context();
  const session = await context.newCDPSession(page);
  t.mock.method(context, 'newCDPSession', async () => session);
  const on = session.on.bind(session);
  const notification = Promise.withResolvers();
  t.mock.method(session, 'on', (name, listener) => {
    if (name !== 'Network.requestWillBeSent') return on(name, listener);
    return on(name, event => {
      if (event.request.url === new URL(asset, start).href) notification.resolve(() => listener(event));
      else listener(event);
    });
  });
  const response = Promise.withResolvers();
  net.onRequest = () => {
    if (net.requests.at(-1) === asset) net.hold = (_, respond) => response.resolve(respond);
  };
  const delivered = [];
  page.on('response', r => delivered.push(new URL(r.url()).pathname));
  const counts = { blockedRequests: 0 };
  const guard = await protectInteractive(page, start, counts);
  await guard.forHeader();
  const closed = new Promise(resolve => page.once('close', resolve));
  const loading = page.goto(await guard.begin()).catch(() => {});
  const [notify, respond] = await Promise.all([notification.promise, response.promise]);
  const file = net.scripts[asset];
  respond(Object.assign(Readable.from([Buffer.from(file.body)]), {
    statusCode: 200, headers: file.headers, headersDistinct: file.fields, complete: true,
  }));
  await Promise.all([closed, loading]);
  assert.equal(counts.boundary, 'scriptSource');
  assert.equal(counts.scriptInitiator, 'unknown');
  notify();
  assert.throws(() => guard.confirm());
  assert.equal(counts.boundary, 'scriptSource');
  assert.equal(counts.blockedRequests, 1);
  assert.equal(counts.directImports, undefined);
  assert.deepEqual(net.requests, ['/', parentFile, asset]);
  assert.deepEqual(delivered, ['/', parentFile]);
});

// Report a closed set of categories while the private extraction still exists.
// Never print raw browser output, step paths, errors or script identifiers.
function headerStop(run) {
  if (run.boundary === 'scriptSource') return 'unverified script source';
  if (run.boundary === 'scriptChanged') return run.scriptRule === 'pending'
    ? 'script verification pending' : 'script verification failed';
  if (run.boundary === 'evaluation') return 'evaluation evidence refused';
  if (run.boundary) return 'other policy stop';
  if (run.unassisted?.reason === 'outcome') return 'arrival not verified';
  return run.startingState === 'verified' ? 'action interrupted' : 'setup interrupted';
}

test('header ZIP diagnostics never echo arbitrary evidence', () => {
  const privateValue = 'private-marker';
  assert.equal(headerStop({ boundary: privateValue }), 'other policy stop');
  assert.equal(headerStop({ boundary: 'scriptSource' }), 'unverified script source');
  assert.equal(headerStop({ boundary: 'scriptChanged', scriptRule: privateValue }), 'script verification failed');
  assert.equal(headerStop({ unassisted: { reason: privateValue } }), 'setup interrupted');
});

test('direct import and blocked evaluation each require fresh proof in the same header ZIP', async t => {
  const { app, net, preview, allow } = setup(t);
  headerFixture(net);
  const grant = await preview('Go to Exhibits using the header navigation');
  const result = await allow(grant);
  assert.equal(result.status, 'complete', headerStop(result));
  await assert.rejects(allow(grant));
  assert.deepEqual(net.requests, ['/', parentFile, asset, '/article']);
  assert.equal(result.directImports, 1);
  assert.equal(result.blockedEvaluation, 2);
  const saved = await app('approve', { token: result.approve });
  for (const variant of ['unchanged', 'wrong destination', 'pending child']) {
    const { cwd } = await extract(t, app, await app('export', saved));
    const article = variant === 'wrong destination' ? '<h1>Wrong</h1>' : net.article;
    const scripts = variant === 'pending child'
      ? { ...net.scripts, [asset]: { ...net.scripts[asset], pending: true } } : net.scripts;
    simulateDocuments(cwd, net.body, article, false, {}, scripts);
    let log;
    try {
      log = await replayExtraction(cwd);
      assert.equal(variant, 'unchanged');
    } catch (error) {
      if (error.code !== 1 || !/^indeterminate /.test(error.stdout)) throw error;
      log = replayResult(cwd);
      t.diagnostic(variant + ' — ' + headerStop(log));
      assert.notEqual(variant, 'unchanged', headerStop(log));
      assert.deepEqual(log.unassisted.confirmed, []);
      assert.equal(log.unassisted.outcome, 'indeterminate');
    }
    assert.equal(log.blockedEvaluation, 2);
    if (variant === 'pending child') {
      assert.equal(log.boundary, 'scriptChanged');
      assert.equal(log.scriptRule, 'pending');
      assert.equal(log.directImports, undefined);
      assert.equal(log.inlineScripts, 1);
      assert.equal(log.blockedRequests, 1);
      assert.equal(log.requests, 3);
      assert.equal(log.commandCount, 1);
      continue;
    }
    assert.equal(log.startingState, 'verified');
    assert.equal(log.directImports, 1);
    assert.equal(log.inlineScripts, 2);
    assert.equal(log.blockedRequests, 0);
    assert.equal(log.requests, 4);
    assert.equal(log.commandCount, 2);
    if (variant === 'wrong destination') assert.equal(log.unassisted.reason, 'outcome');
    else assert.equal(log.unassisted.outcome, 'completed');
  }
});

test('script verification distinguishes a late response, replaced document and overlap without changing the first stop', () => {
  function setupChecks() {
    const counts = {};
    const guard = scriptChecks((ok, boundary) => {
      if (!ok) {
        counts.boundary ??= boundary;
        throw Error(boundary);
      }
    }, counts);
    guard.document();
    return { guard, counts };
  }
  const url = new URL(asset, start);
  for (const replaced of [true, false]) {
    const { guard, counts } = setupChecks();
    const deliver = guard.request(url);
    guard.confirm();
    if (replaced) guard.document();
    assert.throws(() => deliver(script()), /scriptChanged/);
    assert.equal(counts.scriptRule, replaced ? 'replaced' : 'lateResponse');
  }
  const duplicate = setupChecks();
  const delivery = duplicate.guard.request(url);
  delivery(script());
  assert.throws(() => delivery(script()), /scriptChanged/);
  assert.equal(duplicate.counts.scriptRule, 'duplicateDelivery');
  const { guard, counts } = setupChecks();
  const first = guard.request(url);
  const other = guard.request(url);
  assert.throws(() => other(script()), /scriptChanged/);
  assert.equal(counts.scriptRule, 'repeatedResponse');
  assert.throws(() => guard.document(), /scriptChanged/);
  assert.throws(() => first(script()), /scriptChanged/);
  assert.equal(counts.scriptRule, 'repeatedResponse');
  assert.doesNotMatch(JSON.stringify(counts), /swallow|synthetic-marker|assets/);
});

const another = 'const node=document.createElement("script");node.type="module";' +
  'node.src="/other.js";document.head.appendChild(node)';
const repeat = another.replace('/other.js', asset);
const visible = label.replace(' hidden', '');
const immediate = tag.replace(' defer', '');

test('script verification distinguishes pending, repeated and late requests without sending another request', async t => {
  const { app, net, preview, allow } = setup(t);
  const pending = 'addEventListener("load",()=>{import("/other.js")})';
  const overlap = 'addEventListener("load",()=>{import("/other.js");import("/more.js")})';
  for (const [code, rule, stage, sent] of [
    [pending, 'pending', 'waiting', 3], [overlap, 'pending', 'overlap', 4],
    [repeat, 'repeated', undefined, 2],
    ['document.querySelector("input").onchange=()=>{' + another + '}', 'lateRequest', undefined, 2],
    ['document.querySelector("input").onchange=()=>{' + repeat + '}', 'lateRepeat', undefined, 2],
  ]) {
    net.hold = undefined;
    net.onRequest = () => {
      if (net.requests.length > 2) net.hold = req => req.emit('finish');
    };
    net.body = visible + immediate + '<script>' + code + '</script>';
    net.scripts = { [asset]: script(type, 'void 0;') };
    const grant = await preview();
    const stop = await allow(grant);
    assert.equal(stop.boundary, 'scriptChanged', rule);
    assert.equal(stop.scriptRule, rule);
    assert.equal(stop.scriptStage, stage);
    assert.equal(stop.blockedRequests, 1);
    assert.equal(stop.requests, sent);
    assert.equal(net.requests.splice(0).length, sent);
    assert.deepEqual(stop.confirmed, []);
    assert.equal(stop.stoppedAt.line, 1);
    assert.equal(stop.approve, undefined);
    assert.doesNotMatch(JSON.stringify(stop), /swallow|other\.js|more\.js|synthetic-marker|assets\//);
    await assert.rejects(allow(grant));
  }
  assert.deepEqual((await app('home')).saved, []);
});

test('script verification retains the approved list and gives fixed reasons in independent ZIPs', async t => {
  const { app, net, explore } = setup(t);
  net.body = visible + immediate;
  net.scripts = { [asset]: script(type, 'void 0;') };
  const result = await explore();
  assert.equal(result.status, 'complete');
  const saved = await app('approve', { token: result.approve });
  for (const [html, file, reason, sent] of [
    [visible, script(), 'missing', 1],
    [net.body, script(), 'response', 2],
    [net.body + '<script>' + repeat + '</script>', net.scripts[asset], 'repeated', 2],
    [net.body + '<script>document.querySelector("input").onchange=()=>{' + another + '}</script>',
      net.scripts[asset], 'lateRequest', 2],
    [net.body, net.scripts[asset], undefined, 2],
  ]) {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, html, '', false, {}, { [asset]: file });
    const replay = replayExtraction(cwd);
    if (!reason) {
      assert.equal((await replay).unassisted.outcome, 'completed');
      continue;
    }
    await assert.rejects(replay, { code: 1, stdout: /^indeterminate / });
    const folder = join(cwd, 'runs');
    const log = JSON.parse(readFileSync(join(folder, readdirSync(folder).find(f => f.endsWith('.json')))));
    assert.equal(log.boundary, 'scriptChanged');
    assert.equal(log.scriptRule, reason);
    assert.equal(log.requests, sent);
    assert.equal(log.blockedRequests, 1);
    assert.deepEqual(log.unassisted.confirmed, []);
    assert.doesNotMatch(JSON.stringify(log), /swallow|other\.js|synthetic-marker|assets\//);
  }
});

// Test-only counterexample to waiting for the response or requestfinished.
// Both variants deliver identical files and expose the same requested link.
// No guest action is dispatched. The test releases the module's own await.
test('script verification cannot infer completion from a finished request and a parsed module', { timeout: 15000 }, async t => {
  const net = transport(t.mock);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  net.body = '<header><nav><a href="/article">Exhibits</a></nav></header>' + importer;
  net.scripts = { [parentFile]: parentScript('addEventListener("load",()=>{' + literal + '})') };
  const child = parentScript('await new Promise(resolve=>{globalThis.releaseModule=resolve});' +
    'if(innerWidth>1000)throw Error("synthetic-marker");document.title="Ready"');
  for (const width of [800, 1200]) {
    const page = await browser.newPage({ viewport: { width, height: 600 }, offline: true,
      serviceWorkers: 'block', acceptDownloads: false });
    const counts = { blockedRequests: 0 };
    const guard = await protectInteractive(page, start, counts);
    const held = Promise.withResolvers();
    net.hold = undefined;
    net.onRequest = () => {
      if (net.requests.at(-1) === asset) net.hold = (_, respond) => held.resolve(respond);
    };
    const target = new URL(asset, start).href;
    const session = await page.context().newCDPSession(page);
    await session.send('Debugger.enable');
    const parsed = Promise.withResolvers();
    session.on('Debugger.scriptParsed', e => { if (e.url === target) parsed.resolve(); });
    const finished = page.waitForEvent('requestfinished', r => r.url() === target);
    await page.goto(await guard.begin());
    const respond = await held.promise;
    respond(Object.assign(Readable.from([Buffer.from(child.body)]), {
      statusCode: 200, headers: child.headers, headersDistinct: child.fields, complete: true,
    }));
    await Promise.all([finished, parsed.promise]);
    await page.waitForFunction(() => typeof globalThis.releaseModule === 'function');
    guard.confirm();
    assert.equal(counts.directImports, 1);
    assert.equal(await page.title(), '');
    assert.equal(await page.getByRole('link', { name: 'Exhibits' }).isVisible(), true);
    const closed = page.waitForEvent('close', { timeout: 5000 });
    await page.evaluate(() => { globalThis.releaseModule(); }).catch(() => {});
    if (width > 1000) {
      await closed;
      assert.equal(counts.boundary, 'scriptError');
      assert.throws(() => guard.confirm());
    } else {
      guard.confirm();
      assert.equal(await page.title(), 'Ready');
      await page.close();
      await closed;
    }
    assert.deepEqual(net.requests.splice(0), ['/', parentFile, asset]);
  }
});
