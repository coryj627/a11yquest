# Public header trial with bounded startup verification

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #313](https://github.com/coryj627/a11yquest/issues/313) · [Session record](../unfamiliar-site-sessions.md#second-script-during-address-lookup) · [Isolated delivery](sync-delivery.md) · [Earlier observation](sync-observation.md)

## Decision

**The guest stopped before clicking the header link.** It verified the first dynamic request in 77.540 ms. During the address check for that file, Chromium requested a second script. The [single-file guard](../../../references/evaluation/sync-delivery.mjs) stops on additional traffic before handoff. Neither dynamic file reached a host connection, download or execution. Keep the live limit at one.

The first request already had all 35 startup receipts. Increasing the startup wait would leave the later stop in place. The [subsequent disconnected experiment](sync-group.md) combined [concurrent verification](six-dependencies.md) with the [bounded startup check](startup-sync.md). It refused additional traffic during the wait and independently verified up to six requests reported before the first dynamic handoff. This trial grants no additional permission.

## Scope and acceptance criteria

1. Preserve the five original instructions privately. Compare the local first-action preview with the full preview. Authorize only the requested header link, its click and same-origin destination. Require a matching visible heading.
2. Use one fresh [disconnected browser](isolated-browser.md) with the restricted host. Keep the checked preload paired to its exact original tag. Allow only one independently mapped first-party dynamic file. Keep all request, response, execution and resource limits.
3. Retain the original request sample. Finish only startup checks already admitted, with a 250 ms deadline. Stop on additional traffic during that wait. Before lookup require the original request binding, complete inventory, exact browser position and matching prediction. Before handoff verify the returned registration and response. Stop at the first failed check.
4. Only a complete exploration can authorize saving the plan, exporting a ZIP and one fresh replay with independent browser checks and exact fingerprints. No later actions, retries or AI transfers.

## First public attempt

Both previews preserved the requested first action. Only the single-action preview received a visit grant. The host supplied one document, three stylesheets and 35 declared scripts including the verified preload. Chromium confirmed all 39 responses. The native response hold for the first dynamic request raised the count of holds to 40.

| Event | Host reads | Browser receipts | Native holds | Host address checks started |
| --- | ---: | ---: | ---: | ---: |
| First dynamic request | 39 | 39 | 39 | 39 |
| First call and binding verified, immediately before lookup | 39 | 39 | 40 | 39 |
| Second script request and stop | 39 | 39 | 40 | 40 |

Address checks count entries into the [host read path](../../../skills/a11yquest-playwright/scripts/interactive.mjs), once per resource. The host rechecks the pinned destination before opening a connection. The [request counter](../../../skills/a11yquest-playwright/scripts/public-guest.mjs) advances at dispatch on a verified connection. A separate count before the connection call confirmed zero dynamic connection attempts. No conclusion about DNS latency or the cause of the site's request order follows from these counts.

The first sample took 28.232 ms and was already complete. Both comparisons found one exact call among 12 candidates for seven possible addresses. The full inventory covered 34 registration scripts and a separate loader. Seven larger inputs totaled 1,124,818 bytes and used 1,083 ms of worker time. These times overlap the 2,108 ms of browser work. The 77.540 ms decision includes the first sample and binding.

The next browser notification identified a second same-origin script request. It arrived after the startup decision, before any dynamic response. This visit did not establish its call position, registration, necessity or the total number the application might request. The [earlier six-request observation](lean-observation.md) belongs to another visit.

**Zero confirmed actions.** The guest closed without arming navigation. There was no approval, saved plan, public ZIP or replay. The live registration, destination and keyboard and screen reader behavior remain unverified.

## Offline verification

The [12 delivery tests](sync-delivery.md#verification), [32 timing comparisons and 116 focused checks](startup-sync.md#verification) passed on the merged build. The linked commands reproduce these offline checks. The authorized origin and original brief stayed in a private harness. The checked-in delivery experiment still requires simulated transport.

Before the public attempt, six offline scenarios used fresh disconnected guests, 35 synthetic startup scripts and three stylesheets. Exploration and the unchanged ZIP verified the link and destination. A changed ZIP response passed registration and failed its fingerprint before delivery. Additional traffic during the wait and expiry both stopped before lookup. A wrong registration stopped before handoff. A delivered module's request for a second file stopped before another read.

A separate diagnostic delayed the simulated address lookup by 500 ms. Its first fixture started the request at the page load event. Setup ended with a pending script before the second request appeared, so the overlap assertion failed. That result remains separate. Two fresh fixtures then initiated the first request at document readiness with all 35 receipts confirmed.

| With the same simulated lookup delay | Observed result |
| --- | --- |
| Second script requested after 250 ms | Matched the public sequence in the table. The guest stopped before either dynamic connection. |
| No second request | One verified module reached the browser. The guest clicked the header link and confirmed the destination and heading. |

The synthetic delays created an ordering for comparison. They were never applied to the public browser. Offline reconciliation matched the request, hold, handoff and receipt counts at the public stop and confirmed that prior records were unchanged.
