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

In interactive guest mode the author can repeat the approved start before the first action. “Go to Exhibits using the header navigation” requests a link with that name. A different address or unclear “Go to” request stops before lookup. Keep the original lines, later actions, prohibitions and stop. The optional [AI review](../../../web/interpret.mjs) can propose the label from a conversational request. The host checks the exact quote, method and location before offering the normal guest decision.

Playwright can check a single path with role locators. That alone misses a second matching link in another navigation landmark. [Exploration and replay](../../../skills/a11yquest-playwright/scripts/interactive-actions.mjs) also count full names in the rendered accessibility tree. Require one link inside navigation within a banner, outside main, complementary and footer landmarks. Keep the full ancestor path, presentation, same-site destination and requested arrival check. A missing landmark, ambiguous match or changed evidence stops the journey.

Run `node --test --test-name-pattern='guest review separates|a header link needs|unclear destination|interactive AI proposals' web/interactive.test.mjs web/browser.test.mjs web/provider.test.mjs`. Controlled pages exercise earlier and later actions, the keyboard and Guidepup Virtual review, a simulated provider and fresh ZIPs with changed evidence. The [participant check](https://github.com/coryj627/a11yquest/issues/118) stays separate.

## Literal navigation names

[Milestone 6](../unfamiliar-site-authoring.md#delivery-order) · [Issue #167](https://github.com/coryj627/a11yquest/issues/167) · [Original observation](../unfamiliar-site-sessions.md#author-selected-check)

A trailing control word can be part of a link name. “Open Calendar Dialog” alone needs clarification. The interactive guest browser cannot open a modal. “Activate Calendar Dialog under Widgets in the side navigation” offers one conditional action in the existing guest decision. Show the full link name, section and area. Keep the source lines and remaining requirements. An optional AI interpretation must quote the whole instruction and give the complete label. Reject a shortened name, changed method, lost location or unsupported dialog action.

For this reading require a named group or region inside navigation in a complementary landmark for the side, or a banner for the header. [Observe both names](../../../web/exploration.mjs) when the label ends in Dialog, Menu, Button or Link. Only a unique full-name link may be used. A shorter match or another matching control in the requested scope prevents the click. A coincident heading or a matching name in a different area cannot prove membership.

The [generator](../../../skills/a11yquest-playwright/scripts/generate.mjs) normally requires dialog context when a target mentions a dialog. Allow the literal suffix only for an exact link and the reconstructed interactive destination check with its verified scope. Retain the check for actual dialog controls. During exploration and independent replay, reject a link advertising a popup or disclosure. Recheck uniqueness, the full landmark path, method, presentation, same-site URL and identifying heading. No model output or guest approval supplies browser evidence.

Run `node --test --test-name-pattern='scoped literal|scoped navigation preserves|literal navigation label|optional interpretation keeps' web/interactive.test.mjs web/browser.test.mjs web/provider.test.mjs`. Set `A11YQUEST_VERIFY_INSTALL=1` with packages cached to install dependencies offline in each extracted ZIP. Controlled cases include a real dialog trigger, simultaneous alternatives, incorrect regions, changes on replay, malformed evidence and [keyboard and Guidepup Virtual review](../../../web/browser.test.mjs). Keep the original participant observation separate from technical retests.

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
