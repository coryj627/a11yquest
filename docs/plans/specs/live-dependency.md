# Limited header trial with first-visit fingerprints

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #271](https://github.com/coryj627/a11yquest/issues/271) · [Observations](../unfamiliar-site-sessions.md#limited-first-use-trial) · [Verified call](observed-module.md) · [First visit](first-visit.md)

## Decision

**The header click remains unverified.** The live guests stopped before receiving any external script. The first-use exception was never exercised on public code. Only the synthetic guests reached their destination and ran independent ZIPs. Keep the production guest, stored approvals and existing ZIPs unchanged.

A separate diagnostic found a preload with a matching script tag. Chromium classified the request as a preload. For this experiment a declared startup script also needs parser attribution. A preload alone cannot prove which element will consume the file or how many times it will execute. The [shared request control](pending-origin.md#one-request-two-executions) previously measured two executions from one request.

## Scope and evidence

1. Review the unchanged instructions locally. Compare the first action in the complete brief with a separate one-line preview. Require the exact link name, header navigation and click. Stop at the first unmet requirement. The remaining actions are outside the trial.
2. Use the [disconnected launcher](../../../references/evaluation/isolated-launch.mjs) on the prepared host. Its pinned image, private storage, browser sandbox, process limits and checks for absent routes and capabilities apply to each new browser. An ephemeral identifier checked through Chromium's command line before site access catches accidental launcher substitution. Only its digest enters the disposable script. The marker cannot establish isolation on its own.
3. The host alone may read checked same-origin resources. Retain the production response, address, evaluation and action checks. No redirect, query, third-party script or speculative child read. The checked-in [evaluation](../../../references/evaluation/first-visit.mjs) still requires simulated transport and a fixed synthetic origin. The private copy bound one reviewed origin and one action to the launcher. It exposed no user setting or new live command.
4. Require original markup and browser attribution for startup scripts. At most one undeclared script may qualify through the [exact calling code and mapping](observed-module.md). Require its registration and checked response before handoff. The lab records progress separately from the native response confirmations. Only the latter establish receipt. Missing attribution proves neither a dynamic insertion nor an eligible declaration.
5. Require an independently verified click, destination and heading before saving a trial revision. Only then extract its verified ZIP, install offline and repeat all checks and exact fingerprints with a new guest and grant. The ZIP does not supply Docker or a launcher. No public trial reached this point.

## What the controls showed

- The initial lab required the literal lowercase value `inline` on stylesheets. A valid named stylesheet reproduced the first stop. The observed-call variant now reuses the [normal field and filename checks](guest-permissions.md#matching-stylesheet-filenames). It still requires a disposition and fingerprints the exact field, including the spelling of a bare directive. The original control remains available.
- Checked filenames and uppercase bare directives completed locally. A missing field, attachment, duplicate, extra parameter or mismatched name stopped. Equivalent filename quoting or case changes stopped replay before stylesheet handoff. Both the original rehearsal and the corrected rehearsal completed the click and destination in a fresh browser and ZIP.
- The [container comparison](../../../references/evaluation/isolated-browser.trial.mjs) refused a different launcher before DNS during exploration and before request setup in replay. The first negative test expected a zero request counter. The counter did not exist yet. The test now checks the explicit mismatch and absence of initialized request state. Changed child bytes, alternate branches and a computed call for the same address still stopped. Matching runs completed again after interruptions.
- A separate attempted insertion after the first verified module stopped before another script read. A browser preload and a simulated missing parser report both stopped before the first script read. The new measurements distinguish these two causes. Earlier visits cannot be reclassified.
- The read-only probe prepares the existing inert inventory before releasing the document. It compares the first held script request with eligible declarations, tag counts and preload hints. It permits only the initial document and checked stylesheets. A tag alone, a tag with a preload and a preload alone all stopped before a script read. Inventory timing differs from ordinary exploration.

## Reproduce the offline checks

Use Node 24, Playwright, installed Chromium and the offline npm cache. For the container comparison first follow the [pinned image and profile setup](isolated-browser.md#reproduce). The [test cases](../../../references/evaluation/first-visit.test.mjs) contain only synthetic inputs.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/first-visit.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='first-visit fingerprints|observed call' references/evaluation/isolated-browser.trial.mjs
```
