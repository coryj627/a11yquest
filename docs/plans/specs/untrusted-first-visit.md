# Can we record an untrusted first visit and replay it exactly?

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #388](https://github.com/coryj627/a11yquest/issues/388) · [Public host comparison](public-host-verification.md) · [Trial](../../../references/evaluation/first-visit.trial.mjs)

## Decision

**Yes for the controlled Home to Blog journey.** The disconnected browser ran JavaScript and applied styles without a prior capture or deployment fingerprints. The host learned the allowed dependencies from public responses under a fixed read policy. It recorded the delivered resources during that visit. A fresh extracted ZIP then reacquired them and reproduced the interaction.

**The guarantee is repeatability.** Changing a script at the same URL stopped replay before the host released it. A separate first visit executed the changed code in isolation and recorded a different baseline. Neither baseline establishes which release the site owner intended. Keep this experiment separate from deployment-backed verification and the authoring app.

## What has to agree

| Boundary | Required evidence | Stop condition |
| --- | --- | --- |
| Before a read | Both the independent host policy and the guest controller admit its exact identity. The host has verified each required predecessor. | Unknown, premature, duplicate or out-of-scope request |
| Before Blog activation | Home's complete required set, all completed response fingerprints, the original visible link set and the expected external refusal | Missing, pending or substituted evidence |
| At the destination | The same checks for cumulative resources, trusted activation, history transition, exact URL, current link and unique destination heading | Wrong action or destination, unverified resources or additional work |
| Before delivering each replay response | Original request identity, retained response headers and body fingerprint, checked separately by host and runner | Any change, including an additional resource |
| Before accepting replay | Both stage commitments, link sets, all receipts and the observation fingerprint covering measured rendering, focus and activation | Incomplete, extra or changed observations |

## How this differs from the trusted comparison

- **First contact.** A separate one-use grant chooses keyboard or click and the viewport. The [exploration host](../../../references/evaluation/untrusted-visit.mjs) reads the root once. A separate offline, script-disabled context parses its declarations. The guest receives that same document. The public external hint identifies a request that must be refused. It cannot add a network permission.
- **Network boundary.** Keep the [public host policy](public-host-verification.md#scope-and-method) for static files, fixed image variants and corroborated router reads. The [host transport](../../../references/evaluation/on-demand-broker.mjs) constructs GETs to a single operator-owned loopback server. No browser-supplied URL or credential becomes an upstream request. The 64 resource, 2 MiB response, 12 MiB total and 30 second broker limits remain. No redirects, writes or unrestricted forwarding.
- **Execution boundary.** Keep the [disconnected Chromium launcher](../../../references/evaluation/isolated-launch.mjs), browser sandbox, disposable storage and blocked workers, downloads, sockets and unexpected navigation. The application has no direct network route. The server fixture uses a local owner build to serve HTTP. The candidate verifier receives a socket and public responses. It never opens the build directory or loads the site's framework.
- **Agreement during exploration.** The host and [guest controller](../../../references/evaluation/on-demand-guest.mjs) compare initial sets before releasing router reads. They derive page and script dependencies as public responses arrive. They share bounded decoding helpers. Playwright's completion events alone cannot prove that every required request occurred. The host requires complete receipts and the controller independently fingerprints the responses it fulfilled. Both check the completed sets before action and at the destination.
- **Replay authority.** Retain the completed journey digest, external refusal digest, stage commitments, link observations, request and response fingerprints and browser observation digest in the operator process. The ZIP carries the reviewed journey, fingerprints and runner. No raw site responses or reusable permission travel with it. A separate grant requires that original record and the handle for a verified offline extraction. The runner receives a fresh disconnected browser and a new broker session. Failed and successful grants are spent.
- **Reference.** Only after the candidate exploration and ZIP complete, start a separate deployment-backed visit for each standard case. Compare every receipt, the link sets and the complete observation fingerprint. The reference supplies no starting evidence to the candidate.

## Controls and first attempts

The first keyboard visit, its ZIP and the subsequent reference all agreed on 31 reads. At 1280 × 800 the two visible article links added four reads to Home's 27. At 1280 × 600 one visible article link added two. The counts are measurements. They are never completion conditions.

1. **Same address, changed script.** Add a harmless storage probe to a startup script in a disposable copy. The old ZIP refuses it. A new exploration records exactly one different receipt, and its ZIP independently reproduces a visible focus marker. The probe requires empty local and session storage on both visits, writes a value and reads it back. Restoring the earlier script also stops the later ZIP.
2. **Changed inputs.** A changed document, stylesheet or router response stops before releasing the changed bytes to the runner. The changed router page cannot trigger its replacement script. A header change after host verification stops the extracted runner on the document. During first contact, a header mismatch in transit stops before activation or before recording the completed result, depending on the stage.
3. **Untrusted behavior.** Disposable pages attempt a POST, a second-origin read, an arbitrary query, an undeclared script, a socket and an unexpected history change. A separate handler attempts a POST during the approved click. Require a stop in every case and inspect actual host HTTP starts. No forbidden request may leave the broker.
4. **No self-approval.** Reject copied journey data, a changed review, missing receipts, a substituted extraction handle, a grant for the other revision and grant reuse. The deployment-backed verifier cannot accept this experimental record as one of its own.

## Limits

One local application and one route with site-specific read rules. The verdict covers measured behavior and the headers forwarded to Chromium. It cannot establish first-contact authenticity, detect a consistently misleading application or prove that all hostile pages are safe to run. The in-memory operator record does not survive a host restart. A changed site requires a separate exploration and review. No automatic replacement or retry occurs. No public site, AI or screen reader was used. The [independent author sessions](../unfamiliar-site-authoring.md#two-independent-author-sessions) remain open.

## Reproduce

Use Node 24, Playwright 1.66.0, a warm offline npm cache and the [pinned local image and seccomp setup](isolated-browser.md#reproduce). Set `site` to the owner checkout at `67d1873` with dependencies and production output. Set `profile` to the approved profile.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_COMPARISON_BUILD="$site/.next" \
  node --test references/evaluation/first-visit.trial.mjs
```

The original series required 15 checks with zero skips. The [two-application study](reusable-first-party-policy.md#controls) subsequently added seven checks to the same command, bringing the expected total to 22. Three complete series passed in 46.31, 49.40 and 47.92 seconds, including the negative controls, installation and separate reference visits. All 21 successful explorations matched their 21 fresh ZIP replays, covering 633 GETs in each group. These pairs include the original and changed deployments used in the controls. The 12 standard comparisons covered keyboard and click at both heights. All matched their later deployment-backed visits. The broader suite passed 101 checks with zero skips, including the new check for incomplete host receipts.
