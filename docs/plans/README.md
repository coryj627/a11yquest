# a11yQuest plans and delivery register

[Product charter](a11yquest-charter.md) · [Journey definition](specs/journey-definition.md) · [Journey evidence](specs/journey-evidence.md) · [ILTS-04 experiment](ilts-04-experiment.md) · [Privacy and execution specification](specs/privacy-and-execution.md) · [Repository rules](../../AGENTS.md)

## Tracking

[GitHub Issues](https://github.com/coryj627/a11yquest/issues) tracks deliverables. [GitHub Milestones](https://github.com/coryj627/a11yquest/milestones) groups the work by outcome. Keep live status, blockers, and completion evidence on GitHub. Review the register during planning, as scope changes, and at milestone close.

The first five milestones cover the original 17 deliverables and their follow-ups. Milestone 6 takes the web app beyond prepared sites. Each link opens its GitHub record.

### [Project foundations](https://github.com/coryj627/a11yquest/milestone/1)

1. [#1 — Review the charter, privacy specification, and first experiment](https://github.com/coryj627/a11yquest/issues/1)
2. [#2 — Specify the versioned journey definition and pinned reusable sequences](https://github.com/coryj627/a11yquest/issues/2)
3. [#3 — Specify the evidence model, attempt history, and outcome categories](https://github.com/coryj627/a11yquest/issues/3)

### [ILTS-04 virtual screen reader feasibility](https://github.com/coryj627/a11yquest/milestone/2)

4. [#4 — Author the Playwright reference for the story pitch dialog](https://github.com/coryj627/a11yquest/issues/4)
5. [#5 — Capture deterministic browser evidence at each checkpoint](https://github.com/coryj627/a11yquest/issues/5)
6. [#6 — Generate a screen reader navigation plan and manual instructions](https://github.com/coryj627/a11yquest/issues/6)
7. [#7 — Generate and execute the virtual script, preserve separate replay results, and verify a revision](https://github.com/coryj627/a11yquest/issues/7)

### [Native reader handoff](https://github.com/coryj627/a11yquest/milestone/3)

8. [#8 — Generate the VoiceOver script and validate it on a prepared macOS host](https://github.com/coryj627/a11yquest/issues/8)
9. [#9 — Generate the NVDA script and validate it on a prepared Windows host](https://github.com/coryj627/a11yquest/issues/9)
10. [#10 — Verify that the sanitized export works independently of a11yQuest and an AI model](https://github.com/coryj627/a11yquest/issues/10)

### [End-to-end authoring](https://github.com/coryj627/a11yquest/milestone/4)

11. [#11 — Implement guided and autonomous interviewing with journey review](https://github.com/coryj627/a11yquest/issues/11) · [Interview plan and verification](journey-interview.md)
12. [#12 — Generate and validate Playwright journeys from approved intent](https://github.com/coryj627/a11yquest/issues/12) · [Generation plan and results](playwright-generation.md)
13. [#13 — Enforce privacy, execution permissions, and bounded recovery across the workflow](https://github.com/coryj627/a11yquest/issues/13) · [Workflow controls and verification](workflow-controls.md)
14. [#14 — Support designated test accounts and project-level environment settings](https://github.com/coryj627/a11yquest/issues/14) · [Project plan and verification](project-environments.md)
15. [#15 — Evaluate authoring, editing, and replay using the reference site and an unfamiliar site](https://github.com/coryj627/a11yquest/issues/15) · [Cross-site results and matched Sonnet comparison](cross-site-evaluation.md)

### [Accessible web authoring](https://github.com/coryj627/a11yquest/milestone/5)

16. [#16 — Deliver the accessible web interface](https://github.com/coryj627/a11yquest/issues/16) · [Local setup, guide and verification](web-authoring.md) · [Interface specification](specs/web-authoring.md)
17. [#17 — Verify independent authoring and revision with keyboard and screen reader users](https://github.com/coryj627/a11yquest/issues/17) · [Study plan and observations](independent-authoring.md) · [Session protocol](specs/independent-authoring.md)

Follow-up from study preparation · [#34 — Keep generated journey IDs compatible with privacy screening](https://github.com/coryj627/a11yquest/issues/34) · [Verification](web-authoring.md#generated-journey-ids)

Follow-ups from the [participant sessions](independent-authoring.md#participant-observations)

- [#37 — Clear examples and step formatting at high zoom](https://github.com/coryj627/a11yquest/issues/37) · [Guide and verification](web-authoring.md#examples-and-steps-at-high-zoom) · [Specification](specs/web-authoring.md#examples-at-high-zoom)
- [#38 — Descriptively named ZIP downloads](https://github.com/coryj627/a11yquest/issues/38) · [Handoff and checks](web-authoring.md#share-one-revision) · [Specification](specs/web-authoring.md#download)
- [#39 — Preserve clarifications when the next step needs correction](https://github.com/coryj627/a11yquest/issues/39)
- [#42 — Clarify alternative action wording and expected results](https://github.com/coryj627/a11yquest/issues/42) · [Guide and checks](web-authoring.md#when-a-line-describes-a-result) · [Specification](specs/web-authoring.md#action-wording-and-repeated-results)

### [Authoring journeys on unfamiliar websites](https://github.com/coryj627/a11yquest/milestone/6)

[Milestone plan and delivery order](unfamiliar-site-authoring.md) · [Discovery and evaluation specification](specs/unfamiliar-site-authoring.md) · [Technical results](guest-trials.md) · [Trial procedure](specs/guest-trials.md)

- [#46 — Scope and acceptance checks](https://github.com/coryj627/a11yquest/issues/46)
- [#47 — Seven cases and an unfamiliar site](https://github.com/coryj627/a11yquest/issues/47) · [Frozen guest cases and verification](specs/guest-cases-v1.md)
- [#48 — Guest discovery permissions](https://github.com/coryj627/a11yquest/issues/48) · [Author guide](web-authoring.md#check-a-new-address) · [Scope and verification](specs/guest-permissions.md)
- [#49 — Rendered observations and change detection](https://github.com/coryj627/a11yquest/issues/49) · [Evidence, comparison and verification](specs/guest-observations.md)
- [#100 — Focus stability checks on public link candidates](https://github.com/coryj627/a11yquest/issues/100) · [Scope and verification](specs/observed-interactions.md#one-public-link)
- [#50 — Screened requests to the operator-configured provider API](https://github.com/coryj627/a11yquest/issues/50) · [Operator setup and trial](specs/provider-requests.md) · [Author review](web-authoring.md#request-a-first-step-suggestion)
- [#51 — Discovery one interaction at a time](https://github.com/coryj627/a11yquest/issues/51) · [Decisions, transitions and verification](specs/observed-interactions.md)
- [#52 — Accessible authoring and review](https://github.com/coryj627/a11yquest/issues/52) · [Explore a new site](web-authoring.md#explore-a-new-site) · [Decisions and verification](specs/guided-discovery.md)
- [#53 — Save, reopen and replay](https://github.com/coryj627/a11yquest/issues/53) · [Approval, evidence and independent replay](specs/discovered-replay.md)
- [#54 — Edit, export and reader handoff](https://github.com/coryj627/a11yquest/issues/54) · [Revision and ZIP verification](specs/discovered-revisions.md)
- [#55 — Technical trial and AI-assisted evaluation](https://github.com/coryj627/a11yquest/issues/55) · [Live Sonnet 5.5 results](guest-trials-sonnet.md)
- [#56 — Independent author sessions](https://github.com/coryj627/a11yquest/issues/56) · [Findings and limits](unfamiliar-site-sessions.md)
- [#118 — Reduce repeated confirmations](https://github.com/coryj627/a11yquest/issues/118) · [Follow-up](unfamiliar-site-sessions.md#what-changes-next)
- [#67 — Sonnet 5.5 medium policy](https://github.com/coryj627/a11yquest/issues/67) · [AI and evidence](a11yquest-charter.md#ai-and-evidence) · [Operator configuration](specs/provider-requests.md#operator-setup)
- [#68 — Context for suggestions](https://github.com/coryj627/a11yquest/issues/68) · [Evidence selection](specs/ai-context.md#context-for-each-decision)
- [#69 — Interpretation before a visit or edit](https://github.com/coryj627/a11yquest/issues/69) · [Preserving intent](specs/ai-context.md#interpreting-a-request)
- [#70 — Verify the stopping point](https://github.com/coryj627/a11yquest/issues/70) · [Transition evidence](specs/ai-context.md#checking-the-result)
- [#76 — Identify the validation stage that rejected an edit](https://github.com/coryj627/a11yquest/issues/76)
- [#77 — Preserve intent when revising an approved journey](https://github.com/coryj627/a11yquest/issues/77) · [Revision trial](guest-trials-edits.md)
- [#78 — Preserve restrictions at the destination](https://github.com/coryj627/a11yquest/issues/78) · [Independent public trial](guest-trials-public.md)
- [#88 — Verify proposed link stopping conditions](https://github.com/coryj627/a11yquest/issues/88) · [Structured link stops](specs/ai-context.md#structured-link-stops)
- [#91 — Require a structured public link stop or clarification](https://github.com/coryj627/a11yquest/issues/91) · [Public interpretation rules](specs/ai-context.md#structured-link-stops)
- [#94 — Check page arrival against the author’s wording](https://github.com/coryj627/a11yquest/issues/94) · [Checking the original phrase](specs/ai-context.md#checking-the-original-phrase)
- [#98 — Diagnose unstable observations](https://github.com/coryj627/a11yquest/issues/98) · [Private checks](specs/guest-observations.md#diagnosing-an-unstable-read)
- [#103 — Diagnose interrupted transitions](https://github.com/coryj627/a11yquest/issues/103) · [Private transition stages](specs/observed-interactions.md#diagnosing-an-interrupted-transition)
- [#105 — Verify a sole lower-level heading on arrival](https://github.com/coryj627/a11yquest/issues/105) · [Eligibility and replay](specs/observed-interactions.md#one-identifying-heading-on-arrival)
- [#107 — Preserve the named scope of a public link](https://github.com/coryj627/a11yquest/issues/107) · [Approval and replay](specs/discovered-replay.md#named-scope-of-a-public-link)
- [#110 — Review a link choice against the approved journey](https://github.com/coryj627/a11yquest/issues/110) · [Choice and stopping rule](specs/discovered-revisions.md#choosing-a-different-link)
- [#113 — Verify a replacement link in the same list](https://github.com/coryj627/a11yquest/issues/113) · [Browser evidence and approval](specs/discovered-revisions.md#another-item-in-the-same-list)

## Independent follow-up

- [#345 — Original public navigation and dialog journey](https://github.com/coryj627/a11yquest/issues/345) · [Scope and preserved evidence](unfamiliar-site-authoring.md#two-independent-author-sessions). This remains unscheduled outside Milestone 6. The two new author sessions check #56 and #118 together.

## Earlier research

The original four-level benchmark, earlier pilot proposal, and session handoff remain background material. The interview expanded the scope to include Guidepup generation and execution. Earlier candidate comparisons were proposals, with no measured winner.
