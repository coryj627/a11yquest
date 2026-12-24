# A host-controlled resource broker

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #225](https://github.com/coryj627/a11yquest/issues/225) · [Isolated browser comparison](isolated-browser.md) · [Guest permissions](guest-permissions.md)

## Decision

**Feasible for a cooperating publisher in the lab. Keep the public guest unchanged.** The host learned two previously unknown script addresses after one journey approval. It could do this because an operator had already chosen a trusted release key and a narrow policy for that site. The signing key never came from the page. With only the page as evidence, the host stopped after the document. It opened no browser and sent no script request.

This experiment uses synthetic releases, simulated DNS and HTTPS, and real network-disconnected Chromium. It adds no trusted publishers, application settings, signing format, network permissions or fallback to the product. Authors supplied no script names, signatures, selectors or additional confirmations. No live sites, author sessions or model calls were involved. Keep [#118](https://github.com/coryj627/a11yquest/issues/118), [#56](https://github.com/coryj627/a11yquest/issues/56) and the [first public interruption](../unfamiliar-site-sessions.md#original-journey-retest) as they stand.

## What one approval covered

The [host experiment](../../../references/evaluation/resource-broker.mjs) deliberately separates four decisions.

1. **Operator trust.** The test creates an ephemeral release authority. The operator side gets its public key independently. The policy fixes the synthetic HTTPS start, the browser mode and a convention for exactly two same-origin JavaScript assets. The private key only signs fixtures. The page, model and author cannot extend this policy.
2. **One guest visit.** The harness fixes the two scoped links, selection, dialog, withheld final action, submission restriction, viewport and content security policy. The grant expires unused after five minutes. Starting a visit spends it before the first lookup, including if cancelled or interrupted. There is no grant per dependency. Saving, sharing and a separate replay gain no permission from this visit.
3. **Host acquisition.** Only the document address is known at approval. The response carries a short, signed list with a version, start URL, expiry and full SHA-256 digests for the document, loader and child. The host uses [Node's built-in signature verification](https://nodejs.org/api/crypto.html#cryptoverifyalgorithm-data-key-signature-callback) with Ed25519. It requires the exact schema, an unexpired signature with at most five minutes remaining, the correct document bytes and two distinct paths. The host constructs each path from the first 16 hexadecimal digits of its digest under `/assets/` with a `.js` suffix. The short name locates a file. The full digest verifies the bytes. No inventory entry can supply an arbitrary host, path or query.
4. **Browser delivery.** The host finishes all reads and checks before launch. Only the three verified files enter the [isolated browser harness](../../../references/evaluation/isolated-browser.trial.mjs). It strips the signing fields, applies the control document's security policy and checks each offline request against the fixed order, address, type and bytes. The guest has no path back to the downloader. A new page request cannot cause a lookup or a host read.

The [existing address, DNS and connection code](../../../skills/a11yquest-playwright/scripts/public-guest.mjs) checks each target, pins the address set, checks the TLS peer and sends a credential-free GET. The mock transport exposes those decisions for testing. No packets went to a site. The host accepts only the fixture's exact response fields, one value each, status 200, matching media types, [inline script headers](../../../skills/a11yquest-playwright/scripts/inline-disposition.mjs), complete UTF-8 bodies and at most 2 MiB per file. It refuses redirects. The maximum is three reads and 6 MiB within a 30-second attempt. The lab accepts fewer response shapes than a real web server would normally send.

### Replay

The host retains two digests for the experiment. One binds the task and browser policy to the operator key and address. The other binds the verified release to the document and both scripts. The trusted harness keeps this record outside the page. A fresh controller consumes its own approval, verifies a newly acquired document, authenticates its release and checks the saved identity **before either script read**. It fetches and verifies both files again, then repeats the visible checks in an empty container. A release signature grants no action permission.

The first renewal check included the signature expiry in release identity. It incorrectly refused identical files with a new expiry. The corrected version verifies freshness on every acquisition and compares the stable release fields separately. Expired evidence still stops. A different trusted build requires a new visit, even if it renders the same controls.

The binding belongs to a test harness. The broker has no integration with saved journey approvals or the portable ZIP. No interrupted journey becomes a successful one. No prefix becomes a substitute for the requested final action.

## Results

The task and the [earlier isolation controls](isolated-browser.md#experiment) stayed fixed. The first broker run verified both builds and stopped on changed release evidence. Each final series also tested renewal and cancellation.

| Broker case in each series | Simulated host GETs | Browser evidence |
|---|---:|---|
| Page names a loader without independent authority | 1 | No launch or dependency lookup |
| Build A, one guest approval | 3 | Four actions verified, scripted dismissal withheld |
| Fresh A replay with renewed signature | 3 | Same four checks in a new browser |
| Replay A when the host receives valid B | 1 | Refused before reading either script or starting the browser |
| Freshly approved B, two different script paths | 3 | Four verified actions, scripted dismissal withheld |
| Signed loader requests a different file at runtime | 3 | Browser received only the document and loader, then stopped before action one. No fourth host request |
| Fresh B replay after the interruption | 3 | Four actions verified, empty starting guest state |

All four-action runs verified the scoped header link and arrival, the scoped side link and arrival, the selected option under its heading and the expected named modal with focus inside. The scripted final button could change state. The host withheld it. The ordinary product control independently completed all five native actions from its ZIP and refused a new script in the changed layout. These are browser checks. Keyboard and screen reader success remain unmeasured.

The [host tests](../../../references/evaluation/resource-broker.test.mjs) also checked concurrent permission reuse, expiry, altered scope or authority, 14 rejected inventory and document cases, 12 transport or response failures and cancellation during acquisition and rendering. No failed acquisition reached the renderer. The cancellation checks used a pending response and an instrumented render callback.

Three consecutive series passed all ten checks each. Each series used 24 fresh containers, including the 18 prior controls, one current-guard comparison and five broker launches. The twelve four-action broker measurements took 618–702 ms each including synthetic acquisition, browser startup and shutdown. The whole series took 14.94, 14.57 and 15.37 seconds on Apple silicon with Node 24.19.0, Playwright 1.66.0 and Chromium 160.0.8195.19. The browser image was cached and the normal regression suite ran concurrently. Live network latency is unknown.

## Limits and next question

- **Trust has a cost.** A trusted publisher can influence which assets are requested. The operator must already have authority for that origin and read pattern. The experiment assumes an independently established key, an accurate clock, a trusted local controller and cooperating builds. It does not establish key distribution, revocation, rollback protection or a portable trust record. A digest provided by the same page cannot confer permission to make a request.
- **Preloading can overfetch.** In the runtime mismatch case the host fetched a signed child the browser never used. This bounded waste is observable by the server. The execution model prevents a running page from scheduling additional host GETs. It cannot establish that any remote GET is free of side effects.
- **Public applicability remains open.** The next useful question is whether a host can identify a complete, bounded list from existing, independently authorized deployment artifacts *before* running a page, without requiring a custom publisher integration. Compare that list with the actual files used in an isolated build. Report coverage, unused reads and missing evidence. A file named only at runtime must stay withheld. This is a research question, with no change to current permissions.

## Reproduce

Use the [isolated browser setup](isolated-browser.md#reproduce) for the pinned image, local Docker context, versioned profile and cached dependencies. Run the first command for the host checks alone. The second repeats the whole comparison, including the independent ZIP control.

```sh
node --test references/evaluation/resource-broker.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test references/evaluation/isolated-browser.trial.mjs references/evaluation/resource-broker.test.mjs
```

Verify the read counts and stopping points in the table, no credential or signature fields delivered to Chromium, no shared state after interruption, rejection of a spent permission and no fallback to a less isolated browser.
