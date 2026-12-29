# A separate page area for each requested link

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #398](https://github.com/coryj627/a11yquest/issues/398) · [Previous discovery experiment](discovered-article-destinations.md) · [Trial](../../../references/evaluation/multipage.trial.mjs)

## Decision

**Resolve each link in the area the author named.** When the author leaves out an area, require a unique link name on the whole page and verify its actual landmark. A previous link's area cannot supply the next link's location.

The [local journal](../../../references/evaluation/multipage-areas.fixture.mjs) exercises this request.

> Go to Guides using the header navigation, open Forest trails in the main content.

Revise the last title to Island walks. The first page also offers Guides in the footer. The second page offers the same two titles in the header and a list in main content populated by JavaScript. The copies have the same addresses. Following the right URL alone cannot distinguish them. The final article has one main heading and no links. Keep the site's scripts, styles and font active throughout.

## Verification rules

1. Use the [existing interpreter](../../../web/intent.mjs) for the header instruction. Opt into main-content wording only in the [multipage discovery experiment](../../../references/evaluation/multipage-host.mjs). Keep the original wording and exact name. The plan records the two area instructions separately. The fixed-path comparison and public authoring flow retain their original interpretation.
2. Use Playwright roles and accessible names. An explicit header instruction requires navigation inside a banner. A main-content link must be inside the single main landmark and outside nested navigation, banners, sidebars and footers. Different named navigation landmarks can serve different steps. Reject missing or ambiguous matches. Never fall back to another area.
3. The [guest](../../../references/evaluation/multipage-guest.mjs) and a separate disconnected browser each locate the link from the instruction and check native ancestry. Include the area and navigation name in the existing observation alongside the source, visible text, link name, literal address and resolved path. Require agreement before input. The independent browser gets only the current page's verified files. It cannot request the next document.
4. Recheck the reviewed link after each Tab, repeat the full observation before activation and verify native ancestry during the trusted event. Require the approved same-window anchor transition, exact address and matching visible first heading in the single main landmark. Check table-of-contents entries when present. Keep the fixed-path chapter check strict. Article arrival does not require a navigation link back to the current page.
5. The revision retains the first observed link and both area instructions. Reacquire the files and repeat the observations in a new guest after a separate ZIP approval. A changed recorded area invalidates the review. Mismatched responses stop before delivery. The [original static resource limits, one-use grants and isolation](multipage-articles.md#protocol) are unchanged.

## First attempts

The new explicit keyboard and click cases stopped during interpretation before a site read. The unqualified case reached the start page and stopped because the header lacked a link to the current page. After separating the area and arrival checks, all three cases completed with independent ZIPs.

In the first refusal series the guest made no destination request after the navigation name changed on focus. It nevertheless kept tabbing and eventually timed out trying to inspect focus. The assertion for a changed link failed. Checking for the scoped link after each Tab now catches the change immediately. The focused repeat passed with the specific stop and the same request boundary.

One additional fixed-path control placed its approved named chapter index inside a header. The first version treated the index as a standalone navigation and stopped with an unverified input. The fixed-path branch now uses its original native index check. This control passed on its own after the correction. The discovered paths still check the observed area.

## Final comparison

The first complete series and two repeats exercised the same seven positive cases and the refusal controls. The fixed-path compatibility check was added separately. Each positive case started in a fresh isolated guest, ran again from a separately installed ZIP and then ran in ordinary Chromium on the Mac. Counts exclude development attempts and deliberate faults.

| Journey | Input | Explorations | Matching fresh ZIPs |
| --- | --- | ---: | ---: |
| Header to main, Forest trails | Keyboard and click | 6/6 | 6/6 |
| Header to main, Island walks revision | Keyboard and click | 6/6 | 6/6 |
| Neither area named, unique links | Keyboard | 3/3 | 3/3 |
| Only the header named, unique article | Keyboard | 3/3 | 3/3 |
| Primary navigation to Topics navigation | Click | 3/3 | 3/3 |

For the explicit keyboard task it took one Tab to reach Guides. On the index it took four Tabs to Forest trails and five to Island walks. The guest passed the same-name header copies. Ordinary Chromium and the ZIP matched the intended areas, tab order, activations, resources and first main headings. The guest retained the [known difference in keyboard outline color](multipage-articles.md#final-measurements) from macOS. The journal showed no width difference. Each ZIP had to match its own guest measurements exactly.

Each journal guest used six distinct host GETs for three documents, one script, one stylesheet and one font. The two additional disconnected renders required no site reads. The seven comparison and control groups took 63.48, 61.23 and 55.48 seconds per series, including installation, baseline comparisons and deliberate refusals. Some checks ran alongside other suites.

The controls stopped on a duplicate without an area, a wrong first area, two copies in one area, a missing main link with a matching header link, a nested navigation, a landmark renamed on focus and a disagreement between observers on area alone. The host requested no subsequent document in those cases. A wrong final heading stopped after the article arrived. Dropping the area instructions invalidated a revision. Changing the listing page stopped replay before the article read. Editing the recorded area invalidated the ZIP review.

## Scope

The conventional book site remains the regression control. The journal is a four-document fixture with generated links and a local font from the same installed book. It exercises the same static HTML policy, two-link limit, native link and keyboard checks. [Issue #400](https://github.com/coryj627/a11yquest/issues/400) extends this comparison to [article paths without a file extension](extensionless-article-paths.md). A unique main region and a named standalone navigation or a header navigation are supported. These checks do not establish support for arbitrary ARIA widgets, menu hierarchies or public network delivery.

The authoring app and public browser have no new execution permissions. No external site visit, AI call or screen reader run took place. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) still require the [two independent author sessions](independent-authoring.md#follow-up-after-the-directed-exercises).

## Reproduce

Use the [installed book, pinned Chromium and offline prerequisites](multipage-articles.md#reproduce). The journal reads its WOFF2 file from the same book directory. Run the [policy tests](../../../references/evaluation/multipage.test.mjs) and browser comparison together, then repeat the filtered comparison twice.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_BOOK_BUILD="$book"
node --test references/evaluation/multipage.trial.mjs references/evaluation/multipage.test.mjs
node --test --test-name-pattern='header to main|different areas|area checks|area changes' references/evaluation/multipage.trial.mjs
```

The initial complete suite passed 53 checks. Each repeat passed 16. After the fixed-path correction, the expanded suite passed all 54 checks, including seven more mixed-area explorations and seven matching ZIPs. Those additional runs are separate from the table. The broader guest and broker suite passed 150 checks, including the six policy checks. The web authoring and interpretation suites passed 198 checks. No checks were skipped.
