# Change Topic to {{topic}} and cancel

Open the story pitch form on the [ILoveThunderStorms homepage](https://ilovethunderstorms.com/), change Topic to **{{topic}}**, then choose **Cancel**. Stop at closure. Never enter contact details, submit a pitch or substitute Close or Escape.

- [Follow the manual steps](manual.md) using a keyboard and screen reader. No installation is needed for the walkthrough.
- [Read the approved brief](brief.md) and [review the validation history and omissions](validation.md).
- [Inspect the saved definition](pitch.json) for `pitch@{{revision}}`. It contains the complete `prepare-pitch@1` sequence. The route is `prepare/open`, `prepare/choose`, then `cancel`. No other revision is needed.

## Before running

Approval of the brief conveys no permission to execute against a site. Confirm authorization for the public site, the guest route and the number of runs. Visits can produce analytics traffic. Leave all fields empty. Stop if the page or effects change unexpectedly. The sample topic is literal. There are no placeholders, credentials, accounts or external variables to supply.

Check the source of the archive. Extract it into a new folder and open a terminal there. Use Node.js 24.19 or 26.15 with npm and network access for public packages, browser downloads and the site. No authoring application, model, Git checkout or API key is needed. Use a fresh shell with no ILTS04 environment variables set.

Verify the files before installing. In Windows PowerShell use `npm.cmd` and `npx.cmd` in place of `npm` and `npx` if script execution is restricted.

```sh
node revisions.js
npm ci --ignore-scripts --no-audit --no-fund
npx playwright install --only-shell chromium
```

On Linux, install the Playwright system dependencies for Chromium if the host lacks them. The [inventory](inventory.json) lists the payload and its SHA-256 hashes. `revisions.js` checks that inventory and loads this one revision before browser startup. These checks detect changed files in a trusted extraction. They cannot authenticate a replaced archive or verifier.

## Choose a run

| Command | What it does |
|---|---|
| `npm test` | Run [Playwright](story-pitch.spec.js) once. Verify selection before Cancel and closure afterward. |
| `npm run virtual` | Run [Guidepup Virtual Screen Reader](virtual.spec.js) once in Chromium. Expect a possible interruption at Topic. |
| `npm run replay` | Run three separate browser replays in sequence, when permitted. |
| `npm run compare -- results/<timestamp>` | Compare the browser replays offline using the directory printed by the runner. |

Run the browser first, inspect its result and run the virtual reader separately. No assisted continuation is enabled. A green Playwright report describes harness execution. Read the printed reader outcome and `unassisted` in the recording to learn whether the journey completed.

### Optional native checks

Use a dedicated signed-in, unlocked graphical desktop with English reader settings, no personal data and no competing input. Guidepup can interrupt an existing reader. Use the [Guidepup setup instructions](https://github.com/guidepup/setup) for host permissions. Leave the target unexecuted if the host is unavailable. Keep the desktop dedicated until shutdown finishes. Native runners use headed Chromium, one worker and no automatic retries.

On a prepared Mac with [VoiceOver](voiceover.spec.js), run the following commands from the extracted folder.

```sh
npx playwright install --no-shell chromium
npx --yes @guidepup/setup@0.30.0 install voiceover
ILTS04_VOICEOVER=1 npm run voiceover
```

On a prepared Windows desktop with an audio device, run [NVDA](nvda.spec.js) from PowerShell. Install the matching Guidepup asset even if a system copy is present. Avoid concurrent remote commands.

```powershell
npx.cmd playwright install --no-shell chromium
npx.cmd --yes @guidepup/setup@0.30.0 install nvda
$env:ILTS04_NVDA = '1'
try {
  npm.cmd run nvda
} finally {
  Remove-Item Env:ILTS04_NVDA
}
```

## Review and reset

Each invocation writes a new local `results/<timestamp>/report.json` and per-attempt `artifacts/<test directory>/evidence.json` beneath that timestamp. Check the requested topic, recorded commands, committed selection, Cancel and closure. Inspect the reason, confirmed steps and unreached steps on interruption. Outputs may contain private browser and desktop data. Restrict access, retain the first attempt separately and share only reviewed summaries.

Allow the runner to close its context and stop its reader. After an unexpected shutdown, close the test browser and restore the dedicated desktop to its initial state. Start a new guest session at the homepage for each attempt. Stop if the requested topic is already selected. Never submit to reset. When authorized, rerun from the start and keep the new report separate. To recover from modified files, extract the original archive into another empty directory. Share only the original reviewed archive, never the used folder.
