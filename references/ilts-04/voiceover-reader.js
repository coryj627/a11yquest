// Guidepup exposes the cursor and phrase separately. While a menu is open the
// cursor can stay on the original popup even as the spoken highlight changes.
export const limits = { heading: 16, button: 10, popUpButton: 8, menuItem: 6 };
export class Interruption extends Error {}
export function stop(reason) { throw new Interruption(reason); }

function topicValue(item, state) {
  const match = /^(.+?) Topic(?: Topic)? menu pop up (collapsed|expanded) button$/i.exec(item);
  return match?.[2] === state ? match[1] : '';
}

export function createReader(initial, command) {
  let current = initial;
  let target;

  async function move(input, strategy, action, value) {
    current = await command(input, strategy, action, value);
  }

  async function find(role, name) {
    const opening = name === 'Pitch a storm story';
    const input = { heading: 'nextHeading', button: 'next', popUpButton: 'Tab', menuItem: 'ArrowDown' }[role];
    // Identical cues can belong to distinct items. Bound moves instead.
    for (let count = 0; count <= limits[role]; count++) {
      const { item, phrase } = current;
      const cue = item || phrase;
      if (!cue) stop('No reader cue during ' + role + ' search');
      if (/^end of (web content|dialog|menu)\b/i.test(phrase)) stop('Left the search area');
      if (role === 'heading' && cue.startsWith(name + ' heading level ')) return;
      if (role === 'button' && cue === name + ' button') {
        target = name;
        return;
      }
      if (role === 'button' && opening && count && /heading level/i.test(cue)) {
        stop('Left the journal section');
      }
      if (role === 'popUpButton' && /\bTopic\b.*pop up/i.test(cue)) {
        target = name;
        return topicValue(cue, 'collapsed');
      }
      if (role === 'menuItem') {
        if (!topicValue(item, 'expanded')) stop('Could not establish the open Topic menu');
        if (phrase === name || phrase.startsWith(name + ' menu item (')) {
          target = name;
          return;
        }
        if (!phrase) stop('No menu highlight reported');
      }
      if (count < limits[role]) await move(input, 'find ' + name);
    }
    stop('Search limit reached for ' + name);
  }

  return {
    find, stop,
    async activate() {
      if (!target) stop('No confirmed action target');
      const name = target;
      target = undefined;
      const before = name === 'Topic' ? topicValue(current.item || current.phrase, 'collapsed') : undefined;
      await move('act', 'activate ' + name, name, before);
    },
    async confirmDialog(name) {
      const entered = () => current.phrase.includes(name + ' dialog');
      if (!entered()) await move('describeItem', 'check dialog context');
      if (!entered()) stop('No named dialog announced');
    },
    async readTopic() {
      await move('describeItem', 'verify committed selection');
      return topicValue(current.item, 'collapsed');
    },
  };
}
