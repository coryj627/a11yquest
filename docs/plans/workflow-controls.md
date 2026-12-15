# Privacy, permissions and recovery for guest journeys

[Issue #13](https://github.com/coryj627/a11yquest/issues/13) · [End-to-end authoring](https://github.com/coryj627/a11yquest/milestone/4) · [Delivery register](README.md) · [Privacy and execution specification](specs/privacy-and-execution.md) · [Playwright generation](playwright-generation.md)

## Author experience

> “Show me what you’ll send. You may open the public catalog once and search for a blue mug. Stop before placing an order.”

Show the proposed text, destination and omissions. Explain what the website will receive. Keep the plan intact. Report the search result, the stop and all steps still outstanding. A later request to try another route, share a report or run a repaired script has its own scope. The host handles files, identifiers and digests.

## Decisions and acceptance criteria

| Boundary | Implemented for this workflow | Evidence required |
|---|---|---|
| External context and exports | [Transfer procedure](../../skills/a11yquest-interview/references/sharing.md) and [local helper](../../skills/a11yquest-interview/scripts/share.mjs) for a screened text packet or a separate counts-only report with channel states | Reject risky content, attachments, changed recipients and stale previews. Exclude session data, private identifiers, raw diagnostics and unrelated page text. |
| Execution | [Independent guest runner](../../skills/a11yquest-playwright/assets/journey.spec.mjs.in) with a private one-use permission for the exact script, environment, origin and ordered low-risk steps | Refuse invalid permissions before a request. Stop before any unapproved step, consequential control or native submission. No silent replay. |
| Recovery | [Generator](../../skills/a11yquest-playwright/scripts/generate.mjs) with [operator limits and repair procedure](../../skills/a11yquest-playwright/references/generation.md) | Preserve the first result, reject changed bindings and wider authority, stop when still ambiguous and validate a supported repair on a fresh run. |

Use Playwright for isolation, strict locators, actionability, observations and request interception. Use Node's built-in URL handling, digests, timers and exclusive file creation. Neither tool knows which actions the author permitted, which evidence may leave, or whether a repair follows the original route. These decisions belong to the trusted host and the workflow checks.

## Scope

This increment covers the interview, model handoffs, reader planning, generated Playwright guest scripts and their portable result summaries. The host enforces exploration scope and reviews meaning before releasing data or issuing permissions. Generated scripts check their own permissions at runtime. There is no model transport, account vault, trusted authorization server or unattended retry service. Keep site visits and all private files in a trusted environment. A local operator who controls the code and history can replace them.

The historical [ILTS-04 experiment](ilts-04-experiment.md) and its reviewed export remain separate, fixed fixtures. Do not treat them as general runners or use them to bypass this workflow. [#14](https://github.com/coryj627/a11yquest/issues/14) covers project environments and test accounts. [#15](https://github.com/coryj627/a11yquest/issues/15) retains the matched Sonnet comparison once metrics are ready.

## Verification

With Node.js 24.19 or later, use `npm ci --prefix references/ilts-04 --ignore-scripts` and install the matching Chromium headless shell from that directory. Run these checks from the repository root.

```sh
node --test references/interview/{review,privacy}.test.mjs references/playwright/generation.test.mjs
node --test references/ilts-04/{comparison,virtual-reader,voiceover-reader,nvda-reader}.test.js references/ilts-04/export/build.test.js
```

The [transfer tests](../../references/interview/privacy.test.mjs) and [browser tests](../../references/playwright/generation.test.mjs) use synthetic data and loopback sites. No live model, account, production transaction or native reader run is required. The existing reader tests exercise recorded behavior and logic only.

- Blocked encoded credentials and private URLs, unapproved fields, a changed provider and a changed payload. The released summary kept counts and channel states only.
- An old script digest, plan key, wrong environment or origin, skipped path and modified permission made zero requests. Reusing a visit-only permission made no second visit. Place order, Send message and native submission stopped before dispatch.
- Two fresh contexts shared no test cookie or local storage. An unexpected input value was absent from the run record, console and Markdown diagnostics. The first diagnostic check assumed the wrong Playwright output location. The harness now sets an explicit disposable path for each generated test.
- The first ambiguous Search stopped after entering the query. Adding Catalog as its named region reached the exact results and product link. The original stayed unchanged. A narrower grant prevented an expanded replay. Duplicate controls inside the chosen region still stopped. Changed outcomes, destinations, other steps, edited results, sibling repairs and exhausted budgets were refused.
- Command, repeated-action and time limits each produced a private result. No requests reached the second site's origin during the guest network test.
