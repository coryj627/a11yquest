# Sonnet 5.5 guest journey trial

[Milestone 6 plan](unfamiliar-site-authoring.md) · [Issue #55](https://github.com/coryj627/a11yquest/issues/55) · [Protocol](specs/guest-trials.md) · [Earlier results](guest-trials.md)

**The AI-assisted workflow completed all seven originals and one of seven edits.** The local workflow without AI on the same build completed four originals and all four eligible edits. Every saved version in both groups passed validation and three independent replays. The six unsuccessful AI-assisted edits stopped before a new visit.

**Keep #55 and Milestone 6 open.** The local workflow met the required link, search and modal cancellation criteria. The assisted workflow missed each required pair. The independent public case stopped at review, leaving public-site completion unverified.

## First attempts on 17 December 2026

The evaluator ran the [synthetic provider checks](specs/guest-trials.md#ai-assisted-authoring) before live release. All 45 checks passed. Both groups used [the merge of #75](https://github.com/coryj627/a11yquest/tree/e1c4369e798c93ffc0f51948afa510be7f7bae5d), the [frozen guest-v1 cards and rubric](specs/guest-cases-v1.md), separate instances of the same disposable site, empty catalogs and fresh guest contexts. The model interpreted the brief or edit. The app verified each browser action and replayed saved plans without the provider. The comparison used the app’s local review path throughout. No hints, corrections, follow-up answers, repeated transfers or repairs were supplied. A pair requires four successful runs of the original and four of its own edit.

| Case | AI-assisted original | AI-assisted edit | Local original | Local edit |
|---|---|---|---|---|
| L1-link | Tide pools, 4/4 | Failed validation | 4/4 | Dune grasses, 4/4 |
| L2-search | crabs and Shore crabs text title, 4/4 | Asked which item despite the named title | 4/4 | birds and Coastal birds text title, 4/4 |
| L3-accordion | Directions with content, 4/4 | Station hours with content, 4/4 | 4/4 | 4/4 |
| L3-cart | 2 pocket lenses, 4/4 | Requested 3, item name unresolved | Unsupported stop before visit | No saved original |
| L4a-modal | Gentle, then Cancel closed the dialog, 4/4 | Failed validation | 4/4 | Brisk, then Cancel, 4/4 |
| L4b-cancel | Both fields, then home, 4/4 | Failed validation | Stopped at first field | No saved original |
| L4b-next | Both fields, then review, 4/4 | Failed validation | Stopped at first field | No saved original |

The search followed the text link even though the image had the same destination. Both assisted forms entered Pine and West pier in separate fields. Locally, each form reached the right page and confirmed two actions, then combined the field names into one missing target. No value was entered. The remaining field and final action went untested. The cart simulation had separate permission and began empty. No one checked out, applied the dialog change or submitted a form.

The [first build](guest-trials.md#what-the-app-understood) completed three local pairs. The [scripted checks](guest-trials.md#scripted-outcome-checks) supplied known interpretations and completed seven pairs. Neither contributes runs or answers to this trial. Only the four cases with a saved original in both current groups support a direct edit comparison. Of those, the assisted workflow completed one edit and local review completed four. Each request was sampled once. These counts describe this build and these cards. The two groups overlapped in time on one host, so their timings cannot establish a speed advantage.

## Where the edits stopped

All seven initial interpretations preserved the requested actions, target, method, values, restrictions and endpoint. The evaluator checked both the candidate and the compiled route independently of the provider. One edit preserved the requested change through independent replay. The six other edits stopped for three different reasons.

- **Four validation failures.** The provider reported the requested model and usage. The host recorded `invalid` and offered no proposal. That category can cover the response shape, parsing or local interpretation checks. Raw responses were discarded. The specific cause and semantic fidelity of those four edits are unknown.
- **One clarification.** The search proposal identified the replacement query and asked which item to open. The request already named Coastal birds and specified the title. The run stopped at this question with no answer or new visit.
- **One unresolved item.** The cart proposal retained the requested count of three and used the shorthand “lenses”. The [edit check](../../web/interpret.mjs) requires an explicit target to match the full approved region name. It withheld the edit. The original remained intact.

Each original request included the synthetic task and available capabilities. Edits included the change, relevant approved controls and sample values, the stop and restrictions. For example, the search edit included the earlier query, button and text title. It had no observation of results for the new query. The cart edit included the selected quantity and named item. The app withheld the live page, addresses, private identifiers, raw field contents, reference routes and scoring rules. No control-matching probes were run.

**Separate diagnostic.** After scoring, the [local revision function](../../web/revision.mjs) checked each unchanged edit against its saved assisted original in memory. It could propose the link, search, accordion and modal edits. Three of those had stopped in the assisted workflow. It declined the cart and both form edits. This check made no requests, saved no revisions and earns no replay credit. It suggests testing an explicit local review option when an AI edit stalls.

## Provider use

All 14 separately approved requests specified medium effort. The provider reported `claude-sonnet-5-5` for every call. The operator reserved US$0.05 per call with a 30-second timeout and 1,024 output tokens. The [adapter’s configured rates](specs/provider-requests.md#limits-and-private-records) give an estimated **US$0.063364** for 16,197 input and 3,097 output tokens including the four validation failures. Actual billing was unmeasured.

| Request | Calls | Wait (ms) | Input tokens | Output tokens | Estimated cost |
| --- | --- | --- | --- | --- | --- |
| Original | 7 | 18235 | 7969 | 1604 | US$0.031978 |
| Edit | 7 | 16726 | 8228 | 1493 | US$0.031386 |

| Case | Original wait (ms) | Edit wait (ms) | Original input / output tokens | Edit input / output tokens |
|---|---:|---:|---:|---:|
| L1-link | 3037 | 1211 | 1111 / 74 | 1147 / 52 |
| L2-search | 1372 | 1589 | 1133 / 124 | 1185 / 73 |
| L3-accordion | 1409 | 1519 | 1124 / 116 | 1151 / 73 |
| L3-cart | 2310 | 999 | 1166 / 179 | 1191 / 48 |
| L4a-modal | 3276 | 5016 | 1144 / 202 | 1179 / 575 |
| L4b-cancel | 2044 | 4899 | 1147 / 213 | 1176 / 595 |
| L4b-next | 4787 | 1493 | 1144 / 696 | 1199 / 77 |

Total provider wait was 34,961 ms. No retry, fallback, repair or replay model call occurred. Operator review and scripted approvals were part of this technical exercise. Active author time and independent usability remain unmeasured under [#56](https://github.com/coryj627/a11yquest/issues/56).

## Independent runs

Times are milliseconds. Explore starts at use of the screened interpretation or submission of the local brief. It excludes the provider wait and time awaiting operator approval. The four execution columns use the Playwright report clock. The last run came from a separately authorized clean ZIP extraction with an offline install. The host ran Node 24.19.0, Playwright Test 1.66.0 and Chromium 160.0.8195.19.

### Assisted authoring

| Case | Version | Explore | Save | Validation | Replay 1 | Replay 2 | ZIP | Steps each run |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L1-link | Original | 253 | 4 | 131 | 122 | 131 | 132 | 1/1 |
| L2-search | Original | 200 | 3 | 214 | 231 | 212 | 254 | 3/3 |
| L3-accordion | Original | 225 | 2 | 197 | 260 | 249 | 229 | 3/3 |
| L3-accordion | Edit | 305 | 8 | 306 | 268 | 188 | 213 | 3/3 |
| L3-cart | Original | 279 | 3 | 273 | 239 | 272 | 269 | 4/4 |
| L4a-modal | Original | 280 | 3 | 297 | 285 | 282 | 283 | 5/5 |
| L4b-cancel | Original | 331 | 3 | 303 | 298 | 290 | 281 | 5/5 |
| L4b-next | Original | 270 | 3 | 266 | 296 | 290 | 325 | 5/5 |

Starting the site and browser took 170 ms. The eight explorations took 2,143 ms, including 2,104 ms of browser work. The site recorded 18 exploration requests and 72 execution requests. All 28 original runs and four revision runs completed, confirming 116 actions plus 32 starting navigations. Reported execution totalled 7,886 ms. The 24 workspace calls took 21,940 ms of wall time and the eight ZIP checks took 11,169 ms including setup and permission checks.

### Local authoring

| Case | Version | Explore | Save | Validation | Replay 1 | Replay 2 | ZIP | Steps each run |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L1-link | Original | 181 | 4 | 129 | 131 | 128 | 135 | 1/1 |
| L1-link | Edit | 147 | 4 | 131 | 101 | 106 | 100 | 1/1 |
| L2-search | Original | 207 | 3 | 164 | 222 | 178 | 256 | 3/3 |
| L2-search | Edit | 248 | 5 | 177 | 173 | 211 | 167 | 3/3 |
| L3-accordion | Original | 245 | 4 | 255 | 237 | 225 | 230 | 3/3 |
| L3-accordion | Edit | 269 | 6 | 226 | 255 | 189 | 255 | 3/3 |
| L4a-modal | Original | 290 | 3 | 285 | 296 | 263 | 258 | 5/5 |
| L4a-modal | Edit | 306 | 5 | 315 | 285 | 335 | 282 | 5/5 |

Starting the site and browser took 88 ms. Exploration took 2,241 ms including 2,202 ms of browser work. These totals include the two interrupted form visits at 165 and 183 ms. The cart preview took less than 1 ms. The site recorded 22 exploration requests, including four for the interrupted visits, and 72 execution requests. All 16 original runs and 16 revision runs completed, confirming 96 actions plus 32 starting navigations. Reported execution totalled 6,700 ms. The 24 workspace calls took 20,278 ms and eight ZIP checks took 10,493 ms.

For both groups, the [audit](specs/guest-trials.md#reconciling-the-live-series) matched every admitted version to its receipts, grants, script, ZIP, ordered actions, values and reader handoff. There were no blocked network requests or observed drift in the local executions. No screen reader script was available and no speech or reader position was measured.

## Public case and prepared controls

The reservation digest matched. The independent case and prepared controls had fresh, separate permissions. No public task or page was shared with a model. The prepared controls each had one guest run and are outside the seven cases.

| Case | Result on this build |
|---|---|
| H1, original | Local review stopped on an unsupported restriction in 3 ms. Zero commands and zero site visits. No original was saved. |
| H1, edit | No eligible parent. Neither version reached validation or replay. |
| Story pitch | 3/3 actions through Cancel in 925 ms, four commands including navigation, one network request blocked. |
| Books to Scrape | 2/2 actions through the text title in 856 ms, three commands including navigation, zero requests blocked. |

The H1 instruction prohibited further interaction at the destination. The app could not represent that restriction and declined the request. No wording was removed, no substitute site was used and site availability remains unknown. The prepared controls provide regression evidence only.

## Follow-up

1. [#76](https://github.com/coryj627/a11yquest/issues/76) should identify which validation stage rejected an edit without retaining private response text.
2. [#77](https://github.com/coryj627/a11yquest/issues/77) should improve edit handling using the approved version and test how to offer an already understood local change for explicit review.
3. [#78](https://github.com/coryj627/a11yquest/issues/78) should preserve destination restrictions using unrelated development examples. Keep H1 private and outside tuning.

Repeat the affected evaluation under [#55](https://github.com/coryj627/a11yquest/issues/55) on a new build with fresh permissions. Preserve these results and report later series separately.
