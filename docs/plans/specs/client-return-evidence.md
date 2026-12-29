# Can a second isolated browser verify a client-rendered return link?

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #391](https://github.com/coryj627/a11yquest/issues/391) · [Frozen comparison](reusable-first-party-policy.md) · [Local trial](../../../references/evaluation/first-party.trial.mjs)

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

## Reproduction

Use the [same prepared builds and isolated browser prerequisites](reusable-first-party-policy.md#reproduction). Export `A11YQUEST_TEST_SECCOMP`. Select only one build per command.

```sh
node --test references/evaluation/return-link.test.mjs
A11YQUEST_CONTEXT_BUILD="$COUNTER_BUILD" node --test references/evaluation/first-party.trial.mjs
A11YQUEST_RETURN_EVIDENCE=1 A11YQUEST_COMPARISON_BUILD="$OWNER_BUILD" node --test references/evaluation/first-party.trial.mjs
A11YQUEST_RETURN_EVIDENCE=1 A11YQUEST_CONTEXT_BUILD="$COUNTER_BUILD" node --test references/evaluation/first-party.trial.mjs
```

Leave the experiment flag unset for the second command. The original counter probe should still report four destination prediction stops and exit nonzero. A startup failure or skipped case supplies no evidence.
