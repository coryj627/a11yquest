# ILTS-04 virtual replay — Change a story pitch topic and cancel

[Experiment](ilts-04-experiment.md) · [Reader plan](ilts-04-reader-plan.md) · [Issue #7](https://github.com/coryj627/a11yquest/issues/7) · [Milestone 2](https://github.com/coryj627/a11yquest/milestone/2)

**The browser completed both revisions. The virtual reader reached the requested option every time but could not commit the change.** All six independent virtual replays stopped there. In six separate diagnostics, Playwright selected the topic, then Guidepup found Cancel and closed the dialog. Those continuations remain assisted.

## What to replay

| Revision | Brief | Playwright project | Guidepup project |
|---|---|---|---|
| `pitch@1` | [Media request](../../references/ilts-04/brief.md) | `browser-1` | `virtual-1` |
| `pitch@2` | [Product question](../../references/ilts-04/brief-v2.md) | `browser-2` | `virtual-2` |

The [project configuration](../../references/ilts-04/playwright.config.js) binds each revision to its value. Revision 2 names revision 1 as its parent. Both use `prepare-pitch@1`, the same three paths and [manual instructions](../../references/ilts-04/manual.md) with the chosen topic. Start signed out on the homepage in a fresh session. Enter no personal information, never submit and stop at closure after activating Cancel.

### Run the checks

Use Node.js 24.19 and the [locked installation and Chromium setup](ilts-04-experiment.md#run-the-playwright-reference). From `references/ilts-04/`, run the offline comparisons and local browser diagnostic.

```sh
npm run check
npm run check:reader
```

The following commands visit the public site. The site may record visits. Keep [execution and privacy controls](specs/privacy-and-execution.md) in force. Run one project per invocation to keep reports and comparisons separate. In a POSIX shell, run the first attempts, review them, then run the replay series without modifying the scripts.

```sh
unset ILTS04_ASSIST
for project in browser-1 virtual-1 browser-2 virtual-2; do
  npm run trial -- --project="$project"
done
```

```sh
for project in browser-1 virtual-1 browser-2 virtual-2; do
  npm run series -- --project="$project"
done
```

One worker runs each series with three fresh contexts and no retries. Preserve every directory printed by the runner. After the revision trials run `npm test` to exercise the original Media request default again. The existing `npm run replay` still runs only `browser-1`. Use `npm run compare -- results/<timestamp>` for a single browser project's replay series. The comparison excludes virtual and assisted observations.

### Optional assisted diagnostic

The [independent plan](ilts-04-reader-plan.md) has no fallback. If a separate assisted run is appropriate for this public demo, the following commands enable one specific intervention per attempt.

```sh
ILTS04_ASSIST=topic npm run series -- --project=virtual-1
ILTS04_ASSIST=topic npm run series -- --project=virtual-2
```

The [runner](../../references/ilts-04/virtual.spec.js) first records the independent interruption. Assistance is possible only after the requested option was identified and activated, the reader returned to the original value and Chromium confirmed that value was still selected. A missing, ambiguous or conflicting reading stops the attempt. Playwright may select the requested option once. The browser must confirm the selection before Guidepup can activate Cancel. That action and all later observations stay assisted. This setting grants no permission to submit.

## How to read the evidence

A successful Playwright test means the test harness finished recording. **Read the journey outcome separately.** In each local results directory, `report.json` records test status. Each `artifacts/<test directory>/evidence.json` retains one attempt. Never publish these raw files.

- `unassisted` gives the independent outcome. On interruption it also identifies the last confirmed paths, the affected step, evidence boundary, reason and unreached steps. If present, `continuation` records the helper, intervention and combined outcome.
- The chronological `events` include commands, browser state and DOM focus. After reader start, `readerPosition` holds Guidepup item text and `readerOutput` holds the new, unmodified phrases since the previous sample. Concatenate the arrays in order to read the transcript. A phrase arriving between samples may be late. Preserve repeats and empty samples. Item text can lag behind browser state.
- `commandCount` includes homepage navigation, reader start, movements and actions, including failed dispatches. It excludes passive samples and recorder shutdown. The command actor and phase distinguish browser assistance. `elapsedMs` measures the run through recording and reader shutdown, excluding browser launch and writing the evidence file.
- Script, dependency and configuration fingerprints, project, series, revision, target, environment, attempt and replay number identify comparable runs. Keep development attempts apart from a new series after any change.

## What the script does

The [generated route](../../references/ilts-04/virtual-route.js) uses only reader actions. The [adapter](../../references/ilts-04/virtual-reader.js) loads the locked [Guidepup Virtual Screen Reader](https://github.com/guidepup/virtual-screen-reader) browser module locally. It uses Guidepup heading navigation, sequential reading, default activation and Tab. The adapter matches the reader's role token and item text because the public API exposes these cues separately from browser locators. This English-language prototype depends on the pinned reader's output format. It does not score speech.

Each search checks the current item and stops at a recognized boundary or 24 movements. Identical phrases can describe different items. Without a distinct boundary the reader may wrap before reaching the movement limit. Dialog entry needs an observed dialog cue. A late announcement can be captured for up to 1.5 seconds. Browser checks can veto a mismatched activation. They cannot identify an undiscovered target for the user. The click guard reduces accidental activation risk on this reference page. It cannot guarantee what arbitrary site scripts will do.

## Trial results on December 14, 2026

Node.js 24.19.0, Playwright 1.66.0, Chromium 160.0.8195.19, Guidepup Virtual Screen Reader 0.33.0, en-US, 1280 × 720. Each timing is in milliseconds, rounded to the nearest millisecond. Each project’s first attempt was kept separate from its three planned replays.

| Project and mode | First | Replay 1 | Replay 2 | Replay 3 | Commands per replay | Outcome on all three |
|---|---:|---:|---:|---:|---:|---|
| Browser 1 | 567 | 481 | 451 | 503 | 4 | Completed |
| Virtual 1 | 792 | 509 | 455 | 466 | 21 | Indeterminate at Topic |
| Browser 2 | 453 | 553 | 353 | 500 | 4 | Completed |
| Virtual 2 | 555 | 539 | 550 | 518 | 25 | Indeterminate at Topic |
| Virtual 1 with assistance | Separate diagnostic | 530 | 492 | 454 | 26 | Partially blocked |
| Virtual 2 with assistance | Separate diagnostic | 481 | 537 | 582 | 30 | Partially blocked |

The first standard attempts had the same outcomes as their respective replays. The original browser default was checked again after both series and changed Topic to Media request in 431 ms. The browser comparison found a difference in sampled focus on dialog entry in revision 1 replay 2. The selection, cancellation and closure matched. Revision 2 browser checkpoints matched across all three replays.

### What interrupted the reader

In all independent replays Guidepup found the requested option and invoked its default action. On returning to Topic it still reported Story submission. Chromium also showed the original selection. The [isolated test](../../references/ilts-04/virtual-reader.test.js) reproduced the unchanged value with a plain HTML select, both with Guidepup option activation and first-letter input. Chromium keyboard input on that focused control changed the value. The independent result is indeterminate because this simulator limitation prevents drawing a conclusion about the site's behavior with a native reader.

In assisted runs, the immediate reader item still contained the old value after Playwright changed the selection. The browser confirmed the new value. Guidepup then navigated past Submit pitch to Cancel and activated it. The dialog closed. No reader command followed Cancel.

### Authoring and development history

Claude Sonnet 4.6 at medium effort generated a route draft in one isolated request lasting 16.1 seconds, about $0.027 at reported list prices. Inputs were the published brief, [original reference](https://github.com/coryj627/a11yquest/blob/466a76f36fe80ea6ca5d5389ba86ddc72af9ede1/references/ilts-04/story-pitch.spec.js), screened observations, reviewed plan and reader interface. Codex removed a redundant heading requirement, duplicate reads and a dialog query after Cancel, and implemented the execution and recording code. The topic edit reused that script. All replays used zero model calls.

The first development run stopped at the unchanged selection. An early assisted diagnostic mistook a repeated paragraph announcement for a loop before Cancel. Both attempts remain local. Navigation to Cancel now uses Guidepup Tab and checks the button identity. A subsequent duplicate-heading test showed that repeated names could still end a search prematurely. Removing that heuristic and rerunning both virtual revisions produced the same outcomes. The table uses only series with the final script fingerprints. The sample establishes neither native behavior nor an accessibility finding.
