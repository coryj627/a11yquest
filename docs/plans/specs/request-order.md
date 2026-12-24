# When a script response arrives before its request report

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #233](https://github.com/coryj627/a11yquest/issues/233) · [Original interruption](guest-permissions.md#header-zip-replay-timing) · [Direct import rules](guest-permissions.md#direct-script-imports)

## Decision

Keep the immediate refusal in the shipped guest and runner. Existing approvals and exports keep their original fingerprints. In an isolated build, holding the existing response briefly allowed a delayed report to arrive in time for the original caller check. An extracted ZIP could do that independently. This covers a narrow ordering problem on a synthetic header page. It does not establish a safe general waiting interval or resolve every intermittent stop.

A browser can ask Playwright for a script before Chromium tells the separate observer which code requested it. Playwright 1.66.0 exposes no Chromium request ID on the public route request. A URL match alone cannot identify the caller. The experiment checks the reported ID against the existing observer’s record within one document. It still relies on a unique address in the same document to relate that record to Playwright. No shared identifier across the two streams was established. Repeated or overlapping requests remain a reason to withhold delivery.

In [#235](https://github.com/coryj627/a11yquest/issues/235), a [second experiment](native-responses.md) tested a native response pause and a one-use marker. It measured request identity separately from caller verification and the number of script elements.

## Experiment and acceptance criteria

The [comparison](../../../references/evaluation/request-order.trial.mjs) prepares two disposable copies before review. One retains the immediate decision. The other adds a [single notification wait](../../../references/evaluation/request-order.mjs) when the direct import check has no report for the requested child. Both count script responses received by the browser. The build step checks for one exact match at each insertion point and stops if a marker changes. Test hooks live only in the temporary builds and the worker configuration.

The synthetic transport supplies the same page, external parent, imported child and destination in both builds. Only the child reveals the requested header link, and it checks that cookies and both storage areas start empty.

1. Permit one wait per observer, only while the original document is open, its bytes match and there is one received, parsed parent requested by the document parser. No child delivery or prior import is allowed. If a child report already exists, check it immediately, even if incomplete.
2. Keep the existing response in the host. Listen for Chromium’s request notification for up to 10 ms, measured with the monotonic clock. This experimental value is below the 15 ms delay that previously encountered a pending check. The two measurements start at different points. Neither defines a delivery deadline. No new read, retry or extension of page confirmation is allowed.
3. Require a single matching script report accepted by the original observer for the same frame and loader. Stop on a competing request during the wait, invalidated document, cancellation, session close or expiry. Check the clock again when resuming and remove the listeners. A timer cannot authorize a script.
4. Recheck the open document and run the original proof of caller identity, source bytes, exact call position, literal import and destination address. Replay must also match the approved digests before delivery. Keep the original request limits, isolation and two independently verified evaluation refusals. Require the header action and destination heading separately.
5. Refuse reuse of the exploration ticket. For each replay, verify the downloaded archive and inventory, extract into a fresh folder, check that launching without permission fails, then allow one run. The ZIP must establish its own observations. The trial uses the existing [offline transport](../../../references/playwright/document-transport.mjs) and [replay checks](../../../references/playwright/zip.mjs). No public site, author data or model is involved.

## Controlled observations

The test delays the observer’s copy of a genuine notification until the source check starts. It leaves the request and response bytes alone. Other controls withhold the event or deliver the same report twice. These controls test a known ordering. They do not estimate its frequency.

| Condition | Result |
| --- | --- |
| Immediate decision with a delayed report | Exploration withheld the child after three reads. No approval was available. |
| Bounded decision with a delayed report | Exploration and a fresh ZIP each completed with four reads, two delivered scripts, one verified import, two evaluation refusals and one confirmed step. |
| Omitted or duplicate report | The ZIP stopped at source verification with only the parent delivered. Expiry and conflict were distinguishable. |
| Child response still outstanding | Confirmation stopped the ZIP for pending work before a link action. No wait for a notification started. |
| Changed child bytes | Caller proof succeeded. The separate response check withheld the child. |
| Same parent and child bytes, different call site | A narrow viewport selected a computed import. The ZIP refused it even with the report present. A separate wide replay verified the approved literal. |
| Wrong destination heading | Replay completed setup and navigation. It failed at arrival with zero confirmed steps and no network refusal. |

[Unit checks](../../../references/evaluation/request-order.test.mjs) cover ineligible and already observed requests, conflicting identities, cancellation, listener cleanup, a report exactly at expiry and refusal to open a second window.

## Ordinary timing

Five workers ran 200 pairs in 132.9 seconds on one machine. Each completed visit and replay recorded four reads, two delivered scripts, one import, two blocked evaluations and a confirmed step.

| Build | Explorations completed | ZIPs completed | Median exploration | Median ZIP |
| --- | ---: | ---: | ---: | ---: |
| Immediate | 200/200 | 200/200 | 397.5 ms | 264 ms |
| Bounded | 200/200 | 200/200 | 397 ms | 263.5 ms |

Two of the 200 bounded ZIPs entered the wait and received the matching report in time. They completed in 252 and 269 ms. No exploration needed the wait. These runs establish that the ordering can occur without delaying a notification in the test. Each build ran in separate guests with its own scheduling. The immediate build had no interruptions in this series, so there is no measured reduction in failure rate. The [earlier stops](guest-permissions.md#header-zip-replay-timing) remain recorded separately.

## Reproduce

Use Node 24, the repository’s pinned Playwright installation, Chromium and cached packages. From the repository root run the unit checks and controlled comparison.

```sh
node --test references/evaluation/request-order.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/request-order.trial.mjs
```

For the separate workload, run five independent workers. Each alternates the order of the two builds for 40 pairs with no intervention in report delivery. Each case gets a new workspace and guest. Each completed exploration gets a new approval and one extracted replay. Count the reported outcomes separately, including interruptions. A test can pass when it observes an expected refusal. The diagnostic times cover browser work during exploration and elapsed replay time inside the runner. They exclude package installation.

```sh
lab=$(mktemp -d)
for worker in 1 2 3 4 5
do
  printf "import '%s/references/evaluation/request-order.trial.mjs'\n" "$PWD" > "$lab/worker-$worker.test.mjs"
done
A11YQUEST_ORDER_SERIES=1 node --test --test-concurrency=5 \
  --test-name-pattern='ordinary timing' "$lab"/*.test.mjs
```
