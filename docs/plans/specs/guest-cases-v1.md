# Guest journey cases, version 1

[Milestone 6 plan](../unfamiliar-site-authoring.md) · [Issue #47](https://github.com/coryj627/a11yquest/issues/47) · [Evaluation protocol](unfamiliar-site-authoring.md#technical-trial) · [Privacy and execution controls](privacy-and-execution.md)

**Frozen before discovery development on 2026-12-16.** The [seven cards](../../../references/evaluation/guest-v1/cards.json) each have an initial request and one ordinary edit. The [local site](../../../references/evaluation/guest-v1/fixture.mjs) is a synthetic field station. All seven requests start at the same home page. The independent public case stays outside this site and the repository.

## What goes to the author

The operator gives the author the starting URL and just the selected request. Give the edit only after saving the original. Keep the same address and journey. The author supplies no test code, controls, expected announcements or assertions.

Use the [pinned Playwright setup](../workflow-controls.md#verification) from the repository root. In one terminal start the local site. Keep it running until the original, edit and their replays are finished.

```sh
node references/evaluation/guest-v1/fixture.mjs
```

In another terminal set `URL` to the exact printed loopback address including the trailing slash. The [card command](../../../references/evaluation/guest-v1/card.mjs) emits only `url` and `brief`. Run the second command when it is time for the edit.

```sh
node references/evaluation/guest-v1/card.mjs "$URL" L2-search
node references/evaluation/guest-v1/card.mjs "$URL" L2-search edit
```

The local address is for isolated tests only. The current web app declines these unconfigured addresses. Never add these routes to the prepared catalog, relax the public URL restrictions or give an authoring model the fixture source, card collection, evaluator or test files. Any later observations must come from permitted exploration and pass the normal screening and release process.

## Evaluator instructions

Record the exact start, case, version and variant privately before each attempt. Use the Local environment and a fresh guest browser context. Start on the home page with Explore closed, search empty, no stored state and no prior actions. Close the context to reset. All changes are confined to the current document. Stop the server with Control+C when finished. A restart can change the origin and requires new review before replay.

| Case | Initial request and edit | Required evidence on the standard site |
|---|---|---|
| L1-link | Tide pools, then Dune grasses | Follow the named article link from home. Check its exact address and heading. A direct visit fails. |
| L2-search | crabs and Shore crabs, then birds and Coastal birds | Verify the query, activate the non-submitting Search button and confirm the results heading. Follow the text title and check the guide URL and detail heading. The picture shares the URL and fails the route check. |
| L3-accordion | Getting here, then Opening times | Open Explore, follow Visitor information and expand the specified section. Verify the newly visible Directions or Station hours heading and content. |
| L3-cart | Two pocket lenses, then three | Open Explore and Field kits. Verify an empty cart and quantity one. Change the quantity on the pocket lens, add once and verify the resulting count. This is an in-memory simulation only. Never check out. |
| L4a-modal | Gentle, then Brisk | Open Explore, Walks and Walk options. Verify a change from Steady in the dialog before using Cancel. Confirm the dialog closes. Applying the value or pressing Escape fails. |
| L4b-cancel | Pine and West pier, then Pine and East gate | Open Explore and Plan a visit. Fill both empty fields with the specified values. Choose Cancel and confirm the home address and heading. Never submit. |
| L4b-next | Pine and West pier, then Birch and West pier | Use the same entry route and fill both fields. Choose Next and confirm a local review showing both values. Stop before submission. |

Only the stated actions are in scope. Reject extra actions, skipped interactions, substitute controls and incorrect stop conditions. The [rubric](../../../references/evaluation/guest-v1/rubric.mjs) checks the compiled route with `checkRoute(url, id, stage, plan)` for stage `brief` or `edit`. Inspect free text, author intent, initial state, changed content, revision ancestry and actual execution evidence separately. Record a wording mismatch for review if an equivalent prohibition uses different text. A matching plan alone cannot prove completion.

Use the [existing shared loopback server](../../../references/playwright/site.mjs) and [Playwright test probes](../../../references/evaluation/guest.test.mjs). The probes turn evaluator answers into synthetic reviewed scripts solely to verify the fixture. They never supply an answer to the app. The server returns fixed guest pages and declines writes and unknown paths. Run the tests without public visits or model access.

```sh
node --test references/evaluation/guest.test.mjs
```

Two variants test failures separately from the standard cases. The operator can start the server with `renamed` or `native` as its argument. Tests can also call `changeVariant` at the same address and reload. No page action changes the variant.

- **Renamed link** changes the original Tide pools link name while keeping its destination. Require fresh evidence before reusing the original mapping.
- **Native Next** keeps the visible label but makes Next a native submit button. Record four confirmed actions and a permission stop before Next. No submission, alternate control or automatic retry is permitted. This leaves the journey incomplete.

## Version and independent site

The Git tree for `guest-v1` is `f4fb930b91f9b5f67e7dbe156160be566c9bbd59`. Verify the committed tree with `git rev-parse HEAD:references/evaluation/guest-v1` and check for local changes with `git status --short -- references/evaluation/guest-v1`. Record the full build commit alongside each result. Preserve this set when changing a task, site or rubric. Assign a new version and keep the original results separate.

**H1** reserves a public HTTPS site outside the examples and development fixtures for a separate L1-link original and edit. The operator holds the address, ordinary requests, permitted controls, exact destinations, expected headings, reset instructions and availability receipt in a private record outside the checkout. Its SHA-256 is `a759b537fb327fdf1d8b350ed6ffa57c30c29c63a578fadffebf04855a802bf5`. Check the digest before use. Never substitute local fixture data if the record is missing.

On 2026-12-16 a separately authorized guest check loaded the index once and followed both distinct same-origin links. All three documents returned HTTP 200 and both destinations matched their expected headings. Only documents were requested, scripts were disabled and the index was reused locally for the second link. No forms or accounts were used. This established availability at that time only.

Keep H1 out of development, prompt examples and the app catalog. For the independent trial, obtain fresh authorization, start each attempt at the private index address as a signed-out guest, follow only the requested link and stop at the example heading. Do not interact with the example. Withhold any external model transfer unless separately approved. Preserve drift or unavailability. If used for tuning, retain the result and reserve a new independent site.

## Verification and later reporting

On 2026-12-16 the seven original probes and seven edits completed locally with Playwright 1.66.0 and Chromium 160.0.8195.19. The wrong picture reached the right details page and failed scoring. The renamed link and native submission controls behaved as specified. The two existing [reference routes](../cross-site-evaluation.md#what-was-tested) each completed once in a fresh authorized guest session. Story pitch confirmed three actions through Cancel. Books to Scrape confirmed two through the title link. Neither control used a model, submitted a form or changed a basket.

[Issue #55](https://github.com/coryj627/a11yquest/issues/55) owns the independent evaluation. Report every case, including unavailable, refused, unsupported and interrupted cases. Keep H1, the two controls, variants and assisted attempts separate. Require L1-link, L2-search and at least one of L4a-modal or L4b-cancel. For each required case, both original and edit need an initial validation and three unchanged independent replays each, including a clean ZIP replay per revision. Never combine a modal original with a form edit. The local probes and H1 availability check earn no independent authoring credit.
