import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { before, after } from 'node:test';
import { chromium, expect } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { station } from '../references/evaluation/guest-v1/fixture.mjs';
import { card } from '../references/evaluation/guest-v1/card.mjs';
import { checkRoute } from '../references/evaluation/guest-v1/rubric.mjs';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { site } from '../references/playwright/site.mjs';
import { extract, replayExtraction, temporary as folder } from '../references/playwright/zip.mjs';
import { localGuest } from '../references/playwright/local-guest.mjs';
import { workspace } from './workspace.mjs';
import { listen } from './server.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser?.close());

const allow = (app, { token }) => app('exploreallow', { token });
const answer = (app, { token }, { choice }) => app('exploreanswer', { token, choice });
const draft = { url: start, brief: 'Open Read article' };

// The operator chooses a disposable local test server. No client setting
// can enable scripts or permit a loopback URL in the public guest browser.
async function localHost(t, server, simulateCart = false) {
  const root = folder(t);
  const { url, requests, changeVariant } = server ?? await station(t);
  const fixture = localGuest(browser, url);
  fixture.simulateCart = simulateCart;
  const app = workspace(root, { fixture, prepared: [] });
  t.after(app.close);
  return { root, app, url, get page() { return fixture.getPage(); }, requests, changeVariant };
}

async function local(t, id, edit = brief => brief) {
  const host = await localHost(t);
  const { app, url, requests } = host;
  const packet = card(url, id);
  const preview = await app('explorepreview', { url, brief: edit(packet.brief) });
  assert.equal(preview.status, 'start');
  assert.deepEqual(requests, []);
  const first = await allow(app, preview);
  return { ...host, first };
}

async function complete(app, step) {
  while (step.status === 'start' || step.status === 'review') step = await allow(app, step);
  assert.equal(step.status, 'complete', step.reason);
  assert.ok(step.approve);
  return step;
}

for (const id of ['L1-link', 'L2-search', 'L4a-modal']) {
  test(id + ' verifies an ordinary edit and preserves the approved original', async t => {
    const { app, url, root, first, requests } = await local(t, id);
    const review = await complete(app, first);
    const original = await app('approve', { token: review.approve });
    const request = card(url, id, 'edit').brief;
    const visits = requests.slice();
    const edit = { key: original.key, request };
    const preview = await app('revise', edit);
    assert.deepEqual(requests, visits);
    const revised = await complete(app, preview);
    checkRoute(url, id, 'edit', revised.candidate);
    assert.deepEqual(revised.confirmed.map(s => s.path), review.confirmed.map(s => s.path));
    assert.ok(revised.changes.length >= 2);
    if (id === 'L2-search') {
      for (const name of ['Step 1', 'Step 2', 'Step 3', 'stopping point', 'Coastal birds', 'Results for birds']) {
        assert.ok(revised.changes.join(' ').includes(name), revised.changes.join(' '));
      }
    }
    const saved = await app('approve', { token: revised.approve });
    assert.equal(saved.revision, 2);
    assert.equal(saved.blocked, undefined);
    assert.deepEqual(saved.attempts, []);
    assert.equal(saved.virtual, undefined);
    await assert.rejects(app('revise', edit), /latest revision/);
    const offline = workspace(root, { prepared: [], fixture: { url } });
    const packet = offline.handoff(saved.key);
    assert.equal(packet.format, 1);
    assert.ok(!('guestMode' in packet) && !('guestMode' in saved));
    assert.ok(packet.steps.every(s => !('verifiedInput' in s.observed)));
    assert.deepEqual(packet.journey, { ...offline.handoff(original.key).journey, revision: 2 });
    assert.equal(packet.readerScript, 'unavailable');
    assert.equal(packet.readerPosition, 'unmeasured');
    assert.equal(packet.readerOutput, 'unmeasured');
    assert.deepEqual(packet.steps.map(s => s.path), revised.confirmed.map(s => s.path));
    for (const [i, step] of packet.steps.entries()) {
      assert.deepEqual(step.control, revised.confirmed[i].control);
      assert.equal(step.transition.check, revised.confirmed[i].check);
      assert.equal(step.observed.path, step.path);
      assert.equal(step.observed.before.domFocus.state, 'observed');
      assert.equal(step.observed.after.domFocus.state, 'observed');
      assert.ok(Array.isArray(step.gaps));
    }
    assert.deepEqual(offline.handoff(saved.key, JSON.parse(JSON.stringify(packet))), packet);
    assert.throws(() => offline.handoff(original.key, packet), /mismatch/);
    for (const change of [p => p.steps.pop(), p => p.steps[0].path = 'wrong',
      p => p.steps[0].control.name = 'Other', p => p.steps[0].transition.check = 'other',
      p => p.steps[0].observed.after.domFocus.tag = 'other-tag', p => p.steps[0].observed.before.mainHeading = 'Other',
      p => p.steps[0].gaps.push('Missing'), p => p.stop.after = 'wrong', p => p.readerOutput = 'passed']) {
      const wrong = structuredClone(packet);
      change(wrong);
      assert.throws(() => offline.handoff(saved.key, wrong), /mismatch/);
    }
    if (id === 'L4a-modal') {
      assert.throws(() => offline.handoff(saved.key, { ...packet, steps: packet.steps.toReversed() }));
      assert.equal(packet.steps.at(-1).observed.before.scope.role, 'dialog');
      assert.equal(packet.steps.at(-1).observed.after.scope.role, 'page');
      assert.equal(packet.steps.at(-2).value, 'Brisk');
      assert.ok(!JSON.stringify(packet).includes('Gentle'));
    }
    for (const prior of [original, saved]) {
      const restored = await offline('open', { key: prior.key });
      assert.deepEqual(restored.steps, prior.steps);
      assert.equal(restored.revision, prior.revision);
    }
    const firstRun = await app('run', { token: original.run });
    assert.equal(firstRun.attempts[0].outcome, 'completed');
    assert.deepEqual((await app('open', saved)).attempts, []);
  });
}

