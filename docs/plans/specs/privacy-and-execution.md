# Privacy and execution controls

[Workflow controls plan and verification](../workflow-controls.md) · [Product charter](../a11yquest-charter.md) · [Issue #13](https://github.com/coryj627/a11yquest/issues/13) · [End-to-end authoring](https://github.com/coryj627/a11yquest/milestone/4)

The current workflow supports fresh guest visits and [designated test accounts](project-environments.md). The assistant handles technical checks. You decide what may be shared and what actions may be taken. You can ask to see the proposed text, withhold details or stop at any point.

The [new address check](guest-permissions.md) permits one separately approved guest document. It has no sign-in, action, data sharing or replay permission. Its network limits are stricter than the prepared journey controls below.

The [exploration service](observed-interactions.md) starts separately. It can follow one reviewed document link at a time within that same public network policy. A clarification or suggestion grants no browser access. Keep its private observations, decisions and interruption records out of exports and reports.

## Before you start

Choose the environment and check where the browser will run. An ordinary visit sends requests to the target website. The website and its third-party services may record visits and interactions. Use designated test data, even for a form you plan to cancel.

By default, review the journey before scripts are generated. Approving that plan establishes what you want to test. It does **not** authorize a purchase, submission, deletion, or other consequential action. This applies during exploration, generation, retries, assisted continuation, and replay.

For example, you can permit opening a public catalog once and searching for a sample product. If the plan also includes placing an order, the browser must stop before that action and tell you what remains. The current runner cannot place an order, even on a test site.

## What goes where

| Information | Default handling |
|---|---|
| Goals, steps, and clarifications | Keep the approved intent in the project. Screen relevant text before sharing it with an external model. |
| Passwords, keys, and account values | Reference names only. The operator supplies private credentials outside the project for authorized test account setup. Never paste them into chat. |
| Cookies, session tokens, and saved browser state | Keep within the chosen execution environment. Exclude from model context and portable exports. |
| Screenshots, user images, DOM captures, accessibility trees, and raw transcripts | Treat as sensitive. Keep raw evidence local by default. Use a screened, minimal representation for external analysis. |
| Execution reports and exports | Provide a sanitized copy. Preserve the original evidence under the project's access controls. |

A screenshot may contain an account number. A screen reader may speak an email address. An accessible name, URL, or error message may contain private information even if no form field looks sensitive.

## When an AI model is involved

Before sending context, explain which provider will receive it and what is included. Apply the same checks to the user's existing assistant and a provider accessed with an API key. If the author uploads an image directly into an external assistant, that assistant has already received it. Explain this before asking for images and offer a text alternative.

Use only the context needed for the current step. Replace sensitive values with placeholders and remove unrelated content. If safe screening is uncertain, withhold the affected evidence and offer a local or text-based alternative. Organizational policy may restrict providers, evidence transfer, storage, and execution further.

For an onward transfer the host prepares a [text-only preview](../../../skills/a11yquest-interview/references/sharing.md) showing the provider, purpose and exact proposed content. Include only the needed goal, tasks, constraints, clarifications and screened observations. Local checks reject unknown fields and common private patterns such as credentials, email addresses, signed links and long opaque tokens. They can miss information or flag harmless text. Inspect the meaning of every line. Keep any uncertain information local.

Changing the provider or payload invalidates the preview. The interview command writes a private file and sends nothing. The [optional provider request](provider-requests.md) in the local app can send the reviewed text once after separate approval. It includes the displayed instructions and no earlier messages. Each new request needs its own review. Standard replay requires no model.

## When the browser must stop

Production runs stop before consequential actions by default. Examples include sending a message, submitting a form, creating an account, placing an order, canceling a booking, or deleting information. If the effect is unclear, pause before acting. A test label alone is insufficient permission.

For every exploration or replay, identify the actual environment, exact visit, affected data, allowed actions in order, and number of attempts. During exploration the host must enforce this limit or work from supplied observations. Only an explicitly permitted low-risk prefix can run. A host cannot infer permission from a plan, observation, model suggestion or successful earlier test.

For generated Playwright tests the [one-use permission](../../../skills/a11yquest-playwright/references/generation.md) binds the reviewed script, environment, origin and prefix. A permission for the start alone grants no interactions. The runner records consumption before visiting. Keep the local history intact. Digests detect changes inside a trusted workspace. They cannot authenticate a person or prevent the workspace owner from issuing new permissions.

All browser contexts start empty. The runner blocks third-party requests, redirects, service workers, WebSockets and methods other than GET, HEAD and OPTIONS. The sole write exception is a separately authorized sign-in request for a designated test account. This sends the username and password to the specified site and may create a server session. The site must show the expected account before any journey action. Sign-in setup cannot replace a task that asks to test logging in.

A website can still record visits or change data through a permitted request. Native form checks and common English action labels give an additional stop. They cannot recognize every consequence, language or change on a site. If any effect is unclear or might already have occurred, stop and resolve it before considering another attempt.

Assisted continuation must be identified in the report. Playwright assistance cannot bypass an authorization boundary. Exported scripts should retain the approved stopping point and explain any execution permissions a receiving team must provide.

## Prepared browser shutdown

[#176](https://github.com/coryj627/a11yquest/issues/176) · [Milestone 6 plan](../unfamiliar-site-authoring.md) · [Review an older prepared journey](../web-authoring.md#review-an-older-prepared-journey)

The [prepared network guard](../../../skills/a11yquest-playwright/scripts/network.mjs) pauses each browser request while Playwright reads one response with redirects disabled. Closing the tab while this read is pending can let Chromium send the paused request too. Close the entire disposable browser context on completion, interruption or timeout, keeping interception in place. Discard a pending read when its context closes. Propagate errors while the context is active. Do not retry, wait out the response or relax the request count.

The first failure in [#175](https://github.com/coryj627/a11yquest/pull/175) occurred before the final third-party assertion. In an isolated reproduction, 8 of 16 runs duplicated the read. A separate instrumented series marked the intercepted read and counted requests on both loopback servers. Each of 12 visits dispatched one page request for the background resource and made one marked read. In 7 visits a second, unmarked GET reached the first server after tab closure began and before route removal. The other server received none. Explicitly aborting the paused request first also let a page cancellation handler start late reads in 5 of 48 separate trials. That approach was discarded.

Run the [network tests](../../../references/playwright/generation.test.mjs) and [workspace tests](../../../web/workspace.test.mjs) from the repository root with the pinned dependencies.

```sh
node --test --test-name-pattern='guest network policy stops|prepared shutdown|prepared run and extracted|changed prepared runner' references/playwright/generation.test.mjs web/workspace.test.mjs
```

With context closure, 48 independent runs each completed with one background GET, four policy blocks and no request to the other server. A separate check held the response until shutdown in 128 fresh contexts. No duplicate or late request reached either server. The saved journey and extracted ZIP each started with empty guest storage and made their own single background read under separate permissions. These checks used only local fixtures.

## When progress stops

Report the first unfinished step and everything unreached. A permission stop leaves the remainder untested. No automatic retry is allowed. An expert can set command, repetition, time and repair limits. By default the runner permits up to 64 actions including navigation, two occurrences of the same action, 30 seconds and one linked repair.

Only a duplicate control detected before acting is eligible for repair. Require one clear named container supported by evidence. Preserve the earlier result and original route, data, checks, limits and permission boundary. Test the candidate from the start with fresh permission and report it separately. If two controls still match, stop. A changed goal or route needs a new review.

## Before sharing a journey

Private results keep screened control identities, matched state, confirmed synthetic values, focus, ordered commands and timing. They omit arbitrary page text, raw URLs and storage. Other diagnostics may still contain sensitive details. A separate portable progress report includes counts, outcome, repair status and channel availability only. It omits private identifiers, command contents and observations. The script itself contains reviewed text, expected addresses, sample data and a review digest. Screen it separately and keep all permissions and receipts local.

1. Review the export inventory and plain-language summary of omissions.
2. Check the brief, paths, URLs, configuration, code, logs, images, and transcripts for sensitive information.
3. Include variable names, safe sample values, and setup instructions. Leave credentials and sessions behind.
4. Confirm that recipients can distinguish raw observations from redacted fields, missing evidence, and scripts that have never run.

## Decisions to settle before collecting sensitive evidence

Set retention, deletion and access policies before using shared storage or collecting sensitive evidence. Keep each original and its receipts in a protected local workspace. Keep credential files and sessions outside the project. See the [project plan and verification](../project-environments.md).
