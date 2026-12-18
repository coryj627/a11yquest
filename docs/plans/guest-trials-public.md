# Independent public journey trial

[Milestone 6](unfamiliar-site-authoring.md) · [Technical trial #55](https://github.com/coryj627/a11yquest/issues/55) · [Destination restrictions #78](https://github.com/coryj627/a11yquest/issues/78) · [Protocol](specs/guest-trials.md#separate-authoring-from-scoring)

## Result on 18 December 2026

**H1 stopped again at local review.** After [PR #85](https://github.com/coryj627/a11yquest/pull/85), the app retained the prohibition on further interaction but still could not turn the stopping instruction into a destination check. It never opened the site. Availability, the destination and browser behavior remain untested.

| Version | Authoring result | Validation and replays |
| --- | --- | --- |
| Original | One preview took 3 ms. The app flagged the stopping instruction on line 1. No action was confirmed or saved. | Ineligible |
| Edit | Authorized but required the saved original. No edit was attempted. | Ineligible |

### Verification

- The trial used [merged build `ea19453`](https://github.com/coryj627/a11yquest/tree/ea194531e298c6b3ee6a24a08807720d23e3e380) with a clean tracked tree, Node 24.19.0 and Playwright 1.66.0. The [reservation digest and frozen case tree](specs/guest-cases-v1.md#version-and-independent-site) matched.
- Fresh permission covered one guest exploration per version and four independent runs per verified version, including a clean ZIP replay. Only the index and one reserved same-origin link per version were in scope. Scripts, forms, accounts, further interaction and model access were excluded.
- The private session ID was new. The input, retained prohibition, stopping instruction and first reported problem matched the [17 December follow-up](#result-on-17-december-2026). The preview and stop records agreed on zero commands and zero browser time. The stop record showed zero requests and zero blocked requests. The workspace remained empty.
- There were no questions, corrections, retries, substitutions or AI calls. Active author time was unmeasured. The 51 local evaluator and simulated provider tests passed separately.

### Decision

Keep [#55](https://github.com/coryj627/a11yquest/issues/55) and Milestone 6 open. The three independent attempts remain separate. None reached the site. The seven local cases and prepared controls retain their previous results. This trial provides no evidence about AI-assisted interpretation. Keep the reservation out of development and obtain fresh authorization for any further trial.

## Result on 17 December 2026

**H1 stopped during local review, before a site request.** The app recognized the instruction to avoid further interaction. It also detected a stopping instruction, but could not determine what to verify after following the link. The public site's availability and behavior remain unknown.

| Version | Authoring result | Validation and replays |
| --- | --- | --- |
| Original | Review stopped after 3 ms. One requested link remained unconfirmed. No journey was saved. | Ineligible |
| Edit | Required the saved original. No edit was attempted. | Ineligible |

The [earlier attempt](guest-trials-sonnet.md#public-case-and-prepared-controls) reported a restriction it could not enforce. The two previews contain the same starting address, task, prohibition and stopping instruction. This time the first reported problem was the stopping point. Neither attempt reached the browser.

### Evidence and limits

- Used [build `168b189`](https://github.com/coryj627/a11yquest/tree/168b189b3480fa72dcc2007ce1fcb3677a985160) from [PR #83](https://github.com/coryj627/a11yquest/pull/83) with a clean tracked tree, Node 24.19.0 and Playwright 1.66.0. The [reservation digest and frozen case tree](specs/guest-cases-v1.md#version-and-independent-site) matched.
- Fresh permission covered one signed-out exploration per version and four independent runs per verified version, including the ZIP. Only the starting document and the chosen same-origin link were in scope. Scripts, forms, accounts, AI transfers and actions at the destination were excluded.
- The private preview and stop records agree on zero browser commands and zero browser time. The stop record shows zero requests and zero blocked requests. The workspace was empty. No clarification, intervention, retry, model call or substitute journey occurred. Active author time was unmeasured.

### Decision on 17 December

Keep #55 and Milestone 6 open. Neither version earned independent completion credit. The seven local cases and prepared controls retain their previous results. Track the unresolved stopping point in #78. Use unrelated examples for development and keep the reservation private. Any new trial needs fresh permission. If the case is used for tuning, reserve a different independent case first.
