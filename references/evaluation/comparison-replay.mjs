// Only the isolated side travels. The host supplies a separate local capture.
import { readFileSync, statSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { fingerprint } from './application-runtime.mjs';
import { compareGuest } from './comparison-browser.mjs';

let stage = 'review';
async function main() {
  const [permission, key, file] = process.argv.slice(2);
  const journey = JSON.parse(readFileSync(new URL('../../journey.json', import.meta.url)));
  if (process.argv.length !== 5 || permission !== '--allow-once' || key !== fingerprint(journey)) {
    throw Error('Missing review');
  }
  stage = 'inventory';
  const info = statSync(file);
  if (!info.isFile() || info.size > 16 * 1024 ** 2) throw Error('Invalid capture');
  const app = JSON.parse(readFileSync(file));
  if (fingerprint(app) !== journey.plan.digest) throw Error('Changed build');
  stage = 'guest';
  const measured = await compareGuest(chromium, app, journey.plan);
  if (fingerprint(measured) !== journey.observation) throw Error('Changed observation');
  console.log(JSON.stringify({ verified: measured.input, responses: app.responses.length }));
}

main().catch(() => {
  console.error('Comparison stopped at ' + stage);
  process.exitCode = 1;
});
