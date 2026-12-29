import { actionText, checkText, decisionText, requirement, explanation, startingAddress, validPrivateName } from './guided.js';

const $ = id => document.getElementById(id);
const work = $('work');
const status = $('status');
const hasLink = /^#[a-f0-9]{64}$/.test(location.hash);
const access = hasLink ? location.hash.slice(1) : sessionStorage.getItem('workspace');
if (hasLink) {
  sessionStorage.setItem('workspace', access);
  history.replaceState(null, '', '/');
}
let prepared;
let discovery, restrictedArticles;
let observedUrl;
let busy = false;

function el(tag, text, style) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (style) node.className = style;
  return node;
}

function button(text, act, primary) {
  const node = el('button', text, primary ? 'primary' : '');
  node.type = 'button';
  node.onclick = act;
  return node;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#' + name);
  svg.append(use);
  return svg;
}

function list(items, ordered = false) {
  const node = el(ordered ? 'ol' : 'ul');
  for (const item of items) node.append(el('li', item));
  return node;
}

function details(label, content) {
  const d = el('details');
  d.append(el('summary', label), content);
  return d;
}

function actions(...buttons) {
  const group = el('div', '', 'actions');
  group.append(...buttons);
  work.append(group);
}

function radioGroup(question, choices, context) {
  const group = el('fieldset');
  group.setAttribute('aria-describedby', context.id);
  group.append(el('legend', question));
  for (const [i, option] of choices.entries()) {
    const label = el('label', option.label);
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'option';
    radio.value = i;
    if (option.destination) {
      const description = el('span', option.label);
      description.append(el('small', 'Destination — ' + option.destination),
        el('small', 'Expected result — ' + option.expected));
      label.replaceChildren(description);
    }
    label.prepend(radio);
    group.append(label);
  }
  return group;
}

function clearInvalid() {
  for (const input of work.querySelectorAll('[aria-invalid]')) {
    input.removeAttribute('aria-invalid');
    input.setAttribute('aria-describedby', input.id + 'Hint');
  }
}

// The host counts nonblank steps. Keep their offsets for native text selection.
const stepLines = text => [...text.matchAll(/[^\n]+/g)].filter(([line]) => line.trim());

function focusStep(input, index) {
  input.focus();
  const line = stepLines(input.value)[index];
  if (line) input.setSelectionRange(line.index, line.index + line[0].length);
}

function problem(message, field, step, recovery) {
  const err = $('error');
  err.hidden = false;
  err.replaceChildren(message + ' ');
  const input = field && $(field);
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', field + 'Hint error');
    const link = el('a', field === 'choice' ? 'Go to choices' : 'Go to ' + input.labels[0].textContent);
    link.href = '#' + field;
    if (step) {
      link.textContent = (field === 'change' ? 'Go to line ' : 'Go to step ') + step + ' in ' + input.labels[0].textContent;
      link.onclick = event => {
        event.preventDefault();
        focusStep(input, step - 1);
      };
    }
    err.append(link);
  } else if (recovery) {
    const link = el('a', recovery === 'change' ? 'Return to your change' : 'Return to your steps');
    link.href = '#' + recovery;
    err.append(link);
  }
  $('issues').hidden = false;
  $('issues').querySelector('ol').append(el('li', message));
  err.focus();
}

function post(action, data, signal) {
  return fetch('/api/' + action, { method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'X-Workspace': access }, body: JSON.stringify(data) });
}

async function request(action, data, next, wait = '', fail = problem, signal) {
  if (busy) return;
  busy = true;
  $('error').hidden = true;
  clearInvalid();
  status.textContent = wait;
  const controls = [...work.querySelectorAll('button:not(.stop), input, textarea')];
  if (action !== 'home') controls.push($('saved'));
  for (const control of controls) control.disabled = true;
  try {
    const res = await post(action, data, signal);
    if (res.status === 403) return fail('Open the private link your operator provided for this session.');
    const result = res.ok && action === 'download' ? await res.blob() : await res.json();
    if (!res.ok) {
      for (const control of controls) control.disabled = false;
      return fail(result.error, result.field, result.step);
    }
    next(result);
  } catch {
    fail(action.startsWith('explore') ? 'The connection was interrupted. Check what happened before you try again.'
      : action.startsWith('provider') ? 'Connection interrupted. Check with the person who set up a11yQuest before sending another request.'
      : action.startsWith('visit') ? 'Connection interrupted. Ask the person who set up a11yQuest to check the visit before trying again.'
      : 'Connection interrupted. Check Saved journeys before allowing another run.');
  } finally {
    busy = false;
    if (status.textContent === wait) status.textContent = '';
    for (const control of controls) control.disabled = false;
  }
}

const preparedStages = [...$('progress').children].map(li => li.textContent);
const guestStages = ['Describe', 'Review visit', 'Explore', 'Review plan', 'Saved journey'];

function progress(step, stages) {
  $('position').textContent = 'Step ' + step + ' of ' + stages.length + ' · ' + stages[step - 1];
  $('progress').replaceChildren(...stages.map((label, index) => {
    const num = index + 1;
    const li = el('li');
    const mark = el('span');
    mark.setAttribute('aria-hidden', 'true');
    mark.append(num < step ? icon('check') : String(num));
    li.replaceChildren(mark, label);
    li.classList.toggle('past', num < step);
    if (num === step) li.setAttribute('aria-current', 'step');
    return li;
  }));
}

const version = s => (s.privateName || s.name) + ' · Revision ' + s.revision;
const nextRevision = s => ({ privateName: s.privateName, revision: s.revision + 1 });

function show(step, heading, { journey, name, initial = false, stages = preparedStages } = {}) {
  $('journeyName').textContent = name ?? (journey?.name ? version(journey) : 'New journey');
  progress(step, stages);
  $('saved').hidden = stages === guestStages && step > 1 && step < 4;
  document.title = heading + ' · a11yQuest';
  // The progress sidebar is hidden at high zoom. Describe the focused
  // heading in the main content without putting private text in tab history.
  const identity = $('identity');
  identity.hidden = !journey?.privateName;
  identity.textContent = identity.hidden ? '' : 'Private name — ' + version(journey);
  $('title').setAttribute('aria-describedby', identity.hidden ? 'position' : 'position identity');
  $('title').textContent = heading;
  $('error').hidden = true;
  status.textContent = '';
  work.replaceChildren();
  if (!initial) $('title').focus();
}

function editor(input = {}, initial = false) {
  show(1, input.source ? 'Revise your journey' : 'Describe your journey',
    { initial, name: input.source ? 'New revision' : undefined, journey: input.source && input });
  work.append($('editor').content.cloneNode(true));
  if (input.source) $('naming').remove();
  else $('privateName').value = input.privateName ?? '';
  const url = $('url');
  const brief = $('brief');
  const article = $('restrictedArticle');
  url.value = input.url || '';
  brief.value = input.brief || '';
  // Native focus can leave the instruction just outside a magnified viewport.
  brief.onfocus = () => brief.scrollIntoView({ block: 'nearest' });
  let replacements = input.replacements ?? [];
  let exploring = false;
  function draft() {
    const lines = stepLines(brief.value);
    return { url: url.value, brief: brief.value, source: input.source, revision: input.revision ?? 1,
      ...(exploring && article.checked && { restrictedArticle: true }),
      privateName: input.source ? input.privateName : $('privateName').value.trim() || undefined,
      earlier: input.earlier?.filter(answer => url.value === input.url &&
        answer.prefix.every((line, i) => lines[i]?.[0].trim() === line)),
      replacements: replacements.filter(({ index, value }) =>
        url.value === input.url && lines[index]?.[0].trim() === value) };
  }
  if (discovery && !input.source) {
    // Native URL validity requires a scheme even for a domain we accept.
    url.type = 'text';
    url.inputMode = 'url';
    url.autocapitalize = 'none';
    url.spellcheck = false;
    const hint = $('urlHint');
    const examples = work.querySelector('.examples');
    const preparedOption = el('details');
    preparedOption.append(el('summary', 'Choose a prepared site instead'));
    const submit = work.querySelector('[type=submit]');
    const instructions = $('briefHint').querySelector('strong');
    const privacy = work.querySelector('.privacy');
    const tools = el('section', '', 'guestTools');
    tools.append(el('h2', 'Check just the page'), el('p', 'Optional. Open one page without building a plan.', 'hint'));
    const check = button('Review a guest visit', () => {
      if (!checkName()) return;
      const current = draft();
      observedUrl = undefined;
      updateAddressActions();
      request('visitpreview', { url: current.url }, choice => reviewVisit(current, choice));
    });
    const suggest = button('Review AI request', () => {
      if (checkName()) reviewProvider(draft());
    });
    const interpret = button('Review AI interpretation', () => {
      if (checkName()) reviewInterpretation(draft());
    });
    const help = el('p', 'Optional. Check how AI would interpret your wording before visiting. Review the text before sharing.', 'hint');
    help.id = 'interpretHint';
    interpret.setAttribute('aria-describedby', help.id);
    function updateAddressActions() {
      const address = URL.parse(startingAddress(url.value));
      suggest.hidden = !observedUrl || address?.href !== observedUrl;
      const next = Boolean(url.value) && !prepared.some(site => site.url === address?.href);
      if (next !== exploring) {
        progress(1, next ? guestStages : preparedStages);
        if (next) {
          examples.replaceWith(preparedOption);
          preparedOption.append(examples);
          preparedOption.open = false;
        } else preparedOption.replaceWith(examples);
      }
      exploring = next;
      $('articleOption').hidden = !exploring || !restrictedArticles;
      if (!exploring && url.value) article.checked = false;
      tools.hidden = interpret.hidden = help.hidden = !exploring || article.checked;
      hint.textContent = exploring
        ? 'A domain uses HTTPS. Review new site shows the address before you allow a visit.'
        : 'Use a prepared site or enter a public domain or full HTTPS address. No visit until you allow it.';
      instructions.textContent = exploring ? 'Give a goal or write one action per line.' : 'Write one action per line.';
      submit.firstChild.textContent = exploring ? 'Review new site ' : 'Review plan ';
      privacy.lastChild.textContent = exploring ? 'Review stays local. No visit or AI sharing.' : 'Review plan stays local. No AI sharing.';
    }
    article.checked = input.restrictedArticle === true;
    article.onchange = updateAddressActions;
    url.oninput = updateAddressActions;
    updateAddressActions();
    tools.querySelector('p').id = 'guestHint';
    check.setAttribute('aria-describedby', 'guestHint');
    const row = el('div', '', 'row');
    row.append(check, suggest);
    tools.append(row);
    work.querySelector('.actions').before(help, interpret, tools);
  }
  for (const site of prepared) {
    const option = button('Use ' + site.name + ' example', () => {
      replacements = [];
      url.value = site.url;
      url.oninput?.();
      brief.value = site.example.map((line, i) => (i + 1) + '. ' + line).join('\n');
      $('error').hidden = true;
      clearInvalid();
      status.textContent = site.name + ' example loaded. Edit any line before review.';
      brief.setSelectionRange(0, 0);
      brief.focus();
    });
    option.setAttribute('aria-describedby', 'exampleHint');
    option.prepend(icon(site.name === 'Story pitch' ? 'storm' : 'book'));
    option.append(el('small', site.url));
    $('examples').append(option);
    $('exampleSteps').append(el('h3', site.name), list(site.example, true));
  }
  function checkName() {
    if (input.source || validPrivateName($('privateName').value)) return true;
    problem('Use a journey name of up to 100 characters on one line. Remove any hidden direction or control characters.', 'privateName');
    return false;
  }
  if (input.source) work.querySelector('.actions').prepend(button('Back to saved version', () => openSaved(input.source)));
  work.querySelector('form').onsubmit = e => {
    e.preventDefault();
    if (!checkName()) return;
    if (exploring) {
      observedUrl = undefined;
      url.oninput();
      explore(draft());
    } else {
      const current = draft();
      if (discovery && !input.source) current.url = startingAddress(current.url);
      preview(current);
    }
  };
}

