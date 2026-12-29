import { briefSteps, Problem } from './author.mjs';
import { text } from '../skills/a11yquest-interview/scripts/route.mjs';
import { consequential, destinationOnly } from '../skills/a11yquest-playwright/scripts/consequential.mjs';
import { panelAllowed, panelSubject } from '../skills/a11yquest-playwright/scripts/sealed-panel.mjs';
import { menuPair } from '../skills/a11yquest-playwright/scripts/menu-evidence.mjs';
import { unsafeGuestAction } from '../skills/a11yquest-playwright/scripts/interactive.mjs';
import { navigationBase, navigationCandidate } from '../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { locateChoice } from '../skills/a11yquest-playwright/scripts/heading-choice.mjs';
import { startingAddress } from './guided.js';

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const lower = value => value.toLowerCase().trim().replace(/\s+/g, ' ');
const title = name => lower(name).replace(/^(?:image|picture|cover|photo) of /, '').replace(/ cover$/, '');

// Before checking the native presentation, keep every possible cover.
// Only an observed image qualifies for this alternative during resolution.
export function matchesName(candidate, requested, allowCover) {
  return lower(candidate) === lower(requested) || (allowCover && title(candidate) === lower(requested));
}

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
  const requires = unavailableInteraction(line);
  // A result such as “Focus heading appears” still needs the preceding
  // transition, a live heading match and the author's explicit agreement.
  if (requires && !pageResult.test(line)) return [{ kind: 'unknown', requires }];
  const search = /^search for (.+?) using (?:the )?(.+) button$/i.exec(line);
  if (search) return [{ kind: 'query', value: search[1] }, { kind: 'search', name: search[2], query: search[1] }];
  const menu = /^use (?:the )?(.+?)(?: menu)? to open (.+)$/i.exec(line);
  if (menu) return [{ kind: 'expand', name: menu[1] }, { kind: 'link', name: menu[2], menu: menu[1] }];
  const quantity = /^set quantity for (.+?) to ([1-9]\d{0,2})$/i.exec(line);
  if (quantity) return [{ kind: 'quantity', name: 'Quantity', item: quantity[1], value: quantity[2] }];
  if (/^add it to the empty cart$/i.test(line)) return [{ kind: 'add', name: 'Add to cart' }];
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

// These subjects refer to the link destination without requesting a title
// or specific content type. Keep both interpretation paths in agreement.
export const pageReference = /^(?:(?:linked|destination|next|new|example) )?page$|^(?:destination|demo|example)$/;

// Arrival always requires the selected link, its URL and an identifying
// heading. A named heading narrows the check, never replaces link identity.
export function linkEndpoint(stop, name) {
  const timing = /^stop (?:when|once|after|as soon as) (.+)$/i.exec(stop)?.[1] ?? '';
  const place = /^stop (?:on|at) (.+)$/i.exec(stop)?.[1];
  const seen = /^(?:you|I) (?:can )?(?:see|reach) (.+)$/i.exec(timing)?.[1];
  const onPage = / on (?:the |that )?(?:(?:next|new|linked|destination) )?page$/i;
  const visible = /^(.+) (?:appears|is visible|is shown|is displayed)$/i.exec(timing.replace(onPage, ''))?.[1];
  const opened = /^(.+) (?:opens|loads|has loaded)$/i.exec(timing)?.[1];
  const subject = place ?? seen ?? visible ?? opened ?? '';
  const reference = lower(subject).replace(/^(?:the|that|this) /, '');
  if (opened && reference === 'it') return { endpoint: 'page' };
  if (pageReference.test(reference)) return { endpoint: 'page' };
  if (timing && /^(?:guide|article)$/.test(reference)) return { endpoint: reference };
  const type = /^(guide|article|details?) page$/.exec(reference);
  if (type) return { endpoint: type[1] };

  if (/^(?:the |its )?(?:main |page )?heading matches (?:the )?link(?: name)?$/i.test(timing)) {
    return { endpoint: 'heading', matchLink: true };
  }
  // A reference to the page's heading needs no advance knowledge of its text.
  const heading = reference.replace(/^(?:its|matching) /, '')
    .replace(/^(?:(?:article|guide|example|demo|destination|linked|next|new)(?: page)?|page)(?:['’]s)? /, '')
    .replace(onPage, '');
  if (!opened && /^(?:main |primary )?heading$/.test(heading)) return { endpoint: 'heading' };

  if (!name) return;
  const stated = /^(?:the |its )?(?:main |page )?heading (?:reads|says|is) (.+)$/i.exec(timing)?.[1];
  const named = stated ??
    /^(?:the )?page (?:headed|with (?:the )?(?:main )?heading) (.+)$/i.exec(subject)?.[1] ??
    /^(?:the )?(.+) page$/i.exec(subject)?.[1] ??
    (!opened && (/^(?:the )?(?:main |page )?heading (?:for )?(.+)$/i.exec(subject)?.[1] ??
      /^(?:the )?(.+) heading$/i.exec(subject)?.[1]));
  if (!named) return;
  const label = /^(?:"([^"“”]+)"|“([^"“”]+)”)$/.exec(named);
  const literal = label?.[1] ?? label?.[2] ?? named;
  // A separately quoted heading can differ from the link label. The exact
  // observed link destination and the full literal must both be verified.
  if (lower(literal) === lower(name) || (stated && label && literal.trim())) {
    return { endpoint: 'heading', heading: literal };
  }
}

