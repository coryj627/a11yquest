// Only an operator supplies observed actions. A line in the brief cannot add a
// control, change a destination or grant permission. See docs/plans/specs/web-authoring.md.
import { readFileSync } from 'node:fs';

const examples = JSON.parse(readFileSync(new URL('../references/evaluation/briefs.json', import.meta.url)));
const dialog = { role: 'dialog', name: 'Pitch a storm story' };
// Whole phrases for the two observed buttons only. Keep other sites and
// controls on their own prepared labels and aliases.
const activation = ['Activate', 'Click', 'Press'];
export const pitch = {
  exportLabel: 'story-pitch',
  name: 'Story pitch', url: 'https://ilovethunderstorms.com/', forbid: ['Submit a pitch'],
  example: examples.pitch.tasks,
  actions: [
    { id: 'open', label: 'Open the story pitch form',
      aliases: [dialog.name, 'Open the pitch form', ...activation.flatMap(verb =>
        [verb + ' ' + dialog.name, verb + ' the pitch button', verb + ' the story pitch button'])],
      control: { role: 'button', name: dialog.name }, shows: dialog, outcome: 'The story pitch dialog opens.' },
    ...['Media request', 'Product question', 'Sponsorship'].map(value => ({
      id: 'topic', after: 'open', label: 'Change Topic to ' + value, aliases: [value, 'Select ' + value],
      action: 'Change selection', value, control: { role: 'combobox', name: 'Topic' }, within: dialog,
      outcome: 'The selected topic changes to ' + value + '.' })),
    { id: 'cancel', after: 'topic', label: 'Choose Cancel',
      aliases: ['Cancel', 'Choose Cancel. Stop when the form closes',
        ...activation.flatMap(verb => [verb + ' Cancel', verb + ' the Cancel button'])],
      control: { role: 'button', name: 'Cancel' }, within: dialog, hides: dialog, outcome: 'The dialog closes.' },
  ],
};

const catalog = {
  exportLabel: 'book-search',
  name: 'Book search', url: 'https://books.toscrape.com/', forbid: ['Add anything to the basket'],
  example: ['Open Travel', 'Follow the title link for A Year in Provence'],
  actions: [
    { id: 'travel', label: 'Open Travel', aliases: ['Travel', examples.catalog.tasks[0]],
      control: { role: 'link', name: 'Travel' }, shows: { role: 'heading', name: 'Travel' },
      url: 'https://books.toscrape.com/catalogue/category/books/travel_2/index.html',
      outcome: 'The Travel heading appears.' },
    { id: 'book', after: 'travel', label: 'Follow the title link for A Year in Provence',
      aliases: ['A Year in Provence ...', examples.catalog.tasks[1]],
      control: { role: 'link', name: 'A Year in Provence ...' },
      url: 'https://books.toscrape.com/catalogue/a-year-in-provence-provence-1_421/index.html',
      shows: { role: 'heading', name: 'A Year in Provence (Provence #1)' },
      outcome: 'The book page opens with the heading “A Year in Provence (Provence #1)”.' },
  ],
};

export const sites = [pitch, catalog];
