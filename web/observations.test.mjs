import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { station } from '../references/evaluation/guest-v1/fixture.mjs';
import { observe, recheck } from './observations.mjs';
import { requirements, resolve } from './intent.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser.close());

async function setup(t) {
  const fixture = await station(t);
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(fixture.url);
  return { ...fixture, page };
}

const article = { role: 'link', name: 'Tide pools' };
const read = (page, target, options) => observe(page, { visit: 'visit-1', target, ...options });
const state = record => record.browserState.value;

test('navigation changes the page and a required heading is independent evidence of the outcome', async t => {
  const { url, page, requests } = await setup(t);
  const before = await read(page, article);
  assert.equal(before.status, 'matched');
  assert.equal(before.source, 'Playwright');
  assert.ok(Date.parse(before.at));
  assert.equal(before.visit, 'visit-1');
  assert.equal(state(before).origin, new URL(url).origin);
  assert.deepEqual(state(before).scope, { role: 'page' });
  assert.equal(state(before).controls[0].destination, url + 'pools');
  assert.equal(state(before).controls[0].method, 'click');
  assert.equal(before.readerPosition.state, 'notApplicable');
  assert.equal(before.readerOutput.state, 'notApplicable');
  await page.getByRole('link', { name: article.name }).click();
  const after = await read(page, undefined, { heading: article.name });
  assert.equal(after.status, 'matched');
  assert.equal(state(after).url, url + 'pools');
  assert.deepEqual(state(after).controls, []);
  assert.equal((await recheck(page, before)).reuse.valid, false);
  await page.getByRole('heading').evaluate(el => { el.textContent = 'Different article'; });
  const changed = await recheck(page, after);
  assert.equal(changed.status, 'missing');
  assert.equal(changed.reuse.valid, false);
  assert.ok(changed.reuse.reasons.includes('headings'));
  assert.deepEqual(requests, ['/', '/pools']);
});

test('keep cover and text candidates even when their destination is identical', async t => {
  const { page, url } = await setup(t);
  await page.getByRole('searchbox').fill('crabs');
  await page.getByRole('button', { name: 'Search' }).click();
  const target = { role: 'link', destination: url + 'guides/crabs' };
  const ambiguous = await read(page, target);
  assert.equal(ambiguous.status, 'ambiguous');
  const [cover, title] = state(ambiguous).controls;
  assert.notEqual(cover.ref, title.ref);
  assert.equal(cover.destination, title.destination);
  assert.equal(cover.name, 'Picture of Shore crabs');
  assert.equal(title.name, 'Shore crabs');
  assert.equal(cover.presentation, 'image');
  assert.equal(title.presentation, 'text');
  assert.equal((await recheck(page, ambiguous)).reuse.valid, false);
  const exact = await read(page, { ...target, presentation: 'text' });
  assert.equal(exact.status, 'matched');
  assert.equal(state(exact).controls[0].name, title.name);
  await page.getByRole('link', { name: title.name, exact: true }).evaluate(el => {
    el.insertAdjacentHTML('afterbegin', '<svg aria-hidden="true" width="16" height="16"></svg>');
  });
  assert.equal((await recheck(page, exact)).reuse.valid, false);
});

test('dialog limits scope, tracks DOM focus and verifies selection before closure', async t => {
  const { page, url } = await setup(t);
  await page.goto(url + 'walks');
  await page.getByRole('button', { name: 'Walk options' }).click();
  const pace = await read(page, { role: 'combobox', name: 'Pace' });
  assert.equal(pace.status, 'matched');
  assert.deepEqual(state(pace).scope, { role: 'dialog', name: 'Walk options' });
  assert.equal(state(pace).controls[0].value, 'Steady');
  assert.equal(pace.domFocus.value.ref, state(pace).controls[0].ref);
  assert.equal((await read(page, { role: 'button', name: 'Walk options' })).status, 'missing');
  await page.getByRole('combobox').selectOption({ label: 'Gentle' });
  const selected = await recheck(page, pace);
  assert.equal(state(selected).controls[0].value, 'Gentle');
  assert.equal(selected.reuse.valid, false);
  assert.ok(selected.reuse.reasons.includes('value'));
  await page.getByRole('button', { name: 'Cancel' }).click();
  const closed = await recheck(page, selected);
  assert.equal(state(closed).scope.role, 'page');
  assert.equal(closed.status, 'missing');
  assert.ok(closed.reuse.reasons.includes('scope'));
});

