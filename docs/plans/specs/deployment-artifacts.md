# Discovering dependencies before site JavaScript runs

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #227](https://github.com/coryj627/a11yquest/issues/227) · [Host broker](resource-broker.md) · [Guest permissions](guest-permissions.md)

## Decision

**Use build metadata as a source of candidates when an operator already has the build.** In the ordinary layouts it predicted every requested dependency, plus a file the browser never requested on that visit. Analyzing module imports alone missed both webpack choices. Neither approach identified the additional file requested only at runtime.

The experiment used standard compiler outputs without the [custom signed list](resource-broker.md#what-one-approval-covered). The trusted lab supplied the builds and fixed the permitted requests independently. This leaves two questions open for a public URL. How can the host obtain the artifacts within its existing permissions, and what establishes that they belong to the live deployment? A matching filename or a digest computed from the page cannot answer both.

Keep the public guest, its one-visit authorization and the standalone ZIP unchanged. There is no live deployment lookup, new execution mode, fallback or AI transfer. The [first public interruption](../unfamiliar-site-sessions.md#original-journey-retest) and the human checks in [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) remain open.

## Experiment

The [builder and discovery code](../../../references/evaluation/deployment-artifacts.mjs) produces real Vite and webpack builds of the same synthetic application in temporary directories. Each build has a known entry, a storage check, two alternative views and a separate entry outside the authorized route. Stable names let the trial change bytes without changing paths. The two views render the same requested controls.

- **Build metadata.** Starting at the chosen entry, follow the static and dynamic import records in the [Vite manifest](https://vite.dev/guide/backend-integration.html). For [webpack statistics](https://webpack.js.org/api/stats/), start at the named entry chunk and follow its child chunks. Ignore unrelated entries and reject a reference that crosses into one. These adapters cover the fixture formats only, including one file per webpack chunk and no siblings.
- **Bootstrap.** Start at the same JavaScript file. Use [es-module-lexer](https://github.com/guybedford/es-module-lexer) to follow literal relative module imports, re-exports and literal dynamic imports in the authorized local files. Also run this comparison without metadata. A module that would throw on execution, a cycle, a comment and a string containing a filename check that analysis stays inert. Computed import expressions, external or parent paths, queries and missing files stop this limited analysis. A script element created at runtime produces no module import record.
- **Bounds.** Discovery operates on an in-memory copy with at most 16 simple JavaScript asset paths, 2 MiB per file, 12 MiB total, 64 KiB of metadata and 64 import records per parsed module. Only the fixture builder reads the local output directory. No value discovered in the artifacts is opened as a file or sent as a network request. The operator starts with trusted source and tools. The trial does not compile an unfamiliar project.

### Independent control and replay

The [browser comparison](../../../references/evaluation/isolated-browser.trial.mjs) records predictions before executing the corresponding application. The scoring fixture fixes the allowed script sequence separately by build and viewport. This prevents a prediction from granting itself permission. The browser receives only the approved, pinned files in order under the [disconnected Chromium controls](isolated-browser.md#what-the-isolation-provides). It records attempted script requests before delivery checks, including the first refused request. It performs no host fetch. No guessed artifact endpoints are visited.

After both ordinary layouts and the runtime-only case, the test rebuilds in a fresh directory and repeats discovery. Replay compares the deployment format, complete metadata, all asset names and bytes, both predictions, start document, viewport, browser policy, action scope and ordered requests. A changed layout, missing metadata or altered bytes in the **unused** view must stop before launch. The normal replays then repeat the original checks in fresh containers. These are experimental comparisons. The separate product control still checks the actual ZIP.

## Results

Count a file once per visit, excluding the known entry. The numbers below cover first visits in one completed series. A candidate is unused when the browser never asks for it during that visit. A miss includes a request the browser was denied. Replays do not increase these totals.

| Build and case | Dependencies requested | Metadata matched | Metadata unused | Bootstrap matched | Bootstrap unused |
|---|---:|---:|---:|---:|---:|
| Vite, two ordinary views | 4 | 4 | 2 | 4 | 2 |
| webpack, two ordinary views | 2 | 2 | 2 | 0 | 0 |
| Vite, runtime-only script | 2 | 1 | 2 | 1 | 2 |
| webpack, runtime-only script | 1 | 0 | 2 | 0 | 0 |

Vite emitted a separate storage module and two literal import targets. Each ordinary run needed storage and just one view. Webpack bundled storage into the entry and used its own loader for the views. Its statistics described both possible child files. The bootstrap contained no corresponding literal module imports.

Both ordinary views in both builds verified the header link, side link, choice and modal opening. Four independent replays reproduced those requests and effects. Scripted dismissal remained withheld. The extra layout in each build assembled a script address at runtime. That file existed in the local build under a different entry. Both visits stopped before delivery and before the first action. A list of all emitted files would have included it despite the missing relationship.

**First attempts.** The initial browser launch timed out at 15 seconds before the control ran. The separate diagnostic run passed with unchanged limits. While separating the standalone parser, a test caught a reference to a variable outside its scope. The corrected version validates file membership in each adapter. Later, one full lab series passed and the next encountered the same 15-second launch timeout before the control ran. These attempts overlapped the regular suite. The cause of the timeouts remains unverified. Both are recorded as setup interruptions. No launch limits changed.

**Repeatability.** With a fresh installation of the pinned build tools and the regular regression run complete, three consecutive standalone series passed all 12 checks. The artifact comparison took 6.71, 6.54 and 6.80 seconds, including compilation, one baseline browser, six first visits, four fresh browser replays and the pre-launch refusals per series. The complete lab series took 21.48, 21.21 and 21.57 seconds on Apple silicon with Node 24.19.0 and Chromium 160.0.8195.19. These timings exclude public network latency.

## Where this helps

This is a controlled comparison with two small unminified builds, explicit entry points, stable asset names and a trusted scoring fixture. It measures coverage of script requests. It cannot establish user accessibility, consent to execute an action, or how often sites publish suitable artifacts. Optional candidates are counted without downloading them from a site.

A useful next check would compare an existing operator-owned deployment and its unchanged build outputs against an independent request trace. Measure which evidence is available without new metadata, which bytes tie it to the deployed version and what remains undiscoverable. Keep a runtime-only request blocked even if the corresponding file exists elsewhere in the deployment.

## Reproduce

Use the [isolated browser setup](isolated-browser.md#reproduce) for the pinned image, local Docker context, versioned sandbox profile and cached ZIP dependencies. Run these commands from the repository root with Node 24. The compiler and parser dependencies are opt-in. Keep the explicit npm prefix so installation cannot select an ancestor project.

```sh
tools=$(mktemp -d)
printf '%s\n' '{"private":true}' > "$tools/package.json"
npm install --prefix "$tools" --ignore-scripts --no-audit --no-fund --save-exact \
  vite@7.3.6 webpack@5.109.2 es-module-lexer@2.3.1
A11YQUEST_BUILD_TOOLS="$tools" A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test references/evaluation/isolated-browser.trial.mjs references/evaluation/resource-broker.test.mjs
```

Expect 12 passing checks, including the original isolation, grant and native ZIP controls. Verify the attempted, missed and unused counts against the table, the four-action stops on fresh replay and the two runtime refusals. Omitting `A11YQUEST_BUILD_TOOLS` leaves the original lab checks available without installing the additional tools.
