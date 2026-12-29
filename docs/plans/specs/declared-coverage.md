# First-party files declared by each page

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #361](https://github.com/coryj627/a11yquest/issues/361) · [Fixed-count comparison](concurrent-coverage.md) · [Browser checks](../../../references/evaluation/active-coverage.test.mjs)

## Decision

**The isolated guest can derive the file list for each page without an advance inventory.** One configuration handled six variations of a three-page article journey. Every exploration and fresh ZIP replay verified the header link, the article link, both trusted clicks, both anchor navigations and the destination headings. Every guest refused the starting page’s external script before host lookup. Its effect on the journey and on keyboard access remains unknown. Keep the result **limited**.

Keep the [ordinary guest policy](guest-permissions.md#script-outside-the-allowed-site) unchanged. This comparison used simulated DNS and HTTPS. It covers a single external script at the start, ordinary links, simple documents and first-party files declared in the head. Additional external dependencies stop this comparison. [Issue #363](external-refusals.md) evaluates multiple refusals separately. Dynamic imports and other unapproved requests remain outside scope. No public visit, model call or human session took place.

## What the guest checked

1. **Before document delivery.** Reuse the scriptless Chromium parser on the original response. Read the ordered script and stylesheet declarations, links and headings. Permit zero through three deferred scripts and zero through three stylesheets independently. Keep the fixed profiles for earlier comparisons. Reject repeated addresses, unsupported declarations, protected paths, foreign files outside the single refusal and documents over 512 elements.
2. **During loading.** Give each document its own [file records](../../../references/evaluation/active-coverage.mjs). Match the parser request, frame, loader, native request ID, kind and address. Require the native receipt, trusted load on the original element and parsed source digest for every script. Compare the rendered inventory with the original, including the relative placement of scripts and stylesheets. Keep the normal confirmation cutoff and [250 ms native hold](native-responses.md).
3. **At review.** Explain the ceilings before the visit. Report per-page counts, including zeros, alongside the [coverage warning](limited-coverage.md). Keep individual file addresses and digests out of the author and reader summaries. Keyboard automation and Guidepup Virtual checked the warning and counts before approval, on the saved revision and before download at 320 CSS pixels. Keyboard and screen reader access on the target remain unmeasured.
4. **On fresh ZIP replay.** Use a new signed-out guest, empty storage and a one-use grant. Parse each new response again. Require the reviewed document digest and both list lengths before release, including explicitly empty lists. Match each file by declaration position, address, media type and exact bytes before delivery. The warning describes the reviewed scope. The run records only freshly confirmed documents and file evidence. Require all pages, the [independent refusal reports](withheld-links.md#what-the-guest-had-to-establish), the requested interactions and the verified arrivals for a limited result.

## Results

Only the [simulated host and test observer](../../../references/evaluation/coverage-order.mjs) knew the expected lists. The host held replies until all declared files on that page had pending requests. Exploration used declaration order and replay reversed delivery on each page. The observer checked peak outstanding requests, releases, actual Chromium responses and delivered bytes. The pairs below give scripts followed by stylesheets. Delivery totals include three documents and exclude the refused script.

| Comparison | Start | Article list | Destination | Deliveries per guest |
| --- | --- | --- | --- | --- |
| Unequal counts | 1 / 2 | 3 / 1 | 0 / 0 | 10 |
| Separate kinds | 3 / 0 | 0 / 3 | 1 / 0 | 10 |
| Stylesheets only | 0 / 0 | 0 / 1 | 0 / 0 | 4 |
| Empty throughout | 0 / 0 | 0 / 0 | 0 / 0 | 3 |
| Scripts only | 1 / 0 | 0 / 0 | 2 / 0 | 6 |
| Full start and reused files | 3 / 3 | 0 / 0 | 1 / 1 | 11 |

The pre-change harness rejected the new configuration before any browser work. All four initial cases then completed on their first browser attempt. The first unequal-count visit took 768 ms and its replay took 340 ms. After adding the two additional cases, three separate processes completed all 18 pairs. Guest times ranged from 374 to 627 ms for exploration and 282 to 368 ms for replay. Times exclude authoring, extraction and package installation.

## Evidence that must stop the run

- **Before delivery.** A fourth file of either kind, duplicate addresses, foreign declarations and a protected path each stopped before the starting document reached the guest. The original fixed profiles still reject a missing or extra file. These now fail the explicit count check during exploration and the reviewed start document digest on replay.
- **After delivery.** Reordering a script relative to stylesheets changed the rendered inventory. A later page tried to add a stylesheet previously declared on the first page. The guest stopped both visits. The second attempt caused no new host request for the old file.
- **Budgets.** Keep the 64-attempt limit. A file one byte over 2 MiB stopped before delivery. Seven 1,900,000-byte files spread across two pages stopped at the seventh response when the 12 MiB journey budget was exceeded. Reused files count each time.
- **Before a new grant.** Seven edited plans failed, including a missing empty array, a new entry for an empty page, excess entries, reordered pins and inconsistent coverage. A reader handoff with reversed counts also failed.
- **During replay.** Changed file counts, moving a file between pages while retaining the total, reordered declarations, a new file on an empty page and an over-limit destination all stopped before delivery of the affected document. Changed script or stylesheet bytes stopped before that file’s release. Missing load or external refusal evidence also stopped replay. Both destination changes retained only the first confirmed action.

## Verification

The combined regression run passed 232 tests, including 32 per-page inventory checks. All seven ordinary guest controls passed separately. These checks used Node 24.19.0 and the repository’s pinned browser dependencies.

## Reproduce

With the pinned dependencies cached, run from the repository root. The last command repeats the six positive cases in separate processes.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=2 references/evaluation/withheld-links.test.mjs references/evaluation/script-refusal.test.mjs references/evaluation/link-modes.test.mjs references/evaluation/native-responses.test.mjs references/evaluation/active-coverage.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='withheld external script|denied starting page|blocked guest response|guest response diagnostics|active operations outside scope' web/browser.test.mjs web/interactive.test.mjs
for run in 1 2 3; do A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='declared inventories follow' references/evaluation/active-coverage.test.mjs || exit 1; done
```
