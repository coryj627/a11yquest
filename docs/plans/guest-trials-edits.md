# AI-assisted revision trial

[Milestone 6](unfamiliar-site-authoring.md) · [Edit handling #77](https://github.com/coryj627/a11yquest/issues/77) · [Technical trial #55](https://github.com/coryj627/a11yquest/issues/55) · [Protocol](specs/guest-trials.md#reconciling-the-live-series) · [Earlier Sonnet series](guest-trials-sonnet.md)

## Live direct link pair on 18 December 2026

**Tide pools and the Dune grasses revision each passed the first validation and three independent replays, including a clean ZIP.** This was a fresh L1-link trial on [build `115cc0d`](https://github.com/coryj627/a11yquest/tree/115cc0d86ec70035da17c29c3fda0d5aa5daf08e). The [17 December seven-case result](#first-attempts-on-17-december-2026) stays at five completed pairs. Only the direct link case ran in this live follow-up.

The original request was “Follow the Tide pools link. Stop when the article opens.” The edit was “Open the Dune grasses article instead.” The original task and context were unchanged from the previous trial. Its system instructions and response format had changed. The edit request body matched the prior edit byte for byte. It included the approved text link, stopping rule and restrictions. Neither request included a live page, site address or evaluator answers.

Both edit interpretations identified the same article and text-link method. On 17 December, the app asked for clarification because the edit omitted an explicit method. This time the [revision check](specs/ai-context.md#reviewing-an-edit) accepted the method inherited from the approved step. The browser verified the exact text link, destination and matching article heading before each save. The revision retained its parent, journey identity, step path and rule to stop on arrival. No question, correction, intervention, retry, fallback or repair was needed.

### Direct link measurements

| Stage | Provider wait | Input tokens | Output tokens | Estimated cost | Exploration | Browser work within exploration | Save |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 2,174 ms | 1,403 | 74 | US$0.003546 | 238 ms | 232 ms | 3 ms |
| Edit | 2,456 ms | 1,252 | 50 | US$0.003004 | 149 ms | 140 ms | 3 ms |

Both separately approved calls requested medium effort and returned `claude-sonnet-5-5`. Each had a 30-second timeout, a 16,384-token input budget, a 1,024-token output limit and US$0.05 reserved locally. Total provider wait was 4,630 ms. The [configured rates](specs/provider-requests.md#limits-and-private-records) give an estimate of **US$0.006550**. Actual billing and active author time were unmeasured.

| Fresh guest run | Original runner time | Original wall time | Edit runner time | Edit wall time |
| --- | ---: | ---: | ---: | ---: |
| First validation | 116 ms | 716 ms | 88 ms | 711 ms |
| Workspace replay 1 | 97 ms | 665 ms | 87 ms | 682 ms |
| Workspace replay 2 | 90 ms | 662 ms | 83 ms | 664 ms |
| Clean ZIP replay | 90 ms | 1,012 ms | 90 ms | 1,154 ms |

Setup took 178 ms on Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19. The clean checkout used the [frozen fixture](specs/guest-cases-v1.md), an empty catalog and isolated loopback transport. The two explorations and eight runs each issued two commands and two local requests. No requests were blocked. Every run confirmed its one requested action with no drift or unreached steps. No replay used a model.

The [audit](specs/guest-trials.md#reconciling-the-live-series) reconciled both approved requests, provider receipts, candidate and compiled routes, run grants, script hashes, ZIPs and all 20 local requests. Each extracted project installed offline from its lockfile and refused an unapproved run before replay. Both local reader handoffs matched their versions. No screen reader ran.

### Technical decision for #55

The [technical criteria](specs/unfamiliar-site-authoring.md#technical-trial) are met. Each successful pair below has its own original, linked edit and four runs per version on one build. The table identifies the evidence used for each case. The trials ran on different builds, so there is no new seven-case score.

| Case | Assisted seven-case trial on 17 December | Later evidence |
| --- | --- | --- |
| L1-link | Original 4/4. Edit stopped at clarification. | Both 4/4 in this new series. |
| L2-search | Both 4/4, including the requested text titles. | No new trial. |
| L3-accordion | Both 4/4. | No new trial. |
| L3-cart | Original 4/4. Edit stopped at clarification. | [Offline interpretation only](#separate-offline-check-after-the-trial). Live edit remains unverified. |
| L4a-modal | Both 4/4 through dialog closure. | No new trial. |
| L4b-cancel | Both 4/4 through return home. | No new trial. |
| L4b-next | Both 4/4 through form review. | No new trial. |

The [independent public pair](guest-trials-public.md#h1-original-and-edit-both-completed) passed all eight runs separately. It reused the checked original interpretation and used local edit review. The [two prepared controls](guest-trials-sonnet.md#public-case-and-prepared-controls) remain separate regression checks. The [initial local results](guest-trials.md) and [first live comparison](guest-trials-sonnet.md) retain their original failures and denominators.

Close [#55](https://github.com/coryj627/a11yquest/issues/55) and keep Milestone 6 open. Scripted approvals leave independent usability unmeasured. [#56](https://github.com/coryj627/a11yquest/issues/56) covers the keyboard and screen reader author sessions.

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

The required search and cancellation pairs completed. The required direct link pair did not. At that point #55 and Milestone 6 remained open. Independent public completion was also unverified.

### Two questions from local checks

Both requests returned a structured suggestion. All 14 calls reached local review. None produced an [invalid receipt](specs/provider-requests.md#rejection-reasons).

- **Link.** The model named the new article and repeated the approved text-link method. The host required the edit itself to mention text or title, even though the link presentation was unchanged.
- **Cart.** The model supplied the requested number and the shortened plural item name together as the value. The host expected digits alone. It asked about the item before checking the name against the approved scope.

### Separate offline check after the trial

Two new regression tests use an unrelated catalog link and packing boxes. A replacement can repeat the verified presentation. A change in method still stops. A quantity can include a noun only when the entire phrase matches the one approved item and its field. A different qualifier, item or invalid count still stops.

With those checks in place, the host reprocessed the seven screened edit proposals against their saved originals in memory. The two stopped edits produced the requested new article and count. The other five proposed revisions matched the live series exactly. This check made zero transfers, visits, saves or replays. It earns no additional completed pairs. The [new direct link trial](#live-direct-link-pair-on-18-december-2026) followed separately. The cart edit still lacks live confirmation.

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

Each admitted version had one validation, two more workspace runs and one replay from a clean ZIP with offline installation. The audit checked the parent, changes, handoff, step paths, artifact hashes, one-use permissions, run receipts and local requests. Replays had no provider access. No public case or prepared control ran in this series. The [destination restriction](https://github.com/coryj627/a11yquest/issues/78) and independent public requirement were still open at the end of this trial. The handoff supplies evidence for later reader generation. No screen reader ran. Scripted decisions provide no measurement of active author time or independent usability under [#56](https://github.com/coryj627/a11yquest/issues/56).
