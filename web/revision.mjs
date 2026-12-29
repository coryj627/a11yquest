import { isDeepStrictEqual } from 'node:util';
import { briefSteps, Problem } from './author.mjs';
import { blockedGuestAction, capability, dialogAction, headingChoice, requirements, unquote } from './intent.mjs';
import { choiceType } from './guided.js';

const unclear = 'Name the link, value or section to change. For a section, include what should appear. For a search, include the new term and the title to open. Keep the same route and stopping rule.';
const panelHelp = 'Name the new section to expand. If you include the current section, use its name from the saved plan. Keep the other steps and stop when the section opens.';
const unclearPair = 'Name the current choice and its replacement. For the last dialog button, include both its current name and the button you want instead. Keep the same heading and dialog.';
const choiceHelp = 'Name the new choice, then the current choice shown in the saved plan. For example, “Select Wide instead of Compact.”';
const buttonHelp = 'Name the new button and the current last dialog button. For example, “Activate Close instead of Proceed.” Keep the same stopping point.';
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const articleHelp = 'Name a different article, for example “Open Forest Trails instead.” The first link stays the same.';

// The second line names a replacement for the existing final activation.
// “Stop by” cannot create a new endpoint or add a dismissal to the plan.
function replacementLines(lines) {
  if (lines.length > 2) {
    throw new Problem('Use one line for the choice and one for the last dialog button. Remove any other instructions.', 'change', 3);
  }
  const [first, last] = lines.map(line => line.replace(/[.!]$/, ''));
  const selection = /^(?:please )?(?:pick|choose|select) (?:(?:the )?(radio button|checkbox|tab) )?(.+?) instead of(?: (.+))?$/i.exec(first);
  if (!selection && lines.length === 1) return;
  if (!selection?.[3]) throw new Problem(choiceHelp, 'change', 1);
  const [, type, next, prior] = selection;
  const change = { prior: unquote(prior), next: unquote(next), type };
  if (lines.length === 1) return change;
  const final = /^(?:please )?(?:stop by (?:activating|clicking)|activate|click) (.+?) instead of (.+)$/i.exec(last);
  if (!final) throw new Problem(buttonHelp, 'change', 2);
  return { ...change, button: unquote(final[2]), action: 'Activate ' + final[1] };
}

// A named replacement is always bound to its approved action. Reuse
// the normal choice and dialog parsers for the replacement labels.
function replacements(phrase) {
  if (!/^instead of /i.test(phrase)) return;
  const clauses = phrase.split(/,? and instead of /i);
  const choice = /^instead of (?:picking|choosing|selecting) (.+?) (?:pick|choose|select) (.+)$/i.exec(clauses[0]);
  const last = clauses.length === 2 && /^(.+?) as the last step,? (.+)$/i.exec(clauses[1]);
  if (!choice || (clauses.length > 1 && !last)) throw new Problem(unclearPair, 'change');
  return { prior: choice[1], next: choice[2], button: last?.[1], action: last?.[2] };
}

