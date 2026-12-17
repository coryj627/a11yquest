# Verifying a guest journey trial

[Results](../guest-trials.md) · [Milestone plan](../unfamiliar-site-authoring.md) · [Technical trial](unfamiliar-site-authoring.md#technical-trial) · [Issue #55](https://github.com/coryj627/a11yquest/issues/55)

## Separate authoring from scoring

Use the [frozen guest cases](guest-cases-v1.md) and the [documented dependencies](../workflow-controls.md#verification). Record the build, clean fixture tree, environment, browser, versions, allowed interactions and budgets before the first attempt. Keep a private folder for each case outside the checkout. Do not commit the reserved site, private addresses, receipts, prompts, approvals, keys, browser state or generated programs.

1. Start the standard [station](../../../references/evaluation/guest-v1/fixture.mjs) once. Use the trusted loopback test host from the [exploration tests](../../../web/exploration.test.mjs) with an empty prepared catalog. The local host only supplies the browser, address and network policy. Use a fresh context for every exploration. For H1 check the reservation digest, obtain separate permission and use the ordinary restricted public transport. Never add H1 to the catalog, prompts or development fixtures.
2. Give [the workspace](../../../web/workspace.mjs) only the URL and the ordinary request from the [card](../../../references/evaluation/guest-v1/card.mjs). Record the first preview, each proposed action, clarification and stop before responding. Check the scope of each permission. Stop on an unsupported preview, ambiguous choice or out-of-scope effect. Do not supply a selector, alternative wording or expected result. For H1 the operator can veto any dispatch outside the reserved documents. No answer goes back to the app.
3. Score a completed candidate separately with [checkRoute](../../../references/evaluation/guest-v1/rubric.mjs) or H1's private checks. Check the starting state, scope, action order, exact targets, methods, values, effects, prohibition and stop. Verify the search title's text presentation independently because the cover shares its destination. Check free text and observed transitions. Withhold approval on mismatch. Never repair an original and count the repair in its place.
4. After approval, check the compiled plan again. Keep the original unchanged. Supply only its key and the frozen edit to `revise`. Require stable journey and step identities, unchanged pins, the exact parent, a new revision and a fresh review. Never attempt a standalone edit when there is no saved original. Check the [local reader handoff](discovered-revisions.md#local-reader-handoff) after reopening without a provider. Browser observations do not establish screen reader performance.

## Independent runs

For **each admitted version**, keep the original validation, two more workspace runs and a final ZIP replay in order. Each invocation needs its own permission and fresh starting conditions. Keep the same reviewed artifact, browser, environment and limits. Use one worker, no retries and no repairs. The [original guest limits](guest-permissions.md) apply, including 64 commands, two repetitions and 30 seconds of browser work.

- Match the ZIP checksum and extracted inventory to the preview. Compare the exact definition, plan and script with the selected version. In a clean directory use [the extraction checks](../../../references/playwright/zip.mjs) with `A11YQUEST_VERIFY_INSTALL=1` for a fresh offline install from the lockfile. Check refusal without a grant before allowing one browser replay. Keep the result even on interruption.
- For each invocation check its own consumed scope, script digest, step paths, origin, receipt, exit and hash of the result bytes. Reject duplicate grants or reports. Pass the ordered four reports to [browserSeries](../../../references/evaluation/score.mjs). Verify the review key, browser environment, start, no repairs or model calls, before and after evidence, commands and confirmed values. Keep the first unconfirmed step and untouched remainder on interruption. Missing evidence earns no credit.
- Reconcile local site requests with the exploration and four runs of each version. Count navigator commands separately from document requests. Count a case only when **both** versions satisfy the full rule. Report the two cancellations separately. Keep H1 and the two prepared controls separate from the seven fixture cases.

## Controlled provider comparison

Freeze the [first-action mapping requests](provider-requests.md) independently of end-to-end runs. Give each arm identical task text, observation, roles, labels, methods, checks, system instructions and response schema. Only the requested model and its recipient label can differ. Use no browser tools, session history, other model answers, fixture source, rubric or fallback.

- For the seven originals use the same verified starting inventory. This permits a controlled first-action question even when the full request cannot be parsed. For each saved edit use its ordinary edit request and the observation immediately before the first changed action. For two additional text-title probes use the title clause and the respective results page with both choices present.
- Use the same operator-configured Anthropic Messages endpoint and medium effort. Freeze one request per arm per input. Run the test API with synthetic credentials first. Review every screened body, recipient, purpose and limit before any authorized transfer. Regenerate the previews at release and require exact hashes. Alternate which model goes first by pair. The seven originals and five follow-ups use separate bounded sessions per model. No automatic retry. Stop the comparison on unavailable access or transport failure.
- Limit each call to 30 seconds, 1,024 output tokens and the adapter's 16,384 input allowance. Reserve US$0.07 for Sonnet 4.6 or US$0.05 for Sonnet 5.5. The entire proposed series has a 12-minute ceiling and a US$1.44 local reservation. Actual billing is outside these estimates.
- Verify the [matched inputs and receipts](../../../references/evaluation/guest-pairs.mjs) before comparing scores. Each arm requires its own request and response receipt. Reject changed observations, mismatched model or effort, stale request bytes and duplicate evidence. Record failures, unpaired measurements and unknown costs separately. Check each validated answer against the intended single control, including its presentation, method and check. Record questions and stops separately. Never execute an answer. The measurement cannot establish whole-journey generation quality.

Run the verification tests without provider access or public visits.

```sh
node --test references/evaluation/guest-pairs.test.mjs references/evaluation/score.test.mjs references/evaluation/guest.test.mjs web/provider.test.mjs
```
