# ILTS-04 portable journey handoff

[Experiment](ilts-04-experiment.md) · [Definition](specs/journey-definition.md) · [Evidence](specs/journey-evidence.md) · [Execution controls](specs/privacy-and-execution.md) · [Issue #10](https://github.com/coryj627/a11yquest/issues/10) · [Native reader handoff](https://github.com/coryj627/a11yquest/milestone/3)

## Build one independent revision

The exporter supports the two reviewed ILTS-04 revisions. Use Node.js 24.19 or 26.15, npm and system tar (bsdtar or GNU tar). No package install, browser, model or running application is required to build or inspect the archive. From the repository root run the command for the revision you want.

```sh
cd references/ilts-04
npm run export -- 1
npm run export -- 2
```

| Command argument | Archive under `exports/` | Topic | Sequence |
|---|---|---|---|
| `1` | `ilts-04-pitch-1.tar.gz` | Media request | prepare-pitch@1 |
| `2` | `ilts-04-pitch-2.tar.gz` | Product question | prepare-pitch@1 |

To keep an existing export, choose another directory, for example `npm run export -- 2 ./exports/review`. Existing archives cannot be overwritten. Review the contents and share only the original portable archive. Give recipients a trusted checksum via a separate channel if authenticity matters.

The [source definition](../../references/ilts-04/pitch.json) matches the format 1 example. The [revision mapping](../../references/ilts-04/revisions.js) creates the second revision with one topic change and a parent reference. Each archive contains one complete definition with one embedded sequence. No project library lookup is required. Both scripts and manual steps must follow `prepare/open`, `prepare/choose`, `cancel`. A changed or missing sequence, binding or stop condition invalidates the reviewed version. This fixed pilot does not resolve arbitrary new journeys.

## Receive and inspect

Extract into an empty directory with system tar or a compatible archive tool. Open the included README and follow the manual walkthrough or the commands for your platform. For example, with the first archive in your current directory, run the following commands.

```sh
tar -xzf ilts-04-pitch-1.tar.gz
cd ilts-04-pitch-1
node revisions.js
```

The [recipient instructions](../../references/ilts-04/export/README.md) cover the authorized guest route, software installation, platform prerequisites, reset, interruption handling and evidence retention. The export fills the revision and topic in that template. Use a fresh extraction for each receiving team. Keep used directories private. No session, account, external value, placeholder, project checkout, AI model or a11yQuest installation is required.

## Review the export boundary

The [builder](../../references/ilts-04/export/build.js) writes only named files to a new private staging directory. It packages the GPL license, brief, manual, definition, screened validation summary, package manifest and lockfile, Playwright configurations, four target scripts, reader helpers, evidence collection, browser comparison and a local verifier. It never scans for evidence. The inventory lists hashed payload files. Its own bytes are pinned in the [verifier](../../references/ilts-04/export/revisions.js), whose resulting SHA-256 must match the selected [reviewed fingerprint](../../references/ilts-04/export/reviewed.json) before packaging.

The archive has an explicit member list and normalized ownership and timestamps. Credentials, saved state, raw observations, trace files, local paths, dependencies installed on the authoring machine and other revisions are excluded. The [first](../../references/ilts-04/export/validation-1.md) and [second](../../references/ilts-04/export/validation-2.md) summaries distinguish withheld channels, missing observations, assisted diagnostics and independent outcomes. They describe the source trials. Independent handoff checks are recorded below.

If the build reports unreviewed content, inspect the source diff and every affected output, including dependency URLs, scripts, manual steps, privacy omissions and stopping point. Restore unexpected changes. For an intentional update review the new fingerprint and record it in the same change as the reviewed content. A fingerprint detects drift. It cannot determine whether new content is safe. A replacement verifier or archive must be reviewed independently.

Run `npm run check:export` for isolated round trips, definition tampering, credential and session canaries, metadata checks and overwrite protection. The builder needs no new archive dependency. The [tests](../../references/ilts-04/export/build.test.js) inspect tar headers because extraction alone hides the original ownership metadata.

## Clean workspace verification

On December 15, 2026 UTC, the receiving workspaces used only the selected archive, standard tools, platform prerequisites and public network access. Each started outside the checkout with a fresh extraction, a successful `node revisions.js` check and a locked dependency install. The browser workspace used a separate home and Chromium download. Each native desktop ran the two revisions serially in separate folders. No target was skipped.

| Target | Media request | Product question |
|---|---|---|
| Playwright | Completed in 532 ms, 4 commands. All three replays completed in 393–460 ms each. | Completed in 444 ms, 4 commands. All three replays completed in 435–485 ms each. |
| Guidepup Virtual Screen Reader | Indeterminate at Topic after 21 commands, 524 ms | Indeterminate at Topic after 25 commands, 543 ms |
| Guidepup VoiceOver | Completed in 53.1 s, 22 commands | Completed in 60.9 s, 24 commands |
| Guidepup NVDA | Completed in 27.8 s, 20 commands | Completed in 27.7 s, 22 commands |

Each of the 14 recordings matched the extracted script and dependency hashes, topic and sequence. All recorded zero model calls and no assistance. In all 12 completions the browser showed the requested selection before Cancel, a closed dialog and focus back on the opener. The offline comparison found a different focus sample at dialog entry in Media request replay 2 and Product question replay 3. No pitch was submitted.

In both virtual runs, option activation left Story submission selected. The runner preserved the interruption before Cancel. This reproduces the [virtual reader limitation](ilts-04-experiment.md) and leaves the site's accessibility undetermined. On the Media request run VoiceOver returned no phrase for Cancel. The guarded activation and subsequent browser sample established closure. The final browser sample for each native run did not request speech. NVDA has no separate cursor channel. These checks do not establish audible playback.

### Platforms and earlier attempts

- Playwright 1.66.0, Chromium 160.0.8195.19 and English (US) ran on all three hosts. The browser and virtual reader 0.33.0 used macOS 27.2.1 and Node.js 24.19.0. Both native desktops used Guidepup 0.41.0 and setup 0.30.0.
- The isolated Mac ran VoiceOver 10 on macOS 27.2.1 with Node.js 24.19.0. Two preliminary Media request attempts lacked a menu highlight. Both saved evidence before teardown stalled with the menu open and was interrupted. With full capture on opening alone, both topics lacked confirmation at commit. The final script requested full capture on both transitions. It still requires independent confirmation before Cancel.
- The dedicated Windows 11 Arm64 desktop ran build 26300 with Node.js 26.15.0 and the NVDA 2026.3.2 asset. Both preliminary attempts stopped at the first missing load cue. Both final runs received the initial announcement. The single focus check for a silent load is covered by a simulated reader test and was unnecessary on these two runs. The cause of the earlier silence is unresolved.

The first observations, development trials and final runs remain separate and private. The receiving team gets screened source history in each archive. A successful independent run on a prepared desktop does not guarantee repeatability on another host.

### Packaging checks

Tests seeded private files, a saved session, a trace and a marker inside an allowed script. Stray files stayed out and the modified script prevented publication. Both archives contained only regular files with neutral owner, group and timestamps. Every resolved npm dependency used the public npm registry. The local verifier rejected modified definitions, a replaced inventory and attempts to enable assistance. Both archives rebuilt byte for byte on the same Mac. These SHA-256 values identify the tested builds. Other tar implementations may encode headers or padding differently.

| Revision | SHA-256 of the compressed archive |
|---|---|
| `pitch@1` | `35d0240a8961dbeac571444b56490a00b2e880fb120c7eaab3db577b9492b1bc` |
| `pitch@2` | `d5c24628e272d5173e837af27909c6436ad648706d97c248b11a9e8223b5f244` |