function stopButton(label, action, token) {
  const stop = button(label, async () => {
    stop.disabled = true;
    status.textContent = 'Stopping…';
    try {
      if (!(await post(action, { token })).ok) throw new Error();
    } catch {
      if (stop.isConnected) {
        stop.disabled = false;
        status.textContent = 'Could not confirm the stop. The time limit still applies.';
      }
    }
  });
  stop.classList.add('stop');
  return stop;
}

function controlLabel(control) {
  const scope = control.within.map(s => s.name).filter(Boolean).join(' / ');
  const state = control.current === undefined ? '' : ' — ' +
    (control.current === 'mixed' ? 'partially ' : control.current ? '' : 'not ') + control.check;
  return '“' + control.name + '” (' + [control.presentation, control.role].filter(Boolean).join(' ') +
    ')' + (scope ? ' in ' + scope : '') + state;
}

function suggestion(result, back, display, guided) {
  const titles = { cancelled: 'Request stopped', action: guided ? 'Suggested action' : 'Suggested first step',
    question: 'Which control did you mean?', stop: 'No clear match' };
  display(titles[result.kind]);
  if (result.controls) {
    const method = { click: 'Activate', fill: 'Fill in', selectOption: 'Select an option in', check: 'Check' };
    work.append(el('p', 'These labels came from the page. Check that they match your intent.'),
      list(result.controls.map(control => method[control.method] + ' ' + controlLabel(control))));
  }
  if (result.kind === 'action') {
    const checks = { destination: 'which page opens', value: 'the resulting value', checked: 'whether it is checked',
      expanded: 'whether it expands', pressed: 'whether the button stays pressed' };
    work.append(el('p', 'The test would check ' + checks[result.controls[0].check] + '.'));
  }
  if (result.kind === 'cancelled') work.append(el('p', 'The provider may already have received the text.'));
  work.append(el('p', guided ? 'This request did not change your choice or activate a control. Return to the question to decide.'
    : 'No action ran. Return to edit your steps or keep them as they are.'));
  actions(button(guided ? 'Return to the question' : 'Return to your draft', back, true));
}

function reviewInterpretation(draft) {
  const { previous, change, brief, url, earlier } = draft;
  const data = previous ? { key: previous.key, request: change } : { url, brief, answers: earlier?.map(a => a.text) ?? [] };
  const back = () => previous ? revisionEditor(previous, change) : editor(draft);
  reviewProvider(draft, back, false, data);
}

function interpretationReview(draft, result, display, back) {
  const { parts, question, accept } = result;
  display(result.local ? 'Review the change found on this computer' : question ? question.text : 'Does this match your request?');
  work.append(el('p', 'Compare each suggestion with your words. No site has been opened and no changes have been saved.', 'lead'));
  if (result.local) {
    work.append(el('p', 'The AI asked a question. This computer found a possible change using your original words.'),
      el('p', draft.change, 'briefCopy'), el('h2', 'Local interpretation'), list(result.local, true),
      el('p', 'Review this change without sharing again, or edit your wording. You still decide whether to visit.'),
      el('h2', 'AI question'), el('p', question.text));
  }
  if (question) work.append(el('p', 'Line ' + question.line + ' — “' + question.source + '”'),
    el('p', 'Edit this line to clarify it. Keep the other steps and any restrictions.'));
  const items = el('ol', '', 'route');
  for (const part of parts) {
    const item = el('li');
    item.append(el('strong', part.wording), el('p', 'Line ' + part.line + ' — “' + part.source + '”', 'hint'));
    if (part.kind === 'stopAtPage') {
      item.append(el('p', 'Check the destination and its identifying heading. Review the exact check before following the link.'));
    } else if (part.kind === 'stopAtHeading') {
      item.append(el('p', 'The linked page must have one visible main heading that identifies it.'));
    }
    if (part.reason) item.append(el('p', part.reason));
    items.append(item);
  }
  if (!result.local) work.append(el('h2', draft.previous ? 'Proposed change' : 'Proposed steps and limits'), items);
  if (result.revised) work.append(el('h2', 'Journey after this change'), list(result.revised, true));
  if (result.blocked) work.append(el('p', result.blocked));
  else if (!accept && !question) work.append(el('p', 'This journey cannot proceed as written. Keep any action or result you still need.'));
  const edit = () => {
    back();
    const line = question?.line ?? parts.find(p => p.reason)?.line ?? 1;
    const field = $(draft.previous ? 'change' : 'brief');
    focusStep(field, line - 1);
    if (question) {
      const match = stepLines(field.value)[line - 1];
      const start = match.index + match[0].length - match[0].trimStart().length + question.offset;
      field.setSelectionRange(start, start + question.source.length);
    }
  };
  const controls = [button(draft.previous ? 'Edit change' : 'Edit brief', () => accept
    ? request('providerstop', { token: accept }, edit, '', edit) : edit(), !accept)];
  if (result.local) controls.push(button('Review local change', () => explore(draft)));
  if (accept) {
    work.append(el('p', 'If these steps match, review a separate choice about visiting the site.'));
    controls.push(button('Use these steps and review visit', () => explore(draft, result), true));
  }
  actions(...controls);
}

function providerDisclosure(review, purpose, { interview, visit }) {
  const { provider, endpoint, model, effort, limits, body } = review;
  const packet = JSON.parse(body);
  const context = JSON.parse(packet.messages[0].content);
  work.append(el('p', purpose + ' It cannot visit the page, act or save a journey.', 'lead'),
    el('h2', 'Who receives it'), el('p', provider + ' at ' + endpoint),
    el('p', model + ' at ' + effort + ' effort. One request, no tools or retries.' +
      (visit ? ' Choose before the visit ends at ' + new Date(visit.until).toLocaleTimeString() + '.' :
        ' This choice expires in 5 minutes.')),
    el('h2', 'Time and cost limits'),
    list(['This request allows ' + limits.timeoutMs / 1000 + ' seconds and up to ' + limits.maxCents +
      ' US cents at list prices. It reserves ' + limits.reserveCents + ' cents. Actual billing may differ.',
    'This session allows ' + limits.maxCalls + ' requests, ' + limits.totalMs / 1000 + ' seconds and ' +
      limits.totalCents + ' US cents in total.',
    'Already used in this session — ' + review.calls + ' requests, ' + review.elapsedMs / 1000 +
      ' seconds and ' + review.reservedCents + ' cents reserved.']),
    el('h2', 'Instructions to the provider'), el('p', packet.system),
    el('h2', visit ? 'Filter and page labels to share' : context.goal ?? 'Your steps and page labels'),
    el('p', 'Check every line for personal details or misleading instructions. If unsure, return without sharing.'));
  if (context.tasks) work.append(list(context.tasks, true));
  if (context.constraints) work.append(el('h3', interview ? 'What the browser can do and where to stop' : 'Where to stop and what to avoid'),
    list(context.constraints));
  if (context.clarifications?.length) work.append(el('h3', 'Earlier choices'), list(context.clarifications));
  if (visit) {
    const [source] = context.observations.map(line => JSON.parse(line));
    work.append(el('p', source.brief, 'briefCopy'), el('p', 'Page “' + source.heading + '”. Checkbox “' +
      source.option + '” in “' + source.group + '”.'));
    for (const { region, count, attributes } of source.regions) {
      work.append(el('h3', 'List “' + region + '” (' + count + ' visible)'));
      if (attributes.length) work.append(list(attributes.map(({ field, matches }) =>
        '“' + field + '” matches “' + source.option + '” on ' + matches + ' of ' + count + '.')));
      else work.append(el('p', 'No comparable details.'));
    }
  } else if (interview) {
    if (context.observations?.length) work.append(el('h3', 'Relevant approved steps'), list(context.observations));
  } else {
    const [scope, ...controls] = context.observations.map(line => JSON.parse(line));
    if (scope.lastConfirmed) work.append(el('p', 'Last confirmed action — ' + scope.lastConfirmed));
    if (scope.mainHeading) work.append(el('p', 'Main heading — ' + scope.mainHeading));
    work.append(el('h3', scope.role === 'page' ? 'Controls on the page' : 'Controls in the dialog “' + scope.name + '”'),
      list(controls.map(controlLabel)));
  }
  work.append(details('Exact message and control references', el('pre', packet.messages[0].content)),
    details('Exact request including response format and token limit', el('pre', body)));
}

