# Authoring journeys on unfamiliar websites

[Milestone 6](https://github.com/coryj627/a11yquest/milestone/6) · [Planning review #46](https://github.com/coryj627/a11yquest/issues/46) · [Delivery register](README.md) · [Implementation and evaluation specification](specs/unfamiliar-site-authoring.md) · [Charter](a11yquest-charter.md)

**Proposed work.** Take a public URL and a goal or numbered steps through the local web app to a reviewed, editable Playwright journey. A teammate should be able to run the selected revision from its ZIP on a fresh computer with the documented dependencies. No one should have to prepare that site's controls or steps first.

## What the author experiences

> From this catalog, search for blue mugs. Open the travel mug using its title, then stop on the details page. Never add it to the cart.

1. The author enters the address and request. The app explains what a guest visit would send and asks before opening the page. The author can decline and keep editing.
2. The app inspects the rendered page. If it needs an external model, it shows the recipient and the exact text proposed for sharing. The author can withhold it. The app explains any actions needed to explore further and asks before acting outside the current permission.
3. Two products have the requested title. The app asks which product the author means using distinguishing details from the listing. A cover and title that open the same page require no question when the author already specified the title. Only the title qualifies.
4. The review shows the search term, how the search starts, the selected title, the resulting product identity and the stop before the cart. The app derives observable checks. Missing evidence stays visible. The author can correct or save the plan. A test run requires a separate decision.
5. The author asks for the red mug instead. The app shows the affected query, product and checks for review. The original remains available. The recipient gets one reviewed revision and makes a fresh decision about running it.

This is an example for design and testing. It grants no permission to browse, transfer data or run a journey.

## What changes

The [current web app](web-authoring.md#scope) requires prepared actions. In the [cross-site trial](cross-site-evaluation.md), a human supplied screened observations. Those are useful controls. The new path must collect its own evidence and reconcile it with the author's request. A host may be installed once and an environment authorized. No per-site JSON, hand-picked controls, route templates, site-specific prompt examples or selector repairs count toward independent success.

- Keep local Node, native HTML, keyboard and screen reader access, one decision at a time and a visible progress list. The two existing examples and configured test accounts must continue to work without AI.
- Start with fresh guest visits to authorized public HTTPS sites. Use isolated test fixtures for development. Enforce the [existing privacy and execution controls](specs/privacy-and-execution.md). Private sites, new login workflows, purchases and other consequential actions stay outside this path.
- Reuse the [interview](journey-interview.md), [Playwright generator](playwright-generation.md), [reviewed definition](specs/journey-definition.md), [evidence model](specs/journey-evidence.md) and [ZIP handoff](web-authoring.md#share-one-revision). Keep the definition authoritative and replay independent of a model.
- Use the operator-configured provider API with **Sonnet 5.5 at medium effort**. The host handles credentials. AI may assist at every phase. Give it [the evidence for the current decision](specs/ai-context.md), including the author's words, constraints and any material gaps. Measure fidelity, effort, speed and cost together.
- Require accessible authoring and a verified handoff of evidence for later screen reader script generation. Keep existing reader paths working and show their actual coverage. Generalized Guidepup generation and validation for new routes come in phase B. Installation, onboarding and distribution follow in phase C.

## Delivery order

Each row is tracked separately. Keep pull requests independently reviewable. Prerequisites describe work that must be in place before a result can be accepted.

| Issue | What we need to demonstrate | Depends on |
|---|---|---|
| [#46](https://github.com/coryj627/a11yquest/issues/46) | Agree the scope, sequence and acceptance checks in this plan and its specification. | — |
| [#47](https://github.com/coryj627/a11yquest/issues/47) | Freeze seven task cards, test fixtures and separate evaluator checks. Reserve an unfamiliar site. | #46 |
| [#48](https://github.com/coryj627/a11yquest/issues/48) | Enforce a limited guest visit to a new origin and show that refusal prevents access. | #46 |
| [#49](https://github.com/coryj627/a11yquest/issues/49) | Observe an unfamiliar page, distinguish controls and detect relevant changes without a model. | #47, #48 |
| [#100](https://github.com/coryj627/a11yquest/issues/100) | [Test focused observation of a single public link](specs/observed-interactions.md#one-public-link). Preserve every plausible alternative, fresh review and independent destination checks. | #49, #55 findings |
| [#50](https://github.com/coryj627/a11yquest/issues/50) | Send approved text to the operator-configured provider API and validate a bounded, tool-free proposal. | #46 |
| [#51](https://github.com/coryj627/a11yquest/issues/51) | Resolve the next interaction from observed evidence, or ask one useful question and stop. | #49, #50 |
| [#52](https://github.com/coryj627/a11yquest/issues/52) | Use the web app to clarify, decline, correct and review a new route independently. | #51 |
| [#53](https://github.com/coryj627/a11yquest/issues/53) | Save, restart and replay an approved journey with no site entry or model. | #52 |
| [#54](https://github.com/coryj627/a11yquest/issues/54) | Make a plain-language edit, verify its ZIP in isolation and check the reader handoff. | #53 |
| [#55](https://github.com/coryj627/a11yquest/issues/55) | Report fidelity, edits and independent replays. Compare first attempts with the later AI-assisted series. | #54, then #67–70 for the follow-up |
| [#56](https://github.com/coryj627/a11yquest/issues/56) | Observe independent keyboard and screen reader authoring and receipt of the requested revision. | #54 |
| [#118](https://github.com/coryj627/a11yquest/issues/118) | [Reduce repeated confirmations](unfamiliar-site-sessions.md#what-changes-next) for routine guest actions and separate the saved version from an optional test run. | #56 findings |
| [#120](https://github.com/coryj627/a11yquest/issues/120) | [Accept a domain at local review](specs/guest-permissions.md#entering-a-domain) and show the exact HTTPS address before a guest visit. | #56 findings |
| [#121](https://github.com/coryj627/a11yquest/issues/121) | [Show unsupported interactions in order](specs/guided-discovery.md#reviewing-an-unavailable-interaction) and prevent substitution of a link for an explicit method. | #56 findings |
| [#123](https://github.com/coryj627/a11yquest/issues/123) | Use [one authorization per interactive guest journey](specs/guest-permissions.md#interactive-guest-journeys). Verify navigation, named sections and filter state again during replay. [Reassess the original separately](specs/independent-authoring.md#follow-up-after-the-directed-exercises). | #56 findings, #121 |
| [#126](https://github.com/coryj627/a11yquest/issues/126) | [Allow declared stylesheet versions](specs/guest-permissions.md#verified-stylesheet-versions) with one guest authorization and check the same files on replay. | #123 findings |
| [#128](https://github.com/coryj627/a11yquest/issues/128) | [Compare operator-reviewed stylesheets with the default stop](specs/guest-permissions.md#operator-reviewed-stylesheets) under one guest authorization. Keep unknown and sensitive parameters blocked. | #126 findings |
| [#131](https://github.com/coryj627/a11yquest/issues/131) | [Withhold unsupported stylesheets](specs/guest-permissions.md#withheld-stylesheets) before dispatch. Verify the controls and the same omissions on replay. | #128 findings |
| [#132](https://github.com/coryj627/a11yquest/issues/132) | [Verify the legacy JavaScript media type](specs/guest-permissions.md#javascript-media-types) with the original safeguards and independent replay. | #131 findings |
| [#134](https://github.com/coryj627/a11yquest/issues/134) | Verify [disposable guest storage](specs/guest-permissions.md#disposable-guest-storage) across navigation, cancellation, failure and independent ZIP replay. | #132 findings |
| [#136](https://github.com/coryj627/a11yquest/issues/136) | Verify [blocked background reads](specs/guest-permissions.md#blocked-background-reads), request limits, error handling and independent replay. | #134 findings |
| [#138](https://github.com/coryj627/a11yquest/issues/138) | Evaluate [XMLHttpRequest recovery](specs/guest-permissions.md#xmlhttprequest-recovery) and explain the stop when data cannot be verified. | #136 findings |
| [#141](https://github.com/coryj627/a11yquest/issues/141) | Derive [visible filter results](specs/guest-permissions.md#visible-filter-results) from the request and the page. Recheck membership on replay without asking for a product list. | #56 and #138 findings |
| [#143](https://github.com/coryj627/a11yquest/issues/143) | Evaluate [AI suggestions for result regions and attributes](specs/ai-context.md#filtering-without-explicit-relationships) on synthetic pages. Verify the evidence independently in the browser and ZIP. | #56 and #141 findings |
| [#145](https://github.com/coryj627/a11yquest/issues/145) | Offer [one filter suggestion](specs/ai-context.md#filter-suggestions-in-guest-authoring) during an eligible guest visit. Show the proposed meaning and browser evidence in the existing plan review. | #56 and #143 findings |
| [#124](https://github.com/coryj627/a11yquest/issues/124) | Keep an optional journey name visible during local review, revision and export selection. Keep it separate from instructions and shared data. | #56 findings |
| [#67](https://github.com/coryj627/a11yquest/issues/67) | Pin Sonnet 5.5 medium for new AI work and document the requirements for an exception. | #50 |
| [#68](https://github.com/coryj627/a11yquest/issues/68) | Ground suggestions in current observations, progress and constraints. | #67 |
| [#69](https://github.com/coryj627/a11yquest/issues/69) | Interpret an ordinary brief or edit before a limited parser can reject it. | #67 |
| [#70](https://github.com/coryj627/a11yquest/issues/70) | Bind proposed outcomes to verified changes on the page or in a dialog. | #69 |
| [#76](https://github.com/coryj627/a11yquest/issues/76) | Distinguish provider and edit validation failures using [fixed rejection reasons](specs/provider-requests.md#rejection-reasons) without keeping private response text. | #55 findings |
| [#77](https://github.com/coryj627/a11yquest/issues/77) | Preserve the requested change and unaffected steps through an [AI-assisted revision](specs/ai-context.md#reviewing-an-edit). | #55 findings, #76 |
| [#78](https://github.com/coryj627/a11yquest/issues/78) | Interpret [arrival and main heading checks](specs/observed-interactions.md#stop-on-arrival) and preserve restrictions through revision and independent replay. | #55 findings |
| [#88](https://github.com/coryj627/a11yquest/issues/88) | Verify a [structured stopping condition](specs/ai-context.md#structured-link-stops) against the observed link destination and heading. | #55 findings, #78 |
| [#91](https://github.com/coryj627/a11yquest/issues/91) | Require a [structured check or clarification](specs/ai-context.md#structured-link-stops) for a stated public link stop. Preserve the approved check on edits. | #55 findings, #88 |
| [#94](https://github.com/coryj627/a11yquest/issues/94) | [Check the original phrase](specs/ai-context.md#checking-the-original-phrase) for a single page arrival. Preserve stronger requirements, permissions and independent browser checks. | #55 findings, #91 |
| [#98](https://github.com/coryj627/a11yquest/issues/98) | [Explain an unstable read](specs/guest-observations.md#diagnosing-an-unstable-read) privately. Compare exact target lookup with the alternatives needed to review a public link. | #49, #55 findings |
| [#103](https://github.com/coryj627/a11yquest/issues/103) | [Identify the transition check](specs/observed-interactions.md#diagnosing-an-interrupted-transition) that failed after dispatch. Keep the cause private and the first interruption intact. | #55 findings, #98 |
| [#105](https://github.com/coryj627/a11yquest/issues/105) | [Verify an identifying heading on arrival](specs/observed-interactions.md#one-identifying-heading-on-arrival) without weakening explicit heading requests. Retain the observed level in approval and replay. | #55 findings, #103 |
| [#107](https://github.com/coryj627/a11yquest/issues/107) | [Keep a public link inside its reviewed scope](specs/discovered-replay.md#named-scope-of-a-public-link) when saving, reopening and replaying a journey. Stop before a click if that scope changes or becomes ambiguous. | #55 findings, #53 |
| [#110](https://github.com/coryj627/a11yquest/issues/110) | [Review a link choice against the approved action](specs/discovered-revisions.md#choosing-a-different-link). Keep explicit stopping rules and distinguish selections from link changes during local and assisted review. | #55 findings, #54 |
| [#113](https://github.com/coryj627/a11yquest/issues/113) | Verify both links in [one list](specs/discovered-revisions.md#another-item-in-the-same-list) before offering an explicit replacement. Show both items before click approval. Preserve each version’s exact scope during replay. | #55 findings, #107, #110 |

The [frozen cases](specs/guest-cases-v1.md) and [technical results](guest-trials.md) track discovery, edits and independent replay. The reserved public site stays out of development.

**The [technical trial for #55](guest-trials-edits.md#technical-decision-for-55) met its acceptance criteria.** The [live assisted direct link](guest-trials-edits.md#live-direct-link-pair-on-18-december-2026) and [independent public journey](guest-trials-public.md#h1-original-and-edit-both-completed) each completed four runs per version, including clean ZIP replays. The earlier seven-case trial verified search and both cancellations. The cart edit still lacks live confirmation. Keep the milestone open for [independent author sessions](https://github.com/coryj627/a11yquest/issues/56).

The [two local author sessions](unfamiliar-site-sessions.md) exposed repeated approvals and a gap between correcting a draft and receiving a saved revision. One participant tried both access methods. The directed tasks leave independent authoring unverified. Track the approval burden in [#118](https://github.com/coryj627/a11yquest/issues/118).

The author then chose a site and supplied a goal without a template. On build `7a6d235`, the operator reproduced a rejection of the typed domain before any visit. Adding only the HTTPS prefix revealed that the local parser grouped several actions together. The restricted browser stopped on the first request. A separate diagnostic confirmed focus in the intended navigation region but could not establish the next control. No journey was saved. Keep [#56](https://github.com/coryj627/a11yquest/issues/56) open. These checks establish neither independent completion nor a site defect.

For [#123](https://github.com/coryj627/a11yquest/issues/123), the default public browser completed an unrelated navigation and filter journey and a clean ZIP replay. The clarified [author-selected case](specs/guest-permissions.md#author-selected-case) stopped during page setup. The first control remains unverified. After [#126](https://github.com/coryj627/a11yquest/issues/126), synthetic versioned CSS passed independent ZIP replay. The separate public reassessment still stopped before the first control. [#128](https://github.com/coryj627/a11yquest/issues/128) verified an optional rule for exact display settings and independently reviewed CSS. The [#131 comparison](specs/guest-permissions.md#withheld-stylesheets) verified two independent ZIPs while blocking unsupported stylesheets. The separate public reassessment withheld the stylesheet and stopped on a response before the first control. [#132](https://github.com/coryj627/a11yquest/issues/132) verified the legacy script type and independent ZIP replay on an unrelated page. A separate public check passed the media type check and stopped on a script error. [#134](https://github.com/coryj627/a11yquest/issues/134) verified native storage within one visit, isolation on the next visit and a fresh ZIP replay. The separate public check stopped on a request with a query before the first control. [#136](https://github.com/coryj627/a11yquest/issues/136) verified locally denied background reads on unrelated pages and independent replay. Two separate public attempts stopped on queries before the first control. A starting-page diagnostic for the revised policy saw an XMLHttpRequest. [#138](https://github.com/coryj627/a11yquest/issues/138) found that identical callback and checkbox evidence could accompany different filter results. The guard still stops. A separate guest visit directly identified a blocked XMLHttpRequest before the first control. [#56](https://github.com/coryj627/a11yquest/issues/56) remains open. [#118](https://github.com/coryj627/a11yquest/issues/118) still covers the experience after saving and an independent check of the decision burden.

For [#141](https://github.com/coryj627/a11yquest/issues/141), a11yQuest distinguished a correct filter from a wrong list of the same size on synthetic pages with explicit item labels. It repeated the comparison on a new catalogue from the same ZIP. These observations cover the items the page showed. They cannot establish whether a blocked request would have supplied other items. The [#56](https://github.com/coryj627/a11yquest/issues/56) author-selected journey still stops before the first action.

For [#143](https://github.com/coryj627/a11yquest/issues/143), [one synthetic Sonnet 5.5 medium trial](specs/ai-context.md#filtering-without-explicit-relationships) identified the three intended region and field pairs and abstained twice as expected. All three completed independent ZIP replay on changed catalogues. A separate offline counterexample showed that a wrong suggestion and a broken filter can agree. That trial used an isolated fixture.

For [#145](https://github.com/coryj627/a11yquest/issues/145), the [guest authoring flow](web-authoring.md#explore-a-new-site) can now ask for a filter suggestion before checking the box. The existing review distinguishes the proposed meaning from what the browser observed. Controlled responses exercised both the misleading case and an independently replayed two-page journey. The author-selected case still stops on a background request. [#56](https://github.com/coryj627/a11yquest/issues/56) remains open.

### Earlier technical trials

The [17 December trial](guest-trials-sonnet.md) verified all seven assisted originals and one edit. The independent case stopped before a visit. The [separate revision trial](guest-trials-edits.md) verified five of seven pairs. Two local questions stopped the other edits. The later offline checks leave those first outcomes unchanged.

The [17 December public follow-up](guest-trials-public.md#result-on-17-december-2026) recognized the restriction on further interaction. The [18 December trial](guest-trials-public.md#result-on-18-december-2026) after [PR #85](https://github.com/coryj627/a11yquest/pull/85) reached the same stopping-point error during local review. Neither made a site request or saved an original. The edit required a saved original, so independent public completion remains unverified.

The [separate H1 interpretation](guest-trials-public.md#ai-interpretation-on-18-december-2026) matched the requested link and preserved the stop and prohibition. The app still asked where to end the journey. Only the original wording was tested with Sonnet 5.5 at medium effort. No site visit or replay was authorized in that trial.

The [repeat H1 interpretation](guest-trials-public.md#h1-interpretation-after-structured-stops) offered four structured link checks. Sonnet chose the generic stop again. The app asked the same question and withheld the visit preview. The trial covered interpretation only. Independent public completion remains unverified.

In the [H1 interpretation after #92](guest-trials-public.md#h1-interpretation-without-the-generic-stop), Sonnet selected `stopAtPage` and retained the restriction. The app recognized its own arrival instruction but could not verify that the author's phrase meant the same thing. It asked for clarification before any visit. Independent public completion remains open under [#55](https://github.com/coryj627/a11yquest/issues/55).

The [H1 repeat after #95](guest-trials-public.md#h1-interpretation-with-the-unchanged-request) used the same request and produced the same checked parts. The updated local check accepted the original stopping point without clarification. The visit preview was cancelled with zero site requests. Browser verification, saving, revision and replay remain open under [#55](https://github.com/coryj627/a11yquest/issues/55).

The [H1 browser trial](guest-trials-public.md#h1-public-browser-trial-after-the-accepted-interpretation) continued the accepted interpretation without another model call. The first index read contained the requested link, but the observer marked the page evidence unstable before a click could be offered. One request was made. No version was saved, so the edit and independent runs were ineligible. [#55](https://github.com/coryj627/a11yquest/issues/55) remains open.

The [H1 repeat after #101](guest-trials-public.md#h1-public-trial-with-focused-link-checks) verified the same link twice at review and twice before the click. The click was sent, but arrival remained unconfirmed. No version was saved. The edit and independent runs were ineligible. [#55](https://github.com/coryj627/a11yquest/issues/55) remains open.

The [H1 repeat after #106](guest-trials-public.md#h1-public-trial-with-a-verified-arrival) independently confirmed arrival. Saving stopped when the compiler rejected the link’s named containing role. [#107](https://github.com/coryj627/a11yquest/issues/107) tracks that failure. The edit and replays remain ineligible and [#55](https://github.com/coryj627/a11yquest/issues/55) stays open.

The [H1 repeat after #109](guest-trials-public.md#h1-public-trial-with-four-original-runs) saved the original and completed four independent runs, including the clean ZIP. Local review declined the edit before a visit. [#110](https://github.com/coryj627/a11yquest/issues/110) tracks that refusal. [#55](https://github.com/coryj627/a11yquest/issues/55) still needs the full pair.

The [H1 repeat after #112](guest-trials-public.md#h1-edit-at-the-index) verified the original across four runs. The edited journey found one matching link on the index. Its named list item differed, so the editor stopped before offering a click. [#113](https://github.com/coryj627/a11yquest/issues/113) tracks the scope decision. [#55](https://github.com/coryj627/a11yquest/issues/55) remains open.

## When to close the milestone

- Complete direct navigation (L1-link), search (L2-search) and at least one cancellation journey (L4a-modal or L4b-cancel) from unconfigured URLs. Report [all seven cases](specs/unfamiliar-site-authoring.md#case-set) separately, including unsupported cases. Repeat at least one required case on a genuinely unfamiliar public site. A prepared example or local fixture cannot substitute for the independent site.
- For every required case and its ordinary edit, verify the requested route and endpoint from the first saved artifact, then three independent replays from the same starting conditions. Check a clean ZIP handoff. Keep failed attempts, later revisions and interventions distinct.
- Demonstrate that refusal, expiry, stale evidence, ambiguous or unsafe actions and missing provider access stop at the correct boundary. Any unauthorized visit, disclosure, action or silent change of intent blocks closure.
- Verify independent authoring with a keyboard and with a screen reader. Confirm the [reader handoff](specs/unfamiliar-site-authoring.md#revision-and-export) matches the approved revision and each step. Publish screened technical and author findings with limitations, costs and unresolved cases. Missing required evidence keeps the milestone open unless the scope is explicitly revised in the plan and GitHub.

The [verification procedure](specs/unfamiliar-site-authoring.md#technical-trial) separates journey fidelity, ease of authoring, execution reliability and reader status. A correct policy stop still leaves the requested journey incomplete.
