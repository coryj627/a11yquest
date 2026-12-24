# Mapping a pending request

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #263](https://github.com/coryj627/a11yquest/issues/263) · [New guest observation](../unfamiliar-site-sessions.md#mapping-a-pending-request) · [Previous prediction trial](predict-mapping.md)

## Decision

**One of two candidates matched the request.** The earlier scripts identified an exact file and expected module for each candidate. Chromium's request and the positions of the calling code established which one it requested. The observer could not make a unique choice beforehand. It saw no response, so the actual registration and contents remain unknown.

Keep public delivery blocked. This measurement cannot establish file integrity, authority to execute either candidate or whether the interaction would succeed. It does not change the single-choice rule of the isolated delivery test.

## What changed

[The first observation](../unfamiliar-site-sessions.md#prediction-before-delivery) required a response withheld at the source check. A pending connection produced no measurement. The [revised observer](../../../references/evaluation/predict-mapping.mjs) uses the existing [per-request progress events](pending-origin.md) to capture each outstanding script separately at the existing cutoff. Only evaluation copies include the observer.

- Keep the immutable candidate set available at the first route or native stack event for that address. Later inputs cannot fill in a missing prediction. Earlier scripts supply the candidate pairs. Neither the address requested nor the stack is an input to the predictor.
- Require the same active document, a unique stack, an outstanding script request and no delivery or observed body for a pending sample. Missing or conflicting evidence remains unmeasured. Compare each sample after the stop.
- Check the [mapping and caller](../../../references/evaluation/module-mappings.mjs) independently of any response. Require exact browser positions, the same three verified scripts, matching content hashes, the literal key, path and expected module. Compare at most eight candidates for the observed address. A match within a set cannot turn into a unique prediction.
- Only a separately captured response can establish a registration. Keep that result absent for pending requests. Even a matching registration would still require independent verification of the file for the [isolated delivery experiment](predict-mapping.md).

## One new guest

The [header observation](../unfamiliar-site-sessions.md#mapping-a-pending-request) stopped during connection. No additional wait, request, permission, model transfer or public replay was introduced. The first attempt remains a separate observation.

| Measurement at the request | Count |
| --- | ---: |
| Startup scripts recognized by the bounded registration reader | 27 |
| Other startup inputs the reader skipped | 8 |
| Loader call sites considered | 16 |
| Supported single-file mappings | 7 |
| Candidate pairs before observing the request | 2 |
| Exact address matches | 1 |
| Matches including expected module, caller, table and browser positions | 1 |

The skipped files and multiple calls preclude a unique prediction even if only one candidate happens to match the observed address. This measurement does not identify the earlier pending request.

## Verification

The [test cases](../../../references/evaluation/predict-mapping.test.mjs) hold simulated connections and responses without changing the browser cutoff. The first overlapping case expected a completed local write. The mock records dispatch but never emits the write completion event. The assertion now checks dispatch. No transport or application behavior changed.

| Control | Required result |
| --- | --- |
| Connection still opening | Candidate matches. Registration unknown |
| Two outstanding requests | Two separate records. Only one matches |
| Missing verified caller or different address | No established mapping |
| Two possible calls | One matches the observation. Prediction stays nonunique |
| Different identifier in the response, including one belonging to a sibling candidate at the same address | Request matches. Candidate-specific registration check fails |
| Late input or stack, duplicate stack, delivery, changed document or existing body | No reconstructed match |

Four series passed 23 checks each in 22.0 to 23.3 seconds per series. Eight matching ZIPs completed and 28 negative ZIPs stopped. A subsequent review added the shared-address control and explicit per-candidate response comparisons. The expanded series passed all 24 checks. The same series checks the controlled delivery path with separate authorizations and clean ZIP extractions. Only the synthetic app with a unique prediction and independent inventory can deliver the experimental file. No production runner or public guest policy changed.

Use Node 24, Playwright, Chromium and a populated offline npm cache.

```sh
for sample in 1 2 3 4; do
  A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/predict-mapping.test.mjs || exit 1
done
```
