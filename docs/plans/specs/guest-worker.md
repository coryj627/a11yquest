# One bounded startup parser worker per isolated guest

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #319](https://github.com/coryj627/a11yquest/issues/319) · [Earlier deadline stop](sync-group-live.md) · [Six-file verification](sync-group.md)

## Decision

In the first five paired comparisons, **one worker per guest completed startup five times**. All five per-file controls reached the existing 250 ms deadline. Keep reuse available for isolated evaluations. No public visit, production change or model call was part of this comparison. The public header action and the human checks in [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) remain open.

## Scope and acceptance criteria

1. Use fresh [disconnected Chromium guests](isolated-browser.md), simulated DNS and HTTPS, generated scripts and the existing header journey. Compare the same bytes and the same outstanding work. Keep the first attempt, including every expiry.
2. Start one host parser worker when the guest needs it. Run one file at a time. Require its own complete registration inventory, literal positions and source identity. Cancel on failure or guest shutdown. No restart, partial approval, cross-guest cache or shared worker.
3. At the first dynamic request keep the original snapshot and [250 ms deadline](startup-sync.md). Only admitted startup files may finish. Reject new traffic during the wait. Require worker exit, all browser receipts, unchanged predictions and the original browser hold before any dynamic lookup.
4. Independently verify up to six files, the header click, destination and visible heading. Repeat the checks from each new offline ZIP installation with a fresh guest, exact file membership, positions and fingerprints. Refuse changes to the evidence.

## Implementation

The [bounded parser](../../../references/evaluation/bounded-inventory.mjs) uses Node’s worker threads and the [existing selective Babel parser](lean-inventory.md). Node handles message transport and termination. The guest must associate each response with a particular admitted buffer and its position in the queue. The host records the ordinal and SHA-256 at admission. The worker receives a copy, hashes it and parses the whole file independently. The host checks the returned ordinal and digest against the single outstanding job and rechecks the original bytes before retaining the entry for that buffer. The host also checks the inventory limits, key uniqueness, owner references, record shapes and position bounds. Duplicate, out-of-order or malformed replies fail the series. The trusted parser remains responsible for interpreting the source.

Only the [isolated group experiment](../../../references/evaluation/sync-group.mjs) opts in. The worker keeps the parser loaded between jobs. Its environment and argument list are empty. The existing selective parser checks all registered module owners before filtering unrelated bodies for binding analysis. No startup file gains permission to supply caller or loader evidence by passing the larger-file parser.

| Limit | Applied to |
| --- | --- |
| 8 inputs, 256 KiB each, 1.25 MiB combined | Large startup files in either comparison |
| 64 MiB old generation, 8 MiB young generation, 4 MiB stack | Each V8 worker, including across jobs |
| 1 second per input, 3 seconds for the series | Serial parsing, with one series deadline from first admission |
| 4,096 keys, 32 requests, 64 KiB serialized inventory | Each file separately |
| 64 KiB | Existing loader, caller, table and child evidence checks |
| 250 ms | Startup verification from the first dynamic request, including worker shutdown |

The [original synchronization guard](../../../references/evaluation/startup-sync.mjs) still checks each source, its browser identity, received bytes and the full prediction. A parser reply cannot supply a browser receipt. When startup passes, each requested file still needs its own call, native hold, mapping, registration, response and receipt. The reviewed ZIP includes the same parser and guard. Only the simulated server, timing controls and isolated launcher are supplied externally.

## Results

**Pilot.** The first disconnected exploration verified startup in 79.543 ms. The first independently installed ZIP verified it in 79.953 ms with reversed request order. Both confirmed all 46 browser responses and the header action.

**First paired series.** The [fixture](../../../references/evaluation/sync-group.trial.mjs) generated 35 startup scripts, three stylesheets and seven large inputs totaling 1,124,818 bytes. The simulated server released the last blocking script alongside three asynchronous files containing 2,200, 2,900 and 4,000 registrations. It waited for 31 prior script receipts. At the first dynamic request every guest had 32 receipts, 35 admissions, 16 calls, 12 candidates and seven possible addresses. The strategies alternated which went first.

| Pair | Per-file expiry observed (ms) | One worker per guest verified (ms) |
| --- | ---: | ---: |
| 1 | 251.190 | 88.614 |
| 2 | 251.401 | 74.322 |
| 3 | 251.826 | 76.317 |
| 4 | 252.496 | 72.793 |
| 5 | 251.383 | 74.882 |

The median successful startup decision took **74.882 ms**. These times start at the first dynamic request. They exclude work before it. A late timer callback can only refuse. The five controls each started and exited seven workers and stopped at 34 startup receipts, with zero dynamic lookups or reads. Four recorded six completed parses. The fifth finished parsing the seventh file but still lacked the final receipt. Expiry times cannot tell us how long a successful control would have taken.

