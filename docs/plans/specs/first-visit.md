# First-visit dependency fingerprints

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #267](https://github.com/coryj627/a11yquest/issues/267) · [Verified pair](mapped-pair.md) · [Disconnected browser](isolated-browser.md) · [Public request evidence](pending-prediction.md)

## Decision

**A fresh ZIP can reproduce the files a guest actually used without a release inventory prepared in advance.** The experiment also shows the cost of trusting the first visit. Two modules had the same address, identifier and visible effect. One added a session storage write. Both passed when seen first. Each ZIP accepted its own version and stopped the other before it reached Chromium.

Keep this capability isolated. A fingerprint establishes continuity with the visit the author approved. It cannot establish who produced the original code or whether all of its effects were intended. The public guest, product settings, production runner and previously exported scripts are unchanged. No public site, model or human session was involved.

## What the host knows

The [test guest](../../../references/evaluation/first-visit.mjs) starts with a single synthetic HTTPS origin and the requested header journey. It requires simulated DNS and HTTPS. The server fixture has deployment files. The guest receives no file names, release inventory, module IDs or known content digests from the fixture. A preview makes no lookups. The first visit spends one authorization. A second use fails.

The [existing loader observer](../../../references/evaluation/mapped-delivery.mjs) connects the browser request to a held Chromium response. The host checks a main-frame GET, exact origin, public address, connection, response headers, size and execution limits. No redirects, query parameters, third-party reads or fallback browser mode are enabled. The browser stays offline, starts with empty storage and blocks downloads and service workers.

| Evidence | Before delivering bytes |
| --- | --- |
| Document | Require the authorized navigation. In replay check the address, delivered headers including the effective content security policy, and exact body. This also covers inline bootstraps. |
| Startup script or stylesheet | Require a declaration in the original document before reading the asset. Check parser origin for startup scripts. Reuse the inert Chromium parse and consume each declaration under the original response checks. |
| Dynamically inserted script | Freeze candidates from previously checked scripts at the native request. Require a unique match for the exact caller, table, loader positions, path and expected identifier before the host reads that file. Require one matching module registration before delivery. |
| Independent replay | Recheck the live relationships and require the approved per-document file set, hashed addresses and response fingerprints. Reject an unexpected script address before a read, a missing script at confirmation and changed bytes before sending that response to Chromium. |
| Journey | Require the only header link, click, destination and heading. Identical response bytes can produce a different rendered outcome at a different width. |

The existing [script checks](../../../skills/a11yquest-playwright/scripts/script-media.mjs) and [stylesheet checks](../../../skills/a11yquest-playwright/scripts/inline-styles.mjs) already bind addresses, media and contents. They cannot by themselves identify an inserted module or detect a changed inline bootstrap. The disposable copy adds the selected mapping to the script fingerprint and a separate document entry to each page's script records. Its key includes a document prefix so a script address cannot occupy that slot. The mapping includes the caller and table digests, requesting module, lookup key, target and expected identifier. The reviewed ZIP contains fingerprints, without the website's script bodies, candidate list, raw stack or unused module address.

The host verifies each response before its own delivery. Earlier verified responses may already have run when a later mismatch stops the journey. No interrupted run confirmed an action or rewrote the reviewed baseline.

## Controlled results

The [offline tests](../../../references/evaluation/first-visit.test.mjs) use a stylesheet, four startup scripts including one without a disposition, one dynamically selected script and two documents. A second deployment changed the path, lookup key and module ID without changing the guard. Both releases completed and replayed. Each extraction checks the archive digest and inventory, installs dependencies offline and refuses to launch without a fresh authorization.

The first minimal exploration and matching ZIP completed. The first expanded series passed all 32 checks in 30.2 seconds. Four further series took 33.3 to 36.4 seconds each.

| Across four series | Result |
| --- | --- |
| First visits with supported files | 20 completed, including both versions of the same module |
| First visits with negative controls | 52 stopped without approval |
| Matching ZIPs | 16 completed |
| Exchange one version of a module for the other | 8 refused before child delivery |
| Change document, startup file, mapping, ordinary script, stylesheet, disposition, media or destination document | 32 refused before delivering the changed response |
| Missing, alternate or unexpected script | 12 stopped without a child read |
| Same bytes with a hidden destination heading | 4 stopped on the outcome |
| Edit the extracted runner | 4 refused before a run directory was created |

A further control added 14 unresolved calls to the two resolved alternatives. The guest refused the request before reading the child. The expanded run passed all 33 checks in 35.1 seconds.

The initial negative controls included a private address, unverified peer, other origin, preload, unrelated caller, ambiguous mapping, substituted request, wrong registration, attachment, missing link and wrong heading. An otherwise accepted module also tried an undeclared stylesheet and an off-site navigation in separate tests. Both stopped before dispatch of those requests.

### Separate browser containers

The [opt-in trial](../../../references/evaluation/isolated-browser.trial.mjs) used five fresh containers per series. Each browser had a private temporary filesystem, no network route, no host mounts and no capabilities. The host supplied simulated transport outside the container. The same ZIP completed, refused a branch switch before a read, refused changed bytes before delivery and completed again. The first comparison took 7.9 seconds. Repeating it in the full container suite took 6.6 seconds. The launcher and container configuration belong to the test harness. The ZIP does not provision a container.

## Limits

Only a single mapped insertion with one or two fully resolved calls was eligible. The lab uses a checked inline disposition for the child and stylesheet. Plain scripts can be declared startup dependencies. Unsupported scripts cannot supply a mapping. This is a bounded comparison of synthetic deployments. It cannot guarantee complete behavior, site authenticity, accessibility or safe public execution.

The [earlier public sample](pending-prediction.md) had 16 loader calls and two candidates, with no response available to verify. It would fail the complete-call requirement. The first-visit policy also requires a separate decision about accepting code whose original bytes have no independent verification.

## Reproduce

Use Node 24, installed Chromium and Playwright, and a populated offline npm cache. For the opt-in comparison, first follow the [pinned local image and profile setup](isolated-browser.md#reproduce).

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/first-visit.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='first-visit fingerprints' references/evaluation/isolated-browser.trial.mjs
```

## Generator compatibility

[Issue #373](https://github.com/coryj627/a11yquest/issues/373) corrects the [trial helper](../../../references/evaluation/mapped-delivery.mjs). A formatting change interrupted all three disconnected comparisons before launch on `e1feb18`. Match the dependency expression without its leading spaces. The helper still requires exactly one match in its disposable copy. The production generator and existing approvals are unchanged.

With the [isolated setup](isolated-browser.md#reproduce), run `node --test --test-name-pattern='first-visit fingerprints|observed call|paired preload' references/evaluation/isolated-browser.trial.mjs` with the profile and offline install settings. All three comparisons passed with fresh containers and ZIP extractions after the change.
