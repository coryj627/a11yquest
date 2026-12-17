# AI-assisted revision trial

[Milestone 6](unfamiliar-site-authoring.md) · [Edit handling #77](https://github.com/coryj627/a11yquest/issues/77) · [Technical trial #55](https://github.com/coryj627/a11yquest/issues/55) · [Protocol](specs/guest-trials.md#reconciling-the-live-series) · [Earlier Sonnet series](guest-trials-sonnet.md)

## First attempts on 17 December 2026

**Five of seven original and edit pairs completed.** All seven originals passed all four runs. Five edits did the same. The other two edits stopped at clarification before another visit. No one answered the questions, switched to local review, corrected a request or retried a call.

| Case | Original | Edit on the trial build |
| --- | --- | --- |
| L1-link | Tide pools, 4/4 | Asked which link to open. No visit. |
| L2-search | crabs and Shore crabs, 4/4 | birds and Coastal birds, using the text title, 4/4 |
| L3-accordion | Directions, 4/4 | Station hours with visible content, 4/4 |
| L3-cart | 2 pocket lenses, 4/4 | Asked which item to change. No visit. |
| L4a-modal | Gentle then Cancel, 4/4 | Brisk then Cancel, dialog closed, 4/4 |
| L4b-cancel | Two fields then Cancel, 4/4 | Kept Pine, changed the meeting point to East gate and returned home, 4/4 |
| L4b-next | Two fields then Next, 4/4 | Changed the group to Birch and kept West pier at review, 4/4 |

The required search and cancellation pairs completed. The required direct link pair did not. **Keep #55 and Milestone 6 open.** The independent public case also remains unverified.

### Two questions from local checks

Both requests returned a structured suggestion. All 14 calls reached local review. None produced an [invalid receipt](specs/provider-requests.md#rejection-reasons).

- **Link.** The model named the new article and repeated the approved text-link method. The host required the edit itself to mention text or title, even though the link presentation was unchanged.
- **Cart.** The model supplied the requested number and the shortened plural item name together as the value. The host expected digits alone. It asked about the item before checking the name against the approved scope.

### Separate offline check after the trial

Two new regression tests use an unrelated catalog link and packing boxes. A replacement can repeat the verified presentation. A change in method still stops. A quantity can include a noun only when the entire phrase matches the one approved item and its field. A different qualifier, item or invalid count still stops.

With those checks in place, the host reprocessed the seven screened edit proposals against their saved originals in memory. The two stopped edits produced the requested new article and count. The other five proposed revisions matched the live series exactly. This check made zero transfers, visits, saves or replays. It earns no additional completed pairs. The two corrected paths still need a fresh, separately approved live evaluation.

## Measurements

All 14 requests reported `claude-sonnet-5-5` and requested medium effort. Each allowed 30 seconds and 1,024 output tokens with a local reserve of US$0.05. Estimates use the [configured rates](specs/provider-requests.md#limits-and-private-records). Actual billing was unmeasured.

| Stage | Calls | Provider wait (ms) | Input tokens | Output tokens | Estimated cost | Verified runs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 7 | 17,317 | 7,969 | 1,925 | US$0.035188 | 28 |
| Edit | 7 | 12,096 | 9,214 | 469 | US$0.023118 | 20 |
| Total | 14 | 29,413 | 17,183 | 2,394 | US$0.058306 | 48 |

Exploration took 3,071 ms including 3,004 ms of browser work. The 48 runs confirmed 188 actions plus their starting navigations. Reported execution took 11,301 ms. The 36 workspace calls and 12 ZIP checks took 46,871 ms in total. All 140 document requests matched the expected order, with 28 during exploration and 112 during runs. No drift, blocked requests, repair or replay model calls were observed.

## What changed

The [tested build](https://github.com/coryj627/a11yquest/tree/c3dc121f139ae532548e1fd3acd84a7aee4e5f20) used the [same seven cards and rubric](specs/guest-cases-v1.md) as the earlier series. The original request bodies matched the previous ones byte for byte. The [edit instructions and context](specs/ai-context.md#reviewing-an-edit) now separate what the author wants to change from approved methods and dependent results. The host checks source coverage, compares any independent local reading and requires a decision before visiting. An explicit reminder to keep a field can be checked without sharing its saved value. The model saw no live page, address, review key or evaluator answer.

This is a new technical series on a changed build. The earlier result remains one verified assisted pair out of seven. The causes of its four invalid edits remain unknown. The two series cannot isolate the contribution of the prompt, the host or model variability.

## Procedure and limits

The synthetic provider suite ran before release. The operator separately approved the disposable local fixture, including the simulated cart, and the exact request bodies for each stage. The harness used Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19. It started with an empty catalog for each case, used a fresh context per visit and reviewed each step before dispatch. The evaluator checked the resulting plan independently. Only an approved original could receive an edit.

Each admitted version had one validation, two more workspace runs and one replay from a clean ZIP with offline installation. The audit checked the parent, changes, handoff, step paths, artifact hashes, one-use permissions, run receipts and local requests. Replays had no provider access. No public case or prepared control ran in this series. The [destination restriction](https://github.com/coryj627/a11yquest/issues/78) and the independent public requirement remain open under #55. The handoff supplies evidence for later reader generation. No screen reader ran. Scripted decisions provide no measurement of active author time or independent usability under [#56](https://github.com/coryj627/a11yquest/issues/56).
