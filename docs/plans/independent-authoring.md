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

The study remains open pending participant evidence.
