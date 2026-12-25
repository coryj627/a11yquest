# Checking separate modules in one script

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #283](https://github.com/coryj627/a11yquest/issues/283) · [Individual requests](pending-six.md) · [Isolated concurrency](six-dependencies.md) · [First-visit fingerprints](first-visit.md)

## Decision

**Feasible for the synthetic module format with a separate loader.** In a fresh browser the guest distinguished the caller from the mapping function even though both came from one script. It repeated the checks in a separately extracted ZIP. This establishes a relationship between identifiable pieces of code. Both still come from one publisher and share a fingerprint. The result cannot establish independent trust in the contents, prove runtime argument values or identify which file arrangement occurred in the [earlier public observations](../unfamiliar-site-sessions.md#individual-pending-requests).

Keep the live limit at one dynamic file and the existing three-source rule for live work. This comparison changed only evaluation code. It used a fixed synthetic origin with simulated DNS and HTTPS. No public page, participant session or model transfer occurred. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

## Acceptance criteria and checks

1. **Predict before a request.** Chromium supplies positions in executing scripts. It does not identify the owner of a module registration. The [predictor](../../../references/evaluation/predict-mapping.mjs) uses the existing Playwright parser to read supported registrations from checked startup bytes. For a shared script it records two distinct module keys and the exact source offsets of the call and load operations. Each receiver must resolve to the parameter of one unique registered function. A literal lookup must select one literal file and one continuation ID. The prediction also binds the source digest. The requested address and returned file cannot supply those inputs.
2. **Check the observed call before reading.** The [isolated mode](../../../references/evaluation/first-visit.mjs) retains the paired preload, same-document native hold and initial group of up to six distinct requests. Each uses its own prediction snapshot at the browser event. All must match the same startup evidence. Count every eligible external startup tag against the unique declared handoffs. Only the separately checked loader may fall outside the supported registration inventory.
3. **Resolve both positions independently.** The [mapping check](../../../references/evaluation/module-mappings.mjs) checks the parser origin, browser script identity, address and source digest. The loader needs its own script and digest, including its insertion, dispatch and return positions. The caller and mapping frames must identify the same other script for a shared prediction. Resolve each exact browser position again against that script. Require distinct registered functions, literal keys, the expected receiver bindings, mapping expression, path, continuation and both predicted offsets. Ordinary three-file requests retain their original checks.
4. **Verify before delivery and again on replay.** Require exactly the expected child registration. Pin the selected mapping, including both offsets, in the child fingerprint along with the existing response checks. A fresh ZIP repeats the checks with its own browser evidence and exact approved file set, addresses, bytes, literal media types and dispositions. Each browser must independently confirm the header click, intended destination and visible heading. A verified sibling may already have been released when a different file fails.

## What happened

The initial controls reproduced the refusal under the original one-file and isolated concurrent modes. Both stopped before a dynamic read for a single shared row. In the initial mixed case only the separately mapped child reached a read. No child reached the browser. The first implementation then completed both journeys and the first 16 disconnected checks.

An additional negative control exposed a gap. A different startup script registered a key twice. The parser skipped that entire file and the trial completed despite the competing registration. The experiment now refuses an incomplete inventory before a dynamic read. The fixture starts from the separate loader after the original tags run. Its paired preload and all other external startup scripts must be readable registrations. The first preload control overwrote the running table and stopped with a script error. Duplicating the pending child key instead kept the call intact and demonstrated the intended ownership refusal. The loader remains a separately checked input. The experiment cannot rule out arbitrary side effects inside it.

The first corrected disconnected series used 26 new browser containers in 41.1 seconds, including offline installs. Each extraction verified the archive and inventory and required a fresh one-use grant. Times below are reported browser work in that series.

| Synthetic case | Exploration | Fresh ZIP |
| --- | --- | --- |
| One shared row | Completed in 653 ms, 7 confirmed responses | Completed in 466 ms, 7 confirmed responses |
| One separate row and five shared rows | Completed in 618 ms, 12 confirmed responses, six in flight | Completed in 463 ms with reversed request order, 12 confirmed responses |
| Same six files after refusals | Existing approval retained | Completed in 692 ms with immediate replies |

The two controls and 13 negative explorations stopped. The six negative ZIPs confirmed zero actions.

| Variation | Observed boundary |
| --- | --- |
| Multiple keys for one function, a duplicate key or owner, a preexisting child key or a duplicate call | No child read |
| Unreadable competing registration in a regular script or the paired preload | No child read |
| Shadowed receiver, caller inside the loader or a different mapping for the same path | No child read |
| Wrong or extra child registration | Response withheld before delivery |
| One byte appended separately to the loader, shared file or child | Replay withheld the changed file before delivery |
| Same address requested through a computed key | Replay refused that read |
| Redirected click or hidden heading with unchanged files | Replay refused the unexpected navigation or failed to establish arrival |

The [position controls](../../../references/evaluation/module-mappings.test.mjs) also changed each predicted field and each relevant browser position separately. Missing evidence, a changed field or a shifted position could not qualify a shared mapping.

## Reproduction

Use Node 24, the project Playwright install and a populated offline package cache. The [browser cases](../../../references/evaluation/six-dependencies.test.mjs) use simulated transport. For the disconnected series use the [bound launcher](../../../references/evaluation/isolated-launch.mjs) with the existing local image and reviewed profile described in the [concurrency experiment](six-dependencies.md).

```sh
node --test --test-name-pattern='shared modules' references/evaluation/module-mappings.test.mjs
A11YQUEST_VERIFY_INSTALL=1 A11YQUEST_TEST_SECCOMP="${A11YQUEST_TEST_SECCOMP:?Set the reviewed profile path}" \
  node --test --test-name-pattern='shared modules' references/evaluation/six-dependencies.test.mjs
```
