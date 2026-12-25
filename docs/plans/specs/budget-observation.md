# Startup coverage with 1.25 MiB available after shutdown

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #295](https://github.com/coryj627/a11yquest/issues/295) · [Observation](../unfamiliar-site-sessions.md#expanded-budget-after-shutdown) · [Earlier cutoff](position-observation.md) · [Worker controls](worker-budget.md)

## Decision

**Node reported a worker memory limit on the first larger script.** The seven larger inputs fit the 1.25 MiB aggregate budget. The inventory remains incomplete. The next useful comparison is whether an isolated parser can use less memory while retaining complete registration and call evidence under the same resource limits.

Keep the one-file live limit and the existing execution safeguards. The browser received no dynamic script. The diagnostic cannot establish a returned module, an interaction, an arrival or a replay result.

## Scope and acceptance criteria

1. Use one fresh disconnected browser with the original author instructions held locally. Supply only the initial document and checked startup assets. Block dynamic host reads independently of mapping status. Stop at the first interruption with no additional wait, retry, interaction or second navigation.
2. Save the stop before analysis. The [observer](../../../references/evaluation/pending-pair.mjs) consumes the frozen evidence once and requires a disconnected browser. Only the host’s post-shutdown comparison can opt into the larger budget. Earlier comparisons retain 1 MiB by default. Neither the guest nor its live predictor receives the choice or results.
3. Keep the [parser limits](bounded-startup.md) on individual files, file count, memory, time and returned data. Record only the first refusal’s category, detail and input ordinal. Discard partial results. Keep a position match separate from native route binding and inventory completeness.

## First attempt

The browser stopped during setup after 1,440 ms. All 39 startup responses were confirmed, including the checked preload. One script request was pending when the guest checked for completion. The diagnostic had deliberately withheld it. This stop provides no evidence that a file changed.

| Measurement | Finding |
| --- | --- |
| Original script inventory | 35 eligible tags, 35 handoffs and 35 receipts |
| Recognized at the original bound | 27 registrations, with a separately verified loader and seven larger files outside the inventory |
| Larger files | 1,124,818 bytes combined, 185,902 below the 1,310,720-byte ceiling |
| First larger input | 228,714 bytes, within the 256 KiB individual bound |
| Worker result | Node reported `ERR_WORKER_OUT_OF_MEMORY` on input one after 219 ms of worker time |
| Larger registrations available | Zero. Parsing stopped before the remaining six inputs. |

The one pending route had a verified browser hold and matched one live prediction. The post-shutdown comparison used only the original smaller registrations. It found 12 candidates for seven possible addresses across 16 calls. One candidate for the observed request matched its exact caller and table positions. This evidence cannot rule out competing registrations in the larger scripts.

The [earlier visit](position-observation.md) captured six pending requests and an unclassified worker failure on input six. This visit captured one. The counts describe separate cutoffs. The other five requests were unmeasured here. Equal aggregate sizes do not establish identical files, parse order or the earlier failure cause.

## Offline verification

Before the visit, two fresh disconnected rehearsals used simulated DNS and HTTPS. All seven larger inputs parsed at exactly 1.25 MiB. One extra byte stopped the second rehearsal at input seven and discarded six results. No dynamic file was read in either case.

The [regression tests](../../../references/evaluation/pending-six.test.mjs) require shutdown and single consumption, retain the original 1 MiB comparison, preserve missing holds, detect a thirteenth candidate despite six exact matches, and keep the one observed position separate from a first-input refusal. The last fixture uses an unsupported registration for a deterministic refusal. The public memory classification came from Node.

Use Node 24, Chromium and the project Playwright installation for the simulated checks.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{bounded-inventory,module-mappings,pending-origin,pending-pair,pending-six}.test.mjs
```
