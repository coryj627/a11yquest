# Disconnected build comparison

This private experiment checks the header Blog link, the client-side destination, rendering and focus. It depends on one controlled deployment. A third-party script stays blocked. Keyboard and click runs have separate approvals. The experiment makes no claim about screen reader access or the live site.

Verify the ZIP SHA-256 against the operator's independent record before extraction. Use only the trusted lab package. Inspect journey.json and the separately supplied response inventory. The latter must come from an independent local capture of the same build.

Use Node 24 and the pinned browser image and seccomp profile. With A11YQUEST_TEST_SECCOMP set to the reviewed host file, install the locked dependencies using `npm ci --offline --ignore-scripts --no-audit --no-fund`. For one approved visit run `node references/evaluation/comparison-replay.mjs --allow-once REVIEW INVENTORY` with the reviewed journey digest and path to the new capture. Each invocation starts a fresh disconnected browser.
