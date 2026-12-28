# Independent author session protocol

[Study plan and findings](../independent-authoring.md) · [Issue #17](https://github.com/coryj627/a11yquest/issues/17) · [Accessible web authoring](https://github.com/coryj627/a11yquest/milestone/5) · [Web app](../web-authoring.md) · [Privacy controls](privacy-and-execution.md)

## Participant task cards

Give the author one card in their preferred readable format. Keep the evaluator notes and implementation out of view. Use the person's usual keyboard or screen reader settings. They can consult the card and the app's own help at any point. They can stop at any time. Use only the public examples. No site visits, submissions, purchases or sign-ins are part of either task.

### Story pitch

You want a reusable test on https://ilovethunderstorms.com/ for someone who opens the story pitch form, changes Topic to **Media request**, then cancels. Stop when the form closes. Never submit a pitch.

1. Create and save that journey.
2. Your teammate now wants **Product question** instead. Revise the same journey, keeping the original available and everything else the same.
3. Check what your teammate would receive and download the revised journey. Do not run it or send the file to anyone.

### Travel books

You want a reusable test on https://books.toscrape.com/ for someone who starts at the homepage and opens **Travel**. Stop when the Travel category appears. Never put anything in the basket.

1. Create and save that journey.
2. Extend the same journey so the visitor continues from Travel to **A Year in Provence** using the title text, not the cover. Stop at the book details. Keep the first version.
3. Check what your teammate would receive and download the revised journey. Do not run it or send the file to anyone.

## Facilitator setup

1. Invite an intended author who normally uses the access method. Obtain agreement separately for participation, local observation and any anonymous publication. Explain the app saves approved text and revisions locally and a download will be created. The study log, when enabled, contains action categories and durations only. No recording of the screen, keys, speech or entered text. Agree who will remove the private workspace and download and when. Do not collect names, disability or medical history.
2. Use the [prepared host](../web-authoring.md#operator-setup). Record the tested commit, broad browser and reader combination, whether this is a first or repeat exposure, and operator preparation time. Time browser and assistive technology setup separately. Do not count provisioning or orientation as author time.
3. Start one [study session](../../../references/author-study/session.mjs) per task in a new private directory outside Git. From the checkout, supply a new path whose parent exists. Choose `pitch` or `books`. Omit `--observe` without logging consent. The host refuses execution in either mode.

   ```sh
   node references/author-study/session.mjs pitch /path/to/new-folder
   node references/author-study/session.mjs --observe books /path/to/another-new-folder
   ```

4. Open only that session's private loopback link. Keep the terminal and its address out of shared material. Check the author can reach the freshly opened page. Hand over the keyboard before the first decision. Do not fill fields, operate their reader or demonstrate the solution. Do not reuse a previous download as evidence. Stop the host with Control+C at the end.
5. Cover keyboard-only navigation and screen reader use. If one person does both, record one author and two sessions, use different tasks and note the order. Vary the assignment across authors. Do not compare speeds across different tasks or treat practice as an independent first exposure.

## Observe the first attempt

Start timing when the author begins the card. Stop at download confirmation or the author's decision to stop. Mark time at the original save and revised save if possible. Record time reading, navigating, listening, deciding and correcting as active author time. Separately time waits for the tool, including file preparation, and unrelated pauses. Use an observer's stopwatch or a participant's own timing with its source stated. Report unknown intervals as unmeasured. Do not turn an idle tab into measured effort.

For each of creation, revision, export preview and download, note the first outcome, any barrier and what happened next. Built-in clarification and help are self-service. Record their use separately. A question about the goal may be answered by repeating the task. If asked for help, preserve where independent work stopped before coaching. Record which stage needed a hint, code, selectors, a pointer, sighted help, or someone taking control. Record a later continuation separately. Do not guide an author past a barrier in order to get a completed result.

Ask after the attempt, without suggesting the correct response:

- Which version did you download, and how did you know?
- What did you expect the download to include or omit? Did it arrive?
- What input methods and built-in help did you use? Where, if anywhere, did you need someone else, code, selectors or visual information?
- What was confusing, slow or impossible? What did you do next?
- How much active time, waiting and interruption time occurred if no observer kept time?

## Reconcile locally

When enabled, `observations.jsonl` keeps ordered events with milliseconds elapsed since the first completed home request and time in the host handler. `ready` starts that clock. A later `home` may be a reload or opening history. Neither is a precise count of help requests. The handler interval excludes display, reader speech and browser download work. Never subtract it from session duration to infer active time. The pre-existing private reviews live separately in `workspace/`.

- `original` identifies an approved first version matching the assigned route. `revision` requires a second version derived from a matching original through the reviewed edit. The comparison covers start, environment, ordered controls, outcomes, values and prohibitions. Check original and revised definitions locally if recovery involves additional versions. Extra saves can represent valid recovery.
- `revisionPreview` marks preparation of the matching export. `revisionReleased` means the host supplied bytes for that preview. It does not prove receipt, reading or understanding. Require participant confirmation or a consented local check of the downloaded definition. Verify that the parent and revised journey share the same identity and that the original still exists.
- `otherSave`, `otherPreview`, `otherRelease`, `clarification`, `rejected`, `reopen` and `runPrevented` retain deviations and recovery. Resolve their meaning in the debrief. Missing or contradictory evidence remains unverified. Do not silently replace an earlier attempt.

Classify each stage as independently completed, assisted, stopped, unobserved or uncertain. Separate observed evidence from self-report. A barrier is a finding even if the author cannot finish. Report only consented, paraphrased observations, timings, counts and actionable follow-up links. Keep raw notes, responses, access links, tokens, identifiers, original files and precise timestamps out of GitHub.

## Unfamiliar site sessions for #56

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Acceptance criteria](unfamiliar-site-authoring.md#author-trial) · [Issue #56](https://github.com/coryj627/a11yquest/issues/56)

Use the consent, timing and first-attempt rules above. The earlier prepared tasks keep their visit-disabled host. The setup and task sequence below apply to the original directed exercises. For the new author-selected tasks, use the [follow-up protocol](#follow-up-after-the-directed-exercises).

The original directed exercise needs real exploration on a disposable local site. Block separate test runs, public visits, provider calls and any other network destination. A downloaded journey references this short-lived site. Do not ask the participant to execute or share it.

### Setup for the facilitator

1. Use a fresh private workspace and an empty prepared catalog per session. Serve an index and three read-only article pages on a new loopback port with the [local site helper](../../../references/playwright/site.mjs). Give each article one image link and one written title link with the same accessible name and destination. The destination has one matching main heading. Exclude other assets, scripts, forms and external links.
2. Bind the [workspace](../../../web/workspace.mjs) to this one address with [local guest exploration](../../../references/playwright/local-guest.mjs). Keep the original [authoring interface](../../../web/app.js) and [authenticated local server](../../../web/server.mjs). Restrict the host to the authoring, exploration, save, history and export actions. Permit a fresh guest visit or click only after the corresponding decision. Keep credentials out of the session.
3. Verify refusal, recovery, choice, both saves and the ZIP in a separate pilot. Give the participant a new, empty session. Never use the pilot as author evidence.
4. With observation consent, record fixed action categories, relative elapsed time and host handler duration. Keep the app's ordinary private records separate. Collect no keys, screen contents, speech or entered text in the study log.

### Task sequence

Explain the sequence in the task card, or give the revision separately after the first save. Use different synthetic titles for each session. Keep the wording neutral and avoid demonstrating controls or providing a brief to copy.

1. Provide the local site address and an initial article. Ask the participant to prepare a guest journey and decline the first visit. Introduce a title correction before allowing any site visit. The goal is to open the corrected article by its written title, end on that article and save. Record any difficulty and first outcome before proceeding.
2. After the save, give a third title. Ask the participant to revise that journey, retain the original, check what a teammate would receive and download only the revision. Stop at receipt or the decision to stop. Keep setup, unrelated pauses and conversation between assignments separate from active time.
3. Ask what happened on the site, what the participant allowed or declined, which version arrived and how they knew. Ask what the ZIP should contain or omit. Check waits, help and access methods separately. Preserve the first interruption even when the participant recovers independently.
4. Verify the original and linked revision against the assigned titles, link presentation, destinations, headings and stop. Check the selected preview and hash of the bytes released. Confirm receipt separately. Distinguish host processing, self-reported time and unobserved intervals. End the session, remove temporary study data as agreed and leave participant downloads under their control.

### Follow-up after the directed exercises

The [first sessions](../unfamiliar-site-sessions.md) were directed checks. For the next assessment, replace the article task card with the author’s own site and goal. Separately establish allowed scope before visiting or sharing information. Let the author describe the task and a change naturally. Keep the first interruption and any adaptation by the author or facilitator visible. A test on a revised tool can establish recovery on that task. Use another unfamiliar case for claims about broader transfer.

[Shared decision for #56 and #118](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Separate live compatibility work](https://github.com/coryj627/a11yquest/issues/345)

1. Use a fresh private workspace and a different unmodeled public site for each access method. The same person may participate twice. Record prior familiarity and count people separately from sessions. Check the equipment on unrelated synthetic pages. Do not visit the chosen site, prepare controls or rehearse the task before the first attempt.
2. Agree on the starting address and a routine signed-out goal. Limit the study to this guest journey and an ordinary revision. Keep separate tests, model transfers, accounts, submissions and consequential actions disabled. The author decides about each visit in the app. Use the ordinary interactive guest safeguards. Stop on a scope mismatch.
3. Give the goal without examples, button names or corrections to the author's wording. Ask the author to decline the first visit, correct the draft in their own words, then explore and save if it matches. Preserve the first interruption before offering assistance. After the first save, collect the author's own edit. Keep both versions and ask for only the revised download.
4. For #56, verify the intended actions and stop, the unchanged original, the linked revision, the local reader handoff and the selected preview against the ZIP released. Ask separately about receipt, version, contents, help and time. Separate setup, active time, interruptions and host waits. Do not infer receipt or understanding from a download response.
5. For #118, record decisions and compare like actions against the [controlled counts](../unfamiliar-site-sessions.md#routine-guest-decisions). Distinguish a deliberate refusal and fresh review from redundant permission for the same action. Check that only allowed visits reached the site. Ask what ran, what remained optional and whether any action surprised the author. Keep button counts, host requests and reported effort separate.
6. Preserve the first outcome even when the author recovers. Use consented action categories and relative times only in the study log. Keep the ordinary private workspace local, remove temporary data after reconciliation and leave downloads with the author. Report anonymized findings and limitations. An incomplete or unsupported task stays visible.
