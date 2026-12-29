# Public guest permissions

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #48](https://github.com/coryj627/a11yquest/issues/48) · [Author guide](../web-authoring.md#check-a-new-address) · [Permission decisions](unfamiliar-site-authoring.md#permission-boundaries) · [Privacy controls](privacy-and-execution.md)

## Interactive guest journeys

[Issue #123](https://github.com/coryj627/a11yquest/issues/123) · [Author instructions](../web-authoring.md#explore-a-new-site) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order)

New public journeys default to a fresh interactive Chromium browser. An operator can set `"guestMode": "restricted"` in the JSON file named by `A11YQUEST_SITES` to use the document-only flow below. An author may explicitly narrow a new public journey to [two restricted article links](restricted-article-authoring.md). The browser client cannot enable scripts, broaden permissions or override an existing journey’s policy. Existing saved journeys and their scripts retain their own mode. An interactive revision needs interactive mode. The optional one-page check always uses the restricted browser.

**One decision.** Review stays local. It shows the address, the only possible starting redirect, the ordered instructions, prohibitions, stopping point and limits. **Decline visit** returns to the draft without a lookup. **Allow exploration** starts one visit for the reviewed steps. The decision expires after five minutes. The host retains the route. Each internal command has a receipt tied to that grant. The client cannot add, reorder or resume actions. Stop, disconnection, an unexpected effect, changed evidence, an ambiguous control or a failed check ends the visit. A fresh attempt starts a new history. A grant never carries over to saving, AI sharing, a separate run or export.

**Network.** The [interactive guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) uses the same public address checks and pinned TLS connection as the restricted browser. Playwright routing alone cannot verify the remote peer at connection time. An offline browser receives the checked response. The host makes only credential-free GET requests. A site can still record a request or act on a GET. Use only sites and tasks you have authority to test.

- The starting document may return one 301, 302, 307 or 308 to the displayed HTTPS address with `www.` added and the exact same path. No alias is offered for a host already starting with `www.`. A later document needs an exact same-origin link on the landing site, armed for that dispatch only. No other redirects or page changes are allowed. Replay must reach the original landing address.
- A sandboxed document can run inline scripts, use inline styles and keep [temporary data for this visit](#disposable-guest-storage). Scripts require same-origin `.js` or `.mjs` files and an [accepted JavaScript media type](#javascript-media-types). Styles require same-origin `.css` files or an exact [operator-reviewed stylesheet](#operator-reviewed-stylesheets). All require matching response types. An inline disposition requires a [verified stylesheet](#inline-stylesheet-disposition) or a [verified external script](#inline-disposition-on-external-scripts). Address parameters are limited to [verified stylesheet versions](#verified-stylesheet-versions), reviewed display settings and one [static](#operator-reviewed-menu-file) or [changing](#changing-menu-data) menu file when configured. Credentials, form submissions, API calls, sockets, downloads, workers, popups and child frames remain blocked. During initial setup, some [blocked background reads](#blocked-background-reads) can fail locally without ending the visit. The content policy suppresses images, media and fonts. The browser can also [withhold an unsupported stylesheet](#withheld-stylesheets) without sending a request. Layout and available controls can differ from an ordinary browser.
- A visit has 30 seconds of browser work, up to 64 commands including the start, two uses of the same action, 64 resource and document requests combined, 2 MiB per response and 12 MiB total. There is no automatic retry. A stop records a category and, where available, the resource type and [failed path check](#request-path-diagnostics). It excludes resource addresses, request bodies and console messages.

**Rendered evidence.** The [observer](../../../web/observations.mjs) checks matching accessible names and roles in the rendered tree and retains the ancestor roles and names. A top navigation request needs a navigation landmark outside the main, complementary and footer landmarks. A requested section must be a named ancestor. Visual proximity to a heading alone is insufficient. Only a unique match can proceed. The [same action checks](../../../skills/a11yquest-playwright/scripts/interactive-actions.mjs) run during exploration and in the exported script.

| Request | Evidence required |
|---|---|
| Focus | Playwright focus and the active element on the scoped control. For links, see [focus and hover on protected links](#focus-and-hover-on-protected-links). |
| Hover | A trusted pointer move on that control and a hit test at the observed coordinates. Chromium can report a false hover selector even after a real move. |
| Follow a link | The exact observed address, link presentation and an identifying destination heading. No direct visit to bypass the link. |
| Expand a button | A native non-submit button changing from collapsed to expanded. A later requested control must be independently located. A [final expansion about a protected subject](guided-discovery.md#final-expansion-with-requests-blocked) requires a specific hidden region, a permanent request block before the click and independent verification of the same visible region. |
| [Pick a choice under a heading](guided-discovery.md#choices-under-headings) | One heading labels the actual section. A single matching checkbox, radio or tab changes selection there. A tab must also reveal its own panel. Replay verifies the same heading, scope, control and change. |
| [Open a dialog from a named button](guided-discovery.md#dialog-launchers) | One non-submit button owns the previously hidden dialog. Its exact modal opens with focus inside. A new guest must verify the same scope, dialog role, name and focus. Opening alone never grants another action. |
| [Dismiss the dialog](guided-discovery.md#dialog-dismissal) | Only an explicit final request can use the native close command on that same dialog. Block scripts on the dialog page and new requests during both button actions. Verify closure and focus return on each run. No consent, submission or confirmation. |
| Check or uncheck | An enabled native checkbox starting in the opposite state. The browser's checked role, native state and a follow-up read must agree. An indeterminate state or a click that resets the control stops the visit. |

The [compiler](../../../skills/a11yquest-playwright/scripts/generate.mjs) uses interactive guest policy 2 only after reconstruction from the completed receipts. Replay needs its own single-use grant bound to the generated script. A saved journey grants no access. The original document-only guest policy 1 and prepared scripts keep their existing bytes.

### Request path diagnostics

[Issue #151](https://github.com/coryj627/a11yquest/issues/151) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Diagnostic](../../../skills/a11yquest-playwright/scripts/path-diagnostic.mjs) · [Browser and ZIP tests](../../../web/interactive.test.mjs)

**Decision.** Keep every existing path restriction. Playwright supplies the request type, but a browser failure alone cannot identify which local rule rejected it. During interactive authoring, record the first failed check alongside the resource type. In particular, distinguish a same-site Fetch request from an XMLHttpRequest (XHR) in the local receipt. Show a plain explanation and the first unconfirmed instruction. Do not infer an attempted transaction, user intent or a site defect.

| Receipt value | What the browser established |
|---|---|
| `publicAddress` | The address or its base failed the public address checks. |
| `exactAddress` | The checked base and query did not reproduce the exact request address. |
| `consequential` | The path matched the existing rule for consequential actions. |
| `shoppingBag` | The protected path contained a shopping bag, cart or basket term. |
| `accountAccess` | The protected path contained an account or sign-in term. |
| `guestAction` | Another protected guest action matched. |

The guard checks the public address first. For parameterized background reads and withheld styles it checks exact reconstruction before the action restriction. Only after rejection can the diagnostic classify a protected path. It ignores words in the query. No matched text, request address, query, header, body or browser storage enters the diagnostic. A path failure stops the visit before dispatch. The [shopping bag rule](#blocking-a-shopping-bag-request-during-menu-setup) separately identifies one setup request that may be withheld locally. The diagnostic itself cannot authorize continuation. Earlier permitted requests may have reached the site.

**Verification.** Run `node --test web/interactive.test.mjs web/setup-fetch.test.mjs web/xhr.test.mjs web/browser.test.mjs`. Use `A11YQUEST_VERIFY_INSTALL=1` and cached dependencies for independent offline installs.

- Check XHR, Fetch, script and stylesheet stops. Verify that the host only looked up and sent the starting document, the grant was spent and no journey could be saved. Check that receipts contain no test markers. A controlled mismatch must stop before checking action words.
- Check the explanation with keyboard and Guidepup Virtual. After an interrupted guest wrote cookies and temporary storage, a fresh guest started empty and completed a similar route with no previous diagnostic.
- Replay the same menu ZIP against a protected setup path. It must stop before the first control without sending the protected request. The authoring diagnostic stays out of exported scripts and results. Compare prior runner bytes and reopen a saved approval.
- Keep the [separate public reassessment](#author-selected-case) distinct from synthetic replay and participant evidence.

### Denied starting page

[Issue #347](https://github.com/coryj627/a11yquest/issues/347) · [Milestone plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [First observation](../unfamiliar-site-sessions.md#first-independent-visit)

Use the existing [response category](#guest-response-diagnostics). A denied request alone cannot identify the reason or establish that the site attempted an unexpected action. On a response stop for access denial, say the browser stopped before trying any steps only when the refused resource was a document, the only command was the initial load, exactly one request was sent and no action was confirmed. A click can occur before its destination is verified. For a later refusal, name the blocked resource and retain the uncertainty about effects.

Keep the original instructions, first unconfirmed step, remaining steps, stopping point and separate run status. Preserve the single-use decision. Do not retry, disclose response details or change the guest policy, saved evidence or exported runner.

Verify with `node --test --test-name-pattern='denied starting page|blocked guest response|guest response diagnostics' web/browser.test.mjs web/interactive.test.mjs`. Check keyboard focus and virtual reader output at 320 CSS pixels for both simulated starting refusals, a denied destination after a click and a denied stylesheet. Editing the brief must retain the original text and send no new site request.

### Script outside the allowed site

[Issue #350](https://github.com/coryj627/a11yquest/issues/350) · [Second independent visit](../unfamiliar-site-sessions.md#second-independent-visit) · [Earlier comparison on a known build](blocked-external.md)

The [guest](../../../skills/a11yquest-playwright/scripts/interactive.mjs) checks the origin of each script before looking up its host or sending a request. When the first failure records a script at this boundary, explain that the browser withheld this request. An external script can change how the page works. Keep the visit stopped and preserve the original brief. Do not name the file or host, infer the purpose of the script, change mode or retry.

Distinguish the earlier page request. Only one command, one sent request and zero confirmed steps together identify the initial load here. After a click, even with zero confirmed steps, retain the uncertainty about earlier requests. A same-site script refused by the server follows the [response rules](#guest-response-diagnostics).

Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='withheld external script|denied starting page|blocked guest response|guest response diagnostics|active operations outside scope' web/browser.test.mjs web/interactive.test.mjs`. Verify keyboard focus and Virtual output at 320 CSS pixels for a starting script, a destination script and a server refusal. Check the host lookups, earlier requests, consumed permission and absence of a save. A clean simulated control must replay from its ZIP. A fresh replay with an external script added must stop before confirming an action.

### Guest response diagnostics

[Issue #177](https://github.com/coryj627/a11yquest/issues/177) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Response diagnostic](../../../skills/a11yquest-playwright/scripts/response-diagnostic.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs)

**Decision.** A [path stop](#request-path-diagnostics) can happen before dispatch. A response stop means the host sent the request and received a reply. Explain why that reply could not be used and keep the first unconfirmed instruction visible. Stop the guest and spend the visit decision as before. No automatic retries or extra requests.

**Evidence.** The browser cannot tell which host check rejected a response. Only after the host guard rejects one, record the first failed rule in `responseRule` and the resource class in `resource` (page, stylesheet, script or menu data). Use the existing checks in their existing order. Report the category alone, without raw status codes, field values, filenames, addresses or response bodies. The failed visit keeps its ordinary private record.

| Rule in the local receipt | Rejection |
|---|---|
| `refresh`, `inlineDisposition`, `attachmentDisposition`, `disposition`, `encoding` | The response carries a blocked refresh, file handling or encoding instruction. |
| `inlineParameters`, `dispositionFields` | A script or stylesheet has an unsupported or malformed parameter, or the host cannot confirm a single directive. Even an empty parameter list is blocked. |
| `inlineNameMismatch` | A suggested filename exceeds the length limit or does not match the requested file exactly. |
| `redirectTarget`, `redirectLanding` | The initial redirect fails the allowed address or previously approved landing check. |
| `menuHeaders`, `typeFields` | The changing menu fails the public response policy, or the menu, script or stylesheet with an inline disposition lacks an unambiguous type declaration. |
| `redirectStatus`, `accessDenied`, `notFound`, `rateLimit`, `status` | A direct success response was required. The host received a redirect, access refusal, missing resource, rate limit or another status. |
| `location`, `missingType`, `mediaType` | A success response carries an unexpected destination or lacks the required file type and encoding. |

A nonempty `Content-Disposition` stops the guest except for [verified stylesheets](#inline-stylesheet-disposition) and [verified external scripts](#inline-disposition-on-external-scripts). The [first diagnostic retest](../unfamiliar-site-sessions.md#response-diagnostic-retest) identified an inline directive. That category alone could not establish that the field was unique or free of parameters.

**Verification.** With cached dependencies run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='guest response|complete unambiguous public response|checked file can be delivered|never widen the first navigation|a fresh revision grant|first path stop' web/interactive.test.mjs web/browser.test.mjs web/changing-menu.test.mjs web/menu-data.test.mjs`.

- Exercise each rule, including conflicting failures and changed landing addresses. Check one-use authority and the absence of response markers in the result, private records and keyboard and Guidepup Virtual explanation.
- After an interrupted guest writes temporary storage, verify a new guest starts empty and can save the controlled journey. The ZIP must independently verify the full route and reject a refused status, redirect, newly introduced inline disposition or changed media type. Diagnostics remain outside the handoff, script, ZIP and run result.
- Compare earlier runner bytes and reopen previous approvals. Retain both the original interruption and the separate diagnostic visit.

### Stylesheet request stages

[#201](https://github.com/coryj627/a11yquest/issues/201) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) · [Pinned connection](../../../skills/a11yquest-playwright/scripts/public-guest.mjs)

**Decision.** Explain where an interactive guest stopped loading a stylesheet when no more specific cause is available. Keep the first unconfirmed instruction and the existing stop. Never infer the cause from elapsed time, request counts or another resource. In the [earlier comparison](../unfamiliar-site-sessions.md#script-loading-operation-retest), three different failures produced the same totals.

**Evidence.** Chromium stays offline. Playwright observes the browser request, while the host checks the address, makes the pinned connection and verifies the response. Track the stage within that single route. Only the first unverified stylesheet failure copies a fixed `stylesheetStage` value into the private visit result. Preserve the existing [path](#request-path-diagnostics), [response](#guest-response-diagnostics), [incomplete response](#guest-operation-diagnostics) and file restrictions. Cancellation and later failures cannot replace the first reason.

| Stage | Evidence available when the route stopped |
| --- | --- |
| `declaration` | A check against the original page failed before a stylesheet request could be sent. |
| `lookup` | The host could not finish looking up or validating the site address. This stylesheet request was unsent. |
| `connection` | The host could not establish the verified connection required before it can send this request. |
| `dispatch` | The host attempted the write. There is no confirmation that it finished. |
| `waiting` | Node reported the request’s local `finish` event before the failure. This cannot establish server receipt. Ignore a late finish after an error. |
| `reading` | A reply arrived, but the host could not finish reading it. |
| `verification` | A complete response reached the host, but the stylesheet check did not finish. |
| `delivery` | The checks passed. Playwright could not confirm delivery to Chromium. The effect on the page remains unknown. |
| `unknown` | No supported stage can be established. Leave dispatch uncertain. |

The description applies to the affected file only. Earlier requests may have reached the site. Keep addresses, file names, browser data and raw exceptions out of the diagnostic. Preserve the single-use decision, request and time limits, fresh storage, evaluation block and all action checks. No extra requests, waits, retries, site rules or execution permissions. The [generator](../../../skills/a11yquest-playwright/scripts/generate.mjs) omits the authoring observations. A separate ZIP run must still verify the files, controls and outcome in a fresh guest.

**Verification.** With cached packages run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='stylesheet stages|guest response diagnostics|cancelling a pending versioned|blocked guest response' web/interactive.test.mjs web/browser.test.mjs`.

- [Controlled guests](../../../web/interactive.test.mjs) distinguished preflight and response checks, lookup, connection, interrupted and completed local writes, stream failure, browser delivery and an unknown stage. Check both ordinary and versioned stylesheets. Overlapping failures preserved the first request’s stage. A script failure and cancellation carried no stylesheet stage.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) checked focus and the unsent, uncertain and locally completed write messages at 320 CSS pixels. An unverified load alone gives no evidence of a site action outside the journey.
- A later clean visit and independent ZIP carried no failed stage. Earlier approved runners retained identical bytes. Separate lookup, connection and browser delivery failures reproduced the earlier counts with distinct stages.
- In the [unchanged public visit](../unfamiliar-site-sessions.md#stylesheet-stage-retest), the earlier stylesheet failure did not recur. Its cause remains unknown. The first stop instead identified an [element insertion call](#script-loading-operations). [The insertion comparison](#script-insertion-evidence) explains why that evidence alone cannot identify the element.

### Guest operation diagnostics

[Issue #187](https://github.com/coryj627/a11yquest/issues/187) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) · [Chromium evidence](../../../skills/a11yquest-playwright/scripts/operation-diagnostic.mjs)

**Decision.** Explain the first operation that stopped the guest. A reason cannot authorize a request, script or action. The guest closes as before, spends its one visit decision and leaves the first unverified instruction visible. A later event cannot replace the first stop, including a [script source refusal](#script-source-diagnostics).

| Evidence | What the receipt can say |
|---|---|
| Playwright event or route | A new page, download, browser dialog, attached frame, worker, unexpected navigation or WebSocket triggered the guard. |
| Host check | A response was incomplete, the guest could not start in the expected state, the landing address changed, a transition or arrival failed its check, or the dialog restriction could not be set up. |
| Console message | A stop message or a service worker warning reached the guard. Page code can imitate either message. Neither identifies the cause on its own. |
| Chromium policy evidence | When a stop message arrives, report a separate enforced policy refusal if Chromium has already supplied one. The refusal proves that an operation was blocked. It cannot identify the author of the message or prove the two events share a cause. |

The private receipt uses a fixed `operationRule` and an optional `operationPolicy`. The host observes the existing guest through Playwright’s Chromium session and `Audits.issueAdded`. Keep only the first recognized enforced policy kind in the current observation. Ignore report-only events and exclusions from the existing guard. Clear the observation on navigation and after confirmation. If audits are unavailable, retain the original stop with no policy claim. Never save raw audit events, console text, file details, code or addresses in the diagnostic.

The [generator](../../../skills/a11yquest-playwright/scripts/generate.mjs) restores the original guard calls for standalone replay. The explanatory diagnostic stays local. Only a new approval that depends on [verified recovery](#blocked-dynamic-evaluation) requires Chromium policy evidence in the ZIP. A caught error or a plausible control provides no permission to proceed.

**Verification.** With cached dependencies run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='operation diagnostics|active operations|script source diagnostics' web/interactive.test.mjs web/browser.test.mjs web/script-media.test.mjs`.

- [Controlled guests](../../../web/interactive.test.mjs) distinguish browser events, incomplete responses, navigation checks, simulated messages and enforced policy refusals. Both `eval()` and `new Function()` produced the same refusal. A forged event and a guest without browser audits produced no policy claim.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) distinguish an unverified message from browser evidence and identify the first unconfirmed instruction. A fresh guest starts with empty storage. Its independent ZIP completes the original fixture and stops on added dynamic evaluation, a frame, a window request or a socket.
- Compare runner bytes and reopen earlier approvals. Keep [the public retest](../unfamiliar-site-sessions.md#guest-operation-retest) separate from synthetic and participant evidence.

### Blocked dynamic evaluation

The [current rule for new journeys](#recovery-after-distinct-evaluation-refusals) extends the original single-refusal rule below. Earlier approvals retain that rule.

[Issue #189](https://github.com/coryj627/a11yquest/issues/189) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Evidence check](../../../skills/a11yquest-playwright/scripts/blocked-evaluation.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) · [Receipt verification](../../../web/discovered.mjs)

**Original decision.** Keep dynamic evaluation blocked. On a new, signed-out interactive journey that starts with an explicitly named header navigation link, the guest can check that link after one verified refusal on the opening document. The existing visit decision covers these checks. The author sees the condition before the visit and the observed block before saving. Recovery applies only to the requested route. It says nothing about other features on the page.

**Before any author action**

1. Keep the sandbox, content security policy, script source checks, byte limits and network controls. Use the current Playwright Chromium session to observe the initial document. Chromium’s audit must report one enforced `script-src` refusal of type `kEvalViolation`. An audit alone cannot identify the event that triggered the guest guard.
2. Observe a trusted, enforced `securitypolicyviolation` for `eval` in the top document through a private Chromium world. Its reporting function is unavailable to site scripts. Require agreement on the source address and position after adjusting for zero-based audit coordinates. Match the source against a unique document or script response delivered by the guard. Bind the address, line, column and content digest into one SHA-256 value. Do not persist raw events, code, file names or coordinates.
3. Require the guest’s separate evaluation signal exactly once. More than one enforced report stops the visit even when one attempt may have triggered multiple policies. See [the report comparison](#comparing-evaluation-reports). A generic stop message always stops the guest. The signal cannot substitute for either browser record. Reject mismatches, repetition, conflicting active violations and attempts after setup. An error in a script still stops the visit. The existing exclusions for images, fonts, media and style attributes remain unchanged.
4. Remove the private observer from future documents and clear temporary source data before the first action. A clean visit with no refusal needs no recovery record. Otherwise all three observations must agree. Missing evidence or unavailable checks prevent recovery. Keep the ordinary restrictions on the destination and the script-free dialog step.

**Proof of the requested result.** Require a unique matching link in the requested header navigation, its permitted destination and verified arrival. Continue only through the remaining independently observed actions, including any named section, choice, dialog opening, dismissal and focus return. A visible link, a caught error or a page message cannot complete the journey.

**Approval and replay.** The private visit record binds the initial eligibility and, when used, the single refusal and its digest. The [standalone test](../../../skills/a11yquest-playwright/assets/journey.spec.mjs.in) requires fresh matching evidence before taking the first action. A missing refusal, changed location or changed source bytes stop that replay. Earlier approvals and visits without a verified refusal keep the original guard and do not gain the recovery path. The reader handoff carries the count only. The browser result does not establish screen reader behavior.

**Verification.** With cached dependencies run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='blocked evaluation recovery' web/interactive.test.mjs web/browser.test.mjs`.

- [Controlled browser cases](../../../web/interactive.test.mjs) compare a working header link with missing, ambiguous, unsafe and ineffective controls. An unrelated operation, fabricated signal, missing event, duplicate attempt or script failure must still stop. Check isolation, one-use authorization, all five actions and independent ZIP replay, including changed controls, code and arrival.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) check the visit limit, interruption, plan review and separate run decision. Compare earlier runner bytes and reopen pre-change approvals. Keep the [public retest](../unfamiliar-site-sessions.md#blocked-evaluation-retest) separate from these controls and the pending human check.

### Comparing evaluation reports

**Decision for [#193](https://github.com/coryj627/a11yquest/issues/193).** The comparison retained the stop at the second enforced report. See the [subsequent recovery decision](#recovery-after-distinct-evaluation-refusals). Two different verified positions distinguish the reports. A repeated position cannot establish whether the browser blocked one call or several. Neither result establishes that the page recovered. The [author explanation](../web-authoring.md#explore-a-new-site) describes what the browser could verify and identifies the first unconfirmed instruction.

**Controlled comparison.** The [offline experiment](../../../references/evaluation/evaluation-reports.test.mjs) used fresh contexts with the guest’s restriction on dynamic evaluation. It observed both Chromium audits and trusted events from an isolated world, including events that can arrive after the real guest stops. The test compared the policy text in memory. The table counts only enforced observations.

| Controlled input | Audits | Trusted events | Reported positions |
| --- | ---: | ---: | ---: |
| One call under the host rule | 1 | 1 | 1 |
| Two calls from a loop under the host rule | 2 | 2 | 1 |
| Two calls from different positions | 2 | 2 | 2 |
| One call under the host and a different page rule | 2 | 2 | 1 |
| One call with two identical extra page rules | 3 | 3 | 1 |
| One call with an extra report-only rule | 1 | 1 | 1 |

Different policy text distinguished overlapping rules in the controlled case. The report-only rule produced a separate advisory audit and event. In a second pair the response headers, document and script bytes were identical. One fixture input added an identical copy of the host policy at runtime and made one call. The other made two calls at the same position under the host alone. Both produced two enforced audits and two trusted events with matching policy text at one position. The same ambiguity held for blocked string timers. No dynamic code ran.

Pausing on exceptions in the offline experiment separated one caught evaluation error from two. A page could also throw an unrelated evaluation error, and neither blocked timer case produced such a pause. The guest never pauses for this check. These signals cannot reliably count attempts.

**Guest evidence.** The [existing source observer](../../../skills/a11yquest-playwright/scripts/script-initiator.mjs) compares the first two enforced evaluation audits available at the stop. Each point must be in range for a parsed script in the document’s default context. Match its identity, address and source digest to the original inline text or external bytes delivered on the same frame and loader. An external delivery can reach Playwright before the browser reports its request. Keep both observations separately within the existing limits and require a unique match by the browser response.

Return only “same” for one verified script and point, “different” for different verified addresses or coordinates, or “unknown” when the evidence is incomplete or ambiguous. Clear temporary evidence with the document. Never wait for more reports, combine them, change the site policy or grant another attempt. The [single refusal checks](#blocked-dynamic-evaluation), guest isolation, one-use permission and independent ZIP replay remain unchanged. The comparison is absent from generated runners and approvals.

**Verification.** With cached dependencies run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='evaluation reports|blocked evaluation recovery|guest operation diagnostics|script initiator|script source diagnostics|explain inline script' web/interactive.test.mjs web/script-media.test.mjs web/browser.test.mjs references/evaluation/evaluation-reports.test.mjs`.

- [Source checks](../../../web/script-media.test.mjs) cover both notification orders, missing evidence, conflicts, changed bytes and stale documents.
- [Fresh guests and ZIPs](../../../web/interactive.test.mjs) check the stop, spent permission and replay rejection when the same document gains a second enforced rule. [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) check the explanation and first unconfirmed instruction.
- The [separate public retest](../unfamiliar-site-sessions.md#evaluation-report-retest) found different verified positions. The [milestone plan](../unfamiliar-site-authoring.md#delivery-order) tracks the [bounded recovery check](#recovery-after-distinct-evaluation-refusals) in [#195](https://github.com/coryj627/a11yquest/issues/195). Matching or uncertain reports remain unresolved.

### Recovery after distinct evaluation refusals

[#195](https://github.com/coryj627/a11yquest/issues/195) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Guard](../../../skills/a11yquest-playwright/scripts/blocked-evaluation.mjs) · [Source verification](../../../skills/a11yquest-playwright/scripts/script-initiator.mjs)

**Decision.** A new, signed-out interactive journey that begins with a named header navigation link may check that link after at most two verified refusals at distinct positions on the starting document. The limit applies to enforced reports. Dynamic evaluation stays blocked throughout the journey. The guest stops on a third report, a repeated position, or any uncertainty. Revisions, later pages and other starting actions gain no recovery permission. Keep the existing site and host restrictions, script-free dialog step, one-use permission, fresh storage, script error handling, network controls and action checks.

**Why two.** Two is the smallest increase that covers the [previous observation](../unfamiliar-site-sessions.md#evaluation-report-retest). Before changing the guard, an offline probe compared Chromium audits, trusted events and the exact guest warning. Counting every console warning included an unrelated warning even on a clean page. With the specific warning, the clean page produced zero of each signal. One call produced one of each. Two different positions produced two of each in matching order. A loop and overlapping policies produced the same counts at one position. Three positions produced three of each. The [controlled comparison](#comparing-evaluation-reports) rules out combining matching reports. The limit sets the most evidence the guest may accept. It makes no claim about the total number of attempts.

**Before the first requested action**

1. Use the existing Chromium session and separate browser records. The Playwright API alone supplies no identifier linking a refusal to its parsed script and delivered bytes. For each enforced `script-src` evaluation audit, check the exact position against the parsed script in the default context, the current frame and document loader, and the unique verified response. Compare the original inline range or external script bytes with the browser’s source digest. A renamed source, missing match or ambiguous delivery stops the visit.
2. Match each audit with a trusted, enforced evaluation event in the isolated top-document world. Convert the audit’s zero-based line and column to the event’s one-based coordinates. Require a separate guard warning with this guest’s random marker and the next ordinal. Both audits can arrive before either event. Keep each stream in order and require one match in every stream for each refusal. A page message alone cannot authorize recovery.
3. Before acting, remove the isolated observer from future documents, recheck source identities, require complete evidence and clear temporary records. Stop on missing, extra, conflicting, out-of-order or late evidence. Keep the previous exclusions for passive resource reports. With no refusal, record no recovery permission.
4. Independently verify the unique requested link in the header, the permitted destination and actual arrival. Check every later step including the final result. A verified refusal cannot establish that the page works.

**Review and replay.** The [original receipt](../../../web/discovered.mjs) recorded policy version 2. [New visits use version 3](#matching-delayed-evaluation-reports). Both record, when applicable, one or two distinct ordered digests. Each binds the source address, line, column, delivered bytes and the combined security policy header applied to the starting document. Raw details stay out of the receipt and ZIP. The author sees the limit before the visit and the count before saving. The reader handoff receives only the count. Each separately authorized [standalone run](../../../skills/a11yquest-playwright/scripts/generate.mjs) collects new evidence and requires the exact sequence before checking the requested route. The [original observer](../../../skills/a11yquest-playwright/assets/blocked-evaluation-v1.mjs.in) is retained only to reproduce earlier single-refusal approvals byte for byte.

**Verification.** With cached dependencies run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='evaluation reports|blocked evaluation recovery|guest operation diagnostics|script initiator|script source diagnostics' web/interactive.test.mjs web/script-media.test.mjs web/browser.test.mjs references/evaluation/evaluation-reports.test.mjs`.

- [Controlled guests and ZIPs](../../../web/interactive.test.mjs) verified the two destinations, selection, dialog opening, dismissal and focus return after either one or two refusals. The paired observations took 532 ms and 739 ms of guest browser work respectively, including the five actions. These single measurements do not estimate overhead. Twelve changed ZIP runs stopped for each version. Earlier approvals retained their original restrictions.
- With identical external script bytes, a fresh ZIP succeeded in the approved order. Reversed, missing, substituted, repeated, additional and absent positions each stopped replay. Changing the starting security policy with both calls intact also stopped replay. [Source tests](../../../web/script-media.test.mjs) reject incomplete, conflicting and stale evidence.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) checked the limit, first unconfirmed instruction, saved count and separate run decision. The [unchanged public retest](../unfamiliar-site-sessions.md#distinct-refusal-retest) stopped before the guest established recovery. [#197](https://github.com/coryj627/a11yquest/issues/197) tracks the separate script source question.

### Matching delayed evaluation reports

[#205](https://github.com/coryj627/a11yquest/issues/205) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Observer](../../../skills/a11yquest-playwright/scripts/blocked-evaluation.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs)

**Decision.** Keep dynamic evaluation blocked. A new header journey may wait once for up to 100 ms for the notifications belonging to one or two [already verified browser audits](#recovery-after-distinct-evaluation-refusals). The existing journey deadline and cancellation still apply. The guest cannot wait for a new audit, retry the page or act before the checks finish.

**Why wait.** Chromium can report a block through its audit session before the trusted event and the guest warning reach the host. Page load does not guarantee that all three have arrived. The earlier [incomplete result](../unfamiliar-site-sessions.md#script-insertion-retest) could not identify the missing notification. On isolated pages we held real notifications until the next turn of the event loop. The previous check stopped in all six delayed cases and all six cases with missing evidence. The new check distinguished them. The 100 ms cap is a conservative local limit for receiving notifications. The experiment does not establish a universal delivery time.

**Before the first action**

1. At the existing cutoff, remove the observer for future documents and close admission to new audits. Recheck the identity and location of each script. Replay must already have the entire approved sequence. Reject an unpaired notification, a missing audit on replay or an additional audit. Skip the wait when all counts agree.
2. If a verified audit lacks a matching event, guest signal or both, keep the existing listeners active for just those outstanding matches. Use one promise with a monotonic deadline. Only receipt of all matching notifications can complete it successfully. Time passing, cancellation and page closure cannot. A partial match never restarts the clock.
3. Require the original source, policy, coordinates, order and per-visit signal key. Reject a conflict, fabrication, repeat, excess or late report. During the wait, stop a new request before dispatch or withhold an arriving script or stylesheet before delivery. Preserve the first stop. Recheck source identities before releasing the pending observations. Clear temporary evidence, timer and abort listener.
4. On success, verify the named header link, destination and every later action and arrival independently. Preserve script errors, [source restrictions](#script-insertion-evidence), script-free steps, session isolation, one-use grants and all network and time limits.

**What authors see.** A delayed report means the missing notifications arrived and were verified. At the deadline the explanation names the browser notification, guest notification or both still missing. It cannot establish whether a report would ever arrive. Unmatched reports stop immediately. Keep diagnostics separate from the approved plan, handoff and ZIP. Do not expose the underlying site, script, code position, signal key or digest.

**Compatibility.** New receipts use policy version 3. Only plans with a verified refusal carry the version and ordered digests into [replay](../../../skills/a11yquest-playwright/scripts/generate.mjs). A fresh replay matches its own evidence, regardless of which notifications arrived late during authoring. Previous approvals retain their exact [version 2 observer](../../../skills/a11yquest-playwright/assets/blocked-evaluation-v2.mjs.in) or [version 1 observer](../../../skills/a11yquest-playwright/assets/blocked-evaluation-v1.mjs.in). A clean approval grants no recovery.

**Verification.** With cached packages run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='blocked evaluation|missing guest notification|evaluation reports|script initiator observation|direct import and blocked|script insertion' web/interactive.test.mjs web/script-media.test.mjs web/browser.test.mjs`.

- [Isolated Chromium tests](../../../web/interactive.test.mjs) held each stream separately and both together, for one and two distinct refusals. Six delayed combinations completed the check. Six missing combinations stopped before acting. Each sent just the original document request. Separate tests stopped a new request and a pending delivery. Ordered event tests rejected cancellation, late audits, stale sources, mismatched and reordered notifications.
- Fresh ZIPs verified both destinations, selection, opening and dismissal after one or two blocked evaluations. Changing or removing evidence, suppressing the guest warning, reversing the order or changing a control stopped replay. Older approvals reopened with their original scope.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) identified a missing guest notification and the first unconfirmed action. The [unchanged public visit](../unfamiliar-site-sessions.md#evaluation-synchronization-retest) recorded no delay.

### Inline stylesheet disposition

[#179](https://github.com/coryj627/a11yquest/issues/179) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Response checks](../../../skills/a11yquest-playwright/scripts/inline-styles.mjs) · [Guest and replay tests](../../../web/interactive.test.mjs)

**Decision.** An interactive guest can use a stylesheet with one `Content-Disposition: inline` field, ignoring case. The only supported parameter is [one matching CSS filename](#matching-stylesheet-filenames). This grants no new address, file type or action. The request must already be allowed. Confirm the link against the original document using the existing offline, scriptless HTML parser. A link added by a site script alone is insufficient. Keep all previous version, display setting, address and omission checks.

**Before delivery.** Use Node’s `headersDistinct` to check a single disposition and a single content type against the ordinary header values. Ordinary lookups can hide repeated fields. Require a complete 200 response, the existing CSS type and charset checks, no redirect, refresh or content encoding and the usual byte limits. Stop on absent evidence, duplicate fields, conflicting values, malformed instructions, unsupported parameters or attachments. Only the checked bytes and existing safe headers reach Chromium. The guest never forwards the disposition or enables downloads. Other resources retain their rules.

**Replay.** The response determines whether the page needs the extra checks. For each affected document, save digests of every loaded stylesheet address, media type and body, with distinct markers for bare inline and inline with a matching filename. The host checks the approved address set before dispatch on that document. The standalone runner verifies each response before delivery and checks the set again before accepting the page. A changed or missing file, a duplicate, an added file or a changed disposition interrupts replay. No raw file handling field or stylesheet address is needed in the record. Earlier approvals keep their original script bytes and restrictions.

**Verification.** With cached dependencies run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='stylesheet filename|inline stylesheet|guest response|a declared stylesheet|operator CSS' web/interactive.test.mjs web/browser.test.mjs`.

- Check that Chromium receives the stylesheet with sniffing disabled, without a disposition or cookies. Verify the actual checkbox exposed by the style, the fresh guest state and a single-use decision. Cover ordinary, versioned and operator-reviewed files.
- Review the keyboard and Guidepup Virtual explanations on both outcomes. Reopen the approval and install the ZIP independently. Verify the destination and checkbox again. Change the files, instructions, document or visible control and require a stop.
- Keep the [earlier public retest](../unfamiliar-site-sessions.md#inline-stylesheet-retest) and [new attempt](../unfamiliar-site-sessions.md#stylesheet-filename-retest) separate from controlled outcomes.

### Matching stylesheet filenames

[#181](https://github.com/coryj627/a11yquest/issues/181) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Shared response checks](../../../skills/a11yquest-playwright/scripts/inline-disposition.mjs) · [Runner generator](../../../skills/a11yquest-playwright/scripts/generate.mjs)

**Decision.** On an [eligible inline stylesheet](#inline-stylesheet-disposition), accept one `filename` parameter only when it repeats the last path component of the authorized URL exactly, including case. Ignore the query when comparing the filename. Keep checking the full address, including any query, under the existing request policy. The parameter can never supply an address, path or download name.

- The directive and parameter name ignore case. Allow spaces or horizontal tabs around the separator and equals sign. Accept a plain token or a pair of double quotes around the same token.
- Require a CSS basename of at most 128 ASCII characters. Each dot-separated part must contain at least one letter, digit, underscore or hyphen, with no other characters. The extension must be `.css`, ignoring case. Do not decode escapes, encoded text or paths.
- Stop on an empty, repeated, extended, mismatched or additional parameter, a list of directives, or missing or conflicting field evidence. A single filename cannot override the media type, file size, URL, original document declaration or execution policy. Do not forward or persist the field.

**Parsing.** Node’s `headersDistinct` checks the field count. In a local comparison, `util.MIMEType` rejected a disposition as a media type. With a synthetic media type prefix its parameter map reported one entry for both a valid value and a duplicate. The guard instead matches the entire restricted instruction against the original field, then compares the literal name with the already parsed URL.

**Replay.** For this form only, bind the exact field value received from Node to the existing digest of the CSS media type and bytes. Store a marked digest. Even a change of quoting or removal of the parameter requires a new review. Earlier scripts keep their original bytes and continue to reject the new form. The browser must still verify the controls and outcomes independently.

**Verification.** Run the [guest and ZIP checks](#inline-stylesheet-disposition) above. On an unrelated two-page journey, the checkbox depended on the stylesheet. Fresh guests and a clean ZIP verified the requested destination and checkbox. Nine altered ZIP runs stopped. Check that the local record, reader handoff, ZIP and run result exclude the filename and field value. Confirm a mismatch is explained by keyboard and Guidepup Virtual without disclosing either name. The [public retest](../unfamiliar-site-sessions.md#stylesheet-filename-retest) reached a separate script restriction tracked in [#183](https://github.com/coryj627/a11yquest/issues/183).

### Blocked background reads

[Issue #136](https://github.com/coryj627/a11yquest/issues/136) · [Shared guard](../../../skills/a11yquest-playwright/scripts/setup-fetch.mjs) · [Browser and ZIP tests](../../../web/setup-fetch.test.mjs) · [Combined journey](../../../web/interactive.test.mjs)

**Decision.** Keep the background request off the network. On a synthetic starting page the earlier guard stopped before a checkbox appeared. With a real local denial, the page's own rejection handler revealed the checkbox. The browser verified the change and a clean ZIP replay repeated it. A missing control, ambiguous target or ineffective click still interrupted the journey. The result describes what the guest could do in this limited view. It cannot establish that the normal page has identical content.

1. Include this behavior in the single guest decision. Except for a [static](#operator-reviewed-menu-file) or [changing](#changing-menu-data) menu file under operator review, new interactive visits can continue after denying distinct main-frame `fetch` GETs with queries during initial setup only. Check the landing origin, method, request type, path, credentials, length and absence of a body or redirect. Count each denial against the 64 attempts, including pages, scripts and styles. A duplicate address, unexpected navigation, later page or action-triggered request stops the visit. There is no new rule for sending parameters.
2. Use [Playwright route abort](https://playwright.dev/docs/api/class-route#route-abort) before host lookup. Supply no response. Check the matching [request failure](https://playwright.dev/docs/api/class-request#request-failure) for a client block. A route may arrive just after load, so close eligibility on the next rendering turn, before the first observation. Wait for all matching failures and allow another rendering turn for handlers. Keep the visit deadline and cancellation active throughout. A late request fails closed.
3. Require the page to handle rejection. Listen for [unhandled rejections](https://developer.mozilla.org/en-US/docs/Web/API/Window/unhandledrejection_event) from document start and retain the existing script failure checks. A page that cancels the browser's default report or changes console logging cannot use that to conceal an unhandled rejection in the tested cases. No error text goes into evidence. Continue only with independent checks of the requested controls, actions, effects and stopping point. A handler may discard an error, so successful verification says nothing about unrequested content.
4. Show the number blocked when reviewing the outcome, run and export. Store a sorted set of address digests in the private receipt and generated runner. Retain only the count in the reader handoff. Keep raw addresses and parameters out of these artifacts. Digests are comparison data and may be guessable. Keep the ZIP private. A separately authorized replay must block the identical set before the first action. Arrival order may vary. Added, missing, changed or repeated requests interrupt replay. An earlier approval or a journey without these denials retains its stricter runner.

**Verification.** Use synthetic pages with optional and required data. Check that no denied address reaches the host, even on cancellation or a changed replay. Cover duplicate requests, extra origins, authorization headers, unsafe paths, POST, XHR, action handlers, later pages, the shared limit and suppressed error reports. Two denials in reverse order passed an independent replay. The five-action navigation and filter example also passed a clean ZIP install with a blocked stylesheet and a legacy script. Keyboard and Guidepup Virtual review disclosed the limitation at the existing decisions. Fifteen earlier runner variants retained identical bytes and a pre-change approval reopened.

**XHR needs separate evidence.** See the [single-filter rule](#one-filter-after-a-denied-xmlhttprequest) and [menu rule](#verifying-a-menu-after-a-denied-xmlhttprequest). Asynchronous [XMLHttpRequest failures](https://xhr.spec.whatwg.org/#request-error-steps) use events. On isolated pages, a denied XHR with a handler and another without one both left a usable checkbox and reported neither a page exception nor an unhandled promise rejection. Only the handler displayed the fallback. The [recovery comparison](#xmlhttprequest-recovery) tested whether observing the handler itself could close that gap.

### XMLHttpRequest recovery

[Issue #138](https://github.com/coryj627/a11yquest/issues/138) · [Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Browser comparison and ZIP tests](../../../web/xhr.test.mjs) · [Author guide](../web-authoring.md#explore-a-new-site)

**Decision in #138.** Stop on XMLHttpRequest (XHR) without independent evidence of the affected result. The later [#147 filter evaluation](#one-filter-after-a-denied-xmlhttprequest) and [#149 menu evaluation](#verifying-a-menu-after-a-denied-xmlhttprequest) cover two narrow cases. The browser can establish that it blocked a request and that a page callback ran. Neither proves that the page restored the data needed by a control. An asynchronous XHR with no handler also has no equivalent of an unhandled promise rejection. Keep the existing `fetch` rule separate. Its checks establish the observed steps in a limited view and cannot certify the completeness of unrelated data.

**Comparison.** On each offline synthetic page, hold the XHR while checking that the scoped checkbox is disabled. [Abort the request locally](https://playwright.dev/docs/api/class-route#route-abort) and require the [matching client-block failure](https://playwright.dev/docs/api/class-request#request-failure). Supply no response. In the comparison only, observe native listener dispatch through a [Chromium session](https://playwright.dev/docs/api/class-cdpsession). Use the same accessible target, input and checked-state checks as guest replay. Compare the visible results with the known contents of the synthetic list. That last check is an independent reference for this experiment. It is unavailable for a general checkbox instruction.

| Page behavior on failure | Checkbox verified | List filtered correctly |
|---|---|---|
| Error callback with local data | Yes | Yes |
| Same error callback with an empty index | Yes | No |
| Ready-state callback with local data | Yes | Yes |
| Load-end cleanup with an empty index | Yes | No |
| No handler | Remained disabled | Unavailable |

Both error cases received a trusted event, announced the same offline status and enabled the checkbox. One filtered the two rows down to the expected row. The other left both rows visible. The pair behaved the same way without debugger pauses. None of the cases raised a page exception or an unhandled promise rejection. Requiring an error callback would accept the broken filter and miss the working ready-state fallback. Reconsider continuation only with independent evidence of the affected result that can also be verified on replay.

**Enforcement and verification in #138.** The guest guard stopped before forwarding an XHR, including during setup, on a later page and after a user action. The authoring receipt identifies same-origin XHR reads by type only. The author sees why the visit stopped and which step is unconfirmed. Earlier requests may already have reached the site. Do not attach a debugger to guest visits, export call frames, expose request addresses or introduce a second permission.

- Test handled and unhandled reads, a preceding blocked `fetch`, another origin, POST and cancellation while the initiating script is pending. Check host lookups, dispatch counts, spent grants and absence of a save. Verify the stop by keyboard and Guidepup Virtual at 320 CSS pixels.
- Replay a saved link and checkbox from a freshly installed ZIP. Keep the exported contents identical while changing only the synthetic site. The original completed. Changing a blocked `fetch` to XHR at the same address, adding a handled XHR, requesting data on arrival or checking the box with an XHR stopped replay. An ineffective checkbox also failed verification with no network change.
- Preserve earlier runner diagnostics and exact approved bytes. Seventeen previous variants matched and a prior saved approval with a blocked `fetch` reopened.

### One filter after a denied XMLHttpRequest

[Issue #147](https://github.com/coryj627/a11yquest/issues/147) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Shared guard](../../../skills/a11yquest-playwright/scripts/setup-fetch.mjs) · [Membership and replay tests](../../../web/filter-evidence.test.mjs)

**Decision.** Keep every XHR off the network. A new interactive guest journey with exactly one requested filter on the opening page can continue provisionally after one locally denied XHR. For example, “Filter by Woodland” requires independent evidence of which trails remain. “Check the Woodland checkbox” can succeed on selection alone, so a setup XHR still stops that journey. An action on a later page cannot demonstrate that the opening page had the information it needed. This filter rule excludes revisions, multi-action journeys and restricted visits.

1. Use the existing single guest decision, empty disposable context, main frame and landing origin. Apply the [setup checks](#blocked-background-reads) to one GET with a query. It counts against the shared limit of 64 attempts. Abort it before forwarding and verify the matching client-block failure. The setup window closes before observation. Reject another XHR, a repeated address across either request type, a later request, unsafe paths, authorization headers, unexpected methods, body, redirect, script errors and all other scope violations. Supply no response and suppress no errors.
2. Establish the requested checkbox, a stable set of visible items and the exact matching subset **before** selecting. Use the [explicitly linked list](#visible-filter-results) or a [separately reviewed suggestion](ai-context.md#filter-suggestions-in-guest-authoring). The blocked request grants no permission to share. Only the browser can establish membership. Reject missing evidence before selection and any incorrect subset after selection. Keep the proposed meaning visible for author review.
3. Show the limitation before the visit and again at review, run and export. The comparison covers only the items visible before selection. An incomplete starting list can produce an exact match. This establishes neither recovery of missing data nor the correctness of a catalogue. A successful callback, a checked box or the right count alone is insufficient.
4. Bind policy version 1 to the authoring receipts. When an XHR was denied, identify its address digest within the complete denial set. Keep raw addresses, parameters, item identities and storage out of the handoff and ZIP. The handoff reports the total and the XHR count within it. Keep the ZIP private because addresses may be guessable from digests.
5. For independently authorized replay, start empty, block the exact set and check which address was requested through XHR before acting. Require a fresh baseline and the exact matching result without AI. Preserve the stop on a new XHR for earlier approvals and plans that had no XHR.

**Verification.** Use `node --test web/xhr.test.mjs web/filter-evidence.test.mjs web/provider.test.mjs web/browser.test.mjs`. Set `A11YQUEST_VERIFY_INSTALL=1` with dependencies cached for clean offline installs. The tests use synthetic documents and a controlled provider.

| Observation | Outcome |
|---|---|
| Same denied request and handler, functioning or broken filter | The working filter completed. An unchanged list and a wrong subset of the right size stopped. |
| Missing relationship or all items matching | Stopped before selection. |
| Storage written on one guest visit | The next guest and independent ZIP started empty. |
| Explicit list and suggested field, each replayed against a new catalogue | Both ZIPs completed with zero model calls. |
| Seven changes to the explicitly linked example | The same ZIP stopped on removal, query drift, type substitution, exchanged types, unchanged results, wrong items or a request on selection. |
| Keyboard and Guidepup Virtual at 320 CSS pixels with forced colors | The coverage limit was available at the existing visit, review, run and export decisions. |

The [author-selected journey](#author-selected-case) includes navigation and ends with a checkbox instruction. The single-filter rule left its first interruption in place. No new public visit, live AI request or independent author session was part of this evaluation.

### Verifying a menu after a denied XMLHttpRequest

[Issue #149](https://github.com/coryj627/a11yquest/issues/149) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Shared menu checks](../../../skills/a11yquest-playwright/scripts/menu-evidence.mjs) · [Exploration and replay tests](../../../web/interactive.test.mjs)

**Decision.** A newly exposed menu section, its requested link and a verified arrival are sufficient to continue this specific journey after one eligible setup XHR is blocked. Focus and a successful arrival alone also pass on a menu that was already open. The browser must observe the change on the opening page. It cannot infer that every menu item loaded or that an error handler restored the site.

1. Derive the check from the first two requested actions in a new interactive guest journey. The author names an opener in the top navigation and a link under a named section. Preserve focus, hover or activation of an expanding button. Never click a navigation link to open a menu. Revisions, unscoped steps and later menus cannot enable this rule.
2. Use the existing guest decision and [setup limits](#blocked-background-reads). Block the request locally and confirm its failure before observation. Keep the path restrictions with the [narrow shopping bag rule](#blocking-a-shopping-bag-request-during-menu-setup) below. A repeated address, second XHR, request during an action or on the destination page, script error or any other boundary violation still stops the visit. The rule supplies no response and authorizes no additional traffic.
3. Before acting, require a unique navigation landmark and verify that neither the requested section nor the link is exposed there. After the interaction, verify its effect and one visible named region or group containing the unique, enabled link in that same navigation. Check any declared expansion state and controlled panel. Use Playwright roles to find the controls and compare the actual elements again immediately before following the link. Locators alone can silently resolve to replacements.
4. Require the exact observed link address and a newly seen, visible, unique level-one heading matching the link. It must be in the main landmark when present and outside navigation, banners, complementary content and page footers. Continue only after arrival. Verify remaining steps under their own rules. A final checkbox alone establishes only selection.
5. The original menu rule used XHR policy 2. Policy 3 adds the shopping bag case below. Only an actual denial adds the XHR requirement to the saved script. [Bounded menu opening](#bounded-menu-opening) can also check a closed menu on an ordinary page. Show the coverage limit at visit review, plan review, run and export. Keep the denied address and storage out of the handoff and ZIP. Retain the request digest and its type for replay. As with the filter rule, keep the ZIP private.
6. A separately authorized run starts with empty storage, blocks the same addresses, checks which one used XHR and repeats the observations without AI. Earlier approvals retain their original scripts and permissions.

**Verification.** Run `node --test web/interactive.test.mjs web/xhr.test.mjs web/browser.test.mjs`. Use `A11YQUEST_VERIFY_INSTALL=1` with cached dependencies for independent offline installs.

| Synthetic comparison | Outcome |
|---|---|
| Focus, hover and expanding button | Each opened the requested section and reached the article. Focusing a link did not follow it. |
| Already visible, missing, unrelated, duplicate, transparent or contradictory controls | Stopped before following the link. A later page could not excuse missing evidence. |
| Two denied setup fetches and one XHR | A valid arrival completed. A matching heading confined to the banner stopped. |
| Five actions across two documents, with temporary storage required across pages | A fresh guest and an independently installed ZIP completed. Each started empty, sent two document requests and made zero model calls. |
| Twelve changes with the same ZIP | All stopped. Changes covered a missing, changed or retyped XHR, pre-opened or inert menu, moved section, changed link, wrong heading, navigation or banner heading, later XHR and ineffective final checkbox. |
| Keyboard and Guidepup Virtual | The limitation appeared at the four existing decisions. No additional approval was needed. |
| Prior approvals | Twenty-six earlier script variants kept identical bytes. A saved journey reopened with its original scope. |

The [separate public reassessment](#author-selected-case) stopped before reaching the menu. The synthetic result does not establish independent author completion.

### Blocking a shopping bag request during menu setup

[Issue #153](https://github.com/coryj627/a11yquest/issues/153) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Shared request guard](../../../skills/a11yquest-playwright/scripts/setup-fetch.mjs) · [Menu and ZIP checks](../../../web/interactive.test.mjs)

**Decision.** Keep the shopping bag request off the network. A new guest journey beginning with the [requested menu pair](#verifying-a-menu-after-a-denied-xmlhttprequest) can continue provisionally after the browser confirms this local block. The rule covers a page loading its own background data. It grants no permission to interact with a shopping bag. Neither the address nor a successful menu check establishes the purpose of that request or the state of the bag.

1. Derive XHR policy 3 from the author's first two instructions under the single guest decision. Revisions, single filters, unscoped links and later menus cannot enable the exception. Keep the main-frame, same-origin GET, query, exact address, credential, body, redirect, time, size and request limits. Check the public base address first. An ordinary Fetch request cannot use this exception.
2. Only during setup, identify one whole shopping term (`bag`, `cart` or `basket`) in the normalized path. Ignore query words for classification. Removing that term for the check must leave no other protected action or second shopping term. Also stop on explicit change terms such as add, update and clear. Never rewrite or send the address. Keep protected control names and visits to protected destinations blocked. Reject a protected section or control ancestor when the bag request was withheld.
3. Use the [local denial checks](#blocked-background-reads). Confirm the exact browser failure before observation. Provide no response. The bag request uses the existing one-XHR allowance. A second XHR, a duplicate, a late or action-triggered request, or a script failure still stops the visit.
4. Require a closed starting menu, the requested opening action, a newly exposed named section and unique link in the same navigation, unchanged controls at dispatch, exact address and identifying content heading. Verify all remaining steps. A failure cannot produce an approval. Show the limitation at the existing visit, plan, run and export decisions.
5. Record one blocked bag request within the XHR and total counts. Keep the raw address, query and temporary storage out of the reader handoff and ZIP. Only an actual verified denial adds this rule to the standalone script. A separately authorized replay starts empty and must block the exact address set, match the XHR digest and shopping classification, and repeat the menu and arrival checks independently. Prior approvals keep their original scripts.

**Verification.** Run `node --test web/interactive.test.mjs web/setup-fetch.test.mjs web/browser.test.mjs`. Set `A11YQUEST_VERIFY_INSTALL=1` with cached dependencies for clean offline ZIP installs.

| Synthetic check | Result |
|---|---|
| Working menu with an opener disabled until the browser reports a local failure | The original guard stopped during setup. With the new rule a fresh guest and a clean ZIP completed all five actions, sending only two documents. Storage persisted across the pages and started empty in each new guest. |
| Ordinary and shopping bag ZIPs against fourteen changes each | Both stopped on missing or changed requests, swapped categories or request types, broken menus, incorrect arrival evidence, unexpected traffic and an ineffective final checkbox. |
| Mixed protected paths, request on another origin, POST, authorization header, repeated XHR or cancellation | No protected request reached the host. No approval was available. |
| Identical focus links differing only in destination | The ordinary link received focus and opened the menu. A purchase term in the destination stopped the guest before focus in #153. See the [subsequent evaluation](#focus-and-hover-on-protected-links). |
| Keyboard and Guidepup Virtual | The automated checks found the warning at the existing decisions and verified the notice about missing or stale bag content. |
| Prior approvals | Twenty-seven script variants retained identical bytes. A saved approval reopened with its original permissions. |

The [public reassessment](#author-selected-case) reached the first observation. It did not verify menu opening or independent author completion.

### Focus and hover on protected links

[Issue #155](https://github.com/coryj627/a11yquest/issues/155) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Action checks](../../../skills/a11yquest-playwright/scripts/interactive-actions.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) · [Replay tests](../../../web/interactive.test.mjs)

**Decision.** A neutral link may reveal a menu even when following its address would be a protected action. Under the existing guest decision, accept only an explicit focus or hover. Use the address to verify the link's identity. Never authorize the address as a destination, click the opener or substitute hover for focus.

1. Require one enabled link in the requested scope. Check the control and ancestor names, author prohibitions, public address rules, landing origin, exact address and native link attributes. A private or cross-site address, query, download, ping or new window remains ineligible. A request to follow a protected address still stops before dispatch.
2. Bind the guard to the same element handle used for the action. Playwright can move focus or the pointer, but a page handler can call `click()` even when navigation is canceled. Install capture listeners before site scripts. From the protected action through the rest of that document, cancel scripted click and auxiliary click events and clicks on protected elements. Stop the guest on these events. Independently block routed requests before dispatch until a separately requested, verified link arms its exact document navigation. Keep the original address, method, script, form and storage limits.
3. Verify focus on the exact element or a trusted pointer movement and hit test. Check the link and unchanged page again. After a blocked setup XHR, still require [independent proof of the menu, scoped link and arrival](#verifying-a-menu-after-a-denied-xmlhttprequest). A successful movement alone cannot confirm the menu. The later [bounded wait](#bounded-menu-opening) preserves the requested action.
4. Reconstruct the action and protected address from the private observations. The review explains that the link stays unopened. Keep its address in the private replay binding and out of the reader handoff. The compiler rejects conflicting activation or destination data. A new grant and empty guest must repeat the checks in the standalone ZIP. Existing scripts keep their reviewed bytes.

**Verification.** Run `node --test --test-name-pattern='protected destination|keyboard and Virtual explain the menu' web/interactive.test.mjs web/browser.test.mjs`. Use `A11YQUEST_VERIFY_INSTALL=1` with cached dependencies for clean offline ZIP installs.

| Controlled comparison | Result |
|---|---|
| Focus and hover with a locally denied shopping bag XHR | Each guest and fresh ZIP completed five actions with two documents and zero model calls. Storage started empty and survived the permitted page change. |
| Same two ZIPs against five changes each | Both stopped on a changed address, a window target added during the action, a scripted click with canceled navigation, premature navigation to the intended next page and a script request. Only the starting document was sent. |
| Focus without a background denial | The guest and ZIP verified focus alone. A later request to follow that link stopped before activation. |
| Keyboard and Guidepup Virtual | The visit limits explained the distinction. Plan review identified the unopened link without displaying its address. |
| Compatibility | Twenty-eight earlier script variants matched byte for byte. Two saved approvals reopened with their original permissions. |

See the [separate public checks](#author-selected-case) for the remaining menu question.

### Bounded menu opening

[Issue #157](https://github.com/coryj627/a11yquest/issues/157) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Shared menu checks](../../../skills/a11yquest-playwright/scripts/menu-evidence.mjs) · [Browser and ZIP comparisons](../../../web/interactive.test.mjs)

**Decision.** A verified movement can precede the menu’s appearance. Wait once for the named section and link in the original navigation. The browser must still verify that the menu opened before following the link.

1. For a new interactive guest, use the opening pair of instructions. The first requests focus or hover in the top navigation. The second names a section and the link to follow. With no denied setup XHR, a link already exposed in the matching navigation and section keeps the ordinary direct-link checks. A denied setup XHR always requires the [closed-state and arrival proof](#verifying-a-menu-after-a-denied-xmlhttprequest). Button activation, later menus and revisions gain no new wait.
2. Before moving, pin the navigation and opener and require the section and link to start hidden. Verify the requested focus or trusted pointer movement. Record the first counts for the requested roles as zero, one or multiple. Use Playwright’s strict role lookups concurrently. Keep the first element handles and link address while waiting for both elements to become stable. One monotonic three-second deadline covers the lookups and stability checks within the existing 30-second visit budget. No fixed sleep, second movement or opener click is needed.
3. Verify the original nodes, address, visibility, expansion and controlled panel, exact link scope and continued focus or hover. Repeat the identity and effect checks before the next action. Require the exact destination and matching content heading. A movement alone earns no completed menu step. Protected destinations and unexpected requests stay blocked throughout the wait.
4. Keep first counts and the immediate or delayed result in the private receipt and fresh run record. A missing result means at least one item was absent at the deadline. The browser cannot know whether a missing item will appear later. Distinguish multiple matches, replacement and a pair that appeared but did not settle in time. Other contradictory evidence still stops the menu check. Never send these observations to a model.
5. Reconstruct the policy from the request, initial observation and checked receipts. The ZIP distinguishes ordinary opening from opening after a denial. The latter must block exactly the same requests again. Each replay starts with empty storage, uses its own grant and repeats all checks regardless of the original timing. The original observations and elapsed time cannot authorize a click. Earlier approvals retain their exact scripts.

**Verification.** Run `node --test --test-name-pattern='delayed menu|keyboard and Virtual explain the menu' web/interactive.test.mjs web/browser.test.mjs`. With cached packages, set `A11YQUEST_VERIFY_INSTALL=1` to install the extracted ZIPs offline.

| Controlled comparison | Result |
|---|---|
| Immediate and 500 ms opening with focus and hover | Before the change the immediate cases completed and the delayed cases stopped. Afterward all four completed with a blocked shopping bag request and again without a setup denial. |
| Independent five-action ZIPs | Each method completed with an immediate opening and a 650 ms opening in separate empty guests. Each sent only two documents. Storage carried across those documents. No model ran. |
| Ten changes in discovery and the same approved ZIP | Both stopped when the menu was missing, late or continually moving. They also stopped on a replaced panel or opener, duplicate link, wrong section, new request, scripted activation and early navigation. Only the starting document was sent. |
| Cancellation after focus | The guest closed before navigation. The spent permission could not be reused. A newly authorized guest started with empty storage and completed. |
| Ordinary menu | Replay checked the delayed opening and stopped on a pre-opened panel or new setup XHR. An unrelated navigation could not stand in for the requested menu. |
| Prior approvals | Thirty script variants matched byte for byte. Four pre-change approvals reopened. |

See the [public observations](#author-selected-case) for the unresolved result.

### Guest menu content

[Issue #159](https://github.com/coryj627/a11yquest/issues/159) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Local comparison](../../../references/evaluation/menu-content.mjs) · [Controlled examples](../../../references/evaluation/menu-content.test.mjs)

**Decision.** Compare what the guest received with what the browser exposed before trying another interaction. This is a local evaluation only. It adds no access, author prompts, saved journey fields or changes to generated tests.

1. After the interactive guest checks the opening page and resolves the requested opener, call `menuContent(guest, opener, menu)` before dispatching any action. Use the existing guest guard before and after observation. Require the single retained main document response at the current address. Stop if the history is incomplete. Never fetch it again.
2. Look for literal wording in the response. Parse the same HTML with the browser’s DOMParser in a detached document in a separate offline context with scripts and service workers disabled and all requests denied. Close that context immediately. Compare labels on leaf elements, headings, links, buttons and roles, explicit labels and navigation structure with the live document. These samples can miss split text or dynamically constructed labels.
3. Within the resolved navigation, use Playwright to compare exact accessible names with and without hidden elements. Count visible matches separately. Distinguish a named group or region containing the link from a heading, separate button, menu item or unrelated link. Check disclosure attributes on the opener and buttons in its list item. None of these observations proves that a menu opened or that a link can be followed.
4. Match each confirmed denial once against the Fetch and XHR history. A stylesheet with the same address cannot satisfy that check. Count Fetch paths quoted as double-quoted strings in the checked document. The count can include unrelated paths and miss computed ones. Review the purpose of a match locally. Never infer the contents of a withheld response or grant access from a string match. Keep addresses, page data, scripts and wording out of the report.

**Verification.** Run `node --test references/evaluation/menu-content.test.mjs` and repeat the [independent menu checks](#bounded-menu-opening) with clean offline ZIP installs.

| Controlled comparison | Finding |
|---|---|
| Static, inserted, removed and absent content | The opening response and rendered navigation distinguished all four. Parsing the copy sent no additional request. |
| Hidden section, accessible name from another element, hidden link and separate disclosure | Hidden role lookups found the panel and link. The opener and disclosure remained distinct. |
| Visible heading, named button, transparent menu item and matching link elsewhere | None supplied the required link in a named section in the requested navigation. |
| Comment, template and script data | Literal matches supplied no usable control. |
| Same locally denied requests, with and without a fallback | Only the fallback exposed the requested pair. The path match alone could not explain the outcome. |
| Missing history or navigation, stopped guest and later fresh guest | The comparison stopped without a substitute source. Storage did not carry over. |

All nine comparison tests and five clean ZIP checks passed. Both opening methods completed on the controlled pages. Discovery and the independent runner stopped on missing, ambiguous, replaced or out-of-scope evidence. See the [separate public findings](#author-selected-case).

[Issue #160](https://github.com/coryj627/a11yquest/issues/160) evaluated a [reviewed static file](#operator-reviewed-menu-file) on controlled pages. It did not enable the withheld public endpoint.

### Operator-reviewed menu file

[Issue #160](https://github.com/coryj627/a11yquest/issues/160) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Shared file checks](../../../skills/a11yquest-playwright/scripts/menu-data.mjs) · [Exploration and ZIP comparisons](../../../web/menu-data.test.mjs)

**Decision.** Leave background reads blocked by default. On a deployment the operator can verify independently, one static menu file can be included in the existing guest decision. An author supplies no addresses beyond the starting page, expected products or technical assertions. A site can act on a GET. The operator must establish that the exact request is public and read-only before configuring it. A checksum can check returned bytes only after dispatch.

**Setup.** Obtain the exact page, address and uncompressed UTF-8 JSON bytes from a trusted deployment manifest or equivalent independent source. Check the file contains only public menu data and compute its SHA-256 locally. Omit the rule when any of this is unknown. A URL or proposed checksum supplied by a page or model is insufficient.

Add one `menuDataRule` to the private JSON file selected by `A11YQUEST_SITES` and restart the app. This synthetic example uses the bytes `[{"section":"Orchard","label":"Pears","href":"/article"}]` with no final newline.

```json
{
  "menuDataRule": {
    "page": "https://field-station.example.org/",
    "url": "https://field-station.example.org/assets/menu.json?locale=en-US",
    "sha256": "a2e952a82656fcdb3aca7ded06f1ed3fc2e48f95fa70779f61b1a2d6c4a0004e"
  }
}
```

- Use exactly the three fields shown. The page must be the exact public HTTPS landing address, including the path. The file must share that origin. Use `menu.json` or `navigation.json` at the root or under `assets/` or `static/`. The only parameter is one literal `locale` with two lowercase letters and an optional hyphen followed by two uppercase letters. The configured value must match exactly. Extra fields, fragments, wildcards, encoded variants and malformed checksums prevent startup.
- Only a new interactive journey starting with focus or hover in the top navigation followed by a link under a named section can use the rule. Review discloses it if the start or its possible single redirect matches the configured page. The actual page must match before the request can be sent. Restricted visits, edits and other actions gain no access.
- Allow only one main-frame Fetch GET during opening setup. Reserve its place before waiting for the connection. After the page loads, close admission on the existing single rendering turn. Capture the native frame callback before site scripts run so the page cannot replace it to extend eligibility. A read already in progress must finish within the visit budget. The existing public address, action, DNS, TLS, cancellation, request count and total byte checks apply. The host sends fixed headers without credentials. Reject a redirect, ambiguous media type, encoded body or more than 64 KiB. Require a 200 response with `application/json`, optionally with UTF-8 charset, the exact reviewed bytes and a UTF-8 JSON object or array before delivery. Require the browser to finish that request. Closing setup prevents another read.
- A missing or changed file stops the visit even if a local fallback is visible. Other background requests still face the [usual denials](#blocked-background-reads), including the [shopping bag check](#blocking-a-shopping-bag-request-during-menu-setup). Require the menu to start closed, verify the requested movement, then check the section, scoped link and exact arrival independently. Never dispatch an action from the response.
- Private receipts and the approved runner bind the page, address and file by digest. The file contents and its query stay out of the ZIP. The reader handoff records the read count. Each replay needs a fresh grant and empty guest. It requires the same file, the same set of denials, including an empty set when appropriate, and the [same browser evidence](#verifying-a-menu-after-a-denied-xmlhttprequest). Changing the operator setting affects new visits. It does not rewrite approved tests.

**Verification.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test web/menu-data.test.mjs` with cached packages and `node --test --test-name-pattern='reviewed menu file' web/browser.test.mjs`. All sites and files in this comparison were synthetic.

| Comparison | Observed result |
|---|---|
| Same page without a rule | All three background requests were withheld. The menu stayed missing and the plan could not be saved. |
| Single decision and fresh offline ZIP installs | Focus with the shopping bag and unrelated traffic blocked, and hover with no background denials, both completed. Each guest sent only two documents and one JSON request. No provider calls. |
| Fifteen changes in exploration and in the same approved journey’s independent ZIP | Both stopped on missing, changed, sensitive, protected, authenticated, cross-origin, late, later-page or repeated requests, changed bytes, an already open menu, a protected destination, wrong section, wrong input or wrong arrival. |
| Setup timing and denial history | Delaying the page’s own rendering callback could initially extend admission. A cutoff at the load event itself sometimes rejected requests already in flight. Capturing the native frame callback let both guests accept timely requests and reject a late first request. An unrelated menu file stayed blocked without preventing completion. Removing that denial or adding one to a previously empty set stopped replay before movement. |
| Isolation and limits | Cancellation spent the decision and closed the guest. The next visit started empty. The menu request counted toward the 64-request limit. Invalid JSON, unexpected types, oversized responses and changed DNS stopped the visit. |
| Authoring and compatibility | Keyboard and Guidepup Virtual encountered the notice in the existing decision. Four earlier saved approvals reopened and 34 earlier runner variants matched byte for byte. |

**Limit.** The [author-selected case](#author-selected-case) uses a different data source with no independently reviewed file available. No request to it was made. [#162](https://github.com/coryj627/a11yquest/issues/162) evaluated [changing menu data](#changing-menu-data) on controlled examples.

### Changing menu data

[Issue #162](https://github.com/coryj627/a11yquest/issues/162) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Shared checks](../../../skills/a11yquest-playwright/scripts/menu-links.mjs) · [Controlled comparisons](../../../web/changing-menu.test.mjs)

**Decision.** The exact response can be unknown if the operator has independently verified the read and a finite set of public links. Their order and membership can change. The requested link must remain in its section with its original destination. Leave the rule out for an unknown service, a personalized menu or a feed that can introduce unreviewed entries. The [author-selected case](#author-selected-case) still lacks this evidence. Its data source stayed blocked.

#### Before sending a request

1. Check an independent source such as the deployed route configuration and handler, or a trusted service owner's contract for this deployment. Establish that the exact unauthenticated GET, including its locale, serves public navigation without side effects. Verify that selection and order are public too. Ignore page declarations, endpoint names, model suggestions and apparent cacheability as sources of authority. Response checks happen too late to prevent a request.
2. Obtain the allowed sections, labels and destinations from an independently reviewed public navigation catalog. Check the content and destinations for personal data, identifiers and consequential actions. A syntactically ordinary label could be someone's name. If either review is incomplete, omit the rule. Recheck the evidence after deployment changes and before authorizing old exports.
3. Set one `menuDataRule` in the private `A11YQUEST_SITES` file and restart. Choose either `publicLinks` or the [static file checksum](#operator-reviewed-menu-file). This synthetic example permits a menu that includes any subset of three public links.

```json
{
  "menuDataRule": {
    "page": "https://field-station.example.org/",
    "url": "https://field-station.example.org/static/navigation.json?locale=en",
    "publicLinks": [
      { "section": "Hills", "label": "Trails", "href": "/article" },
      { "section": "Coast", "label": "Coves", "href": "/inlets" },
      { "section": "Coast", "label": "Shipyards", "href": "/yards" }
    ]
  }
}
```

The same exact page, same-origin path, literal locale, setup window, single request, credential exclusions and [guest limits](#operator-reviewed-menu-file) apply. Only a matching section and link after an opening focus or hover can select this rule. The existing **Allow exploration** decision covers the read. Declining sends nothing. The author supplies no file, expected data or technical assertion.

#### Before delivering data or clicking

- Require the static rule’s transport and media checks, including unambiguous JSON and the 64 KiB limit. Reject cookies, variation or authentication headers and any cache policy other than `public` with optional `max-age`. Cache information may be absent. A public cache policy cannot excuse unexpected data.
- Accept a compact UTF-8 JSON array of 1–32 rows. Each has exactly the three string fields shown. Titles use letters with optional spaces or hyphens, up to 80 UTF-16 code units. Link labels must be unique ignoring case. Paths start with a slash and use lowercase words separated by hyphens or slashes, with an optional trailing slash. The public address and protected-action checks also apply.
- Parse with the native JSON parser and require the bytes to round-trip through `JSON.stringify`. This rejects duplicate keys that parsing alone could hide. It also deliberately excludes pretty printing, a final newline and alternate escapes. Each complete row must exactly match a reviewed triple. Reject the whole file on any mismatch, including an unrelated entry. Never filter it down and continue.
- Require the requested triple before delivery. Independently [verify the closed menu, movement, newly visible section and link](#verifying-a-menu-after-a-denied-xmlhttprequest). Before clicking, compare the actual destination with the reviewed one, even if both addresses occur in the catalog. Verify the resulting page and heading. A valid file alone proves none of these browser outcomes.
- The approved test binds digests of the page, request address, complete rows and requested destination with its section and label. Digests support comparison and reveal the size of the public catalog. Treat the catalog as public. The ZIP omits raw unused rows, query, response and browser storage. A fresh grant starts an empty guest, repeats the read and checks the same denials and actions without consulting local settings or AI. An expanded catalog requires a new review.

#### Controlled results

Use `A11YQUEST_VERIFY_INSTALL=1 node --test web/changing-menu.test.mjs` with cached packages and `node --test --test-name-pattern='reviewed menu file|changing menu' web/browser.test.mjs`. The synthetic pages used local DNS and HTTPS responses.

| Comparison | Observed result |
|---|---|
| No operator evidence | Even a page advertising the rule caused no menu request. The menu stayed missing. Declining a configured visit caused no DNS lookup. |
| Static and changing rules on the same page | The static rule stopped on changed bytes. Four combinations of reviewed entries completed under the changing rule. |
| Fresh ZIP installations | Focus with two denials and hover with none both completed after a change in order and membership. Each run used two documents, one menu read, three commands and zero model calls. |
| Response checks | Missing or conflicting media types, signs of personalization, invalid or oversized data, duplicate keys, unknown rows and personal or consequential content stopped before delivery. |
| Thirteen changes in exploration and independent ZIP replay | Both stopped on a changed locale, extra parameter, write, repeated read, personalization header, duplicate key, missing link, unknown row, changed file destination, page-substituted destination, already open menu, menu that stayed closed or wrong arrival heading. Only the wrong heading required a destination request. |
| Authoring and compatibility | Keyboard and Guidepup Virtual reached the disclosure and decision on a second example. Five prior approvals reopened, including a static file approval exported under the new configuration. All 38 earlier standalone variants matched byte for byte. Independent human completion remains unmeasured for this change. |

### Visible filter results

[Issue #141](https://github.com/coryj627/a11yquest/issues/141) · [Authoring study #56](https://github.com/coryj627/a11yquest/issues/56) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Shared comparison](../../../skills/a11yquest-playwright/scripts/filter-evidence.mjs) · [Tests](../../../web/filter-evidence.test.mjs)

**Decision.** The author supplies an option. The browser can sometimes derive a check of the visible results from the page. Playwright verifies the scoped native checkbox and its state. A separate comparison is needed because both a broken filter and a working one can produce the same checked state, status message and number of results.

| Author's words | What the plan can confirm |
|---|---|
| Check the box for Woodland | Check the selection. Include the list check when independently verified. Otherwise explain that only the selection is verified. |
| Filter by Woodland | Require the checkbox and the list check. Stop before acting if the browser cannot derive a meaningful starting set. After acting, stop without saving if the list cannot be confirmed. |

For a final filter with no explicit checkbox relationship, [#145](https://github.com/coryj627/a11yquest/issues/145) adds an optional [list and detail suggestion](ai-context.md#filter-suggestions-in-guest-authoring). The browser still has to prove membership before offering a plan. A broken explicit relationship stops the filter. A selection alone never prompts for a suggestion.

**Explicitly linked lists.** The interactive guest browser shows the intended action before the single visit decision. No extra visit, model call, product name, exact count or technical input is required.

1. Use the unique requested checkbox, its named group and the matching visible fieldset legend. Require one explicit `aria-controls` reference to a visible, named native list. Check the same list ID and label throughout the action and on replay.
2. Each visible row needs one identifying same-origin text link with a distinct path and a single visible definition for the field named by the legend. For example, the field is Habitat and its value is Woodland. Compare the full value with the requested checkbox name. Skip rows removed from layout with `display: none`. Reject unclear evidence such as missing labels, multiple definitions, duplicate identities, nested lists, explicit partial sets and busy lists. Limit the sample to 128 rows and 32 terms per row.
3. Read twice before checking. Require agreement and at least one match and one nonmatch. After checking, read twice again. Require the same set of matching paths and titles, each still labelled with the option, and no other visible rows. Order may change. Late or ambiguous changes can leave the result unconfirmed. The comparison describes the sampled view.
4. Show the original count, expected matches, visible count and retained matches when comparable. Keep the comparison counts in the private receipt. The comparison discards row identities and records a digest of the list ID and label. On checkbox journeys the observer still compares headings for stability and keeps their levels and multiplicity, but omits list item heading text from receipts. A separately requested control can still appear by name.
5. Reconstruct the check from the bound receipts. A verified filter cannot disappear on an unrelated edit. The generated test derives a fresh subset on every authorized run. An older saved selection keeps its original meaning.

**Evaluation.** Run `node --test web/filter-evidence.test.mjs` with `A11YQUEST_VERIFY_INSTALL=1` for fresh offline installs. Use `web/browser.test.mjs` for keyboard and Guidepup Virtual review at 320 CSS pixels. The first baseline confirmed the checkbox on both working and ineffective pages and rejected explicit filter wording. The updated synthetic trials gave these results.

| Case | Observation |
|---|---|
| Two of three matched, then reordered | Both matches remained. A new catalogue in the same ZIP run kept three of four. |
| Status claimed two matches but the list stayed unchanged | Selection alone could be saved. An explicit filter stopped. |
| Two rows remained but one was wrong, even when relabelled | Independent replay stopped. |
| All or none matched, the link to the list was unclear, or a row lacked a usable label | Explicit filtering stopped before selection. |
| List changed, a match disappeared or XHR began on selection | The same ZIP stopped. The denied request stayed off the network. |

The first privacy check with titles in headings found them in private observations. After minimization, the same check found no such titles in the tested receipts, handoff, ZIP or run log. A second main heading inside an item still prevented destination verification.

**Limit.** A catalogue that starts incomplete can still produce an exact subset of the visible items. The earlier [XHR comparison](#xmlhttprequest-recovery) has no independent field labels. The [single-filter rule](#one-filter-after-a-denied-xmlhttprequest) still stops that example. This evaluation involved synthetic sites only. It establishes neither recovery of missing data nor independent completion of the [author-selected case](#author-selected-case).

### Disposable guest storage

[Issue #134](https://github.com/coryj627/a11yquest/issues/134) · [Guest browser](../../../web/discovery.mjs) · [Shared guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) · [Browser and ZIP tests](../../../web/guest-storage.test.mjs)

**Decision.** Let a new interactive visit use native storage on the landing origin. The earlier sandbox gave documents an opaque origin. The [HTML Web Storage rules](https://html.spec.whatwg.org/multipage/webstorage.html) require a security exception there. On an unrelated two-page fixture, the first storage read stopped that browser before the first action. Keeping that behavior would prevent a guest from using pages that depend on storage. The new browser ran the same page unchanged, carried state through the requested link and verified the checkbox on arrival.

**Scope and limits**

1. Start each visit and each separately authorized replay in an empty [non-persistent Playwright context](https://playwright.dev/docs/api/class-browsercontext). Only the checked top-level document and approved navigations on its origin can run. Close the context at completion, stop, cancellation or failure. Never load a personal profile or transfer browser state between attempts. Reject inherited replay state and attempts to bypass the content policy before lookup.
2. Apply [sandbox restrictions by response header](https://www.w3.org/TR/CSP3/#directive-sandbox) with `allow-scripts` and `allow-same-origin`. Preserve the site's own policy alongside it. This restores the real origin and allows other origin-bound data, including script-created cookies, as well as local and session storage. The site can use that data during the visit. The host never forwards browser cookies or authorization headers and discards response cookies. A site can still record the permitted requests.
3. Keep the offline browser, pinned host requests, method, origin, path, query and size checks. Continue blocking forms, child frames, popups, downloads, workers and unexpected operations. A synthetic worker requested its script before the worker event could stop the visit. Explicit [`worker-src 'none'`](https://www.w3.org/TR/CSP3/#directive-worker-src) now prevents that load. Keep service workers disabled. Playwright blocks registration before a network or worker event. Treat the pinned version's registration warning as a stop and retest that signal on upgrades. Uncaught exceptions and failed scripts still stop the visit.
4. Show the temporary storage lifetime at the existing guest and replay decisions. Bind storage policy version 1 to the start and finish receipts, saved script and reader handoff. Do not copy a storage snapshot, cookie values or exception text into evidence or exports. Replay must build its own state and independently check the controls, scope and effects. Earlier approvals keep their exact scripts, including the opaque sandbox. Saving, AI sharing and replay each retain separate authority.

**Verification.** Start on an unrelated page that checks for empty storage and cookies, writes markers and follows an approved link. The second page reveals a checkbox only if both storage areas and the script cookie agree. Reject any server cookie. Check the host's outbound headers and scan receipts, handoff, run evidence and ZIP contents for markers. Repeat after success, a thrown exception and cancellation during navigation. Try a stricter site sandbox, unauthorized operations on arrival, changed labels and a cancelled checkbox effect. Each must stop. The clean offline ZIP install verified the original actions in a new browser. Twelve earlier script variants retained identical bytes and a pre-change approval reopened.

### JavaScript media types

[Issue #132](https://github.com/coryj627/a11yquest/issues/132) · [Script checks](../../../skills/a11yquest-playwright/scripts/script-media.mjs) · [Browser and ZIP tests](../../../web/script-media.test.mjs)

**Decision.** Accept `application/x-javascript` for compatibility in new interactive guest journeys. The [WHATWG list of JavaScript media types](https://mimesniff.spec.whatwg.org/#javascript-mime-type) includes this alias. [Fetch checks the type for script requests under nosniff](https://fetch.spec.whatwg.org/#should-response-to-request-be-blocked-due-to-nosniff?). [RFC 9239](https://www.rfc-editor.org/rfc/rfc9239.html#section-6.1) recommends `text/javascript` for publishers and lists the old label as deprecated.

**Comparison.** On an unrelated synthetic page, Chromium with `nosniff` ran the same code as `text/javascript` and `application/x-javascript` and refused `text/plain`. The earlier guest guard stopped on the legacy label before the checkbox appeared. With the new rule the script revealed the checkbox, the guest verified the requested change and an independently installed ZIP repeated the check.

1. Keep the existing single journey decision, credential-free GET, pinned connection, landing origin, query ban, response limits, sandbox and active operation restrictions. Require HTTP 200 and one script content type. Add only this case-insensitive alias, with the same optional unquoted UTF-8 charset as existing scripts. Forward the original type with `nosniff`. Other aliases gain no permission. A style or page response cannot use this type.
2. When a page uses the alias, record address digests and digests covering the media type and bytes of every external script loaded for that page. The browser only learns the type after requesting the file. It checks each response before delivery. Duplicate or late script loads on such a page prevent verification. Keep raw addresses, script bodies and error messages out of the evidence and ZIP.
3. On replay, check each recorded page independently. Reject a new external script address on a page using the alias before dispatch. Stop on a changed type or contents before delivering the response, or on a missing script before acting. A page that did not use the alias cannot acquire it on replay. Scripts embedded in HTML retain their existing resource rules. The [inline disposition check](#inline-disposition-on-external-scripts) separately covers external files.
4. Stop new interactive visits and their replays on an uncaught page exception or failed script load. Still require independent evidence of the control, effect and stopping point. A successful response alone proves none of these. The author reviews the script check when applicable. A saved journey needs separate run permission. Earlier approvals keep their exact script bytes.

**Negative controls.** Malformed and duplicate types, other aliases, unapproved destinations, response changes, script failures, changed companion scripts and changed controls prevented completion. Keyboard and Guidepup Virtual review exposed the check at 320 CSS pixels. Ten pre-change runner variants retained their bytes, and an earlier approval reopened.

### Script verification timing

[#207](https://github.com/coryj627/a11yquest/issues/207) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Script checks](../../../skills/a11yquest-playwright/scripts/script-media.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs)

**Decision.** Retain the stop when a page requiring an exact script list has outstanding verification at confirmation. Do not extend the load deadline, wait for another request, reopen a sealed document or release a pending response to see what it does. A script check can fail without a file changing.

**Bounded comparison.** A [controlled module](../../../web/script-media.test.mjs) loaded through the existing direct import rules. Two guests received identical pages and script bytes. The module paused at a top-level await. In a separate 100 ms observation, both guests had received the response, Playwright had reported the request finished, Chromium had reported the module parsed and the requested link was visible. The test then released the pause. One module completed and the other triggered the script error stop. No requested action was dispatched. These signals establish delivery and parsing. They cannot establish that execution has finished. A longer fixed wait has the same limitation.

**First interruption.** Keep the existing checks at request, response and confirmation. Record one fixed reason alongside the existing script boundary. Later callbacks cannot replace the first stop.

| Observation | Explanation |
| --- | --- |
| An earlier check remains open at confirmation | Pending. For one request, show its current stage when known. For several, report the overlap. |
| A second request uses the same address before confirmation | Repeated request. If the requirement to verify the list only becomes known at response time, report where the repeat was detected. |
| A request follows confirmation | Late request. Distinguish a repeated address from another address. Block before dispatch. |
| A response first reveals the verification requirement after confirmation | Late response. Withhold it. A second delivery for one request also stops. |
| A request or response cannot be tied to the current document | Identify an absent or replaced document. An earlier script error or network stop keeps precedence. |
| The recorded script list differs on replay | Distinguish an unexpected page, address, missing entry, new verification requirement and response mismatch. The response check covers media type, bytes and any required disposition and import evidence. |

Each request has its own entry until verification finishes. Count actual requests independently of the number of page elements. Chromium may reuse one request. For an unfinished authoring check, reuse the [resource stages](#stylesheet-request-stages) for lookup, connection, dispatch, waiting, reading and verification. Identify the separate check against the original script declarations. A finished local write cannot establish receipt by the site. Do not record source, addresses, identifiers or positions.

**Compatibility.** New interactive receipts use script policy version 2. The [generator](../../../skills/a11yquest-playwright/scripts/generate.mjs) retains the [original checks](../../../skills/a11yquest-playwright/assets/script-media-v1.mjs.in) for earlier approvals. A fresh ZIP verifies its own requests, responses, controls and arrivals against the same saved list. Keep timing details out of approvals and handoffs. A failed new replay can record its own fixed reason in the private result. Keep scope, request and time limits, source rules, [insertion refusal](#script-insertion-evidence), evaluation block, script errors, script-free steps, one-use grants and guest isolation in force.

**Verification.** With cached packages run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='script verification|explain script timing|a legacy script stays bound|old interactive approval|script insertion|direct import needs|stylesheet stages|blocked evaluation synchronization|a legacy script' web/script-media.test.mjs web/browser.test.mjs web/interactive.test.mjs`.

- Isolated guests stopped on a pending request, overlapping checks, a repeat and both kinds of late request. Only the original document and script reached the host in the three request refusals. A delayed response was withheld after confirmation. In a separate navigation comparison Chromium reported a failed load first and the later response did not overwrite it.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) distinguished pending, repeated and late requests and retained the first unconfirmed action. Independently installed ZIPs rejected missing, changed, repeated and late scripts. The unchanged replay completed.
- The [unchanged public retest](../unfamiliar-site-sessions.md#script-verification-timing-retest) stopped on a different check. The earlier timing remains unknown.

### Inline disposition on external scripts

[#183](https://github.com/coryj627/a11yquest/issues/183) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Field checks](../../../skills/a11yquest-playwright/scripts/inline-disposition.mjs) · [Document checks](../../../skills/a11yquest-playwright/scripts/static-styles.mjs) · [Replay checks](../../../skills/a11yquest-playwright/scripts/script-media.mjs)

**Decision.** A signed-out interactive guest can ignore one `Content-Disposition: inline` instruction on an already permitted external script. The instruction refers to handling a file. It cannot make a script executable, add an address or override a page that disables scripts.

1. Apply the existing same-origin, path, request, response, size, [JavaScript type](#javascript-media-types) and sandbox rules. Keep redirects, credentials, queries, downloads and script errors blocked. Never add a request to investigate a file.
2. Require Node’s separate header fields to confirm exactly one disposition and one content type. Accept bare inline or one matching simple `.js` or `.mjs` filename under the [same spelling and length rules](#matching-stylesheet-filenames). Reject empty, duplicate, mismatched, extended and conflicting instructions and attachments. Drop the disposition and preserve the original media type with sniffing disabled.
3. Before delivery, use the shared offline, scriptless Chromium parser on the original document. Require the exact resolved address in an eligible HTML `script[src]` on this document unless the [direct import check](#direct-script-imports) below independently establishes it. Accept an absent or empty type, a supported JavaScript type or a module. Exclude data blocks, template contents, `noscript`, `nomodule` and language attributes. A preload or a script added to the live page alone cannot establish this evidence. Consume the match once. Stop if the document changed or the check finished before verification.
4. Record the addresses, media types and bytes of all external scripts on each affected page as digests. Include the exact disposition in the marked script digest. Keep raw names, addresses, headers and script bodies out of the record and ZIP. Replay checks addresses on that page before dispatch, repeats the declaration check, compares digests before delivery and checks for missing files before accepting the page. Earlier approvals keep their original script bytes and permissions.
5. A successful file check proves no control or outcome. Verify every requested action again. During native dialog dismissal the existing script restriction stays active. A blocked script load still interrupts the journey.

**Verification.** With cached dependencies run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='inline script|inline stylesheet|stylesheet filename|guest response|script check without|compatibility type|a legacy script|companion script' web/interactive.test.mjs web/browser.test.mjs web/script-media.test.mjs`.

- A fresh [two-page guest and ZIP](../../../web/script-media.test.mjs) reached the destination and verified a checkbox revealed by a script. Fifteen changed ZIP runs stopped. Separate observations verified no dispatch to a changed address and no delivery of a changed or undeclared script.
- A module, an older JavaScript type and a named stylesheet worked together. The [five-action dialog test](../../../web/interactive.test.mjs) verified focus return with a script on the first page. Adding the script to the restricted page stopped both the guest and the ZIP.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) exposed an unconfirmed source and the replay requirement without file details. Reopen earlier approvals and compare runner bytes. Keep the [separate public retest](../unfamiliar-site-sessions.md#external-script-retest) distinct from controlled and human results. See [script source diagnostics](#script-source-diagnostics) for the follow-up.

### Direct script imports

[#197](https://github.com/coryj627/a11yquest/issues/197) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Source check](../../../skills/a11yquest-playwright/scripts/direct-import.mjs) · [Browser observer](../../../skills/a11yquest-playwright/scripts/script-initiator.mjs) · [Replay](../../../skills/a11yquest-playwright/scripts/generate.mjs)

**Decision.** During a new interactive guest visit, allow one direct import per document as a second way to verify a script marked for inline use. This applies only when the original HTML has no entry for that file. The requesting script must itself be listed. The guest must prove the exact relationship before handing the response to Chromium. The imported file cannot use the same rule to load another file. The limit also bounds parsing work. A successful check says nothing about whether a file was needed or whether an action worked.

1. Keep the single journey decision, [response checks](#inline-disposition-on-external-scripts), origin, path, byte, time and request limits. Use only the existing request and already delivered responses. Never fetch to investigate, retry, wait for missing browser events or permit scripts on a script-free step.
2. Require a unique script request, the same open document and response bytes, frame and loader. Chromium must attribute the parent request to the document parser. Require one eligible original declaration for that address, including a declaration already consumed for the parent’s own inline check. Reject ambiguous matches, including inactive copies and matching preload hints. A refused, consumed or ineligible child entry cannot fall back to this rule.
3. Match the requesting frame to the browser’s parsed script identity, main world and source digest as in [script request initiators](#script-request-initiators). Inspect only verified UTF-8 parent bytes up to 64 KiB. In a local statement-heavy probe, quadrupling the input from 64 to 256 KiB increased observed heap use from about 19 to 68 MiB. Actual memory use depends on the source. Use the parser bundled with the pinned Playwright 1.66.0 installation. Never run the code on the host. If the parser is unavailable, the syntax changes or the bytes cannot be read, withhold the response.
4. Require the reported line and column to identify one `import("…")` call or its directly enclosing `await`. Require one unescaped string literal, an explicit `./`, root-relative or exact HTTPS address, and exact agreement with the same-origin request after resolution against the parent. Reject computed paths, redirection by an import map, escaped or ambiguous addresses, insertion through the live page, unrelated source text, further imports under this exception and missing evidence. Stop if confirmation overtakes verification.
5. Bind the original document address and bytes, parent address and bytes, call location and child address to the existing digest of the child type, disposition and bytes. Keep raw code, file addresses and positions out of the receipt and ZIP. Only a count reaches the reader handoff. A failed check can explain the reason with a fixed category.
6. A separately authorized run creates a fresh guest. A ZIP containing this rule repeats the browser observations, syntax and address checks, and verifies the recorded digests before delivery. Require the same set of scripts and independently confirm each action and arrival. Script errors, active restrictions and [blocked evaluation checks](#recovery-after-distinct-evaluation-refusals) still apply. Earlier approvals retain their original runner and scope.

**Limits.** In the controlled comparison a DOM insertion and a dynamic import could show the same caller. Checking the exact expression separated the supported literal case. A static module import could arrive before Chromium identified the parent’s parsed bytes. Some expressions reported a different position, including the variable in a computed import. Those positions cannot authorize the response. In a separate probe, a parent without an inline disposition first triggered the offline document check when the child arrived. Page confirmation overtook that check and the guest withheld the response. The guest does not extend the visit to recover late evidence. The [unchanged public retest](../unfamiliar-site-sessions.md#direct-import-retest) reached a verified caller without a matching supported location. [#199](https://github.com/coryj627/a11yquest/issues/199) covers [identifying the operation](#script-loading-operations) in such cases.

**Verification.** With cached packages run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='direct import|inline script|script initiator|script source diagnostics|blocked evaluation recovery keeps one grant' web/script-media.test.mjs web/interactive.test.mjs web/browser.test.mjs`.

- [Controlled guests and independent ZIPs](../../../web/script-media.test.mjs) started with empty storage and cookies. A checkbox revealed by the imported script worked. Thirteen changed or missing document, script, relationship or action cases stopped on replay. In 16 unsupported cases the host requested the file but Chromium received only the document and parent. Separate checks covered duplicate requests, stale evidence, a second child and a child requesting a further file.
- A header journey verified the import, two distinct evaluation refusals, the requested link and arrival independently. A changed destination stopped replay. [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) checked the single guest decision, review, saved result and separate run. Older runner comparisons and reopened approvals preserved the earlier checks.

### Header ZIP replay timing

[#231](https://github.com/coryj627/a11yquest/issues/231) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Synthetic controls](../../../web/script-media.test.mjs) · [ZIP test helper](../../../references/playwright/zip.mjs)

**Finding.** The synthetic server can supply an imported script before the browser reports the request to the observer that verifies its caller. At that instant the [direct import check](#direct-script-imports) lacks the required evidence and withholds the script. A report arriving after the decision cannot reverse it. A separate [pending response](#script-verification-timing) can also stop the guest before any action. Neither stop identifies a site defect.

**Decision.** Preserve the first interruption and the existing cutoff. No retry, wait for missing evidence, new grant, change to the exported script or reuse of earlier observations. The successful control still requires the original header link and arrival, one verified import and two distinct [blocked evaluations](#recovery-after-distinct-evaluation-refusals). These tests use isolated synthetic DNS and HTTPS. No live site or model participates.

**Observations.** The first stop in [#229](https://github.com/coryj627/a11yquest/issues/229) reported zero confirmed steps. Its temporary result was already gone. These later measurements identify reproducible mechanisms without assigning a cause to that lost result.

| Independent comparison | Result |
|---|---|
| Original case, then five workers with ten paired cases each | The isolated case and all 50 pairs completed the expected replay and refused the wrong heading. The old refusal check accepted any indeterminate result. |
| Unchanged positive replay in five workers, two batches | 100 of 100, then 199 of 200 completed. The interruption recorded a script source refusal during setup after the parent response. No link action ran. |
| Separate instrumented build, five workers | 178 of 180 completed. In both stops the child request was absent from the observer at the caller check. Its browser notification arrived later. |
| Controlled response timing, six comparisons per setting | The child completed at 0 and 1 ms of added delay. At 15 and 150 ms, all 12 stopped with a pending script check after both verified evaluation refusals. All 18 parent-delay controls completed. |

An earlier timing probe also recorded a source refusal with a 150 ms parent delay. The controlled series did not repeat that result. The measurements describe one local workload. They establish neither a safe delay nor a failure rate for real sites.

**How the evidence was separated.** The stress runs used fresh exploration, approval, extraction and independent Chromium replay per case. The instrumented comparison used a separate local build with fresh approvals. It recorded whether the request existed at the caller check and whether a matching `Network.requestWillBeSent` notification arrived afterward. No script bytes, browser identifiers or addresses are in the findings. The ordinary ZIP reports a source refusal and cannot independently establish lateness.

**Regression checks.** Run with the cached Playwright dependencies from the repository root.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test \
  --test-name-pattern='direct import and blocked evaluation|late direct import notification|header ZIP diagnostics' \
  web/script-media.test.mjs
```

- The browser comparison holds only the observer’s copy of the actual child notification through the source decision. Confirm the browser received only the page and parent. Releasing the report cannot reopen the stopped guest.
- The ZIP test checks the one-use exploration decision, then uses a fresh extraction and independent run permission per variant. Verify the unchanged outcome. With the wrong heading, require both script checks, navigation, no network refusal and a failed arrival. With the child response held by the [synthetic transport](../../../references/playwright/document-transport.mjs), require a pending check, zero confirmed steps and no link action.
- Before cleanup the test checks the result digest and emits a fixed category for an indeterminate replay. Unexpected stops still fail the test. No raw evidence is retained. The test continues to exercise the original timing and can still encounter the race.

In [#233](https://github.com/coryj627/a11yquest/issues/233), a [separate experiment](request-order.md) held the existing response briefly for a delayed browser report. The original caller and response checks still had to succeed before delivery. The production decision above stands. The experiment adds no waiting rule to the guest or existing ZIPs.

### Script loading operations

[#199](https://github.com/coryj627/a11yquest/issues/199) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Operation check](../../../skills/a11yquest-playwright/scripts/script-loading-operation.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs)

**Decision.** When [the direct import check](#direct-script-imports) refuses a script, explain the operation at the verified location if exactly one supported expression matches. Keep the stop. The request has already been sent. The response cannot reach Chromium. No explanation may authorize a file, action, retry or recovery.

**Evidence.** The [request observer](#script-request-initiators) identifies the caller. Its stack can look alike for a dynamic import and an element insertion. Chromium can point at a method name, a variable, an assignment operator or a surrounding statement. Searching the line for an import would also find unrelated instructions, comments and strings.

Use the syntax tree already parsed for the direct import check. Inspect it only for a refusal involving a computed argument or an unmatched position. Match the exact line and column within that verified parent. Never look for the nearest expression. Neither the live page nor an additional request supplies evidence.

| Verified location | What the explanation can say |
| --- | --- |
| Method name on a direct reference to the document head, body or root | Identify `appendChild`, `append`, `prepend`, `insertBefore`, `replaceChild` or `replaceChildren`. |
| Assignment operator for a simple `.src` write, or a call to `setAttribute` with a literal `src` name | The code sets a file address. |
| Method name in `document.write` | The code calls the page writer. |
| A return statement or `Promise.resolve` containing a single literal import resolving to the requested address | The position identifies the surrounding statement or call. The import still lacks the required location. |
| An import with a nonliteral argument, its argument or a direct member read in that argument | The code uses an expression for the address. |
| Missing, conflicting or unsupported evidence | Keep the operation unknown. Examples include aliases, indirect method calls, conditional branches and a renamed source. |

These descriptions identify syntax. They cannot establish the runtime contents of an element, the identity of a method implementation or the necessity of a file. A failed explanation leaves the refusal in force. Release the reference to the parsed source immediately. The failed visit retains only a fixed operation category alongside the existing reasons. No source, file address, browser identifier or location is recorded. The explanation stays out of approvals, handoffs and generated ZIPs. Fresh guests retain the same one-use authorization, request and time limits, evaluation block, isolation, file verification and action checks.

**Verification.** With cached packages run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='script loading operation|direct import|inline script|script initiator|script source diagnostics|blocked evaluation recovery keeps one grant' web/script-media.test.mjs web/interactive.test.mjs web/browser.test.mjs`.

- [Twenty-five isolated cases](../../../web/script-media.test.mjs) classified 18 locations and left seven unknown. Every case stopped once. Chromium received only the initial page and requesting script. The separate 16 direct import refusals still withheld the file.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) distinguished a page insertion call from an uncertain location on the next attempt. The first instruction remained unconfirmed. A later verified attempt could be saved without retaining the explanation.
- ZIPs from before this change reopened and ran with their original checks, including direct imports with and without two verified evaluation refusals. Replacing the approved import with an insertion stopped both replays.
- The [unchanged public visit](../unfamiliar-site-sessions.md#script-loading-operation-retest) stopped on a stylesheet. The earlier script operation remains unknown. The [subsequent visit](../unfamiliar-site-sessions.md#stylesheet-stage-retest) under [#201](https://github.com/coryj627/a11yquest/issues/201) identified an `appendChild` call. It cannot establish which operation ran on the earlier visit.

### Script insertion evidence

[#203](https://github.com/coryj627/a11yquest/issues/203) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Source check](../../../skills/a11yquest-playwright/scripts/script-loading-operation.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs)

**Decision.** Keep an undeclared script requested through `appendChild` blocked. A verified caller and an exact address do not establish which element initiated the request. The host has already requested the file when it checks the response. Withhold the response from Chromium and stop. Do not try the request again.

**Evidence.** Two [isolated pages](../../../web/script-media.test.mjs) used identical HTML, parent script bytes and child address. The parent created a script element, set its address directly and called `appendChild`. At one viewport width the page had bound that method to insert another element with the same address. Each page showed one matching element. Only one had connected the element created by the parent. Chromium reported the same request type, address, caller and location in both cases. In a third case, two elements referenced the same address and Chromium reported one request with the same caller. Its request event gave no link to the inserted node. Even a creation stack for a node cannot supply that link. The comparison inspected the page only to establish the test outcome.

**Explanation on refusal.** Start from the [verified location](#script-loading-operations) in the already parsed parent. Only one matching insertion call qualifies. Use the existing parser's scope information to trace its argument. Never run the source, inspect the live page for proof, search another scope by name or fetch another file. Each category describes the code the guest could inspect. None establishes which branch ran.

| Evidence at the call | What remains unverified |
| --- | --- |
| Indirect creation, alias or unsupported argument | Which element the script created |
| Multiple writes to the variable or address | Which value reached the call |
| No direct address write between creation and insertion | Where the address came from |
| Function parameter, other variable or expression | Which address the code received or calculated |
| A literal resolves to another address using the document URL | Why the requested file differs |
| Additional references or different scopes | How the element reached the call |
| One matching literal and a direct reference | Which element actually requested the file |
| Analysis unavailable | How the element obtained its address |

Conflicting or duplicate browser requests cannot establish a unique caller. The one-use guest decision, request and time limits, scope, [direct import rules](#direct-script-imports), response checks, script error stops, evaluation block and script-free steps stay in force. Each fresh guest must verify its own actions and arrivals. The explanation exists only for that interruption. Keep source, paths, identifiers and positions out of the message. Keep the explanation out of saved plans, handoffs and ZIPs.

**Verification.** With cached packages run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='script insertion|direct import|script loading operation|script initiator|inline script|blocked evaluation recovery keeps one grant' web/script-media.test.mjs web/interactive.test.mjs web/browser.test.mjs`.

- [Controlled guests](../../../web/script-media.test.mjs) withheld the file in all three comparison cases and fourteen additional cases. The browser received only the document and original script. Independent replay completed for the approved direct import and stopped on thirteen changes, including replacement by the matching insertion. An interrupted grant could not be reused. The next guest started with empty storage and cookies.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) distinguished an unlinked literal from a parameter on the next visit. Both messages retained the first unconfirmed instruction without disclosing either file.
- [Public retest](../unfamiliar-site-sessions.md#script-insertion-retest) records the first stop separately.

### Script addresses supplied through parameters

[#209](https://github.com/coryj627/a11yquest/issues/209) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Controlled guests and ZIPs](../../../web/script-media.test.mjs) · [Browser observer](../../../skills/a11yquest-playwright/scripts/script-initiator.mjs)

**Decision.** Keep withholding the response when a verified script adds an undeclared script through a function parameter. A reviewed list can establish which bytes were expected at an address. In this comparison it could not establish which element asked for them or what address the function received. The guest stops before the first unverified action. No new inventory setting, permission or author input is available.

**Comparison.** Declare the expected relationship in the isolated test before opening a page. Pin the document and parent addresses and bytes, both call locations in the parent, the child GET address, status, media type, disposition and content digest. Hold the child response at the simulated host. Compare the original document and response with Chromium’s request, call stack and parsed parent identity from `Network.requestWillBeSent` and `Debugger.scriptParsed`. The [existing check](#script-insertion-evidence) also verifies the caller against the original declaration and delivered source. An address supplied at runtime does not satisfy the [direct import rule](#direct-script-imports).

| Isolated case | Reviewed evidence before delivery | Browser result |
| --- | --- | --- |
| The function adds the element it created | Exact match | Response withheld |
| A different element requests the same file | Exact match | Response withheld |
| The function receives another address and a replacement element requests the reviewed file | Exact match | Response withheld |
| Change just the request, the calling function, the response bytes, the document bytes or the parent bytes | Each of the five changes differs in its own field | Response withheld in all five |

The fixture varied the viewport to select each branch. Only the comparison inspected the argument and the connected element to establish what actually happened. Each case had one element declaring the same integrity value. The first three had the same file bytes, too. A matching digest cannot distinguish them. The child never reached Chromium, so there was no browser integrity verdict on that response. The guest used no extra request, page-supplied inventory, filename inference or model call.

**Operator cost.** Even one dependency would require three addresses and content digests, two source positions and the response details from a trusted source. Changes as small as one space in the document or parent would require renewed review. The author cannot supply the missing browser evidence by editing a step. The [interruption message](../../../web/app.js) tells them to keep their wording. The list exists only in the test.

**Verification.** With cached dependencies run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='parameter dependency|script insertion|direct import|script loading operation|script initiator|script source diagnostics|script verification|blocked evaluation recovery keeps one grant' web/script-media.test.mjs web/interactive.test.mjs web/browser.test.mjs`.

- Each isolated guest received only the page and parent. Inactive or conflicting declarations could not establish the relationship. Duplicate, ambiguous or stale requests still fail the existing source and timing checks. Keep the one-use decision, original request and time limits, isolation, blocked evaluation, script errors and script-free steps.
- The same approved journey used a direct import at 800 CSS pixels and a function parameter at 420. The [isolated replay fixture](../../../references/playwright/document-transport.mjs) varied only the viewport. Two fresh ZIP runs received identical page and script bytes. The narrow run stopped on the source check without confirming an action. The wider run independently verified the checkbox. The existing ZIP checks also stopped on changed or missing files. Earlier approvals keep their original checks.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) verified the source explanation, the first unconfirmed action and the absence of a save option or file details. The [public retest](../unfamiliar-site-sessions.md#parameter-dependency-retest) remains separate from the controlled comparisons. [#211](https://github.com/coryj627/a11yquest/issues/211) proposes testing recovery with the script still blocked.

### Browser evidence before script delivery

The [separately isolated browser comparison](isolated-browser.md) tests a different trust boundary with fixed synthetic files. It grants no public read or execution permission and adds no fallback to the guest or its exported script.

[#220](https://github.com/coryj627/a11yquest/issues/220) · [Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Isolated comparison](../../../references/evaluation/script-insertion.test.mjs) · [Reason for the comparison](../unfamiliar-site-sessions.md#original-journey-retest)

**Decision.** Keep withholding the undeclared script and stop before acting. Chromium could distinguish the original element from a replacement in these fixtures. It could also show the function’s address argument. The observations could not establish that only that element would use the response. No debugger pauses, new permissions or exceptions enter the runner or ZIP.

**What we measured.** The document and parent script stayed identical across seven viewport layouts. The real guest guard ran on each with and without an additional test observer. The simulated host held the declared parent so the observer could attach before execution. It held the child response until the comparison finished. Only the document and parent reached Chromium. Every guest began with empty storage, made three host requests and stopped on one source refusal.

The observer matched the parsed parent to its bytes, paused at a known function entry and on changes to the document head, and read local variables without evaluating an expression in the page. The mutation breakpoint identified the parent container. The test compared the local script object’s browser node ID with each inserted node in the same document. It retained removal events and compared creation locations for connected scripts. The [network event](https://chromedevtools.github.io/devtools-protocol/tot/Network/#event-requestWillBeSent) supplied a request ID and caller stack. It had no node ID to link the request directly to an element.

| Isolated layout | Evidence available before releasing the held response to the guard |
| --- | --- |
| Original element | The local object matched the inserted node. Its address matched the argument and request. |
| Replacement with the same address | The inserted node differed from the local object. |
| Replacement with a different argument | Both the object and the argument differed from the inserted node and its address. |
| Changed address on the original | The argument, node and request all showed the changed address. |
| Detach after insertion | The insertion and removal were observed even though the element was gone at inspection. |
| Add a second active element | Two nodes, one request. |
| Add an inert clone instead | Same observed argument, calls, node relationships, attributes, creation locations and request as the two active elements. |

**How we scored the last pair.** Separate offline pages used the same policy and aborted the sole child request without a body. Fixture listeners counted trusted errors at each element after the observations were frozen. Both active elements received an error. With the inert clone only the first did. The result held with and without pauses. The test used those listeners solely to score the comparison. An extra connected node is insufficient to prove that it consumed the response.

**Timing and missing evidence.** Attaching after the request missed the argument, insertions and request event. In six rounds with alternating order on Chromium 160, the second insertion was still unobserved at host request time in all 12 two-node layouts. Both insertions were visible when the simulated host waited. Across 42 pairs the median time from holding the parent to finishing the comparison was 30.9 ms without the extra observer and 37.2 ms with it. The median paired increase was 6.3 ms. These local measurements exclude browser launch and public network time.

In six more pairs the host returned the refusal immediately. Navigation reached `DOMContentLoaded` before closure in six ordinary runs and zero paused runs. The paused observer recorded one insertion in each. All 12 stopped. Pausing affected the event order we wanted to measure. Waiting for a second event cannot resolve the two matching observations above. The 30-second guest limit and 64-request ceiling are unchanged.

**Independent replay.** A wide layout that requested only the declared parent verified the header link and arrival. One extracted ZIP independently repeated it. Seven more fresh extractions of the same ZIP used the same document and parent bytes at the seven widths above. Each stopped on the unapproved address before the host requested the child. Each made two host requests and verified zero actions. The first test expected the later source refusal. The saved script list rejected the address earlier. The test now requires that earlier stop and exact request count.

Run `A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/script-insertion.test.mjs` with cached dependencies. The test reports timings without requiring a particular race order. This comparison made no public visit and establishes no result for the [original human task](../unfamiliar-site-sessions.md#original-journey-retest).

### Recovery with a script withheld

[#211](https://github.com/coryj627/a11yquest/issues/211) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Isolated comparison](../../../references/evaluation/script-refusal.test.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs)

**Decision.** Retain the stop before acting. The guest can identify the network request it refused. The tested observations cannot establish that the refusal accounts for every script error. Keep the file out of Chromium. Do not substitute a response, suppress an error, retry or ask the author to rewrite the step.

**What the browser could verify.** The production guard stopped on all three controlled layouts. It matched the original page and external caller, found no declaration for the added script and identified a [function parameter](#script-addresses-supplied-through-parameters). Only the page and parent reached Chromium. An instantaneous simulated response sometimes arrived before the caller report. The fixture releases the simulated response to the host after parsing so the comparison exercises a verified caller. No production wait changed.

Separate offline pages used the same page policy and aborted the script request through Playwright. The comparison matched the failed Playwright request by object identity and Chromium’s `Network.loadingFailed` by request ID. A private listener tracked script insertions and identified the connected candidate before the abort. This distinguished a trusted error from a replacement element showing the same address. The test also compared a DOM snapshot, resource timing, caller location and digests of the original page, parent and withheld content.

**What remained ambiguous.** The same page and script bytes produced all three cases below at different viewport widths. A temporary component mounted and then left the page. Only the test inspected its element listeners to determine the actual outcome.

| Case | Failed network requests | Trusted script errors seen at the window | Trusted errors at the elements |
| --- | ---: | ---: | ---: |
| One request on the page | 1 | 1 | 1 |
| A component also used the same request | 1 | 1 | 2 |
| A component independently failed on an empty address | 1 | 1 | 2 |

In each case the visible error came from the element identified before the abort. All the compared evidence matched. In a separate five-round check, Chromium’s detached-node inspection exposed the shared load while it was pending. Once the component held no live references, the independent failure and the single failure both showed zero detached nodes. A current snapshot cannot establish the complete history. No page message, test instrumentation or raw event log is used to grant permission.

**Independent checks.** A fresh offline page matched the first page’s refusal evidence and verified a text link, its activation, exact destination and heading. Three controls distinguished a missing link, an inactive visible link and a wrong heading. Twelve changes gave different evidence before action, including an absent refusal, different request, changed bytes, missing or synthetic events, repeated attempts, an out-of-scope request, a thrown exception and an unhandled rejection. These controls show why separate action checks matter. They cannot resolve the identical observations above.

**Verification.** With cached packages run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='withheld script|parameter dependency|script insertion|direct import|script loading operation|script initiator|script source diagnostics|script verification|blocked evaluation recovery keeps one grant' web/script-media.test.mjs web/interactive.test.mjs web/browser.test.mjs references/evaluation/script-refusal.test.mjs`.

- The [keyboard and Guidepup Virtual check](../../../web/browser.test.mjs) covers the first unconfirmed instruction and the optional **Script check details** disclosure at 320 CSS pixels. No file details or save option appear.
- [Fresh ZIP tests](../../../web/script-media.test.mjs) verify the approved direct import and stop on insertion with identical files, changed or missing dependencies and late or repeated requests. There is no new replay permission or saved recovery state. One-use grants, isolated storage, deadlines, request limits, script-free stages and blocked dynamic evaluation remain in force.
- Keep the [original public retest](../unfamiliar-site-sessions.md#withheld-script-retest) separate from the offline comparison. The [comparison with scripts disabled](#comparing-link-navigation-with-and-without-scripts) also ruled out automatic fallback.

### Script source diagnostics

[#185](https://github.com/coryj627/a11yquest/issues/185) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Source checks](../../../skills/a11yquest-playwright/scripts/static-styles.mjs) · [Reasons](../../../skills/a11yquest-playwright/scripts/script-source-diagnostic.mjs)

**Decision.** Explain the first refused [inline disposition on an external script](#inline-disposition-on-external-scripts) when the guest cannot verify the source. A reason cannot grant permission. The guest has already requested the file. It closes before delivering that response to Chromium. Keep the instruction unconfirmed.

- Identify steps with scripts disabled and checks without a current document. Distinguish a check that started too late from a document replaced or sealed during verification. Identify a declaration already used on this document.
- Inspect the same original HTML in the existing offline, scriptless parser. The live page cannot supply this evidence. After a refusal, use the native URL parser to recognize a matching address with a disallowed spelling. Next look for a matching but ineligible script entry, including inactive template content. Then look for an early loading hint (`preload` with `as="script"` or `modulepreload`). Otherwise report that no entry matched. These observations cannot establish what initiated the request.
- Keep the first reason as a fixed category. The local explanation and failed visit record contain no file details. Discard temporary matches with the document. Do not add a request, retry, prompt, site exception, permission or dependency. Preserve the reviewed runner bytes. An independent replay still needs fresh verification of the file, controls and result.

**Verification.** Run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='script source diagnostics|inline script' web/script-media.test.mjs web/browser.test.mjs web/interactive.test.mjs` with cached dependencies.

- [Controlled cases](../../../web/script-media.test.mjs) check that refused script responses never reach Chromium, an authorization works only once and a subsequent guest starts clean. The approved ZIP succeeds on the original fixture and stops after removal, substitution with an early loading hint or replacement with an ineligible entry.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) distinguish missing entries and early loading, announce the first unconfirmed instruction and expose no file names. Keep the [public result](../unfamiliar-site-sessions.md#script-source-retest) separate from these checks and the pending human session.

### Script request initiators

[Issue #191](https://github.com/coryj627/a11yquest/issues/191) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Observer](../../../skills/a11yquest-playwright/scripts/script-initiator.mjs) · [Guest guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs)

**Decision.** Explain what requested a script only after the [original source check](#script-source-diagnostics) has refused it. The host has requested the file and withholds it before delivery. Do not retry, authorize a dependency or change a verified action. No extra prompt, network request or site rule. Keep the caller explanation out of the approved plan and generated test. The [refusal check](#recovery-after-distinct-evaluation-refusals) reuses the same browser source evidence independently.

**Evidence.** The Playwright route does not expose a Chromium request identifier or the bytes of the requesting script. Observe the guest’s existing Chromium session passively with pauses disabled. Do not retrieve source through the debugger. Match a unique script GET on the current document, frame and loader. Require the original document response to have passed the guard and reached Chromium. Repetition, redirects, stale documents, unavailable events and mismatches cannot establish a caller. Discard the temporary records on confirmation, document change or close. Only a fixed category enters the failed visit record.

| Browser evidence | What the author can learn |
| --- | --- |
| Parser request from the current document | The browser asked for the file while reading the page. |
| Preload flag or preload initiator | The browser requested early loading. This observation is separate from an early loading hint found in the original HTML. |
| Script request with a delivered import source but no call frame | Chromium indicated an import. Its caller remains unverified. Static imports in the comparison preceded a parsed script event. |
| Direct call frame and matching parsed code | Identify code in the original document or a checked external response. Match the script identifier, default context, frame, address and Chromium’s source digest. Compare the exact UTF-8 source range for inline code or all verified external bytes. Exclude renamed sources and live edits. |
| Insufficient or conflicting evidence | Say that the browser could not tell what requested the file. Never substitute a file name, matching host, live element or page message. |

**Limits.** In the controlled comparison a later script insertion and a dynamic import both supplied a script stack. A matched caller cannot establish which method was used, whether the file was required or whether it is safe to run. The evidence supports identifying a caller in these cases. Caller identity alone requires a refusal, including on independent replay. The [direct import check](#direct-script-imports) also requires an exact expression and request match.

**Report comparison.** The [public retest](../unfamiliar-site-sessions.md#script-initiator-retest) stopped at a different check. In a separate offline comparison, one call at one position under two enforced policies and two calls at that position under one policy each produced two enforced audits, two trusted events and two guard signals. One call under one policy produced one of each. Enabling the observer left the counts unchanged. The explanation reports multiple notifications without counting attempts. The [follow-up comparison](#comparing-evaluation-reports) under [#193](https://github.com/coryj627/a11yquest/issues/193) tested whether the two cases can be distinguished.

**Verification.** With cached packages run `A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='script initiator|script source diagnostics|inline script|blocked evaluation recovery' web/script-media.test.mjs web/browser.test.mjs web/interactive.test.mjs`.

- The [browser and protocol cases](../../../web/script-media.test.mjs) cover the categories above, byte drift, conflicting identities, repeated requests and a missing observer. The first non-ASCII sample lacked a declared encoding. Chromium decoded it differently from the UTF-8 comparison and the result was unknown. Explicit UTF-8 matched and an explicit incompatible encoding remained unknown.
- Check delivery counts, spent grants, clean storage, the [script-free step and evaluation block](../../../web/interactive.test.mjs), approved ZIP replay and refusal of altered pages. Compare previous runner bytes and reopen archived approvals.
- [Keyboard and Guidepup Virtual](../../../web/browser.test.mjs) check the explanation and first unconfirmed instruction without exposing source data. Keep the original human check open.

### Verified stylesheet versions

[Issue #126](https://github.com/coryj627/a11yquest/issues/126) · [Author guide](../web-authoring.md#explore-a-new-site) · [Shared stylesheet checks](../../../skills/a11yquest-playwright/scripts/static-styles.mjs) · [Browser and ZIP tests](../../../web/interactive.test.mjs)

New interactive journeys show the stylesheet rule before **Allow exploration**. The same choice covers the verified resources. Refusal makes no request. A cancellation ends the visit, including any pending stylesheet load. AI, save, run and export decisions stay separate.

1. Only a main-frame stylesheet GET to the exact landing origin is eligible. Its path must pass the existing public and consequential-action checks and end in `.css`. Page, link, script and data requests gain no query permission.
2. Accept exactly one lower-case key from `v`, `ver` or `version` and a canonical numeric release such as `2.14.7`. Each of one to three components is 0 to 999 with no leading zeros. Reject additional or duplicate keys, empty values, encodings, fragments, arbitrary strings and long numbers before dispatch. The browser’s URL parser accepts more forms than this rule allows, so validation also checks the original serialization. A version pattern cannot establish the meaning of every GET.
3. Require the exact resolved address of a stylesheet link in the current HTML response during the initial load of that document. Use Chromium’s native HTML parser in an isolated, offline, scriptless page with an inert template. This runs on demand once per document with an eligible request. A live DOM inspection alone could include links added by page scripts. A link from another document, a script injection or a CSS import alone cannot authorize the request.
4. Send the original path **and query** over the existing pinned connection, with CSS requested explicitly. Keep response type, byte, deadline, DNS and redirect checks. Never drop unknown parameters to get a different response. Wait for page load and verify the requested control on the rendered page. A missing or hidden control stops the visit.
5. Record a per-document set of address and response digests in the private receipt and reviewed script. Keep raw resource addresses and CSS out of the editor, receipts, reader packet and exported evidence. Digests are comparison data and can be guessable. Treat the ZIP as private. A new version or new address stops replay before that file is requested. Changed bytes or a missing file stop replay before the next control. A new review can establish a new baseline.

Earlier approvals retain their exact scripts and query prohibition. Only new interactive visits include the stylesheet policy marker. Restricted document checks and the restricted compiler never enable it.

**Verification.** In a synthetic page, omitting the stylesheet left the requested checkbox hidden. An exact versioned response revealed it and a clean ZIP completed the same task. A stylesheet keeping the box hidden still stopped the journey. A separate two-page case confirmed the original response on replay and stopped on a changed version, changed contents or removal. The tests cover interruption, server response restrictions and attempts to load unapproved parameters. The first two-page run exposed a race between seeing a heading and finishing the new page load. Replay now waits for that load before checking results.

### Operator-reviewed stylesheets

[Issue #128](https://github.com/coryj627/a11yquest/issues/128) · [Address checks](../../../skills/a11yquest-playwright/scripts/operator-style.mjs) · [Operator setup](../../../web/discovery.mjs) · [Guest and ZIP tests](../../../web/interactive.test.mjs)

**Decision for operator-reviewed addresses.** Keep the stop when an eligible theme or display setting has no matching rule. An HTML link, its resource type and a CSS response cannot independently establish before dispatch that a particular GET is intended for static content. An operator who controls or can independently verify a deployment can supply the exact public address and the SHA-256 of a trusted build artifact. The address limits what can be sent. The checksum limits what the browser can use after the request. Neither prevents a server from acting on a GET.

**Operator setup.** Verify the route and fixed setting against an independent deployment manifest or equivalent trusted source. Use only a public, read-only resource. Check the checksum of the exact uncompressed CSS file, for example with `shasum -a 256 styles.css` on macOS. If either source is missing, leave the setting out. Never copy an untrusted page request into configuration to get past a stop.

Add `stylesheetRules` to the private JSON file selected by `A11YQUEST_SITES` and restart the local app. This synthetic example uses the CSS bytes `label{display:block}` without a final newline.

```json
{
  "stylesheetRules": [
    {
      "url": "https://field-station.example.org/assets/styles?theme=dark",
      "sha256": "c8cb2c9d654702ab8c894518f4ee59906b2387e89d50dcc312e079504743a14b"
    }
  ]
}
```

- Omit the array or use an empty array to keep the default. Up to 16 distinct addresses are supported. Each entry has exactly the two fields shown. The checksum uses 64 lowercase hexadecimal characters. An invalid entry prevents startup.
- Every origin follows the same rules. The exact HTTPS address must pass the public checks and belong to the landing origin. A rule does not transfer to a redirect host. The path is `/styles`, `/stylesheet` or `/theme`, optionally under `/assets` or `/static`. Choose exactly one literal setting per address from `theme=light`, `theme=dark`, `media=screen` and `media=print`. Wildcards, additional fields, encoded variants, arbitrary values, credentials and fragments are excluded.
- Review shows the additional limit only if a rule could apply. **Allow exploration** covers one visit. The host takes its configuration snapshot at startup. A page, model or client cannot add rules. Before dispatch, require the original document declaration and the exact configured address. Require the existing transport and CSS checks and the expected bytes before delivery. Continue to check rendered controls independently.
- Only observed address and content digests travel with each reviewed page. The ZIP needs no operator configuration. Replay verifies the allowed syntax, exact declaration, landing origin and recorded address before dispatch, then checks the returned bytes. An added, changed or missing resource stops the run. Changing configuration affects fresh exploration only. Existing approvals retain their original scripts. Restricted mode, script loads and navigation gain no permissions.

**Comparison.** On an unrelated synthetic page the default sent one document request and stopped. The configured visit sent the document and one stylesheet, verified the checkbox and produced a working independent ZIP. Keyboard and Guidepup Virtual review used the same single visit decision. Changed origins, unknown or extra settings and script-created links stopped before dispatch. Changed bytes or the wrong response type stopped before delivery. A correctly reviewed file that hid the control still left the task incomplete.

### Withheld stylesheets

[Issue #131](https://github.com/coryj627/a11yquest/issues/131) · [Interactive guard](../../../skills/a11yquest-playwright/scripts/interactive.mjs) · [Replay and control tests](../../../web/interactive.test.mjs) · [Keyboard and Virtual tests](../../../web/browser.test.mjs)

**Decision.** A stylesheet can be unnecessary for verifying one journey and essential for another. Under the same **Allow exploration** decision, a new interactive visit can block an unsupported stylesheet locally and try the requested steps in that view. Completion establishes what worked in the limited rendering. It cannot establish how a fully styled page looks, which controls would normally be available or how a native screen reader would behave.

1. Only consider a main-frame, non-navigation stylesheet GET during the initial load of its document. Require the exact landing origin, a public path with a simple extensionless final segment, a query and an exact declaration in the original response. Apply the [existing offline declaration checks](#verified-stylesheet-versions). Charge each attempt against the same limit of 64, including requests stopped locally.
2. Keep operator configurations strict. A visit with applicable operator rules cannot use this path. An address matching the operator setting syntax still needs a rule. Ordinary CSS files, scripts, navigations, other origins, runtime insertions, unsafe addresses and invalid responses keep their existing checks. A failed fetch cannot be reclassified as optional.
3. Abort the request through Playwright before any host lookup or dispatch for that resource. Never remove the query, retry or supply substitute CSS. Record the count separately from fatal boundary violations. The decision screen warns about the possibility. Review, saved results, the reader handoff and export identify the limited rendering when it occurred.
4. Require the same independent rendered evidence for every action and result, including the scoped target, initial state, interaction method and stopping point. Missing or ambiguous targets and unverified effects prevent a save. The [reader handoff](../../../web/reader-handoff.mjs) carries the count only.
5. Bind the exact address digest to its own document as `withheld`, distinct from an approved content digest. The ZIP carries no raw stylesheet address or parameter. A digest may be guessable, so keep the ZIP private. On replay the page must make the same set of eligible requests and each omission must be blocked again. Addition, removal, movement or substitution stops replay. Never grant fetch permission from a withheld entry. Older approvals retain their original bytes and behavior.

**Verification.** Before the change, the unrelated five-action example stopped during page setup. Afterward the browser sent two document requests, blocked one stylesheet and verified focus, a scoped link, two expanding controls and a checked box. A separate two-page example required both omitted and verified CSS resources. Both ZIPs completed after clean offline installation. Negative controls covered changed addresses, scope, effects, missing and ambiguous targets, late loads, source and response checks, and the request limit. Keyboard and Guidepup Virtual exposed the limitation at 320 CSS pixels.

### Author-selected case

Unrelated examples verified keyboard review, Guidepup Virtual reading of the decision, a five-action journey through a scoped link and two expanding buttons to a checked filter, and independent ZIP replay. Changed scope, a different destination and a prechecked or resetting checkbox stopped replay. The automated authoring check does not establish independent use with a native screen reader.

The first [#56](https://github.com/coryj627/a11yquest/issues/56) interruption and subsequent clarification remain separate. The interactive reassessment used the clarified section and preserved the original action methods. Two requests were sent. The browser stopped on a stylesheet during setup, before the first control. No journey was saved. A separate start-page diagnostic made two requests and identified a stylesheet with a query. It blocked that request before dispatch. Neither attempt contacted a model or ran a test. The evidence establishes a tool boundary. It does not establish a site defect or show that allowing this resource would complete the journey.

**Separate #126 reassessment.** After the unrelated tests, the clarified brief reached the starting site under one guest allowance. The browser sent two page requests and stopped on a stylesheet address without a CSS filename. No control was reached. A separate start-page diagnostic sent two page requests and found that the stylesheet parameter also fell outside the numeric version rule. In each case the stylesheet request was blocked before dispatch. Neither check used AI, saved a journey or ran a replay. The results leave independent completion open under [#56](https://github.com/coryj627/a11yquest/issues/56).

**#128 evaluation.** The earlier diagnostic supplied no independent deployment evidence or trusted stylesheet bytes. The [operator rule](#operator-reviewed-stylesheets) therefore leaves the stop in place. No new live request was made during #128. Keep the site, request, parameter names, values and raw evidence private.

**Separate #131 reassessment.** The preserved clarified request ran once under a single guest decision. The browser withheld one stylesheet, sent 20 requests and stopped on an unsupported response during setup. No control was reached. A separate start-page check sent 16 requests, withheld one stylesheet and observed a script served as `application/x-javascript` with HTTP status 200. The guard rejected the response. The first attempt recorded only the response category, so its precise cause remains unconfirmed. Neither check used AI, saved a journey or ran a replay. [#132](https://github.com/coryj627/a11yquest/issues/132) tracks the script question separately. Independent authoring remains open under [#56](https://github.com/coryj627/a11yquest/issues/56).

**Separate #132 reassessment.** The preserved clarified request sent 22 requests, withheld one stylesheet and accepted nine script responses with the legacy type. A script error stopped the visit before the first control. A separate start-page diagnostic sent 22 requests, withheld one stylesheet and accepted ten such responses. Its first observed exception referred to browser storage and the sandbox. The first attempt recorded only the error category. Neither check used AI, saved a journey or ran a replay. [#134](https://github.com/coryj627/a11yquest/issues/134) tracks isolated storage evaluation. The evidence leaves the task under [#56](https://github.com/coryj627/a11yquest/issues/56) unresolved.

**Separate #134 reassessment.** The clarified guest visit stopped during setup on a request with a query, before the first requested control. The earlier script error did not recur. A separate start-page diagnostic observed a same-origin GET via `fetch` with a parameter. Each check sent 22 requests, withheld one stylesheet, accepted 11 legacy script responses and blocked the queried request before dispatch. The first check did not identify its exact type. These checks preceded the final handling of blocked service worker registrations, which was verified on synthetic pages only. Neither check used AI, saved a journey or ran a replay. [#136](https://github.com/coryj627/a11yquest/issues/136) tracks whether a blocked background request must end the visit. Its necessity and safety remain unknown. [#56](https://github.com/coryj627/a11yquest/issues/56) remains open.

**Separate #136 reassessments.** The first prototype permitted one local denial. The clarified journey stopped during setup on a request with a query. A separate starting-page check observed two distinct same-origin `fetch` GETs. The revised guard allowed multiple distinct denials under the same limit. A new guest attempt also stopped on a query. Its separate starting-page check observed two `fetch` reads followed by an XHR GET. Both diagnostics kept the queried data requests off the network. Neither journey attempt identified the exact triggering type.

Each of these four visits sent 22 permitted requests, withheld one stylesheet and accepted 11 legacy script responses. No requested control was verified. The final change to detect suppressed rejection reports was tested on synthetic pages only. No model call, save or replay occurred for this case. [#138](https://github.com/coryj627/a11yquest/issues/138) covers XHR separately. Independent authoring remains open under [#56](https://github.com/coryj627/a11yquest/issues/56).

**Separate #138 reassessment.** The clarified journey itself recorded a same-origin XHR GET with a query during setup. The browser blocked it before dispatch and stopped before the first control. It sent 22 permitted requests, withheld one stylesheet and accepted 11 responses with the legacy script type. There was no debugger, second diagnostic visit, AI transfer, save or replay. The interruption establishes a tool boundary. Whether the site could recover remains unknown. [#56](https://github.com/coryj627/a11yquest/issues/56) stays open.

**Separate #149 reassessment.** One fresh visit used the clarified five actions. A request failed the path check during setup. The browser stopped before the first control, after 22 permitted requests, one withheld stylesheet and 11 accepted responses with the legacy script type. The diagnostic identified neither the exact path rule nor the type of request. Setup ended before the browser could confirm the full set of denials. There was no retry, AI transfer, save or public replay. Menu behavior on this site remains unverified.

**Separate #151 reassessment.** One fresh guest visit with the clarified five actions stopped during setup. A same-origin XHR GET with a query reached the protected shopping-bag path rule. The browser denied it locally before dispatch. This explains the interruption without establishing whether the request would read or change anything. The browser sent 22 permitted requests, withheld one stylesheet and accepted 11 responses with the legacy script type. No control was confirmed. There was no retry, model transfer, save or public replay. Menu behavior and independent completion remain open under [#56](https://github.com/coryj627/a11yquest/issues/56).

**Separate #153 reassessment.** The clarified journey reached the first observation after three confirmed local background denials, including one shopping bag XHR. The browser sent 29 permitted requests, withheld one stylesheet and accepted 18 responses with the legacy script type. A permission check stopped the journey before the first focus action. No control was confirmed.

A separate fresh guest inspected only the starting page. The browser closed before the local decision check. One link matched the requested top navigation scope. Its destination contained a purchase term and triggered the existing protected-action rule. The label, named section and control ancestors did not match a restriction. No focus, activation, provider transfer, save or public replay occurred. The observation cannot establish whether the menu would open. [#56](https://github.com/coryj627/a11yquest/issues/56) remains open.

**Separate #155 reassessment.** The browser verified keyboard focus on the requested top navigation link. The requested next link was absent from the observations before and after focus. The required menu check stopped the journey before any link activation. No complete step was credited.

A separate fresh guest verified hover on the same control and stopped on the opening page. Neither the requested link nor the named section heading was visible in the navigation at the check. Each guest sent 29 permitted requests, withheld one stylesheet and three background requests including the shopping bag XHR, and accepted 18 legacy script responses. No protected destination was opened. Neither check used a model, saved a journey or ran a public replay. The hover comparison leaves the author's focus instruction unchanged.

A separate synthetic comparison exposed a timing limitation. Both methods verified an immediate opening and stopped when the same panel appeared after 500 ms. The public evidence cannot establish whether timing, the limited rendering or another interaction explains the missing menu. Independent completion remains open under [#56](https://github.com/coryj627/a11yquest/issues/56).

**Separate #157 reassessment.** The first guest verified focus on the requested navigation link. The named section and next link were both absent at the first check and at the end of the bounded wait. A separate fresh opening-page comparison verified hover and observed the same absence. Neither guest activated a link. The requested focus instruction remains unchanged.

A third fresh guest inspected the opening document without interacting. No exact match for either requested label appeared among the inspected navigation elements, including hidden ones. This check cannot rule out content created later, different wording or a different rendering. Each visit sent 29 permitted requests, withheld a stylesheet and three background requests including one shopping bag XHR, and accepted 18 legacy script responses. No provider transfer, save or public replay occurred. The public checks preceded the extension to ordinary pages without a denied XHR. The public cause and independent author completion remain open under [#56](https://github.com/coryj627/a11yquest/issues/56).

**Separate #159 reassessment.** Two fresh guests inspected the opening page without interacting. The first found the requested top-level link in the delivered document and the rendered navigation. Its list item contained no separate button and the link declared no disclosure relationship. Neither requested label appeared literally in the opening response or the 19 delivered scripts. Checks of rendered text, accessible names and hidden elements found neither the section nor the requested link.

The second guest repeated the content comparison. A local inspection matched the blocked request paths to their uses in the delivered document. The reusable comparison counts quoted Fetch paths and leaves interpretation to the operator. The opening document explicitly configured a submenu data source. A same-origin Fetch request with a query matched its path and was blocked locally during setup. The other Fetch and the shopping bag XHR were separate. The guest received no data from that source. The unseen response might contain different wording or no matching items. This finding cannot establish that allowing it would complete the journey.

Each guest sent 29 permitted requests, withheld one stylesheet and three background reads, and accepted 18 legacy script responses. The checks took about 1.2 seconds each from launch through inspection. Neither guest moved focus, hovered, activated a link, called a model, saved a journey or replayed the public route. The original focus instruction and [independent authoring study](https://github.com/coryj627/a11yquest/issues/56) remain open.

## Restricted one-page check

The local app can check whether one public HTML document opens. Review the starting address and the [local observation](guest-observations.md) the app proposes to keep. The browser cannot act on the brief. The editor receives a page or dialog summary with counts, or a notice that the view was unavailable. Page text, cookies and session state stay out of the editor. Success establishes only that the page opened under these restrictions.

The existing prepared sites, accounts, guest tests and ZIP history retain their original policies. Prepared review never falls back to discovery. The visit-disabled study has no discovery capability. The [restricted exploration workflow](observed-interactions.md) uses this same network boundary in a separate visit and requires a new decision for each link.

## Entering a domain

The author-selected follow-up to [#56](https://github.com/coryj627/a11yquest/issues/56) stopped at the address field before any visit. [#120](https://github.com/coryj627/a11yquest/issues/120) lets an author enter a public domain with or without a trailing slash. A domain alone lacks the scheme required by the browser’s URL input and URL parser. The editor accepts text with a URL keyboard. The [shared helper](../../../web/guided.js) adds HTTPS and lowercases a bare ASCII domain. Enter a full address for a path.

The host applies the existing address policy before showing the destination. Prepared addresses stay on their prepared route. Refusing a new visit retains the typed domain and instructions. The page check requires the exact reviewed URL on approval. Exploration binds that URL to its single-use decision. A domain never authorizes a redirect or a different host.

The [address tests](../../../web/discovery.test.mjs) cover local review, no DNS before permission, invalid input, exact approval and keyboard recovery. The [provider tests](../../../web/provider.test.mjs) check that the same observed page still matches after switching between the domain and full address.

## One decision per visit

The [server](../../../web/server.mjs) exposes discovery through the same authenticated local transport as authoring. The [workspace](../../../web/workspace.mjs) opts in only for the interactive host. A [visit handler](../../../web/discovery.mjs) belongs to one workspace instance. It receives no project credentials, provider configuration or sign-in bindings.

| Decision | Before contacting a site | Result |
|---|---|---|
| Review | Validate the address locally and replace any earlier pending choice. No DNS lookup. | Show the exact destination, what leaves the computer, the allowed activity and limits. |
| Return | Discard the pending token. | No visit. Retain the draft. |
| Allow | Match the pending token and exact displayed address within five minutes. Reject additional fields. Consume the choice synchronously and create an exclusive private receipt. | One fresh guest context, one document GET, 30 seconds of work and zero interactions. |
| Stop | Invalidate a pending choice or abort the active operation. A disconnected client and the deadline also stop the visit. | Close the context. Treat any already dispatched request as uncertain if verification did not finish. Never resume automatically. |

Only one visit can be active in the workspace. Reused, superseded, expired, out-of-order and foreign choices cannot initiate a request. A new process holds no old permissions. A completed visit authorizes no follow-up action, model request, save, export or replay.

Keep `visit-<id>-started.json` and `visit-<id>-finished.json` inside the private workspace. The first records the time, policy, environment, scope and address digest. The second records the time, elapsed duration, outcome, document request count, blocked request count and uncertainty. Counts describe HTTP dispatches and policy stops, not packets, DNS queries or TLS handshakes. A start without a finish leaves an unknown outcome. Check that history before considering another visit. Digests can be guessed for known addresses. Protect both records.

Policy version 2 also stores `visit-<id>-observation.json` privately after a successful read. It contains the exact page address and may contain sensitive labels. Keep it out of logs, messages and exports. A separate observation file does not establish completion without a finished receipt. Version 1 visits retain their original two receipts and have no observation.

## Network boundary

The [shared public policy](../../../skills/a11yquest-playwright/scripts/public-guest.mjs) is deliberately limited to plain public HTTPS document addresses on port 443. Use a lowercase DNS name and a simple path. It refuses credentials, IP literals, ambiguous or normalized addresses, private suffixes, query strings, fragments, encoded separators and common sensitive paths. Screening cannot establish the meaning of every path. The author must recognize the exact address and know that the visit is authorized. Even GET can have an effect.

1. After approval, resolve the absolute hostname. Inspect every answer and refuse an empty, mixed, locally assigned or uncertain set. Use Node's [BlockList](https://nodejs.org/api/net.html#class-netblocklist) with conservative exclusions based on the IANA [IPv4](https://www.iana.org/assignments/iana-ipv4-special-registry/) and [IPv6](https://www.iana.org/assignments/iana-ipv6-special-registry/) special-purpose registries. Accept IPv6 only within global unicast space covered by this policy.
2. Resolve again before each connection. Require the same checked address set and connect to one numeric address without fallback. Use a fresh [HTTPS request](https://nodejs.org/api/https.html#httpsrequestoptions-callback) with the original server name and Host header. Check certificate authorization and the connected peer before sending the GET. No browser cookies, credentials, request body, inherited agent or redirects.
3. Accept one complete HTTP 200 HTML response, at most 2 MiB, with no attachment, redirect, refresh header or content encoding. Render as UTF-8. Discard the original headers. Do not forward cookies or browser authentication challenges.
4. Keep Chromium offline with scripts, service workers and downloads disabled. The [Playwright context routes](https://playwright.dev/docs/api/class-browsercontext#browser-context-route) use the [existing request policy](../../../skills/a11yquest-playwright/scripts/network.mjs) with no permitted network origin. Only an armed, exact main-document request can receive the host response. Apply a restrictive content policy and stop on an unexpected navigation, frame, dialog, download or additional page.

If a destination moves during a visit, fails TLS verification, needs another origin or depends on scripts, external assets, a redirect, a proxy or unsupported content, stop or record the missing capability. Do not relax the rules to obtain a result. A static page may appear incomplete. The operator must control the host, its trust store, DNS, network routing, browser and private workspace. Address classification alone cannot establish how a custom network routes public addresses. Disable discovery on hosts that cannot enforce the boundary by passing `allowDiscovery: false` to `serve`.

## Comparing link navigation with and without scripts

[#213](https://github.com/coryj627/a11yquest/issues/213) · [Milestone plan](../unfamiliar-site-authoring.md#delivery-order) · [Author guide](../web-authoring.md#explore-a-new-site) · [Isolated tests](../../../references/evaluation/link-modes.test.mjs)

**Decision.** Keep each journey in its approved mode. Disabling scripts can change the address behind a link, remove a required control or make a keyboard barrier disappear. A restricted success cannot complete an interrupted interactive journey. Keep the [original stop](../unfamiliar-site-sessions.md#withheld-script-retest) and the human checks under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open. No automatic second visit or mode change.

### Keyboard comparison

On each isolated site, follow the text link in the header navigation, then the text link in a named group in the side navigation. Verify the exact address and unique matching main heading after each activation. The second page includes a same-name footer link to another address. The fixture defines the expected addresses independently of either rendering.

| Which mode verified both links | Pairs | What changed |
| --- | ---: | --- |
| Both | 1 | Ordinary text links |
| Interactive only | 3 | A script added a link, revealed it or corrected the address |
| Restricted only | 10 | Scripts hid the link visually or from the accessibility tree, changed its accessible name or written title, removed it from the Tab order, cancelled Enter or activation, changed the address, removed the section name or changed the arrival heading |
| Neither | 2 | The link was outside the requested side navigation or showed only an image |

These 16 deliberately chosen examples show possible differences. Their frequency on real sites is unknown. Each pair used identical HTML in two fresh [guest browsers](../../../web/discovery.mjs) with [synthetic DNS and HTTPS](../../../references/playwright/document-transport.mjs). Restricted mode disabled page scripts from launch. No external styles or resources varied. The 32 visits sent 80 simulated document requests. Only the intended route was requested.

- The diagnostic used the same parsed instructions in both browsers. It applied the [navigation checks](../../../skills/a11yquest-playwright/scripts/interactive-actions.mjs) to each rendered page, including the requested landmark and group. This test can check more than the restricted authoring flow supports.
- The diagnostic compared link names and their counts in Chromium’s accessibility tree with the [rendered observations](../../../web/observations.mjs). With scripts enabled, one visible link disappeared from the tree while the footer copy remained. The two views can list links in different orders, so the test checked keyboard focus separately.
- Each fixture puts the intended link first in the original Tab order. The test pressed Tab and checked focus and link identity before allowing the exact address and pressing Enter. It stopped on the first mismatch or after three seconds without navigation. It never forced focus or opened a destination directly. The first Tab stop on an unfamiliar site may be different.

### Authoring and independent replay

The [host](../../../web/workspace.mjs) received three separate briefs. Each kept its wording, stopping point and prohibition on submission. The two simple link cases used the same brief on different fixtures. No brief replaced an interrupted one.

| Request | Interactive guest | Restricted guest |
| --- | --- | --- |
| Follow two ordinary links | Verified both links | Verified both links with an individual review for each |
| Same request with a script changing the second address | Reached the changed address | Reached the original address with the same heading |
| Require the header and named side section | Verified both complete paths | Loaded the first page and stopped on the first instruction |
| Also select a tab under a heading | Verified both links and the selected tab and panel | Stopped at review before opening a page |

Only the six completed visits could be approved. The host rejected each spent starting decision. Each [ZIP check](../../../references/playwright/zip.mjs) extracted a fresh copy, checked the approved contents and required separate one-use authorization. Of 21 replays, 10 completed and 11 stopped as expected.

- Each mode pinned its own address. A different address stopped replay before the request, even with identical headings at both destinations. An incorrect heading stopped confirmation after arrival.
- The ordinary restricted ZIP kept the named group. Moving that group into the footer still satisfied its recorded scope. The interactive ZIP checked the full path and stopped. Removing the tab behavior stopped the longer interactive journey after the two links.
- Two interactive click replays still completed when the keyboard comparison could no longer reach the link by Tab or activate it with Enter. A click records only that action. A separate local [reader handoff](discovered-revisions.md#local-reader-handoff) check preserved the click and each destination and left reader position and speech unmeasured. [#215](https://github.com/coryj627/a11yquest/issues/215) now makes the [mode and activation evidence](discovered-revisions.md#guest-mode-and-activation-evidence) explicit.

**Reproduce.** With the pinned packages cached, run `A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/link-modes.test.mjs`. The 24 checks took about 85 seconds including fresh offline installations. Three further rounds of the 16 keyboard pairs agreed. No public sites, model requests or participant sessions were involved. No guest, permission or replay code changed.

## Restricted standalone replay

Use the [public guest generation procedure](../../../skills/a11yquest-playwright/references/generation.md#unfamiliar-public-sites) only for independently reviewed Public guest definitions. The host selects `compileGuest` or `--public-guest`. The [generator](../../../skills/a11yquest-playwright/scripts/generate.mjs) embeds the same policy and preserves the existing prepared script bytes. A missing or unsupported step must remain unresolved. Never substitute prepared generation to bypass this mode.

The supported replay route is an ordered sequence of exact, same-origin document links with observed transitions. Each run needs a new private permission bound to the script digest, origin, environment and ordered low-risk prefix. The file must be freshly written within five minutes. Exclusive consumption rejects reuse. The starting visit alone grants no links. The runner arms the next exact address only at authorized dispatch. There is no public sign-in, form interaction, script execution or repair in this version.

## Verification

Run these checks from the repository root with the [pinned dependencies](../workflow-controls.md#verification). They need no public site or model.

```sh
node --test web/discovery.test.mjs web/interactive.test.mjs web/browser.test.mjs references/playwright/generation.test.mjs
```

The [host and keyboard tests](../../../web/discovery.test.mjs) check local review, refusal, receipt privacy, expiration, concurrent use, isolation, interruption, explicit cancellation, changed addresses, peer mismatch, response restrictions and focus at 320 CSS pixels in forced colors. The [generated runner tests](../../../references/playwright/generation.test.mjs) check stale and reused scope files, the authorized link prefix and a changed address before a second document. Only test processes load the [synthetic transport](../../../references/playwright/document-transport.mjs). The public URL input has no loopback exception.

A separate local TLS check used a temporary certificate and a controlled server. The matching server name received one GET. A mismatched certificate name received none. The reserved site and public controls were not visited for this issue.