function reviewProvider(draft, back = () => editor(draft), guided = false, interview) {
  const display = heading => guided || interview
    ? show(guided ? 3 : 1, heading, { stages: guestStages, name: draft.previous ? 'Revising ' + version(draft.previous) : 'New site',
      journey: draft.previous ? nextRevision(draft.previous) : draft })
    : show(1, heading, { journey: draft });
  const failed = (message, field, step) => {
    back();
    if (!interview || field) return problem(message, field, step);
    const local = draft.previous ? 'Review change' : 'Review new site';
    problem(message + ' Your wording is still here. Choose ' + local + ' to continue without sharing again.',
      field, step, draft.previous ? 'change' : 'brief');
  };
  const data = interview ?? { url: startingAddress(draft.url), brief: draft.brief };
  request(interview ? 'interpretpreview' : 'providerpreview', data, review => {
    const { token } = review;
    display('Share this text for one suggestion?');
    const purpose = interview ? 'The provider will suggest how to interpret ' + (draft.previous ? 'your change' : 'your steps') +
      ' before a visit. This computer keeps a private copy of the checked suggestion and your words.'
      : 'The provider will try to match ' + (guided ? 'this instruction' : 'your first action') + ' to an observed control.';
    providerDisclosure(review, purpose, { interview });
    actions(button('Return without sharing', () => request('providerstop', { token }, back, '', failed)),
      button('Send once for a suggestion', () => {
        display('Waiting for a suggestion');
        work.append(el('p', 'Stopping cannot recall text already sent. The provider may still charge for the request.'));
        actions(stopButton('Stop AI request', 'providerstop', token));
        request('providersend', { ...data, token }, result => result.kind === 'interpretation'
          ? interpretationReview(draft, result, display, back) : suggestion(result, back, display, guided),
        'Waiting for the provider…', failed);
      }, true));
  }, 'Preparing a local preview…', failed);
}

function reviewVisit(draft, { token, url, details }) {
  const back = () => editor(draft);
  const failed = message => { back(); problem(message); };
  show(1, 'Allow one guest visit?', { journey: draft });
  work.append(el('p', url, 'lead'), list(details));
  actions(button('Return without visiting', () => request('visitstop', { token }, back, '', failed)),
    button('Allow one guest visit', () => {
      show(1, 'Checking the page', { journey: draft });
      work.append(el('p', url, 'lead'));
      actions(stopButton('Stop visit', 'visitstop', token));
      request('visitallow', { token, url }, result => {
        const titles = { completed: 'The page opened', cancelled: 'Visit stopped',
          expired: 'Visit timed out', unverified: 'Could not verify the page' };
        show(1, titles[result.outcome], { journey: draft });
        work.append(el('p', url, 'lead'),
          el('p', result.uncertain ? 'A request was sent. Its effect is uncertain.' :
            result.requests ? 'One page was requested.' : 'No page request was sent.'));
        if (result.observation) {
          const { scope, headings, controls, unavailable } = result.observation;
          work.append(el('p', unavailable ? 'We couldn’t get a stable view of the page or dialog.' :
            'We found ' + headings + (headings === 1 ? ' heading and ' : ' headings and ') +
            controls + (controls === 1 ? ' control' : ' controls') +
            (scope === 'page' ? ' on the page.' : ' in the dialog.')));
        }
        work.append(el('p', 'No links were followed and no journey was saved. A new visit needs your permission.'));
        const options = [button('Return to your draft', back, true)];
        if (result.observation && !result.observation.unavailable) {
          observedUrl = url;
          work.append(el('p', 'For an optional first-step suggestion, review what an AI provider would receive. Nothing is sent during review.'));
          if (draft.brief.trim()) options.push(button('Review AI request', () => reviewProvider(draft)));
        }
        actions(...options);
      }, 'Opening one page…', failed);
    }, true));
}

