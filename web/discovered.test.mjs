import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import fs, { mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { home, simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction } from '../references/playwright/zip.mjs';
import { render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { run } from './artifacts.mjs';
import { sites } from './sites.mjs';
import { workspace } from './workspace.mjs';

const draft = { url: start, brief: 'Open Read article\nThe Article heading appears\nStop when the article opens.\nNever submit.' };
const image = '<a href="/article"><svg role="img" aria-label="Read article"></svg></a>';
const approve = (app, review) => app('approve', { token: review.approve });
const record = root => join(root, readdirSync(root).find(file => file.startsWith('d-')));

function setup(t) {
  const net = transport(t.mock);
  net.body = home + image + '<h2>Article</h2>';
  const temp = mkdtempDisposableSync(join(tmpdir(), 'discovered-'));
  t.after(() => temp.remove());
  const root = temp.path;
  const app = workspace(root, { allowDiscovery: true, guestMode: 'restricted' });
  t.after(app.close);
  async function review(privateName) {
    const visit = await app('explorepreview', { ...draft, privateName });
    const question = await app('exploreallow', { token: visit.token });
    const title = question.choices.find(choice => choice.step.presentation === 'text');
    const next = await app('exploreanswer', { token: question.token, choice: title.choice });
    const repeat = await app('exploreallow', { token: next.token });
    const result = await app('exploreanswer', { token: repeat.token, choice: repeat.choices[0].choice });
    assert.equal(result.status, 'complete');
    assert.ok(result.approve);
    return result;
  }
  async function change(host, key, name) {
    net.body = home + '<a href="/article">' + name + '</a><a href="/extra">PRIVATE-CANARY</a>';
    net.article = '<h1>' + name + '</h1>';
    const start = await host('revise', { key, request: 'Open ' + name + ' instead.' });
    const step = await host('exploreallow', { token: start.token });
    assert.equal(step.step.control.name, name);
    const repeat = await host('exploreallow', { token: step.token });
    assert.equal(repeat.repeated, true);
    return host('exploreanswer', { token: repeat.token, choice: repeat.choices[0].choice });
  }
  return { net, app, review, change, root };
}

test('a private name follows just one guest review and stays outside receipts, handoff and replay', async t => {
  const { app, review, root, change } = setup(t);
  const label = 'Meadow Basin';
  const stale = await review(label);
  await assert.rejects(app('approve', { token: stale.approve, privateName: 'Changed' }), /expired/);
  const blank = await approve(app, await review());
  assert.equal(blank.privateName, undefined);
  const current = await review(label);
  assert.doesNotMatch(JSON.stringify(current), /Meadow Basin|privateName/);
  const first = await approve(app, current);
  const second = await approve(app, await change(app, first.key, 'News'));
  for (const folder of readdirSync(root).filter(file => file.startsWith('exploration-'))) {
    for (const file of readdirSync(join(root, folder))) {
      assert.ok(!readFileSync(join(root, folder, file)).includes(label));
    }
  }
  const restored = workspace(root);
  assert.equal((await restored('open', blank)).privateName, undefined);
  for (const item of [first, second]) {
    const { key } = item;
    assert.equal(item.privateName, label);
    assert.equal((await restored('open', { key })).privateName, label);
    assert.doesNotMatch(JSON.stringify(restored.handoff(key)), /Meadow Basin|privateName/);
    const preview = await restored('export', { key });
    assert.equal(preview.privateName, label);
    assert.match(preview.filename, /^journey-revision-[12]-[a-f0-9]{10}\.zip$/);
    assert.ok(!(await extract(t, restored, preview)).contents.includes(label));
  }
});

test('saving the exact current review is independent of visit, run and provider permissions', async t => {
  const { app, net, review, root } = setup(t);
  const previous = await review();
  assert.equal((await app('explorestatus', { id: previous.id })).approve, previous.approve);
  const current = await review();
  await assert.rejects(approve(app, previous), /expired/);
  await assert.rejects(app('run', { token: current.approve }), /expired/);
  await assert.rejects(app('approve', { token: current.approve, steps: [] }), /expired/);
  await assert.rejects(approve(app, current), /expired/);
  const cancelled = await review();
  await app('explorestop', { id: cancelled.id });
  await assert.rejects(approve(app, cancelled), /expired/);
  const final = await review();
  const count = net.lookups.length;
  assert.deepEqual((await app('home')).saved, []);
  const saved = await approve(app, final);
  assert.deepEqual(saved.attempts, []);
  assert.equal(saved.virtual, undefined);
  assert.equal((await app('explorestatus', { id: final.id })).approve, undefined);
  await assert.rejects(approve(app, final), /expired/);
  const offline = workspace(root, { prepared: [] });
  const opened = await offline('open', { key: saved.key });
  assert.equal(opened.discovered, true);
  assert.deepEqual(opened.steps, saved.steps);
  assert.equal(opened.steps.length, 1);
  assert.match(opened.steps[0].instruction, /text link/);
  assert.deepEqual(opened.forbid, ['Submit']);
  assert.equal(opened.clarifications.length, 2);
  assert.equal(opened.source, undefined);
  assert.equal(opened.observations, undefined);
  assert.ok(opened.run);
  await assert.rejects(offline('run', { token: saved.run }), /expired/);
  await assert.rejects(offline('run', { token: opened.run, target: 'reader' }), /expired/);
  const exported = await offline('export', { key: saved.key });
  assert.match(exported.filename, /^journey-revision-1-[a-f0-9]{10}\.zip$/);
  assert.deepEqual(exported.steps, saved.steps);
  assert.equal(exported.reader, undefined);
  await assert.rejects(app('preview', { url: sites[0].url, brief: sites[0].example.join('\n'), source: saved.key }), /separate/);
  assert.equal(net.lookups.length, count);
});

test('receipt changes before save and after reopening prevent approval or dispatch, even with a current ticket', async t => {
  const { app, net, review, root } = setup(t);
  const first = await review();
  const receipt = result => join(root, 'exploration-' + result.id, 'step-1-before.json');
  writeFileSync(receipt(first), '{}');
  await assert.rejects(approve(app, first), /could not be verified/);
  assert.deepEqual((await app('home')).saved, []);
  const second = await review();
  const saved = await approve(app, second);
  const before = readFileSync(receipt(second));
  const file = record(root);
  const original = readFileSync(file);
  const count = net.lookups.length;
  writeFileSync(receipt(second), before + '\n');
  await assert.rejects(app('run', { token: saved.run }), /could not be verified/);
  const blocked = await workspace(root)('open', { key: saved.key });
  assert.match(blocked.blocked, /separate review/);
  assert.equal(blocked.run, undefined);
  assert.deepEqual(blocked.tasks, saved.tasks);
  assert.deepEqual(readFileSync(file), original);
  writeFileSync(receipt(second), before);
  const reopened = await app('open', { key: saved.key });
  assert.ok(reopened.run);
  writeFileSync(file, '{}');
  await assert.rejects(app('run', { token: reopened.run }), /could not be verified/);
  assert.equal((await workspace(root)('open', { key: saved.key })).run, undefined);
  assert.deepEqual(readdirSync(join(root, saved.key)), []);
  assert.equal(net.lookups.length, count);
});

test('recomputing the outer file hash cannot change the approved observations, endpoint, limits or source', async t => {
  const { app, review, root, net } = setup(t);
  const { key } = await approve(app, await review());
  const original = record(root);
  const bytes = readFileSync(original);
  const count = net.lookups.length;
  // A later catalog entry with the same URL must never supply missing data.
  const prepared = [{ ...sites[0], url: start }];
  for (const mutate of [
    r => r.observations.pop(), r => r.observations.push(r.observations[0]),
    r => r.observations[0].path = 'step-2', r => r.observations[0].control.name = 'Other',
    r => r.observations[0].shows.name = 'Welcome', r => r.observations[0].url = start + 'other',
    r => r.checks[0].presentation = 'image', r => r.plan.steps[0].input = 'press',
    r => r.plan.steps[0].shows.name = 'Welcome', r => r.plan.stop.forbid = [],
    r => r.draft.definition.journey.stop.after = 'other', r => r.source.limits.commands++,
    r => delete r.source, r => r.source.version++, r => delete r.plan.guestPolicy,
    r => r.plan.guestPolicy = 2, r => r.source.interactive = true,
    r => r.reader = 'pitch', r => r.digest = 'stale', r => r.reviewed.review.key = 'stale',
  ]) {
    const changed = JSON.parse(bytes);
    mutate(changed);
    const body = JSON.stringify(changed);
    const path = join(root, 'd-' + key + '-' + hash('sha256', body) + '.json');
    renameSync(original, path);
    writeFileSync(path, body);
    const restored = workspace(root, { prepared });
    const result = await restored('open', { key });
    assert.ok(result.blocked, mutate.toString());
    assert.equal(result.guestMode, undefined);
    assert.throws(() => restored.handoff(key));
    assert.equal(result.run, undefined);
    assert.equal(result.virtual, undefined);
    renameSync(path, original);
    writeFileSync(original, bytes);
  }
  assert.ok((await workspace(root, { prepared })('open', { key })).run);
  assert.equal(net.lookups.length, count);
});

test('an interrupted save leaves the original editable across restart and a retry can be revised again', async t => {
  const { app, review, change, root } = setup(t);
  const original = await approve(app, await review());
  const edit = await change(app, original.key, 'News');
  const publish = t.mock.method(fs, 'renameSync', (from, to) => {
    assert.equal(to, join(root, 'next-' + original.key));
    assert.equal(fs.existsSync(to), false);
    assert.match(readdirSync(from)[0], /^d-/);
    // Leave the same unpublished files a terminated process would leave.
    fs.cpSync(from, join(root, '.revision-interrupted', 'ready'), { recursive: true });
    throw new Error('Interrupted before publication');
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(approve(app, edit), /Interrupted before publication/);
  } finally {
    publish.mock.restore();
    syncBuiltinESMExports();
  }
  const retry = workspace(root, { allowDiscovery: true, guestMode: 'restricted' });
  t.after(retry.close);
  assert.deepEqual((await retry('home')).saved.map(item => item.key), [original.key]);
  assert.equal((await retry('open', original)).canRevise, true);
  const second = await approve(retry, await change(retry, original.key, 'News'));
  const third = await approve(retry, await change(retry, second.key, 'Updates'));
  const reopened = workspace(root);
  assert.equal((await reopened('home')).saved.length, 3);
  for (const [i, item] of [original, second, third].entries()) {
    const current = await reopened('open', item);
    assert.equal(current.revision, i + 1);
    assert.ok(current.run);
  }
});

test('competing edits to one public review cannot both save or borrow a prepared reader', async t => {
  const { app, net, review, change, root } = setup(t);
  const original = await approve(app, await review());
  const second = workspace(root, { allowDiscovery: true, guestMode: 'restricted' });
  t.after(second.close);
  const a = await change(app, original.key, 'News');
  const b = await change(second, original.key, 'Updates');
  const saved = await approve(app, a);
  await assert.rejects(approve(second, b), /newer revision/);
  const count = net.lookups.length;
  const restored = workspace(root, { prepared: [{ ...sites[0], url: start }] });
  assert.equal((await restored('home')).saved.length, 2);
  const packet = restored.handoff(saved.key);
  assert.equal(packet.steps.length, 1);
  assert.equal(packet.steps[0].control.name, 'News');
  assert.equal(packet.steps[0].observed.after.mainHeading, 'News');
  assert.doesNotMatch(JSON.stringify(packet), /PRIVATE-CANARY|instead|Read article|Updates/);
  await assert.rejects(restored('handoff', { key: saved.key }), /available action/);
  const preview = await restored('export', saved);
  assert.equal(preview.reader, undefined);
  assert.equal(preview.reference, 0);
  assert.match(preview.filename, /^journey-revision-2-/);
  assert.ok(!preview.inventory.some(name => name.includes('reader') || name.startsWith('native-reference')));
  const evidence = join(root, 'exploration-' + a.id, 'step-1-after.json');
  writeFileSync(evidence, '{}');
  assert.throws(() => restored.handoff(saved.key, packet), /could not be verified/);
  await assert.rejects(restored('download', { token: preview.download }), /could not be verified/);
  assert.ok((await restored('open', original)).run);
  assert.equal((await restored('open', saved)).run, undefined);
  assert.equal(net.lookups.length, count);
});

test('standalone public script follows only the reviewed text link and checks the main heading', async t => {
  const { app, review, root } = setup(t);
  const { key } = await approve(app, await review());
  const revision = JSON.parse(readFileSync(record(root)));
  assert.equal(revision.plan.guestPolicy, 1);
  assert.equal(revision.reviewed.executionAuthorized, false);
  for (const [mode, body, reason, commands] of [
    ['same', home + image + '<h2>Article</h2>', undefined, 2],
    ['cover', image, 'identity', 1],
    ['policy', home, 'network policy', 2],
    ['heading', home, 'outcome', 2],
  ]) {
    const dir = join(root, mode);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, body, mode === 'heading' ? '<h2>Article</h2><h1>Other</h1>' : undefined, mode === 'policy');
    const result = await run(revision, 'browser', dir);
    assert.equal(result.reason, reason, mode);
    assert.equal(result.commands, commands);
    assert.equal(result.confirmed, reason ? 0 : 1);
    assert.equal(result.outcome, reason ? 'indeterminate' : 'completed');
    assert.equal(JSON.parse(readFileSync(join(dir, 'replay.json'))).plan.reviewKey, key);
  }
});

test('a public link keeps its named list item through save, handoff and independent replay', async t => {
  const { app, net, root } = setup(t);
  const within = { role: 'listitem', name: 'Reading shelf' };
  const anchor = '<a href="/article">Atlas</a>';
  const item = '<li aria-label="Reading shelf">' + anchor + '</li>';
  net.body = '<h1>Library</h1><ul>' + item + '</ul>';
  net.article = '<h2>Atlas</h2>';
  const allow = step => app('exploreallow', { token: step.token });
  const visit = await app('explorepreview', { url: start, brief: 'Follow Atlas. Stop when the linked page opens.' });
  const review = await allow(await allow(visit));
  assert.equal(review.status, 'complete');
  assert.deepEqual(review.confirmed[0].within, within);
  const saved = await approve(app, review);
  const offline = workspace(root);
  assert.deepEqual(offline.handoff(saved.key).steps[0].within, within);
  const { cwd } = await extract(t, offline, await offline('export', saved));
  const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
  assert.deepEqual(plan.steps[0].within, within);
  assert.equal(plan.steps[0].headingLevel, 2);
  simulateDocuments(cwd, net.body, net.article);
  const result = await replayExtraction(cwd);
  assert.equal(result.unassisted.outcome, 'completed');
  assert.equal(result.modelCalls, 0);
  const revision = JSON.parse(readFileSync(record(root)));
  for (const [mode, body] of [
    ['moved', net.body.replace(anchor, 'Other') + anchor],
    ['renamed', net.body.replace('Reading shelf', 'Reading shelf B')],
    ['role', '<div role="group" aria-label="Reading shelf">' + anchor + '</div>'],
    ['ambiguous', net.body.replace(item, item + item)],
  ]) {
    const dir = join(root, mode);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, body, net.article);
    const replay = await run(revision, 'browser', dir);
    assert.equal(replay.commands, 1, mode);
    assert.equal(replay.confirmed, 0, mode);
    assert.equal(replay.outcome, 'indeterminate', mode);
  }
});

test('a focused public link retains ambiguity, unsupported methods and missing evidence', async t => {
  const { app, net } = setup(t);
  const request = { url: start, brief: 'Follow Article' };
  const link = '<a href="/article">Article</a>';
  const other = '<button>Unrelated</button><a href="/other">Other</a>';
  const choices = '<a href="/cover"><img alt="Cover of Article"></a><a href="/copy">ARTICLE</a>';
  async function visit(content) {
    net.body = '<h1>Library</h1>' + other + content;
    const first = await app('explorepreview', request);
    return app('exploreallow', { token: first.token });
  }
  const question = await visit(link + choices);
  assert.equal(question.status, 'question');
  assert.deepEqual(question.choices.map(c => c.step.control.name), ['Article', 'Cover of Article', 'ARTICLE']);
  await app('explorestop', { id: question.id });
  for (const [content, reason] of [
    ['', 'missing'], [link + link, 'indistinguishable'],
    [link + '<a href="/copy" download>ARTICLE</a>', 'unsupported'],
    [link + '<a aria-disabled="true" href="/copy">ARTICLE</a>', 'unsupported'],
    [link + '<a href="https://elsewhere.invalid/">ARTICLE</a>', 'unsupported'],
  ]) {
    const stop = await visit(content);
    assert.equal(stop.reason, reason);
    assert.equal(stop.lastView.name, 'Library');
    assert.equal(stop.lastView.count, undefined);
    assert.equal(stop.commands, 1);
    assert.equal(stop.approve, undefined);
  }
  assert.deepEqual(net.requests, Array(6).fill('/'));
});

const plants = '<li aria-label="Botany"><a href="/plants">Plants</a></li>';
const birds = '<li aria-label="Wildlife"><a href="/article">Birds</a></li>';
const guides = (items = plants + birds) => '<ul aria-label="Guides">' + items + '</ul>';

async function listRevision(t) {
  const { app, net, root } = setup(t);
  const allow = step => app('exploreallow', { token: step.token });
  net.index = guides();
  net.onRequest = () => { net.body = net.requests.at(-1) === '/' ? '<h1>Library</h1>' + net.index : '<h1>Plants</h1>'; };
  net.article = '<h1>Birds</h1>';
  const brief = 'Follow Plants. Stop when the linked page opens. Never interact with the destination.';
  const visit = await app('explorepreview', { url: start, brief });
  const original = await approve(app, await allow(await allow(visit)));
  const edit = () => app('revise', { key: original.key, request: 'Open Birds instead' });
  return { app, net, root, original, edit, allow };
}

test('a replacement in the same list needs fresh click and save approval and pins only the new item on replay', async t => {
  const { app, net, root, original, edit, allow } = await listRevision(t);
  const visit = await edit();
  const review = await allow(visit);
  assert.equal(review.status, 'review');
  assert.equal(review.previousItem, 'Botany');
  assert.deepEqual(review.step.within, { role: 'listitem', name: 'Wildlife' });
  assert.equal(review.step.url, start + 'article');
  assert.deepEqual(net.requests, ['/', '/plants', '/']);
  await assert.rejects(allow(visit), /expired|available/);
  const result = await allow(review);
  assert.equal(result.status, 'complete');
  assert.match(result.changes.join(' '), /Botany.*Wildlife/);
  assert.deepEqual(net.requests, ['/', '/plants', '/', '/article']);
  assert.equal((await app('home')).saved.length, 1);
  const updated = await approve(app, result);
  const offline = workspace(root);
  const first = offline.handoff(original.key);
  const second = offline.handoff(updated.key);
  assert.deepEqual(first.steps[0].within, { role: 'listitem', name: 'Botany' });
  assert.deepEqual(second.steps[0].within, review.step.within);
  assert.deepEqual(second.stop, first.stop);
  const { cwd, contents } = await extract(t, offline, await offline('export', updated));
  assert.doesNotMatch(contents.toString(), /Botany|sameList/);
  simulateDocuments(cwd, '<h1>Library</h1>' + guides(birds), net.article);
  const zip = await replayExtraction(cwd);
  assert.equal(zip.unassisted.outcome, 'completed');
  assert.equal(zip.modelCalls, 0);
  const revision = JSON.parse(readFileSync(record(join(root, 'next-' + original.key))));
  const dir = join(root, 'moved');
  mkdirSync(dir, { mode: 0o700 });
  simulateDocuments(dir, '<h1>Library</h1>' + guides(plants + '<li aria-label="Wildlife">Other</li>' +
    birds.replace('Wildlife', 'Animals')), net.article);
  const moved = await run(revision, 'browser', dir);
  assert.equal(moved.commands, 1);
  assert.equal(moved.confirmed, 0);
  assert.equal(moved.outcome, 'indeterminate');

  // Removing the proof from both reads cannot make the change an ordinary
  // same-scope edit, even if the file digests are recomputed together.
  for (const name of ['initial', 'step-1-before']) {
    const path = join(root, 'exploration-' + result.id, name + '.json');
    const receipt = JSON.parse(readFileSync(path));
    const [link] = receipt.observation.browserState.value.controls;
    assert.deepEqual(link.sameListAs, first.steps[0].within);
    delete link.sameListAs;
    const bytes = JSON.stringify(receipt);
    writeFileSync(path, bytes);
    revision.source.files[name] = hash('sha256', bytes);
  }
  const folder = join(root, 'next-' + original.key);
  const bytes = JSON.stringify(revision);
  const file = join(folder, 'd-' + updated.key + '-' + hash('sha256', bytes) + '.json');
  renameSync(record(folder), file);
  writeFileSync(file, bytes);
  assert.equal((await workspace(root)('open', updated)).run, undefined);
  assert.ok((await workspace(root)('open', original)).run);
});

test('a list edit cannot cross lists or use missing, ambiguous or changed evidence', async t => {
  const { net, edit, allow } = await listRevision(t);
  for (const index of [
    guides(plants) + guides(birds), guides(plants.replace('</li>', guides(birds) + '</li>')),
    guides(birds), guides(plants + plants + birds), guides(plants + birds + birds),
    guides(plants + birds + '<li aria-label="Wildlife">Other</li>'),
    guides(plants) + guides(birds.replace('Wildlife', 'Botany')),
    guides(plants.replace('/plants', '/other') + birds),
    guides(plants.replace('href', 'aria-disabled="true" href') + birds),
    guides(plants + birds.replace('Wildlife', '')), guides(plants + birds.replace('/article', '/plants')),
    guides(plants + birds).replace('<ul ', '<ul role="group" '),
    guides(plants + birds.replace('<a ', '<div role="list"><a ').replace('</a>', '</a></div>')),
    guides(plants + birds.replace('<li ', '<li id="moved" ')) + '<ul aria-owns="moved"></ul>',
    guides(plants + birds) + '<a href="/plants">Plants</a>',
    guides(plants + birds.replace('Birds', '<svg role="img" aria-label="Birds"></svg>')),
  ]) {
    net.index = index;
    const count = net.requests.length;
    const stopped = await allow(await edit());
    assert.equal(stopped.status, 'interrupted', index);
    assert.equal(stopped.approve, undefined);
    assert.equal(stopped.commands, 1);
    assert.deepEqual(net.requests.slice(count), ['/']);
  }
});

test('both links must still belong to the reviewed list when the author allows a replacement', async t => {
  const { net, edit, allow } = await listRevision(t);
  const launch = chromium.launch.bind(chromium);
  let browser;
  t.mock.method(chromium, 'launch', async options => (browser = await launch(options)));
  net.index = '<div role="list">' + (plants + birds).replaceAll('<li ', '<div role="listitem" ')
    .replaceAll('</li>', '</div>') + '</div>';
  for (const change of [
    list => list.replaceWith(list.cloneNode(true)),
    list => list.after(list.lastElementChild),
    list => { list.querySelector('a').href = '/other'; },
  ]) {
    const count = net.requests.length;
    const review = await allow(await edit());
    assert.equal(review.status, 'review');
    const [page] = browser.contexts()[0].pages();
    await page.getByRole('list').evaluate(change);
    const stopped = await allow(review);
    assert.equal(stopped.reason, 'changed');
    assert.equal(stopped.commands, 1);
    assert.equal(stopped.approve, undefined);
    assert.deepEqual(net.requests.slice(count), ['/']);
  }
});

test('a link choice retains the reviewed stop and scope through revision and ZIP replay', async t => {
  const { app, net, root } = setup(t);
  const links = '<h1>Reading list</h1><nav aria-label="Guides">' +
    '<a href="/plants">Plants</a><a href="/article">Wild birds</a></nav>';
  net.onRequest = () => { net.body = net.requests.at(-1) === '/' ? links : '<h1>Plants</h1>'; };
  net.article = '<h1>Wild birds</h1>';
  const stop = 'Stop when its main heading appears';
  const brief = 'Follow Plants. ' + stop + '. Never interact with the destination.';
  const allow = step => app('exploreallow', { token: step.token });
  const review = await allow(await allow(await app('explorepreview', { url: start, brief })));
  const saved = await approve(app, review);
  const edit = request => app('revise', { key: saved.key, request });
  for (const request of [
    'Choose Wild birds or Insects instead', 'Choose Wild birds button instead',
    'Choose Wild birds using the cover instead', 'Choose Wild birds, then open Insects instead',
    'Choose Wild birds instead and follow Insects', 'Select Wild birds instead',
    'Choose Wild birds instead. Keep the same stop except on Sundays',
    'Choose Wild birds instead. Keep the same Group', 'Choose Wild birds instead. Still cancel',
  ]) await assert.rejects(edit(request));
  const preview = await edit('Choose the Wild birds link instead and keep the same stopping point');
  assert.equal(preview.stop, stop);
  assert.deepEqual(preview.forbid, saved.forbid);
  assert.deepEqual(net.requests, ['/', '/plants']);
  const link = await allow(preview);
  assert.equal(link.step.control.name, 'Wild birds');
  assert.deepEqual(link.step.within, { role: 'navigation', name: 'Guides' });
  const updated = await approve(app, await allow(link));
  assert.equal(updated.revision, 2);
  assert.deepEqual(net.requests, ['/', '/plants', '/', '/article']);
  const offline = workspace(root);
  const first = offline.handoff(saved.key);
  const second = offline.handoff(updated.key);
  assert.deepEqual(second.stop, first.stop);
  assert.deepEqual(second.steps[0].within, first.steps[0].within);
  assert.equal(first.steps[0].control.name, 'Plants');
  assert.equal(second.steps[0].control.name, 'Wild birds');
  const { cwd } = await extract(t, offline, await offline('export', updated));
  simulateDocuments(cwd, links, net.article);
  const result = await replayExtraction(cwd);
  assert.equal(result.unassisted.outcome, 'completed');
  assert.equal(result.modelCalls, 0);
});

test('a destination-only original and edit end at the approved link through export and standalone replay', async t => {
  const { app, net, root } = setup(t);
  const links = '<h1>Library</h1><a href="/winter">Winter catalog</a><a href="/article">Article</a>';
  const controls = '<button>Read</button><a href="/beyond">More</a>';
  net.onRequest = () => {
    net.body = net.requests.at(-1) === '/' ? links : '<h1>Winter catalog</h1>' + controls;
  };
  net.article = '<h1>Article</h1>' + controls;
  const brief = 'Open Winter catalog. Stop when the main heading reads “Winter catalog”. Never interact with the article. Never follow More.';
  const stop = { after: 'step-1', forbid: ['Interact with the article', 'Follow More'] };
  let preview = await app('explorepreview', { url: start, brief });
  let saved;
  for (const [name, path] of [['Winter catalog', 'winter'], ['Article', 'article']]) {
    const prior = net.requests.length;
    assert.equal(preview.problem, undefined);
    assert.equal(preview.stop, 'Stop when the main heading reads “' + name + '”');
    assert.deepEqual(preview.forbid, stop.forbid);
    const action = await app('exploreallow', { token: preview.token });
    assert.deepEqual(net.requests.slice(prior), ['/']);
    assert.equal(action.step.control.name, name);
    assert.equal(action.step.url, start + path);
    assert.equal(action.step.check, 'destination');
    const review = await app('exploreallow', { token: action.token });
    assert.equal(review.status, 'complete');
    assert.deepEqual(review.candidate.stop, stop);
    assert.equal(review.confirmed.length, 1);
    assert.equal(review.confirmed[0].shows.name, name);
    assert.equal(review.commands, 2);
    for (const phase of ['initial', 'step-1-before', 'step-1-after']) {
      const file = join(root, 'exploration-' + review.id, phase + '.json');
      const { observation } = JSON.parse(readFileSync(file));
      assert.equal(observation.question.linkName, name);
      assert.deepEqual(observation.reasons, ['inspect', 'confirm']);
      const state = observation.browserState.value;
      const arrived = phase === 'step-1-after';
      assert.deepEqual(state.controls.map(c => c.name), arrived ? [] : [name]);
      assert.deepEqual(state.headings.map(h => h.name), [arrived ? name : 'Library']);
      assert.equal(state.url, arrived ? start + path : start);
    }
    await assert.rejects(app('exploreallow', { token: action.token }));
    saved = await approve(app, review);
    assert.deepEqual(saved.forbid, stop.forbid);
    assert.deepEqual(app.handoff(saved.key).stop, stop);
    if (saved.revision === 2) assert.match(review.changes.join(' '), /stopping point.*Winter catalog.*Article/);
    if (saved.revision === 1) {
      await assert.rejects(app('revise', { key: saved.key, request: 'Open Article instead and click Read' }));
      preview = await app('revise', { key: saved.key, request: 'Open Article instead' });
    }
    assert.deepEqual(net.requests.slice(prior), ['/', '/' + path]);
  }
  const { cwd } = await extract(t, app, await app('export', saved));
  const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
  assert.deepEqual(plan.stop, stop);
  assert.equal(plan.steps[0].shows.name, 'Article');
  assert.equal(plan.journey.revision, 2);
  assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'definition.json'))).journey.stop, stop);
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /Never do the following.[\s\S]*Interact with the article/);
  assert.equal(plan.guestPolicy, 1);
  assert.equal(plan.steps.length, 1);
  assert.throws(() => render({ ...plan, steps: [...plan.steps, { ...plan.steps[0], path: 'step-2' }] }), /final step/);
  assert.throws(() => render({ ...plan, steps: [{ ...plan.steps[0], check: 'dialog' }] }), /final link/);
  simulateDocuments(cwd, links, net.article);
  const result = await replayExtraction(cwd);
  assert.equal(result.reviewKey, saved.key);
  assert.equal(result.commandCount, 2);
  assert.deepEqual(result.unassisted.confirmed, ['step-1']);
  assert.equal(result.unassisted.outcome, 'completed');
  assert.equal(result.modelCalls, 0);
});

