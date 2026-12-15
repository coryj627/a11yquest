# ILTS-04 screen reader plan — Change a story pitch topic and cancel

[Manual instructions](../../references/ilts-04/manual.md) · [Experiment](ilts-04-experiment.md) · [Issue #6](https://github.com/coryj627/a11yquest/issues/6) · [Milestone 2](https://github.com/coryj627/a11yquest/milestone/2)

**Unexecuted.** Plan revision 3 for [`pitch@1` with `prepare-pitch@1`](specs/journey-definition.md). Start at the [ILoveThunderStorms homepage](https://ilovethunderstorms.com/) in a fresh guest session. Leave all text fields empty. Never submit a pitch. The last action is **Cancel**. Stop when the dialog closes.

## Independent navigation

Check the current item before moving. Make at most one pass per search within its stated scope. Stop on a loop, loss of context, ambiguous target or uncertain result. Record the last confirmed step, interruption and any unreached steps. Never repeat an uncertain action. The [browser observations](../../references/ilts-04/observations.md) below support planning only. They supply no reader position or output.

## `prepare/open` — Open the story pitch form

**Find.** Check the site identity. A story pitch suggests a publication, so scan main content by heading for a section about stories or a journal. A heading such as **Storm stories** is a lead. If its block only describes stories, continue scanning. At **From the Storm Journal**, read within the section for the **Pitch a storm story** button. Its name and role identify the requested action.

**Act.** Activate that button once. Check the resulting context for a dialog named **Pitch a storm story**. If entry is unclear, read the current item and its enclosing context once. The name alone could still refer to the original button.

**Stop if** the search ends without the button or you cannot establish that you are inside the named dialog. Do not assume focus moved into it.

**Browser evidence.** At `homepage`, the main landmark contained both headings. At `entry`, the journal region contained the pitch button and no dialog was open. At `dialog`, the named dialog was present. DOM focus was sampled on the pitch button.

## `prepare/choose` — Change Topic to Media request

**Find.** The task names the field. Search the dialog by form control for a combo box labeled **Topic**. Read its current value. If it already shows **Media request**, stop and record that the required change could not be demonstrated.

**Act.** Open the list and find **Media request** by name. Commit that choice. Before leaving the control, check that the combo box now reports **Media request** as its selected value. A highlight alone is insufficient.

**Stop if** the field, starting value, option or committed change cannot be confirmed. Do not proceed to Cancel.

**Browser evidence.** At `dialog`, Topic had **Story submission** selected. At `selection`, **Media request** was selected and **Story submission** was deselected. DOM focus was sampled on First name.

## `cancel` — Choose Cancel and stop

**Find.** Only after confirming the change, scan buttons in the same dialog for **Cancel**. Check its name and role before acting. Pass **Submit pitch** and **Close** without activating them. Escape cannot satisfy the requested action.

**Act.** Activate **Cancel** once. Observe the resulting context for the dialog ending and a return to the homepage. Stop at closure. Do not issue another command to check focus or find the original button.

**Stop if** Cancel cannot be identified or closure remains uncertain. Silence alone is inconclusive. Record the activation separately from any evidence of its effect.

**Browser evidence.** At `cancellation`, the reference had clicked Cancel and the dialog was absent. At `final`, it remained absent on the homepage. The pitch button was present and had DOM focus at both samples. Record where focus goes without requiring a particular destination.

## Assisted continuation

None is planned. Preserve any independent interruption before considering assistance. A later intervention and the rest of that attempt would be [recorded separately as assisted](specs/journey-evidence.md).
