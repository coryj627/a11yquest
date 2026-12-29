import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { virtual } from './comparison-browser.mjs';
import { edition, selectedEdition, index, trails, walks } from './article-edition.fixture.mjs';
import { profile } from './article-profile.mjs';

test('screen declaration compatibility without sending or recording file addresses', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ javaScriptEnabled: false, offline: true, serviceWorkers: 'block' });
  let requests = 0;
  await page.route('**/*', route => { requests++; return route.abort(); });
  const examine = async html => {
    // Parse into an inert document. Prevent all resource requests.
    await page.setContent('<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'">' +
      html.replace(/^.*?<head>/i, ''));
    return profile(page, virtual + '/');
  };
  const baseline = await examine(edition().get('/'));
  assert.equal(baseline.shape, 'candidate');
  assert.deepEqual(baseline.counts, {
    localStyle: { version: 3 }, externalStyle: { plain: 3 }, localScript: { version: 2 }, externalScript: { plain: 1 },
  });
  const site = selectedEdition();
  for (const path of ['/', index, trails.path, walks.path]) {
    const report = await examine(site.get(path));
    assert.deepEqual(report, { declarations: 9, outsideHead: 0, shape: 'unsupported',
      first: ['externalScript', 'pathAndQuery'], counts: {
        localScript: { plain: 2 }, localStyle: path === '/' ? { plain: 3 } : { plain: 2, query: 1 },
        externalScript: { pathAndQuery: 1 }, externalStyle: { pathAndQuery: 3 },
      } });
  }
  const script = url => '<script src="' + url + '"></script>';
  const style = url => '<link rel="stylesheet" href="' + url + '">';
  const src = 'https://other.example.org';
  const screened = await examine(script('/one.min.js') + style('/one.css?x=2') +
    style(src + '/font?id=private') + script(src + '/private.js') + script(src + '/code.js?data=private') +
    style('extra.css') + script('http://other.example.org/dist.js') + '<body>' + style('/common.css'));
  assert.deepEqual(screened, { declarations: 8, outsideHead: 1, shape: 'unsupported', first: ['localStyle', 'query'], counts: {
    localScript: { plain: 1 }, localStyle: { query: 1, addressForm: 1, plain: 1 },
    externalStyle: { pathAndQuery: 1 }, externalScript: { path: 1, query: 1 }, other: { invalid: 1 },
  } });
  assert.deepEqual(await examine(script('/same.js').repeat(65)), { declarations: 'overLimit' });
  assert.equal(requests, 0);
});
