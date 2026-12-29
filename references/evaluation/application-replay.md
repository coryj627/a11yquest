# Disconnected application experiment

Use only a trusted, independently reviewed lab archive and synthetic data. Confirm the ZIP SHA-256 against the separate operator record before extracting or running anything. Review journey.json and the application inventory. The ZIP contains control names, addresses and fingerprints. Keep it private.

Use Node 24, the pinned local Chromium image and the host's reviewed seccomp profile in A11YQUEST_TEST_SECCOMP. Install the locked dependencies offline with `npm ci --offline --ignore-scripts --no-audit --no-fund`. For a separately authorized replay run `node references/evaluation/application-replay.mjs --allow-once REVIEW INVENTORY`. Supply the journey review digest from the operator and the path to an independent local JSON inventory. Neither the application nor permission is bundled.

The experiment checks clicks and their effects in a simulated deployment. Keyboard access, screen reader behavior and live site equivalence remain unmeasured.

For a separate comparison only, append `--probe-320` to a newly approved command. The guest checks the same effects at 320 instead of 1280 CSS pixels. Each invocation starts a new browser.