test('recheck ignores unrelated churn, preserves the first record and stops reuse on drift', async t => {
  const { page, changeVariant } = await setup(t);
  const first = await read(page, article);
  const copy = structuredClone(first);
  const identical = await recheck(page, JSON.parse(JSON.stringify(first)), { visit: 'visit-2' });
  assert.equal(identical.visit, 'visit-2');
  assert.equal(identical.reuse.valid, true);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', '<p>12:02</p><h2>News</h2><button>Feedback</button>');
  });
  const current = await recheck(page, first);
  assert.equal(current.reuse.valid, true);
  assert.equal(current.reuse.previous, first.id);
  assert.notEqual(current.id, first.id);
  assert.notEqual(state(current).controls[0].ref, state(first).controls[0].ref);
  assert.equal(current.reads, 2);
  assert.ok(current.elapsedMs >= 0);
  const link = page.getByRole('link', { name: article.name });
  await link.evaluate(el => { el.href = '/dunes'; });
  const moved = await recheck(page, first);
  assert.equal(moved.reuse.valid, false);
  assert.deepEqual(moved.reuse.reasons, ['destination']);
  await link.evaluate(el => { el.outerHTML = '<nav aria-label="Archive"><a href="/pools">Tide pools</a></nav>'; });
  const scoped = await recheck(page, first);
  assert.equal(scoped.reuse.valid, false);
  assert.ok(scoped.reuse.reasons.includes('within'));
  changeVariant('renamed');
  await page.reload();
  const renamed = await recheck(page, first);
  assert.equal(renamed.status, 'missing');
  assert.equal(renamed.reuse.valid, false);
  assert.deepEqual(first, copy);
  for (const [caseName, check] of Object.entries({ identical, churn: current, moved, scoped, renamed })) {
    t.diagnostic(caseName + ' ' + check.elapsedMs + ' ms, ' + check.reads + ' reads, ' +
      (check.reuse.reasons.join(', ') || 'unchanged'));
  }
});

test('link observation isolates unrelated churn but still checks the whole candidate set twice', async t => {
  const { page } = await setup(t);
  const html = '<h1>Library</h1><button>More</button><a href="/pools">Tide pools</a>';
  const snapshot = page.ariaSnapshotJSON.bind(page);
  let change, reads;
  t.mock.method(page, 'ariaSnapshotJSON', async options => {
    if (++reads === 2) await change('between');
    const tree = await snapshot(options);
    if (reads === 1) await change('during');
    return tree;
  });
  async function sample(linkName, mutation, when = 'during') {
    await page.setContent(html);
    reads = 0;
    change = async phase => { if (phase === when) await page.evaluate(mutation); };
    return read(page, undefined, { linkName });
  }
  const unrelated = () => document.querySelector('button').remove();
  const inventory = await sample(undefined, unrelated);
  assert.equal(inventory.status, 'unstable');
  const focused = await sample(article.name, unrelated);
  assert.equal(focused.status, 'observed');
  assert.deepEqual(focused.reasons, ['inspect', 'confirm']);
  assert.deepEqual(state(focused).controls.map(c => c.name), [article.name]);
  const removed = await sample(article.name, () => document.querySelector('a').remove());
  assert.equal(removed.status, 'unstable');
  assert.equal(removed.reads, 1);
  for (const mutation of [
    () => document.querySelector('a').href = '/other',
    () => document.querySelector('a').setAttribute('aria-disabled', 'true'),
    () => document.querySelector('a').outerHTML = '<nav aria-label="New"><a href="/pools">Tide pools</a></nav>',
    () => document.body.insertAdjacentHTML('beforeend', '<a href="/more">TIDE POOLS</a>'),
    () => document.body.insertAdjacentHTML('beforeend', '<a href="/cover"><img alt="Cover of Tide pools"></a>'),
    () => document.querySelector('h1').textContent = 'Changed',
    () => document.body.insertAdjacentHTML('beforeend', '<dialog open aria-label="New"></dialog>'),
    () => history.replaceState(null, '', '/other'),
  ]) {
    const result = await sample(article.name, mutation, 'between');
    assert.equal(result.status, 'unstable', String(mutation));
  }
  await assert.rejects(read(page, article, { linkName: article.name }));
  await assert.rejects(read(page, undefined, { heading: 'Library', linkName: article.name }));
});

