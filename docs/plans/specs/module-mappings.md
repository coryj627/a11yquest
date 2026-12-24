# Dependency mappings in verified scripts

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #259](https://github.com/coryj627/a11yquest/issues/259) · [Public visit](../unfamiliar-site-sessions.md#verified-script-mappings) · [Earlier HTML comparison](dependency-records.md)

## Decision

**The requesting module, the requested file and the registered module identifier lined up in this visit.** Three scripts already received by the browser supplied the missing association. The mapping names a single file and the module to resolve after loading it. The requested address and the registration in the withheld response both matched.

Keep the source refusal. A loader that ignored the mapped argument still produced the same association in isolation. Changing the returned code while retaining the module identifier also preserved the match. This evidence can explain a request. It cannot establish the integrity of the file, prove which elements would consume it or grant execution permission.

The comparison is confined to evaluation copies. It introduces no production rule, author prompt, new request, extra wait, model call or change to exported scripts.

## One fresh public guest

The [first attempt](../unfamiliar-site-sessions.md#verified-script-mappings) stopped before clicking the header link. The host received the response and withheld it from Chromium. The guest spent 653 ms in the browser. There was no retry or public replay.

The request carried 19 synchronous stack frames. At that point 32 external script identities had corresponding received bytes. Their browser hashes matched the host copies. The comparison needed three of those files.

| Evidence | What the check established |
| --- | --- |
| Loader | The top frame identified a parameterized script insertion. Other positions in the same file identified the file load and the call that invoked the mapping. |
| Mapping module | Two consecutive positions identified the load call and the array operation inside the same registered function. One literal path and one numeric continuation identifier belonged to that expression. |
| Requesting module | The next application frame called the loader with the literal identifier of that mapping. The enclosing module had a unique identifier. |
| Exact request | Combining the observed loader prefix with the literal relative path produced the full requested address, including the deployment directory. |
| Withheld response | Its sole literal module registration matched the continuation. No code from the withheld response ran. |

The [previous registration reader](public-navigation.md) expected one numeric key per function. The first inspection could read the mapping but could not identify the requesting module because other functions in its bundle had several keys. The evaluation now preserves such groups and declines to choose between keys if the **relevant** function has more than one. The older comparisons retain their original one-key restriction. An initial inspection also looked for the literal array at the load call. The adjacent array operation supplies that evidence.

The first complete offline match took 41 ms. A separate check of the same observation took 54 ms and reproduced the match with just the three participating scripts. Thirteen single changes to private copies each prevented a match. These covered six shifted call positions, a changed byte in each of three scripts, a truncated stack, a duplicate identity, a different requested address and a missing response. Neither check needed another visit. This identifies no earlier pending request.

## Acceptance and limits

The [observer and comparison](../../../references/evaluation/module-mappings.mjs) use the guest's existing Chromium events. Capture occurs at request time. Analysis follows the stop, without pausing Chromium, executing a module or waiting for more reports. The comparison keeps no addresses, identifiers, source or stacks in the screened result.

- Require the same document and original browser request. Exclude duplicate, stale or already delivered child evidence. Bound the captured stack to 32 frames and the script inventory to 256 identities.
- Require three distinct, same-origin, parser-initiated scripts for the relevant frames. Each must have been received before the request, with a unique browser identity, matching address and matching content hash. The parser reads at most 64 KiB per participating file, including the child.
- Reuse the existing [insertion check](../../../skills/a11yquest-playwright/scripts/script-loading-operation.mjs), [registration reader](../../../references/evaluation/public-navigation.mjs) and Playwright's bundled syntax parser. The earlier readers do not connect separate module registrations and a browser call stack. This comparison follows only the observed loader and single-file mapping form. It checks the lexical binding of the calling object, exact source positions and literal numeric keys. It never searches for a convenient matching identifier elsewhere in the file.
- A prefix in a conditional expression does not prove which branch ran. A registration says nothing about the effects of its function. Module uniqueness is evaluated in the participating records, without assuming a complete inventory of the deployment. A missing or unsupported observation leaves the association unverified.

## Isolated controls and independent ZIPs

The [synthetic tests](../../../references/evaluation/module-mappings.test.mjs) use simulated DNS and HTTPS. The first narrow guest matched the mapping and refused delivery. The first ZIP comparison passed. Four later series each took 15.5 to 17.1 seconds with offline installation.

In each series all 14 insertion attempts stopped at the source check, before a click or approval. Three produced a match, including the changed code and the loader that supplied the address independently. Eleven failed to establish the association. These included a switch to another mapping with the same path and identifier, a different file, an unsupported prefix, conflicting registrations, shared functions, a computed key, a shadowed receiver, duplicate keys and multiple path candidates.

Only a separate wide guest using the existing literal import could approve the synthetic journey. Every preview made zero lookups. A spent grant could not be reused. Each ZIP extraction checked the archive digest and inventory, refused to start without fresh permission and used a separate workspace and browser. Prior guest storage or cookies would remove the requested navigation. The observation hooks and comparison were absent from the ZIP.

| Independent replay | Outcome over four series |
| --- | --- |
| Unchanged approved journey | Four verified clicks and arrivals |
| Same files, viewport selects insertion | Four source refusals |
| Changed mapping, caller or child contents | Twelve script response mismatches |
| Wrong heading | Four arrival failures |

All 20 interruptions confirmed zero actions. The changed mapping and caller were detected by existing file checks even though the wide layout used the literal import. No ZIP accepted a dynamic insertion or inherited a positive assessment from exploration. The complete public journey and its human checks remain open.

## Reproduce offline

Use Node 24, installed Playwright and Chromium, and a populated offline npm cache. No public browser data is required.

```sh
for sample in 1 2 3 4; do
  A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/module-mappings.test.mjs || exit 1
done
```

To check the previous registration behavior in its embedded runner, use the [two frozen response sets](public-navigation.md#reproduce) with `A11YQUEST_PUBLIC_PAGES` and run `node --test references/evaluation/blocked-external.trial.mjs`.
