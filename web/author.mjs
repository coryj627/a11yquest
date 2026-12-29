import { randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { preview } from '../skills/a11yquest-interview/scripts/review.mjs';
import { route } from '../skills/a11yquest-interview/scripts/route.mjs';
import { screen } from '../skills/a11yquest-interview/scripts/share.mjs';
import { pitch, sites } from './sites.mjs';
import { actionText } from './guided.js';

export class Problem extends Error {
  constructor(message, field, step) {
    super(message);
    this.field = field;
    this.step = step;
  }
}

const normalize = line => line.trim().replace(/^\d+[.)]\s*/, '').replace(/[.!]+$/, '')
  .replace(/\s+/g, ' ').toLowerCase();

export function briefSteps(brief) {
  const tasks = typeof brief === 'string' ? brief.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : [];
  if (!tasks.length || tasks.length > 32 || brief.length > 4000) {
    throw new Problem('Give 1 to 32 steps, one per line, using up to 4,000 characters.', 'brief');
  }
  try { screen(tasks); }
  catch { throw new Problem('Remove private data, links with sign-in details or markup from your steps.', 'brief'); }
  return tasks;
}

// Require an entire phrase, including the method and value. A substring match
// would turn "Don't choose Cancel" or "Choose Cancel and submit" into a click.
export function propose({ url, brief, clarifications = [] }, previous, prepared = sites) {
  const address = typeof url === 'string' && URL.parse(url.trim());
  const site = address && prepared.find(s => s.url === address.href);
  if (!site || address.username || address.password) {
    throw new Problem('Enter a starting address listed under Prepared sites. No site was opened.', 'url');
  }
  const tasks = briefSteps(brief);
  const selected = [];
  for (const [i, task] of tasks.entries()) {
    const last = selected.at(-1);
    const options = site.actions.filter(a => a.after === last?.id);
    if (!options.length) {
      const end = last ? 'Last action (step ' + i + ') — ' + last.label + '\n' +
        'Expected result — ' + last.outcome + '\n' +
        'If step ' + (i + 1) + ' repeats that result, remove just that line. The plan keeps the check. ' : '';
      throw new Problem('Step ' + (i + 1) + ' goes beyond the prepared route.\n' + end +
        'If you need another action or a different result, keep this line. ' +
        'Ask the person who set up a11yQuest to add the missing action or check before you continue.', 'brief', i + 1);
    }
    const phrase = normalize(task);
    const matches = options.filter(a => [a.label, ...(a.aliases ?? [])].some(p => normalize(p) === phrase));
    if (matches.length !== 1) {
      return { question: { index: i, task, tasks, options: options.map(a => a.label),
        previous: last && { label: last.label, outcome: last.outcome } } };
    }
    selected.push(matches[0]);
  }

  const account = site.account;
  const { definition, observations } = definitionFor(selected, {
    url: site.url, conditions: [account ? 'Fresh test account session' : 'Fresh guest session'],
  }, site.forbid, { parent: previous?.draft.definition.journey });
  const draft = { environment: site.environment ?? 'Public', tasks, assumptions: [], questions: [], definition };
  if (clarifications.length) draft.clarifications = clarifications;
  if (site.project) draft.project = site.project;
  if (account) draft.account = account;
  return { draft, observations, name: site.name, key: preview(draft).key,
    reader: strategy(site, selected) };
}

export function definitionFor(selected, start, forbid, { parent, discoveredId } = {}) {
  // A run of 13 digits resembles private data. Keep all 64 random bits,
  // separated by a non-hex letter that cannot extend a numeric pattern.
  const id = parent?.id ?? discoveredId ?? 'j-' + randomBytes(8).toString('hex').replace(/^.{8}/, '$&x');
  const revision = (parent?.revision ?? 0) + 1;
  const variables = {};
  const steps = selected.map(({ id, action = 'Activate', control, value, outcome }) => {
    const step = { id, action, target: control.name, outcome };
    if (value !== undefined) {
      variables[id] = { value };
      step.value = { ref: id };
    }
    return step;
  });
  const definition = { format: 1, sequences: [], journey: {
    id, revision, ...(parent && { parent: { id, revision: parent.revision } }),
    start, variables, steps, stop: { after: steps.at(-1).id, forbid },
  } };
  const observations = selected.map(action => {
    const binding = { path: action.id, control: action.control };
    for (const field of ['within', 'shows', 'hides', 'url']) {
      if (field in action) binding[field] = action[field];
    }
    return binding;
  });
  return { definition, observations };
}

