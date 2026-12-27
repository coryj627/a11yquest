# Native request bindings during shutdown

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #301](https://github.com/coryj627/a11yquest/issues/301) · [Previous public observation](lean-observation.md) · [Native identity](native-responses.md) · [Response timing](receipt-timing.md)

## Decision

**Late bindings occurred in isolation. Normal shutdown captured every remaining binding in 10 of 10 ordinary visits.** Deferring teardown helped only when the test deliberately delayed reports by 4 ms. Keep the original cutoff, one-file live limit and execution rules. There is no measured reason to extend the live guest’s wait.

The five unconfirmed bindings in #299 remain unclassified. The original snapshot has no later events. A [subsequent read-only visit](hold-observation.md) measured its own bindings during ordinary shutdown with every dynamic script withheld. A verified binding identifies a request. It says nothing about the file’s contents or whether an interaction would succeed.

## What the experiment measured

Playwright supplies an empty 403 response with a unique marker for each intercepted route. Chromium reports the marker with its own request and frame identifiers. The [native observer](../../../references/evaluation/native-responses.mjs) checks this evidence before the host can read a dynamic file. The earlier response timing study concerned receipts after delivery.

For this comparison the [guest](../../../references/evaluation/pending-pair.mjs) withheld every dynamic script and independently denied any dynamic host lookup. At the first interruption the native observer copied the outstanding marker metadata and the set of held IDs, cancelled every pending resolver, then invoked the [timing diagnostic](../../../references/evaluation/hold-timing.mjs). The original pending snapshot and the diagnostic had to agree on each request’s starting state.

### Acceptance criteria

- Use fresh disconnected Chromium containers with simulated DNS and HTTPS. Require one initial document, four declared scripts, five confirmed startup responses, six distinct pending routes and zero dynamic reads, deliveries, confirmed actions or approvals.
- Retain the first interruption. A normal shutdown closes immediately. The bounded comparison defers only context and browser closure until the diagnostic finishes. The guest stays aborted. Neither variant can start an action, approve a plan or produce a ZIP.
- Use one monotonic window of at most 10 ms from the stop, following the earlier isolated timing comparison. Shorten it to the earliest outstanding route deadline if necessary. Never renew the original 250 ms per-route limit. Check the clock on arrival and again before reporting. A timer can only end the observation.
- Require the exact outstanding set, up to six distinct scripts, in the same document, frame and loader. Reuse the original marker, status, route, request ID and frame checks. Reject stale, changed or repeated identities. Stop collecting on additional traffic, failed loading, cancellation or closure. Release temporary listeners and the timer.
- Count a complete diagnostic only when every missing binding verifies within the window. Keep initial holds separate from later timings in native request order. Return only flags, fixed outcomes and elapsed times. After shutdown check all six call positions independently. No timing result can authorize a request or change the first stop.

## Results

The [final series](../../../references/evaluation/hold-timing.trial.mjs) used 52 fresh browsers. The first variant alternated in each pair. All visits remained interrupted with the original five startup reads. All six positions matched independently after shutdown. Browser work totaled 24,689 ms, with 31.5 seconds elapsed for the suite. There were no public visits or model calls.

| Timing of genuine marker reports | Holds at cutoff per visit | Full set during normal shutdown | Full set with bounded teardown |
| --- | ---: | ---: | ---: |
| Ordinary | 2 of 6 | 10/10 | 10/10 |
| Release queued reports on the next event loop turn | 1 of 6 | 4/4 | 4/4 |
| Schedule release after 4 ms | 1 of 6 | 0/4 | 4/4 |
| Omit one report | 1 of 6 | 0/4 | 0/4 |
| Substitute a wrong network ID in one report | 1 of 6 | 0/4 | 0/4 |

All ordinary visits stopped on the additional request under the one-file rule. Requests 1 and 2 had verified bindings at the cutoff. The other four verified 0.519–1.405 ms after the stop in normal shutdown and 0.448–0.971 ms afterward with bounded teardown. These are host verification times. They cannot locate the delay inside Chromium or its transport.

The controlled cases delayed the observer’s copy of reports for requests 2–6, preserving their genuine marker data except in the negative controls. This reproduced the one-hold pending-script stop. With the 4 ms delay normal teardown closed before any remaining report verified. Bounded teardown verified all five in 3.835–5.213 ms. Omitting one left five total verified bindings before closure or expiry. An incorrect ID ended each comparison in conflict.

An eight-visit pilot reproduced the ordinary gap. Two earlier 52-visit series produced the same completion totals as the table. A separate same-turn test then showed that an observer callback could change the cutoff count if invoked before cancellation. Moving cancellation ahead of the callback fixed that case. Review also reproduced a marker arriving after its 250 ms deadline but before the timeout callback ran. The observer now checks expiry before recording any hold and again after the waiting task resumes. Neither case released a script. The table reports a fresh series after both fixes, with explicit checks on the first stop and the allowed output fields. No earlier visit was retried or reclassified.

## Verification

The [native tests](../../../references/evaluation/native-responses.test.mjs) cover reentrant reports, reversed order, the two deadline boundaries, duplicate markers, replaced documents, conflicting IDs, missing evidence, extra traffic and cancellation. The focused regression set passed 108 checks. Run the browser series separately with the [disconnected launcher prerequisites](isolated-browser.md#reproduce), Node 24 and the existing offline Playwright installation.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/{native-responses,pending-pair,pending-six,lean-inventory,bounded-inventory}.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test references/evaluation/hold-timing.trial.mjs
```
