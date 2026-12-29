# Verify article URLs without a file extension

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #400](https://github.com/coryj627/a11yquest/issues/400) · [Per-link scope](multipage-link-areas.md) · [Browser trial](../../../references/evaluation/multipage.trial.mjs)

## Decision

The isolated guest can start at `/` and follow verified article links with or without a trailing slash. **Keep the exact address the link supplies.** A site that redirects to another spelling still stops the visit. The broker never probes for an index file, adds an extension or tries a second address.

Use the [same journal](../../../references/evaluation/multipage-areas.fixture.mjs) with its JavaScript-generated listing, stylesheet and local font. Start with “Go to Guides using the header navigation, open Forest trails in the main content.” Change the last title to Island walks for the revision. Same-name links in other landmarks lead to the same destinations. The guest must still use the requested area.

| Current page | Literal link | Resolved document |
| --- | --- | --- |
| `/` | `/guides/` | `/guides/` |
| `/guides/` | `forest-trails/` | `/guides/forest-trails/` |
| `/guides/` | `island-walks/` | `/guides/island-walks/` |
| `/` | `/guides` | `/guides` |
| `/guides` | `/guides/forest-trails` | `/guides/forest-trails` |
| `/guides` | `guides/island-walks` | `/guides/island-walks` |

## Acceptance checks

- **Resolve before navigation.** The [shared policy](../../../references/evaluation/multipage-assets.mjs) checks the literal address before using the built-in URL parser. The resolved path must stay under the current URL directory. From `/guides/`, a relative link starts in `/guides/`. From `/guides`, it starts in `/`. Reject traversal, encoded characters, other origins, queries, fragments and protected actions. Keep the 200-character and four-segment limits. Each extensionless segment begins with a lowercase ASCII letter or digit and can also contain hyphens and underscores.
- **Constrain delivery.** Only an approved starting document or an independently verified link can authorize an extensionless document. The fixed-path comparison retains its HTML file requirement. Asset requests still need a supported file extension, declaration and matching type. Require HTTP 200, exact `text/html` and `nosniff` for the document. Preserve all [broker limits and guest isolation](multipage-articles.md#protocol).
- **Verify what happened.** The guest and a disconnected browser independently identify each link, its area, literal address and resolved destination using [the previous protocol](discovered-article-destinations.md#before-each-navigation). Require the trusted activation, same-window navigation, exact arrival address and requested first heading in main content. Compare keyboard focus, tab order, rendering and requests with ordinary Chromium. Observe actual host request starts separately from successful responses.
- **Repeat independently.** Preserve the first link on revision. Install each ZIP offline, start another guest with separate approval and reacquire the files from a new loopback server. Check the reviewed observations and exact response fingerprints independently on both sides. Treat a changed slash as a changed destination.

## First attempts

Before the change, the root failed the static resource check. A directory link and both article spellings failed the literal chapter address check. The existing `.html` control succeeded. The first policy run passed seven checks and failed two at document creation. All nine passed after the change. The first focused comparison completed all eight original and revised journeys with matching fresh ZIPs. The first refusal run passed all 11 checks.

## Results

The complete suite and two focused repeats covered 24 explorations, 24 separately installed ZIPs and 24 ordinary Chromium comparisons. Each row includes keyboard and click in all three series. These counts exclude the initial focused run, earlier HTML controls and deliberate refusals.

| Section | Final article | Explorations | Matching fresh ZIPs |
| --- | --- | ---: | ---: |
| `/guides/` | Forest trails | 6/6 | 6/6 |
| `/guides/` | Island walks revision | 6/6 | 6/6 |
| `/guides` | Forest trails | 6/6 | 6/6 |
| `/guides` | Island walks revision | 6/6 | 6/6 |

Each exploration and each replay used exactly six host GETs for three documents, a script, a stylesheet and a font. The independent renders reused the verified responses without further site reads. Keyboard journeys reached Guides in one Tab. Reaching the requested main-content link took four Tabs for Forest trails and five for Island walks. Ordinary Chromium matched the addresses, headings, input, keyboard order, resource groups and widths. The [known keyboard outline color difference](multipage-articles.md#final-measurements) remained. The ZIP had to reproduce its guest's measurements exactly.

The four comparison cases together took 43.65, 43.77 and 43.83 seconds per series, including offline installations and reference visits. Some suites overlapped. The complete multipage suite passed all 72 checks. The wider guest and broker run passed 222. Both include the nine policy checks. No checks were skipped.

## What the refusal checks established

The host made no request for a protected destination, an out-of-directory article, an off-site link or a script masquerading as an article. The same held when one browser saw an extra trailing slash, when focus changed the literal address without changing the resolved URL, and when activation changed the requested URL. The wrong-heading control reached the expected address and stopped there.

In the transport check, the host explicitly requested `/guides` four times in independent cases. The server returned a redirect, a successful status with a Location header, a JavaScript media type and HTML without `nosniff`. All four failed. The server recorded zero requests for the proposed `/guides/` redirect target.

Changing just the trailing slash of the first link broke the revision's first-link check and stopped the earlier ZIP at the changed starting document. In a separate case, changing the listing in transit after the host had verified it stopped the ZIP before any article request.

## Scope

The [public article assessment](document-compatibility.md#other-restrictions-on-every-document) also recorded external dependencies and parameterized asset URLs. Those remain outside this experiment. [Issue #402](https://github.com/coryj627/a11yquest/issues/402) tests both in a separate [local article benchmark](article-dependency-benchmark.md). Only the local discovery trial accepts the new document paths. No public site, model, human author or screen reader participated. The app and its public execution permissions are unchanged. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) still need [independent author sessions](independent-authoring.md#follow-up-after-the-directed-exercises).

## Reproduce

Use the [installed book and isolated Chromium prerequisites](multipage-articles.md#reproduce) and a warm offline package cache. The journal uses one WOFF2 file from the book. Run the complete comparison once and the positive cases twice more.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_BOOK_BUILD="$book"
node --test references/evaluation/multipage.test.mjs references/evaluation/multipage.trial.mjs
for series in 1 2; do node --test --test-name-pattern='^extensionless /guides' references/evaluation/multipage.trial.mjs || exit 1; done
```

The wider guest and broker checks used the [prepared local comparison build](on-demand-broker.md#reproduce) with the same browser setup. In a shell supporting brace expansion, set `site` to the build's project directory and run the following command.

```sh
A11YQUEST_COMPARISON_BUILD="$site/.next" node --test --test-concurrency=2 \
  references/evaluation/{application-comparison,application-guest,first-visit,on-demand,public-host,public-requirements,router-evidence}.trial.mjs \
  references/evaluation/{deployed-assets,first-party,first-visit,multipage,on-demand-broker,public-host,public-requirements,resource-broker,return-link,router-denials,router-evidence,router-page}.test.mjs
```
