# Can a second isolated browser verify a client-rendered return link?

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #391](https://github.com/coryj627/a11yquest/issues/391) · [Frozen comparison](reusable-first-party-policy.md) · [Local trial](../../../references/evaluation/first-party.trial.mjs)

## Decision

**The host and guest independently verified the return link on the counter example.** The original comparison still stopped at 11 GETs. With the experiment enabled, the same task completed in 13 GETs, then a fresh ZIP reproduced it. The additional browser did not make a site request. It reproduced the relevant page and held its own attempted prefetch. The owner application kept its earlier path without needing a second render.

Keep this in the local experiment. A second rendering can corroborate a link without interpreting arbitrary script text. It cannot establish that the site code is trustworthy. An application can show the same misleading content twice. The rule permits two tightly constrained background reads of an already visited root. It cannot activate that link or extend the journey.

## Question

The original policy stopped on the counter example. After the approved activation, a link to the starting address appeared in Chromium. Its destination had no connected link record in the router response. Neither a matching script literal nor the pending request can establish that the link was rendered. Keep that comparison available with the experiment turned off.

Test one alternative on the same two trusted local builds. A second disconnected browser can independently render already verified responses without making another site visit. Does it see the same anchor and the expected prefetch? The return link must never be activated. Continue to require one trusted activation of the requested link, its URL and the requested visible heading.

## Conditions for a read

