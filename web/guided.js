// A private label is one line of display text. Direction overrides could
// change how the adjacent revision number reads.
export function validPrivateName(value) {
  return typeof value === 'string' && value.length <= 100 && !/[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(value);
}

// A domain on its own isn't an absolute URL. Expand only that shorthand
// before review. Leave paths and explicit schemes to the address policy.
export function startingAddress(input) {
  return typeof input === 'string' && /^[a-z0-9.-]+\.[a-z]+\/?$/i.test(input)
    ? 'https://' + input.toLowerCase() : input;
}

// Keep page-supplied names and values separate from the host's instructions.
// The editor renders all of these strings as text, including addresses.
function navigationArea({ area, section }) {
  if (area === 'page') return ' on the current page';
  return (section ? ' under “' + section + '”' : '') + ' in the ' + area + ' navigation';
}

export const choiceType = { radio: 'radio button', checkbox: 'checkbox', tab: 'tab' };

export function actionText(step) {
  const { control, input, presentation, within, value } = step;
  const target = '“' + control.name + '”' + (step.navigation?.area === 'sidebar' ? ' in the sidebar' :
    within ? ' in ' + within.role + ' “' + within.name + '”' : '');
  if (step.choice) {
    const type = choiceType[control.role];
    return 'Select the ' + type + ' “' + control.name + '” under the “' + step.choice.heading + '” heading';
  }
  if (step.sealedPanel) return 'Expand ' + target + ' with further requests blocked';
  if (input === 'focus') return 'Move focus to ' + target;
  if (input === 'hover') return 'Hover over ' + target;
  if (input === 'check') return 'Check ' + target;
  if (input === 'uncheck') return 'Uncheck ' + target;
  if (input === 'fill') return 'Type “' + value + '” in ' + target;
  if (input === 'selectOption') return 'Select “' + value + '” in ' + target;
  if (control.role === 'link') {
    const kind = { text: 'text link', image: 'image link', mixed: 'image and text link' }[presentation] ?? 'link';
    const label = step.navigation?.section ? '“' + control.name + '”' : target;
    return 'Follow the ' + kind + ' ' + label + (step.navigation ? navigationArea(step.navigation) : '');
  }
  return 'Activate the button ' + target;
}

export function decisionText(answer) {
  return answer.repeated
    ? 'Kept “' + answer.wording + '” as a check on the preceding action.'
    : 'Your choice for “' + answer.wording + '” — ' + actionText(answer.step) + '.';
}

export function checkText(step) {
  if (step.menu) {
    const { menu, ...opener } = step;
    return checkText(opener) + ' The “' + menu.section + '” section opens and shows the “' + menu.link + '” link.';
  }
  if (step.protectedAnchor) {
    const { protectedAnchor, ...link } = step;
    return checkText(link) + ' The link stays unopened.';
  }
  if (step.check === 'reveal') return 'The section opens with visible content under “' +
    (step.shows?.name ?? step.effect.subject) + '”.';
  if (step.check === 'home') return 'The form closes and the starting page “' + step.effect.heading + '” returns.';
  if (step.check === 'review') return 'The form closes and the review shows ' +
    step.effect.fields.map(field => '“' + field.value + '”').join(' and ') + '.';
  if (step.check === 'cart') return 'The empty test cart changes to ' + step.effect.fields[0].value +
    ' of “' + step.within.name + '”.';
  if (step.headingLevel) return 'The page opens with one heading, “' + step.shows.name + '” (level ' + step.headingLevel + ').';
  if (step.shows?.role === 'heading') return 'The page opens with the heading “' + step.shows.name + '”.';
  if (step.choice) return step.control.role === 'tab'
    ? 'The tab becomes selected and its panel appears.' : 'The option changes from unselected to selected.';
  switch (step.check) {
    case 'focus': return 'Keyboard focus is on the requested control.';
    case 'hover': return 'The pointer is over the requested control.';
    case 'checked':
      if (step.cardFilter) return 'The checkbox changes to checked. In “' + step.cardFilter.region +
        '”, every item labelled “' + step.cardFilter.field + '” with “' + step.control.name +
        '” stays and the others disappear. Check that this is the list and detail you meant.';
      if (step.filterList) return 'The checkbox changes to checked. Every matching item in the visible list stays and all other items disappear.';
      if (step.filterList === null) return 'The checkbox changes to checked. This verifies only the selection. The effect on results is unknown.';
      return 'The checkbox changes to ' + (step.input === 'check' ? 'checked.' : 'unchecked.');
    case 'disclosure': return step.sealedPanel
      ? 'The same button expands and its labelled section becomes visible. The journey ends here.'
      : 'The button changes from collapsed to expanded.';
    case 'destination': return 'Check that the destination opens and its main heading identifies the requested page.';
    case 'results': return 'Check that the results page names the search term.';
    case 'value': return 'The value of “' + step.control.name + '” is “' + step.value + '”.';
    case 'expanded': return 'The “' + step.shows.name + '” menu opens and its controls appear.';
    case 'dialog': return step.scopePath ? 'The ' + (step.shows.role === 'alertdialog' ? 'alert dialog' : 'dialog') +
      ' “' + step.shows.name + '” opens and focus moves inside.' + (step.nativeFrom === undefined ? ' No control inside is activated.' : '')
      : 'The “' + step.shows.name + '” dialog opens.';
    case 'dismiss': return 'The “' + step.hides.name + '” dialog closes and focus returns to the button that opened it.';
    case 'closure': return 'The “' + step.hides.name + '” dialog closes and the original page heading returns.';
  }
}

// A sentence can require more than one interaction. Describe what is left
// even when the browser has not seen that control yet.
export function requirement(intent) {
  let text = intent.wording;
  switch (intent.kind) {
    case 'focus':
    case 'hover':
      if (intent.navigation?.area === 'sidebar') {
        text = (intent.kind === 'focus' ? 'Move focus to' : 'Hover over') + ' “' + intent.name + '” in the sidebar without activating it.';
      }
      break;
    case 'dialogAction':
      text = 'Activate “' + intent.name + '” inside that dialog only if the button just closes it. Check that focus returns to the button that opened it.';
      break;
    case 'launcher':
      text = 'Activate the button “' + intent.name + '”. Check that its dialog opens and focus moves inside.';
      break;
    case 'choice':
      text = 'Pick “' + intent.name + '” under the “' + intent.choiceHeading + '” heading. ' +
        'Check that it becomes selected. For a tab, also check that its panel appears.';
      break;
    case 'check':
      if (intent.requireFilter) text += ' — Check “' + intent.name + '” and verify which items remain visible';
      break;
    case 'query': text = 'Enter “' + intent.value + '” in the search field'; break;
    case 'search': text = 'Activate the “' + intent.name + '” button'; break;
    case 'expand':
      text = 'Expand “' + intent.name + '”';
      if (intent.sealedPanel) text += ' only if one button controls a hidden section. Block further requests before pressing it. Check that the section appears, then stop.';
      break;
    case 'link':
      if (intent.menu) text = 'Follow “' + intent.name + '” in “' + intent.menu + '”';
      if (intent.navigation) {
        text = 'Follow the link “' + intent.name + '”' + navigationArea(intent.navigation);
        if (intent.navigation.section || intent.navigation.area === 'page') text += '. Use only a link with this full name. Stop if another control could match.';
      }
      break;
  }
  return 'Line ' + intent.line + ' — ' + text;
}

export const explanation = {
  article: 'Restricted article mode needs two link names. For example, “Go to Guides, find Alpine Trails and open the article.” For another task, edit your brief and clear the restricted mode option.',
  ambiguousOutcome: 'Which result should appear? Name one result in your stopping point and review the change.',
  arrival: 'Which link should the journey end on? Name the link, then say what to avoid there. For example, “Open News. Do not interact with that page.” Keep any other restrictions you need.',
  cancelled: 'You stopped exploring. No further actions will run.',
  expired: 'The five minutes for this visit ended. Review a new visit to continue.',
  timeout: 'The browser reached its time limit.',
  limit: 'The next action would exceed the limit for this visit.',
  boundary: 'The browser stopped because the site tried something outside this guest journey. No further steps ran.',
  unavailable: 'The browser could not verify the visit. Check the address and the site’s requirements.',
  changed: 'The page or control could no longer be verified. An earlier choice may no longer apply.',
  unrelated: 'Another part of the journey changed. This edit cannot be saved. Check the original or start a new journey.',
  evidence: 'The browser could not get a stable view of this page.',
  filterUnavailable: 'The filter suggestion could not be prepared. Nothing was shared for this filter. The browser stopped before checking the box.',
  filterFailed: 'The filter suggestion could not be verified. The provider may have received the text. The browser stopped before checking the box.',
  filterUnclear: 'AI could not identify one list and detail to check. The browser stopped before checking the box.',
  menuStart: 'The browser could not verify that the requested menu section and link started hidden. It stopped before opening the menu.',
  menuMissing: 'The requested section and link did not both appear in the menu within three seconds. The browser stopped before following a link.',
  menuAmbiguous: 'More than one menu section or link matched. The browser stopped before choosing one.',
  menuChanged: 'The menu changed while it was opening. The browser could not verify the same section and link.',
  menuLate: 'The menu did not settle within three seconds. The browser stopped before following a link.',
  menuOpen: 'The browser could not verify that the menu opened and showed the requested link in the named section. It stopped before following the link.',
  menuArrival: 'The browser followed the menu link but could not verify its destination and main heading. It stopped there.',
  filterMissing: 'The page did not show enough information to tell which items should remain. The browser stopped before checking the box.',
  filterUnconfirmed: 'The box was checked. The browser could not confirm that the list kept just the matching items.',
  unconfirmed: 'The browser could not confirm the expected result. Check the site before trying again.',
  wording: 'We could not match this instruction. Try a short action with the link name, such as “Open News”. Keep any check you still need.',
  missing: 'We could not find a matching control on this page. Check its name and the steps leading here.',
  indistinguishable: 'Several controls match and we cannot tell them apart.',
  unsupported: 'This control is unavailable within the rules for this visit.',
  choiceScope: 'The browser could not verify which choice belongs to the requested heading. Check both names. Keep the heading if the location matters.',
  choiceWidget: 'The matching item cannot be selected safely. This step needs a radio button, checkbox or tab with a related panel. The browser stopped before acting.',
  choiceState: 'The browser could not verify a change from unselected to selected. The option may already be selected or its panel may be unavailable.',
  afterDialog: 'The browser cannot take the next action inside the dialog. It can only use a button that just closes the dialog. Keep your full instructions.',
  dismiss: 'The browser could not verify that the button only closes the dialog. It stopped before pressing it. Keep your full instructions.',
  dismissed: 'The browser could not verify that the dialog closed and focus returned to the button that opened it.',
  launcher: 'The browser could not verify which dialog this button opens. It stopped before pressing the button.',
  modal: 'The browser could not verify that the expected dialog opened with focus inside. It did not activate anything in the dialog.',
  controlType: 'Is this a link name or do you want to open a dialog? For a link, include the full name and location, such as “Activate Calendar Dialog under Widgets in the side navigation”. To open a dialog, name the button you want to activate, such as “Activate Preview Dialog”. Keep any required dialog name in your instructions.',
  competingControl: 'The browser found another control that could match in the requested area. It stopped before choosing one.',
  sidebar: 'For a sidebar, name one control to focus on or hover over. Keep the location. Other sidebar actions or additional locations cannot be verified here.',
  navigation: 'Is this the starting address or a link name? Repeat the starting address exactly or name one link, such as “Go to News”. Keep any location, other steps and checks.',
  destination: 'The destination is outside this visit or would leave you on the same page.',
  value: 'The field does not have the starting value needed for this change.',
  scope: 'The requested page or dialog is missing.',
  state: 'The control is in a different state than expected.',
  permission: 'We cannot perform this action within the visit rules and your restrictions.',
  stop: 'What should be visible after the last action? For a link, you can say “Stop when its main heading appears.” Keep any other result you need.',
  storage: 'The private record could not be saved. Check with the person who set up a11yQuest.',
};
