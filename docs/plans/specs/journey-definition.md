# Versioned journeys and reusable sequences

[Product charter](../a11yquest-charter.md) · [Delivery register](../README.md) · [Issue #2](https://github.com/coryj627/a11yquest/issues/2) · [Project foundations](https://github.com/coryj627/a11yquest/milestone/1)

## What an author reviews

A journey records the task the author wants to repeat. For [ILTS-04](../ilts-04-experiment.md), the review reads as follows.

> Start on the ILoveThunderStorms homepage as a guest in a fresh session. Open the story pitch form. Change Topic to **Media request**. Choose **Cancel** and stop when the dialog closes. Never submit a pitch.

An author can change the topic in plain language, keep the old version, or make an independent copy. Show the full route, including shared steps, and summarize changes before acceptance. The author never needs to edit the representation below.

## What a revision means

A journey or shared sequence has a stable identity within its project. The combination of kind, ID, and positive integer revision identifies one immutable definition. In this document, `pitch@1` means journey `pitch`, revision 1. The top-level `format` identifies the data layout. A content revision does not change the format version.

- **Revise** keeps the ID, allocates the next unused revision, and records the exact prior revision in `parent`. Saving an edit leaves the old definition, its approvals, and its runs intact.
- **Copy** allocates a new ID at revision 1. Record the source in `copiedFrom` for attribution. The copy has its own values and history. It keeps the exact shared sequence pins. Changes to the source never flow into the copy.
- **Restore** saves the chosen historical content as a new revision. Review the difference from the current version. Never reuse an existing revision number.
- **Regenerate** may change a script or navigation strategy without changing the journey. Any change to intent, including a different permitted route or sequence pin, requires a new definition revision.

Keep editable drafts separate from saved revisions. Bind review decisions to the exact saved definition. If two edits race, preserve both drafts and show the intervening changes before accepting another edit. A copy or revision inherits no execution permissions. Follow the [privacy and execution controls](privacy-and-execution.md) on every run.

## Example of a portable definition

This JSON example contains one journey and its required sequence. It illustrates the format within the Markdown specification. It contains no browser selectors, screen reader keystrokes, expected speech, or execution history.

```json
{
  "format": 1,
  "journey": {
    "id": "pitch",
    "revision": 1,
    "start": {
      "url": "https://ilovethunderstorms.com/",
      "conditions": ["Fresh browser session", "Guest, signed out"]
    },
    "variables": {
      "topic": { "value": "Media request" }
    },
    "steps": [
      {
        "id": "prepare",
        "use": { "id": "prepare-pitch", "revision": 1 },
        "with": { "choice": { "ref": "topic" } }
      },
      {
        "id": "cancel",
        "action": "Activate",
        "target": "Cancel in the story pitch dialog",
        "outcome": "The story pitch dialog is closed"
      }
    ],
    "stop": {
      "after": "cancel",
      "forbid": ["Submit a pitch"]
    }
  },
  "sequences": [
    {
      "id": "prepare-pitch",
      "revision": 1,
      "inputs": ["choice"],
      "steps": [
        {
          "id": "open",
          "action": "Activate",
          "target": "Pitch a storm story on the homepage",
          "outcome": "The story pitch dialog is open"
        },
        {
          "id": "choose",
          "action": "Change selection",
          "target": "Topic in the story pitch dialog",
          "value": { "ref": "choice" },
          "outcome": "The selected topic has changed to the supplied value"
        }
      ]
    }
  ]
}
```

## Reading the definition

In format 1, a package contains one `journey` and a `sequences` array, empty when there are no calls. Each definition requires an ID, revision, and ordered steps. A journey also requires `start`, `variables`, and `stop`. A sequence requires `inputs`. Use empty collections when no variables, inputs, arguments, or prohibitions apply. Names are case-sensitive. Keep the original brief and clarifications alongside the saved journey under the same privacy controls.

1. **Start.** Require a starting URL and explicit conditions. Establish them before the first step. If the required state cannot be established, stop and explain the unmet condition. Never silently replace the starting URL with a later destination.
2. **Values.** A named journey variable contains either a non-sensitive literal `value` or an `external` name, such as `{"external":"TEST_EMAIL"}`. Resolve external names privately in the selected environment. Preserve references in definitions and exports. Missing bindings stop preparation before any browser action. Editing a literal or binding name creates a revision.
3. **Route.** Read each nonempty `steps` array in order. Each entry has a locally unique, stable ID and is either an action or a sequence call. Keep IDs for the same logical steps across edits. Give a replacement step a fresh ID. A required search, menu, or dialog interaction must appear in the route even when a shortcut reaches the same page.
4. **Actions.** `action` and `target` describe the required interaction and its identity in ordinary language. An optional `value` references a variable in scope. `outcome` states the observable result needed to advance. An optional `methods` list restricts how to perform the same interaction, for example `["Press Enter", "Activate Search"]`. When omitted, any discoverable method preserving the action and target is allowed. An ambiguous target needs clarification. Never guess from its position.
5. **Sequences.** A call supplies `use` with an exact ID and revision and `with` mapping every declared input to a reference in the caller's scope. No extra arguments or implicit globals. Inside a sequence, only its named inputs are in scope. Expand calls in place, including nested calls, returning to the caller after the final outcome. The journey owns the start and stop boundaries.
6. **Stop.** `stop.after` must identify the last top-level step. The endpoint is its outcome, or the final expanded outcome if it calls a sequence. Stop after observing that outcome. Enforce `stop.forbid` throughout, including retries and assisted continuation. If the target action or endpoint cannot be confirmed, record the interruption. Never take an additional action just to obtain confirmation.

For ILTS-04 the required path is `prepare/open`, `prepare/choose`, then `cancel`. The selected topic must be observed **before** Cancel. Escape and Close cannot substitute for activating Cancel. A closed dialog alone cannot establish that the author’s requested journey occurred.

Use the full path of call IDs followed by the action ID to distinguish repeated uses of the same sequence. Reserve `/` as the separator in step paths. A run can refer to the exact journey revision and expanded path. [Issue #3](https://github.com/coryj627/a11yquest/issues/3) defines the separate evidence model.

## What changes when a sequence is updated

Suppose the shared sequence author publishes `prepare-pitch@2`. This hypothetical revision adds a required step before `open` to locate the **From the Storm Journal** section. Its outcome is that the section has been located. All earlier steps and inputs remain available.

| Author action | Saved journey | Topic | Required sequence | First step |
|---|---|---|---|---|
| Save the original | pitch@1 | Media request | prepare-pitch@1 | Open the dialog |
| Revise the topic | pitch@2 | Product question | prepare-pitch@1 | Open the dialog |
| Copy pitch@2 | inquiry@1 | Product question | prepare-pitch@1 | Open the dialog |
| Publish the new sequence | pitch@2 and inquiry@1 remain unchanged | Product question | prepare-pitch@1 | Open the dialog |
| Accept the update for pitch@2 | pitch@3 | Product question | prepare-pitch@2 | Locate the section |

Here `pitch@2` has `"parent":{"id":"pitch","revision":1}`. The copy has `"copiedFrom":{"id":"pitch","revision":2}` and no parent. Only `pitch@3` changes the pin. Replaying `pitch@1` still selects Media request. Editing the copy never changes any revision of `pitch`.

Show the change in ordinary language before accepting a sequence update. For example, “This update adds a step to locate From the Storm Journal before opening the form. Your topic and Cancel action stay the same.” Declining leaves all pins intact. A nested update requires new revisions along the affected chain of callers. Never resolve a missing pin by choosing the newest available version.

## Verification before generation or replay

Resolve the entire route before opening a browser. Reject unsupported formats, conflicting definitions for the same identity, malformed steps, missing or floating pins, recursive calls, invalid bindings, and impossible stop boundaries. Report the affected step and a plain-language correction. For example, “The saved preparation steps require revision 1. Restore that revision or review a proposed replacement.”

Export the journey and every directly or indirectly referenced sequence revision exactly once. Resolve from the export alone. History links such as `parent` and `copiedFrom` need no lookup for replay. Reusing a sequence at different call sites is valid. A cycle on the active call path is invalid.

### Review checks

- Expand the JSON example. Confirm the three paths above, Media request, Cancel, and the prohibition on submission.
- Apply the table in order. Compare each previously saved definition and expanded route before and after publication and acceptance. Confirm that the copy can change independently.
- Remove revision 1 while retaining revision 2. Preparation of the original must stop before interaction. Repeat with a missing topic, a recursive call, or a step after Cancel.
- Export the copy, remove access to the project library, and expand again. Its route and values must be identical. No model or browser is needed to check these examples.

These checks verify the definition. Actual browser and screen reader execution belongs to the [ILTS-04 experiment](../ilts-04-experiment.md).
