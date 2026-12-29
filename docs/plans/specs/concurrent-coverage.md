# Concurrent first-party files under limited coverage

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #359](https://github.com/coryj627/a11yquest/issues/359) · [Original article trial](active-coverage.md) · [Browser checks](../../../references/evaluation/active-coverage.test.mjs)

## Decision

**A fresh ZIP can verify the same article journey when six first-party files arrive in reverse order on every page.** The guest still blocked the external script before looking up its host. It verified the requested header link, the article link, two trusted clicks, two anchor navigations and both arrival headings. The result remained **limited**. The missing script’s effect on navigation and keyboard access is unknown.

Keep the [ordinary guest stop](guest-permissions.md#script-outside-the-allowed-site). This is a simulated comparison. Each trial fixes the number of files of each kind per page. It discovers their paths and contents during exploration. The [per-page comparison in #361](declared-coverage.md) covers unequal and changing counts separately. Dynamic imports and live compatibility remain unverified. No production permission, live visit, model call or author session was involved.

## Evidence of overlap and ordering

The [simulated server](../../../references/evaluation/coverage-order.mjs) holds first-party replies until every file for that page has a pending request. A separate observer measures the peak number of distinct outstanding Chromium request IDs. It records the host replies, releases into Chromium and native response events. It reads the delivered bodies by request ID after loading and compares each digest to the corresponding fixture bytes. These measurements supply no approvals to the guest.

| Comparison | Browser evidence required on each of three pages | Result per guest |
| --- | --- | --- |
| Three scripts and three stylesheets | Six outstanding requests. Release in declaration order during exploration, then in exact reverse order on fresh ZIP replay. Check each native response before releasing the next host reply. | 21 deliveries including documents. Both actions verified. |
| Two scripts and two stylesheets | Four outstanding requests. Release all replies together in reverse host request order. | 15 deliveries including documents. Both actions verified. |
| Three scripts and three stylesheets released together | Six outstanding requests. Reverse the host request order and check each received file independently. | 21 deliveries including documents. Both actions verified. |

For simultaneous replies the browser chooses its own completion order. Only the first comparison requires a particular sequence of native responses. The deferred scripts depend on one another and the stylesheet cascade controls link visibility. Reordering replies leaves the markup and requested route intact.

## Acceptance criteria

- **File identity.** The [guest](../../../references/evaluation/active-coverage.mjs) compares the original document with its rendered links, headings and file declarations. Reject duplicate URLs before delivery because Chromium can share one request between elements. Match each allowed file to its kind, declaration position, frame, loader, parser request and native ID. Verify actual delivery and a trusted load on the same element. Require one matching parsed source per script.
- **Replay.** Start with empty guest storage and a new one-use permission in an independently extracted ZIP. Check each document fingerprint and each file’s address, media type and exact bytes against its reviewed position before releasing it. Keep the [native hold](native-responses.md) at 250 ms, the original resource and action limits and the normal confirmation cutoff. No fallback, extra wait or retry.
- **Refusal and disclosure.** Require the [three refusal reports](withheld-links.md#what-the-guest-had-to-establish). Check host lookups and connections independently. Preserve the limited label, file counts and unmeasured accessibility channels in [review and handoff](limited-coverage.md). Keyboard automation and Guidepup Virtual check the warning before approval and ZIP download. This does not measure keyboard access on the destination site.
- **Failure cases.** Change each of the six files separately, swap bodies within a type, change a script media type and change either shared file on the final page. Observe the conflicting reply at the host and verify its absence from releases and browser responses. Drop individual load or refusal reports. Reject missing, repeated, reordered or downgraded plan evidence before a grant. Never promote partial progress to completion.

All 11 invalid explorations stopped without an approval. Of 15 replays with a conflicting file or missing evidence, 13 stopped before the first confirmed step, including the missing final stylesheet report in reverse order. Both changes on the last page preserved only the first step. A separate replay with unchanged files and a replaced script element on the last page also preserved only that first step. Four edits to the reviewed plan failed before replay permission.

## First attempts and corrections

The first ordered exploration and reversed ZIP both succeeded in 549 ms and 274 ms of guest time respectively. A separate control then replaced a loaded script element with an identical clone. The first implementation accepted both clicks because the address and bytes still matched. The [isolated browser observer](../../../references/evaluation/withheld-guest.mjs) now compares the actual elements and their addresses across readiness and load.

The first version of that check required all loads at `DOMContentLoaded`. It stopped an unchanged reversed ZIP before either click and caused failures in the broader comparison. Five diagnostic replays each stopped with stylesheet reports pending. The corrected observer records the elements present at readiness, checks earlier loads against them and matches later loads to those same elements. Every required report must still arrive by the existing guard confirmation.

Five new exploration and reversed ZIP pairs succeeded. On each replay one stylesheet per page reported its load after document readiness. Recorded guest times ranged from 610 to 760 ms for exploration and 379 to 406 ms for replay, excluding ZIP extraction, package installation and author time. No additional site requests were needed to resolve timing.

A separate test of element replacement correctly stopped the guest, but closing the context interrupted the test observer’s last stylesheet body read. The observer now checks each digest at release and each native response even on interrupted pages. Only the page stopped for element replacement can lack a post-load body read. Every completed page still requires every response body. The guard closes immediately as before.

The final regression run passed 200 tests, including the 33 concurrent checks. All seven ordinary guest controls passed. Five additional processes each passed the 14 checks for ordered delivery, invalid declarations, missing reports and element replacement.

## Reproduce

From the repository root with the pinned packages cached, run the comparisons and ordinary guest controls. The final loop starts separate processes for the ordered pairs.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=2 references/evaluation/withheld-links.test.mjs references/evaluation/script-refusal.test.mjs references/evaluation/link-modes.test.mjs references/evaluation/native-responses.test.mjs references/evaluation/active-coverage.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='withheld external script|denied starting page|blocked guest response|guest response diagnostics|active operations outside scope' web/browser.test.mjs web/interactive.test.mjs
for run in 1 2 3 4 5; do A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='concurrent files overlap|concurrent declarations|concurrent ZIP checks' references/evaluation/active-coverage.test.mjs || exit 1; done
```
