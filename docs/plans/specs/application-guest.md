# Run an application in a disconnected guest

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #372](https://github.com/coryj627/a11yquest/issues/372) · [Author feedback](../unfamiliar-site-sessions.md#keyboard-retest-in-restricted-article-mode) · [Trial](../../../references/evaluation/application-guest.trial.mjs)

## Decision

**Keep the application's code and styles intact. Control which effects can leave the guest.** A stripped article view can confirm a route while hiding the very keyboard failure the author wants to measure. Keep [restricted article mode](restricted-article-authoring.md) explicitly limited. No automatic fallback or change to existing approvals, saved journeys, exports or public execution.

This is a feasibility result for trusted synthetic deployments. The [earlier isolated guest](isolated-browser.md) separated Chromium from the host. The [broker](resource-broker.md) explored how to establish authority over two unknown files. Here the operator supplies a finite application up front. Chromium runs the page's own JavaScript, including runtime imports, handlers and reads of local data. It needs no source rewriting, loader analysis or per-script prompts. A previously unknown dependency still stops this experiment.

## Boundaries and acceptance criteria

1. **Review the task.** The [host](../../../references/evaluation/application-guest.mjs) reuses public intent and action checks. Accept up to eight uniquely named ordinary links and an optional final dialog launcher, stopping at the last confirmed effect. Reject unsupported actions, ambiguous choices and consequential instructions. The operator reviews the ordered route and application digest. A preview lasts five minutes and works once. Plan review, export and every replay are separate from exploration.
2. **Isolate each visit.** Use the [pinned launcher](../../../references/evaluation/isolated-launch.mjs) on a local Docker engine. Every visit starts a new non-root sandboxed Chromium with a private temporary profile, no host mounts, a read-only root, [loopback-only networking](https://docs.docker.com/engine/network/drivers/none/) and a 30-second browser lifetime. The host speaks Playwright over pipes. The context permits JavaScript and disposable storage. Service workers are blocked because they can [hide requests from routing](https://playwright.dev/docs/api/class-browsercontext#browser-context-route).
3. **Serve read-only responses.** The [host boundary](../../../references/evaluation/application-runtime.mjs) accepts only an exact inventory of HTTPS addresses and UTF-8 bodies. Each entry supplies `url`, `type`, `body` and an optional Content Security Policy string in `policy`. Documents and JSON reads (`fetch` or `xhr`) stay on the starting origin. Separately listed scripts and stylesheets may use other origins. Use a 200 response with the fixed media type for each kind. Preserve the supplied policy and body. Cap the inventory at 64 addresses, 2 MiB per body and 12 MiB total, with at most 96 deliveries. Replay accepts a JSON inventory up to 16 MiB on disk.
4. **Deny any path to a live service.** Fulfill only matching main-frame GET requests without a body. No DNS lookup, upstream client, cookie forwarding or general proxy. Allow the starting document once and arm one exact next document for a checked link. Require Chromium's ordinary current-tab anchor event, the request and the committed URL to agree. Unexpected navigation, a refused request, a socket, a popup, a worker, a download or a page error invalidates the run. Require every supplied file and no pending delivery at completion. Do not assume a GET would be harmless on a production server.
5. **Verify the interaction.** Wait up to three seconds for the first control. Resolve the rendered role, accessible name and ancestors, check again and pin the element before clicking. Confirm each destination URL and unique main heading. Opening a dialog requires a safe non-submit launcher, the associated visible modal, its accessible name and focus inside it. A click supplies no keyboard or screen reader result.
6. **Start over for replay.** Compare the trusted ZIP digest before extraction. The [standalone runner](../../../references/evaluation/application-replay.mjs) needs a new explicit invocation, the operator's review digest and a separate local application. Match the full inventory before browser launch. Match each delivery to its original page and file fingerprint, including multiplicity, allowing order to vary. Recheck targets and effects with Playwright in a fresh guest. The private ZIP includes reviewed names, URLs, fingerprints, checks, launcher and locked dependencies. Application bodies, profiles, raw observations and prior permission stay out.

## Evidence

The synthetic application used three documents, a stylesheet on a second origin, three scripts and one JSON response. Its first link appears after load and depends on both scripting and styles. The application checks for empty storage on entry and requires its new local state when opening the dialog.

| Comparison | Observed result |
| --- | --- |
| Exploration and separately extracted ZIP with reversed inventory order | Both followed the two exact links, confirmed both addresses and headings and opened the named dialog with focus inside. Eight responses per run. |
| Same application bytes at 320 instead of 1280 CSS pixels | Fresh replay stopped on the third effect. The responsive dialog had a different accessible name. |
| First link with and without an Enter handler that cancels activation | Both two-click journeys finished. A separate Tab and Enter probe focused the link in both guests. Only the control reached the expected address and heading. |
| Wrong permission or changed script | No successful replay. Inventory changes stop before launch. |
| POST from a click handler, unknown script, external read, socket, scripted jump or replaced link | The guest stopped. No request was forwarded. |
| Missing file, unused file, hidden link, wrong heading, submit button, restrictive page policy or script exception | No completed plan. |

These results cover the observed interval only. A script could make additional local changes. The experiment cannot prove the absence of later effects, parity with a live deployment or screen reader access. It leaves [#56](https://github.com/coryj627/a11yquest/issues/56) and [#118](https://github.com/coryj627/a11yquest/issues/118) open.

## What would justify live use

Test an operator-owned deployment against an ordinary browser baseline first. Compare rendered controls, visibility, focus, keyboard handling, navigation and side effects. Distinguish missing resources and differences from accessibility findings. This experiment omits redirects, caching, live sessions, general headers, service workers, images and fonts. A site's own rules, device settings or changing data can affect behavior.

Unfamiliar sites require a separately assessed isolation boundary for untrusted content, including the browser control channel and host parser. Take the [Playwright container guidance](https://playwright.dev/docs/docker) into account. Keep outbound authority outside the guest. Establish which read-only responses the operator can supply independently of page requests. A page, model or ZIP must never be able to choose arbitrary live reads. Keep consequential actions separately authorized and stop when the effect is uncertain.

## Reproduce

Use Node 24, the [local image and profile setup](isolated-browser.md#reproduce), installed reference packages and a warm npm cache.

```sh
A11YQUEST_TEST_SECCOMP="$profile" node --test references/evaluation/application-guest.trial.mjs
```

Require 18 passes and zero skips. The container cases are opt-in. The trial verifies and extracts the ZIP, installs offline with scripts disabled, and launches the runner in a new Node process. Use only synthetic applications and independently trusted archives. The [operator notes](../../../references/evaluation/application-replay.md) travel with the ZIP.
