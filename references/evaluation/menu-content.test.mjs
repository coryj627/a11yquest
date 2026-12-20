import assert from 'node:assert/strict';
import test from 'node:test';
import { openGuest } from '../../web/discovery.mjs';
import { start, transport } from '../playwright/document-transport.mjs';
import { menuContent } from './menu-content.mjs';

const opener = { scopePath: [{ role: 'navigation', name: 'Main' }],
  control: { role: 'link', name: 'Field notes' }, input: 'focus' };
const menu = { section: 'Coast', link: 'Sea birds' };
const section = '<section aria-label="Coast"><a href="/article">Sea birds</a></section>';
const home = (inside, after = '') => `<nav aria-label="Main"><ul><li><a href="/buy-guides">Field notes</a>
  ${inside}</li></ul></nav>${after}`;

async function inspect(net, body) {
  net.body = body;
  const counts = { requests: 0, blockedRequests: 0 };
  const guest = await openGuest(start, counts, AbortSignal.timeout(15000), true, undefined, undefined, 3);
  try {
    const { page } = guest;
    const before = { ...counts };
    const report = await menuContent(guest, opener, menu);
    assert.deepEqual(counts, before);
    assert.equal(page.context().browser().contexts().length, 1);
    assert.equal(page.url(), start);
    assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
    assert.doesNotMatch(JSON.stringify(report), /Coast|Sea birds|buy-guides|Field notes|https?:|sensitive/i);
    return report;
  } finally {
    await guest.close();
  }
}

test('static text and an accessible link in a named section survive unchanged', async t => {
  const net = transport(t.mock);
  const { opening, rendered, roles } = await inspect(net, home(section));
  assert.deepEqual(opening, rendered);
  assert.equal(opening.navigation.opener, true);
  assert.equal(opening.navigation.link, true);
  assert.equal(opening.navigation.section, true);
  assert.deepEqual(roles.panels, { exposed: 1, visible: 1, includingHidden: 1 });
  assert.deepEqual(roles.links, { exposed: 1, visible: 1, includingHidden: 1 });
  assert.equal(roles.nested, 1);
  assert.deepEqual(net.requests, ['/']);
});

test('hidden controls, accessible names and a separate disclosure stay distinguishable', async t => {
  const net = transport(t.mock);
  const report = await inspect(net, home(`<button aria-controls="panel" aria-expanded="false">Show</button>
    <div hidden id="panel"><span id="label">Coast</span><div role="group" aria-labelledby="label">
    <a href="/article" aria-label="Sea birds">Details</a></div></div>`));
  assert.equal(report.opening.navigation.buttons, 1);
  assert.equal(report.rendered.navigation.disclosures, 1);
  assert.deepEqual(report.roles.panels, { exposed: 0, visible: 0, includingHidden: 1 });
  assert.deepEqual(report.roles.links, { exposed: 0, visible: 0, includingHidden: 1 });
  assert.equal(report.roles.openerDisclosure, false);
  assert.equal(report.roles.itemButtons, 1);
  assert.deepEqual(net.requests, ['/']);
});

test('a matching heading and named button cannot stand in for a region and a link', async t => {
  const net = transport(t.mock);
  const { roles } = await inspect(net, home(
    '<h3>Coast</h3><button aria-labelledby="other">Details</button><span id="other">Sea birds</span>',
    '<footer>' + section + '</footer>'));
  assert.equal(roles.headings.exposed, 1);
  assert.equal(roles.buttons.exposed, 1);
  assert.equal(roles.panels.includingHidden, 0);
  assert.equal(roles.links.includingHidden, 0);
  assert.equal(roles.nested, 0);
  assert.deepEqual(net.requests, ['/']);
});

test('a transparent menu item can have an exposed name with no visible link', async t => {
  const net = transport(t.mock);
  const { roles } = await inspect(net, home('<button>Coast</button>' +
    '<div role="menu"><div role="menuitem" style="opacity:0">Sea birds</div></div>'));
  assert.equal(roles.sectionButtons.visible, 1);
  assert.deepEqual(roles.items, { exposed: 1, visible: 0, includingHidden: 1 });
  assert.equal(roles.links.includingHidden, 0);
  assert.deepEqual(net.requests, ['/']);
});

