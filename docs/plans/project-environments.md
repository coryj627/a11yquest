# Projects, environments and designated test accounts

[Issue #14](https://github.com/coryj627/a11yquest/issues/14) · [End-to-end authoring](https://github.com/coryj627/a11yquest/milestone/4) · [Delivery register](README.md) · [Project specification](specs/project-environments.md) · [Workflow controls](workflow-controls.md)

## What an author can ask for

> “In our shop project, use the QA site as the buyer test account. Search for blue mugs. Stop at the results.”

The assistant shows the project, site and starting account in the review. The author can change any of them before execution. The operator prepares a designated test account privately. The author never needs to supply a password, cookie, selector or configuration file in chat.

Approving the journey saves intent. A separate execution decision covers the site visit, sign-in and permitted steps. If the site shows another account, report where the run stopped. Preserve the original result. Never switch accounts or continue as a guest to finish the journey.

## Scope and acceptance

| Requirement | Delivered behavior |
|---|---|
| Group environments, journeys, shared data and histories | The [project catalog](../../skills/a11yquest-playwright/scripts/project.mjs) maps environments to origins, names shared values and credentials, and organizes reviewed revisions, generated versions and their private runs. |
| Protect accounts | Only the selected public aliases and credential references enter the generated test. The operator supplies scoped private values at execution. Keep sessions in memory and share only [screened summaries](../../skills/a11yquest-interview/references/sharing.md). |
| Verify independent starts and permissions | The [runner](../../skills/a11yquest-playwright/assets/journey.spec.mjs.in) checks one-use permission, starts empty, establishes a fresh session when requested and verifies the visible account before confirming progress. Repairs remain in the same project history and need separate permission. |

The first supported signed-in start uses one same-origin form request, a session cookie and a visible account identifier. Follow the [operator procedure](../../skills/a11yquest-playwright/references/projects.md). Playwright's request client shares the browser context's cookie jar, so no saved browser profile or custom cookie transport is needed. Node handles private files, digests and exclusive creation. The project checks connect those capabilities to the reviewed account, site and history.

Sign-in as a task, SSO, MFA, storage vaults and automatic server-side resets are outside this increment. No organization-wide access control is implied. The historical ILTS-04 package remains unchanged. [Issue #15](https://github.com/coryj627/a11yquest/issues/15) covers the cross-site evaluation and deferred model comparison.

## Verification

Use the [existing pinned Node and Chromium setup](workflow-controls.md#verification). From the repository root run the [browser tests](../../references/playwright/generation.test.mjs) with `node --test references/playwright/generation.test.mjs`. The fixtures use synthetic accounts and disposable loopback servers. No real credentials, public login, model request or native reader run is needed.

- Alternating buyer, seller and buyer produced three fresh sign-ins without an earlier cookie. Each completed the same required interaction and reached the expected page. Private histories remained separate. A project guest made no sign-in request.
- A changed project, origin, environment or account, missing sign-in approval, absent data and incomplete bindings made no account request. A rejected sign-in, absent cookie, redirect or wrong identity left all journey steps unreached. The redirect destination received no traffic.
- An account change during navigation left the action unconfirmed. Tracing initially allowed setup despite the default recording settings. The runner now rejects the override before sign-in. Synthetic credential and session markers were absent from generated code, private results, portable summaries, console output and tested failure diagnostics.
- The first two-page fixture omitted the expected destination URL and stopped at the outcome check. Correcting its observation allowed the ordered route to complete. Cross-directory repairs were refused. The authorized repair repeated setup independently, preserved its first result and succeeded within scope.
- Shared sample drift and a changed review under the same revision were refused. A new revision retained both versions without changing the original script or result.