// Parse the resulting brief again. The old step paths and restrictions
// constrain the edit even when the new text looks like more instructions.
export function revise(parent, request) {
  const { plan, draft } = parent;
  const article = plan.articlePolicy === 1;
  function valid(condition) {
    if (!condition) throw new Problem(article ? articleHelp : unclear, 'change');
  }
  valid(plan.discovered === 1 && !draft.definition.sequences.length);
  let lines;
  try { lines = briefSteps(request); }
  catch (error) { throw new Problem(error.message, 'change'); }
  const lastStep = plan.steps.at(-1);
  const retainPanel = Boolean(lastStep?.sealedPanel);
  function checkPanel(ok) {
    if (!ok) throw new Problem(panelHelp, 'change');
  }
  if (retainPanel) checkPanel(lines.length === 1);
  const choiceEdit = plan.steps.some(s => s.choice) ? replacementLines(lines) : undefined;
  if (!choiceEdit) valid(lines.length === 1);
  const words = lines[0].replace(/[.!]$/, '');
  const reminder = /(?:\. | and )(still cancel|keep (?:the )?same (.+))$/i.exec(words);
  const phrase = reminder ? words.slice(0, reminder.index) : words;
  const start = plan.guestPolicy === 2 || article ? plan.start : undefined;
  const original = requirements(draft.tasks.join('\n'), start, retainPanel);
  const tasks = [...original.tasks];
  const expected = structuredClone(original.actions);
  const changes = new Map();

  const pair = choiceEdit ?? (article || /^instead of expanding /i.test(phrase) ? undefined : replacements(phrase));
  const replacePanel = retainPanel && !pair;
  function only(matches) {
    const steps = plan.steps.filter(matches);
    if (steps.length !== 1) {
      if (choiceEdit) throw new Problem(choiceHelp, 'change', 1);
      throw new Problem(pair ? unclearPair : unclear, 'change');
    }
    return steps[0];
  }
  function replace(intent, wording) {
    const index = intent.line - 1;
    const prior = intent.wording;
    valid(tasks[index].split(prior).length === 2);
    tasks[index] = tasks[index].replace(prior, () => wording);
    for (const action of expected) {
      if (action.line === intent.line && action.wording === prior) action.wording = wording;
    }
  }
  function value(text) {
    valid(text.trim() === text && text.length && !/\b(?:then|also|never|instead|stop|do not|and)\b|[.!?;\n]/i.test(text));
    return text;
  }
  let stop = original.stop;
  function replaceStop(next) {
    const index = tasks.findIndex(line => line.includes(stop));
    valid(stop && index >= 0 && tasks.join('\n').split(stop).length === 2);
    tasks[index] = tasks[index].replace(stop, () => next);
    stop = next;
  }
  const intentFor = step => expected.find(a => a.path === step.path);
  function changeLink(step, title) {
    const intent = intentFor(step);
    valid(!same(title, intent.name) && ['open', 'link'].includes(intent.kind));
    const name = value(title);
    const wording = intent.wording;
    const offset = wording.toLowerCase().lastIndexOf(intent.name.toLowerCase());
    valid(offset >= 0);
    replace(intent, wording.slice(0, offset) + name + wording.slice(offset + intent.name.length));
    // Only a literal bound to the full original link name may move with it.
    // Reparse below to catch any change in the meaning of the stopping rule.
    if (intent.heading && same(intent.heading, intent.name)) {
      valid(stop.split(intent.heading).length === 2);
      replaceStop(stop.replace(intent.heading, () => name));
      intent.heading = name;
    }
    intent.name = name;
    changes.set(step.path, 'target');
    // A separate line repeating the old heading must be re-confirmed too.
    const repeated = expected[expected.indexOf(intent) + 1];
    if (repeated?.kind === 'unknown') {
      valid(repeated.wording.toLowerCase().includes(step.shows.name.toLowerCase()));
      replace(repeated, 'The ' + name + ' heading appears');
    }
  }

  const search = /^search for (.+?) (?:instead )?and (?:use|open|follow) (?:the )?(?:text )?title (?:of|for) (.+)$/i.exec(phrase);
  // A choice has only one possible subject on a one-link journey. Do not
  // infer a replacement link among several actions or a dependent result.
  const [first] = plan.steps;
  const singleLink = plan.steps.length === 1 && first.check === 'destination' &&
    first.control.role === 'link' && first.input === 'click';
  const pick = /^(open|follow|choose|select) (.+?) instead$/i.exec(phrase);
  const link = pick && (/^(open|follow)$/i.test(pick[1]) || (singleLink && same(pick[1], 'choose')));
  const field = /^change (?:the )?(.+?) to (.+?)(?: instead)?$/i.exec(phrase);
  const section = /^expand (.+?) instead and (stop when (?:the )?(.+?) appears?)$/i.exec(phrase);
  if (article) {
    const title = field && same(field[1], 'article') ? field[2] : undefined;
    const find = /^find (.+?) and open the article(?: instead)?$/i.exec(phrase);
    const from = /^instead of opening (.+?),? open (.+)$/i.exec(phrase);
    const to = /^open (.+?) instead of (.+)$/i.exec(phrase);
    const prior = from?.[1] ?? to?.[2];
    const replacement = link ? pick[2] : title ?? find?.[1] ?? from?.[2] ?? to?.[1];
    valid(replacement && !reminder && lastStep?.check === 'destination' &&
      (!prior || same(unquote(prior), lastStep.control.name)));
    changeLink(lastStep, unquote(replacement));
  } else if (replacePanel) {
    // Only the section name may move. Reparse the complete request below
    // with the saved request block, even for an ordinary replacement name.
    const target = intentFor(lastStep);
    const expand = /^(?:please )?expand (.+?) instead(?: of (.+))?$/i.exec(phrase);
    const instead = /^instead of expanding (.+?),? expand (.+)$/i.exec(phrase);
    const prior = expand?.[2] ?? instead?.[1] ?? field?.[1];
    const label = expand?.[1] ?? instead?.[2] ?? field?.[2] ?? '';
    const name = unquote(label);
    checkPanel(start && target?.kind === 'expand' && target.sealedPanel && !reminder &&
      (!prior || same(unquote(prior), lastStep.control.name)) && !same(name, lastStep.control.name) &&
      /^[\p{L}\p{N}][\p{L}\p{N} '-]*$/u.test(name) &&
      !/\b(?:or|then|also|never|instead|stop|not|and|activate|expand|open|click|follow|unless|except|under|using|press|focus|hover|select|check|visit|go|change)\b/i.test(name));
    replace(target, 'Expand ' + label);
    target.name = name;
    changes.set(lastStep.path, 'panel');
  } else if (pair) {
    const step = only(s => s.check === 'selected' && s.choice && same(s.control.name, pair.prior));
    const choice = intentFor(step);
    if (pair.type && !same(choiceType[step.control.role], pair.type)) {
      throw new Problem('The control type differs from the saved choice. Keep the same type or use just the option names.', 'change', 1);
    }
    if (choice.endpoint === 'selected') {
      throw new Problem('Your stopping rule names the original choice. Start a new journey to change that rule.', 'change', 1);
    }
    const wording = 'Pick ' + pair.next + ' under the ' + choice.choiceHeading + ' heading';
    const next = headingChoice(wording);
    if (reminder || !start || choice.kind !== 'choice' || !next || !same(choice.name, pair.prior) ||
        same(next.name, choice.name) || next.choiceHeading !== choice.choiceHeading) {
      if (choiceEdit) throw new Problem(choiceHelp, 'change', 1);
      throw new Problem(unclearPair, 'change');
    }
    if (choiceEdit && blockedGuestAction(next, original.forbid)) {
      throw new Problem('The new choice is outside the visit rules or your original restrictions. No visit started.', 'change', 1);
    }
    replace(choice, wording);
    choice.name = next.name;
    changes.set(step.path, 'choice');
    if (pair.action) {
      const end = plan.steps.at(-1);
      const last = intentFor(end);
      const action = dialogAction(pair.action);
      if (end.check !== 'dismiss' || last.kind !== 'dialogAction' || !action ||
          !same(end.control.name, pair.button) || !same(last.name, pair.button) || same(last.name, action.name)) {
        if (choiceEdit) throw new Problem(buttonHelp, 'change', 2);
        throw new Problem(unclearPair, 'change');
      }
      if (choiceEdit && blockedGuestAction(action, original.forbid)) {
        throw new Problem('The new button is outside the visit rules or your original restrictions. No visit started.', 'change', 2);
      }
      replace(last, 'Activate ' + action.name);
      last.name = action.name;
      changes.set(end.path, 'dismiss');
    }
  } else if (section) {
    const target = plan.steps.at(-1);
    valid(target.check === 'reveal');
    const intent = intentFor(target);
    const name = value(section[1]);
    valid(!same(intent.name, name));
    replace(intent, 'Expand ' + name);
    intent.name = name;
    intent.subject = value(section[3]);
    replaceStop(section[2]);
    changes.set(target.path, 'section');
  } else if (search) {
    const input = only(s => s.input === 'fill' && intentFor(s).kind === 'query');
    const query = intentFor(input);
    const button = expected[expected.indexOf(query) + 1];
    const target = only(s => s.check === 'destination' && intentFor(s) === expected[expected.indexOf(button) + 1]);
    valid(button.kind === 'search' && target.presentation === 'text' && query.value !== search[1]);
    replace(query, 'Search for ' + value(search[1]) + ' using the ' + button.name + ' button');
    query.value = button.query = search[1];
    changes.set(query.path, 'value');
    changes.set(button.path, 'results');
    changeLink(target, search[2]);
  } else if (link) {
    const target = plan.steps.at(-1);
    valid(target.check === 'destination' && !intentFor(target).results);
    let name = pick[2].replace(/^the /i, '').replace(/ link$/i, '');
    if (same(pick[1], 'choose')) {
      valid(!/\b(?:or|except|unless|using|button|dialog|menu|cover|picture|instead of)\b/i.test(name));
    }
    if (intentFor(target).endpoint === 'article') name = name.replace(/ article$/i, '');
    changeLink(target, name);
  } else {
    valid(pick || field);
    const step = only(s => pick ? s.input === 'selectOption' :
      s.value !== undefined && same(s.control.name, field[1]));
    const intent = intentFor(step);
    const next = value((pick ?? field)[2]);
    valid(['select', 'enter', 'quantity'].includes(intent.kind) && next !== intent.value);
    replace(intent, intent.kind === 'quantity' ? 'Set quantity for ' + intent.item + ' to ' + next :
      intent.kind === 'select' ? 'Change ' + intent.name + ' to ' + next :
      'Enter ' + next + ' for ' + intent.name);
    intent.value = next;
    changes.set(step.path, 'value');
    const last = plan.steps.at(-1);
    if (['cart', 'review'].includes(last.check)) changes.set(last.path, 'dependent');
  }
  if (reminder) {
    if (singleLink && /^(?:stop|stopping point|stopping rule)$/i.test(reminder[2])) {
      // A bound literal can normally move with a renamed link. An explicit
      // reminder to keep the stop must never silently change that literal.
      valid(original.stop && stop === original.stop);
    } else if (reminder[2]) {
      const kept = only(s => s.value !== undefined && same(s.control.name, reminder[2]));
      valid(!changes.has(kept.path));
    } else valid(['closure', 'home'].includes(plan.steps.at(-1).check));
  }
  const brief = tasks.join('\n');
  const route = requirements(brief, start, retainPanel);
  const unchanged = !route.problem && isDeepStrictEqual(route.actions, expected) &&
    route.stop === stop && isDeepStrictEqual(route.forbid, original.forbid);
  if (replacePanel) checkPanel(unchanged && !capability(route, plan.environment, false, true));
  else valid(unchanged && (!article || !capability(route, plan.environment, false, false, true)));
  const listSource = singleLink && plan.environment === 'Public' && [1, 2].includes(plan.guestPolicy) &&
    changes.get(first.path) === 'target' && first.within?.role === 'listitem' && first.within.name
    ? first : undefined;

  // Compare proposals before dispatch and confirmed effects before continuing.
  // Only a changed destination or results page may introduce a new URL.
  function matches(step, finished, observed) {
    const prior = plan.steps.find(s => s.path === step.path);
    if (!prior) return false;
    const change = changes.get(step.path);
    const renamed = ['target', 'section', 'choice', 'dismiss', 'panel'].includes(change);
    if (prior.sealedPanel) {
      if (!finished && step.sealedPanel !== true) return false;
      if (finished && (!/^[a-f0-9]{64}$/.test(step.sealedPanel) ||
          (step.sealedPanel !== prior.sealedPanel) !== replacePanel)) return false;
    }
    if (renamed && !same(step.control.name, intentFor(prior).name)) return false;
    if (article && (!isDeepStrictEqual(step.navigation, prior.navigation) ||
        (renamed && step.url === prior.url))) return false;
    if ((pair || replacePanel) && (!isDeepStrictEqual(step.choice, prior.choice) || step.nativeFrom !== prior.nativeFrom ||
        !isDeepStrictEqual(step.navigation, prior.navigation))) return false;
    if (change === 'value' && step.value !== intentFor(prior).value) return false;
    if (observed && prior.check === 'value' && prior.initial !== observed.value) return false;
    // An edited sample changes only that value in the dependent check.
    // In particular a different home heading must not inherit a Cancel.
    const effect = structuredClone(prior.effect);
    if (change === 'section') effect.subject = intentFor(prior).subject;
    for (const field of effect?.fields ?? []) {
      const source = plan.steps.find(s => changes.get(s.path) === 'value' &&
        isDeepStrictEqual(s.control, field.control) && isDeepStrictEqual(s.within, field.within));
      if (source) field.value = intentFor(source).value;
    }
    if (!isDeepStrictEqual(step.effect, effect)) return false;
    if (finished && (prior.filterList ?? null) !== (step.filterList ?? null)) return false;
    const fields = ['input', 'check', 'within', 'scopePath', 'anchor', 'presentation', 'hides', 'control', 'value', 'url', 'shows'];
    return fields.every(field => {
      if (field === 'scopePath' && listSource && prior.scopePath && step.scopePath &&
          isDeepStrictEqual(step.scopePath.at(-1), step.within) && isDeepStrictEqual(prior.scopePath.at(-1), prior.within) &&
          isDeepStrictEqual(step.scopePath.slice(0, -1), prior.scopePath.slice(0, -1))) return true;
      if (field === 'within' && listSource && step.within?.role === 'listitem' && step.within.name &&
          step.url !== prior.url && isDeepStrictEqual(observed?.sameListAs, prior.within) &&
          isDeepStrictEqual(observed.within.at(-1), step.within)) return true;
      if (change === 'value' && field === 'value') return true;
      if (field === 'shows' && (['section', 'dependent'].includes(change) || (!finished && step.effect))) return true;
      if (renamed && field === 'control') return step.control.role === prior.control.role;
      // The modal identity is observable only after opening it. Compare
      // it before the final action, and again when rebuilding the receipt.
      if (pair && !finished && prior.check === 'dialog' && field === 'shows') return true;
      if (['target', 'results'].includes(change) && ['url', 'shows'].includes(field)) return true;
      if (!finished && prior.check === 'destination' && field === 'shows') return true;
      if (!finished && prior.check === 'results' && ['url', 'shows'].includes(field)) return true;
      return isDeepStrictEqual(step[field], prior[field]);
    });
  }
  return { brief, matches, parent, request: lines.join('\n'), listSource, retainPanel, replacePanel };
}
