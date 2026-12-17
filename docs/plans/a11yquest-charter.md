# a11yQuest product charter

Interview review draft · December 14, 2026 · Includes project rules

## What a person can do

A product manager, business analyst, designer, or accessibility specialist can describe a website task, review the route, and receive a reusable journey. The author needs no application source, selectors, programming knowledge, screen reader commands, or expected announcements. They can create, review, revise, and export the journey using a keyboard and screen reader.

A useful result answers three questions. What did the author ask for? What happened during each attempt? Which steps could the user complete independently?

[Privacy and execution controls](specs/privacy-and-execution.md) and the [first experiment](ilts-04-experiment.md) accompany this charter. These are requirements and proposed checks. No implementation or successful screen reader run is implied.

## AI and evidence

Use **Sonnet 5.5 at medium effort** for a11yQuest AI work. Give it the author's intent, the relevant evidence and the limits of the decision. It may help at any phase, including interpretation, discovery, author review, generation, validation, reader planning, diagnosis and maintenance. Judge its contribution by fidelity, the author's effort, reliability, privacy, time and cost. Counting calls alone cannot tell us whether an author succeeded.

Keep the approved journey authoritative. Distinguish what the author requested, what the host observed, what the model proposes and what is still unknown. The host enforces permissions and verifies effects. A model may help interpret a run or propose a change, while the exported journey remains independently runnable. Never give a model's guess the status of an observed action, announcement or result.

The [context and evaluation specification](specs/ai-context.md) defines what to supply at each decision. Use a smaller model only after task-specific evidence shows it is sufficient and the project records that exception. No exception is active.

## Authoring and review

The [interview plan](journey-interview.md) covers the first three steps and the boundary between authoring and execution.

1. Accept a URL and either a goal or numbered tasks. Honor explicit control choices, routes, values, and stopping points. Accept optional images with an equivalent text path. Never require a screenshot.
2. Explore the live site within the permitted environment and action boundaries. Ask only about material ambiguities or missing values. Offer guided, step-by-step collaboration.
3. Present the interpreted journey, starting conditions, data, assumptions, and stopping point in ordinary language. Require review by default before generating scripts. An optional mode requests review only for material assumptions. Permission to take a consequential action is always separate.
4. Produce and run a Playwright script. Verify the intended route and each meaningful outcome. Opening the destination directly cannot satisfy a required search or menu step.
5. Use the approved intent, Playwright script, and observed states to plan a realistic screen reader journey. Generate manual instructions and separate scripts for Guidepup Virtual Screen Reader, VoiceOver, and NVDA.
6. Run the virtual journey as the standard author experience. Offer native execution to teams with prepared environments. Report the status of each target independently. Include generated native scripts even when they have yet to run.
7. Let the author make a plain-language change, review a summary, and save a revision or a separate journey. Keep prior versions and their evidence available.

## What travels with a journey

Projects group websites, environments, shared test data, journeys, and execution history. A single journey can be exported separately.

The **[versioned, framework-independent journey definition](specs/journey-definition.md)** is authoritative for intent. It describes starting conditions, required steps, target identities, variable references, acceptable alternatives, observable outcomes, and stopping conditions. Store the source brief and clarifications alongside it. Generated code and recorded observations can change independently of the intent.

Authors can define reusable sequences. Each journey pins the exact revision of each sequence it uses. Updating a shared sequence leaves existing journeys intact until the author accepts an update. Automatic suggestions for reuse come later.

A portable export includes the definition, pinned dependencies and sequence versions, manual instructions, runnable Playwright and Guidepup scripts, configuration, setup and reset instructions, and a sanitized evidence summary. State which environments were exercised. A receiving team can use standard dependencies without installing a11yQuest, accessing an authoring session, or calling a model. The native targets still require their respective operating systems and screen readers.

## How screen reader navigation works

Plan for an intermediate user encountering an unfamiliar page. Offer a repertoire of strategies and let the planner choose among them. For example, explore the headings, recognize a relevant section, and then inspect controls in that section. Allow ordinary keyboard interaction where appropriate. Optional persona files come later.

