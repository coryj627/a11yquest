# Structured dependency records in the original HTML

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #257](https://github.com/coryj627/a11yquest/issues/257) · [Public visit](../unfamiliar-site-sessions.md#structured-dependency-check) · [Earlier script evidence](pending-origin.md)

## Decision

**The records could corroborate a file association in two frozen menu layouts, but could not verify the withheld dependency on the public page.** Keep the existing stop. A page can name an exact script path and module even when the file changes, a different caller requests it, or the page never uses the import. Such a match grants no permission to read or execute code.

No production authoring, guest, approval or exported runner changed. The comparison adds no fallback, waiting period, model call, public discovery request or question for the author.

## One fresh visit

The [guest](../unfamiliar-site-sessions.md#structured-dependency-check) stopped at the source check before the first click. The host had received the file. Chromium never received it. Only the starting document and this already withheld response were needed for the offline comparison.

| Question | Observed result |
| --- | --- |
| What did the original page list? | Seven text pushes contained 55 import records with 32 distinct module identifiers. Their 1,326 file references resolved to 30 unique paths. |
| Did these records identify a new script? | All 30 paths already occurred in script tags. The withheld file had the same directory, but no import referred to its exact address. Its path was also absent as literal text. |
| Could its contents establish another link? | The response contained one literal module registration. Its identifier was absent from the 32 imported identifiers. |
| What remains unknown? | A file missing from this list could still be loaded indirectly. We cannot conclude it is foreign, unused or safe to skip. The earlier pending connection remains unidentified. |

The first offline browser comparison took 68 ms. After tightening numeric identifier checks, the same sample gave the same counts in 80 ms. These times include parsing and comparison after launching the offline browser. Neither ran on the guest's loading path. The public visit took 884 ms of browser work. There was no public replay or new human trial.

## What the comparison accepts

The [reader](../../../references/evaluation/dependency-records.mjs) handles the bounded forms observed here. It does not implement a general component protocol. The existing [small menu comparison](public-navigation.md) requires a specific navigation tree. It also splits at newlines, which can occur inside an opaque text record on a larger page.

1. Use the original response in an inert template in a separate offline, script-disabled Chromium page. Ignore inactive templates. Reject a base override. Read literal data pushes in document order, without executing the inline code. Use at most 2 MiB of HTML, 64 text pushes after the initializer and 1 MiB of decoded payload.
2. Join split pushes, respect UTF-8 byte counts in framed text and keep resource hints out of the import table. Require an object root and bounded, nonconflicting record identifiers. Parse at most 4,096 rows and 8,192 file references. Broken framing, unresolved references, conflicting file lists for one module and unsupported forms return unknown.
3. Resolve a literal path or one string reference from each supported import. Compare the entire same-origin request with a simple public chunk path. Keep the optional deployment directory. Filename suffixes, unrelated text, queries, aliases and foreign addresses cannot establish a match.
4. Separately reuse the [registration parser](../../../references/evaluation/public-navigation.mjs) on up to 64 KiB of returned script. Read only numeric identifiers paired with literal factories. The offline check also recognizes a direct registration without a wrapper. Require the path and identifier in the **same import** for a joint match. Unavailable or unsupported response evidence stays unknown even if the path matched.

A listed import is a statement made in the document. The reader does not prove reachability from the requested control, establish a trusted deployment, bind a caller to an element, or verify the contents of a module. No raw addresses, code, page text, identifiers or user instructions appear in the report.

## Controls and independent replay

The [tests](../../../references/evaluation/dependency-records.test.mjs) distinguish an unlisted file from an unreadable record stream. They cover forward references, an unrelated label, a fabricated import inside a multiline text field, incomplete records, copied imports and mismatched module identifiers.

Both frozen [public response sets](public-navigation.md#reproduce) yielded seven import records, five distinct module identifiers and one listed file each. The file also had an ordinary script tag. Three of those five identifiers appeared in the file's registration. No private build artifacts supplied the match. A synthetic page separately exercised a listed file without a script tag.

The first synthetic ZIP series passed. Four further series with both frozen response sets each took 13.9 to 15.4 seconds, including independent offline installation. Each series used an ordinary guest to approve a literal import. A separate exploration using parameterized insertion refused the same file despite matching records. Preview made no request and the grant could not be reused.

Each approved synthetic journey produced five separate extractions of the same ZIP. Each checked its inventory and digest, refused to run without fresh permission and used a fresh browser. Inherited storage or cookies would remove the requested navigation. The simulated host recorded the document, child request and corresponding response bytes in each disposable workspace. The offline comparison ran after each replay, with no input to the runner.

| Replay variation | Record comparison | Outcome across four series |
| --- | --- | --- |
| Unchanged | Same path and module | Four verified clicks and arrivals |
| Same bytes, viewport selects insertion instead of import | Same path and module | Four source refusals before the click |
| Changed module body, same registration | Same path and module | Four response mismatches before the click |
| Changed module identifier in the original HTML only | Same path, different module | Four response mismatches before the click |
| Wrong destination heading | Same path and module | Four arrival failures |

All 16 interrupted replays confirmed zero actions. The ZIP still relies on the existing source, file, interaction and destination checks. These results say nothing about keyboard or screen reader usability on the public site.

## Reproduce offline

Use Node 24, installed Playwright and Chromium dependencies and a populated offline npm cache. The first command runs synthetic controls alone. The optional frozen comparison needs only the [two public response directories](public-navigation.md#reproduce) under the absolute path in `pages`.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/dependency-records.test.mjs
export A11YQUEST_PUBLIC_PAGES="$pages" A11YQUEST_VERIFY_INSTALL=1
for sample in 1 2 3 4; do
  node --test references/evaluation/dependency-records.test.mjs || exit 1
done
node --test references/evaluation/blocked-external.trial.mjs
```

The last command exercises the earlier embedded registration reader. It skips the two unrelated application cases in this mode.
