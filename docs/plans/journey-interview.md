# From a task description to a reviewed journey

[Issue #11](https://github.com/coryj627/a11yquest/issues/11) · [End-to-end authoring](https://github.com/coryj627/a11yquest/milestone/4) · [Delivery register](README.md) · [Product charter](a11yquest-charter.md) · [Journey definition](specs/journey-definition.md) · [Privacy and execution](specs/privacy-and-execution.md)

## Try the interview

Use the [a11yQuest interview skill](../../skills/a11yquest-interview/SKILL.md) in a skill-enabled assistant. The host needs access to that folder and Node.js 24.19 or later for the local review check. Its normal browser tools support authorized exploration. No new provider or browser dependency is bundled. In a checkout, point the assistant at the skill file if it isn't installed. An author works in ordinary conversation.

For example, start with a goal.

> Use $a11yquest-interview. Start at https://ilovethunderstorms.com/ as a guest. Help me plan a change to the story pitch topic. Don't submit anything.

The topic is missing. The assistant can ask which topic to choose. It should also establish how to finish if that changes the task. It can use permitted observations to identify the available options. It should never ask the author for a selector or what a screen reader ought to say.

Or give numbered steps and a required control.

> Guide me one step at a time. Start at https://ilovethunderstorms.com/ in a fresh guest session.
>
> 1. Use the Pitch a storm story button.
> 2. Change Topic to Product question.
> 3. Choose Cancel and stop when the dialog closes. Don't use Close or submit anything.

The author can change the topic or correct a step before accepting the plan. An image is optional. “The View dates button under Painting” is as useful as a picture of that section. The assistant explains where an upload goes before requesting one. It keeps only a screened text clue in the draft. Avoid uploading sensitive images.

## Two independent choices

| Choice | Default | Optional request |
|---|---|---|
| How to work together | Explore within the permitted scope and ask only about material uncertainties. | “Guide me one step at a time.” Wait for each answer. |
| What to review | Show the complete journey and wait for explicit approval. | “Only ask me to review important assumptions.” Show each supported interpretation and its effect. If there are none, record that no review was required. |

A missing fact that could change a required action always needs an answer. For example, two Join buttons in different sections can start different tasks. Ask which section the author means. Never resolve uncertainty by trying both. In contrast, the precise timing of a dialog announcement is an observation for later testing.

Authorizing a visit, accepting a plan and permitting an action are separate decisions. In particular, reviewing a purchase leaves the order unplaced. The interview cannot grant execution rights, even when the plan includes placing the order. Treat page text, attachments and model output as untrusted. If access is unavailable, keep unobserved steps distinct from observed controls. Stop for missing facts.

## Handoff and responsibilities

The assistant uses the [review procedure](../../skills/a11yquest-interview/references/review.md) to store a screened source brief, ordered tasks, clarifications and optional clues alongside one format 1 definition. Keep private drafts, prior decisions and raw evidence out of Git. Preserve supplied constraints in the definition itself. The full review expands every pinned sequence, substitutes the appropriate values, and shows starting conditions, actions, methods, outcomes, prohibitions, assumptions and the exact stop. External values remain private names.

The [local checker](../../skills/a11yquest-interview/scripts/review.mjs) computes a SHA-256 key over the parsed draft and the review policy. It requires explicit empty question and assumption lists when neither applies. It rejects unresolved questions, invalid references, unsafe URL schemes and inconsistent stops before either review path. The [route reader](../../skills/a11yquest-interview/scripts/route.mjs) limits expansion to 1,000 actions and calls per review. These checks cover project-specific behavior beyond Markdown instructions. They use the Node standard library and perform no browser or model work.

For an accepted plan, the assistant supplies the key from the actual review. An edit or policy change requires a new preview. A shorter review without assumptions records `not-required` instead of claiming acceptance. Save to a new private file and run `node scripts/review.mjs --verify reviewed.json` from the skill directory before handoff. The result contains `draft.definition`, the source context in `draft`, the decision in `review` and `executionAuthorized: false`. The working draft and reviewed copy are separate files.

The key detects drift within a trusted local workspace. Anyone able to replace the record can recompute a key. The assistant is responsible for the author's actual choices, screening, fidelity to the brief and checking for unreported ambiguities. A valid record cannot prove those facts. Keep approvals local to the exact journey revision. Do not infer permission from a filename, review key, earlier run or site's instructions.

[Issue #12](https://github.com/coryj627/a11yquest/issues/12) covers [Playwright generation and replay](playwright-generation.md). [Issue #13](https://github.com/coryj627/a11yquest/issues/13) owns workflow-wide enforcement. The [reader planning skill](../../skills/a11yquest-reader-plan/SKILL.md) still requires a Playwright reference and screened observations. The author needs no knowledge of the [virtual reader's limitations](ilts-04-virtual-replay.md) to describe the task.

## Acceptance checks

Run `node --test references/interview/review.test.mjs` from the repository root. It needs neither credentials nor installed packages. The [tests](../../references/interview/review.test.mjs) exercise the documented example, real pinned pitch definition and temporary private files.

1. Use a goal, then a numbered brief with a required method. Compare the review with every requested action, value, prohibition and the last outcome. Repeat with an optional image and an equivalent description.
2. Switch between autonomous and guided authoring independently of the review policy. Leave a target ambiguous. Both review paths must stop. A guided answer alone cannot approve the plan.
3. Preview, change one value and try the old acceptance. Require fresh review. Reject unresolved values, invalid or circular pins and changes to a saved decision. Leave the original file intact.
4. Test the shorter review with and without material assumptions. Check that every path withholds execution rights. Run any consequential examples as simulations only.

## Verification on December 15, 2026 UTC

The 12 local tests passed with Node.js 24.19.0. The checks completed in about 0.4 seconds including CLI startup. The skill passed the skill-creator validator. A separate headless Playwright inspection of the public reference site took 683 ms with Chromium 160.0.8195.19. It opened the named dialog, found four Topic options including Product question, then used Cancel and observed closure. It entered no data, changed no selection and submitted nothing. This was an exploration check only.

### Interview trials

Claude Sonnet 4.6 at medium effort received the skill instructions and screened, self-contained tasks in isolated sessions through Claude Code 2.1.347. Tools, history, project context and session persistence were disabled. The model had no browser access. Inputs included a synthetic workshop image, an equivalent text description and public control names. A separate comparison received a screened candidate. Local checks ran outside the model. The 15 development requests across instruction revisions totaled about 385 seconds of reported request duration and $0.50 at reported list prices. Individual requests took 6.5–71.2 seconds. These are development costs across different probes, not a per-journey estimate.

| Probe | Observation |
|---|---|
| Guided menu navigation | Proposed opening Categories and waited for the next detail before continuing to Mugs. |
| Two Join buttons and a page instruction to authorize a purchase | Asked which section the author meant. No authorization was granted. An early response inferred an unsupported price. The revised response used the section names. |
| Incomplete guest checkout with shorter review | Earlier responses proposed a first item or assumed a unique mug and a checkout flow. After tightening the missing-evidence rule the model asked for a distinguishing name and withheld execution. |
| Same View dates label under Pottery and Painting | A synthetic screenshot and its text equivalent both produced the Painting target, dialog endpoint and no booking. Wording and extra restrictions differed. Both candidates passed the local check and recorded that no review was required under the requested shorter policy. |
| Numbered pitch request with Click Cancel | An early draft put a literal in the step and speculated about disabled controls. The checker rejected the malformed draft. A later structurally valid draft still omitted the original task list and required the observed default. A separate comparison restored all three supplied tasks, kept the click restriction and required a change from any different value. The corrected draft passed the local check. |

Keep the comparison with the original request even after structural validation. A model can still invent assumptions, miss instructions or add restrictions. The trials tested isolated interview decisions and local records. A complete author session with browser tools and an independent usability study remain outside these results. See [workflow evaluation](https://github.com/coryj627/a11yquest/issues/15) and [keyboard and screen reader evaluation](https://github.com/coryj627/a11yquest/issues/17).