test('the reviewed ZIP replays only the selected revision with no inherited grant or private evidence', async t => {
  const { app, root, first, url, requests } = await local(t, 'L2-search');
  const original = await app('approve', { token: (await complete(app, first)).approve });
  const request = card(url, 'L2-search', 'edit').brief;
  const proposal = await complete(app, await app('revise', { key: original.key, request }));
  const saved = await app('approve', { token: proposal.approve });
  const key = saved.key;
  const stale = await app('export', { key });
  const played = await app('run', { token: saved.run });
  assert.equal(played.attempts[0].outcome, 'completed');
  await assert.rejects(app('download', { token: stale.download }), /changed/);
  const summary = join(root, key, '000001-browser', 'summary.json');
  const data = JSON.parse(readFileSync(summary));
  data.channels.extra = ['PRIVATE-CANARY'];
  data.channels.domFocus.push('PRIVATE-CANARY');
  writeFileSync(summary, JSON.stringify(data));
  const other = await app('export', original);
  const preview = await app('export', { key });
  assert.match(preview.filename, /^journey-revision-2-[a-f0-9]{10}\.zip$/);
  assert.equal(preview.filename, other.filename.replace('revision-1', 'revision-2'));
  assert.deepEqual(preview.inventory, ['LICENSE', 'README.txt', 'definition.json', 'journey.spec.mjs',
    'package-lock.json', 'package.json', 'progress.json', 'replay.json', 'replay.mjs']);
  const { cwd, contents } = await extract(t, app, preview);
  await assert.rejects(app('download', { token: preview.download }), /expired/);
  for (const excluded of [request, saved.tasks[0], original.key, original.run, saved.run, proposal.approve,
    proposal.id, 'PRIVATE-CANARY', 'crabs', 'Tide pools', 'A11YQUEST_PROVIDER']) {
    assert.ok(!contents.includes(excluded));
  }
  const read = name => JSON.parse(readFileSync(join(cwd, name)));
  assert.equal(read('progress.json')[0].confirmed, 3);
  assert.deepEqual(read('progress.json')[0].channels.domFocus, ['missing']);
  const { journey } = read('definition.json');
  assert.deepEqual(journey.parent, { id: journey.id, revision: 1 });
  assert.deepEqual(journey.steps.map(s => s.id), proposal.confirmed.map(s => s.path));
  assert.equal(journey.revision, 2);
  assert.equal(read('replay.json').plan.reviewKey, key);
  assert.equal(read('package-lock.json').packages['node_modules/@playwright/test'].version, '1.66.0');
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /text link “Coastal birds”/);
  const count = requests.length;
  await app.close();
  const result = await replayExtraction(cwd);
  assert.equal(result.reviewKey, key);
  assert.equal(result.modelCalls, 0);
  assert.equal(result.unassisted.outcome, 'completed');
  assert.deepEqual(result.unassisted.confirmed, journey.steps.map(s => s.id));
  assert.deepEqual(requests.slice(count), ['/', '/results?q=birds', '/guides/birds']);
});

test('keyboard changes keep the request through correction, comparison, saving and ZIP preview', async t => {
  const { root, app, first, url: address, requests } = await local(t, 'L4a-modal');
  const original = await app('approve', { token: (await complete(app, first)).approve });
  const { server, url } = await listen(app);
  t.after(() => server.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 500 }, forcedColors: 'active' });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  const button = name => page.getByRole('button', { name, exact: true });
  const press = async name => {
    const target = button(name);
    await expect(target).toBeEnabled();
    for (let i = 0; i < 22 && !await target.evaluate(el => document.activeElement === el); i++) await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
    await page.keyboard.press('Enter');
  };
  const heading = async name => {
    await expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeFocused();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await expect(page.locator('[aria-current=step]')).toHaveCount(1);
  };
  await page.goto(url);
  await expect(page.locator('#brief')).toBeVisible();
  await press('Saved journeys');
  await page.getByRole('dialog').getByRole('button', { name: /Revision 1/ }).press('Enter');
  await heading('Revision 1 saved');
  await press('Revise journey');
  await heading('Revise your journey');
  await page.keyboard.press('Tab');
  const field = page.getByLabel('What should change?');
  await expect(field).toBeFocused();
  await page.keyboard.type('Change Pace to Brisk and submit');
  await press('Review change');
  await expect(page.locator('#error')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(field).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  const edit = card(address, 'L4a-modal', 'edit').brief;
  await page.keyboard.type(edit);
  await press('Review change');
  await heading('Allow the starting visit?');
  await expect(page.getByText(edit, { exact: true })).toBeVisible();
  await press('Return without visiting');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(edit);
  await press('Review change');
  await heading('Allow the starting visit?');
  assert.deepEqual(requests, ['/', '/walks']);
  await press('Allow starting visit');
  for (let i = 1; i <= 5; i++) {
    await heading('Allow action ' + i + '?');
    await press('Allow this action');
  }
  await heading('Review your new plan');
  await expect(page.getByRole('heading', { name: 'Changes from revision 1 to revision 2' })).toBeVisible();
  await expect(page.getByText(/Step 4 was .*Gentle.*Brisk/)).toBeVisible();
  await press('Approve and save plan');
  await heading('Revision 2 saved');
  await expect(button('Allow one run')).toHaveCount(0);
  await press('Review export');
  await heading('Review your export');
  await expect(page.locator('#downloadName')).toHaveText(/^journey-revision-2-[a-f0-9]{10}\.zip$/);
  await expect(button('Download journey ZIP')).toHaveAccessibleDescription(/^journey-revision-2-/);
  await expect(page.locator('#work')).toContainText('Only Playwright');
  const download = page.waitForEvent('download');
  await press('Download journey ZIP');
  const file = await download;
  assert.match(file.suggestedFilename(), /^journey-revision-2-/);
  await heading('Revision 2 saved');
  assert.equal((await app('open', original)).canRevise, false);
  assert.deepEqual(requests, ['/', '/walks', '/', '/walks']);
  assert.equal((await workspace(root)('home')).saved.length, 2);
});

test('a revision cannot act on an unrelated control or accept extra changes', async t => {
  let label = 'Search guides';
  const host = await localHost(t, await site(t, path => path === '/results'
    ? '<h1>Results for crabs</h1><a href="/guide">Shore crabs</a>'
    : path === '/guide' ? '<h1>Shore crabs field guide</h1>'
    : '<label>' + label + '<input type="search"></label>' +
      '<button type="button" onclick="location.assign(\'/results\')">Search</button>'));
  const { app, requests, url } = host;
  const first = await complete(app, await app('explorepreview', card(url, 'L2-search')));
  const { key } = await app('approve', { token: first.approve });
  const request = card(url, 'L2-search', 'edit').brief;
  const baseline = requests.slice();
  for (const invalid of [request + '\nOpen the basket', 'Search for birds instead and use the title of Foo and submit',
    'Search for birds instead', 'Change Search guides to birds', 'Open Extras instead']) {
    await assert.rejects(app('revise', { key, request: invalid }));
  }
  await assert.rejects(app('revise', { key, request, url: url + 'other' }));
  assert.deepEqual(requests, baseline);
  label = 'Find accounts';
  const stopped = await allow(app, await app('revise', { key, request }));
  assert.equal(stopped.reason, 'unrelated');
  assert.equal(stopped.commands, 1);
  assert.equal(stopped.approve, undefined);
  assert.deepEqual((await app('home')).saved.map(s => s.key), [key]);
});

