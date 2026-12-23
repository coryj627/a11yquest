# From observations to a test

Use Node.js 24.19 or later. Run the generator from the skill directory with its sibling interview skill installed. Work in private storage outside Git. Use filenames you control. Never interpolate author, page or model text into shell commands.

For project-scoped journeys, including any designated test account, follow [the project procedure](projects.md) for inspection, version naming, setup and permissions. The standalone guest instructions below still apply to journeys without a project.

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

If you generated a prepared script before the [browser shutdown fix](../../../docs/plans/specs/privacy-and-execution.md#prepared-browser-shutdown), review a new revision, generate a replacement and verify its new digest before authorizing a run. Keep the old plan and results. Replace earlier copies, including any ZIPs used by teammates. Public guest scripts are unchanged by this fix.

## Unfamiliar public sites

Use `node scripts/generate.mjs reviewed.json observations.json new-folder --public-guest` for a reviewed, unconfigured public route. Require the Public environment, fresh guest conditions and exact same-origin HTTPS document links with observable transitions. Only plain page addresses on DNS hosts are supported. No query, private data, account, form, script, redirect or repair is available in this mode. Never drop the flag to work around a stop.

The standalone test includes the document policy. The host checks public addresses at resolution and connection, authenticates the original hostname and delivers bounded HTML to an offline browser. Only the starting document and independently authorized link prefix can be requested. A site can still record a request or act on a GET. Verify the effect before giving permission.

Use the five-field grant below. Create the private file at the time of approval, readable only by the operator. Public guest replay refuses files at least five minutes old, future timestamps and reused IDs. If it expires, ask for a fresh decision. Never refresh or copy an old file. Protect local permissions, clocks and history.

## Authorize one guest visit

The operator handles this in a trusted, private workspace. Keep all data and diagnostics outside Git, cloud sync and automatic model context. Use the pinned runner with no inherited config, custom reporters or recording flags. Check the script digest printed by the generator against the file the operator inspected.

1. Confirm separate permission for the exact visit, environment, origin, actions, data and repetition. Explain possible site effects. Review what each action can do, including any form submission, page script or navigation. Stop before an uncertain or consequential action. A visit itself can have effects.
2. Create a private JSON file outside the script directory with these **five** fields. Use a fresh UUID from §node -p "crypto.randomUUID()"§. Copy the exact environment, URL origin and ordered paths from the inspected plan. Include only the contiguous prefix independently confirmed low risk and authorized for this visit. An empty list permits only the starting visit. Never ask a model to issue permission.
3. Check the finished permission. Use §shasum -a 256 ../permission.json§ or §Get-FileHash ../permission.json -Algorithm SHA256§ and supply the lowercase hex digest of **that file** for one process. No permission may travel with a script.

§§§json
{
  "id": "FRESH_UUID",
  "scriptSha256": "INSPECTED_SCRIPT_SHA256",
  "environment": "Public",
  "origin": "https://shop.example",
  "lowRisk": ["open", "choose", "close"]
}
§§§

§§§sh
A11YQUEST_SCOPE=../permission.json A11YQUEST_RUN=PERMISSION_FILE_SHA256 \
  npx playwright test journey.spec.mjs --workers=1 --retries=0 --output=./test-results
§§§

The runner consumes the ID before navigation by exclusively creating §runs/<id>.used§. Keep this directory with the local execution history, outside Playwright's disposable output. A missing, changed, stale or reused permission refuses the visit. The host is responsible for issuance and protecting the files. Someone able to replace the script, mint grants, copy a workspace or delete receipts controls that environment.

The guest runner blocks third-party requests, redirects, write methods, service workers and WebSockets. It also refuses native submit controls, Enter on form controls, password fields and obvious consequential English labels. These checks cannot infer arbitrary site behavior. A site that depends on blocked requests can behave differently. Report counts and never relax policy to obtain a passing result.

## Limits, results and repairs

The host can supply a local §--limits limits.json§ during generation. Use integer fields only. Omitted values take the defaults or inherit the original limits for a repair. The same limits apply to authorized exploration. Count initial navigation and every input call, even if delivery was uncertain. Do not retry automatically.

| Field | Default | Range | Applies to |
|---|---:|---:|---|
| §maxCommands§ | 64 | 1–1001 | Playwright actions including the start |
| §timeoutMs§ | 30000 | 250–120000 | Journey time, with separate time for recording and shutdown |
| §maxRepeats§ | 2 | 1–8 | Same URL, named scope, control, input and value across the run |
| §maxRepairs§ | 1 | 0–3 | Linked scope changes along the repair history, zero disables them |

Read the new private §runs/<result-sha256>.json§. Confirm the expected script digest, review key and process exit. Report harness errors separately. Treat a missing recording as indeterminate. Use the [sharing procedure](../../a11yquest-interview/references/sharing.md) for a portable summary.

For a duplicate control stopped at §identity§ **before dispatch**, use fresh evidence to identify exactly one previously absent named §within§ on that step. If multiple interpretations remain, stop. Reuse the original generator version. Add §--repair-of path-to-original-result.json§ and choose a new output directory. Keep the result under its original filename. A §.repair§ receipt reserves its only successor. Preserve the original result and receipts even on failure.

The generator reconstructs the previous script to verify every other binding and check. A repair cannot increase budgets or extend the permitted prefix. Inspect the candidate, obtain a new one-use permission and revalidate from the start with strict locators. Report the original and the revalidation separately. Never retry after uncertain dispatch. Return changes in intent to the interview.
