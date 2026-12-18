# What a guest visit can observe

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #49](https://github.com/coryj627/a11yquest/issues/49) · [Observation requirements](unfamiliar-site-authoring.md#observations-and-change) · [Guest permissions](guest-permissions.md) · [Author guide](../web-authoring.md#check-a-new-address)

## What stays on the computer

After one approved GET, the [visit handler](../../../web/discovery.mjs) reads the rendered document while the original guard is active. The app still blocks scripts, extra files and interaction. Reads inspect the same loaded page. They never reload it. A new visit needs new permission.

Keep the following separate inside the operator's private workspace.

- The start and finish receipts record the request and outcome. The editor can receive the type of view, heading and control counts or an unavailable result. Counts include recognized controls even when their method is unsupported.
- The original `visit-<id>-observation.json` holds the visit and observation identifiers, time in UTC, source, elapsed milliseconds, read counts and reasons, exact URL, origin, scope, headings, control evidence and DOM focus. Files use exclusive creation and owner-only permissions on POSIX. Retain these alongside their receipts according to the project's private evidence policy. Keep them out of ZIPs and public reports.
- HTML and the full accessibility snapshot are transient. The [observer](../../../web/observations.mjs) discards prose, placeholders and arbitrary field contents. It screens labels and same-origin link destinations with the [existing checks](../../../skills/a11yquest-interview/scripts/share.mjs). Text inputs can show an empty value or an explicitly supplied public sample. A single selection can show its label and a matching or approved option value. Unknown values, unverified destinations, native submission and unsupported controls cannot support reuse.

A label or path may still contain personal information. The raw observation is private even after screening. No provider receives it. Any later text release needs its own preview and approval. The [browser evidence](journey-evidence.md#what-to-record-at-a-checkpoint) reports DOM focus independently of semantics. Reader position and speech are inapplicable to this browser-only observation.

## Diagnosing an unstable read

For [#98](https://github.com/coryj627/a11yquest/issues/98), inspect the private observation when `status` is `unstable`. Its `instability.read` is the one-based index into `reasons`. For example, read 1 with `inspect` stopped during the first pass. A later `confirm` can detect a failure within that pass or disagreement between two completed passes. The original evidence stays intact.

| Fixed cause in `instability.causes` | What the observer found |
| --- | --- |
| `controlCount` | A group in the accessibility snapshot had a different number of visible role matches in its scope. |
| `dialogSnapshot` | The selected dialog was absent from the root of its snapshot. |
| `dialogCount` | The number of visible dialogs changed during the read. |
| `url` | The document address changed during a read or between passes. |
| `origin`, `scope`, `headings`, `controls` | The named portions of the screened view differed on confirmation. |
| `status` | The two passes returned different statuses with the same screened view. |

Use these codes to locate the check that failed. They cannot identify a site defect. The diagnostic adds no page text, control names, addresses or error messages. The author still gets the existing stop message. No diagnostic allows another attempt, a click, or reuse. The [earlier H1 record](../guest-trials-public.md#h1-public-browser-trial-after-the-accepted-interpretation) predates these codes and its cause remains unknown.

The [controlled checks](../../../web/observations.test.mjs) change the page during inspection and confirmation. The [exploration check](../../../web/exploration.test.mjs) verifies that a failing pre-click observation stays private and no dispatch follows. A separate comparison found one exact target but three alternatives under the journey's name rules, including a case variant and an image cover. A focused check must retain every plausible alternative before deciding that a link is unique.

## Comparing a decision

The guest button requests a general inventory. For a specific decision, the host can call `observe` with a role, optional exact name, named container, link presentation or destination, and an optional required heading. A heading alone can check a destination. These are internal inputs. The author supplies no selector or assertion.

1. Use Playwright's standard JSON accessibility snapshot of the page or the single visible named dialog. Keep the ancestry of relevant controls and headings. With a target, keep the required heading or the level-one headings. With a heading check alone, omit unrelated controls. Stop on multiple or unnamed dialogs, frames or more than 128 relevant headings and candidates. Never truncate to make a choice look unique.
2. Resolve visible role matches in their scopes. Playwright supplies accessible names. The observer joins them to native state, method and resolved link destination because the snapshot alone cannot distinguish a native submit action from a plain button. Count nested matches once. Preserve separate references for a cover and title leading to the same URL. References expire with the observation.
3. Require two consistent reads. When a specific heading or control is missing, the caller can request a bounded visibility wait of up to three seconds before reading again. A delay alone proves nothing. Mark disagreement unstable. Keep missing, unsupported and ambiguous results unresolved. No method or match grants permission to act.
4. Call `recheck` with the earlier observation on the current authorized page. Supply the current visit ID when it changes and the preceding recheck for a dependent step. Recompute the original question from live evidence. Only a unique supported match with unchanged page, scope, headings, candidate identity, method, state, value and destination can be reused. A failed prerequisite invalidates its dependents. A new decision needs a fresh observation. No comparison mutates the prior record.

The comparison ignores volatile IDs, timestamps and unrelated content. It describes differences between reads and cannot date a site change. General inventories cannot authorize reuse. The [discovery loop](observed-interactions.md) owns the ordered action history, the final check immediately before dispatch and verification of the requested transition.

## Verification

With the [pinned dependencies](../workflow-controls.md#verification), run the [observation tests](../../../web/observations.test.mjs) and the [visit and keyboard tests](../../../web/discovery.test.mjs) from the repository root.

```sh
node --test web/observations.test.mjs web/discovery.test.mjs
```

One local run on 2026-12-16 measured the following checks. Elapsed time covers the observation and any requested wait, excluding browser startup and navigation. A read is a pass over the relevant view, including its locator checks. Timings will vary with the page and host.

| Controlled case | Reads | Elapsed | Decision |
|---|---:|---:|---|
| Identical page | 2 | 4 ms | Reuse |
| Unrelated text, heading and button added | 2 | 5 ms | Reuse |
| Same label, different destination | 2 | 5 ms | Invalidate destination |
| Same link moved into a named section | 2 | 7 ms | Invalidate scope |
| Renamed link at the same address | 2 | 12 ms | Original match missing |
| Delayed heading | 3 | 92 ms | Wait after missing read, then confirm |

The tests also navigate between pages, compare a changed outcome, exercise a dialog through selection and cancellation, withhold private values, detect changing evidence and reject a native submit substitution. Interactive cases use only [controlled local pages](guest-cases-v1.md). The guest button uses a synthetic document transport in tests. No public site, model or screen reader was used for these checks. They earn no independent journey completion credit.
