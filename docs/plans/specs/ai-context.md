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

### Local review and verification

[Author walkthrough](../web-authoring.md#review-an-ai-interpretation) · [Request controls](provider-requests.md#release-and-response) · [Interpretation code](../../../web/interpret.mjs) · [Revision rules](discovered-revisions.md)

1. The host validates the address or reopens the latest approved revision. The optional interview accepts screened wording before applying local clause rules. It includes capabilities, earlier relevant choices and, for an edit, the potential change targets, dependent search steps, stopping rule and prohibitions. An approved sample value can appear in the preview. Current browser field contents, account data, addresses and record identifiers stay out. No model call or target visit occurs at preview.
2. After release, the provider may label exact, ordered phrases and quote target names and values. The host accounts for every line and accepts only the declared fields and kinds. It keeps quantity separate from adding an item and expects separate field assignments. It asks about the first unresolved phrase using a local question. The author changes the selected wording and reviews again. No selector, model prose, grant or executable program is accepted as a browser instruction.
3. The host builds candidate wording from those parts and checks for conflicting methods, missing values, forbidden actions and unsupported results. The normal parser must recover the intended steps from that candidate. For an edit, reapply the existing revision rules against the verified parent. If the original change already has an unambiguous local interpretation, the two revisions must agree. These checks cannot prove arbitrary wording is equivalent. The author compares the original and the suggestion before proceeding.
4. Only a supported proposal offers a five-minute, one-use decision to review a visit. A new preview or observation invalidates it. The host checks the parent again, retains the original wording with the private visit record and uses the [usual observation, permission and dispatch checks](observed-interactions.md). Only the final reviewed definition and verified actions enter the script. A provider reply supplies no evidence of a transition.

The [interpretation tests](../../../web/interpret.test.mjs) use scripted replies for the [seven frozen briefs and edits](guest-cases-v1.md), paraphrases, conflicting changes and hostile instructions. The [test API and keyboard checks](../../../web/provider.test.mjs) exercise release, refusal, interrupted requests, exact phrase selection, approval, revision, offline reopening and a generated script with synthetic DNS and HTTPS. Run these with the [documented suite](../web-authoring.md#verification-and-limits). These checks measure host behavior. Live model fidelity and the original trial outcomes remain separate under [#55](https://github.com/coryj627/a11yquest/issues/55).

## Checking the result

Under [#70](https://github.com/coryj627/a11yquest/issues/70), the author describes the stopping point. The model can propose the relevant action, sample values and stopping clause. The host combines those with the [observed transition](observed-interactions.md#what-counts-as-evidence). For example, a review must show both values entered in the same form. An ambiguous stopping clause prompts a question. If the visit reveals several matching headings, the app stops and shows the choices. Missing evidence prevents approval. [Independent replay](discovered-replay.md#one-run) checks the saved outcome again without a provider.

AI may assist with generation, run interpretation and recovery. Keep the approved artifact independently runnable without a provider. Record support, proposals and any follow-up run separately. Reader planning builds on the [verified handoff](discovered-revisions.md#local-reader-handoff) in phase B.

## Measurement

Under [#55](https://github.com/coryj627/a11yquest/issues/55), preserve the seven original results. Score fresh interpretations and edits before corrections, then measure actual completion and independent replay separately. Compare equivalent contexts and disclose unavailable cases, interventions, drift and build changes. Report model, effort, questions, missing evidence, author effort, wait, usage, cost and corrections. The prior two-model trial design is retired. No other model has an active exception.

A smaller model requires a named task and a separate recorded decision. Evaluate representative normal, ambiguous, unsupported and adversarial inputs against Sonnet 5.5 medium with the same context and acceptance rules. Check fidelity, unsafe actions, missed constraints, correction burden, latency and cost. Adopt it only for the proven task if it meets the task's requirements and has a measured benefit. Never switch automatically on budget exhaustion or provider failure.
