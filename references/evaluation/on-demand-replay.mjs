// No application server, build directory, HTTP client or broker address
// travels with this runner. Its trusted parent supplies a one-visit channel.
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { fingerprint } from './application-runtime.mjs';
import { visit as routerVisit } from './on-demand-guest.mjs';

const pending = new Map();
let stopped = false;
function cancel() {
  if (stopped) return;
  stopped = true;
  for (const wait of pending.values()) wait.reject(Error('Visit stopped'));
  pending.clear();
  if (process.connected) process.send('cancel');
}

async function main() {
  const [permission, key] = process.argv.slice(2);
  const journey = JSON.parse(readFileSync(new URL('../../journey.json', import.meta.url)));
  if (!process.connected || process.argv.length !== 4 || permission !== '--allow-once' || key !== fingerprint(journey)) {
    throw Error('Missing approval');
  }
  process.once('disconnect', cancel);
  process.on('message', message => {
    const wait = pending.get(message?.key);
    if (!wait || stopped) return cancel();
    pending.delete(message.key);
    wait.resolve(message.response);
  });
  process.send({ review: key });
  function request(key, message) {
    if (stopped || pending.has(key)) throw Error('Invalid request');
    const wait = Promise.withResolvers();
    pending.set(key, wait);
    process.send(message);
    return wait.promise;
  }
  const visit = journey.scope.study === 'multipage' ? (await import('./multipage-guest.mjs')).visit : routerVisit;
  const evidence = await visit(chromium, journey.plan, journey.scope, {
    cancel,
    arrive: () => process.send('arrive'),
    predict: (links, proof) => request('prediction', { links, proof }),
    read: key => request(key, key),
  }, journey);
  const observation = fingerprint(evidence);
  if (stopped || pending.size || observation !== journey.observation) throw Error('Changed result');
  process.send({ observation });
}

main().catch(() => {
  cancel();
  process.exitCode = 1;
}).finally(() => {
  if (process.connected) process.disconnect();
});