// These are requests for a particular interaction. A link with the same
// name cannot satisfy them. Keep the full phrase, including any scope.
const checkboxVerbs = 'check|uncheck|toggle|select|deselect|tick|untick|clear';
const checkboxRequest = new RegExp(String.raw`^(?:${checkboxVerbs})\s+.*\b(?:check ?box\b|box(?=$|[.,!?;]|\s+for\b))`, 'i');
export function unavailableInteraction(source) {
  const request = source.replace(/^please\s+/i, '');
  if (/^(?:focus|(?:move|set) (?:the )?focus)\s+\S/i.test(request)) return 'focus';
  if (/^hover\s+\S/i.test(request)) return 'hover';
  if (checkboxRequest.test(request)) return 'checkbox';
}

// Splitting for display must never make a new clause executable. Use the
// extra boundaries only for an interrupted request. Otherwise preserve the
// existing parsing of labels, values and saved evidence.
const verbs = 'open|follow|choose|activate|click|change|enter|expand|stop|use|search';
const separator = new RegExp(String.raw`(?:,\s*|\s+(?:and|then)\s+)(?=(?:${verbs})\s)`, 'i');
const reviewBoundary = String.raw`(?:,\s*(?:(?:and|then) )?|\s+(?:and|then)\s+)`;
const reviewSeparator = new RegExp(reviewBoundary +
  String.raw`(?=(?:please )?(?:${verbs}|${checkboxVerbs}|pick|go to|focus|(?:move|set) (?:the )?focus|hover)\s)`, 'i');
// Keep the title and its reference together. “Find” alone never grants
// permission to open a link or submit a search.
const findArticle = /^(?:please )?find (.+) and open the article$/i;
const beforeFind = new RegExp(reviewBoundary + '(?=(?:please )?find )', 'i');
function interactiveClauses(positive) {
  const start = beforeFind.exec(positive);
  const last = start ? positive.slice(start.index + start[0].length) : positive;
  if (!findArticle.test(last)) return positive.split(reviewSeparator);
  return start ? [...positive.slice(0, start.index).split(reviewSeparator), last] : [last];
}

function clauses(positive) {
  const review = positive.split(reviewSeparator);
  return review.some(part => !pageResult.test(part) && unavailableInteraction(part)) ? review : positive.split(separator);
}

export const unquote = name => name.replace(/^(?:"([^"]+)"|“([^”]+)”)$/, (_, a, b) => a ?? b);

// A navigation label never supplies a URL. Keep uncertain wording out of
// the ordinary open/button grammar until the author can clarify it.
export function navigationRequest(part, allowPage = false) {
  const match = /^(?:please )?(?:go to|open|follow|activate|click) (.+?) (?:using|in|via) (?:the )?(header|side) nav(?:igation)?$/i.exec(part);
  // A plain destination is only a proposed link on this page. Never use
  // it as an address or guess a landmark that the author did not name.
  const article = allowPage && findArticle.exec(part);
  if (article && (/\b(?:find|search|results?|before|after|except|only|skip|ignore|visit)\b/i.test(article[1]) ||
      /^(?:it|that|this|(?:(?:the|an?) )?(?:first |last |next )?(?:one|article))$/i.test(unquote(article[1])))) return;
  const plain = article || (!match && allowPage && /^(?:please )?go to (.+)$/i.exec(part));
  if (!match && !plain) return;
  const area = match ? lower(match[2]) : 'page';
  const [label, group, extra] = (match || plain)[1].split(/ under /i);
  const name = unquote(label);
  const section = group && unquote(group);
  if (extra !== undefined || (area === 'side' && !section)) return;
  if (plain && (group !== undefined || !/^\p{L}/u.test(name) ||
      /\b(?:localhost|www|https?|on|at|outside|inside|within|through|with|via|nav|navigation|sidebar|go|expand|check|uncheck|use|tap|pick|choose|type|enter|submit)\b/i.test(name))) return;
  // A control word can be part of a destination's name. Only a fully
  // scoped request can offer this reading without an explicit link cue.
  const base = section ? navigationBase(name) : name;
  if (base !== name && /^(?:a|an|the) /i.test(name)) return;
  for (const word of section ? [base, section] : [base]) {
    if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'&-]*$/u.test(word) ||
        /\b(?:or|then|and|also|instead|never|not|without|unless|using|via|under|from|in|by|stop|focus|hover|press|activate|click|open|follow|select|button|dialog|menu|link)\b/i.test(word)) return;
  }
  return { kind: 'link', name, navigation: { area, ...(section && { section }) } };
}

