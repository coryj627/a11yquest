import { verifyInteractive } from './interactive-actions.mjs';

// A setup denial cannot be excused by an unrelated link or a later page.
// Both the host and independent runner check this specific pair of steps.
export function menuPair(opener, link, menu) {
  const nav = opener.scopePath.findIndex(s => s.role === 'navigation');
  return nav >= 0 && !opener.url && ['focus', 'hover', 'disclosure'].includes(opener.check) &&
    !opener.scopePath.some(s => ['main', 'contentinfo', 'complementary'].includes(s.role)) &&
    link?.control.role === 'link' && link.input === 'click' && link.check === 'destination' && link.url &&
    link.control.name.toLowerCase() === menu.link.toLowerCase() &&
    opener.scopePath.slice(0, nav + 1).every((s, i) =>
      s.role === link.scopePath[i]?.role && s.name === link.scopePath[i].name) &&
    link.scopePath.slice(nav + 1).some(s => ['region', 'group'].includes(s.role) &&
      s.name.toLowerCase() === menu.section.toLowerCase());
}

// Locators alone can resolve a different element after a script replaces a
// menu. Keep identities in this page only, from the closed state to the click.
// Navigation disposes the handles. No handles or page IDs enter an approval.
export function menuEvidence(page, byRole, containers, menu) {
  const exact = text => new RegExp('^' + RegExp.escape(text) + '$', 'iu');
  const section = { name: exact(menu.section) };
  const link = { name: exact(menu.link) };
  const heading = { ...link, level: 1 };
  const timeout = 3000;
  let opener, navigation, trigger, panels, links, panel, anchor, href, controls, expanded;
  let stage = 'closed';
  const require = ok => {
    if (!ok) throw new Error(stage === 'closed' ? 'menuStart' : stage === 'arrival' ? 'menuArrival' : 'menuOpen');
  };
  const same = (locator, element) => locator.evaluate((node, prior) => node === prior, element, { timeout });

  async function opened() {
    require(await same(byRole(opener.scopePath.reduce(byRole, page), opener.control), trigger));
    require(await panels.count() === 1 && await links.count() === 1);
    require(await same(panels, panel) && await same(links, anchor));
    require(await anchor.isEnabled() && await anchor.isVisible());
    require(await trigger.evaluate((node, { navigation, panel, anchor, href, controls, expanded }) => {
      const nav = 'nav, [role="navigation"]';
      const visible = el => el.isConnected && el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        !el.closest('[inert], [aria-hidden="true" i], [aria-busy="true" i]');
      if (![node, panel, anchor].every(el => visible(el) && el.closest(nav) === navigation) ||
          !panel.contains(anchor) || !anchor.matches('a[href]') || anchor.href !== href ||
          node.getAttribute('aria-controls') !== controls || node.hasAttribute('aria-owns')) return false;
      if ((expanded !== null || node.hasAttribute('aria-expanded')) && node.ariaExpanded !== 'true') return false;
      if (controls === null) return true;
      const matches = document.querySelectorAll('#' + CSS.escape(controls));
      return matches.length === 1 && navigation.contains(matches[0]) &&
        !matches[0].contains(node) && matches[0].contains(panel);
    }, { navigation, panel, anchor, href, controls, expanded }));
  }

  return {
    async before(step, target) {
      if (stage === 'done') return;
      if (stage === 'open') {
        require(menuPair(opener, step, menu) && step.url === href && await same(target, anchor));
        await verifyInteractive(page, opener, byRole, containers);
        require(!await page.getByRole('heading', heading).count());
        await opened();
        stage = 'arrival';
        return;
      }
      require(stage === 'closed' && !step.url && ['focus', 'hover', 'disclosure'].includes(step.check));
      const index = step.scopePath.findIndex(s => s.role === 'navigation');
      require(index >= 0);
      const nav = step.scopePath.slice(0, index + 1).reduce(byRole, page);
      require(await nav.count() === 1);
      navigation = await nav.elementHandle({ timeout });
      trigger = await target.elementHandle({ timeout });
      require(await trigger.evaluate((node, nav) =>
        node.closest('nav, [role="navigation"]') === nav && !node.hasAttribute('aria-owns'), navigation));
      opener = step;
      controls = await trigger.getAttribute('aria-controls');
      expanded = await trigger.getAttribute('aria-expanded');
      require(expanded === null || expanded === 'false');
      require(controls === null || (controls && !/\s/.test(controls)));
      panels = nav.getByRole('region', section).or(nav.getByRole('group', section));
      links = nav.getByRole('link', link);
      require(!await panels.count() && !await links.count());
      stage = 'opening';
    },
/* wait */    async wait(report) {
/* wait */      if (stage === 'done') return;
/* wait */      require(stage === 'opening' && !panel);
/* wait */      ({ panel, anchor, href } = await waitForMenu(navigation, trigger, panels, links, report, timeout));
/* wait */    },
    async after(step) {
      if (stage === 'done') return;
      if (stage === 'arrival') {
        const main = page.getByRole('main');
        const mains = await main.count();
        const title = (mains ? main : page).getByRole('heading', heading);
        const outside = page.getByRole('navigation').or(page.getByRole('banner'))
          .or(page.getByRole('complementary')).or(page.getByRole('contentinfo'));
        require(page.url() === href && mains <= 1 && await page.getByRole('heading', { level: 1 }).count() === 1 &&
          await title.isVisible() && !await outside.getByRole('heading', heading).count() &&
          await title.evaluate(el => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
            !el.closest('[aria-busy="true" i], [inert]')));
        stage = 'done';
        return { menuArrival: true };
      }
      require(stage === 'opening' && step === opener);
      require(await panels.count() === 1 && await links.count() === 1);
/* wait */      if (!panel) {
      panel = await panels.elementHandle({ timeout });
      anchor = await links.elementHandle({ timeout });
      href = await anchor.evaluate(el => el.href);
/* wait */      }
      await opened();
      stage = 'open';
      return { menu };
    },
  };
}

