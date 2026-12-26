import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./bundle-asset-budget-report.mjs', import.meta.url));

function fixture(t, mode = 'fitness') {
  const cwd = mkdtempSync(join(tmpdir(), 'bundle-budget-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dist = join(cwd, mode === 'kart' ? 'dist-kart' : 'dist');
  mkdirSync(dist);
  const asset = join(dist, 'app.js');
  writeFileSync(asset, 'a'.repeat(4096));
  const cache = join(cwd, 'tmp', 'bundle-budget-cache', `${mode}.json`);
  // Count actual compressor calls without adding diagnostics to the public report.
  writeFileSync(join(cwd, 'count.cjs'), `
    const zlib = require('node:zlib');
    for (const name of ['gzipSync', 'brotliCompressSync']) {
      const compress = zlib[name];
      zlib[name] = (...args) => {
        require('node:fs').appendFileSync('calls', name + '\\n');
        return compress(...args);
      };
    }
    require('node:module').syncBuiltinESMExports();
  `);
  function run(expectedCalls, overrides = {}, status = 0) {
    const calls = join(cwd, 'calls');
    writeFileSync(calls, '');
    const result = spawnSync(process.execPath, ['--require', './count.cjs', script], {
      cwd,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, BUNDLE_BUDGET_MODE: mode, BUNDLE_BUDGET_ARTIFACT_DIR: 'report', ...overrides },
    });
    assert.equal(result.status, status, result.stderr);
    assert.equal(readFileSync(calls, 'utf8'), 'gzipSync\nbrotliCompressSync\n'.repeat(expectedCalls));
    const report = JSON.parse(readFileSync(join(cwd, 'report', 'bundle-asset-budget-report.json'), 'utf8'));
    if (status === 0) assert.deepEqual(JSON.parse(result.stdout), report);
    else assert.match(result.stderr, /Bundle\/asset budget exceeded/);
    delete report.capturedAt;
    return report;
  }
  return { asset, cache, dist, run };
}

test('warm reports match fresh measurements and still enforce thresholds', (t) => {
  const { run } = fixture(t, 'kart');
  const fresh = run(1, { BUNDLE_BUDGET_CACHE: '0' });
  assert.deepEqual(run(1), fresh);
  assert.deepEqual(run(0), fresh);
  const limits = { BUNDLE_BUDGET_JS_GZIP_KIB: '0' };
  const failed = run(0, limits, 1);
  assert.equal(failed.gateStatus, 'bundle-budget-fail');
  assert.deepEqual(failed, run(1, { ...limits, BUNDLE_BUDGET_CACHE: '0' }, 1));
});

test('same-length edits invalidate sizes while renames reuse sizes and update metadata', (t) => {
  const { asset, dist, run } = fixture(t);
  const initial = run(1);
  writeFileSync(asset, 'abcdefgh'.repeat(512));
  const edited = run(1);
  assert.notEqual(edited.summary.total.gzipBytes, initial.summary.total.gzipBytes);
  assert.deepEqual(edited, run(1, { BUNDLE_BUDGET_CACHE: '0' }));
  renameSync(asset, join(dist, 'style.css'));
  assert.equal(run(0).summary.largestFile.category, 'css');
});

test('truncated and silently damaged snapshots are replaced', (t) => {
  const { cache, run } = fixture(t);
  const original = run(1);
  writeFileSync(cache, '{"entries":');
  assert.deepEqual(run(1), original);
  const snapshot = JSON.parse(readFileSync(cache, 'utf8'));
  snapshot.entries[0][1].gzipBytes++;
  writeFileSync(cache, JSON.stringify(snapshot));
  assert.deepEqual(run(1), original);
  assert.deepEqual(run(0), original);
});

test('CI and explicit bypass neither reuse nor replace local sizes', (t) => {
  const { asset, cache, run } = fixture(t);
  const original = run(1);
  const snapshot = readFileSync(cache, 'utf8');
  for (const env of [{ CI: 'true' }, { BUNDLE_BUDGET_CACHE: '0' }]) {
    writeFileSync(asset, 'a'.repeat(4096));
    assert.deepEqual(run(1, env), original);
    writeFileSync(asset, 'changed');
    run(1, env);
    assert.equal(readFileSync(cache, 'utf8'), snapshot);
  }
});