// A choice describes a result, not permission to click any same-name link.
export function headingChoice(source) {
  const match = /^(?:please )?(?:pick|choose|select) (.+?) (?:under|beneath) (?:the )?(.+) heading$/i.exec(source);
  if (!match) return;
  const name = unquote(match[1]), choiceHeading = unquote(match[2]);
  for (const word of [name, choiceHeading]) {
    if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'&-]*$/u.test(word) ||
        /\b(?:or|and|then|also|instead|never|not|without|unless|using|via|under|beneath|stop|focus|hover|press|activate|click|pick|choose|select|follow)\b/i.test(word)) return;
  }
  if (/\b(?:button|link|radio|check ?box|tab|menu|dialog)$/i.test(name)) return;
  return { kind: 'choice', name, choiceHeading };
}

// "Open the Preview dialog" describes an outcome. Only an activation
// request can name a possible launcher. Keep the entire literal label.
export function dialogLauncher(source) {
  const match = /^(?:please )?(?:activate|click) (?:the )?(.+)$/i.exec(source);
  if (!match) return;
  const name = unquote(match[1]);
  if (/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'&-]* dialog$/iu.test(name) &&
      !/\b(?:and|or|then|also|instead|never|not|without|unless|using|via|under|beneath|from|in|by|stop|focus|hover|press|activate|click|open|follow|select|button|menu|link|cancel|proceed|continue)\b/i.test(name)) {
    return { kind: 'launcher', name };
  }
}

// These are possible requests, never proof of the button's effect.
export function dialogAction(source) {
  const match = /^(?:please )?(?:activate|click) (?:the )?(.+)$/i.exec(source);
  if (!match) return;
  const name = unquote(match[1]);
  if (/^(?:close|dismiss|done|cancel|ok|continue|proceed)$/i.test(name)) return { kind: 'dialogAction', name };
}

const pointAction = /^(?:focus (?:on )?|hover (?:over )?)(?:the )?(.+)$/i;

// Mask complete quoted names without shifting the location's offset.
// The same words can appear inside the name and again as a constraint.
function sidebarLocation(part) {
  const outside = part.replace(/"[^"]*"|“[^”]*”/g, label => '_'.repeat(label.length));
  return /\s+(?:in|within|inside)\s+(?:the\s+)?side(?:\s+|-)?bar\b/i.exec(outside);
}

