# Can router responses identify the next required requests?

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #384](https://github.com/coryj627/a11yquest/issues/384) · [Earlier public comparison](public-broker-requirements.md) · [Trial](../../../references/evaluation/router-evidence.trial.mjs)

## Decision

**Yes for dependency discovery on this route.** On the local ilovethunderstorms.com build, public router data filled both gaps from #382. A tree identified the page segment for its link. Each page identified its additional scripts. The controller established each dependency before releasing the corresponding host read. It needed no private files, request counts, prior traffic or list of expected keys for its predictions.

**Retain independent host verification.** Two consistent references to an unapproved script also produced a plausible prediction. The broker stopped it before the HTTP read. The public data alone cannot establish permission, file integrity or completeness. The experiment leaves the default broker, the earlier strict stop and production permissions unchanged.

## Observations

| Decision point | Evidence available at that point | Required resources so far |
| --- | --- | ---: |
| Home startup | Document and original declarations | 14 |
| Before the Home tree reads | Five visible routes and the client’s public query format | 19 |
| Before the Home page reads | Each verified tree supplied one page segment | 24 |
| Before additional script reads | Module imports corroborated by rendered script records | 27 |
| Blog at 1280 × 800 | Two new article links, each followed by its tree and dynamic page | 31 |
| Blog at 1280 × 600 | One new article link followed by its tree and dynamic page | 29 |

Counts describe the measured sets. The broker can process responses concurrently. Each child depends on its own verified parent. A tree or page read here is router prefetch traffic. The only approved user interaction was activating the Blog link from Home.

Three series each exercised keyboard and click at both heights and a keyboard visit at 800 on a changed deployment. All **15 explorations and 15 fresh ZIP replays** matched. Across those 30 visits, the host observed 906 loopback GETs including 198 trees and 198 pages. Those pages included 48 dynamic article pages. The controller predicted all 90 additional script reads before dispatch. Each address also matched a live script element at the hold. The counts exclude probes and deliberate refusals.

## How the boundary works

1. **Start with public inputs.** The [controller](../../../references/evaluation/public-requirements.mjs) reads declarations in a separate offline, script-disabled browser context. It decodes the initial build identifier from the root data record. It uses the existing link observer, the supported public router query format and Node’s native digest to derive tree keys. The initial document has already passed verification when the controller starts.
2. **Extend the set before delivery.** The [response reader](../../../references/evaluation/router-evidence.mjs) checks each verified router body before Playwright fulfills it. It follows only a connected, single children chain from the root to the page. The build must match the document. Literal names and the dynamic value must match the visible path. The tree supplies the dynamic parameter name. The page must reproduce the same segment. For scripts beyond the startup set, require exact agreement between structured imports and script elements in the route’s render data. Neither a filename mention nor a pending browser request supplies a key.
3. **Use bounded parsing.** Playwright observes individual requests. It cannot enumerate missing application work from those events. Reuse the [record reader](../../../references/evaluation/router-records.mjs), native UTF-8 decoding and JSON parsing to handle this client’s framing and references without evaluating response code. Limit each router body to 1 MiB, 4,096 rows, 8,192 import references and 16,384 render traversal entries. Reject unsupported shapes, duplicate fields in parsed data rows, ambiguous mappings, broken references and cycles in the route chain.
4. **Check independently.** The [host](../../../references/evaluation/on-demand-broker.mjs) constructs its own allowed resources and prerequisite graph from the trusted deployment. At each stage it returns only the fingerprint of the sorted required keys. A page needs a verified tree receipt. An additional script needs a verified receipt for a page that requires it. The host keeps its own path, parameter, header, response and byte checks. A pending read cannot satisfy a prerequisite. The guest has no network route. The external script stays blocked. Only approved loopback reads are possible within the 64 resource, 2 MiB per response, 12 MiB aggregate and 30 second host limits.
5. **Require completion and interaction evidence.** The controller checks each request against its current set before dispatch. At both stage boundaries it requires all parents resolved, exact equality between predicted and read keys and the same fingerprint as the verifier. Browser delivery, completion, the external refusal and visible links are checked separately. Verify the scoped Blog link, keyboard focus sequence or click, trusted activation, history change, address, current link and single destination heading. A matching inventory alone cannot complete the journey.
6. **Replay from a clean ZIP.** Extract and install offline. Use a new grant, broker, application instance and isolated browser. Reacquire all bytes. Rebuild the predictions from scratch and compare the original receipts, visible link sets and observation fingerprint including dependency edges, rendering, focus and destination. Saved fingerprints enforce replay integrity. The predictor receives no earlier receipts or response bodies. The ZIP omits the deployment, host client and reusable authority.

## Controls and first interruptions

- **Identical startup, different dependency.** The [disposable variant](../../../references/evaluation/on-demand-lab.mjs) changes the address of one script in both references in a page response and serves identical script bytes at the new address. Startup inputs and initial predictions matched. The predicted sets then differed by exactly the replaced file. Both fresh ZIPs reproduced their own result. The original approval could not transfer between deployments or study modes.
- **Changed evidence.** A misdirected tree stopped exploration before its page read. A tree changed in transit during ZIP replay also stopped before that page read. Changing the host fingerprint stopped the visit before Blog activation. Substituting the same unknown address in both module and render data led to a host refusal with zero HTTP reads for that address.
- **Ordering and malformed input.** [Focused checks](../../../references/evaluation/router-evidence.test.mjs) covered early, repeated and missing reads, mismatched builds, broken paths, substituted imports, malformed streams and resource limits. A premature child cancelled the pending parent on the host.
- **First attempts.** The first integrated visit stopped at Home with 26 reads recorded against 27 predictions. The controller had started after the initial document and omitted its verified key. Seeding that key from the actual document receipt restored agreement. The first keyboard rerun and its fresh ZIP matched all 31 resources. The first regression run caught five failures in the earlier dependency reader because extraction moved its path check without importing it. Restoring the shared check brought all 80 earlier tests back to passing.

## Limits

This is one route on one controlled build. The observer assumes a specific prefetch behavior and the request guard still enforces the known route and segment format. The independent host uses the installed framework, deployment groups, files and response fingerprints. Both sides share low-level record decoding. The controller adds a separate check of render data. This trial cannot establish how to authorize an unfamiliar deployment without trusted information. It establishes neither general live compatibility nor screen reader behavior. No public visit or model call occurred. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) remain open.

## Reproduce

Use Node 24, Playwright 1.66.0, a warm offline npm cache and the [pinned local image and seccomp setup](isolated-browser.md#reproduce). Set `site` to the trusted owner checkout with dependencies and production output at `67d1873`. Set `profile` to the approved profile.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_COMPARISON_BUILD="$site/.next" \
  node --test references/evaluation/router-evidence.test.mjs references/evaluation/router-evidence.trial.mjs
```

Require all 12 checks with zero skips and exact agreement on both stages in every successful visit and replay. The three complete series took 17.64, 17.81 and 17.52 seconds including controls and offline ZIP installation. All 80 earlier comparison, browser, broker, deployment, dependency and router checks passed with zero skips.
