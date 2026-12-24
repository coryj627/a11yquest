# Predicting router requests in one guest journey

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #245](https://github.com/coryj627/a11yquest/issues/245) · [Previous router comparison](router-denials.md) · [Offline browser trial](../../../references/evaluation/blocked-external.trial.mjs)

## Decision

The isolated ilovethunderstorms.com build could predict which navigation requests to refuse during the requested journey. The guest needed one exploration. The extracted ZIP independently derived the same expectations using its own browser. Neither stage made a separate calibration visit.

Keep this as an offline experiment. The test still depends on a known build, two fixed documents, a particular router state format and this app’s prefetch behavior. A different layout can change the predicted set. The production guest, approved scripts and export policy remain unchanged.

## What supplies the prediction

The [page observer](../../../references/evaluation/router-page.mjs) uses the same running Chromium guest as the journey. Offline preparation still checks the owner build and parses its markup inertly for declared resources and links. That preparation makes no navigation, executes no application script and observes no requests.

1. Hold fetches locally while the current page supplies its prediction. Count a paused route immediately, including time spent waiting for headers. A request can arrive before the observation. Its address, headers and eventual failure cannot contribute to the prediction.
2. In a separate JavaScript world in the current frame, use Chromium’s `IntersectionObserver` on root-relative anchors. Match the 200-pixel margin in this build’s installed router. Require a complete initial observation, positive intersection, the current document and a link in the original markup. Count each destination once. The production address rules still apply to every host read.
3. Read the router tree in Chromium’s history entry. For this simple starting route, check the root, page leaf and numeric hints. The page leaf stores an empty rendered search field which the app leaves out of the header. Reject an unsupported starting tree. At dispatch, use the actual address selected by the existing scoped link check to predict the transition before the click. The address must also be among the observed links. The two-page fixture independently limits where a guest can go.
4. Compare the [router request identities](router-denials.md#scope-and-checks) against the prediction. Each includes its source page, role and exact target. The transition also includes the expected router state. The query value can vary. Refuse all these requests before host lookup or delivery. Require matching failed requests, no outstanding inspections, no duplicate or extra identities and every expected identity. The one-second observation limit per document stays inside the existing visit deadline. Missing evidence stops the guest. The browser observer has its own one-second timer to release pending callbacks. The host deadline still applies if browser callbacks stall.
5. Keep the third-party script blocked on both pages. Independently verify the header Blog link, one trusted click, the actual change to `/blog`, the single visible level-one heading “All blog posts” and the 17 first-party responses. All [earlier limits on script error attribution](guest-permissions.md#recovery-with-a-script-withheld) remain.

## Independent replay

Only disposable test copies use this prediction. The experiment uses the existing reviewed fetch digest list. Each member binds its own identity and the entire sorted group for that page or transition. Omitting a member changes the rest of the group. A changed group therefore stops replay before it can authorize the next action.

After a successful exploration, approve the resulting journey, verify the ZIP digest and inventory, extract separately and install offline. Verify that a launch without permission fails. Grant one visit in a new process with an empty browser context. Replay derives the groups again, checks them against the signed-off digests and independently checks each actual refusal. The simulated transport supplies the local build outside the ZIP. It supplies no expected traffic. A changed viewport is a test input, never a reason to update an approval silently.

## First attempts

The first attempt predicted all five homepage prefetches. It stopped after the click and before reading Blog. The complete history tree included the extra empty search field. Checking the restricted tree and omitting only that field matched the build’s request format. A fresh guest and ZIP then completed. The interrupted visit supplied no approval.

During a subsequent change to hold fetches until the prediction was ready, a test assertion incorrectly looked for an internal plan in the public save result. That test stopped before replay. The corrected test checks the exposed refusal count and exported plan, then verifies the binding through actual replays.

Review identified a separate cleanup gap. Without the host deadline, a standalone observer on a blank document was still polling at the six-second test timeout. The bounded observer now reports missing evidence by itself. The full guest already stopped at its own deadline and still confirms no click without history.

## Results

Four workers each ran ten independent pairs. The previously required unsaved measurement ran zero times. Half the pairs used the build’s original query values. For the other half, the worker substituted fresh values before native fetch in each browser and checked Chromium’s request IDs and failures separately. Each visit predicted and refused five homepage prefetches, one transition and seven Blog prefetches. The counts below are observations. The page experiment receives no expected counts from the test.

| Inputs | Explorations | Extracted ZIPs | Refused router fetches across both stages | Median exploration | Median ZIP |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original queries | 20/20 | 20/20 | 520 | 656 ms | 489.5 ms |
| Independently varied queries | 20/20 | 20/20 | 520 | 718.5 ms | 473 ms |

All 1,360 first-party responses matched. The 80 visits also recorded 160 refused external script loads. Times cover browser work under concurrent local load and exclude installation. Separate controls and earlier comparison modes are outside these totals.

After adding the browser timer, a separate four-worker repeat completed another 40/40 explorations and 40/40 independent ZIPs without calibration. Every visit again verified 13 blocked router requests, two blocked scripts, all 17 responses, the interaction and the destination.

| Separate control | Observation |
| --- | --- |
| Increase the viewport from 1280 × 720 to 1280 × 1400 | The prediction increased from 13 to 15. Both the new exploration and its own matching ZIP completed. |
| Replay each approval at the other height | Both stopped before the click with only the nine homepage reads. |
| Substitute another declared but offscreen article for an expected prefetch | Exploration and ZIP stopped before the click even though the substitution preserved the number of intended requests. |
| Remove the history entry or change just a router hint | Missing history reached the deadline. A changed hint failed the transition review before the click. |
| Omit, repeat or add a request, hold headers open, change its role, state, origin or target | Each stopped without a confirmed action. |
| Cancel the click, redirect elsewhere or change the accessible heading | Replay confirmed no action. The wrong heading still failed with all 17 first-party responses matched. |

## Reproduce

Use Node 24, the pinned Playwright and Chromium installation, cached packages and the trusted unchanged production output described in [#241](blocked-external.md#reproduce). Set `A11YQUEST_BLOCKED_BUILD` to its absolute `.next` directory. This opts into running the selected build locally. The trial skips without it. Run from the repository root.

```sh
export A11YQUEST_VERIFY_INSTALL=1
export A11YQUEST_PAGE_ROUTER=1
unset A11YQUEST_BLOCKED_SERIES A11YQUEST_ROUTER_DENIALS
node --test references/evaluation/router-page.test.mjs references/evaluation/router-denials.test.mjs references/evaluation/blocked-external.trial.mjs
```

Keep these exports and use the [four-worker command](blocked-external.md#reproduce) for the repeated comparison. The separate abort-only test skips in this mode. Check for ten pairs per worker and no calibration subtest. Unset `A11YQUEST_PAGE_ROUTER` before reproducing [#243](router-denials.md#reproduce). No live traffic, AI, site changes or deployment are needed.