// Each view belongs to one immutable draft. Corrections end the visit.
// Only text about earlier choices survives, never a token or a selection.
function explore(draft, interpretation) {
  const { previous } = draft;
  const proposed = previous ? nextRevision(previous) : draft;
  const display = (stage, heading) => show(stage, heading, {
    name: previous ? 'Revising ' + version(previous) : 'New site', stages: guestStages, journey: proposed });
  const original = () => {
    const copy = el('div');
    if (interpretation && !previous) copy.append(el('p', draft.brief, 'briefCopy'), el('h3', 'Steps to check'));
    copy.append(el('p', interpretation?.brief ?? draft.brief, 'briefCopy'));
    return copy;
  };

  function edit(state) {
    if (previous) return revisionEditor(previous, draft.change);
    const earlier = [...(draft.earlier ?? [])];
    const lines = stepLines(draft.brief).map(([line]) => line.trim());
    for (const answer of state.answers) {
      const line = interpretation?.parts[answer.line - 1]?.line ?? answer.line;
      const note = { path: answer.path, text: decisionText(answer), prefix: lines.slice(0, line) };
      const index = earlier.findIndex(item => item.path === note.path);
      if (index >= 0) earlier[index] = note;
      else earlier.push(note);
    }
    editor({ ...draft, earlier }, true);
    const line = state.problemLine ?? state.stoppedAt?.line ?? state.remaining?.[0]?.line ?? 1;
    focusStep($('brief'), (interpretation?.parts[line - 1]?.line ?? line) - 1);
  }

  function leave(state, returnToDraft) {
    const declining = state.interactive && state.status === 'start' && !state.problem;
    const retry = declining ? ' Try declining the visit again.' : ' Try ending the visit again.';
    request('explorestop', { id: state.id }, result => {
      if (!returnToDraft) return render(result);
      edit(state);
      // Another tab may have already used this review. Only confirm an unused visit.
      if (declining && result.reason === 'cancelled' && result.commands === 0 && result.requests === 0) {
        const review = previous ? 'Review change' : 'Review new site';
        status.textContent = 'Visit declined. No page was requested. Choose ' + review + ' to check your draft again.';
      }
    }, declining ? 'Declining visit…' : 'Ending this visit…', message => problem(message + retry));
  }

  // A Stop can cross a response in transit. Cancel by session, not by the
  // previous decision token, and never advance a late review after Stop.
  async function advance(state, choice) {
    const { id, token } = state;
    const controller = new AbortController();
    let stopping, result, error;
    const stop = button('Stop exploring', () => {
      stop.disabled = true;
      status.textContent = 'Stopping…';
      stopping = post('explorestop', { id }).then(async response => {
        if (!response.ok) throw new Error();
        const ended = await response.json();
        if (ended.status !== 'stopping') {
          controller.abort();
          return ended;
        }
      }).catch(() => {
        status.textContent = 'Could not confirm the stop. The time limit still applies.';
      });
    });
    stop.classList.add('stop');
    const sharing = state.status === 'filter';
    display(3, sharing ? 'Checking the suggested filter' : state.interactive ? 'Checking your guest journey' : choice ? 'Checking your choice' : state.status === 'start' ? 'Opening the starting page' : 'Checking the result');
    work.append(el('p', 'Stopping prevents further actions. A request already sent cannot be recalled.' +
      (sharing ? ' The provider may still charge for it.' : '')));
    actions(stop);
    const operation = choice ? (state.canFollow ? 'explorefollow' : 'exploreanswer') : 'exploreallow';
    await request(sharing ? 'explorefilter' : operation, { token, choice },
      response => { result = response; }, sharing ? 'Waiting for the provider and browser…' : 'Waiting for the browser…',
      message => { error = message; }, controller.signal);
    if (stopping) result = await stopping ?? result;
    if (result && !(stopping && result.token)) return render(result);

    // Read the existing receipt after a lost response. Never repeat the action.
    const failed = () => {
      edit(state);
      problem('We could not confirm the last request. Ask the person who set up a11yQuest to check the visit before trying again.');
    };
    await request('explorestatus', { id }, current => {
      if (stopping && current.token) return failed();
      render(current);
      if (error && current.token) problem(error);
    }, 'Checking the visit record…', failed);
  }

  function boundaries(state) {
    if (state.forbid.length) work.append(el('h2', 'Never do these actions'), list(state.forbid));
    work.append(el('h2', 'Stopping point'), el('p', state.stop || 'Stop after the last requested action is verified.'));
  }

  function start(state) {
    if (state.problem === 'interaction') {
      display(2, 'Some actions are unavailable');
      const limits = {
        focus: 'a11yQuest cannot move focus as a separate step yet.',
        hover: 'a11yQuest cannot hover over a control yet.',
        checkbox: 'a11yQuest cannot change a checkbox yet.',
      };
      work.append(el('p', 'No page was requested. Keep the actions you need. Rewording them won’t make them available.'),
        el('h2', 'Requested actions in order'),
        list(state.remaining.map(item => requirement(item) + (item.requires ? ' — ' + limits[item.requires] : '')), true),
        el('h2', 'Your original request'), original());
      return actions(button('Edit brief', () => leave(state, true), true));
    }
    display(2, state.problem ? 'Check your instructions' : state.interactive ? 'Allow this guest journey?' : 'Allow the starting visit?');
    work.append(el('p', state.url, 'lead'));
    if (state.articlePolicy) resourceNotice(state);
    if (previous) work.append(el('h2', 'Your requested change'), el('p', draft.change, 'briefCopy'),
      el('p', state.interactive ? 'The original stays saved.' : 'The browser needs a fresh visit to reach and check the changed steps. You decide before each action. The original stays saved.'));
    if (state.problem) {
      work.append(el('p', 'Line ' + state.problemLine + ' — ' + explanation[state.problem]),
        el('p', 'No page was requested.'), original());
      if (!interpretation && !state.articlePolicy) work.append(el('p', 'For help with the wording, choose Edit brief and then Review AI interpretation.'));
      return actions(button('Edit brief', () => leave(state, true), true));
    }
    if (state.interactive) {
      work.append(el('p', 'This visit hasn’t started. If you allow it, a fresh, signed-out browser will try these steps once. You can stop at any time.'),
        el('h2', 'Steps to try'), list(state.remaining.map(requirement), true));
      boundaries(state);
      const priorSection = previous?.steps.at(-1)?.finalSection;
      if (priorSection && priorSection.toLowerCase() !== state.remaining.at(-1).name.toLowerCase()) {
        work.append(el('p', 'The saved journey expands “' + priorSection + '”. This visit must find a different section.'));
      }
      if (state.previousItem) work.append(el('p', 'A replacement must be in the same list as “' + state.previousItem + '”.'));
      work.append(el('h2', 'Visit limits'), list([
        state.redirect ? 'The starting address may redirect once to ' + state.redirect : 'No redirects are allowed.',
        state.remaining.some(item => item.kind === 'dialogAction')
          ? 'The browser blocks site scripts on the dialog page. It stops before pressing a button if it cannot verify that the button only closes the dialog. It cannot give consent, submit a form or confirm a change.'
          : state.remaining.some(item => item.kind === 'launcher')
          ? 'The browser stops after opening the dialog and checking focus. It cannot press any button inside the dialog. An unclear or unexpected action stops the visit.'
          : state.remaining.some(item => item.kind === 'choice')
          ? 'A choice under a heading can select a radio button, checkbox or tab on this site. The browser stops if it cannot verify the section, finds more than one match or encounters an unexpected action.'
          : 'Only requested links, focus, hover, expanding buttons and checkboxes on the landing site are allowed. The browser stops at the first unclear step or unexpected action.',
        ...(state.remaining.some(item => ['focus', 'hover'].includes(item.kind))
          ? ['Focus and hover can reveal a menu without following the link. Protected destinations stay blocked.'] : []),
        state.menuDataPolicy === 2
          ? 'The site sees your network address and requests for pages, scripts, styles and one changing menu. Only reviewed public links can appear in that file. A missing or changed requested link stops the visit. Other sites, sign-in, submissions and purchases are blocked.'
          : state.menuDataPolicy
          ? 'The site sees your network address and requests for pages, scripts, styles and one reviewed menu file. A missing or changed file stops the visit. Other sites, sign-in, submissions and purchases are blocked.'
          : 'The site can see your network address and requests for pages, scripts and styles. Other sites, sign-in, submissions and purchases are blocked.',
        'The browser may run one extra same-site script per page if a listed script names it directly and the browser verifies the request.',
        'The site can use temporary storage across these pages. The browser starts empty and discards this storage when the visit ends.',
        ...(state.evaluationPolicy ? ['The browser blocks attempts to run text as code. On the starting page, it can check your header link and destination after up to two verified blocks at different places in the code. A repeated or unclear report stops the visit.'] : []),
        ...(state.menuWait ? ['After focus or hover the browser can wait up to three seconds for the menu. It won’t repeat the action.'] : []),
        state.xhrPolicy === 3
          ? 'The browser may block background requests, including one for a shopping bag, while the first page opens. It must verify that the menu opens, the requested link appears in its section and the right page opens. Other content may be missing.'
          : state.xhrPolicy === 1
            ? 'The browser may block background requests while the page opens. It must verify which visible items the filter keeps. Some items may be missing from the start.'
            : 'The browser may block background requests while the first page opens. It can continue only if the page handles this and the browser can verify your steps.',
        state.stylePolicy === 2
          ? 'The page can request a stylesheet with a short version number or an exact theme or display setting checked by the person who set up a11yQuest. Other stylesheet parameters stop the visit.'
          : 'The page can request a stylesheet with a short version number. The browser may block an unsupported stylesheet and continue only if it can verify your steps. The page may look different.',
        'A private record keeps your request, page addresses, control names and results on this computer. Saving the plan, sharing with AI and running a test are separate choices.',
        'Allow within 5 minutes. The browser has 30 seconds and up to 64 actions, including opening the page. It can make up to 64 requests and load up to 12 MB in total.',
      ]), el('h2', 'Your request'), original());
      work.append(el('p', 'Decline to edit your draft without visiting. If you allow the visit, exploration starts now.'));
      return actions(button('Decline visit', () => leave(state, true)),
        button('Allow exploration', () => advance(state), true));
    }
    if (state.articlePolicy) work.append(el('h2', 'Steps to try'), list(state.remaining.map(requirement), true));
    work.append(el('p', 'Open this page once as a signed-out guest. You decide about each action separately.'),
      list(['The site receives the page request and your network address. Your brief and saved accounts stay here. No AI request is sent.',
        state.environment === 'Local' ? 'This controlled test site allows sample values and dialogs.'
          : 'Only links on this site are available. Scripts, forms and extra files are blocked. Some pages may look incomplete.',
        'A private record on this computer keeps your brief, addresses, page labels, choices and results.']),
      el('h2', previous ? 'Revised steps to check' : 'Your request'), original());
    if (draft.earlier?.length) work.append(el('h2', 'Earlier choices to check again'), list(draft.earlier.map(a => a.text)));
    boundaries(state);
    const { sessionMs, browserMs, commands, repeats } = state.limits;
    work.append(el('p', 'You have ' + sessionMs / 60000 + ' minutes including decisions. The browser can work for ' +
      browserMs / 1000 + ' seconds, with up to ' + commands + ' actions including the visit and at most ' +
      repeats + ' uses of any action.', 'hint'));
    actions(button('Return without visiting', () => leave(state, true)),
      button('Allow starting visit', () => advance(state), true));
  }

  function context(state) {
    const current = state.remaining[0];
    const box = el('div');
    box.id = 'choiceHint';
    box.append(el('p', 'Line ' + current.line + ' of your request', 'muted'), el('p', current.wording, 'briefCopy'));
    const place = state.scope.role === 'page'
      ? state.pageName ? 'Page “' + state.pageName + '”' : 'Current page'
      : 'Dialog “' + state.scope.name + '”';
    box.append(el('p', place), el('p', state.page, 'hint'));
    work.append(box);
    return box;
  }

  function history(state) {
    if (state.confirmed.length) work.append(details('Confirmed actions (' + state.confirmed.length + ')',
      list(state.confirmed.map(step => actionText(step) + '. ' + checkText(step)), true)));
    if (state.remaining.length > 1) work.append(details('Still to check', list(state.remaining.slice(1).map(requirement))));
    work.append(details('Your full request', original()));
  }

  function expectedResult(state, step) {
    const intent = state.remaining[0];
    const heading = intent.matchLink ? step.control.name : intent.heading;
    return heading ? 'The linked page opens with the main heading “' + heading + '”.' : checkText(step);
  }

  const headingLimit = 'If there is no level-one heading, the page must have just one heading in its content. It must match the link name exactly.';

  function question(state, selection) {
    display(3, state.question);
    const box = context(state);
    const previous = draft.earlier?.find(a => a.path === state.remaining[0].path);
    if (previous) box.append(el('p', 'Earlier choice to verify again. ' + previous.text));
    if (state.repeated) {
      const last = state.confirmed.at(-1);
      box.append(el('p', 'Last action — ' + actionText(last)), el('p', 'Verified result — ' + checkText(last)),
        el('p', 'If you need a different check, keep your line and edit the brief.'));
    } else if (state.canFollow) {
      box.append(el('p', 'The page is open. Select a link to review it. Follow selected link once opens it immediately. The site may record the visit.'));
      if (state.soleHeading) box.append(el('p', headingLimit));
    } else box.append(el('p', 'These labels came from the page. Your choice does not allow an action.'));
    const choices = state.choices.map(({ step }) => ({
      label: state.repeated ? 'Keep the last check and count this line as the same result' : actionText(step),
      ...(state.canFollow && { destination: step.url, expected: expectedResult(state, step) }),
    }));
    const group = radioGroup(state.repeated ? 'How should we handle this line?' : 'Choose one action', choices, box);
    const radios = group.querySelectorAll('input');
    radios[0].id = 'choice';
    if (selection !== undefined) radios[selection].checked = true;
    const selected = () => group.querySelector(':checked')?.value;
    work.append(group);
    if (choices.length > 1) {
      work.append(el('p', 'Optional. Review the text before asking for a suggestion. You can continue without AI.', 'hint'),
        button('Review AI request', () => {
          const value = selected();
          reviewProvider({ url: state.page, brief: state.wording, privateName: proposed.privateName, revision: proposed.revision },
            () => question(state, value), true);
        }));
    }
    history(state);
    actions(button('Edit brief', () => leave(state, true)), button('Stop exploring', () => leave(state)),
      button(state.canFollow ? 'Follow selected link once' : 'Apply choice', () => {
        const index = selected();
        if (index === undefined) return problem('Select an option or edit your brief.', 'choice');
        advance(state, state.choices[index].choice);
      }, true));
  }

  function review(state) {
    const { step } = state;
    display(3, 'Allow action ' + (state.confirmed.length + 1) + '?');
    context(state);
    if (state.articlePolicy) resourceNotice(state);
    const action = el('section', '', 'nextAction');
    action.append(el('h2', actionText(step)));
    if (state.previousItem) {
      action.append(el('p', 'The browser found both links in the same list. This changes the item from “' +
        state.previousItem + '” to “' + step.within.name + '”.'));
    }
    if (step.url) action.append(el('p', step.url));
    action.append(el('p', 'Expected result — ' + expectedResult(state, step)));
    if (state.soleHeading) action.append(el('p', headingLimit));
    work.append(action, el('p', 'Allow only this action once. The site may record it. Edit brief ends the visit.'));
    history(state);
    actions(button('Edit brief', () => leave(state, true)), button('Stop exploring', () => leave(state)),
      button('Allow this action', () => advance(state), true));
  }

  function shareFilter(state) {
    display(3, 'Share this text for one filter suggestion?');
    if (state.withheldXHR) resourceNotice(state);
    work.append(el('p', 'The page does not say which list the checkbox filters. The visit is paused before checking the box.'),
      el('p', 'If you share, the browser will continue your approved visit only if it can check the suggestion. ' +
        'The wait counts toward the remaining browser time. Returning without sharing ends the visit and keeps your draft.'));
    providerDisclosure(state.review, 'AI can suggest which list and item detail to check.', { visit: state });
    actions(button('Return without sharing', () => leave(state, true)),
      button('Send once for a suggestion', () => advance(state), true));
  }

  function filterSummary({ total, expected, visible, retained }) {
    const remaining = visible === 1 ? '1 item was' : visible + ' items were';
    return el('p', 'On this visit, ' + expected + ' of ' + total + ' visible items matched before selection. ' +
      'After selection, ' + remaining + ' visible, including ' + retained + ' of the original matches.');
  }

  function finish(state) {
    const complete = state.status === 'complete' && state.candidate;
    display(complete ? 4 : 3, complete ? 'Review your new plan' : 'Exploration stopped');
    $('saved').hidden = false;
    resourceNotice(state);
    if (state.evaluationDelay) work.append(el('p', 'A report arrived after the page loaded. The browser verified all the reports before continuing.'));
    if (complete && state.legacyScripts) work.append(el('p', 'A page used an older label for JavaScript. A new run will check that the same scripts load on that page.'));
    if (complete) {
      work.append(el('p', state.approve
        ? 'Check the actions and results from this visit. Approval saves this plan and its evidence privately on this computer. Running it is a separate choice.'
        : 'This review is unavailable. Start a new review to verify the plan before saving.', 'lead'));
    } else {
      const failedStyle = state.reason === 'boundary' && state.boundary === 'unverified' && state.resource === 'stylesheet';
      const denied = state.reason === 'boundary' && state.boundary === 'response' && state.responseRule === 'accessDenied';
      // A click can be dispatched without a confirmed step. Check the command and request counts too.
      const startingPage = state.commands === 1 && state.requests === 1 && state.confirmed.length === 0;
      const deniedStart = denied && state.resource === 'document' && startingPage;
      const externalScript = state.reason === 'boundary' && state.boundary === 'origin' && state.resource === 'script';
      const ambiguity = state.alternatives?.length > 1 ? 'Several headings match your stopping point.'
        : 'We could not tell which result followed this action. Check the page before trying again.';
      work.append(el('p', failedStyle ? 'The browser stopped while loading a stylesheet. No further steps ran.'
        : externalScript ? 'The page asked for a script from outside the allowed site. The browser blocked the script request before sending it.'
        : deniedStart ? 'The site denied this guest access to the starting page. The browser stopped before trying any of your steps.'
        : denied ? 'The browser stopped when the site denied a request. No further steps ran.'
        : state.reason === 'ambiguousOutcome' ? ambiguity : explanation[state.reason] || 'We could not verify this visit.'),
        el('p', 'This plan is incomplete. No journey was saved.'));
      if (state.reason === 'filterUnconfirmed' && state.filterCounts?.[state.stoppedAt.path]) {
        work.append(filterSummary(state.filterCounts[state.stoppedAt.path]));
      }
      const background = state.resource === 'xhr' || state.resource === 'fetch';
      if (externalScript) {
        work.append(el('p', 'The visit stopped because the missing script could change how the page works. Keep your instructions as written.'));
      } else if (state.reason === 'boundary' && !deniedStart) {
        const rules = {
          origin: 'It points outside the allowed site.', query: 'Its address includes parameters outside this visit.',
          path: 'The address may contain private data or an action that needs separate permission.',
          type: 'Only script and style files can load with the page.',
          navigation: 'The browser did not expect this page to open.',
          response: 'The site returned an unsupported response.',
          redirect: 'The site redirected to a different address than allowed.',
          menuData: 'The browser could not verify the menu file checked for this page. Ask the person who set up a11yQuest to review it.',
          fetchRepeated: 'The starting page tried the same blocked request again.',
          fetchLate: 'The site tried to get more data after the starting page opened.',
          fetchChanged: 'The background requests changed when the starting page opened.',
          evaluationRequest: 'The page requested more data while the browser was checking reports of blocked code. The browser stopped before sending that request.',
          evaluationDelivery: 'A response arrived while the browser was checking reports of blocked code. The browser stopped before using it.',
          evaluation: state.evaluationRule === 'limit'
            ? 'The browser blocked the page from running text as code. A third report exceeded the two-report limit, so the visit stopped.'
            : state.evaluationRule === 'repeated'
            ? 'The browser blocked the page from running text as code. The visit stopped after a second report. ' +
              (state.evaluationReports === 'same' ? 'Both reports point to the same place in the code. One attempt can trigger several reports.'
                : 'The browser could not verify where both reports came from. One attempt can trigger several reports.')
            : state.evaluationRule === 'unmatched'
            ? 'A setup report did not match a verified browser block. The browser stopped the visit.'
            : state.evaluationRule === 'incomplete' && state.evaluationMissing
            ? 'The browser blocked the page from running text as code. ' + ({
                event: 'A browser notification was still missing when the check ended.',
                signal: 'A guest session notification was still missing when the check ended.',
                both: 'Notifications from both the browser and the guest session were still missing when the check ended.',
              }[state.evaluationMissing] || 'The reports were incomplete.') + ' The visit stopped before your first action.'
            : 'The browser could not verify all reports of blocked code during setup. It stopped the visit.',
          scriptChanged: scriptStop(state),
          scriptSource: 'The browser could not confirm that the original page listed this script. It stopped before using the file.',
          scriptError: 'The page reported a script error. The browser stopped before continuing.',
          stylePath: 'This stylesheet address is outside the visit limits.',
          styleSource: 'The page did not declare this stylesheet when it opened.',
          styleChanged: 'A stylesheet changed or could not be verified before the next step.',
          size: 'The site exceeded the download limit.', limit: 'The visit reached the request limit.',
          address: 'The site’s network addresses changed during the visit.',
        };
        const operationReason = state.boundary === 'operation' && {
          newPage: 'A new page opened outside the journey.',
          download: 'The browser detected a download.',
          dialog: 'A browser dialog opened, such as an alert.',
          frameattached: 'The browser detected another frame inside the page.',
          worker: 'The browser detected a background worker.',
          socket: 'The browser blocked a request for a live connection.',
          navigation: 'The browser detected unexpected navigation.',
          incomplete: 'The browser did not receive the complete response.',
          start: 'The browser could not verify a fresh start.',
          landing: 'The starting page did not match the address approved for this journey.',
          transition: 'The browser could not verify the move to the next page.',
          arrival: 'The browser could not confirm arrival at the expected page.',
          dialogSetup: 'The browser could not set up the requested dialog check.',
          pageSignal: 'The guest received a stop message. The message alone cannot tell us which action triggered it.',
          serviceWorkerSignal: 'A message reported a blocked service worker. The browser could not independently verify the message.',
        }[state.operationRule];
        const scriptReason = state.boundary === 'scriptSource' && {
          disabled: 'Scripts are disabled for this step.',
          noDocument: 'The browser had no original page to check for this script.',
          late: 'The script reached the check after the browser finished checking the page.',
          sealedDuringCheck: 'The browser finished checking the page while it was still checking this script.',
          documentChanged: 'The page changed while the browser was checking this script.',
          consumed: 'The browser had already used the original page’s entry for this script.',
          addressSpelling: 'The original page wrote the script address in a form this visit cannot verify.',
          ineligible: 'The original page listed this script in a way this visit cannot use.',
          preload: 'The original page listed this script for early loading without a matching instruction to run it.',
          missing: 'The browser found no matching script entry on the original page.',
        }[state.scriptSourceRule];
        const responseReason = {
          refresh: 'The response asked the browser to reload or open another page.',
          inlineDisposition: 'The site asked the browser to display the file inline, as part of the page. This file cannot use that instruction.',
          inlineParameters: 'The site asked the browser to display the file inline with extra instructions this visit cannot verify.',
          inlineNameMismatch: 'The browser could not match the suggested filename to the requested file.',
          dispositionFields: 'The browser could not verify a single instruction for handling this file.',
          attachmentDisposition: 'The site marked the file as a download. Downloads are blocked during a guest visit.',
          disposition: 'The site sent a file handling instruction that this visit blocks.',
          encoding: 'The site sent an encoded response. This visit requires an unencoded response.',
          redirectTarget: 'The redirect did not match the allowed starting address.',
          redirectLanding: 'The redirect did not match the approved destination.',
          menuHeaders: 'The response did not meet the requirements for public menu data.',
          typeFields: 'The browser could not verify a single file type for this response.',
          redirectStatus: 'The site returned a redirect where this visit requires a direct response.',
          accessDenied: 'The site did not grant access to this request.',
          notFound: 'The site reported that the requested resource was missing.',
          rateLimit: 'The site reported too many requests.',
          status: 'The site did not return the required success status.',
          location: 'The response included a destination address where none was allowed.',
          missingType: 'The site did not specify a file type.',
          mediaType: 'The file type or character encoding did not match what the browser expected.',
        }[state.responseRule];
        const pathReason = state.boundary === 'path' && {
          shoppingBag: 'The address matched the rule for shopping bags. A matching address alone cannot tell us whether the request would change the bag.',
          accountAccess: 'The address matched the rule for account access.',
          consequential: 'The address matched a rule for actions such as submitting a form or placing an order.',
          guestAction: 'The address matched a rule for actions outside a guest visit.',
          publicAddress: 'The address failed the checks for a public address. It may contain private information.',
          exactAddress: 'The browser could not match the full address exactly to the one it checked.',
        }[state.pathRule];
        if (failedStyle) {
          const stage = {
            declaration: 'The browser could not finish checking the stylesheet against the original page. It did not send this stylesheet request.',
            lookup: 'The browser could not look up or verify the site address. It did not send this stylesheet request.',
            connection: 'The browser could not establish a verified connection. It did not send this stylesheet request.',
            dispatch: 'The browser tried to send the stylesheet request. It could not confirm how much was sent.',
            waiting: 'This computer finished sending the stylesheet request. The browser could not confirm that the site received it.',
            reading: 'The browser received a response but could not finish reading the stylesheet.',
            verification: 'The browser read the stylesheet but could not finish checking it.',
            delivery: 'The stylesheet passed the checks, but a11yQuest could not confirm delivery to the browser.',
          }[state.stylesheetStage];
          work.append(el('p', stage || 'The browser could not tell where the stylesheet request stopped or whether it was sent.'));
        } else if (pathReason && background) {
          work.append(el('p', 'The browser blocked a background request before sending it. ' + pathReason));
        } else if (state.resource === 'xhr') {
          work.append(el('p', 'The browser blocked a request for more data. It could not verify that the page would work without it.'));
        } else if (operationReason) {
          work.append(el('p', operationReason));
          const blocked = state.operationRule === 'pageSignal' && {
            eval: 'running text as code', wasm: 'running WebAssembly', inline: 'using inline code',
            worker: 'loading a background worker', connection: 'connecting to a data source',
            script: 'loading a script', stylesheet: 'loading a stylesheet', base: 'changing the base address',
            frame: 'loading an embedded page', form: 'submitting a form', object: 'loading embedded content',
            manifest: 'loading an app manifest',
          }[state.operationPolicy];
          if (blocked) work.append(el('p', 'The browser also reported that a security rule blocked ' + blocked + '.'));
        } else if (rules[state.boundary]) {
          const what = { script: 'Script', stylesheet: 'Stylesheet', document: 'Page', fetch: responseReason && 'Menu response' }[state.resource];
          work.append(el('p', (what ? what + ' blocked. ' : '') + (scriptReason || responseReason || pathReason || rules[state.boundary])));
          const requestedBy = scriptReason && {
            parser: 'The browser requested the file while reading the page.',
            preload: 'The browser requested the file for early loading.',
            module: 'The browser reported a request to import code. It could not confirm which code made the request.',
            documentScript: 'Code in the original page requested the file.',
            externalScript: 'A script the browser had already checked on this page requested the file.',
            unknown: 'The browser could not tell what requested the file.',
          }[state.scriptInitiator];
          const importReason = scriptReason && {
            parent: 'The browser could not link the requesting script to one entry on the original page.',
            size: 'The requesting script was too large for the browser to check its instructions.',
            position: 'The browser could not confirm that the code making the request named this file directly.',
            computed: 'The requesting script did not give a fixed file address.',
            address: 'The browser could not match the written file address to the request.',
            unavailable: 'The browser could not read the instructions in the requesting script.',
          }[state.importRule];
          const loading = importReason && {
            appendChild: 'The browser pointed to a call to add an element to the page (appendChild).',
            append: 'The browser pointed to a call to add content at the end of a page section (append).',
            prepend: 'The browser pointed to a call to add content at the start of a page section (prepend).',
            insertBefore: 'The browser pointed to a call to insert an element (insertBefore).',
            replaceChildren: 'The browser pointed to a call to replace the contents of an element (replaceChildren).',
            replaceChild: 'The browser pointed to a call to replace an element (replaceChild).',
            srcAssignment: 'The browser pointed to code setting a file address.',
            srcAttribute: 'The browser pointed to a call to set a file address on an element.',
            documentWrite: 'The browser pointed to a call to write content into the page.',
            returnImport: 'The browser pointed to the statement returning an import, so it could not verify the exact import location.',
            argumentImport: 'The browser pointed to a call containing an import, so it could not verify the exact import location.',
            computedImport: 'The browser pointed to an import that uses an expression for the file address.',
            unknown: ['position', 'computed'].includes(state.importRule) && 'The browser could not tell how the script requested this file.',
          }[state.importOperation];
          const insertion = loading && state.importOperation === 'appendChild' && {
            element: 'The browser could not trace the added element back to where the script created it.',
            multiple: 'The browser found more than one possible assignment for the element or its file address.',
            source: 'The browser could not find a file address set directly on that element before the call.',
            parameter: 'The script got its file address from another part of the code. The browser could not verify which file belonged to the new element.',
            computed: 'The code uses a variable or expression for the file address.',
            address: 'The file address written for the element did not match the request.',
            shared: 'The code refers to the element in several places. The browser could not link it to this request.',
            unlinked: 'The code names the requested file, but the browser could not confirm which element requested it.',
            unknown: 'The browser could not check how the added element got its file address.',
          }[state.insertionRule];
          const reasons = [requestedBy, loading || importReason, insertion].filter(Boolean);
          if (insertion && state.scriptSourceRule === 'missing') {
            work.append(el('p', 'The browser kept this script from running. It stopped the visit because it could not verify that the page would work without it. Keep your instructions as written.'),
              details('Script check details', list(reasons)));
          } else {
            for (const reason of reasons) work.append(el('p', reason));
          }
        }
      }
      if (state.alternatives?.length > 1) {
        work.append(el('h2', 'Which heading did you mean?'), list(state.alternatives),
          el('p', 'Choose Edit brief to name the heading in your stopping point. A new visit needs your permission.'));
      }
      if (deniedStart) work.append(el('p', 'The browser sent the request but didn’t use the response. Check the starting address. Changing the steps won’t grant access.'));
      else if (externalScript && startingPage) work.append(el('p', 'The browser requested the starting page. It stopped before trying any of your steps.'));
      else if (state.uncertain) work.append(el('p', state.responseRule || state.scriptSourceRule
        ? 'The browser sent the request and stopped before using the response. Check what happened before trying again.'
        : background || failedStyle || externalScript
        ? 'Earlier requests may have reached the site. Their effects are uncertain. Check before trying again.'
        : 'A request may have been sent. Its effect is uncertain. Check before trying again.'));
      if (state.lastView) {
        const { name, count, role } = state.lastView;
        work.append(el('p', 'Last verified view — ' + (role === 'page' ? 'page' : 'dialog') +
          (name ? ' “' + name + '”' : '') +
          (count === undefined ? '.' : ' with ' + count + (count === 1 ? ' control.' : ' controls.'))));
      }
      if (state.stoppedAt) work.append(el('h2', 'First unconfirmed instruction'), el('p', requirement(state.stoppedAt)));
      if (state.unreached?.length) work.append(el('h2', 'Not reached'), list(state.unreached.map(requirement)));
    }
    if (previous) {
      work.append(el('h2', 'Your requested change'), el('p', draft.change, 'briefCopy'));
      if (state.changes) work.append(el('h2', 'Changes from revision ' + previous.revision +
        ' to revision ' + (previous.revision + 1)), list(state.changes),
      el('p', 'The other steps and restrictions stay the same. Your original and its results are kept.'));
    }
    work.append(el('h2', previous ? 'Revised steps' : 'Your request'), original());
    if (state.answers.length) work.append(el('h2', 'Your clarifications'), list(state.answers.map(decisionText)));
    work.append(el('h2', 'Starting point'), el('p', state.url),
      el('p', state.environment + ' site · Fresh guest session · No sign-in', 'muted'));
    if (state.landing && state.landing !== state.url) work.append(el('p', 'Opened at ' + state.landing));
    const publicReview = complete && state.approve && state.environment === 'Public';
    if (publicReview && !state.articlePolicy) work.append(guestEvidence(state.interactive ? 'interactive' : 'restricted'));
    if (state.confirmed.length) {
      const steps = el('ol', '', 'route');
      for (const step of state.confirmed) {
        const row = el('li');
        row.append(el('strong', actionText(step)), el('p', 'Requested — ' + state.tasks[step.line - 1], 'hint'));
        if (publicReview && step.input === 'click') row.append(el('p', 'Verified by click.', 'hint'));
        if (step.cardFilter) {
          const { region, field } = step.cardFilter;
          row.append(el('h3', 'What AI suggested'),
            el('p', 'In “' + region + '”, keep only items whose “' + field + '” is “' + step.control.name + '”.'),
            el('p', 'Is this the list and detail you meant? If either is wrong, choose Edit brief before saving.'),
            el('h3', 'What the browser verified'),
            el('p', 'The box was checked. Only the items matching that detail stayed visible in this list.'));
        } else row.append(el('p', checkText(step)));
        if (state.filterCounts?.[step.path]) row.append(filterSummary(state.filterCounts[step.path]));
        if (step.url) row.append(el('p', step.url, 'hint'));
        steps.append(row);
      }
      work.append(el('h2', 'Confirmed actions'), steps);
    }
    boundaries(state);
    work.append(el('p', 'No separate test or screen reader run has taken place.', 'hint'));
    const leaveReview = next => state.approve ? request('explorestop', { id: state.id }, next) : next();
    const choices = [button('Edit brief', () => leaveReview(() => edit(state))),
      button('Start a new journey', () => leaveReview(() => editor()))];
    if (state.approve) choices.push(button('Approve and save plan',
      () => request('approve', { token: state.approve }, results), true));
    actions(...choices);
  }

  function render(state) {
    // Earlier choices are reminders, with no authority. A different answer
    // invalidates all later reminders even when the wording hasn't changed.
    for (const answer of state.answers) {
      const prior = draft.earlier?.find(note => note.path === answer.path);
      if (prior && prior.text !== decisionText(answer)) {
        draft.earlier = draft.earlier.filter(note => note.prefix.length < answer.line);
      }
    }
    switch (state.status) {
      case 'start': return start(state);
      case 'filter': return shareFilter(state);
      case 'question': return question(state);
      case 'review': return review(state);
      default: return finish(state);
    }
  }

  if (interpretation) {
    request('interpretuse', { token: interpretation.accept, privateName: draft.privateName }, state => {
      if (previous) draft.brief = state.tasks.join('\n');
      render(state);
    }, 'Checking the proposed steps locally…', message => {
      if (previous) revisionEditor(previous, draft.change);
      else editor(draft);
      problem(message);
    });
  } else if (previous) {
    request('revise', { key: previous.key, request: draft.change }, state => {
      draft.brief = state.tasks.join('\n');
      render(state);
    }, 'Checking your change locally…');
  } else request('explorepreview', { url: draft.url, brief: draft.brief, privateName: draft.privateName,
    ...(draft.restrictedArticle && { restrictedArticle: true }) }, render, 'Checking your instructions locally…');
}

