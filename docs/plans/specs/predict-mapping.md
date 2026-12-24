# Predicting a dynamic file before a browser request

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #261](https://github.com/coryj627/a11yquest/issues/261) · [Public visit](../unfamiliar-site-sessions.md#prediction-before-delivery) · [Previous mapping check](module-mappings.md)

## Decision

**An isolated app with a known release could predict one exact file and module before Chromium requested it.** A separate file digest and browser observations were necessary before delivery. The verified module created the only link the guest could use. Each fresh ZIP repeated that work and verified the destination.

The public result is **unmeasured**. The guest stopped during connection with no response available for comparison. The earlier association in #259 used the actual request. It cannot establish a prediction on this visit.

Keep the public source rule. The experiment supplies no independent authority for an unknown public file. Matching a module identifier alone allows changed code. Even an exact file match cannot prove which elements consume a shared request or that a loader used its argument. There is no change to production exploration, approvals, generated runners or existing exports.

## How the test separates prediction from permission

1. Before the visit, build a trusted inventory from the controlled application. Keep digests of its original document, four startup scripts and the expected child, indexed by hashes of exact addresses. Give the simulated server an independent copy. The inventory can differ from its responses.
2. Pass only the start origin and the two verified registration scripts to the [predictor](../../../references/evaluation/predict-mapping.mjs). The controlled build identifies these inputs in advance. The predictor receives no request, stack, viewport, child bytes or file inventory. Use Playwright's bundled parser and the [existing registration and mapping checks](../../../references/evaluation/module-mappings.mjs) without running a factory. The supported layout assumes a fixed deployment prefix.
3. A literal lookup from one uniquely named module selects one mapping key. Its single-file load and continuation supply the exact address and numeric identifier. Freeze those values, the requesting module, key and both source digests. Keep the second unused row. Multiple calls, duplicate keys, incomplete inputs and unsupported sources cannot authorize a choice. The scope is the recognized syntax in bounded inputs, up to 64 scripts and 64 KiB each.
4. Require the prediction before releasing the final required input and before the native child request. Require the exact predicted address, its own inventory entry and the same document before reading it. Use [Chromium's request identity](concurrent-build.md) to associate the held route and delivery. Require the original type, disposition, source, network and execution checks for startup files.
5. Only the [disposable test guest](../../../references/evaluation/mapped-delivery.mjs) can substitute a separate source check for one otherwise undeclared script. Require mocked DNS and HTTPS, the fixed synthetic origin, an unchanged document, a missing declaration and a single use. Verify the child's bytes against the independent digest. Compare the actual loader, table and requester positions and browser hashes with the prediction. Require exactly the predicted registration. Release only after all checks and retain the normal receipt and replay checks.
6. Require the header link, its click and the expected destination and heading. Storage or cookies carried into the app remove the navigation. Require zero lookups during preview, a spent exploration grant to fail and every extraction to reject launch without fresh authorization. No source files, forecast or prior positive decision supply the replay result. The lab runner carries the trusted inventory and verifier. Only the test transport supplies the simulated app.

The [passive measurement](../unfamiliar-site-sessions.md#prediction-before-delivery) has no release inventory. It examines eligible declared files before fulfillment, snapshots candidates at the earlier route or browser request observation and compares them only after a source refusal. A match among multiple candidates is coverage only. A pending connection exposed a limit of this observer. It cannot score a request without a withheld response. There was no retry, additional wait or model call.

## Isolated results

The first minimal exploration and ZIP completed. The expanded controls also passed. Each successful run recorded the same order, from prediction through release of the final input, native request, independent byte check, browser and registration match, and child delivery.

| Control | Result |
| --- | --- |
| Same app under ordinary policy | Source missing. No delivery or approval |
| Two branches, computed key, wrong requested address or missing independent file record | No child read |
| Changed child with the same registration | Read and withheld before accepting its bytes |
| Trusted file with a different module, or insertion by an unrelated caller | Bytes matched. Association failed and the child stayed withheld |
| Attachment disposition | Blocked by existing response policy |
| Correct registration with an empty module | Delivery succeeded. The requested link was missing, so the journey stopped |
| Passive observation of the synthetic app | One matching candidate. Two unsupported startup files prevented a unique prediction |

The [offline series](../../../references/evaluation/predict-mapping.test.mjs) uses a fresh workspace and browser for exploration. Each extraction verifies the same archive digest and inventory, installs pinned dependencies offline and receives a separate one-use grant. Each series has two matching ZIPs and seven negative ZIPs. A changed caller, table or child, an unreviewed script address and private DNS each stopped before child delivery. Redirecting the click stopped before reading another page. A different destination heading failed the arrival check. No interrupted replay confirmed an action.

Four consecutive series passed all 15 checks each, taking 20.6 to 23.6 seconds per series. All eight matching ZIPs completed. All 28 negative ZIPs stopped. These are controlled results from one synthetic app.

## Reproduce offline

Use Node 24, installed Chromium and Playwright, and a populated offline npm cache. No public visits or model access are needed.

```sh
for sample in 1 2 3 4; do
  A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/predict-mapping.test.mjs || exit 1
done
```
