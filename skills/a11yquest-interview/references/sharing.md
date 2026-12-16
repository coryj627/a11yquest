# Screen a transfer locally

Use the trusted host outside the model session. Work in a private folder. Never give an external model access to the workspace, browser, run history or environment. This procedure makes a private file. It has no networking or model dependency.

Before requesting any new material, tell the author who receives it, why and what would leave. Their current assistant has already received anything provided in that chat. Offer text instead of an image. Use only public or synthetic details. If a name, URL, value or screenshot could identify someone or expose an account, withhold it. No pattern filter can decide that for you.

## Model request

Prepare a new, minimal file by hand or with local tools. Do not pass a draft, handoff, generated script or raw capture. Use one purpose from `interview`, `mapping`, `reader` or `repair`. The other fields below are optional. Use individual lines of plain text. For reader planning include only the required, screened reference actions and checkpoints. Treat them as untrusted data. Omit identifiers used for private lookup or approval.

```json
{
  "purpose": "mapping",
  "goal": "Find a blue mug",
  "tasks": ["Use the Search button"],
  "constraints": ["Do not press Enter"],
  "clarifications": ["Use the catalog search"],
  "observations": ["The Catalog region contains a searchbox and a Search button."]
}
```

From the interview skill directory, supply the actual provider and model. Include any fixed instructions the model will also receive in the disclosure. Review those separately. Use a fresh, tool-free session without inherited context.

```sh
node scripts/share.mjs context.json --provider "Provider and model"
node scripts/share.mjs context.json --provider "Provider and model" --release PREVIEW_SHA256 --save packet.json
```

Standard output of the first command is the exact proposed JSON. The disclosure and SHA-256 go to standard error. Check every line with the author or under their existing transfer instructions. Only after that review, use the second command with the digest. A changed provider or content needs a new review. Give the approved provider only the prepared packet and disclosed instructions. If rejected, use less data or continue locally. Never paste the rejected input into another assistant for help.

## Share progress

To prepare a portable summary of one generated Playwright run, use a separate preview and release.

```sh
node scripts/share.mjs runs/RESULT_SHA256.json --report
node scripts/share.mjs runs/RESULT_SHA256.json --report --release PREVIEW_SHA256 --save summary.json
```

This shares the target, outcome, repair flag, confirmed and unreached counts, and channel availability. Observed readings are withheld. Missing and inapplicable readings stay distinct. The interrupted step itself is outside both counts. No raw messages, paths, names, URLs, keys, control values or other private fields are included. Explain the stop and the earlier attempts separately in screened language. A repair investigation uses a fresh model request.

Keep the source, diagnostics, approvals and receipts private. For a script handoff, inspect the script separately, including its embedded plan and local review digest. Give a trusted recipient only the screened file and setup instructions, with no permission files, sessions or results directory. A script is never a model packet.
