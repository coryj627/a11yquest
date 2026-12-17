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
        'Your choice for “Another field” — selected “Color” from a private list.',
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

function approved(tasks, steps) {
  return { draft: { tasks, definition: { sequences: [] } }, plan: { discovered: 1,
    steps: steps.map(([name, input, check, value, role, presentation, within], i) => ({
      path: 'step-' + (i + 1), control: { name, role }, input, check, value, presentation, within,
    })) } };
}

const search = approved(['Search for lamps using the Find button', 'Follow Desk lamp link from the results using its text title',
  'Stop on the details page', 'Never buy anything'], [
  ['Catalog', 'fill', 'value', 'lamps', 'searchbox'], ['Find', 'click', 'results', undefined, 'button'],
  ['Desk lamp', 'click', 'destination', undefined, 'link', 'text'],
]);
const samples = approved(['Enter Gold for Team', 'Enter Hall for Room', 'Choose Next', 'Stop at the review', 'Never submit'], [
  ['Team', 'fill', 'value', 'Gold', 'textbox'], ['Room', 'fill', 'value', 'Hall', 'textbox'],
  ['Next', 'click', 'review', undefined, 'button'],
]);
const region = { role: 'region', name: 'Packing box' };
const boxes = approved(['Set quantity for Packing box to 2', 'Add it to the empty cart', 'Stop at the updated cart', 'Never check out'], [
  ['Quantity', 'selectOption', 'value', '2', 'combobox', undefined, region],
  ['Add to cart', 'click', 'cart', undefined, 'button', undefined, region],
]);

test('edit context ties methods to results and withholds unrelated samples, even on partial name matches', () => {
  const adapter = { recipient: { provider: 'Synthetic', model: 'test' }, encode: (system, context) => ({ system, context }) };
  const preview = (parent, request) => interpretation({ key: 'private-id', request }, adapter, 'Local', parent, true).body;
  const { system, context } = preview(search, 'Search for mugs instead and use the title of Red cup.');
  assert.match(system, /query.*textLink/);
  assert.match(context.observations.join(' '), /lamps.*Find.*text link.*Desk lamp/);
  assert.match(context.constraints.join(' '), /search term.*title/i);
  const retained = preview(samples, 'Change Team to Mint and keep the same Room').context;
  assert.match(retained.observations.join(' '), /Team.*Room.*Next/);
  assert.doesNotMatch(JSON.stringify(retained), /Hall|private-id/);
  assert.doesNotMatch(JSON.stringify(preview(samples, 'Change the team to Roomy')), /Hall/);
  assert.doesNotMatch(JSON.stringify(preview(samples, 'Make it Mint').context), /Gold|Hall/);
  assert.match(preview(boxes, 'Make it 4 boxes instead').context.observations.join(' '), /Packing box.*Add to cart/);
});

test('a named result survives a provider question for separate local review, never as an AI approval', () => {
  const request = 'Search for mugs instead and use the title of Red cup.';
  const query = part('query', 'Search for mugs instead', '', 'mugs');
  const title = 'use the title of Red cup';
  const check = second => interpret([request], { parts: [query, second] }, 'Local', search);
  const asked = check(part('askTarget', title));
  assert.ok(asked.question);
  assert.equal(asked.request, undefined);
  assert.match(asked.local.join('\n'), /mugs.*Find[\s\S]+Red cup.*text title[\s\S]+Never buy/);
  for (const wrong of [part('textLink', title, 'cup'), part('imageLink', title, 'Red cup')]) {
    const result = check(wrong);
    assert.equal(result.request, undefined);
    assert.equal(result.question.source, title);
    assert.match(result.question.text, /title/i);
  }
  const missing = interpret([query.source], { parts: [query] }, 'Local', search);
  assert.equal(missing.request, undefined);
  assert.match(missing.question.text, /title/i);
});

