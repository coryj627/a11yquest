# One reviewed provider request

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #50](https://github.com/coryj627/a11yquest/issues/50) · [Model requirements](unfamiliar-site-authoring.md#model-proposals) · [Author review](../web-authoring.md#request-a-first-step-suggestion) · [Privacy controls](privacy-and-execution.md)

## Operator setup

The [local server](../../../web/server.mjs) needs no model for a prepared journey, a guest visit, a saved revision, a ZIP or a replay. Optional interpretation and suggestions on observed pages share these settings and the same session budget. Do not use an author login or an existing assistant session.

1. Choose an operator-only directory outside both this checkout and the app workspace. Protect it from sync, backups shared with others and request logging. Use directory mode 0700 and file mode 0600 on POSIX. On Windows restrict access to the operator using the filesystem permissions.
2. Place a dedicated API key alone on one line in a private file. Never put it in the JSON, a command argument, an example, a journey, a screenshot or a support request. Set provider-side spending controls appropriate for the account. Disable HTTP tracing and debugging.
3. In the same private directory create `provider.json` with the following settings. Replace the example key path with the absolute path of that private file. Only `endpoint` and `keyFile` are required. The other entries show the defaults.

```json
{
  "endpoint": "https://api.anthropic.com/v1/messages",
  "keyFile": "/absolute/path/to/anthropic.key",
  "model": "claude-sonnet-5-5",
  "effort": "medium",
  "maxCalls": 3,
  "timeoutMs": 30000,
  "totalMs": 90000,
  "maxCents": 5,
  "totalCents": 15
}
```

4. Set `A11YQUEST_PROVIDER` to the absolute path of the JSON file for the server process. For example, from the checkout in a POSIX shell run the following command. Open the private local link printed by the host. Unset the variable on the next launch to disable access.

```sh
A11YQUEST_PROVIDER="$HOME/.config/a11yquest/provider.json" node web/server.mjs
```

The [Anthropic Messages adapter](../../../web/anthropic.mjs) requires an explicitly configured HTTPS endpoint on the standard port with path `/v1/messages`. Only use a trusted recipient authorized to receive this key and text. A compatible gateway must enforce the same model identifiers, limits and prices. The operator controls this choice. The app cannot verify a gateway's internal routing, retention, pricing or reported model. Never configure an address suggested by page content.

## Release and response