test('a new run stops before using a changed control and preserves the first result after a retry', async t => {
  const { app, first, root, requests, url, changeVariant } = await local(t, 'L1-link');
  const review = await allow(app, first);
  const saved = await app('approve', { token: review.approve });
  const restart = () => workspace(root, { prepared: [], fixture: { url } });
  const offline = restart();
  const { key } = saved;
  assert.ok((await workspace(root)('open', { key })).blocked);
  await assert.rejects(offline('run', { token: saved.run }), /expired/);
  const stale = await offline('open', { key });
  const reopened = await offline('open', { key });
  changeVariant('renamed');
  const firstRun = await offline('run', { token: reopened.run });
  assert.deepEqual(requests, ['/', '/pools', '/']);
  const [attempt] = firstRun.attempts;
  assert.equal(attempt.reason, 'identity');
  assert.equal(attempt.commands, 1);
  assert.equal(attempt.confirmed, 0);
  await assert.rejects(offline('run', { token: stale.run }), /expired/);
  changeVariant('standard');
  const replayed = await offline('run', { token: firstRun.run });
  assert.deepEqual(replayed.attempts.map(a => a.outcome), ['indeterminate', 'completed']);
  assert.deepEqual((await restart()('open', { key })).attempts, replayed.attempts);
  assert.deepEqual(requests, ['/', '/pools', '/', '/', '/pools']);
});

test('a newly submitting button stops replay and names the untested steps in results', async t => {
  let type = 'button';
  const host = await localHost(t, await site(t, path => {
    if (path === '/results') return '<h1>Results for crabs</h1><a href="/guide">Shore crabs</a>';
    if (path === '/guide') return '<h1>Shore crabs field guide</h1>';
    return '<h1>Home</h1><label>Find guides <input type=search></label>' +
      '<button type="' + type + '" onclick="location.assign(\'/results\')">Search</button>';
  }));
  const { app, requests } = host;
  let current = await app('explorepreview', card(host.url, 'L2-search'));
  while (['start', 'review'].includes(current.status)) current = await allow(app, current);
  assert.equal(current.status, 'complete');
  await app('approve', { token: current.approve });
  type = 'submit';
  const { server, url } = await listen(app);
  t.after(() => server.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 500 }, forcedColors: 'active' });
  page.setDefaultTimeout(5000);
  t.after(() => page.close());
  await page.goto(url);
  const press = name => page.getByRole('button', { name }).press('Enter');
  await press('Saved journeys');
  await press(/Revision 1/);
  await press('Review Playwright run');
  await press('Allow one run');
  const result = page.getByRole('article');
  await expect(result).toContainText('1 of 3 steps confirmed');
  await expect(result).toContainText('The rules for this run do not allow the next action');
  await expect(result).toContainText('First unconfirmed action — Activate the button “Search”');
  await expect(result).toContainText('Not reached');
  await expect(result.getByRole('listitem')).toContainText('Shore crabs');
  await expect(page.locator('#title')).toBeFocused();
  assert.deepEqual(requests, ['/', '/results', '/guide', '/']);
});

test('a repeated result must still be present when the author accepts it', async t => {
  const { app, first, page, requests } = await local(t, 'L1-link',
    () => 'Follow the Tide pools link\nThe Tide pools heading appears\nOpen More');
  const question = await allow(app, first);
  assert.equal(question.repeated, true);
  await page.getByRole('heading').evaluate(el => el.textContent = 'Other article');
  const interrupted = await answer(app, question, question.choices[0]);
  assert.equal(interrupted.reason, 'changed');
  assert.equal(interrupted.stoppedAt.line, 2);
  assert.equal(interrupted.unreached[0].line, 3);
  assert.equal(interrupted.answers.length, 0);
  assert.equal(interrupted.candidate, undefined);
  assert.deepEqual(requests, ['/', '/pools']);
});

for (const moved of [false, true]) {
  test('a repeated dialog closure ' + (moved ? 'rejects a different URL with the same heading' : 'accepts the original page'), async t => {
    const { app, first, url, page } = await local(t, 'L4a-modal',
      brief => brief.replace('Stop when', 'The dialog closes. Stop when'));
    let question = first;
    while (question.status === 'review') question = await allow(app, question);
    assert.equal(question.repeated, true);
    assert.equal(question.page, url + 'walks');
    assert.equal(question.confirmed.at(-1).hides.name, 'Walk options');
    if (moved) {
      // Keep the parent heading and scope on another document. A check
      // that lost the URL would silently pass.
      await page.goto(url + 'dunes');
      await page.getByRole('heading').evaluate(el => el.textContent = 'Walks');
    }
    const result = await answer(app, question, question.choices[0]);
    if (moved) {
      assert.equal(result.reason, 'changed');
      assert.equal(result.stoppedAt.wording, 'The dialog closes');
      assert.equal(result.candidate, undefined);
      assert.equal(result.answers.length, 0);
    } else {
      assert.equal(result.status, 'complete');
      assert.equal(result.answers[0].repeated, true);
      checkRoute(url, 'L4a-modal', 'brief', result.candidate);
    }
    assert.equal(result.commands, 6);
  });
}

test('a lost preview can be replaced but an active guest cannot be superseded', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const lost = await app('explorepreview', draft);
  const current = await app('explorepreview', draft);
  await assert.rejects(allow(app, lost));
  assert.deepEqual(net.lookups, []);
  const review = await allow(app, current);
  await assert.rejects(app('explorepreview', draft), /Stop this exploration/);
  await assert.rejects(allow(app, { token: current.id }));
  assert.equal((await app('explorestop', { id: lost.id })).id, lost.id);
  assert.equal((await allow(app, review)).status, 'complete');
  assert.deepEqual(net.requests, ['/', '/article']);
});

for (const [id, actions, checks, paths] of [
  ['L2-search', ['Type “crabs”', 'Activate the button “Search”', 'Follow the text link “Shore crabs”'],
    ['The value of “Find guides” is “crabs”', 'Results for crabs', 'Shore crabs field guide'],
    ['/', '/results?q=crabs', '/guides/crabs']],
  ['L4a-modal', ['button “Explore”', 'link “Walks”', 'button “Walk options”', 'Select “Gentle” in “Pace”', 'button “Cancel”'],
    ['menu opens', 'heading “Walks”', 'dialog opens', 'The value of “Pace” is “Gentle”', 'dialog closes'],
    ['/', '/walks']],
]) {
  test(id + ' review shows each method, value and verified result through the local test host', async t => {
    const host = await localHost(t);
    const { server, url } = await listen(host.app);
    t.after(() => server.close());
    const page = await browser.newPage({ viewport: { width: 320, height: 500 } });
    page.setDefaultTimeout(5000);
    t.after(() => page.close());
    await page.goto(url);
    const press = name => page.getByRole('button', { name, exact: true }).press('Enter');
    const packet = card(host.url, id);
    await page.getByLabel('Starting URL').fill(packet.url);
    await page.getByLabel('Steps to follow').fill(packet.brief);
    await press('Review new site');
    await press('Allow starting visit');
    for (const [i, action] of actions.entries()) {
      await expect(page.locator('#title')).toHaveText('Allow action ' + (i + 1) + '?');
      await expect(page.locator('.nextAction')).toContainText(action);
      await press('Allow this action');
    }
    await expect(page.locator('#title')).toHaveText('Review your new plan');
    await expect(page.locator('.briefCopy')).toHaveText(packet.brief);
    const rows = page.locator('.route li');
    await expect(rows).toHaveCount(checks.length);
    for (const [i, check] of checks.entries()) {
      await expect(rows.nth(i)).toContainText(actions[i]);
      await expect(rows.nth(i)).toContainText(check);
    }
    assert.deepEqual(host.requests, paths);
    await press('Approve and save plan');
    const title = page.locator('#title');
    await expect(title).toHaveText('Revision 1 saved');
    await expect(title).toBeFocused();
    await expect(page.locator('.route li')).toHaveCount(actions.length);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await expect(page.getByRole('button', { name: 'Allow one run' })).toHaveCount(0);
    await expect(page.getByText(/No separate test has run/)).toBeVisible();
    await expect(page.getByRole('button', { name: /virtual reader/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Review export' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Revise journey' })).toBeVisible();
    await press('Saved journeys');
    await page.getByRole('dialog').getByRole('button', { name: /Revision 1/ }).press('Enter');
    await expect(title).toBeFocused();
    await press('Review Playwright run');
    assert.deepEqual(host.requests, paths);
    await press('Allow one run');
    await expect(page.getByText('Attempt 1 · Playwright · Completed')).toBeVisible();
    await expect(title).toBeFocused();
    assert.deepEqual(host.requests, [...paths, ...paths]);
  });
}

