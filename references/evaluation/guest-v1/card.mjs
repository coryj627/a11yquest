import assert from 'node:assert/strict';
import cards from './cards.json' with { type: 'json' };

// Only this two-field packet crosses into the authoring workflow. The edit
// is a follow-up to the saved original, never a hint on the first attempt.
export function card(url, id, stage = 'brief') {
  const address = new URL(url);
  assert.equal(url, 'http://127.0.0.1:' + address.port + '/');
  assert(Object.hasOwn(cards, id) && ['brief', 'edit'].includes(stage));
  return { url, brief: cards[id][stage] };
}

if (import.meta.main) console.log(JSON.stringify(card(...process.argv.slice(2))));
