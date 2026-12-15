# a11yQuest plans and delivery register

[Product charter](a11yquest-charter.md) · [ILTS-04 experiment](ilts-04-experiment.md) · [Privacy and execution specification](specs/privacy-and-execution.md) · [Repository rules](../../AGENTS.md)

## Tracking

[GitHub Issues](https://github.com/coryj627/a11yquest/issues) tracks deliverables. [GitHub Milestones](https://github.com/coryj627/a11yquest/milestones) groups the work by outcome. Link issues and milestones here as they are created. Keep live status, blockers, and completion evidence on GitHub. Review the register during planning, as scope changes, and at milestone close.

The groupings below are proposed. Public tracking has not been created. Each deliverable is a separate issue candidate.

### Project foundations

1. Review the charter, privacy specification, and first experiment.
2. Specify the versioned journey definition and pinned reusable sequences.
3. Specify the evidence model, attempt history, and outcome categories.

### ILTS-04 virtual screen reader feasibility

4. Author the Playwright reference for the story pitch dialog.
5. Capture deterministic browser evidence at each checkpoint.
6. Generate a screen reader navigation plan and manual instructions.
7. Generate and execute the virtual script, preserve separate replay results, and verify a revision.

### Native reader handoff

8. Generate the VoiceOver script and validate it on a prepared macOS host.
9. Generate the NVDA script and validate it on a prepared Windows host.
10. Verify that the sanitized export works independently of a11yQuest and an AI model.

### End-to-end authoring

11. Implement guided and autonomous interviewing with journey review.
12. Generate and validate Playwright journeys from approved intent.
13. Enforce privacy, execution permissions, and bounded recovery across the workflow.
14. Support designated test accounts and project-level environment settings.
15. Evaluate authoring, editing, and replay using the reference site and an unfamiliar site.

### Accessible web authoring

16. Deliver the accessible web interface.
17. Verify independent authoring and revision with keyboard and screen reader users.

## Earlier research

The original four-level benchmark, earlier pilot proposal, and session handoff remain background material. The interview expanded the scope to include Guidepup generation and execution. Earlier candidate comparisons were proposals, with no measured winner.