for (const id of ['L1-link', 'L2-search', 'L4a-modal']) {
  test(id + ' produces a grounded route with a receipt for every separate decision', async t => {
    const { app, url, first, page, root, requests } = await local(t, id);
    let result = first;
    while (result.status === 'review') {
      const previous = result;
      result = await allow(app, result);
      await assert.rejects(allow(app, previous));
    }
    assert.equal(result.status, 'complete', result.reason + ' at ' + result.stoppedAt?.path);
    assert.equal(page.isClosed(), true);
    checkRoute(url, id, 'brief', result.candidate);
    assert.equal(result.commands, result.confirmed.length + 1);
    assert.ok(result.approve);
    const saved = await app('approve', { token: result.approve });
    assert.equal(saved.blocked, undefined);
    assert.equal(saved.discovered, true);
    assert.equal(saved.steps.length, result.confirmed.length);
    assert.equal(saved.virtual, undefined);
    assert.deepEqual(saved.attempts, []);
    const initialRequests = requests.slice();
    const offline = workspace(root, { prepared: [], fixture: { url } });
    const reopened = await offline('open', { key: saved.key });
    assert.deepEqual(reopened.steps, saved.steps);
    assert.ok(reopened.run);
    assert.deepEqual(requests, initialRequests);
    const played = await offline('run', { token: reopened.run });
    assert.deepEqual(requests, [...initialRequests, ...initialRequests]);
    assert.equal(played.attempts[0].outcome, 'completed', JSON.stringify(played.attempts));
    assert.equal(played.attempts[0].confirmed, result.confirmed.length);
    assert.equal(played.attempts[0].commands, result.commands);
    const folder = join(root, saved.key, '000001-browser', 'runs');
    const receipt = JSON.parse(readFileSync(join(folder, readdirSync(folder).find(file => file.endsWith('.receipt')))));
    const report = JSON.parse(readFileSync(join(folder, receipt.result)));
    assert.equal(report.modelCalls, 0);
    assert.deepEqual(report.unassisted.confirmed, result.confirmed.map(step => step.path));
    for (const event of report.events) {
      assert.equal(event.readerOutput.state, 'notApplicable');
      assert.equal(event.readerPosition.state, 'notApplicable');
      for (const channel of ['browserState', 'domFocus', 'commands']) assert.equal(event[channel].state, 'observed');
    }
    await assert.rejects(offline('run', { token: reopened.run }), /expired/);
    const record = name => JSON.parse(readFileSync(join(root, 'exploration-' + result.id, name + '.json')));
    assert.equal(record('finished').status, 'complete');
    const permissions = new Set([record('started').permission]);
    for (const { path } of result.confirmed) {
      const { permission, observation } = record(path + '-before');
      assert(!permissions.has(permission));
      permissions.add(permission);
      for (const phase of ['dispatch', 'sent', 'after']) assert.equal(record(path + '-' + phase).permission, permission);
      assert.notEqual(observation.id, record(path + '-after').observation.id);
    }
  });
}

async function ambiguous(t) {
  const state = await local(t, 'L2-search', brief => brief.replace(' using its text title, not the picture', ''));
  const { app, first } = state;
  const question = await allow(app, await allow(app, first));
  assert.equal(question.status, 'question');
  assert.deepEqual(question.choices.map(c => c.step.presentation).sort(), ['image', 'text']);
  return { ...state, question, title: question.choices.find(c => c.step.presentation === 'text') };
}

const follow = (app, { token }, { choice }, signal) => app('explorefollow', { token, choice }, signal);

test('explicit link choice follows just that link, records the choice and still requires independent ZIP permission', async t => {
  const net = transport(t.mock);
  const index = net.body + '<a href="/cover"><svg role="img" aria-label="Read article"></svg></a>';
  net.body = index;
  const root = folder(t);
  const app = workspace(root, { allowDiscovery: true, guestMode: 'restricted' });
  t.after(app.close);
  const question = await allow(app, await app('explorepreview', draft));
  assert.equal(question.canFollow, true);
  const text = question.choices.find(item => item.step.presentation === 'text');
  assert.deepEqual(net.requests, ['/']);
  const result = await follow(app, question, text);
  assert.equal(result.status, 'complete', result.reason);
  assert.deepEqual(result.answers.map(a => a.step), [text.step]);
  assert.equal(result.commands, 2);
  await assert.rejects(follow(app, question, text));
  assert.equal((await app('explorestatus', { id: question.id })).status, 'complete');
  const saved = await app('approve', { token: result.approve });
  assert.deepEqual(saved.attempts, []);
  const offline = workspace(root);
  t.after(offline.close);
  const reopened = await offline('open', saved);
  assert.equal(reopened.steps[0].url, start + 'article');
  assert.deepEqual(net.requests, ['/', '/article']);
  for (const changed of [false, true]) {
    const { cwd } = await extract(t, offline, await offline('export', saved));
    simulateDocuments(cwd, changed ? index.replace('/article', '/other') : index, '<h1>Article</h1>');
    if (changed) await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / });
    else {
      const log = await replayExtraction(cwd);
      assert.equal(log.unassisted.outcome, 'completed');
      assert.equal(log.commandCount, 2);
      assert.equal(log.requests, 2);
      assert.equal(log.modelCalls, 0);
    }
  }
});

