import assert from 'node:assert/strict';
import test from 'node:test';
import { start, simulateDocuments, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { trialGuest } from './guest-trial.mjs';
import { mappingReport, mappingTrial, watchMapping } from './module-mappings.mjs';

const brief = { url: start, brief: 'Go to Field guides using the header navigation' };
const path = 'static/release/chunks/guide.js';
const child = '/_next/' + path;
const file = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
  fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
const registration = body => '(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push([' +
  '"object"==typeof document?document.currentScript:void 0,' + body + ']);';
const row = (source, id) =>
  't=>{t.v(s=>Promise.all(["' + source + '"].map(x=>t.l(x))).then(()=>s(' + id + ')))}';
const runtime = `
if (localStorage.length || sessionStorage.length || document.cookie) document.querySelector("nav").remove();
sessionStorage.seen = "1";
const factories = new Map();
globalThis.TURBOPACK = { push([script, ...entries]) {
  for (let i = 0; i < entries.length;) {
    const start = i;
    while (typeof entries[i] === "number") i++;
    for (let k = start; k < i; k++) factories.set(entries[k], entries[i]);
    i++;
  }
} };
function insert(address) {
  const script = document.createElement("script");
  script.src = address;
  document.head.appendChild(script);
  return new Promise(() => {});
}
const base = innerWidth < 100 ? "/other/" : "/_next/";
function dispatch(input) { return insert(base + input); }
const tools = {
  v(fn) { this.next = fn; },
  r(key) { factories.get(key)(this); return this.next; }
};
function run(key) { return this.r(key); }
tools.l = function(file) { return dispatch(file); };
tools.A = function(id) { return this.r(id)(run.bind(this)); };
`;

function fixture() {
  return {
    '/runtime.js': file(runtime),
    '/table.js': file(registration('52,' + row(path, 73) + ',53,' + row('static/release/chunks/other.js', 74))),
    '/caller.js': file(registration('41,t=>{t.A(52)},42,43,()=>{}')),
    '/start.js': file('if(innerWidth<1000)tools.r(41);else import("' + child + '");'),
    [child]: file(registration('73,()=>{return 1}')),
  };
}

async function visit(t, create, vary = () => {}) {
  const net = transport(t.mock);
  const files = fixture();
  vary(files);
  net.scripts = files;
  net.body = '<!doctype html><title>Atlas</title><body><header><nav><a href="/article">Field guides</a></nav></header>' +
    ['/runtime.js', '/table.js', '/caller.js', '/start.js'].map(src => '<script src="' + src + '"></script>').join('');
  net.article = '<h1>Field guides</h1>';
  const finish = watchMapping(t);
  const app = create(t);
  const preview = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  const result = await app('exploreallow', { token: preview.token });
  await assert.rejects(app('exploreallow', { token: preview.token }));
  return { net, app, result, sample: finish() };
}

async function narrowGuest(t) {
  return trialGuest(t, (insert, edit) => {
    mappingTrial(insert);
    edit('web/discovery.mjs', '    const guard = interactive ? await protectInteractive(page, url, counts, signal, landing)',
      '    await page.setViewportSize({ width: 800, height: 640 });');
  });
}

test('map an observed insertion without releasing the file', async t => {
  const create = await narrowGuest(t);
  const edit = (file, before, after) => files => {
    const { body } = files[file];
    assert.equal(body.split(before).length, 2);
    files[file].body = body.replace(before, after);
  };
  const next = 'static/release/chunks/other.js';
  for (const [name, stage, vary] of [
    ['current caller and single dependency', 'matched'],
    ['different factory body with the same key', 'matched', edit(child, 'return 1', 'return 2')],
    ['loader supplies the same address independently', 'matched',
      edit('/runtime.js', 'base + input', 'base + "' + path + '"')],
    ['different mapping with the same path and identifier', 'requester', files => {
      edit('/runtime.js', 'factories.get(key)', 'factories.get(key === 52 ? 53 : key)')(files);
      edit('/table.js', row(next, 74), row(path, 73))(files);
    }],
    ['unverified prefix', 'loader', edit('/runtime.js', '"/_next/"', '"/_ne"+"xt/"')],
    ['wrong file despite a matching sibling row', 'path', edit('/runtime.js', 'base + input', 'base + "' + next + '"')],
    ['another module registered', 'registration', edit(child, '73,', '74,')],
    ['multiple registrations', 'registration', edit(child, '73,', '74,()=>{},73,')],
    ['shared requesting factory', 'requester', edit('/caller.js', '41,', '40,41,')],
    ['shared mapping factory', 'mapping', edit('/table.js', '52,', '51,52,')],
    ['computed lookup', 'requester', edit('/caller.js', 't.A(52)', 't.A(50+2)')],
    ['shadowed receiver', 'requester', edit('/caller.js', 't.A(52)', '((t)=>t.A(52))(t)')],
    ['two candidate paths', 'mapping', edit('/table.js', '["' + path + '"]', '["' + path + '","' + path + '"]')],
    ['ambiguous table key', 'mapping', edit('/table.js', '52,', '52,()=>{},52,')],
  ]) await t.test(name, async t => {
    const { net, result, sample } = await visit(t, create, files => {
      vary?.(files);
      if (stage === 'path') files['/_next/' + next] = files[child];
    });
    assert.equal(result.status, 'interrupted');
    assert.equal(result.boundary, 'scriptSource');
    assert.equal(result.scriptSourceRule, 'missing');
    assert.equal(result.approve, undefined);
    assert.equal(result.commands, 1);
    assert.deepEqual(result.confirmed, []);
    assert.deepEqual(net.requests, ['/', '/runtime.js', '/table.js', '/caller.js', '/start.js',
      stage === 'path' ? '/_next/' + next : child]);
    assert.ok(sample);
    assert.deepEqual(mappingReport(sample), { stage, linked: stage === 'matched' });
    if (!vary) checkIncomplete(sample);
  });
});

function checkIncomplete(sample) {
  assert.ok(mappingReport(structuredClone(sample)).linked);
  assert.deepEqual(mappingReport({ ...sample, child: undefined }), { stage: 'registration', linked: false });
  const change = edits => {
    const copy = structuredClone(sample);
    edits(copy);
    assert.equal(mappingReport(copy).linked, false);
  };
  change(s => s.frames.pop());
  change(s => s.seen.push(s.seen[0]));
  change(s => s.seen[0].bytes[0] ^= 1);
  change(s => s.seen[1].hash = 'different');
  change(s => s.seen[2].reason = 'preload');
  change(s => s.frames[0].scriptId = 'missing');
  for (const index of [0, 2, 3, 4, 5, 6]) change(s => s.frames[index].columnNumber++);
  change(s => s.target += '?alternate=1');
  change(s => s.target = 'https://other.example.org' + child);
  change(s => s.seen[2].bytes = Buffer.alloc(65537));
  change(s => s.child = Buffer.alloc(65537));
}

test('capture closes on missing, repeated, delivered or replaced evidence', t => {
  const finish = watchMapping(t);
  const doc = { url: start, scripts: new Map(), deliveries: new Map() };
  for (const mode of ['missing', 'repeat stack', 'repeat body', 'delivered', 'replaced']) {
    const target = start + mode;
    process.emit('mapping-stack', doc, target, []);
    if (mode === 'repeat stack') process.emit('mapping-stack', doc, target, []);
    if (mode !== 'missing') process.emit('mapping-body', target, [Buffer.alloc(1)]);
    if (mode === 'repeat body') process.emit('mapping-body', target, [Buffer.alloc(1)]);
    if (mode === 'delivered') doc.deliveries.set(target, Buffer.alloc(1));
    process.emit('mapping-stop', mode === 'replaced' ? { ...doc } : doc, target);
    assert.equal(finish(), undefined);
  }
});

test('one ZIP checks the reviewed route, mapping, response and heading on each fresh grant', async t => {
  const create = await trialGuest(t, mappingTrial);
  const { net, app, result, sample } = await visit(t, create);
  assert.equal(result.status, 'complete');
  assert.equal(result.directImports, 1);
  assert.equal(result.confirmed[0].navigation.area, 'header');
  assert.equal(sample, undefined);
  assert.equal(net.requests.at(-1), '/article');
  const saved = await app('approve', { token: result.approve });
  let pin;
  for (const mode of ['unchanged', 'insertion', 'changed mapping', 'changed bytes', 'changed caller', 'wrong heading']) {
    const archive = await app('export', saved);
    pin ??= archive.sha256;
    assert.equal(archive.sha256, pin);
    const { cwd, contents } = await extract(t, app, archive);
    assert.doesNotMatch(contents.toString(), /mapping-stack|mapping-stop|mapping-body|mappingDocument|mappingReport|guide\.js/);
    const files = fixture();
    if (mode === 'changed mapping') files['/table.js'].body = files['/table.js'].body.replace('s(73)', 's(74)');
    if (mode === 'changed bytes') files[child].body = registration('73,()=>{return 2}');
    if (mode === 'changed caller') files['/caller.js'].body = files['/caller.js'].body.replace('t.A(52)', 't.A(53)');
    const arrival = mode === 'wrong heading' ? '<h1>Other</h1>' : net.article;
    const width = mode === 'insertion' ? 800 : 1280;
    simulateDocuments(cwd, net.body, arrival, false, {}, files, { width, height: 640 });
    const run = replayExtraction(cwd);
    if (mode === 'unchanged') {
      const replay = await run;
      assert.equal(replay.unassisted.outcome, 'completed');
      assert.equal(replay.unassisted.confirmed.length, 1);
      assert.equal(replay.directImports, 1);
      continue;
    }
    await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
    const replay = replayResult(cwd);
    t.diagnostic(JSON.stringify({ mode, boundary: replay.boundary, rule: replay.scriptRule,
      reason: replay.unassisted.reason, commands: replay.commandCount, requests: replay.requests }));
    assert.deepEqual(replay.unassisted.confirmed, []);
    if (mode === 'wrong heading') assert.equal(replay.unassisted.reason, 'outcome');
    else {
      assert.equal(replay.commandCount, 1);
      if (mode === 'insertion') {
        assert.equal(replay.boundary, 'scriptSource');
        assert.equal(replay.requests, 6);
      } else assert.equal(replay.scriptRule, 'response');
    }
  }
});
