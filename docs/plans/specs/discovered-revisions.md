# Revise and hand off one discovered journey

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #54](https://github.com/coryj627/a11yquest/issues/54) · [Acceptance criteria](unfamiliar-site-authoring.md#revision-and-export) · [Author walkthrough](../web-authoring.md#revise-a-journey-on-a-new-site)

## Author decision

The [workspace](../../../web/workspace.mjs) accepts the selected review key and one short revision request. **Review change** works locally. It starts no browser, model call or test. The author sees the requested change and revised instructions before deciding whether to visit. Returning to the editor keeps the request. [Review AI interpretation](../web-authoring.md#review-an-ai-interpretation) optionally proposes a change in the supported wording before applying these rules. The host keeps both versions of the request in the private review.

The [edit rules](../../../web/revision.mjs) support a replacement final link, a named sample value, a different selection, or a search term and its dependent text title together. The local editor can also [change a choice under a heading and the final dialog button together](guided-discovery.md#revising-a-choice-and-a-dialog-button). On the isolated test host, a section edit also names the new result to reveal. A quantity or form value edit updates the corresponding evidence needed at the endpoint. Recheck unchanged values, the original scope and the stopping rule on the fresh visit. Reparse the entire revised brief and reject extra actions, ambiguous changes, changed restrictions or a different stopping rule. [Restricted mode](../web-authoring.md#revise-a-journey-on-a-new-site) retains the document-only limits. An interactive guest must still verify each requested control and its effect.

An [assisted edit](ai-context.md#reviewing-an-edit) must agree with any unambiguous local revision. A reminder to keep the same field must refer to exactly one unaffected step. “Still cancel” requires the original dialog closure or return home by cancellation. Check these conditions again when reopening the saved revision.

A new guest session must reach the changed control. Check its prerequisites in order. One approval covers the reviewed interactive journey. Restricted mode asks before each dispatch. Keep the original role, method, link presentation and unrelated effects. Keep the original scope except for a [verified change of list item](#another-item-in-the-same-list). A changed search term can change the results heading and address. Confirm the new title, destination and main heading on that route. Reconfirm a repeated result without a second action. Show the author the differences in actions, values, observed results, destinations and endpoint before offering approval.

### Choosing a different link

For [#110](https://github.com/coryj627/a11yquest/issues/110), the approved action supplies context. On a journey that clicks just one link, “Choose Events instead” can replace that link. On a journey with a selection, a choice can change the value of one unambiguous selection. An explicit selection cannot become a link. Keep the search term and its dependent title together on a search journey.

On the single link, a reminder to keep the same stop, stopping point or stopping rule requires an explicit, unchanged rule. For example, a requirement that the heading match the link name can stay intact after changing the link. If the edit would also rewrite a literal heading in the stop, decline it. Preserve all prohibitions, scope, presentation and permission checks. A new candidate still requires fresh observations and approval.

The [local editor](../../../web/revision.mjs) and the [assisted review](ai-context.md#reviewing-an-edit) check the change against the same parent. [Synthetic interpretations](../../../web/interpret.test.mjs) exercise conflicting methods, missing rules and changed headings. A [simulated site](../../../web/discovered.test.mjs) checks the visit boundary, both saved versions, the reader handoff and independent replay of the revised ZIP. Keep the [first public result](../guest-trials-public.md#h1-public-trial-with-four-original-runs) separate.

### Another item in the same list

For [#113](https://github.com/coryj627/a11yquest/issues/113), the author must explicitly replace the only link action in a public guest journey. For example, “Open Birds instead” can move from the Plants link in “Botany” to the Birds link in “Wildlife”. The [editor](../../../web/revision.mjs) still checks the requested name, stop and restrictions. An interpretation or a saved item name alone cannot establish list membership.

1. On the starting page, [Playwright](../../../web/observations.mjs) locates the original link with its approved name, item, click method, presentation and address. It checks for one enabled replacement with the requested name, the same presentation and a distinct safe destination. Each named item must be unique and visible.
2. Intersect the items’ immediate parents with the browser’s list role. Both items must be direct children of one visible list. Matching list names, nested lists and conflicting ARIA ownership cannot establish this. Keep the actual list node only for this visit. Two reads must agree before review and again after permission. A missing link, ambiguous item or replaced list stops the change.
3. Show both item names, the proposed action, its destination and expected result before **Allow this action**. Permission covers one click. Verify the destination and the stopping condition independently. **Approve and save plan** remains a separate decision.
4. Verify the private observations against the parent when reopening the revision. The [reader handoff](#local-reader-handoff) and [replay](discovered-replay.md#named-scope-of-a-public-link) keep the selected version’s exact item role and name. The revised ZIP works without the original link. Moving the approved link to a sibling stops replay before the click.

The [synthetic browser tests](../../../web/discovered.test.mjs) cover native and ARIA lists, conflicting evidence, a replaced list during review, missing proof on reopen and independent replay. The [keyboard and Guidepup Virtual check](../../../web/browser.test.mjs) reads the change and stops before allowing it. The [earlier public attempt](../guest-trials-public.md#h1-edit-at-the-index) remains separate.

## Revision identity

- [Approval](discovered-replay.md) binds the new review to private receipts. The starting receipt identifies the parent review and file digest and records the edit. On reopen, verify the exact parent, derive the requested change again and compare the reviewed mapping and evidence. Any mismatch blocks execution and export.
- Keep the journey ID, ordered step IDs, original restrictions and stop path. Increment the revision and name its parent. Discovered definitions currently have no shared sequences. Reject a sequence-bearing edit that the editor cannot preserve. Never expand, replace or update a pin silently. Existing prepared paths keep their own pinned sequences.
- Write the complete record in private staging. Publish its nonempty folder as `next-<parent review key>` in one rename on the same filesystem. A competing save cannot replace that folder. If the process stops before publication, the library ignores staged files and a retry can reuse the empty attempt folder.
- Keep the earlier record, receipts, attempts and outstanding permissions with that version. Only the latest verified revision can be edited. A new review grants no execution or download rights.

## One ZIP

Reuse the [existing archive and download controls](web-authoring.md#download). Use `journey-revision-N-CODE.zip` with a ten-character code derived from the stable journey ID. No site label, page title, query or edit enters the filename. Show the selected plan, inventory, omissions and SHA-256 before issuing a one-use download. Recheck the revision and attempt count before returning the exact previewed bytes.

[Artifact assembly](../../../web/artifacts.mjs) includes one definition, browser test, replay manifest and launcher, package and lock files, instructions, license and screened progress. The parent reference identifies the preceding version without including its contents. Rebuild progress from bounded counts, allowed outcomes and the five channel states. Withhold unrecognized data. Keep author and assistant text, raw observations, history from other versions, credentials and permission files private.

The recipient uses a fresh directory, checks the site and starting conditions and explicitly allows a new run. A local fixture still requires its operator to provide the same isolated site at the reviewed address. A public journey retains its restricted guest transport.

## Local reader handoff

Use the trusted [workspace](../../../web/workspace.mjs) directly. Calling `app.handoff(key)` rebuilds a [screened planning packet](../../../web/reader-handoff.mjs) from the verified definition and private exploration receipts. Calling `app.handoff(key, packet)` verifies a returned JSON copy against the same evidence. Missing, reordered, extra or changed data fails verification. The host also checks the evidence when preparing the ZIP.

The packet binds the review key, journey and revision, starting conditions, stop and restrictions to the ordered actions. Each step identifies its control, scope, method, value, expected transition, observed page or dialog cues, and DOM focus samples before and after. A unique main heading can orient a reader. Unmapped focus retains only the observed tag. Missing cues and focus gaps are explicit. The packet excludes unrelated controls and raw trees.

Browser evidence, assumptions and unmeasured reader position and speech remain separate. The packet stays local, outside the HTTP actions and ZIP. It carries no executable script or permission. No reader strategy is selected by matching a site or label. Generalized Guidepup planning belongs to phase B.

### Guest mode and activation evidence

[#215](https://github.com/coryj627/a11yquest/issues/215) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Why mode matters](guest-permissions.md#comparing-link-navigation-with-and-without-scripts) · [Author review](../web-authoring.md#explore-a-new-site)

[Restricted article journeys](restricted-article-authoring.md) use **handoff format 3**, which includes the required limited coverage record. Other public journeys use **handoff format 2**. Read `guestMode` from the packet. The [saved revision](../../../web/author.mjs) supplies its own verified policy even if the operator now uses a different mode. Policy 1 means `restricted` with page scripts disabled. Policy 2 means `interactive` with scripts subject to the visit limits. The mode alone cannot establish which scripts ran. Keep the step’s exact control, scope, presentation and transition. Two pages with matching headings can have different addresses.

| Evidence | What the reader planner can use |
| --- | --- |
| `steps[i].input` | The approved Playwright method |
| `steps[i].observed.verifiedInput` | The method reconstructed from the [confirmed exploration](../../../web/discovered.mjs). It must agree with the approved method. |
| `steps[i].observed.keyboardReachability` | `unmeasured` even when Playwright placed focus on the control |
| `steps[i].observed.keyboardActivation` | `unmeasured` even when a click opened the intended destination |
| `readerPosition` and `readerOutput` | Both remain `unmeasured`. Browser focus and page text cannot establish what a screen reader announced. |

For example, when `verifiedInput` is `click`, the guest confirmed the click and its recorded result. A later reader run still needs to establish how a user reaches and activates that control. Preserve `focus`, `hover`, `check` and `uncheck` as their own methods. These observations supply no accessibility verdict or authority for a second visit.

**Compatibility.** Rebuild a public packet with `app.handoff(key)` after upgrading. An older format 1 copy lacks the required evidence and fails comparison. The original saved revision, exploration receipts and exported runner remain unchanged. Local fixtures keep format 1 without a guest mode. Prepared journeys remain outside this handoff.

**Verification.** With dependencies cached, run `A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/link-modes.test.mjs`. The [paired tests](../../../references/evaluation/link-modes.test.mjs) reopen each saved approval under the opposite setting, reject missing or inconsistent fields and independently replay fresh ZIPs. [Keyboard and Guidepup Virtual checks](../../../web/browser.test.mjs) use a link outside the Tab order to check the review and export explanation at 320 CSS pixels with forced colors. These checks exercise the authoring interface. They provide no reader evidence for the destination site.

## Verification

Run the [documented suite](../web-authoring.md#verification-and-limits). For an additional clean installation on macOS with the locked dependencies cached, run the following from the repository root.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern="reviewed ZIP" web/exploration.test.mjs
```

- [Revision checks](../../../web/exploration.test.mjs) exercise the three controlled routes, local rejection of unrelated instructions, pre-dispatch drift, comparison, preserved permissions and history, and changed or missing reader evidence. Keyboard checks at 320 CSS pixels with forced colors cover correction, return, review and download.
- [Public guest checks](../../../web/discovered.test.mjs) use synthetic DNS and HTTPS. Simulate an interruption before publication, reopen and retry the edit. Verify that two competing saves produce one winner. The winner reopens with an unrelated prepared entry at the same address. An altered receipt blocks a pending release.
- [ZIP checks](../../../references/playwright/zip.mjs) compare the inventory and checksum, inspect privacy exclusions, reject a run without permission and run the edited search in a clean directory. Routine tests copy the pinned Playwright packages. The additional check installs from the extracted lock file using offline npm.

These are development checks. [Matched technical trials](https://github.com/coryj627/a11yquest/issues/55) and [independent author sessions](https://github.com/coryj627/a11yquest/issues/56) have separate protocols.
