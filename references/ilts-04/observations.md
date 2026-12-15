# ILTS-04 screened browser observations

Journey `pitch@1` · Chromium 160.0.8195.19 · Playwright 1.66.0 · en-US · 1280 × 720

The first attempt and three fresh guest replays on 2026-12-15 UTC used the same [reference](story-pitch.spec.js) (SHA-256 `8c5ccab5f3cb2856c3c0ff86437ed2a76991e9931ca5817f20b5d74416b4fefa`). All four passed the browser checks. These extracts summarize the Playwright ARIA snapshots and Chromium accessibility tree. Unrelated text, links and controls are omitted.

- **homepage** — The URL is https://ilovethunderstorms.com/ and the title is ILoveThunderStorms. The main landmark includes a Storm stories heading under Why weather nerds keep coming back. Farther on are Storm Gallery and From the Storm Journal, both level two headings.
- **entry** — The From the Storm Journal region begins with its heading, followed by the Pitch a storm story button. No dialog is present.
- **dialog** — A Pitch a storm story dialog contains a heading of that name, a Close button, First name and Email text fields, a Topic combo box, a Message text field, a Submit pitch button and a Cancel button, in that order. Topic lists Story submission (selected), Media request, Sponsorship and Product question.
- **selection** — In the same dialog, Topic now has Media request selected. Story submission is deselected.
- **cancellation** — After the Cancel click the dialog is absent. The Pitch a storm story button is present.
- **final** — The dialog remains absent. The homepage URL, title and pitch button are unchanged.

The browser sampled DOM focus on the page body at homepage and entry, the pitch button at dialog, First name at selection and the pitch button at cancellation and final. The observations are separate samples. No screen reader position or speech was recorded.
