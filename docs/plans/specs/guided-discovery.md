# Guided review for a new site

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #52](https://github.com/coryj627/a11yquest/issues/52) · [Author experience](unfamiliar-site-authoring.md#author-experience) · [Author instructions](../web-authoring.md#explore-a-new-site) · [Exploration decisions](observed-interactions.md)

## Scope

The [interactive guest policy](guest-permissions.md#interactive-guest-journeys) is now the default for new public journeys. It uses one decision for the whole reviewed journey and stops on ambiguity or changed scope. The individual decisions below apply to restricted mode and controlled exercises.

An author can describe a journey, review a starting visit, explore one interaction at a time and compare the resulting plan with the request. The [local app](../../../web/app.js) uses the existing editor and authenticated host. Four stages lead to review. The remaining stages cover run permission, results and [export of the selected revision](discovered-revisions.md). Prepared journeys keep their own five stages. The [one-page guest check](guest-permissions.md) remains independent. A typo, failed prepared action or unrecognized instruction never starts a visit.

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
