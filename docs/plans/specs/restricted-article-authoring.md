# Restricted article navigation in the authoring app

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #369](https://github.com/coryj627/a11yquest/issues/369) · [Author walkthrough](../web-authoring.md#follow-two-links-to-an-article) · [Earlier experiment](restricted-article.md)

## Decision

**Use restricted mode for an article** is an unchecked option on a new public journey. A verified result means that the browser followed two ordinary links in a document-only view. Blocking scripts and linked stylesheets can change presentation, visibility, destinations and keyboard behavior on any step. The actual effect is unknown. Keep the limited coverage warning even if every click and arrival is confirmed.

The [authoring form](../../../web/index.html) offers this choice after a public address is entered. The normal operator setting still applies to all other journeys. The app never switches modes after a failure. Prepared sites and controlled fixtures cannot request this mode. A brief, AI response or revision cannot turn it on or off. There is no AI transfer in this flow.

## Acceptance criteria

1. **Review locally.** Keep the original wording and order. Reuse the [named article interpretation](guided-discovery.md#finding-a-named-article). Require a named index link followed by a distinct named article link, each unique on its own page. Preserve prohibitions and the stopping point. Refuse unsupported instructions before lookup. Returning to the draft preserves the mode.
2. **Control each visit.** Ask before the starting document and again before each click. Show the warning before those decisions. Stop on refusal, interruption, missing evidence, conflicts or a changed control. Do not substitute a different control, a search or an interactive visit. Each decision is single use. Saving, running and downloading are separate decisions.
3. **Keep the existing guest boundary.** Start a fresh offline Chromium guest with empty storage, disabled page scripts, blocked service workers and downloads. The [document guard](../../../skills/a11yquest-playwright/scripts/public-guest.mjs) permits only the approved main-frame HTTPS GET on the same origin. Keep DNS, address pinning, TLS, response, time and size checks. Reject redirects and unexpected navigation. Inline styles are still possible. Linked styles, scripts and form submissions remain blocked.
4. **Require independent interaction evidence.** Recheck the full accessible name, role, location, presentation, exact address and enabled state. Click the verified anchor. A matching heading alone cannot establish what initiated a navigation. The [shared browser observer](../../../skills/a11yquest-playwright/scripts/restricted-article.mjs) checks Chromium’s navigation reason, main frame, current tab and destination against each armed URL. Require the new document, exact address and a unique visible matching level-one heading. Before saving, [reconstruct the visit](../../../web/discovered.mjs) from the original request and checked receipts, including three separate permissions, three documents and two anchor navigations.
5. **Retain both revisions.** [Reparse the edit](../../../web/revision.mjs) against the latest approved plan. When the author names the old article it must match. Change only the second link, require a different destination and preserve the first link, section, scope, mode, stopping rule and prohibitions. Verify both actions in a new guest. The original and its results remain available independently, even after reopening the workspace under a different default.
6. **Carry the limitation forward.** Show it at plan review, in Saved journeys, during editing, before a separate run and at export. The [reader handoff](discovered-revisions.md#guest-mode-and-activation-evidence) uses format 3 with verified clicks, unknown impact and unmeasured keyboard and reader behavior. A changed or missing coverage record invalidates the supplied handoff. No reader script is generated.
7. **Verify every replay.** Prefix the ZIP name with `limited-`. Include the revision, warning, checked `coverage.json`, instructions and only that revision’s screened progress. The [launcher](../../../web/replay.mjs) checks the manifest, record and embedded plan before issuing a run grant. Replay in a fresh process with new permissions and empty storage. Resolve each link again and require both new browser reports, exact addresses and headings. Keep successful runs `limited` and interrupted runs `indeterminate`. Treat inconsistent local history as unknown. Never promote these results to full coverage.

## Verification

Use the pinned dependencies with a populated offline cache. The following commands use simulated sites.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/restricted-article.test.mjs
node --test --test-concurrency=1 web/browser.test.mjs references/playwright/generation.test.mjs
node --test --test-concurrency=2 references/evaluation/link-modes.test.mjs references/evaluation/withheld-links.test.mjs
node --test --test-name-pattern='keyboard and Virtual|multiple external refusals have independent|active pages cannot bypass|identical files still require' references/evaluation/active-coverage.test.mjs
```

The [article tests](../../../references/evaluation/restricted-article.test.mjs) exercise the production host, original and revised ZIPs with offline installation, changed controls and arrivals, missing click evidence, altered files, denied actions, declined permissions and changed progress. The [browser check](../../../web/browser.test.mjs) uses the keyboard and Guidepup Virtual at 320 CSS pixels in forced colors. It checks focus, the unchecked option, returning without a visit, both versions, separate run review and the warning before download.

On one simulated visit the browser recorded 394 ms during exploration and 197 ms during fresh replay. Each used three document requests, two browser-reported clicks and zero asset requests. These single measurements exclude author decisions, installation and packaging. All 13 changed-page replays stopped at the expected point.

The first regression run caught a change in Tab order and a script generation error for interactive controls. Keeping the journey name next in the Tab order and restoring the shared generator’s access to its embedding helper fixed both. The complete authoring browser suite and link comparisons were repeated after the fixes.

A compatibility check reopened one prepared approval, one ordinary restricted approval and one interactive approval from the [prior build](https://github.com/coryj627/a11yquest/tree/8851ed1ca0843e7b5ee3e6e740e30113e955b2ac). Their reviewed runner and launcher files were byte-identical. A private check used the original sentence with simulated responses and verified both links in exploration and a separate ZIP. No public site or provider was contacted for this integration.

The [first independent interruption](../unfamiliar-site-sessions.md#second-independent-visit) remains recorded. This is automated evidence on the authoring app. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) still require independent author evidence. A repeat of a known task measures recovery and must be reported separately from a first attempt on an unfamiliar site.