test('only an explicit page arrival can use a unique lower heading matching the full link', async t => {
  const { app, net, root } = setup(t);
  net.body = '<h1>Library</h1><a href="/article">Atlas</a>';
  const arrival = 'Follow Atlas. Stop when the linked page opens.';
  const allow = step => app('exploreallow', { token: step.token });
  for (const [html, brief = arrival, level] of [
    ['<h2>Atlas</h2>', arrival, 2],
    ['<div role="heading" aria-level="4">Atlas</div>', arrival, 4],
    ['<main><h6>Atlas</h6></main>', arrival, 6],
    ['<h1>Atlas</h1><h2>Context</h2>', arrival, 1],
    ['<h2>Atlas</h2><h3>Another</h3>'],
    ['<h1>Other</h1><h2>Atlas</h2>'],
    ['<h2>Atlas</h2><h2>Atlas</h2>'],
    ['<h2>Other</h2>'], ['<h3>Atlas guide page</h3>'],
    ['<h2>atlas</h2>'], ['<div role="heading" aria-level="7">Atlas</div>'],
    ['<nav><h2>Atlas</h2></nav>'], ['<footer><h3>Atlas</h3></footer>'],
    ['<h2>Atlas</h2><main>Other</main>'],
    ['<main><h3>Atlas</h3></main><main>Other</main>'],
    ['<h2>Atlas</h2>', 'Follow Atlas. Stop when its main heading appears.'],
    ['<h2>Atlas</h2>', 'Follow Atlas. Stop when the main heading reads “Atlas”.'],
  ]) {
    const count = net.requests.length;
    net.article = html;
    const link = await allow(await app('explorepreview', { url: start, brief }));
    assert.equal(link.step.url, start + 'article');
    assert.equal(link.soleHeading, brief === arrival);
    const result = await allow(link);
    assert.deepEqual(net.requests.slice(count), ['/', '/article']);
    const file = join(root, 'exploration-' + result.id, 'step-1-after.json');
    const receipt = JSON.parse(readFileSync(file));
    if (level > 1) assert.equal(receipt.observation.soleHeadingVerified, true);
    if (html.startsWith('<nav>')) {
      assert.equal(receipt.transition.stage, 'confirmation');
      assert.equal(receipt.observation.soleHeadingVerified, false);
    }
    if (level) {
      assert.equal(result.status, 'complete', html);
      assert.equal(result.confirmed[0].headingLevel ?? 1, level);
      assert.ok(result.approve);
    } else {
      assert.equal(result.reason, 'unconfirmed', html);
      assert.equal(result.approve, undefined);
      assert.deepEqual(result.confirmed, []);
    }
  }
  net.body += '<h2>Atlas</h2>';
  net.article = '<h2>Atlas</h2>';
  const repeated = await allow(await allow(await app('explorepreview', { url: start, brief: arrival })));
  assert.equal(repeated.reason, 'unconfirmed');
  assert.deepEqual((await workspace(root)('home')).saved, []);
});

