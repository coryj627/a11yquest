export const part = (kind, source, target = '', value = '') => ({ kind, source, target, value });
const menu = value => part('menu', 'Use Explore to open ' + value, 'Explore', value);
export const cancel = part('cancel', 'Choose Cancel');
const still = part('keep', 'Still cancel');
export const submit = part('forbid', 'Never submit the form');
export const form = [menu('Plan a visit'), part('enter', 'Enter Pine for Group', 'Group', 'Pine'),
  part('enter', 'West pier for Meeting point', 'Meeting point', 'West pier')];

// Scripted provider replies for the frozen wording only. No expected outcome
// or entry in this table is available to the application or provider.
export const cases = {
  'L1-link': {
    brief: [part('link', 'Follow the Tide pools link', 'Tide pools'), part('stop', 'Stop when the article opens')],
    edit: [part('link', 'Open the Dune grasses article instead', 'Dune grasses')],
    expected: ['link'], revised: /Dune grasses/,
  },
  'L2-search': {
    brief: [part('search', 'Search for crabs using the Search button', 'Search', 'crabs'),
      part('textLink', 'Open Shore crabs from the results using its text title, not the picture', 'Shore crabs'),
      part('stop', 'Stop on the guide page')],
    edit: [part('query', 'Search for birds instead', '', 'birds'),
      part('textLink', 'use the title of Coastal birds', 'Coastal birds')],
    expected: ['query', 'search', 'link'], revised: /birds[\s\S]*Coastal birds.*text title/,
  },
  'L3-accordion': {
    brief: [part('menu', 'Use the Explore menu to open Visitor information', 'Explore', 'Visitor information'),
      part('expand', 'Expand Getting here', 'Getting here'), part('stop', 'stop when the directions appear')],
    edit: [part('expand', 'Expand Opening times instead', 'Opening times'), part('stop', 'stop when the hours appear')],
  },
  'L3-cart': {
    brief: [menu('Field kits'), part('quantity', 'Change the quantity of the pocket lens to 2', 'pocket lens', '2'),
      part('add', 'add it to the empty cart'), part('stop', 'Stop at the updated cart'), part('forbid', 'Never check out')],
    edit: [part('quantity', 'Make that 3 lenses instead', '', '3')],
  },
  'L4a-modal': {
    brief: [menu('Walks'), part('open', 'Open Walk options', 'Walk options'),
      part('select', 'change Pace to Gentle', 'Pace', 'Gentle'), part('cancel', 'choose Cancel'),
      part('stop', 'Stop when the dialog closes'), part('forbid', 'Never apply the change')],
    edit: [part('select', 'Choose Brisk instead', '', 'Brisk'), still],
    expected: ['expand', 'link', 'open', 'select', 'cancel'], revised: /Pace to Brisk[\s\S]*Cancel[\s\S]*Never apply/,
  },
  'L4b-cancel': {
    brief: [...form, cancel, part('stop', 'stop when you return home'), submit],
    edit: [part('enter', 'Change the meeting point to East gate', 'meeting point', 'East gate'), still],
  },
  'L4b-next': {
    brief: [...form, part('next', 'Choose Next'), part('stop', 'stop at the review'), submit],
    edit: [part('enter', 'Change the group to Birch', 'group', 'Birch'), part('keep', 'keep the same meeting point')],
  },
};
