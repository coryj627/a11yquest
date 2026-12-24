import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { digest } from './deployed-assets.mjs';
import { start } from '../playwright/document-transport.mjs';
import { routerPage, routerPrediction } from './router-page.mjs';

const target = start + 'article';
const paths = [start, target, start + 'other'];
const view = {
  source: start, links: [start, target, target],
  tree: ['', { children: ['__PAGE__', {}, null, null, 2, ''] }, null, null, 4],
};
const predict = input => routerPrediction(input, paths.map(digest), digest);

test('page links and the requested action supply distinct expectations without traffic', () => {
  const page = predict(view);
  assert.deepEqual(page.keys, [start, target].map(url => digest(JSON.stringify([start, 'prefetch', url]))));
  const header = encodeURIComponent(JSON.stringify(['', { children: ['__PAGE__', {}, null, null, 2] }, null, null, 4]));
  assert.equal(page.transition(target), digest(JSON.stringify([start, 'transition', target, header])));
  assert.notEqual(page.transition(target), page.transition(start));
  assert.throws(() => page.transition(paths[2]));
  const other = predict({ ...view, links: paths });
  assert.equal(other.keys.length, 3);
  assert.notDeepEqual(other.keys, predict({ ...view, source: target, links: paths }).keys);
  assert.throws(() => predict({ ...view, source: target }).transition(start));
});

test('an unknown link or unsupported history cannot supply a prediction', () => {
  for (const links of [[], [start + 'unknown'], Array(257).fill(target)]) {
    assert.throws(() => predict({ ...view, links }));
  }
  for (const tree of [null, [], [''], ['', {}, null, null, 0]]) assert.throws(() => predict({ ...view, tree }));
  for (const change of [
    node => { node[1].second = []; },
    node => { node[1].children[5] = '?query'; },
    node => { node[1].children[0] = 'other'; },
    node => { node[1].children[1] = []; },
    node => { node[1].children.push('extra'); },
    node => { node[1].children[4] = -1; },
    node => { node[2] = ['other']; },
    node => { node[3] = 'refetch'; },
  ]) {
    const next = structuredClone(view);
    change(next.tree);
    assert.throws(() => predict(next));
  }
});

test('an isolated observer stops without router history even without the host deadline', { timeout: 6000 }, async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
  const session = await page.context().newCDPSession(page);
  const { frameTree } = await session.send('Page.getFrameTree');
  await assert.rejects(routerPage(session, frameTree.frame.id, page.url()), /Missing page evidence/);
});

test('a page observation must come from the active frame and expected document', async () => {
  for (const reply of [{ exceptionDetails: {}, result: { value: view } }, { result: { value: null } },
    { result: { value: { ...view, source: target } } }]) {
    const methods = [];
    const session = { async send(method, args) {
      methods.push([method, args.frameId ?? args.executionContextId]);
      return method === 'Page.createIsolatedWorld' ? { executionContextId: 22 } : reply;
    } };
    await assert.rejects(routerPage(session, 'current', start));
    assert.deepEqual(methods, [['Page.createIsolatedWorld', 'current'], ['Runtime.callFunctionOn', 22]]);
  }
});
