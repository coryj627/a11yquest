# What the two local authoring sessions showed

[Milestone 6](unfamiliar-site-authoring.md) · [Independent authoring #56](https://github.com/coryj627/a11yquest/issues/56) · [Technical results](guest-trials-edits.md#technical-decision-for-55) · [Study protocol](specs/independent-authoring.md#unfamiliar-site-sessions-for-56)

**The author could save journeys and receive ZIPs with both access methods. Independent authoring from a self-chosen site and goal remains unverified.** The author reported having to adapt a request to the app’s expected wording and work through too many confirmations. These sessions used small, purpose-built sites and directed tasks. Both limited what we could learn.

**Current scope.** The [two new independent sessions](unfamiliar-site-authoring.md#two-independent-author-sessions) cover #56 and #118 together. The original live case remains open under [#345](https://github.com/coryj627/a11yquest/issues/345). Earlier instructions to wait for that site are part of the historical record.

## Observed outcomes

One returning participant used Chrome in two sessions on [build `402080f`](https://github.com/coryj627/a11yquest/tree/402080f5d04dac36fcafbaa42bbec826a16515e5). The participant agreed separately to participation, local observation and anonymous reporting. Access methods are self-reported. No facilitator operated the study tabs during the tasks.

| Stage | Keyboard only | VoiceOver and keyboard |
| --- | --- | --- |
| Decline and correct | The initial visit proceeded. The first title was saved and downloaded before the correction. No refusal before that visit was recorded. | The author declined a visit before any site request. On the next visit no matching control was found. A later attempt reached the intended article. |
| Choose and save | The written title was selected over an image for both saves. The first edit request was rejected. A subsequent edit succeeded without facilitator instructions. | The author chose the written title and saved the corrected draft as revision 1. |
| Revise | The second save preserved the first version, journey identity and action path. The correction became a linked revision. | There was one save. No subsequent edit or second saved version was observed. |
| Preview and receive | Both versions were previewed and downloaded. The participant identified them using filenames and file inspection. | One preview and download matched revision 1. The participant reported receiving the revision. The requested later change was absent from the saved record. |
| Understand what ran | Exploration reached the two articles. A separate test run was requested and blocked. | Exploration reached one article after the initial interruption. A separate test run was requested and blocked. |

The verified route, destination, heading, stop and local handoff matched each saved action. All three downloaded ZIPs matched the bytes released for their corresponding previews. The VoiceOver result establishes receipt of a corrected first version. Whether the participant used “revision” to mean the draft correction is unknown. Neither session established a complete understanding of the distinction between exploration and replay, or exactly what the ZIP would contain. The blocked run requests alone do not explain intent.

## Time, prompts and assistance

| Measurement | Keyboard only | VoiceOver and keyboard |
| --- | ---: | ---: |
| Local site, browser and app startup | 190 ms | 193 ms |
| Participant time estimate | Unmeasured | About 7 minutes |
| Total time in app request handlers | 491 ms | 367 ms |
| Longest individual handler | 153 ms | 160 ms |
| Starting visit previews | 1 | 3 |
| Control choices reviewed | 2 | 1 |
| Plan reviews and saves | 2 | 1 |
| Export previews and downloads | 2 | 1 |
| Local site requests | 4 | 3 |

Startup excludes facilitator preparation, Chrome launch and assistive technology setup. Participant setup, active time, waits and unrelated interruptions could not be separated. Handler time includes work inside the local service. It excludes rendering, speech and browser download time. The event counts measure requests and returned stages. They cannot count every screen read or every decision. No timing comparison between access methods is warranted.

The facilitator provided the goals and decision sequence. No troubleshooting hints were given during the attempts. Use of built-in help, visual assistance, a pointer, code or other outside help was not independently established. The first interruption in each path is retained. The sessions do not measure accessibility conformance or screen reader operation on the target pages.

## Limits of the exercise

- The facilitator supplied both URLs, the initial articles, corrections, title choice and stopping points. The keyboard card asked for a pause after the corrected save. The participant had already saved both versions and downloaded both files before a separate revision assignment. The VoiceOver card gave the complete sequence up front. The tasks were not identical.
- Each site contained three articles with text and image links. The app had an empty site catalog. Each exploration required permission and could reach only its own temporary site. The tested interface still offered unavailable options. The host refused an AI-related request and a separate run request in each session. It also refused a standalone page check in the VoiceOver session. No provider request, public visit or separate replay occurred.
- The study used local interpretation. It did not test whether an AI-assisted workflow could preserve the author’s natural wording. Five regression tests confirmed the [earlier visit-disabled study](independent-authoring.md) still works separately. Pilot sessions were excluded.
- Only action categories and relative timings went into the study log. The app saved the ordinary journey and browser evidence separately. The operator checked the three exact download hashes locally and removed the temporary workspaces and logs. The downloads stayed with the participant. Their test site addresses expired with the sessions.

## What changes next

Keep [#56](https://github.com/coryj627/a11yquest/issues/56) open. The next test starts with a site the author chooses and a goal described in their own words. Capture the first result before supplying examples or changing the tool. Preserve the original wording and distinguish subsequent fixes from independent success. Recheck the ordinary edit, the version received and the author’s understanding of what ran.

## Routine guest decisions

[Issue #118](https://github.com/coryj627/a11yquest/issues/118) · [Decision and verification rules](specs/guided-discovery.md#one-decision-for-a-link) · [Author guide](web-authoring.md#explore-a-new-site)

We compared [the earlier flow](https://github.com/coryj627/a11yquest/tree/32de00b6ab1d71eda0c5388359faf4668914d2f7) with the revised app in Google Chrome 159. Each check used a fresh profile, a 320 CSS pixel viewport, forced colors, keyboard navigation and Guidepup Virtual to read the app. The synthetic pages and instructions stayed the same across builds. The first measurement setup omitted the license needed to build the ZIP, then the reader stopped before reaching the download button. Restoring the file and increasing the reading limit let both versions complete the same check.

Count each button activation from a filled brief, including the local preview. “Ready” means the saved version offers revision and export directly. Both download totals include previewing the ZIP and requesting the file. The restricted example also required one radio selection in each version. The counts exclude typing, Tab presses and reading. They measure interface steps, not effort or the number of times a person considered a decision.

| One-link journey | Earlier to ready | Revised to ready | Earlier through download | Revised through download |
|---|---:|---:|---:|---:|
| Restricted guest choosing a written title over an image | 6 | 4 | 8 | 6 |
| Default interactive guest with a unique link | 4 | 3 | 6 | 5 |

In restricted mode **Follow selected link once** replaced **Apply choice** followed by **Allow this action** for eligible links. Selection alone made no request. In both modes the saved revision opened directly, removing the need to decline a separate run. Only the starting page and the chosen article were requested. All four downloads completed with no test run or AI transfer.

The [host checks](../../web/exploration.test.mjs) also covered an altered alternative, an invalid choice, expiry, refusal, disconnect, duplicate use, protected destinations and a later action needing its own permission. A freshly installed ZIP required independent authorization, completed on the original page and stopped when the destination changed. Five earlier approvals reopened and 38 prior runner variants matched byte for byte.

### Author-selected check

One author chose a public site and a multi-step goal for a VoiceOver and keyboard session in Chrome. One request outside the study operations was refused. Its type was not recorded. The first full brief stopped during local review on line 1. A navigation instruction produced an out-of-scope destination message. Two subsequent reviews stopped on wording on line 2. No browser command ran. The author did not reach the new saved revision or link decision in those attempts. Keep this interruption separate from the button counts above.

An unrelated example, “Go to Exhibits using the header navigation”, reproduced the first problem locally. The parser treated the label as an attempted change of address. [#165](https://github.com/coryj627/a11yquest/issues/165) tracks that distinction. Shortening the second instruction did not resolve it. In another local example, “Open Calendar Dialog” became a request for a dialog named “Calendar”. [#167](https://github.com/coryj627/a11yquest/issues/167) tracks literal labels and their navigation scope. Neither result establishes whether the requested controls were present on the site.

The author understood that interpretation was still in progress. The facilitator provided no replacement wording and later said further attempts were unnecessary. Other assistance and understanding of optional runs remain unmeasured. The temporary workspace was removed. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) open to revisit the original goal in the author’s own words once the app can handle it. Preserve this first interruption separately.

### Local retest

After [#165](https://github.com/coryj627/a11yquest/issues/165) and [#167](https://github.com/coryj627/a11yquest/issues/167), an automated check entered the same address and all five original lines once on [the merged build](https://github.com/coryj627/a11yquest/commit/27a37e2b6bc25058d7984a376c8f6cf894852bab). This used the local authoring screen in Chrome 159 at 320 CSS pixels with keyboard navigation and Guidepup Virtual. The earlier VoiceOver session remains the participant result.

The app kept the first link in the [header navigation](specs/guided-discovery.md#header-navigation) and the second link’s [full name, section and side navigation](specs/guided-discovery.md#literal-navigation-names). Review stopped at line 3. Focus moved to “Check your instructions”. The virtual reader announced that no page had been requested and read all five original lines. The app made no site lookup, site request or model transfer. No control, save or replay on the author’s site was verified.

[Issue #170](https://github.com/coryj627/a11yquest/issues/170) tracks a choice under a heading. An unrelated example, “Pick Compact under the Layout heading”, also stopped locally. A check needs to establish which controls belong to that section and what a choice would do. Keep later requirements intact and keep [#118](https://github.com/coryj627/a11yquest/issues/118) open until the original task can reach the participant check.

### Heading choice retest

With [#170](https://github.com/coryj627/a11yquest/issues/170), an automated check entered the original address and all five unchanged lines once in Chrome 159 at 320 CSS pixels. Local review preserved both navigation requests, the full choice and its heading. Focus moved to “Check your instructions” at line 4. Guidepup Virtual read all five lines and the notice that no page had been requested. There was no site lookup, visit, model transfer, save or replay for this brief.

A separate example, “Activate Preview Dialog”, reproduces the interruption. Review treats “Dialog” as a control type and “Preview” as its name. The author might mean a control with the full label. [#172](https://github.com/coryj627/a11yquest/issues/172) tracks that distinction. No evidence establishes the actual control, its effect or the safety of the following action.

The [controlled checks](specs/guided-discovery.md#choices-under-headings) verified selection and fresh replay on unrelated pages. The original VoiceOver result stands. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) open until the full task can reach the participant check.

### Dialog launcher retest

With [#172](https://github.com/coryj627/a11yquest/issues/172), an automated check entered the original address and the five unchanged lines once in Chrome 159 at 320 CSS pixels. Local review retained both navigation requests, the choice under its heading, the full possible button name on line 4 and the last action. Focus moved to “Check your instructions” at line 5. Guidepup Virtual read all five lines, explained that the browser cannot take the action inside the dialog and reported that no page had been requested.

There was no site lookup, visit, AI transfer, save or replay for the original task. The actual controls, dialog, focus and effect of the final action remain unverified. The [controlled checks](specs/guided-discovery.md#dialog-launchers) do not establish what that action would do. [#174](https://github.com/coryj627/a11yquest/issues/174) tracks the limitation. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) open for the original human check. The initial VoiceOver result stands.

### Dialog action retest

With [#174](https://github.com/coryj627/a11yquest/issues/174), an automated local review in Chrome 159 at 320 CSS pixels retained the unchanged address and all five lines in order. Focus moved to “Allow this guest journey?” Guidepup Virtual read all five control names and the limit on the last action. No lookup, visit or AI sharing took place during review.

A separate, single guest exploration with the same instructions stopped on a response check during the initial page load. It recorded four requests and one blocked response. None of the five actions was verified. The diagnostic did not identify the resource class or failed rule. [#177](https://github.com/coryj627/a11yquest/issues/177) tracks that gap. No AI transfer, retry, save or replay of this task occurred. The [controlled dismissal](specs/guided-discovery.md#dialog-dismissal) establishes no result on this site. Keep the initial VoiceOver result and [#118](https://github.com/coryj627/a11yquest/issues/118) open for the original human check.

### Response diagnostic retest

With [#177](https://github.com/coryj627/a11yquest/issues/177), a separate automated review in Chrome 159 at 320 CSS pixels preserved the original address and all five instructions in order. Focus moved to “Allow this guest journey?” Guidepup Virtual read all five names and the final action limit. Local review made no site request.

One fresh guest exploration stopped during initial loading. The browser counted four requests and one blocked response in 623 ms. The [response diagnostic](specs/guest-permissions.md#guest-response-diagnostics) identified a stylesheet with an inline file handling instruction. At that stage the guard rejected every nonempty Content-Disposition. The first instruction remained unconfirmed and none of the five requested actions was verified. This explains the new stop. The earlier visit recorded only the general category.

There was no retry, model transfer, save or replay of the original task. No conclusion follows about the controls or a site defect. [#179](https://github.com/coryj627/a11yquest/issues/179) tracks the stylesheet question. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) open for the original human check.

### Inline stylesheet retest

With [#179](https://github.com/coryj627/a11yquest/issues/179), an automated Chrome 159 review at 320 CSS pixels with forced colors preserved the five original lines in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names and the limit on the last action. Review made no site requests.

One separate fresh guest visit stopped during initial loading. The browser counted four requests and one blocked stylesheet response in 550 ms of browser work. The inline directive was followed by a semicolon. This is enough to rule out [bare inline](specs/guest-permissions.md#inline-stylesheet-disposition). It does not identify a parameter, prove that one was valid or establish whether any of the controls would work. No requested action was verified. [#181](https://github.com/coryj627/a11yquest/issues/181) evaluated the parameter separately.

There was no model transfer, retry, save or independent run of the public task. The controlled journeys and ZIPs are separate evidence. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open for the original human check.

### Stylesheet filename retest

With [#181](https://github.com/coryj627/a11yquest/issues/181), an automated Chrome 159 review at 320 CSS pixels with forced colors kept the original five lines in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names and the limit on the final action. No site request occurred during review.

One fresh guest visit counted 20 requests and one blocked response in 706 ms of browser work. Three inline stylesheet responses passed verification. Initial loading stopped on a script response in the [inline disposition category](specs/guest-permissions.md#guest-response-diagnostics). That category does not establish whether the field was unique, bare or parameterized. No requested action was verified. [#183](https://github.com/coryj627/a11yquest/issues/183) tracks the script restriction.

The [controlled stylesheet checks](specs/guest-permissions.md#matching-stylesheet-filenames) are separate from this public result. There was no AI transfer, retry, save or replay of the public task. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open for the full human check.

### External script retest

With [#183](https://github.com/coryj627/a11yquest/issues/183), automated review in Chrome 159 at 320 CSS pixels with forced colors preserved the five original lines and their order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names and the limit on the last action. Review made no site requests.

One fresh guest visit counted 40 requests and one block in 947 ms of browser work. Three stylesheet responses and 34 external script responses passed the inline disposition checks. The guest could not confirm the source of another script during initial loading and stopped before delivering it. None of the five actions was verified.

The source check alone cannot tell whether the original markup lacked an eligible declaration, the page added a script later or the timing of the check mattered. [#185](https://github.com/coryj627/a11yquest/issues/185) tracks that distinction. The [controlled script and replay checks](specs/guest-permissions.md#inline-disposition-on-external-scripts) establish no public completion. There was no retry, model transfer, save or replay of the public task. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open for the full human check.

### Script source retest

With [#185](https://github.com/coryj627/a11yquest/issues/185), automated review in Chrome 159 at 320 CSS pixels with forced colors preserved all five lines in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names and the limit on the last action. Review made no site requests.

The first fresh guest visit counted 39 requests and one block in 908 ms of browser work. Three stylesheet and 35 script responses passed the inline checks. A general browser operation stopped initial loading. The guest verified none of the five requested actions. [#187](https://github.com/coryj627/a11yquest/issues/187) tracks which check fired. This category covers several operations and does not identify the cause.

A separate manual comparison used a new guest after the other browser tests finished. It stopped at the same operation category in 852 ms, with the same request and acceptance counts. Neither visit reproduced the script source refusal. The counts alone cannot show that the same files were requested.

The [controlled source checks](specs/guest-permissions.md#script-source-diagnostics) distinguish timing, a changed document, reuse and different kinds of original markup. The [earlier visit](#external-script-retest) recorded only the general script source refusal. It cannot establish whether the page added a script later or which check failed. No model transfer, save or replay of the public task. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open for the original human check.

### Guest operation retest

With [#187](https://github.com/coryj627/a11yquest/issues/187), automated review in Chrome 159 at 320 CSS pixels with forced colors kept the five original lines in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names and the restriction on the last action. Local review made no site requests.

One fresh guest counted 39 requests and one block in 894 ms of browser work. Three stylesheet and 35 script responses passed the inline checks. During initial loading the guest received a stop message. Chromium independently reported that its content security policy blocked dynamic JavaScript evaluation. The guest stopped before the first instruction and verified none of the five requested actions.

The [controlled checks](specs/guest-permissions.md#guest-operation-diagnostics) reproduced the same browser finding with both `eval()` and `new Function()`. A page can imitate a stop message. The public evidence does not establish which function was used, who produced the message, whether the page recovered or what caused the previous visits to stop. There was no AI transfer, retry, save or public replay.

[#189](https://github.com/coryj627/a11yquest/issues/189) tracks whether recovery can be verified with dynamic evaluation still blocked. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open for the original keyboard and VoiceOver check.

### Blocked evaluation retest

With [#189](https://github.com/coryj627/a11yquest/issues/189), automated review in Chrome 159 at 320 CSS pixels with forced colors preserved all five instructions in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names and the restriction on the last action. Local review made no site requests.

One fresh guest counted 40 requests and one block in 934 ms of browser work. Three stylesheet and 34 external script responses passed the inline checks. The guest withheld a further script response before delivery because the [original page had no matching entry](specs/guest-permissions.md#script-source-diagnostics). The visit ended during initial loading, before the first action. It could not establish recovery from a blocked evaluation. The evidence does not identify what requested the script or prove that an earlier visit stopped for the same reason.

On a separate [controlled journey](specs/guest-permissions.md#blocked-dynamic-evaluation) the guest and an independent ZIP verified both destinations, the choice, dialog opening and dismissal after one blocked attempt. Twelve altered replays stopped. The public journey had no retry, AI transfer, save or replay. [#191](https://github.com/coryj627/a11yquest/issues/191) tracks the missing script entry. The original keyboard and VoiceOver check remains open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Script initiator retest

With [#191](https://github.com/coryj627/a11yquest/issues/191), automated review in Chrome 159 at 320 CSS pixels with forced colors retained all five lines unchanged and in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names and the final restriction. There were no site requests during local review.

One fresh signed-out guest counted 39 requests and one stop in 822 ms of browser work. Three stylesheets and 35 script responses passed the inline checks. Dynamic evaluation stayed blocked. A second enforced evaluation report stopped the visit during initial loading. The guest verified zero requested actions. It did not encounter the earlier missing script entry before stopping, so this visit cannot identify what requested that file. There was no retry, AI transfer, save or public replay.

The [separate controlled cases](specs/guest-permissions.md#script-request-initiators) showed that one attempt can produce two reports when two rules block it. The original warning inferred multiple attempts. The revised explanation describes the reports and keeps the stop. The public evidence cannot distinguish these cases. [#193](https://github.com/coryj627/a11yquest/issues/193) tracks that question. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open for the original keyboard and VoiceOver check.

### Evaluation report retest

With [#193](https://github.com/coryj627/a11yquest/issues/193), automated review in Chrome 159 at 320 CSS pixels with forced colors preserved the five original instructions in order. Keyboard focus reached “Allow this guest journey?” Guidepup Virtual read all five names and the restriction on the last action. Local review made no site requests.

One fresh signed-out guest counted 39 requests and one stop in 961 ms of browser work. Three stylesheet and 35 external script responses passed the inline checks. Dynamic evaluation stayed blocked. The first two enforced reports pointed to different verified places in the delivered code. The guest stopped at the second report during initial loading, with the first instruction unconfirmed and zero of five actions verified. There was no retry, AI transfer, save or public replay.

The [controlled comparison](specs/guest-permissions.md#comparing-evaluation-reports) showed that matching reports can arise from one or more attempts. This visit established a difference in the reported positions. The total number of attempts, recovery and later steps remain unknown. [#195](https://github.com/coryj627/a11yquest/issues/195) tracks whether distinct refusals could support a recovery check. The original keyboard and VoiceOver check remains open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Distinct refusal retest

With [#195](https://github.com/coryj627/a11yquest/issues/195), automated keyboard review in Chrome 159 at 320 CSS pixels with forced colors preserved all five original lines in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names, the two-report limit and the restriction on the last action. Local review made no site requests.

One fresh signed-out guest counted 40 requests and one stop in 933 ms of browser work. Three stylesheet and 35 external script responses passed the inline checks. A further script response marked for inline use had no matching entry in the original page. Chromium identified a [verified external script](specs/guest-permissions.md#script-request-initiators) as the caller. The host withheld the requested response before delivering it to the browser. The evidence cannot establish which loading method the caller used, whether the file was needed or whether it was the same file involved in an earlier visit.

The guest stopped during initial loading, with the first instruction unconfirmed and zero of five actions verified. Dynamic evaluation stayed blocked. This visit ended before the guest could establish recovery. There was no retry, AI transfer, save or public replay.

On [separate controlled pages](specs/guest-permissions.md#recovery-after-distinct-evaluation-refusals), both the guest and fresh ZIPs verified the full five-action route after two distinct refusals. [#197](https://github.com/coryj627/a11yquest/issues/197) tracks the unanswered dependency question. Keep the original keyboard and VoiceOver check open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Direct import retest

With [#197](https://github.com/coryj627/a11yquest/issues/197), automated review in Chrome 159 at 320 CSS pixels with forced colors kept all five original lines in order. Keyboard focus reached “Allow this guest journey?” Guidepup Virtual read all five names, the direct import limit, the two-report limit and the final restriction. Local review made no site requests.

One fresh signed-out guest counted 40 requests and one stop in 903 ms of browser work. Three stylesheet and 35 external script responses passed the inline checks. A further script response marked for inline use had no matching entry in the original document. The guest verified its external caller and could inspect the code. The reported position did not identify a supported [direct import](specs/guest-permissions.md#direct-script-imports). The guest withheld the response before delivery and stopped during initial loading. The first instruction remained unconfirmed. Zero of five actions were verified.

Dynamic evaluation stayed blocked. The visit did not establish recovery, which loading method the site used or whether the file was needed. There was no retry, AI transfer, save or public replay. [#199](https://github.com/coryj627/a11yquest/issues/199) tracks how precisely the browser can identify the operation. The original human keyboard and VoiceOver check remains open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Script loading operation retest

With [#199](https://github.com/coryj627/a11yquest/issues/199), automated keyboard review in Chrome 159 at 320 CSS pixels with forced colors preserved all five lines in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names, both limits and the final restriction. Review made no site requests.

One fresh signed-out visit counted 38 requests and one stop in 18,672 ms of browser work. Two stylesheet and 35 external script responses passed the inline checks. The guest stopped on an unverified stylesheet during initial loading. The first instruction remained unconfirmed. Zero of five actions were verified. There was no retry, AI transfer, save or public replay.

The guest recorded no [script loading operation](specs/guest-permissions.md#script-loading-operations) on this visit. The [previous visit](#direct-import-retest) retained no source or location that could identify its operation after the fact. Dynamic evaluation stayed blocked. Recovery and the original task remain unverified.

In three separate offline comparisons, a failed lookup, a rejected connection and failed browser delivery after response checks produced the same counts and stop category. Elapsed time alone cannot distinguish them. The public evidence cannot establish whether the affected stylesheet request was sent. [#201](https://github.com/coryj627/a11yquest/issues/201) tracks that diagnostic and the next opportunity to observe the earlier script operation. Keep the original human keyboard and VoiceOver check open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Stylesheet stage retest

With [#201](https://github.com/coryj627/a11yquest/issues/201), Chrome 159 retained the five original instructions in order during automated keyboard review at 320 CSS pixels with forced colors. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names, both limits and the final restriction. Review made no site requests.

One fresh signed-out guest counted 40 requests and one stop in 776 ms of browser work. Three stylesheet and 35 external script responses passed the inline checks. No stylesheet interruption was recorded. The [previous failure](#script-loading-operation-retest) remains unexplained. In separate offline checks the new [stylesheet diagnostic](specs/guest-permissions.md#stylesheet-request-stages) distinguished lookup, connection and delivery failures with identical counts.

A further script marked for inline use had no matching entry in the original document. The guest verified the requesting external script. Chromium’s reported position matched an [`appendChild` call](specs/guest-permissions.md#script-loading-operations). The call site could not establish the element’s contents or the intended file. The guest withheld the response before delivery and stopped during initial loading. The evidence cannot establish that earlier visits encountered this file.

Dynamic evaluation remained blocked. The first instruction stayed unconfirmed. Zero of five actions were verified. There was no retry, AI transfer, save or public replay. [#203](https://github.com/coryj627/a11yquest/issues/203) tracks the script dependency question. Keep the original human keyboard and VoiceOver check open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Script insertion retest

For [#203](https://github.com/coryj627/a11yquest/issues/203), automated keyboard review in Chrome 159 at 320 CSS pixels with forced colors preserved the five original instructions in order. Focus reached “Allow this guest journey?” Guidepup Virtual read the five control names, the limits on imports and blocked evaluations, and the final restriction. Local review made no site requests.

One fresh signed-out guest counted 39 requests and one stop in 965 ms of browser work. Three stylesheet and 35 script responses passed the inline checks. Dynamic evaluation stayed blocked. At the end of setup, the counts of [browser audits, trusted events and guest signals](specs/guest-permissions.md#recovery-after-distinct-evaluation-refusals) did not all agree. The evidence cannot identify the missing report or establish whether it would arrive later. [#205](https://github.com/coryj627/a11yquest/issues/205) tracks that question.

This visit recorded no script insertion refusal. It cannot resolve the [earlier interruption](#stylesheet-stage-retest). In a [separate offline comparison](specs/guest-permissions.md#script-insertion-evidence), two different elements produced the same caller and requested address. Both responses were withheld.

The first instruction stayed unconfirmed. Zero of five actions were verified. There was no retry, AI transfer, save or public replay. Keep the original keyboard and VoiceOver task open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Evaluation synchronization retest

For [#205](https://github.com/coryj627/a11yquest/issues/205), Chrome 159 retained all five original instructions in order during automated keyboard review at 320 CSS pixels with forced colors. Focus reached “Allow this guest journey?” Guidepup Virtual read all five control names, the limits on imports and verified blocks, and the restriction on the final step. Review made no site requests.

One fresh signed-out guest counted 39 requests and one stop in 1,182 ms of browser work. Three stylesheet and 35 external script responses passed the inline checks. The guest verified one blocked evaluation without [waiting for a notification](specs/guest-permissions.md#matching-delayed-evaluation-reports). The [previous gap](#script-insertion-retest) did not recur. This visit cannot explain it or establish what happened to the earlier insertion.

The guest could not verify the scripts for the starting page. This result cannot establish that a file changed. In three separate local checks, a pending request, a repeated address and a request after confirmation produced the same stop with one verified file. [#207](https://github.com/coryj627/a11yquest/issues/207) tracks the distinction.

Dynamic evaluation stayed blocked. The first instruction remained unconfirmed. Zero of five actions were verified. No retry, AI transfer, save or public replay occurred. Keep the human keyboard and VoiceOver task open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Script verification timing retest

For [#207](https://github.com/coryj627/a11yquest/issues/207), automated keyboard review in Chrome 159 at 320 CSS pixels with forced colors kept the five original instructions unchanged and in order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names, the import and evaluation limits and the final restriction. Local review made no site requests.

One fresh signed-out guest counted 40 requests and one stop in 834 ms of browser work. Three stylesheet and 35 external script responses passed the inline checks. A verified external script requested another script marked for inline use. The original page had no matching declaration. The [insertion check](specs/guest-permissions.md#script-insertion-evidence) identified an `appendChild` call with the file address supplied through a function parameter. The host requested the file and withheld its response from Chromium. [#209](https://github.com/coryj627/a11yquest/issues/209) tracks independent evidence for the dependency.

This visit recorded no [script timing stop](specs/guest-permissions.md#script-verification-timing). It cannot explain the [previous interruption](#evaluation-synchronization-retest) or establish whether the same file was involved. Dynamic evaluation stayed blocked. Zero of five actions were verified. There was no retry, AI transfer, save or public replay. Keep the original keyboard and VoiceOver task open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Parameter dependency retest

For [#209](https://github.com/coryj627/a11yquest/issues/209), Chrome 159 at 320 CSS pixels with forced colors preserved all five original instructions in order. Automated keyboard navigation reached “Allow this guest journey?” and Guidepup Virtual read all five names and the limits. Review made no site requests.

One fresh signed-out visit counted 40 requests and one stop in 920 ms of browser work. Three stylesheet and 35 external script responses passed the inline checks. A verified external script tried to insert an undeclared script using an address passed to a function. The host requested the file and [withheld its response](specs/guest-permissions.md#script-addresses-supplied-through-parameters). This matched the [previous kind of interruption](#script-verification-timing-retest). The screened results cannot establish that the files were identical or that the public page swapped an element.

The first instruction remained unconfirmed. Zero of five actions were verified. Dynamic evaluation stayed blocked. There was no retry, AI transfer, save or public replay. [#211](https://github.com/coryj627/a11yquest/issues/211) proposes an isolated comparison while the file stays blocked. Keep the human keyboard and VoiceOver check open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Withheld script retest

For [#211](https://github.com/coryj627/a11yquest/issues/211), automated keyboard review in Chrome 159 at 320 CSS pixels with forced colors preserved all five original instructions and their order. Focus reached “Allow this guest journey?” Guidepup Virtual read all five names and limits. Review made no site requests.

One fresh signed-out guest counted 40 requests and one stop in 904 ms of browser work. Three stylesheets and 35 external script responses passed the inline checks. A verified external script supplied an undeclared script address through a function parameter. The guest [withheld the response and stopped](specs/guest-permissions.md#recovery-with-a-script-withheld) before the first action. This was the same kind of interruption as the [previous visit](#parameter-dependency-retest). The result does not establish whether the public page needed the file or had additional errors.

Zero of five actions were verified. Dynamic evaluation stayed blocked. There was no retry, AI transfer, save or public replay. Keep the original human keyboard and VoiceOver check open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56). [#213](https://github.com/coryj627/a11yquest/issues/213) proposes a separate comparison of initial links on isolated sites.

### Original journey retest

**The first blocker remains initial page loading.** On [build `92d724a`](https://github.com/coryj627/a11yquest/tree/92d724acdecbb38f4367c603f8197608ca511177), [#118](https://github.com/coryj627/a11yquest/issues/118) reached the same [script source check](specs/guest-permissions.md#script-addresses-supplied-through-parameters) as the [previous visit](#withheld-script-retest). Rewording a step cannot supply the missing evidence.

Automated keyboard review in Chrome 159 at 320 CSS pixels with forced colors preserved all five instructions in order. Guidepup Virtual read the five names and limits. Focus reached “Allow this guest journey?” without a site lookup or request.

One fresh interactive guest made 40 requests in 1,295 ms of browser work. A verified external script used `appendChild` to load a script absent from the original document. The address came from a function parameter. The host requested the file but withheld its response from Chromium. The caller location could not establish the argument value or which element initiated the request. The guest stopped before the first activation. **Zero of five actions were verified.** The result cannot tell us whether the page needed the file or whether any requested control was usable. There was no retry, mode change, model transfer, save or public replay.

In a separate isolated comparison, the same wording and synthetic controls produced different outcomes when only the parent’s loading instruction changed.

| Synthetic test | Result |
| --- | --- |
| Insert the script using a function parameter | Same source refusal before action one. No save offered. |
| Use a verified literal import | Both destinations, selection, dialog opening and dismissal verified. A fresh extracted ZIP independently repeated all five. |
| Replay the approved ZIP against the changed parent using insertion | Replay detected changed script bytes and stopped before action one. |

The [loader checks](../../web/script-media.test.mjs) and [dialog replay checks](../../web/interactive.test.mjs) used isolated fixtures. No public completion or human session follows from those results. [#220](https://github.com/coryj627/a11yquest/issues/220) proposes testing whether the browser can identify the element and argument before delivery. Keep the keyboard and VoiceOver check open under [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56).

### Initial header evidence

[#253](https://github.com/coryj627/a11yquest/issues/253) · [Evaluation](specs/header-evidence.md) · [Milestone 6 plan](unfamiliar-site-authoring.md#delivery-order)

On [build `4600aa6`](https://github.com/coryj627/a11yquest/tree/4600aa6f9cd3b27be72f2aad61dacef9cb34e797) the operator preserved all five instructions and their order in one fresh guest, limiting the comparison to the initial page and first header action. Chromium exposed one visible link with the requested accessible name in the requested navigation. The guard stopped before clicking because one script was still connecting at confirmation. **Zero of five actions were verified.** This observation cannot identify the script as the one from the earlier visit.

No public retry, model transfer, save, ZIP or human session occurred. A separate synthetic ZIP checked the header action and destination independently. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open until the full original task can be tried with the keyboard and VoiceOver.

### Script origin check

[#255](https://github.com/coryj627/a11yquest/issues/255) · [Early evidence and independent controls](specs/pending-origin.md) · [Earlier pending connection](#initial-header-evidence)

A separate fresh interactive guest on [build `9ce667b`](https://github.com/coryj627/a11yquest/tree/9ce667bf7c661b55742cf4470fae651c6a16b89f) kept the same five instructions and their order. The comparison was limited to the initial page and the first header action. The observer would sample a pending request only at the existing confirmation cutoff.

This visit stopped on the [script source check](specs/guest-permissions.md#script-addresses-supplied-through-parameters). A verified external caller used `appendChild` with a parameter for the address. The requested script had no matching declaration. The host received the response and withheld it from Chromium. There was no pending sample. This result cannot identify the earlier pending request or tell us whether the requested link would work.

The guest recorded one command, 40 requests, one blocked request and 771 ms of browser work. **Zero of five actions were verified.** No retry, model transfer, approval, save, public replay or human session followed. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Structured dependency check

[#257](https://github.com/coryj627/a11yquest/issues/257) · [Record comparison](specs/dependency-records.md) · [Previous visit](#script-origin-check)

On [build `2a08d7d`](https://github.com/coryj627/a11yquest/tree/2a08d7d70dfcf6317e1121fa38d1c25a2139d7cd) a fresh signed-out guest preserved the original five instructions and their order. The trial limited dispatch to the first header action. A verified external script used `appendChild` with a parameter for the address. The source check withheld the response from Chromium before the first click. **Zero of five actions were verified.** The guest recorded one command, 40 requests, one blocked request and 884 ms of browser work.

After the guest closed, the original HTML and the response already held by the host supplied the offline comparison. The import records named 30 files, all already present in script tags. The withheld file shared their directory. Its address and its one registered module identifier were both absent from the imports. The result does not identify the earlier pending request or establish whether the link would work.

There was no additional asset request, public retry, model transfer, approval, save, public replay or human session. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Verified script mappings

[#259](https://github.com/coryj627/a11yquest/issues/259) · [Mapping comparison](specs/module-mappings.md) · [Earlier HTML comparison](#structured-dependency-check)

On [build `f07762c`](https://github.com/coryj627/a11yquest/tree/f07762c4525282a51e0584b4d609d67fa42c58bd) one fresh signed-out guest preserved all five instructions in order. The test limited dispatch to the first header action. The source check withheld a script requested by an external loader through a parameter. The browser never received that response. The guest recorded one command, 40 requests, one blocked request and 653 ms of browser work. **Zero of five actions were verified.**

After the visit, three scripts already received by Chromium connected the requesting module to a single file and the identifier registered in the withheld response. The comparison used the browser's call positions and the bytes from this visit alone. It cannot establish that the loader used its argument, that the module would run, or that this was the file pending on an earlier visit.

No new discovery requests, retries, model transfers, saves, public replays or human trials followed. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Prediction before delivery

[#261](https://github.com/coryj627/a11yquest/issues/261) · [Prediction and file checks](specs/predict-mapping.md) · [Previous mapping observation](#verified-script-mappings)

On [build `2d8f18c`](https://github.com/coryj627/a11yquest/tree/2d8f18c8e7021cae9d8eab7bcf9f54ef0195ff20) one fresh signed-out guest preserved all five instructions and their order. Only the header action was in scope. A script connection was pending at the existing cutoff, before the first click. **Zero of five actions were verified.** The guest recorded one command, 39 requests, one blocked request, two blocked dynamic evaluations and 964 ms of browser work.

The measurement required a response withheld at the source check. There was no such sample. The pending request cannot be identified from this result or equated with the previous observation. No extra wait, retry, model transfer, save, public replay or human session followed. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Mapping a pending request

[#263](https://github.com/coryj627/a11yquest/issues/263) · [Request comparison](specs/pending-prediction.md) · [Prior attempt](#prediction-before-delivery)

On [build `c83030c`](https://github.com/coryj627/a11yquest/tree/c83030cd6d0fb4086404a5d6146d33314a89d4f0) a separate signed-out guest retained all five original instructions in order and limited dispatch to the header. It stopped at the original cutoff with a script connection still pending. The guest recorded one command, 39 requests, one blocked request, two blocked dynamic evaluations and 938 ms of browser work. **Zero of five actions were verified.**

Before the request the observer had two candidate file and module pairs. One agreed with this request's address and the positions of the loader, mapping and caller. No response was available. The observer could establish the expected module, without checking what would have arrived. Neither the identity of the earlier pending request nor its response can be inferred from this visit.

There was no extra wait, retry, model transfer, save, public replay or human session. Public execution permissions remain unchanged. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Limited first-use trial

For [#271](https://github.com/coryj627/a11yquest/issues/271), both local previews preserved the original first instruction. The full five-line task stayed separate from its one-action trial. The guest could attempt only the named header link. No other control, model transfer or human session was in scope. The [specification and controls](specs/live-dependency.md) describe what had to verify before any ZIP could run.

| Observation | Requests | Browser time | First interruption |
| --- | ---: | ---: | --- |
| First live guest | 4 | 717 ms | A stylesheet passed the normal response checks and failed the lab's additional literal disposition requirement. The exact value was not retained. |
| Separate corrected build | 4 | 886 ms | Two stylesheets reached handoff. The first external script lacked parser attribution. No earlier delivered script could establish a mapping. |
| Read-only diagnostic | 4 | 711 ms | Chromium reported a preload. The original markup had one matching preload and one eligible script tag. This check prohibited every external script read and all interaction. |

Each observation used a separate disconnected browser, recorded one refusal and verified zero actions. The diagnostic loaded the inert inventory earlier. It cannot identify the preceding request retrospectively. No public external script was delivered, no public journey was saved and no public ZIP was generated or run. The [previous pending connection](#mapping-a-pending-request) remains a separate outcome. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open for the original human check.

### Verified preload and pending scripts

For [#275](https://github.com/coryj627/a11yquest/issues/275), the local preview of the original five instructions and the one-line preview had the same first action. The [limited disconnected trial](specs/live-preload.md) authorized that header action alone. The guest had to establish the original tag and matching preload. Any single dynamic dependency needed independent evidence from parser-initiated scripts.

The first attempt confirmed all 39 handed-off responses in 1,450 ms of browser work. They covered one document, three stylesheets and 35 declared scripts, including the preload. Dynamic evaluation remained blocked twice. One request matched a candidate from two possible mappings. The guest stopped on overlapping script checks at setup, with one refusal. The first dynamic file did not reach dispatch. Its registration and bytes are unknown. The overlap record does not establish how many additional requests there were, their initiators or their relationship to the other candidate.

No header click, arrival, public save, ZIP, human session or model transfer occurred. The [earlier refusal](#limited-first-use-trial) stands. The offline rehearsal completed both the action and independent ZIP. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Overlapping script measurement

For [#277](https://github.com/coryj627/a11yquest/issues/277), a separate [initial page observation](specs/pending-pair.md) retained both previews, all five instructions in order and the identical first action. It prohibited all dynamic reads, clicks and further navigation. It cannot identify the earlier [first attempt](#verified-preload-and-pending-scripts) retrospectively.

The disconnected guest confirmed the preload and all 39 handed-off responses, with two blocked evaluations, one command and one stop in 1,847 ms. The script ledger contained six pending checks at distinct addresses. Chromium independently reported six pending script requests on the document. One had a verified response hold and an independently matched mapping. No claim is possible about the other five callers or whether their files were necessary.

**Zero actions were verified.** No dynamic file, save, ZIP, participant session or model transfer followed. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Individual pending requests

For [#281](https://github.com/coryj627/a11yquest/issues/281), two fresh disconnected guests retained the original five instructions and the same first action in the full and limited previews. Each [observation](specs/pending-six.md) ended during the initial page load. Neither changes the [earlier counts](#overlapping-script-measurement). The rows are local to each visit.

| Observation | Browser time | At the first stop |
| --- | ---: | --- |
| First individual comparison | 1,372 ms | Six distinct requests. Two verified holds. One predicted mapping. Five unpredicted requests stopped at the stack check with 27 frames each. |
| Separate comparison with the failed rule recorded | 1,320 ms | Same counts. Each of the five failed the distinct source count check in the first ten frames. The original records cannot identify which two positions shared a source. |

Each guest confirmed all 39 startup responses, including the matching preload. Both refused dynamic evaluation twice and stopped on an additional unverified script during the first command. All six dynamic requests were withheld in each visit. **Zero actions were verified.** No further navigation, approval, save, ZIP, model transfer or participant session took place. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Caller positions and startup inventory

For [#285](https://github.com/coryj627/a11yquest/issues/285), one fresh network-disconnected browser retained the five instructions in order and the same first header action in both previews. The [read-only observer](specs/shared-observation.md) stopped during setup on an additional unverified script. This visit cannot identify the files in the [earlier observations](#individual-pending-requests).

In 1,359 ms of browser work the guest issued one command and confirmed 39 startup responses. These were one document, three stylesheets and 35 declared scripts including the paired preload. All six pending native requests shared the same startup snapshot. Only the first two had verified route holds. Only the first matched a live prediction. Caller positions for the other five shared their mapping file in each case.

The inventory did not qualify. The parser recognized 27 registrations, leaving the separate loader and seven scripts over 64 KiB. The post-visit comparison found 12 candidate entries, including two for each unresolved address. No ambiguous entry was selected.

**Zero dynamic reads and zero confirmed actions.** No retry, second navigation, approval, save, ZIP, participant session or model transfer occurred. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Post-shutdown position checks

For [#291](https://github.com/coryj627/a11yquest/issues/291), both previews preserved the requested first header action and the full preview retained all five instructions. During the only visit the disconnected guest stopped on an additional unverified script during setup. The host confirmed all 39 startup responses. Only two of the six pending requests had verified holds at that cutoff.

The [post-shutdown comparison](specs/position-observation.md) matched one exact call per request in the smaller sources, including five pairs of alternatives. Five of seven larger scripts parsed before a worker error. Their partial results were discarded. The seven also exceeded the aggregate size limit.

**Zero dynamic reads and zero verified actions.** No retry, second navigation, approval, save, ZIP, participant session or model transfer took place. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Expanded budget after shutdown

For [#295](https://github.com/coryj627/a11yquest/issues/295), the full preview retained all five instructions and both previews preserved the first header action. The fresh disconnected guest confirmed one document, three stylesheets and 35 declared scripts. It stopped during setup with a single deliberately withheld pending script. That request had a verified hold. No other pending request was observed at this cutoff.

The [post-shutdown comparison](specs/budget-observation.md) had sufficient aggregate space for all seven larger files. Node reported a memory failure on the first input. The smaller sources explained the one observed call position. This visit cannot resolve the [earlier visit’s](#post-shutdown-position-checks) worker cause or recheck its five duplicate pairs.

**Zero dynamic reads and zero verified actions.** No retry, further navigation, approval, save, ZIP, participant session or model transfer occurred. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Selective parsing after shutdown

For [#299](https://github.com/coryj627/a11yquest/issues/299), the complete preview retained all five instructions and the single-action preview matched the first header action. The disconnected guest stopped during setup with six pending script requests. All 39 startup responses were confirmed. Only the first pending request had a verified browser hold at that cutoff.

The [post-shutdown comparison](specs/lean-observation.md) parsed all seven larger files in 586 ms of worker time. The complete inventory accounted for 34 registrations and the separate loader. Each request matched one exact call position. Five route bindings remained unconfirmed.

**Zero dynamic reads and zero verified actions.** No retry, further navigation, approval, save, ZIP, participant session or model transfer occurred. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Passive monitoring during shutdown

For [#303](https://github.com/coryj627/a11yquest/issues/303), the preview preserved all five instructions. The first header action matched the separate one-line preview. During the single visit the one-file rule stopped setup on an additional dynamic request. Two of six bindings were verified at that point.

[Passive monitoring](specs/hold-observation.md) verified the other four during normal shutdown, 1.344–1.697 ms after the stop. The original record stayed unchanged. The independent post-shutdown analysis found one exact call position per request. The earlier visit’s unconfirmed requests remain unclassified.

**Zero dynamic reads and zero verified actions.** No retry, further navigation, approval, save, ZIP, participant session or model transfer occurred. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Startup verification during page load

For [#305](https://github.com/coryj627/a11yquest/issues/305), the original five instructions and first header action matched their previews. The [in-load comparison](specs/load-observation.md) observed one dynamic request with 34 of 35 startup scripts confirmed. The browser binding and ordinary candidate matched. The complete inventory check stopped before verifying the call position.

The harness failed its read-count assertion. The saved ledgers accounted for 39 host reads and 38 browser handoffs. A declared script was still held. A controlled offline overlap reproduced the difference. The first visit stands.

**Zero dynamic reads and zero verified actions.** No retry, further navigation, approval, save, ZIP, participant session or model transfer occurred. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Bounded startup verification

For [#309](https://github.com/coryj627/a11yquest/issues/309), the complete local preview preserved all five instructions and the single-action preview matched the first header action. The first dynamic request arrived with 34 of 35 startup scripts confirmed. The [bounded comparison](specs/sync-observation.md) retained that sample and verified the final previously admitted input, browser binding and one exact call in 104.992 ms. No other request arrived during the wait.

**Zero dynamic reads and zero verified actions.** The guest stopped before clicking the header link. No retry, further navigation, approval, save, ZIP, participant session or model transfer occurred. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Second script during address lookup

For [#313](https://github.com/coryj627/a11yquest/issues/313), the one-action preview matched the original first header instruction. The [limited public trial](specs/sync-live.md) had all 35 startup receipts at the first request. The guest matched the call and native hold in 77.540 ms. A second script request arrived during the first dynamic file's address check. Both files stayed withheld.

**The header click remains unverified.** No public approval, ZIP, replay, retry, participant session or AI transfer occurred. A separate offline comparison reproduced the stop. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Startup expired before the header click

For [#317](https://github.com/coryj627/a11yquest/issues/317), the first instruction matched the original full preview. The [single public attempt](specs/sync-group-live.md) allowed up to six independently verified scripts. At the first dynamic request, three of 35 startup receipts remained outstanding. The guest had received two more confirmations when the 250 ms check stopped. It was still withholding the last startup script.

**The header click remains unverified.** No dynamic file was fetched. There was no public ZIP, replay, retry, participant session or AI transfer. The [isolated comparison](specs/sync-group-live.md#offline-comparison) recorded both successful verification and deadline stops with three outstanding inputs. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Second request before the first observed dynamic hold

For [#321](https://github.com/coryj627/a11yquest/issues/321), the original five instructions and single header action matched their previews. In the [one-worker public trial](specs/guest-worker-live.md), all 35 startup receipts were present. A second dynamic request arrived before the first observed dynamic hold. The guest stopped at 30.844 ms without looking up either address. The offline fixture reproduced this ordering with either worker strategy.

**The header click remains unverified.** No public ZIP, replay, retry, participant session or model transfer occurred. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open.

### Offline VoiceOver save with the original wording

One returning author reported saving a journey with VoiceOver and the keyboard alone in the local Chrome exercise. The author said it was clear what had run and the saved journey made sense. The previous workspace had expired before this check. The facilitator opened a fresh one and provided the same address and five lines for reference. The workspace was removed after the exercise.

This follow-up tested recovery on the [author's earlier task](#author-selected-check) with the original wording available and a [three-page simulation](specs/queue-journey.md). It preserves the first interruption. The disconnected guest had a single visit decision for exploration and a separate save decision. The exercise disabled provider calls, separate test runs and exports. No study log was collected. Exact input, button counts, time, initial interruptions in the new session and use of built-in help were unmeasured.

**Separate automated check.** On [the merged build](https://github.com/coryj627/a11yquest/commit/a242960d4ecdf8b2546183112d1304d59e340654), the local interface reached the saved version with three button activations after entering the brief. Reviewing the request made zero site requests. Allowing one guest journey produced 47 simulated requests. Saving produced no additional request. A separate fresh ZIP replay confirmed all five actions in the test harness. The participant did not have to replay a ZIP.

Keep [#118](https://github.com/coryj627/a11yquest/issues/118) open for the original site. This check establishes the author's understanding of the offline save. The [later revision and download](#offline-voiceover-revision-and-zip) used a separate workspace.

### Offline VoiceOver revision and ZIP

**The returning author reported saving the revision and receiving the revised ZIP using VoiceOver and the keyboard alone.** They said their original wording worked and the process was clear. This was a retry on the same simulated task.

On the [first attempt](specs/guided-discovery.md#two-replacement-lines), the editor rejected two lines before a visit and gave unrelated advice. The author wanted a different choice and a different final dialog button. After [the fix](https://github.com/coryj627/a11yquest/pull/331), the facilitator reconstructed revision 1 in a fresh Chrome exercise and provided the author's earlier wording for reference. The exercise used simulated pages and disabled separate runs and provider access. The facilitator removed the temporary workspace after the check and left the download under the author's control.

The author confirmed receipt. No study log or separate confirmation of the file released in this session was available. The facilitator did not inspect the downloaded file. Exact wording entered, decision counts, timings and use of in-app help were unmeasured.

**Separate automated check on [the merged build](https://github.com/coryj627/a11yquest/commit/9eefebb8971aba3e4bba8913557f98511c5f966f).** The local review made no site request. One approved exploration made 47 simulated requests. Saving, previewing and downloading the revision added none. The browser received a revision 2 ZIP matching its preview, and both versions remained in the library. In a separate run, each version and each fresh ZIP verified five actions in a disconnected guest.

This establishes recovery on the simulated task. [#56](https://github.com/coryj627/a11yquest/issues/56) still needs independent authoring on unfamiliar tasks, including a keyboard-only session. [#118](https://github.com/coryj627/a11yquest/issues/118) still needs confirmation counts and understanding of what ran on the original public site.

### Keyboard review of an unfamiliar goal

The author chose a new public site and supplied a four-action goal in their own words. During the keyboard-only Chrome check the author reported being blocked at the first review. The app asked whether the opening phrase named a starting address or a link. It said no page had been requested. We did not measure time, help or comprehension.

The local host recorded a stop on line 1 with zero guest launches, address lookups or page requests. Visits, AI transfers, saving and downloads were disabled. The temporary workspace was removed. The [separate technical retest](specs/guided-discovery.md#named-links-on-the-current-page) preserves the first interruption.

### Keyboard retry through visit review

**The author reported reaching the visit review with the original wording and the keyboard alone.** They confirmed that all four steps matched their goal and that they understood no visit had happened.

This was a recovery check on [the same task](#keyboard-review-of-an-unfamiliar-goal) after [#338](https://github.com/coryj627/a11yquest/pull/338) and [#339](https://github.com/coryj627/a11yquest/pull/339). The facilitator opened a fresh local Chrome session on [the merged build](https://github.com/coryj627/a11yquest/commit/f956e2fea20954d9521a97c9cd7f162a43a114ea) and repeated the author's own address and sentence for reference. The host recorded a ready review on the first preview of this session with zero address lookups, site requests or guest launches. The temporary workspace was removed. No study log, exact input, timing, zoom setting or use of in-app help was recorded.

The initial block stands. This retry ended before permission to visit. It did not test site behavior, save, revision or ZIP receipt. [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) remain open.

### Offline keyboard revision and ZIP

**The author reported using the original change request, saving the revision and receiving the revised ZIP with the keyboard alone.** The filename identified Revision 2. They expected an updated journey and its supporting files. Their answer did not establish which actions they believed had already run or what the ZIP excludes.

The [first interruption](#keyboard-review-of-an-unfamiliar-goal) and the [earlier review](#keyboard-retry-through-visit-review) stand. The initial exercise expired before a preview. In the restarted Chrome exercise on [the merged build](https://github.com/coryj627/a11yquest/commit/cec49e422fdfc97ed709520062710ac9283b6291), the host recorded two allowed explorations. The first led to a saved version matching all four intended actions. The second did not lead to a save. The author could not find how to decline and later allow a visit. The facilitator then explained the labels and how to return to review. A stop after the second exploration cannot count as a refusal before visiting. The task wording may have contributed. [#343](https://github.com/coryj627/a11yquest/issues/343) tracks the [review change](specs/guided-discovery.md#declining-before-exploration).

The revision took one local preview, one permission to explore, one save, one export preview and one download. The host checked that the same journey kept its first three targets and all four check types, changed its last target and retained Revision 1. The host released only the Revision 2 ZIP and verified its filename and bytes against the preview. The exercise did not record the entered text or independently match the new label to the requested replacement. A [separate automated check](https://github.com/coryj627/a11yquest/issues/56#issuecomment-8160056882) tested the exact change.

About 94 seconds elapsed from submitting the revision request to the host releasing the ZIP. That interval includes decisions and excludes drafting. Host operations took about 1.2 seconds, including 1.1 seconds of exploration. Active time, perceived waits and use of in-app help remain unknown.

Each of the three disposable guests made four simulated document requests. Review, saving and export made none. No public visit, separate run or provider request occurred. The guests closed and the facilitator removed the temporary workspace. The downloaded file stayed with the author. [#56](https://github.com/coryj627/a11yquest/issues/56#issuecomment-8160432268) and [#118](https://github.com/coryj627/a11yquest/issues/118#issuecomment-8160432995) remain open for independent checks.

### Keyboard retry after the visit labels changed

After [PR #344](https://github.com/coryj627/a11yquest/pull/344), the returning author [reported](https://github.com/coryj627/a11yquest/issues/56#issuecomment-8165639480) declining the first visit, changing the final section and reaching plan review with the keyboard alone on familiar simulated pages. The session log was unavailable. The reply did not separately establish assistance, active time or understanding of what had run. The [automated check](https://github.com/coryj627/a11yquest/issues/343#issuecomment-8160509647) verified refusal before lookup and one corrected exploration. Its counts apply only to that check.

### First independent visit

**The author reached review on a new read-only task and reported stopping during exploration.** The initial goal had required a public cart change, which the facilitator [identified as unsupported](https://github.com/coryj627/a11yquest/issues/56#issuecomment-8165936071) before any attempt. The author supplied a separate read-only goal on the same unmodeled site. No one rehearsed the route or visited the site in advance.

In the session designated for keyboard use on [the study build](https://github.com/coryj627/a11yquest/commit/8f84dd3f10d465353ea1907763487fc54336ea81), the host recorded one disabled request before the local preview. The log did not identify the control. The preview accepted three instructions and used no guest. The author allowed exploration. One disposable guest made one request for the starting page. The reported message identified an access refusal. The guest closed with zero confirmed actions. No prior visit decline was recorded. The preview took 14 ms and the exploration handler took about 0.72 seconds. These measurements exclude author time.

The original stop message also attributed the failure to an unexpected action by the site. The response establishes only that this guest was denied access. It says nothing about the availability of the requested controls. [#347](https://github.com/coryj627/a11yquest/issues/347) changes the [explanation](specs/guest-permissions.md#denied-starting-page). A separate automated check used simulated documents. There was no public retry.

The session ended before saving, revision or download. No separate run, reader execution or provider transfer occurred. The temporary workspace was removed. The [independent authoring](https://github.com/coryj627/a11yquest/issues/56) and [confirmation](https://github.com/coryj627/a11yquest/issues/118) checks remain incomplete.

### Second independent visit

**The author reported having to rewrite a single sentence.** In the session designated for screen reader use on [the study build](https://github.com/coryj627/a11yquest/commit/d648aef9cf40d644c0e1ef1dd0ee939f3d62db64), the first preview stopped on line 1 before any visit. Returning to edit from an invalid preview is not evidence of declining an offered visit. The author separated the navigation and article instructions. The second preview reached the visit decision.

The author allowed exploration once. One fresh guest made one request for the starting page, blocked an external script and closed with zero confirmed actions. Neither requested link was followed. The previews took 8 ms and 2 ms. The exploration handler took about 0.66 seconds. These observations do not measure active author time, perceived waits or assistance.

The session ended before saving, revision or download. There was no separate run, screen reader test of the target, AI transfer or public retry. The facilitator removed the temporary workspace. The independent checks remain incomplete.

The original message left it unclear whether the script request was sent. [#350](https://github.com/coryj627/a11yquest/issues/350) [distinguishes the two requests](specs/guest-permissions.md#script-outside-the-allowed-site). In separate simulated checks the guest contacted only the starting host, withheld the script request and stopped. A fresh replay of a clean control also stopped when an external script appeared. There is no evidence that this script was optional on the public site.

**Separate local check.** After [#349](https://github.com/coryj627/a11yquest/issues/349), the unchanged sentence reached [review with two named links](specs/guided-discovery.md#finding-a-named-article) in order. The automated check cancelled before lookup. The revision and ZIP checks used unrelated simulated pages. They do not establish live compatibility or independent author completion.

### Keyboard retest in restricted article mode

[Milestone 6 plan](unfamiliar-site-authoring.md#two-independent-author-sessions) · [Authoring study](https://github.com/coryj627/a11yquest/issues/56) · [Visit decisions](https://github.com/coryj627/a11yquest/issues/118) · [Tested build](https://github.com/coryj627/a11yquest/commit/11e969c5cae2f8362ff4992d53def8f738b4c345)

**The author saved the original journey using the keyboard after instructions from the facilitator. The result establishes navigation in a restricted page only.** This repeat in Chrome used the earlier site and the exact original sentence. The [first interactive interruption](#second-independent-visit) remains unresolved.

The study required an explicit [restricted article choice](specs/restricted-article-authoring.md). The first review request lacked that choice. The study host refused it locally and linked the error to the steps field, although the wording needed no correction. Two unavailable actions and another local refusal followed. No page was requested during those decisions. The facilitator explained how to reach the checkbox by keyboard. A separate offline check verified a corrected study link to the checkbox.

The author then allowed the starting document and each link separately, reviewed the plan and saved Revision 1. One isolated guest made three document requests. The browser reported two link navigations and verified both addresses and visible main headings. A local check confirmed the original sentence, the ordered links, three distinct pages and the limited coverage record in the reader handoff. The browser recorded 1,094 ms of work. Active author time was unmeasured. The guest closed and the temporary workspace was removed.

**Author feedback.** The author understood that the browser used a stripped-down page and questioned its usefulness for accessibility automation. Removing scripts and linked stylesheets can hide barriers or change navigation. The author used the keyboard in the authoring app. Playwright clicked the target links. Keyboard and screen reader access on the target site remain unmeasured.

The session stopped after the first save. There was no edit, download, separate run, model transfer or screen reader test. This assisted repeat does not establish independent completion, equivalence to the ordinary site or a reduction in interactive confirmations. Both issues remain open.
