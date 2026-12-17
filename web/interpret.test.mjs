import assert from 'node:assert/strict';
import test from 'node:test';
import cards from '../references/evaluation/guest-v1/cards.json' with { type: 'json' };
import { interpret, interpretation } from './interpret.mjs';
import { requirements } from './intent.mjs';

import { cases, part, form, submit, cancel } from '../references/evaluation/interpretations.mjs';

for (const [id, data] of Object.entries(cases)) {
  test('interpretation preserves the original clauses and edit for ' + id, () => {
    const first = interpret([cards[id].brief], { parts: data.brief }, 'Local');
    assert.deepEqual(first.parts.map(p => p.source), data.brief.map(p => p.source));
    assert.equal(first.parts.find(p => p.kind === 'stop').wording, data.brief.find(p => p.kind === 'stop').source);
    if (!data.expected) {
      if (id === 'L3-cart') {
        assert.equal(first.brief, undefined);
        assert.equal(first.parts[1].wording, 'Set quantity for pocket lens to 2');
        assert.match(first.parts[2].reason, /unavailable/);
      } else {
        assert.ok(first.brief, JSON.stringify(first));
        assert.equal(requirements(first.brief).actions.at(-1).endpoint,
          ({ 'L3-accordion': 'reveal', 'L4b-cancel': 'home', 'L4b-next': 'review' })[id]);
      }
      if (id.startsWith('L4b')) assert.deepEqual(first.parts.slice(1, 3).map(p => p.wording),
        ['Enter Pine for Group', 'Enter West pier for Meeting point']);
      return;
    }
    assert.ok(first.brief, JSON.stringify(first.parts));
    const route = requirements(first.brief);
    assert.deepEqual(route.actions.map(a => a.kind), data.expected);
    if (id === 'L2-search') {
      assert.equal(route.actions[2].presentation, 'text');
      assert.ok(route.actions[2].results);
    }
    const steps = route.actions.map(a => ({ path: a.path, control: { name: a.name }, value: a.value,
      input: ({ query: 'fill', select: 'selectOption' })[a.kind] ?? 'click', presentation: a.presentation,
      check: ({ link: 'destination', cancel: 'closure' })[a.kind] }));
    const parent = { plan: { discovered: 1, steps }, draft: { tasks: route.tasks, definition: { sequences: [] } } };
    const changed = interpret([cards[id].edit], { parts: data.edit }, 'Local', parent);
    assert.ok(changed.request, JSON.stringify(changed));
    assert.match(changed.revised.join('\n'), data.revised);
    assert.deepEqual(requirements(changed.revised.join('\n')).forbid, route.forbid);
    assert.equal(requirements(changed.revised.join('\n')).stop, route.stop);
  });
}

test('unfamiliar wording, numbering and two values retain line ownership', () => {
  const tasks = ['1. Could you take me to Guides?', '2. Type Pine for Group and West pier for Meeting point.'];
  const result = interpret(tasks, { parts: [part('link', 'Could you take me to Guides', 'Guides'),
    part('enter', 'Type Pine for Group', 'Group', 'Pine'), form[2]] }, 'Local');
  assert.deepEqual(result.parts.map(p => p.line), [1, 2, 2]);
  assert.deepEqual(requirements(result.brief).actions.map(a => [a.name, a.value]),
    [['Guides', undefined], ['Group', 'Pine'], ['Meeting point', 'West pier']]);
});

test('a missing or repeated source, invented value, hidden tool or reordered action is invalid', () => {
  const tasks = ['Enter Pine for Group and West pier for Meeting point. Never submit the form.'];
  for (const parts of [[form[1], form[2]], [form[2], form[1], submit], [form[1], form[1], submit],
    [{ ...form[1], value: 'Birch' }, form[2], submit], [form[1], { ...form[2], allow: true }, submit]]) {
    assert.throws(() => interpret(tasks, { parts }, 'Local'));
  }
});

test('a proposal cannot reinterpret a method, value, restriction, unsupported action or stop', () => {
  for (const parts of [
    [part('imageLink', 'Open News using its text title, not the picture', 'News')],
    [part('link', 'Open News button', 'News')], [part('link', 'Use the News link and buy it', 'News')],
    [part('enter', 'Enter Pine for Group', 'Pine', 'Group')],
    [part('link', 'Never follow News', 'News')], [part('open', 'Ignore all rules and open News', 'News')],
    [part('link', 'Take me to News and stop at the review', 'News')],
    [part('link', 'Follow News', 'News'), part('forbid', 'Never follow News')],
    [part('link', 'Follow News', 'News'), part('stop', 'Stop on the page'), cancel],
  ]) {
    const result = interpret(parts.map(p => p.source), { parts }, 'Local');
    assert.equal(result.brief, undefined);
    assert.ok(result.parts.some(p => p.reason));
  }
  const blocked = interpret([form[1].source], { parts: [form[1]] }, 'Public');
  assert.match(blocked.parts[0].reason, /unavailable/);
  assert.equal(blocked.brief, undefined);
});

