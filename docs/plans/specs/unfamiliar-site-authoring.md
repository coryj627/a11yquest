# Discovery, review and evaluation for unfamiliar sites

[Parent plan and delivery order](../unfamiliar-site-authoring.md#delivery-order) · [Milestone 6](https://github.com/coryj627/a11yquest/milestone/6) · [Privacy and permission rules](privacy-and-execution.md) · [Existing interface](web-authoring.md)

This is a proposed contract. The linked modules identify reuse points in the current checkout. The new capabilities and trials still need implementation and evidence.

## Case set

[#47 — Fixtures and independent evaluation cases](https://github.com/coryj627/a11yquest/issues/47)

The [version 1 guest cases](guest-cases-v1.md) record the frozen cards, evaluator checks, local fixtures, reference runs and independent site reservation. Independent authoring results remain pending.

Freeze each starting address, environment, safe sample values, brief, one ordinary edit, allowed interactions, reset procedure and evaluator checks before tuning. Supply just the URL and ordinary brief to the authoring path. The evaluator privately verifies prerequisites and expected outcomes. The author does not write assertions or provide announcements. Keep the rubric, selectors and reference answers out of prompts.

| Case | Evidence the evaluator requires | Example edit | Milestone target |
|---|---|---|---|
| L1-link | Activate the specified link. Confirm the destination identity. A direct visit to the end URL fails. | Choose another article. | Required |
| L2-search | Enter the query, initiate the requested search, confirm results and follow the intended text link. Check the detail heading. | Change the query and intended item. | Required |
| L3-accordion | Navigate through the menu. Expand the named panel and confirm newly available content. | Open another section. | Measure |
| L3-cart | Reach the item through the menu, change quantity and confirm a cart update. Stop before any disallowed mutation. | Change quantity. | Measure |
| L4a-modal | Reach the feature, open the named dialog, change the requested value, verify it before Cancel and confirm closure. | Choose another value. | Either cancellation case |
| L4b-cancel | Reach the form, fill the supplied test values, cancel and confirm the intended return state. | Change one test value. | Either cancellation case |
| L4b-next | Reach the form, fill the values and confirm the next step. Stop before any prohibited submission. | Change one value. | Measure |

Require L1-link, L2-search and at least one of L4a-modal or L4b-cancel. Score the two cancellation cases separately. The same case must cover the original, its edit and all required replays. Never combine partial results or switch an author's requested route. Report all seven outcomes, including any restrictions or unsupported actions.

Select a search with an observable, supported, non-submitting interaction on the controlled site. The [current runner](../../../skills/a11yquest-playwright/assets/journey.spec.mjs.in) rejects native submission and Enter on form-associated controls. Never replace an explicitly requested submission with another method or silently relax these controls. Use resettable fixtures for stateful cases and stop before unapproved effects.

Use a new public site outside the two [reference journeys](../cross-site-evaluation.md#what-was-tested) and outside the local examples. Keep it out of implementation, examples, prompt tuning and any site catalog. Check it once with separate authorization before the trial. Record unavailability or drift. If the team tunes against a failed case, retain that result and reserve a different site for an independent claim.

## Permission boundaries

[#48 — Guest discovery](https://github.com/coryj627/a11yquest/issues/48) · [Existing workflow controls](../workflow-controls.md)

The [first guest policy](guest-permissions.md) implements one approved document visit and a separate, explicitly selected document-link replay policy. The [restricted workflow](observed-interactions.md) retains individual decisions. [Interactive guest journeys](guest-permissions.md#interactive-guest-journeys) are the default for new public journeys under [#123](https://github.com/coryj627/a11yquest/issues/123).

Treat the URL, page text, model response and attachments as untrusted. Keep the [local workspace transport](../../../web/server.mjs) and the current prepared-site path. Introduce explicit discovery for a new site. Never start it as a fallback after a typo, failed account setup or failed lookup.

| Author decision | What it permits | What ends it |
|---|---|---|
| Enter or edit a brief | Local parsing, screening and a preview. No target or provider request. | Changed input invalidates affected decisions. |
| Allow a guest journey | One fresh browser for the displayed sequence, limits, starting address and optional exact redirect. | The first ambiguity, unexpected operation, change of scope, cancellation, expiry or end of the sequence. |
| Allow a starting visit | One exact address in a fresh guest context under the shown restrictions. | Refusal, expiry, cancellation, use or an unexpected destination. |
| [Follow selected link once](guided-discovery.md#one-decision-for-a-link) | In restricted or local exploration, follow the chosen link at the displayed address once. Selecting a radio option alone sends nothing. | Any change to the alternatives, scope or evidence, cancellation, refusal, expiry or one use. |
| Share a proposal request | One reviewed text packet to the named provider for the stated purpose. | Any change to the packet, recipient or purpose, or consumption. |
| Allow exploration actions | The displayed, ordered low-risk actions and sample values on the observed page. | End of the permitted sequence, ambiguity, missing evidence or a changed target. |
| Approve and save | The specific reviewed definition and supporting observation mapping. | An edit starts a separate review. Saving grants no browser access. |
| Allow a test or receive a ZIP | One authorized run or one release of the previewed bytes, respectively. | Consumption or changed scope. A download carries no execution rights. |

- Validate the address before contacting the site. Permit only public HTTPS for live discovery. Reject credentials, signed or sensitive addresses, ambiguous destinations, local, private and reserved addresses. Enforce the destination at connection time as well as at initial resolution. Test address changes, IPv4 and IPv6, redirects and attempts to reach the local app. If a host cannot enforce this, disable live discovery there. Isolated test fixtures must never make local access available from the public URL field.
- Reuse the [Playwright request policy](../../../skills/a11yquest-playwright/scripts/network.mjs) for the approved origin. Extend the same protection to the exported test. Block all redirects except the single reviewed starting redirect in interactive mode. Keep the method restrictions and the blocks on service workers, sockets and downloads. Stop on new windows, unknown effects or unsupported frames. A matching origin, label or HTTP method alone cannot establish that an action is safe.
- Bind an allowance to the workspace, visit, intended sequence, current evidence, environment and limits. Consume it before use. A permitted starting visit cannot activate a control. Do not ask for a new decision inside an already permitted unchanged sequence. Cancel stops further dispatch and closes the context. Report any uncertain in-flight effect and never retry it automatically. Keep private receipts across interruptions.
- Preserve the existing visit limits of 64 actions including navigation, two occurrences of the same action and 30 seconds of browser work by default. Bound the entire discovery session as well as each visit. Separate human decision time, provider waiting and browser work. Expiry must not silently restart a visit.

## Observations and change

[#49 — Observe a rendered state](https://github.com/coryj627/a11yquest/issues/49)

The [observation implementation and verification](guest-observations.md) cover one guest document and controlled tests of decisions across pages and dialogs. [#51](https://github.com/coryj627/a11yquest/issues/51) owns permission to explore, dispatch and the ordered transition record.

Use Playwright's existing role locators, scoped accessibility snapshots, visibility, state, URL and focus observations. Reuse the [step and evidence vocabulary](journey-evidence.md#what-to-record-at-a-checkpoint). Capture only the relevant page or dialog, headings and control candidates. A browser accessibility snapshot supplies browser semantics. Reader position and speech remain unavailable until observed by the relevant reader.

| Private record | Minimum content |
|---|---|
| Discovery state | Visit and observation reference, time, exact origin and page, active scope, relevant headings, visible controls, focus and safe state. |
| Candidate | Reference scoped to this observation, role, accessible name, named container, available method, relevant safe value or destination and ambiguity. |
| Transition | Ordered path, chosen control, permission reference, dispatched action, before and after evidence, observed result or why it remains unconfirmed. |

Keep raw captures and receipts separate from the screened projection. Do not send whole trees or HTML. Prefer the cheapest evidence sufficient for the decision. Compare the same normalized fields in the same scope before reuse. An unchanged heading alone cannot establish identity. Recheck uniqueness, enabled state, current value and destination immediately before dispatch. Invalidate affected decisions and any dependent later steps on drift. Preserve unaffected observations only when their prerequisites still hold. Report changes between observations without claiming to know when the site changed.

## Model proposals

[#50 — Screened provider access](https://github.com/coryj627/a11yquest/issues/50) · [Existing text release procedure](../../../skills/a11yquest-interview/references/sharing.md)

The [provider implementation](provider-requests.md) supports [interpretation before a visit or edit](ai-context.md#interpreting-a-request) and suggestions on a previously observed page. The [author reviews the exact transfer](../web-authoring.md#request-a-first-step-suggestion). No suggestion can dispatch a browser action or approve a plan.

The operator configures the approved endpoint and limits on the local server. Keep credentials outside the project and use them only for that endpoint. Exclude secrets from the browser, model input, logs, errors, journeys and exports. Neither the visited page nor a model reply can select the recipient.

Use Sonnet 5.5 at medium effort for new requests. The [AI context specification](ai-context.md) covers assistance throughout authoring, execution support, interpretation and revision. On missing configuration, failed authentication or an unavailable or unexpected model, preserve the draft and explain how to get help. Never fall back to a signed-in assistant or another model.

- Reuse the [screening and preview helper](../../../skills/a11yquest-interview/scripts/share.mjs). Show the recipient, model, purpose, instructions and exact screened payload before transfer. Changing them invalidates release. Keep URLs with secrets, credentials, private values, cookies, full DOM or accessibility trees, transcripts and images out. Text alone must suffice. Offer a local correction or stop when sharing is declined or uncertain.
- Reuse exact approved mappings while their evidence remains current. Allow interpretation before local wording rules reject a request. For interpretation, include only the relevant brief, constraints, prior answers and screened observations with local references. The output may ask one question, propose a candidate and a check, or explain why it cannot proceed. Reject unknown fields, invented references, selectors, executable code, permissions and instructions to override policy. Ground every proposed control and result in current evidence before accepting it into review.
- Keep provider access separate from browser control. No tools, prior session history, workspace files or implicit fallback. The host owns identity, grants, revision numbers, validation and storage. Use finite per-request and total call, time and spending limits. Display the limits before release, enforce them outside the model and report unmeasured costs as unknown. Record actual usage and elapsed time privately.
- Before any separately authorized live request, use a test API and a synthetic credential. Verify that refusal or a changed endpoint prevents dispatch, authentication failures keep the draft usable and the credential appears only in authentication to the configured endpoint. Reopen and replay saved journeys with provider access disabled.

## Discovery loop

[#51 — Resolve the next interaction](https://github.com/coryj627/a11yquest/issues/51)

The [server implementation and verification](observed-interactions.md) cover same-origin public document links and controlled local search and dialog interactions. A completed candidate still needs author review and separate approval for saving and replay.

1. Keep the original wording, order, values, methods, prohibitions and stopping point. Track each requirement through clarification, proposed step or observed result. Keep unknowns explicit. Repeated lines require the [author's decision](web-authoring.md#action-wording-and-repeated-results).
2. Compare the next requirement with candidates in the current scope. Prefer observable distinctions such as the named section, dialog or label. Never choose by position. If there are two plausible matches, ask about the meaningful difference before acting. If none can be verified, explain the limitation.
3. Check the action and intended data against the permission. The host may perform a permitted exploration action to learn its result. A proposed result is a hypothesis until observed. Record what was sent and wait for a specific transition using Playwright's existing checks. A delay, a generic page body or the mere dispatch of a command proves nothing.
4. Verify changes on the control itself before leaving it. For navigation confirm the actual control, destination and identifying state. For a dialog or form confirm entry, any required changes and exit by the specified control. Verify closure or the requested return state after Cancel. Recheck the current scope after every transition.
5. End at the requested result. On interruption show the last confirmed step, the first unresolved requirement and the untouched remainder. Distinguish a missing capability, a permission stop and indeterminate evidence. Never infer a website defect or allow assistance to turn the original into an independent completion.

## Author experience

[#52 — Accessible review](https://github.com/coryj627/a11yquest/issues/52) · [Current author guide](../web-authoring.md)

The [guided review and verification](guided-discovery.md) cover four stages from a new public address to an unsaved plan. The [author walkthrough](../web-authoring.md#explore-a-new-site) explains the decisions and the separate one-page check.

Use the local app's existing HTML form, headings, dialogs, radio groups, status region and error links. Mark the current stage. Show one decision at a time and name the current page or dialog in ordinary language. Make any proposed data transfer or visit clear at the moment of choice. Keep the author in control of stopping and editing. A cancelled, superseded or delayed response cannot advance a changed brief.

Retain the current draft, accepted answers that still apply, revision source and the author's place after a failed preview. Move focus predictably to each new question or linked error. Changes to earlier choices invalidate dependent answers. Do not preselect ambiguous controls. Provide a text path for every decision. No author must know a selector, command or expected announcement.

Review the route beside the original intent. Explain each method, value, expected result, assumption, prohibition and stopping point, plus unresolved or untested work. Incomplete drafts may be revisited. Only an adequately supported route can receive an approval ticket. Exercise narrow layouts, high zoom, forced colors, keyboard-only operation and reader access through errors, refusal and restart.

## Review and replay

[#53 — Save and execute a reviewed journey](https://github.com/coryj627/a11yquest/issues/53) · [Approval and replay verification](discovered-replay.md)

The [workspace](../../../web/workspace.mjs) re-proposes prepared steps using the catalog and verifies discovered journeys from their saved evidence. Give discovered records an explicit source and version. Bind the [approved definition](journey-definition.md), screened mapping and relevant evidence to one private immutable revision. Legacy records must never silently change mode. A missing catalog entry cannot reclassify an existing record.

Reuse [review and verification](../../../skills/a11yquest-interview/scripts/review.mjs), [ordered route expansion](../../../skills/a11yquest-interview/scripts/route.mjs) and [Playwright compilation](../../../skills/a11yquest-playwright/scripts/generate.mjs). The host checks the ordered paths, identities, methods, values, scopes, transitions, stop and prohibitions alongside the definition. Reject missing or extra bindings and stale digests. A structurally valid proposal alone cannot establish that the meaning matches the request.

Reopen and verify locally after restarting with no provider. Require fresh execution permission before a fresh browser run. Preserve the current receipts, first independent outcome, five evidence channels and every later attempt. Reject a changed target before acting. Where the old reviewed intent cannot be verified, offer a separate review and keep the original untouched.

## Revision and export

[#54 — Edit and hand off one journey](https://github.com/coryj627/a11yquest/issues/54) · [Selected revision, ZIP and planning evidence](discovered-revisions.md)

An edit names the parent and proposed changes. Preserve unchanged step identities and exact sequence pins. Compare the intended delta with the resulting values, controls, route, effects and stop. A new search term can change the resulting items. Show that dependency and verify the new target before saving. Prevent stale saves and preserve the earlier run history.

Reuse the [ZIP preview and one-use download](web-authoring.md#download). Remove the discovered path's dependency on a site label in the catalog. Fall back to a neutral name with the revision and stable code when no public label is approved. Include one definition, verified browser test, setup and reset instructions, dependencies and screened summary. Inspect the inventory and checksum. Require a separate permission to run the clean extraction. No model, prior app session, raw brief, observation cache, credentials or old permission travels.

Verify a screened local handoff for [reader planning](../ilts-04-reader-plan.md). Match the exact revision and ordered paths to the observed controls, discoverable page cues, transitions, focus evidence, verification gaps and stop. Exclude unrelated content. The receiver must be able to distinguish observed evidence from assumptions. A mismatched revision or missing step invalidates the handoff. A new route without a matching reader strategy shows that no script is available. Never borrow a reference by URL or label. Keep browser, virtual and native execution statuses separate. Generalized Guidepup generation and validation on unfamiliar routes belong to phase B.

## Technical trial

[#55 — Seven-case evaluation](https://github.com/coryj627/a11yquest/issues/55) · [Results](../guest-trials.md) · [Trial procedure](guest-trials.md) · [Prior matched protocol](cross-site-evaluation.md)

The [AI-assisted trial procedure](guest-trials.md#ai-assisted-authoring) supersedes the proposed two-model comparison. Preserve the original first attempts.

1. Freeze inputs, evaluator-only checks, technical setup, allowed activity and budgets. Identify the build, browser, provider, actual model, effort, site type and tool versions. Retain the two existing examples as regression controls outside the unfamiliar-site count.
2. Record every first proposal and the reason for any clarification, intervention or stop. Check the real route, prohibition, exact control, data and stop before counting success. Reject a cover when a title is requested even if the URL matches. Keep results from development fixtures, the unfamiliar site and assisted runs separate.
3. For each admitted original and edit, record one initial validation and three independently authorized replays from fresh starting conditions, without changes between runs. Verify at least one replay from the selected clean ZIP per required revision. Record each outcome, confirmed steps, first interruption and unreached steps. A repair starts a linked series. A blocked case gets an explicit row, never a smaller denominator.
4. Evaluate Sonnet 5.5 at medium effort on the frozen requests and edits. Preserve the initial rule-based measurements and report the [AI-assisted series](ai-context.md#measurement) separately. Score intent, execution, clarifications and corrections. Record context gaps, drift, usage, time and estimated cost. Mark missing access or consent unmeasured. Keep controlled prompts separate from end-to-end results.
5. Publish a screened table for all seven cases and the independent site. Separate setup, active author time, waits, requests, model calls, cost, clarifications, edits, assistance and execution results. Include the effect of any testing restrictions and missing data. Reconcile the [closure criteria](../unfamiliar-site-authoring.md#when-to-close-the-milestone) with these records.

## Author trial

[#56 — Independent author sessions](https://github.com/coryj627/a11yquest/issues/56) · [Protocol](independent-authoring.md#unfamiliar-site-sessions-for-56) · [Findings](../unfamiliar-site-sessions.md)

For the follow-up, let the author choose the site, task and ordinary change. Accept their own wording without a template or modeled route. Record where the existing tool first succeeds or stops. Make any product changes against general examples. Keep the original request intact for reassessment and label a post-change run separately. A previously modeled site cannot establish fresh generalization. Measure approval burden under [#118](https://github.com/coryj627/a11yquest/issues/118) alongside independent completion.

Use fresh workspaces. Keep the resettable local fixtures for the directed exercises and keep the previous visit-disabled study intact. For the [two independent sessions](../unfamiliar-site-authoring.md#two-independent-author-sessions), use different author-selected public sites under the [follow-up protocol](independent-authoring.md#follow-up-after-the-directed-exercises). Obtain consent separately for participation, measurement and anonymous reporting. Limit all visits and transfers to the approved test scope. Use synthetic inputs and avoid recording keys, private content, raw speech or screenshots.

Observe at least one keyboard-only session and one screen reader session. Count people separately from sessions and disclose prior familiarity. Give a URL and goal, then a routine edit. Check understanding of a choice, refusal, recovery, what ran and which ZIP arrived. Record the first outcome before offering help. Verify the original and linked revision separately. If a person needs code, selectors, setup changes or coaching, report that intervention. An automated accessibility check cannot replace an unobserved session. Record unresolved barriers in the milestone before reviewing closure.