function preview(input) {
  const { replacements, earlier, revision, privateName, ...draft } = input;
  if (!input.source) draft.privateName = privateName;
  draft.clarifications = replacements.map(({ index, task, value, repeated }) => repeated
    ? 'Removed “' + task + '” because it repeats the result of step ' + (index + 1) + '.'
    : 'Step ' + (index + 1) + ' changed from “' + task + '” to “' + value + '”.');
  request('preview', draft, data => {
    if (data.question) return clarify(input, data.question);
    show(2, 'Review your plan', { name: data.name, journey: data });
    work.append(el('p', 'Check the actions, values and stopping point. Approval saves this version without visiting the site.', 'lead'));
    if (data.changes) work.append(el('h2', 'Changes in revision ' + data.revision), list(data.changes));
    work.append(details('Your steps', list(data.tasks)));
    route(data);
    actions(button('Edit brief', () => editor(input)),
      button('Approve and save plan', () => request('approve', { token: data.approve }, s => permit(s)), true));
  }, '', (message, field, step) => {
    // Restore the corrected draft before linking the error to its field.
    if (!$('brief')) editor(input, true);
    problem(message, field, step);
  });
}

function clarify(input, { task, index, options, previous }) {
  show(1, 'Clarify step ' + (index + 1), { name: input.source ? 'New revision' : undefined, journey: input });
  const context = el('div');
  context.id = 'questionContext';
  context.append(el('p', 'You wrote “' + task + '”.', 'lead'));
  if (previous) {
    context.append(el('h2', 'Step ' + index + ' — ' + previous.label),
      el('p', 'Expected result — ' + previous.outcome),
      el('p', 'If your line repeats this result, you can remove the line and keep the check.'));
  }
  context.append(el('p', 'Choose Edit brief to change your wording. If an action or check you need is missing, keep your line. ' +
    'Ask the person who set up a11yQuest to add it before you continue.'));
  const choices = options.map(label => ({ label }));
  if (previous) choices.push({ label: 'Keep the result of step ' + index + ' and remove this repeated line', repeated: true });
  const group = radioGroup(previous ? 'What should happen to this line?' : 'Which action did you mean?', choices, context);
  work.append(context, group);
  actions(button('Edit brief', () => {
    editor(input, true);
    focusStep($('brief'), index);
  }), button(previous ? 'Apply choice' : 'Replace this step', () => {
    const choice = group.querySelector(':checked');
    if (!choice) return problem('Select an option or return to your brief.');
    const { label: value, repeated } = choices[choice.value];
    const lines = stepLines(input.brief);
    const line = lines[index];
    const end = line.index + line[0].length;
    const replacements = [...input.replacements];
    if (repeated) {
      // Anchor the note to the action that keeps the check. Editing that
      // action invalidates the note just like a replacement.
      replacements.push({ index: index - 1, value: lines[index - 1][0].trim(), task, repeated: true });
      const brief = input.brief.slice(0, line.index) + input.brief.slice(end + 1);
      return preview({ ...input, replacements, brief });
    }
    replacements.push({ index, task, value });
    const brief = input.brief.slice(0, line.index) + value + input.brief.slice(end);
    preview({ ...input, replacements, brief });
  }, true));
}

