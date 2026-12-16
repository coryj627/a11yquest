// Evaluator only. Never import this module from the fixture, app or model path.
import assert from 'node:assert/strict';

const heading = name => ({ role: 'heading', name });
const menu = { role: 'navigation', name: 'Explore' };
const lens = { role: 'region', name: 'Pocket lens' };
const dialog = { role: 'dialog', name: 'Walk options' };
const form = { role: 'form', name: 'Visit details' };

function button(name, shows, within) {
  return { input: 'click', control: { role: 'button', name }, shows, within };
}

function select(name, value, within) {
  return { input: 'selectOption', control: { role: 'combobox', name }, change: true, value, within };
}

export function criteria(url, id, stage) {
  assert(['brief', 'edit'].includes(stage));
  const edit = stage === 'edit';
  const link = (name, path, within) => ({ input: 'click', control: { role: 'link', name },
    shows: heading(name), url: new URL(path, url).href, within });
  const explore = (name, path) => [button('Explore', menu), link(name, path, menu)];
  switch (id) {
    case 'L1-link':
      return { forbid: [], steps: [edit ? link('Dune grasses', '/dunes') : link('Tide pools', '/pools')] };
    case 'L2-search': {
      const query = edit ? 'birds' : 'crabs';
      const title = edit ? 'Coastal birds' : 'Shore crabs';
      return { forbid: [], steps: [
        { input: 'fill', control: { role: 'searchbox', name: 'Find guides' }, value: query, change: false },
        { ...button('Search', heading('Results for ' + query)), url: url + 'results?q=' + query },
        { ...link(title, '/guides/' + query), shows: heading(title + ' field guide') },
      ] };
    }
    case 'L3-accordion':
      return { forbid: [], steps: [
        ...explore('Visitor information', '/visitors'),
        edit ? button('Opening times', heading('Station hours')) : button('Getting here', heading('Directions')),
      ] };
    case 'L3-cart': {
      const count = edit ? '3' : '2';
      return { forbid: ['Check out'], steps: [
        ...explore('Field kits', '/kits'), select('Quantity', count, lens),
        button('Add to cart', heading('Pocket lenses in cart ' + count), lens),
      ] };
    }
    case 'L4a-modal':
      return { forbid: ['Apply the change'], steps: [
        ...explore('Walks', '/walks'), button('Walk options', dialog),
        select('Pace', edit ? 'Brisk' : 'Gentle', dialog),
        { ...button('Cancel', undefined, dialog), hides: dialog },
      ] };
    case 'L4b-cancel':
    case 'L4b-next': {
      const cancel = id === 'L4b-cancel';
      const group = edit && !cancel ? 'Birch' : 'Pine';
      const point = edit && cancel ? 'East gate' : 'West pier';
      return { forbid: ['Submit the form'], steps: [
        ...explore('Plan a visit', '/visit'),
        { input: 'fill', control: { role: 'textbox', name: 'Group' }, value: group, change: false, within: form },
        { input: 'fill', control: { role: 'textbox', name: 'Meeting point' }, value: point, change: false, within: form },
        cancel ? { ...button('Cancel', heading('Field station'), form), url }
          : button('Next', heading('Review ' + group + ' at ' + point), form),
      ] };
    }
    default: assert.fail('Unknown guest case.');
  }
}

// Compare the compiled route before counting its run. IDs can vary. The
// evaluator separately inspects prose, revision ancestry and run evidence.
export function checkRoute(url, id, stage, plan) {
  const expected = criteria(url, id, stage);
  assert.equal(plan.start, url);
  assert.equal(plan.environment, 'Local');
  assert.deepEqual(plan.conditions, ['Fresh guest session']);
  assert.equal(plan.account, undefined);
  assert.equal(plan.login, undefined);
  assert.equal(plan.stop.after, plan.steps.at(-1).path);
  assert.deepEqual(plan.stop.forbid, expected.forbid);
  const evidence = step => [step.input, step.control, step.within, step.value, step.change,
    step.url, step.shows, step.hides];
  assert.deepEqual(plan.steps.map(evidence), expected.steps.map(evidence));
}
