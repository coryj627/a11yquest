import { hash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempDisposableSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { basename, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { finalize, verify } from '../skills/a11yquest-interview/scripts/review.mjs';
import { compile } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { changes, describe, Problem, propose } from './author.mjs';
import { validPrivateName } from './guided.js';
import { bundle, payload, run, write } from './artifacts.mjs';
import { sites } from './sites.mjs';
import { discovery, reviewedMenu, stylesheetInventory } from './discovery.mjs';
import { exploration } from './exploration.mjs';
import { compileDiscovered, discovered } from './discovered.mjs';
import { revise } from './revision.mjs';
import { interpretation } from './interpret.mjs';
import { readerEvidence, readerHandoff } from './reader-handoff.mjs';
import { proposals } from './proposals.mjs';
import { anthropic } from './anthropic.mjs';

const read = path => JSON.parse(readFileSync(path));
const fingerprint = revision => hash('sha256', payload(revision)['replay.json']);
const expired = 'This choice expired. Reopen the saved journey or review your brief again.';
const changed = 'The saved plan, evidence or runner could not be verified. Start a separate review. Your original files are unchanged.';

function localLabel(value) {
  if (value === undefined) return;
  if (!validPrivateName(value)) throw new Problem('Use a journey name of up to 100 characters on one line.', 'privateName');
  if (value.trim()) return { privateName: value.trim() };
}

export function workspace(root, { prepared = sites, project, bindings, provider, allowDiscovery = false, fixture, guestMode = 'interactive', stylesheetRules, menuDataRule } = {}) {
  if (!['restricted', 'interactive'].includes(guestMode)) throw new Error('Unknown guest mode.');
  const inventory = stylesheetInventory(stylesheetRules);
  const menuRule = reviewedMenu(menuDataRule);
  const interactive = !fixture?.open && guestMode === 'interactive';
  mkdirSync(root, { mode: 0o700, recursive: true });
  const stat = lstatSync(root);
  if (!stat.isDirectory() || (process.platform !== 'win32' && (stat.mode & 0o077))) {
    throw new Error('Choose a private folder accessible only to the operator.');
  }
  const saved = new Map();
  // Only the first private record carries the label. Index it by the stable
  // journey ID, separately from the objects used for AI, replay and export.
  const names = new Map();
  const labelFor = record => names.get(record.draft?.definition.journey.id);
  function index(record, privateName) {
    const { id, revision } = record.draft.definition.journey;
    if (revision === 1 && privateName && validPrivateName(privateName)) names.set(id, localLabel(privateName));
    saved.set(record.key, record);
  }
  const discoveredFiles = new Map();
  const conflicts = new Set();
  const tickets = new Map();
  const running = new Map();
  const suggestions = allowDiscovery && proposals(root, () => anthropic(provider, root), (data, adapter) => {
    const parent = 'key' in data ? editable(data.key) : undefined;
    if (parent?.plan.articlePolicy) throw new Problem('Use Review change for a restricted article journey.');
    visits.address(parent ? parent.plan.start : data.url);
    return interpretation(data, adapter, fixture?.open ? 'Local' : 'Public', parent, fixture?.simulateCart, interactive && !parent ? data.url : undefined);
  });
  const successor = key => join(root, 'next-' + key);
  function rebuild(source, collect) {
    if (source.edit && conflicts.has(source.edit.key)) throw new Problem(changed);
    const parent = source.edit && discoveredFiles.get(source.edit.key);
    return discovered(root, source, fixture?.url, collect, parent, fixture?.simulateCart);
  }
  let pending, namedVisit;
  async function previewNew(data, disconnect, interpretation) {
    const { privateName, ...input } = data;
    const label = localLabel(privateName);
    const visit = await visits('explorepreview', input, disconnect, undefined, interpretation);
    namedVisit = label && { id: visit.id, label };
    return visit;
  }
  function complete(source) {
    try {
      const next = rebuild(source);
      const label = namedVisit?.id === source.visit ? namedVisit.label : undefined;
      pending = { visit: source.visit, token: ticket('approve', { next, label }),
        changes: source.edit && changes(lookup(source.edit.key), next) };
    } catch { pending = undefined; }
  }
  // Only an operator's in-process fixture can supply a Local browser. The
  // operator sets the public default. An author can narrow it for articles.
  const visits = fixture?.open ? localVisits() : allowDiscovery && discovery(root, prepared, suggestions.update, complete, interactive, inventory,
    { menuRule, cardTrial: fixture?.cardTrial, filterProvider: provider && suggestions.handle });
  function localVisits() {
    const local = exploration(root, { environment: 'Local', simulateCart: fixture.simulateCart, onObservation: suggestions.update || (() => {}), onComplete: complete,
      open: fixture.open, address(input) {
        if (input !== fixture.url || !/^http:\/\/127\.0\.0\.1:\d+\/$/.test(input)) throw new Problem(expired);
        return input;
      } });
    return Object.assign(local.handle, { address: local.address, close: local.close });
  }
  // Index all published files first. A child may sort before its parent.
  // An interrupted staging folder never enters the library.
  const paths = readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const path = join(root, entry.name);
    if (entry.isDirectory() && /^next-[a-f0-9]{64}$/.test(entry.name)) {
      return readdirSync(path).map(file => join(path, file));
    }
    return [path];
  });
  for (const path of paths) {
    const entry = basename(path);
    const match = /^d-([a-f0-9]{64})-([a-f0-9]{64})\.json$/.exec(entry);
    if (match) {
      const [, key, digest] = match;
      if (discoveredFiles.has(key)) conflicts.add(key);
      discoveredFiles.set(key, { path, digest });
      continue;
    }
    if (path !== join(root, entry) || !/^j-[a-f0-9]{8}x?[a-f0-9]{8}-\d+\.json$/.test(entry)) continue;
    const { privateName, ...record } = read(path);
    verify(record.reviewed);
    const { id, revision } = record.reviewed.draft.definition.journey;
    if ('source' in record || 'guestPolicy' in (record.plan ?? {}) || 'discovered' in (record.plan ?? {}) ||
        record.key !== record.reviewed.review.key || !isDeepStrictEqual(record.draft, record.reviewed.draft) ||
        entry !== id + '-' + revision + '.json') throw new Error('Restore the original local review.');
    index(record, privateName);
  }
  for (const [key, { path, digest }] of discoveredFiles) {
    const unreadable = { key, name: 'Unverified journey', savedAt: lstatSync(path).mtimeMs };
    saved.set(key, unreadable);
    if (conflicts.has(key)) continue;
    try {
      const bytes = readFileSync(path);
      if (hash('sha256', bytes) !== digest) continue;
      const { privateName, ...record } = JSON.parse(bytes);
      verify(record.reviewed);
      if (record.key !== key || record.reviewed.review.key !== key ||
          !isDeepStrictEqual(record.draft, record.reviewed.draft)) continue;
      // Keep the verified brief for a separate review if the runner changed.
      saved.set(key, { ...unreadable, reviewed: record.reviewed, draft: record.draft });
      check(record);
      index(record, privateName);
    } catch {
      // An unreadable revision cannot disable unrelated journeys.
    }
  }

  // The complete, nonempty directory is the successor marker. One native
  // rename publishes it. A competing rename cannot replace a nonempty folder.
  function publish(folder, key, name, bytes) {
    const staging = mkdtempDisposableSync(join(root, '.revision-'));
    try {
      const ready = join(staging.path, 'ready');
      mkdirSync(ready, { mode: 0o700 });
      write(join(ready, name), bytes);
      // An interrupted save may have created the empty history directory.
      const history = join(root, key);
      mkdirSync(history, { mode: 0o700, recursive: true });
      if (!lstatSync(history).isDirectory() || readdirSync(history).length) throw new Problem(expired);
      renameSync(ready, folder);
    } finally { staging.remove(); }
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
    const record = lookup(key);
    const path = join(root, record.key);
    return readdirSync(path).filter(n => /^\d+-(browser|reader)$/.test(n)).sort().map(name => {
      const dir = join(path, name);
      try {
        const summary = read(join(dir, 'summary.json'));
        if (record.plan?.articlePolicy && (!isDeepStrictEqual(summary.coverage, record.plan.coverage) ||
            !['limited', 'indeterminate'].includes(summary.outcome))) throw new Error();
        return summary;
      }
      catch { return { target: name.split('-')[1], outcome: running.get(key) === dir ? 'running' : 'unknown' }; }
    });
  }

  function verifiedPlan(next, reviewed, collect) {
    try {
      const current = rebuild(next.source, collect);
      if (!isDeepStrictEqual(current, next) || !isDeepStrictEqual(finalize(current.draft, false, current.key), reviewed)) {
        throw new Error();
      }
      return compileDiscovered(current, reviewed);
    } catch { throw new Problem(changed); }
  }

  function check(record, collect) {
    const { draft, observations, reviewed, key, reader } = record;
    if (discoveredFiles.has(key)) {
      try {
        const file = discoveredFiles.get(key);
        if (hash('sha256', readFileSync(file.path)) !== file.digest) throw new Error();
        const { plan, digest, savedAt, reviewed: approval, ...next } = record;
        const expected = verifiedPlan(next, approval, collect);
        if (JSON.stringify(plan) !== JSON.stringify(expected) || digest !== fingerprint(record)) throw new Error();
        const folder = next.source.edit ? successor(next.source.edit.key) : root;
        if (file.path !== join(folder, basename(file.path))) throw new Error();
        return;
      } catch { throw new Problem(changed); }
    }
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

  // Only the trusted local host can obtain or verify planning evidence.
  // This method is deliberately outside the browser action switch.
  function handoff(key, supplied) {
    if (!discoveredFiles.has(key)) throw new Problem(expired);
    const record = lookup(key);
    const evidence = [];
    check(record, (step, before, after) => evidence.push(readerEvidence(step, before, after)));
    return readerHandoff(record, evidence, supplied);
  }

  function view(key) {
    const record = lookup(key);
    const history = attempts(key);
    const state = { key, ...labelFor(record), attempts: history, busy: running.has(key) };
    if (discoveredFiles.has(key)) {
      state.discovered = true;
      try { check(record); }
      catch { return { ...state, name: record.name, revision: record.draft?.definition.journey.revision ?? 1, blocked: changed, steps: [],
        url: record.reviewed?.draft.definition.journey.start.url, tasks: record.reviewed?.draft.tasks }; }
      Object.assign(state, describe(record), { limits: record.plan.limits });
      state.canRevise = Boolean(visits) && !existsSync(successor(key));
    } else {
      Object.assign(state, describe(record));
      // Show the original plan and results, without issuing fresh run tickets
      // against bytes that differ from the author's approved revision.
      if (record.digest !== fingerprint(record)) return { ...state, needsReview: true };
    }
    return { ...state,
      run: ticket('run', { key, target: 'browser', count: history.length }),
      virtual: record.reader && history.findLast(a => a.target === 'browser')?.outcome === 'completed'
        ? ticket('run', { key, target: 'reader', count: history.length }) : undefined };
  }

  function editable(key) {
    if (!visits || !discoveredFiles.has(key)) throw new Problem(expired);
    if (existsSync(successor(key))) throw new Problem('Open the latest revision in Saved journeys before editing.');
    const parent = lookup(key);
    check(parent);
    return parent;
  }

  function previewEdit(key, request, disconnect, interpretation) {
    const parent = editable(key);
    const revision = revise(parent, request);
    revision.digest = discoveredFiles.get(key).digest;
    return visits('explorepreview', { url: parent.plan.start, brief: revision.brief }, disconnect, revision, interpretation);
  }

  async function handle(action, data, disconnect) {
    switch (action) {
      case 'interpretpreview':
      case 'providerpreview':
      case 'providersend':
      case 'providerstop':
        if (!suggestions) throw new Problem('AI requests are disabled in this workspace.');
        return suggestions.handle(action, data, disconnect);
      case 'interpretuse': {
        if (!suggestions) throw new Problem(expired);
        const { privateName, ...decision } = data;
        const { input, result } = await suggestions.handle(action, decision);
        pending = undefined;
        if (result.request && privateName !== undefined) throw new Problem(expired);
        if (result.request) return previewEdit(input.key, result.request, disconnect, result);
        return previewNew({ url: input.url, brief: result.brief, privateName }, disconnect, result);
      }
      case 'revise': {
        pending = undefined;
        if (Object.keys(data).length !== 2) throw new Problem(expired);
        return previewEdit(data.key, data.request, disconnect);
      }
      case 'explorepreview':
      case 'exploreallow':
      case 'explorefilter':
      case 'exploreanswer':
      case 'explorefollow':
      case 'explorestop':
      case 'explorestatus':
      case 'visitpreview':
      case 'visitallow':
      case 'visitstop': {
        if (!visits) throw new Problem('New site visits are disabled in this workspace.');
        if (['explorepreview', 'visitpreview'].includes(action) ||
            (action === 'explorestop' && pending?.visit === data.id)) pending = undefined;
        if (action === 'explorepreview') return previewNew(data, disconnect);
        const result = await visits(action, data, disconnect);
        if (result.status === 'complete' && result.id === pending?.visit &&
            tickets.get(pending.token)?.until >= Date.now()) {
          result.approve = pending.token;
          if (pending.changes) result.changes = pending.changes;
        }
        return result;
      }
      case 'home': return {
        ...(visits && { discovery: true, ...(interactive && { interactive }),
          ...(!fixture?.open && { restrictedArticles: true }) }),
        sites: prepared.map(({ name, url, example }) => ({ name, url, example })),
        saved: [...saved.values()].sort((a, b) => b.savedAt - a.savedAt).map(record =>
          ({ key: record.key, name: record.name, ...labelFor(record), savedAt: record.savedAt,
            ...(record.plan?.coverage && { limited: true }),
            revision: record.draft?.definition.journey.revision ?? 1, tasks: record.draft?.tasks ?? [] })),
      };
      case 'preview': {
        pending = undefined;
        if (discoveredFiles.has(data.source)) throw new Problem('Start a separate review for this journey.');
        const previous = data.source ? lookup(data.source) : undefined;
        const { privateName, ...input } = data;
        if (previous && privateName !== undefined) throw new Problem('A revision keeps the original journey name.');
        const label = localLabel(privateName);
        const next = propose(input, previous, prepared);
        if (next.question) return next;
        return { ...describe(next), ...(previous ? labelFor(previous) : label),
          changes: previous && changes(previous, next), approve: ticket('approve', { next, label }) };
      }
      case 'approve': {
        const { next, label } = consume(action, data.token);
        if (Object.keys(data).length !== 1) throw new Problem(expired);
        if (next.source) {
          if (pending?.token !== data.token) throw new Problem(expired);
          pending = undefined;
          if (next.source.edit) check(lookup(next.source.edit.key));
        }
        const { draft, key, observations } = next;
        const reviewed = finalize(draft, false, key);
        const plan = next.source ? verifiedPlan(next, reviewed)
          : compile(reviewed, { reviewKey: key, steps: observations }, undefined, {}, draft.project && project);
        const record = { ...next, reviewed, plan, savedAt: Date.now() };
        record.digest = fingerprint(record);
        const { id, revision } = plan.journey;
        try {
          const bytes = JSON.stringify({ ...record, ...label });
          if (next.source) {
            const digest = hash('sha256', bytes);
            const name = 'd-' + key + '-' + digest + '.json';
            const folder = next.source.edit ? successor(next.source.edit.key) : root;
            const path = join(folder, name);
            if (next.source.edit) publish(folder, key, name, bytes);
            else {
              mkdirSync(join(root, key), { mode: 0o700 });
              write(path, bytes);
            }
            discoveredFiles.set(key, { path, digest });
          } else write(join(root, id + '-' + revision + '.json'), bytes);
        } catch (error) {
          if (['EEXIST', 'ENOTEMPTY'].includes(error.code)) {
            throw new Problem('A newer revision is saved. Open it in Saved journeys before editing.');
          }
          throw error;
        }
        if (!next.source) mkdirSync(join(root, key), { mode: 0o700 });
        index(record, label?.privateName);
        return view(key);
      }
      case 'open': return view(data.key);
      case 'run': {
        const { key, target, count } = consume(action, data.token);
        if (running.has(key) || attempts(key).length !== count) throw new Problem(expired);
        const revision = lookup(key);
        if (discoveredFiles.has(key) && Object.keys(data).length !== 1) throw new Problem(expired);
        check(revision);
        const dir = join(root, key, String(count + 1).padStart(6, '0') + '-' + target);
        mkdirSync(dir, { mode: 0o700 });
        running.set(key, dir);
        try {
          const summary = await run(revision, target, dir, bindings, fixture?.simulateCart);
          write(join(dir, 'summary.json'), JSON.stringify(summary));
        } catch {
          // A lost process or receipt leaves the attempt visible with unknown progress.
        } finally { running.delete(key); }
        return view(key);
      }
      case 'export': {
        const revision = lookup(data.key);
        const discovered = discoveredFiles.has(data.key);
        if (discovered) handoff(data.key);
        else check(revision);
        if (running.has(data.key)) throw new Problem('Wait for the attempt to finish before reviewing the export.');
        const history = attempts(data.key);
        const label = discovered ? undefined : prepared.find(item => item.url === revision.plan.start).exportLabel;
        const { bytes, filename, inventory, sha256, reference } = await bundle(revision, history, label);
        return { ...describe(revision), ...labelFor(revision), discovered, filename, inventory, sha256, reference, attempts: history,
          download: ticket('download', { key: data.key, filename, bytes, count: history.length }) };
      }
      case 'download': {
        const { key, count, filename, bytes } = consume(action, data.token);
        if (discoveredFiles.has(key)) check(lookup(key));
        if (running.has(key) || attempts(key).length !== count) throw new Problem('Results changed. Review the export again.');
        return { filename, bytes };
      }
      default: throw new Problem('Choose an available action.');
    }
  }
  return Object.assign(handle, { close: visits?.close, handoff });
}
