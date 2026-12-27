// Evaluation only. The host owns the launcher, local profile and browser pipes.
import assert from 'node:assert/strict';
import { hash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { temporary } from '../playwright/zip.mjs';

const image = 'mcr.microsoft.com/playwright@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe';
const digest = value => hash('sha256', value);

// Docker carries the two debugging pipes over stdin/stdout. Browser arguments
// are fixed here so no host profile paths or arbitrary switches get through.
export function launcher(t) {
  return launchOptions(t);
}

function launchOptions(t, marker) {
  const dir = temporary(t);
  const profile = readFileSync(process.env.A11YQUEST_TEST_SECCOMP);
  assert.equal(digest(profile), 'cc3e61cabda6bbc1e53e54d27ba4d55a9d3be829b6dd1a596f4a7b31b1cc7849');
  const rules = JSON.parse(profile);
  // Chromium chroots inside its new user namespace. Keep the outer capability
  // set empty. No daemon configuration changes or unsandboxed fallback.
  const rule = rules.syscalls.find(s => s.names.join() === 'chroot');
  assert.deepEqual(rule.includes, { caps: ['CAP_SYS_CHROOT'] });
  rule.includes = {};
  writeFileSync(join(dir, 'nested.json'), JSON.stringify(rules), { mode: 0o600 });
  const executablePath = join(dir, 'launch');
  writeFileSync(executablePath, String.raw`#!/bin/sh
set -eu
daemon=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
case "$daemon" in unix:///*) ;; *) exit 1 ;; esac
printf . >> "$0.count"
exec docker --host "$daemon" run --rm --pull=never --init -i --network none --ipc=private --log-driver=none \
  --user 1001:1001 --read-only --cap-drop ALL --security-opt no-new-privileges \
  --security-opt "seccomp=$(dirname "$0")/nested.json" --pids-limit 128 --memory 1g --cpus 2 \
  --tmpfs /tmp:rw,nosuid,nodev,size=128m --shm-size=128m --env HOME=/tmp --workdir /tmp \
  --entrypoint /bin/sh ${image} -ec '
  test "$(id -u)" = 1001
  node -e "require(\"node:assert\").deepStrictEqual(Object.keys(require(\"node:os\").networkInterfaces()), [\"lo\"])"
  test "$(wc -l < /proc/net/route)" -eq 1
  grep -q "^NoNewPrivs:[[:space:]]*1$" /proc/self/status
  grep -q "^CapEff:[[:space:]]*0*$" /proc/self/status
  test ! -e /tmp/previous-guest
  touch /tmp/previous-guest
  set -- /ms-playwright/chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell
  test "$#" = 1
  exec timeout -k 2s 30s "$1" ${marker ? `--enable-automation --trial-id=${marker} ` : ''}--remote-debugging-pipe --user-data-dir=/tmp/guest \
    --no-first-run --disable-background-networking --disable-dev-shm-usage --disable-gpu \
    --disable-extensions --disable-sync --disable-breakpad --disable-component-update \
    --no-default-browser-check --no-startup-window 3<&0 4>&1 </dev/null >/dev/null
' <&3 >&4 3<&- 4>&-
`, { mode: 0o700 });
  return { executablePath, chromiumSandbox: true, timeout: 15000, env: { PATH: process.env.PATH, HOME: process.env.HOME } };
}

// A synchronized comparison must use exactly one fresh browser per visit.
export function singleGuest(t, chromium) {
  const { launch, bind } = boundLauncher(t);
  const original = chromium.launch.bind(chromium);
  let browser;
  t.mock.method(chromium, 'launch', async options => {
    assert.equal(browser, undefined);
    browser = await original({ ...options, ...launch });
    return browser;
  });
  return { launch, bind, assertClosed: () => assert.equal(browser.isConnected(), false) };
}

// Tie both guests to the harness before any site access. The marker catches
// a missing or substituted launch configuration. The launcher's OS checks
// enforce isolation. No path or usable marker goes into the ZIP.
export function boundLauncher(t) {
  const id = randomUUID();
  const launch = launchOptions(t, id);
  const fingerprint = digest('--trial-id=' + id);
  function bind(insert) {
    insert('interactive', '  const context = page.context();', [
      '  const probe = await page.context().newCDPSession(page);',
      '  try {',
      "    const command = await probe.send('Browser.getBrowserCommandLine');",
      "    const ids = command.arguments.filter(arg => arg.startsWith('--trial-id='));",
      "    if (ids.length !== 1 || hash('sha256', ids[0]) !== '" + fingerprint + "') {",
      '      counts.boundBrowser = false;',
      "      throw Error('Wrong trial browser');",
      '    }',
      '    counts.boundBrowser = true;',
      '  } finally { await probe.detach(); }',
    ].join('\n'));
  }
  return { launch, bind };
}
