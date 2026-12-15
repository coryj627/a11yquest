// Guidepup NVDA itemText() aliases lastSpokenPhrase(). Use speech for
// discovery and mark the separate cursor channel unavailable in the host.
export const limits = { heading: 16, button: 10, comboBox: 8, option: 6 };
export class Interruption extends Error {}
export function stop(reason) { throw new Interruption(reason); }

function closedTopic(phrase) {
  return /(?:^|[.,] )Topic, combo box, ([^,]+), (?:focused, )?collapsed(?:[.,]|$)/.exec(phrase)?.[1];
}

export function createReader(initial, command) {
  let phrase = initial;
  let target;

  async function move(input, strategy, action) {
    target = undefined;
    phrase = await command(input, strategy, action);
  }

  async function find(role, name) {
    const input = { heading: 'nextHeading', button: 'Tab', comboBox: 'Tab', option: 'ArrowDown' }[role];
    target = undefined;
    // A cold start can miss the first announcement. Ask for the current
    // focus once before navigating, preserving the missing load observation.
    if (role === 'heading' && !phrase) await move('reportCurrentFocus', 'check initial context');
    for (let count = 0; count <= limits[role]; count++) {
      if (!phrase) stop('Missing NVDA cue during ' + role + ' search');
      if (/^no next heading|^out of dialog/i.test(phrase)) stop('Left the search area');
      // A dialog announcement can include the whole form. Its contents are
      // not evidence of the currently focused control.
      const current = phrase.split('. ').at(-1);
      const parts = current.split(', ');
      if (role === 'heading' && parts.includes(name) && parts.includes('heading')) return;
      if (role === 'button' && name === 'Pitch a storm story' && count && parts.includes('heading')) {
        stop('Left the journal entry');
      }
      const button = name + ', button';
      if (role === 'button' && (current === button || current.endsWith(', region, ' + button))) {
        target = { role, name };
        return;
      }
      if (role === 'comboBox' && parts.includes('Topic') && parts.includes('combo box')) {
        const value = closedTopic(current);
        if (value) target = { role, name, value };
        return value;
      }
      if (role === 'option') {
        const match = /^(.+?), (?:not selected, )?(\d+) of (\d+)$/.exec(current);
        if (!match) stop('Unclear NVDA list position');
        if (match[1] === name) {
          target = { role, name };
          return;
        }
        if (match[2] === match[3]) stop('Reached the last option');
      }
      if (count < limits[role]) await move(input, 'find ' + name);
    }
    stop('Search limit reached for ' + name);
  }

  async function act(role, input) {
    if (target?.role !== role) stop('No confirmed ' + role);
    await move(input, 'activate ' + target.name, target);
  }

  return {
    find, stop,
    activate: () => act('button', 'Enter'),
    async confirmDialog(name) {
      const entered = () => phrase.split('. ').some(part => part.startsWith(name + ', dialog'));
      if (!entered()) await move('reportCurrentFocus', 'check dialog context');
      if (!entered()) stop('No named dialog announced');
    },
    async openList() {
      await act('comboBox', 'Alt+ArrowDown');
      if (!/\bexpanded\b/.test(phrase)) stop('NVDA did not report an expanded list');
    },
    commit: () => act('option', 'Enter'),
    async readTopic() {
      await move('reportCurrentFocus', 'verify committed selection');
      return closedTopic(phrase);
    },
  };
}
