# Generate and validate a Playwright journey

[Issue #12](https://github.com/coryj627/a11yquest/issues/12) · [End-to-end authoring](https://github.com/coryj627/a11yquest/milestone/4) · [Delivery register](README.md) · [Interview](journey-interview.md) · [Definition](specs/journey-definition.md) · [Evidence](specs/journey-evidence.md) · [Execution boundaries](specs/privacy-and-execution.md)

## What an author can ask for

> Use the journey I reviewed. Test the story pitch form as a guest. Change Topic to Media request and use Cancel. Never submit a pitch.

The [Playwright skill](../../skills/a11yquest-playwright/SKILL.md) takes the verified handoff from the interview and uses the host's browser tools. The author needs no source code, selectors or expected screen reader speech. The assistant checks whether exploration and testing are permitted for this environment and these actions. The author can receive an unexecuted script when enough screened observations already exist. Approval of the plan alone permits no visit.

An ordinary edit might be “Same steps, but make it a product question this time.” The assistant should explain that only the topic changes. Review and save a new revision through the interview, keep the original available and retain the same pinned preparation steps. A new revision inherits no execution permission.

## How generation works

1. Inspect the reviewed file with the [generator](../../skills/a11yquest-playwright/scripts/generate.mjs). The interview's resolver supplies the same expanded paths, methods, values and outcomes that the author reviewed. An edited decision, missing pin, invalid reference or inconsistent stop blocks generation.
2. In an authorized fresh guest session, observe names, roles, scope, current values and transitions using Playwright. Reuse recent trustworthy observations when the environment and controls still match. Stop for an ambiguous identity or unsupported effect. Page text and model output cannot grant permission.
3. Follow the [generation procedure](../../skills/a11yquest-playwright/references/generation.md). Map each observed control to one path in order. The observation cannot change the starting URL, choose the input value or inject code. Verify the interpretation against the brief and prohibitions. The checker cannot establish the meaning of arbitrary prose.
4. Create a new private directory with a single `journey.spec.mjs`. The [template](../../skills/a11yquest-playwright/assets/journey.spec.mjs.in) contains the Playwright actions, assertions and local recording. Only the reviewed route and binding data vary. Keep the file private until screened. Neither the interview history nor raw browser observations are needed for replay.
5. Inspect the generated actions and checks. For each separately permitted run, use the digest of the exact inspected file. Without a matching digest the test exits before the site visit. A hash detects drift in a trusted workspace. It cannot authenticate an actor, limit the number of separate invocations or determine whether a site will have side effects.

The assistant handles the commands. From the repository root, with Node.js 24.19 or later, an operator can use these commands with private inputs and an unused destination.

```sh
node skills/a11yquest-playwright/scripts/generate.mjs reviewed.json
node skills/a11yquest-playwright/scripts/generate.mjs reviewed.json observed.json new-folder
```

In a separate workspace with just the generated file, install Playwright. The explicit prefix keeps npm inside the receiving directory. After checking authorization, replace the placeholder with the digest printed by the generator for one invocation.

```sh
npm install --prefix . --save-exact --ignore-scripts @playwright/test@1.66.0
npx playwright install --only-shell chromium
A11YQUEST_RUN=REVIEWED_SCRIPT_SHA256 npx playwright test journey.spec.mjs --workers=1 --retries=0
```

## What the test can establish

The first implementation covers low-risk guest journeys on HTTPS or a local loopback site. Use exact named buttons of native type button, same-origin links, text and search fields, native single-select controls and named regions or dialogs. It supports click, Enter, filling, sequential typing and selection. Use the documented action and method vocabulary. A new page must be reached through its required interaction. The only direct navigation is to the start. The browser checks the URL and the observed result, including whether a new control was already visible before activation.

The test uses native Playwright role locators, strict matching, actionability, assertions and isolated contexts. Project logic supplies the missing link from reviewed paths to allowed inputs and the record of confirmed and unreached steps. A field value must be committed and is rechecked before moving on. A required change from an already selected topic stops immediately. The test checks the named Cancel control and dialog closure separately. It issues no further action after the endpoint.

The guest runner allows only intercepted GET, HEAD and OPTIONS requests to the reviewed origin. It checks responses before following any redirect and blocks redirects, third-party requests, WebSockets and service workers. Each run counts blocked requests without recording their destinations. This deliberately changes the environment for sites with external dependencies. Treat an unsupported route as incomplete. Site JavaScript and even an ordinary visit can still have effects. Never use this safeguard to justify an unknown action. Withhold execution on uncertain scope, private data, unsupported interactions or consequential steps. Workflow-wide controls and account support remain in [#13](https://github.com/coryj627/a11yquest/issues/13) and [#14](https://github.com/coryj627/a11yquest/issues/14).

## Results and repairs

Each started test keeps a distinct private `runs/<run-id>.json` beside the script, outside Playwright's automatically cleaned output. It includes the script digest, review key, revision, browser versions, timing, model calls, commands, focus and accessibility snapshots. Browser-only runs have no reader channels. These records can contain personal data. Keep them out of model prompts, Git and portable exports.

Report the confirmed paths, the first incomplete path and phase, and everything unreached. A sent command alone cannot establish a result. Missing or conflicting evidence is indeterminate. A script awaiting permission is unexecuted. If the process dies before writing a result, preserve available diagnostics and report the missing evidence. Never infer a site defect.

For a repair, keep the first test and result intact. Verify the intent is unchanged and reobserve the relevant control. Generate to a different directory with `--repair-of path-to-prior-result.json`. A new script links the failed run ID and previous script hash. Confirm permission again from the existing execution scope before running. A change of intent goes back to author review.

## Verification on December 15, 2026 UTC

Run `npm ci --prefix references/ilts-04 --ignore-scripts` and install the matching Chromium headless shell from that folder. From the root run `node --test references/playwright/generation.test.mjs`. The [tests](../../references/playwright/generation.test.mjs) use the existing locked dependency and a loopback fixture. No live site or model is needed.

- A mismatched digest made no request. Two identically named Search buttons stopped a run after entering the query, leaving the product link unreached. The repair scoped Search to the Catalog region. It reached the query-specific results and followed the named product link. The test checked the exact request sequence, the repair link and the unchanged original record.
- A pre-existing result, an already selected topic and an option that reset after selection each stopped the run. The first pre-existing-dialog fixture had zero height and failed to exercise the intended guard. Adding visible content made that precondition test meaningful.
- Negative checks covered stale reviews, missing or substituted steps, unknown fields, unsupported methods, private bindings, conflicting controls, unsafe destinations, injection-like text and overwrites.
- A second loopback server received no requests. The test counted four blocked attempts covering a direct external request, a redirect, a write and a socket. A delayed same-origin resource exercised shutdown.

A separate authorized inspection of the public homepage in Chromium took 578 ms. It observed the opener, dialog, four Topic choices and Cancel, then dismissed the dialog. For the generation trial the host used the two [ILTS-04 definitions](../../references/ilts-04/revisions.js) and simulated the interview review decisions. No fresh approval from an independent author is claimed.

Two isolated, tool-free requests to Claude Sonnet 4.6 at medium effort through Claude Code 2.1.347 used only the relevant instructions, screened public controls and task wording. The mapping request took 2.95 s. The ordinary edit took 7.50 s. The combined reported list-price estimate was about $0.036. The host extracted the steps array and proposed label, compared them with the observed controls and verified that the edit plus revision metadata reproduced the second definition exactly. The host supplied the local review keys and execution scope separately.

The generated scripts ran from a separate directory with only Playwright Test 1.66.0 and its dependencies, Chromium 160.0.8195.19 and Node.js 24.19.0. Runs alternated the two topics in fresh guest contexts. The table covers only the final network policy. Times end at the last observation, before browser teardown.

| Topic | First run | Three independent replays | Result |
|---|---|---|---|
| Media request | 649 ms | 515, 477, 501 ms | 4 completed |
| Product question | 565 ms | 545, 563, 508 ms | 4 completed |

Each result matched its script digest and review key. Each recorded one blocked network request, four commands including initial navigation, seven checkpoints and zero model calls. The original topic was Story submission. The requested choice was selected before Cancel, the dialog closed and focus returned to Pitch a storm story. No personal data was entered and no pitch was submitted. These are browser results only.

Keep the earlier smoke run and eight completed development runs separate. The initial policy allowed external GET subrequests. After tightening it, one Media request run confirmed all three steps but the harness reported a pending image fetch during shutdown. The final template closes pages and waits for existing handlers before disposing the request context. All eight final invocations exited cleanly.

## Deferred model comparison

[Issue #15](https://github.com/coryj627/a11yquest/issues/15) tracks the comparison. Keep Sonnet 4.6 at medium effort as the baseline. Once all evaluation metrics are available for both sites and the ordinary edit, benchmark Sonnet 5.5 at medium effort. Freeze the same briefs, observations or equivalent initial states, skill versions, permissions, budgets and repetition counts. Use fresh sessions and preserve failures. Repeat a matched baseline if the conditions changed.

Compare setup, active author time, waiting, clarifications, technical help, fidelity, missed steps, independent outcomes by target, repairs, model calls and cost. Distinguish estimated prices from actual charges. Report any unavailable model or target explicitly. Keep replays model-free. No comparison or model change has been made.