test('focused and full reads produce the same public choices across scopes and presentations', async t => {
  const { page } = await setup(t);
  const items = Array.from({ length: 40 }, (_, i) => '<a href="/other-' + i + '">Other ' + i + '</a>');
  await page.setContent('<h1>Library</h1>' + items.join('') +
    '<nav aria-label="Primary"><a href="/pools">Tide pools</a></nav>' +
    '<a href="/second">Tide pools</a><a href="/cover"><img alt="Cover of Tide pools"></a>');
  const full = await read(page);
  const focused = await read(page, undefined, { linkName: article.name });
  assert.equal(state(full).controls.length, 43);
  assert.equal(state(focused).controls.length, 3);
  for (const [suffix, count] of [['', 3], [' using its text title', 2], [' using its cover', 1]]) {
    const route = requirements('Follow Tide pools' + suffix);
    const decide = record => resolve(route.actions[0], record, route, 'Public');
    const decision = decide(focused);
    assert.deepEqual(decision, decide(full));
    assert.equal(decision.options.length, count);
  }
  const other = requirements('Follow Other 1');
  assert.equal(resolve(other.actions[0], focused, other, 'Public').reason, 'evidence');
  t.diagnostic('43 links, two reads each. Full ' + full.elapsedMs + ' ms, focused ' + focused.elapsedMs + ' ms');
});

test('same-name duplicates are unresolved until a unique named container is supplied', async t => {
  const { page } = await setup(t);
  const one = '<a href="/pools">Tide pools</a>';
  await page.setContent('<nav aria-label="Primary">' + one + '</nav>' + one);
  const both = await read(page, article);
  assert.equal(both.status, 'ambiguous');
  assert.equal(state(both).controls.length, 2);
  const primary = await read(page, { ...article, within: { role: 'navigation', name: 'Primary' } });
  assert.equal(primary.status, 'matched');
  await page.getByRole('navigation').evaluate((el, html) => el.insertAdjacentHTML('beforeend', html), one);
  const duplicates = await recheck(page, primary);
  assert.equal(duplicates.status, 'ambiguous');
  assert.equal(state(duplicates).controls.length, 2);
  assert.equal(duplicates.reuse.valid, false);
});

test('safe field changes, disabled controls, method changes and unsupported values stop reuse', async t => {
  const { page, url, changeVariant } = await setup(t);
  const target = { role: 'searchbox', name: 'Find guides' };
  const search = await read(page, target);
  const input = page.getByRole('searchbox');
  await input.fill('crabs');
  const typed = await recheck(page, search, { samples: ['crabs'] });
  assert.equal(state(typed).controls[0].value, 'crabs');
  assert.equal(typed.reuse.valid, false);
  await input.evaluate(el => { el.disabled = true; });
  const disabled = await recheck(page, typed, { samples: ['crabs'] });
  assert.equal(disabled.status, 'unsupported');
  assert.ok(disabled.reuse.reasons.includes('disabled'));
  await page.goto(url + 'visit');
  const next = await read(page, { role: 'button', name: 'Next' });
  assert.equal(next.status, 'matched');
  changeVariant('native');
  await page.reload();
  const submit = await recheck(page, next);
  assert.equal(submit.status, 'unsupported');
  assert.equal(submit.reuse.valid, false);
  assert.ok(submit.reuse.reasons.includes('method'));
});

test('a delayed heading needs two consistent reads, and a changing destination stays unresolved', async t => {
  const { page } = await setup(t);
  const snapshot = page.ariaSnapshotJSON.bind(page);
  let reads = 0;
  t.mock.method(page, 'ariaSnapshotJSON', async options => {
    const tree = await snapshot(options);
    if (++reads === 1) {
      await page.evaluate(() => {
        setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<h2>Ready</h2>'), 60);
      });
    }
    return tree;
  });
  const delayed = await read(page, undefined, { heading: 'Ready', waitMs: 2000 });
  assert.equal(delayed.status, 'matched');
  assert.deepEqual(delayed.reasons, ['inspect', 'missing', 'confirm']);
  assert.equal(delayed.reads, reads);
  assert.equal(reads, 3);
  t.diagnostic('Delayed heading ' + delayed.elapsedMs + ' ms, ' + reads + ' snapshots');

  const previous = await read(page, article);
  let confirmations = 0;
  t.mock.method(page, 'ariaSnapshotJSON', async options => {
    // Change the real page exactly between the two reads.
    if (++confirmations === 2) await page.getByRole('link', { name: article.name }).evaluate(el => { el.href = '/dunes'; });
    return snapshot(options);
  });
  const unstable = await recheck(page, previous);
  assert.equal(unstable.status, 'unstable');
  assert.deepEqual(unstable.instability, { read: 2, causes: ['controls'] });
  assert.equal(unstable.reuse.valid, false);
  assert.ok(unstable.reuse.reasons.includes('unstable'));
});

