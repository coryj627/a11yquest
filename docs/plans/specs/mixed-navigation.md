# Ordinary and router links in the same navigation

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #249](https://github.com/coryj627/a11yquest/issues/249) · [Earlier comparison](router-transfer.md) · [Offline trial](../../../references/evaluation/blocked-external.trial.mjs)

## Decision

The visible links alone did not identify which requests to expect. In two trusted Next.js builds the guest could distinguish the three behaviors using a build manifest and the component records embedded in each verified document. Only the default router link prefetched. Disabling prefetch still left the router responsible for the click.

Keep this offline. The method requires a trusted server build, a specific component format, simple static paths and a fully visible menu. A public page cannot provide the independent build mapping by declaring its own link type. Unknown evidence, a silent router and a timeout cannot authorize ordinary navigation. No production guest, approval format or exported production script changed.

## Comparison

The [fixture generator](../../../references/evaluation/mixed-navigation.fixture.mjs) creates two applications with identical header links and different behaviors. The same menu appears on the destination pages. Each journey opens one named link using header navigation and stops on the exact path and visible level-one heading, for example “Coast guide” at `/coast`. Each guest has only its own two documents and their declared resources in scope.

| Link and destination | Original build | Rotated build |
| --- | --- | --- |
| Coast, `/coast` | Ordinary anchor | Default router |
| Forest, `/forest` | Default router | Router with prefetch disabled |
| Desert, `/desert` | Router with prefetch disabled | Ordinary anchor |

The test checks these assignments after each visit. No label, path convention, recorded traffic, prior visit or calibration supplies a type to the guest.

1. Preserve the [original page prediction](router-page.md) as a separate comparison. Run it before using any module mapping.
2. In the second comparison, include both local client reference manifests in the [build inventory](../../../references/evaluation/deployed-assets.mjs). Use Playwright’s existing JavaScript parser to identify one literal Next.js Link module ID per manifest. Never import or execute the manifest. Pin the IDs and the digests of the component data extracted from the inert HTML. Recheck the inventory before exploration and replay.
3. In Chromium’s isolated world, read the current document, visible links, history and component data while requests remain paused. Require the original links in order and the original payload digest. The [component reader](../../../references/evaluation/mixed-navigation.mjs) reads the bounded JSON records for a server-rendered header. Each anchor must correspond to one visible link. Reject unknown component IDs, unsupported properties, duplicate destinations and ambiguous records.
4. Predict prefetches only for default router links. Bind every link’s address and kind into the reviewed group, including links with no prefetch. The experiment requires at least one expected prefetch on each page. Keep the one-second observation bound, block every router request before host lookup and require the matching browser failures. A missing, additional, repeated or outstanding request stops confirmation.
5. Before the action, require the unique requested header link and approved address. For an ordinary anchor require one trusted click and Chromium’s `Page.frameRequestedNavigation` evidence for an anchor click in the same top-level frame and tab at that exact destination. Require zero transition fetches. For both router types require one trusted click and one verified refused transition matching the starting history. A document load cannot substitute for a missing router request.
6. Verify the full document fallback for router links, the exact arrival, the heading and all first-party response identities and bytes. Only a completed visit can produce an approval. Verify the ZIP digest and inventory, extract into a separate directory, install offline and require a refusal without permission. Use a separate one-visit grant and an empty browser context for replay. The ZIP repeats the component and browser checks against its approval. The trusted build remains outside the ZIP. Neither trial grants live network access or transfers data to a model.

## First attempts

- **Visible anchors alone.** All six [initial attempts](https://github.com/coryj627/a11yquest/issues/249#issuecomment-8040282802) predicted three prefetches. Each verified only one refusal, reached the deadline and stopped before clicking. None produced a ZIP.
- **Build evidence.** All six first attempts distinguished the initial prefetch and the click. All stopped after receiving the destination because its component data used a stream identifier twice. The reader now accepts an empty stream’s exact opening and closing pair on that identifier. A stream cannot supply the page or Link definition. Repeated definitions still stop the trial. The next six explorations and ZIPs completed.

## Repeated results

Four workers each ran all six journeys twice per series. Each pair used fresh contexts. The second pair for each journey used fresh query values independently in exploration and replay. The harness checked the exact prefetch destination on both pages and the transition count. Neither series included calibration visits, the first attempts or the separate negative controls.

| Link type | Explorations per series | Extracted ZIPs per series | Refused requests per visit | Final median exploration | Final median ZIP |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary anchor | 16/16 | 16/16 | 2 | 536.5 ms | 370.5 ms |
| Default router | 16/16 | 16/16 | 3 | 514 ms | 359 ms |
| Router with prefetch disabled | 16/16 | 16/16 | 3 | 539 ms | 383.5 ms |

Both series completed 48/48 explorations and 48/48 independent ZIPs each. Across the 192 visits, all 2,688 first-party responses matched and all 512 router requests stayed blocked. Every page prefetched the default link, regardless of the chosen action. The two router journeys added one transition each. Timings measure browser work under concurrent local load, excluding installation.

All 15 separate negative replays were indeterminate with zero confirmed actions. The rotated build stopped on the first document despite identical visible navigation. Missing anchor evidence and script navigation to the right URL prevented a destination read. Bypassing either router, removing the component data, changing the accessible name or redirecting to a different address also stopped replay. A changed heading failed even with all 14 first-party responses matched. Other controls covered a foreign script, missing or changed transition, missing or duplicate prefetch and pending headers.

## Reproduce

Use Node 24, the project’s Playwright and Chromium installation, and cached packages for offline replay. From the repository root, create two private builds. The first install uses npm to resolve the pinned dependencies. The second uses the same lockfile. No application server is needed.

```sh
lab=$(mktemp -d)
for variant in original rotated
do
  node references/evaluation/mixed-navigation.fixture.mjs "$lab/$variant" "$variant"
done
(cd "$lab/original" && npm install --ignore-scripts --no-audit --no-fund)
cp "$lab/original/package-lock.json" "$lab/rotated/"
(cd "$lab/rotated" && npm ci --offline --ignore-scripts --no-audit --no-fund)
for variant in original rotated
do
  (cd "$lab/$variant" && NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next build)
done
unset A11YQUEST_CONTEXT_BUILD A11YQUEST_BLOCKED_BUILD A11YQUEST_BLOCKED_SERIES
export A11YQUEST_MIXED_BUILD="$lab" A11YQUEST_VERIFY_INSTALL=1
node --test references/evaluation/mixed-navigation.test.mjs references/evaluation/blocked-external.trial.mjs
```

Setting the build variable opts into running these trusted local builds. The two older comparison tests skip in this mode. For one repeated series use the same exports and run the following from the repository root.

```sh
for worker in 1 2 3 4
do
  printf "import '%s/references/evaluation/blocked-external.trial.mjs'\n" "$PWD" > "$lab/trial-$worker.mjs"
done
A11YQUEST_BLOCKED_SERIES=1 node --test --test-name-pattern='with build evidence' --test-concurrency=4 "$lab"/trial-*.mjs
```

Check for 48 pairs per series. Unset `A11YQUEST_MIXED_BUILD` before reproducing the [previous two applications](router-transfer.md#reproduce).
