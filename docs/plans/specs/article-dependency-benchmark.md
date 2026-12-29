# Article pages with versioned assets and external dependencies

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #402](https://github.com/coryj627/a11yquest/issues/402) · [Earlier assessment](document-compatibility.md#other-restrictions-on-every-document) · [Browser trial](../../../references/evaluation/multipage.trial.mjs)

## Decision

**Keep this result limited to the tested configuration.** A disconnected guest could verify the requested links with first-party code and styles active and all four external requests blocked on each page. In a separate comparison, a synthetic external script removed the article from the Tab order while leaving click activation intact. Blocking that file hid a keyboard barrier. A successful replay establishes repeatability under the same restrictions. The behavior with the real third-party resources remains unknown.

## What the benchmark represents

The [local publication](../../../references/evaluation/article-edition.fixture.mjs) uses the structural observations recorded in [#365](https://github.com/coryj627/a11yquest/issues/365). Its words, paths, version values, resource order, code and effects are synthetic. The [same inert diagnostic](../../../references/evaluation/document-compatibility.mjs) checks the start, listing and both article pages. Each reproduced the earlier `rootAttributes` and `linkShape` stops.

| Per page | Local comparison |
| --- | --- |
| Structure | Language on the root, metadata, a search form, skip link, navigation and decorated article links. The form is never submitted. |
| Styles | Three first-party stylesheets with a version parameter, three external stylesheets, additional link attributes and a non-stylesheet link. |
| Scripts | Two first-party scripts with versions and no defer, one asynchronous external script and one inline block. The first-party scripts and inline block make the title links visible. |
| Inputs | From the site root, follow Guides in header navigation, then Forest trails in main content. Revise the last title to Island walks. Compare keyboard and click separately. |

The host supplies only the starting address, requested names, areas, input and explicit limited mode. The [two disconnected observations](multipage-link-areas.md#verification-rules) must agree on each link before activation. Require the same verified first link on revision. Require a trusted activation, a matching document transition and a visible first heading in main content on both steps. Neither restricted article mode nor a scriptless fallback can satisfy this comparison.

## First attempts

The unchanged guest read only the initial document in all three cases containing versions alone, external declarations alone or both. The control with neither feature completed with active first-party behavior. It required three Tabs to Guides and six to Forest trails.

The first opt-in keyboard and click explorations reached the article. Both failed a measurement assertion before ZIP installation. Chromium exposed six `link.sheet` objects even though three stylesheet requests had failed. The observer now records those objects separately. A stylesheet counts as loaded only with an observed first-party response and a trusted load on the expected element. The focused repeat measured three loaded stylesheets and two loaded script files on every page. The inline block is part of the document.

## What permits a limited visit

1. **Explicit lab scope.** The [discovery host](../../../references/evaluation/multipage-host.mjs) opts in before the first read. A revision cannot drop or add that scope. The default guest still refuses the combined page. Keep the [one-use grants, isolated profiles and bounds](multipage-articles.md#protocol), including 64 distinct addresses, 96 attempts, 2 MiB per response, 12 MiB overall and a 30-second broker deadline. Blocked requests also count toward the browser limits.
2. **Versions.** The host parses the original response in offline, scriptless Chromium. It accepts only declared root-relative first-party scripts and stylesheets under the [static file policy](../../../references/evaluation/multipage-assets.mjs). The one added query form is `?v=N`, with a decimal integer from 1 to 999 and no padding. Each request and fingerprint retains the exact version. Unknown keys, extra fields, sensitive values, encodings, fragments and versions on other types stop the visit. This narrower lab rule applies to both scripts and styles. No public rule changed.
3. **External files.** Each document must declare at least one external file. Permit up to three external stylesheet refusals and one external script refusal. Each needs a unique, canonical, query-free external HTTPS address of the correct type. The host never grants those addresses. The disconnected browser aborts each matching request before delivery. An unexpected request, redirect, write, script error, missing report or altered declaration stops the run.
4. **Independent evidence.** The [article observer](../../../references/evaluation/article-dependencies.mjs) checks the page, frame, loader, parser initiator, request type and native request ID. The [existing refusal checks](external-refusals.md#what-counts-as-a-verified-refusal) require a blocked failure on the exact Playwright request, a matching Chromium failure and a trusted error on the original element. The isolated browser world compares the rendered head with the original declaration order. The observer checks first-party loads separately. It also rejects DOM changes after document readiness. These are deliberately narrow conditions.
5. **Replay.** Bind each refusal to the document receipt, declaration position, type and address digest. The warning and per-page records enter the review. The ZIP carries the warning in its README and journey record. It contains no external address, raw version query, asset contents or permission. With a separate grant, a new host and guest recheck the original responses, declarations, fresh refusal evidence, requested links, trusted inputs and destination headings. The offline rendering used to verify a link also has to confirm every refusal again.

## Controlled effects

The [ordinary Chromium control](../../../references/evaluation/article-reference.mjs) used a fresh offline context. Playwright supplied all responses from memory. Synthetic third-party files were empty unless the case below called for an effect. No comparison contacted an external host.

| Synthetic response | Observed behavior |
| --- | --- |
| Empty styles and script | The addresses, heading colors and Tab counts matched the limited guest for both titles. |
| Stylesheet changing the main heading | Its color changed from `#193950` to `#804020` on all three pages. The same keyboard journey completed. |
| Stylesheet hiding the first article | The article link was invisible. Click stopped on the listing. |
| Script removing the first article from the Tab order | The keyboard check could not reach the link within 24 Tabs. Click still reached the correct article. |

These cases show possible effects of missing resources. They establish no defect on the original public site.

## Measurements

The complete suite and two positive repeats each covered both titles and both input methods. The table excludes the first attempts, development runs and negative controls.

| Input | Original and revised explorations | Matching fresh ZIPs | Offline comparisons with empty replacements | Tabs to header link, then title |
| --- | ---: | ---: | ---: | --- |
| Keyboard | 6/6 | 6/6 | 6/6 | 3 then 6 for the original, 3 then 7 for the revision |
| Click | 6/6 | 6/6 | 6/6 | No Tab input |

Each three-page exploration and each fresh ZIP used nine distinct loopback GETs. The host reused six shared files within that visit only. Each page received its document, three stylesheets, two scripts and one font. The guest verified four external refusals per page, giving 12 per journey and 144 across the 12 ZIP runs alone. The two independent link checks per visit repeated the refusals in fresh disconnected browsers using the same verified bytes. Their work is excluded from those counts. No public requests or model calls were made.

The two positive tests together took 21.89 seconds in the full suite and 24.45 and 23.41 seconds in the repeats, including ZIP preparation, replay and ordinary Chromium comparisons. Some suites ran concurrently. These are local test timings.

The [policy checks](../../../references/evaluation/article-dependencies.test.mjs) and [browser controls](../../../references/evaluation/multipage.trial.mjs) rejected duplicate and sensitive parameters, unlisted versions, credentialed or duplicate external declarations, extra reads and a write. Missing evidence in any of the three channels, a false error, a removed element and missing first-party behavior stopped the checks. Replay refused a changed version, blocked address, script or stylesheet, altered refusal metadata and removal of the warning.

## Scope

Keep the opt-in behavior in the disconnected experiment. The authoring interface and public guest have the same permissions as before. This comparison does not establish ordinary-site rendering, assistive technology behavior or compatibility with the original site. It contributes no independent author sessions to [#56](https://github.com/coryj627/a11yquest/issues/56) or [#118](https://github.com/coryj627/a11yquest/issues/118).

## Reproduce

Use the [installed book and isolated Chromium prerequisites](multipage-articles.md#reproduce) and a warm offline package cache. The fixture reads one WOFF2 font from the book. Run from the repository root.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_BOOK_BUILD="$book"
node --test references/evaluation/multipage.test.mjs references/evaluation/article-dependencies.test.mjs references/evaluation/multipage.trial.mjs
for series in 1 2; do node --test --test-name-pattern='article benchmark with active' references/evaluation/multipage.trial.mjs || exit 1; done
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 \
  references/evaluation/active-coverage.test.mjs references/evaluation/withheld-links.test.mjs \
  references/evaluation/document-compatibility.test.mjs
```

All 99 multipage and policy checks passed, including the 23 focused browser checks. Both repeats passed. The earlier refusal and compatibility suites passed 224 checks. The [wider guest and broker suites](extensionless-article-paths.md#reproduce) passed 222. No checks were skipped. The suites overlap.

The [isolated provider comparison](article-third-party-delivery.md) repeats the journey with declared external CSS and scripts supplied by separate local servers.