function resourceNotice(data) {
  if (data.coverage) work.append(el('h2', 'Limited coverage'), el('p', data.coverage.notice));
  if (data.menuDataPolicy === 2) work.append(el('p', 'Other menu links can change within the reviewed list. Each run must find your link in the same section and verify the same destination.'));
  else if (data.menuReads) work.append(el('p', 'The browser loaded one checked menu file. Each run must load the same file and verify the menu again.'));
  const count = data.withheldFetches;
  if (count) work.append(el('p', 'The browser blocked ' + count + (count === 1 ? ' background request' : ' background requests') +
    ' on the first page. Some content may be missing. A new run must block the same ' +
    (count === 1 ? 'request' : 'requests') + ' and verify each step again.'));
  if (data.withheldBag) work.append(el('p', 'The browser blocked a shopping bag request before sending it. The bag may be missing or out of date. Each run must block that request again.'));
  if (data.withheldXHR && [2, 3].includes(data.xhrPolicy)) work.append(el('p', 'The menu check covers the requested section, link and destination. It cannot tell whether other menu items are missing.'));
  else if (data.withheldXHR) work.append(el('p', 'This filter check covers only the items visible before selection. ' +
    'It cannot tell whether the blocked request would have added more items.'));
  if (data.blockedEvaluation === 2) work.append(el('p', 'The browser blocked text from running as code in two places while the first page opened. Other page features may be missing. Replay must verify both blocks in the same order and check each step again.'));
  else if (data.blockedEvaluation) work.append(el('p', 'The browser blocked one attempt to run text as code while the first page opened. Other page features may be missing. Replay must verify the same block and check each step again.'));
  if (data.directImports) work.append(el('p', 'A script listed on the page directly requested another script. The browser checked the exact address in its code. Replay must verify the same page, request and files before checking your steps.'));
  else if (data.inlineScripts) work.append(el('p', 'The site marked a script for use within the page. The browser checked that the page listed the file and ignored the display instruction. Replay must verify the same external scripts on that page.'));
  if (data.inlineStyles) work.append(el('p', 'The site marked a stylesheet for use within the page. The browser checked the file and ignored the display instruction. Replay must verify the same stylesheets on that page.'));
  if (!data.withheldStyles) return;
  const number = data.withheldStyles;
  work.append(el('p', 'The browser blocked ' + number + (number === 1 ? ' stylesheet.' : ' stylesheets.') +
    ' Layout and available controls may differ from a normal visit. Only the steps verified in this view count.'));
}

