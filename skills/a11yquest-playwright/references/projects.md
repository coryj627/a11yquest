# Project and account procedure

Keep technical setup with the trusted operator. Ask the author for the project, site, intended starting state and a non-private test account alias only when needed. Never request credentials, private files or a browser profile in chat.

## Choose the starting state

Use this workflow for a guest or a designated test account on a site the operator controls or has permission to test. A request to **test signing in** is a different journey. Never replace those steps with session setup. Stop if the requested site cannot establish and verify the reviewed state.

Prepare one private directory per project outside source control, synced folders, model context and the Playwright output directory. Keep the configuration and history together. Have the site operator confirm the exact origin, session endpoint and identity check. Never guess a login URL or try alternative credentials.

For example, save this screened configuration as `project.json` at the project root. Use distinct lowercase aliases beginning with a letter and containing at most 31 letters, numbers or hyphens. This applies to project, environment, account, journey and generated version names.

```json
{
  "format": 1,
  "id": "shop",
  "data": { "query": { "value": "blue mugs" } },
  "environments": {
    "public": { "origin": "https://shop.example" },
    "qa": {
      "origin": "https://qa.shop.example",
      "login": { "path": "/session", "identity": "Current account", "identityRole": "status" },
      "accounts": {
        "buyer": {
          "username": { "external": "BUYER_USER" },
          "password": { "external": "BUYER_PASSWORD" }
        }
      }
    }
  }
}
```

- The origin must be exact with no path or trailing slash. Use HTTPS. Plain HTTP is limited to local loopback tests.
- Optional `data` contains shared, public sample literals. Copy a needed sample into the reviewed journey variables under the same name. Matching names must have identical values. A change requires a new reviewed revision. Other samples stay out of the script.
- Omit `login` and `accounts` together for guest-only environments. Credential references begin with an uppercase letter and use at most 31 uppercase letters, digits or underscores. Each name identifies just one credential within its environment.
- Account setup supports one same-origin URL-encoded form POST with fields `username` and `password`. The endpoint must return a successful response without redirecting and set a cookie usable at the reviewed start. A unique, visible, named status, link, button or heading must show the exact account alias as its trimmed text at the start and each step. `identity` is its accessible name. `identityRole` defaults to `status`. Choose an independent cue supplied by the site that actually identifies the signed-in account. Unsupported sites, MFA and federated flows must stop.

## Review and generate

For the example, include `"project":"shop"`, `"environment":"qa"` and `"account":"buyer"` at the top level of the interview draft. Use the exact start on that origin and `"conditions":["Fresh test account session"]`. For a project guest, omit `account` and use `"conditions":["Fresh guest session"]`. Never put credentials in journey variables or steps. Follow the [interview review](../../a11yquest-interview/references/review.md) and [observation mapping](generation.md#map-the-observations).

From the Playwright skill folder, use operator-controlled private paths. With `--project` the last argument is an unused version name.

```sh
node scripts/generate.mjs reviewed.json --project /private-projects/shop
node scripts/generate.mjs reviewed.json observed.json first --project /private-projects/shop
```

For journey `mugs` revision 1 the result is `journeys/journey-mugs/revision-1/version-first/journey.spec.mjs` inside the project. The revision retains one immutable `reviewed.json`. A new version can reuse the same review. Keep its own `runs` directory and receipts. Retain older reviews, scripts and results. To repair, follow the [same limits](generation.md#limits-results-and-repairs) with an original result from a sibling version. Changing project, account, environment or route requires new review.

## Authorize and run

Confirm the approved visit, sign-in if applicable, data, permitted actions, stop and repetitions separately from authoring. Use the [one-use permission](generation.md#authorize-one-guest-visit) and include `project` for every project. For an account also include `account` and explicit `signIn: true`. For a guest omit both. For example, a visit to verify the start alone might use this scope.

```json
{
  "id": "FRESH_UUID",
  "scriptSha256": "INSPECTED_SCRIPT_SHA256",
  "project": "shop",
  "environment": "qa",
  "origin": "https://qa.shop.example",
  "account": "buyer",
  "signIn": true,
  "lowRisk": []
}
```

Check the exact script, settings and permission together. A sign-in sends the two credentials to the chosen endpoint and can create a server session. Never broaden `lowRisk` to approve any other write. The runner counts sign-in and the starting visit as two commands.

For a signed-in run only, have the operator's secrets system supply a temporary private JSON file **outside the project and script directory**. Its only fields are `project`, `environment`, `origin` and `account` matching the permission, plus `values` containing exactly the two external names mapped to their nonempty private strings. Do not export this file, hash its contents into a public record, paste it into a prompt or put the values on a command line. Restrict access to the operator, using mode 0600 on POSIX or equivalent Windows ACLs. Dispose of it through the secrets system after the attempt.

From the generated directory, install the [pinned dependencies](generation.md#generate-and-validate). Use the lowercase SHA-256 of the complete permission file. Pass only the filenames and digest to the process. For a project guest omit `A11YQUEST_BINDINGS`.

```sh
A11YQUEST_SCOPE=/private-run/permission.json A11YQUEST_RUN=PERMISSION_FILE_SHA256 \
  A11YQUEST_BINDINGS=/private-run/bindings.json \
  npx playwright test journey.spec.mjs --workers=1 --retries=0 --output=./test-results --reporter=line
```

Use a clean runner with no other configuration, debug logs, recorders or custom reporters. Every invocation starts a fresh browser context. Check the private result's `startingState`, confirmed steps, stop and process exit. No identity means no journey actions. A session setup failure leaves the journey untested. A successful sign-in proves nothing about the accessibility of the login form.

A new run, including a repair, needs new permission and independent setup. A fresh browser does not reset server data. Confirm any required server reset separately. Stop if the account might have changed or an effect is unknown. Follow the [screened handoff procedure](../../a11yquest-interview/references/sharing.md). The recipient supplies their own permission and private values for the same designated scope. Never package a project directory.