The planner may inspect the rendered page. During unassisted execution, every navigation decision must be justifiable using information the reader could discover at that point. A known DOM position, invisible label, screenshot, or successful Playwright click alone cannot justify activating an unidentified control. Preserve the attempt before any assisted continuation.

Capture browser semantics, DOM focus, reader position, commands, and raw output independently where available. Observe dialog entry and exit, navigation boundaries, control states, updates, announcements, and reorientation. Mark unavailable observations explicitly. Keep exploratory checks that would change the requested route in separate runs.

## What the report means

Report progress and raw measurements, including command counts, retries, strategy changes, and assistance. Keep the first attempt and original transcript. A task outcome describes what happened on this run. Defect attribution, WCAG assessment, usability scoring, and judgments about expected speech belong to future work.

Use the [evidence model](specs/journey-evidence.md) to distinguish first attempts, assisted continuations, and retries. Refine these provisional outcomes through testing.

- **Completed.** The planned strategy reached the requested state.
- **Completed with alternative navigation.** Another discoverable strategy preserved all required steps and reached the requested state independently.
- **Partially blocked.** A required interaction or route could not be completed independently, but assistance or a different route allowed progress. Record what was bypassed.
- **Blocked.** The attempt stopped at a required step without a usable continuation.
- **Indeterminate.** A tooling, environment, or evidence problem prevented a reliable observation.

Record the original unassisted outcome separately from the continuation. A later success never replaces it. Distinguish an unexecuted script from an attempted run. A technical check can confirm that a script reached a state without judging whether the experience was accessible.

## Replay and maintenance

Exported replay is deterministic and model-free. Compare like-for-like states against a recorded baseline. Consider relevant headings, controls, relationships, focus, and route changes. Retain original evidence separately from normalized comparisons. Differences establish change between observations. Exact change time may be unknown.

Use bounded recovery with advanced settings for alternative strategies, command limits, timeouts, and loop detection. Save every attempt. Where useful, a separate AI investigation may propose a revision. Automatically version and revalidate only unambiguous repairs that preserve intent and authorization. Stop on unresolved ambiguity. Never overwrite the original, broaden permissions, or substitute a destination for a requested route.

## Project rules

Keep plans in Markdown in `/docs/plans/` and specifications in `/docs/plans/specs/`. Track every deliverable with a GitHub issue and every milestone with a GitHub milestone. Update both as work progresses and regularly close or consolidate obsolete entries. See the [delivery register](README.md) and [repository rules](../../AGENTS.md).

Use native and built-in capabilities directly wherever they meet the requirement. Avoid duplicate methods and functions. Evaluate each deliverable for correctness, reliability, ease of use, security, and performance.

## Delivery sequence

1. Confirm the charter, privacy controls, and first experiment.
2. Define the journey representation and evidence model.
3. Establish manually authored reference journeys.
4. Demonstrate deterministic browser evidence collection.
5. Develop the screen reader navigation planning skill.
6. Generate and execute Guidepup Virtual Screen Reader scripts.
7. Generate and validate VoiceOver and NVDA scripts in prepared environments.
8. Develop the interview and Playwright generation capabilities.
9. Integrate and measure the full workflow.
10. Deliver an accessible web interface.

Keep provider and execution interfaces replaceable. Use the operator-configured provider for the local app. Record the actual model, effort, context, cost and outcomes in trials.

The first usable release should support designated test accounts. Allow for remote and organization-managed execution, private applications, and more complex authentication later. Aim for enterprise self-hosting with an optional hosted service in the future.

## Evaluation

Use ILoveThunderStorms as a permanent external reference application, then test an unfamiliar site. Keep the seven cases of the existing complexity benchmark available for the broader comparison. The original pilot shortlist remains a proposal without measured winners.

Track setup, author time, waiting, clarification, technical intervention, cost, fidelity, separate replay outcomes, and one ordinary edit. Check export in a clean workspace. Observe an intended author using the workflow independently with a keyboard and screen reader. A developer demonstration alone cannot establish author usability.
