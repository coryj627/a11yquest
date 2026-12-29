# Determine when the on-demand browser has what it needs

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #380](https://github.com/coryj627/a11yquest/issues/380) · [Original broker](on-demand-broker.md) · [Router observation](router-page.md) · [Trial](../../../references/evaluation/on-demand.trial.mjs)

## Decision

**The host and isolated Chromium can determine completion without a predetermined request count on this build.** The local ilovethunderstorms.com application uses a known router. The operator can identify which handlers are read-only and supply the matching deployment. The host derives requirements from that deployment and the links in range of the router. It then waits for independent evidence that every required resource arrived.

Keep this in the evaluation harness. A quiet network or a visible destination cannot establish that all required requests happened. The [original capture comparison](application-comparison.md) keeps its fixed reference as a separate control. The public guest, restricted mode and authoring workflow are unchanged.

## What sets the requirements

1. **Local authority.** The [broker](../../../references/evaluation/on-demand-broker.mjs) still constructs a bounded table of permitted GETs. The [requirements reader](../../../references/evaluation/broker-requirements.mjs) uses the installed framework’s HTML parser on the local Home and Blog documents. It selects the Home document, scripts for module-capable browsers, stylesheet links, preloaded fonts and images at the fixed pixel density. Each must already have a permitted key.
2. **Independent dependencies.** For each permitted route, read the deployment’s tree and page segments. Pin both before HTTP delivery. Resolve page imports using the existing [record reader](../../../references/evaluation/dependency-records.mjs) and require each referenced chunk to be in the deployment. Shared scripts require one verified delivery. The two page stages share a mounted header. The Blog stage adds requests for the articles within prefetch range.
3. **Browser observation.** Hold router fetches before dispatch. The [controller](../../../references/evaluation/on-demand-guest.mjs) waits for fonts and uses the [isolated-world observer](../../../references/evaluation/router-page.mjs) on the running guest. It obtains the intersecting root-relative links with this router’s 200-pixel margin. The host accepts only digests for the permitted header links on Home and the same header plus recognized article links on Blog. Incoming requests never supply the prediction or extend the table.
4. **Completion.** The host combines required static resources and the selected route groups. It rejects out-of-stage, repeated and unknown keys before a read. The [browser monitor](../../../references/evaluation/comparison-browser.mjs) requires the exact set, completed deliveries, matching Chromium request completions and the expected external script refusal. It rechecks the visible link set before the action and before shutdown. A five-second stage deadline rejects missing evidence. Only a verified Home stage can arm Blog activation. The single allowed history change, exact destination, current link, unique visible heading, trusted input and focus checks remain separate.
5. **Independent replay.** Bind the height, deployment, policy, stage observations, receipts and measured result to the reviewed journey. Verify and extract the ZIP, install offline, obtain a fresh single-use grant and start a fresh server and disconnected guest. The [extracted runner](../../../references/evaluation/on-demand-replay.mjs) observes links again. The host rebuilds requirements from the deployment. Both compare their new evidence with the reviewed record. Reacquire each response and verify exact keys, selected headers and bytes before delivery. A prior ZIP supplies no network authority or saved responses.

The existing ceiling of 64 eligible keys, 2 MiB per response, 12 MiB shared response budget, 30-second broker deadline, cancellation and guest isolation still apply. Local segment inspection has a 1 MiB per-file and 12 MiB aggregate limit. The fixed limits bound work. They never signal successful completion.

## Results

On the first keyboard attempt at 1280 × 800, exploration and ZIP replay reached Blog. The first click and both shorter viewport cases also completed. A separate disposable copy added a declared stylesheet with one unused CSS variable. That first run and replay acquired the additional file. No owner checkout files changed.

| Viewport and build | Article links in range on Blog | GETs per visit | Body bytes per visit | Peak simultaneous reads |
| --- | ---: | ---: | ---: | ---: |
| 1280 × 800, original | 2 | 31 | 916,543 | 10 |
| 1280 × 600, original | 1 | 29 | 908,379 | 10 |
| 1280 × 800, added stylesheet | 2 | 32 | 916,626 | 11 |

The shorter viewport required one fewer pair of tree and page reads. The original build allowed 46 candidate keys and the variant allowed 47. The counts above are observed results. Tab reached Skip to main content, ILoveThunderStorms, Home and Blog. Focus stayed on Blog after Enter with the same 3-pixel outline. The click journey also retained focus, without the keyboard indicator. Both ended at “All blog posts” through client navigation.

## Where the checks stopped

- The first offline segment parse refused a numeric row in an open stream. The deployment reader now permits one bounded unsigned integer there and requires the stream to close. It rejects duplicate values, path substitutions and unresolved imports. The existing HTML record path retains its prior rules.
- Two controls changed only the predicted link evidence after the heading was visible. Adding an article that Chromium never requested stopped at the delivery deadline. Substituting another article while keeping the same number of links stopped immediately. The first substitution test failed its diagnostic assertion because the monitor obscured the cause. It now reports the unexpected resource directly.
- An extracted ZIP stopped when the host channel substituted a key in the destination prediction. Changed deployment or height, missing receipts, a stale grant, a changed document in transit and an altered router query also stopped. The [broker tests](../../../references/evaluation/on-demand-broker.test.mjs) exercise pending, late, duplicate and out-of-phase work and reject a second prediction.

## Limits

This route depends on the owner’s trusted server, known read-only paths, a particular router and responsive image format, an unchanged shared header and article links that prefetch. The broker cannot infer the safety of arbitrary public handlers from their method. It does not prove that a different application will issue no future requests. The effect of the blocked external script, live compatibility, human authoring and screen reader behavior remain unmeasured. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) remain open.

## Reproduce

Use Node 24, installed Playwright 1.66.0, the [pinned local image and profile](isolated-browser.md#reproduce) and cached npm dependencies. Set `profile` to the approved seccomp file and `site` to the absolute path of the trusted owner checkout with its installed framework and production output. This trial used the checkout at `67d1873`. The artifact checks are separate from the checkout ID.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_COMPARISON_BUILD="$site/.next" \
  node --test references/evaluation/on-demand.trial.mjs references/evaluation/on-demand-broker.test.mjs
```

Require 24 checks with zero skips. Three final series passed in 25.22, 24.86 and 24.86 seconds including refusal tests and offline installation. Each covered both input methods at both heights plus a click on the stylesheet variant. The 15 explorations and 15 fresh extracted ZIP replays matched. A separate count of host HTTP client starts verified 912 local GETs across those successful visits. The application guest, original comparison, earlier broker, dependency record and router observation suites passed all 42 checks with the [offline public response fixtures](public-navigation.md#reproduce). No public traffic or model calls were needed.