test('literal text in comments, data and templates does not supply the missing menu', async t => {
  const net = transport(t.mock);
  const report = await inspect(net, home(`<!-- Coast --><template>${section}</template>
    <script type="application/json">{"sensitive":"Sea birds"}</script>`));
  assert.deepEqual(report.literal, { opener: true, section: true, link: true });
  assert.equal(report.opening.navigation.link, false);
  assert.equal(report.rendered.navigation.section, false);
  assert.equal(report.roles.links.includingHidden, 0);
  assert.deepEqual(net.requests, ['/']);
});

test('the same delivered document distinguishes script insertion, removal and absence in fresh guests', async t => {
  const net = transport(t.mock);
  net.scripts = { '/setup.js': { headers: { 'content-type': 'text/javascript' },
    body: `if (!localStorage.seen) document.querySelector('li').insertAdjacentHTML('beforeend', '${section}');
      localStorage.seen = 'sensitive';` } };
  const added = await inspect(net, home('', '<script src="/setup.js"></script>'));
  assert.deepEqual(added.literal, { opener: true, section: false, link: false });
  assert.equal(added.opening.navigation.section, false);
  assert.equal(added.roles.nested, 1);
  const removed = await inspect(net, home(section, '<script>document.querySelector("section").remove()</script>'));
  assert.equal(removed.opening.navigation.link, true);
  assert.equal(removed.rendered.navigation.link, false);
  const absent = await inspect(net, home('', '<script>if(localStorage.seen) throw Error()</script>'));
  assert.equal(absent.opening.navigation.section, false);
  assert.equal(absent.roles.links.includingHidden, 0);
  assert.deepEqual(net.requests, ['/', '/setup.js', '/', '/']);
});

test('a denied path quoted in the opening document is a clue even when a local fallback works', async t => {
  const net = transport(t.mock);
  const requests = `<script type="application/json" id="settings">{"path":"/sensitive/panels"}</script>
    <script>
    const path = JSON.parse(document.getElementById('settings').textContent).path;
    fetch(path + '?view=sensitive').then(() => document.querySelector('section').hidden = false)
      .catch(() => {});
    fetch('/metrics?path=sensitive').catch(() => {});
    const xhr = new XMLHttpRequest();
    xhr.open('GET','/bag?view=sensitive');
    xhr.send();
    </script>`;
  const closed = section.replace('<section', '<section hidden');
  const blocked = await inspect(net, home(closed, requests));
  assert.deepEqual(blocked.fetches, { withheld: 2, quotedPaths: 1 });
  assert.equal(blocked.roles.nested, 0);
  const fallback = await inspect(net, home(closed,
    requests.replace('.catch(() => {});', ".catch(() => document.querySelector('section').hidden = false);")));
  assert.deepEqual(fallback.fetches, blocked.fetches);
  assert.equal(fallback.roles.nested, 1);
  assert.deepEqual(net.requests, ['/', '/']);
});

test('a guarded stop or missing navigation never produces substitute evidence', async t => {
  const net = transport(t.mock);
  net.body = home(section, '<script>fetch("/data?mode=sensitive").catch(() => {})</script>');
  const guest = await openGuest(start, { requests: 0, blockedRequests: 0 }, AbortSignal.timeout(15000), true);
  try {
    await assert.rejects(menuContent(guest, { ...opener, scopePath: [] }, menu), /Unique navigation/);
    const history = await guest.page.requests();
    t.mock.method(guest.page, 'requests', async () => history.filter(r => r.resourceType() !== 'fetch'));
    await assert.rejects(menuContent(guest, opener, menu), /Incomplete setup history/);
    t.mock.method(guest.page, 'requests', async () => []);
    await assert.rejects(menuContent(guest, opener, menu), /Opening document unavailable/);
    guest.guard.stop();
    await assert.rejects(menuContent(guest, opener, menu));
    assert.deepEqual(net.requests, ['/']);
  } finally {
    await guest.close();
  }
});

test('a withheld stylesheet sharing the same URL cannot count as the background denial', async t => {
  const net = transport(t.mock);
  const address = '/assets/palette?mode=sensitive';
  const style = `<link rel="stylesheet" href="${address}">`;
  const script = `<script>fetch("${address}").catch(() => {})</script>`;
  const { fetches } = await inspect(net, style + home('', script));
  assert.deepEqual(fetches, { withheld: 1, quotedPaths: 0 });
  assert.deepEqual(net.requests, ['/']);
});