test('an observed lower heading is reviewed, pinned per revision and required on independent replay', async t => {
  const { app, net, root } = setup(t);
  const links = '<h1>Library</h1><a href="/atlas">Atlas</a><a href="/article">Article</a>';
  net.onRequest = () => { net.body = net.requests.at(-1) === '/' ? links : '<h3>Atlas</h3>'; };
  net.article = '<main><h2>Article</h2></main>';
  const brief = 'Follow Atlas. Stop when the linked page opens. Never interact with the destination.';
  const allow = step => app('exploreallow', { token: step.token });
  const review = await allow(await allow(await app('explorepreview', { url: start, brief })));
  assert.equal(review.status, 'complete');
  const original = await approve(app, review);
  const change = await app('revise', { key: original.key, request: 'Open Article instead' });
  const revised = await allow(await allow(change));
  assert.equal(revised.status, 'complete');
  assert.match(revised.changes.join(' '), /level 3.*level 2/);
  const saved = await approve(app, revised);
  const offline = workspace(root);
  for (const [item, level] of [[original, 3], [saved, 2]]) {
    const packet = offline.handoff(item.key);
    assert.equal(packet.steps[0].transition.headingLevel, level);
    assert.match(packet.steps[0].transition.outcome, new RegExp('level ' + level));
    assert.equal(packet.steps[0].observed.after.mainHeading, undefined);
    assert.deepEqual(packet.stop.forbid, ['Interact with the destination']);
  }
  const { cwd } = await extract(t, offline, await offline('export', saved));
  const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
  assert.equal(plan.steps[0].headingLevel, 2);
  assert.equal(plan.steps[0].url, start + 'article');
  assert.equal(plan.journey.revision, 2);
  assert.throws(() => render({ ...plan, steps: [{ ...plan.steps[0], headingLevel: 7 }] }));
  simulateDocuments(cwd, links, net.article);
  const result = await replayExtraction(cwd);
  assert.equal(result.unassisted.outcome, 'completed');
  assert.equal(result.modelCalls, 0);
  const folder = join(root, 'next-' + original.key);
  const revision = JSON.parse(readFileSync(record(folder)));
  for (const [mode, html] of [
    ['level', '<h3>Article</h3>'], ['conflict', '<h1>Other</h1><h2>Article</h2>'],
    ['landmark', '<nav><h2>Article</h2></nav>'],
  ]) {
    const dir = join(root, mode);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, links, html);
    const replay = await run(revision, 'browser', dir);
    assert.equal(replay.reason, 'outcome', mode);
    assert.equal(replay.confirmed, 0);
  }
  const file = record(folder);
  revision.plan.steps[0].headingLevel = 3;
  writeFileSync(file, JSON.stringify(revision));
  const changed = await workspace(root)('open', saved);
  assert.ok(changed.blocked);
  assert.equal(changed.run, undefined);
});