test('private instability codes distinguish the failing check and read without saving new page text', async t => {
  const { page } = await setup(t);
  const snapshot = page.ariaSnapshotJSON.bind(page);
  const html = '<h1>Library</h1><a href="/pools">Tide pools</a><button>More</button>';
  let change;
  t.mock.method(page, 'ariaSnapshotJSON', async options => {
    const tree = await snapshot(options);
    await change();
    return tree;
  });
  for (const [cause, mutation, at] of [
    ['controlCount', () => document.querySelector('button').remove(), 1],
    ['url', () => history.replaceState(null, '', '/new-path'), 1],
    ['dialogCount', () => document.body.insertAdjacentHTML('beforeend', '<dialog open>Private</dialog>'), 1],
    ['controlCount', () => document.querySelector('a').remove(), 2],
  ]) {
    await page.setContent(html);
    let reads = 0;
    change = async () => { if (++reads === at) await page.evaluate(mutation); };
    const result = await read(page);
    assert.equal(result.status, 'unstable', cause);
    assert.deepEqual(result.instability, { read: at, causes: [cause] });
    assert.equal(result.reads, at);
    assert.deepEqual(result.reasons, at === 1 ? ['inspect'] : ['inspect', 'confirm']);
  }
  change = () => {};
  await page.setContent(html);
  const stable = await read(page);
  assert.equal(stable.status, 'observed');
  assert.equal(Object.hasOwn(stable, 'instability'), false);
});

test('an exact target read can miss alternatives to a public link decision', async t => {
  const { page } = await setup(t);
  await page.setContent('<a href="/pools">Tide pools</a>' +
    '<a href="/cover"><img alt="Cover of Tide pools"></a><a href="/more">TIDE POOLS</a>');
  const exact = await read(page, article);
  assert.equal(exact.status, 'matched');
  assert.equal(state(exact).controls.length, 1);
  const route = requirements('Follow Tide pools');
  const inventory = await read(page);
  const decision = resolve(route.actions[0], inventory, route, 'Public');
  assert.equal(decision.options.length, 3);
});

test('reject unsafe fields and unsupported destinations without retaining their contents', async t => {
  const { page } = await setup(t);
  await page.setContent(`<h1>Order</h1><button hidden>Hidden</button>
    <input aria-label="Name" value="unknown-value">
    <select aria-label="Account"><option value="internal-ID">Guest</option></select>
    <a href="https://elsewhere.invalid/">External</a>
    <a href="/article?token=unsafe" role="button">Altered</a>
    <div role="switch" aria-checked="true" tabindex="0">Filter</div>`);
  const record = await read(page);
  assert.doesNotMatch(JSON.stringify(record), /unknown-value|internal-ID|elsewhere|unsafe|Hidden/);
  assert.equal(state(record).controls.length, 5);
  for (const { role, name } of state(record).controls) {
    assert.equal((await read(page, { role, name })).status, 'unsupported');
  }
  await assert.rejects(read(page, { ...article, selector: 'a' }));
  await assert.rejects(read(page, article, { samples: ['private@example.org'] }));
  await assert.rejects(read(page, article, { signal: AbortSignal.abort() }), { name: 'AbortError' });
});

test('a changed prerequisite invalidates dependent decisions even when their own evidence matches', async t => {
  const { page } = await setup(t);
  const explore = await read(page, { role: 'button', name: 'Explore' });
  const second = await read(page, article);
  await page.getByRole('button', { name: 'Explore' }).click();
  const changed = await recheck(page, explore);
  assert.equal(changed.reuse.valid, false);
  assert.deepEqual(changed.reuse.reasons, ['expanded']);
  const dependent = await recheck(page, second, { prerequisite: changed });
  assert.equal(dependent.reuse.valid, false);
  assert.deepEqual(dependent.reuse.reasons, ['prerequisite']);
  assert.equal((await recheck(page, dependent)).reuse.valid, false);
  assert.equal((await recheck(page, second)).reuse.valid, true);
});

test('do not pick a dialog or truncate a large set to an apparently unique match', async t => {
  const { page } = await setup(t);
  await page.setContent('<dialog aria-label="One" open>One</dialog><dialog aria-label="Two" open>Two</dialog>');
  assert.equal((await read(page)).status, 'unsupported');
  await page.setContent('<section aria-label="visitor@example.org"><h2>Result</h2></section>');
  const withheld = await read(page, undefined, { heading: 'Result' });
  assert.equal(withheld.status, 'unsupported');
  assert.doesNotMatch(JSON.stringify(withheld), /visitor@/);
  await page.setContent('<button>More</button>'.repeat(129) + '<a href="/pools">Tide pools</a>');
  assert.equal((await read(page)).status, 'unsupported');
  assert.equal((await read(page, undefined, { linkName: article.name })).status, 'unsupported');
  assert.equal((await read(page, article)).status, 'matched');
});
