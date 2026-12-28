# Verifying ordinary links with one off-site script withheld

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #353](https://github.com/coryj627/a11yquest/issues/353) · [Second independent visit](../unfamiliar-site-sessions.md#second-independent-visit) · [Isolated comparison](../../../references/evaluation/withheld-links.test.mjs)

## Decision

**Keep the [ordinary guest stop](guest-permissions.md#script-outside-the-allowed-site).** The experiment verified two link activations and their destinations on a page with one script missing. Replaying those clicks under the same restriction reproduces the limited page. Neither browser can tell whether the missing code would have changed the route or made a control inaccessible.

The [earlier owner-build comparison](blocked-external.md) used a deployment inventory and a known script address. This experiment started with a synthetic HTTPS address and the brief “Go to Guides, find Alpine Trails and open the article.” The observer learned the script address from the first document. There was no calibration visit, build, provider call, site exception or live retry.

## What the guest had to establish

1. Start with the ordinary interactive stop as a control. In [disposable copies](../../../references/evaluation/guest-trial.mjs) only, require simulated DNS and HTTPS, a fresh browser with empty storage and the ordinary one-use visit decision. Keep page scripting enabled. Retain the same origin, action, byte, request and time limits. The comparison further limits first-party deliveries to documents.
2. Parse each received document in a separate offline, scriptless Chromium page before delivery. Check a small set of plain elements and attributes, including the document and body. Allow one plain external script declaration on the starting page only. Reject extra elements, preloads, handlers, inline code and unsupported addresses. Repeat the ordinary checks for the actual rendered link and destination. This limited fixture grammar has no claim to cover arbitrary HTML.
3. Refuse that one request before host lookup or connection. Require a parser request in the same frame and loader, Playwright failure for the exact request object, Chromium failure for its request ID, a trusted error on the single connected script element and no script response. Neither Playwright nor Chromium exposes this whole chain in one event. Missing or conflicting reports stop at the existing confirmation point. No replacement bytes, extra wait, error suppression or retry.
4. Require a trusted click on the armed link address and a native anchor navigation in the same tab. Verify each document delivery by [native request ID](native-responses.md), actual address and identifying heading. Stop on a page mutation after parsing. Keep keyboard reachability and activation unmeasured in the handoff.
5. Bind a digest of the starting URL, script declaration and complete starting document to the approved artifact. The disposable runner uses the existing list of withheld request digests and allows no ordinary background fetches. The digest says nothing about the contents of the blocked file. Extract the reviewed ZIP in a new directory, install its pinned packages offline and require its own guest permission. Inspect the new guest’s network activity independently. The simulated transport supplies documents and records host traffic. It supplies no expected script address or success events.

## Findings

| Check | Observation |
| --- | --- |
| Unmodified guest | One request for the starting page. No external lookup, confirmed action or save. |
| Five experimental visits and five fresh ZIPs | All ten verified three document deliveries, one refusal with all three reports, two trusted clicks, two anchor navigations and both requested arrivals. Only the synthetic starting host was contacted. |
| 15 interrupted explorations | All stopped before the first navigation. No save was offered. Cases included duplicate and additional scripts, missing reports, protected paths, an independent exception and a link change on pointer down. |
| 14 changed or incomplete ZIP runs | All stopped. Eleven confirmed no steps, including changes to the declaration or document and a script added on arrival. Three confirmed only the first step when the next link changed, a second control matched, or the final heading changed. |

The five pairs comprise the first successful pair in the final suite and four additional runs in separate processes. Recorded guest time ranged from 452 to 632 ms for exploration and 295 to 347 ms for replay. These figures exclude author effort, ZIP extraction and package installation. The full comparison also used a separate approved control to test the 14 replay interruptions.

### What the missing code could change

Five separate controls used the ordinary guest on synthetic first-party pages. No control fetched the refused file or supplied code in its place.

- Without the dependency, clicking the link and pressing Enter both opened the original address.
- A first-party script changed the address behind the same named link. Clicking reached a different document with the same heading.
- A different script cancelled the trusted Enter key event. Tab still reached the link, and a separate pointer click still opened the expected document.

The controls demonstrate possible differences. They do not identify what the script on the author’s site did. The [keyboard comparison](guest-permissions.md#comparing-link-navigation-with-and-without-scripts) and [earlier error comparison](guest-permissions.md#recovery-with-a-script-withheld) also limit what we can infer from a successful click and a window error report.

### Earlier attempts

The unmodified guest stopped first. The first experimental exploration lost a parser field on the second document and failed before the second click. After that correction the first ZIP stopped during setup because the generator omitted the field on a different path. Both copies now use the same full-document inspection independently of stylesheet features. One early negative test expected a query parameter to fail during parsing. The address check refused it before delivery, so the test now checks that reason. These development attempts are outside the five measured pairs.

The [limited coverage follow-up](limited-coverage.md) replaces the experimental background digest list with a dedicated refusal record. The findings above describe the original comparison. The same tests now require the coverage warning as well.

## Reproduce

With the pinned packages cached, run from the repository root.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/withheld-links.test.mjs
for run in 1 2 3 4; do
  A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='one inert declaration' references/evaluation/withheld-links.test.mjs || exit 1
done
```

A passing negative check means the guest stopped at the expected boundary. Only test copies contain the experimental observer. No authoring permission, production runner or previously approved ZIP changed.
