# What the two local authoring sessions showed

[Milestone 6](unfamiliar-site-authoring.md) · [Independent authoring #56](https://github.com/coryj627/a11yquest/issues/56) · [Technical results](guest-trials-edits.md#technical-decision-for-55) · [Study protocol](specs/independent-authoring.md#unfamiliar-site-sessions-for-56)

**The author could save journeys and receive ZIPs with both access methods. Independent authoring from a self-chosen site and goal remains unverified.** The author reported having to adapt a request to the app’s expected wording and work through too many confirmations. These sessions used small, purpose-built sites and directed tasks. Both limited what we could learn.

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

Track [repeated confirmations in #118](https://github.com/coryj627/a11yquest/issues/118). Measure whether a clearly labelled choice can authorize the same low-risk action without another decision, and whether saving can lead directly to revision or export. Keep separate control of test runs, data sharing and consequential actions.
