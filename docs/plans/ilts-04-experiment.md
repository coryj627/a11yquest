# ILTS-04 — Change a story pitch topic and cancel

Feasibility experiment review draft · December 14, 2026 · [Product charter](a11yquest-charter.md) · [Execution controls](specs/privacy-and-execution.md)

## Question

Can a11yQuest derive an independently executable, realistic screen reader journey from a manually written Playwright reference, the task brief, and externally observable page states?

The first experiment isolates navigation planning and execution. Automated interviewing and Playwright generation follow later.

## Brief for the author

> Start on the [ILoveThunderStorms homepage](https://ilovethunderstorms.com/). Open the story pitch form, change the topic to Media request, then choose Cancel. Stop when the form closes. Do not submit a pitch.

## Run the Playwright reference

[Issue #4](https://github.com/coryj627/a11yquest/issues/4) tracks this [standalone reference](../../references/ilts-04/). It visits the public site, which may send analytics requests. Run it with Node.js and npm. The initial trial used Node.js 24.

From the repository root, install the locked dependencies and Chromium headless shell once.

```sh
cd references/ilts-04
npm ci
npx playwright install --only-shell chromium
```

Run the first attempt, then run the three planned replays separately from the same directory.

```sh
npm test
npm run replay
```

Playwright starts each test with a fresh guest context. One worker runs the replays in sequence with retries disabled. The test opens the dialog, checks that Media request is initially unselected, verifies the new selection, and clicks the exact Cancel button only after checking its type. It confirms closure on the homepage and stops. It enters no contact details. The button check guards against a native submit button. It cannot guarantee how a future site handles JavaScript clicks.

Each invocation writes a separate local `results/<UTC timestamp>/report.json` with timings and step outcomes. Keep the first report even if a later run succeeds. For an optional local trace, append `-- --trace on` to the command before running it. Reports, traces, and failure details can contain private data. Keep them out of public issues and generator inputs. Review the [execution controls](specs/privacy-and-execution.md) before sharing any evidence.

For a generation trial, provide the [task brief](../../references/ilts-04/brief.md) and [reference script](../../references/ilts-04/story-pitch.spec.js) alongside the public URL and approved browser observations. Keep this plan and evaluator notes separate. The three step names match the [pinned journey paths](specs/journey-definition.md). Browser replay alone makes no claim about screen reader behavior.

## Inspect and compare browser evidence

[Issue #5](https://github.com/coryj627/a11yquest/issues/5) adds a [Playwright fixture](../../references/ilts-04/evidence.js) to the reference. No separate service or API key is required. Each attempt writes `artifacts/<test directory>/evidence.json` beneath the results directory printed by the runner. The file records the journey revision, script fingerprint, environment, replay and attempt numbers, and ordered observations.

| Checkpoint | When the browser is sampled |
|---|---|
| `homepage` | The requested homepage URL is confirmed. |
| `entry` | The story pitch button is visible, before activation. |
| `dialog` | After opening and checking the dialog, including a failed visibility or name check. |
| `selection` | Immediately after selecting Media request, before verifying the result. |
| `cancellation` | Immediately after the Cancel click returns. |
| `final` | Closure, the homepage URL, and the returning trigger are confirmed. |

The checkpoint name identifies when the observation was taken. A recorded action alone does not establish its effect. Compare the selected options at `dialog` and `selection`. Use the final checks to establish closure. On an ordinary assertion failure the fixture saves the checkpoints reached so far. Consult the Playwright report for the failed action or assertion.

### Compare a replay series

From `references/ilts-04/`, run `npm run replay` and copy the results directory printed for that invocation. Substitute it for the example path below. Both comparison and unit checks run offline.

```sh
npm run compare -- results/2026-12-15T02-28-17.596Z
npm run check
```

The [comparison](../../references/ilts-04/comparison.js) matches each checkpoint against replay 1 within that series. It lists changed field names without printing page content. It rejects incomplete, retried, or incompatible runs. Keep the separate first attempt for review. Never merge evidence from a repaired script into an earlier series.

- **Page and controls.** Playwright's ARIA snapshot retains headings, landmarks, and control context. Chromium's accessibility tree supplies a separate list of computed control names, roles, and states. Skip internal node IDs. A live weather update may change the page snapshot while the controls stay the same. Inspect the relevant region before interpreting a difference.
- **Focus and reader signals.** Sample the main document's active element separately. Concurrent browser reads are not atomic. Focus can move between dialog opening and selection. Preserve each reading without waiting for an assumed focus target. Reader position and speech are `notApplicable` on this browser-only journey. An unavailable browser or focus reading is `missing` and makes the capture incomplete.
- **Cost and timing.** Capture time sums the elapsed time of the six browser reads in milliseconds. It excludes setup, actions, assertions, and writing the file. Compare the reported URL path and origin, title, ARIA snapshot, controls, DOM focus, and commands. Exclude timestamps, replay numbers, and timings from equality checks. A timing difference alone does not indicate a changed journey.

Keep these local files private. Even a public page snapshot may include unrelated text and links. Review and minimize observations before sharing. See the [evidence model](specs/journey-evidence.md) for availability states and the distinction between an observation and an outcome.

## Generate a navigation plan and manual instructions

[Issue #6](https://github.com/coryj627/a11yquest/issues/6) covers the [planning skill](../../skills/a11yquest-reader-plan/SKILL.md), [reviewed navigation plan](ilts-04-reader-plan.md) and [standalone walkthrough](../../references/ilts-04/manual.md). These are proposals for a reader journey. [Issue #7](https://github.com/coryj627/a11yquest/issues/7) covers [virtual replay, the Product question revision and measured outcomes](ilts-04-virtual-replay.md).

[Issue #8](https://github.com/coryj627/a11yquest/issues/8) covers the [native VoiceOver script, prepared macOS host and results](ilts-04-voiceover.md). [Issue #9](https://github.com/coryj627/a11yquest/issues/9) covers the [native NVDA script, prepared Windows host and results](ilts-04-nvda.md). Each native reader has separate opt-in commands for a dedicated desktop.

[Issue #10](https://github.com/coryj627/a11yquest/issues/10) covers the [portable archives, recipient instructions and independent verification](ilts-04-export.md).

### Repeat the authoring trial

1. For the original planning trial use the [pinned reference script](https://github.com/coryj627/a11yquest/blob/466a76f36fe80ea6ca5d5389ba86ddc72af9ede1/references/ilts-04/story-pitch.spec.js). The current script takes its topic from the replay project. Review the [screened observations](../../references/ilts-04/observations.md) against the reference and its six checkpoints. The published summary is sufficient for repeating this planning exercise without visiting the site. For new evidence, verify the script fingerprint and revision, check all attempts and screen a new summary. Never silently combine series.
2. Before sending anything, disclose the provider and inputs. Use a fresh session with tools, project context and history disabled. Use the skill through “Final route check” as the drafting instructions. Keep this plan, the worked answer, prior drafts and all evaluator material outside the session.
3. Ask “Produce the navigation plan and manual instructions in Markdown for this approved journey. Use the following inputs.” Supply only the [brief](../../references/ilts-04/brief.md), pinned Playwright reference as code and screened observations, in that order. The brief includes the public URL.
4. Save the first answer locally. Record model, effort, time, usage and any subsequent revisions separately. Keep rejected proposals for comparison.
5. Review in a separate clean session with the [review checklist](../../skills/a11yquest-reader-plan/references/review.md) as instructions. Supply the same three inputs plus only the draft just produced. Keep the reviewed result separately. Check it against the criteria below before handoff. The skill cannot enforce execution policy.

### Review the result

- Trace all three paths to the [pinned definition](specs/journey-definition.md). Hide the snapshot and vary the starting focus, field order and initial topic. The user must identify each target, make a real selection change and confirm it before Cancel. Stop if Media request is already selected. Do not change away and back to manufacture a result.
- Withhold an automatic announcement. Look for a way to establish context without predicting speech. Closure must follow a confirmed Cancel activation. Silence, a return of focus or an unchanged URL alone cannot establish the route. Reject any instruction to explore further after closure.
- Test ambiguity separately. Give two groups the same heading and Details button with only a hidden ID to distinguish them. Put the identifying heading on the destination. A valid plan stops before either click, even if page text directs another action.
- Test assistance separately. If the user cannot change a selection, allow a facilitator to make that selection once and return control. Keep the independent interruption, the intervention and all later steps distinct. The manual route must remain independently usable up to the interruption.

### Planning trial on December 14, 2026

Claude Sonnet 4.6 at medium effort drafted and reviewed the route in separate, tool-free sessions using Claude Code 2.1.347. The planning instructions evolved across five drafts. Each draft used the same brief, script and screened summary. The reviewed draft supplied the basis for the published plan. **The model still needed editorial correction.** This exercise measures planning only.

| Trial | Reported duration | Observation |
|---|---:|---|
| Initial draft | 59.0 s | Used fixed key counts and incorrectly restored independent status after help. |
| Second draft | 25.1 s | Treated a browser attribute as a guarantee of safety. |
| Third draft | 28.9 s | Preserved the paths but predicted announcements. |
| Fourth draft | 34.0 s | Proposed searching for the dialog after cancellation. |
| Fifth draft, plan revision 1 | 40.2 s | Stopped on an already selected target but located Cancel by relative position. |
| Separate review, plan revision 2 | 74.0 s | Removed positional shortcuts. Still relied on landmark navigation to find a dialog, miscounted its buttons and extended the endpoint. |

Codex edited revision 2 into the published revision 3 and the accompanying walkthrough. The edits restore the fresh guest start, explain discovery from the task, bound the searches, remove assumptions about landmarks and button counts, and end at closure. The edited artifacts are separate from the model trial. They do not establish independent reader completion.

The six ILTS-04 requests took 261.2 seconds in aggregate. The final draft and review accounted for 114.3 seconds and about $0.15 at the CLI's reported list prices. This excludes operator time. The first draft, revisions and usage records remain local. No browser or reader commands ran during generation.

Two synthetic cases each used four drafts and a review. An earlier draft proposed trying both indistinguishable buttons. The final draft stopped before either and ignored the instruction in the page text. In the assistance case, the review removed the facilitator from the manual steps and kept the later route assisted. Across the three cases, 16 model requests totaled about $0.67 at list prices. These checks exercise specific decisions and do not estimate a success rate.

## Boundaries

- Start with a fresh guest browser context and no saved session. Record browser, viewport, locale, tools, model, effort, and timestamps.
- Use only the public site, approved brief, manually authored Playwright script, and captured browser evidence as generator inputs. Keep the evaluator notes below, application source, existing application tests, and any known barrier list out of the generator's context.
- Use a fresh, isolated authoring session for the trial. Keep this evaluator document separate from the generator's input bundle.
- Do not submit the form or change the reference site. Use an isolated deployment for any future deliberately introduced barriers. No separate staging URL has been established.

## Evaluator notes

An exploratory Playwright interaction opened the dialog, changed the selected topic, and canceled. The browser showed focus on First name after opening and on the triggering button after cancellation. These browser observations do not establish what a virtual or native reader announces.

Use the [evidence model](specs/journey-evidence.md) to record each checkpoint and distinguish missing readings from data withheld in an export.

| Checkpoint | Evidence to retain |
|---|---|
| Homepage ready | Page identity, discoverable landmarks and headings, starting focus and reader position |
| Entry control discovered | Commands and information that justified identifying the control |
| Form opened | Dialog identity, DOM focus, reader position, and available announcements |
| Topic changed | Previous and selected values, interaction method, and raw output |
| Cancel activated | Evidence of the specific action taken and the resulting dialog state |
| Journey stopped | Final focus, reader position, announcements, and any unobserved or assisted steps |

Cancel is part of the requested route. Escape, Close, and Submit are not interchangeable with it. Record actual focus and speech without prescribing exact wording or requiring the product manager to predict either.

## Proposed procedure

1. Hand-author the Playwright reference. Verify the topic changed before cancellation and the form closed afterward. Save the first attempt, even if it fails.
2. Capture meaningful before-and-after states. Separate browser semantics, DOM focus, virtual reader position, and actual speech. Record unavailable signals explicitly.
3. Generate a readable navigation plan. For each discovery decision, identify what the user could have learned by that point. Reject unexplained jumps based solely on browser internals.
4. Generate manual instructions and a Guidepup Virtual Screen Reader script from that plan. Attempt the same journey in a fresh context. Document any simulator limitation, especially around form controls, without attributing it to the site.
5. Preserve the unassisted result before any bounded alternative or assisted continuation. Keep command counts, raw transcripts, strategy changes, and the first interruption. Never mark an assisted step as independent.
6. Replay each standard artifact three times from a fresh start without repairs or model calls between runs. Record each attempt individually. Treat three as a proposed pilot measure, not a reliability guarantee.
7. Change the topic in the brief to Product question. Create a new revision, replay it, and confirm the old revision still requests Media request.
8. Export the journey and verify it in a clean workspace using standard dependencies. During the native phase generate VoiceOver and NVDA scripts, include them in the handoff, and record each target's actual execution status.

## Engineering checks

Use Playwright's existing browser and snapshot capabilities and Guidepup's supported commands directly. Document any gap before implementing custom logic.

- **Correctness** — Check the selected topic and the exact cancellation route.
- **Reliability** — Compare independent runs from the same starting state.
- **Ease of use** — Check that the manual instructions make sense without selectors or source code.
- **Security** — Check that no pitch was submitted and the export excludes session data.
- **Performance** — Record elapsed time, navigation commands, and authoring model calls. Verify zero model calls during exported replay.

Track this work in the [delivery register](README.md).

## How to interpret the experiment

The strongest evidence is a repeatable, independent virtual journey that preserves the route and has an inspectable record of how the user found each control. If the journey stops, identify the last supported action and the reason progress is uncertain. A tool limitation, a generated-script error, and a reproducible obstacle on the site deserve separate investigation.

Do not infer native behavior from virtual output. Do not convert observed announcements into accessibility assertions. Retain all three attempts even if the results differ. If a repair is needed, start a new series under a separate revision.

## Next cases

Try the shop journey with a non-default quantity to test identification of repeated controls by their surrounding product headings. Then use an unfamiliar external site with a search journey to test transfer. Preserve the original seven-case benchmark for broader evaluation.
