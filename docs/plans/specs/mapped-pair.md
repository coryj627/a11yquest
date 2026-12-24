# Selecting one of two verified modules

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #265](https://github.com/coryj627/a11yquest/issues/265) · [Pending request evidence](pending-prediction.md) · [Single prediction control](predict-mapping.md)

## Decision

**The guest can distinguish two known alternatives when the browser makes its request.** In one controlled build a wide window requested one file and a narrow window requested another. Both reached the same destination. Each ZIP refused the other layout's file before reading it, even though the trusted inventory included both.

The selection occurs after the request. It does not count as an exact prediction in advance. The original single-prediction control still refuses the pair. No public policy, product runner, author setting or permission changed.

## What the experiment requires

The [isolated host](../../../references/evaluation/mapped-delivery.mjs) reuses the disposable guest, checked document, simulated DNS and HTTPS, Chromium request identity and separately prepared inventory from #261. The [test](../../../references/evaluation/predict-mapping.test.mjs) enables this comparison only in the disposable copy. It requires all of the following.

1. Accept exactly two supported loader calls and two candidate rows from the designated verified files. Require distinct addresses, mapping keys and module identifiers. Require two corresponding independent file digests. No skipped source or ambiguous ownership can supply the pair.
2. Freeze the choices before releasing the last input to Chromium. At the native request check document identity, the exact address, loader positions, requesting module, table, expected identifier and prior script digests. Only then may the host read the selected file. There is no speculative read of the other candidate.
3. Check the independent digest, the returned registration for that specific selection, the existing script and response checks and the native handoff before execution. The child must create the sole header link. Require the click, destination and expected heading. Carried-over cookies or storage remove the navigation.
4. Bind replay to the actual reviewed script inventory. Repeat the checks in a clean extraction, requiring a new grant, independent browser, offline dependency install, a verified archive and a verified result. The existing address check can refuse an unreviewed file even earlier than the mapping comparison.

## Results

The first comparison passed in both directions using two versions of the caller. The stronger comparison then used identical document and script bytes for both widths, 1,280 and 800 CSS pixels. It added a malformed digest control. The first such series passed all 14 checks.

| Isolated control | Result |
| --- | --- |
| Original single-prediction rule with two possible calls | No choice or child read |
| Missing or malformed digest for the unused file | No pair accepted |
| Third call, shared address or shared identifier | No pair accepted |
| Loader substitutes the other trusted address, or an unrelated caller requests a candidate | No child read |
| Different bytes or a separately pinned file with the wrong registration | No child delivery |
| Matching ZIP at the approved width | Exactly one child delivered and the click and arrival verified |
| ZIP switches to the other width | Existing address rule stopped before reading either child |
| Changed selected file or wrong destination heading | No confirmed action |

Four further series passed all 14 checks each, taking 23.8 to 24.9 seconds per series. Across those series all eight matching explorations and eight matching ZIPs completed. The 24 negative ZIPs split evenly between layout switches, changed bytes and incorrect headings. All stopped with zero confirmed actions. The 40 negative explorations also stopped.

## Limits

The [public observation](pending-prediction.md) had 16 call sites, eight skipped inputs and no returned file to check. Two remaining candidates do not prove a complete set. The app in this experiment had a trusted release prepared independently of the guest. Neither the page nor the model can supply that authority. An unknown public site still needs a way to verify the file independently. No public site, provider API or human session was used here.

## Reproduce offline

Use Node 24, installed Playwright and Chromium, and a populated offline npm cache.

```sh
for sample in 1 2 3 4; do
  A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='bounded pair|a pair requires' references/evaluation/predict-mapping.test.mjs || exit 1
done
```
