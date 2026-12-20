# Save and replay a discovered journey

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #53](https://github.com/coryj627/a11yquest/issues/53) · [Review and replay requirements](unfamiliar-site-authoring.md#review-and-replay) · [Author guide](../web-authoring.md#explore-a-new-site)

## What approval covers

For [interactive public journeys](guest-permissions.md#interactive-guest-journeys), replay binds the exact landing address, control ancestors and input method. It rechecks the live control, initial state and outcome under the original network limits. Earlier document-only journeys retain their original browser and script bytes.

A complete [exploration](observed-interactions.md) can offer **Approve and save plan**. The author compares the original request and choices with the guest start, controls, methods, values, results, restrictions and stop. Editing, starting again, expiry, consumption or restart retires the approval. A lost response can return the same current decision. Neither a page label nor an AI reply can supply a new action.

The [workspace](../../../web/workspace.mjs) keeps the review for 30 minutes at most. The client sends only the one-use decision token. Approval stores a private revision and opens the [saved journey](guided-discovery.md#one-decision-for-a-link). Review an export or revise it directly. **Review Playwright run** shows a separate decision. **Back to saved journey** makes no visit. Opening a revision, including after restart, performs local checks only. No provider, prepared entry, rediscovery or network request is needed.

## Private record and verification

- Exploration hashes the exact bytes of each private receipt as it writes them. The version 1 discovered source records the visit, limits and receipt hashes. Its fingerprint contributes to the journey ID and therefore to the [interview review key](../../../skills/a11yquest-interview/scripts/review.mjs).
- The [local verifier](../../../web/discovered.mjs) parses the original brief again and walks the receipts in order. It resolves alternatives against the recorded observations, checks decisions and dispatch markers and reconstructs each result from the before and after states. A confirmed repeated result consumes one clause and no browser command.
- The shared definition builder preserves paths, variables, restrictions and stop. The approved draft also identifies the interaction, including the link presentation and exact destination. The compiler binds controls to the expanded route. Extra checks retain the initial selection, link presentation and original heading for dialog closure where applicable.
- An exclusive `d-<review key>-<record SHA-256>.json` stores the reviewed draft, mapping, checks, source, plan and replay fingerprint. The workspace checks the record bytes, evidence, rebuilt review, compiled plan and artifact fingerprint at restart and again on open and run. Hashes detect changes within the trusted private workspace. They cannot authenticate the operator or protect against replacement of the entire workspace.
- Existing `j-` files keep their prepared-site checks. Missing catalog entries never trigger discovery. A discovered route cannot borrow an account, prepared reader or prepared export by matching a site or label.
- On a mismatch, withhold the run and preserve the files and earlier attempts. **Start a separate review** carries forward readable original instructions for the author to check again. An unreadable record requires a new brief or restoration of the original files.

### Named scope of a public link

For [#107](https://github.com/coryj627/a11yquest/issues/107), consider a link called “Atlas” inside a list item called “Reading shelf”. Approval preserves both the list item’s role and its exact name. The reader handoff and Playwright script keep that context. If the link moves outside the item, the item changes role or name, or two items match, replay stops before clicking. It never searches the whole page for a replacement.

The [observer](../../../web/observations.mjs) and [public link compiler](../../../skills/a11yquest-playwright/scripts/generate.mjs) share the [supported ancestor roles](../../../skills/a11yquest-playwright/scripts/discovered.mjs). Only a named scope can narrow a link. These roles do not grant permission to activate a container or use it as an arrival check. Prepared scripts, link presentation, exact destination and [heading checks](observed-interactions.md#one-identifying-heading-on-arrival) keep their existing requirements.

The [synthetic ZIP test](../../../web/discovered.test.mjs) verifies the saved scope, successful replay and each refusal. The [generator tests](../../../references/playwright/generation.test.mjs) check the boundary between scopes, actions and results. The [public trial that exposed the mismatch](../guest-trials-public.md#h1-public-trial-with-a-verified-arrival) remains a failed save.

## One run

**Allow one run** consumes a fresh permission for this revision, target and attempt count. The [runner](../../../web/replay.mjs) issues a separate private scope for the exact script, origin, environment and ordered paths. No retries, repairs or AI calls occur. The browser has up to 30 seconds and 64 commands including the starting visit, with at most two uses of an action.

Restricted public replay uses the [document-only policy](guest-permissions.md#restricted-standalone-replay) for same-site document links with scripts blocked. Only the operator's controlled test host can exercise local scripted pages. It must bind the same loopback address when reopening. Neither the URL field nor a saved public record can enable that host.

The [shared control checks](../../../skills/a11yquest-playwright/scripts/discovered.mjs) bind the command to the checked element. A cover cannot replace a text link with the same name and address. Confirm each transition, including the exact address and [approved heading check](observed-interactions.md#one-identifying-heading-on-arrival) for navigation, before crediting the step. Stop at the first interruption. Keep the first result and later attempts separately, including the five [evidence channels](journey-evidence.md). A missing receipt leaves progress unknown. An interruption alone does not establish a defect.

For [the additional local transitions](observed-interactions.md#what-counts-as-evidence), exploration and the generated script share the same before and after checks. The saved heading must agree with the replay. The isolated cart requires the operator's separate simulation permission even after reopening. In a cart ZIP only, the recipient must confirm the disposable site and use `node replay.mjs --allow-once browser --simulate-cart`. Omitting that last flag stops the launcher before a visit. Never use it with a real store.

## Verification

After [operator setup](../web-authoring.md#operator-setup), run the [full suite](../web-authoring.md#verification-and-limits) or these focused checks.

```sh
node --test web/discovered.test.mjs web/exploration.test.mjs web/browser.test.mjs web/workspace.test.mjs references/playwright/generation.test.mjs
```

- [Restart and execution](../../../web/exploration.test.mjs) compare ordered requests, commands, results and evidence for a direct link, search by text title and dialog cancellation. They cover saving, declining a run, reopening, keyboard focus, a changed control and a separately allowed retry.
- [Private record tests](../../../web/discovered.test.mjs) reject changed evidence, observations, checks, controls, policies, stale decisions and reused permissions. The standalone public script uses synthetic DNS and HTTPS in an isolated test directory. It follows the title and stops on a substituted cover, changed address policy or wrong main heading.
- [Prepared workspace](../../../web/workspace.test.mjs) and [generation checks](../../../references/playwright/generation.test.mjs) cover prior approvals, unchanged prepared script bytes, accounts and fresh guests.

These development checks use controlled pages. See [revision, ZIP and reader handoff](discovered-revisions.md) for the checks on an edited plan. [Matched trials](https://github.com/coryj627/a11yquest/issues/55) and [independent author sessions](https://github.com/coryj627/a11yquest/issues/56) remain separate.
