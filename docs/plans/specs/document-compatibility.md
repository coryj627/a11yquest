# Read-only compatibility of an article journey

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #365](https://github.com/coryj627/a11yquest/issues/365) · [Original session](../unfamiliar-site-sessions.md#second-independent-visit) · [Multiple-refusal experiment](external-refusals.md)

## Decision

**The experimental guest would reject the first document before it could verify a single external refusal.** The page declares its language on the root element. The experiment accepts no attributes there. Keep the language information intact. Allowing that attribute alone would still leave incompatible markup and more files than the experiment supports.

The unchanged sentence reached local interactive [visit review](guided-discovery.md#finding-a-named-article) with two named links in order. We cancelled that preview before lookup. A separate read-only observation found enough information in the HTML to identify the route. The original interactive attempt remains blocked on an external script. Neither independent author check is complete.

## What the browser observed

One fresh [document-only guest](../../../skills/a11yquest-playwright/scripts/public-guest.mjs) made three same-origin HTTPS requests within a single 30-second limit. It started with empty storage and retained the existing public address checks, DNS pinning, response limits and redirect refusal. Browser networking, page scripts, workers, forms and downloads were disabled. No assets were requested. There was no retry or model transfer.

The guest read the starting document, then opened only the exact address of each uniquely resolved link. It checked for a visible, enabled link with the full requested name and a stable decision on two observations before requesting each destination. It checked each returned address and the single matching level-one heading there.

| Document | Evidence with page scripts and linked styles absent | First experimental markup rejection |
| --- | --- | --- |
| Start | One matching link to the index | Root language attribute |
| Index | Heading matched and one link matched the article | Root language attribute |
| Article | Heading matched the requested article | Root language attribute |

The browser requested those documents directly. It never clicked a link. The observation cannot establish what a click or key press would do, whether the styled controls would remain visible, or what a screen reader would encounter.

## Other restrictions on every document

The [offline diagnostic](../../../references/evaluation/document-compatibility.mjs) passed each original response as data to a fresh scriptless Chromium context. It ran the [document check](../../../references/evaluation/withheld-guest.mjs) with the multiple-refusal inventory enabled. It also ran the [file check](../../../references/evaluation/active-coverage.mjs) separately on the unmodified document to reveal the first file rejection. Only fixed categories and aggregate observations are reported. Neither check grants permission to load a file.

| Check | Observed on each document |
| --- | --- |
| Document size | Within the byte and 512-element limits |
| Other markup | Metadata, forms and anchors with extra attributes exceed the simple markup rules |
| First file rejection | A `link` declaration failed the plain two-attribute stylesheet rule. Each page included non-stylesheet links and stylesheets with extra attributes. |
| Stylesheets | Six declarations, three same-origin and three external. The limit is three total, including blocked files. |
| Scripts | Two same-origin scripts without the required `defer`, one external script and one inline block. The experiment supports up to three script files and rejects inline blocks. |
| Additional file details | An asynchronous script and query strings on script and stylesheet addresses. The diagnostic did not test delivery, content or necessity. |

These counts describe declarations resolved against the page origin. They do not verify network refusals. The experimental guest still requires simulated DNS and HTTPS. Its execution, isolation and independent replay rules are unchanged. There was no public save, export or replay.

## Next comparison

A separate local preview in the existing [restricted link mode](../web-authoring.md#explore-a-new-site) left the first instruction unresolved and used a generic noun for the second target, losing the title. The preview was cancelled with zero requests. The public document observation used the two names from interactive review.

First test whether restricted mode can retain the same two names and order on realistic simulated pages. Keep an explicit coverage warning through review, handoff and fresh ZIP replay. Check both activations, exact destinations and headings again. Include cases where scripts or styles change the outcome. Keep the mode visible and deliberate. [Disabling scripts can hide a barrier](guest-permissions.md#comparing-link-navigation-with-and-without-scripts), so an interrupted interactive journey must never silently switch modes or receive credit for a restricted result.

The [restricted article follow-up](restricted-article.md) completed this comparison in a disposable copy. It records separate public exploration and ZIP evidence while preserving the earlier stops.

## Reproduce the isolated checks

All 300 checks passed, including 14 diagnostic checks, three article checks, seven ordinary guest controls and 276 guest regressions. Independent ZIP replays used simulated sites only.

Run from the repository root with the pinned dependencies installed. These checks use synthetic documents. The private route and responses are excluded.

```sh
node --test references/evaluation/document-compatibility.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='a named article' web/browser.test.mjs web/interactive.test.mjs
```

The [diagnostic checks](../../../references/evaluation/document-compatibility.test.mjs) cover independent rejection reasons, limits, cleanup and omission of private content. The [guest regressions](external-refusals.md#reproduce) exercise isolated refusals, ordinary guest stops, changed files and independent ZIP replay.
