# Limited coverage when a guest blocks a dependency

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #355](https://github.com/coryj627/a11yquest/issues/355) · [Earlier comparison](withheld-links.md) · [Trial](../../../references/evaluation/limited-coverage.mjs) · [Checks](../../../references/evaluation/withheld-links.test.mjs)

## Decision

**A limited result can travel with a journey.** In a simulated visit, the browser could verify two clicks and their exact destinations while refusing one external script. It could explain which actions might be affected and preserve the uncertainty through revision and fresh replay. The effect of the missing code remains unknown, even when every click succeeds.

Keep the [ordinary interactive stop](guest-permissions.md#script-outside-the-allowed-site). The comparison requires a very small set of plain elements and only document deliveries. It gives no evidence that the [interrupted author visit](../unfamiliar-site-sessions.md#second-independent-visit) meets those conditions. No site exception, automatic fallback, live retry, reader execution or AI request was introduced. Neither independent author session is complete.

## What an author learns

Before permission, explain that the exercise blocks a script and that clicks and destinations may differ. At plan review, show **Limited coverage** with this notice before the save decision.

> On the first page, the browser blocked one script from another site. It sent no request for that script. This could change where links go or how Enter works. The effect on any step is unknown. Keyboard and screen reader access were not tested.

The [separate controls](withheld-links.md#what-the-missing-code-could-change) demonstrated both possibilities with synthetic first-party code. They cannot establish either behavior for the refused file. No defect, accessibility verdict or equivalence to the full site follows. Keyboard use of the authoring app and verification of the target journey are separate measurements.

## Acceptance criteria and evidence

| Stage | Required evidence | Observed in isolation |
| --- | --- | --- |
| Visit and save | Preserve one-use permission, the exact route and existing limits. Disclose the limitation before approval. | The ordinary guest stopped. The disposable guest refused the request before external lookup, verified three independent failure reports, then verified both clicks and arrivals. Reusing permission failed. |
| Author controls | Keep the current decisions, focus order and narrow layout. | Keyboard automation and Guidepup Virtual reached visit review, plan approval, the saved version and ZIP preview at 320 CSS pixels in forced colors. The warning preceded each decision. No human comprehension test took place. |
| Reopen and edit | Carry forward the approved scope. Collect evidence again for a revision. | A reopened workspace retained the warning. Changing the article required fresh exploration. Both versions replayed independently. The revision inherited no attempts. |
| Reader planning | Keep the refusal and unmeasured channels visible. | The experimental format 3 handoff retained click evidence and the limitation. Removing the record, hiding the refusal, claiming no impact or claiming keyboard verification failed comparison with the reconstructed packet. |
| Local run history | Distinguish a limited run from interrupted evidence. | A successful run recorded two actions. A second run missing Chromium’s failure report recorded zero and no coverage measurement. The first result stayed intact. A changed private summary exported as unknown. |
| ZIP | Bind the limitation before issuing a fresh grant. | The filename, README and portable record identify limited coverage. Seven conflicting or missing inventory, plan and record cases stopped before grant creation, including a changed record with a matching file checksum. Editing the saved plan blocked run, handoff and export. |
| Independent failure | Stop on missing reports or changed input. Keep only verified progress. | All 15 negative explorations stopped without save. All 14 negative ZIP runs were indeterminate. Eleven confirmed zero steps and three confirmed only the first. |

## What is bound to each revision

- Reuse the [earlier refusal and click checks](withheld-links.md#what-the-guest-had-to-establish) in a disposable checkout. Require mocked DNS and HTTPS and an empty guest with no existing cookies or storage. Retain the background guard and require zero ordinary background denials on replay. Keep the original request, byte and time limits. No permission carries over to a new guest.
- After the exact refusal, record the resource type, external origin category, starting page, count, decision before lookup, all potentially affected steps, possible effects, unknown impact and unmeasured channels. Reconcile these with the private browser counts and delivered documents before save and again for a successful replay. The browser APIs expose the events. The project supplies their meaning for review and sharing.
- Include the notice among reviewed assumptions. Keep the starting conditions unchanged. The first development attempt verified both clicks but failed to save because it treated the warning as a starting condition. A diagnostic repeat identified the existing validator. The corrected trial passed without changing that validator.
- Give the declaration its own fingerprint over the starting address, script address and full starting document digest. Never infer the contents of a file the guest refused. Keep raw addresses of blocked resources, document bytes and browser events out of the shared record. The normal journey addresses still travel for replay.
- Include the review key, coverage and refusal fingerprint in `coverage.json`. Check it against the manifest and the plan embedded in the generated runner. The manifest detects inconsistency within an export. It cannot authenticate a wholesale replacement of the package. Keep the ZIP together. The intent file alone omits the measured limitation.
- Re-establish the refusal, click, navigation, address and heading in each fresh guest. A successful run reports `limited`. An interruption reports `indeterminate`. A later interruption can retain a refusal observed in that same run. The original record never supplies missing evidence.

The [first-party asset follow-up](active-coverage.md) also checks pages that need a script and a stylesheet. Both comparisons use the [same isolated refusal checks](../../../references/evaluation/withheld-guest.mjs). The plain-document comparison keeps its original limits.

## Reproduce

Use the cached pinned packages from the repository root. Only the simulated harness can run these experimental ZIPs. It supplies the transport and observes host requests. It supplies no expected address for the script and no successful browser events.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=2 references/evaluation/withheld-links.test.mjs references/evaluation/script-refusal.test.mjs references/evaluation/link-modes.test.mjs references/evaluation/native-responses.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test --test-concurrency=1 --test-name-pattern='withheld external script|denied starting page|blocked guest response|guest response diagnostics|active operations outside scope' web/browser.test.mjs web/interactive.test.mjs
for run in 1 2 3 4; do A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='one inert declaration' references/evaluation/withheld-links.test.mjs || exit 1; done
```

Four additional runs in separate processes verified the same two actions in all four explorations and fresh ZIP replays. Recorded browser times ranged from 462 to 522 ms for exploration and 244 to 300 ms for replay. Those measurements exclude author time, package installation and extraction. Each guest requested three first-party documents. No lookup or connection to the blocked host occurred.
