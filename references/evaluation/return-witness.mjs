// #391. Host-only witness. Reproduce the approved action in a separate
// disconnected browser with no channel to the broker or to the original
// browser. Only bytes the host already verified can ever be delivered.
import assert from 'node:assert/strict';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint, isolated } from './application-runtime.mjs';
import { measure, validate, virtual } from './comparison-browser.mjs';
import { receipt } from './on-demand-guest.mjs';
import { routerKey } from './public-requirements.mjs';
import { returnLink } from './return-link.mjs';

export async function witnessReturn(files, checkpoint, { height, input, task, external }) {
  const keys = new Set(files.keys());
  assert(keys.size && keys.size <= 64 && fingerprint([...keys].sort()) === checkpoint.required);
  const pins = [...files].map(([key, { data, headers }]) =>
    [key, receipt(key, headers, Buffer.from(data, 'base64'))]);
  assert.equal(fingerprint(pins.sort()), checkpoint.receipts);
  const delivered = [];
  return isolated(chromium, false, async (context, page) => {
    await page.setViewportSize({ width: 1280, height });
    return measure(page, virtual, external, input, {
      task,
      predict: () => keys,
      async deliver(route, key, request) {
        const response = files.get(key);
        assert(response);
        const body = validate({ ...response, request });
        delivered.push([key, receipt(key, response.headers, body)]);
        await route.fulfill({ status: 200, headers: response.headers, body });
      },
      confirm() {
        assert.equal(fingerprint(delivered.sort()), checkpoint.receipts);
      },
      witness: {
        hold: routerKey(task.path, '/', '/_tree'),
        observe: session => returnLink(page, session, virtual, task),
      },
    });
  });
}
