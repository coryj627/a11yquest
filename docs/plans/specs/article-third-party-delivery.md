# Third-party article assets in an isolated guest

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #404](https://github.com/coryj627/a11yquest/issues/404) · [Earlier comparison](article-dependency-benchmark.md) · [Browser trials](../../../references/evaluation/multipage.trial.mjs)

## Decision

**Include the effects of external files when comparing keyboard and click behavior.** The guest reproduced a focus trap in the listing, and a click on the same title worked. With those files withheld, the keyboard route had succeeded. The two configurations answer different questions. Preserve the [limited-coverage warning](article-dependency-benchmark.md#what-permits-a-limited-visit) whenever resources are withheld.

Keep delivery confined to the lab. The operator must know the permitted asset addresses for this experiment. Every page must declare the same set. Each ZIP includes a notice that the comparison used local servers and live behavior remains unverified. The trial provides no evidence about any particular public site's external code, screen reader experience or first-visit integrity. No change to public guest permissions, the authoring app, [#56](https://github.com/coryj627/a11yquest/issues/56) or [#118](https://github.com/coryj627/a11yquest/issues/118).

## Comparison

Use the [publication from #402](../../../references/evaluation/article-edition.fixture.mjs) with both article titles and both input methods. Supply the documents and first-party files from one temporary loopback server. Two additional temporary servers represent distinct providers of three stylesheets and one asynchronous script. Chromium sees distinct HTTPS origins through interception. No browser connects directly to any server. The host uses loopback HTTP. The trial does not test public DNS, TLS, remote policies or service availability.

Compare with [ordinary offline Chromium](../../../references/evaluation/article-reference.mjs) receiving the synthetic effects from memory. Require agreement on the path, heading colors and number of Tabs. The guest also verifies the heading, link area, visible text, destination and trusted input. On each exploration and fresh replay, a second disconnected browser independently finds the next link using the verified files before the host permits navigation.

| Synthetic change | Result |
| --- | --- |
| A stylesheet changes heading color | All three headings changed from `#193950` to `#804020`. |
| A focus listener moves focus from the skip link to the first header link | Both browsers needed two Tabs to reach Guides, then five to Forest trails or six to Island walks. Each step used one fewer Tab than the blocked comparison. The shorter path skips a control. |
| A key handler traps Tab on the listing search button | Both browsers stopped before reaching Forest trails by keyboard. The guest made no article request. A separate click and fresh click ZIP reached it. |
| An external stylesheet hides the title | The guest stopped on the listing before requesting the article. |
| The earlier script changes the title's Tab order after load | The existing guard stopped on a late DOM mutation. This interruption cannot establish keyboard reachability. The focus trap above uses a separate script with no DOM mutation. |

## What the host and browser check

1. The [host](../../../references/evaluation/multipage-host.mjs) binds the exact provider file identities to the single-use grant. It constructs a separate map of permitted loopback ports for the visit. Neither a document nor a ZIP supplies a port. A revision keeps the original provider scope, input method, first verified link and requested areas.
2. The offline HTML parser and [asset policy](../../../references/evaluation/article-dependencies.mjs) require exact agreement between the configured files and each document's original declarations. Provider addresses must be canonical HTTPS with a static CSS or JavaScript path and no query or fragment. Include the origin, path and type in each identifier. Keep the earlier numeric version rule for first-party files. A provider response cannot grant further reads.
3. **First attempts.** Both input methods stopped at the first external stylesheet. The Playwright interception could arrive before the separate Chromium session reported the parser request. The [request boundary](../../../references/evaluation/application-runtime.mjs) now waits up to 250 ms only when that evidence is missing. Require the matching URL, document, frame, loader, parser source, request type and unique native request ID. Recheck for an interruption before delivery. A missing report stops the visit. The first synchronized repeat completed both titles by both methods with fresh ZIPs.
4. Only the host can dispatch a GET. The [existing transport](../../../references/evaluation/on-demand-broker.mjs) sends no browser headers, credentials, cookies, referrer or body. Retain the [resource limits and guest isolation](multipage-articles.md#protocol), including 30 seconds, 96 attempts, 64 addresses, 2 MiB per file and 12 MiB per visit. Verify the response status, media type, retained headers, size and body before release. Match each delivered asset to the native response and a trusted load on the expected element.
5. The [guest](../../../references/evaluation/multipage-guest.mjs) and host record independent fingerprints. A fresh ZIP installation needs a separate one-use grant, new servers, independent reads and new evidence for each step. The runner and host check exact fingerprints before browser use, including the provider files. The journey record omits raw external addresses, provider contents, version queries and local bindings.

## Verification

Three measured series covered the original and revision by keyboard and by click. All 12 explorations matched their independently installed ZIPs and the 12 offline reference comparisons on the selected measures. Each guest and each replay received 11 responses per page, including six linked stylesheets and three linked scripts. The inline block traveled with the document. The host made 13 distinct loopback GETs per visit, nine to the publication and four to the providers. Fresh ZIPs independently reacquired 48 provider files in total. Within each visit the independent link checks reused verified bytes.

The positive tests took 20.44, 23.47 and 23.28 seconds per series, including installation and comparison. Some suites ran concurrently. These counts exclude development attempts, the separate barrier comparison and negative controls. No public website traffic or AI calls occurred in this experiment.

All 123 multipage and policy checks and 222 [wider guest and broker checks](extensionless-article-paths.md#reproduce) passed without skips. Suites overlap. The [policy tests](../../../references/evaluation/article-dependencies.test.mjs) include missing native evidence, wrong documents, duplicate IDs and provider identity. Browser controls stopped on a new origin, different file, query, duplicate, redirect, cookie, wrong media, download, oversize response, nested request, write and scripted navigation. Changing either provider file by one space, altering the second document or substituting bytes after host verification stopped replay. The host rejected changed scope on revision and a changed plan on replay.

## Reproduce

Use the [installed book, warm package cache and isolated browser](multipage-articles.md#reproduce) from the earlier experiment. Do not count skipped tests as evidence.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_BOOK_BUILD="$book"
node --test references/evaluation/multipage.test.mjs references/evaluation/article-dependencies.test.mjs references/evaluation/multipage.trial.mjs
for series in 1 2; do node --test --test-name-pattern='provider delivery matches' references/evaluation/multipage.trial.mjs || exit 1; done
```

The [document-only assessment](article-declaration-profile.md) checks which address shapes on the earlier article route fit this experiment.
