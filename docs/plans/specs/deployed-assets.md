# Comparing a local build with an owner’s live homepage

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #229](https://github.com/coryj627/a11yquest/issues/229) · [Build discovery experiment](deployment-artifacts.md) · [Guest permissions](guest-permissions.md)

## Decision

**Keep the build as a source of candidates.** On the [owner’s homepage](https://ilovethunderstorms.com/), the emitted HTML identified all eight first-party files whose bytes we could measure. The live HTML itself differed and did not contain the local build ID. The evidence supports those individual file matches only. It cannot establish the identity of the entire deployment or authorize another request.

The public guest stopped on a cross-origin script request. A separately scoped prepared control could check the homepage with that request blocked. There is no new fallback, permission, action or ZIP behavior. The author-selected journey and human checks in [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) remain open.

## What was available

The [site repository](https://github.com/coryj627/ilovethunderstorms) had an existing local Next.js production build. The local commit and the default branch had different commit IDs but identical Git tree IDs at measurement time. GitHub returned zero deployments, workflow artifacts and releases. These checks establish source agreement. They do not identify who built the local output, the environment used or what the hosting service deployed. We made no rebuild, deployment, guessed manifest request or hosting configuration change.

The [inventory](../../../references/evaluation/deployed-assets.mjs) took these measurements before the first live visit.

- The home route’s `server/app/page/build-manifest.json` named five startup files in `rootMainFiles`. The other chunks in the page bootstrap record were already in that set.
- The emitted `server/app/index.html` contained the local `BUILD_ID`. An offline, script-disabled Chromium page parsed it in an inert template. Seven active external script elements and one stylesheet used local chunk paths. The two script preload hints were counted separately. One duplicated an active script. The JavaScript client manifest stayed unevaluated.
- All 16 regular files in `static/chunks` supplied a deliberately broad comparison. The reader accepts this specific flat layout, with at most 64 files, 2 MiB per chunk, 1 MiB of HTML, 64 KiB of manifest data and 12 MiB total. Only fixed inputs and enumerated local files in the trusted build directory are read. No filename from page content drives a read.

## Independent checks

The [opt-in trial](../../../references/evaluation/deployed-assets.trial.mjs) fixes the address, roles and network policies independently of predictions. It records Chromium’s script and stylesheet request events before delivery checks. For HTTP 200 responses it compares SHA-256 digests of browser-visible bodies. The comparison retains full addresses, including parameters, in memory. A refusal or missing body supplies no byte evidence. Reports contain counts and flags.

1. **Public guest.** Use the existing interactive guard and require the original landing address. Preserve the first policy interruption. No replay of an interrupted visit.
2. **Prepared control.** Independently use the existing prepared-site network guard narrowed to one homepage GET and same-origin, parameter-free JavaScript and CSS chunk GETs in the main frame. Refuse other requests, including redirects, third-party reads and background fetches. This control measures the known site under a different policy. It cannot resume the public guest or count as public success.
3. **Stopping point.** In each fresh browser check the exact home address and a visible, enabled “Pitch a storm story” button. Stop before activation. This measures initial loading only. It provides no evidence of keyboard access, form behavior, accessibility or dependencies needed after an action.
4. **Replay.** Read and parse the build again before each visit. Require the same build ID, metadata, document, all chunk names and bytes, and predictions. After a verified visit use a new browser with empty storage, service workers blocked, downloads disabled and direct browser networking offline. Recheck the entry independently. Compare the live document, request types, addresses, multiplicities, statuses, measured bodies and refusal counts. Parallel completion order may differ. The trial checks observations after delivery and cannot issue a production grant. No model calls, user profiles or raw evidence enter a ZIP.

## Results

The public guest made one host read. Chromium attempted eight scripts and one stylesheet, including a cross-origin script. The guard stopped before the entry check at 3.16 seconds. No script or stylesheet body was measured in that guest. It did not replay.

The table covers the **first prepared visit**. A match requires the exact address and bytes. The script rows include the blocked external attempt in the denominator. The directory row combines scripts and CSS.

| Prediction source | Candidates | Browser attempts | Exact body matches | Unused candidates |
|---|---:|---:|---:|---:|
| Route startup scripts | 5 | 8 | 5 | 0 |
| Active scripts in emitted HTML | 7 | 8 | 7 | 0 |
| Stylesheets in emitted HTML | 1 | 1 | 1 | 0 |
| Entire chunk directory | 16 | 9 | 8 | 8 |

**First prepared comparison.** Both visits verified the entry button. The live documents matched each other. The script and stylesheet requests, statuses and observed bodies also matched. The complete replay check **failed** because the total number of refusals changed from 12 to 11. Visit times were 593 and 461 ms. The first instrumentation did not classify the other refusals. The differing request remains unidentified.

**Separate prepared diagnostic.** With refusal categories and preload matching added, the fresh pair passed in 550 and 459 ms. Both blocked three fonts, three images, five fetches and one script. The eighth script attempt matched the cross-origin preload URL in both the emitted and live HTML. That hint gave no permission to fetch or run the file. Neither visit obtained its bytes. The diagnostic explains the extra script attempt and leaves the original one-request difference unresolved.

All four prepared observations matched the same eight first-party files. None identified a dependency beyond the active declarations and preload hints in the observed window. The live document differed from the build in every prepared observation. Identical source trees and eight matching assets cannot establish that a different route, a later interaction or even an unused file belongs to the same release.

## Reproduce

Use Node 24, the existing Playwright setup in `references/ilts-04` and Chromium. Export `A11YQUEST_NEXT_OUTPUT` with the absolute path of an existing trusted `.next` directory. Leave that directory unchanged throughout the trial. The first command disables owner-site access. It exercises the [unit tests](../../../references/evaluation/deployed-assets.test.mjs), inert parsing, the prepared request restrictions, a synthetic public visit and replay, a denied cross-origin preload and the local inventory.

```sh
A11YQUEST_OWNER_HOME='' node --test references/evaluation/deployed-assets.test.mjs references/evaluation/deployed-assets.trial.mjs
```

Only for an authorized comparison of this specific homepage, run the following command. It allows one public visit and one separate prepared visit, each with one fresh replay only after verification. No links, forms or submissions are in scope.

```sh
A11YQUEST_OWNER_HOME='https://ilovethunderstorms.com/' node --test references/evaluation/deployed-assets.trial.mjs
```

Check the per-mode `verified` field and the first boundary before interpreting test status. A correctly recorded public refusal is a successful observation of a stop. Failed comparisons must stay recorded even if a later diagnostic passes. Use Node’s `--test-skip-pattern=public` for a separately authorized prepared-only diagnostic. A different build or a changed site can change every count.
