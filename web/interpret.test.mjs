import assert from 'node:assert/strict';
import test from 'node:test';
import cards from '../references/evaluation/guest-v1/cards.json' with { type: 'json' };
import { interpret, interpretation } from './interpret.mjs';
import { SchemaMismatch } from './proposals.mjs';
import { confirmsHeading, requirements } from './intent.mjs';
import { revise } from './revision.mjs';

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

test('a suggestion cannot turn a focus, hover or checkbox requirement into navigation', () => {
  for (const source of ['Focus on Latest', 'Move focus to Latest', 'Hover over Latest',
    'Check the box for Latest', 'Please uncheck the box for Latest']) {
    const result = interpret([source], { parts: [part('link', source, 'Latest')] }, 'Public');
    assert.equal(result.brief, undefined, source);
    assert.match(result.parts[0].reason, /unavailable/);
    const ask = interpret([source], { parts: [part('askMethod', source)] }, 'Public');
    assert.equal(ask.question.source, source);
    assert.equal(ask.brief, undefined);
  }
  const ordinary = part('link', 'Open Focus', 'Focus');
  assert.ok(interpret([ordinary.source], { parts: [ordinary] }, 'Public').brief);
  for (const [source, target] of [['Toggle the Audio checkbox', 'Audio checkbox'],
    ['Select the checkbox for Audio', 'Audio'], ['Clear the check box for Audio', 'Audio'],
    ['Check the Audio box', 'Audio box']]) {
    const result = interpret([source], { parts: [part('link', source, target)] }, 'Public');
    assert.equal(result.brief, undefined);
    assert.match(result.parts[0].reason, /unavailable/);
  }
  for (const name of ['Audio', 'Box Office']) {
    const select = part('link', 'Select ' + name, name);
    assert.ok(interpret([select.source], { parts: [select] }, 'Public').brief);
  }
  const repeated = requirements('Open Focus. Focus heading appears.');
  assert.deepEqual(repeated.actions[1], { kind: 'unknown', path: 'step-2', line: 1, wording: 'Focus heading appears' });
  const split = [part('link', 'Focus', 'Focus'), part('link', 'on Latest', 'Latest')];
  const changed = interpret(['Focus on Latest'], { parts: split }, 'Public');
  assert.equal(changed.brief, undefined);
  assert.match(changed.blocked, /unavailable/);
  const scoped = part('link', 'Activate Stories under Community', 'Stories');
  assert.equal(interpret([scoped.source], { parts: [scoped] }, 'Public').brief, undefined);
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
    assert.throws(() => interpret([cards[id].brief], { parts: cases[id].brief }, 'Public', undefined, true), SchemaMismatch);
    // Check that the actions themselves are still blocked without a stopping clause.
    const parts = cases[id].brief.filter(part => part.kind !== 'stop');
    const result = interpret(parts.map(part => part.source), { parts }, 'Public', undefined, true);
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

test('the approved action distinguishes a link choice from a selection and a retained stop from a field', () => {
  const link = ['News', 'click', 'destination', undefined, 'link', 'text'];
  const stop = 'Stop when the heading matches the link name';
  const parent = approved(['Follow News link', stop, 'Never submit'], [link]);
  const change = 'Choose Events instead';
  const reminder = 'Keep the same stopping rule';
  const expected = ['Follow Events link', stop, 'Never submit'];
  for (const request of [change, 'Open Events instead. Keep the same stop', change + '. ' + reminder]) {
    assert.equal(revise(parent, request).brief, expected.join('\n'));
  }
  const selection = approved(['Change Topic to Music'], [['Topic', 'selectOption', 'value', 'Music', 'combobox']]);
  assert.equal(revise(selection, change).brief, 'Change Topic to Events');
  assert.throws(() => revise(selection, change + '. ' + reminder));
  assert.throws(() => revise(search, change));
  assert.throws(() => revise(approved(['Follow News link'], [link]), change + '. ' + reminder));
  const literal = approved(['Follow News link', 'Stop when the main heading reads “News”'], [link]);
  assert.throws(() => revise(literal, change + '. ' + reminder));
  const propose = (action, keep) => interpret([change + '. ' + keep], {
    parts: [action, part('keep', keep)],
  }, 'Public', parent);
  const action = part('link', change, 'Events');
  assert.deepEqual(propose(action, reminder).revised, expected);
  for (const bad of [part('select', change, '', 'Events'), part('imageLink', change, 'Events')]) {
    assert.equal(propose(bad, reminder).request, undefined);
  }
  for (const keep of ['Keep the same date', 'Keep the same stop unless asked', 'Keep the same stop and continue']) {
    const result = propose(action, keep);
    assert.equal(result.request, undefined);
    assert.match(result.question.text, /stopping rule/i);
  }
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

test('public link edits retain the approved check and can ask about it without proposing a new stop', () => {
  const original = 'Stop when its main heading appears';
  const parent = approved(['Follow News link', original], [['News', 'click', 'destination', undefined, 'link', 'text']]);
  const adapter = { recipient: { provider: 'Synthetic', model: 'test' },
    encode: (system, context, schema) => ({ system, context, kinds: schema.properties.parts.items.properties.kind.enum }) };
  const edit = part('link', 'Open Events instead', 'Events');
  const stop = 'Stop somewhere else';
  const data = { key: 'private-id', request: edit.source + '. ' + stop };
  const { body, check } = interpretation(data, adapter, 'Public', parent);
  assert.ok(body.context.constraints.includes(original));
  assert.ok(body.kinds.includes('askStop'));
  assert.deepEqual(body.kinds.filter(kind => kind.startsWith('stop')), []);
  assert.doesNotMatch(body.system, /then stop for|keep, stop/);
  assert.match(body.system, /use askStop/);
  assert.match(body.system, /use keep for an explicit reminder/i);
  for (const kind of ['stop', 'stopAtPage']) {
    assert.throws(() => check({ parts: [edit, part(kind, stop)] }), SchemaMismatch);
  }
  const result = check({ parts: [edit, part('askStop', stop)] });
  assert.equal(result.question.source, stop);
  assert.equal(result.question.text, 'Where should the journey end?');
  assert.equal(result.request, undefined);
  assert.equal(result.revised, undefined);
  const local = interpretation(data, adapter, 'Local', parent).body;
  assert.ok(local.kinds.includes('stop'));
  assert.match(local.system, /then stop for its new result/);
});

test('a no-interaction rule ends at the requested link and survives interpretation and a destination edit', () => {
  const open = part('open', 'Open Winter catalog', 'Winter catalog');
  const stop = part('stopAtPage', 'Stop when the linked page opens');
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
  for (const proposal of [[open, stop, { ...rule, kind: 'stopAtPage' }],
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

test('link stops bind arrival and the identifying heading to the last requested destination', () => {
  for (const stop of ['Stop when its main heading appears', 'Stop at the page heading',
    'Stop when the matching heading is visible', 'Stop on the linked page',
    'Stop once that page has loaded', 'Stop when it opens', 'Stop when the matching page heading is visible', 'Stop when you see the heading on the destination page',
    'Stop when the article page heading appears', 'Stop when the main heading appears on the next page',
    'Stop when the page’s main heading appears', 'Stop when the article heading is shown']) {
    const route = requirements('Open Library\nFollow Winter catalog\n' + stop + '. Never interact with that page.');
    assert.equal(route.problem, undefined, stop);
    assert.equal(route.stop, stop);
    assert.deepEqual(route.forbid, ['Interact with that page']);
    assert.deepEqual(route.actions.map(a => a.kind), ['open', 'link']);
    assert.equal(route.actions[0].endpoint, undefined);
    assert.ok(route.actions[1].endpoint, stop);
  }
  for (const stop of ['Stop when the Winter catalog heading appears', 'Stop on the page headed “Winter catalog”',
    'Stop when the page heading reads “Winter catalog”',
    'Stop when the main heading reads "Winter catalog"', 'Stop at the heading for Winter catalog']) {
    const route = requirements('Open Winter catalog. ' + stop + '. Do not click anything there.');
    assert.equal(route.problem, undefined, stop);
    assert.equal(route.actions[0].heading, 'Winter catalog', stop);
  }
});

test('an isolated generic stop must preserve the full heading, method and restrictions or ask about the original quote', () => {
  const open = part('link', 'Take me to Winter catalog', 'Winter catalog');
  const stop = part('stop', 'Finish once I see the heading “Winter catalog”', 'Winter catalog');
  const rule = part('forbid', 'Never interact with that page');
  function suggest(end) {
    const parts = [open, end, rule];
    return interpret([parts.map(p => p.source).join('. ')], { parts }, 'Local');
  }
  const proposal = suggest(stop);
  assert.equal(proposal.brief, 'Follow Winter catalog link\nStop once I see the heading “Winter catalog”\nNever interact with that page');
  assert.equal(requirements(proposal.brief).actions[0].heading, 'Winter catalog');
  assert.equal(suggest({ ...stop, target: 'Winter' }).brief, undefined);
  assert.equal(suggest({ ...stop, target: 'heading' }).brief, undefined);
  assert.throws(() => suggest({ ...stop, target: 'Summer catalog' }));
  const natural = suggest(part('stop', 'I’m done when its main heading appears'));
  assert.equal(natural.parts[1].source, 'I’m done when its main heading appears');
  assert.equal(natural.parts[1].wording, 'Stop when its main heading appears');
  assert.ok(natural.brief);
  const mismatch = part('stop', 'Stop when the Spring catalog heading appears', 'Spring catalog');
  const clarify = suggest(mismatch);
  assert.equal(clarify.brief, undefined);
  assert.equal(clarify.question.source, mismatch.source);
  assert.equal(clarify.question.offset, open.source.length + 2);
  assert.equal(suggest(part('stop', 'Stop when the main heading appears and click More')).brief, undefined);
  assert.equal(suggest(part('stop', 'Stop when the heading appears or the dialog closes')).brief, undefined);
});

test('destination checks never weaken a conflicting name, compound outcome, missing link or extra action', () => {
  for (const stop of ['Stop when the Winter heading appears', 'Stop at the Spring catalog heading',
    'Stop when the heading for the first page is visible', 'Stop when the second heading appears',
    'Stop when the browser title changes', 'Stop when the heading appears unless a menu opens',
    'Stop when the main heading and price appear', 'Stop when the heading appears. Open More']) {
    const route = requirements('Follow Winter catalog\n' + stop + '\nNever interact with that page');
    assert.equal(route.problem, 'stop', stop);
    assert.equal(route.problemLine, 2);
  }
  assert.ok(requirements('Open Library button\nStop when its main heading appears').problem);
  assert.ok(requirements('Stop at the page heading\nOpen Winter catalog').problem);
});

test('matching the link name is stricter than recognizing its subject and follows an edit', () => {
  const open = 'Follow Read atlas link';
  const stop = 'Stop when the page heading matches the link name';
  const rule = 'Never interact with the destination';
  const parent = approved([open, stop, rule], [['Read atlas', 'click', 'destination', undefined, 'link', 'text']]);
  const edit = part('link', 'Open Read maps instead', 'Read maps');
  const result = interpret([edit.source], { parts: [edit] }, 'Public', parent);
  assert.deepEqual(result.revised, ['Follow Read maps link', stop, rule]);
  const step = { check: 'destination', control: { name: 'Read maps' } };
  const [arrival] = requirements('Follow Read maps link. Stop when its main heading appears.').actions;
  assert.equal(arrival.endpoint, 'heading');
  assert.equal(confirmsHeading('Maps', arrival, step), true);
  assert.equal(confirmsHeading('Page unavailable', arrival, step), false);
  assert.equal(confirmsHeading('Map prices', arrival, step), false);
  const [intent] = requirements(result.revised.join('\n')).actions;
  assert.equal(confirmsHeading('Read maps', intent, step), true);
  assert.equal(confirmsHeading('Maps', intent, step), false);
  assert.equal(confirmsHeading('Read atlas', intent, step), false);
  assert.equal(confirmsHeading('Read maps heading', intent, step), false);
});

test('structured stops bind unfamiliar wording to the final link without inventing a heading', () => {
  const link = part('link', 'Follow Read atlas', 'Read atlas');
  const rule = part('forbid', 'Never interact with that page');
  for (const [stop, endpoint, exact] of [
    [part('stopAtPage', "Once I land on the linked page I'm done"), 'page', false],
    [part('stopAtHeading', 'Finish with the main heading of that page in view'), 'heading', false],
    [part('stopAtHeading', 'I’m all set once I can spot the new page’s H1'), 'heading', false],
    [part('stopAtPage', 'Wrap things up as soon as the destination page appears'), 'page', false],
    [part('stopAtPage', 'Finish once its demo page loads'), 'page', false],
    [part('stopAtPage', 'Finish once its demo page loads.'), 'page', false],
    [part('stopAtPage', 'I’m done when its landing page appears!'), 'page', false],
    [part('stopAtPage', 'I’m all set when that example page comes into view'), 'page', false],
    [part('stopAtPage', 'End at that link’s destination'), 'page', false],
    [part('stopAtPage', 'Please finish the journey upon arrival at its linked page'), 'page', false],
    [part('stopAtPage', 'I’m finished when its destination page is in view'), 'page', false],
    [part('stopAtPage', 'As soon as I reach its landing page, I’m done'), 'page', false],
    [part('stopAtLinkHeading', 'End with a heading identical to the link text'), 'heading', true],
    [part('stopAtNamedHeading', 'Finish with “Read atlas” as the main heading', 'Read atlas'), 'heading', true],
  ]) {
    const parts = [link, stop, rule];
    const tasks = parts.map(p => p.source);
    const local = requirements(tasks.join('\n'));
    assert.ok(local.problem || !local.stop);
    const result = interpret(tasks, { parts }, 'Public');
    assert.ok(result.brief, JSON.stringify(result));
    assert.equal(result.parts[1].source, stop.source);
    const route = requirements(result.brief);
    assert.equal(route.problem, undefined);
    assert.equal(route.actions.length, 1);
    assert.deepEqual(route.forbid, ['Interact with that page']);
    const [intent] = route.actions;
    assert.equal(intent.endpoint, endpoint);
    const step = { check: 'destination', control: { name: 'Read atlas' } };
    assert.equal(confirmsHeading('Read atlas', intent, step), true);
    assert.equal(confirmsHeading('Atlas', intent, step), !exact);
    assert.equal(confirmsHeading('Maps', intent, step), false);
    const parent = approved(route.tasks, [['Read atlas', 'click', 'destination', undefined, 'link', 'text']]);
    const edit = part('link', 'Open Read maps instead', 'Read maps');
    const changed = interpret([edit.source], { parts: [edit] }, 'Public', parent);
    const next = requirements(changed.revised.join('\n'));
    assert.deepEqual(next.forbid, route.forbid);
    assert.deepEqual(next.actions[0], { ...intent, name: 'Read maps', wording: 'Follow Read maps link',
      ...(intent.heading && { heading: 'Read maps' }) });
  }
});

test('a page reference cannot stand in for a more specific or uncertain requirement', () => {
  const link = part('link', 'Follow Read atlas', 'Read atlas');
  const rule = part('forbid', 'Never interact with that page');
  for (const source of [
    'Finish on its Maps page', 'Finish on the Read atlas page', 'Finish on its guide page',
    'Stop on the details page', 'Stop once its demo page has a heading', 'Stop when its page heading matches the link name',
    'Finish when the page says “Atlas archive”', 'Finish when the page has loaded the map',
    'Stop on the page for Summer', 'Stop when the map appears on the page', 'End on the page with the schedule',
    'Finish when the new page shows prices', 'Finish on its page without images',
    'Stop once its page loads and choose More', 'Stop when the page loads then scroll down',
    'Stop on its page unless the guide appears', 'Finish before the page opens', 'Finish if the page loads',
    'Stop on that page or its destination', 'Stop on the page after the next page', 'Finish on its previous page',
    'Stop somewhere', 'Do not interact with that page', 'Finish on the Finish page', 'Stop on the Journey page',
    'Stop on Finish page', 'Stop on View page', 'End at Done page',
    'Finish once its demo page loads. Open Help', 'Stop on its page; wait for the map',
    'Finish on its page. View', 'Stop when its main heading appears.',
    'End on the page with my task', 'Stop on the page after the task is done',
  ]) {
    const stop = part('stopAtPage', source);
    const task = [link.source, source, rule.source].join('. ');
    const result = interpret([task], { parts: [link, stop, rule] }, 'Public');
    assert.equal(result.brief, undefined, source);
    assert.deepEqual(result.question, { source, offset: link.source.length + 2, line: 1,
      text: 'Where should the journey end?' }, source);
  }
});

test('structured checks preserve recognized arrival wording and cannot relax a known heading', () => {
  const link = part('link', 'Follow Read atlas link', 'Read atlas');
  const suggest = stop => interpret([link.source, stop.source], { parts: [link, stop] }, 'Public');
  for (const stop of [part('stopAtPage', 'Stop when it opens'),
    part('stopAtHeading', 'Stop when the main heading appears on the next page'),
    part('stopAtNamedHeading', 'Stop when the main heading reads Read atlas', 'Read atlas'),
    part('stopAtLinkHeading', 'Stop when the heading matches the link name')]) {
    const result = suggest(stop);
    assert.ok(result.brief, stop.source);
    assert.deepEqual(requirements(result.brief).actions, requirements(link.source + '\n' + stop.source).actions);
  }
  for (const stop of [part('stopAtPage', 'Stop when the heading matches the link name'),
    part('stopAtHeading', 'Stop at the heading for Read atlas'),
    part('stopAtHeading', 'Stop when the heading for Maps on the linked page appears')]) {
    assert.equal(suggest(stop).question?.source, stop.source);
  }
});

test('a structured check cannot hide a name, another result, an action or a restriction', () => {
  const link = part('link', 'Follow Read atlas', 'Read atlas');
  for (const stop of [
    part('stopAtHeading', 'Stop when the main heading reads “Read atlas”'),
    part('stopAtHeading', 'Finish with “Maps” as the main heading'),
    part('stopAtNamedHeading', 'Finish with the Read atlas supplement heading in view', 'Read atlas'),
    part('stopAtNamedHeading', 'End at the Maps heading', 'Maps'),
    part('stopAtPage', 'Stop when the heading matches the link name'),
    part('stopAtHeading', 'End with the heading matching the full link name'),
    part('stopAtLinkHeading', 'Stop when its main heading appears'),
    part('stopAtHeading', 'Stop at the second heading'),
    part('stopAtHeading', 'Finish with the main heading and price in view'),
    part('stopAtPage', 'Stop before the page loads'),
    part('stopAtPage', 'Stop on the page unless an alert appears'),
    part('stopAtHeading', 'Stop when the heading appears or the dialog closes'),
    part('stopAtHeading', 'When the heading appears click More'),
    part('stopAtHeading', 'Never interact with the heading'),
    part('stopAtHeading', 'Stop when the Spring catalog heading appears'),
    part('stopAtHeading', 'Stop when the heading is Read atlas'),
    part('stopAtHeading', 'Stop when the main heading is Maps'),
    part('stopAtPage', 'Stop on the Read atlas page'),
    part('stopAtPage', 'Stop on the Maps page'),
    part('stopAtHeading', 'Stop at the heading for the spring schedule'),
    part('stopAtHeading', 'Stop with the heading for Maps in view'),
    part('stopAtPage', 'Stop when the dialog opens on the page'),
    part('stopAtHeading', 'Stop when the main heading disappears'),
    part('stopAtLinkHeading', 'End when the heading partially matches the link text'),
    part('stopAtPage', 'Stop somewhere'),
  ]) {
    const result = interpret([link.source, stop.source], { parts: [link, stop] }, 'Public');
    assert.equal(result.brief, undefined, stop.source);
    assert.equal(result.question?.source, stop.source, stop.source);
  }
  const stop = part('stopAtHeading', 'Finish with the main heading in view');
  const parent = approved([link.source], [['Read atlas', 'click', 'destination', undefined, 'link', 'text']]);
  assert.throws(() => interpret([stop.source], { parts: [stop] }, 'Public', parent));
  for (const parts of [[stop, link], [link, stop, link], [link, stop, stop],
    [part('button', 'Click Details button', 'Details'), stop]]) {
    assert.equal(interpret(parts.map(p => p.source), { parts }, 'Local').brief, undefined);
  }
  for (const invalid of [{ ...stop, selector: 'h1' }, { ...stop, kind: 'stopAtSelector' },
    { ...stop, target: 'heading' }, { ...stop, value: 'in view' }, { ...stop, kind: 'stopAtNamedHeading' }]) {
    assert.throws(() => interpret([link.source, stop.source], { parts: [link, invalid] }, 'Public'));
  }
});

test('a distinct heading needs the entire author-quoted label and stays fixed when the link changes', () => {
  const link = part('link', 'Follow Read atlas', 'Read atlas');
  const check = source => interpret([link.source, source], {
    parts: [link, part('stopAtNamedHeading', source, 'Atlas archive')],
  }, 'Public');
  for (const source of ['Finish with “Atlas archive” as the main heading',
    'Stop when the main heading reads "Atlas archive"']) {
    const result = check(source);
    assert.ok(result.brief, source);
    const route = requirements(result.brief);
    assert.equal(route.actions[0].name, 'Read atlas');
    assert.equal(route.actions[0].heading, 'Atlas archive');
    const parent = approved(route.tasks, [['Read atlas', 'click', 'destination', undefined, 'link', 'text']]);
    const edit = part('link', 'Open Maps instead', 'Maps');
    const next = interpret([edit.source], { parts: [edit] }, 'Public', parent);
    assert.deepEqual(next.revised, ['Follow Maps link', 'Stop when the main heading reads “Atlas archive”']);
  }
  for (const source of ['Stop when the heading reads Atlas archive', 'Finish with “Atlas archive today” as its heading',
    'End with the heading “Atlas archive” or “Maps”']) {
    assert.equal(check(source).brief, undefined, source);
  }
});
