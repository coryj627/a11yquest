# A three-page guest journey after queued startup

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #325](https://github.com/coryj627/a11yquest/issues/325) · [Startup queue](early-group.md) · [Author review](guided-discovery.md)

## Decision

**A disconnected browser completed all five actions and verified the same journey from a fresh ZIP.** The starting page needed all six predicted scripts to display the header link. The following two pages worked without JavaScript. This establishes a narrow case for native controls across three synthetic documents. It leaves applications that need scripts on later pages unverified.

The [three-page experiment](../../../references/evaluation/queue-journey.mjs) runs in disposable copies only. The original [two-document comparison](sync-group.md) keeps its limit. No production permissions changed. No public visits, provider requests or human sessions contributed to these results. [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) remain open.

## Scope and acceptance criteria

The [fixture](../../../references/evaluation/sync-group.trial.mjs) gives the local interpreter five instructions. The author supplies no selectors, anticipated headings for the two arrivals or focus assertions.

1. Follow a header link. Verify the click, address and visible main heading.
2. Use a named link in a specific side navigation section. Verify its separate destination and visible heading.
3. Pick a radio option under the requested heading. Verify the region's explicit label, the control and the change to selected.
4. Activate the dialog launcher. Require a native modal with focus inside on a visible control.
5. Activate the requested button within that dialog. Require closure and focus back on the original launcher.

Keep one guest visit and a separate review before saving. The harness checks the observations and simulates the save decision. It checks the handoff against the observed dialog and uses a newly installed ZIP in a [fresh disconnected browser](isolated-browser.md) for every replay.

## Boundaries

The guest uses the [same 250 ms queue](early-group.md#scope-and-acceptance-criteria) only on the first document. One worker must exit and all six native holds and mappings must match before dynamic lookup. Each file still needs a verified response, registration and browser receipt. The local simulation provides DNS and HTTPS, with immediate replies and no changes to the native browser notifications.

The existing navigation guard checks each request against the pending action before lookup. Only a journey configured for native dialog handling after two links can use the extra document. The experiment also rejects a return to the starting address, a repeat of the last document or a fourth page. The first group must be complete before the next document can be delivered. The browser policy blocks scripts and connections on the middle page. The existing dialog guard applies the same restrictions to the final page and verifies the button commands, absence of forms, focus and dismissal. No later page can obtain another group of scripts.

The ZIP pins all three document responses, the startup inventory, paired call positions and dynamic file identities. Replays use fresh evidence to verify the interaction even when every fingerprint matches. They compare the exact confirmed paths with the reviewed plan. An interruption must identify the expected stopping point and list every remaining path in order.

## Results

The first five-line probe used the original one-link guard. The simulated host read the third response, but the guard refused it before delivery. The guest recorded 46 receipts and one confirmed destination. The first three-document probe reached both destinations and stopped at the choice. A visible heading alone did not label the control's section. The fixture then linked the section to that heading with `aria-labelledby` and kept the earlier case as a negative control. The five instructions stayed unchanged.

| Final comparison | Exploration | Fresh ZIP with requests reversed |
| --- | ---: | ---: |
| Startup decision | 45.837 ms | 45.110 ms |
| Browser time including startup | 1,362 ms | 1,112 ms |
| Responses confirmed | 47 | 47 |
| Actions verified | 5 | 5 |

Both successful pairs recorded three documents, three stylesheets, 35 startup scripts and six dynamic scripts per guest. The second pair completed after the altered-response controls. All four successful guests used one worker each. Timing includes other local test activity and provides no estimate of public site latency.

| Independent control | Confirmed actions before the stop |
| --- | --- |
| Original document limit or wrong side navigation section | 1 |
| Section without the heading relationship | 2 |
| Form inside the dialog | 3 |
| New script on the second or third document | 0 or 1. Neither script was read or delivered. |
| Changed initial document, dependency or side link response | 0. The affected response was withheld. |
| Changed dialog command in the final document | 1. The affected document was withheld. |
| Same bytes, side link, choice or launcher hidden by viewport | 1, 2 or 3 respectively |
| Same bytes, no visible focus target inside the modal | 3 |
| Same bytes, another focusable button but no requested dismissal | 4 |

The first hidden-dismissal assertion expected four confirmations and observed three. The hidden button was the only focus target, so opening could not be verified. The final cases test both focus arrangements independently. No substitute button was activated.

## Verification

Use the [offline prerequisites](isolated-browser.md#reproduce). Run the [journey cases](../../../references/evaluation/sync-group.trial.mjs) with the original guard, changed pages, changed control visibility and fresh installations. The eight tests used 19 fresh guests. Two explorations and two replays completed. Six explorations and nine replays stopped at the intended boundaries.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1
node --test --test-name-pattern='queued journey' references/evaluation/sync-group.trial.mjs
```

All 74 checks passed across the eight journey tests, 19 early queue cases, 14 guest worker checks, 18 other group tests and 15 single-file delivery and clock checks. The eight journey tests passed again with exact path assertions. Replaying an unchanged ZIP verified all five paths, while each interrupted replay retained exactly its confirmed steps, stopping point and unreached steps.

A [later VoiceOver follow-up](../unfamiliar-site-sessions.md#offline-voiceover-save-with-the-original-wording) covered local review and saving. Its result is separate from these automated trials.
