# One reviewed provider request

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #50](https://github.com/coryj627/a11yquest/issues/50) · [Model requirements](unfamiliar-site-authoring.md#model-proposals) · [Author review](../web-authoring.md#request-a-first-step-suggestion) · [Privacy controls](privacy-and-execution.md)

## Operator setup

The [local server](../../../web/server.mjs) needs no model for a prepared journey, a guest visit, a saved revision, a ZIP or a replay. Only the optional first-step suggestion needs these settings. Do not use an author login or an existing assistant session.

1. Choose an operator-only directory outside both this checkout and the app workspace. Protect it from sync, backups shared with others and request logging. Use directory mode 0700 and file mode 0600 on POSIX. On Windows restrict access to the operator using the filesystem permissions.
2. Place a dedicated API key alone on one line in a private file. Never put it in the JSON, a command argument, an example, a journey, a screenshot or a support request. Set provider-side spending controls appropriate for the account. Disable HTTP tracing and debugging.
3. In the same private directory create `provider.json` with the following settings. Replace the example key path with the absolute path of that private file. Only `endpoint` and `keyFile` are required. The other entries show the defaults.

```json
{
  "endpoint": "https://api.anthropic.com/v1/messages",
  "keyFile": "/absolute/path/to/anthropic.key",
  "model": "claude-sonnet-4-6",
  "effort": "medium",
  "maxCalls": 3,
  "timeoutMs": 30000,
  "totalMs": 90000,
  "maxCents": 7,
  "totalCents": 21
}
```

4. Set `A11YQUEST_PROVIDER` to the absolute path of the JSON file for the server process. For example, from the checkout in a POSIX shell run the following command. Open the private local link printed by the host. Unset the variable on the next launch to disable access.

```sh
A11YQUEST_PROVIDER="$HOME/.config/a11yquest/provider.json" node web/server.mjs
```

The [Anthropic Messages adapter](../../../web/anthropic.mjs) requires an explicitly configured HTTPS endpoint on the standard port with path `/v1/messages`. Only use a trusted recipient authorized to receive this key and text. A compatible gateway must enforce the same model identifiers, limits and prices. The operator controls this choice. The app cannot verify a gateway's internal routing, retention, pricing or reported model. Never configure an address suggested by page content.

## Release and response

The [workspace](../../../web/workspace.mjs) holds the last successful [guest inventory](guest-observations.md) in memory. A new guest review clears it. The [request handler](../../../web/proposals.mjs) uses the [existing screening procedure](../../../skills/a11yquest-interview/references/sharing.md) on the task lines, scope and supported controls with an observable check. Each candidate gets a short local reference. The projection omits address fields, destination URLs, private IDs, input contents, cookies, source files, raw snapshots and prior interactions. Text entered by an author or embedded in a label may still be sensitive. Review it before release.

- The preview makes no API call. It discloses the endpoint, model, purpose, effort, limits, instructions, message and output format. Declining discards the decision. The single-use choice expires after five minutes. At release the host reloads settings and credentials and rebuilds the request. Any mismatch requires fresh review.
- Only the server sends the reviewed JSON, using one HTTPS POST with certificate verification, a dedicated connection and the key in the authentication header. No redirects, tools, previous messages, automatic retries or alternate models. The provider may receive the text and bill the account even if the author stops the request or disconnects.
- Require the selected model, a completed turn, usage and one final text block containing a [structured response](https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Ignore thinking blocks. Reject unrecognized fields in the proposal, tool calls and unknown or repeated references. A proposed action requires one distinguishable control and its observed check. A question needs multiple observed choices. A stop carries no choices or check. The host supplies the wording. A proposal is never proof of a result, permission or executable input.
- No account binding, credential, page visit or AI approval carries into another operation. During [exploration](observed-interactions.md) only the current question's wording and alternatives are eligible for a suggestion. Answering or stopping invalidates the pending request.

## Limits and private records

The baseline is Sonnet 4.6. The operator may explicitly select `claude-sonnet-5-5` for comparison. Both require [medium effort](https://platform.claude.com/docs/en/build-with-claude/effort). The server rejects other models and settings. There is no fallback.

The host allows one request in flight per workspace session. Each launch starts a new session with fresh limits. Changing the configuration during a session does not reset usage. Use positive integers up to eight calls, 150,000 ms per request, 450,000 ms total, 30 US cents per request and 90 cents total. Allow enough time and money for a full additional reservation before starting. Preview and author time are separate from provider waiting.

The local list-price budget uses the [published standard rates](https://platform.claude.com/docs/en/about-claude/pricing) of $3 input and $15 output per million tokens for Sonnet 4.6, or $2 and $10 for Sonnet 5.5. Each attempt reserves 7 or 5 US cents respectively, rounded up for 16,384 input and 1,024 output tokens. The host limits the UTF-8 request body to 12,288 bytes and leaves 4,096 tokens for framing and schema overhead. It sets the output limit in the API request. The input allowance is a conservative estimate. No additional token-count request is sent. Reject reported overruns and stop further calls in this session. Local reservations limit estimated spending. Only provider-side controls can limit actual billing.

The private `provider-<id>-started.json` and `provider-<id>-finished.json` receipts use exclusive creation. They record call number, requested model, effort, limits, actual model when recognized, elapsed milliseconds, token usage, estimated cost in millionths of a US dollar and a fixed failure category. Missing measurements remain unknown. A start without a finish is uncertain. Keep the reservation for failed and cancelled requests. The receipts contain no prompt, provider reply, key or raw error. Keep them out of messages, logs and exports.

## Verification

Run with the [pinned dependencies](../workflow-controls.md#verification) from the repository root.

```sh
node --test web/provider.test.mjs web/discovery.test.mjs web/workspace.test.mjs
```

The [provider tests](../../../web/provider.test.mjs) route the HTTP exchange to a controlled local test API only inside the test process. A synthetic key appears only in authentication. Test refusal, changed recipients and content, model mismatch, credentials, hostile labels, response validation, spending, cancellation, timeout, narrow keyboard review and replay without provider access. Do not use real credentials for these tests.

**Separately authorized synthetic trial on 2026-12-16.** One live request to Anthropic at medium effort returned `claude-sonnet-4-6` and a valid action with a destination check. Elapsed time was 2,013 ms. The provider reported 478 input and 19 output tokens. Estimated list-price cost was US$0.001719. No browser action ran. The trial established this single exchange only. Sonnet 5.5 and independent journey performance remain unmeasured pending [#55](https://github.com/coryj627/a11yquest/issues/55). Any additional live request needs separate approval.
