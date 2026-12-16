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
let discovery;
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

function problem(message, field, step) {
  const err = $('error');
  err.hidden = false;
  err.replaceChildren(message + ' ');
  const input = field && $(field);
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', field + 'Hint error');
    const link = el('a', 'Go to ' + input.labels[0].textContent);
    link.href = '#' + field;
    if (step) {
      link.textContent = 'Go to step ' + step + ' in ' + input.labels[0].textContent;
      link.onclick = event => {
        event.preventDefault();
        focusStep(input, step - 1);
      };
    }
    err.append(link);
  }
  $('issues').hidden = false;
  $('issues').querySelector('ol').append(el('li', message));
  err.focus();
}

function post(action, data) {
  return fetch('/api/' + action, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Workspace': access }, body: JSON.stringify(data) });
}

async function request(action, data, next, wait = '', fail = problem) {
  if (busy) return;
  busy = true;
  $('error').hidden = true;
  clearInvalid();
  status.textContent = wait;
  const controls = [...work.querySelectorAll('button:not(#stopVisit), input, textarea')];
  if (action !== 'home') controls.push($('saved'));
  for (const control of controls) control.disabled = true;
  try {
    const res = await post(action, data);
    if (res.status === 403) return fail('Open the private link your operator provided for this session.');
    const result = res.ok && action === 'download' ? await res.blob() : await res.json();
    if (!res.ok) {
      for (const control of controls) control.disabled = false;
      return fail(result.error, result.field, result.step);
    }
    next(result);
  } catch {
    fail(action.startsWith('visit') ? 'Connection interrupted. Ask the person who set up a11yQuest to check the visit before trying again.'
      : 'Connection interrupted. Check Saved journeys before allowing another run.');
  } finally {
    busy = false;
    if (status.textContent === wait) status.textContent = '';
    for (const control of controls) control.disabled = false;
  }
}

function show(step, heading, name = 'New journey', initial = false) {
  $('journeyName').textContent = name;
  $('position').textContent = 'Step ' + step + ' of 5';
  [...$('progress').children].forEach((li, index) => {
    const num = index + 1;
    const label = li.lastChild.textContent;
    const mark = el('span');
    mark.setAttribute('aria-hidden', 'true');
    mark.append(num < step ? icon('check') : String(num));
    li.replaceChildren(mark, label);
    li.classList.toggle('past', num < step);
    if (num === step) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
  document.title = heading + ' · a11yQuest';
  $('title').textContent = heading;
  $('error').hidden = true;
  status.textContent = '';
  work.replaceChildren();
  if (!initial) $('title').focus();
}

function editor(input = {}, initial = false) {
  show(1, input.source ? 'Revise your journey' : 'Describe your journey', input.source ? 'New revision' : undefined, initial);
  work.append($('editor').content.cloneNode(true));
  const url = $('url');
  const brief = $('brief');
  url.value = input.url || '';
  brief.value = input.brief || '';
  // Native focus can leave the instruction just outside a magnified viewport.
  brief.onfocus = () => brief.scrollIntoView({ block: 'nearest' });
  let replacements = input.replacements ?? [];
  function draft() {
    const lines = stepLines(brief.value);
    return { url: url.value, brief: brief.value, source: input.source,
      replacements: replacements.filter(({ index, value }) =>
        url.value === input.url && lines[index]?.[0].trim() === value) };
  }
  if (discovery && !input.source) {
    const hint = $('urlHint');
    const check = button('Review a guest visit', () => {
      const current = draft();
      request('visitpreview', { url: current.url }, choice => reviewVisit(current, choice));
    });
    check.setAttribute('aria-describedby', hint.id);
    hint.after(check);
    url.oninput = () => {
      const address = URL.parse(url.value);
      check.hidden = !url.value || prepared.some(site => site.url === address?.href);
      hint.textContent = check.hidden
        ? 'Use a prepared site to make a plan. Enter a new public HTTPS address to check one page.'
        : 'You can check this page as a guest. No visit until you allow it. Only prepared sites support journey plans.';
    };
    url.oninput();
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
  if (input.source) work.querySelector('.actions').prepend(button('Back to saved version', () => openSaved(input.source)));
  work.querySelector('form').onsubmit = e => {
    e.preventDefault();
    preview(draft());
  };
}

function reviewVisit(draft, { token, url, details }) {
  const back = () => editor(draft);
  const failed = message => { back(); problem(message); };
  show(1, 'Allow one guest visit?');
  work.append(el('p', url, 'lead'), list(details));
  actions(button('Return without visiting', () => request('visitstop', { token }, back, '', failed)),
    button('Allow one guest visit', () => {
      show(1, 'Checking the page');
      work.append(el('p', url, 'lead'));
      // Cancellation must be available while the visit request is outstanding.
      const stop = button('Stop visit', async () => {
        stop.disabled = true;
        status.textContent = 'Stopping the visit…';
        try {
          if (!(await post('visitstop', { token })).ok) throw new Error();
        } catch {
          if (stop.isConnected) {
            stop.disabled = false;
            status.textContent = 'Could not confirm the stop. The visit has a 30-second limit.';
          }
        }
      });
      stop.id = 'stopVisit';
      actions(stop);
      request('visitallow', { token, url }, result => {
        const titles = { completed: 'The page opened', cancelled: 'Visit stopped',
          expired: 'Visit timed out', unverified: 'Could not verify the page' };
        show(1, titles[result.outcome]);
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
        actions(button('Return to your draft', back, true));
      }, 'Opening one page…', failed);
    }, true));
}

function preview(input) {
  const { replacements, ...draft } = input;
  draft.clarifications = replacements.map(({ index, task, value, repeated }) => repeated
    ? 'Removed “' + task + '” because it repeats the result of step ' + (index + 1) + '.'
    : 'Step ' + (index + 1) + ' changed from “' + task + '” to “' + value + '”.');
  request('preview', draft, data => {
    if (data.question) return clarify(input, data.question);
    show(2, 'Review your plan', data.name);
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
  show(1, 'Clarify step ' + (index + 1), input.source ? 'New revision' : undefined);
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
  const group = el('fieldset');
  group.setAttribute('aria-describedby', context.id);
  group.append(el('legend', previous ? 'What should happen to this line?' : 'Which action did you mean?'));
  const choices = options.map(label => ({ label }));
  if (previous) choices.push({ label: 'Keep the result of step ' + index + ' and remove this repeated line', repeated: true });
  for (const [i, option] of choices.entries()) {
    const label = el('label', option.label);
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'option';
    radio.value = i;
    label.prepend(radio);
    group.append(label);
  }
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

function route(data, container = work) {
  if (data.clarifications && !data.inventory) {
    container.append(el('h2', 'Your clarifications'), list(data.clarifications));
  }
  const start = data.account ? 'Sign in once as test account ' + data.account :
    'Start as a guest in a fresh browser';
  container.append(el('h2', 'Starting point'), el('p', data.url),
    el('p', [data.project, data.environment, start].filter(Boolean).join(' · '), 'muted'));
  const steps = el('ol', '', 'route');
  for (const [i, s] of data.steps.entries()) {
    const row = el('li');
    row.append(el('strong', s.instruction), el('p', ({ button: 'Button', combobox: 'List of options', link: 'Link', textbox: 'Text field', searchbox: 'Search field' })[s.role] +
        (s.within ? ' in “' + s.within + '”' : ''), 'hint'), el('p', s.outcome + (i === data.steps.length - 1 ? ' Stop here.' : '')));
    if (s.url) row.append(el('p', s.url, 'hint'));
    steps.append(row);
  }
  container.append(el('h2', 'Actions in order'), steps);
  if (data.forbid.length) container.append(el('h2', 'Never do these actions'), list(data.forbid));
}

const version = s => s.name + ' · Revision ' + s.revision;
const edit = s => button('Revise journey', () => editor({ source: s.key, url: s.url, brief: s.tasks.join('\n') }));
const exportButton = s => button('Review export', () => request('export', { key: s.key }, e => reviewExport(s, e),
  'Preparing a private preview…'), true);

function permit(s, reader = false) {
  const target = reader ? 'Guidepup Virtual' : 'Playwright';
  show(3, 'Allow one ' + target + ' run?', version(s));
  work.append(el('p', 'Your plan is saved. This will open the site once on this computer and try only the steps below. The site may record the visit.', 'lead'));
  if (s.account) work.append(el('p', 'This includes sending the prepared test credentials to the site and checking the signed-in account.'));
  route(s);
  work.append(el('p', 'Purchases, submissions and other consequential actions need separate approval. This app stops before them.'));
  const run = button('Allow one run', () => request('run', { token: reader ? s.virtual : s.run }, results,
    target + ' is running. You can reopen this attempt in Saved journeys.'), true);
  actions(button('View results without running', () => results(s)), edit(s), run);
}

function results(s) {
  show(4, 'Journey results', version(s));
  work.append(el('p', s.url, 'lead'));
  if (!s.attempts.length) work.append(el('p', 'No attempts yet. Your plan is saved and can be exported without running.'));
  if (s.attempts.length) work.append(el('h2', 'Attempt history'));
  for (const [index, a] of s.attempts.entries()) {
    const complete = a.outcome === 'completed';
    const target = a.target === 'reader' ? 'Guidepup Virtual' : 'Playwright';
    const outcome = { completed: 'Completed', running: 'In progress', unknown: 'Evidence unavailable' }[a.outcome] || 'Interrupted';
    const section = el('article', '', complete ? 'complete' : 'interrupt');
    section.append(el('h3', 'Attempt ' + (index + 1) + ' · ' + target + ' · ' + outcome));
    if (a.confirmed !== undefined) {
      section.append(el('p', a.confirmed + ' of ' + s.steps.length + ' steps confirmed · ' +
        a.commands + ' commands · ' + a.elapsedMs + ' ms'));
      if (!complete) {
        if (a.reason === 'selection') section.append(el('p', 'The reader reached the option but could not confirm the new selection.'));
        else section.append(el('p', 'The test could not verify progress. Check the site and setup before retrying.'));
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
  const routeBox = details('Review the saved plan', el('div'));
  work.append(routeBox);
  route(s, routeBox.lastChild);
  if (s.busy) return actions(button('Refresh results', () => openSaved(s.key)));
  const buttons = [button('Review Playwright run', () => permit(s))];
  if (s.virtual) buttons.push(button('Review virtual reader run', () => permit(s, true)));
  actions(...buttons, edit(s), exportButton(s));
  work.append(button('Start a new journey', () => editor()));
}

function reviewExport(s, data) {
  show(5, 'Review your export', version(s));
  work.append(el('p', 'Download one revision for your team. No files are sent to anyone.', 'lead'));
  const filename = el('strong', data.filename);
  filename.id = 'downloadName';
  work.append(el('h2', 'ZIP filename'), filename,
    el('p', 'The last code stays the same for every revision of this journey.', 'hint'));
  route(data);
  work.append(el('h2', 'Included in the download'),
    el('p', 'The definition, site addresses, visible control names, sample values, review fingerprint, Playwright test, setup instructions and progress counts for ' + data.attempts.length + ' attempts.'));
  if (data.account) work.append(el('p', 'Includes the account alias, sign-in path and names of required settings.'));
  if (data.reader) work.append(el('p', 'Includes a Guidepup Virtual script for this route.'));
  work.append(el('p', data.reference ? 'The native-reference folder includes VoiceOver and NVDA scripts and historical pilot results. Those results belong to the reference journey.' :
    'No matching native scripts are available for this route.'));
  work.append(details('Review all files', list(data.inventory)), details('ZIP checksum (SHA-256)', el('code', data.sha256)),
    el('h2', 'Kept out'),
    el('p', 'Your original brief, other revisions, credentials, session data, run permissions, raw observations and reader transcripts.'));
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
  actions(button('Back to results', () => results(s)), download);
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
    const entry = button(version(s), () => {
      $('library').close();
      openSaved(s.key);
    });
    entry.append(el('small', s.tasks.join(' · ')), el('small', new Date(s.savedAt).toLocaleString()));
    versions.append(entry);
  }
  $('library').showModal();
});
request('home', {}, home => {
  prepared = home.sites;
  discovery = home.discovery;
  $('guestHelp').hidden = !discovery;
  editor({}, true);
});