// Permit the pilot reader only for its exact, observed route. An operator's
// project that happens to use the same labels must never dispatch it.
function strategy(site, selected) {
  if (site.account || site.project || !sites.includes(site)) return;
  if (site !== pitch) return 'links';
  if (selected.length === 3) return 'pitch';
}

// Describe the verified revision even when the operator has changed modes.
export function savedGuestMode(plan) {
  if (!plan?.discovered || plan.environment !== 'Public') return;
  if (plan.guestPolicy === 1) return 'restricted';
  if (plan.guestPolicy === 2) return 'interactive';
  throw new Error('Unknown saved guest mode.');
}

export function describe({ draft, name, observations, reader, checks, landing, source, plan, withheldStyles, inlineStyles, scripts, evaluationDigest, evaluationDigests, inlineScripts, directImports, usesLegacyScripts, fetchDigests, xhrDigest, withheldBag }) {
  const { start, stop, revision } = draft.definition.journey;
  const guestMode = savedGuestMode(plan);
  const steps = route(draft.definition).map(({ instruction, outcome, variable }, i) => {
    const { control, within, url } = observations[i];
    if (checks) {
      const input = variable ? control.role === 'combobox' ? 'selectOption' : 'fill' : 'click';
      instruction = actionText({ ...observations[i], ...checks[i], input: checks[i].input ?? input, value: variable?.value }) + '.';
    }
    return { instruction, outcome, role: control.role, within: within?.name, url,
      ...(checks?.[i]?.choice && { selectedOption: control.name }),
      ...(checks?.[i]?.check === 'dismiss' && { closeButton: control.name }),
      ...(checks?.[i]?.sealedPanel && { finalSection: control.name }),
      ...(guestMode && { input: plan.steps[i].input }) };
  });
  return { name, revision, ...(landing && { landing }), ...(source?.stylePolicy && { stylePolicy: source.stylePolicy }),
    ...(guestMode && { guestMode }),
    ...(plan?.coverage && { coverage: plan.coverage }),
    ...(source?.menuDataPolicy && { menuReads: 1 }),
    ...(source?.menuDataPolicy === 2 && { menuDataPolicy: 2 }),
    ...(source?.storagePolicy && { storagePolicy: source.storagePolicy }),
    ...(xhrDigest && { withheldXHR: 1, xhrPolicy: source.xhrPolicy }),
    ...(withheldBag && { withheldBag }),
    ...(fetchDigests && { withheldFetches: fetchDigests.length }),
    ...(withheldStyles && { withheldStyles }),
    ...(inlineStyles && { inlineStyles }),
    ...(inlineScripts && { inlineScripts }),
    ...(directImports && { directImports }),
    ...((evaluationDigests || evaluationDigest) && { blockedEvaluation: evaluationDigests?.length ?? 1 }),
    ...((usesLegacyScripts ?? scripts?.some(Boolean)) && { usesLegacyScripts: true }),
    url: start.url, account: draft.account, environment: draft.environment,
    project: draft.project, steps, forbid: stop.forbid, tasks: draft.tasks, clarifications: draft.clarifications, reader };
}

export function changes(before, after) {
  const a = describe(before);
  const b = describe(after);
  const result = [];
  if (a.account !== b.account || a.environment !== b.environment || a.project !== b.project) {
    result.push('The starting environment or account changed. Check the new starting point.');
  }
  if (!isDeepStrictEqual(a.forbid, b.forbid)) result.push('The list of prohibited actions changed.');
  if (a.url !== b.url) result.push('Start changed from ' + a.url + ' to ' + b.url + '.');
  for (let i = 0; i < Math.max(a.steps.length, b.steps.length); i++) {
    if (!isDeepStrictEqual(a.steps[i], b.steps[i])) {
      const from = a.steps[i], to = b.steps[i];
      const step = 'Step ' + (i + 1);
      if (from?.instruction !== to?.instruction) result.push(step + ' was “' + (from?.instruction ?? 'absent') +
        '” and is now “' + (to?.instruction ?? 'removed') + '”.');
      if (after.checks && from && to) {
        if (from.url !== to.url) result.push(step + ' destination changed from ' + from.url + ' to ' + to.url + '.');
        if (from.outcome !== to.outcome) result.push(step + (i === b.steps.length - 1 ? ' stopping point' : ' result') +
          ' changed from “' + from.outcome + '” to “' + to.outcome + '”');
      }
    }
  }
  return result.length ? result : [isDeepStrictEqual(a.tasks, b.tasks)
    ? 'The steps and stopping point are unchanged.'
    : 'The wording changed. The actions and stop are the same.'];
}
