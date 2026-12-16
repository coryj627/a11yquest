# Independent journey authoring

[Issue #17](https://github.com/coryj627/a11yquest/issues/17) · [Accessible web authoring](https://github.com/coryj627/a11yquest/milestone/5) · [Delivery register](README.md) · [Session protocol and task cards](specs/independent-authoring.md) · [Local web app](web-authoring.md)

## Question

After operator setup, can an intended author create a journey, revise it without losing the original, review the export and receive the correct file using their usual access method? Where do they need another person, visual information, code or selectors?

Test the authoring interface. Use public examples without visiting the target sites. Disable execution in the study host. A person using a screen reader to author a test is different from a Guidepup script navigating a target site. The earlier [timed plan review](cross-site-evaluation.md) and the [automated web checks](web-authoring.md#verification-and-limits) do not supply participant observations for this study.

## Evidence required

- Observe keyboard-only and screen reader workflows in separate clean workspaces. Count people separately from sessions. Preserve stops, wrong versions, recovery and any assistance. Avoid coaching during the first attempt.
- Check the saved original, the intended change to that same journey, the revised export preview and the released file. Ask the author which version they received. A request for a file cannot establish receipt on its own.
- Separate host preparation, participant setup, active work, tool waiting and interruptions. Host processing is only part of tool waiting. Report the source and limits of each measurement.
- Report only consented observations. Map reproducible barriers to issues in this milestone. Retain unresolved or missing evidence explicitly. A small study can identify specific barriers but cannot establish population-wide usability or accessibility conformance.

## Study setup

The [optional local observer](../../references/author-study/session.mjs) uses the same form, review, revision and export code as the [web interface](web-authoring.md). The study chooses a fresh workspace and blocks requests for site visits. The standard web host has no observation log. With permission, the study adds an ordered log of fixed action categories and relative durations. The app's ordinary private files remain separate. Nothing is automatically uploaded.

The browser cannot tell whether the participant needed help, whether a reader spoke something useful or whether the person could identify the correct download. Use the [facilitator protocol](specs/independent-authoring.md) to collect these observations directly. Record an unverified outcome when accounts conflict.

## Technical verification

Run `node --test references/author-study/session.test.mjs` from the checkout. The [tests](../../references/author-study/session.test.mjs) use temporary workspaces and public sample data. They cover disabled logging, a fresh session, blocked visits, both routes through the local HTTP service, a wrong value, a separate creation, an unrelated parent, an earlier download, ticket reuse and loss of the observation log. A logging failure must not tell an author to repeat a completed save.

A preflight trial intermittently stopped at export. A separate deterministic test reproduced the problem with a generated ID that resembled a sensitive number. [Issue #34](https://github.com/coryj627/a11yquest/issues/34) and [PR #35](https://github.com/coryj627/a11yquest/pull/35) track that correction. The participant build includes it. This is a technical finding.

## Participant observations

**One author independently created, revised and exported both journeys after setup.** In both sessions, the author extracted the archives to verify the contents. The task called for only one download. Each session included an extra one, after the requested file in the first session and before it in the second.

The author was familiar with the project and consented to local milestone timing and anonymous reporting. The two tasks used separate workspaces on the same [study build](https://github.com/coryj627/a11yquest/tree/19b63fca7e6d3d0ea847a0473aea7f7577b73a92) in Chrome on macOS. The keyboard task came first. Practice and different tasks rule out a speed comparison. One participant cannot establish wider usability.

The local observer linked each matching original to its saved revision, export preview and file release. The author confirmed receipt and described assistance separately. The study did not inspect the downloads, record the screen or listen to speech. No target sites were visited.

### Keyboard with zoom in Chrome

The facilitator supplied the private launch link again before the first form request. The author reported using only the keyboard and magnification, without coaching, code, selectors, a pointer or sighted assistance.

- **Create.** With only part of the page visible, the author mistook example text for entered values and missed the one-action-per-line instruction. The author worked out the format. Two requests were rejected, one clarification was shown and two plan reviews occurred before the matching Media request version was saved. The log does not identify individual error causes.
- **Revise.** After another review, the author saved revision 2 with Product question, Cancel and the same stop when the dialog closed. The host blocked a run request after each save. The reason for those requests remains unclear.
- **Export.** The matching revision 2 preview and file release were observed. The author also received revision 3 after another clarification, review, save and export. The author extracted both files to check them because the names gave little context. It is unclear whether the additional download was part of the intended task or later exploration. Revision 3 was outside the study comparison.

### VoiceOver with Chrome

The author reported recovering from the interruption with VoiceOver and the keyboard alone. No visual check, pointer, outside coaching, code or selectors were needed. The exact recovery steps were not recorded.

- **Create.** After one rejected request the author reviewed and saved the Travel-only journey. A preview and file release for that first version occurred before editing.
- **Revise.** The author reported getting stuck after accepting a suggested title link. A separate line described reaching the book details, which the prepared route already includes as an outcome. The app reported that the next step exceeded the prepared route. Six clarification responses and four rejected requests occurred between the first download and the next plan review. The author then saved a linked revision 2 with the title link and the correct stop.
- **Export.** The host served the matching preview and released the revised archive. The author confirmed receipt and could identify the version with the book detail step only by extracting and inspecting the files.

### Timing and scope

| Measure | Keyboard with zoom | VoiceOver |
|---|---|---|
| Host startup on a prepared Mac | 18 ms | 16 ms |
| Author's estimate, including corrections | About 4 min 30 s | About 7 min |
| Noticeable tool waits | None reported | Not reported |
| First form request to original save | 3 min 30 s | 36 s |
| First form request to revised save | 4 min 56 s | 5 min 45 s |
| First form request to release of revision 2 | 6 min 2 s | 6 min 3 s |
| Cumulative host processing through that release | 86 ms | 55 ms |

Host startup includes loading the app, creating a fresh workspace and binding the local server. Installation was already complete. Browser, zoom and reader setup were not timed separately. Request intervals start with the first form request after page load. They can include idle time and omit reading before that request and checking the file after release. The author's estimates and the observed intervals cover different work. Exact active time and pauses are unknown. Processing totals sum rounded request durations and exclude display, speech and browser download time. The later keyboard export is outside the table.

### Follow-up

- [#39 — Keep clarifications and direct the author to the next unsupported step](https://github.com/coryj627/a11yquest/issues/39). A separate synthetic Chromium check reproduced the interruption. After accepting a title link on step 2, an extra outcome on line 3 caused an error with no field link. The step 2 question stayed on screen. Returning to the editor lost the accepted change. Prioritize this interruption and repeat the affected task with VoiceOver.
- [#37 — Make examples and one-action-per-line instructions clear at high zoom](https://github.com/coryj627/a11yquest/issues/37). Check what an author can see and understand while entering the first steps.
- [#38 — Provide descriptively named ZIP downloads](https://github.com/coryj627/a11yquest/issues/38). The current web app downloads a gzip-compressed tar archive with a generic name and revision number. Check whether authors can identify both the journey and version before extraction.