test('item shorthand binds only to the approved cart item, including when the provider omits a qualifier', () => {
  const edit = (phrase, target, parent = boxes, enabled = true) =>
    interpret([phrase], { parts: [part('quantity', phrase, target, '4')] }, 'Local', parent, enabled);
  for (const target of ['boxes', '']) {
    const result = edit('Make it 4 boxes instead', target);
    assert.deepEqual(result.revised, ['Set quantity for Packing box to 4', ...boxes.draft.tasks.slice(1)]);
  }
  for (const phrase of ['Make it 4 gift boxes instead', 'Use 4 red boxes instead']) {
    for (const target of ['boxes', '']) {
      const result = edit(phrase, target);
      assert.equal(result.request, undefined);
      assert.match(result.question.text, /item/i);
    }
  }
  const duplicate = structuredClone(boxes);
  duplicate.plan.steps.unshift({ ...duplicate.plan.steps[0], within: { ...region, name: 'Gift box' } });
  assert.match(edit('Make it 4 boxes instead', 'boxes', duplicate).question.text, /item/i);
  assert.equal(edit('Make it 4 boxes instead', 'boxes', boxes, false).request, undefined);
  const selector = part('select', 'Choose 4 gift boxes instead', '', '4');
  assert.equal(interpret([selector.source], { parts: [selector] }, 'Local', boxes, true).request, undefined);
});

test('retained samples and cancellation must belong to the parent and stay unchanged', () => {
  const change = part('enter', 'Change Team to Mint', 'Team', 'Mint');
  const edit = (parent, keep) => interpret([change.source + ' and ' + keep.source], { parts: [change, keep] }, 'Local', parent);
  const kept = edit(samples, part('keep', 'keep the same Room'));
  assert.deepEqual(kept.revised, ['Enter Mint for Team', ...samples.draft.tasks.slice(1)]);
  const cancelForm = structuredClone(samples);
  cancelForm.draft.tasks.splice(2, 2, 'Choose Cancel', 'Stop when you return home');
  Object.assign(cancelForm.plan.steps[2], { control: { name: 'Cancel', role: 'button' }, check: 'home' });
  assert.deepEqual(edit(cancelForm, part('cancel', 'still cancel')).revised,
    ['Enter Mint for Team', ...cancelForm.draft.tasks.slice(1)]);
  for (const phrase of ['keep the same Team', 'keep the same Topic', 'still cancel']) {
    const result = edit(samples, part('keep', phrase));
    assert.equal(result.request, undefined);
    assert.equal(result.question.source, phrase);
  }
  const duplicate = structuredClone(samples);
  duplicate.plan.steps[1].control.name = 'Team';
  const unclear = interpret([change.source], { parts: [change] }, 'Local', duplicate);
  assert.equal(unclear.request, undefined);
  assert.match(unclear.question.text, /field/i);
});

test('a replacement may repeat its approved link presentation but cannot switch it or invent one', () => {
  const parent = approved(['Follow Catalog link', 'Stop when the page opens'],
    [['Catalog', 'click', 'destination', undefined, 'link', 'text']]);
  const source = 'Follow Workshop instead';
  const check = (kind, prior) => interpret([source], { parts: [part(kind, source, 'Workshop')] }, 'Public', prior);
  assert.deepEqual(check('textLink', parent).revised, ['Follow Workshop link', 'Stop when the page opens']);
  assert.ok(check('imageLink', parent).question);
  parent.plan.steps[0].presentation = 'image';
  assert.ok(check('textLink', parent).question);
  assert.ok(check('imageLink', parent).request);
  assert.equal(check('textLink').brief, undefined);
});

test('a count quoted with an item must match the entire approved noun phrase before extracting the number', () => {
  const revise = value => {
    const source = 'Use ' + value + ' instead';
    return interpret([source], { parts: [part('quantity', source, '', value)] }, 'Local', boxes, true);
  };
  for (const value of ['4 boxes', '4 packing boxes']) {
    const result = revise(value);
    assert.equal(result.parts[0].value, value);
    assert.equal(result.revised[0], 'Set quantity for Packing box to 4');
  }
  for (const value of ['4 gift boxes', '4 boxes or 5', '4 bags', '0 boxes', '1000 boxes']) {
    assert.equal(revise(value).request, undefined);
  }
});

