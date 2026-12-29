# Discover article files from the original HTML

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #410](https://github.com/coryj627/a11yquest/issues/410) · [Exact catalog control](typed-article-assets.md) · [Browser trials](../../../references/evaluation/multipage.trial.mjs)

## Decision

**The isolated broker could discover the required files in two layouts with the same provider permissions.** One provider could supply stylesheets. The other could supply stylesheets and a script. The operator supplied no file addresses. No calibration visit, private manifest or site-specific override was needed.

Keep discovery in the disconnected comparison. A new visit accepted an alternative script address that satisfied the same origin, type and query rules. This is a counterexample to treating discovery as proof that the site intended a particular file or that the request is harmless. Even a read could send information to a provider. Fingerprints protect subsequent replay against changes and cannot establish first-visit trust. The public guest and authoring app retain their existing restrictions.

## Comparison

Use the [synthetic declaration distribution](typed-article-assets.md#setup), including an asynchronous script, multiple stylesheets with the same path and different queries, and a local stylesheet that first gains a query on the listing page. Move all four provider addresses and change the local edition for a second layout of the same publication. Keep the documents' structure and asset effects equivalent. The original exact catalog stops after reading the new start document, before any asset fetch. Test each layout independently under identical origin and file type permissions.

Chromium already parses the document and reports which resources it requests. It cannot decide which providers the operator authorized or whether a revision retained the original set. The broker and runner apply those two checks to the browser evidence.

1. The [host](../../../references/evaluation/multipage-host.mjs) binds each approved provider to a separate local server. Only the test servers and ordinary Chromium comparison need the fixture's file table. A disconnected browser with scripts disabled parses every original document before release. The host grants access only to resources identified by the current page and the existing resource policy. Provider files cannot authorize other requests.
2. The [inventory check](../../../references/evaluation/article-dependencies.mjs) requires the full set of permitted origin and type pairs, at most three provider stylesheets and one provider script. Retain the [query, size and path restrictions](typed-article-assets.md#limits). Allow one distinct local stylesheet with a query per visit. Record a separate receipt for the original unversioned address. The first accepted document fixes the exact provider set for later pages and the linked revision.
3. The [runner](../../../references/evaluation/multipage-guest.mjs) recomputes the inventory from the transmitted declarations and checks the browser's actual requests, rendered declarations and trusted load events. Preserve the [browser evidence deadline and delivery safeguards](article-third-party-delivery.md#what-the-host-and-browser-check). A separate disconnected browser verifies each link and its destination before activation.
4. Follow the header link and then a title in the main content. Change the requested title for the revision. Repeat by keyboard and click. Compare with ordinary Chromium on the same local content. Use a new guest and a freshly installed ZIP for each replay. Match the recorded response fingerprints, page groups, ordered declarations, destinations and observations. Check the exported journey record excludes literal provider addresses, query values and loopback bindings.

## Controls

The [policy checks](../../../references/evaluation/article-dependencies.test.mjs) cover missing roles, mixed policy modes, multiple scripts, changed local editions and reordered declarations. They demonstrate the difference between a new visit and a later page that presents a different eligible file.

Browser controls stopped on an unknown origin, a script from the stylesheet-only provider, a protected path, a sensitive query or a missing selector before the first asset read. A changed provider address on the listing stopped before any of that page's assets were fetched. A script-created dependency and a write attempt stopped on the first page. A revision could neither change the provider policy nor replace the provider files. Fresh ZIP replay refused a changed document, a one-byte script change and a substituted declaration in transit.

## Measurements

The initial development comparison passed all four layout and input combinations on the first attempt. The separate boundary checks passed too. The table uses three further series after the inventory refactor. Each cell counts both the original and the revision.

| Layout and input | Explorations | Matching fresh ZIPs | Ordinary Chromium comparisons | Tabs to header, then title |
| --- | ---: | ---: | ---: | --- |
| Initial, keyboard | 6/6 | 6/6 | 6/6 | 2 then 5 or 6 |
| Moved files, keyboard | 6/6 | 6/6 | 6/6 | 2 then 5 or 6 |
| Initial, click | 6/6 | 6/6 | 6/6 | No Tab input |
| Moved files, click | 6/6 | 6/6 | 6/6 | No Tab input |

The original title required five Tabs from the listing's starting point and the revised title required six. Both destinations, the Tab counts and the heading color agreed with ordinary Chromium. Each visit used 14 distinct loopback GETs and 33 deliveries over three pages. Each page loaded three linked scripts and six linked stylesheets. The 24 ZIP replays independently read 336 responses, including 96 from the two simulated providers. No public site or model was contacted. These selected effects on one publication cannot establish general accessibility or compatibility. No author sessions count toward [#56](https://github.com/coryj627/a11yquest/issues/56) or [#118](https://github.com/coryj627/a11yquest/issues/118).

The four positive tests together took 44.09, 45.43 and 44.34 seconds per series, including the ordinary comparison and ZIP installation. Some suites ran concurrently. Development and negative controls are excluded from the table.

## Reproduce

Use the [browser and offline prerequisites](multipage-articles.md#reproduce). Run from the repository root with brace expansion enabled.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_BOOK_BUILD="$book"
node --test references/evaluation/{multipage,article-profile,article-dependencies}.test.mjs
node --test --test-name-pattern='article benchmark|provider |typed article|HTML discovery' references/evaluation/multipage.trial.mjs
for series in 1 2; do node --test --test-name-pattern='HTML discovery matches' references/evaluation/multipage.trial.mjs || exit 1; done
node --test --test-skip-pattern='article benchmark|provider |typed article|HTML discovery' references/evaluation/multipage.trial.mjs
```

All 18 policy and profile checks and all 76 article checks passed. The two additional series repeated four positive tests each. All 63 complementary multipage cases passed as well. No selected checks were skipped. A final keyboard check on the initial layout and a repeat of the policy and profile checks passed separately.
