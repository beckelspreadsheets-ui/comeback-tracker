// The shipped time-trial ghosts (src/game/race/staffGhosts/<track>.json) must
// match the tracks as they are built today.
//
// A ghost is samples of progress along one track's spline. When the track is
// re-authored the game refuses the stale file (its signature no longer
// matches) and the time trial quietly goes back to having nothing to chase.
// This gate makes that loud: it rebuilds each track's signature the way the
// race does and fails when a file is missing or out of date.
//
//   fix: npm run build:kart && node scripts/generate-staff-ghosts.mjs
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { makeSampler, mirrorCheck } from './track-layout-preview.mjs';
import { ghostStateAt, GHOST_STRIDE } from '../src/game/race/replayGhost.js';
import { ghostTimeAtProgress, MEDALS, medalForTime, pickTarget, staffGhostsFrom } from '../src/game/race/timeTrialTargets.js';
import { ALL_TRACKS, KART_TRACKS } from '../src/game/race/tracks/index.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/game/race/staffGhosts');
const REGENERATE = 'run: npm run build:kart && node scripts/generate-staff-ghosts.mjs';
// Fetched when a time trial starts, so it is kept small.
const MAX_GZIP_KIB = 12;

// The signature is built from the node copy of the race's track sampler.
assert.ok(mirrorCheck().pass, 'scripts/track-layout-preview.mjs no longer mirrors the race sampler');

// The race's own rule (ComebackCityThreeKartRace.jsx, trackSignature).
const signatureOf = (track) => `${track.key}:${Math.round(makeSampler(track).length)}`;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;

const check = (track, file) => {
  const signature = signatureOf(track);
  assert.equal(file.track, track.key, `${track.key}: the file is for another track`);
  assert.equal(file.signature, signature, `${track.key}: staff ghost was recorded on a different version of this track (${file.signature}, now ${signature}); ${REGENERATE}`);
  const staff = staffGhostsFrom(file, { signature, trackKey: track.key });
  assert.ok(staff, `${track.key}: the game would refuse this file; ${REGENERATE}`);

  const count = file.samples.length / GHOST_STRIDE;
  const cum = (index) => file.samples[index * GHOST_STRIDE];
  // The recording covers the whole race: off the grid, to within a frame or
  // two of the line, and the clock agrees with the number of frames.
  assert.ok(cum(0) >= 0 && cum(0) < 0.01, `${track.key}: starts on the grid`);
  assert.ok(cum(count - 1) > track.laps - 0.01 && cum(count - 1) <= track.laps + 0.01, `${track.key}: ends at the line (${cum(count - 1)} of ${track.laps} laps)`);
  assert.ok(Math.abs((count - 1) * file.step - file.time) <= file.step * 2, `${track.key}: ${count} frames at ${file.step}s do not add up to ${file.time}s`);
  let furthest = 0;
  for (let index = 0; index < count; index += 1) {
    const [progress, lane, air] = file.samples.slice(index * GHOST_STRIDE, index * GHOST_STRIDE + GHOST_STRIDE);
    // A clean lap: it never rolls back more than a hair, stays near the road
    // and jumps no higher than a ramp.
    assert.ok(progress >= furthest - 0.002, `${track.key}: rolls backwards at frame ${index}`);
    furthest = Math.max(furthest, progress);
    assert.ok(Math.abs(lane) <= 1.6, `${track.key}: off the road at frame ${index} (lane ${lane})`);
    assert.ok(air >= 0 && air < 60, `${track.key}: air ${air} at frame ${index}`);
  }
  // No frame-to-frame leap a kart could not make (a teleport or a dropped
  // stretch): under 2% of a lap in one step.
  for (let index = 1; index < count; index += 1) {
    assert.ok(cum(index) - cum(index - 1) < 0.02, `${track.key}: jumps at frame ${index}`);
  }

  // Bronze is easier than silver is easier than gold, and each plays back to
  // its own finish time.
  const times = MEDALS.map((medal) => staff[medal].time);
  assert.ok(times[0] > times[1] && times[1] > times[2], `${track.key}: medals out of order`);
  for (const medal of MEDALS) {
    const ghost = staff[medal];
    assert.equal(medalForTime(staff, ghost.time), medal, `${track.key}: matching ${medal} earns ${medal}`);
    assert.ok(Math.abs(ghostTimeAtProgress(ghost, track.laps, track.laps) - ghost.time) < 1e-6, `${track.key}: ${medal} reaches the line at its time`);
    assert.ok(ghostStateAt(ghost, ghost.time).cum > track.laps - 0.01, `${track.key}: ${medal} playback ends at the line`);
    assert.ok(ghostStateAt(ghost, ghost.time / 2).cum > track.laps * 0.3, `${track.key}: ${medal} playback is under way at half time`);
  }
  assert.equal(pickTarget({ staff }).medal, 'bronze', `${track.key}: a first run chases bronze`);
  return times;
};

let failed = 0;
for (const track of ALL_TRACKS) {
  const filePath = path.join(dir, `${track.key}.json`);
  const shipped = KART_TRACKS.includes(track);
  try {
    if (!existsSync(filePath)) {
      // Preview tracks may go without until they join the cup.
      assert.ok(!shipped, `${track.key}: no staff ghost; ${REGENERATE}`);
      console.log(`skip ${track.key}: preview track with no staff ghost yet`);
      continue;
    }
    const raw = readFileSync(filePath);
    const gzipKiB = gzipSync(raw).length / 1024;
    assert.ok(gzipKiB <= MAX_GZIP_KIB, `${track.key}: ${gzipKiB.toFixed(1)} KiB gzip is over ${MAX_GZIP_KIB}`);
    const [bronze, silver, gold] = check(track, JSON.parse(raw));
    console.log(`ok   ${track.key}: bronze ${clock(bronze)}, silver ${clock(silver)}, gold ${clock(gold)} (${(statSync(filePath).size / 1024).toFixed(1)} KiB, ${gzipKiB.toFixed(1)} gzip)`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${error.message}`);
  }
}
// A file for a track that no longer exists is dead weight in the build.
for (const name of readdirSync(dir).filter((entry) => entry.endsWith('.json'))) {
  if (!ALL_TRACKS.some((track) => `${track.key}.json` === name)) {
    failed += 1;
    console.log(`FAIL ${name}: no such track`);
  }
}

// The gate itself: a staff ghost from an older version of a track is refused.
{
  const track = KART_TRACKS[0];
  const filePath = path.join(dir, `${track.key}.json`);
  if (existsSync(filePath)) {
    const file = JSON.parse(readFileSync(filePath));
    const [key, length] = file.signature.split(':');
    assert.throws(() => check(track, { ...file, signature: `${key}:${Number(length) + 40}` }), /different version of this track/, 'a stale signature must fail');
    assert.throws(() => check(track, { ...file, samples: file.samples.slice(0, file.samples.length / 2 - ((file.samples.length / 2) % GHOST_STRIDE)) }), /ends at the line/, 'a truncated run must fail');
    console.log('ok   a stale or truncated staff ghost is rejected');
  }
}

if (failed) {
  console.log(`\n${failed} staff ghost problem(s).`);
  process.exit(1);
}
console.log('PASS: every shipped track has staff ghosts that match its geometry');
