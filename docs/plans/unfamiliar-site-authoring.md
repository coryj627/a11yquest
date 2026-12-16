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
- Start with an operator-configured provider API behind a replaceable interface. The local server handles authentication. Authors never need API credentials or a signed-in assistant. Retain Sonnet 4.6 at medium effort as the comparison baseline and Sonnet 5.5 at medium effort as the ceiling. A change of default needs separate evidence.
- Require accessible authoring and a verified handoff of evidence for later screen reader script generation. Keep existing reader paths working and show their actual coverage. Generalized Guidepup generation and validation for new routes come in phase B. Installation, onboarding and distribution follow in phase C.

## Delivery order

Each row is tracked separately. Keep pull requests independently reviewable. Prerequisites describe work that must be in place before a result can be accepted.

| Issue | What we need to demonstrate | Depends on |
|---|---|---|
| [#46](https://github.com/coryj627/a11yquest/issues/46) | Agree the scope, sequence and acceptance checks in this plan and its specification. | — |
| [#47](https://github.com/coryj627/a11yquest/issues/47) | Freeze seven task cards, test fixtures and separate evaluator checks. Reserve an unfamiliar site. | #46 |
| [#48](https://github.com/coryj627/a11yquest/issues/48) | Enforce a limited guest visit to a new origin and show that refusal prevents access. | #46 |
| [#49](https://github.com/coryj627/a11yquest/issues/49) | Observe an unfamiliar page, distinguish controls and detect relevant changes without a model. | #47, #48 |
| [#50](https://github.com/coryj627/a11yquest/issues/50) | Send approved text to the operator-configured provider API and validate a bounded, tool-free proposal. | #46 |
| [#51](https://github.com/coryj627/a11yquest/issues/51) | Resolve the next interaction from observed evidence, or ask one useful question and stop. | #49, #50 |
| [#52](https://github.com/coryj627/a11yquest/issues/52) | Use the web app to clarify, decline, correct and review a new route independently. | #51 |
| [#53](https://github.com/coryj627/a11yquest/issues/53) | Save, restart and replay an approved journey with no site entry or model. | #52 |
| [#54](https://github.com/coryj627/a11yquest/issues/54) | Make a plain-language edit, verify its ZIP in isolation and check the reader handoff. | #53 |
| [#55](https://github.com/coryj627/a11yquest/issues/55) | Report fidelity, edits, independent replays and the matched model comparison. | #54 |
| [#56](https://github.com/coryj627/a11yquest/issues/56) | Observe independent keyboard and screen reader authoring and receipt of the requested revision. | #54 |

**Start with #47.** Fix the examples and criteria before tuning discovery. Carry the simplest link journey through the whole workflow first. Then exercise search and cancellation in a modal or form. The final public site stays out of development.

## When to close the milestone

- Complete direct navigation (L1-link), search (L2-search) and at least one cancellation journey (L4a-modal or L4b-cancel) from unconfigured URLs. Report [all seven cases](specs/unfamiliar-site-authoring.md#case-set) separately, including unsupported cases. Repeat at least one required case on a genuinely unfamiliar public site. A prepared example or local fixture cannot substitute for the independent site.
- For every required case and its ordinary edit, verify the requested route and endpoint from the first saved artifact, then three independent replays from the same starting conditions. Check a clean ZIP handoff. Keep failed attempts, later revisions and interventions distinct.
- Demonstrate that refusal, expiry, stale evidence, ambiguous or unsafe actions and missing provider access stop at the correct boundary. Any unauthorized visit, disclosure, action or silent change of intent blocks closure.
- Verify independent authoring with a keyboard and with a screen reader. Confirm the [reader handoff](specs/unfamiliar-site-authoring.md#revision-and-export) matches the approved revision and each step. Publish screened technical and author findings with limitations, costs and unresolved cases. Missing required evidence keeps the milestone open unless the scope is explicitly revised in the plan and GitHub.

The [verification procedure](specs/unfamiliar-site-authoring.md#technical-trial) separates journey fidelity, ease of authoring, execution reliability and reader status. A correct policy stop still leaves the requested journey incomplete.
