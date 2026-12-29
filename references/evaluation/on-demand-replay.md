# Disconnected replay with on-demand reads

Private lab artifact for the isolated owner application. Verify the ZIP digest before extraction. Inspect journey.json against the independently reviewed record. The archive includes the task and fingerprints. It contains no deployment, access grant or host broker.

Use the a11yQuest host experiment with Node 24, the pinned local browser image, the approved seccomp profile and a fresh copy of the matching deployment. Install the locked dependencies offline with install scripts disabled. After separate approval the host forks `references/evaluation/on-demand-replay.mjs` with `--allow-once` and the reviewed digest over a dedicated parent channel. Running without the host does not authorize a visit.

When the scope says `firstVisit: untrusted-v1`, the fingerprints describe what the isolated browser received on first contact. They establish repeatability only. The site code could already have been changed. Replay requires the original host-held record and a separately approved extraction. The ZIP cannot confer that authority.

The same resource and browser evidence must match during this invocation. External analytics remain blocked. Click and keyboard checks are separate. Screen reader access and live site behavior remain unmeasured.
