# Public evidence for the first header action

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #253](https://github.com/coryj627/a11yquest/issues/253) · [Session record](../unfamiliar-site-sessions.md#initial-header-evidence) · [Earlier mixed menus](public-navigation.md)

## Decision

The guest could identify a candidate for the first action. It could not verify how the link would behave. **Keep the first action unconfirmed.** The live guest stopped during setup with a pending script connection. A separate comparison showed that a parent element can redirect a click even when the anchor has no direct click listener.

Keep the existing execution limits and checks. No wider script permissions, extra time, automatic scriptless fallback, site rules or author changes were introduced. The observer runs only in a disposable evaluation copy. Production authoring and exported scripts are unchanged.

## First visit

The operator used [build `4600aa6`](https://github.com/coryj627/a11yquest/tree/4600aa6f9cd3b27be72f2aad61dacef9cb34e797) with a fresh guest and the private brief from [#118](https://github.com/coryj627/a11yquest/issues/118). Preview preserved all five lines verbatim, in order, including the header and side navigation scopes. The test limited dispatch to the first header action. It never offered a shorter journey for approval.

| Question | Observed evidence | Limit |
| --- | --- | --- |
| Did Chromium receive the starting document? | Yes. The HTML contained eight header navigation anchors and twelve root-relative links across the page. One header anchor matched the requested text. | Text alone cannot establish an accessible name or live target. |
| Was the requested control visible? | Playwright found one visible link with the exact requested accessible name in navigation under a banner. | A sample while loading cannot establish that the element will remain actionable. |
| Could the previous component reader cover the document? | All seven push records carried text. They exceeded the earlier size bounds. The matched address appeared in that text and fell outside the reader’s single-segment pattern. | A literal occurrence gives no component identity or execution permission. The earlier method also requires exactly three visible links matching the original ordered list. |
| Did Chromium identify a click handler? | The unique matching header address had zero direct click listeners at the sample. The router observation was incomplete. | Delegation or later registration remains possible. No classification, prediction, prefetch count or claim that the page lacks routing follows. |
| Why did the visit stop? | At the first setup check, one script was pending at the connection stage. The guest recorded one command, 39 requests, one blocked request and 774 ms of browser work. Dynamic evaluation remained blocked. | The stage precedes dispatch of that pending request. It does not establish a changed file, a server failure or the identity of the script from the [previous visit](../unfamiliar-site-sessions.md#original-journey-retest). |

The guest stopped before a click, with zero of five actions verified. There was no public retry, further navigation, save, ZIP, external model call or human retest. Later controls on the public site remain unmeasured. The size and structure limits above are separate findings from the [script timing stop](guest-permissions.md#script-verification-timing).

## Measurement and acceptance

The [observer](../../../references/evaluation/header-evidence.mjs) uses the existing guest’s Chromium session and starts one sample at DOM content readiness. It never pauses a request or holds the guest open. Page closure can interrupt that sample. Missing evidence stays unknown. The operator retained only screened counts, flags and stop categories.

After closure a separate offline, script-disabled browser parses the original HTML in an inert template. It never visits the site. The comparison checks the public payload against the previous bounds and compares available runtime observations with the original ordered addresses. It does not read a private build, resolve new dependencies or let observations authorize requests.

A behavioral result still requires verified setup, a unique permitted target at dispatch, the requested interaction, the actual destination and heading, and fresh authorization and checks on replay. A pending request, mismatched script, changed destination or incorrect heading must stop confirmation. A partial journey cannot supply a replayable approval.

## Isolated controls

The [synthetic tests](../../../references/evaluation/header-evidence.test.mjs) use invented content and a simulated transport. The larger page has eight header links, four other links, a nested target path and seven text records above the earlier aggregate limit. It deliberately has a usable synthetic router state. Its completeness is independent of the live sample.

- In eight fresh pairs, both widths showed the same measured link evidence, including one visible target and zero direct click listeners. At 1280 pixels the approved address and heading were verified. At 800 pixels a listener on the navigation landmark tried to redirect the click. The guest refused it before reading either destination. No layout established keyboard accessibility.
- In each of eight separate connection controls the simulated host held the script handshake. The guest stopped at confirmation before dispatching that request or clicking. An earlier control held the response after dispatch and reported a different stage. Mentioning a script in the payload also failed to authorize its insertion.
- An unmodified guest approved the synthetic single-action journey. Four fresh extractions checked the same ZIP digest and refused to run without their own grant. Unchanged replay verified the click and arrival. A redirected click, changed script bytes and changed heading each confirmed zero actions. The [existing header ZIP test](../../../web/script-media.test.mjs) separately rejected a pending dependency.
- A two-action control verified the first arrival, then enforced the evaluation limit before the second click. It offered no approval.

**Early control results.** A preliminary fixture loaded a dependency through a dynamic import. Its first uninstrumented exploration stopped before export without a captured reason. A separate run completed, and 24 additional explorations in one process and 12 in fresh processes completed. One later instrumented attempt stopped on script source verification. These observations do not identify the cause of the first interruption or the live stop. The final paired comparison declares both scripts in the HTML to isolate click behavior. The connection control tests pending verification separately. No wait or retry was added to the guest.

## Reproduce offline

Use Node 24, the installed Playwright and Chromium dependencies and a populated offline npm cache. The public brief, site and evidence are excluded. These commands run synthetic controls only.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/header-evidence.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='direct import and blocked evaluation|script verification|script insertion in an independent ZIP' web/script-media.test.mjs references/evaluation/script-insertion.test.mjs
```
