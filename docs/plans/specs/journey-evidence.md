# Journey evidence, attempt history, and outcomes

[Product charter](../a11yquest-charter.md) · [Journey definition](journey-definition.md) · [ILTS-04 plan](../ilts-04-experiment.md) · [Issue #3](https://github.com/coryj627/a11yquest/issues/3) · [Project foundations](https://github.com/coryj627/a11yquest/milestone/1)

## What an author sees

> **Virtual screen reader · First attempt blocked at Topic.** The dialog opened. The selection did not change to Media request within the navigation limit. Playwright then selected it, and the reader activated Cancel. The dialog closed. On a fresh retry, the reader completed the task independently using a different navigation strategy.

This is a fictional [ILTS-04](../ilts-04-experiment.md) report. All examples below use synthetic data. They make no claim about the live site or any reader.

Lead with the first independent result, where progress stopped, and what happened next. Offer a text summary for each replay and an ordered transcript by step. Let the author inspect the steps and measurements without reading code. Keep Playwright, Guidepup Virtual Screen Reader, VoiceOver, and NVDA results separate. Never infer native output from a simulation or a browser snapshot.

## What belongs to one run

- **Series.** Identify the project, exact journey ID and revision, generated script version, navigation plan version, execution target, and configuration. A repair starts a new series linked to the prior series. Keep earlier results accessible.
- **Run.** Give each planned replay a unique ID within the series. Record start time in UTC, environment, browser and tool versions, reader settings where applicable, starting conditions, navigation limits, and whether the starting state was established. Use monotonic elapsed time for durations. Keep the three planned pilot replays separate even if one needs recovery.
- **Attempt.** Start attempt 1 when execution begins. Count a retry only when the runner starts another attempt to establish the declared starting state and repeat the journey within that run. Give it the next number and the earlier attempt ID and reason. A requested retry that never starts adds no attempt. If a started retry fails during setup, record the failure without inventing browser observations.
- **Step.** Use the expanded path from the saved definition. For `pitch@1` the paths are `prepare/open`, `prepare/choose`, and `cancel`. Keep every required path visible, including those never reached. Identify the last confirmed step, the interruption, and the evidence for each claimed result.

A generated script awaiting execution is **unexecuted** with zero attempts and no journey outcome. A started run interrupted by a recorder failure retains the available history. If progress cannot be established, mark it indeterminate.

## What to record at a checkpoint

Identify events by series, run, and a unique increasing ordinal within the run. Each step event carries elapsed milliseconds since run start, attempt number, phase (`unassisted` or `assisted`), step path, and source. Use a run-level event for setup or shutdown outside a step. Keep events in capture order even if timestamps coincide. Associate commands and later observations by ID only when the association is known. Preserve late or unassociated output without attributing it to the nearest command.

Record these five channels independently. Each checkpoint names every channel, including those without a reading. Record the actual source per channel in the run configuration and note any change at the checkpoint.

| Channel | Record |
|---|---|
| `browserState` | Relevant page or dialog identity, control values, and rendered semantics before and after an action. Identify the snapshot source. |
| `domFocus` | The browser's observed active element, including its frame when relevant. |
| `readerPosition` | The item or location reported by the reader. Leave it missing when the reader exposes no position. Never copy DOM focus into this field. |
| `commands` | Actual ordered inputs, command IDs, actor, strategy, and observed dispatch result. Distinguish planned actions from commands actually sent. |
| `readerOutput` | Ordered output from the named reader, including repeats and interruptions. Preserve original text separately from summaries. |

Keep before and after observations for each meaningful transition. Record the discovery cues used by the reader, the chosen strategy, any change of strategy and its reason, and the configured limit that stopped exploration. For ILTS-04, record the selected topic **before** Cancel, the actual activation of Cancel, and the resulting closure. A closed dialog alone cannot demonstrate this route.

### Availability of an observation

Each channel has a `state`. Only `observed` carries a `value`. Other states require a safe `reason` and omit the payload.

- **observed** means the source supplied a reading. An empty output array means a working capture observed no output during a recorded interval. It says nothing about speech outside that interval.
- **missing** means no reliable reading was obtained. Examples include a disconnected recorder or unavailable cursor API.
- **notApplicable** means the channel has no role in the execution, such as reader output in a browser-only run.
- **withheld** means a reading was captured but excluded from this export under the [privacy and execution controls](privacy-and-execution.md).

Do not infer silence from a missing, withheld, or inapplicable reading. For example, `{"state":"observed","value":[],"fromMs":800,"toMs":1300}` records an empty output stream from 800 to 1300 ms. For browser-only reader output use `{"state":"notApplicable","reason":"Browser only"}`. A missing optional signal need not obscure a confirmed action. If an essential fact cannot be determined, explain what is unknown.

## Outcomes for the observed route

These provisional outcomes describe progress in one environment. They assign no defect, severity, compliance judgment, score, or expected announcement.

| Outcome | Decision and example |
|---|---|
| Completed (`completed`) | All required steps and the stopping point were confirmed independently using the planned strategy. The reader opened the form, selected Media request, and activated Cancel. The dialog closed. |
| Completed with alternative navigation (`completedWithAlternativeNavigation`) | The user could discover another permitted strategy that preserved every required step. Sequential navigation found Topic after navigation by control type did not. The reader completed the remaining route unaided. |
| Partially blocked (`partiallyBlocked`) | A required interaction or route could not be completed independently, but help or a bypass enabled progress. Playwright selected the topic and the reader resumed at Cancel. Name the intervention and how far the continuation got. |
| Blocked (`blocked`) | A required action could not be completed within the recorded strategies and limits. The attempt stopped at Topic without independent progress. This says nothing about the underlying cause. |
| Indeterminate (`indeterminate`) | A tool, environment, or evidence gap prevents a reliable conclusion. The connection dropped before the selected value could be confirmed. |

Apply the outcome to the scope being reported. First check whether evidence establishes what happened. A tool failure alone cannot establish a barrier. A command recorded as sent does not by itself confirm its effect. If the route was confirmed independently, distinguish planned from alternative navigation. If a required action was blocked, preserve that result before trying assistance. An attempted workaround that makes no progress leaves the route blocked.

### History with a continuation and a retry

A strategy change within a step stays in the same attempt. Append the unsuccessful strategy and observations to the history before changing tactics. Before any intervention, finalize the unassisted result. Append a linked continuation with its actor, action, reason, affected step, and last confirmed state. Keep the rest of that route labeled assisted even after reader control resumes. The original permissions, prohibited actions, and stop boundary remain in force. If a permission boundary interrupts an active attempt, record the policy stop. Treat progress beyond the last confirmed step as unknown. A bypass cannot satisfy a required step. Keep that step explicitly marked as bypassed, even if later steps succeed.

In the summary, `unassisted.outcome` covers only independent work. The continuation’s `routeOutcome` describes the combined route. Never assign independent completion to that combined route.

The following summary refers to the fictional report above. It omits environment details and individual events.

```json
{
  "format": 1,
  "series": "pitch-virtual-a",
  "run": "replay-1",
  "journey": {"id": "pitch", "revision": 1},
  "target": "virtual",
  "attempts": [
    {
      "number": 1,
      "unassisted": {
        "outcome": "blocked",
        "confirmed": ["prepare/open"],
        "stoppedAt": "prepare/choose",
        "reason": "Selection strategy limit reached",
        "unreached": ["cancel"]
      },
      "continuation": {
        "actor": "Playwright",
        "step": "prepare/choose",
        "action": "Select Media request",
        "reason": "Resume after the selection limit",
        "confirmed": ["prepare/choose", "cancel"],
        "routeOutcome": "partiallyBlocked"
      }
    },
    {
      "number": 2,
      "retryOf": 1,
      "reason": "Repeat independently from a fresh guest session",
      "unassisted": {
        "strategyChange": {
          "step": "prepare/choose",
          "from": "Controls",
          "to": "Sequential",
          "reason": "Topic not located among controls"
        },
        "confirmed": ["prepare/open", "prepare/choose", "cancel"],
        "outcome": "completedWithAlternativeNavigation"
      }
    }
  ]
}
```

This is **one planned replay, two attempts, one retry, one intervention, and one strategy change**. Never replace the first result with the last or best result. Report actual command counts by actor, elapsed time, and model calls separately. Count issued commands once by their run-wide unique ID, including unsuccessful dispatches. Derive retry counts from started retries. Do not count speculative plans, unstarted retries, observations, or continuation boundaries as commands.

## Sharing evidence

Retain the first attempt and original reader stream locally under the project's access controls. Keep normalized comparisons and summaries separate. Never put credentials or session data in evidence records. Apply the privacy rules to every field, including free text, command arguments, links, images, and artifact references. Withhold uncertain material. Use a separate sanitized copy for sharing. Exclude raw artifacts, local paths, and private lookup keys from the export. If a channel contains sensitive content, withhold the full channel at that checkpoint. Independently screen other channels for the same information.

Here is a synthetic checkpoint from the retry, followed by its sanitized counterpart. Both belong to the same series and run. The recorder obtained no reader position. It captured the reader output, which the export withholds. The browser focus observation cannot fill the missing position.

### Original checkpoint (synthetic)

```json
{
  "run": "replay-1", "ordinal": 31, "elapsedMs": 12500,
  "attempt": 2, "phase": "unassisted", "step": "prepare/choose",
  "source": "virtual run recorder",
  "browserState": {"state": "observed", "value": {"source": "DOM", "dialog": "Pitch a storm story", "topic": "Media request"}},
  "domFocus": {"state": "observed", "value": "Topic"},
  "readerPosition": {"state": "missing", "reason": "Position unavailable"},
  "commands": {
    "state": "observed",
    "value": [
      {"id": "c12", "actor": "virtual", "strategy": "Sequential",
       "input": "Select Media request", "dispatch": "sent"}
    ]
  },
  "readerOutput": {"state": "observed", "value": ["Media request, selected", "Media request, selected"]}
}
```

### Sanitized checkpoint

```json
{
  "run": "replay-1", "ordinal": 31, "elapsedMs": 12500,
  "attempt": 2, "phase": "unassisted", "step": "prepare/choose",
  "source": "virtual run recorder",
  "browserState": {"state": "observed", "value": {"source": "DOM", "dialog": "Pitch a storm story", "topic": "Media request"}},
  "domFocus": {"state": "observed", "value": "Topic"},
  "readerPosition": {"state": "missing", "reason": "Position unavailable"},
  "commands": {
    "state": "observed",
    "value": [
      {"id": "c12", "actor": "virtual", "strategy": "Sequential",
       "input": "Select Media request", "dispatch": "sent"}
    ]
  },
  "readerOutput": {"state": "withheld", "reason": "Raw reader output excluded"}
}
```

In the export inventory, state which channels were withheld and which observations were never obtained. Preserve the original reported outcome with its scope and disclose any limits on independent verification. Removing speech from a copy cannot retroactively change what happened.

## Review checks

1. Trace the three step paths back to the pinned definition. Reject an independent completion that skips selection or substitutes another exit for Cancel.
2. Read attempt 1 alone, then add the continuation and retry. Its unassisted result stays blocked throughout. A strategy change or an unstarted retry adds zero retries.
3. Compare the checkpoint pair. Only reader output changes. The local stream still has two entries. The export has no output payload and still reports the position as missing.
4. Compare observed silence over a known interval, a recorder failure, a browser-only run, and a withheld transcript. Each has a different representation. An unexecuted target contributes no attempt or outcome.
5. Never pool a repaired script with the original replay series. Report all planned runs, including interruptions, without claiming actual reader execution from these examples.
