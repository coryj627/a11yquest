import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { assessDocument } from './document-compatibility.mjs';
import { start } from '../playwright/document-transport.mjs';

const script = '<script src="https://static.example.org/extra.js"></script>';
const style = '<link rel="stylesheet" href="/layout.css">';
const publication = '<html><head>' + script + style + '<script defer src="/local.js"></script></head>' +
  '<body><h1>Example</h1><a href="/article">Guides</a></body></html>';

test('read-only assessment uses the inert document and file gates in fresh contexts', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const assess = (html, signal = AbortSignal.timeout(30000)) =>
    assessDocument(browser, Buffer.from(html), new URL(start).origin, signal);
  for (const [name, html, documentGate, fileGate] of [
    ['eligible markup alone', publication, 'parsed', 'parsed'],
    ['document language', publication.replace('<html>', '<html lang="en">'), 'rootAttributes', 'parsed'],
    ['head metadata', publication.replace('<head>', '<head><meta charset="utf-8">'), 'metadata', 'parsed'],
    ['body attribute', publication.replace('<body>', '<body id="news">'), 'attributes', 'parsed'],
    ['form', publication.replace('<body>', '<body><form></form>'), 'element', 'parsed'],
    ['outside head', publication.replace('</body>', script + '</body>'), 'fileLocation', 'fileLocation'],
    ['async', publication.replace('<script ', '<script async '), 'scriptAttributes', 'scriptAttributes'],
    ['additional link attribute', publication.replace('<a ', '<a id="item" '), 'anchor', 'parsed'],
    ['non-stylesheet link', publication.replace('stylesheet', 'icon'), 'linkShape', 'linkShape'],
    ['local script without defer', publication.replace(' defer', ''), 'scriptMode', 'scriptMode'],
    ['four stylesheets', publication.replace(style, style.repeat(4)), 'fileLimit', 'fileLimit'],
    ['element ceiling', '<p></p>'.repeat(510), 'elementLimit', 'elementLimit'],
  ]) await t.test(name, async () => {
    const result = await assess(html);
    assert.deepEqual([result.documentGate, result.fileGate], [documentGate, fileGate]);
    assert.equal(browser.contexts().length, 0);
  });

  await t.test('the first markup stop leaves separate file evidence available', async () => {
    const sheet = '<link rel="stylesheet" media="print" href="https://cdn.example.org/print.css?v=1">';
    const result = await assess('<html lang="en"><head><link rel="icon" href="/icon.png">' +
      style.repeat(3) + sheet + script.replace('<script ', '<script async ') +
      '<script defer src="/more.js"></script></head><body><a href="/" title="Home">Home</a></body></html>');
    assert.equal(result.documentGate, 'rootAttributes');
    assert.equal(result.fileGate, 'linkShape');
    assert.equal(result.otherLinks, 1);
    assert.equal(result.decoratedLinks, 1);
    assert.deepEqual(result.styles, { total: 4, local: 3, external: 1, other: 0, query: 1, outsideHead: 0 });
    assert.deepEqual(result.fileAttributes, { asyncScripts: 1, extraScriptAttributes: 1, extraStyleAttributes: 1 });
    assert.equal(browser.contexts().length, 0);
  });

  const secret = 'sensitive-fixture-marker';
  const result = await assess('<html lang="en"><head><meta charset="utf-8">' + script + style +
    '<script>document.write("' + secret + '")</script></head><body><form><input></form>' +
    '<script src="/' + secret + '.js?v=2"></script><h1>' + secret + '</h1></body></html>');
  assert.equal(result.documentGate, 'rootAttributes');
  assert.equal(result.fileGate, 'fileContents');
  assert.equal(result.rootLanguage, true);
  assert.equal(result.forms, 1);
  assert.equal(result.inlineScripts, 1);
  assert.equal(result.nonDeferredLocalScripts, 1);
  assert.deepEqual(result.scripts, { total: 2, local: 1, external: 1, other: 0, query: 1, outsideHead: 1 });
  assert.equal(result.styles.local, 1);
  assert(!JSON.stringify(result).includes(secret));
  assert(!JSON.stringify(result).includes('example.org'));
  await assert.rejects(assess(' '.repeat(2 * 1024 * 1024 + 1)), /Invalid document/);
  await assert.rejects(assess(Buffer.from([0xff])), TypeError);
  await assert.rejects(assess(publication, AbortSignal.abort()), { name: 'AbortError' });
  assert.equal(browser.contexts().length, 0);
});
