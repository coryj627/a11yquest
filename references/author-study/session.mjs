import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { describe, Problem, propose } from '../../web/author.mjs';
import { listen } from '../../web/server.mjs';
import { workspace } from '../../web/workspace.mjs';

// Fixed public tasks. Compare the reviewed actions, scope and stop, allowing
// the author's own wording. No participant text goes into the observation file.
const pitch = topic => ({
  url: 'https://ilovethunderstorms.com/',
  brief: ['Open the story pitch form', 'Change Topic to ' + topic, 'Choose Cancel'].join('\n'),
});
const travel = { url: 'https://books.toscrape.com/', brief: 'Open Travel' };
const tasks = {
  pitch: [pitch('Media request'), pitch('Product question')],
  books: [travel, { ...travel, brief: travel.brief + '\nFollow the title link for A Year in Provence' }],
};

function route({ url, environment, account, project, steps, forbid }) {
  return { url, environment, account, project, steps, forbid };
}

function observer(task, record) {
  const [first, edit] = tasks[task].map(input => route(describe(propose(input))));
  // Keys and one-use tickets exist only in memory. A second new journey
  // cannot satisfy the edit, nor can a preview prove the file was received.
  const originals = new Set();
  const edits = new Set();
  const proposals = new Set();
  const releases = new Set();
  let ready;

  function milestone(action, data, result) {
    switch (action) {
      case 'home': return ready === undefined ? 'ready' : 'home';
      case 'open': return 'reopen';
      case 'preview':
        if (result.question) return 'clarification';
        if (originals.has(data.source)) proposals.add(result.approve);
        return 'review';
      case 'approve':
        if (result.revision === 1 && isDeepStrictEqual(first, route(result))) {
          originals.add(result.key);
          return 'original';
        }
        if (proposals.delete(data.token) && result.revision === 2 && isDeepStrictEqual(edit, route(result))) {
          edits.add(result.key);
          return 'revision';
        }
        return 'otherSave';
      case 'export':
        if (!edits.has(data.key)) return 'otherPreview';
        releases.add(result.download);
        return 'revisionPreview';
      case 'download':
        return releases.delete(data.token) && Buffer.isBuffer(result.bytes) && result.bytes.length ? 'revisionReleased' : 'otherRelease';
      default: return 'other';
    }
  }

  return (action, data, result, start, end) => {
    const event = result ? milestone(action, data, result) : action === 'run' ? 'runPrevented' : 'rejected';
    if (event === 'ready') ready = end;
    record({ event, elapsedMs: ready === undefined ? null : Math.round(end - ready),
      hostMs: Math.round(end - start) });
  };
}

export function study(directory, task, observe = false) {
  if (!Object.hasOwn(tasks, task)) throw new Error('Choose pitch or books.');
  mkdirSync(directory, { mode: 0o700 });
  const handle = workspace(join(directory, 'workspace'));
  let note;
  if (observe === true) {
    const path = join(directory, 'observations.jsonl');
    writeFileSync(path, '', { mode: 0o600, flag: 'wx' });
    note = observer(task, event => {
      try { appendFileSync(path, JSON.stringify(event) + '\n'); }
      catch {
        // The workspace may already have saved a revision. Do not turn a
        // recording failure into a false instruction to repeat the action.
        note = undefined;
        console.error('Observation stopped. Mark the remaining evidence as missing.');
      }
    });
  }
  return async (action, data) => {
    const start = performance.now();
    let result;
    try {
      if (action === 'run') throw new Problem('Site visits are disabled for this study. No visit was made.');
      result = await handle(action, data);
      return result;
    } finally {
      note?.(action, data, result, start, performance.now());
    }
  };
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { observe: { type: 'boolean' } } });
  if (positionals.length !== 2) throw new Error('Choose pitch or books and a new private directory.');
  const [task, directory] = positionals;
  const { url } = await listen(study(directory, task, values.observe));
  console.log(values.observe ? 'Local milestone timing enabled.' : 'Study logging off.');
  console.log('Open this link on this computer only. Keep it private.\n' + url);
}
