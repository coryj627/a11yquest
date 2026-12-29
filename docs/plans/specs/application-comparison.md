# Ordinary Chromium and a disconnected guest on the same build

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #376](https://github.com/coryj627/a11yquest/issues/376) · [Application guest](application-guest.md) · [Earlier router trial](router-page.md) · [Reproducible comparison](../../../references/evaluation/application-comparison.trial.mjs)

## Finding

**The guest preserved the measured keyboard, focus and navigation behavior on this route. Layout differed.** From Home, follow Blog in the header and stop at the single visible level-one heading “All blog posts”. The owner’s existing local ilovethunderstorms.com production build did this through its client router. The earlier trial refused navigation data and fell back to a full document load. A destination check alone would miss the difference.

Keep this as a controlled comparison. The two browsers used the same page code, stylesheet, images, fonts and router data. Both blocked the same third-party script. Neither measured its effect, a public deployment, a human session or screen reader behavior. Existing public permissions, application defaults and restricted article mode are unchanged.

## Results

Each row covers three complete series with fresh processes. Each exploration and ZIP received a separate capture from ordinary Chromium. The two activation methods had distinct journeys.

| Input | Ordinary Chromium visits | Disconnected explorations | Fresh ZIP replays | Observed focus at arrival |
| --- | ---: | ---: | ---: | --- |
| Tab then Enter | 6/6 | 3/3 | 3/3 | Blog link, keyboard focus indicator present |
| Click | 6/6 | 3/3 | 3/3 | Blog link, no keyboard focus indicator |

Tab moved through **Skip to main content**, **ILoveThunderStorms**, **Home** and **Blog**. Each matched the focus-visible selector. On Blog the computed outline was 3 CSS pixels wide with a 3-pixel offset before and after Enter. Focus stayed on the link when it became the current page. The destination heading did not receive focus. This observation does not establish what a screen reader announces.

The application reported the same titles, light theme, image dimensions, heading text and sampled foreground, background, visibility and typography. Chromium reported the same fonts actually drawing the link and heading. The Mac additionally listed a loaded Nunito fallback face. The comparison records layout separately from those checks. Coordinates below are rounded CSS pixels at a 1280 × 800 viewport.

| Measurement | Ordinary macOS Chromium | Isolated Linux Chromium | Separate isolated check with scrollbars hidden |
| --- | ---: | ---: | ---: |
| Document client width | 1280 | 1265 | 1280 |
| Blog link left edge | 562 | 545 | 552 |
| Blog link width × height | 65 × 44 | 67 × 44 | 67 × 44 |
| Home heading left edge | 90 | 83 | 90 |
| Blog heading left edge | 50 | 43 | 50 |

Hiding the scrollbar accounted for the heading offsets and 7 of the link’s 17 pixels of displacement. The remaining 10-pixel offset and 2-pixel width difference are unresolved. The two platforms and launch configurations differ. Keep the original guest configuration and report those differences. Avoid claims of pixel equivalence or conclusions about the cause of the remaining gap.

## Boundaries and acceptance criteria

1. **Reference.** The operator opts into a trusted local production build. The [child process](../../../references/evaluation/comparison-site.mjs) runs its installed Next.js from a disposable copy on loopback. The reference server exits before a disconnected browser starts. No sign-in, public traffic, form, purchase or API action is in scope. Fresh Playwright Chromium uses normal application scripts and styles. Restrict browser reads to this instance and restrict the server to the frozen GET paths. Reject writes, credentials, redirects and unexpected destinations. Block the external script before delivery and require Chromium’s matching failure for that request.
2. **Deployment.** Check the starting document and every received JavaScript and CSS body against the local build. Retain only the local response inventory for comparison. Each capture has 27 completed responses on Home and four additional router reads on Blog. The 31 comprise one document, ten scripts, one stylesheet, two fonts, three images and fourteen router data responses. Match the exact request paths, queries, resource types, source pages, router segments, selected response headers and decoded bodies. Use the build fingerprint as well. Delivery order can vary.
3. **Guest.** Reuse the [disconnected launcher and fresh context](../../../references/evaluation/application-runtime.mjs). The [comparison adapter](../../../references/evaluation/comparison-browser.mjs) substitutes a fixed virtual HTTPS origin for loopback, handles binary bodies and router responses and serves only matching entries from memory. No upstream transport is packaged. Enforce the existing 2 MiB per response and 12 MiB aggregate limits. Missing, repeated, additional or failed requests stop the visit. Accept one same-address startup history initialization and a single armed history change to the exact Blog URL. Reject additional documents, frames, workers, windows, sockets and downloads.
4. **Interaction.** Check the exact scoped link with the shared Playwright helpers. Use real Tab presses for the keyboard task, with no programmed focus. Require focus on the link before Enter. Verify a single trusted activation with the appropriate click detail, the same document, exact address, current link and unique visible destination heading. Compare focus order, names, styles, geometry and font usage separately. A click cannot establish keyboard access.
5. **Replay.** Check the private archive digest and inventory before extraction. Install offline, require a fresh explicit invocation and supply an independent capture of the same build. The [runner](../../../references/evaluation/comparison-replay.mjs) requires the exact application fingerprint before launch, repeats the interaction in a new disconnected guest and compares its own new observations against the approved fingerprint. No response bodies, captured profile, running server, raw focus trace or previous permission travels in the ZIP.

## First attempts and controls

The initial ordinary keyboard visit and the separate click visit both reached Blog. The comparison harness first stopped on a repeated prerender header. It now represents only the observed duplicate flags as a comma list. It then identified the same-address history initialization and the list item in the link’s accessible ancestry. Both remain explicit checks. The first strict rendering comparisons failed for both inputs. The table preserves the differences and the separate scrollbar diagnostic.

The guest stopped on an attempted POST, an unlisted script, an unexpected history change, another origin and a missing font in isolated control copies. Stale approval and a changed script stopped the extracted runner. The site checkout and the reference responses used for positive comparisons were unmodified.

## Reproduce

Use Node 24, Playwright 1.66.0, the [pinned image and profile setup](isolated-browser.md#reproduce), a warm npm cache and the trusted site checkout with its installed dependencies and existing production output. The comparison used a checkout at `67d1873`. A checkout ID alone does not prove build identity. The trial compares the artifacts and actual responses on each run. The build, server dependencies and browser are trusted inputs. Never supply an unknown server bundle.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_COMPARISON_BUILD="$site/.next" \
  node --test references/evaluation/application-comparison.trial.mjs
A11YQUEST_TEST_SECCOMP="$profile" node --test references/evaluation/application-guest.trial.mjs
```

Set `site` to the absolute path of the site checkout. Require seven comparison checks and eighteen existing application checks with zero skips. Three final comparison runs took 13.0, 11.9 and 11.6 seconds including controls and offline installation. The independent keyboard and screen reader author sessions remain open under [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118).
