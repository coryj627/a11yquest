# ILTS-04 VoiceOver — Change a story pitch topic and cancel

[Experiment](ilts-04-experiment.md) · [Reader plan](ilts-04-reader-plan.md) · [Issue #8](https://github.com/coryj627/a11yquest/issues/8) · [Native reader handoff](https://github.com/coryj627/a11yquest/milestone/3)

**VoiceOver completed both first attempts independently.** It changed Story submission to the requested topic, read the new value on the closed control, then activated Cancel. The browser confirmed the choice before the dialog closed. The [virtual reader](ilts-04-virtual-replay.md) stopped at the same control with the original value unchanged. These observations apply to the tested configurations. They do not establish a site defect or an accessibility verdict.

## Run on a dedicated Mac

This is an advanced validation step for a receiving team. A product manager can use the [manual walkthrough](../../references/ilts-04/manual.md) without installing anything or predicting the speech.

1. Use a disposable macOS desktop with an active, unlocked graphical session, English VoiceOver and Node.js 24.19. Use a test account with no personal data, open applications or other automation. Guidepup can interrupt an existing screen reader and temporarily change its settings. Keep the machine dedicated to the run until shutdown completes. Never use someone's everyday VoiceOver session.
2. Review [Guidepup setup](https://github.com/guidepup/setup) and [VoiceOver commands](https://www.guidepup.dev/docs/api/class-voiceover). Have the host administrator prepare the required permissions for the test environment. Stop if setup or desktop access is unavailable. Record native validation as outstanding on that host.
3. From the repository root install the locked packages, **headed** Chromium and the VoiceOver asset. Run the offline route checks. The browser-only installation in the parent experiment includes just the headless shell.

```sh
cd references/ilts-04
npm ci
npx playwright install --no-shell chromium
npx --yes @guidepup/setup@0.30.0 install voiceover
npm run check:voiceover
```

4. Review the [execution controls](specs/privacy-and-execution.md). Each run visits the public homepage as a fresh guest and may generate analytics traffic. Leave the fields empty. No submission, Playwright selection, Escape or Close action is authorized. Use one worker and no retries. Do not use the keyboard or change apps during the run.

Run each first attempt separately. Review the recorded outcome before starting the replays.

```sh
ILTS04_VOICEOVER=1 npm run voiceover -- --project=voiceover-1
ILTS04_VOICEOVER=1 npm run voiceover -- --project=voiceover-2
```

For a fresh series, keep the runner unchanged between repetitions.

```sh
ILTS04_VOICEOVER=1 npm run voiceover -- --project=voiceover-1 --repeat-each=3
ILTS04_VOICEOVER=1 npm run voiceover -- --project=voiceover-2 --repeat-each=3
```

The [native configuration](../../references/ilts-04/playwright.voiceover.config.js) inherits the [pinned revision mapping](../../references/ilts-04/playwright.config.js). Project 1 requests [Media request](../../references/ilts-04/brief.md). Project 2 requests [Product question](../../references/ilts-04/brief-v2.md). Both use `prepare-pitch@1`. The default browser and virtual commands never launch VoiceOver.

## Inspect the run

Read the printed journey outcome and `results/<UTC timestamp>/artifacts/<test directory>/evidence.json`. A green Playwright report means the harness ran successfully. An independent interruption can still yield `unassisted.outcome = indeterminate`. Check the confirmed steps, reason, stopping point and unreached steps before interpreting the result. Keep each report and recording separate, including the first attempt. Start a new series after a repair.

The [route](../../references/ilts-04/voiceover-route.js) uses the [reader adapter](../../references/ilts-04/voiceover-reader.js) to interpret two signals that Guidepup supplies separately. The [host](../../references/ilts-04/voiceover.spec.js) records each command, reader cue, browser state and focus. Playwright loads the page, checks context and corroborates or vetoes actions. Only Guidepup navigates and acts after load.

- **Open** — Scan up to 16 headings for From the Storm Journal. Read up to 10 items within the section for the named button. Confirm the dialog announcement after activation, with one description if needed.
- **Choose** — Tab through up to eight controls for Topic. Check the original value before opening the menu. The cursor can still describe the original value while the phrase reports a new highlight. Use at most six Down Arrow commands. Activate only the requested item. Read the collapsed control again and verify the browser's selected option.
- **Cancel** — Read up to 10 items to identify the exact Cancel button. Pass Submit pitch. Verify the focused button, click and resulting closure. Take a final browser sample without any further reader input.

The guard checks the foreground application, URL and focused control, limits button clicks and suppresses form submission. It cannot guarantee how arbitrary site JavaScript will behave. Review authorization again if the site changes. The matching rules are specific to the observed English controls. A missing or ambiguous cue can stop the run.

Preserve the Guidepup item text and phrase as returned, including repeated cues. Missing text or an empty phrase is marked missing. The source trial used initial capture for most commands and fuller output for page load and dialog entry. The [portable runner](ilts-04-export.md) also requests full capture when opening Topic and committing a choice. This is a sampled transcript. It cannot establish audible playback or capture every announcement. The local files may include desktop or account context, especially on startup. Keep raw evidence private and out of issues, model inputs and exports. Follow the [evidence specification](specs/journey-evidence.md).

## Authoring and validation

For the draft, Anthropic Sonnet 4.6 at medium effort received the two public briefs, reader plan revision 3 and the host interface. Tools, project history and session persistence were disabled. One successful generation took 21.65 seconds with a reported list cost of $0.0371. An earlier authentication failure returned no draft. Review removed a mandatory stop at an optional heading and added an unknown-value stop. The adapter and host were implemented and tested separately. No model or provider credentials are needed for replay.

The December 15, 2026 UTC trial used a disposable, audio-disabled macOS 27.2.1 guest (26B131), VoiceOver 10, Guidepup 0.41.0 with asset 0.1.0-VoiceOver4, Node.js 24.19.0, Playwright 1.66.0 and headed Chromium 160.0.8195.19, en-US at 1280 × 720. Setup checks used a synthetic form before either public attempt.

### Independent results

The first attempts used host fingerprint `62ef3cf02662`. Before the separate three-run series, the host added explicit click confirmation, option availability checks and VoiceOver version capture. The adapter allowed repeated cues within the movement limits. Both series used host `861c43e3d70a` and the same route as the first attempts, `221548cddf73`. These are SHA-256 prefixes. Full fingerprints and dependency hashes are in each recording.

| Revision | First attempt | Replay 1 | Replay 2 | Replay 3 | Inputs per run |
|---|---:|---:|---:|---:|---:|
| Media request | 37.1 s | 38.0 s | 44.3 s | 44.0 s | 22 |
| Product question | 36.9 s | 44.8 s | 56.5 s | 45.3 s | 24 |

**All eight runs completed independently.** Each run includes one Playwright page load and 21 or 23 VoiceOver commands. Durations include VoiceOver startup, command and evidence capture, and shutdown. Each run recorded the original value, the requested highlight, the changed cursor value and selected option before Cancel, and closure on the homepage. Focus returned to the opener. No text entry, submission, retry, assistance or replay model call occurred.

Guidepup returned no cursor text at dialog entry or on Email, and no phrase at option activation. On the last Product question replay it also returned no phrase for the readback. VoiceOver cursor text still identified Product question on the collapsed control and Chromium independently reported it selected. The final browser sample deliberately issued no reader command.

Verification covered all eight local recordings and their script fingerprints, nine offline VoiceOver tests and eight existing comparison and virtual-reader tests. The ordinary trial still completed both browser journeys and recorded two independent virtual interruptions at Topic. These results cover one Mac configuration. NVDA validation remains [separate work under #9](https://github.com/coryj627/a11yquest/issues/9).
