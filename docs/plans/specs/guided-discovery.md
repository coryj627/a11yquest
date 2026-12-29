# Guided review for a new site

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #52](https://github.com/coryj627/a11yquest/issues/52) · [Author experience](unfamiliar-site-authoring.md#author-experience) · [Author instructions](../web-authoring.md#explore-a-new-site) · [Exploration decisions](observed-interactions.md)

## Scope

The [interactive guest policy](guest-permissions.md#interactive-guest-journeys) is now the default for new public journeys. It uses one decision for the whole reviewed journey and stops on ambiguity or changed scope. The individual decisions below apply to restricted mode and controlled exercises.

An author can describe a journey, review a starting visit, explore one interaction at a time and compare the resulting plan with the request. The [local app](../../../web/app.js) uses the existing editor and authenticated host. Four stages lead to review. Saving opens the selected revision. The author can finish, revise, [review an export](discovered-revisions.md) or review a separate run. Prepared journeys keep their own five stages. The [one-page guest check](guest-permissions.md) remains independent. A typo, failed prepared action or unrecognized instruction never starts a visit.

The public workflow accepts simple English goals or numbered steps for document links under the [guest network policy](guest-permissions.md#network-boundary). The controlled test host can also exercise search and a dialog. The public URL field cannot enable the test host. A verified candidate offers a separate decision to [save, reopen and replay](discovered-replay.md).

## Author decisions

| Stage | Required information | Recovery |
|---|---|---|
| Describe | Starting URL, public test data and the difference between prepared sites, exploration and the optional one-page check | A local error links back to its input. Preserve all lines and the source of a revision. |
| Review visit | Address, fresh guest session, network and recording limits, original request, restrictions and endpoint | Refusal leaves the draft intact. Invalid stopping points and restrictions link the correction to the affected line before a visit. |
| Explore | Current page or dialog, requested line, distinct alternatives, proposed action, destination or value and expected result | Ask one question at a time. Support refusal, cancellation, inspection of previous actions and editing. Each action needs separate permission. |
| Review plan | Original wording, answers, starting conditions, exact ordered methods and values, verified results, restrictions and endpoint | Approve a complete plan, return to the draft or start again. On interruption show the first unresolved requirement, the remainder, the last verified view if known and any uncertainty. |

The [plain-language descriptions](../../../web/guided.js) use text nodes for site labels, addresses and sample values. The [existing controls](web-authoring.md#interface-contract) provide keyboard operation, visible progress and native focus. A new heading receives focus. A missing selection moves focus to a linked error. Editing selects the relevant nonblank line, including when an earlier instruction produced several interactions.

- Never preselect a control. Apply a choice only after comparing the alternatives again. The optional [AI review](provider-requests.md#release-and-response) shows the recipient, limits, instructions and exact packet for the current question. Refusal, failure or a suggestion returns to the same question with the author's selection intact.
- Distinguish repeating an action from restating a result. For a matching observed heading or dialog transition, ask explicitly whether the line describes the preceding check. Recheck it on the live page before accepting. Keep the wording and decision with the original evidence. No extra command runs. A missing or different result stays unresolved.
- Preserve applicable earlier choices as reminders when editing. A changed address or preceding instruction clears dependent reminders. A fresh visit always requires fresh evidence, choices and permission.
- An unused preview can be replaced if its response was lost. An active visit must stop first. The session ID can cancel a pending request even after its next decision is in transit. It cannot authorize an action. Read the existing result after a lost response. Never repeat the browser command automatically.

## One decision for a link

[Issue #118](https://github.com/coryj627/a11yquest/issues/118) · [Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Permission boundaries](unfamiliar-site-authoring.md#permission-boundaries) · [Decision counts](../unfamiliar-site-sessions.md#routine-guest-decisions)

In restricted mode and controlled exercises, a question can also authorize one link. Show the page, requested line, distinct controls, destinations and expected checks together. Start with no selection. Moving between radio options is local. **Follow selected link once** permits one immediate click. Show a linked error if nothing is selected. Keep **Edit brief** and **Stop exploring** available. Optional AI review cannot change a selection or approve a visit.

The [host](../../../web/exploration.mjs) offers this only for distinguishable, enabled links on the current page with checked same-origin destinations. Exclude repeated actions, protected names or paths, mixed interactions and changes requiring proof of the same list. Keep the existing separate review for other eligible actions. Indistinguishable targets stop. The default interactive guest retains its one journey decision and stops at ambiguity.

The [explicit link operation](observed-interactions.md#decisions) records the selected alternative and binds its one-use permission to the command receipt. Compare the alternatives before accepting the choice, then use normal review to verify the exact proposed action, compare live evidence again and check arrival. Never advance a second action under that permission. A lost response permits only reading status. Preserve the same session limits, cancellation, isolation and evidence checks through [independent replay](discovered-replay.md).

After a guest plan is saved, focus the revision heading. Explain what the browser checked and whether any separate test has run. Keep revision and export available directly. Only show a run decision after **Review Playwright run**. Opening the library, returning to the revision and reviewing an export must leave the attempt count unchanged.

Run `node --test web/browser.test.mjs web/exploration.test.mjs web/provider.test.mjs` for keyboard, Guidepup Virtual, scope, single use, consent and ZIP checks. Set `A11YQUEST_VERIFY_INSTALL=1` with cached packages for fresh ZIP installations.

## Header navigation

[Milestone 6](../unfamiliar-site-authoring.md#delivery-order) · [Issue #165](https://github.com/coryj627/a11yquest/issues/165) · [Original observation](../unfamiliar-site-sessions.md#routine-guest-decisions)

In interactive guest mode the author can repeat the approved start before the first action. “Go to Exhibits using the header navigation” requests a link with that name. For a [named link without a location](#named-links-on-the-current-page), search only the current page. A different address or unclear “Go to” request stops before lookup. Keep the original lines, later actions, prohibitions and stop. The optional [AI review](../../../web/interpret.mjs) can propose the label from a conversational request. The host checks the exact quote, method and location before offering the normal guest decision.

Playwright can check a single path with role locators. That alone misses a second matching link in another navigation landmark. [Exploration and replay](../../../skills/a11yquest-playwright/scripts/interactive-actions.mjs) also count full names in the rendered accessibility tree. Require one link inside navigation within a banner, outside main, complementary and footer landmarks. Keep the full ancestor path, presentation, same-site destination and requested arrival check. A missing landmark, ambiguous match or changed evidence stops the journey.

Run `node --test --test-name-pattern='guest review separates|a header link needs|unclear destination|interactive AI proposals' web/interactive.test.mjs web/browser.test.mjs web/provider.test.mjs`. Controlled pages exercise earlier and later actions, the keyboard and Guidepup Virtual review, a simulated provider and fresh ZIPs with changed evidence. The [participant check](https://github.com/coryj627/a11yquest/issues/118) stays separate.

## Literal navigation names

[Milestone 6](../unfamiliar-site-authoring.md#delivery-order) · [Issue #167](https://github.com/coryj627/a11yquest/issues/167) · [Original observation](../unfamiliar-site-sessions.md#author-selected-check)

A trailing control word can be part of a link name. “Open Calendar Dialog” alone needs clarification. A [dialog launcher](#dialog-launchers) has separate checks. “Activate Calendar Dialog under Widgets in the side navigation” offers one conditional action in the existing guest decision. Show the full link name, section and area. Keep the source lines and remaining requirements. An optional AI interpretation must quote the whole instruction and give the complete label. Reject a shortened name, changed method, lost location or unsupported dialog action.

For this reading require a named group or region inside navigation in a complementary landmark for the side, or a banner for the header. [Observe both names](../../../web/exploration.mjs) when the label ends in Dialog, Menu, Button or Link. Only a unique full-name link may be used. A shorter match or another matching control in the requested scope prevents the click. A coincident heading or a matching name in a different area cannot prove membership.

The [generator](../../../skills/a11yquest-playwright/scripts/generate.mjs) normally requires dialog context when a target mentions a dialog. For navigation, allow the literal suffix only for an exact link and the reconstructed interactive destination check with its verified scope. Retain the check for actual dialog controls. During exploration and independent replay, reject a link advertising a popup or disclosure. Recheck uniqueness, the full landmark path, method, presentation, same-site URL and identifying heading. No model output or guest approval supplies browser evidence.

Run `node --test --test-name-pattern='scoped literal|scoped navigation preserves|literal navigation label|optional interpretation keeps' web/interactive.test.mjs web/browser.test.mjs web/provider.test.mjs`. Set `A11YQUEST_VERIFY_INSTALL=1` with packages cached to install dependencies offline in each extracted ZIP. Controlled cases include a real dialog trigger, simultaneous alternatives, incorrect regions, changes on replay, malformed evidence and [keyboard and Guidepup Virtual review](../../../web/browser.test.mjs). Keep the original participant observation separate from technical retests.

## Choices under headings

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #170](https://github.com/coryj627/a11yquest/issues/170) · [Interactive guest policy](guest-permissions.md#interactive-guest-journeys)

“Pick Compact under the Layout heading” asks for a selection. Preserve both full names, the order, any later actions, restrictions and any explicit stop such as “Stop when Compact is selected”. The author does not need to know the control type. The guest review still needs one decision for the whole journey.

For a new interactive brief with a heading choice, a separately approved model request can propose the choice, heading and stop. The host checks each against the original clauses. Reject split or shortened labels, an invented relationship, a different action or a weaker stop. A proposal supplies no page evidence or permission.

**Before acting.** Playwright supplies the accessibility snapshot, role locators and native actions. A name match alone cannot establish which heading labels a section. The [shared check](../../../skills/a11yquest-playwright/scripts/heading-choice.mjs) also requires a single visible heading at level 1 through 6. Its unique ID must label the enclosing region, main or group through `aria-labelledby`. The heading must precede the requested control with no intervening visible heading. Stop on competing names in that section, an uncertain scope, a form, an unsafe action or an unsupported control. A same-name control in another section cannot stand in for the requested choice.

**After acting.** Check a previously unchecked native checkbox or radio and verify its accessible and native state. A radio group cannot cross the section boundary. For a button-backed tab, verify its tab list, sole selection and the change from hidden to visible in its existing, reciprocally labelled panel. Require the same elements through the action and check again before continuing. An already selected control, a plain link or button and a changed or missing outcome cannot establish the requested change.

**Replay.** Keep the full scope path, heading name, level and position in that path, control identity and expected change. Each fresh guest, including the exported Playwright script, establishes those facts independently. A successful intermediate choice must still lead to every later action and the specified stop. Preserve the choice in the reader handoff. Reader generation remains separate.

**Verification.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='heading choice|choices under headings|heading-scoped' web/interactive.test.mjs web/browser.test.mjs web/provider.test.mjs`. Check keyboard and Guidepup Virtual review, conflicting proposals, missing relationships, wrong or changing controls and independent ZIP replay on controlled pages. The [local wording retest](../unfamiliar-site-sessions.md#heading-choice-retest) records the remaining interruption separately.

One separately authorized synthetic interpretation with Sonnet 5.5 medium preserved a two-word choice, two-word heading, explicit selection stop and prohibition. It took 3.313 seconds and used 1,538 input and 118 output tokens. Estimated cost was US$0.004256 against a US$0.05 local reserve. The provider determines billing. Review stopped before any visit. No participant details were sent, and no model was used in replay.

## Dialog launchers

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #172](https://github.com/coryj627/a11yquest/issues/172) · [Interactive guest policy](guest-permissions.md#interactive-guest-journeys)

“Activate Preview Dialog” can name a button. Keep both words. “Open the Preview dialog” describes a desired dialog and needs clarification. A [named navigation link](#literal-navigation-names) retains its own location and link method. Never shorten a label, guess a title or turn a missing control into another action.

**Review.** One guest decision may include earlier steps and end by opening a dialog. Accept an explicit “Stop when the dialog opens”. Keep all prohibitions. Retain the whole brief. An opening alone grants no authority to act inside the dialog. A separate final request needs the [dismissal checks](#dialog-dismissal). Explain unsupported actions before visiting.

**Interpretation.** Optional AI sharing remains a separate decision. A new interactive proposal can identify the possible button and the opening check. Require complete source quotes, the exact label including “Dialog” and the requested order and stop. Reject split, shortened or conflicting proposals. No model can supply a role, locator or proof of a visit.

**Before activation.** Use Playwright’s accessibility snapshot and exact role locators to check the full ancestor path and find one enabled native button of type `button`. A competing control with the full or shortened name stops the visit. The button must be outside forms, pass the guest safety checks and declare `aria-haspopup="dialog"`. Its `aria-controls` must identify one existing, hidden dialog or alert dialog. A matching name alone cannot establish that relationship. A target created only after activation is outside this initial scope.

**After activation.** The [browser check](../../../skills/a11yquest-playwright/scripts/dialog-launcher.mjs) keeps the original nodes in the current page. It requires one newly visible, named modal, the original relationship, a matching role and focus on a visible descendant. Use native modal state for a dialog element and `aria-modal="true"` for an ARIA modal. Check expansion when supplied. Stop on an unexpected navigation, changed relationship, replacement element, missing focus or an unverified result. End an opening-only journey here.

**Independent replay.** Record the observed role and accessible name separately from the button label. The reader handoff retains the observed scope and opening check. Each guest and standalone Playwright ZIP re-establishes the exact button path, unique relationship, role, name and focus. Node references and DOM IDs stay out of the plan. Earlier scripts keep their bytes.

Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='dialog launcher|launcher interpretation' web/interactive.test.mjs web/browser.test.mjs web/provider.test.mjs` with cached dependencies. Verify keyboard and Guidepup Virtual review, native and ARIA examples, conflicts, changes during activation, wrong scope, missing focus, stale names and fresh ZIP replay. Keep the [unchanged review](../unfamiliar-site-sessions.md#dialog-launcher-retest) separate from controlled findings.

**Synthetic interpretation trials.** Each request was authorized separately for Sonnet 5.5 medium. The first proposal failed the exact source check. Rejected output was discarded, so the specific mismatch is unknown. After adding a complete quotation example, a different task asked for a navigation link and a later button with similar labels. The model retained both roles in the instructions, both labels, the location, the stop and the prohibition. The host checked the original words and cancelled the visit preview. The two tasks differ, so the comparison cannot isolate the effect of changing the prompt.

| Trial | Result | Time | Input / output tokens | Estimated cost |
|---|---|---:|---:|---:|
| One button | Rejected at source check | 3.309 s | 1,701 / 110 | US$0.004502 |
| Link and button | Accepted for local review | 2.295 s | 1,911 / 154 | US$0.005362 |

The local reserve was US$0.05 per request. The provider determines billing. No retry, fallback, tool, participant text or site visit was involved. The second interpretation matched the simulated provider test that independently checked both controls on a controlled page.

## Dialog dismissal

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #174](https://github.com/coryj627/a11yquest/issues/174) · [Guest policy](guest-permissions.md#interactive-guest-journeys)

**Author intent.** A final “Activate Proceed” after “Activate Preview Dialog” asks for that exact button inside the newly opened dialog. The guest review explains that it can act only if the button just closes the dialog. Keep the earlier steps, the original lines, any “Stop when the dialog closes” and all restrictions. An opening-only request still ends at opening. Stop on a conflicting result, a prohibition or any additional action.

**AI proposal.** Separate release permits the interpreter to quote a launcher, the requested button and the closure condition. The host checks the complete sources, order and literal targets and parses the proposed steps again. The model cannot grant a visit or identify a safe effect. A simulated proposal with a valid request still stopped on a scripted button.

**Synthetic interpretation trial.** One separately authorized Sonnet 5.5 medium request used two natural-language actions, a closure condition and a prohibition. The response passed the local source checks and preserved both exact button labels, the order, the stopping point and “Never submit”. The local preview was cancelled with zero commands and requests. No participant text, site details, tools, retries or fallback were involved. The call used 1,921 input and 151 output tokens in 3.290 seconds, estimated US$0.005352 against a US$0.05 local reserve. The provider determines billing.

**Before opening.** The [guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) adds a restrictive content policy before delivering the dialog document. It blocks site scripts and connections. Count the explicit preceding links, starting at zero for the first document. An ambiguous earlier step can bring this restriction forward. Earlier documents retain their usual guest limits. Once verification of the opener begins, any new request stops the visit.

**Before dismissal.** The [browser](../../../skills/a11yquest-playwright/scripts/dialog-action.mjs) must establish both native commands. The opener has to target a unique, hidden HTML dialog with `show-modal`. Verify the same named dialog is modal with visible focus inside. Search that dialog alone for one enabled, unambiguous, non-submit button. Check its visible label, accessible name and native `close` command targeting the same node. Reject form controls, links, return values, conflicting actions, scripts, handlers and signs of consent or another consequential operation. A familiar label or a page describing itself as a demo cannot establish the effect. Script-driven dialogs and alert dialogs are outside this path.

**Outcome and replay.** Verify closure, an empty return value, unchanged address, absence of another dialog and visible focus on the original opener. Record the closing transition for handoff. Repeat the complete path in a fresh guest with no model, including in the ZIP. No stored node, selector or prior result substitutes for the checks.

**Controlled evidence.** A five-action journey with two scoped links, a radio choice, opening and dismissal completed under one visit decision. A same-name button outside the dialog stayed untouched. The exported ZIP completed in six commands including the initial document, with three requests and zero model calls. Nine changed versions stopped on replay, including a warning immediately adjacent to the button. Keyboard and Guidepup Virtual checks covered the limits, an unverified close, editing and the saved plan. The [unchanged task](../unfamiliar-site-sessions.md#dialog-action-retest) has a separate result.

Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='dialog action|dialog dismissal|dialog launcher|launcher interpretation' web/interactive.test.mjs web/browser.test.mjs web/provider.test.mjs` with cached dependencies.

## Reviewing an unavailable interaction

In the [author-selected follow-up](independent-authoring.md#follow-up-after-the-directed-exercises), a multi-action sentence produced a compound control name. [#121](https://github.com/coryj627/a11yquest/issues/121) covers the local review of explicit focus, hover and checkbox instructions.

The [interpreter](../../../web/intent.mjs) uses the existing sentence boundaries and excludes prohibitions before separating requests. A sentence can contain several actions. When a phrase requires one of these unavailable methods, keep it with its requested scope and show the actions in order. Extra separators apply only to a blocked review. The host refuses even a direct attempt to allow that visit. The editor shows the original request, names each recognized limitation and returns focus to the affected line. A repeated heading still needs the existing result check.

The [AI response checks](../../../web/interpret.mjs) examine both individual quotes and the full source. A matching label cannot turn a focus request into navigation, even if a suggestion splits the method and target into separate links. An explicit question can still reach the author. No model request is needed to see the local limitation.

Test with unrelated examples in the [host](../../../web/exploration.test.mjs), [keyboard and virtual reader](../../../web/browser.test.mjs) and [interpretation](../../../web/interpret.test.mjs) suites. Check that ordered wording, negative instructions and scope survive, permission cannot override the interruption, and no lookup occurs. A displayed phrase alone proves neither general language understanding nor the existence of a matching control. [#123](https://github.com/coryj627/a11yquest/issues/123) tracks browser support separately.

## Verification

Run the [full suite](../web-authoring.md#verification-and-limits) or these focused checks with the pinned dependencies.

```sh
node --test web/browser.test.mjs web/discovery.test.mjs web/exploration.test.mjs web/provider.test.mjs
```

- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) cover the guest decision, identical link names, an unanswered question, correction, an explicit repeated result, review and interruption at 320 × 200 CSS pixels with forced colors. Delaying the next decision until after cancellation cannot advance an edited draft. The browser checks reject unexpected external requests or calls to approve, run, download or share during the local workflow.
- [Exploration checks](../../../web/exploration.test.mjs) exercise the link case and verify the order, values and results for search and dialog cancellation through an isolated test host. They reject a changed heading, a different address with the same parent heading after Cancel, and supersession of an active visit. Confirming the closure on the original page retains the verified route without another command.
- [Provider checks](../../../web/provider.test.mjs) use a test API. Refusal sends no text. A simulated authentication error and a suggestion for the other link both preserve the author's selection. The [original one-page tests](../../../web/discovery.test.mjs) and prepared authoring paths remain in the suite.
- A separate keyboard check in Chrome for Testing exercised ten views at 100%, 200%, 400% and 500% page zoom. These covered the draft, visit review, refusal, question, error, selection, action, repeated result, final review and interruption. At widths down to 256 CSS pixels there was no horizontal page scrolling. axe-core 4.14.1 reported no violations under the selected A, AA and best-practice rules in those 40 views.

These checks used controlled documents and synthetic data. They establish no native screen reader outcome or independent author result. [Technical trials](https://github.com/coryj627/a11yquest/issues/55) and [author sessions](https://github.com/coryj627/a11yquest/issues/56) remain separate.

## Revising a choice and a dialog button

[Milestone 6 delivery order](../unfamiliar-site-authoring.md#delivery-order) · [#328](https://github.com/coryj627/a11yquest/issues/328) · [Author instructions](../web-authoring.md#revise-a-journey-on-a-new-site)

An author wanted to replace a choice under a heading and the last dialog button in one revision. The first attempt on a reconstructed, disconnected journey stopped in the editor before any lookup. The existing editor could not express the two changes together. The original saved exercise had already been disposed of.

### Scope and acceptance

- Offer the current choices and final button when applicable. Interpret a named choice replacement locally, optionally followed by a named final button replacement. Both old names must match their saved actions. A missing clause after “and instead of”, an ambiguous target or an extra instruction must never turn into a partial edit.
- The browser cannot decide which two saved actions an edit refers to. Bind them to their original step paths and reuse the existing choice and dialog parsers. Reparse the complete instructions, preserving the other steps, action kinds, order, stop and prohibitions. Refuse to change a literal stop naming the old option.
- Show the complete proposed route before the author allows one fresh guest exploration. Recheck the destinations, heading, depth, role, selection and modal identity. Require a unique safe native close control in that dialog, closure and focus return. An interruption cannot be saved as a verified revision.
- Review both differences before saving. Keep the original separately usable. Each version's ZIP must repeat its own route and stop if the requested option or button disappears. No added network permissions, model requests or changes to the replay engine.

### Offline verification

Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='paired edit' web/interactive.test.mjs web/browser.test.mjs` with the prepared offline package cache. Include wrong old names, disallowed actions, changed headings and roles, duplicate and missing controls, changed dialogs, unsafe commands, declined visits, expired decisions and changed ZIP targets. Check error recovery, both reviews and the selected filename with the keyboard and Guidepup Virtual.

In the first simulation after the fix, the original pages lacked the replacements. The guest stopped before selection after two confirmed destinations. A separate [disconnected exercise](queue-journey.md) provided both choices and both buttons simultaneously. The unchanged original and the private revision each completed five actions. Each extracted ZIP repeated its five actions in a fresh guest. Each pass saw three documents, 47 responses and six verified dynamic dependencies. The four browser visits took 1.12–1.39 seconds each in that trial. A repeat after review confirmed all five actions in each of four fresh guests, taking 1.23–1.87 seconds per visit. In separate missing-target tests, both ZIPs stopped after two confirmations without their own choice and after four without their own button. The other version's controls remained available. These simulated results leave public site behavior and independent human completion of the revision unmeasured.

## Two replacement lines

[Milestone 6 delivery order](../unfamiliar-site-authoring.md#delivery-order) · [#330](https://github.com/coryj627/a11yquest/issues/330) · [Revision instructions](../web-authoring.md#revise-a-journey-on-a-new-site)

**First author attempt.** In the offline follow-up to [#328](#revising-a-choice-and-a-dialog-button), the author wrote a new choice followed by the old one and used a second line for the last button. The review stopped locally and gave unrelated instructions for a link, section or search. A separate reproduction reached the one-line check before any new lookup. The earlier automated success covered different wording.

**Acceptance.** Read a replacement in the same terms used in the saved plan. Identify the new choice and optional control type, match the current choice, then bind the second line to the saved final dialog action. “Stop by” identifies the last action. The existing dialog closure and focus checks still determine completion. Reuse the same label, choice, dialog and complete route checks as the original revision. Reject a different role, missing or conflicting names, an unsafe button, an unrelated second instruction or a third instruction before visiting. No additional exploration, AI or replay permissions.

**Review and storage.** Preserve both lines in each review and when returning to edit. An error link selects the affected line. The saved request must reconstruct the same revision after restart. Store each change as its own private review line because the interview format accepts one line per entry. The ZIP includes only the approved route and its checks, without the original change request.

**Verification.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='paired edit|two-line edit' web/interactive.test.mjs web/browser.test.mjs`. Cover both word orders, quoted names, keyboard correction, Guidepup Virtual review, refusal, restart, export and target changes on independent replay. In development, retaining both lines in a single review entry initially prevented saving. Separate entries passed the restart and ZIP checks.

**Separate technical retest.** Using the two original lines on simulated pages, the old and new versions each completed five actions. Both extracted ZIPs repeated their five checks in fresh disconnected guests. Each visit saw three documents, 47 responses and six verified dynamic scripts. The first successful series measured 1.14–1.58 seconds per visit. The author subsequently [reported a successful VoiceOver retry](../unfamiliar-site-sessions.md#offline-voiceover-revision-and-zip) on simulated pages. Live behavior remains unverified.

## Sidebar focus and hover

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [#333](https://github.com/coryj627/a11yquest/issues/333) · [Author guide](../web-authoring.md#explore-a-new-site)

**First finding.** An automated review pilot for [#56](https://github.com/coryj627/a11yquest/issues/56) expected the restricted browser's refusal in interactive mode. That expectation was incorrect. Inspecting the proposed focus action also exposed a different problem. The interpreter treated the sidebar location as part of the control name. In two separate simulated visits the guest reported success on a main-content button whose name included the location. The sidebar held the requested shorter label. Both focus and hover went to the wrong control. No author took part in the pilot.

**Scope.** In an interactive guest, interpret “Focus on Poetry in the sidebar” and “Hover over Poetry in the sidebar” as requests for one link or button named “Poetry” in a complementary landmark. A location inside a fully quoted control name stays literal. Keep the requested operation, later steps and prohibitions. Refuse unsupported sidebar methods and conflicting locations before lookup. This adds no permission to click, follow a link or contact another origin.

**Evidence.** Playwright's role locators identify the control along the approved ancestor path. A second matching control in another sidebar can escape that path. Reuse the [navigation candidate check](../../../skills/a11yquest-playwright/scripts/interactive-actions.mjs) to count matching controls across complementary landmarks, excluding banner and footer content. Require a single eligible target. Verify the method and effect independently in exploration and replay. The [generator](../../../skills/a11yquest-playwright/scripts/generate.mjs) includes this additional check only for plans with sidebar evidence. Earlier ambiguous wording that no longer matches a saved observation needs a fresh review. Existing ZIPs keep their original code.

**Verification.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='sidebar ' web/interactive.test.mjs web/browser.test.mjs` with the prepared offline package cache. Check keyboard and Guidepup Virtual review, provisional and saved scope, a main-content decoy, a second sidebar, a different control with the same name, missing and renamed landmarks, and changed method or scope in the plan. Confirm each clean ZIP makes one document request and never activates the control. A changed replay must stop before confirming the action.

**Isolated result.** Both original probes selected the sidebar control after the fix. Both fresh ZIPs completed on the unchanged page. Each stopped on all four changed pages. Five existing runner samples covering ordinary focus, header and section navigation, a dialog and a quoted literal retained identical bytes. This is an automated result on simulated pages.

## Local review of a multistep request

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Author sessions](https://github.com/coryj627/a11yquest/issues/56) · [Guest decisions](https://github.com/coryj627/a11yquest/issues/118)

**Automated first result on [38a6f98](https://github.com/coryj627/a11yquest/commit/38a6f98e59bfda5d9ad3a9a24e7aee911f5679ce).** Local review stopped on the first clause of a four-action brief. The interpreter retained the other three actions. No lookup, guest launch or site request occurred. The brief stays private. This check measures the interpreter only.

**Reproduction with unrelated examples.** Use the [simulated transport](../../../references/playwright/document-transport.mjs) on an empty workspace. Start with “Follow Exhibits, activate Arctic, open the Polar Guide, then expand Habitat.” Supply three same-origin links with matching destination headings. End with a collapsed non-submit button that reveals a panel.

| Independent variation | Observed result |
|---|---|
| Replace “Follow Exhibits” with “Go to Exhibits” | Review asked for clarification before a lookup. |
| Keep “Follow” and replace the section with “Billing history” | The guest action policy stopped review before a lookup. |
| Keep the original synthetic instructions | One approved guest and an independently installed ZIP verified all three arrivals and the final expansion. |
| Replay in another fresh guest with the final section already expanded | Only the three arrivals were confirmed. |

**Proposed evaluation.** For [#335](https://github.com/coryj627/a11yquest/issues/335), distinguish a proposed link name from an address. Show the interpretation before the visit. Keep later actions and constraints intact. Test conflicting controls, changed scope and changed destinations during exploration and independent replay. Keep the [header and side navigation rules](#header-navigation) when the author gives a location.

For [#336](https://github.com/coryj627/a11yquest/issues/336), evaluate whether the guest can verify a request to expand a section independently of the sensitive term in its label. Keep the current refusal unless the exact control, allowed action, panel and outcome can all be verified safely in a fresh guest and ZIP. Include misleading labels, missing relationships, submit controls, unexpected requests and protected destinations. Keep [guest permissions](guest-permissions.md#interactive-guest-journeys) unchanged during the experiment.

## Named links on the current page

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [#335](https://github.com/coryj627/a11yquest/issues/335) · [First keyboard attempt](../unfamiliar-site-sessions.md#keyboard-review-of-an-unfamiliar-goal)

**Decision.** For the interactive guest, “Go to Exhibits” proposes following the link named “Exhibits” on the current page. The earlier parser required a location for every link introduced with “Go to” and otherwise tried to verify a starting address. The local review now states the interpretation before the existing visit decision. Repeating the exact start remains possible before the first action. Address syntax, protected actions, unclear methods, incomplete locations and conflicting instructions still stop locally. An explicit header or side navigation retains its original constraints. There is no new model or network permission.

**Independent evidence.** The browser must find exactly one matching control across the page. It must be a link with the full requested name. A Playwright locator limited to the saved ancestor path would miss another matching control elsewhere. Use the [shared candidate check](../../../skills/a11yquest-playwright/scripts/interactive-actions.mjs) again before dispatch in both browsers. Recheck role, name, ancestor path, link presentation, ordinary anchor behavior, approved same-origin address and identifying arrival heading. Stop on a changed observation. Retain the existing generated bytes for older plans.

**Verification.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='named page link' web/browser.test.mjs web/interactive.test.mjs`. Check review and refusal with the keyboard and Guidepup Virtual, later clauses and restrictions, a competing button, duplicates, changed path, destination and heading. On the isolated site the saved link replayed successfully. Five changed ZIP cases stopped before confirming the link. Five earlier runner samples retained identical bytes.

**Separate local retest.** The original private brief now resolves to four ordered actions. Local review then stops on the final request under [#336](https://github.com/coryj627/a11yquest/issues/336). This result comes from automated checks. The original author session remains blocked.

## Finding a named article

[Issue #349](https://github.com/coryj627/a11yquest/issues/349) follows the [second independent visit](../unfamiliar-site-sessions.md#second-independent-visit). The first preview attached the title to the previous instruction and read “open the article” as a separate action.

In an interactive guest brief or an explicitly selected [restricted article journey](restricted-article-authoring.md), keep a final “find Alpine Trails and open the article” together, including when it follows “Go to Guides,” on the same line. Preserve the source words and line for review and later edits. Propose one [named link on the current page](#named-links-on-the-current-page) for the title. A bare “find” grants no action. Do not generate a search, guess a location or drop a restriction. Other guest modes and AI interpretation retain their existing rules.

Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='named article|named page link' web/browser.test.mjs web/interactive.test.mjs`. Check both names in keyboard and Virtual review, decline before lookup and retain the draft. On simulated pages verify both links and arrivals, revise the title, check both reader handoffs and replay each ZIP independently. A competing control, a partial label or a changed arrival heading must stop verification.

## Final expansion with requests blocked

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [#336](https://github.com/coryj627/a11yquest/issues/336) · [Guest controls](guest-permissions.md#interactive-guest-journeys)

**Question.** Can a guest distinguish expanding a section about a protected subject from a transaction? The original [local review](#local-review-of-a-multistep-request) rejected the label alone. The experiment uses synthetic documents, fresh guests, no public access and no AI.

**Scope.** Evaluate only a final, explicit “Expand” instruction in interactive mode. The narrow subject list is billing followed by one of five nouns (address, details, history, information or summary). The subject alone cannot authorize a click. The normal visit decision explains the conditions. Keep protected addresses, generic activations, earlier steps, other protected terms, ambiguous methods, conflicting instructions and form actions blocked. Do not request data from the author.

**Before the click.** Require one matching control across the page, an enabled native non-submit button with matching visible and accessible names, a collapsed state and one hidden region labelled by that button. Verify the relationship in both directions. Keep both DOM nodes pinned. A role locator alone can silently resolve a replacement. Store only a digest of the two identifiers for independent verification. Seal the guest against further requests, including requests waiting for address resolution. The lock lasts until disposal.

**After the click.** Require that same button to be expanded and the same named panel to be visible with content. Reject navigation, submissions, missing relationships, replacements and competing controls. End there. Verify the outcome again against the final observation and reconstruct the approved action from receipts. Replay must independently verify the pair against the digest before pressing the button and repeat the outcome checks. The ZIP carries no visit permission.

**Verification.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='terminal disclosure' web/interactive.test.mjs web/browser.test.mjs`. Include changed associations, misleading text, empty content, form actions, unexpected network operations and changed controls in fresh guests. Inspect the review and saved plan with the keyboard and Guidepup Virtual. Retain earlier runner bytes.

**Initial results.** The unchanged private brief reached the local visit decision without a lookup. An unrelated four-action keyboard test reached plan save on four simulated documents. A separate two-action ZIP completed on the original fixture and stopped after the first action on five changes. The virtual reader test initially stopped at its 110-phrase test limit before the last outcome. A longer read confirmed the outcome. The [keyboard retry](../unfamiliar-site-sessions.md#keyboard-retry-through-visit-review) subsequently reached review after the initial block. Live behavior remains unverified.

**Review findings.** The first prototype could arm the click during a pending connection, accepted a transparent button and missed a second owner added after expansion. Controlled checks reproduced all three. The guard now refuses arming while a lookup, connection or response is outstanding. A shared check verifies the visible button, both original identifiers, unique ownership and the panel state at preparation, dispatch and confirmation. Separate tests with a held lookup and a held connection stopped before the click. Both misleading pages stopped as well.

A follow-up reproduced two more problems. A permitted starting redirect left the guest counting an outstanding response. A transparent descendant could hide the label or all the panel text. Count the redirect as finished only after the host disposes of the response. Check rendered text inside the control and the expanded panel. The redirect now completes in exploration and fresh ZIP replay. Both transparent text cases stop. A separate four-action ZIP completed on simulated documents and stopped after three verified steps when the last control started expanded.

## Changing the final section

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [#341](https://github.com/coryj627/a11yquest/issues/341) · [Keyboard review](../unfamiliar-site-sessions.md#keyboard-retry-through-visit-review)

**Automated pilot.** After the keyboard review, an unrelated technical check on disconnected pages tested a change to the final expansion. Four requests stopped locally. The existing section edit expected a separate result and the editor offered a link example. The original stayed saved. There was no author edit in this pilot.

**Decision.** For a [final expansion with requests blocked](#final-expansion-with-requests-blocked), let the author ask for another section by name. Check any supplied original name. Show the saved and proposed sections. Reparse the whole brief and compare the ordered actions, restrictions and stop. An ordinary replacement label must retain the stronger request and evidence checks. A protected subject must still qualify independently. A caller cannot supply the old binding or opt into this flow by sending a flag.

**Before dispatch.** Require fresh authorization. Preserve every earlier action, the page, control type and container path. Stop before pressing a renamed copy of the old pair. An edit to an earlier choice must instead keep the original pair. Do not compare a button name alone. Browser verification, receipt reconstruction, handoff and ZIP replay must agree on the approved action. Bind a new pair only after verification. Keep the earlier version separately usable.

**Offline verification.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='section edit' web/interactive.test.mjs web/browser.test.mjs`. Check refusal, a mismatch, focus and recovery using the keyboard and Guidepup Virtual. Reopen both versions, replay both ZIPs independently, and change the identifiers in each replay. Compare previously generated runner bytes separately. No public visits or AI transfers.

**Observed limits.** The first implementation caught reused identifiers only after pressing. A regression check now requires a stop before dispatch. The changed pairs stopped before the last action on fresh replay. These results concern simulated pages. They do not establish author recovery or support for a public site's markup.

**Review and regression checks.** Two further tests reproduced a lost leading article in a quoted label and late rejection of an earlier choice under a different heading level. Preserve the literal label and check the earlier heading evidence before selecting anything. An unrelated choice edit must still verify the unchanged section.

One test process stayed open while the generator and the files it embeds changed. Three ZIP checks stopped early. A separate comparison reproduced an old generator reading a newer guard without the corresponding function. Restart the local app after updating the checkout. Both consistent versions produced identical runner bytes for the existing protected example. Keep the interrupted run separate from checks on the complete build.

## Declining before exploration

[Issue #343](https://github.com/coryj627/a11yquest/issues/343) · [Milestone 6 plan](../unfamiliar-site-authoring.md) · [Keyboard observation](../unfamiliar-site-sessions.md#offline-keyboard-revision-and-zip)

**Decision.** The author could not find how to decline and then allow a visit. On the interactive review, say the visit has yet to start. Explain the two actions beside the buttons. **Decline visit** returns to editing. **Allow exploration** immediately starts one signed-out visit for the reviewed steps. Keep all [visit limits](guest-permissions.md#interactive-guest-journeys) visible and keep restricted visits and the single-page check separate.

**Acceptance.** Reuse the existing stop request. Announce a decline only when the host confirms cancellation with zero commands and zero requests. Preserve the text, address and optional name. Restore focus to the steps or revision field. Identify **Review new site** or **Review change** as the way back. A lost reply leaves the review available. A declined decision cannot authorize a later visit. Approval to explore gives no permission to save, run, export or share with AI.

**Verification.** Run `node --test --test-name-pattern='decline|paired edit|terminal disclosure' web/browser.test.mjs` and `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='one decision runs' web/interactive.test.mjs`. Check the virtual reader order, keyboard focus and reflow at 320 CSS pixels in forced colors. Lose a decline reply and repeat just that decision. Verify zero lookups until a fresh review is allowed, rejection of the old grant and one visit using the correction.

**Offline result.** The focused checks passed. A separate browser exercise declined the initial visit, corrected the draft, explored and saved it, then changed the last section and received only the revised ZIP. Both versions remained available. Two disconnected guests made four simulated document requests each. No AI or public site was involved. Track a returning author's keyboard check separately under [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118).
