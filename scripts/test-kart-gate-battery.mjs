import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Run the actual CLI in a disposable root. Only fake commands are on PATH.
function battery(t, args, failAt, { missing = false } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'kart-battery-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = path.join(root, 'scripts');
  mkdirSync(bin);
  const cli = path.join(bin, 'kart-gate-battery.mjs');
  copyFileSync(new URL('./kart-gate-battery.mjs', import.meta.url), cli);
  const fake = `#!${process.execPath}
    const fs = require('node:fs');
    const gate = process.argv.at(-1);
    if (gate === 'test:spline') {
      for (const fd of [1, 2]) {
        if (!fs.fstatSync(fd).isFile()) process.exit(99);
        fs.writeFileSync(fd, Buffer.alloc(2 ** 21, fd));
      }
    }
    fs.writeSync(1, gate + '\\n');
    if (gate === "test:kart:context-loss") process.kill(process.pid, "SIGTERM");
    if (gate === process.env.FAIL_AT) process.exit(23);
  `;
  if (!missing) writeFileSync(path.join(bin, 'npm'), fake, { mode: 0o755 });
  writeFileSync(path.join(bin, 'node'), fake, { mode: 0o755 });
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024, timeout: 15000,
    env: { PATH: bin, FAIL_AT: failAt, GATE_LOAD_CEILING: 'Infinity' },
  });
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  return { ...result, log: name => readFileSync(path.join(root, 'tmp/gate-battery', name + '.log')) };
}

test('quick mode writes large stdout and stderr directly to one log', t => {
  const result = battery(t, ['--quick']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /12\/12 gates passed/);
  assert.ok(result.log('spline').equals(Buffer.concat([
    Buffer.alloc(2 ** 21, 1), Buffer.alloc(2 ** 21, 2), Buffer.from('test:spline\n'),
  ])));
});

test('default finishes bundle after failed build and skips browsers', t => {
  const result = battery(t, [], 'build:kart');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /PASS  bundle.*\nskip  browser gates/);
  assert.match(result.stdout, /13\/14 gates passed/);
  assert.match(result.stdout, /failed: build -> tmp\/gate-battery\/build.log \(exit 23\)/);
  assert.match(result.log('build').toString(), /build:kart\n.*\n.*exit 23/);
});

test('fail-fast stops before later gates and reports only attempted gates', t => {
  const result = battery(t, ['--fail-fast'], 'test:laps');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /1\/2 gates passed/);
  assert.doesNotMatch(result.stdout, /wrongway|build/);
  assert.match(result.stdout, /laps.log \(exit 23\)/);
});

test('missing executable leaves a diagnostic in the log and summary', t => {
  const result = battery(t, ['--quick', '--fail-fast'], '', { missing: true });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /0\/1 gates passed/);
  assert.match(result.stdout, /ENOENT/);
  assert.match(result.log('spline').toString(), /ENOENT/);
});

test('fail-fast reports a browser gate terminated by a signal', t => {
  const result = battery(t, ['--fail-fast']);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /14\/15 gates passed/);
  assert.match(result.stdout, /context-loss.log \(signal SIGTERM\)/);
  assert.doesNotMatch(result.stdout, /touch-controls/);
});

test('default continues through all 19 gates after a browser failure', t => {
  const result = battery(t, []);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /18\/19 gates passed/);
  assert.match(result.stdout, /PASS  playable-proof/);
});