function guestEvidence(mode) {
  const policy = mode === 'interactive' ? 'Interactive guest mode allows some page scripts.' :
    'Restricted guest mode blocks page scripts.';
  return el('p', policy + ' The browser did not test whether you can reach these controls with Tab or activate them with the keyboard.');
}

function route(data, container = work) {
  if (data.clarifications && !data.inventory) {
    container.append(el('h2', 'Your clarifications'), list(data.clarifications));
  }
  const start = data.account ? 'Sign in once as test account ' + data.account :
    'Start as a guest in a fresh browser';
  container.append(el('h2', 'Starting point'), el('p', data.url),
    el('p', [data.project, data.environment, start].filter(Boolean).join(' · '), 'muted'));
  if (data.landing && data.landing !== data.url) container.append(el('p', 'Opened at ' + data.landing));
  if (data.guestMode && data.coverage?.mode !== 'restricted') container.append(guestEvidence(data.guestMode));
  const steps = el('ol', '', 'route');
  for (const [i, s] of data.steps.entries()) {
    const row = el('li');
    row.append(el('strong', s.instruction), el('p', ({ button: 'Button', checkbox: 'Checkbox', radio: 'Radio button', tab: 'Tab', combobox: 'List of options', link: 'Link', textbox: 'Text field', searchbox: 'Search field' })[s.role] +
        (s.within ? ' in “' + s.within + '”' : ''), 'hint'), el('p', s.outcome + (i === data.steps.length - 1 ? ' Stop here.' : '')));
    if (data.guestMode && s.input === 'click') row.append(el('p', 'Verified by click.', 'hint'));
    if (s.url) row.append(el('p', s.url, 'hint'));
    steps.append(row);
  }
  container.append(el('h2', 'Actions in order'), steps);
  if (data.forbid.length) container.append(el('h2', 'Never do these actions'), list(data.forbid));
}

function revisionEditor(previous, change) {
  show(1, 'Revise your journey', { journey: previous, stages: guestStages });
  const article = previous.coverage?.mode === 'restricted';
  if (article) resourceNotice(previous);
  const options = previous.steps.filter(s => s.selectedOption);
  const close = previous.steps.at(-1)?.closeButton;
  const section = previous.steps.at(-1)?.finalSection;
  const lead = options.length && close
    ? 'You can change a choice and the last dialog button together. You can put each change on its own line.'
    : 'Describe one change.';
  work.append(el('p', lead + ' The original journey and its results stay saved.', 'lead'));
  if (options.length) {
    work.append(el('h2', 'Current choices'), list(options.map(step => step.instruction)));
    if (close) work.append(el('p', 'The last dialog button is “' + close + '”.'));
  }
  if (section) work.append(el('p', 'The last step expands “' + section + '”. The journey stops when the section opens.'));
  const label = el('label', 'What should change?');
  label.htmlFor = 'change';
  const example = article
    ? 'Name a different article on the same page. For example, “Open Forest Trails instead.” The first link and restricted mode stay the same.'
    : section
    ? 'To expand a different section, try “Expand News instead.” The earlier steps stay the same.'
    : options.length
    ? 'Name both the new and current choices. For example, “Select Wide instead of Compact.”' +
      (close ? ' On the next line you can add “Activate Close instead of Proceed.”' : '')
    : previous.steps.some(s => s.role === 'searchbox')
      ? 'For a search, give the new term and title. For example, “Search for mugs instead and use the title of Blue mug.”'
      : previous.steps.some(s => s.role === 'combobox')
        ? 'For a selection, try “Change Topic to Events.”'
        : 'For a different final link, try “Open News instead.”';
  const hint = el('p', example + ' Use public test data only.', 'hint');
  hint.id = 'changeHint';
  const input = el('textarea');
  input.id = 'change';
  input.rows = 3;
  input.maxLength = 4000;
  input.autocomplete = 'off';
  input.setAttribute('aria-describedby', hint.id);
  input.value = change ?? '';
  work.append(label, hint, input, el('p', article ? 'Review change stays local.' : 'Review change stays local. For help with wording, review the optional AI request before sharing.', 'hint'));
  actions(button('Back to saved version', () => openSaved(previous.key)),
    ...(article ? [] : [button('Review AI interpretation', () => reviewInterpretation({ previous, change: input.value }))]),
    button('Review change', () => explore({ previous, change: input.value }), true));
  route(previous);
  if (change !== undefined) input.focus();
}

const edit = s => button('Revise journey', () => s.discovered ? revisionEditor(s) :
  editor({ source: s.key, ...nextRevision(s), url: s.url, brief: s.tasks.join('\n') }));
const exportButton = s => button('Review export', () => request('export', { key: s.key }, e => reviewExport(s, e),
  'Preparing a private preview…'), true);

function permit(s, reader = false) {
  const target = reader ? 'Guidepup Virtual' : 'Playwright';
  show(s.discovered ? 6 : 3, 'Allow one ' + target + ' run?', {
    journey: s, stages: s.discovered ? [...guestStages, 'Review run'] : preparedStages });
  work.append(el('p', 'Your plan is saved. This will open the site once on this computer and try only the steps below. The site may record the visit.', 'lead'));
  if (s.discovered) {
    work.append(el('p', 'This fresh guest run uses no AI. The browser has ' + s.limits.timeoutMs / 1000 +
      ' seconds and up to ' + s.limits.maxCommands + ' actions including the visit. Results stay on this computer.'));
    if (s.landing) work.append(el('p', 'The first page must open at ' + s.landing +
      (s.menuReads ? '. The reviewed steps can use same-site scripts, styles and one checked menu file. Unexpected actions stop the run.'
        : '. Only the reviewed steps and same-site scripts and styles are allowed. Unexpected actions stop the run.')));
    else if (s.environment === 'Public') work.append(el('p', 'Only the links shown here are allowed. Scripts, forms and other files stay blocked.'));
    resourceNotice(s);
    if (s.storagePolicy) work.append(el('p', 'The site gets new, empty temporary storage. The browser discards it when this run ends.'));
    if (s.usesLegacyScripts) work.append(el('p', 'Where a page used an older JavaScript label, the run stops if its external scripts change.'));
    if (s.withheldStyles) work.append(el('p', 'Replay must block the same files on the same pages and verify each step again.'));
    if (s.stylePolicy) work.append(el('p', s.stylePolicy === 2
      ? 'Stylesheets with a version or a display setting must match the ones checked when you saved this journey.'
      : 'Versioned stylesheets must match the ones checked when you saved this journey.'));
  }
  if (s.account) work.append(el('p', 'This includes sending the prepared test credentials to the site and checking the signed-in account.'));
  route(s);
  work.append(el('p', 'Purchases, submissions and other consequential actions need separate approval. This app stops before them.'));
  const run = button('Allow one run', () => request('run', { token: reader ? s.virtual : s.run }, results,
    target + ' is running. You can reopen this attempt in Saved journeys.'), true);
  actions(button(s.discovered && !s.attempts.length ? 'Back to saved journey' : 'View results without running',
    () => results(s)), ...(s.discovered && !s.canRevise ? [] : [edit(s)]), run);
}

