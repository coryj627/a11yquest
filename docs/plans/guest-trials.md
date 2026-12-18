# Guest journeys on unfamiliar sites

[Milestone 6](unfamiliar-site-authoring.md) · [Issue #55](https://github.com/coryj627/a11yquest/issues/55) · [Trial procedure](specs/guest-trials.md) · [Frozen cases](specs/guest-cases-v1.md)

The [technical decision for #55](guest-trials-edits.md#technical-decision-for-55) summarizes the evidence for all seven cases and the separate public trial. The [17 December Sonnet 5.5 evaluation](guest-trials-sonnet.md) reports live interpretations and local review on the same build. This page preserves the initial trial and scripted development checks.

**Three of seven local journeys completed with an edit in the initial trial.** The app handled direct navigation, search by text title and cancellation in a dialog. Every admitted version completed the first validation and three independent replays. The other four requests stopped before the app opened a browser. The independent public trial was pending on this build.

## What the app understood

The trial used [the merged #54 build](https://github.com/coryj627/a11yquest/tree/4b70b641e80e5d53500312f7de541642aa41fd79) on 16 December 2026. The host called the same workspace actions as the local web interface. It provided a fresh guest browser and an empty site catalog. Only the address and ordinary request entered discovery. The evaluator checked each completed proposal separately before scripted approval. The authoring path received no reference script, selectors, answer key or repair.

| Frozen local case | First outcome | Ordinary edit | Validation and replays |
|---|---|---|---|
| L1-link | Followed Tide pools from home and checked the article | Dune grasses | 4/4 original and 4/4 edit |
| L2-search | Entered crabs, used Search, checked results, followed the Shore crabs text title and verified the guide | birds and Coastal birds | 4/4 original and 4/4 edit |
| L3-accordion | Could not interpret stopping when directions appear | No saved original | No visit or run |
| L3-cart | Could not interpret stopping at the updated cart | No saved original | No visit or run |
| L4a-modal | Opened the menu, Walks and Walk options. Changed Pace from Steady to Gentle, verified the value, chose Cancel and verified closure | Brisk | 4/4 original and 4/4 edit |
| L4b-cancel | Could not interpret stopping on return home | No saved original | No visit or run |
| L4b-next | Could not interpret stopping at review | No saved original | No visit or run |

All four interrupted previews reported an unsupported stop. **Every requested action remained unreached** on those four cases. The private previews also showed that quantity and add-to-cart were parsed together, and both visit forms treated two fields as one. Recognizing the stop alone would leave those instructions unresolved. These results describe the #54 build. They do not establish defects on the test site.

The search title and picture shared an address. Both revisions used the text link. The modal never applied the selection. The original and edit in each series kept the same step IDs, restrictions, sequence list and endpoint rule. The six local handoffs matched the selected revisions and reported no available reader script. No virtual or native reader assessment was attempted.

## Reconciled local measurements

Each row represents one unchanged saved version. Times are milliseconds. Exploration runs from entering the brief or edit through the candidate. The four Playwright times come from the ordered execution reports. The last run used a clean ZIP extraction and its own permission.

| Case | Version | Exploration | Save | Validation | Replay 1 | Replay 2 | ZIP replay | Steps confirmed each run |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| L1-link | Original | 275 | 3 | 90 | 118 | 95 | 90 | 1/1 |
| L1-link | Edit | 131 | 3 | 93 | 91 | 95 | 92 | 1/1 |
| L2-search | Original | 191 | 3 | 165 | 175 | 178 | 178 | 3/3 |
| L2-search | Edit | 198 | 4 | 171 | 172 | 164 | 176 | 3/3 |
| L4a-modal | Original | 282 | 2 | 286 | 247 | 283 | 259 | 5/5 |
| L4a-modal | Edit | 279 | 4 | 280 | 261 | 258 | 256 | 5/5 |

- **Setup and waits.** Node 24.19.0, Playwright Test 1.66.0 and Chromium 160.0.8195.19. Starting the local fixture and browser took 179 ms on the prepared host. The six explorations took 1,356 ms including 1,334 ms of browser work. The four stopped previews each took less than 1 ms. The 24 run reports totalled 4,273 ms. Wall time for the 18 workspace run calls was 13,843 ms. The six isolated ZIP checks took 7,221 ms including offline installs, refusal without permission and fresh runs. These timings exclude host provisioning, ZIP production and manual evaluation.
- **Traffic and evidence.** The fixture recorded 14 requests during exploration and 56 across the 24 runs. All 72 requested actions were confirmed, plus 24 starting navigations. No execution had blocked requests, an interruption or unreached steps. Each report matched its consumed grant, review key, script digest, environment and ordered evidence. Each ZIP matched its preview, selected definition and script. None inherited permission.
- **Human and model input.** There were zero clarifications, manual corrections, retries, repairs or observed changes between runs. The app made zero model calls at zero provider cost. Active author time was unmeasured because these were scripted reviews. Independent use belongs to [#56](https://github.com/coryj627/a11yquest/issues/56).

## Independent site and prepared controls

| Case | Scope | Evidence for this build |
|---|---|---|
| H1 | Reserved public link and its edit | Reservation digest verified. No trial visit yet. |
| Story pitch | Prepared control through Cancel | Preview checked. No test run yet. |
| Books to Scrape | Prepared control through the text title | Preview checked. No test run yet. |

The [earlier availability and control checks](specs/guest-cases-v1.md#verification-and-later-reporting) do not count toward this build. H1 remains private and outside the fixture denominator.

## How to interpret the AI results

This build used local rules for these seven briefs. The optional provider could suggest a first control or help with a choice on an observed page. It never saw the four briefs that stopped before a visit. **The trial did not measure how well a model could interpret those briefs.** Counting model calls describes cost and involvement. It does not measure authoring quality.

The proposed comparison of Sonnet 4.6 and 5.5 was retired before any requests were sent. Neither model was measured in that initial trial. The [current model decision](https://github.com/coryj627/a11yquest/issues/67) selects Sonnet 5.5 at medium effort. It does not rely on a result from this trial.

The [follow-up procedure](specs/guest-trials.md#ai-assisted-authoring) keeps these first attempts separate from live measurements.

## Scripted outcome checks

On 17 December 2026, [#70](https://github.com/coryj627/a11yquest/issues/70) checked the host with [scripted interpretations](../../references/evaluation/interpretations.mjs) for the same seven local cases. The test supplied the interpretation and approval decisions. The browser had to find the controls and verify each result. The evaluator checked the candidate and compiled plan against the unchanged rubric. This measures how the host handles a supplied interpretation. Live Sonnet 5.5 fidelity, cost and author effort remain unmeasured.

| Local case | Original result | Original runs | Revised result | Revision runs |
|---|---|---|---|---|
| L1-link | Tide pools | 4/4 | Dune grasses | 4/4 |
| L2-search | crabs and the Shore crabs text title | 4/4 | birds and the Coastal birds text title | 4/4 |
| L3-accordion | Directions and visible content | 4/4 | Station hours and visible content | 4/4 |
| L3-cart | 2 pocket lenses in the disposable cart | 4/4 | 3 pocket lenses | 4/4 |
| L4a-modal | Gentle, then dialog closed | 4/4 | Brisk, then dialog closed | 4/4 |
| L4b-cancel | Pine and West pier, then home | 4/4 | Pine and East gate, then home | 4/4 |
| L4b-next | Review of Pine and West pier | 4/4 | Review of Birch and West pier | 4/4 |

The [extended development check](specs/guest-trials.md#scripted-verification) completed 28 original and 28 revision runs, including 14 clean ZIP runs. Each version had one validation, two more workspace runs and one extracted ZIP replay. All ran independently without model calls. The cart simulation had separate permission. No checkout, form submission, public visit, live provider transfer or screen reader run took place. These development checks are separate from both the first trial and the live series.

## Milestone decision

**Keep Milestone 6 open.** The three required local routes meet the technical threshold using L4a-modal for cancellation. L4b-cancel stopped before a visit in the initial trial. The [later trial](guest-trials-sonnet.md) completed both prepared controls and measured assisted authoring. Independent public completion and [independent author sessions](https://github.com/coryj627/a11yquest/issues/56) remain outstanding.
