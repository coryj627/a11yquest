import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempDisposableSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction } from '../references/playwright/zip.mjs';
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
    ['externalScript', external, load],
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
    function supply(type, url, requestId, body) {
      const early = change === 'early' && type === 'Script';
      if (early) observer.delivering(url, Buffer.from(body));
      request(type, url, requestId);
      if (!early && (change !== 'noDelivery' || type === 'Document')) observer.delivering(url, Buffer.from(body));
      if (change === 'doubleDelivery' && type === 'Script') observer.delivering(url, Buffer.from(body));
      if (change !== 'noResponse' || type === 'Document') session.emit('Network.responseReceived',
        { ...context, type, requestId, response: { url, status: 200, fromDiskCache: change === 'cache' } });
    }
    supply('Document', start, 'doc', tag);
    supply('Script', source, 'outer', 'sample');
    const frame = { scriptId: '7', url: source };
    const parsed = { ...frame, startLine: 0, endLine: 0, startColumn: 0, endColumn: 6,
      hash: hash('sha256', change === 'bytes' ? 'different' : 'sample'),
      executionContextAuxData: { frameId: 'main', isDefault: change !== 'isolated' },
      scriptLanguage: 'JavaScript', hasSourceURL: change === 'alias' };
    if (change !== 'noParse') session.emit('Debugger.scriptParsed', parsed);
    if (change === 'duplicateSource') request('Script', source, 'another');
    if (change === 'nextDocument') supply('Document', start, 'next', tag);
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
    return observer.explain(target);
  }
  assert.equal(await trial(), 'externalScript');
  assert.equal(await trial('early'), 'externalScript');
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
  assert.deepEqual(net.requests, ['/', asset]);
});
