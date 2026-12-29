# Limited coverage with first-party scripts and stylesheets

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #357](https://github.com/coryj627/a11yquest/issues/357) · [Coverage record](limited-coverage.md) · [Trial](../../../references/evaluation/active-coverage.mjs) · [Checks](../../../references/evaluation/active-coverage.test.mjs)

## Decision

**A guest verified an article journey under limited coverage in isolation.** On each of three simulated pages, one deferred script and one stylesheet from the site helped determine which links the browser could use. The guest blocked one external script on the first page before looking up its host. Independent ZIP replay verified both requested clicks and arrivals and retained the warning.

Keep the [ordinary guest stop](guest-permissions.md#script-outside-the-allowed-site). This trial covers a narrow document structure. It cannot tell whether the missing script would change a destination or keyboard behavior. There was no public visit, fallback, model call or change to existing approvals. The [independent author sessions](../unfamiliar-site-sessions.md#second-independent-visit) remain open.

## Why recheck the interaction

One responsive fixture used identical HTML, JavaScript and CSS across four independent ZIPs. Only the viewport changed. The fixture deliberately included three ways to disrupt the requested route.

| Width in CSS pixels | Browser evidence | Confirmed steps | Replay |
| --- | --- | --- | --- |
| 1,024 | Both clicks opened the reviewed destinations and headings. | 2 of 2 | Limited |
| 800 | The final page received all three files. Its script changed the main heading. | 1 of 2 | Indeterminate |
| 640 | The browser recorded two trusted clicks. A handler cancelled the second and only one navigation occurred. | 1 of 2 | Indeterminate |
| 375 | The stylesheet hid the header navigation. The browser never clicked. | 0 of 2 | Indeterminate |

Each delivered file matched the approved fingerprint. A match alone cannot establish that a control is visible or that activating it achieves the requested result. The cancelled click used the existing navigation timeout. The guest never retried it.

## Acceptance criteria and results

- **Scope and isolation.** The ordinary guest and the earlier plain-document guest both stopped on the starting page. Only a disposable copy with simulated DNS and HTTPS accepted this trial. Empty storage was required on entry. The site wrote a session marker, required it on later pages and rejected inherited state. Keep the ordinary one-use permission, action checks, resource limits, sandbox and fresh ZIP grant.
- **Dependency evidence.** Use the existing offline Chromium parser before delivery. Require exactly one deferred script and one stylesheet per document, both at public same-origin paths. Permit one plain external script declaration before that deferred script on the first page only. Refuse its request. Require the [same three refusal reports](withheld-links.md#what-the-guest-had-to-establish) and no response. Extra requests cannot extend this inventory.
- **First-party evidence.** Bind each allowed file to its parser request, frame, document loader and [native response hold](native-responses.md). Retain the 250 ms hold limit. Check the delivered response, trusted element load and the browser’s parsed JavaScript hash. In a separate Chromium world, compare rendered links and headings to the original markup at document readiness. Reject synthetic events and later DOM mutations. Keep the ordinary control, trusted click, anchor navigation and destination checks. No single browser event proves all of these facts.
- **Fresh replay.** The first visit learns the files without a private build or calibration. Bind each page’s address and bytes and each asset’s address, accepted media type and bytes to the reviewed runner. The new guest checks them again before delivery. A changed file can reach the verifying host. It never reaches the browser. The test witness recorded both host requests and releases into Chromium. Reusing a path on later pages did not reuse its evidence.
- **Disclosure.** Keyboard automation and Guidepup Virtual checked the warning before approval, on the saved version and before download at 320 CSS pixels. The reader handoff rejected a copy that omitted the first-party checks. The shared record identifies the limitation and checks without exporting the blocked address, file contents or storage marker. The reviewed runner retains fingerprints. Keyboard access to the target and screen reader behavior remain unmeasured.
- **Failure cases.** All 27 negative explorations stopped without a save. They covered missing reports, extra resources, foreign styles, incorrect responses, script errors, blocked evaluation, synthetic events, changed controls and hidden navigation. Five inconsistent plan variants stopped before issuing a grant. All 20 changed or incomplete ZIP runs were indeterminate. Seventeen confirmed no steps and three retained only the first. Changed JavaScript and CSS stopped before delivery even at the same address on the final page.

## Development observations

The first attempt stopped before a click after three first-party requests. A diagnostic repeat identified the missing script load report. Capturing resource loads on the document instead of the window supplied the trusted event without a longer wait. The corrected visit and ZIP both verified nine first-party deliveries and the external refusal.

Two early negative tests had incorrect assumptions. A changed stylesheet URL on the starting page failed the reviewed document fingerprint before the asset rule. The initial last-page CSS comparison accidentally served the original bytes because the simulated request callback supplied no path argument. It returned limited and provided no evidence about changed CSS. Using the recorded request path and asserting the fixture change made both the script and stylesheet comparisons stop at the changed response.

The [concurrent follow-up](concurrent-coverage.md) uses the same disposable guest to check several files of each kind. The results on this page describe the original one-script and one-stylesheet case.

## Reproduce

Run from the repository root with the pinned packages cached. The [shared guest harness](../../../references/evaluation/withheld-guest.mjs) instruments only disposable copies. The ZIP tests extract a fresh package, install offline and require separate authorization.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=2 references/evaluation/withheld-links.test.mjs references/evaluation/script-refusal.test.mjs references/evaluation/link-modes.test.mjs references/evaluation/native-responses.test.mjs references/evaluation/active-coverage.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='withheld external script|denied starting page|blocked guest response|guest response diagnostics|active operations outside scope' web/browser.test.mjs web/interactive.test.mjs
for run in 1 2 3 4; do A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='limited coverage checks active' references/evaluation/active-coverage.test.mjs || exit 1; done
```

Four additional runs in separate processes verified the same two steps in each exploration and fresh ZIP. Recorded browser times were 588–665 ms for exploration and 317–387 ms for replay. These exclude installation, extraction and author time. Each guest requested three documents, three scripts and three stylesheets from the simulated starting host. No external lookup or connection occurred.

Multiple assets per page, dynamic imports, arbitrary HTML, background application traffic and live compatibility remain outside this evidence.
