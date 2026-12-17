import { briefSteps, Problem } from './author.mjs';
import { text } from '../skills/a11yquest-interview/scripts/route.mjs';
import { consequential } from '../skills/a11yquest-playwright/scripts/consequential.mjs';

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const lower = value => value.toLowerCase().trim().replace(/\s+/g, ' ');
const title = name => lower(name).replace(/^(?:image|picture|cover|photo) of /, '').replace(/ cover$/, '');

// A line can restate a verified check. Keep the line until the author
// explicitly agrees, even when its wording matches the heading exactly.
const pageResult = /^(?:the )?(.+?) (?:heading appears|page opens|opens)$/i;

export function repeatedResult(intent, previous, observation) {
  if (intent.kind !== 'unknown' || !previous || observation.status !== 'observed') return;
  const { url, scope, headings } = observation.browserState.value;
  const { shows, hides } = previous;
  const phrase = lower(intent.wording);
  if (shows?.role === 'heading') {
    const name = pageResult.exec(phrase)?.[1];
    if (name !== lower(shows.name) || previous.url !== url || scope.role !== 'page' ||
        !headings.some(h => h.level === 1 && h.name === shows.name)) return;
  } else if (shows?.role === 'dialog') {
    if (scope.role !== 'dialog' || scope.name !== shows.name ||
        !['the dialog opens', 'the ' + lower(shows.name) + ' dialog opens'].includes(phrase)) return;
  } else if (!hides || scope.role !== 'page' || phrase !== 'the dialog closes') return;
  // Cancel has no destination of its own. Capture the verified parent URL
  // here so exploration compares it, scope and headings again on answer.
  return { url, scope, headings };
}

// Interpret complete clauses only. An unrecognized clause keeps its place
// in the brief. No substring, page text or model reply creates an action.
function clause(line) {
  const search = /^search for (.+?) using (?:the )?(.+) button$/i.exec(line);
  if (search) return [{ kind: 'query', value: search[1] }, { kind: 'search', name: search[2], query: search[1] }];
  const menu = /^use (?:the )?(.+?)(?: menu)? to open (.+)$/i.exec(line);
  if (menu) return [{ kind: 'expand', name: menu[1] }, { kind: 'link', name: menu[2], menu: menu[1] }];
  const select = /^change (.+?) to (.+)$/i.exec(line);
  if (select) return [{ kind: 'select', name: select[1], value: select[2] }];
  const enter = /^enter (.+?) for (.+)$/i.exec(line);
  if (enter) return [{ kind: 'enter', name: enter[2], value: enter[1] }];
  const open = /^(open|follow|choose|activate|click|expand|use) (?:the )?(.+)$/i.exec(line);
  if (!open) return [{ kind: 'unknown' }];
  const verb = lower(open[1]);
  let name = open[2];
  const via = / using (?:its |the )?(text title|title text|title|cover|picture)(?:, not (?:the )?(picture|cover|title))?$/i.exec(name);
  const presentation = via && (/cover|picture/i.test(via[1]) ? 'image' : 'text');
  if (via?.[2] && (presentation === 'image') === /cover|picture/i.test(via[2])) return [{ kind: 'unknown' }];
  if (via) name = name.slice(0, via.index);
  const results = / from the results$/i.test(name);
  name = name.replace(/ from the results$/i, '');
  const suffix = / (link|button|dialog|menu)$/i.exec(name);
  if (suffix) name = name.slice(0, suffix.index);
  const type = suffix && lower(suffix[1]);
  if (type === 'link' || presentation || results || verb === 'follow') {
    if (verb === 'expand' || (type && type !== 'link')) return [{ kind: 'unknown' }];
    return [{ kind: 'link', name, presentation, results }];
  }
  if (lower(name) === 'cancel') return [{ kind: 'cancel', name }];
  if (verb === 'expand' || type === 'menu') return [{ kind: 'expand', name }];
  if (type === 'dialog') return [{ kind: 'dialog', name }];
  return [{ kind: type === 'button' ? 'button' : 'open', name }];
}