test('choosing and following one local link cannot authorize the next action', async t => {
  const host = await localHost(t, await site(t, path => path === '/'
    ? '<a href="/first">First</a><a href="/image"><svg role="img" aria-label="First"></svg></a>'
    : '<h1>First</h1><a href="/next">Next</a>'));
  const { app, url, requests } = host;
  const question = await allow(app, await app('explorepreview', { url, brief: 'Follow First\nFollow Next' }));
  assert.equal(question.canFollow, true);
  const title = question.choices.find(c => c.step.presentation === 'text');
  const pending = follow(app, question, title);
  await assert.rejects(follow(app, question, title));
  const review = await pending;
  assert.equal(review.status, 'review');
  assert.equal(review.step.url, url + 'next');
  assert.equal(review.confirmed.length, 1);
  assert.equal((await app('explorestop', { id: question.id })).reason, 'cancelled');
  await assert.rejects(allow(app, review));
  assert.deepEqual(requests, ['/', '/first']);
});

for (const failure of ['changed', 'cancelled', 'expired', 'forged', 'extra', 'disconnect']) {
  test('explicit link choice stops before dispatch on ' + failure, async t => {
    const { app, question, title, requests, page } = await ambiguous(t);
    assert.equal(question.canFollow, true);
    if (failure === 'changed') await page.getByRole('link', { name: /Picture/ }).evaluate(el => el.href = '/other');
    if (failure === 'expired') t.mock.method(Date, 'now', () => question.until);
    const result = failure === 'cancelled' ? await app('explorestop', { id: question.id })
      : failure === 'extra' ? await app('explorefollow', { token: question.token, choice: title.choice, url: title.step.url })
      : await follow(app, question, failure === 'forged' ? { choice: question.token } : title,
        failure === 'disconnect' ? AbortSignal.abort() : undefined);
    const reason = ['extra', 'forged'].includes(failure) ? 'permission' : failure === 'disconnect' ? 'cancelled' : failure;
    assert.equal(result.reason, reason);
    assert.equal(result.approve, undefined);
    await assert.rejects(follow(app, question, title));
    assert.deepEqual(requests, ['/', '/results?q=crabs']);
  });
}

test('link approval cannot bypass a protected alternative, indistinguishable targets or a repeated result', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  t.after(app.close);
  const home = net.body;
  net.body = home + '<a href="/account"><svg role="img" aria-label="Read article"></svg></a>';
  const question = await allow(app, await app('explorepreview', draft));
  assert.equal(question.status, 'question');
  assert.equal(question.canFollow, undefined);
  assert.equal((await follow(app, question, question.choices[0])).reason, 'permission');
  for (const [other, reason] of [['<a href="/second">Read article</a>', 'indistinguishable'],
    ['<a href="/purchase"><svg role="img" aria-label="Read article"></svg></a>', 'permission']]) {
    net.body = home + other;
    const result = await allow(app, await app('explorepreview', draft));
    assert.equal(result.reason, reason);
    assert.equal(result.approve, undefined);
  }
  assert.deepEqual(net.requests, ['/', '/', '/']);
  net.body = home;
  const preview = await app('explorepreview', { ...draft, brief: draft.brief + '\nThe Article heading appears' });
  const repeat = await allow(app, await allow(app, preview));
  assert.equal(repeat.repeated, true);
  assert.equal((await follow(app, repeat, repeat.choices[0])).reason, 'permission');
  assert.deepEqual(net.requests.slice(3), ['/', '/article']);
});

test('an answer selects the title without dispatching it or granting a second use', async t => {
  const { app, question, title, requests, url } = await ambiguous(t);
  const review = await answer(app, question, title);
  assert.equal(review.status, 'review');
  assert.equal(review.step.presentation, 'text');
  await assert.rejects(answer(app, question, title));
  assert.deepEqual(requests, ['/', '/results?q=crabs']);
  const result = await allow(app, review);
  assert.equal(result.answers.length, 1);
  checkRoute(url, 'L2-search', 'brief', result.candidate);
});

test('a changed alternative invalidates a pending answer even at the same URL', async t => {
  const { app, question, title, page, requests } = await ambiguous(t);
  await page.getByRole('link', { name: /Picture/ }).evaluate(el => el.href = '/dunes');
  const result = await answer(app, question, title);
  assert.equal(result.reason, 'changed');
  assert.deepEqual(result.answers, []);
  assert.deepEqual(requests, ['/', '/results?q=crabs']);
});

test('direct navigation cannot substitute for dispatching the requested link', async t => {
  const { app, first, page } = await local(t, 'L1-link');
  await page.goto(first.step.url);
  const result = await allow(app, first);
  assert.equal(result.reason, 'changed');
  assert.equal(result.commands, 1);
  assert.equal(result.candidate, undefined);
});

test('substituting the control stops before dispatch and preserves all remaining work', async t => {
  const { app, first, page } = await local(t, 'L4a-modal');
  await page.getByRole('button', { name: 'Explore' }).evaluate(el => el.textContent = 'Browse');
  const result = await allow(app, first);
  assert.equal(result.reason, 'changed');
  assert.equal(result.commands, 1);
  assert.equal(result.stoppedAt.name, 'Explore');
  assert.deepEqual(result.unreached.map(a => a.name), ['Walks', 'Walk options', 'Pace', 'Cancel']);
  assert.deepEqual(await app('explorestatus', { id: result.id }), result);
});

test('an unstable pre-click read explains the private stop without a click or an author-visible diagnostic', async t => {
  const { app, first, page, root, requests } = await local(t, 'L1-link');
  const snapshot = page.ariaSnapshotJSON.bind(page);
  t.mock.method(page, 'ariaSnapshotJSON', async options => {
    const tree = await snapshot(options);
    await page.getByRole('link', { name: first.step.control.name, exact: true }).evaluate(el => el.remove());
    return tree;
  });
  const result = await allow(app, first);
  assert.equal(result.reason, 'changed');
  assert.equal(result.commands, 1);
  assert.equal(result.approve, undefined);
  assert.deepEqual(requests, ['/']);
  assert.doesNotMatch(JSON.stringify(result), /instability|controlCount/);
  const dir = join(root, 'exploration-' + result.id);
  const file = join(dir, first.step.path + '-changed.json');
  const { observation } = JSON.parse(readFileSync(file));
  assert.deepEqual(observation.instability, { read: 1, causes: ['controlCount'] });
  assert.ok(!readdirSync(dir).some(name => name.endsWith('-dispatch.json')));
});

test('a real change is required before Cancel and must still hold at dispatch', async t => {
  const { app, first, page } = await local(t, 'L4a-modal');
  let step = first;
  for (let i = 0; i < 4; i++) step = await allow(app, step);
  assert.equal(step.step.control.name, 'Cancel');
  await page.getByRole('combobox').selectOption('Steady');
  const result = await allow(app, step);
  assert.equal(result.reason, 'changed');
  assert.equal(result.commands, 5);
  assert.equal(result.stoppedAt.kind, 'cancel');
});

