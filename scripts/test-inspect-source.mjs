import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./inspect-source.mjs', import.meta.url));

function fixture(t, files) {
  const cwd = mkdtempSync(join(tmpdir(), 'inspect-source-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q'], { cwd });
  execFileSync('git', ['config', 'grep.column', 'true'], { cwd });
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), text);
  }
  execFileSync('git', ['add', '-f', '.'], { cwd });
  writeFileSync(join(cwd, 'untracked'), 'a.b');
  return (status, ...args) => {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', maxBuffer: 8192 });
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stderr);
    assert.ok(result.stderr.length <= 301);
    assert.doesNotMatch(result.stderr.trimEnd(), /[\n\r]/);
    return result.stdout;
  };
}

test('literal paths and text, tracked files only, generated directories excluded', t => {
  const run = fixture(t, {
    'src/a [1]': 'axb\na.b', 'src/a 1': 'axb', binary: '\0a.b',
    'tmp/log': 'a.b', 'src/dist-kart/out': 'a.b', 'build/out': 'a.b', 'nested/builds/out': 'a.b',
  });
  assert.equal(run(0, 'a.b', '.'), 'src/a [1]:2: a.b\n');
  assert.equal(run(0, 'a.b', 'src/a [1]'), 'src/a [1]:2: a.b\n');
  assert.equal(run(1, 'a.b', 'src/a 1'), '');
  run(2, 'a.b');
});

test('only reports overflow when another hit exists and supports line follow-up', t => {
  const run = fixture(t, { short: 'hit\n'.repeat(12), long: 'hit\n'.repeat(50000) });
  assert.doesNotMatch(run(0, 'hit', 'short'), /Truncated/);
  const output = run(0, 'hit', 'long');
  assert.equal(output.match(/^long:/gm).length, 12);
  assert.match(output, /Truncated.*--line/);
  const context = run(0, '--line', '20', 'long').trim().split('\n');
  assert.equal(context.length, 9);
  assert.equal(context[0], 'long:16: hit');
  assert.equal(context[8], 'long:24: hit');
  run(1, '--line', '20', 'short');
  run(2, '--line', '0', 'short');
  run(2, '--line', '1', '.');
});

test('keeps the match visible on a huge line and bounds both modes', t => {
  const run = fixture(t, { huge: 'x'.repeat(3000000) + 'NEEDLE' + 'y'.repeat(3000) });
  assert.match(run(0, 'NEEDLE', 'huge'), /^huge:1: …x{50}NEEDLEy+…\n$/);
  assert.ok(run(0, '--line', '1', 'huge').length < 220);
});

test('sanitizes filenames and bounds diagnostics for invalid paths', t => {
  const run = fixture(t, { 'line\nbreak': 'found' });
  assert.equal(run(0, 'found', '.'), 'line?break:1: found\n');
  run(2, 'found', '../bad\n' + 'x'.repeat(5000));
});