export function requirements(brief) {
  const tasks = briefSteps(brief);
  const actions = [], forbid = [];
  let stop, stopLine, issue;
  for (const [line, original] of tasks.entries()) {
    let source;
    try { source = text(original.replace(/^\d+[.)]\s*/, '')); }
    catch { throw new Problem('Write one instruction after each number.', 'brief', line + 1); }
    for (const { segment } of sentences.segment(source)) {
      const phrase = segment.trim().replace(/[.!]$/, '');
      const never = /^(?:never|do not|don't) (.+)$/i.exec(phrase);
      if (never) {
        forbid.push(never[1][0].toUpperCase() + never[1].slice(1));
        // Do not agree to a restriction we cannot enforce.
        if (!consequential.some(pattern => pattern.test(never[1])) &&
            !/^(?:apply|check ?out|add .+ to (?:the )?(?:cart|basket))\b/i.test(never[1]) &&
            !/^(?:open|follow|choose|activate|click) (?!any\b|a\b|the\b).+$/i.test(never[1])) {
          issue ??= { problem: 'permission', problemLine: line + 1 };
        }
        continue;
      }
      for (const part of phrase.split(/(?:,\s*|\s+(?:and|then)\s+)(?=(?:open|follow|choose|activate|click|change|enter|expand|stop|use|search)\s)/i)) {
        if (/^stop\b/i.test(part)) {
          if (stop || !actions.length) issue ??= { problem: 'stop', problemLine: line + 1 };
          stop = part;
          stopLine = line + 1;
          continue;
        }
        if (stop) issue ??= { problem: 'stop', problemLine: line + 1 };
        for (const intent of clause(part)) {
          actions.push({ ...intent, path: 'step-' + (actions.length + 1), line: line + 1, wording: part });
        }
      }
    }
  }
  let last = actions.at(-1);
  if (stop && last?.kind === 'unknown' && (pageResult.test(last.wording) || /^the dialog closes$/i.test(last.wording))) {
    last = actions.at(-2);
  }
  if (!last) issue ??= { problem: 'stop', problemLine: 1 };
  else if (stop) {
    const navigation = /^(?:stop when (?:the )?(article|page|guide) opens|stop on (?:the )?(?:(guide|article|details?) )?page)$/i.exec(stop);
    if (['link', 'open'].includes(last.kind) && navigation) {
      last.kind = 'link';
      last.endpoint = lower(navigation[1] ?? navigation[2] ?? 'page');
    } else if (last.kind !== 'cancel' || !/^stop when (?:the )?dialog closes$/i.test(stop)) {
      issue ??= { problem: 'stop', problemLine: stopLine };
    }
  }
  return { tasks, actions, forbid, stop, ...issue };
}

export function forbidden({ name }, rules) {
  return Boolean(name && rules.some(rule => lower(rule).includes(lower(name))));
}

export const identity = ({ role, name }) => ({ role, name });
const container = (scope, item) => scope.role === 'page'
  ? item.within.findLast(part => part.name) : scope;

