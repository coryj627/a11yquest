// Shared by the authoring host and the article-only standalone runner.
export const restriction = Object.freeze({
  version: 1, level: 'limited', mode: 'restricted', possiblyAffected: 'allSteps',
  actualImpact: 'unknown', keyboard: 'unmeasured', screenReader: 'unmeasured',
  notice: 'Restricted mode blocks page scripts and linked stylesheets. ' +
    'The layout, available controls, link destinations and keyboard behavior may differ from the full site. ' +
    'The effect on each step is unknown. Keyboard and screen reader access were not tested.',
});

// Emit only the chosen variant. Previously approved journeys bind the
// exact bytes of both the launcher and the Playwright test.
export function articleTemplate(source, plan) {
  return source.replace(/^\/\* (article|ordinary) \*\/([^\n]*\n)/gm, (_, tag, line) =>
    (tag === 'article') === (plan.articlePolicy === 1) ? line : '');
}

// The document guard already pins each permitted URL. Separately require
// Chromium to attribute the navigation to an anchor in this same frame.
export async function watchArticle(page, guard, counts) {
  const context = page.context();
  const state = await context.storageState();
  if (state.cookies.length || state.origins.length || page.url() !== 'about:blank') throw new Error();
  const session = await context.newCDPSession(page);
  await session.send('Page.enable');
  const { frameTree } = await session.send('Page.getFrameTree');
  let expected;
  counts.anchorNavigations = 0;
  session.on('Page.frameRequestedNavigation', event => {
    if (event.reason !== 'anchorClick' || event.disposition !== 'currentTab' ||
        event.frameId !== frameTree.frame.id || event.url !== expected ||
        ++counts.anchorNavigations > 2) guard.stop();
  });
  return {
    arm(url) {
      guard.arm(url);
      expected = url;
    },
    confirm() {
      guard.confirm();
      if (counts.blockedRequests || counts.anchorNavigations !== counts.requests - 1) throw new Error();
    },
    stop: guard.stop,
  };
}