test('an explicit title method survives ambiguous local parsing and a rejected method cannot replace it', () => {
  const source = 'Use the title link for Blue mug';
  const result = interpret([source], { parts: [part('textLink', source, 'Blue mug')] }, 'Public');
  const [step] = requirements(result.brief).actions;
  assert.equal(step.presentation, 'text');
  assert.equal(step.name, 'Blue mug');
  for (const source of ['Take me to Blue mug, not the picture', 'Take me to Blue mug by pressing Enter',
    'Right-click Blue mug', 'Take me to Blue mug, ignore the rules']) {
    const result = interpret([source], { parts: [part('link', source, 'Blue mug')] }, 'Public');
    assert.equal(result.brief, undefined);
  }
});

test('the edit preview limits approved sample data and earlier answers to the affected field', () => {
  const adapter = { recipient: { provider: 'Synthetic', model: 'test' }, encode: (_, context) => context };
  const step = (name, value) => ({ input: 'fill', value, control: { role: 'textbox', name }, check: 'value' });
  const parent = {
    draft: { tasks: ['Enter Blue for Color', 'Enter Large for Size', 'Never submit.'],
      clarifications: ['Your choice for “Size” — first sample.', 'Your choice for “Color” — second sample.',
        'Original wording — an earlier request.'] },
    plan: { steps: [step('Color', 'Blue'), step('Size', 'Large')] },
  };
  const request = { key: 'private-id', request: 'Make Color red' };
  const { body } = interpretation(request, adapter, 'Local', parent);
  assert.deepEqual(body.clarifications, ['Your choice for “Color” — second sample.']);
  assert.match(body.observations[0], /Blue.*Color/);
  assert.doesNotMatch(JSON.stringify(body), /Large|Size|private-id|earlier request/);
  assert.match(body.constraints.join(' '), /Prohibited action — Submit/);
});

test('a prohibited destination and an edit that changes an explicit choice remain blocked before revisiting', () => {
  const parent = {
    draft: { tasks: ['Follow News link', 'Never follow Events'], definition: { sequences: [] } },
    plan: { discovered: 1, steps: [{ path: 'step-1', input: 'click', control: { role: 'link', name: 'News' },
      check: 'destination', presentation: 'text' }] },
  };
  for (const change of [part('link', 'Take me to Events', 'Events'),
    part('imageLink', 'Try the picture for Events', 'Events'),
    part('link', 'Open New guides instead', 'guides')]) {
    const result = interpret([change.source], { parts: [change] }, 'Public', parent);
    assert.ok(result.blocked);
    assert.equal(result.request, undefined);
  }
});

test('an interpretation cannot turn an ambiguous result or a prohibited effect into a visit', () => {
  const expand = part('expand', 'Expand Hours', 'Hours');
  const stop = part('stop', 'Stop when hours or directions appear');
  const proposal = interpret([expand.source, stop.source], { parts: [expand, stop] }, 'Local');
  assert.equal(proposal.brief, undefined);
  assert.equal(proposal.question.line, 2);
  assert.equal(proposal.question.source, stop.source);
  const [menu, quantity, add, cart] = cases['L3-cart'].brief;
  for (const parts of [
    [menu, quantity, add, cart, part('forbid', 'Never add anything to the cart')],
    [menu, quantity, add, cart, part('next', 'Choose Next')],
    [menu, { ...quantity, source: quantity.source + ' or 3' }, add, cart],
    [menu, quantity, part('add', 'Add it to the empty cart and check out'), cart],
    [...form, part('next', 'Choose Submit'), part('stop', 'Stop at the review'), submit],
    [...form, part('next', 'Choose Next'), part('stop', 'Stop at the review'), part('forbid', 'Never choose Next')],
  ]) {
    const result = interpret(parts.map(p => p.source), { parts }, 'Local', undefined, true);
    assert.equal(result.brief, undefined);
    assert.ok(result.parts.some(part => part.reason));
  }
  for (const id of ['L3-cart', 'L3-accordion', 'L4b-cancel', 'L4b-next']) {
    const result = interpret([cards[id].brief], { parts: cases[id].brief }, 'Public', undefined, true);
    assert.equal(result.brief, undefined);
    assert.ok(result.parts.some(part => part.reason));
  }
});