const stopReasons = {
  permission: 'The rules for this run do not allow the next action. The browser stopped before acting.',
  'network policy': 'The browser could not verify a page request within the allowed site and addresses.',
  identity: 'The browser could not match the reviewed control. It stopped before using it.',
  precondition: 'The starting state for this action could not be verified.',
  outcome: 'The browser tried this action but could not confirm the expected result.',
  timeout: 'The run reached its time limit.',
  'command limit': 'The run reached its action limit.',
  'loop limit': 'The run reached its limit for repeating an action.',
};

function scriptStop({ scriptRule, scriptStage }) {
  const reasons = {
    pending: 'The page opened while a script check was still in progress.',
    repeated: 'The page requested the same script again. The browser stopped before sending the repeated request.',
    repeatedResponse: 'The browser found a repeated request while checking the script response.',
    duplicateDelivery: 'The browser received a second response for one script request.',
    lateRequest: 'The page requested another script after the browser finished checking the scripts for this page. The new request was blocked.',
    lateRepeat: 'The page requested the same script again after the browser finished its checks. The repeated request was blocked.',
    lateResponse: 'A script response arrived after the browser finished its checks. The browser stopped before using it.',
    replaced: 'A new page opened before the browser could finish checking the scripts for the previous page.',
    noDocument: 'The browser could not link the script check to an open page.',
    extraPage: 'The browser reached an additional page outside the saved script checks.',
    address: 'The page requested a script at an address outside the saved list. The browser stopped before sending the request.',
    response: 'A script response differed from the saved version. The browser stopped before using it.',
    unexpected: 'A script now requires checks that were absent from this page in the saved journey.',
    missing: 'The page did not request every script in the saved list.',
  };
  const reason = Object.hasOwn(reasons, scriptRule) ? reasons[scriptRule] : 'The browser could not verify the scripts for this page.';
  if (scriptRule !== 'pending') return reason;
  const stages = {
    lookup: 'The browser was checking the site address. It had not sent this request.',
    connection: 'The browser was connecting to the site. It had not sent this request.',
    dispatch: 'The browser had started sending the request.',
    waiting: 'The browser had sent the request and was waiting for a response.',
    reading: 'The browser was reading the script response.',
    verification: 'The browser was checking the script response.',
    source: 'The browser was checking which code requested the script.',
    overlap: 'More than one script check was unfinished.',
  };
  return Object.hasOwn(stages, scriptStage) ? reason + ' ' + stages[scriptStage] : reason;
}

function results(s) {
  const saved = s.discovered && !s.blocked && !s.busy && !s.attempts.length;
  if (saved) show(5, 'Revision ' + s.revision + ' saved', { journey: s, stages: guestStages });
  else show(s.discovered ? 6 : 4, 'Journey results', {
    journey: s, stages: s.discovered ? [...guestStages, 'Results'] : preparedStages });
  work.append(el('p', s.url, 'lead'));
  if (saved) {
    work.append(el('p', 'The browser checked the steps during exploration. No separate test has run.'),
      el('p', 'This revision is saved on this computer. You can finish here' +
        (s.canRevise ? ', revise it' : '') + ' or review the ZIP before downloading.'));
    resourceNotice(s);
    actions(...(s.canRevise ? [edit(s)] : []), exportButton(s));
    const plan = details('Review the saved plan', el('div'));
    work.append(plan);
    route(s, plan.lastChild);
    work.append(el('h2', 'Optional test'), el('p', 'A Playwright test visits the site again. You can review the steps before allowing a run.'),
      button('Review Playwright run', () => permit(s)), button('Start a new journey', () => editor()));
    return;
  }
  resourceNotice(s);
  if (s.blocked) work.append(el('p', s.blocked));
  else if (s.needsReview) work.append(el('p', 'The saved test no longer matches this version of a11yQuest. ' +
    'Choose Revise journey on the latest version, review the steps and save a new revision before running or exporting. Your earlier results stay here.', 'lead'));
  else if (!s.attempts.length) work.append(el('p', 'No attempts yet. Your plan is saved and can be exported without running.'));
  if (s.attempts.length) work.append(el('h2', 'Attempt history'));
  for (const [index, a] of s.attempts.entries()) {
    const complete = a.outcome === 'completed' || a.outcome === 'limited';
    const target = a.target === 'reader' ? 'Guidepup Virtual' : 'Playwright';
    const outcome = { completed: 'Completed', limited: 'Limited coverage', running: 'In progress', unknown: 'Evidence unavailable' }[a.outcome] || 'Interrupted';
    const section = el('article', '', complete ? 'complete' : 'interrupt');
    section.append(el('h3', 'Attempt ' + (index + 1) + ' · ' + target + ' · ' + outcome));
    if (s.blocked) section.append(el('p', 'This earlier result is kept with the original plan.'));
    else if (a.confirmed !== undefined) {
      section.append(el('p', a.confirmed + ' of ' + s.steps.length + ' steps confirmed · ' +
        a.commands + ' commands · ' + a.elapsedMs + ' ms'));
      if (!complete) {
        if (a.reason === 'selection') section.append(el('p', 'The reader reached the option but could not confirm the new selection.'));
        else if (a.scriptRule) section.append(el('p', scriptStop(a)));
        else section.append(el('p', stopReasons[a.reason] ?? 'The test could not verify progress. Check the site and setup before retrying.'));
        if (a.unreached === s.steps.length) section.append(el('p', 'Stopped during setup. All steps remain untested.'));
        else if (s.steps[a.confirmed]) {
          section.append(el('p', 'First unconfirmed action — ' + s.steps[a.confirmed].instruction));
          const rest = s.steps.slice(a.confirmed + 1);
          if (rest.length) section.append(el('p', 'Not reached'), list(rest.map(step => step.instruction)));
        }
      }
    } else if (!s.busy) section.append(el('p', 'Progress is unknown. Check the site and setup before you allow another attempt.'));
    work.append(section);
  }
  work.append(el('p', s.reader ? 'Each Guidepup Virtual attempt needs a separate visit.' :
    'No virtual reader strategy is available for this route.', 'muted'),
  el('p', 'VoiceOver and NVDA have not run here.', 'muted'));
  if (s.blocked) return actions(button('Start a separate review',
    () => editor({ url: s.url, brief: s.tasks?.join('\n') }), true));
  const routeBox = details('Review the saved plan', el('div'));
  work.append(routeBox);
  route(s, routeBox.lastChild);
  if (s.busy) return actions(button('Refresh results', () => openSaved(s.key)));
  if (s.needsReview) return actions(edit(s), button('Start a new journey', () => editor()));
  const buttons = [button('Review Playwright run', () => permit(s))];
  if (s.virtual) buttons.push(button('Review virtual reader run', () => permit(s, true)));
  if (!s.discovered || s.canRevise) buttons.push(edit(s));
  buttons.push(exportButton(s));
  actions(...buttons);
  work.append(button('Start a new journey', () => editor()));
}

function reviewExport(s, data) {
  show(s.discovered ? 6 : 5, 'Review your export', {
    journey: data, stages: s.discovered ? [...guestStages, 'Export'] : preparedStages });
  work.append(el('p', 'Download one revision for your team. No files are sent to anyone.', 'lead'));
  const filename = el('strong', data.filename);
  filename.id = 'downloadName';
  work.append(el('h2', 'ZIP filename'), filename,
    el('p', 'The last code stays the same for every revision of this journey.', 'hint'));
  resourceNotice(data);
  route(data);
  work.append(el('h2', 'Included in the download'),
    el('p', 'The definition, site addresses, visible control names, sample values, review fingerprint, Playwright test, setup instructions and progress counts for ' + data.attempts.length + ' attempts.'));
  if (data.coverage) work.append(el('p', 'The ZIP includes the limited coverage warning and a record of what the browser could check.'));
  if (data.account) work.append(el('p', 'Includes the account alias, sign-in path and names of required settings.'));
  if (data.reader) work.append(el('p', 'Includes a Guidepup Virtual script for this route.'));
  if (data.discovered) work.append(el('p', 'Only Playwright can run this journey. The checked evidence for future screen reader planning stays on this computer.'));
  work.append(el('p', data.reference ? 'The native-reference folder includes VoiceOver and NVDA scripts and historical pilot results. Those results belong to the reference journey.' :
    'No matching native scripts are available for this route.'));
  work.append(details('Review all files', list(data.inventory)), details('ZIP checksum (SHA-256)', el('code', data.sha256)),
    el('h2', 'Kept out'),
    el('p', 'Your private journey name, original brief, edit requests, AI exchanges, other revisions, credentials, session data, run permissions, raw observations and reader transcripts.'));
  const download = button('Download journey ZIP', () =>
    request('download', { token: data.download }, blob => {
      const link = el('a');
      link.download = data.filename;
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      results(s);
      status.textContent = 'Download requested for ' + data.filename + '. Check your browser’s downloads.';
    }), true);
  download.setAttribute('aria-describedby', filename.id);
  actions(button(s.discovered && !s.attempts.length ? 'Back to saved journey' : 'Back to results', () => results(s)), download);
}

function openSaved(key) {
  request('open', { key }, results);
}

$('helpButton').onclick = () => $('help').showModal();
$('saved').onclick = () => request('home', {}, home => {
  const versions = $('versions');
  versions.replaceChildren();
  if (!home.saved.length) versions.append(el('p', 'Approve a plan to save your first journey here.'));
  for (const s of home.saved) {
    const entry = button((s.limited ? 'Limited coverage · ' : '') + version(s), () => {
      $('library').close();
      openSaved(s.key);
    });
    if (s.privateName) entry.append(el('small', s.name));
    entry.append(el('small', s.tasks.join(' · ')), el('small', new Date(s.savedAt).toLocaleString()));
    versions.append(entry);
  }
  $('library').showModal();
});
request('home', {}, home => {
  prepared = home.sites;
  discovery = home.discovery;
  restrictedArticles = home.restrictedArticles;
  $('guestHelp').hidden = !discovery;
  if (home.interactive) $('guestHelp').textContent = 'Enter a public domain or HTTPS address and describe the steps. Choose Review new site to check the address and actions. Decline visit returns to your draft. Allow exploration starts one visit for the steps shown. Stop exploring ends the visit. The site may already have received requests. Saving and running the plan are separate choices. Review a guest visit checks just one page with scripts off.';
  $('providerHelp').hidden = !discovery;
  editor({}, true);
});
