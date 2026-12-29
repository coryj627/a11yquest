# Discover and verify article destinations before navigation

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #396](https://github.com/coryj627/a11yquest/issues/396) · [Fixed-path comparison](multipage-articles.md) · [Disconnected return link experiment](client-return-evidence.md)

## Decision

**Use the requested link names to discover the two chapter addresses in the isolated lab.** A second disconnected browser can independently find each destination on this script-rendered site before the first browser activates the link. The lab still needs an approved starting address, a bounded local site and a choice of input method. It no longer requires a preselected chapter address, heading level or navigation label.

The experiment uses the local Rust 1.99.1 edition of *The Rust Programming Language*. Test “Go to Getting Started, find Installation and open the article.” For the revision replace Installation with Foreword. Retain the [same baseline](multipage-articles.md#protocol), active page behavior, ordinary Chromium comparison and keyboard and click checks. The lab provides the full revised brief. Only the harness knows the expected routes for scoring.

## Before each navigation

1. The [host](../../../references/evaluation/multipage-host.mjs) uses the existing interpreter to require two ordinary link instructions. It initially permits just the starting document. It reconstructs subordinate resources from the current HTML and CSS as before. The exploration plan contains the start path, requested names and input method. A revision also binds the original record and first link by digest.
2. The [guest](../../../references/evaluation/multipage-guest.mjs) looks for one visible, enabled link of the requested accessible name across the page. It derives the enclosing navigation landmark and requires an unambiguous name. An isolated Chromium world checks the actual anchor, visible text, literal address, resolved path and current page. A visible chapter number can precede the name. This comparison required the same navigation area for the second link. [Issue #398](https://github.com/coryj627/a11yquest/issues/398) extends the [experiment to different areas](multipage-link-areas.md).
3. The [static policy](../../../references/evaluation/multipage-assets.mjs) accepts only a simple literal HTML path under the current directory. Reject absolute URLs, other origins, parent traversal, encoded paths, parameters, fragments, protected actions and previously visited documents. The link must allow keyboard focus and same-window activation. A download, popup or ambiguous match stops the visit.
4. After all required deliveries finish, the guest sends resource identifiers and a digest covering the cumulative receipts and its observation. The host seals the page against additional reads during comparison. It rechecks the completed page's bytes and headers against its own receipts. A new, disconnected browser receives only those files and the requested name. It has no proposed address, previous browsing state, activation or broker connection. It must reproduce the complete page delivery and independently find the link.
5. The host compares the digests and constructs the next permitted document from its own observation. The guest checks the acknowledgement, reaches the link by the selected input method and repeats the observation before activation. Keep the original trusted input, precise anchor navigation, document and arrival checks. The next host GET still depends on the matching intercepted navigation. An unexpected destination cannot be followed.
6. Save the two verified links separately from the starting plan. A revision must preserve the first link. The independently installed ZIP starts with an empty guest profile, acquires the files again and derives both links again. Both sides check each against the reviewed record before activation. The reviewed addresses are comparison values. They cannot authorize a shortcut.

The [original resource and execution limits](multipage-articles.md#protocol) apply throughout. Each independent render uses a separate disposable browser with only the current page's verified deliveries. An extra request or a missing file in that browser invalidates the comparison. No site request, persistent profile or public connection is available to that browser.

## Results

The first discovery run completed the original and revision by keyboard and click, including four independent ZIPs. All 13 subsequent refusal and replay checks passed. A separate relocation test passed on its first run. After consolidating the native anchor checks, the complete suite passed all 36 checks with zero skips. The following table uses that final version and two repeats of just the four comparison cases. It excludes development runs, deliberate faults and the relocated copy.

| Route from Introduction via Getting Started | Input | Tabs before each activation | Discovered routes | Matching fresh ZIPs | Fixed-path pairs |
| --- | --- | --- | ---: | ---: | ---: |
| Installation | Keyboard | 13 and 5 | 3/3 | 3/3 | 3/3 |
| Installation | Click | — | 3/3 | 3/3 | 3/3 |
| Foreword | Keyboard | 13 and 2 | 3/3 | 3/3 | 3/3 |
| Foreword | Click | — | 3/3 | 3/3 | 3/3 |

Each unmodified exploration and replay used 31 distinct host GETs. The 12 discovery ZIPs reacquired 372 files in total. Independent verification added two disconnected renders per visit and zero host GETs. Ordinary Chromium followed the same addresses, received the same files and matched the measured interactions, headings and tab order. The [previously observed width and focus-ring color differences](multipage-articles.md#final-measurements) remained. Each guest replay matched its exploration exactly.

Across the three series the discovery comparison cases took 26.24, 29.13, 25.92 seconds. The corresponding fixed-path cases took 16.28, 16.54, 15.52 seconds. Each sum covers four explorations, four offline installations, four independent ZIP replays and four ordinary Chromium comparisons. Some runs overlapped the regression suite. The elapsed difference includes browser startup and scheduling and cannot isolate the cost of a single lookup. The broader regression suite passed 149 checks including the five policy checks with no skips.

## Controls

- Swap the two chapter locations in the disposable responses and update the table of contents. With the original names and order of instructions, a new exploration discovered the reversed file order. Its new ZIP independently reproduced it.
- Give the direct render of the second page a different final link from the page reached through navigation. Both links were individually well formed. Host request-start monitoring confirmed that neither final address was requested.
- Duplicate the first link, make its text misleading, or point it off-site, at a protected path or into a new window. Each stopped on the first document. Changing the literal link on focus stopped before activation. Redirecting the click to an unexpected address stopped before another document read.
- Retaining the first label while changing its destination stopped the revision. An old ZIP, an unrecognized review and a mutated destination record could not authorize replay. The host withheld changed page bytes. The ZIP independently stopped on a second page altered in transit after host verification.
- Keep the existing missing JavaScript, inert styles, stale evidence, untrusted activation, write, undeclared script and wrong arrival controls in the fixed-path suite.

## Limits

The two browsers share inspection code and use the same site bytes. Independent agreement tests reproducibility. It cannot establish the publisher's intent or rule out a consistently misleading site. A site that depends on the previous page, storage or a referrer can legitimately fail this comparison. Arrival verification still requires the requested chapter heading after navigation.

The application, external-site permissions and screen reader support are unchanged. No public visit, AI call, participant session or consequential action took place. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) retain the [two independent author sessions](independent-authoring.md#follow-up-after-the-directed-exercises).

## Reproduce

Use the [same installed book, pinned browser and offline prerequisites](multipage-articles.md#reproduce). The [policy tests](../../../references/evaluation/multipage.test.mjs) and [browser comparison](../../../references/evaluation/multipage.trial.mjs) run locally.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_BOOK_BUILD="$book"
node --test references/evaluation/multipage.trial.mjs references/evaluation/multipage.test.mjs
node --test --test-name-pattern='discover both|two full' references/evaluation/multipage.trial.mjs
```

Expect 36 checks in the full run. Run the filtered comparison twice for the repeats, with four checks each time. Skipped trials supply no evidence.
