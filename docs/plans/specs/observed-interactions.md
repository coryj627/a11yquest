# Exploring one observed interaction at a time

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #51](https://github.com/coryj627/a11yquest/issues/51) · [Discovery requirements](unfamiliar-site-authoring.md#discovery-loop) · [Privacy controls](privacy-and-execution.md)

## Scope

The [interactive guest policy](guest-permissions.md#interactive-guest-journeys) is now the default for new public journeys. It uses one decision for the whole reviewed journey and stops on ambiguity or changed scope. The individual decisions below apply to restricted mode and controlled exercises.

The [local workspace](../../../web/workspace.mjs) can build an ordered candidate from a URL and a brief without a prepared entry. It needs fresh permission for each interaction. The one-page address check, prepared journeys and visit-disabled study retain their original limits. The [guided interface](guided-discovery.md) exposes these decisions. [Saving and replaying a reviewed candidate](discovered-replay.md) require separate approvals.

- **Public guest.** Only an approved starting document and individually approved, same-origin document links are available. The [public guest policy](guest-permissions.md#network-boundary) stays active across the visit. It checks the address again for each connection. No live scripts, forms, credentials or redirects. A GET can have an effect. Approve only an exact destination you recognize as safe and authorized.
- **Controlled local tests.** A test operator supplies an isolated browser and a disposable site to exercise menus, search, values and dialogs. Neither the URL field nor an API option can enable this mode. The [frozen cases](guest-cases-v1.md) and their answers are confined to verification.

## Decisions

The [exploration service](../../../web/exploration.mjs) uses the authenticated local server. Only one visit can own the workspace at a time. A decision belongs to the current session, brief, observation and limits. A new session cannot reuse a prior answer or permission.

| Operation | Input | Effect |
|---|---|---|
| `explorepreview` | Starting URL and brief | Screen and show the proposed visit, original lines, interpreted requirements, prohibitions, endpoint and limits locally. No network access. |
| `exploreallow` at the start | Current token only | Open the exact document as a fresh guest and observe it. No interaction. |
| `exploreanswer` | Current question token and one displayed choice | Check every alternative against the live page. Keep the answer and present the selected action for review. No click, input or navigation. |
| `explorefollow` | Current question token and the selected link’s opaque choice ID | Only when the host offered [one decision for a link](guided-discovery.md#one-decision-for-a-link). Verify the full choice set, then spend the permission on exactly the selected action through normal review. A change stops the visit. |
| `exploreallow` during review | Current token only | Consume the choice, check the displayed action again, perform it once and verify the result before considering another requirement. |
| `explorestop` | Current token or session ID | Refuse or cancel, close the browser and preserve any uncertainty. A request already sent cannot be recalled. |
| `explorestatus` | Session ID | Read the pending decision when idle or the last finished result. No browser work or new permission. |

The [interpreter](../../../web/intent.mjs) uses native English sentence segmentation and a limited set of complete clauses. It retains the author's wording and line order, including numbered instructions. For example, “Search for crabs using the Search button” needs both a value and a button activation. “Use Explore to open Walks” requires the link inside that navigation. “Open Walk options, change Pace to Gentle and choose Cancel” requires opening the dialog, changing the selection and closing it. Unsupported wording, a conflicting endpoint or an unavailable method leaves the request incomplete. Never treat the parser as general language understanding.

Match by role, accessible name, scope, presentation and available method. A text title and an image can share a name and address. Explicit wording narrows the choice. Otherwise ask one question with distinct alternatives. Repeated instructions require confirmation. Stop if there is no observable distinction. An optional [provider request](provider-requests.md) requires separate review and release of the current clause, screened alternatives, relevant observations and author restrictions. A suggestion cannot choose an answer, add a control, change a value or dispatch a command.

## One public link

For [#100](https://github.com/coryj627/a11yquest/issues/100), focus the native control checks only when the [parsed route](../../../web/intent.mjs) contains exactly one public link action. The starting address check, other actions, longer routes and local fixtures keep the full inventory. The host takes the name from the requested action. An author or provider cannot pass a selector, destination or observation filter.

The [observer](../../../web/observations.mjs) still indexes the full accessibility snapshot of the page or dialog on each read. The 128-item limit, frame and dialog checks, heading list and nested scopes stay in force. Only the subsequent Playwright role lookups narrow to links whose names can match. Playwright's exact-name lookup alone would lose case and whitespace variants and possible cover images. The observer and resolver share the name comparison. Only the resolver can accept a cover alias after observing image presentation.

- Keep all potential alternatives, including duplicates, disabled links, unsupported methods and different destinations. Resolve the requested presentation and restrictions from the observed controls. Never infer a destination from wording. A filtered count cannot describe the whole page, so the author sees no page-wide count for this view.
- Require two consistent reads for the initial decision. Repeat them before accepting an answer or dispatching a click. Compare the complete decision with the reviewed one and recheck the selected element. A changed alternative invalidates the decision. The focused observation cannot resolve another name or grant a visit.
- After the click, verify the actual destination, page scope and a single identifying main heading with fresh evidence. The same name filter only limits native link lookups on that page. It never filters headings or supplies a result. Approval, saving, reader handoff and [standalone replay](discovered-replay.md) keep their separate checks.

### Controlled comparison

The [observation tests](../../../web/observations.test.mjs) remove an unrelated button between the snapshot and the native check. A full inventory stops. The focused check still requires two reads and stops if the requested link disappears. A different destination, disabled state, container, new alternative, heading, dialog or URL also interrupts confirmation.

On a synthetic page with 43 links, both approaches offered the same three choices, the same two text titles and the same single cover. One local comparison took 113 ms for the full inventory and 14 ms for the focused read, each including confirmation. Timing varies by machine and page. The [journey tests](../../../web/discovered.test.mjs) use simulated DNS and HTTPS to exercise ambiguity, refusal, approval, a revision and a separately authorized ZIP replay. These results cannot explain the [earlier H1 stop](../guest-trials-public.md#h1-public-browser-trial-after-the-accepted-interpretation) or establish public completion under [#55](https://github.com/coryj627/a11yquest/issues/55).

## Stop on arrival

For [#78](https://github.com/coryj627/a11yquest/issues/78), an author can write “Open Winter catalog. Stop when the linked page opens. Do not interact with anything on that page.” The restriction alone can also end the journey after the link. Name the link before the restriction. To change just the destination, ask “Open Summer catalog instead.” Review the new destination before allowing the visit and link separately.

The [interpreter](../../../web/intent.mjs) distinguishes four requests. Each checks the final link and its exact destination. None adds a second action.

| Stopping instruction | Required evidence |
| --- | --- |
| Stop when the linked page opens. | Check the destination and identifying heading under the [arrival rule](#one-identifying-heading-on-arrival). |
| Stop when its main heading appears. | The heading identifies the destination. For example, a link called “Read Atlas” can lead to “Atlas”. |
| Stop when the heading matches the link name. | The heading matches the selected link’s full accessible name. “Atlas” alone cannot satisfy “Read Atlas”. |
| Stop when the main heading reads “Atlas archive”. | The selected link can have a different name. Its destination must show the complete quoted heading. |

A [model-proposed link stop](ai-context.md#structured-link-stops) goes through these same checks. Until the selected link opens its destination and the browser observes the heading, the result is unconfirmed.

Use straight or curly double quotes to specify a heading that differs from the link. An unquoted name must agree with the link. The host ignores case and extra spaces when comparing names during exploration. An absent, conflicting or incomplete name cannot stand in for the requested one. The [editor](../../../web/revision.mjs) updates a named heading with a replacement link only when the old heading repeats the full link name unambiguously. A distinct heading stays fixed when the link changes. The editor checks the revised brief again and preserves every prohibition. The author sees the new wording before visiting and the observed difference before saving. Replay checks the saved heading.

The browser can verify a navigation but cannot tell whether a prohibition names a control or limits actions after arrival. The host interprets the whole clause against the preceding link. It retains the author's words in private review and the prohibited action under “Never do these actions”. A suggestion must account for the restriction. An unclear scope such as “Never click anything”, a conditional exception, a button in place of the final link or a later action stops review. Choose **Edit brief** to return to the affected line. Keep every restriction you need.

The last action must follow the chosen link to its exact different address and verify the required visible heading. Explicit heading requests always require a unique level-one heading. Do not use a control at the destination. A missing, ambiguous or unrelated heading leaves the result unconfirmed. A separate line repeating a result still needs [confirmation](guided-discovery.md). The public guest policy stays in force.

Saving binds the final step and prohibitions in `journey.stop`. The revised journey, reader handoff, exported definition, replay plan and ZIP instructions keep the same boundary. The [generator](../../../skills/a11yquest-playwright/scripts/generate.mjs) checks that the stop identifies the last step and that a destination-only journey ends with a verified link. Replay needs its own permission and repeats the link and heading checks.

### One identifying heading on arrival

For [#105](https://github.com/coryj627/a11yquest/issues/105), a request such as “Follow Atlas. Stop when the linked page opens.” asks to identify a destination. An author can make a stronger request such as “Follow Atlas. Stop when its main heading appears.” The editor explains the applicable check before the click.

Use the following rule only for a public journey with one link action and an explicit stop on page arrival. A prohibition on further interaction alone does not enable it. Requests for a heading, a named result, a content type or additional actions keep their existing checks. The model cannot supply a level or waive a check.

1. Follow the selected link under fresh permission. Verify its exact, different same-origin destination and obtain two consistent reads of the page. If any level-one heading is present, require exactly one and check its identity under the existing rules. A matching subheading never overrides a conflict.
2. Only when no level-one heading is present, require exactly one accessible heading on the page. It must be visible, at level 2 through 6, and match the full observed link name exactly. The same heading at the same level on the starting page cannot establish a new result.
3. Reject dialogs, frames, multiple main regions and headings inside navigation, banners, complementary content or the page footer. If there is a main region, the heading must be inside it. Never choose a heading by position.
4. Show the observed name and level for review. Reconstruct the decision from the saved evidence. Keep the level with that revision’s check, reader handoff and generated Playwright. A changed target needs a fresh visit, review and approval. A lower heading does not become a level-one cue for a screen reader.
5. Replay verifies the reviewed address, exact name, level, uniqueness and content scope independently. A change requires new review. Existing level-one scripts retain their bytes and acceptance rules.

Playwright supplies heading roles, levels, visibility and landmark locators. The [shared check](../../../skills/a11yquest-playwright/scripts/discovered.mjs) combines them because matching one name alone could hide a competing heading or accept a navigation label. [Simulated site tests](../../../web/discovered.test.mjs) cover conflicting pages, level changes on revision and replay, refusal of modified saved evidence and the independent ZIP. [Provider tests](../../../web/provider.test.mjs) compare plain arrival with an explicit heading requirement on the same documents. These checks do not establish what happened during the [earlier public trial](../guest-trials-public.md#h1-public-trial-with-focused-link-checks).

## What counts as evidence

Repeat the [observation](guest-observations.md) before answering or acting. Compare the URL, scope, level-one headings and the full set of relevant alternatives, including method, container, value, disabled state and destination. A changed alternative invalidates the decision. Bind the [final checks and dispatch](../../../web/interaction.mjs) to one live element so a replacement cannot inherit the click. Recheck the preceding input value before leaving it.

| Requested interaction | Required transition |
|---|---|
| Follow a link | Activate the chosen link, reach its exact different URL and verify the [identifying heading](#one-identifying-heading-on-arrival). A direct visit cannot satisfy this. |
| Search | Verify the query in the field, activate the named button and observe a changed address and results heading naming the query. |
| Open a menu | Observe the expanded button and newly available named navigation with controls. |
| Open a dialog | Observe entry into the named dialog at the same URL. |
| Change a selection | Require a different, enabled option with the requested label and value. Verify its selection on the control. |
| Cancel a dialog | Activate Cancel in that dialog, confirm closure and recover the parent page at the original URL with the same identifying heading. |
| Reveal content | The same collapsed button expands its previously hidden, uniquely controlled panel. A new heading matches the requested words exactly or as a whole suffix. Visible content follows it inside the panel. |
| Change a simulated cart | Start with one empty-cart heading and quantity 1. Change the selection in the named item region. Verify the cart is still empty. Activate Add to cart there once and require the same quantity and one heading identifying that item and count. |
| Return home | Recheck all consecutive sample values in the named form before Cancel. Leave the form and reach the starting address with its unique original main heading. |
| Stop at review | Recheck the same form values before Next. The original form disappears and a new review heading contains the exact samples in order. A native submit button is ineligible even when named Next. |

The [shared outcome checks](../../../skills/a11yquest-playwright/scripts/outcomes.mjs) supplement Playwright's role, visibility and value checks. An expanded button alone cannot show which panel changed or whether any content appeared. For this controlled host, the panel needs a visible paragraph, list item, description or table cell after the heading. The cart and review checks recognize limited English heading formats. If several headings match a section request, show the screened names and ask the author to identify the intended one in the stopping line. Another visit needs fresh approval. Never use the first match as proof.

Only a test operator with separate authorization for a disposable loopback cart can enable `fixture.simulateCart` on the [isolated host](../../../references/playwright/local-guest.mjs). Reopening and running require that authorization too. No brief, provider response or HTTP option enables it. Keep checkout, submission and other consequential actions blocked. Public guests retain the document-only policy.

These checks are deliberately conservative. Alternate names, translated results, unrelated headings and complex widgets may stop discovery. A browser observation makes no claim about screen reader output, accessibility conformance or an underlying defect.

## Limits and private history

Bound a session to five minutes including decisions, 30 seconds of browser work, 64 commands including the starting navigation and at most two occurrences of the same interaction. Time spent awaiting an answer or a provider response stays outside browser work. Cancellation, a disconnected active request, expiry or a limit stops further dispatch. There is no automatic retry.

The private `exploration-<id>` directory contains exclusive records for the start, initial observation, answers, each action's before evidence, dispatch, return and after evidence, and the finish. A permission reference ties the action records together. A dispatch record marks an attempt. Only a verified transition enters the confirmed list. Treat a missing finish as unknown. The directory can contain the brief, values and exact addresses. Keep it local and outside ZIPs, logs and public reports.

A completed result contains the candidate and the last verified stopping point. The host can offer a one-use approval for that review. Only an explicit decision saves the plan. An interruption preserves confirmed actions, the first unresolved requirement, the untouched remainder and any uncertainty about a dispatched action. Starting again needs a new decision and a new record.

## Diagnosing an interrupted transition

For [#103](https://github.com/coryj627/a11yquest/issues/103), inspect the private `<step>-after.json` receipt alongside the dispatch and send receipts. A dispatch means the command was attempted. A send means the command returned. Neither establishes arrival. An interrupted action records the active check in `transition.stage`. Only an explicit timeout exception adds `transition.timedOut` with value `true`. The separate session limit and cancellation reasons still take precedence.

| Stage | Check in progress |
| --- | --- |
| `dispatch` | Carry out the approved action on the checked element. |
| `url` | Wait for the exact reviewed address. |
| `heading` | Wait for the required visible heading. |
| `effect` | Check an input value or wait for a panel, form or dialog change. |
| `guard` | Verify that the browser still meets the visit restrictions. |
| `observation` | Collect fresh evidence. When available, check the [read diagnostic](guest-observations.md#diagnosing-an-unstable-read). |
| `confirmation` | Compare the observed result with the requested transition. |
| `revision` | Check the effect against the approved parent and requested change. |

The diagnostic contains no browser error text, selectors, addresses or new page content. Successful receipts omit it. The author sees the existing interruption. Nothing in this field authorizes another action or reaches a provider, handoff or ZIP. The [earlier H1 interruption](../guest-trials-public.md#h1-public-trial-with-focused-link-checks) predates these fields. Timing alone cannot identify the stage.

The [local exploration tests](../../../web/exploration.test.mjs) distinguish a failed URL wait, a timed-out heading wait, multiple main headings, unavailable observation evidence and a contradictory heading. They verify that a successful navigation adds no diagnostic and a consumed grant cannot send another request.

## Verification

Use the [pinned dependencies](../workflow-controls.md#verification) and run from the repository root.

```sh
node --test web/exploration.test.mjs web/discovery.test.mjs web/provider.test.mjs references/playwright/generation.test.mjs
node --test web/interpret.test.mjs web/browser.test.mjs web/discovered.test.mjs
```

The [interpretation tests](../../../web/interpret.test.mjs) check the restriction in a suggested plan, the context for an edit and the revised brief. They cover unnamed and named headings, matching the link name, ambiguous references and extra actions. A [simulated provider](../../../web/provider.test.mjs) requests a full name and verifies that the shorter inferred subject cannot satisfy it. The [keyboard test](../../../web/browser.test.mjs) checks clarification, focus and review with Guidepup Virtual at 320 pixels. The [destination tests](../../../web/discovered.test.mjs) exercise approval, unavailable targets, heading changes, the edited ZIP and the command count on synthetic documents. Keep the independent case private and follow the [separate trial protocol](guest-trials.md) for any public check.

The [exploration tests](../../../web/exploration.test.mjs) compare the original L1-link, L2-search and L4a-modal candidates with the independent rubric after discovery. They exercise a duplicate title and cover, stale answers, control changes, direct navigation, a missing option, a reverted value, a wrong heading, a changed parent, cancellation, expiry and repetition. The [provider tests](../../../web/provider.test.mjs) use synthetic credentials and scripted interpretations for all seven originals and edits. Negative controls include an already visible result, replacement panel, wrong item or count, reset sample, renamed form, incomplete review, wrong home heading and a submit button named Next. A 320-pixel keyboard check clarifies an ambiguous heading and confirms focus and review on a fresh visit. The [generation checks](../../../references/playwright/generation.test.mjs) guard the reviewed script bytes. No live provider or independent site is needed. These are development checks. The [milestone trial](https://github.com/coryj627/a11yquest/issues/55) still needs separate results for all seven cases, edits, replay and the unfamiliar public site.
