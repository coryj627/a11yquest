# Multipage article navigation with JavaScript and styles

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #394](https://github.com/coryj627/a11yquest/issues/394) · [Trial](../../../references/evaluation/multipage.trial.mjs) · [Policy tests](../../../references/evaluation/multipage.test.mjs)

## Result

**Both chapters could be reached and replayed with the site's own JavaScript, CSS, fonts and illustrations.** The locally installed edition of *The Rust Programming Language* from Rust 1.99.1 uses mdBook. Each activation loads a different HTML document. The table of contents depends on JavaScript. Disabling that program alone stopped the task before the first navigation. Removing the stylesheet contents also stopped it.

The trial used the original static files served over disposable loopback HTTP, with no Next.js server, router data, build manifest or public traffic. Only the negative controls changed response bodies, in memory. The site and tasks were selected for engineering checks. The authoring app and public guest are unchanged.

## Protocol

Start on Introduction. Interpret “Go to Getting Started, find Installation and open the article.” Repeat with Foreword as the final article. Preserve the first record and bind the revised record to its digest. The lab operator supplies three permitted document paths and the Table of contents landmark. The [existing interpreter](../../../web/intent.mjs) must agree on both requested links. The harness uses a full revised brief. It does not test conversational editing or infer an arbitrary site's route.

For each brief, test keyboard and click separately at 1280 × 800. Use a fresh isolated guest first. Prepare an offline installation from its ZIP and repeat in a new guest with a new server. Then compare with ordinary Chromium on macOS using the same unmodified files, input and viewport. Only the reference browser may contact that loopback origin directly. All three runs use request interception, so this is a controlled comparison with caching disabled.

- **Interaction.** Require one visible, enabled link of the exact accessible name in the specified navigation. Check the native text anchor and destination. Tab up to 24 times per page without moving focus programmatically. Record the ordered roles and name digests. Before Enter require visible keyboard focus. A separate browser world observes a single trusted activation on that anchor with the correct input detail. Require an armed, same-window anchor navigation before serving the next document.
- **Arrival.** Require the approved URL and the requested visible first heading inside the single main landmark. The site-wide title is separate. Installation has a level-two heading. Require exactly one current chapter address in the navigation. Also check the stylesheets, loaded font faces, heading style, viewport, image decoding, contents links, focus and link appearance. Keep the measured values in the evidence digest.
- **Isolation.** Use the [existing disconnected guest](isolated-browser.md#reproduce) with an empty profile and no host mounts. A separate offline browser with page scripts disabled parses the original HTML and stylesheet font declarations for the [host](../../../references/evaluation/multipage-host.mjs). Only reviewed static documents, their declared scripts, styles and SVG images and the declared WOFF2 fonts can be requested. Every request must match the current page and resource type. Fonts can remain unused. The host accepts opaque identifiers and constructs bounded loopback GETs. The [runner](../../../references/evaluation/multipage-guest.mjs) has no direct site connection.
- **Limits.** Keep 64 distinct resources, 96 deliveries, 2 MiB per file, 12 MiB in total and the 30-second broker deadline. The host reads each distinct file once per visit. It can supply a file again only on a later page that declares it independently. Each delivery consumes the byte allowance. Require every declared script, stylesheet and image, no pending delivery and agreement on the page inventory and cumulative fingerprints before proceeding.
- **Replay.** Each grant expires after five minutes and is spent on the first attempt. The ZIP requires a separate host-held review and permission. It contains code, the plan and fingerprints. It excludes the deployment, server, raw site files and approval. The host and runner both check the response fingerprints before delivery. The runner checks the exact page groups and observation digest again. A first visit records untrusted content and cannot prove the publisher's identity.

## First attempts

1. Both input methods stopped on the initial document. The transport rejected the plus sign in the SVG media type. The lab now opts in only for a declared image with a `.svg` path, exact `image/svg+xml` and `nosniff`. The original transport behavior remains the default.
2. Both reached Installation and found two identically named links after arrival. A keyboard diagnostic showed one chapter address and one fragment pointing into that same document. Arrival now checks those addresses separately. A second match for the link about to be activated still stops the visit.
3. Both initial explorations and their ZIPs matched. A strict comparison with macOS Chromium then failed for viewport width and, with keyboard input, focus-ring color. The comparison now reports those differences separately and checks all other values together. Replay still requires exact equality including the width and ring color.

## Final measurements

Three series used the same files and checks. Counts exclude development attempts, diagnostics and negative controls. Each pair had a separate ordinary Chromium reference.

| Final chapter | Input | Tabs to first and second link | Deliveries per document | Explorations | Matching fresh ZIPs |
| --- | --- | --- | --- | ---: | ---: |
| Installation | Keyboard | 13 and 5 | 29, 25, 26 | 3/3 | 3/3 |
| Installation | Click | — | 29, 25, 26 | 3/3 | 3/3 |
| Foreword | Keyboard | 13 and 2 | 29, 25, 25 | 3/3 | 3/3 |
| Foreword | Click | — | 29, 25, 25 | 3/3 | 3/3 |

The three series passed all 15 checks each in 29.79, 29.25 and 27.68 seconds, including ZIP installation and negative controls. The wider regression run passed 147 checks including the three policy tests. Neither suite skipped any checks.

Each guest visit read 31 distinct responses, including three documents. Replay reacquired 372 responses in total. The reference received the same files, grouped by document. Chromium reported 10 attached sheets per page and four or five loaded font faces. The initial page decoded all three illustrations. Keyboard order, accessible names, visible destination headings, text styles and focus behavior matched.

On the scrolling Introduction and final pages, the guest's available width was 1265 pixels and the Mac's was 1280. The keyboard outline was automatic and one pixel wide in both. The guest reported dark gray and the Mac reported blue. These measurements leave visual equivalence, contrast and screen reader usability unproven.

The controls rejected missing behavior, the wrong chapter, duplicate targets, a script substituting a click for Enter, off-site traffic, POST and an undeclared script. An incorrect grant produced zero host reads. A changed script stopped at the host. A document altered between the host and the ZIP stopped at the runner. Reusing a grant, substituting a copy of a review or pairing the old ZIP with the revision failed.

## Implications for the author sessions

The experiment supports active multipage navigation in a bounded lab. It still assumes an operator knows each destination in advance. Next, test whether the host can derive and independently verify the next document from the requested accessible name and observed anchor before releasing the read. Keep the original, revision, refusal and ZIP checks. This would remove a setup step before testing the authoring UI with unfamiliar sites.

[#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) still need the [two independent author sessions](independent-authoring.md#follow-up-after-the-directed-exercises). No participant, screen reader, provider, public site or consequential action was involved. No author decision count, usability result or live compatibility claim follows from these tests.

## Reproduce

Use Node 24, Playwright 1.66.0 with its installed Chromium, a warm offline npm cache and the [pinned local browser and seccomp setup](isolated-browser.md#reproduce). Set `profile` to the approved profile and `book` to the installed Rust 1.99.1 `share/doc/rust/html/book` directory. The lab serves only the selected files from that directory.

```sh
node --test references/evaluation/multipage.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_BOOK_BUILD="$book" \
  node --test references/evaluation/multipage.trial.mjs
```

Expect three policy tests and 15 trial checks with no skips. The table covers three executions of the second command. A skipped trial provides no evidence.