function sidebarRequest(part, location) {
  if (location.index + location[0].length !== part.length) return;
  const source = part.slice(0, location.index).replace(/\s+/g, ' ').replace(/^please /i, '');
  const point = pointAction.exec(source);
  if (!point) return;
  const name = unquote(point[1]);
  if (name === point[1] && (/^(?:on|over|the)$/i.test(name) || /["“”]/.test(name) ||
      /\b(?:under|in|within|inside|using|via|instead|then|also|or|and|not|without|unless|stop|focus|hover|click|activate)\b/i.test(name))) return;
  return { kind: /^focus/i.test(source) ? 'focus' : 'hover', name, navigation: { area: 'sidebar' } };
}

function interactiveClause(part) {
  const launcher = dialogLauncher(part);
  if (launcher) return [launcher];
  const choice = headingChoice(part);
  if (choice) return [choice];
  if (/^(?:please )?(?:pick|choose|select) .*\bheading\b/i.test(part)) return [{ kind: 'unknown' }];
  const words = part.replace(/^please /i, '');
  const top = / in (?:the )?top nav(?:igation)?$/i.test(words);
  const label = pointAction.exec(words)?.[1];
  const literal = label && label !== unquote(label);
  const section = !literal && / under (?:the )?(.+)$/i.exec(words);
  const source = literal ? words : words.replace(/ in (?:the )?top nav(?:igation)?$/i, '').replace(/ under (?:the )?.+$/i, '');
  const place = { ...(top && { top }), ...(section && { section: unquote(section[1]) }) };
  const point = pointAction.exec(source);
  if (point) return [{ kind: /^focus/i.test(source) ? 'focus' : 'hover', name: unquote(point[1]), ...place }];
  const box = /^(check|uncheck) (?:the )?(?:(?:check ?box|box) for (.+)|(.+) check ?box)$/i.exec(source);
  if (box) return [{ kind: lower(box[1]), name: unquote(box[2] ?? box[3]), ...place }];
  const filter = /^filter (?:(?:the )?results )?by (.+)$/i.exec(source);
  if (filter) return [{ kind: 'check', name: unquote(filter[1]), requireFilter: true, ...place }];
  if (unavailableInteraction(source)) return clause(source);
  return clause(source.replace(/^select /i, 'activate ')).map(intent =>
    ({ ...intent, ...(intent.name && { name: unquote(intent.name) }), ...place }));
}

// Only the author's opening pair can select this proof. A generic click
// may resolve to a disclosure button, never to an opening navigation.
export function menuRequest([opener, next]) {
  if (opener?.top && ['focus', 'hover', 'open', 'expand', 'button'].includes(opener.kind) &&
      next?.section && ['open', 'link'].includes(next.kind) && next.name) {
    return { section: next.section, link: next.name };
  }
}

// A setup denial or reviewed data read needs proof of a closed menu. On ordinary pages
// an already exposed link in the requested section remains a direct link.
export function openingMenu(request, policy, requireClosed, initial, opener) {
  if (!request) return;
  if (requireClosed) return request;
  if (!policy) return;
  const exposed = initial.controls.some(item => item.name && menuPair(opener, {
    control: item, input: item.method, check: 'destination', url: item.destination, scopePath: item.within,
  }, request));
  if (!exposed) return request;
}

// The isolated multipage trial can verify a main-content link. Keep
// that interpretation opt-in until other runners can enforce the area.
function mainContentLink(part) {
  const direct = /^(?:please )?(?:go to|open|follow|activate|click) (.+) in (?:the )?main content$/i.exec(part);
  const article = /^(?:please )?find (.+) in (?:the )?main content and open the article$/i.exec(part);
  if (!direct && !article) return;
  const link = navigationRequest(direct ? 'Go to ' + direct[1] : 'Find ' + article[1] + ' and open the article', true);
  if (link?.navigation.area === 'page') return { ...link, navigation: { area: 'main' } };
}

export function requirements(brief, interactiveStart, retainPanel = false, { mainContent = false } = {}) {
  const tasks = briefSteps(brief);
  const actions = [], forbid = [];
  let stop, stopLine, arrivalLine, issue;
  for (const [line, original] of tasks.entries()) {
    let source;
    try { source = text(original.replace(/^\d+[.)]\s*/, '')); }
    catch { throw new Problem('Write one instruction after each number.', 'brief', line + 1); }
    for (const { segment } of sentences.segment(source)) {
      const phrase = segment.trim().replace(/[.!]$/, '');
      // A prohibition owns the rest of its sentence. Never split a second
      // verb out of a negative clause and treat it as an approved action.
      const never = /(?:^|,\s*(?:(?:and|but) )?|\s+(?:and|then|but)\s+)(?:never|do not|don['’]t)\s+(.+)$/i.exec(phrase);
      const positive = never ? phrase.slice(0, never.index) : phrase;
      for (const part of interactiveStart ? interactiveClauses(positive) : clauses(positive)) {
        const located = interactiveStart && sidebarLocation(part);
        const sidebar = located && sidebarRequest(part, located);
        if (located && !sidebar) issue ??= { problem: 'sidebar', problemLine: line + 1 };
        const link = interactiveStart && (navigationRequest(part, true) || (mainContent && mainContentLink(part)));
        if (interactiveStart && !link && /^(?:please )?go to /i.test(part)) {
          const address = startingAddress(part.replace(/^(?:please )?go to /i, ''));
          if (!actions.length && (address === interactiveStart || address + '/' === interactiveStart)) continue;
          issue ??= { problem: 'navigation', problemLine: line + 1 };
        }
        if (interactiveStart && !link && /\b(?:header|side) nav(?:igation)?\b/i.test(part)) {
          issue ??= { problem: 'navigation', problemLine: line + 1 };
        }
        if (!part) continue;
        if (/\b(?:never|do not|don['’]t)\b/i.test(part)) issue ??= { problem: 'permission', problemLine: line + 1 };
        if (/^stop\b/i.test(part)) {
          if (stop || !actions.length) issue ??= { problem: 'stop', problemLine: line + 1 };
          stop = part;
          stopLine = line + 1;
          continue;
        }
        if (arrivalLine) issue ??= { problem: 'arrival', problemLine: line + 1 };
        if (stop) issue ??= { problem: 'stop', problemLine: line + 1 };
        const scoped = sidebar || link;
        for (const intent of scoped ? [scoped] : interactiveStart ? interactiveClause(part) : clause(part)) {
          actions.push({ ...intent, path: 'step-' + (actions.length + 1), line: line + 1, wording: part });
        }
      }
      if (!never) continue;
      const rule = never[1];
      forbid.push(rule[0].toUpperCase() + rule.slice(1));
      if (destinationOnly.test(rule)) {
        arrivalLine ??= line + 1;
        if (!actions.length) issue ??= { problem: 'arrival', problemLine: line + 1 };
      } else if (/^interact\b/i.test(rule) ||
          /^(?:click|activate|use|press|follow|open|choose) (?:on )?(?:anything|controls?|buttons?|links?|everything|something|elsewhere|there)\b/i.test(rule)) {
        issue ??= { problem: 'arrival', problemLine: line + 1 };
      } else if (/[;,]|\b(?:and|then|except|unless|instead|interact|or|after|before)\b/i.test(rule) ||
          (!consequential.some(pattern => pattern.exec(rule)?.index === 0) &&
          !/^(?:apply|check ?out|add .+ to (?:the )?(?:cart|basket))\b/i.test(rule) &&
          !/^(?:open|follow|choose|activate|click) (?!any\b|a\b|the\b).+$/i.test(rule))) {
        issue ??= { problem: 'permission', problemLine: line + 1 };
      }
    }
  }
  let last = actions.at(-1);
  const opener = actions.at(-2);
  if (interactiveStart && opener?.kind === 'launcher') {
    const request = dialogAction(last.wording);
    if (request) {
      Object.assign(last, request);
      // Seal the document before loading it. Ambiguous earlier steps can
      // only move the script restriction earlier, never later.
      opener.nativeFrom = actions.filter(action => action.kind === 'link').length;
    }
  }
  if ((stop || arrivalLine) && last?.kind === 'unknown' && (pageResult.test(last.wording) || /^the dialog closes$/i.test(last.wording))) {
    last = actions.at(-2);
  }
  if (!last) issue ??= { problem: 'stop', problemLine: 1 };
  else if (stop || arrivalLine) {
    const navigation = stop ? linkEndpoint(stop, last.name) : { endpoint: 'page' };
    const reveal = /^stop when (?:the )?(.+?) appears?$/i.exec(stop);
    if (arrivalLine && !['link', 'open'].includes(last.kind)) {
      issue ??= { problem: 'arrival', problemLine: arrivalLine };
    } else if (arrivalLine && !navigation) {
      issue ??= { problem: 'stop', problemLine: stopLine };
    } else if (last.kind === 'launcher' && /^stop when (?:the )?dialog opens$/i.test(stop)) {
      last.endpoint = 'modal';
    } else if (last.kind === 'dialogAction' && /^stop when (?:the )?dialog closes$/i.test(stop)) {
      last.endpoint = 'dismiss';
    } else if (last.kind === 'choice' && lower(stop) === 'stop when ' + lower(last.name) + ' is selected') {
      last.endpoint = 'selected';
    } else if (last.kind === 'expand' && reveal) {
      last.endpoint = 'reveal';
      last.subject = reveal[1];
      if (/\b(?:or|and|then)\b/i.test(last.subject)) issue ??= { problem: 'ambiguousOutcome', problemLine: stopLine };
    } else if (last.kind === 'cancel' && /^stop when (?:you )?return home$/i.test(stop)) {
      last.endpoint = 'home';
    } else if (last.kind === 'open' && lower(last.name) === 'next' && /^stop at (?:the )?review$/i.test(stop)) {
      last.kind = 'next';
      last.endpoint = 'review';
    } else if (last.kind === 'add' && /^stop at (?:the )?updated cart$/i.test(stop)) {
      last.endpoint = 'cart';
    } else if (['link', 'open'].includes(last.kind) && navigation) {
      Object.assign(last, { kind: 'link' }, navigation);
    } else if (last.kind !== 'cancel' || !/^stop when (?:the )?dialog closes$/i.test(stop)) {
      issue ??= { problem: 'stop', problemLine: stopLine };
    }
  }
  if (interactiveStart && last === actions.at(-1) && last?.kind === 'expand' &&
      panelAllowed(last.name, retainPanel) &&
      !last.top && !last.section && !stop && !arrivalLine && !issue) {
    const request = /^(?:please )?expand (?:the )?(.+)$/i.exec(last.wording);
    if (request && unquote(request[1]) === last.name) last.sealedPanel = true;
  }
  const cart = actions.filter(a => ['quantity', 'add'].includes(a.kind));
  if (cart.length && (cart.length !== 2 || actions.at(-2)?.kind !== 'quantity' || last?.endpoint !== 'cart' ||
      forbid.some(rule => /\b(?:cart|basket|add|quantity)\b/i.test(rule)))) {
    issue ??= { problem: 'permission', problemLine: cart[0].line };
  }
  return { tasks, actions, forbid, stop, ...issue };
}

// A prohibition alone can end a journey, but cannot opt into a different
// heading check. Explicit heading requests retain the level-one rule.
export function permitsSoleHeading(route, environment) {
  const [action] = route.actions;
  return environment === 'Public' && Boolean(route.stop) && route.actions.length === 1 &&
    action.kind === 'link' && action.endpoint === 'page';
}

// Shared by the local edit review and the complete interactive route check.
export function blockedGuestAction(item, rules) {
  return unsafeGuestAction(item.name) || (item.choiceHeading && unsafeGuestAction(item.choiceHeading)) || forbidden(item, rules);
}

// Only an operator supplies the isolated host and its separate cart opt-in.
export function capability(route, environment, simulateCart, interactive, article = false) {
  if (article) {
    const [index, target] = route.actions;
    if (interactive || environment !== 'Public' || simulateCart || route.actions.length !== 2 ||
        !route.actions.every(a => a.kind === 'link' && a.navigation?.area === 'page') ||
        !findArticle.test(target.wording) || lower(index.name) === lower(target.name)) {
      return { problem: 'article', problemLine: target?.line ?? 1 };
    }
  }
  if (interactive || article) {
    let launched = false;
    for (const item of route.actions) {
      if (launched && item.kind !== 'dialogAction') return { problem: 'afterDialog', problemLine: item.line };
      launched = item.kind === 'launcher';
      if (item.kind === 'dialog' || (!item.navigation && ['link', 'open'].includes(item.kind) && / dialog$/i.test(item.name))) {
        return { problem: 'controlType', problemLine: item.line };
      }
      if (!['focus', 'hover', 'check', 'uncheck', 'open', 'link', 'button', 'expand', 'choice', 'launcher', 'dialogAction'].includes(item.kind) ||
          item.results || !item.name) return { problem: 'wording', problemLine: item.line };
      const panel = item === route.actions.at(-1) && item.kind === 'expand' && item.sealedPanel && panelSubject(item.name);
      if (panel ? forbidden(item, route.forbid) : blockedGuestAction(item, route.forbid)) {
        return { problem: 'permission', problemLine: item.line };
      }
    }
  }
  const interaction = route.actions.find(a => a.requires);
  if (interaction) return { problem: 'interaction', problemLine: interaction.line };
  const action = route.actions.find(a => a.kind === 'quantity' || a.kind === 'add' ||
    (environment !== 'Local' && ['home', 'review', 'reveal'].includes(a.endpoint)));
  if (action && (environment !== 'Local' || simulateCart !== true)) {
    return { problem: 'unsupported', problemLine: action.line };
  }
}

export function forbidden({ name }, rules) {
  return Boolean(name && rules.some(rule => !destinationOnly.test(rule) && lower(rule).includes(lower(name))));
}

export const identity = ({ role, name }) => ({ role, name });
const container = (scope, item) => scope.role === 'page'
  ? item.within.findLast(part => part.name) : scope;

// Strip observation-local IDs before comparing two live reads. Keep every
// alternative, including those with a shared address or a disabled method.
export function resolve(intent, observation, route, environment, previous, context) {
  if (observation.status !== 'observed') return { reason: 'evidence' };
  const linkName = observation.question?.linkName;
  if (linkName !== undefined && (environment !== 'Public' || intent.kind !== 'link' || intent.name !== linkName)) {
    return { reason: 'evidence' };
  }
  const { scope, controls, url, headings } = observation.browserState.value;
  const { kind, name, value, presentation } = intent;
  if (kind === 'unknown') return { reason: 'wording' };
  if (intent.results && previous?.check !== 'results') return { reason: 'scope' };
  if (kind === 'dialogAction') {
    if (!context?.interactive || previous?.check !== 'dialog' || previous.nativeFrom === undefined ||
        scope.role !== 'dialog' || previous.shows?.name !== scope.name || previous.shows.role !== scope.role) {
      return { reason: 'scope' };
    }
    const matches = controls.filter(c => c.name && lower(c.name) === lower(name));
    if (matches.length !== 1) return { reason: matches.length ? 'competingControl' : 'missing' };
    const [{ ref, ...item }] = matches;
    if (item.role !== 'button' || item.disabled || item.method !== 'click' || item.within.length) return { reason: 'dismiss' };
    return { scope, url, headings: [], options: [item], interactive: true };
  }
  const selection = kind === 'choice' && context?.interactive ? locateChoice(intent, headings, controls) : undefined;
  if (kind === 'choice' && !selection) return { reason: 'unsupported' };
  if (selection?.reason) return selection;
  if (kind === 'launcher') {
    const shorter = navigationBase(name);
    if (!context?.interactive || controls.some(c => c.name && (lower(c.name) === lower(shorter) ||
        (lower(c.name) === lower(name) && c.role !== 'button')))) return { reason: 'competingControl' };
  }
  const roles = { launcher: ['button'], choice: ['tab', 'radio', 'checkbox'], focus: ['button', 'link'], hover: ['button', 'link'], check: ['checkbox'], uncheck: ['checkbox'],
    quantity: ['combobox'], next: ['button'], add: ['button'],
    query: ['searchbox'], search: ['button'], select: ['combobox'], enter: ['textbox', 'searchbox'],
    open: ['button', 'link'], link: ['link'], button: ['button'], expand: ['button'], dialog: ['button'], cancel: ['button'] };
  const candidates = selection ? [selection.item] : intent.navigation
    ? controls.filter(item => item.name && navigationCandidate(item, intent.navigation, name))
    : controls;
  if (intent.navigation?.area === 'sidebar') {
    if (candidates.length > 1 || candidates.some(item => !roles[kind].includes(item.role))) return { reason: 'competingControl' };
  } else if (intent.navigation && candidates.some(item => item.role !== 'link' || lower(item.name) !== lower(name))) {
    return { reason: 'competingControl' };
  }
  const matches = candidates.filter(item => item.name && roles[kind].includes(item.role) &&
    (kind === 'query' || matchesName(item.name, name, item.role === 'link' && item.presentation === 'image')) &&
    (!presentation || presentation === item.presentation) &&
    (!intent.top || (item.within.some(s => s.role === 'navigation') &&
      !item.within.some(s => ['main', 'contentinfo', 'complementary'].includes(s.role)))) &&
    (!intent.section || item.within.some(s => s.name && lower(s.name) === lower(intent.section))) &&
    (kind !== 'add' || item.within.some(s => s.role === 'region' && s.name && s.name === previous?.within?.name)) &&
    (kind !== 'quantity' || item.within.some(s => s.role === 'region' && s.name && lower(s.name) === lower(intent.item))) &&
    (!intent.menu || item.within.some(s => s.role === 'navigation' && s.name && lower(s.name) === lower(intent.menu))));
  if (!matches.length) return { reason: 'missing' };
  const options = matches.map(({ ref, ...control }) => control);
  const decision = { scope, url, headings: headings.filter(h => h.level === 1), options };
  if (context?.interactive || context?.article) {
    if (scope.role !== 'page') return { reason: 'scope' };
    if (options.length !== 1) return { reason: 'indistinguishable' };
    const [item] = options;
    if (intent.sealedPanel) {
      if (intent !== route.actions.at(-1) || kind !== 'expand' || !panelAllowed(item.name, true) ||
          item.role !== 'button' || item.within.some(s => unsafeGuestAction(s.name)) ||
          controls.filter(c => c.name && lower(c.name) === lower(name)).length !== 1) return { reason: 'permission' };
    } else if (unsafeGuestAction(item.name)) return { reason: 'permission' };
    if (selection) {
      if (item.within.some(s => s.name && unsafeGuestAction(s.name))) return { reason: 'permission' };
      if ((item.role === 'tab' ? item.selected : item.checked) !== false) return { reason: 'choiceState' };
      decision.choice = selection.choice;
    }
    if (item.destination && unsafeGuestAction(new URL(item.destination).pathname)) {
      if (item.role !== 'link' || !['focus', 'hover'].includes(kind) ||
          item.within.some(s => unsafeGuestAction(s.name))) return { reason: 'permission' };
      decision.protectedAnchor = true;
    }
    if (item.role === 'checkbox' && item.checked !== (kind === 'uncheck')) return { reason: 'state' };
    if (kind === 'launcher' && item.within.some(s => unsafeGuestAction(s.name))) return { reason: 'permission' };
    if (item.role === 'button' && !['focus', 'hover', 'launcher'].includes(kind) && item.expanded !== false) {
      return { reason: 'unsupported' };
    }
    decision.interactive = true;
  }
  if (intent.endpoint === 'reveal') decision.effect = { subject: intent.subject };
  if (['home', 'review', 'cart'].includes(intent.endpoint)) {
    const fields = [];
    for (const step of context.steps.toReversed()) {
      if (step.check !== 'value') break;
      fields.unshift({ control: step.control, value: step.value, within: step.within });
    }
    if (!fields.length || fields.some(field => !field.within)) return { reason: 'evidence' };
    decision.effect = { fields };
    if (intent.endpoint === 'home') {
      const home = context.initial;
      const titles = home.headings.filter(h => h.level === 1);
      if (titles.length > 1) return { reason: 'ambiguousOutcome' };
      if (!titles[0]?.name || home.scope.role !== 'page' || url === home.url) return { reason: 'evidence' };
      Object.assign(decision.effect, { url: home.url, heading: titles[0].name });
    }
  }
  if (kind === 'quantity') decision.effect = { empty: true };
  if (options.length > 1) {
    const labels = options.map(item => JSON.stringify([identity(item), container(scope, item), item.presentation]));
    if (new Set(labels).size !== options.length) return { reason: 'indistinguishable' };
  }
  for (const item of options) {
    if (item.disabled || !item.method) return { reason: 'unsupported' };
    if (decision.effect && (environment !== 'Local' || scope.role !== 'page')) return { reason: 'unsupported' };
    if (kind === 'quantity' || kind === 'add') {
      if (context?.simulateCart !== true || container(scope, item)?.role !== 'region') return { reason: 'permission' };
      if (kind === 'quantity' && (item.value !== '1' || item.optionValue !== '1' ||
          lower(container(scope, item).name) !== lower(intent.item))) return { reason: 'value' };
    }
    if (decision.effect?.fields) {
      const within = container(scope, item);
      if (within?.role !== (kind === 'add' ? 'region' : 'form') ||
          decision.effect.fields.some(field => field.within.role !== within.role || field.within.name !== within.name ||
            field.control.role !== (kind === 'add' ? 'combobox' : 'textbox'))) return { reason: 'scope' };
    }
    if (environment === 'Public' && !decision.interactive && item.role !== 'link') return { reason: 'unsupported' };
    // A passive link's address identifies the control. It is never a requested effect.
    const destination = decision.protectedAnchor ? undefined : item.destination;
    const effect = [item.name, destination?.replace(/[-_]/g, ' '), value].filter(Boolean).join(' ');
    if (consequential.some(pattern => pattern.test(effect)) ||
        forbidden(item, route.forbid) || forbidden(intent, route.forbid) ||
        /\b(?:apply|check ?out|sign in|log in|sign out|log out)\b/i.test(effect) ||
        (kind !== 'add' && /\badd\b.*\b(?:cart|basket)\b/i.test(effect))) return { reason: 'permission' };
    if (item.role === 'link') {
      if (!item.destination || item.destination === url || new URL(item.destination).origin !== new URL(url).origin) {
        return { reason: 'destination' };
      }
    } else if (decision.interactive) {
      continue;
    } else if (item.method === 'selectOption') {
      if ((scope.role !== 'dialog' && kind !== 'quantity') || item.value === value) return { reason: 'value' };
    } else if (item.method === 'fill') {
      if (item.value !== '') return { reason: 'value' };
    } else if (['home', 'review', 'cart'].includes(intent.endpoint)) {
      if (item.method !== 'click') return { reason: 'unsupported' };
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
  if (decision.interactive) {
    step.scopePath = item.within;
    if (decision.choice) step.choice = decision.choice;
    if (intent.navigation) step.navigation = intent.navigation;
    if (['focus', 'hover', 'check', 'uncheck'].includes(intent.kind)) step.input = intent.kind;
    if (item.destination && step.input !== 'click') step.anchor = item.destination;
    if (decision.protectedAnchor) step.protectedAnchor = true;
  }
  if (decision.effect) step.effect = decision.effect;
  if (within) step.within = within;
  if (item.presentation) step.presentation = item.presentation;
  if (intent.kind === 'launcher') {
    step.check = 'dialog';
    if (intent.nativeFrom !== undefined) step.nativeFrom = intent.nativeFrom;
  } else if (intent.kind === 'dialogAction') {
    step.check = 'dismiss';
    step.hides = scope;
  } else if (step.choice) {
    step.check = 'selected';
  } else if (decision.interactive && step.input !== 'click') {
    step.check = item.role === 'checkbox' ? 'checked' : step.input;
  } else if (decision.interactive && item.role === 'button') {
    step.check = 'disclosure';
    if (intent.sealedPanel) step.sealedPanel = true;
  } else if (input === 'fill' || input === 'selectOption') {
    Object.assign(step, { value: intent.value, change: input === 'selectOption', check: 'value' });
  } else if (decision.effect) {
    step.check = intent.endpoint;
    if (step.check === 'home') step.url = decision.effect.url;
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
  const heading = lower(name);
  if (intent.heading) return heading === lower(intent.heading);
  if (intent.matchLink) return heading === lower(step.control.name);
  const subject = title(step.control.name).replace(/^read /, '');
  if (heading === lower(step.control.name) || heading === subject) return true;
  // Allow a short content-type suffix only when the author asked for it.
  if (!intent.endpoint || intent.endpoint === 'heading') return false;
  return Boolean(heading.startsWith(subject + ' ') && heading.endsWith(' ' + intent.endpoint) &&
    heading.slice(subject.length + 1).split(' ').length <= 2);
}
