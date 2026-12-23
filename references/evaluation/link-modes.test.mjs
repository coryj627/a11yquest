import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { simulateDocuments, start, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../playwright/zip.mjs';
import { workspace } from '../../web/workspace.mjs';
import { openGuest } from '../../web/discovery.mjs';
import { requirements, resolve, proposal } from '../../web/intent.mjs';
import { byRole, observe } from '../../web/observations.mjs';
import { interactiveTarget } from '../../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { observedContainers, prepareAction } from '../../skills/a11yquest-playwright/scripts/discovered.mjs';

const links = ['Go to Exhibits using the header navigation', 'Activate Calendar under Widgets in the side navigation'];
const stop = ['Stop when the main heading matches the link name', 'Never submit'];
const scoped = [...links, ...stop].join('\n');
const ordinary = ['Follow Exhibits', 'Follow Calendar', ...stop].join('\n');
const extended = [...links, 'Pick Compact under the Layout heading', 'Stop when Compact is selected', 'Never submit'].join('\n');

const home = `<!doctype html><header><nav aria-label="Primary"><a href="/article">Exhibits</a></nav></header>
  <script>
    if (localStorage.length || sessionStorage.length || document.cookie) throw Error('prior guest');
    localStorage.visited = sessionStorage.visited = 'yes';
    document.body.dataset.scripts = 'on';
  </script>`;
const link = '<a id="entry" href="/calendar">Calendar</a>';
const article = `<!doctype html><h1>Exhibits</h1><aside><nav aria-label="Guide">
  <div role="group" aria-label="Widgets">${link}</div></nav></aside>`;
const calendar = '<h1>Calendar</h1>';
const layout = `<section aria-labelledby="layout"><h2 id="layout">Layout</h2>
  <div role="tablist" aria-label="View">
  <button type="button" role="tab" aria-selected="true" id="wide" aria-controls="full">Wide</button>
  <button type="button" role="tab" aria-selected="false" id="small" aria-controls="shorter">Compact</button></div>
  <div role="tabpanel" aria-labelledby="wide" id="full">Everything</div><div role="tabpanel" aria-labelledby="small" id="shorter" hidden>Summary</div></section>
  <script>small.onclick=()=>{wide.ariaSelected='false'; small.ariaSelected='true'; full.hidden=true; shorter.hidden=false}</script>`;
const pages = (body = calendar) => ({ '/calendar': { body }, '/other': { body } });

const changed = code => article + '<script>' + code + '</script>';
const diverted = changed('entry.href="/other"');
const lostName = changed('entry.setAttribute("aria-hidden", "true")');
const enter = changed('entry.onkeydown=e=>{if(e.key==="Enter") e.preventDefault()}');
const skipped = changed('entry.tabIndex=-1');
const outside = article.replaceAll('aside', 'footer');
const decoy = '<footer><a href="/other">Calendar</a></footer>';

// A fixed two-link keyboard probe, independent of authoring. Both fresh
// guests receive identical documents and the same expected route. The
// restricted browser has no page scripts, even on the destination pages.
async function keyboard(net, interactive) {
  const signal = AbortSignal.timeout(30000);
  const counts = { blockedRequests: 0 };
  const { page, guard, close } = await openGuest(start, counts, signal, interactive);
  try {
    assert.equal(await page.locator('body').getAttribute('data-scripts'), interactive ? 'on' : null);
    const route = requirements(scoped, start);
    const session = await page.context().newCDPSession(page);
    assert.deepEqual(route.actions.map(a => a.name), ['Exhibits', 'Calendar']);
    for (const [index, intent] of route.actions.entries()) {
      const expected = start + ['article', 'calendar'][index];
      const before = await observe(page, { visit: 'keyboard', signal });
      guard.confirm();
      assert.equal(before.status, 'observed');
      // Check native Chromium exposure independently of Playwright's role
      // matching. Reader speech remains unmeasured.
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      const names = nodes.filter(n => !n.ignored && n.role.value === 'link').map(n => n.name.value);
      const rendered = before.browserState.value.controls.filter(c => c.role === 'link').map(c => c.name);
      // Tree traversal order can differ. Tab reachability is tested below.
      assert.deepEqual(names.toSorted(), rendered.toSorted());
      if (index === 1 && net.article === lostName + decoy) {
        assert.ok(await page.locator('#entry').isVisible());
        assert.equal(names.length, interactive ? 1 : 2);
      }
      const decision = resolve(intent, before, route, 'Public');
      if (decision.reason) return decision.reason;
      assert.equal(decision.options.length, 1);
      const step = proposal(intent, decision, 0);
      if (step.presentation !== 'text') return 'presentation';
      if (step.url !== expected) return 'destination';
      // Recheck the full rendered path in both modes. This extra test
      // assertion checks more than the restricted ZIP records.
      step.navigation = intent.navigation;
      step.scopePath = decision.options[0].within;
      const target = await interactiveTarget(page, step, byRole, observedContainers);
      if (await target.innerText() !== intent.name) return 'text';
      // In these fixtures the only other focusable link comes after this
      // one. Never move focus programmatically or activate the footer copy.
      await page.keyboard.press('Tab');
      if (!await target.evaluate(el => el === document.activeElement)) return 'tab';
      const action = await prepareAction(page, target, step);
      try {
        guard.confirm();
        guard.arm(expected);
        await page.keyboard.press('Enter');
        try {
          await page.waitForURL(url => url.href === expected, { timeout: 3000 });
        } catch (error) {
          if (error.name !== 'TimeoutError' || page.url() !== before.browserState.value.url) throw error;
          return 'no navigation';
        }
      } finally { await action.dispose(); }
      guard.confirm();
      const heading = page.getByRole('heading', { level: 1 });
      if (await heading.count() !== 1 || !await heading.and(byRole(page, { role: 'heading', name: intent.name })).isVisible()) {
        return 'heading';
      }
    }
    return 'arrived';
  } finally {
    await close();
    assert.equal(counts.blockedRequests, 0);
    assert.equal(counts.requests, net.requests.length);
  }
}

const added = article.replace(link, '') +
  `<script>document.querySelector('[role=group]').insertAdjacentHTML('beforeend', '${link}')</script>`;
const hidden = article.replace('<a ', '<a hidden ');
const image = article.replace('>Calendar</a>', '><svg role="img" aria-label="Calendar"></svg></a>');

// Only the second page or its destination varies. A duplicate link in a
// footer cannot stand in for a missing, renamed or unreachable target.
for (const [label, second, interactive, restricted, last = calendar] of [
  ['ordinary', article, 'arrived', 'arrived'],
  ['added', added, 'arrived', 'missing'],
  ['revealed', hidden + '<script>entry.hidden=false</script>', 'arrived', 'missing'],
  ['hidden', changed('entry.hidden=true'), 'missing', 'arrived'],
  ['visible but hidden from assistive technology', lostName, 'missing', 'arrived'],
  ['renamed for assistive technology', changed('entry.ariaLabel="Other"'), 'missing', 'arrived'],
  ['different written title', changed('entry.ariaLabel="Calendar"; entry.textContent="Other"'), 'text', 'arrived'],
  ['removed from Tab order', skipped, 'tab', 'arrived'],
  ['prevented Enter', enter, 'no navigation', 'arrived'],
  ['prevented activation', changed('entry.onclick=e=>e.preventDefault()'), 'no navigation', 'arrived'],
  ['different address', diverted, 'destination', 'arrived'],
  ['repaired address', article.replace('/calendar', '/other') + '<script>entry.href="/calendar"</script>', 'arrived', 'destination'],
  ['unnamed section', changed('entry.parentElement.removeAttribute("aria-label")'), 'missing', 'arrived'],
  ['outside side navigation', outside, 'missing', 'missing'],
  ['image alone', image, 'presentation', 'presentation'],
  ['different arrival', article, 'heading', 'arrived', calendar + '<script>document.querySelector("h1").textContent="Other"</script>'],
]) {
  test('scoped keyboard navigation with and without scripts — ' + label, { timeout: 60000 }, async t => {
    const net = transport(t.mock);
    Object.assign(net, { body: home, article: second + decoy, scripts: pages(last) });
    for (const scripts of [true, false]) {
      const result = await keyboard(net, scripts);
      assert.equal(result, scripts ? interactive : restricted);
      const arrived = ['arrived', 'heading'].includes(result);
      assert.deepEqual(net.requests.splice(0), arrived ? ['/', '/article', '/calendar'] : ['/', '/article']);
    }
  });
}

// Exercise the actual host separately. A brief without navigation
// constraints is a different control, never a rewrite of the scoped task.
async function author(t, guestMode, brief, listing = article) {
  const net = transport(t.mock);
  const last = brief === extended ? calendar + layout : calendar;
  Object.assign(net, { body: home, article: listing, scripts: pages(last) });
  const root = temporary(t);
  const app = workspace(root, { allowDiscovery: true, guestMode });
  t.after(app.close);
  const initial = await app('explorepreview', { url: start, brief });
  assert.deepEqual(initial.tasks, brief.split('\n'));
  assert.deepEqual(net.lookups, []);
  const allow = ({ token }) => app('exploreallow', { token });
  let result = await allow(initial);
  if (guestMode === 'restricted' && brief === ordinary) {
    for (const expected of ['article', 'calendar']) {
      assert.equal(result.status, 'review');
      assert.equal(result.step.url, start + expected);
      result = await allow(result);
    }
  }
  await assert.rejects(allow(initial));
  assert.deepEqual(result.tasks, brief.split('\n'));
  assert.deepEqual(result.forbid, ['Submit']);
  assert.deepEqual((await app('home')).saved, []);
  if (guestMode === 'restricted' && brief !== ordinary) {
    assert.equal(result.status, 'interrupted');
    assert.equal(result.reason, brief === extended ? 'stop' : 'wording');
    assert.deepEqual(net.requests, brief === extended ? [] : ['/']);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.approve, undefined);
    return;
  }
  assert.equal(result.status, 'complete', result.reason);
  const path = listing === diverted && guestMode === 'interactive' ? 'other' : 'calendar';
  assert.deepEqual(net.requests, ['/', '/article', '/' + path]);
  const [first, second, choice] = result.confirmed;
  assert.deepEqual([first, second].map(s => [s.control.name, s.presentation, s.url]),
    [['Exhibits', 'text', start + 'article'], ['Calendar', 'text', start + path]]);
  assert.deepEqual(second.within, { role: 'group', name: 'Widgets' });
  if (guestMode === 'interactive') {
    assert.deepEqual(first.scopePath.map(s => s.role), ['banner', 'navigation']);
    assert.deepEqual(second.scopePath.map(s => s.role), ['complementary', 'navigation', 'group']);
    if (brief !== ordinary) assert.deepEqual(second.navigation, { area: 'side', section: 'Widgets' });
  } else assert.equal(second.scopePath, undefined);
  if (brief === extended) assert.equal(choice.check, 'selected');
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.steps.length, brief === extended ? 3 : 2);
  // Reopen under the opposite setting. Only the original receipts can
  // establish the mode, activation method and destination for this packet.
  const other = guestMode === 'interactive' ? 'restricted' : 'interactive';
  const offline = workspace(root, { guestMode: other });
  t.after(offline.close);
  const packet = offline.handoff(saved.key);
  assert.equal(packet.format, 2);
  assert.equal(packet.guestMode, guestMode);
  assert.equal(packet.readerPosition, 'unmeasured');
  assert.equal(packet.readerOutput, 'unmeasured');
  assert.deepEqual(offline.handoff(saved.key, JSON.parse(JSON.stringify(packet))), packet);
  assert.equal((await offline('open', saved)).guestMode, guestMode);
  assert.equal(packet.steps[1].transition.url, start + path);
  assert.deepEqual(packet.steps[1].scopePath, second.scopePath);
  for (const step of packet.steps) {
    assert.equal(step.observed.verifiedInput, 'click');
    assert.equal(step.observed.keyboardReachability, 'unmeasured');
    assert.equal(step.observed.keyboardActivation, 'unmeasured');
  }
  for (const change of [
    p => delete p.guestMode, p => p.guestMode = other, p => p.format = 1,
    p => delete p.steps[0].observed.verifiedInput, p => p.steps[0].observed.verifiedInput = 'press',
    p => p.steps[0].input = 'focus', p => p.steps[1].transition.url = start + 'different',
    p => p.steps[1].observed.keyboardReachability = 'verified', p => delete p.steps[1].observed.keyboardActivation,
    p => p.steps[1].observed.keyboardActivation = 'Enter', p => p.readerPosition = 'observed',
    p => p.steps[1].observed.keys = ['Tab', 'Enter'],
  ]) {
    const wrong = structuredClone(packet);
    change(wrong);
    assert.throws(() => offline.handoff(saved.key, wrong), /mismatch/);
  }
  assert.deepEqual(net.requests, ['/', '/article', '/' + path]);
  let approved;
  return async (secondPage = listing, destination = last, interruption) => {
    const preview = await offline('export', saved);
    assert.equal(preview.guestMode, guestMode);
    const { cwd, contents } = await extract(t, offline, preview);
    assert.doesNotMatch(contents.toString(), /verifiedInput|keyboardReachability|keyboardActivation/);
    approved ??= contents;
    assert.ok(contents.equals(approved));
    simulateDocuments(cwd, home, secondPage, false, {}, pages(destination));
    let log;
    if (interruption) {
      await assert.rejects(replayExtraction(cwd), { code: 1, stdout: /^indeterminate / });
      const runs = join(cwd, 'runs');
      const files = readdirSync(runs).filter(name => name.endsWith('.json'));
      assert.equal(files.length, 1);
      log = JSON.parse(readFileSync(join(runs, files[0])));
    } else log = await replayExtraction(cwd);
    assert.equal(log.unassisted.outcome, interruption ? 'indeterminate' : 'completed');
    assert.equal(log.unassisted.confirmed.length, interruption?.confirmed ?? saved.steps.length);
    assert.equal(log.requests, interruption?.requests ?? 3);
    assert.equal(log.modelCalls, 0);
  };
}

