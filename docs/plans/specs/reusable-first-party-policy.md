# Can one first-party policy handle two local applications?

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #390](https://github.com/coryj627/a11yquest/issues/390) · [First visit](untrusted-first-visit.md) · [Transfer trial](../../../references/evaluation/first-party.trial.mjs)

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

## Reproduction

Use the [first-visit prerequisites](untrusted-first-visit.md) and the pinned [counter example](router-transfer.md). Select one trusted build per command. The harness copies each into disposable storage. It applies no application source edits.

```sh
node --test references/evaluation/first-party.test.mjs
A11YQUEST_COMPARISON_BUILD="$OWNER_BUILD" node --test references/evaluation/first-party.trial.mjs
A11YQUEST_CONTEXT_BUILD="$COUNTER_BUILD" node --test references/evaluation/first-party.trial.mjs
A11YQUEST_COMPARISON_BUILD="$OWNER_BUILD" node --test references/evaluation/first-visit.trial.mjs
```

Export `A11YQUEST_TEST_SECCOMP` as in the first-visit trial. Set each build variable to its prepared `.next` directory. Leave `A11YQUEST_CONTEXT_BUILD` unset for the owner runs. A skipped case supplies no evidence.