// Strip observation-local IDs before comparing two live reads. Keep every
// alternative, including those with a shared address or a disabled method.
export function resolve(intent, observation, route, environment, previous) {
  if (observation.status !== 'observed') return { reason: 'evidence' };
  const { scope, controls, url, headings } = observation.browserState.value;
  const { kind, name, value, presentation } = intent;
  if (kind === 'unknown') return { reason: 'wording' };
  if (intent.results && previous?.check !== 'results') return { reason: 'scope' };
  const roles = { query: ['searchbox'], search: ['button'], select: ['combobox'], enter: ['textbox', 'searchbox'],
    open: ['button', 'link'], link: ['link'], button: ['button'], expand: ['button'], dialog: ['button'], cancel: ['button'] };
  const matches = controls.filter(item => item.name && roles[kind].includes(item.role) &&
    (kind === 'query' || lower(item.name) === lower(name) ||
      (item.role === 'link' && item.presentation === 'image' && title(item.name) === lower(name))) &&
    (!presentation || presentation === item.presentation) &&
    (!intent.menu || item.within.some(s => s.role === 'navigation' && s.name && lower(s.name) === lower(intent.menu))));
  if (!matches.length) return { reason: 'missing' };
  const options = matches.map(({ ref, ...control }) => control);
  const decision = { scope, url, headings: headings.filter(h => h.level === 1), options };
  if (options.length > 1) {
    const labels = options.map(item => JSON.stringify([identity(item), container(scope, item), item.presentation]));
    if (new Set(labels).size !== options.length) return { reason: 'indistinguishable' };
  }
  for (const item of options) {
    if (item.disabled || !item.method) return { reason: 'unsupported' };
    if (environment === 'Public' && item.role !== 'link') return { reason: 'unsupported' };
    const effect = [item.name, item.destination?.replace(/[-_]/g, ' '), value].filter(Boolean).join(' ');
    if (consequential.some(pattern => pattern.test(effect)) ||
        forbidden(item, route.forbid) || forbidden(intent, route.forbid) ||
        /\b(?:apply|check ?out|sign in|log in|sign out|log out|add to cart)\b/i.test(effect)) return { reason: 'permission' };
    if (item.role === 'link') {
      if (!item.destination || item.destination === url || new URL(item.destination).origin !== new URL(url).origin) {
        return { reason: 'destination' };
      }
    } else if (item.method === 'selectOption') {
      if (scope.role !== 'dialog' || item.value === value) return { reason: 'value' };
    } else if (item.method === 'fill') {
      if (item.value !== '') return { reason: 'value' };
    } else if (kind === 'cancel') {
      if (scope.role !== 'dialog') return { reason: 'scope' };
    } else if (kind === 'expand' || (kind === 'open' && 'expanded' in item)) {
      if (item.expanded !== false) return { reason: 'state' };
    } else if (scope.role !== 'page' || !['open', 'dialog', 'search'].includes(kind)) return { reason: 'unsupported' };
  }
  return decision;
}

export function proposal(intent, decision, choice) {
  const { options, scope } = decision;
  const item = options[choice];
  const within = container(scope, item);
  const control = identity(item);
  const input = item.method;
  const step = { path: intent.path, line: intent.line, control, input };
  if (within) step.within = within;
  if (item.presentation) step.presentation = item.presentation;
  if (input === 'fill' || input === 'selectOption') {
    Object.assign(step, { value: intent.value, change: input === 'selectOption', check: 'value' });
  } else if (item.role === 'link') {
    Object.assign(step, { url: item.destination, check: 'destination' });
  } else if (intent.kind === 'cancel') {
    Object.assign(step, { hides: scope, check: 'closure' });
  } else if (intent.kind === 'search') {
    step.check = 'results';
  } else if (item.expanded === false && intent.kind !== 'dialog') {
    Object.assign(step, { shows: { role: 'navigation', name: item.name }, check: 'expanded' });
  } else {
    Object.assign(step, { shows: { role: 'dialog', name: item.name }, check: 'dialog' });
  }
  return step;
}

export function confirmsHeading(name, intent, step) {
  if (step.check === 'results') return lower(name) === 'results for ' + lower(intent.query);
  const subject = title(step.control.name).replace(/^read /, '');
  const heading = lower(name);
  if (heading === lower(step.control.name) || heading === subject) return true;
  // Allow a short content-type suffix only when the author asked for it.
  return Boolean(intent.endpoint && heading.startsWith(subject + ' ') && heading.endsWith(' ' + intent.endpoint) &&
    heading.slice(subject.length + 1).split(' ').length <= 2);
}
