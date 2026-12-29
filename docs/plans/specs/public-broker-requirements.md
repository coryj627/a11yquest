# Can public evidence establish the required resources?

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #382](https://github.com/coryj627/a11yquest/issues/382) · [Reference broker](dynamic-broker-completion.md) · [Public prediction](../../../references/evaluation/public-requirements.mjs) · [Trial](../../../references/evaluation/public-requirements.trial.mjs)

## Decision

**Keep the strict stop.** On the owner’s local ilovethunderstorms.com build, the public inputs explained all 14 startup resources and ten router reads on Home. Three additional scripts were absent from the prediction. The strict visit stopped before dispatching the router reads or activating Blog. It produced no completed journey or ZIP.

Two disposable deployments provided identical inputs at the Home decision and required different script addresses. The starting evidence therefore cannot determine the exact script inventory for both. Later script elements can corroborate a pending address. They leave open whether a required script never appeared.

## What was measured

The [existing broker](on-demand-broker.md) retained sole authority over each read. The **predictor** received only the public starting HTML, its declared scripts and styles, and browser observations. The **reference** used the operator’s trusted deployment for safe local delivery and an independent list of required keys. This separation lets the trial measure errors without granting access based on a prediction.

| Checkpoint | Evidence available to the predictor | Result |
| --- | --- | --- |
| Before delivering Home | Original HTML in a script-disabled, offline parser | One document, seven scripts, one stylesheet, two fonts and three images matched |
| Before releasing Home router reads | Declared client code and styles, five intersecting links and script elements | All five tree and five page keys matched. Three scripts were missing, giving 24 of 27 required keys |
| While the reference held those scripts | Live script elements in a separate JavaScript world | Each address matched one element before its HTTP read. None of the three filename stems appeared in the initial HTML or declared code and styles |
| Before releasing Blog router reads at 1280 × 800 | Two new article links and the current script elements | Both tree keys matched. Both literal page keys were wrong |
| Same check at 1280 × 600 | One new article link and the current script elements | One tree key matched. The literal page key was wrong |

The Blog checks used **separate reference visits**. From their visible links the predictor tried literal URL paths as page segments. The router used a dynamic segment identifier. An actual request can reveal its name too late to predict a missing request. Reusing the observed name as an expectation would conceal that gap.

## How the trial separates prediction from delivery

1. **Read the initial declarations.** The controller parses the verified document before fulfilling it. A separate offline context in the same disconnected Chromium runs the [inert markup reader](../../../references/evaluation/browser-declarations.mjs). Page JavaScript, service workers and downloads are disabled. Abort every attempted network request and close the parser immediately. Ignore legacy scripts and standalone script preloads. Require an unambiguous image candidate for the tested pixel density.
2. **Observe the page.** Use the [existing observer](router-page.md) for root-relative links within the router’s prefetch range. Pass only deduplicated paths to the predictor. Check live script elements in an isolated world. The predictor uses the key format observed in the delivered JavaScript and Node’s native digest to propose identities for each tree and literal page request. The code markers limit this experiment to a familiar client format. They establish no authority to fetch or execute a resource.
3. **Compare exact keys.** Fingerprint the public inputs and proposed set before asking the host for its independently required keys. The predictor receives no build files, private routing library, directory listing, router response bodies, traffic history, expected request counts or earlier journey. Scoring records omissions and extra keys separately. During the later script holds, compare addresses with browser evidence separately from the earlier prediction. Preserve the original result.
4. **Keep the boundaries.** Strict mode cancels on a mismatch before the browser releases held router reads. The comparison mode uses a separate grant bound to that mode. Only the reference broker’s table, pins, stage checks and response limits control its delivery. The external script stays blocked, the guest stays disconnected and the same link, input, focus, history and destination checks still apply. Neither mode adds public permissions.
5. **Repeat from the ZIP.** Start the [reviewed runner](../../../references/evaluation/on-demand-replay.mjs) after verified extraction and offline installation. Use a new grant, deployment instance, broker and isolated browser. Recompute the prediction and its score. Bind them to the observation fingerprint alongside rendering, focus and activation. Independently verify all response receipts. The ZIP contains the predictor and parser code without deployment files, raw responses, the host’s network client or a reusable grant.

## Discriminating controls

- **Same inputs, different required file.** In a disposable copy, the test harness gave one prefetch dependency a new filename with identical bytes. It updated both references in one router segment. It left the public startup document, scripts, CSS and link layout intact. The two initial input digests, predictions and scores matched. Each complete reference visit required one script key absent from the other visit. The later script observations differed. The original grant could not transfer to the changed deployment.
- **Same page, changed predicted result.** A separate test altered only the expected digest of the Home prediction when preparing a comparison ZIP. Replay reacquired every response and refused the result. A comparison approval also failed in strict mode.
- **Parser and scoring.** [Focused checks](../../../references/evaluation/public-requirements.test.mjs) exercised unsupported declarations, ambiguous images, extra and unknown links, duplicate entries, the resource ceiling and an equal-size substitution. Reordering alone preserves a match.

## First interruptions

An initial diagnostic used a different field order when hashing the document key. The broker refused it before dispatch. The corrected probe inspected only the local entry document and its declared scripts. Two attempts to use the navigating tab for inert parsing hit the existing navigation timeout. A separate offline parser resolved that dependency without extending the timeout.

The first strict comparison stopped after 14 reads. The first keyboard comparison under the reference broker reached Blog and reproduced its result in the extracted ZIP. The initial destination report compared incremental work with a cumulative set. The final score keeps cumulative and new work separate. The first variant setup stopped because it assumed the script address appeared once in the router segment. Replacing both references in the disposable copy resolved the fixture issue.

## Limits

The test targets one client router and one route. It leaves public site compatibility, the effect of the external refusal and screen reader behavior unresolved. The strict stop cannot count toward either independent author session under [#56](https://github.com/coryj627/a11yquest/issues/56) or [#118](https://github.com/coryj627/a11yquest/issues/118). No public site visit or model call was part of this work.

## Reproduce

Use Node 24, installed Playwright 1.66.0, a warm offline npm cache and the [pinned local image and seccomp setup](isolated-browser.md#reproduce). Set `site` to the absolute path of the trusted owner checkout with installed dependencies and production output. Set `profile` to the approved profile. The reference server used the checkout at `67d1873` and independently verified the deployment artifacts. Only the local reference and test fixture preparation need this checkout.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_COMPARISON_BUILD="$site/.next" \
  node --test references/evaluation/public-requirements.test.mjs references/evaluation/public-requirements.trial.mjs
```

Require eight checks and zero skips. Three complete series passed in 17.32, 16.80 and 16.93 seconds including controls and offline ZIP installation. Each strict trial stopped after 14 GETs with zero router reads. Across the separate reference trials, 15 explorations and 15 fresh ZIP replays matched. These include keyboard and click at both heights and the keyboard comparison on the changed deployment. The 906 GETs for those successful visits exclude strict stops and deliberately rejected replays. All 72 earlier broker, browser, deployment, dependency and router checks passed.