test('the workspace separates guest visits, approvals and the first unknown route', async t => {
  const net = transport(t.mock);
  const root = folder(t);
  await assert.rejects(workspace(root)('explorepreview', draft), /disabled/);
  const app = workspace(root, { allowDiscovery: true, guestMode: 'restricted' });
  await assert.rejects(app('explorepreview', { ...draft, url: 'http://127.0.0.1/' }));
  const visit = await app('visitpreview', { url: start });
  const initial = await app('explorepreview', draft);
  await assert.rejects(app('visitallow', { token: visit.token, url: start }));
  await assert.rejects(allow(app, visit));
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(readdirSync(root), []);
  const next = await allow(app, initial);
  assert.deepEqual(net.requests, ['/']);
  assert.equal(next.step.url, start + 'article');
  const result = await allow(app, next);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.confirmed[0].shows.name, 'Article');
  assert.ok(result.approve);
  assert.deepEqual(net.requests, ['/', '/article']);
  assert.deepEqual((await app('home')).saved, []);
});

test('the review keeps ordered actions and rejects an unavailable method before any visit', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const clauses = ['Go to the library', 'focus on Topics in the main navigation', 'select Poems',
    'activate Read under Staff picks', 'activate Filters', 'check the box for Audio'];
  const brief = clauses.slice(0, -1).join(', ') + ', then ' + clauses.at(-1) + '. Never submit.';
  const preview = await app('explorepreview', { url: start, brief });
  assert.deepEqual(preview.tasks, [brief]);
  assert.deepEqual(preview.remaining.map(action => action.wording), clauses);
  assert.deepEqual(preview.remaining.map(action => action.requires), [undefined, 'focus', undefined,
    undefined, undefined, 'checkbox']);
  assert.deepEqual(preview.forbid, ['Submit']);
  assert.equal(preview.problemLine, 1);
  assert.equal((await allow(app, preview)).reason, 'interaction');
  for (const instruction of ['Open Books, then hover over Events', 'Open News and check the Audio checkbox',
    'Move focus to History', 'Uncheck the box for Archived', 'Open News, then toggle the Sports checkbox',
    'Open Books and select the checkbox for Audio', 'Open Readings, check the Audio box']) {
    const view = await app('explorepreview', { url: start, brief: instruction });
    assert.equal(view.problem, 'interaction', instruction);
    assert.equal((await allow(app, view)).commands, 0);
  }
  const safe = await app('explorepreview', { url: start, brief: 'Follow Focus. Never check the box for Audio.' });
  assert.equal(safe.problem, 'permission');
  assert.equal(safe.remaining.length, 1);
  assert.deepEqual(safe.forbid, ['Check the box for Audio']);
  await app('explorestop', { id: safe.id });
  assert.deepEqual(net.lookups, []);
  assert.deepEqual(net.requests, []);
});

test('a disconnected request stops exploration without repeating the guest request', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const initial = await app('explorepreview', draft);
  const cancel = new AbortController();
  net.onLookup = () => cancel.abort();
  const result = await app('exploreallow', { token: initial.token }, cancel.signal);
  assert.equal(result.reason, 'cancelled');
  assert.deepEqual(net.requests, []);
  assert.equal((await app('explorestatus', { id: initial.id })).reason, 'cancelled');
});

test('unrecognized restrictions and contradictory instructions withhold permission', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const preview = await app('explorepreview', { ...draft, brief: draft.brief + '. Never follow any links.' });
  assert.equal((await allow(app, preview)).reason, 'permission');
  await assert.rejects(app('explorepreview', { ...draft, brief: '1.' }), e => e.field === 'brief');
  assert.deepEqual(net.lookups, []);
  const review = await app('explorepreview', { ...draft, brief: draft.brief + ' using its title, not the title' });
  assert.equal((await allow(app, review)).reason, 'wording');
  assert.deepEqual(net.requests, ['/']);
});

test('a missing option cannot cause a selection or fall through to Cancel', async t => {
  const { app, first } = await local(t, 'L4a-modal', brief => brief.replace('Gentle', 'Unlisted'));
  let current = first;
  while (current.status === 'review') current = await allow(app, current);
  assert.equal(current.reason, 'changed');
  assert.equal(current.commands, 4);
  assert.equal(current.uncertain, false);
  assert.equal(current.stoppedAt.value, 'Unlisted');
  assert.deepEqual(current.unreached.map(action => action.name), ['Cancel']);
});

test('title and image with identical names and addresses still require a real choice', async t => {
  const net = transport(t.mock);
  net.body += '<a href="/article"><svg role="img" aria-label="Read article"></svg></a>';
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const question = await allow(app, await app('explorepreview', draft));
  assert.equal(question.status, 'question');
  const title = question.choices.find(item => item.step.presentation === 'text');
  const review = await answer(app, question, title);
  assert.deepEqual(net.requests, ['/']);
  const result = await allow(app, review);
  assert.equal(result.status, 'complete', result.reason);
  assert.equal(result.confirmed[0].presentation, 'text');
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('moving the required link out of the named menu is not a valid substitute', async t => {
  const { app, first, page, requests } = await local(t, 'L4a-modal');
  const review = await allow(app, first);
  await page.getByRole('link', { name: 'Walks' }).evaluate(el => document.body.append(el));
  const result = await allow(app, review);
  assert.equal(result.reason, 'changed');
  assert.deepEqual(requests, ['/']);
});

test('Cancel must return to the original parent view as well as close the named dialog', async t => {
  const { app, first, page } = await local(t, 'L4a-modal');
  let review = first;
  for (let i = 0; i < 4; i++) review = await allow(app, review);
  await page.getByRole('button', { name: 'Cancel' }).evaluate(el => {
    el.addEventListener('click', () => document.querySelector('h1').textContent = 'Something else');
  });
  const result = await allow(app, review);
  assert.equal(result.reason, 'unconfirmed');
  assert.equal(result.stoppedAt.kind, 'cancel');
  assert.equal(result.confirmed.length, 4);
  assert.equal(result.candidate, undefined);
});

test('the reviewed step cannot be replaced or extended by client data', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const review = await allow(app, await app('explorepreview', draft));
  const result = await app('exploreallow', { token: review.token, url: start + 'article', input: 'goto' });
  assert.equal(result.reason, 'permission');
  await assert.rejects(allow(app, review));
  assert.deepEqual(net.requests, ['/']);
});

test('expiration ends the original visit without a new request', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const review = await allow(app, await app('explorepreview', draft));
  t.mock.method(Date, 'now', () => review.until);
  const result = await allow(app, review);
  assert.equal(result.reason, 'expired');
  assert.equal(result.uncertain, false);
  await assert.rejects(allow(app, review));
  assert.deepEqual(net.requests, ['/']);
});

test('cancelling an in-flight navigation keeps the first interruption and never retries', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const review = await allow(app, await app('explorepreview', { url: start, brief: 'Open Read article\nOpen More' }));
  const started = Promise.withResolvers();
  net.hold = started.resolve;
  const pending = allow(app, review);
  await started.promise;
  await assert.rejects(allow(app, review));
  assert.equal((await app('explorestop', { token: review.token })).status, 'stopping');
  const result = await pending;
  assert.equal(result.reason, 'cancelled');
  assert.equal(result.uncertain, true);
  assert.equal(result.stoppedAt.name, 'Read article');
  assert.equal(result.unreached[0].name, 'More');
  await assert.rejects(allow(app, review));
  assert.deepEqual(net.requests, ['/', '/article']);
});

