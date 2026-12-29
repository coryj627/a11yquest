# Can one first-party policy handle two local applications?

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #390](https://github.com/coryj627/a11yquest/issues/390) · [First visit](untrusted-first-visit.md) · [Transfer trial](../../../references/evaluation/first-party.trial.mjs)

## Decision

**The policy transferred through activation and visible arrival. It could not verify the complete second journey.** Keep it in the lab. The new page rendered a link back to Home in the browser, but its router response lacked the evidence needed to authorize that background read. The broker made no return request. The counter produced no approved record or ZIP.

The [frozen implementation](https://github.com/coryj627/a11yquest/commit/a93725f3532729240163063e7bc02ca6217d5cae) and [protocol record](https://github.com/coryj627/a11yquest/issues/390#issuecomment-8191701496) precede the first counter visit. The same code ran on both applications. No application-specific fallback was added. All measurements used local fixtures.

## Protocol fixed before the second application

Use the two trusted, locally served builds from the [earlier transfer study](router-transfer.md). Both use Next.js 16.5.1. Run the owner control first and commit the policy, tests and harness before starting the second build. Change only the fixture and the requested interaction. Preserve the first attempt, including a stop. No calibration, tuning to the second application, prior capture, live origin or provider.

| Application | Requested action from Home | Required arrival |
| --- | --- | --- |
| Owner | Activate the Blog text link in the header navigation | `/blog`, sole level-one heading “All blog posts” |
| Unmodified counter example | Activate the About text link on the page, leaving the counter alone | `/about`, sole level-one heading “ABOUT” |

At 1280 × 800 and 1280 × 600, use Tab and Enter, then a separate click exploration. Require an exact accessible link name, scope, text presentation, literal destination, one trusted activation and one matching history transition. Record the actual landmark chain, focus, rendered fonts and layout where present. Recheck the heading and URL. Require a retained target link to mark the current page. Each completed case needs a separate grant, fresh server, disconnected guest and independently extracted ZIP. Stop before accepting any changed response or observation. Score all four cases on each build. Report repeats separately.

## What the host may read

The [task](../../../references/evaluation/first-party.mjs) carries only the label, header requirement, one shallow destination and expected heading. The [broker](../../../references/evaluation/public-host.mjs) starts at the root. It receives neither a deployment manifest nor an application identifier. Its optional task switches on the same policy for both applications. The older fixed policy remains the comparison control.

- For startup, require original HTML declarations for hashed scripts, optional styles and fonts, and a single supported 1x PNG optimizer format under local assets. An optional external script preload identifies one refusal that must complete. No external request gets a host connection.
- Allow the requested link and at most 12 header links from the original page. Require the same set in the browser. Only root and simple lowercase slugs pass. Reject protected and consequential paths, arbitrary query strings and extra fields. A visible path alone cannot authorize a new read.
- For router reads, construct the exact prefetch query and headers from the verified source and segment. Require a connected tree before each page, matching build identity and agreement between render declarations and imports before releasing additional scripts.
- On arrival retain all earlier receipts and every header link. A page link can unmount. A newly visible link back to the root needs connected destination render evidence. A child article also needs a matching initial declaration and the supported dynamic segment. These rules cover background reads only. No second activation is allowed.
- The [server fixture](../../../references/evaluation/comparison-site.mjs) accepts only local static files and pre-rendered routes. That server-side restriction stays separate from discovery. Neither a GET nor a simple route name establishes read-only behavior on an arbitrary public server.

Keep the [first-visit isolation, limits and replay checks](untrusted-first-visit.md#how-this-differs-from-the-trusted-comparison). Only the host can connect to the disposable loopback server. The guest derives its own requirements and verifies delivery. The two sides share parsing helpers. Replay checks the original host record and the runner's own receipts. The ZIP alone grants no permission. First contact records consistency and cannot authenticate an intended release.

## Observations

The initial owner check passed all four exploration and replay pairs. The first counter setup failed in all four cases before any GET because the archived fixture lacked its Next.js runtime. We restored the versions from the earlier study in a disposable copy, with install scripts disabled. The original build directory and package manifest compared byte for byte with the copy. We did not rebuild it.

The first actual counter exploration used the keyboard at 800 pixels high. It stopped during destination prediction after 11 GETs. The other three cases stopped at the same boundary. The table combines one series on the frozen implementation with two repeats. It excludes setup failures, earlier development checks, separate diagnostics and deliberate alterations.

| Destination | Height | Inputs per series | Initial GETs | Total GETs per exploration | Verified journeys | Fresh ZIPs matched |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Blog | 800 | Keyboard, click | 27 | 31 | 6/6 | 6/6 |
| Blog | 600 | Keyboard, click | 27 | 29 | 6/6 | 6/6 |
| About | 800 | Keyboard, click | 11 | 11 | 0/6 | None eligible |
| About | 600 | Keyboard, click | 11 | 11 | 0/6 | None eligible |

The owner visits each loaded ten scripts and one stylesheet, verified one external script refusal and completed 14 or 12 router reads. Tab reached the link in four presses. All 360 first-party GETs in successful explorations matched their counterparts on fresh replay. Each series took 15.77–17.56 seconds including ZIP setup and one deliberately changed script replay. The counter made 132 GETs across the scored visits. Its series took 5.24–6.24 seconds each. There was no counter replay time to measure.

### Why the guest stopped

In separate diagnostic copies, we logged counts and membership checks around the existing [guest observations](../../../references/evaluation/on-demand-guest.mjs), [activation witness](../../../references/evaluation/comparison-browser.mjs) and [router predictor](../../../references/evaluation/router-evidence.mjs). One keyboard check and then all four input and layout combinations agreed.

1. The counter loaded one document, seven startup scripts, the destination tree and page, and one additional script. The initial link set and response fingerprints agreed before activation.
2. One trusted activation reached the requested URL and a visible level-one heading with the requested accessible name. The browser then observed one intersecting link to the root and attempted a router tree prefetch for it.
3. Home's original markup contained no such link. The destination's connected render records supplied no return target either. The additional script contained a matching path literal. An unused component could contain the same literal.
4. The controller rejected the link before sending the second prediction to the host. No twelfth GET left the broker. The final heading, rendering and complete delivery checks could not finish. Visible arrival alone cannot authorize a ZIP.

To diagnose a stop, compare the guest's visible root membership after arrival with the connected targets collected by `routeRecord`. Observe the attempted prefetch in the browser and count the host's HTTP starts separately. The relevant branch in `routerRequirements.begin` requires the route in the connected destination set. When the check fails, the guest never reaches the host's second `predict` call. The generic error alone cannot identify this cause.

### Controls

- The [synthetic checks](../../../references/evaluation/first-party.test.mjs) exercise a third route name. An unconnected link record, missing header, unapproved path, changed image query and extra task fields all fail. An observed, connected root link can qualify for prediction. It grants no other path.
- The [owner controls](../../../references/evaluation/first-visit.trial.mjs) stopped an external read, a protected path, an arbitrary query, an undeclared script, unexpected navigation and a write during activation. The independent host HTTP observer saw no corresponding forbidden read or write.
- Each owner series included a separate script change after host verification. The extracted runner rejected all three changes. A changed plan, missing receipt, copied record, substituted ZIP handle and reused grant also failed. The earlier storage, changed-asset and deployment-backed comparisons still run separately.

## Next question

[Issue #391](https://github.com/coryj627/a11yquest/issues/391) asks what independent evidence could corroborate a return link rendered by a client component. Start with controlled examples of a real return link, an unrelated literal, an unused component, ambiguous links and changed targets. Any proposed rule must retain the original request boundary and independently repeat on a fresh ZIP. It grants no permission to activate the link. Preserve this transfer result as the control.

Both builds use the same router version. This comparison cannot establish compatibility with other routers, arbitrary public servers, screen readers or the authoring interface. No public visit, production behavior change or AI request was part of the experiment.

## Reproduction

Use the [first-visit prerequisites](untrusted-first-visit.md) and the pinned [counter example](router-transfer.md). Select one trusted build per command. The harness copies each into disposable storage. It applies no application source edits.

```sh
node --test references/evaluation/first-party.test.mjs
A11YQUEST_COMPARISON_BUILD="$OWNER_BUILD" node --test references/evaluation/first-party.trial.mjs
A11YQUEST_CONTEXT_BUILD="$COUNTER_BUILD" node --test references/evaluation/first-party.trial.mjs
A11YQUEST_COMPARISON_BUILD="$OWNER_BUILD" node --test references/evaluation/first-visit.trial.mjs
```

Export `A11YQUEST_TEST_SECCOMP` as in the first-visit trial. Set each build variable to its prepared `.next` directory. Leave `A11YQUEST_CONTEXT_BUILD` unset for the owner runs. The owner transfer command should pass four cases. The owner first-visit command now includes 22 checks. A skipped case supplies no evidence. The counter command is an opt-in compatibility probe. It intentionally retains the full success criteria and currently exits nonzero with four `Incomplete prediction` results at the destination after 11 GETs each. A startup failure or a different stop does not reproduce this result.
