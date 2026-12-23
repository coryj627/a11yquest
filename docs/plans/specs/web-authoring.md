# Local web authoring interface

[Parent plan and verification](../web-authoring.md) · [Issue #16](https://github.com/coryj627/a11yquest/issues/16) · [Accessible web authoring](https://github.com/coryj627/a11yquest/milestone/5) · [Definition](journey-definition.md) · [Evidence](journey-evidence.md) · [Project environments](project-environments.md)

## Interface contract

Use one local Node process for a single trusted operator and author. The [server](../../../web/server.mjs) binds a random port on IPv4 loopback. Only the HTML shell, JavaScript and CSS are public on that port. The launch link carries a random secret in its fragment. The app removes it from the address and uses tab session storage. JSON requests require the exact host, origin and workspace header. No cross-origin access, embedding, third-party assets or public file browser are needed. The session ends with the process. These checks cannot protect a compromised desktop.

The ordered progress list identifies the current stage. Check marks on the list mean the author moved past a stage. Actual execution status comes from attempts alone. The heading receives focus when the stage changes. Use native labels, fieldsets, radio buttons, details and dialogs. Provide a text description for each example. Announce work in progress and link field errors back to their input. Keep full control names, values, restrictions and outcomes available without color or images.

The [authoring module](../../../web/author.mjs) compares complete lines with observed actions reachable after the preceding step. It ignores case, leading numbering, repeated spaces and trailing periods or exclamation marks. It never interprets arbitrary prose as a selector or permission. Ask for explicit replacement if a line has no unique match. Preserve clarified text with the private review. Fail closed on unknown sites, missing inputs, unsafe text or unsupported actions. Use a maximum of 32 actions and 4,000 characters. The authoritative definition contains only prepared data.

## Private journey names

[Issue #124](https://github.com/coryj627/a11yquest/issues/124) · [Milestone 6 plan](../unfamiliar-site-authoring.md) · [Author guide](../web-authoring.md#name-a-journey)

- Use one optional text input after the steps. Trim the ends and treat an empty name as absent. Apply the native 100-character limit and [validate the same limit locally](../../../web/guided.js). Reject control characters, direction overrides, line separators and malformed Unicode. Render the label as text. Keep it out of the document title and URL.
- Keep the name through examples, corrections and declined visits. Include the proposed revision on review and the selected revision on saved and export screens. Associate the visible label with the focused heading even when the progress sidebar is hidden. Keep the site and steps available in the saved list. Names can repeat. Open by review key.
- The [workspace](../../../web/workspace.mjs) separates the label from the first prepared preview or new guest visit before interpreting instructions or opening a browser. An accepted AI suggestion can carry the label only on the local decision to review a visit. Bind it to that visit ID and approval ticket. Approval still accepts only the token. Save the label once in the first private record, outside the reviewed definition. On restart, index it by the original journey ID. Ordinary edits inherit it without another question. Existing unnamed records need no migration.
- Keep the name out of provider messages, exploration receipts, execution, reader planning and the entire [ZIP](#download). Preserve the public filename rules, revision number, stable code, export screening and separate execution permissions.

Verify two similar synthetic names on the same site with [keyboard and Guidepup Virtual](../../../web/browser.test.mjs) at 320 CSS pixels in forced colors. Decline a visit, save both, reopen the earlier journey, revise it and identify the revision in the export preview. Check [prepared tickets saved in reverse order](../../../web/workspace.test.mjs), [guest receipts and extracted ZIPs](../../../web/discovered.test.mjs) and [simulated provider messages and replay](../../../web/provider.test.mjs) across restart.

## Examples at high zoom

[Issue #37](https://github.com/coryj627/a11yquest/issues/37) · [Author guide and verification](../web-authoring.md#examples-and-steps-at-high-zoom)

- Leave the new journey fields empty. Show examples outside the controls. Use the same prepared data for the native disclosure and the example buttons. Previewing must preserve the draft. Each load button identifies the example and describes the replacement of the URL and steps.
- Keep the one-action-per-line instruction directly above the textarea and include it in the accessible description alongside any error. Native focus alone can scroll the instruction off screen. Reserve space for it with scroll margins and use nearest-edge scrolling on focus. Start a loaded example at the first line. Preserve the error link's selection when correcting a later line.
- Check the empty form, loaded example, edits, open preview, error, correction and final review by keyboard. At a narrow width and high zoom, verify the instruction remains in view on entry and return, without horizontal page scrolling. Check the exposed names and descriptions with a screen reader and repeat the original keyboard task without hints.

## Action wording and repeated results

[Issue #42](https://github.com/coryj627/a11yquest/issues/42) · [Author guide and checks](../web-authoring.md#when-a-line-describes-a-result)

- Use the existing whole-line alias check for the two prepared [Story pitch buttons](../../../web/sites.mjs). Allow Activate, Click and Press with the observed name or a reviewed reference to that button. Scope each phrase to its action and position. Do not strip arbitrary verbs, match substrings or generalize button phrases to links or operator sites. An ambiguous match must still ask the author.
- For an unresolved line, show the author's text. When there is a previous action, supply its prepared label and expected result. Associate this context with the native radio group. Keep every option unchecked until the author chooses. Offer a repeated-result choice only when there is a previous check. Distinguish editing a phrase from a missing capability. Tell the author to keep an unmet requirement and ask the person who set up a11yQuest to add it before continuing.
- Require explicit confirmation before removing a repeat, even if its text exactly matches the result. Remove only that line, preserve the preceding check and submit the corrected brief for a fresh preview. Keep the decision in the private clarification notes while the associated step still matches. **Edit brief** selects the unresolved line. After the last action, retain the [route boundary and manual correction](#recovery-after-clarification). No clarification saves a version, grants a visit or changes an earlier version.

Verify that a four-line pitch brief containing a dialog result can become the three intended actions. Check the topic, all three results, the stop and the prohibition on submission. Repeat with an unprepared result, a conflicting verb and two aliases matching the same phrase. Check keyboard focus and screen reader access, including the result at the end of the book route. Confirm no visit and an unchanged original.

## Recovery after clarification

[Issue #39](https://github.com/coryj627/a11yquest/issues/39) · [Author instructions and verification](../web-authoring.md#correct-a-step-after-clarification)

- Apply a chosen replacement to the pending brief, preserving the starting address, revision source and all other lines. If validation or the preview request fails, restore that draft before focusing the error. Keep clarification notes only for choices that still match the site and step. Selecting an example starts a new set of choices.
- For an extra action, reject the preview before issuing an approval ticket. Count nonblank steps from one. Tell the author which step needs attention, where the prepared actions end and what outcome the last action already checks. Never infer that an extra instruction can be discarded.
- Associate the error and hint with **Steps to follow**. The error link uses the textarea's native selection range to locate the entire unsupported line, even after blank lines. Leave deletion or correction to the author. Require a fresh review and explicit save. The previous version and its permissions remain unchanged.

To verify, start a new book journey and repeat from a saved Travel-only version. Enter **Open Travel**, **Read the book title** and **Stop on the detail page** on separate lines. Accept the title link for step 2. Check the focused step 3 error, accepted title action and book heading outcome. Follow the link, remove the repeated outcome and review the two actions. Confirm the earlier version is intact and no run occurred. Repeat with VoiceOver in Chrome. An additional required action must still block approval.

## Prepare another site

The two [built-in sites](../../../web/sites.mjs) use the [screened pilot observations](../../../references/evaluation/briefs.json). To add another, supply the absolute path of a private JSON file in `A11YQUEST_SITES` at startup. Keep the file under operator control. Observe the actual site with permission first. Confirm every transition is low risk, that the account and environment are correct and that every name and sample may appear in a portable archive. Do not include secrets or raw browser data. This illustrative entry requires an actual fixture at the configured address.

```json
{
  "sites": [{
    "name": "Test catalog",
    "exportLabel": "test-catalog",
    "url": "http://127.0.0.1:8080/",
    "environment": "qa",
    "forbid": ["Place order"],
    "example": ["Open the catalog", "Enter blue mugs"],
    "actions": [
      {
        "id": "open",
        "label": "Open the catalog",
        "aliases": ["Open catalog"],
        "control": { "role": "button", "name": "Catalog" },
        "shows": { "role": "heading", "name": "Products" },
        "outcome": "The Products heading appears."
      },
      {
        "id": "query",
        "after": "open",
        "label": "Enter blue mugs",
        "action": "Enter",
        "control": { "role": "textbox", "name": "Search" },
        "value": "blue mugs",
        "outcome": "The search field contains blue mugs."
      }
    ]
  }]
}
```

- Use a distinct canonical HTTPS or loopback starting URL per entry. Provide a short public name and an array of example lines. The example fills the form without submitting it. Use a separate host configuration to switch accounts at the same URL.
- Choose an optional public `exportLabel` for filenames. Use up to 40 lowercase ASCII letters and single hyphens between words. Omit it if the task name could disclose private information. Missing or invalid labels fall back to `journey`.
- Omit `after` for a first step. Otherwise name its required immediate predecessor. Use unique IDs along a route. Alternative values may share the same step ID. Labels must be distinct among siblings. An alias must have the same meaning. One site has one fixed set of prohibitions.
- The default action is Activate. Follow the [generator vocabulary](../../../skills/a11yquest-playwright/references/generation.md) for control, action, within, shows, hides, value and destination URL. Supply public literals only. A value action binds the variable named by its step ID. The generator checks control identity, methods, dialog scope, stops and same-origin effects. The operator remains responsible for meaning and risk.
- For signed-in setup add the [project catalog](../../../skills/a11yquest-playwright/references/projects.md) as the top-level `project` object beside `sites`. Set the site's `project`, `environment` and `account` to the corresponding aliases. Supply a separate private file path in `A11YQUEST_BINDINGS`. Each sign-in needs a new run decision. Incorrect credentials, missing scope or account mismatch cannot fall back to guest execution.

## State and authority

[Workspace](../../../web/workspace.mjs) holds pending decisions in memory. Tickets expire after 30 minutes or eviction from the most recent 64. Each ticket is consumed once for its action. Approval uses the server's exact pending draft and the [interview check](../../../skills/a11yquest-interview/scripts/review.mjs). Saving a revision uses exclusive creation, a parent reference and a new review. If another edit has taken the next number, reopen the latest version. Reopening saved work requires fresh run and download decisions.

For [#34](https://github.com/coryj627/a11yquest/issues/34), encode all eight random bytes as two groups of eight hexadecimal characters separated by `x` after the `j-` prefix. The privacy screen treats spaces and hyphens as possible parts of a long number. Keep earlier sixteen-character suffixes readable and preserve the exact original ID on edit. Never bypass screening of author input.

Review does not grant a visit. Each run binds the saved revision, target and attempt count. Check the current observations, project and rendered script before dispatch. The [independent runner](../../../web/replay.mjs) uses the existing one-use scope for Playwright and a separate receipt for the virtual strategy. Both use the [same network restrictions](../../../skills/a11yquest-playwright/scripts/network.mjs). The latest browser attempt must complete before the app offers the virtual visit. The reader uses only the reviewed public routes with a bounded search. The app never starts a native reader or retries automatically.

Keep each attempt in a separate private folder. An empty attempt list means unexecuted. Missing evidence, a lost receipt or a conflicting process exit yields unknown progress. The first result remains accessible. Treat local files and diagnostics as sensitive. The operator manages retention and deletion. Do not sync or publish the workspace.

For [#176](https://github.com/coryj627/a11yquest/issues/176), compare the saved prepared fingerprint with the current one before offering run tickets. A mismatch keeps the plan and history readable. Withhold browser and reader tickets, refuse export and offer [review as a new revision](../web-authoring.md#review-an-older-prepared-journey) even when all steps are unchanged. Never update the original fingerprint in place. Check prior public guest ZIPs separately for byte stability.

## Download

[Issue #38](https://github.com/coryj627/a11yquest/issues/38) · [Handoff and verification](../web-authoring.md#share-one-revision)

The server suggests `<exportLabel>-revision-<number>-<code>.zip`. Use the first ten hexadecimal characters of the SHA-256 of the randomly assigned journey ID to distinguish copies across a single workspace. The code stays stable across revisions. It is a recognition aid and grants no access. Never derive the label from a brief, account, site address, control, value or display name.

[Artifact assembly](../../../web/artifacts.mjs) reuses the generator, screened summary and [archive writer](../../../references/ilts-04/export/archive.js). Build one revision from an explicit inventory in private staging. Keep only reviewed intent, replay instructions and dependencies, selected scripts, public configuration and a progress summary. Exclude original author wording, clarification history, unrelated project data, sessions, credentials, permissions, raw measurements and transcripts. The script includes its review fingerprint.

For a matching native route, include the [verified reference files](../../../references/ilts-04/export/build.js) under `native-reference/` and list each file in the preview. Keep the reference's own setup, restrictions, pilot history and revision numbers. Reject changes that fail its existing fingerprint check. The [standalone pilot export](../ilts-04-export.md) retains its tar.gz format.

Normalize file times and omit local ownership. With bsdtar, convert normalized ustar members to a ZIP file in staging to avoid recording change times or padding the output stream. On GNU tar hosts use Info-ZIP with extra attributes disabled. Both paths archive only the listed files.

Show the proposed filename as the download button's description and repeat it in the status message. Offer the ZIP SHA-256 for comparison. Bind the filename and exact bytes to the one-use download ticket. Another attempt invalidates the preview. Use the same filename in the HTTP attachment and browser download. A digest detects drift within a trusted workspace. It cannot authenticate a replacement archive. The recipient must review and authorize each visit independently.

Verify two revisions, a second task at the same revision, a separate copy of the first task and an invalid label. Compare preview, browser download, checksum and extracted inventory. Check privacy exclusions and stale tickets. Test clean extraction on macOS and Windows, run each included reference verifier and replay a local fixture with a fresh install. Check refusal before granting a visit. Ask an author to select the revised file using names alone.