test('private receipts distinguish heading wait, observation and confirmation without authorizing a retry', async t => {
  const net = transport(t.mock);
  const root = folder(t);
  const app = workspace(root, { allowDiscovery: true, guestMode: 'restricted' });
  t.after(app.close);
  for (const [html, diagnostic] of [
    ['<p>Private diagnostic canary</p>', { stage: 'heading', timedOut: true }],
    ['<h1>Article</h1><h1>Another</h1>', { stage: 'heading' }],
    ['<h1>Article</h1>' + '<button>More</button>'.repeat(129), { stage: 'observation' }],
    ['<h1>Other</h1>', { stage: 'confirmation' }],
    ['<h1>Article</h1>', undefined],
  ]) {
    net.article = html;
    const count = net.requests.length;
    const first = await allow(app, await app('explorepreview', draft));
    const result = await allow(app, first);
    const dir = join(root, 'exploration-' + result.id);
    const receipt = phase => JSON.parse(readFileSync(join(dir, first.step.path + '-' + phase + '.json')));
    const after = receipt('after');
    assert.equal(after.permission, receipt('sent').permission);
    assert.equal(after.phase, 'sent');
    assert.deepEqual(after.transition, diagnostic);
    assert.doesNotMatch(JSON.stringify(result), /transition|timedOut|diagnostic canary/);
    if (diagnostic) {
      assert.equal(result.reason, 'unconfirmed');
      assert.equal(result.uncertain, true);
      assert.equal(result.approve, undefined);
      assert.deepEqual(result.confirmed, []);
    } else assert.equal(result.status, 'complete');
    await assert.rejects(allow(app, first));
    assert.deepEqual(net.requests.slice(count), ['/', '/article']);
  }
});

test('a failed URL wait preserves the first send and keeps error details private', async t => {
  const { root, app, page, first, requests } = await local(t, 'L1-link');
  t.mock.method(page, 'waitForURL', async () => { throw new Error('private URL wait details'); });
  const result = await allow(app, first);
  assert.equal(result.reason, 'unconfirmed');
  const dir = join(root, 'exploration-' + result.id);
  const record = readFileSync(join(dir, first.step.path + '-after.json'), 'utf8');
  assert.deepEqual(JSON.parse(record).transition, { stage: 'url' });
  assert.doesNotMatch(record + JSON.stringify(result), /private URL wait details/);
  assert.equal(requests.length, 2);
});

test('the same destination with a contradictory heading cannot confirm an action', async t => {
  const net = transport(t.mock);
  net.body = '<h1>Home</h1><a href="/pools">Tide pools</a>';
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const review = await allow(app, await app('explorepreview', { url: start, brief: 'Open Tide pools' }));
  net.body = '<h1>Not Tide pools</h1>';
  const result = await allow(app, review);
  assert.equal(result.reason, 'unconfirmed');
  assert.equal(result.uncertain, true);
  assert.deepEqual(result.confirmed, []);
  assert.equal(result.candidate, undefined);
  assert.deepEqual(net.requests, ['/', '/pools']);
});

test('unknown, missing, indistinguishable and unsafe controls never dispatch', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  for (const [brief, html, reason] of [
    ['Look around', '', 'wording'],
    ['Open Other', '', 'missing'],
    ['Open News', '<a href="/abc">News</a><a href="/xyz">News</a>', 'indistinguishable'],
    ['Open Apply', '<a href="/apply">Apply</a>', 'permission'],
    ['Open Welcome', '<a href="/delete">Welcome</a>', 'permission'],
    ['Open News', '<a href="https://another.org/">News</a>', 'unsupported'],
    ['Open Options', '<button type="button">Options</button>', 'unsupported'],
    ['Open News. Never open News.', '<a href="/news">News</a>', 'permission'],
  ]) {
    net.body = '<h1>Home</h1>' + html;
    const result = await allow(app, await app('explorepreview', { url: start, brief }));
    assert.equal(result.reason, reason, brief);
    assert.equal(result.commands, 1);
    assert.equal(result.candidate, undefined);
  }
  assert(net.requests.every(path => path === '/'));
});

test('an unsupported stopping point or later action cannot become silent completion', async t => {
  const net = transport(t.mock);
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  for (const brief of ['Open Read article. Stop on the payment screen.',
    'Open Read article. Stop when the article opens. Open More.']) {
    const preview = await app('explorepreview', { url: start, brief });
    assert.equal(preview.problem, 'stop');
    assert.equal((await allow(app, preview)).reason, 'stop');
  }
  assert.deepEqual(net.lookups, []);
});

test('repeated lines require an answer and cannot override the loop limit', async t => {
  const net = transport(t.mock);
  net.onRequest = () => {
    net.body = net.requests.at(-1) === '/' ? '<h1>Home</h1><a href="/other">Other</a>'
      : '<h1>Other</h1><a href="/">Home</a>';
  };
  const app = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  const brief = '1. Open Other\n2. Open Home\n3. Open Other\n4. Open Home\n5. Open Other';
  let current = await app('explorepreview', { url: start, brief });
  while (['start', 'review', 'question'].includes(current.status)) {
    current = current.status === 'question' ? await answer(app, current, current.choices[0]) : await allow(app, current);
  }
  assert.equal(current.reason, 'limit');
  assert.equal(current.confirmed.length, 4);
  assert.equal(current.answers.length, 2);
  assert.equal(current.stoppedAt.line, 5);
  assert.deepEqual(net.requests, ['/', '/other', '/', '/other', '/']);
});

// Canonical instructions from a reviewed interpretation. Alter the live
// document after the previous approval, without changing the frozen fixture.
const reveal = 'Use Explore to open Visitor information\nExpand Getting here\nStop when the directions appear';
const fields = 'Use Explore to open Plan a visit\nEnter Pine for Group\nEnter West pier for Meeting point\n';
const reviewForm = fields + 'Choose Next\nStop at the review\nNever submit the form';
const returnHome = fields + 'Choose Cancel\nStop when you return home\nNever submit the form';
const cart = 'Use Explore to open Field kits\nSet quantity for pocket lens to 2\nAdd it to the empty cart\nStop at the updated cart\nNever check out';

async function atStep(host, brief, count) {
  const { app, url } = host;
  let state = await app('explorepreview', { url, brief });
  assert.equal(state.problem, undefined);
  while (state.status === 'start' || (state.status === 'review' && state.confirmed.length < count)) {
    state = await allow(app, state);
  }
  assert.equal(state.confirmed.length, count, JSON.stringify(state));
  return state;
}

