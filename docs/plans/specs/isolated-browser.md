# A separately isolated browser for dynamic journeys

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #223](https://github.com/coryj627/a11yquest/issues/223) · [Guest permissions](guest-permissions.md) · [Reproducible experiment](../../../references/evaluation/isolated-browser.trial.mjs)

## Decision

**Keep this as a lab capability.** A disposable, disconnected Chromium could render a JavaScript application, follow two client-side links, select an option and open the expected dialog. A fresh browser verified those four interactions again. Both withheld the scripted final action. Only the separate native control finished all five.

Two things mattered. The container limited what Chromium could reach. The host already knew the exact three files it could deliver. Moving the existing guest into the container alone left its first refusal intact. The [source evidence problem](guest-permissions.md#browser-evidence-before-script-delivery) remains for an unfamiliar URL. We have no general authority to fetch the extra file or to trust the effect of a scripted confirmation.

No production permissions, browser defaults, exports or reader evidence change. Keep [#118](https://github.com/coryj627/a11yquest/issues/118) and [#56](https://github.com/coryj627/a11yquest/issues/56) open. Preserve the [first public interruption](../unfamiliar-site-sessions.md#original-journey-retest). No participant task, public site visit, private artifact or model call was part of this comparison.

## Experiment

The synthetic task visits Exhibits through header navigation and Calendar Dialog under Widgets in side navigation. It chooses Compact under Layout, opens Preview Dialog, then asks to activate Proceed and stop when the dialog closes. Never submit. The lab scores the four-action prefix separately. Reaching the open dialog cannot satisfy the full brief.

1. **Current guard inside the container.** At 800 CSS pixels the parent passes an address to a function that inserts a script. Both files carry an inline disposition. Use the existing guest policy and simulated DNS and HTTPS. Record the first refusal before trying a separate experiment.
2. **Fixed offline inputs.** Run an independent Playwright experiment in another container. The trusted test code supplies the same document, parent, extra script and document content security policy. It defines the allowed inputs in advance, independently of page requests. There is no live fetch path. Require one exact, ordered, bodyless main-frame GET per entry. Check the address, type, headers and body against the host's SHA-256 pins before delivery. No new entry, redirect or socket can extend this list.
3. **Verify the interaction.** The page uses history changes and client rendering. The host uses the [existing target and action checks](../../../skills/a11yquest-playwright/scripts/interactive-actions.mjs), including accessible ancestors and exact element identity. Consume one navigation per requested link. Check the address and unique heading, radio selection, named modal and focus. A scripted button cannot establish the [native dismissal conditions](../../../skills/a11yquest-playwright/scripts/dialog-action.mjs). Never click it. Repeat from the original inputs after the negative cases in a new browser. This is a fixed test program with its own expectations. It produces no approved public plan or portable script.
4. **Product and ZIP control.** At 1,280 CSS pixels the same parent renders a regular link. The next two documents provide a side link and a native dialog. Use the normal workspace, prove no lookup at preview, consume one permission and reject reuse. Save and extract the same archive twice. Each extraction must refuse replay without its own grant. Supply only the synthetic transport and browser launch in the test configuration. Check the unmodified generated runner on both layouts. A narrower window is a deliberate negative control. Never change the author's layout or route to get a pass.

### What the isolation provides

Playwright, the fixture inventory and scoring stay outside the container. The local Docker client connects the Chromium debugging pipes over standard input and output. The browser has no host mount, daemon socket, host IPC, exposed debugging port or project credentials. Each launch checks for the expected non-root user, empty effective capability set, no new privileges, only loopback addresses, no IPv4 routes and a fresh temporary directory. It writes a marker that would stop a reused filesystem. A separate in-page marker checks cookies and both storage areas before writing to them. The browser profile and temporary files disappear with the container.

The launcher pins the image, uses [Docker's disconnected network](https://docs.docker.com/engine/network/drivers/none/), keeps the root filesystem read-only and bounds memory, processes, CPU, shared memory and browser lifetime. Chromium also runs offline with downloads and service workers disabled. A container shares a kernel with its Docker host. The browser protocol, Docker daemon and host checker remain trusted components. This exercise makes no claim of containment against a compromised browser. [Playwright's image guidance](https://playwright.dev/docs/docker) limits our use here to trusted development fixtures.

The default Docker profile prevented sandbox startup here. With the pinned Playwright profile Chromium reached namespace setup but could not run `chroot`. The disposable launcher allows that syscall in its per-run profile while dropping **all** container capabilities. The [kernel's capability check within the user namespace](https://man7.org/linux/man-pages/man2/chroot.2.html) still applies. The host's configuration stays unchanged. A failed launch ends the test. There is no unsandboxed fallback.

## Results

| Case | Observed result in each completed series |
|---|---|
| Existing guest in the separate browser | The simulated host read three resources. Chromium received only the document and parent. The missing source declaration stopped the visit before action one. |
| Fixed bundle and fresh replay after interruptions | Each browser received three files and verified four actions. The scripted final button was withheld in both. |
| Changed child bytes or disposition | Both changes stopped delivery at two files and zero confirmed actions. |
| Extra read, POST, cross-origin read, WebSocket or unrequested document | Each stopped before confirming an action. No request reached a site. |
| Dynamic evaluation | The inherited policy blocked it. The trial ended before action one. |
| Correct heading at a different destination, or a temporary detour to another address | Stopped with only the first link confirmed. |
| Wrong modal name | Three confirmed actions. The launcher received no credit. |
| Right modal with an additional storage change | Four visible effects matched. Only an independent fixture check detected the extra local write on opening. It could not persist into the next browser. |
| Ordinary authoring and real independent ZIP | Five verified actions including native close and focus return. On the narrow layout the same ZIP rejected the additional script address after two reads, before the first action. |

**First attempts matter.** The first test of changed headers shared a header object with the parent, so it stopped one file too early. Independent copies corrected the test input. The first check of a transient detour verified the final address only. It incorrectly credited four actions after the app restored the correct URL. Watching each navigation, as the public guard already does, caught it before crediting the second link. Both earlier results are excluded from the final measurements.

**Repeatability.** Three complete series passed on Apple silicon with Linux arm64 containers, Node 24.19.0 on the host, Playwright 1.66.0 and Chromium 160.0.8195.19. Each used 18 fresh browser containers, including three for the product control. Series times were 12.09, 11.94 and 12.39 seconds including two offline ZIP installs per series. The six ordinary four-action measurements took 627–756 ms each including startup and shutdown, with the image already cached. The regular regression suite ran concurrently. These are local timings. Click and selection evidence cannot establish keyboard or screen reader accessibility.

## What would justify another step

[The broker evaluation](resource-broker.md) in [#225](https://github.com/coryj627/a11yquest/issues/225) tested **how the host acquires a previously unknown dependency** with two synthetic builds. It separated acquisition from rendering and required independent evidence before requesting scripts. A page request, a successfully computed digest or a visible result alone cannot authorize a host read. Even an allowed GET can disclose information through the chosen address or its timing.

Before considering public use, require evidence for the following conditions.

- The host can authorize the first read within one guest decision and enforce the existing destination, public address, connection, credential, resource and time limits. Unknown reads stop before dispatch. The browser never acquires an unrestricted network route.
- Browser mode, content version, route, action restrictions and stop survive independent verification in a fresh export. Missing isolation, permission or evidence stops the run. Never silently switch to the ordinary guest or count an offline copy as a live site check.
- Observable success and permitted effects are checked separately. A scripted action with unresolved consequences remains unexecuted. An operator must be able to distinguish a retained local simulation from something that could affect a real account or site.

## Reproduce

Use a local Unix Docker context, the installed reference Playwright packages and a warm npm cache. The trial is opt-in and does not run with the ordinary test glob. Fetch only the [versioned profile](https://github.com/microsoft/playwright/blob/v1.66.0/utils/docker/seccomp_profile.json) and pinned image during setup. The launcher checks the profile digest, refuses remote contexts and will never pull an image itself.

```sh
docker pull mcr.microsoft.com/playwright@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe
profile=$(mktemp)
gh api 'repos/microsoft/playwright/contents/utils/docker/seccomp_profile.json?ref=v1.66.0' \
  -H 'Accept: application/vnd.github.raw+json' > "$profile"
A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_VERIFY_INSTALL=1 \
  node --test references/evaluation/isolated-browser.trial.mjs
```

All tests must pass. This command now includes the [broker trial](resource-broker.md#reproduce) alongside the original two controls. The downloaded public profile and Docker image are local setup files. The test removes its temporary profiles, archives, browser containers and workspaces.
