# Project and account boundaries

[Parent plan and verification](../project-environments.md) · [Issue #14](https://github.com/coryj627/a11yquest/issues/14) · [End-to-end authoring](https://github.com/coryj627/a11yquest/milestone/4) · [Journey definition](journey-definition.md) · [Privacy controls](privacy-and-execution.md)

## Private project

One operator-controlled directory holds one `project.json` and its journey tree. Keep each project's files and permission receipts separate. The [operator procedure](../../../skills/a11yquest-playwright/references/projects.md) gives the exact format and commands. A project ID and all account aliases are stable, non-private names. Never reuse an alias for a different account.

- Each environment identifies one exact HTTPS origin or local loopback test origin. A guest-only environment omits login settings. An account-enabled environment supplies a single same-origin sign-in path, an identity cue and a map of designated accounts. Each account has two distinct named external references. The same reference names in another environment confer no access.
- Shared sample data consists of screened literal variables. Snapshot the required values into the reviewed definition. A conflicting same-name value blocks generation. Updating the project cannot rewrite an earlier script or run.
- Bind the project, environment, optional account and starting conditions to the interview decision. Check the origin against the reviewed starting address. An account requires a fresh test account session. Omission means guest, even when accounts are configured. Preserve the guest-only workflow without a project.
- Within the project, each journey ID and revision owns one verified handoff. Each newly generated version owns a separate test, permissions history and private results. A repair must link to the original result in the same revision and reproduce the earlier script when its single allowed change is removed. A change in reviewed intent needs a new revision.

## One execution

1. The operator checks the exact generated file and current project settings. A grant binds the script digest, project, environment, origin and low-risk prefix. Account runs also require the exact account and explicit setup approval. The grant is consumed before any request. A copied or modified script cannot use a grant for a different digest. Protect the local workspace and receipts.
2. Start a new empty browser context. Reject unsupported recording and debugging settings. For an account, check the operator's private file against the same project, origin, environment, account and two credential names before making a request. Missing, extra or empty bindings stop setup. The values are never journey step inputs.
3. Use the fresh context's request client for one URL-encoded sign-in POST. Disable redirects and retries. Require success and a cookie applicable to the start. No additional write methods are allowed. Account sign-in and initial navigation both count against the command budget.
4. Visit the exact starting URL and verify the expected address. For a designated account, require a unique visible identity cue whose text matches the reviewed alias. Check again before acting and when confirming each outcome. A failed setup leaves every step unreached. An identity change during a command prevents confirmation. Preserve uncertainty and stop.
5. Close the context and discard session state. Retain the [private result](journey-evidence.md) with project, environment, account alias if applicable, setup status, commands and actual progress. Share only the separately reviewed progress projection. Inspect any single-script handoff independently. Omit credentials, permissions, unrelated accounts, project files, raw results and browser state.

## Limits of verification

A fresh context isolates browser state. The operator still has to establish and reset server-side test data, vet the identity cue and ensure the site accepts this form of session setup. The test cannot prove who controls a website or whether its displayed account identity is truthful. Do not run if the site, approval or test account is uncertain. Never count a prepared session as evidence that a person can use the login UI.