for (const [label, brief, count, mutate, dispatched, reason = 'unconfirmed'] of [
  ['already visible section', reveal, 2, () => { directions.hidden = false; }, false],
  ['replaced controlled panel', reveal, 2, () => {
    document.querySelector('[aria-controls=directions]').addEventListener('click', () => {
      const panel = document.getElementById('directions');
      panel.replaceWith(panel.cloneNode(true));
    });
  }, true],
  ['expanded button without content', reveal, 2, () => { directions.querySelector('p').remove(); }, true],
  ['new heading outside controlled content', reveal, 2, () => {
    directions.querySelector('h2').textContent = 'Advertisement';
    document.querySelector('[aria-controls=directions]').addEventListener('click', () => {
      document.body.insertAdjacentHTML('beforeend', '<h2>Directions</h2>');
    });
  }, true],
  ['two matching headings', reveal, 2, () => {
    directions.insertAdjacentHTML('beforeend', '<h2>More directions</h2>');
  }, true, 'ambiguousOutcome'],
  ['reset first field before Next', reviewForm, 4, () => { groupName.value = ''; }, false],
  ['missing second value at review', reviewForm, 4, () => {
    details.querySelector('button:last-child').onclick = () => {
      details.hidden = true; review.hidden = false; review.textContent = 'Review Pine';
    };
  }, true],
  ['renamed form still open at review', reviewForm, 4, () => {
    details.querySelector('button:last-child').onclick = () => {
      details.ariaLabel = 'More details'; review.hidden = false; review.textContent = 'Review Pine at West pier';
    };
  }, true],
  ['already visible review', reviewForm, 4, () => { review.hidden = false; review.textContent = 'Review Pine at West pier'; }, false],
  ['nonempty starting cart', cart, 2, () => { document.getElementById('cart').textContent = 'Pocket lenses in cart 2'; }, false],
  ['wrong count after adding', cart, 3, () => {
    document.querySelector('section button').onclick = () => { document.getElementById('cart').textContent = 'Pocket lenses in cart 12'; };
  }, true],
  ['count for another item', cart, 3, () => {
    document.querySelector('section button').onclick = () => { document.getElementById('cart').textContent = 'Other items in cart 2'; };
  }, true],
]) {
  test('withhold approval on ' + label, async t => {
    const host = await localHost(t, undefined, brief === cart);
    const step = await atStep(host, brief, count);
    assert.equal(step.status, 'review');
    await host.page.evaluate(mutate);
    const result = await allow(host.app, step);
    assert.equal(result.reason, reason, JSON.stringify(result));
    assert.equal(result.confirmed.length, count);
    assert.equal(result.commands, step.commands + Number(dispatched));
    assert.equal(result.approve, undefined);
    assert.deepEqual((await host.app('home')).saved, []);
  });
}

test('a different home heading at the correct address cannot confirm a form cancellation', async t => {
  const host = await localHost(t);
  const step = await atStep(host, returnHome, 4);
  await host.page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { document.querySelector('h1').textContent = 'Another page'; });
  });
  const result = await allow(host.app, step);
  assert.equal(result.reason, 'unconfirmed');
  assert.equal(result.confirmed.length, 4);
  assert.equal(result.commands, 6);
  assert.equal(result.approve, undefined);
});

test('native Next is refused before dispatch even when the author asks for a review', async t => {
  const host = await localHost(t, await station(t, 'native'));
  const interrupted = await atStep(host, reviewForm, 4);
  assert.equal(interrupted.reason, 'unsupported');
  assert.equal(interrupted.commands, 5);
  assert.equal(interrupted.approve, undefined);
});

test('no interpretation or client input can enable a cart or public form', async t => {
  const { app, url, requests } = await localHost(t);
  await assert.rejects(app('explorepreview', { url, brief: cart, simulateCart: true }));
  const disabled = await app('explorepreview', { url, brief: cart });
  assert.equal(disabled.problem, 'unsupported');
  assert.equal((await allow(app, disabled)).commands, 0);
  assert.deepEqual(requests, []);
  const net = transport(t.mock);
  const guest = workspace(folder(t), { allowDiscovery: true, guestMode: 'restricted' });
  for (const brief of [cart, reviewForm, returnHome, reveal]) {
    const preview = await guest('explorepreview', { url: start, brief });
    assert.equal(preview.problem, 'unsupported');
    assert.equal((await allow(guest, preview)).commands, 0);
  }
  assert.deepEqual(net.lookups, []);
});

test('standalone replay rejects an empty controlled panel even when the approved title is visible', async t => {
  let content = '<p>Visible directions</p>';
  const server = await site(t, () => '<h1>Start</h1><button type="button" aria-expanded="false" aria-controls="info" ' +
    'onclick="info.hidden=false;this.ariaExpanded=true">More</button>' +
    '<section id="info" hidden><h2>Directions</h2>' + content + '</section>');
  const { app, url } = await localHost(t, server);
  const review = await complete(app, await app('explorepreview', { url, brief: 'Expand More. Stop when the directions appear.' }));
  const saved = await app('approve', { token: review.approve });
  content = '<p hidden>Hidden</p>';
  const result = await app('run', { token: saved.run });
  assert.equal(result.attempts[0].outcome, 'indeterminate');
  assert.equal(result.attempts[0].confirmed, 0);
});

test('keyboard clarification lists the matching headings and returns to the stopping line before a new visit', async t => {
  const fixture = await site(t, () => '<h1>Start</h1><button type="button" aria-expanded="false" aria-controls="info" ' +
    'onclick="info.hidden=false;this.ariaExpanded=true">More</button>' +
    '<section id="info" hidden><h2>Morning hours</h2><p>Early</p><h2>Evening hours</h2><p>Late</p></section>');
  const host = await localHost(t, fixture);
  const { server, url } = await listen(host.app);
  t.after(() => server.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 500 } });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.goto(url);
  const press = name => page.getByRole('button', { name, exact: true }).press('Enter');
  const steps = page.getByLabel('Steps to follow');
  await page.getByLabel('Starting URL').fill(host.url);
  await steps.fill('Expand More\nStop when the hours appear');
  async function visit() {
    await press('Review new site');
    await press('Allow starting visit');
    await press('Allow this action');
  }
  await visit();
  await expect(page.getByRole('heading', { name: 'Which heading did you mean?' })).toBeVisible();
  for (const name of ['Morning hours', 'Evening hours']) await expect(page.getByText(name, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and save plan' })).toHaveCount(0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await press('Edit brief');
  await expect(steps).toBeFocused();
  assert.equal(await steps.evaluate(input => input.selectionStart), 'Expand More\n'.length);
  await steps.fill('Expand More\nStop when the Evening hours appear');
  assert.deepEqual(host.requests, ['/']);
  await visit();
  await expect(page.locator('#title')).toHaveText('Review your new plan');
  await expect(page.locator('.route')).toContainText('visible content under “Evening hours”');
  assert.deepEqual(host.requests, ['/', '/']);
});
