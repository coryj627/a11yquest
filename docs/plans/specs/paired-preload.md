# One preload with a matching script tag

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #273](https://github.com/coryj627/a11yquest/issues/273) · [Earlier header trial](live-dependency.md) · [Independent mapping](observed-module.md)

## Decision

**A preloaded startup file can work when separate parser-initiated files prove the dynamic request.** The [synthetic application](../../../references/evaluation/module-fixture.mjs) completed its header journey and fresh replays with the entry script preloaded. Preloading any of the three scripts required to verify the child stopped that request before a host read.

Keep the rule isolated. The public [read-only observation](../unfamiliar-site-sessions.md#limited-first-use-trial) identified a matching tag and hint. It did not identify that script's role, prove every condition below or establish that the browser will run the file only once. No further public request, model call or participant session took place.

## Trial boundaries

The [guest comparison](../../../references/evaluation/first-visit.mjs) requires simulated DNS and HTTPS, one fixed synthetic origin and the existing request limits. The original guest continues to refuse the preload before fetching it.

1. Hold the native Chromium request and require the current document, request type, identity and preload attribution. An absent report or a parser hint cannot substitute for the preload.
2. Reuse the existing offline HTML parser on the original bytes. Require one script preload in its inventory, one literal `rel="preload"` and `as="script"` link and one eligible script tag without a type attribute. The href and src must both equal the same root-relative pathname. Count normalized aliases as conflicts. Do not use the mutable page to establish a declaration.
3. Apply the ordinary source, media and inline disposition checks. Bind the preload classification into the script fingerprint. Require the native handoff, then check response confirmation as usual. Every fresh ZIP checks the document, declarations, request evidence and file digests again.
4. Keep the [loader, table and caller checks](../../../references/evaluation/module-mappings.mjs) unchanged. The preloaded script retains its actual attribution. At most one dynamic child can qualify. Verify the exact mapping before reading it and the returned registration before delivery.
5. Independently verify the header link, click, destination and heading. Preserve the first refusal and require a new guest for each run. No matching URL, fingerprint or visible result alone can approve another file.

## Evidence

The first five checks compared the original refusal and the four possible preload roles. The expanded 17 checks passed. Three further series including the hidden-heading control passed in 22.7 to 23.9 seconds each.

| Across the three further series | Result |
| --- | --- |
| Existing guest with identical preload and tag | 3 stopped before reading the preloaded file |
| Preload the entry script | 6 completed, including the three explorations used for ZIPs |
| Preload the loader, table or caller | 9 stopped before reading the child |
| Missing, duplicate, inactive, aliased, mismatched or module tag, duplicate or extra hint, hint alias or unsupported relation | 30 stopped without reading the preloaded file |
| Matching ZIP before and after interruptions | 6 completed |
| Change the document, preloaded bytes, child bytes or destination document | 12 stopped before handing off the changed response |
| Hide the destination heading at a different width with the same files | 3 stopped on the independently observed outcome |

Additional controls change only the reported browser attribution or remove the response disposition. The former must stop before the read and the latter after the read but before handoff. The [container comparison](../../../references/evaluation/isolated-browser.trial.mjs) also checks a substituted launcher, a computed call for the identical file, a different valid branch and changed bytes in both the preloaded file and child.

The first visit has no independent deployment digest. The matching tag and preload indicate what the original page requested. They cannot authenticate the file, identify every consuming element or guarantee there are no additional effects. See the [shared request experiment](pending-origin.md#one-request-two-executions) and [first-use substitution](first-visit.md#controlled-results).

## Reproduce

Use Node 24, Playwright, installed Chromium and a populated offline npm cache. The [focused tests](../../../references/evaluation/first-visit.test.mjs) use synthetic responses. Follow the [image and profile setup](isolated-browser.md#reproduce) for the disconnected browser.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='paired preload' references/evaluation/first-visit.test.mjs
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test --test-name-pattern='one paired preload' references/evaluation/isolated-browser.trial.mjs
```