test('a cart count cannot be offered by dropping another requested change', () => {
  const quantity = part('quantity', 'Use 4 boxes instead', 'boxes', '4');
  const extra = part('enter', 'Type Navy for Shade', 'Shade', 'Navy');
  for (const parts of [[quantity, extra], [extra, quantity], [quantity, part('quantity', 'Use 5 boxes', 'boxes', '5')]]) {
    const result = interpret(parts.map(p => p.source), { parts }, 'Local', boxes, true);
    assert.equal(result.request, undefined);
    assert.equal(result.revised, undefined);
    assert.equal(result.local, undefined);
    assert.equal(result.parts.length, 2);
    assert.match(result.question.text, /single quantity change/);
  }
});

test('a no-interaction rule ends at the requested link and survives interpretation and a destination edit', () => {
  const open = part('open', 'Open Winter catalog', 'Winter catalog');
  const stop = part('stop', 'Stop when the linked page opens');
  const rule = part('forbid', 'Do not interact with anything on that page');
  const parts = [open, stop, rule];
  const tasks = [parts.map(p => p.source).join('. ') + '.'];
  const first = interpret(tasks, { parts }, 'Public');
  assert.equal(first.brief, parts.map(p => p.source).join('\n'));
  assert.deepEqual(first.parts.map(p => p.source), parts.map(p => p.source));
  const route = requirements(first.brief);
  assert.deepEqual(route.forbid, ['Interact with anything on that page']);
  assert.equal(route.stop, stop.source);
  assert.deepEqual(route.actions.map(a => [a.kind, a.name]), [['link', 'Winter catalog']]);
  const parent = approved(route.tasks, [['Winter catalog', 'click', 'destination', undefined, 'link', 'text']]);
  const edit = part('link', 'Open Summer catalog instead', 'Summer catalog');
  const adapter = { recipient: { provider: 'Synthetic', model: 'test' }, encode: (_, context) => context };
  const preview = interpretation({ key: 'private-id', request: edit.source }, adapter, 'Public', parent);
  assert.ok(preview.body.constraints.includes('Prohibited action — Interact with anything on that page'));
  const changed = preview.check({ parts: [edit] });
  assert.deepEqual(changed.revised, ['Open Summer catalog', stop.source, rule.source]);
  assert.throws(() => interpret(tasks, { parts: [open, stop] }, 'Public'));
  const unclear = part('forbid', 'Never click anything');
  const question = interpret([open.source + '. ' + unclear.source], { parts: [open, unclear] }, 'Public');
  assert.equal(question.question.source, unclear.source);
  assert.equal(question.brief, undefined);
  for (const proposal of [[open, stop, { ...rule, kind: 'stop' }],
    [...parts, part('link', 'Follow Books', 'Books')],
    [open, part('forbid', 'Never click anything except Books')]]) {
    assert.equal(interpret(proposal.map(p => p.source), { parts: proposal }, 'Public').brief, undefined);
  }
});

test('only an unambiguous last link can own a destination restriction', () => {
  for (const ending of ['Stop on the destination page. Never use any controls on that page.',
    'Stop when the page loads. Do not click anything there.',
    'Do not interact with the linked page.', "Don't interact further.",
    'Never interact with the article. Stop when the article opens.',
    'Stop on the page and don’t interact with anything there.']) {
    const route = requirements('Follow Winter catalog. ' + ending);
    assert.equal(route.problem, undefined, ending);
    assert.equal(route.actions.length, 1);
    assert.equal(route.actions[0].kind, 'link');
    assert.equal(route.forbid.length, 1);
  }
  for (const brief of ['Open Winter catalog. Do not interact with the page. Follow Books.',
    'Never interact with that page. Open Winter catalog.',
    'Open Winter catalog and never click Books and open More.',
    'Open Winter catalog. Never click any controls unless you submit.',
    'Open Next. Stop at the review. Never interact with that page.',
    'Open Winter catalog button. Never interact with the destination.',
    'Open Winter catalog. Never click anything.',
    'Open Winter catalog. Never follow anything on some page.',
    'Open Winter catalog. Do not interact with that page except to submit.',
    'Open Winter catalog. Never activate controls on a different page.',
    'Open Winter catalog. Never interact with the page and open Books.',
    'Open Winter catalog. Stop at checkout. Never interact with the page.']) {
    assert.ok(requirements(brief).problem, brief);
  }
});
