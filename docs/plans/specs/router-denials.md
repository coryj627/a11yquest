# Refusing navigation requests with changing query values

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #243](https://github.com/coryj627/a11yquest/issues/243) · [Full application comparison](blocked-external.md) · [Browser trial](../../../references/evaluation/blocked-external.trial.mjs)

## Decision

The isolated ilovethunderstorms.com build completed the Blog journey when every router query value changed between exploration and replay. **The guest can recognize a request to refuse without knowing that value.** It still needs the expected routes, roles and timing. This evidence supports a narrow offline experiment. Keep the public guest, saved approvals and exported production runners unchanged.

The browser can observe how a request is shaped. Page code can supply matching headers, and a plausible query value could contain private data. Matching provides no authority to transmit the request or trust its purpose. The test refuses every router fetch before any host lookup or read. It also keeps both external script loads blocked, with the [same limitations on attributing script errors](guest-permissions.md#recovery-with-a-script-withheld).

## Scope and checks

Use the unchanged two-page build, viewport, synthetic origin, empty offline browser contexts, simulated DNS and HTTPS, script policy, deadlines and action limits from [#241](blocked-external.md). A disposable guest and its separately authorized ZIP run the same [classification code](../../../references/evaluation/router-denials.mjs). Only the experiment changes. It makes no live visit, deployment or model call.

1. An unsaved observation checks the original build and records digests for the expected homepage set, transition and complete set. The new comparison binds the source page, request role and exact target without its query. The transition also binds the router state. Order within a set can vary. Identical routes in different roles stay distinct. Repeating a route in the same role with a new value stops the visit.
2. Check a main-frame GET fetch without a navigation, redirect, request body, credentials or unknown header. Require the same origin, an exact link from that document, a matching source header and one literally spelled `_rsc` parameter with exactly 16 ASCII letters, digits, underscores or hyphens. Check the phase again after reading headers. Reject changed paths, protected actions, extra parameters and other request shapes.
3. Require the router and segment prefetch headers for five homepage and seven destination prefetches. Only the trusted header Blog click can precede the single transition request. It needs the reviewed state header, no prefetch markers and the exact Blog destination. Require the refusal before reading the next document. No router address is eligible for delivery.
4. Match each refusal to the failed Playwright request object. Use the existing one-second ceiling per document for refusal evidence within the journey deadline. The timer cannot complete a check. Keep all 17 first-party response checks, including document, script and stylesheet integrity. Require the scoped link, a trusted click, a new address of `/blog` and the single visible level-one heading “All blog posts” independently on each visit.
5. After successful exploration, approve, download, check the ZIP digest and inventory, extract into a fresh directory and install offline. Confirm that a run without permission fails before granting one visit in a fresh process. The test worker supplies the fixture and generates different values outside the approved script. The comparison checks for raw exploration values in the ZIP and raw test values in successful results.

## First attempts and controls

The first measurement applied the host's public-address rule to every refusal. It stopped after 11 of 13 fetches. Two linked article titles exceeded the length rule for a single path segment. The revised refusal check accepts only linked paths made of short lowercase words separated by slashes or hyphens, plus the root. It retains protected-path checks and exact set comparison. Every actual read still has to pass the ordinary host policy. The two articles were never read.

The next exploration completed. Its ZIP stopped at the first prefetch. The exported Playwright runner explicitly sets the locale and supplied an extra `Accept-Language` header. The experiment now permits that header only with the runner's exact `en-US` value. No browser setting changed.

A first four-worker comparison completed all 40 pairs. A subsequent control exposed a gap in that experimental implementation. With a sixth prefetch paused during header inspection, the ZIP completed after counting only the five known refusals. No extra request reached the host. The experiment now tracks outstanding header reads before yielding. They prevent confirmation and block the destination read. The same control then timed out before the click with all five expected refusals present. The results below come from a fresh series after this correction.

| Separate comparison | Result |
| --- | --- |
| Previous full-address rule | Original exploration and ZIP completed. Changing the query values stopped a fresh ZIP before the click after five homepage refusals. |
| New rule | Exploration and ZIP completed with independently varied values. A separate ZIP with the original requests also completed. |
| Repeat a prefetch with a different value, add a second parameter, change origin or request an unlisted path | Each stopped before the click. |
| Omit a prefetch or attempt the transition early | Missing evidence timed out. The early transition stopped immediately. |
| Omit the transition, change its route or change its state | Each stopped after the click with zero confirmed steps and no destination read. |
| Use the previous document's source header on Blog | Replay stopped without confirming arrival. |
| Cancel the click, navigate elsewhere or change the accessible heading | Each remained unconfirmed. The wrong heading failed even with all 17 first-party responses matched. |

The [classifier tests](../../../references/evaluation/router-denials.test.mjs) also check malformed inputs, credentials and conflicting headers. The full trial retains the earlier controls for missing fixtures and failure reports, changed assets, unrelated errors and additional scripts.

## Independent repeated runs

Four workers each made one unsaved observation using the app's original values, followed by ten exploration and ZIP pairs. The test changed values just before native browser fetch, leaving the two application documents and asset bytes intact. The values are synthetic. This tests variation directly without assuming that a fresh browser naturally produces new values.

For every varied visit the test separately matched all 13 synthetic inputs to Chromium fetch IDs and their blocked-by-client failures. It recorded only the matching positions for this audit. A failing or missing match could not count as a verified experiment. The table excludes calibration, controls and offline installation time.

| Stage | Journeys verified | Router fetches refused | First-party responses matched | Median browser time | Range |
| --- | ---: | ---: | ---: | ---: | ---: |
| Exploration | 40/40 | 520/520 | 680/680 | 624 ms | 557–759 ms |
| Independent ZIP | 40/40 | 520/520 | 680/680 | 441.5 ms | 399–615 ms |

These results still depend on a frozen owner build, a known list of paths and a measured sequence of refusals. They do not establish general support for other applications, unrecognized requests, keyboard activation or screen reader behavior.

## Reproduce

Use Node 24, the pinned Playwright and Chromium installation, cached packages and the trusted local production output described in [#241](blocked-external.md#reproduce). Set `A11YQUEST_BLOCKED_BUILD` to the absolute path of that unchanged `.next` directory. The browser tests skip without it. Run from the repository root.

```sh
export A11YQUEST_VERIFY_INSTALL=1
unset A11YQUEST_BLOCKED_SERIES A11YQUEST_ROUTER_DENIALS
node --test references/evaluation/blocked-external.trial.mjs
export A11YQUEST_ROUTER_DENIALS=1
node --test references/evaluation/router-denials.test.mjs references/evaluation/blocked-external.trial.mjs
```

For the repeated comparison, keep both exports and run the [four-worker command](blocked-external.md#reproduce). It runs the pairs separately from the controls. Count the individual explorations and ZIPs in the diagnostics.
