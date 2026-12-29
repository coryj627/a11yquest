# Multiple external scripts and stylesheets under limited coverage

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #363](https://github.com/coryj627/a11yquest/issues/363) · [Per-page inventory](declared-coverage.md) · [Browser checks](../../../references/evaluation/active-coverage.test.mjs)

## Decision

**An isolated guest can continue past multiple external refusals when every file has its own evidence.** In the largest comparison the guest blocked eight requests across three pages. The first visit and a fresh ZIP replay each verified the two requested clicks and both destinations. The guest made no lookup or connection to either external host. The result is **limited**. Missing scripts and styles can change layout, hide controls, redirect activation or prevent keyboard use. Their actual effects remain unknown.

Keep the [ordinary guest stop](guest-permissions.md#script-outside-the-allowed-site). Only a disposable copy with simulated DNS and HTTPS ran this experiment. It grants no external reads. There was no public visit, calibration request, model call or human session.

## What counts as a verified refusal

1. Before releasing the page, use the existing scriptless Chromium parse of the original HTML. Accept only the trial’s simple head declarations. Require a canonical public HTTPS address on another origin with a simple script or stylesheet path. Reject ambiguous duplicates within a document because Chromium can combine requests. The first page must declare at least one external file. A later page can declare none.
2. Create a [fresh record per declaration](../../../references/evaluation/external-refusals.mjs). Check the resource type, original page, parser initiator, frame, loader and unique Chromium request ID. Match an exact Playwright request on that document. Abort it before host lookup. There is no substitute response.
3. Before moving on, require all three reports for every address. Playwright must report the block on that exact request object. Chromium must report the block on its own matching request ID. The [isolated document observer](../../../references/evaluation/withheld-guest.mjs) must receive a trusted error on the original connected element. Match it to the same element at document readiness whether the error arrived before or after readiness. Reject a response, an unexpected load, a late or repeated report, or missing evidence at the existing cutoff. Counts alone cannot satisfy these checks.
4. Verify every [first-party file](../../../references/evaluation/active-coverage.mjs) separately. Keep the original action, byte, time and 64-attempt limits, counting each refusal. In this comparison blocked and delivered files share the existing ceiling of three scripts and three stylesheets per page. Keep the 512-element limit and the 250 ms [native response hold](native-responses.md). Preserve empty guest storage on entry, one-use permission and shutdown on any unconfirmed action.
5. Bind each refusal to a digest of the original document, its position among refused files, its kind and its address. This identifies the declaration only. The file’s contents remain unknown. Reparse every page and check the ordered list before delivery in the independently extracted ZIP. Require new refusal evidence even when the same address appears on another page. Verify first-party fingerprints, trusted clicks, anchor navigations and arrival headings afresh.

## Observations

The [test observer](../../../references/evaluation/coverage-order.mjs) counted separate native request IDs and matched each to one blocked failure and zero responses. The simulated host recorded every lookup, connection and path. Each guest received three first-party documents, three scripts and three stylesheets. The ZIP reversed first-party delivery order on every page. The observer checked the first-party host and both actions independently of the refusal totals.

Each cell gives external scripts followed by external stylesheets. Times are the first observed guest times, excluding ZIP extraction, package installation and author time.

| Comparison | Start | List | Article | Exploration | Fresh ZIP |
| --- | --- | --- | --- | --- | --- |
| Two hosts with matching file names | 2 / 2 | 1 / 1 | 1 / 1 | 497 ms | 270 ms |
| Stylesheets first, no refusals on the middle page | 0 / 2 | 0 / 0 | 2 / 0 | 413 ms | 286 ms |
| Same two addresses on every page | 1 / 1 | 1 / 1 | 1 / 1 | 405 ms | 272 ms |

All three first attempts completed under limited coverage. Five more processes ran all three comparisons. All 15 exploration and fresh ZIP pairs completed. Guest times ranged from 373 to 673 ms for exploration and 281 to 397 ms for replay.

## Interruption checks

- **Before document delivery.** Ten invalid starts stopped after requesting only the starting document. They included duplicate addresses, excessive combined counts, protected or ambiguous paths and a missing first refusal.
- **During exploration.** Removing one of the three reports for either type stopped all six visits even though four real refusals occurred on each page. Repeating another native failure could not fill the gap. A substituted element, synthetic stylesheet error, independent script exception, attempted dynamic evaluation and undeclared stylesheet also stopped. No interrupted visit offered a save.
- **Before a new grant.** Eight changes to fingerprints, order, page assignment or warning failed before replay permission. The reader handoff rejected a missing refusal.
- **During ZIP replay.** Six changes to external declarations stopped before the changed document reached the guest. Six missing reports on the final page stopped even though the same addresses had already been blocked earlier. Two changes to first-party bytes stopped before the affected file reached Chromium. Of these 14 interrupted runs, three confirmed no actions and eleven retained only the first action.

## Review and handoff

Keyboard automation and Guidepup Virtual checked the warning before exploration, approval and download and on the saved revision. The [coverage record](../../../references/evaluation/limited-coverage.mjs) lists the reviewed page and type for each block. The warning also summarizes blocked and first-party counts per page. The separate browser evidence records which pages actually qualified on that run. An interruption cannot convert reviewed counts into evidence of later actions. The author summary and handoff omit file addresses and digests. The ZIP retains fingerprints without embedding the blocked addresses. Keyboard and reader access on the target remain unmeasured.

## Verification

The combined regression run passed all 276 tests, including 44 checks for multiple refusals. All seven ordinary guest controls passed separately. The checks used the repository’s pinned dependencies.

The [separate read-only assessment](document-compatibility.md) applies these same document checks to an author-selected route. It leaves the simulated transport requirement and all execution limits in place.

## Reproduce

With the pinned packages cached, run from the repository root. The loop repeats the positive comparisons in independent processes.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=2 references/evaluation/withheld-links.test.mjs references/evaluation/script-refusal.test.mjs references/evaluation/link-modes.test.mjs references/evaluation/native-responses.test.mjs references/evaluation/active-coverage.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='withheld external script|denied starting page|blocked guest response|guest response diagnostics|active operations outside scope' web/browser.test.mjs web/interactive.test.mjs
for run in 1 2 3 4 5; do A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='multiple external refusals have independent' references/evaluation/active-coverage.test.mjs || exit 1; done
```