// Playwright can wait for a single match. Keep the first section and link
// across both waits so one cannot silently replace the other while opening.
export async function waitForMenu(navigation, trigger, panels, links, report, timeout) {
  const deadline = performance.now() + timeout;
  const remaining = () => Math.max(1, Math.ceil(deadline - performance.now()));
  const [sections, targets] = await Promise.all([panels.elementHandles(), links.elementHandles()]);
  const first = { sections: Math.min(2, sections.length), links: Math.min(2, targets.length) };
  report.menuOpening = first;
  const fail = reason => {
    first.result = reason;
    throw new Error(reason);
  };
  if (sections.length > 1 || targets.length > 1) fail('menuAmbiguous');
  const take = (matches, locator) => matches[0] ?? locator.elementHandle({ timeout: remaining() });
  const link = async () => {
    const anchor = await take(targets, links);
    return { anchor, href: await anchor.evaluate(el => el.href) };
  };
  let panel, anchor, href;
  try {
    // Strict role lookups exclude hidden controls. Pin the address as soon as
    // the link appears, even if its section is still missing.
    [panel, { anchor, href }] = await Promise.all([take(sections, panels), link()]);
    await Promise.all([panel, anchor].map(el => el.waitForElementState('stable', { timeout: remaining() })));
  } catch (error) {
    const [groups, matches] = await Promise.all([panels.count(), links.count()]);
    first.lastSections = Math.min(2, groups);
    first.lastLinks = Math.min(2, matches);
    if (groups > 1 || matches > 1) fail('menuAmbiguous');
    if (((panel || sections.length) && !groups) || ((anchor || targets.length) && !matches)) fail('menuChanged');
    if (error.name === 'TimeoutError') fail(groups && matches ? 'menuLate' : 'menuMissing');
    fail('menuChanged');
  }
  // A detached element can have a stable bounding box. A same-named
  // replacement must not inherit the observation of the original node.
  if (!await navigation.evaluate((nav, { trigger, panel, anchor, href }) =>
    nav.isConnected && [trigger, panel, anchor].every(el => nav.contains(el)) &&
    anchor.href === href, { trigger, panel, anchor, href })) fail('menuChanged');
  if (performance.now() > deadline) fail('menuLate');
  first.result = first.sections && first.links ? 'immediate' : 'delayed';
  return { panel, anchor, href };
}
