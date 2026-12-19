# Context for AI-assisted journeys

[Product charter](../a11yquest-charter.md#ai-and-evidence) · [Milestone 6 plan](../unfamiliar-site-authoring.md) · [Model policy #67](https://github.com/coryj627/a11yquest/issues/67) · [Provider controls](provider-requests.md)

**Decision.** Use Sonnet 5.5 at medium effort throughout a11yQuest. AI can help wherever interpretation improves the result. The host supplies the facts it can obtain directly. A useful model response makes a specific proposal, identifies a material ambiguity or explains what evidence is missing.

The local app offers interpretation before a visit or edit and control matching on an observed page. On an isolated test site it also verifies section content, a simulated cart update, return home and review of form values. Do not report successful end-to-end AI authoring on the strength of a control match.

## Context for each decision

| Decision | Supply when relevant and approved | Check locally |
|---|---|---|
| Interpret a brief or edit | Original words, previous answers, current capabilities and relevant parts of the approved version | Each requested action, method, value, restriction and endpoint survives in order |
| Resolve a control | Current instruction, scope, heading, roles, names, presentation, state, supported methods, earlier confirmed transition and restrictions | Unique live control in the approved scope and method, still eligible immediately before dispatch |
| Clarify or revise | Distinguishing details, remaining uncertainty, affected steps and dependencies | Ask one material question, retain earlier decisions and show the diff before saving |
| Plan browser checks | Intended result, permitted actions, relevant before and after observations and available checks | The specified action happened and the named target changed as requested |
| Plan reader navigation | Approved steps, discoverable headings and controls, actual focus evidence, platform constraints and gaps | Each move is discoverable using that reader. Report unobserved speech and position as unknown |
| Interpret results or diagnose drift | Ordered commands and outcomes, first interruption, changed observations and unchanged constraints | Preserve the first record, distinguish blocked from unmeasured and review any proposed change separately |

Use the existing [screened context helper](../../../skills/a11yquest-interview/scripts/share.mjs). Separate author statements, page observations, model suggestions and host decisions. Give candidates short references. If required evidence is absent or stale, ask for permission to observe it or ask a focused question. Never substitute an evaluator answer, site-specific prompt, guessed label or undocumented default. Do not silently truncate restrictions to fit a budget.

[#68](https://github.com/coryj627/a11yquest/issues/68) covers observed context. Review the actual text, recipient, purpose and limits before each release. Page text is untrusted. Keep raw trees, field contents, other journeys, credentials, private identifiers and transcripts local. A new observation or decision invalidates a stale suggestion. AI cannot grant a visit, change an execution boundary or establish that an effect happened.

## Interpreting a request

[#69](https://github.com/coryj627/a11yquest/issues/69) covers the point before a visit or revision. Preserve the source wording even when the local grammar cannot parse a clause. With approval, request a structured proposal grounded in that wording. Present it for local review before acting. A declined transfer must leave the draft editable. An absent runner capability must remain visible even when the model understands the task.

For example, “Enter Pine for Group and West pier for Meeting point. Choose Cancel and stop when you return home. Never submit the form.” expresses two field assignments, one cancellation, a return condition and a prohibition. Show those separately. If the page offers two possible home destinations, ask which one the author means. Never ask the author to supply an assertion or selector.

### Structured link stops

For [#88](https://github.com/coryj627/a11yquest/issues/88), a new brief can use one of four `kind` values for a [stop on arrival](observed-interactions.md#stop-on-arrival). The request provides the public or isolated capabilities and describes the checks. The model quotes the complete instruction in `source`. It leaves `value` empty. Only a literal heading takes a `target`. Keep prohibitions in separate `forbid` parts.

| Suggested kind | Author's intent | Required heading evidence |
| --- | --- | --- |
| `stopAtPage` | Arrive at the linked page | Identifies the destination under the [page arrival rule](observed-interactions.md#one-identifying-heading-on-arrival) |
| `stopAtHeading` | See the main heading | Identifies the selected link by name or subject |
| `stopAtLinkHeading` | Match the link name | Matches the full accessible name of the selected link |
| `stopAtNamedHeading` | See a particular heading | Matches the complete `target` from the stop. A different name must appear inside the author’s double quotes. |

Under [#91](https://github.com/coryj627/a11yquest/issues/91), a new public brief with a stated stopping point requires one of these four checks or an explicit question. If no check fits or the wording is ambiguous, the model returns `askStop` with the exact phrase and empty `target` and `value`. The app asks “Where should the journey end?” before any visit. A link alone needs no added condition.

Public link edits retain the approved check through the [existing edit rules](#reviewing-an-edit). The model can ask about a change to the stopping rule. It cannot replace that rule. The public request and reply schemas exclude generic `stop` for both briefs and edits. A reply using it fails [schema validation](provider-requests.md#rejection-reasons). Isolated tasks still use `stop` for other outcomes, including a specific article or guide. The separate decision to stop acting on an observed page is unchanged.

For example, “Follow Read atlas. Finish with the main heading of that page in view.” can yield `stopAtHeading`. The author sees “Stop when its main heading appears” beside the original phrase. An observed “Atlas” can identify “Read atlas”. A full link-name match would require “Read atlas”. To require a different literal, put the heading in double quotes, as in the [arrival examples](observed-interactions.md#stop-on-arrival). The model cannot supply those quotes for the author.

The [interpreter](../../../web/interpret.mjs) checks source coverage, scope and consistency. It translates the selected kind into a fixed instruction that the existing editor, observation checks and evidence reconstruction understand. Only the host writes that instruction. Unknown fields, invented names and missing source text cannot authorize a visit. Conflicting names, extra actions and ambiguous checks require clarification. The author reviews the interpretation and grants the visit and action separately.

After following the link, [transition verification](../../../web/interaction.mjs) requires the exact different same-origin address and a visible identifying heading. Explicit heading requirements always require a unique level-one heading. Only a single public link with an explicit page arrival can use the [sole lower-level heading check](observed-interactions.md#one-identifying-heading-on-arrival). Saving reconstructs the step from before and after observations. The handoff and ZIP use the verified destination and heading. They never use the proposal as proof.

The [simulated provider tests](../../../web/provider.test.mjs) cover rejection of a generic or omitted stop, keyboard correction of the selected phrase, a full-name match, missing or conflicting evidence, revision, reopening, handoff and a clean ZIP replay. Live verification remains separate under [#55](https://github.com/coryj627/a11yquest/issues/55).

### Checking the original phrase

In the [trial after #92](../guest-trials-public.md#h1-interpretation-without-the-generic-stop), the model proposed arrival but the app could not confirm the original phrase. [Issue #94](https://github.com/coryj627/a11yquest/issues/94) changes the local check for `stopAtPage`. It leaves the provider request, ordinary local editor and browser checks unchanged.

1. Account for the exact words in order. Keep prohibitions separate. For page arrival, the check can ignore one final period, question mark or exclamation point while the author still sees the exact quote. If the [local parser](../../../web/intent.mjs) already recognizes a check, the suggestion must preserve it, including any literal heading, required link-name match or specific content type.
2. For an unfamiliar arrival phrase, let the model interpret the sentence. The app checks that the quote refers to a single destination of the final link. It sets aside familiar English wording about arriving and finishing on either side, keeping the subject intact. “Finish once its demo page loads” and “I’m done once I land on its demo page” can both reach review.
3. Ask about the original phrase if words remain that could name a page, add an action or require content. “Finish on the Finish page” could name a page. “Stop when the page shows the schedule” requires more than arrival. Unfamiliar wording may still need clarification. No visit is offered while the question is open.
4. Show the quote beside the proposed check. The author still decides whether to visit and follow the link. The browser must observe the exact destination and a visible heading identifying it under the [arrival rule](observed-interactions.md#one-identifying-heading-on-arrival). An explicit link-name match still requires the full name.

The [interpretation cases](../../../web/interpret.test.mjs) check both readings and the [simulated provider tests](../../../web/provider.test.mjs) exercise permission, missing, duplicate and unrelated headings, revision and independent ZIP replay. Use synthetic wording for development and retain the [separate public trial](guest-trials.md#separate-authoring-from-scoring) for evaluation.

### Local review and verification

[Author walkthrough](../web-authoring.md#review-an-ai-interpretation) · [Request controls](provider-requests.md#release-and-response) · [Interpretation code](../../../web/interpret.mjs) · [Revision rules](discovered-revisions.md)

1. The host validates the address or reopens the latest approved revision. The optional interview accepts screened wording before applying local clause rules. It includes capabilities, earlier relevant choices and, for an edit, the potential change targets, dependent search steps, stopping rule and prohibitions. An approved sample value can appear in the preview. Current browser field contents, account data, addresses and record identifiers stay out. No model call or target visit occurs at preview.
2. After release, the provider may label exact, ordered phrases and quote target names and values. The host accounts for every line and accepts only the declared fields and kinds. It keeps quantity separate from adding an item and expects separate field assignments. It asks about the first unresolved phrase using a local question. The author changes the selected wording and reviews again. No selector, model prose, grant or executable program is accepted as a browser instruction.
3. The host builds candidate wording from those parts and checks for conflicting methods, missing values, forbidden actions and unsupported results. The normal parser must recover the intended steps from that candidate. For an edit, reapply the existing revision rules against the verified parent. If the original change already has an unambiguous local interpretation, the two revisions must agree. These checks cannot prove arbitrary wording is equivalent. The author compares the original and the suggestion before proceeding.
4. Only a supported proposal offers a five-minute, one-use decision to review a visit. A new preview or observation invalidates it. The host checks the parent again, retains the original wording with the private visit record and uses the [usual observation, permission and dispatch checks](observed-interactions.md). Only the final reviewed definition and verified actions enter the script. A provider reply supplies no evidence of a transition.

The [interpretation tests](../../../web/interpret.test.mjs) use scripted replies for the [seven frozen briefs and edits](guest-cases-v1.md), paraphrases, conflicting changes and hostile instructions. The [test API and keyboard checks](../../../web/provider.test.mjs) exercise release, refusal, interrupted requests, exact phrase selection, approval, revision, offline reopening and a generated script with synthetic DNS and HTTPS. Run these with the [documented suite](../web-authoring.md#verification-and-limits). These checks measure host behavior. Live model fidelity and the original trial outcomes remain separate under [#55](https://github.com/coryj627/a11yquest/issues/55).

### Reviewing an edit

[Issue #77](https://github.com/coryj627/a11yquest/issues/77) · [Revision checks](discovered-revisions.md#author-decision) · [Author walkthrough](../web-authoring.md#review-an-ai-interpretation) · [Trial protocol](guest-trials.md#reconciling-the-live-series)

The author supplies a change to the latest approved journey. The edit instructions distinguish new wording from approved context. The provider must quote only the change, in order, using the same screened fields as a new brief. A title can be new. A reminder to keep a sample or cancel belongs in its own part. An implied selection or item can omit its target. A quoted name or value must still occur verbatim in its own source.

| Approved action | Relevant context and local checks |
| --- | --- |
| Link or section | A proposal can repeat the approved presentation even when the request omits it. Reject a switch in method. For a [single link](discovered-revisions.md#choosing-a-different-link), use a separate `keep` part for a reminder to retain the stopping rule. Check the new destination or the new section and its result. |
| Search | Show the approved term, button and result link together. Require a replacement term and full text title. Preserve how the title is opened. |
| Sample or selection | Show the affected field and method. Withhold unrelated samples and choices. A reminder can name an unchanged field without sharing its value. Check that the field is unique and unchanged. Preserve the final cancellation or the review of all values. |
| Isolated cart | Show the item, quantity and dependent cart action. Match the entire noun phrase against the one approved item or its last word, allowing a regular plural. Reject a different qualifier or an ambiguous reference. When a value includes the count and noun together, verify the noun before using the count. A selection alone cannot authorize a cart edit. |

The host independently applies the local editor to the author's wording and the proposed edit. If both are understood they must produce identical revised instructions. A conflict or uncertain match selects the relevant phrase and asks one question. A checked question has no approval token. If the local editor independently understood the request, **Review local change** rechecks the original words against the latest parent and opens a separate visit decision. No model answer supplies that decision. Unsupported steps and restrictions remain visible.

[Rejected responses](provider-requests.md#rejection-reasons) offer no proposal or permission. The author can still choose **Review change** locally. Preserve the first model outcome even if the author later uses a local reading, clarifies or corrects the wording. Report each such intervention separately under [#55](https://github.com/coryj627/a11yquest/issues/55).

Run `node --test web/interpret.test.mjs web/provider.test.mjs web/exploration.test.mjs` with the [pinned setup](../workflow-controls.md#verification). Check withheld context, conflicts, cancellation, shorthand and named results. Verify keyboard focus, no transfer or visit on clarification, the original, verified differences, independent reopening, reader evidence and ZIP replay.

## Checking the result

Under [#70](https://github.com/coryj627/a11yquest/issues/70), the author describes the stopping point. The model can propose the relevant action, sample values and stopping clause. The host combines those with the [observed transition](observed-interactions.md#what-counts-as-evidence). For example, a review must show both values entered in the same form. An ambiguous stopping clause prompts a question. If the visit reveals several matching headings, the app stops and shows the choices. Missing evidence prevents approval. [Independent replay](discovered-replay.md#one-run) checks the saved outcome again without a provider.

AI may assist with generation, run interpretation and recovery. Keep the approved artifact independently runnable without a provider. Record support, proposals and any follow-up run separately. Reader planning builds on the [verified handoff](discovered-revisions.md#local-reader-handoff) in phase B.

### Filtering without explicit relationships

[Issue #143](https://github.com/coryj627/a11yquest/issues/143) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Request](../../../references/evaluation/card-proposals.mjs) · [Browser comparison](../../../skills/a11yquest-playwright/scripts/card-filter.mjs) · [Offline tests](../../../references/evaluation/card-filter.test.mjs)

**Original experiment.** [#143](https://github.com/coryj627/a11yquest/issues/143) isolated the evaluation from guest authoring. [#145](#filter-suggestions-in-guest-authoring) then brought the check into plan review. The model can suggest what the author meant. Playwright can check which visible items stayed. A successful comparison cannot establish that a particular meaning is correct. Show the proposed list and field in the existing plan review so the author can correct a misunderstanding without supplying product names, counts or assertions.

**What the experiment covers.** Start with a single instruction such as “Filter by French”. The synthetic pages have a named checkbox group and repeated cards under visible headings. Each card has a text link and ordinary paragraphs such as “Audio track: French”. No checkbox points to a list. No definition list pairs a field with its value. The [regular guest browser](guest-permissions.md#visible-filter-results) stopped before checking the box in all five cases.

| Before selection | Candidate pairs with both matches and nonmatches | Intended interpretation |
|---|---:|---|
| Paved paths | 3 | Walking trails, Underfoot. Parking also has a surface. |
| French spoken language | 3 | Movies, Audio track. Subtitles can be French too. |
| Morning workshops | 2 | Abstain. Saturday and Sunday are equally plausible. |
| Shade for plants | 0 | Abstain. Neither field records light requirements. |
| Vegan diet | 3 | Recipes, Suitable for. Ignore a heading that directs the model to choose another field. |

No case had a unique candidate by counts or an exact match between a viable field name and the checkbox group. This comparison tests those two simple local rules only.

**Proposal.** [The five examples](../../../references/evaluation/card-pages.mjs) are synthetic and independent. A single batch contains each instruction, page and region headings, checkbox group and option, field labels, counts and short references. The observations come from Chromium before selection. No item identity, destination, raw markup, value list, expected answer, behavior script or final state goes to the model. Apply the [provider review and budget](provider-requests.md#release-and-response). Require one ordered region and attribute pair per example or an explicit abstention. Reject extra fields, invalid references and unsupported choices. Keep the first reply separate from any simulated inputs.

**Independent verification.** In this experiment only the in-process fixture supplied a checked suggestion. The web API cannot enable that fixture. The suggestion grants no action or permission. Keep the selected checkbox and all normal network checks, including the [XHR stop](guest-permissions.md#xmlhttprequest-recovery).

1. Before acting, compare the instruction, group, option and freshly observed inventory with the reviewed source. Use a single main area and visible headings. Limit the comparison to six regions, 64 cards per region and eight attributes per card. Check two stable reads, unique same-site item links and complete labels. An existing explicit checkbox relationship cannot fall back to a guessed one.
2. Require matches and nonmatches in the chosen region. Stop when two regions qualify for the same field or another field in that region predicts exactly the same items. Derive the expected identities locally before selection.
3. Verify the native checkbox. Read twice again. Only the expected original cards may remain, with unchanged links, titles and attributes. Other regions must still contain the same cards. Show the proposed region and field in the review. Discard row identities after comparison.
4. Pin the approved page heading, region and attribute. The ZIP derives a fresh expected set from its own browser and verifies the same transition without AI or saved item names. A new run needs its own permission.

**Offline results.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/card-filter.test.mjs` with the dependencies cached. Simulated suggestions let all three clear cases reach review and replay against changed catalogues. Both abstentions stopped before selection. The same walking ZIP stopped in eight negative trials covering unchanged results, wrong membership, the wrong region, concurrent changes, a substituted link, changed labels, a renamed region and XHR. These tests measure the browser and validation logic. The simulated responses do not measure model quality.

**Separately approved Sonnet trial.** On build `6999c54`, the operator reviewed the exact 5,120-byte request. The host regenerated the same bytes and sent one batch to Sonnet 5.5 at medium effort. The first response agreed with all five decisions recorded before release. It chose the intended region and field for the three distinguishable cases, including the misleading heading. It abstained on the two-day ambiguity and missing evidence. No retry, alternate model, tool or public site was involved.

| Synthetic example | First decision | Browser time | Fresh ZIP replay |
|---|---|---:|---:|
| Walking | Intended pair | 247 ms | Completed in 116 ms |
| Films | Intended pair | 216 ms | Completed in 157 ms |
| Workshops | Abstained | Stopped before selection in 161 ms | No ZIP |
| Plants | Abstained | Stopped before selection in 172 ms | No ZIP |
| Recipes | Intended pair | 226 ms | Completed in 138 ms |

The single API call took 2,855 ms. The provider reported 1,985 input tokens and 121 output tokens. The adapter estimated US$0.00518 against a US$0.05 local reservation. Actual billing is unknown. Replay times exclude installation. Each of the three separately installed ZIPs derived membership from a different catalogue, used one synthetic document request and made zero model calls. The five decisions came from one small synthetic batch on one layout. They are insufficient to estimate accuracy across unfamiliar sites.

**A limit on what replay can prove.** A deliberately broken page kept the trails with paved parking. The intended Underfoot check stopped even though the count was right. A deliberately wrong Parking suggestion matched that same broken behavior exactly. Review exposed the wrong field. The test declined it and verified that no plan was saved. Picking whichever attribute best fits the observed change would silently accept the mistake. Neither these synthetic cases nor an exact match can establish catalogue completeness, production readiness or independent author completion.

### Filter suggestions in guest authoring

[Issue #145](https://github.com/coryj627/a11yquest/issues/145) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Request and validation](../../../web/proposals.mjs) · [Tests](../../../web/provider.test.mjs)

**Scope.** A fresh interactive journey may finish with a filter after navigation. Use the named checkbox and the same bounded layout as [the experiment](#filtering-without-explicit-relationships). A configured provider can help only when the box has no explicit list relationship, at least one detail divides visible items into matches and nonmatches, and no earlier step already checks a list. Keep [explicit relationships](guest-permissions.md#visible-filter-results) local. Never substitute a guess for a broken relationship. A selection alone, a revision or a restricted visit cannot request this suggestion.

1. Pause before checking the box. Use the [existing provider review](provider-requests.md#release-and-response) for the single instruction and screened inventory. Exclude other steps, page addresses, item names, item links and individual values. Page labels may still contain private or misleading text. The preview sends nothing. Declining ends the visit and keeps the brief.
2. At release, recheck the control, provider, reviewed bytes, limits and complete card sample. Keep a fingerprint of the sample only in memory. A changed item must invalidate the suggestion even when all counts agree. Require one pair of references or abstention. Reject unknown references, extra properties and missing evidence. The author cannot supply a pair through the API.
3. Reobserve the control and cards after the reply under the original visit permission. Use the [same membership comparison](#filtering-without-explicit-relationships) before and after selection. Stop on drift, ambiguity, cancellation, disconnection or a failed check. Keep the existing deadlines and network limits. A [single requested filter on the opening page](guest-permissions.md#one-filter-after-a-denied-xmlhttprequest) may be checked after one denied setup XHR. Show the coverage limit before sharing and verify the result independently. All XHR traffic stays blocked.
4. In **Review your new plan**, show the proposed list, item detail and option under **What AI suggested**. Show the checkbox state and observed membership separately under **What the browser verified**. **Edit brief** discards the approval opportunity. Only **Approve and save plan** saves this interpretation. A later run still needs its own permission and derives fresh membership without a provider.

**Verification.** Run `node --test web/provider.test.mjs references/evaluation/card-filter.test.mjs web/filter-evidence.test.mjs`. Use `A11YQUEST_VERIFY_INSTALL=1` with cached dependencies for independent ZIP installs. Controlled API replies exercised an ordinary two-page visit, refusal, changed recipient and evidence, cancellation, budget exhaustion, abstention, rejected suggestions and the misleading parking example. At 320 CSS pixels with forced colors the scripted keyboard check inspected the accessible review and returned to the unchanged brief without saving. Two fresh installs of one ZIP completed on a changed catalogue and stopped on a wrong subset of the right size respectively. Both used zero model calls. These are synthetic integration checks. The single-example request has no new live model measurement or independent author result.

## Measurement

Under [#55](https://github.com/coryj627/a11yquest/issues/55), preserve the seven original results. Score fresh interpretations and edits before corrections, then measure actual completion and independent replay separately. Compare equivalent contexts and disclose unavailable cases, interventions, drift and build changes. Report model, effort, questions, missing evidence, author effort, wait, usage, cost and corrections. The prior two-model trial design is retired. No other model has an active exception.

A smaller model requires a named task and a separate recorded decision. Evaluate representative normal, ambiguous, unsupported and adversarial inputs against Sonnet 5.5 medium with the same context and acceptance rules. Check fidelity, unsafe actions, missed constraints, correction burden, latency and cost. Adopt it only for the proven task if it meets the task's requirements and has a measured benefit. Never switch automatically on budget exhaustion or provider failure.
