# Media request validation history

These are screened observations from the source trials on December 15, 2026 UTC. A new run needs its own evidence. No outcome here establishes an accessibility defect.

| Target | First attempt | Three planned replays |
|---|---|---|
| Playwright | Completed | All completed |
| Guidepup Virtual Screen Reader | Indeterminate at Topic | All three found the option but retained Story submission |
| Guidepup VoiceOver | Completed | All completed with the updated host |
| Guidepup NVDA | Indeterminate at the opener | All completed after a recognition repair |

The virtual reader also left a plain HTML selection unchanged in an isolated test. In three separate assisted diagnostics Playwright selected the topic and the virtual reader activated Cancel. Those results are partially blocked. The independent script stops before Cancel when the selection cannot be confirmed.

The VoiceOver host added click and option checks before the series. NVDA first announced the region together with the button. After the adapter allowed that context, a separate fresh attempt completed before the three replays. Both native readers confirmed the changed value before Cancel.

## Scope and omissions

Playwright 1.66.0 and Chromium 160.0.8195.19 ran in English with Guidepup virtual reader 0.33.0 and native library 0.41.0. The native desktops were macOS 27.2.1 with VoiceOver 10 and Windows 11 Arm64 build 26300 with NVDA 2026.3.2. No target was unexecuted in these source trials.

Browser snapshots, focus samples, reader text, transcripts, command logs, reports and traces are withheld. The browser-only run has no reader channels. NVDA exposed no independent cursor position. VoiceOver returned no cursor text at dialog entry or Email and no phrase on option activation. The final browser sample requested no additional reader command. Speech capture does not verify audio playback.

No session data, credentials, private paths, model history, other journey revisions or original evidence are included. No substitutions are required.
