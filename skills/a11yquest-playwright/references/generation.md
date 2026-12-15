# From observations to a test

Use Node.js 24.19 or later. Run the generator from the skill directory with its sibling interview skill installed. Work in private storage outside Git. Use filenames you control. Never interpolate author, page or model text into shell commands.

## Map the observations

Match the exact path and order printed by `node scripts/generate.mjs reviewed.json`. For each path supply one `control` with the exact observed `role` and accessible `name`. For a scoped control, include its named `within` container. Supply data only. Never add code, selectors, step values, shortcuts, regular expressions or positional indexes.

For example, opening the size dialog, changing the reviewed size and dismissing the same dialog might yield this steps array.

```json
[
  {"path":"open","control":{"role":"button","name":"Choose size"},"shows":{"role":"dialog","name":"Size"}},
  {"path":"choose","within":{"role":"dialog","name":"Size"},"control":{"role":"combobox","name":"Size"}},
  {"path":"close","within":{"role":"dialog","name":"Size"},"control":{"role":"button","name":"Done"},"hides":{"role":"dialog","name":"Size"}}
]
```

Wrap the array in an object with `steps` and `reviewKey` copied locally from the inspected record. Supply the key locally even when a model suggests the array. Treat a mismatch as a reason to recheck the exact revision.

- Use a named dialog, region, group, form, navigation or main scope. Check that each control name occurs in the intended target and uniquely identifies the right control in context. Do not substitute a close icon for Cancel.
- For an activation, require a previously absent `shows` result or a visible `hides` container matching the scope. The observed result must actually establish the requested outcome. For navigation add the absolute, same-origin `url` of the resulting page. A link always needs this field. The script must reach it via the specified interaction. Never add another navigation command.
- For value steps supply only the path, control and optional scope. The generator resolves the reviewed value, including nested sequence bindings. It uses a native single select for Change selection, Select or Choose. Enter fills a textbox or searchbox. Type sends sequential keys to an empty field. Literal non-sensitive values only.
- Activate and Click use the exact button or link. Only buttons with native type button are supported. Use Press Enter for the reviewed Enter interaction. A specified method must match the supported action. Never translate an unsupported method to a more convenient one. Pause for unsupported or conflicting requirements.

## Generate and validate

Run `node scripts/generate.mjs reviewed.json observations.json new-folder`. A new folder receives one standard Playwright Test file. Review the embedded plan and effects. Do not infer that a method, safety boundary or outcome is correct merely because the file compiled.

For a separately permitted run, work inside the new folder with the generated file. Use `npm install --prefix . --save-exact --ignore-scripts @playwright/test@1.66.0` and `npx playwright install --only-shell chromium`. Keep the explicit npm prefix so an ancestor's package stays untouched. No model, a11yQuest checkout or skill is needed for replay.

The generator prints the SHA-256 digest of the exact test. Only after confirming execution scope, set `A11YQUEST_RUN` to that digest for a **single** invocation of `npx playwright test journey.spec.mjs --workers=1 --retries=0`. Clear the variable immediately afterward. The digest detects script drift in a trusted workspace. It cannot authorize itself or make unknown site code safe. Keep all output private, including Playwright failures and files in `runs/`.

The guest runner blocks third-party requests, redirects, writes, service workers and WebSockets. A site that depends on those can behave differently. Report blocked request counts alongside results. Never loosen the policy to obtain a passing result.

Read the new result after each invocation. Confirm the expected script digest, review key and process exit. Report harness errors separately from observed progress. Report any missing recording as indeterminate. For a permitted repair of an interrupted run, add `--repair-of path-to-prior-result.json` to generation and choose a new directory. Recheck the reviewed intent, observed change and exact new script before seeking or using execution permission.
