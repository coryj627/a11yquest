# Article declaration compatibility with isolated delivery

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #405](https://github.com/coryj627/a11yquest/issues/405) · [Original assessment](document-compatibility.md) · [Isolated provider trial](article-third-party-delivery.md)

## Finding

**The synthetic article exercises the right number of external files but misses their address shapes.** All four external files on every observed page had a query. Removing the query in memory still left each address outside the current path policy. The first incompatible declaration was an external script on every page. Allowing numeric versions on first-party files alone cannot address that difference.

| Document | First-party script paths accepted | First-party stylesheet paths accepted | External script paths accepted | External stylesheet paths accepted |
| --- | ---: | ---: | ---: | ---: |
| Start | 2/2 | 3/3 | 0/1 | 0/3 |
| Listing | 2/2 | 2/3 | 0/1 | 0/3 |
| Article | 2/2 | 2/3 | 0/1 | 0/3 |

All nine external and local file declarations on each page were inside the head. The two rejected local stylesheet declarations each used a query on an otherwise eligible path. The diagnostic did not establish the meaning, necessity or sensitivity of those parameters. Counting a declaration as eligible means only that its literal address and file type passed the isolated file rules.

The earlier [lab publication](article-dependency-benchmark.md#what-the-benchmark-represents) put numeric versions on all five first-party files and used plain external addresses. Treat its successful replays as evidence for that configuration only. Preserve the original blocked exploration and both lab controls.

## Procedure

Run the [screened classifier](../../../references/evaluation/article-profile.mjs) on synthetic documents first. Then use the [document-only guest](../../../skills/a11yquest-playwright/scripts/public-guest.mjs) under the [earlier protocol](document-compatibility.md#what-the-browser-observed). Keep the site and author request local. Allow only the start and the two verified same-origin destinations, with DNS and TLS checks, an empty guest, no redirects and one 30-second deadline. Require stable, uniquely resolved links and the requested visible level-one heading at each destination.

The first and only public pass completed in 595 ms with three HTML reads. Both link checks agreed across observations. Both destination headings matched. No site scripts ran. There were no asset requests, form actions, retries, model transfers, saves or replays. No participant session was performed.

The classifier examines up to 64 linked script and stylesheet declarations. It applies the [static resource rule](../../../references/evaluation/multipage-assets.mjs) for first-party files and the [provider rule](../../../references/evaluation/article-dependencies.mjs) for external files. It classifies query and path restrictions separately. Query removal is diagnostic only. No raw declaration, URL, parameter or exception text enters the result. Even a candidate still needs operator scope, actual requests, verified responses, interactions and independent ZIP replay.

## Reproduce locally

With the installed browser prerequisites from the [multipage trial](multipage-articles.md#reproduce), run the following from the repository root. Only synthetic documents are included.

```sh
node --test references/evaluation/article-profile.test.mjs references/evaluation/article-dependencies.test.mjs
```

The controls check declaration counts, fixed rejection categories, missing or late browser evidence and an oversized list. The classifier sends no requests. The public visit used a private one-use harness and cannot be reproduced from the repository alone. The [author sessions](../unfamiliar-site-authoring.md#two-independent-author-sessions) remain open.

The [exact-address comparison](typed-article-assets.md) reproduces the distribution with synthetic query parameters and separate local providers.
