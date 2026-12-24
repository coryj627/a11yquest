# Testing router predictions on a second application

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #247](https://github.com/coryj627/a11yquest/issues/247) · [First application](router-page.md) · [Offline trial](../../../references/evaluation/blocked-external.trial.mjs)

## Decision

The same [page observer and predictor](../../../references/evaluation/router-page.mjs) worked on both applications. A fresh guest predicted three requests on Vercel’s [counter example](https://github.com/vercel/next.js/tree/58d2191ee9cc870ed9c171e35b6a699c1ee6a2c2/examples/with-context-api) and 13 on the ilovethunderstorms.com build. Each extracted ZIP derived its own prediction from the page and the requested interaction. Neither application needed a calibration visit or a list of previously observed requests.

Keep this experimental. Both builds use Next.js 16.5.1, the same simple starting history format and links that support a full document load when the router request fails. This result does not establish support for other routers, dynamic routes, links with prefetch disabled or applications that depend on receiving router data. Neither journey measures keyboard or screen reader access. The public guest, approved scripts and authorization rules remain unchanged.

## What was fixed before the first visit

The [recorded task](https://github.com/coryj627/a11yquest/issues/247#issuecomment-8039955449) was to open About and stop when the main heading reads “ABOUT”. The unmodified example has a single text link among counter buttons on the home page and one link back. No counter action is permitted. The owner control still requires the Blog link inside the header navigation, arrival at `/blog` and “All blog posts”.

The previous harness literally required a Blog route, a header and a third-party script preload. The comparison separates these fixture details from the prediction.

- **Fixed inputs.** Each run selects one trusted build and one journey. The [inventory](../../../references/evaluation/deployed-assets.mjs) binds the two documents, destination path and local assets. It checks the build ID, size and file type. Each page must have the expected number of outside script hints, zero for the counter and one for the owner. The test scores request counts separately after the visit.
- **Same rules.** The observer, 200-pixel intersection margin, history checks, deadlines and prediction code are unchanged from [#245](router-page.md). Hold early requests and predict the prefetches independently of traffic. Before the click, intersect the observed link with the requested action and exact frozen destination. The [refusal check](../../../references/evaluation/router-denials.mjs) compares the source, phase, headers and target against that journey. It never authorizes a read. Missing, extra, repeated or pending evidence stops confirmation.
- **Independent checks.** Use an empty offline Chromium context, simulated DNS and HTTPS, the original request limits, byte checks and browser response IDs. Require one trusted click on the identified link, the actual approved URL and the visible heading. Reject any unexpected script. On the owner control retain all four checks for each external script failure.
- **Replay.** Approve only a completed exploration. Check the ZIP digest and inventory, extract separately and install offline. Require a refused launch without permission, then a fresh one-visit grant in a separate process. The runner must rederive and match every approved group and verify each refusal, click and arrival. The build stays outside the ZIP. The query variation control uses independent values in the two browsers and matches Chromium request IDs to failures on each document.

## First attempts

The first setup stopped before visiting either page. The generated observer declared a local variable twice. Renaming the injected binding allowed the first guest visit to run. The initial About exploration and its ZIP both completed with three refused router requests, 16 matched first-party responses and one confirmed action each.

One negative test initially expected a changed transition to reach the router check. It stopped earlier. The substituted target was the home page, which the counter’s starting document never links to. The test now expects the earlier refusal when the original markup lacks that link. Both versions confirmed zero actions. The production rules and the prediction stayed unchanged.

## Repeated comparison

Four workers per build each ran ten separate exploration and ZIP pairs. Every pair started fresh. Half used the original query values and half changed them independently in both browsers. The table excludes initial visits, negative tests and earlier comparison modes. Times are medians for browser work under concurrent local load, excluding installation.

| Application | Query values | Explorations | Extracted ZIPs | Refused router requests | Median exploration | Median ZIP |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Counter | Original | 20/20 | 20/20 | 120 | 538 ms | 367 ms |
| Counter | Varied | 20/20 | 20/20 | 120 | 530.5 ms | 355 ms |
| Owner | Original | 20/20 | 20/20 | 520 | 615.5 ms | 408 ms |
| Owner | Varied | 20/20 | 20/20 | 520 | 578.5 ms | 420 ms |

Each counter visit refused a prefetch for About, the transition request and a prefetch for Home after arrival. Each owner visit refused five initial prefetches, the transition and seven further prefetches. All 1,280 counter and 1,360 owner first-party responses matched. All 160 external script loads in the owner series stayed blocked. There were zero calibration visits.

| Separate control | Result |
| --- | --- |
| Change the accessible link label | Both ZIPs stopped before clicking despite matching initial prefetches. |
| Change the heading alone | Both ZIPs confirmed zero actions despite matching the full response and refusal counts. |
| Increase the height from 720 to 1400 pixels at width 1280 | The counter’s three requests remained the same and the earlier ZIP completed. The owner’s set grew to 15. Both owner approvals stopped before clicking at the other height. |
| Remove or alter history, hold headers open, duplicate a request, omit one or change the destination | Missing or inconsistent evidence prevented confirmation. |
| Inject a foreign script, alter a first-party script or document, cancel the click or redirect | Neither guest confirmed the changed journey on replay. |

## Reproduce

Use Node 24, the repository’s pinned Playwright installation, Chromium and cached replay packages. Work in a fresh private directory for the second build. Use only the `app` and `_components` directories, `package.json` and `tsconfig.json` from the [pinned example](https://github.com/vercel/next.js/tree/58d2191ee9cc870ed9c171e35b6a699c1ee6a2c2/examples/with-context-api). Inspect the source before building. No application changes or running server are required.

```sh
npm install --ignore-scripts --no-audit --no-fund --no-save next@16.5.1 react@18.3.1 react-dom@18.3.1 @types/react@18.3.12 @types/node@22.10.1 typescript@5.9.3
NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next build
export A11YQUEST_CONTEXT_BUILD="$PWD/.next"
```

The example declares `next` as `latest`. The explicit version holds the router constant across both builds. The build warns about React 18 and adds a generated types path to the private TypeScript configuration. The application source remains unchanged.

Return to the a11yQuest root. The build variable opts into executing this trusted local output. Without a selected build the trial skips. Selecting both builds in one process fails.

```sh
unset A11YQUEST_BLOCKED_BUILD A11YQUEST_BLOCKED_SERIES A11YQUEST_ROUTER_DENIALS A11YQUEST_PAGE_ROUTER
export A11YQUEST_VERIFY_INSTALL=1
node --test references/evaluation/router-page.test.mjs references/evaluation/router-denials.test.mjs references/evaluation/deployed-assets.test.mjs references/evaluation/blocked-external.trial.mjs
```

Use the [four-worker command](blocked-external.md#reproduce) with these same exports for the counter series. Unset `A11YQUEST_CONTEXT_BUILD` before following the [owner instructions](router-page.md#reproduce) separately. Expect ten pairs per worker and no calibration subtest. The old abort-only comparison runs separately on the owner build. No public browsing, model calls or deployment are needed for the trials.
