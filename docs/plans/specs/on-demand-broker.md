# On-demand reads for a disconnected application browser

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #378](https://github.com/coryj627/a11yquest/issues/378) · [Build comparison](application-comparison.md) · [Earlier broker](resource-broker.md) · [Trial](../../../references/evaluation/on-demand.trial.mjs)

## Decision

**A host can supply this application as Chromium requests each resource.** The Home to Blog journey on the local ilovethunderstorms.com production build needed no preparatory browser visit or saved HTTP responses. JavaScript, styles, images, fonts and client-side navigation worked with the browser disconnected. The host refused the external script throughout. Its effect remains unknown.

Keep this an opt-in experiment. The operator supplied a trusted deployment, a read-only route and knowledge of this build’s requests. The experiment leaves public guest permissions, the authoring app and restricted article mode unchanged. It provides no evidence about arbitrary public GET endpoints, remote transport, human authoring or screen reader output.

## What happened

The first keyboard exploration reached Blog. The first paired explorations and extracted ZIP runs succeeded for both input methods. Three complete verification series then produced the following results.

| Input | Explorations | Fresh ZIP replays | Focus after arrival |
| --- | ---: | ---: | --- |
| Tab then Enter | 3/3 | 3/3 | Blog link with the keyboard focus indicator |
| Click | 3/3 | 3/3 | Blog link without the keyboard focus indicator |

Each visit began with zero broker reads. The host had 46 permitted request identities and fetched 31 once each. A separate count of Node HTTP client starts agreed with the broker on every visit. All 372 reads across the 12 successful visits were GETs to the assigned loopback instance. Each visit verified 916,543 body bytes with a peak of ten simultaneous reads. The browser completed one document, ten scripts, one stylesheet, two fonts, three images and fourteen router data requests. The external refusal had its own matching browser failure.

Tab reached Skip to main content, ILoveThunderStorms, Home and Blog. The link kept its 3-pixel outline after Enter. Both methods produced a single trusted activation, the expected same-document transition to `/blog`, the current-page link and one visible level-one heading “All blog posts”. Focus stayed on the link. The document client width was 1,265 CSS pixels. The link began at x = 545 and measured 67 × 44, consistent with the earlier isolated measurements. The [layout differences from ordinary Chromium](application-comparison.md#results) remain.

## How authority and verification work

1. **Prepare locally.** The [host](../../../references/evaluation/on-demand-broker.mjs) reads the deployment inventory and hashes static files before launch. It also fixes the image variants, router paths, source pages and segments. The deployment’s installed Next.js helper computes the exact router query values. The host binds the policy, build identity, blocked script and input method to one approval. The approval expires after five minutes if unused. A failed or cancelled attempt spends it.
2. **Separate the processes.** Each visit uses a [new server](../../../references/evaluation/comparison-host.mjs) on a private loopback port and a [fresh isolated browser](isolated-browser.md). The browser has no network or mount to the deployment. The trusted Playwright controller checks origin, frame, method, body, request type, credentials, path, query and router headers. Only a digest of the permitted request identity goes to the broker for lookup. The broker constructs the GET entirely from its own table. The page cannot supply an upstream address, headers or credentials.
3. **Bound each read.** The document must verify first. The broker reserves each key once before starting I/O. It accepts 27 reads on Home and four after the armed Blog history change. The 30-second broker deadline and shared 12 MiB budget cover pending requests. Each response has a 2 MiB limit. Unknown, repeated, out-of-phase or failed requests cancel the visit. The transport checks the peer, status, headers, media type and complete body before delivery. It never follows a redirect. The only permitted attachment names are the exact optimized images. The only accepted repeated field is the build’s pair of identical prerender flags.
4. **Verify delivery and interaction.** Compare the starting HTML, JavaScript, CSS and font bytes to local deployment hashes. For router data and optimized images the first response relies on the trusted server. Record a fingerprint of each request identity, the selected normalized headers passed to Chromium and the body digest. The [browser checks](../../../references/evaluation/comparison-browser.mjs) require completed requests, the explicit external refusal, the scoped link, actual input and independently observed arrival. Missing evidence stops the visit. Record focus, geometry, rendering and navigation separately from the response checks.
5. **Repeat independently.** Verify the archive digest and inventory, extract and install offline. The ZIP carries the plan, scope and fingerprints. It has no response bodies, deployment, server address, browser state or approval. A [fresh runner](../../../references/evaluation/on-demand-replay.mjs) requires the reviewed digest and a separate host grant. A new broker and server reacquire the resources. Both the broker and the [receiving controller](../../../references/evaluation/on-demand-guest.mjs) verify every receipt before Chromium gets the bytes. Require the same complete set in any order and reproduce the observation fingerprint in a new guest.

## Refusal checks and limits

A stale ZIP approval produced zero upstream requests. An altered router query stopped after the permitted document, before dispatch of the changed request. Replacing that document after host verification stopped the extracted runner after one read. The tests also refused a different input method, missing receipts, spent or cancelled grants, premature and duplicate requests, changed deployment bytes or selected response headers, misuse of the shared budget and invalid HTTP responses. [Transport controls](../../../references/evaluation/on-demand-broker.test.mjs) checked redirects, cookies, refresh, attachments, wrong media, duplicate headers and oversized responses.

The host still stages and inspects local files. The server code, framework dependencies and operator are trusted. The browser sandbox does not isolate an untrusted server bundle. Read-only behavior depends on the selected handlers as well as the method. Request counts come from the prior comparison and the policy includes specific paths and image variants. A different application needs independent evidence of safe reads and completion. The ZIP needs a compatible host and deployment during replay.

## Reproduce

These results describe the [fixed-count version](https://github.com/coryj627/a11yquest/tree/a9d002e7f515232d68653a98fea6e42039c5e2ea). Use that revision for the commands below. The [dynamic completion experiment](dynamic-broker-completion.md) updates this harness and requires new grants and ZIPs.

Use Node 24, Playwright 1.66.0, the [pinned image and profile](isolated-browser.md#reproduce), cached npm dependencies and the owner’s installed local production build. Set `site` to its absolute checkout path and `profile` to the approved seccomp profile. The checkout was at `67d1873`. The trial checks build artifacts and delivered resources separately from the checkout ID.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_COMPARISON_BUILD="$site/.next" \
  node --test references/evaluation/on-demand-broker.test.mjs references/evaluation/on-demand.trial.mjs
```

Require all 16 checks with zero skips. The three series took 6.95, 7.20 and 7.04 seconds including controls and offline installation. The earlier broker, application guest and build comparison suites passed all 32 checks. Independent author sessions remain open under [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118).
