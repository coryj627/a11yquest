import { hash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { finalize, verify } from '../skills/a11yquest-interview/scripts/review.mjs';
import { compile } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { changes, describe, Problem, propose } from './author.mjs';
import { bundle, payload, run, write } from './artifacts.mjs';
import { sites } from './sites.mjs';
import { discovery } from './discovery.mjs';
import { proposals } from './proposals.mjs';
import { anthropic } from './anthropic.mjs';

const read = path => JSON.parse(readFileSync(path));
const fingerprint = revision => hash('sha256', payload(revision)['replay.json']);
const expired = 'This choice expired. Reopen the saved journey or review your brief again.';

export function workspace(root, { prepared = sites, project, bindings, provider, allowDiscovery = false } = {}) {
  mkdirSync(root, { mode: 0o700, recursive: true });
  const stat = lstatSync(root);
  if (!stat.isDirectory() || (process.platform !== 'win32' && (stat.mode & 0o077))) {
    throw new Error('Choose a private folder accessible only to the operator.');
  }
  const saved = new Map();
  const tickets = new Map();
  const running = new Map();
  const suggestions = allowDiscovery && proposals(root, () => anthropic(provider, root));
  const visits = allowDiscovery && discovery(root, prepared, suggestions.update);
  for (const entry of readdirSync(root)) {
    if (!/^j-[a-f0-9]{8}x?[a-f0-9]{8}-\d+\.json$/.test(entry)) continue;
    const record = read(join(root, entry));
    verify(record.reviewed);
    const { id, revision } = record.reviewed.draft.definition.journey;
    if (record.key !== record.reviewed.review.key || !isDeepStrictEqual(record.draft, record.reviewed.draft) ||
        entry !== id + '-' + revision + '.json') throw new Error('Restore the original local review.');
    saved.set(record.key, record);
  }

  function ticket(action, data) {
    const token = randomUUID();
    if (tickets.size >= 64) tickets.delete(tickets.keys().next().value);
    tickets.set(token, { action, data, until: Date.now() + 30 * 60_000 });
    return token;
  }

  function consume(action, token) {
    const item = tickets.get(token);
    if (item?.action !== action || Date.now() > item.until) throw new Problem(expired);
    tickets.delete(token);
    return item.data;
  }

  function lookup(key) {
    const record = saved.get(key);
    if (!record) throw new Problem(expired);
    return record;
  }

  function attempts(key) {
    const path = join(root, lookup(key).key);
    return readdirSync(path).filter(n => /^\d+-(browser|reader)$/.test(n)).sort().map(name => {
      const dir = join(path, name);
      try { return read(join(dir, 'summary.json')); }
      catch { return { target: name.split('-')[1], outcome: running.get(key) === dir ? 'running' : 'unknown' }; }
    });
  }

  function check(record) {
    const { draft, observations, reviewed, key, reader } = record;
    const current = propose({ url: draft.definition.journey.start.url, brief: draft.tasks.join('\n') }, undefined, prepared);
    const plan = compile(reviewed, { reviewKey: key, steps: observations }, undefined, {}, draft.project && project);
    if (current.reader !== reader || !isDeepStrictEqual(current.observations, observations) ||
        !isDeepStrictEqual(current.draft.definition.journey.steps, draft.definition.journey.steps) ||
        !isDeepStrictEqual(current.draft.definition.journey.variables, draft.definition.journey.variables) ||
        !isDeepStrictEqual(current.draft.definition.journey.stop, draft.definition.journey.stop) ||
        current.draft.account !== draft.account || current.draft.environment !== draft.environment ||
        current.draft.project !== draft.project || record.digest !== fingerprint(record) ||
        record.digest !== fingerprint({ ...record, plan })) {
      throw new Problem('The prepared site or runner changed. Revise and review the journey before continuing.');
    }
  }

  function view(key) {
    const record = lookup(key);
    const history = attempts(key);
    return { ...describe(record), key, attempts: history, busy: running.has(key),
      run: ticket('run', { key, target: 'browser', count: history.length }),
      virtual: record.reader && history.findLast(a => a.target === 'browser')?.outcome === 'completed'
        ? ticket('run', { key, target: 'reader', count: history.length }) : undefined };
  }

  async function handle(action, data, disconnect) {
    switch (action) {
      case 'providerpreview':
      case 'providersend':
      case 'providerstop':
        if (!suggestions) throw new Problem('AI requests are disabled in this workspace.');
        return suggestions.handle(action, data, disconnect);
      case 'explorepreview':
      case 'exploreallow':
      case 'exploreanswer':
      case 'explorestop':
      case 'explorestatus':
      case 'visitpreview':
      case 'visitallow':
      case 'visitstop':
        if (!visits) throw new Problem('New site visits are disabled in this workspace.');
        return visits(action, data, disconnect);
      case 'home': return {
        ...(visits && { discovery: true }),
        sites: prepared.map(({ name, url, example }) => ({ name, url, example })),
        saved: [...saved.values()].sort((a, b) => b.savedAt - a.savedAt).map(({ key, name, draft, savedAt }) =>
          ({ key, name, savedAt, revision: draft.definition.journey.revision, tasks: draft.tasks })),
      };
      case 'preview': {
        const previous = data.source ? lookup(data.source) : undefined;
        const next = propose(data, previous, prepared);
        if (next.question) return next;
        return { ...describe(next), changes: previous && changes(previous, next), approve: ticket('approve', next) };
      }
      case 'approve': {
        const next = consume(action, data.token);
        const { draft, key, observations } = next;
        const reviewed = finalize(draft, false, key);
        const plan = compile(reviewed, { reviewKey: key, steps: observations }, undefined, {}, draft.project && project);
        const record = { ...next, reviewed, plan, savedAt: Date.now() };
        record.digest = fingerprint(record);
        const { id, revision } = plan.journey;
        try {
          write(join(root, id + '-' + revision + '.json'), JSON.stringify(record));
        } catch (error) {
          if (error.code === 'EEXIST') throw new Problem('A newer revision is saved. Open it in Saved journeys before editing.');
          throw error;
        }
        mkdirSync(join(root, key), { mode: 0o700 });
        saved.set(key, record);
        return view(key);
      }
      case 'open': return view(data.key);
      case 'run': {
        const { key, target, count } = consume(action, data.token);
        if (running.has(key) || attempts(key).length !== count) throw new Problem(expired);
        const revision = lookup(key);
        check(revision);
        const dir = join(root, key, String(count + 1).padStart(6, '0') + '-' + target);
        mkdirSync(dir, { mode: 0o700 });
        running.set(key, dir);
        try {
          const summary = await run(revision, target, dir, bindings);
          write(join(dir, 'summary.json'), JSON.stringify(summary));
        } catch {
          // A lost process or receipt leaves the attempt visible with unknown progress.
        } finally { running.delete(key); }
        return view(key);
      }
      case 'export': {
        const revision = lookup(data.key);
        check(revision);
        if (running.has(data.key)) throw new Problem('Wait for the attempt to finish before reviewing the export.');
        const history = attempts(data.key);
        const site = prepared.find(item => item.url === revision.plan.start);
        const { bytes, filename, inventory, sha256, reference } = await bundle(revision, history, site.exportLabel);
        return { ...describe(revision), filename, inventory, sha256, reference, attempts: history,
          download: ticket('download', { key: data.key, filename, bytes, count: history.length }) };
      }
      case 'download': {
        const { key, count, filename, bytes } = consume(action, data.token);
        if (running.has(key) || attempts(key).length !== count) throw new Problem('Results changed. Review the export again.');
        return { filename, bytes };
      }
      default: throw new Problem('Choose an available action.');
    }
  }
  return Object.assign(handle, { close: visits?.close });
}