Before a visit, **Review AI interpretation** uses the [interview procedure](ai-context.md#local-review-and-verification) for a new brief or change. Review the screened tasks, earlier choices, relevant approved actions, sample values and constraints. An interpretation has no observed control references. It may propose source-linked parts, identify an unsupported action or request one clarification. The host rechecks the unchanged input, including the local address or revision, at release.

For matching observed controls, the [workspace](../../../web/workspace.mjs) holds the last successful [guest inventory](guest-observations.md) in memory. A new guest review clears it. The [request handler](../../../web/proposals.mjs) uses the [existing screening procedure](../../../skills/a11yquest-interview/references/sharing.md) on the task, current scope and eligible controls. Each candidate gets a short reference. Address fields, link destinations, private IDs, input contents, cookies, source files, raw snapshots and full interaction histories stay local. Author text and labels may still contain sensitive details. Review them before release.

For an eligible [final filter](ai-context.md#filter-suggestions-in-guest-authoring), the interactive visit can pause for a separate text sharing decision. One mapping request contains only the current filter instruction, headings, checkbox group and option, region and field names, counts and short references. Only the active visit can release it. Neither the ordinary send endpoint nor a guest visit grant can spend this choice. The earlier of the visit and provider deadlines applies. Provider waiting counts toward both budgets. Selecting **Return without sharing** ends this visit and restores the brief.

[Context for suggestions](ai-context.md#context-for-each-decision) comes from the host. A page check includes the submitted brief. A guided question includes only its active instruction and choices, the requested stopping rule and prohibitions, and the preceding confirmed click if available. Keep later steps and other controls out of a question. A unique level-one heading can orient the model. Where a check concerns expanded, pressed or checked state, supply the observed state, including false or mixed. Never send a field value as current state. State alone cannot distinguish otherwise identical controls.

- The preview makes no API call. It discloses the endpoint, model, purpose, effort, limits, instructions, message and output format. Declining discards the decision. The single-use choice expires after five minutes. At release the host reloads settings and credentials and rebuilds the request. Any mismatch requires fresh review.
- Only the server sends the reviewed JSON, using one HTTPS POST with certificate verification, a dedicated connection and the key in the authentication header. No redirects, tools, previous messages, automatic retries or alternate models. The provider may receive the text and bill the account even if the author stops the request or disconnects.
- Require the selected model, a completed turn, usage and one final text block containing a [structured response](https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Ignore thinking blocks. Reject unrecognized fields in the proposal, tool calls and unknown or repeated references. For an observed-page request, a proposed action requires one distinguishable control and its observed check. A question needs multiple observed choices. A stop carries no choices or check. The host supplies the wording. A proposal is never proof of a result, permission or executable input.
- No account binding, credential, page visit or AI approval carries into another operation. During [exploration](observed-interactions.md), answering or stopping invalidates the pending request. A suggestion cannot select a control, classify a run as completed or replace a missing observation.

## Limits and private records

The [active policy](../a11yquest-charter.md#ai-and-evidence) requires Sonnet 5.5 at [medium effort](https://platform.claude.com/docs/en/build-with-claude/effort). Omit both fields to use these settings or specify them exactly. If an older file pins `claude-sonnet-4-6`, remove that setting or change it to `claude-sonnet-5-5` before reviewing a new request. The server rejects other models and efforts before sending. A different model in a reply invalidates the suggestion. Neither case triggers fallback.

The host allows one request in flight per workspace session. Each launch starts a new session with fresh limits. Changing the configuration during a session does not reset usage. Use positive integers up to eight calls, 150,000 ms per request, 450,000 ms total, 30 US cents per request and 90 cents total. Allow enough time and money for a full additional reservation before starting. Preview and author time are separate from provider waiting.

For local estimates the adapter uses US$2 per million input tokens and US$10 per million output tokens for Sonnet 5.5. Each request reserves 5 US cents, rounded up for 16,384 input and 1,024 output tokens. The host limits the UTF-8 request body to 12,288 bytes and leaves 4,096 tokens for framing and schema overhead. It sets the output limit in the API request. The input allowance is a conservative estimate. No additional token-count request is sent. Reject reported overruns and stop further calls in this session. Local reservations limit estimated spending. Only provider-side controls can limit actual billing.

The private `provider-<id>-started.json` and `provider-<id>-finished.json` receipts use exclusive creation. They record call number, requested model, effort, limits, actual model when recognized, elapsed milliseconds, token usage, estimated cost in millionths of a US dollar and a fixed failure category. Missing measurements remain unknown. A start without a finish is uncertain. Keep the reservation for failed and cancelled requests. The receipts contain no prompt, provider reply, key or raw error. Keep them out of messages, logs and exports.

For an interview, a separate private \`interpretation-<id>.json\` keeps the screened wording, locally checked parts and any question or reason for stopping. The ID connects the proposal to its usage receipts. An invalid or interrupted response has only the request receipts. A correction gets a new record. Never put these files in a ZIP, public issue or log.

## Rejection reasons

For [#76](https://github.com/coryj627/a11yquest/issues/76), keep `failure` unchanged so existing readers can still count invalid requests. A new finish with `failure` set to `invalid` adds one host-selected `invalidReason`. The value identifies the check that stopped the request. Never include a field value, quote, task, URL, key, identifier or exception in this reason.

| Reason | What stopped the request |
| --- | --- |
| `response` | The HTTP body, outer JSON or assistant message envelope was unusable. |
| `content` | The assistant did not finish normally or the content blocks did not yield a single final text block in the allowed format. |
| `json` | The final text could not be parsed as JSON. |
| `schema` | The proposal had missing or unexpected fields, incorrect types or an unknown enumerated value, or it exceeded the local limit of 64 parts. |
| `source` | The parts did not cover the author's words in order, or a target or value could not be matched to its quote. |
| `validation` | Another local check failed, such as the target and value rules for an action or matching a reference to an observed control. |

Authentication, access to the model, model mismatch, missing usage, overruns, connection errors, provider errors, timeouts and cancellation keep their own outcomes. A budget refusal before release sends nothing. A checked clarification or a checked explanation of an unsupported change can have `failure` set to `null` without offering an action.

An older `invalid` receipt without a reason stays unknown. Neither usage nor a matching model identifies the failed check. Preserve the [four unresolved edits](../guest-trials-sonnet.md) as recorded. Measure new attempts separately. A rejected suggestion confers no permission. [Return to the original wording](../web-authoring.md#review-an-ai-interpretation) for local review. Sharing again requires a fresh preview and approval.

## Verification

Run with the [pinned dependencies](../workflow-controls.md#verification) from the repository root.

```sh
node --test web/interpret.test.mjs web/provider.test.mjs web/discovery.test.mjs web/workspace.test.mjs
```

The [provider tests](../../../web/provider.test.mjs) route the HTTP exchange to a controlled local test API only inside the test process. A synthetic key appears only in authentication. Test refusal, changed recipients and content, model mismatch, credentials, hostile labels, response validation, spending, cancellation, timeout, narrow keyboard review and replay without provider access. Do not use real credentials for these tests. The [#68](https://github.com/coryj627/a11yquest/issues/68) checks include a two-page transition, withheld field values and unrelated content, ambiguous headings and controls that differ only by temporary state.

For the rejection cases, check all six reasons against the synthetic API, including malformed and hostile replies. Compare the complete finish record against the allowed measurements. Verify that a consumed approval cannot send again, open a page or change the saved version. Reopen an older receipt and an interrupted request. At 320 CSS pixels with forced colors, follow **Return to your change** using the keyboard and confirm that focus and the original wording are preserved.

**Separately authorized synthetic trial on 2026-12-16.** One live request to Anthropic at medium effort returned `claude-sonnet-4-6` and a valid action with a destination check. Elapsed time was 2,013 ms. The provider reported 478 input and 19 output tokens. Estimated list-price cost was US$0.001719. No browser action ran. The trial established this single exchange only. The active policy supersedes this model selection. The [new evaluation](https://github.com/coryj627/a11yquest/issues/55) tracks Sonnet 5.5 separately. Any additional live request needs separate approval.
