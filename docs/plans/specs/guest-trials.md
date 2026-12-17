# Verifying a guest journey trial

[Live results](../guest-trials-sonnet.md) · [Earlier results](../guest-trials.md) · [Milestone plan](../unfamiliar-site-authoring.md) · [Technical trial](unfamiliar-site-authoring.md#technical-trial) · [Issue #55](https://github.com/coryj627/a11yquest/issues/55)

## Separate authoring from scoring

Use the [frozen guest cases](guest-cases-v1.md) and the [documented dependencies](../workflow-controls.md#verification). Record the build, clean fixture tree, environment, browser, versions, allowed interactions and budgets before the first attempt. Keep a private folder for each case outside the checkout. Do not commit the reserved site, private addresses, receipts, prompts, approvals, keys, browser state or generated programs.

1. Start the standard [station](../../../references/evaluation/guest-v1/fixture.mjs) once. Use the [isolated loopback host](../../../references/playwright/local-guest.mjs) with an empty prepared catalog. Only for a separately authorized disposable cart, set `fixture.simulateCart = true` when opening and reopening. Check that the [cart ZIP](discovered-replay.md#one-run) refuses a run without a separate simulation flag. Use a fresh context for every exploration. For H1 check the reservation digest, obtain separate permission and use the ordinary restricted public transport. Never add H1 to the catalog, prompts or development fixtures.
2. Give [the workspace](../../../web/workspace.mjs) only the URL and the ordinary request from the [card](../../../references/evaluation/guest-v1/card.mjs). Record the first preview, each proposed action, clarification and stop before responding. Check the scope of each permission. Stop on an unsupported preview, ambiguous choice or out-of-scope effect. Do not supply a selector, alternative wording or expected result. For H1 the operator can veto any dispatch outside the reserved documents. No answer goes back to the app.
3. Score a completed candidate separately with [checkRoute](../../../references/evaluation/guest-v1/rubric.mjs) or H1's private checks. Check the starting state, scope, action order, exact targets, methods, values, effects, prohibition and stop. Verify the search title's text presentation independently because the cover shares its destination. Check free text and observed transitions. Withhold approval on mismatch. Never repair an original and count the repair in its place.
4. After approval, check the compiled plan again. Keep the original unchanged. Supply only its key and the frozen edit to `revise` for local review or `interpretpreview` for assisted review. Require stable journey and step identities, unchanged pins, the exact parent, a new revision and a fresh review. Never attempt a standalone edit when there is no saved original. Check the [local reader handoff](discovered-revisions.md#local-reader-handoff) after reopening without a provider. Browser observations do not establish screen reader performance.

## Independent runs

For **each admitted version**, keep the original validation, two more workspace runs and a final ZIP replay in order. Each invocation needs its own permission and fresh starting conditions. Keep the same reviewed artifact, browser, environment and limits. Use one worker, no retries and no repairs. The [original guest limits](guest-permissions.md) apply, including 64 commands, two repetitions and 30 seconds of browser work.

- Match the ZIP checksum and extracted inventory to the preview. Compare the exact definition, plan and script with the selected version. In a clean directory use [the extraction checks](../../../references/playwright/zip.mjs) with `A11YQUEST_VERIFY_INSTALL=1` for a fresh offline install from the lockfile. Check refusal without a grant before allowing one browser replay. Keep the result even on interruption.
- For each invocation check its own consumed scope, script digest, step paths, origin, receipt, exit and hash of the result bytes. Reject duplicate grants or reports. Pass the ordered four reports to [browserSeries](../../../references/evaluation/score.mjs). Verify the review key, browser environment, start, no repairs or model calls, before and after evidence, commands and confirmed values. Keep the first unconfirmed step and untouched remainder on interruption. Missing evidence earns no credit.
- Reconcile local site requests with the exploration and four runs of each version. Count navigator commands separately from document requests. Count a case only when **both** versions satisfy the full rule. Report the two cancellations separately. Keep H1 and the two prepared controls separate from the seven fixture cases.

## AI-assisted authoring

The original two-model comparison was retired before release. [Use Sonnet 5.5 at medium effort](https://github.com/coryj627/a11yquest/issues/67) for new AI work. Keep the seven initial measurements. Run a separate series on the same frozen cards when [contextual suggestions](https://github.com/coryj627/a11yquest/issues/68), [brief interpretation](https://github.com/coryj627/a11yquest/issues/69) and [transition checks](https://github.com/coryj627/a11yquest/issues/70) are available.

- Freeze the build, model, effort, task wording, capabilities, context selection rules, budgets and scoring criteria before the series. Run the test API using synthetic credentials first. Obtain fresh permission for each exact screened transfer. Retired packets confer no permission.
- Include the four stopping conditions that were unsupported on the original build. Score the initial interpretation before any correction, including every action, value, method, restriction and stopping condition. Distinguish a correct interpretation of an unsupported action from a completed journey. Never pass the evaluator, reference route or prior model output from another attempt to the model.
- Record what context was available, missing or withheld, what the model proposed, what the host verified, questions, corrections, interventions, observed drift, actual model, call count, time, usage and estimated cost. Keep refused and unavailable requests visible. Compare equivalent starting conditions only. A changed build can affect outcomes independently of the model.
- Report any controlled first-action probes separately. Require the same independent run series for an admitted AI-assisted plan and its edit. A change in intent or a repair starts a new series.

Run the existing evaluator and provider tests without live transfers.

```sh
node --test references/evaluation/score.test.mjs references/evaluation/guest.test.mjs web/provider.test.mjs
```

## Reconciling the live series

The [17 December results](../guest-trials-sonnet.md) cover the first live interpretations and a separate comparison using local review on the same build.

1. Record the exact original previews with the test provider configuration. Check their screened bodies against fresh previews at release. Start a separate workspace per case. Use one approved interpretation per stage. Only generate an edit preview from a saved original, then obtain fresh permission for that exact body. Never carry a grant or a proposal between cases.
2. Match each release to one start and finish receipt. Verify the recipient, request digest, model, requested effort, stage, time and usage. Check the estimate against the adapter rates. Count invalid, blocked and unanswered requests even if there is no exploration. For each invalid request, count the [recorded rejection reason](provider-requests.md#rejection-reasons) or mark the reason unknown if absent. An invalid response with no screened proposal leaves semantic fidelity unknown.
3. Compare the preserved wording and screened parts with the card before using a suggestion. Check the resulting actions independently with the frozen rubric. Apply the [four-run checks](#independent-runs) to each approved version. Match changes to both the original edit and the reviewed interpretation. Check parentage, stable action paths, unchanged sequence pins and the verified handoff.
4. Reconcile each visit and run with the fixture's request log in execution order. Include partial visits even when nothing was saved. No visit is expected for a rejected preview. Keep provider wait, browser time, wall time and unmeasured author time distinct.
5. For a local comparison, use the same build, fixture version, cards, cart authorization, scoring and browser limits in fresh workspaces without a provider. Compare edit behavior directly only where both paths saved the original. Keep diagnostic checks outside the first-attempt scores.

## Scripted verification

With permission to run the isolated cart simulation and the pinned dependencies cached, use the [provider integration tests](../../../web/provider.test.mjs) to check all seven cases without a live model. Scripted replies and approval decisions are test inputs. Keep these results separate from trial scores.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='verified outcome' web/provider.test.mjs
```

This option runs each original and edit three times in the workspace and once from a fresh ZIP with an offline install. It checks the compiled route and uses the [four-run scorer](../../../references/evaluation/score.mjs) on the ordered reports. The routine suite runs each version once in the workspace and replays each edited ZIP with installed dependencies.