test('destination restrictions refuse further actions, other origins and missing or ambiguous evidence', async t => {
  const { app, net } = setup(t);
  const brief = 'Open Winter catalog. Do not interact with the destination.';
  const preview = async text => app('explorepreview', { url: start, brief: text });
  const allow = step => app('exploreallow', { token: step.token });
  for (const text of [brief + ' Click Read.', brief.replace('destination', 'destination unless you click Read')]) {
    const start = await preview(text);
    assert.equal(start.problem, 'arrival');
    assert.equal((await allow(start)).reason, 'arrival');
  }
  assert.deepEqual(net.lookups, []);
  for (const html of ['<button>Winter catalog</button>', '<a href="https://outside.example.org/">Winter catalog</a>']) {
    net.body = html;
    const refused = await allow(await preview(brief));
    assert.equal(refused.status, 'interrupted');
    assert.equal(refused.commands, 1);
  }
  assert.deepEqual(net.requests, ['/', '/']);
  net.body = '<a href="/article">Winter catalog</a>';
  for (const html of ['<h2>Winter catalog</h2>', '<h1>Winter catalog</h1><h1>Spring catalog</h1>', '<h1>Other</h1>']) {
    net.article = html + '<a href="/beyond">Read</a>';
    const result = await allow(await allow(await preview(brief)));
    assert.equal(result.reason, 'unconfirmed');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
  }
  assert.deepEqual(net.requests.slice(2), ['/', '/article', '/', '/article', '/', '/article']);
});
