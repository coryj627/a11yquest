# a11yQuest project rules

These rules apply throughout this repository.

## Plans and specifications

- Write plans in Markdown under `/docs/plans/` and specifications in Markdown under `/docs/plans/specs/`. Both paths start at the repository root.
- Link each specification to its parent plan. Keep scope, decisions, acceptance criteria, and verification steps in the documents. Distinguish proposed work from completed work.

## GitHub tracking

- Track every planned deliverable in a [GitHub issue](https://github.com/coryj627/a11yquest/issues) and every planned milestone in [GitHub Milestones](https://github.com/coryj627/a11yquest/milestones). Assign each issue to its milestone. Link the plan and the corresponding GitHub records in both directions.
- Check for existing records before creating new ones. Reconcile plans, specifications, issues, and milestones when scope changes, as work progresses, and at each milestone review.
- Record blockers, decisions, and verification evidence in the relevant issue. Keep sensitive data and raw browser evidence out of public issues.
- Regularly prune the backlog. Close duplicates and obsolete work with a reason and a link to any replacement. Reassign outstanding work before closing a milestone. Preserve the decision history.

## Use existing capabilities

Check the platform, standard library, browser, Playwright, Guidepup, and existing project dependencies for a suitable native or built-in operation before writing code. Use it directly when it meets the requirement. Do not add a method or function that duplicates it. When custom logic is necessary, explain the missing capability and test that gap.

## Quality priorities

Apply all five priorities to design, implementation, review, and verification.

- **Correctness** — Preserve the agreed route, values, and stopping point. Make missing steps visible.
- **Reliability** — Verify repeatable behavior from known starting conditions. Retain the first attempt and record retries separately.
- **Ease of use** — Support independent keyboard and screen reader use. Let authors complete routine tasks without code or selectors.
- **Security** — Protect credentials and evidence. Enforce execution permissions during exploration, replay, and recovery.
- **Performance** — Measure relevant costs such as elapsed time, browser work, and model calls. Avoid redundant work while retaining the evidence needed to explain results.
