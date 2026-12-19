import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { cardSample, cardInventory } from '../../skills/a11yquest-playwright/scripts/card-filter.mjs';
import { observedContainers } from '../../skills/a11yquest-playwright/scripts/discovered.mjs';
import { interactiveTarget } from '../../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { openGuest } from '../../web/discovery.mjs';
import { requirements, resolve, proposal } from '../../web/intent.mjs';
import { byRole, observe } from '../../web/observations.mjs';
export { cardRequest } from '../../web/proposals.mjs';
import { start, transport } from '../playwright/document-transport.mjs';
import { cards, pages, instruction } from './card-pages.mjs';

// Only the fixed synthetic pages participate. Restore the offline transport
// before the caller can review or send anything to a configured provider.
export async function samples(mock) {
  const net = transport(mock);
  const batch = [];
  try {
    for (const example of pages) {
      net.body = cards(example);
      const brief = instruction(example);
      const route = requirements(brief, start);
      const [intent] = route.actions;
      const signal = AbortSignal.timeout(30000);
      const browser = await openGuest(start, { requests: 0, blockedRequests: 0 }, signal, true);
      try {
        const { page, guard } = browser;
        const state = await observe(page, { visit: randomUUID(), requested: [intent.name], signal });
        const decision = resolve(intent, state, route, 'Public', undefined, { interactive: true, steps: [] });
        const step = proposal(intent, decision, 0);
        const target = await interactiveTarget(page, step, byRole, observedContainers);
        const view = await cardSample(target, step, false);
        guard.confirm();
        const option = step.control.name;
        batch.push({ brief, heading: view.heading, group: step.scopePath.at(-1).name,
          option, regions: cardInventory(view, option) });
      } finally { await browser.close(); }
    }
    assert.deepEqual(net.requests, pages.map(() => '/'));
    return batch;
  } finally { mock.restoreAll(); }
}
