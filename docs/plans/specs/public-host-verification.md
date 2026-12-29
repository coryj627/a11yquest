# Can the host verify dependencies from public responses?

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #386](https://github.com/coryj627/a11yquest/issues/386) · [Trusted broker](on-demand-broker.md) · [Previous guest prediction](router-response-evidence.md) · [Trial](../../../references/evaluation/public-host.trial.mjs)

## Decision

**Keep the trusted broker for first visits.** For the local Home to Blog route the [experimental host](../../../references/evaluation/public-host.mjs) derived the same requests from public responses, a narrow read policy and observed links. It also accepted a script with changed bytes at the same address on a first read. A consistent set of declarations cannot tell the operator which bytes were reviewed.

**Replay succeeded without looking up private build files.** After a trusted first visit, a separate host reacquired and checked every response against a record held by the operator. It reproduced the measured interaction in an independently extracted ZIP and refused the modified script. This record exists in memory for the experiment. The ZIP alone cannot establish it.

## What each check establishes

| Check | Information available to the public host | Result |
| --- | --- | --- |
| Independent acquisition with no execution | Local socket, policy, public responses and two sets of observed link fingerprints | All required identities and response fingerprints matched the baseline, including the deployment with a renamed dependency |
| First read after changing a script in place | Same addresses, declarations and permissions, no earlier receipts | Public host accepted the new bytes. The independently pinned baseline stopped before delivery |
| ZIP with both verifiers | Fresh public discovery and the original public receipts. The reference separately checked the deployment and prior visit | All stage sets, receipts, rendering, activation, focus and destination measurements matched |
| Second ZIP with the public host alone | A new one-use grant, frozen operator record and a fresh local socket | Reproduced the same measurements. Rejected the changed response before release |

The observed layouts required 27 resources on Home and another four at 1280 × 800 or two at 1280 × 600. These are measurements. The host checks exact membership and completion without using an expected count.

## Scope and method

1. **Keep the reference independent.** The [existing broker](../../../references/evaluation/on-demand-broker.mjs) still derives permissions, file fingerprints, router parameters and requirements from the owner's deployment. The public host receives no build path, framework installation, inventory, filenames from a ZIP, or expected keys for discovery. Both use the same bounded transport and receipt checks. The public host shares low-level HTML and router parsing with the guest. It derives a separate set from the original responses in an offline, script-disabled browser context.
2. **Bound every read.** Only the operator’s disposable loopback server receives GETs. Reconstruct the paths and headers locally. Allow the root document, declared static scripts, CSS, fonts, three fixed image variants and router prefetch reads for the five approved header routes and corroborated article links. Restrict filenames and segment shapes. Reject unrecognized paths, queries, actions, redirects and credentials. Retain the 64 resource ceiling, 2 MiB response and 12 MiB aggregate limits, 30 second broker deadline and stricter router parsing bounds. The disconnected guest still refuses the external script.
3. **Require parents first.** Read the build identifier from the public document. Check the header against the operator policy. Require the Blog article addresses in the initial document to match the titles linked from article records in the connected Blog render data. Only visible link fingerprints within that set can select work. Require a verified tree for each page and matching module imports and script declarations for additional scripts. The host installs each dependency before returning its parent. A pending parent cannot authorize a child.
4. **Compare without supplying answers.** The public host checks a request before the trusted broker dispatches it. Compare the fingerprint of the completed set with the reference at both stages. Independently check all receipts after the visit. A separate acquisition then starts from the root on a fresh local server. It receives only the two rendered link observations, derives its own requests and drains each batch in reverse order. Compare the result with the reference only after completion. No code from that acquisition executes.
5. **Check fresh replay twice.** The first extraction repeats the two-policy comparison. The second extraction uses a new public host without a deployment handle or reference broker. The operator retains the review fingerprint, external refusal fingerprint, both stage commitments, observed link sets, per-request fingerprints covering headers and bytes, and the observation fingerprint from the successful comparison. The review binds the plan, input method, viewport and original scope. The replay checks each response before using its contents for discovery or returning it to the browser. Both runs require the same activation, keyboard or click behavior, history, current link and unique destination heading. Every grant expires after five minutes and is consumed even on failure.

## Discriminating controls

- **Changed address.** In a disposable deployment the public page referenced a renamed script with identical bytes. Both verifiers discovered the new address. The old approval could not transfer, and using the prior receipts stopped at the changed response.
- **Changed bytes.** After establishing the trusted pins, append a harmless comment to one startup script in a disposable copy. The independent first acquisition completed with exactly one different fingerprint and identical request identities. The baseline rejected the changed file on first contact. The previous public receipts stopped another acquisition. Both browser replay paths refused the changed response. No changed code ran. A diagnostic on the original 31 reads found no integrity attributes in the initial HTML and no Digest, Content-Digest or Signature response headers.
- **No self-approval.** A copy of the journey data and a different review identifier both failed to obtain the operator record. Spent grants failed on reuse.
- **[Focused controls](../../../references/evaluation/public-host.test.mjs).** Refuse undeclared or early work, unexpected origins and parameters, protected article paths, mismatched builds, disconnected article references, inconsistent imports and missing siblings. A premature request cancels its pending parent.

## First interruption and limitations

The first independent acquisition stopped while reading the Home declarations. The startup policy expected a 13-character script stem and missed the declared loader's `turbopack-` prefix. The corrected rule permits that prefix only for a declared startup script. The next acquisition matched all 31 receipts.

This is an evaluation of one route on one controlled application. The operator still supplies site-specific route and asset rules. The browser supplies visibility evidence. A server response alone cannot establish which links were in range. The fixture server uses the owner build to serve the application, and the trusted first visit uses that build for independent integrity checks. There is no portable trust record or general first-visit solution here. Production policy remains unchanged. No public visits, model calls or author sessions occurred. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) remain open.

## Reproduce

Use Node 24, Playwright 1.66.0, a warm offline npm cache and the [pinned local image and seccomp setup](isolated-browser.md#reproduce). Set `site` to the owner checkout at `67d1873` with dependencies and production output. Set `profile` to the approved profile.

```sh
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_COMPARISON_BUILD="$site/.next" \
  node --test references/evaluation/public-host.trial.mjs references/evaluation/public-host.test.mjs
```

Require all eight tests with zero skips, exact agreement at both stages and the first-read difference on the changed bytes. Each series exercises keyboard and click at both heights and a keyboard comparison at 800 on the renamed deployment.

Three complete series passed in 40.17, 45.24 and 43.90 seconds including controls, server setup and offline installation. The 15 explorations, 15 dual-verifier ZIP runs, 15 public-host ZIP runs and 15 independent acquisitions each accounted for 453 loopback GETs per group. All 1,812 reads matched across the four groups by corresponding request, excluding diagnostics and deliberate changes. All 92 earlier tests passed. After sharing the one-use grant check, the 41 affected tests passed again. No checks were skipped.
