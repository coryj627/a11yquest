# Independent public journey trial

[Milestone 6](unfamiliar-site-authoring.md) · [Technical trial #55](https://github.com/coryj627/a11yquest/issues/55) · [Destination restrictions #78](https://github.com/coryj627/a11yquest/issues/78) · [Protocol](specs/guest-trials.md#separate-authoring-from-scoring)

## H1 original and edit both completed

**On 18 December 2026, the original and its edit each passed the first validation and three independent replays, including a clean ZIP replay.** This completes the independent public requirement for [#55](https://github.com/coryj627/a11yquest/issues/55) on [merged build `af64dc8`](https://github.com/coryj627/a11yquest/tree/af64dc86c0ce3fae6dd2a2c4105fcf01508157e3). The [previous attempt](#h1-edit-at-the-index) stopped before the edited click. All eight results below come from this new series.

### How the edit was verified

The original and the requested replacement were in differently named items. The browser [verified that they shared one visible list](specs/discovered-revisions.md#another-item-in-the-same-list) before offering the replacement. The review identified both items and the proposed destination. After separate click permission, the browser verified the same list again before dispatch. The index observations agreed across two reads at each decision.

Each visit confirmed one click, the exact reserved address and a single matching level-three heading on arrival. Both versions stopped there. Independent scoring verified each candidate before save and checked its compiled plan again. Revision 2 retained the original journey and step identities, parent reference, restrictions and stopping rule. Each [reader handoff](specs/discovered-revisions.md#local-reader-handoff) and ZIP kept its own exact item, link, destination and heading level. No screen reader ran.

| First authoring attempt | Exploration | Browser work within exploration | Save | Confirmed actions |
| --- | ---: | ---: | ---: | ---: |
| Original, revision 1 | 523 ms | 501 ms | 3 ms | 1 of 1 |
| Edit, revision 2 | 430 ms | 413 ms | 3 ms | 1 of 1 |

### Independent runs of both versions

| Fresh guest run | Original runner time | Original wall time | Edit runner time | Edit wall time |
| --- | ---: | ---: | ---: | ---: |
| First validation | 303 ms | 911 ms | 302 ms | 926 ms |
| Workspace replay 1 | 284 ms | 883 ms | 311 ms | 892 ms |
| Workspace replay 2 | 284 ms | 898 ms | 302 ms | 902 ms |
| Clean ZIP replay | 293 ms | 1,334 ms | 310 ms | 1,266 ms |

Each exploration and each run used two commands and two document requests. Across ten fresh guest sessions that totals 20 requests, zero blocked and no unreached actions. The [audit](specs/guest-trials.md#independent-runs) verified separate consumed permissions, matching scripts and plans within each version, receipt hashes, ZIP checksums and inventories. Both extracted projects installed offline from their lockfiles and refused execution without a grant before the authorized replay.

### Trial conditions and remaining work

- The tracked checkout was clean. The [case tree and private reservation digest](specs/guest-cases-v1.md#version-and-independent-site) matched. The environment used Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19. Browser setup took 182 ms.
- A fresh workspace with no prepared entries reused the [locally checked interpretation](#h1-interpretation-with-the-unchanged-request) for the original. The local editor received only the saved review key and frozen edit. Scripted decisions used the reserved checks to withhold out-of-scope actions. No clarification, intervention, retry, repair or new model call occurred. Active author time was unmeasured.
- Permission covered only the index and each version’s reserved link. Site scripts, forms, accounts and interaction with the examples were excluded. This series used the full visit allowance.
- Keep the seven local cases and two prepared controls separate. The [live assisted direct link pair](guest-trials-edits.md#separate-offline-check-after-the-trial) still needs a fresh evaluation. Keep #55 and Milestone 6 open. The [independent author sessions](https://github.com/coryj627/a11yquest/issues/56) remain separate.

## H1 edit at the index

**On 18 December 2026 the original passed all four runs. The edit reached the index and stopped before a click.** The [previous attempt](#h1-public-trial-with-four-original-runs) declined the edit locally. This time the [editor](specs/discovered-revisions.md#choosing-a-different-link) accepted the change and kept the stopping rule and prohibitions. The public pair remains incomplete.

| Version | First attempt | Validation and replays |
| --- | --- | --- |
| Original | Confirmed one action, saved revision 1 and verified the local reader handoff. | Four of four completed, including the clean ZIP. |
| Edit | Opened the index. The requested link was in a differently named list item. No click or save. | Ineligible. |

### Why the edit stopped

Local review took 2 ms. A fresh guest loaded the index. Two reads agreed on one enabled text link in 29 ms. Its full name, click method and exact same-origin destination matched the private checks. The [revision check](../../web/revision.mjs) compared the proposed action with the saved one. The containing list item had a different name, so the editor reported an unrelated change before offering a click. The edit took 228 ms including 214 ms of browser work. It used one command and one document request, with none blocked.

An offline comparison reproduced the refusal. Substituting only the original item in a copy passed that comparison. Removing the item failed. The original records stayed unchanged. Matching outer roles do not establish that both links belong to the same list. [#113](https://github.com/coryj627/a11yquest/issues/113) tracks that distinction. No evidence was collected from the edited destination.

### Independent runs of the original

Browser setup took 191 ms. Exploration took 565 ms, including 542 ms of browser work. Saving took 3 ms. Two observations agreed at review, immediately before dispatch and on arrival. The link, named item, exact address, identifying level-three heading and stopping rule matched the independent checks. The reader handoff kept the observed scope and heading level. No screen reader ran.

| Fresh guest run | Runner time | Wall time | Confirmed actions |
| --- | ---: | ---: | ---: |
| First validation | 317 ms | 914 ms | 1 of 1 |
| Workspace replay 1 | 288 ms | 867 ms | 1 of 1 |
| Workspace replay 2 | 285 ms | 863 ms | 1 of 1 |
| Clean ZIP replay | 280 ms | 1,324 ms | 1 of 1 |

Exploration and each run used two commands and two document requests, with zero blocked. The [audit](specs/guest-trials.md#independent-runs) verified separate permissions, unchanged script and plan, receipt hashes, ZIP checksum and inventory. The extracted project installed from its lockfile offline and refused execution without a grant before the authorized replay.

### Build and permissions

- [Merged build `b920836`](https://github.com/coryj627/a11yquest/tree/b920836945a4c7091cf3bb9748fcb7881ba85a59) matched the tree that passed all 238 tests. The tracked checkout was clean. The frozen case tree and reservation digest matched. The environment was Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19.
- A new workspace without prepared entries continued the [accepted interpretation](#h1-interpretation-with-the-unchanged-request) after local verification of the unchanged request and proposal. The local editor received the frozen change and original review key. No new model call, transfer, clarification, intervention or retry occurred. Active author time was unmeasured.
- Fresh permission covered one guest exploration per version and four independent runs per verified version. Only the starting document and each version’s reserved link were in scope. Site scripts, forms, accounts and interactions with the example were excluded.

Keep [#55](https://github.com/coryj627/a11yquest/issues/55) and Milestone 6 open. The separate live assisted direct link pair also remains open. A new public attempt needs fresh permission.

## H1 public trial with four original runs

**On 18 December 2026 the original passed validation and all three independent replays, including the clean ZIP.** The edit stopped during local review before a visit. Both versions are required for [#55](https://github.com/coryj627/a11yquest/issues/55), so the public case remains incomplete.

| Version | First attempt | Validation and replays |
| --- | --- | --- |
| Original | Confirmed one action, saved revision 1 and verified the reader handoff. | Four of four completed. |
| Edit | Local review refused the change in 1 ms. No visit, command, save or new permission. | Ineligible. |

### Original evidence

The [previous attempt](#h1-public-trial-with-a-verified-arrival) reached the destination but stopped when saving the link’s named container. This attempt preserved the [exact scope](specs/discovered-replay.md#named-scope-of-a-public-link) in the saved plan, reader handoff and ZIP. The selected link, method, destination, sole visible level-three heading, prohibition and stopping point matched the private checks. The handoff supplies browser evidence for future reader work. No screen reader ran.

Browser setup took 188 ms. Exploration took 547 ms, including 521 ms of browser work, followed by a 3 ms save. Two reads agreed at each of the three checkpoints. The first observation took 42 ms, the pre-click check 11 ms and the destination observation 6 ms. Exploration and each of the four runs used two commands and two document requests, with zero blocked. Active author time was unmeasured.

| Fresh guest run | Runner time | Wall time | Confirmed actions |
| --- | ---: | ---: | ---: |
| First validation | 315 ms | 913 ms | 1 of 1 |
| Workspace replay 1 | 254 ms | 845 ms | 1 of 1 |
| Workspace replay 2 | 280 ms | 874 ms | 1 of 1 |
| Clean ZIP replay | 291 ms | 1,365 ms | 1 of 1 |

Each run used a separate permission and the same reviewed script. The [audit](specs/guest-trials.md#independent-runs) checked the receipt hashes, unchanged plan, script, ZIP checksum and inventory. The extracted project installed its locked dependencies offline. It refused execution without permission before the one authorized run.

### Edit and limits

The original remained intact. The [editor](../../web/revision.mjs) asked for one supported change and did not offer a visit. Two independent synthetic comparisons showed that the editor treated a choice verb as a field selection and a reminder about the stopping rule as a field name. [#110](https://github.com/coryj627/a11yquest/issues/110) tracks that review step. There is no evidence yet about the edited destination on this build.

- [Merged build `258f7aa`](https://github.com/coryj627/a11yquest/tree/258f7aa6667837549c95eef5253f75e63e591137) matched the tree that passed 236 tests. The tracked checkout was clean. The frozen case tree and reservation digest matched. The environment was Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19.
- A fresh workspace without prepared entries continued the [previous interpretation](#h1-interpretation-with-the-unchanged-request). The original request bytes and locally checked interpretation matched. The frozen edit went directly to the local editor. No new AI call, transfer, clarification, correction or retry occurred.
- Fresh permission covered one exploration per version and four independent runs per verified version. Only the index and each version’s reserved same-origin link were allowed. The guest policy excluded site scripts, forms, accounts and interaction with the example.

Keep Milestone 6 open. A further public attempt requires fresh permission. Keep the separate live assisted direct link pair open and retain all first-attempt results.

## H1 public trial with a verified arrival

**On 18 December 2026 the browser confirmed arrival for the original, then the app could not save the journey.** This was the first H1 trial to verify the requested result against the private checks. The [previous trial](#h1-public-trial-with-focused-link-checks) had no destination observation. Its cause remains unknown.

| Version | First attempt | Validation and replays |
| --- | --- | --- |
| Original | Two commands and two requests, zero blocked. One link action confirmed. Save failed during compilation. | Ineligible |
| Edit | Authorized. The original had no saved revision to edit. | Ineligible |

### What the browser verified

Two reads agreed at each of three points. The index took 43 ms to observe, the pre-click check 12 ms and the destination 5 ms. The link’s identity, destination and containing role stayed consistent through dispatch. Opening the index and following the link had separate permissions. The browser reached the exact different address. It found one visible level-three heading in page content, matching the complete link name under the [arrival rule](specs/observed-interactions.md#one-identifying-heading-on-arrival). The private evaluator checked the candidate independently, including the heading, restriction and stopping point.

The final observation was recorded 15 ms after the click was sent. Exploration took 576 ms, including 554 ms of browser work. Active author time was unmeasured. No clarification, intervention or retry occurred.

### Where saving stopped

The [workspace](../../web/workspace.mjs) consumed the approval, then stopped before writing a revision. Offline reconstruction from the original receipts reproduced the same draft and decision. The [compiler](../../skills/a11yquest-playwright/scripts/generate.mjs) rejected the named list item containing the link. A separate synthetic comparison reproduced the failure by changing only the containing role from a region to a list item. Changing the synthetic link name or result did not remove the failure. [#107](https://github.com/coryj627/a11yquest/issues/107) tracks preserving the reviewed scope through save and replay.

### Trial limits

- [Merged build `1c0ed93`](https://github.com/coryj627/a11yquest/tree/1c0ed9309ce0e3bd03a86c2c707459b5b9fb55fc) matched the code that passed all 234 local tests. The tracked checkout was clean. The reservation digest and frozen case tree matched. Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19 were used.
- A fresh workspace with no prepared entries continued the [accepted interpretation](#h1-interpretation-with-the-unchanged-request). The request bytes, rechecked parts, generated brief and starting preview matched. There was no new AI call or transfer.
- Fresh permission covered one guest exploration per version and [four independent runs](specs/guest-trials.md#independent-runs) per verified version, including a clean ZIP replay. Only the index and each version’s reserved link were in scope. No site scripts, forms, accounts or interaction with the example were allowed. There was no reader handoff, validation or ZIP.

Keep [#55](https://github.com/coryj627/a11yquest/issues/55) and Milestone 6 open. The public pair and separate live assisted direct link pair remain incomplete. Any further public trial needs fresh permission.

## H1 public trial with focused link checks

**On 18 December 2026, a11yQuest sent the approved click and stopped because it could not verify arrival.** The [earlier trial](#h1-public-browser-trial-after-the-accepted-interpretation) stopped at the index. This time, [focused observation](specs/observed-interactions.md#one-public-link) found one enabled link. Two reads agreed at review and two more agreed immediately before dispatch. Both decisions matched the reserved name and destination. No [instability code](specs/guest-observations.md#diagnosing-an-unstable-read) appeared.

| Version | First attempt | Validation and replays |
| --- | --- | --- |
| Original | Two commands and two requests, zero blocked. The click was sent. Its effect was uncertain. No action was confirmed or saved. | Ineligible |
| Edit | Authorized. Without a saved original the edit could not start. | Ineligible |

### Where verification stopped

The initial observation took 41 ms and the pre-click observation took 11 ms. The private records show distinct permissions for opening the index and activating the link. The click and its send receipt matched the reviewed action. The final check recorded `unconfirmed` 3,003 ms after the send receipt, with no destination observation. Exploration took 3,537 ms, including 3,514 ms of browser work. Active author time was unmeasured.

The [transition code](../../web/interaction.mjs) waits for the exact URL and then for one visible level-one heading before recording the destination view. Each wait allows three seconds. The record does not identify which check failed. The [original availability check](specs/guest-cases-v1.md#version-and-independent-site) matched the heading by role and name without requiring a level. It cannot establish the current page structure.

Five separate synthetic cases used the same link and guest workflow with [simulated DNS and HTTPS](../../references/playwright/document-transport.mjs). Only the destination markup changed.

| Synthetic destination | Observation saved after click | Result |
| --- | --- | --- |
| Matching level-one heading | Yes | Confirmed |
| Matching level-three heading | No | Unconfirmed after 3,000 ms |
| No heading | No | Unconfirmed after 3,001 ms |
| Different level-one heading | Yes | Unconfirmed after 10 ms |
| Two level-one headings | No | Unconfirmed after 10 ms |

A lower-level heading and a missing heading both reproduced the timing and lack of a destination observation. Neither establishes the cause on the public site. A useful next diagnostic would distinguish the URL wait, heading wait and subsequent observation in private records while retaining independent [arrival checks](specs/observed-interactions.md#stop-on-arrival).

### Scope and decision

- The [merged build `095d599`](https://github.com/coryj627/a11yquest/tree/095d599fd0d4898baa1d42f0893fc159d8644070) matched the tree that passed all 230 local tests. The tracked checkout was clean. The reservation digest and frozen case tree matched. The environment was Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19.
- This browser trial continued the [accepted interpretation](#h1-interpretation-with-the-unchanged-request). The frozen original, request bytes, locally rechecked parts, generated brief and starting preview agreed with the prior trial. A new workspace with no prepared entries received the same URL and generated brief. No new AI call, clarification, correction or retry occurred.
- Fresh permission covered one guest exploration per version and [four independent runs](specs/guest-trials.md#independent-runs) per verified version, including a clean ZIP replay. Only the index and each version's reserved link were in scope. No site scripts, forms, accounts or interaction with the example were allowed. No reader handoff, validation run or ZIP was produced.

Keep [#55](https://github.com/coryj627/a11yquest/issues/55) and Milestone 6 open. This attempt establishes stable link selection and dispatch. The public original and edit remain incomplete. The separate live assisted direct link pair also remains open. Any further public trial requires fresh permission.

## H1 public browser trial after the accepted interpretation

**On 18 December 2026, a11yQuest opened the public index and stopped before clicking.** The first read contained one enabled link with the requested name and reserved destination. The [observer](../../web/observations.mjs) marked the page evidence `unstable` during that read. The [resolver](../../web/intent.mjs) requires stable evidence before it offers a click. The destination page and its heading remain unverified.

| Version | First attempt | Validation and replays |
| --- | --- | --- |
| Original | One navigation command, one request, zero blocked requests. No click, confirmed action or save. | Ineligible |
| Edit | Authorized. The required saved original was unavailable, so the edit never started. | Ineligible |

### How the browser trial started

The trial continued the [accepted Sonnet interpretation](#h1-interpretation-with-the-unchanged-request). The operator rechecked its three parts locally against the frozen original. The 4,817 request bytes, checked parts and app-generated brief matched the earlier records. A fresh workspace with an empty catalog received the URL and that generated brief unchanged. Its preview matched the cancelled one on the link, arrival check and full prohibition. The original wording and interpretation remained in the private trial record. This measures the browser stage only. It gives no new result for unaided parsing or a live end-to-end AI session.

Fresh permission covered one guest exploration per version and [four independent runs](specs/guest-trials.md#independent-runs) per verified version, including a clean ZIP replay. The scope was the index and one reserved same-site link per version. Site scripts, forms, accounts and interaction with the example were excluded. No new model call, clarification, correction or retry occurred.

### What the evidence establishes

- The [merged build `60a14d5`](https://github.com/coryj627/a11yquest/tree/60a14d5fe19d435e84b68faa593514b19b146d02) had a clean tracked tree and unchanged application code since the interpretation. The [reservation digest and case tree](specs/guest-cases-v1.md#version-and-independent-site) matched. The trial used Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19.
- Exploration took 431 ms, including 410 ms of browser work and a 100 ms initial observation. Active author time was unmeasured. The start, observation and stop records agreed on the fresh visit. Checking the saved observation offline reproduced the `evidence` stop. There was no dispatch record, saved version, reader handoff or ZIP.
- The observer made one read. It can stop there if control counts disagree with the accessibility snapshot, the URL changes or the dialog count changes. The record does not distinguish those causes. It cannot establish a site defect or a change to the requested link.
- In a separate synthetic check, a stable page produced one link choice after two reads. Removing an unrelated button between the accessibility snapshot and the control count reproduced the one-read stop with the link still present. Removing the link also caused a stop. This demonstrates a possible mechanism only. All 92 local interpretation, provider and evaluation tests and 63 observation and exploration tests passed.

Keep [#55](https://github.com/coryj627/a11yquest/issues/55) and Milestone 6 open. The next useful diagnostic is to record which stability check failed, without retaining page content or relaxing the [two-read requirement](specs/guest-observations.md). The independent public pair and separate live assisted direct link pair remain unverified. Any further public trial needs fresh permission.

## H1 interpretation with the unchanged request

**On 18 December 2026, the original H1 brief reached the visit preview without clarification.** The [previous attempt](#h1-interpretation-without-the-generic-stop) and this one used identical requests. The checked `link`, `stopAtPage` and `forbid` parts matched exactly, including the source quotes, target and proposed wording. The difference was in [local validation](specs/ai-context.md#checking-the-original-phrase). After [PR #95](https://github.com/coryj627/a11yquest/pull/95), a11yQuest accepted the arrival condition that had previously prompted a question.

The local preview contained one link matching the private check, a stop on arrival and the full prohibition on further interaction. The operator cancelled the preview before granting a visit. The cancellation record showed zero browser commands, requests, blocked requests and browser milliseconds. No action was confirmed.

| Measurement | H1 original on [merged build `0969dc7`](https://github.com/coryj627/a11yquest/tree/0969dc771f152f16fcd3d3725d53201405f7950f) |
| --- | --- |
| Reported model and requested effort | `claude-sonnet-5-5`, medium |
| Provider calls and wait | 1 call, 1,525 ms |
| Reported usage | 1,411 input tokens, 107 output tokens |
| Estimated cost | US$0.003892 at the [configured rates](specs/provider-requests.md#limits-and-private-records) |
| Clarifications and corrections | None |

The audit verified the [frozen reservation and case tree](specs/guest-cases-v1.md#version-and-independent-site), the 4,817-byte body against both the approved preview and previous release, and one fresh pair of receipts against the checked interpretation. The site address, paths, private checks, edit and prior replies stayed local. Approval covered one original interpretation with a 30-second timeout, 1,024 output tokens and US$0.05 reserved locally. There was no retry, fallback or tool use. Active author time was unmeasured. All 92 local tests passed separately.

This establishes that the original can reach review on this attempt. The destination and heading have yet to be verified in the browser. No journey was saved, edited or replayed. Independent public completion remains open under [#55](https://github.com/coryj627/a11yquest/issues/55).

## H1 interpretation without the generic stop

**On 18 December 2026, Sonnet chose `stopAtPage`. The app still asked “Where should the journey end?”** The model returned `link`, `stopAtPage` and `forbid` in order. The link matched the private check. The three source quotes and the restriction matched the [previous interpretation](#h1-interpretation-after-structured-stops). Sonnet did not request clarification.

The [local interpreter](../../web/interpret.mjs) translated the selected check to “Stop when the linked page opens”. An offline check of the saved proposal confirmed that the [route parser](../../web/intent.mjs) understood this wording as one link, arrival on its page and one prohibition. The interpreter also checks whether the original phrase supports the selected condition. Neither its known arrival phrases nor its more general page reference check recognized the author's wording. That local check raised the same question on the same phrase and withheld the visit preview. Browser verification remains untested for H1.

| Measurement | H1 original after [PR #92](https://github.com/coryj627/a11yquest/pull/92) |
| --- | --- |
| Reported model and requested effort | `claude-sonnet-5-5`, medium |
| Provider calls and wait | 1 call, 2,080 ms |
| Reported usage | 1,411 input tokens, 107 output tokens |
| Estimated cost | US$0.003892 at the [configured rates](specs/provider-requests.md#limits-and-private-records) |
| Intervention | One local question, no answer or correction |

The trial used [merged build `347de2c`](https://github.com/coryj627/a11yquest/tree/347de2ccd902f4d6284281afe0ddb2804d7c42b9) and the unchanged [frozen reservation and case tree](specs/guest-cases-v1.md#version-and-independent-site). The task and guest constraints were identical to the previous request. The [public instructions and response format](specs/ai-context.md#structured-link-stops) removed the generic choice. The 4,817-byte request matched the approved body byte for byte. One new pair of receipts matched the checked interpretation. The site address, paths, private checks, earlier responses and edit stayed local.

Approval covered one original interpretation with a 30-second limit, 1,024 output tokens and US$0.05 reserved locally. There was no retry, fallback, tool use, site request, save, edit or replay. Active author time was unmeasured. All 88 local tests passed separately. [Issue #55](https://github.com/coryj627/a11yquest/issues/55) remains open.

## H1 interpretation after structured stops

**On 18 December 2026, Sonnet selected the generic `stop` option again.** The [four new link checks](specs/ai-context.md#structured-link-stops) were present in both the instructions and response format. The model returned `link`, `stop` and `forbid` in order. The link matched the private check, and the stopping instruction and restriction retained the author's wording.

The [local interpreter](../../web/interpret.mjs) accepted the source quotes but could not turn the generic stop into a destination check. It asked “Where should the journey end?” and withheld the visit preview. The checked proposal and local question matched the [earlier interpretation](#ai-interpretation-on-18-december-2026) exactly. This attempt did not exercise a structured link check or establish why the model chose the generic option.

| Measurement | H1 original after [PR #89](https://github.com/coryj627/a11yquest/pull/89) |
| --- | --- |
| Reported model and requested effort | `claude-sonnet-5-5`, medium |
| Provider calls and wait | 1 call, 2,403 ms |
| Reported usage | 1,368 input tokens, 103 output tokens |
| Estimated cost | US$0.003766 at the [configured rates](specs/provider-requests.md#limits-and-private-records) |
| Intervention | One local question, no answer or correction |

The trial used [merged build `22de774`](https://github.com/coryj627/a11yquest/tree/22de7744a41dbbccb9a68d4e7c1e13c9954af588) and the unchanged [frozen reservation and case tree](specs/guest-cases-v1.md#version-and-independent-site). The task and guest constraints matched the previous request. The instructions and schema changed. The 4,692-byte release matched the newly approved body byte for byte. The audit matched one fresh pair of provider receipts to the local interpretation. The site address, destinations, private checks, edit and earlier responses stayed local.

Approval covered one interpretation with a 30-second timeout, 1,024 output tokens and US$0.05 reserved locally. There was no retry, fallback, tool use, site request, save, edit, validation or replay. Active author time was unmeasured. The 86 local tests passed separately. Independent public completion remains open under [#55](https://github.com/coryj627/a11yquest/issues/55).

## AI interpretation on 18 December 2026

**Sonnet identified the requested link, stopping instruction and prohibition. The app still needed clarification.** The model returned three separate parts in order. The link matched the private check. The stopping instruction and restriction preserved the author's words.

The [local interpreter](../../web/interpret.mjs) accepted all three source quotes. For a stop, the response format carries the quote and an optional heading name. The [local rules](../../web/intent.mjs) still have to translate the wording into something the browser can verify. They could not do that here. The app asked “Where should the journey end?” and offered no journey for approval. The model did not ask a question.

| Measurement | H1 original only |
| --- | --- |
| Provider and reported model | Anthropic Messages, `claude-sonnet-5-5` |
| Requested effort | Medium |
| Provider calls and wait | 1 call, 1,942 ms |
| Reported usage | 1,155 input tokens, 103 output tokens |
| Estimated cost | US$0.003340 at the [configured rates](specs/provider-requests.md#limits-and-private-records) |
| Intervention | One local question, no answer or correction |

### Scope and evidence

- On [build `e213d28`](https://github.com/coryj627/a11yquest/tree/e213d28a753b9caf5437850096dd774dafd08571), the [frozen reservation](specs/guest-cases-v1.md#version-and-independent-site) and case tree matched. The reviewed 3,995-byte request matched the released body byte for byte. The original wording, including the link label, went to the provider with the public guest constraints and response format. The address, destination paths, private checks, edit and earlier attempts stayed local.
- Permission covered one interpretation with a 30-second limit, 1,024 output tokens and US$0.05 reserved locally. The audit matched the start and finish records to the checked interpretation. No retry, fallback, tool use or second transfer occurred. Active author time was unmeasured.
- This separate measurement leaves the [three earlier attempts](#result-on-18-december-2026) intact. No site request, browser action, save, edit, validation or replay took place. Public completion remains unverified under [#55](https://github.com/coryj627/a11yquest/issues/55).

## Result on 18 December 2026

**H1 stopped again at local review.** After [PR #85](https://github.com/coryj627/a11yquest/pull/85), the app retained the prohibition on further interaction but still could not turn the stopping instruction into a destination check. It never opened the site. Availability, the destination and browser behavior remain untested.

| Version | Authoring result | Validation and replays |
| --- | --- | --- |
| Original | One preview took 3 ms. The app flagged the stopping instruction on line 1. No action was confirmed or saved. | Ineligible |
| Edit | Authorized but required the saved original. No edit was attempted. | Ineligible |

### Verification

- The trial used [merged build `ea19453`](https://github.com/coryj627/a11yquest/tree/ea194531e298c6b3ee6a24a08807720d23e3e380) with a clean tracked tree, Node 24.19.0 and Playwright 1.66.0. The [reservation digest and frozen case tree](specs/guest-cases-v1.md#version-and-independent-site) matched.
- Fresh permission covered one guest exploration per version and four independent runs per verified version, including a clean ZIP replay. Only the index and one reserved same-origin link per version were in scope. Scripts, forms, accounts, further interaction and model access were excluded.
- The private session ID was new. The input, retained prohibition, stopping instruction and first reported problem matched the [17 December follow-up](#result-on-17-december-2026). The preview and stop records agreed on zero commands and zero browser time. The stop record showed zero requests and zero blocked requests. The workspace remained empty.
- There were no questions, corrections, retries, substitutions or AI calls. Active author time was unmeasured. The 51 local evaluator and simulated provider tests passed separately.

### Decision

Keep [#55](https://github.com/coryj627/a11yquest/issues/55) and Milestone 6 open. The three independent attempts remain separate. None reached the site. The seven local cases and prepared controls retain their previous results. This trial provides no evidence about AI-assisted interpretation. Keep the reservation out of development and obtain fresh authorization for any further trial.

## Result on 17 December 2026

**H1 stopped during local review, before a site request.** The app recognized the instruction to avoid further interaction. It also detected a stopping instruction, but could not determine what to verify after following the link. The public site's availability and behavior remain unknown.

| Version | Authoring result | Validation and replays |
| --- | --- | --- |
| Original | Review stopped after 3 ms. One requested link remained unconfirmed. No journey was saved. | Ineligible |
| Edit | Required the saved original. No edit was attempted. | Ineligible |

The [earlier attempt](guest-trials-sonnet.md#public-case-and-prepared-controls) reported a restriction it could not enforce. The two previews contain the same starting address, task, prohibition and stopping instruction. This time the first reported problem was the stopping point. Neither attempt reached the browser.

### Evidence and limits

- Used [build `168b189`](https://github.com/coryj627/a11yquest/tree/168b189b3480fa72dcc2007ce1fcb3677a985160) from [PR #83](https://github.com/coryj627/a11yquest/pull/83) with a clean tracked tree, Node 24.19.0 and Playwright 1.66.0. The [reservation digest and frozen case tree](specs/guest-cases-v1.md#version-and-independent-site) matched.
- Fresh permission covered one signed-out exploration per version and four independent runs per verified version, including the ZIP. Only the starting document and the chosen same-origin link were in scope. Scripts, forms, accounts, AI transfers and actions at the destination were excluded.
- The private preview and stop records agree on zero browser commands and zero browser time. The stop record shows zero requests and zero blocked requests. The workspace was empty. No clarification, intervention, retry, model call or substitute journey occurred. Active author time was unmeasured.

### Decision on 17 December

Keep #55 and Milestone 6 open. Neither version earned independent completion credit. The seven local cases and prepared controls retain their previous results. Track the unresolved stopping point in #78. Use unrelated examples for development and keep the reservation private. Any new trial needs fresh permission. If the case is used for tuning, reserve a different independent case first.