All five reuse guests showed one actual worker start and exit before lookup. All verified 35 startup receipts, 34 registration scripts and one separate loader. Each matched one original call, resolved the five other pairs by position and verified all six responses. The guests confirmed the click, destination and heading. This is a small synthetic workload on one host. Neither the timing nor the request schedule predicts the live result.

**Independent replay.** A separate successful exploration took 81.031 ms to verify startup. It produced one reviewed archive. Each of 21 extractions used an offline install, new worker and fresh browser. Three unchanged replays completed in reversed request order, including after refusals. Their startup decisions took 74.956, 76.070 and 78.162 ms. All 18 negative replays left zero confirmed actions.

| Negative replay cases | Count | Observed stop |
| --- | ---: | --- |
| One byte added to each dynamic file in turn, media case or disposition case changed | 8 | Changed file withheld before its handoff |
| Changed startup file or 300 ms delay returning from worker termination | 2 | No dynamic read |
| Missing file, seventh file, late request, changed literal position or computed argument | 5 | Wrong membership, timing or source evidence prevented completion |
| Missing native receipt | 1 | Five receipts could not authorize the click |
| Redirected click or hidden heading | 2 | Unexpected navigation blocked or arrival unconfirmed |

Three further explorations refused additional traffic during startup, delayed termination acknowledgement and a new mapping in the final input. None made a dynamic lookup or offered approval. In the delay controls the worker had exited, but the host still had to await termination within the original window. The first full series used 35 fresh guests and 34,393 ms of browser work over 62.4 seconds elapsed.

A changed response can arrive after other verified files have already reached Chromium. As many as five earlier handoffs occurred in these controls. Refusal cannot undo those handoffs. This experiment checks the evidence for each response and a browser click. It does not establish code safety, keyboard access or screen reader behavior.

## Verification

The [worker checks](../../../references/evaluation/guest-worker.test.mjs) compare complete entries against the per-file worker, including repeated calls, identical buffers with separate identities and late source offsets. They cover invalid and stale replies, mutated inputs, parse failure, worker exit, cancellation, deadlines and limits. One guest checked every key from five consecutive 256 KiB inputs of 4,096 registrations each. A separate series exceeded the combined byte limit by one and stopped.

**Review correction.** After the initial series and a second successful group run, a review identified that the host trusted the parser to enforce the contents of three arrays. A deliberately substituted test worker supplied the right job and digest with an invalid key, excess keys, duplicate keys, a position outside the file or an invalid mapping. All five initially escaped the host checks. The regular parser already enforced its own bounds. With independent host validation inside the deadlines, all five substitutions now fail. A follow-up check reproduced an out-of-range call that still fit within the UTF-8 byte count when the source included an accented character. The host now checks positions against the decoded string in UTF-16 code units, matching Babel. Separate tests exercise a bad path and an unknown owner. The comparison also uses a shared refusal check and selects worker lifetime separately from the visit strategy.

**Repeat measurements.** Each row below is another complete 35-guest series. All five per-file controls expired in each series. All five reuse guests passed in each. The three unchanged replays succeeded and all 18 altered replays stopped in every series. The timing ranges overlap other browser work. Differences across series do not isolate the cost of any individual change.

| Series | Reuse range (ms) | Median (ms) | Unchanged ZIP startup decisions (ms) |
| --- | ---: | ---: | --- |
| Combined group suite before review | 70.912–81.752 | 78.640 | 78.114, 118.107, 109.403 |
| Host validation before the Unicode correction | 91.673–104.125 | 98.076 | 100.823, 77.224, 93.844 |
| Final worker | 72.452–77.156 | 74.410 | 78.215, 113.491, 81.452 |

All 225 checks passed across the 14 guest comparisons and controls, 27 dedicated parser checks and 184 regressions. The regressions covered the earlier group and single-file deliveries, startup synchronization, native receipts, inventory and load observations.

Use Node 24, the installed Playwright packages and the [local container prerequisites](isolated-browser.md#reproduce). Run the browser suites sequentially. Omitting the name filter includes the [earlier group tests](sync-group.md#verification).

```sh
node --test references/evaluation/{guest-worker,bounded-inventory,lean-inventory}.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='guest worker' references/evaluation/sync-group.trial.mjs
```

## Follow-up

The [separately authorized public trial](guest-worker-live.md) subsequently observed all 35 startup receipts at the first dynamic request. A second request interrupted verification before the first observed dynamic hold. No public replay followed.
