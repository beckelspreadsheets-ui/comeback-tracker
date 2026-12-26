// The kart release gate battery, in one command, with one summary.
//
//   node scripts/kart-gate-battery.mjs           # node gates + build + bundle + browser gates
//   node scripts/kart-gate-battery.mjs --quick   # node gates only (seconds, no browser)
//
// Add --fail-fast to either command to stop at the first failure.
//
// Runs sequentially on purpose: the browser gates are timing-sensitive, and on
// this machine two of them at once is enough to fake a failure. Each gate's
// output goes to tmp/gate-battery/<name>.log; the summary lists the log of
// anything that failed. Exit code is non-zero if any gate failed.
//
// Before a browser gate it waits (up to 5 min) for the 1-minute load average
// to drop under GATE_LOAD_CEILING (default 14) — load is the usual cause of a
// "failure" here that is not one.
import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, writeSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const quick = process.argv.includes('--quick');
const failFast = process.argv.includes('--fail-fast');
const logDir = path.join(root, 'tmp', 'gate-battery');
mkdirSync(logDir, { recursive: true });
const LOAD_CEILING = Number(process.env.GATE_LOAD_CEILING || 14);

const NODE_GATES = [
  ['spline', 'npm', ['run', 'test:spline']],
  ['laps', 'npm', ['run', 'test:laps']],
  ['wrongway', 'npm', ['run', 'test:wrongway']],
  ['offroad', 'npm', ['run', 'test:offroad']],
  ['autoplay', 'npm', ['run', 'test:autoplay']],
  ['classic-handling', 'npm', ['run', 'test:classic-handling']],
  ['minimap', 'npm', ['run', 'test:minimap']],
  ['track-visuals', 'npm', ['run', 'test:track-visuals']],
  ['ground-clearance', 'node', ['scripts/test-ground-clearance.mjs']],
  ['select-models', 'npm', ['run', 'test:select:models']],
  ['audio-samples', 'npm', ['run', 'test:audio:samples']],
  ['kart-regressions', 'npm', ['run', 'test:kart:regressions']],
];
const BUILD_GATES = [
  ['build', 'npm', ['run', 'build:kart']],
  ['bundle', 'npm', ['run', 'test:bundle:kart']],
];
const BROWSER_GATES = [
  ['context-loss', 'npm', ['run', 'test:kart:context-loss']],
  ['touch-controls', 'npm', ['run', 'test:kart:touch-controls']],
  // A whole autoplay time trial: about four minutes.
  ['time-trial', 'npm', ['run', 'test:kart:time-trial']],
  ['soak', 'npm', ['run', 'test:kart:soak']],
  // The proof script builds again on its own; it is last so a red build above
  // fails fast first.
  ['playable-proof', 'npm', ['run', 'test:kart-playable:kart']],
];

const waitForQuiet = () => {
  const end = Date.now() + 5 * 60 * 1000;
  for (;;) {
    const load = os.loadavg()[0];
    if (load < LOAD_CEILING || Date.now() > end) return load;
    spawnSync('sleep', ['15']);
  }
};

const results = [];
const run = ([name, cmd, args], { browser = false } = {}) => {
  const load = browser ? waitForQuiet() : os.loadavg()[0];
  const started = Date.now();
  const log = path.join(logDir, `${name}.log`);
  // Share one file offset across both streams, with no output buffered in JS.
  const fd = openSync(log, 'w');
  let failure;
  try {
    const { error, signal, status } = spawnSync(cmd, args, {
      cwd: root, stdio: ['ignore', fd, fd],
    });
    if (error) failure = error.message;
    else if (signal) failure = `signal ${signal}`;
    else if (status !== 0) failure = `exit ${status}`;
    if (failure) writeSync(fd, `\n[gate-battery] ${failure}\n`);
  } finally {
    closeSync(fd);
  }
  const seconds = (Date.now() - started) / 1000;
  const ok = !failure;
  results.push({ log, name, ok, failure });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(18)} ${seconds.toFixed(0).padStart(4)} s  (load ${load.toFixed(1)})`);
  return ok;
};

const runBattery = () => {
  for (const gate of NODE_GATES) {
    if (!run(gate) && failFast) return;
  }
  if (quick) return;

  let built = true;
  for (const gate of BUILD_GATES) {
    if (!run(gate)) {
      if (failFast) return;
      built = false;
    }
  }
  if (!built) return console.log('skip  browser gates (build or bundle failed)');
  for (const gate of BROWSER_GATES) {
    if (!run(gate, { browser: true }) && failFast) return;
  }
};

runBattery();
const failed = results.filter((entry) => !entry.ok);
console.log(`\n${results.length - failed.length}/${results.length} gates passed`);
failed.forEach((entry) => console.log(`  failed: ${entry.name} -> ${path.relative(root, entry.log)} (${entry.failure})`));
process.exitCode = failed.length ? 1 : 0;