1. The operator selects the experiment before exploration. The recorded scope includes the choice. Keep the [existing host-only GET transport, response limits, deadlines and guest isolation](untrusted-first-visit.md#how-this-differs-from-the-trusted-comparison). No public connections, private build data in discovery or application-specific rules.
2. Only consider a newly visible return to the already visited root, absent from the initial links and connected destination evidence. Require a completed first stage. A normal persistent header or other supported destinations keep the earlier checks.
3. The [guest observation](../../../references/evaluation/return-link.mjs) requires one visible, named link and one native anchor, a literal root href, exact resolved address, same window, visible text and an unobstructed center. Check the destination and heading. Use Playwright roles and a separate Chromium JavaScript world. Only a digest of the task and observed link crosses to the host. No navigation instruction or network address is accepted from the page.
4. The [host](../../../references/evaluation/public-host.mjs) independently checks the first-stage keys and receipts. The [offline witness](../../../references/evaluation/return-witness.mjs) starts in another fresh isolated browser. It repeats only the approved action using the same input and viewport on a copy of the verified first-stage responses. Require the same delivery fingerprints before input. Hold the exact root tree prefetch until this browser closes. No broker connection, additional server reads or response to the held request are available in that copy.
5. Only matching observations can add the fixed root tree to consideration. The host constructs its own identity and headers. Stage membership, matching browser request and verified parents remain mandatory. A matching tree is required before its page. Recheck the anchor before both reads and at completion. Changes stop the journey. No root activation or new script permission follows.
6. Keep the observation digest in the reviewed record. Reacquire all responses in a fresh guest on ZIP replay. The extracted runner and host must match the original evidence before new background reads. The host repeats its independent observation using the new first-stage bytes. No witness, raw page bytes or reusable grant travels in the ZIP.

## Protocol

Start with [controlled pages](../../../references/evaluation/return-link.test.mjs). Test a rendered link, an unrelated literal and unused component, changed labels, ambiguous, obscured or misleading links, other destinations, changed fingerprints and a different pending prefetch. A pending prefetch alone must confer no permission.

Keep the [original tasks, two heights and keyboard and click cases](reusable-first-party-policy.md#protocol-fixed-before-the-second-application). Compare the original mode with the opt-in rule. Freeze the new rule before testing it on either application. Preserve first attempts and report repeats separately. For each successful exploration require a separately installed ZIP and matching fresh replay. Reject tampered records, substituted link observations and changed response bytes.

## First attempts and controls

The first 16 synthetic checks passed. The next check used a miniature router that attempted the same prefetch with or without a rendered link. A real return link qualified. A dormant component, an unrelated literal, two links, a different target, a changed prefetch and altered first-stage evidence did not. Changing the visible name changed the digest. The test recorded zero host HTTP starts for the offline witness.

The unchanged control stopped during destination prediction at 11 GETs on all four counter cases. The [candidate revision](https://github.com/coryj627/a11yquest/commit/2bf78a71e9be36c23a989db4c2e65ba27e152191) was [recorded before either candidate application run](https://github.com/coryj627/a11yquest/issues/391#issuecomment-8194779902). Its first four cases on each build and all eight ZIPs passed. The first keyboard case on the counter rejected a substituted digest without a return request.

Two repeat series on each build reproduced all 16 ordinary journeys and their ZIPs. Three additional negative controls reported the wrong reason for a stop. On both owner repeats and one counter repeat, changing a script in transit caused the ZIP to stop. Its cancellation interrupted a concurrent read. That read's `AbortError` masked the runner's stop in the harness. The test expected `ZIP stopped` and failed. These failures remain separate from the successful pairs.

The final harness preserves an earlier broker refusal and ignores a secondary abort after runner cancellation. It keeps the strict assertion. The host now also explicitly rejects a candidate if the starting HTML already lists the root, matching the guest's existing restriction. A new control changes a response header on the return tree after host verification. The ZIP must stop before the page read. No new permission was added after the freeze.

## Final comparison

Three complete series after the reporting fix passed all 24 explorations and 24 independently installed ZIP replays. Each series ran both input methods at both heights. Counts exclude the earlier trials, deliberate changes and disconnected witness renders. The broker reacquired all 516 responses during replay. Both the broker and the extracted runner checked the fingerprints.

| Route and height | Initial GETs | Total GETs per visit | Explorations | Matching fresh ZIPs | Second render per visit |
| --- | ---: | ---: | ---: | ---: | --- |
| Blog, 800 | 27 | 31 | 6/6 | 6/6 | No |
| Blog, 600 | 27 | 29 | 6/6 | 6/6 | No |
| About, 800 | 11 | 13 | 6/6 | 6/6 | Yes |
| About, 600 | 11 | 13 | 6/6 | 6/6 | Yes |

- **Delivery.** The owner retained the original external refusal. The counter's two additional reads were the root router tree and page. Tab reached Blog in four presses and About in three. The same keyboard and pointer observations matched on replay.
- **Refusals.** All three counter series rejected a forged link digest before a root read. Each rejected a changed return tree in transit before the page read. The extracted runner stopped on all six script changes. Mutating the recorded digest invalidated replay authorization.
- **Control.** With the option off, the final four counter cases again stopped before the root tree at 11 GETs. Both regression runs passed 144 checks without skips, including the original broker, storage and deployment-backed comparisons.
- **Elapsed time.** Owner series took 15.79, 16.94 and 17.62 seconds. Counter series took 24.11, 24.97 and 24.59 seconds. These local times include installation and different negative controls. They cannot isolate the additional browser's cost.

## Limits and cost

Both fixtures are pre-rendered Next.js 16.5.1 applications with one requested navigation. The counter has no stylesheet dependency. The owner retains scripts, styling, fonts, images and an external refusal. The witness relies on one eligible anchor, one matching heading, no competing link, no persistent header links and the supported router prefetch. It shares observation code with the guest. Its input bytes, process, browser state and request interception are independent of the guest's reported result.

The counter adds one isolated browser during exploration and one during replay. Each uses an in-memory copy of the verified first stage, bounded by the existing 64-resource, 2 MiB per response and 12 MiB total limits. The witness has no route to the server and its held request receives no response. The regular guest still has to finish within its original deadlines. No extra consent or calibration visit is needed inside this operator experiment. Slow or variable content can still stop verification.

There was no public site access, provider transfer, assistive technology session or production rollout. The two independent author checks remain open.

## Reproduction

Use the [same prepared builds and isolated browser prerequisites](reusable-first-party-policy.md#reproduction). Export `A11YQUEST_TEST_SECCOMP`. Select only one build per command.

```sh
node --test references/evaluation/return-link.test.mjs
A11YQUEST_CONTEXT_BUILD="$COUNTER_BUILD" node --test references/evaluation/first-party.trial.mjs
A11YQUEST_RETURN_EVIDENCE=1 A11YQUEST_COMPARISON_BUILD="$OWNER_BUILD" node --test references/evaluation/first-party.trial.mjs
A11YQUEST_RETURN_EVIDENCE=1 A11YQUEST_CONTEXT_BUILD="$COUNTER_BUILD" node --test references/evaluation/first-party.trial.mjs
```

Leave the experiment flag unset for the second command. The original counter probe should still report four destination prediction stops and exit nonzero. A startup failure or skipped case supplies no evidence. The first command should pass 17 checks. The enabled owner and counter commands should pass four and six respectively, including the two additional counter controls.