const beforeLink = { confirmed: 1, requests: 2 };
for (const mode of ['interactive', 'restricted']) {
  test(mode + ' ordinary two-link approval and independent ZIP retain their own execution mode', async t => {
    const replay = await author(t, mode, ordinary);
    await replay();
    await replay(article.replace('/calendar', '/other'), calendar, beforeLink);
    await replay(article, '<h1>Other</h1>', { confirmed: 1, requests: 3 });
    // The restricted approval captured only the named group.
    // Only the interactive guest can observe a script changing the URL.
    const stopAtSecond = mode === 'interactive' ? beforeLink : undefined;
    await replay(diverted, calendar, stopAtSecond);
    await replay(outside, calendar, stopAtSecond);
  });

  test(mode + ' can reach the same heading at a different address and pins its own route', async t => {
    const replay = await author(t, mode, ordinary, diverted);
    await replay();
    // Both destinations have the same heading. Change only the address.
    const other = mode === 'interactive' ? '/calendar' : '/other';
    await replay(article.replace('/calendar', other), calendar, beforeLink);
  });

  test(mode + ' keeps the full navigation request through review or interruption', async t => {
    const replay = await author(t, mode, scoped);
    if (mode === 'restricted') return;
    await replay();
    await replay(outside, calendar, beforeLink);
    await replay(article.replace('Widgets', 'Other'), calendar, beforeLink);
    // A successful click says nothing about reaching the link by Tab.
    await replay(skipped);
    await replay(enter);
  });

  test(mode + ' keeps the later tab selection and never saves a two-link prefix', async t => {
    const replay = await author(t, mode, extended);
    if (mode === 'restricted') return;
    await replay();
    await replay(article, calendar + layout.split('<script>')[0], { confirmed: 2, requests: 3 });
  });
}
