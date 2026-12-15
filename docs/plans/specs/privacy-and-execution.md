# Privacy and execution controls

Core documentation review draft · December 14, 2026 · [Product charter](../a11yquest-charter.md)

These are the controls a11yQuest must provide. This draft describes intended behavior before implementation.

## Before you start

Choose the environment and check where the browser will run. An ordinary visit sends requests to the target website. The website and its third-party services may record visits and interactions. Use designated test data, even for a form you plan to cancel.

By default, review the journey before scripts are generated. Approving that plan establishes what you want to test. It does **not** authorize a purchase, submission, deletion, or other consequential action. This applies during exploration, generation, retries, assisted continuation, and replay.

For example, you can approve a journey that reaches the final order review page. The browser must stop there. If an order needs to be placed in a test environment, the execution permission must separately cover that environment and action.

## What goes where

| Information | Default handling |
|---|---|
| Goals, steps, and clarifications | Keep the approved intent in the project. Screen relevant text before sharing it with an external model. |
| Passwords, keys, and account values | Reference named variables. Supply values privately at execution time. Keep secrets out of scripts and definitions. |
| Cookies, session tokens, and saved browser state | Keep within the chosen execution environment. Exclude from model context and portable exports. |
| Screenshots, user images, DOM captures, accessibility trees, and raw transcripts | Treat as sensitive. Keep raw evidence local by default. Use a screened, minimal representation for external analysis. |
| Execution reports and exports | Provide a sanitized copy. Preserve the original evidence under the project's access controls. |

A screenshot may contain an account number. A screen reader may speak an email address. An accessible name, URL, or error message may contain private information even if no form field looks sensitive.

## When an AI model is involved

Before sending context, explain which provider will receive it and what is included. Apply the same checks to the user's existing assistant and a provider accessed with an API key. If the author uploads an image directly into an external assistant, that assistant has already received it. Explain this before asking for images and offer a text alternative.

Use only the context needed for the current step. Replace sensitive values with placeholders and remove unrelated content. If safe screening is uncertain, withhold the affected evidence and offer a local or text-based alternative. Organizational policy may restrict providers, evidence transfer, storage, and execution further.

Standard exported replay requires no model. Optional AI investigation is a separate action with the same disclosure and screening requirements.

## When the browser must stop

Production runs stop before consequential actions by default. Examples include sending a message, submitting a form, creating an account, placing an order, canceling a booking, or deleting information. If the effect is unclear, pause before acting. A test label alone is insufficient permission.

The proposed approval record identifies the environment, action, affected data, and permitted scope of repetitions. A repair or retry cannot expand this scope. If a submission might already have succeeded, preserve the evidence and resolve its status before repeating it.

Assisted continuation must be identified in the report. Playwright assistance cannot bypass an authorization boundary. Exported scripts should retain the approved stopping point and explain any execution permissions a receiving team must provide.

## Before sharing a journey

1. Review the export inventory and plain-language summary of omissions.
2. Check the brief, paths, URLs, configuration, code, logs, images, and transcripts for sensitive information.
3. Include variable names, safe sample values, and setup instructions. Leave credentials and sessions behind.
4. Confirm that recipients can distinguish raw observations from redacted fields, missing evidence, and scripts that have never run.

## Decisions to settle before collecting sensitive evidence

Set retention and deletion rules for raw evidence and historical revisions. Define who may access evidence in shared environments and how an author can inspect what will leave the execution environment. Until those decisions are settled, the proposed first experiment uses public pages and synthetic choices without account credentials.
