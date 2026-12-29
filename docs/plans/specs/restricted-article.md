# Restricted article journeys

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #367](https://github.com/coryj627/a11yquest/issues/367) · [Original session](../unfamiliar-site-sessions.md#second-independent-visit) · [Read-only assessment](document-compatibility.md)

## Decision

**The original sentence worked in a disposable restricted guest. Both the public exploration and a separate ZIP replay verified two clicks and two arrivals. Both had limited coverage.** The ordinary interactive attempt remains interrupted. No automatic mode change, public retry or change to the installed app followed.

The result applies to the HTML that the restricted browser received. Page scripts and linked stylesheets were blocked. Missing files can change the layout, hide a control, redirect a link or remove a keyboard barrier. Their actual effect remains unknown. We did not measure keyboard or screen reader access on the target site.

## Public observation

The operator selected restricted mode before interpretation. The unchanged, single-line request reached review with the index link and the named article link in order. The test harness checked the preview and used separate one-use permissions for the starting document and each action. It approved the temporary plan only after verifying both arrivals. A fresh, independent process then ran the extracted ZIP once with its own permission.

| Evidence | Exploration | Fresh ZIP |
| --- | ---: | ---: |
| Same-origin HTML requests | 3 | 3 |
| Exact links clicked | 2 | 2 |
| Main-frame anchor navigations reported by Chromium | 2 | 2 |
| Exact addresses and matching visible level-one headings | 2 | 2 |
| Asset requests sent | 0 | 0 |
| Recorded browser time | 1,045 ms | 382 ms |

Timings exclude decisions, packaging, installation and other work outside the browser measurements. These are single observations. No account, form action, search, provider request or separate reader run was involved. The test removed the temporary workspace and extraction. The data above omit names, wording, addresses and page contents.

## What the experiment required

- **Interpretation.** The [trial](https://github.com/coryj627/a11yquest/blob/8851ed1ca0843e7b5ee3e6e740e30113e955b2ac/references/evaluation/restricted-article.mjs) reuses the existing named-link parser in a [disposable copy](../../../references/evaluation/guest-trial.mjs). It accepts only two distinct links on their respective pages, with the second explicitly identified as the article to open. It repeats the interpretation from the original receipts before saving. No interactive permission, revision, AI interpretation or broader action is available in this trial.
- **Isolation.** Each browser starts blank with empty cookies and origin storage. The [restricted guard](../../../skills/a11yquest-playwright/scripts/public-guest.mjs) keeps browser networking offline and brokers only the approved same-origin HTTPS documents. DNS and connection checks, response limits, redirect refusal, disabled page scripts, blocked workers, forms and downloads remain in force. The guest permits inline styling under the existing document policy. No missing file is assumed safe or optional.
- **Interaction.** Recheck the full accessible name, unique control, ancestor chain, presentation, enabled state and exact address immediately before clicking. Pin the actual anchor. Require Chromium to report a link navigation in the original main frame to the expected address in the current tab. Stop on missing or conflicting evidence. Require a changed address, the expected document and a unique visible matching main heading.
- **Handoff.** Show the limitation before the visit and each action, at plan review, on the saved version and at export review. Preserve it in the private reader handoff with the measured click and unmeasured keyboard fields. The ZIP has a filename beginning with `limited-`, a warning in its instructions and a checked coverage record. Verify that the manifest, record and embedded plan agree before creating a run permission.
- **Independent replay.** Install from the pinned lockfile offline in a fresh extraction. Reject a run without a grant. On an authorized run resolve the controls again, require both new navigation reports and check every address and heading again. The runner records `limited` only after both steps. An interrupted run stays `indeterminate` with just the confirmed prefix. The warning applies throughout.

## Controlled checks

The [article tests](https://github.com/coryj627/a11yquest/blob/8851ed1ca0843e7b5ee3e6e740e30113e955b2ac/references/evaluation/restricted-article.test.mjs) use unrelated simulated pages with language metadata, a form, navigation and list markup, six linked stylesheets, local and external scripts and an inline click handler. The worker requested just the three documents. Keyboard automation and Guidepup Virtual found the warning before all six decisions in the local authoring interface.

All 13 modified ZIP replays stopped at the expected point. These included changes to the first link, address or location, a competing button, wrong or duplicate first headings, missing or ambiguous article links, a different or external address, a menu trigger and wrong or hidden final headings. Omitting the second browser navigation report also prevented approval despite a matching destination. Changing the coverage record, mode or reviewed destination in the manifest stopped the launcher before it issued a grant.

The first version of the test recorder let the Playwright launcher overwrite the worker’s simulated request evidence with an empty log. Those comparisons were inconclusive. The corrected recorder requires a lookup and exclusive creation by a single writer. The corrected comparison passed with fresh extractions before the public check. No public observation was repeated.

The [mode comparisons](guest-permissions.md#comparing-link-navigation-with-and-without-scripts) and [active-page controls](active-coverage.md) show why the limitation matters. Identical headings can mask a different destination. A linked stylesheet can hide the navigation and a script can prevent keyboard activation.

## Scope remaining

The original study remains incomplete. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) still need independent author evidence. A test harness made the decisions. An author still needs to try saving, revising and downloading a journey independently. The [subsequent app integration](restricted-article-authoring.md) preserves the warning and the original interactive interruption.

## Reproduce the isolated checks

At the [trial revision](https://github.com/coryj627/a11yquest/tree/8851ed1ca0843e7b5ee3e6e740e30113e955b2ac), all 141 checks passed across the four commands below. Use the pinned packages and a populated offline cache. These commands run simulated sites only. The private rehearsal and public observation are excluded.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/restricted-article.test.mjs
node --test --test-concurrency=2 references/evaluation/link-modes.test.mjs references/evaluation/withheld-links.test.mjs
node --test --test-name-pattern='keyboard and Virtual|multiple external refusals have independent|active pages cannot bypass|identical files still require' references/evaluation/active-coverage.test.mjs
node --test --test-concurrency=2 --test-name-pattern='a named article|keyboard and Virtual distinguish|withheld external script|denied starting page|blocked guest response|guest response diagnostics|active operations outside scope' web/browser.test.mjs web/interactive.test.mjs
```
