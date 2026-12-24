# Script evidence before a response arrives

[Milestone 6 plan](../unfamiliar-site-authoring.md#delivery-order) · [Issue #255](https://github.com/coryj627/a11yquest/issues/255) · [Earlier header stop](header-evidence.md) · [Separate public visit](../unfamiliar-site-sessions.md#script-origin-check)

## Decision

**Use early evidence for diagnosis only.** In the isolated trials the guest could distinguish a literal import, a computed import and an inserted script when it could verify the caller. A missing report could mean the browser had yet to report an ordinary declaration. Even a matching declaration and parser report could describe a request used by two elements.

Keep the current stop on a pending script. Independently check the source, response, approved files, interaction and arrival. No new wait, request permission, script execution exception, public fallback or change to the generated runner follows.

## What the guest could tell

The [evaluation observer](../../../references/evaluation/pending-origin.mjs) keeps three questions separate.

1. Did the existing offline parse of the original document find this address? The inventory can be unavailable before the first response that requires it. A declaration, a preload, inactive markup, an ambiguous spelling and a completed search with no match have different meanings.
2. What initiated the request according to Chromium? The existing observer checks the same document, frame and loader. A parser report and a preload are distinct. A module hint without a verified call site does not establish a literal import.
3. For an undeclared address, can the guest verify a specific operation in the delivered parent? The comparison reuses the [direct import check](../../../skills/a11yquest-playwright/scripts/direct-import.mjs) on a separate record. It checks the parent bytes and browser position. Recognizing an insertion at a parameterized call site leaves the argument value and consuming element unproved.

Each sample uses the information available at that instant. It cannot start the document parser, consume an entry, supply a digest to the guest or revise an earlier unknown result. A sealed or replaced document, a conflicting delivery or an unavailable observer yields unknown. Samples stop once response reading begins. The tests cover late reports, missing caller evidence, address aliases and a declaration competing with a preload. Diagnosis itself costs work, so these counts describe the tested schedules and give no estimate of public network latency.

## Isolated results

In eight fresh processes the [controls](../../../references/evaluation/pending-origin.test.mjs) ran 15 visits each using synthetic DNS and HTTPS. Every visit used a new workspace and guest. Preview sent no request and the grant could be used only once. There were 120 visits and 128 observed child requests, including eight overlapping pairs. For each child, observations at interception and immediately before connection agreed in this series.

| Setup | Evidence before the response | Guest outcome per eight visits |
| --- | --- | --- |
| Ordinary script tag | The original declaration inventory was unparsed. Chromium reported the parser five times and gave no attribution three times. | All eight verified the header action and arrival after normal response checks. |
| Script preload and matching tag | Preload in all eight. The declaration inventory was still unparsed. | All eight completed after verification. |
| Inline insertion or document write | Both identified document code. Neither reading alone distinguished the two methods. | Each stopped at the source check in all eight visits. |
| Literal dynamic import | Verified call site and literal address in all eight. | All eight completed with one direct import. |
| Static module import | Module hint only in all eight. | All eight stopped at the source check. |
| Parameterized insertion, computed import, inactive template or two insertions | The first two operations were distinguishable. Inactive markup was ineligible. Two insertions produced one observed request. | Each stopped at the source check in all eight visits. |
| Handshake held after page load | The pending check distinguished the literal import, computed import and parameterized insertion in all 24 cases. A caller with an unverified source identity remained unknown in eight more. | All 32 stopped before sending the child request or clicking. |
| Two responses withheld after dispatch | Both requests kept their own evidence, one insertion and one literal import. | All eight stopped for overlap with zero confirmed actions. |

**First comparison.** The initial probe omitted the document bytes from its private copy. It reported an unknown operation for a literal import that the guest verified independently. Supplying the same document bytes corrected the probe. The eight series above were separate runs. No authorization or guest decision changed to obtain them.

## One request, two executions

The simulated host held the child response while a declared parent ran. The parent added a second script element at the narrow width only. A fixture signal scheduled the response and a separate counter scored executions. Neither supplied evidence to the guest. Both layouts used identical HTML, parent and child bytes.

In four fresh pairs, all eight observations just before release showed one eligible declaration and a parser-initiated request. At 1280 pixels the child ran once and the expected link and heading were verified. At 800 pixels the child ran twice. Its second execution changed the navigation. All four changed clicks stopped before the host read either destination. This extends the [earlier element comparison](guest-permissions.md#browser-evidence-before-script-delivery) to a request that began with a declared tag.

For each approved wide journey, four independent extractions verified the same archive digest and inventory. Each refused to start without a new grant. The generated code contained no trial hooks, fixture markers or child path. The simulated transport supplied responses without the exploration timing signal. A storage check removed the requested navigation if the guest carried earlier state.

- Four unchanged replays verified the requested click and arrival.
- Four narrow replays stopped at the navigation check with identical reviewed files.
- Four changed scripts stopped at response verification before the click.
- Four changed headings failed arrival verification. All twelve stopped replays confirmed zero actions.

The [existing independent ZIP controls](../../../web/script-media.test.mjs) also refused a caller switching from literal import to parameterized insertion with identical bytes, and stopped separately on a pending child. A successful click establishes no keyboard or screen reader result.

## Public limit

The [new visit](../unfamiliar-site-sessions.md#script-origin-check) sampled only at a pending stop to avoid running the extra source analysis during loading. It stopped instead at the normal response source check. The earlier connection remains unidentified. A useful next comparison would check whether structured import records in the original public document identify the requested dependency, including controls for unrelated text containing the same address. A matching string alone gives no permission.

## Reproduce offline

Use Node 24, installed Chromium and Playwright, and a populated offline npm cache. No public brief, address or model call is needed.

```sh
A11YQUEST_VERIFY_INSTALL=1 node --test references/evaluation/pending-origin.test.mjs
A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='a parameter dependency|direct import and blocked evaluation|script verification|script insertion in an independent ZIP|script initiator|a late direct import' web/script-media.test.mjs references/evaluation/script-insertion.test.mjs
for sample in 1 2 3 4 5 6 7 8; do
  A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='early readings|no script response' references/evaluation/pending-origin.test.mjs || exit 1
done
for sample in 1 2 3 4; do
  A11YQUEST_VERIFY_INSTALL=1 node --test --test-name-pattern='one declared request' references/evaluation/pending-origin.test.mjs || exit 1
done
```
