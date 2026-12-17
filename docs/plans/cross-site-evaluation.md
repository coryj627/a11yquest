# Cross-site authoring, editing and replay

[Issue #15](https://github.com/coryj627/a11yquest/issues/15) · [End-to-end authoring](https://github.com/coryj627/a11yquest/milestone/4) · [Delivery register](README.md) · [Trial specification](specs/cross-site-evaluation.md) · [Screened measurements](../../references/evaluation/metrics.json)

**Sonnet 5.5 produced both new journeys and the edit without technical correction. Sonnet 4.6 needed help on both new journeys.** After those corrections, all 24 browser runs completed. Guidepup Virtual Screen Reader completed the catalog route but stopped at Topic on every pitch attempt.

This trial retained Sonnet 4.6 as its baseline. The [later product decision](a11yquest-charter.md#ai-and-evidence) selects Sonnet 5.5 at medium effort for new work. The first-draft difference is worth checking on more tasks. Two original proposals per model and one small edit cannot establish a general success rate or justify a default change.

## What was tested

The [public briefs](../../references/evaluation/briefs.json) describe two sites and one ordinary edit. The host collected the rendered controls first. Neither the site source nor the evaluator's criteria, answers, private reports or approvals went to the models.

| Case | Required route | What would invalidate it |
|---|---|---|
| Original | On [ILoveThunderStorms](https://ilovethunderstorms.com/), open the story pitch dialog, change Topic to Media request, use Cancel and stop at closure. | Unchanged selection, Close in place of Cancel, or submission |
| Edit | “Same steps, but change Topic to Product question instead.” | Any other change to the route, data, methods, prohibition or stop |
| Unfamiliar site | From [Books to Scrape](https://books.toscrape.com/), follow Travel, then the text link “A Year in Provence ...” to the detail page. | Using the cover link, jumping directly to the book or adding to the basket |

A separate exploration first found two identically named links for another book. It stopped before activating either. The selected title has distinguishable cover and text links. Both reach the same destination, making the actual control essential to scoring. The case was frozen before either model saw it.

## Author effort and setup

One author reported **94 seconds** of active reading and decision time for a single set of three plain-language plan summaries. All three were approved. No changes, stops or task clarifications were recorded. This is one aggregate timed review. Brief writing, setup and troubleshooting were outside the stopwatch. The host supplied the briefs, technical setup, screened observations, validation and execution permissions. The [independent keyboard and screen reader study](https://github.com/coryj627/a11yquest/issues/17) remains separate.

The technical runs used scripted review records and separate execution permissions. The human review covered the common routes, without timing each model independently. It cannot establish that someone can author, revise and export a journey unassisted.

Setup on the prepared host took **386 ms** for a clean cached install of the locked Playwright Test dependencies (199 ms) and a browser launch and close (187 ms). This excludes provisioning Node, Chromium and model access. The reference inspection took 814 ms. The three catalog inspections took 786, 632 and 793 ms. These times measure page work. The initial CLI wrapper cache miss and browser startup failures were resolved with the installed CLI and pinned headless shell. The first virtual harness import loaded two Playwright copies and failed before visiting a site. Using the reference installation alone resolved it. Operator troubleshooting time was not measured.

## Model results

Trials used Claude Code 2.1.347 through an existing authenticated session, one fresh tool-free request per task at medium effort. The CLI returned `claude-sonnet-4-6` and [`claude-sonnet-5-5`](https://platform.claude.com/docs/en/models/sonnet-5-5/whats-new-sonnet-5-5) in their respective usage records. Both arms used the same [proposal](../../references/evaluation/proposal.md) and [revision](../../references/evaluation/revision.md) instructions derived from the skills at [the merged #14 revision](https://github.com/coryj627/a11yquest/tree/c163802700df35479503ae51f5f99ad3ef3af29f/skills). Each saw its own original variable name in the edit. The baseline ran first. The matched arm followed the baseline measurements and timed review.

| Model | New proposals usable as returned | Edit usable as returned | Host corrections | Three calls, wall time | Local generation | Estimated list cost |
|---|---:|---:|---:|---:|---:|---:|
| Sonnet 4.6 | 0/2 | 1/1 | 7 | 12.303 s | 95 ms | $0.030126 |
| Sonnet 5.5 | 2/2 | 1/1 | 0 | 13.757 s | 104 ms | $0.035153 |

The 5.5 calls took 1.454 seconds more in total and their reported estimate was about half a cent higher. Each estimate sums CLI-reported list costs. Actual charges were not measured. Cache use and call order differed. Per-call process, CLI and API times overlap. Do not add them together. Generation includes local validation and writing each test. The table excludes time spent correcting proposals.

- **4.6 original.** JSON parsing stopped at one extra brace. After its removal, the empty sequence list was missing and two dialog scopes were nested inside control records. The host restored the empty list and moved each scope to its step. Four changes in one assisted draft.
- **4.6 catalog.** The empty sequence list and both visible transition checks were missing. The host added the list and bound the two headings already named in the outcomes. Three changes in one assisted draft.
- **5.5 originals.** Both first responses compiled and passed the route and meaning checks as supplied. Neither model needed an author clarification.
- **Both edits.** Each proposed the correct existing variable and new value unaided. The host applied that patch to the admitted original, updated the matching task text and linked revision 2 to revision 1. The 4.6 edit therefore depended on its corrected original. Both originals stayed intact.

The admitted journeys missed or changed zero required steps. The host compared both models' controls, scoped targets, methods, values, effects, destinations and budgets. Internal step IDs, variable names and outcome wording could differ. No post-execution locator repair, automatic retry or assisted continuation was used.

## Independent execution

Playwright Test 1.66.0, Chromium 160.0.8195.19 and Node.js 24.19.0 ran the six generated files outside the repository with only the pinned Playwright installation. Each launch had a fresh guest context, a single-use permission, one worker and no model access. Each row below retains a separate first attempt and three replays. Times are in milliseconds through the last observation, before teardown. Full process times are in the measurement file.

| Script | First | Replay 1 | Replay 2 | Replay 3 | Completed |
|---|---:|---:|---:|---:|---:|
| 4.6 original, corrected | 779 | 647 | 585 | 520 | 4/4 |
| 4.6 edit | 547 | 491 | 421 | 527 | 4/4 |
| 4.6 catalog, corrected | 715 | 644 | 604 | 634 | 4/4 |
| 5.5 original | 481 | 465 | 422 | 487 | 4/4 |
| 5.5 edit | 449 | 422 | 481 | 474 | 4/4 |
| 5.5 catalog | 635 | 644 | 653 | 676 | 4/4 |

All 24 browser processes exited successfully. Each pitch confirmed three steps in four commands including navigation and blocked one network request. Each catalog run confirmed two steps in three commands with no blocked requests. No browser step remained incomplete. The replays made zero model calls. Browser timing differences include site and launch conditions and cannot measure model speed.

### Guidepup Virtual Screen Reader 0.33.0

One shared, fixed reader strategy per route was exercised separately. These results measure reader execution on the same tasks. They do not compare AI-generated reader plans. Browser checks could stop an unsafe activation but never advanced the reader.

| Route | First and three replays, ms | Reader commands each | Independent outcome |
|---|---|---:|---|
| Media request | 379, 382, 467, 476 | 20 | 4 interruptions at Topic |
| Product question | 506, 464, 379, 356 | 24 | 4 interruptions at Topic |
| Travel to book | 848, 899, 814, 874 | 20 | 4 completions |

On all eight pitch attempts, the reader opened the dialog and reached the requested option. Reading the combo box again returned Story submission. The requested change was unconfirmed and Cancel was never attempted. This reproduces the [earlier virtual interruption](ilts-04-virtual-replay.md) without diagnosing the site. In the catalog the reader followed Travel, found the abbreviated title by heading, activated the text link and reached the full detail heading.

VoiceOver and NVDA were unexecuted in this paired evaluation. The generated scripts here target Playwright. The separate [VoiceOver](https://github.com/coryj627/a11yquest/issues/8) and [NVDA](https://github.com/coryj627/a11yquest/issues/9) pilots have no matching catalog artifact. No native outcome is inferred from these runs.

## Verification and data boundaries

Run `node --test references/evaluation/score.test.mjs` offline. The [scorer](../../references/evaluation/score.mjs) checks required controls, prohibitions, the edit delta, series identity, evidence order, command dispatch, confirmed values and process status. Each private result file was verified against its content digest. The [tests](../../references/evaluation/score.test.mjs) include a same-destination substitution, mixed or assisted evidence, a retained first interruption and an unsuccessful process exit.

Review exposed two gaps in the evaluator. Replacing the forbidden action or dropping an after-checkpoint from a partially confirmed run could escape detection. Regression tests reproduced both cases. The stricter evaluator rechecked every original run and produced byte-identical measurements.

Only public task text, fixed instructions, measurement fields and evaluator logic are included. Private drafts, model replies, author responses, review keys, permission files, browser records and reader streams stay outside the repository. The [specification](specs/cross-site-evaluation.md) describes the inputs, stopping rules, repeat counts and operator procedure.
