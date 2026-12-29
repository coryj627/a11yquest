# Exact addresses and file types for article assets

[Milestone 6 plan](../unfamiliar-site-authoring.md#two-independent-author-sessions) · [Issue #406](https://github.com/coryj627/a11yquest/issues/406) · [Observed declaration shapes](article-declaration-profile.md) · [Browser controls](../../../references/evaluation/multipage.trial.mjs)

## Decision

**An isolated broker can verify script and stylesheet responses even when the address has no file extension.** The operator provides an exact address and a type for each permitted query. Check the current document, the browser request and the actual response independently. Keep the original provider policy as the default for that comparison. Keep live permissions unchanged.

The catalog is an experiment with known synthetic public values. It requires someone to prepare the set of files. It does not solve discovery of changing, unknown or sensitive addresses on public sites. No author needs to enter query parameters. This test made no public visits or model calls and contributes no author sessions to [#56](https://github.com/coryj627/a11yquest/issues/56) or [#118](https://github.com/coryj627/a11yquest/issues/118).

## Setup

Match the distribution from the [document-only observation](article-declaration-profile.md#finding) without retaining the observed addresses or parameter names. The publication, two providers, query values and effects are synthetic. Keep the [earlier focus and color changes](article-third-party-delivery.md#comparison) active.

| Document | First-party scripts and styles | External scripts and styles |
| --- | --- | --- |
| Start | Two scripts and three stylesheets, all with plain paths | One asynchronous script and three stylesheets, all with queries |
| Listing and article | Same, with an edition on one stylesheet | Same four external files |

The two external stylesheets on one host use the same path with different queries. Another provider uses that path too. The listing changes the initial page's local stylesheet address. The old and new responses can contain identical bytes. Require separate identities and a new read for the changed address only when the listing requests it. Derive both destination addresses from the requested links and verify them again in a second disconnected browser before each activation.

## Limits

- The [catalog](../../../references/evaluation/multipage-assets.mjs) accepts up to five distinct typed entries, including up to three external stylesheets and one external script. A local entry must have a permitted stylesheet path. An external entry needs a canonical, distinct HTTPS origin, up to four short path components under the static policy and an explicit operator type. Retain the 200-character limit and protected-action checks.
- The synthetic parameters allow an edition such as `?edition=1.2` or a provider stylesheet theme followed by an integer edition such as `?theme=ink&edition=3`. These examples describe the tested grammar. Every complete address and type also has to match the operator's exact set. Do not strip parameters, sort keys, decode values or treat a pattern match as permission to read.
- The [host](../../../references/evaluation/multipage-host.mjs) checks each document's declarations against the catalog. The [runner](../../../references/evaluation/multipage-guest.mjs) reconstructs the typed identities too. Require the matching browser parser request before any selected file, including the versioned local stylesheet. Retain the [250 ms evidence limit, one-use grants and response checks](article-third-party-delivery.md#what-the-host-and-browser-check). Neither an HTML type hint nor the response's media type can override the operator.
- Keep origin, exact path, query and type bound to each identifier. Preserve the catalog and provider fingerprints through revisions and in the ZIP. Exclude literal selector values and ports from the journey record. Fresh replay independently matches every verified response and page group, observes the effects and repeats the requested input and arrival checks.

## Attempts and controls

Both typed input methods reached both articles and replayed successfully on the first attempt. The initial comparison with the previous delivery policy mistakenly omitted its provider bindings. That control stopped with zero reads. The corrected comparison supplied the original bindings. Both earlier policies stopped after the initial HTML document with no asset reads.

The [policy tests](../../../references/evaluation/article-dependencies.test.mjs) rejected protected paths, unknown and duplicated keys, credentials, disallowed types, encoding and malformed values. Browser controls stopped before any asset read when the first page changed a provider origin, path, theme, edition, field order or file type. A mismatched response type stopped on the first page. An unapproved local edition stopped on the listing before its assets. A revision could not drop that entry. Changing one byte of local or external content or substituting a declaration in transit stopped fresh replay.

## Measurements

The [controlled publication](../../../references/evaluation/article-edition.fixture.mjs) puts the asynchronous external script first. The [same diagnostic](../../../references/evaluation/article-profile.test.mjs) used for the public pass verified the original first rejection and all nine classification counts on the start, listing and both article pages. These measurements exclude development runs in which a stylesheet came first.

| Method | Original and revised explorations | Matching independent ZIPs | Ordinary Chromium comparisons | Tabs to header, then title |
| --- | ---: | ---: | ---: | --- |
| Keyboard | 6/6 | 6/6 | 6/6 | 2 then 5 for the original, 2 then 6 for the revision |
| Click | 6/6 | 6/6 | 6/6 | No Tab input |

All three series agreed on the addresses, heading color and Tab counts. The two positive tests together took 22.55, 22.68 and 22.03 seconds per series including installation, replay and comparison. Some tests ran concurrently. A separate repeat with stronger order assertions confirmed both local stylesheet reads between their respective document requests in 21.69 seconds. The table excludes that repeat.

Each three-page run used 14 distinct loopback GETs and 33 deliveries. Each page loaded six linked stylesheets and three script files. The inline block was part of the document. No grant or cache was shared across visits. The measured ZIPs independently obtained 168 responses including 48 from the two providers. This is a controlled comparison of selected effects and repeatability. The public site may use different paths, query semantics, additional requests or different code.

## Reproduce

Use the [browser, profile, installed book and offline dependencies](multipage-articles.md#reproduce). Run the following commands from the repository root in a shell supporting brace expansion.

```sh
export A11YQUEST_TEST_SECCOMP="$profile" A11YQUEST_BOOK_BUILD="$book"
node --test references/evaluation/{multipage,article-profile,article-dependencies}.test.mjs
node --test --test-name-pattern='typed article' references/evaluation/multipage.trial.mjs
for series in 1 2; do node --test --test-name-pattern='typed article preserves' references/evaluation/multipage.trial.mjs || exit 1; done
```

All 17 policy and profile tests and all 18 focused browser checks passed. A wider run split the multipage file into two groups with `--test-name-pattern='article benchmark|provider |typed article'` and its complementary `--test-skip-pattern`. Both groups passed 63 checks each. The wider run used the earlier fixture order for the typed cases. The focused group was rerun with the matching order above. There were no skipped checks in the selected groups. Counts overlap.

The [discovery follow-up](discover-article-files.md) replaces the per-file catalog with provider origins and file types in a separate isolated trial. It tests relocated files and the limits of first-visit evidence.
