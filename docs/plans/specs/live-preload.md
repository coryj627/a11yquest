# Live header trial with one paired preload

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #275](https://github.com/coryj627/a11yquest/issues/275) · [First attempt](../unfamiliar-site-sessions.md#verified-preload-and-pending-scripts) · [Offline comparison](paired-preload.md)

## Decision

**The public browser received the paired preload. The header action remains unverified.** One dynamic request matched a candidate independently of the preloaded script. When page setup ended, more than one external script check was outstanding. The guest stopped before the host dispatched the dynamic request. There is no evidence that a longer wait would suffice or that any other request was eligible.

## Scope

Use the first instruction exactly as authored. Require the sole requested link in header navigation, the click, its same-origin destination and the requested heading. Stop on the first unresolved check. Only a confirmed result can lead to an independent ZIP extraction with a new authorization, fresh browser and matching response fingerprints.

The [private launcher binding](../../../references/evaluation/isolated-launch.mjs) applied to the visit and the offline ZIP rehearsal. Chromium had no network route, persistent profile or host mount. The host retained control of origin, addresses, connections, response checks, limits and delivery. The private test copy could use one reviewed origin. The [checked-in guest](../../../references/evaluation/first-visit.mjs) still requires the synthetic origin and simulated transport.

The one permitted preload needed an exact original declaration, one eligible hint, native request identity and an independently checked response. Its preload attribution remained unchanged. The [mapping check](../../../references/evaluation/module-mappings.mjs) requires parser evidence for the loader, table and calling code. A matching request alone cannot prove a file's registration or integrity.

## Evidence at the stop

| Observation | Interpretation |
| --- | --- |
| 39 host dispatches, 39 handoffs and 39 native confirmations | The document, three stylesheets and 35 declared scripts account for the entire set. The matching preload was among the confirmations. |
| 40 native response holds | One additional browser response was held. A hold does not mean a host request was sent. |
| 2 candidates, 14 unresolved calls, 1 matched request | Earlier verified scripts and the browser's calling positions agreed on an address and expected module. No dynamic response was delivered. |
| Multiple pending script checks | The [script ledger](../../../skills/a11yquest-playwright/scripts/script-media.mjs) opens a check before the [native hold](../../../references/evaluation/native-responses.mjs). The hold count cannot tell us how many routes were pending. |
| 0 confirmed actions | No public journey or ZIP was created. No inference about keyboard or reader accessibility is possible. |

The host counts a dispatch when it calls `req.end()` on a verified connection. That count cannot establish whether an uncompleted connection started or what the server received. A pending script can also be waiting for browser evidence. An outstanding entry is insufficient to identify the second candidate or authorize another resource.

## Controls and reproduction

The [tests](../../../references/evaluation/first-visit.test.mjs) distinguish a preload at the loader, table or caller position from an independently mapped request. The position describes a failed check. It does not prove the script performed that role. The tests also distinguish response handoff from receipt and reject missing attribution, an unchecked response, changed files and ambiguous declarations.

The synthetic rehearsal used the original first instruction with a local example. Both the disconnected exploration and separate ZIP verified the action and destination with eight confirmed responses each. No synthetic result counts as public progress. No production runner, existing export or authorization changed.

Use Node 24, Chromium, Playwright and a populated offline npm cache. For the container comparison follow the [profile and pinned image instructions](isolated-browser.md#reproduce).

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='paired preload' references/evaluation/first-visit.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='one paired preload' references/evaluation/isolated-browser.trial.mjs
```
