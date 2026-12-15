# ILTS-04 NVDA — Change a story pitch topic and cancel

[Experiment](ilts-04-experiment.md) · [Reader plan](ilts-04-reader-plan.md) · [Issue #9](https://github.com/coryj627/a11yquest/issues/9) · [Native reader handoff](https://github.com/coryj627/a11yquest/milestone/3)

**The first Media request attempt stopped at the opener.** NVDA announced the journal region and the button together. The script expected the button alone, moved past it and reached its search limit without activating anything. We preserved that interruption, then allowed region context before the exact button name and role. The repaired Media request run and the first Product question run completed independently.

## Prepare a dedicated Windows desktop

Use the [manual instructions](../../references/ilts-04/manual.md) for a walkthrough without developer tools. These advanced checks use native NVDA and a visible browser in a signed-in, unlocked Windows desktop. A VM can run without a visible host window if its guest has an interactive desktop. Use an isolated test account, avoid competing input and keep personal data, shared profiles and unrelated host folders out of the session. Guidepup may interrupt an existing reader.

1. Have the test host administrator follow [Guidepup setup](https://github.com/guidepup/setup) for Windows. Prepare Node.js with npm, an English session and an audio device. Use the project's matching NVDA asset. A system copy alone does not establish that the Guidepup version can connect. If no interactive host is available, report native validation as outstanding.
2. In PowerShell at the repository root, install the locked dependencies and headed Chromium. Run the offline tests.

```powershell
Set-Location references/ilts-04
npm.cmd ci
npx.cmd playwright install --no-shell chromium
npx.cmd --yes @guidepup/setup@0.30.0 install nvda
npm.cmd run check:nvda
```

3. Review the [execution controls](specs/privacy-and-execution.md). Each attempt visits the public site, which may log visits. Use a fresh guest session, leave all text fields empty, never submit and stop at closure after the exact Cancel action. Make no desktop input during the test.
4. Run the first attempts individually. Read the journey outcome and keep each recording before starting a replay series. These opt-in commands use one worker and disable retries. The [NVDA configuration](../../references/ilts-04/playwright.nvda.config.js) binds the projects to the same [revision mapping](../../references/ilts-04/playwright.config.js) as Playwright and the virtual reader.

```powershell
$env:ILTS04_NVDA = '1'
try {
  npm.cmd run nvda -- --project=nvda-1
  npm.cmd run nvda -- --project=nvda-2
} finally {
  Remove-Item Env:ILTS04_NVDA
}
```

For three fresh replays of each revision use the following commands in the same directory. Keep the script unchanged during each series.

```powershell
$env:ILTS04_NVDA = '1'
try {
  npm.cmd run nvda -- --project=nvda-1 --repeat-each=3
  npm.cmd run nvda -- --project=nvda-2 --repeat-each=3
} finally {
  Remove-Item Env:ILTS04_NVDA
}
```

## What to inspect

Read `unassisted.outcome` in each local `results/<UTC timestamp>/artifacts/<test directory>/evidence.json`. The Playwright report records harness execution. A successful harness can record an indeterminate journey. Inspect the stopping reason, confirmed and unreached steps, ordered commands, browser snapshots, focus and reader output. Keep the first record, each repair and any future assistance separate. Never publish raw recordings or include them in authoring inputs. See [journey evidence](specs/journey-evidence.md).

The [generated route](../../references/ilts-04/nvda-route.js) uses [NVDA speech cues](../../references/ilts-04/nvda-reader.js). The [host](../../references/ilts-04/nvda.spec.js) uses Playwright to establish the homepage, veto unsafe actions and corroborate transitions. Only NVDA sends navigation and action commands after load.

- **Open.** Scan by heading for From the Storm Journal, then Tab to the pitch button. Confirm the named dialog after Enter. If unclear, ask NVDA to report focus once. A mention in the form description cannot identify the focused control.
- **Choose.** Tab to Topic and check its starting value. Open the list with Alt+Down Arrow. Move by name with Down Arrow. Check that the list is still expanded before pressing Enter. A highlight can be announced as unselected. Ask NVDA to report the closed control's value and independently verify the selected browser option before continuing.
- **Cancel.** Tab past Submit pitch and activate the focused Cancel button once. Check for closure on the homepage and record final focus without sending another reader command.

The script allows up to 16 heading moves, ten button-search moves, eight moves to Topic and six option moves. It stops on missing or conflicting evidence, departure from the search area or exhaustion. Repeated speech alone cannot identify a loop. Browser guards block text entry, form submission and unexpected button clicks. They cannot predict arbitrary site JavaScript. Recheck the route and permissions if the application changes.

[Guidepup NVDA](https://www.guidepup.dev/docs/api/class-nvda) exposes the same data for item text and last spoken phrase. Independent cursor position is marked missing throughout. The [portable runner](ilts-04-export.md) requests one focus report if the homepage load has no speech. It stops if that report is also missing. Heading moves use initial capture. Other commands use full capture. The browser-only final sample deliberately requests no speech. These samples cannot prove audible playback or establish an accessibility defect.

## Trial conditions

The authoring trial used Anthropic Sonnet 4.6 at medium effort. One tool-free call took 9.59 seconds at a reported list cost of $0.0213. Inputs were the two published briefs, navigation plan revision 3 and the reader interface. Review added module exports, used the initial value already returned by discovery and added a stop for an unknown starting value. The host and adapter were implemented separately. Replay needs no model credentials.

The December 15, 2026 UTC trial used an isolated Parallels Desktop 27.1 linked clone running Windows 11 26H2 Arm64 (build 26300), Node.js 26.15.0 Arm64, npm 12.2.3, Guidepup 0.41.0, NVDA 2026.3.2 AMD64 (asset 0.2.1-2026.3.2), Playwright 1.66.0 and headed Chromium 160.0.8195.19 at 1280 × 720, en-US. Each attempt started a fresh browser context and NVDA session on the same test desktop.

A synthetic form was used before the public trials. An early probe with the silence synthesizer returned empty phrases. The working setup used OneCore with session volume zero and automatic continuous reading on page load disabled. Tab brought keyboard focus to the button after heading navigation. The probe also verified that the announced highlight and the committed value differ.

## Recorded outcomes

| Attempt | Outcome | Elapsed | Commands |
|---|---|---:|---:|
| [Media request](../../references/ilts-04/brief.md), first | Indeterminate at opener | 23.0 s | 18 |
| Media request, repaired | Completed | 25.1 s | 20 |
| [Product question](../../references/ilts-04/brief-v2.md), first | Completed | 28.1 s | 22 |
| Media request, replays 1–3 | All completed | 25.7 / 27.1 / 25.3 s | 20 each |
| Product question, replay 1 | Indeterminate at Topic | 16.1 s | 13 |
| Product question, replay 2 | Completed | 28.1 s | 22 |
| Product question, replay 3 | Indeterminate at Topic | 18.7 s | 19 |

The original adapter fingerprint was `298fedf2d322`. The region fix and next-heading stop changed it to `d0dc89c7fab8` before the second Media request attempt. The host and route remained `1089212ec35e` and `9ae4b346bf0d`. These are SHA-256 prefixes. Each recording contains full hashes. Durations include reader setup, capture and shutdown. Command counts include one Playwright page load.

In Product question replays 1 and 3, the list was still collapsed after Alt+Down Arrow. NVDA announced the window and the closed control. Chromium also showed Story submission selected and the list collapsed. The script stopped before moving to any option or activating Cancel. No uncertain action was repeated.

### Separate diagnostic

We kept the same adapter, host and Product question revision and ran three more fresh sessions without any concurrent guest commands. All three completed in 29.4, 27.6 and 28.0 seconds with 22 commands each. The initial series included guest status checks. A separate synthetic page without NVDA recorded no browser blur during two guest commands. The cause of the two interruptions remains unresolved. Avoid interacting with the desktop during replay and review the saved results afterward.

Every completed run confirmed the new value on the focused, collapsed control and in Chromium before Cancel. Focus returned to the opener. No text was entered, no pitch was submitted and there were no automatic retries, assisted steps or replay model calls. The results cover one Windows configuration. Keep them separate from the [VoiceOver results](ilts-04-voiceover.md) and [virtual results](ilts-04-virtual-replay.md).

Verification covered 12 native recordings, six reports, nine NVDA checks on both platforms, the 17 existing offline checks and a separate local input-guard test. The browser journeys completed and both virtual journeys still stopped at Topic. The raw recordings remain private.
