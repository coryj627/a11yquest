import assert from 'node:assert/strict';
import { cpSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { temporary } from '../playwright/zip.mjs';
import { nativeResponses } from './native-responses.mjs';

// Work only on copies before review. Fail on an unexpected integration point.
// The normal generator, approval, extraction and replay integrity checks then
// bind the experimental code to each fresh grant.
export async function trialGuest(t, configure) {
  const dir = temporary(t);
  for (const path of ['LICENSE', 'web', 'skills', 'references/evaluation/briefs.json']) {
    cpSync(new URL('../../' + path, import.meta.url), join(dir, path), { recursive: true });
  }
  symlinkSync(fileURLToPath(new URL('../ilts-04/', import.meta.url)), join(dir, 'references/ilts-04'), 'junction');
  writeFileSync(join(dir, 'package.json'), '{"private":true,"type":"module"}');
  function edit(relative, marker, lines, replacement = marker) {
    const path = join(dir, relative);
    const source = readFileSync(path, 'utf8');
    assert.equal(source.split(marker).length, 2);
    writeFileSync(path, source.replace(marker, () => lines + '\n' + replacement));
  }
  const insert = (name, ...args) => edit('skills/a11yquest-playwright/scripts/' + name + '.mjs', ...args);
  configure(insert, edit);
  const { workspace } = await import(pathToFileURL(join(dir, 'web/workspace.mjs')));
  function create(run, root = temporary(run)) {
    const app = workspace(root, { allowDiscovery: true, prepared: [] });
    run.after(app.close);
    return app;
  }
  return Object.assign(create, { dir });
}

export function nativeDelivery(insert, { stylesheets = false, timing = false, extra = '' } = {}) {
  // Use the direct import observer's own session and document, including
  // in an extracted ZIP. No extra navigation, origin or browser grant.
  insert('script-initiator', '    delivering(url, body) {',
    '    native: { session, current: () => doc, stylesheets: ' + stylesheets + ' },');
  insert('interactive', 'export async function protectInteractive', nativeResponses.toString());
  insert('interactive', "  await context.route('**/*', async route => {",
    "  const ids = await nativeResponses(initiators.native, counts, stopped, () => outside('unverified')" +
    extra + ");");
  insert('interactive', '      response ??= await read(target, kind, false, resourceProgress);',
    '      const deliver = await ids.hold(route);\n      stopped.throwIfAborted();');
  insert('interactive', '      await route.fulfill({ status: 200, ...response });',
    '      await deliver({ status: 200, ...response });', '');
  insert('interactive', '/* dependency */      initiators?.clear();', timing ?
    '      const wait = ids.confirm(setup);\n      if (wait) return wait.then(() => this.confirm());' :
    '      ids.confirm();');
}

// Keep the original checks and immediate cutoff. Include CSS in this copy
// of the native observer and retain it in ZIPs even without a direct import.
export function concurrent(insert) {
  nativeDelivery(insert, { stylesheets: true });
  insert('script-initiator', "    if (type !== 'Document' && type !== 'Script') return;",
    "    if (!['Document', 'Script', 'Stylesheet'].includes(type)) return;", '');
  insert('script-initiator', "    if (!same(event) || !['Document', 'Script'].includes(event.type)) return;",
    "    if (!same(event) || !['Document', 'Script', 'Stylesheet'].includes(event.type)) return;", '');
  insert('script-initiator', '    if (!doc || !scriptId || !doc.requests.get(url)?.received ||',
    "    if (doc?.requests.get(url)?.type === 'Stylesheet') return;");
  insert('interactive', "/* dependency */      if (kind === 'document' || kind === 'script') initiators?.delivering(target.href, response.body);",
    '      initiators.delivering(target.href, response.body);', '');
  insert('interactive', '        record.sent = true;',
    '        session.emit("trial-delivery", event.resourceType, event.request.url);');
  for (const line of ['  const initiators = await observeScriptRequests(auditSession);',
    "  page.once('close', () => initiators?.clear());", '      initiators?.clear();']) {
    insert('interactive', '/* dependency */' + line, line, '');
  }
  insert('generate', '      if (dependencies) {\n        // A fresh observer', [
    '      if (!dependencies) {',
    "        guard = guard.replace('observeScriptRequests(auditSession)', 'observeScriptRequests(await context.newCDPSession(page))');",
    "        if (!recovery) guard = embed('script-initiator.mjs') + '\\n' + guard;",
    '      }',
  ].join('\n'));
  insert('interactive', "  await context.route('**/*', async route => {",
    "  process.emit('trial-assets', initiators.native.session, counts);");
}
