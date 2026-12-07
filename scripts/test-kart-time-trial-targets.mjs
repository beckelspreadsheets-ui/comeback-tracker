// Time trial targets: the live gap, which ghost is chased, what a finish
// earns, and that the best medal is saved without disturbing older saves.
import assert from 'node:assert/strict';
import { ghostStateAt } from '../src/game/race/replayGhost.js';
import {
  betterMedal,
  formatDelta,
  gapToGhost,
  ghostTimeAtProgress,
  medalForTime,
  pickTarget,
  staffCellFor,
  staffGhostsFrom,
  STAFF_GHOST_VERSION,
  targetLabel,
  timeTrialOutcome,
} from '../src/game/race/timeTrialTargets.js';
import { raceRecordKey } from '../src/game/race/mirrorMode.js';
import { readRaceResults, readTimeTrialMedal, recordRaceFinish } from '../src/kart/kartLocalStore.js';

const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: got ${actual}, want ${expected}`);

// ── Gap maths ────────────────────────────────────────────────────────────
// A ghost at a steady 0.1 laps a second, sampled every 0.05 s, finishing one
// lap in 10 s. The recording stops a frame short of the line, as real ones do.
const steady = { samples: [], time: 10 };
for (let index = 0; index < 200; index += 1) steady.samples.push(index * 0.005, 0, 0);
near(ghostTimeAtProgress(steady, 0.5, 1), 5, 'time at half a lap');
near(ghostTimeAtProgress(steady, 0.5025, 1), 5.025, 'between two samples');
near(ghostTimeAtProgress(steady, 0, 1), 0, 'on the grid');
near(ghostTimeAtProgress(steady, -0.01, 1), 0, 'behind the grid');
near(ghostTimeAtProgress(steady, 0.9975, 1), 9.975, 'past the last sample, before the line');
near(ghostTimeAtProgress(steady, 1, 1), 10, 'at the line it is the finish time');
near(ghostTimeAtProgress(steady, 1.2, 1), 10, 'past the line it stays the finish time');
near(gapToGhost(steady, 4.58, 0.5, 1), -0.42, 'player there 0.42 s sooner is ahead');
near(gapToGhost(steady, 6.07, 0.5, 1), 1.07, 'player there 1.07 s later is behind');
near(gapToGhost(steady, 9.5, 1, 1), -0.5, 'the gap at the flag is the difference in finish times');
assert.equal(gapToGhost(null, 1, 0.5, 1), null, 'no ghost, no gap');
assert.equal(gapToGhost(steady, NaN, 0.5, 1), null);

// A recording whose last frame landed just past the line.
const over = { samples: [0, 0, 0, 0.5, 0, 0, 1.002, 0, 0], time: 0.0998 };
near(ghostTimeAtProgress(over, 1, 1), 0.0998, 'last frame past the line: still the finish time');
assert.ok(ghostTimeAtProgress(over, 0.999, 1) <= 0.0998, 'never later than the finish');

// A slowed, thinned ghost (a staff ghost): every moment stretched by the step.
const slowed = { samples: steady.samples, step: 0.05 * 1.2, time: 12 };
near(ghostTimeAtProgress(slowed, 0.5, 1), 6, 'a ghost with its own step');
near(ghostStateAt(slowed, 6).cum, 0.5, 'and playback agrees with it');
near(gapToGhost(slowed, 6, ghostStateAt(slowed, 6).cum, 1), 0, 'level with the ghost is a gap of zero');

// A ghost that rolled back (a spin): "when did it FIRST get here".
const spun = { samples: [0, 0, 0, 0.1, 0, 0, 0.2, 0, 0, 0.15, 0, 0, 0.2, 0, 0, 0.3, 0, 0], time: 1 };
near(ghostTimeAtProgress(spun, 0.2, 1), 0.1, 'first arrival, not the second');
near(ghostTimeAtProgress(spun, 0.25, 1), 0.225, 'and on past the spin');

assert.equal(formatDelta(-0.42), '−0.42');
assert.equal(formatDelta(1.07), '+1.07');
assert.equal(formatDelta(-0.001), '+0.00', 'no minus zero');
assert.equal(formatDelta(null), '');
console.log('PASS: gap to the ghost at the same point on the track, scaled ghosts, rollback, formatting');

// ── Staff ghosts from a file ─────────────────────────────────────────────
const file = {
  version: STAFF_GHOST_VERSION,
  track: 'test',
  signature: 'test:100',
  step: 0.1,
  time: 100,
  medals: { bronze: 1.25, silver: 1.125, gold: 1 },
  samples: [0, 0, 0, 0.5, 0, 0, 1, 0, 0],
};
const staff = staffGhostsFrom(file, { signature: 'test:100', trackKey: 'test' });
near(staff.gold.time, 100, 'gold is the run as driven');
near(staff.silver.time, 112.5, 'silver');
near(staff.bronze.time, 125, 'bronze');
near(staff.bronze.step, 0.125, 'a slower medal plays the same samples slower');
assert.equal(staffGhostsFrom(file, { signature: 'test:101', trackKey: 'test' }), null, 'a changed track retires its staff ghosts');
assert.equal(staffGhostsFrom(file, { signature: 'test:100', trackKey: 'other' }), null, 'wrong track');
assert.equal(staffGhostsFrom(null, { signature: 'test:100', trackKey: 'test' }), null, 'no file');
for (const bad of [
  { version: 0 }, { time: 0 }, { step: 0 }, { samples: [0, 0, 0] }, { samples: [0, 0, 0, 1, NaN, 0] },
  { medals: { bronze: 1.25, silver: 1.125 } }, { medals: { bronze: 1.05, silver: 1.125, gold: 1 } },
  { medals: { bronze: 1.25, silver: 1.125, gold: 0.9 } },
]) {
  assert.equal(staffGhostsFrom({ ...file, ...bad }, { signature: 'test:100', trackKey: 'test' }), null, `reject ${JSON.stringify(bad)}`);
}
assert.equal(staffCellFor('assisted'), true);
assert.equal(staffCellFor(undefined), true);
assert.equal(staffCellFor('retro'), false);
assert.equal(staffCellFor('mix'), false);

// ── Which ghost is chased ────────────────────────────────────────────────
const own = (time) => ({ samples: [0, 0, 0, 1, 0, 0], time });
const chased = (args) => {
  const target = pickTarget({ staff, ...args });
  return target ? `${target.kind}:${target.medal || ''}:${target.time}` : null;
};
assert.equal(chased({}), 'medal:bronze:125', 'a first run chases bronze');
assert.equal(chased({ own: own(130) }), 'medal:bronze:125', 'a best slower than bronze still chases bronze');
assert.equal(chased({ own: own(120) }), 'medal:silver:112.5', 'bronze won: silver is next');
assert.equal(chased({ own: own(125) }), 'medal:silver:112.5', 'a tie wins the medal');
assert.equal(chased({ own: own(103) }), 'medal:gold:100', 'silver won: gold is next');
assert.equal(chased({ own: own(99) }), 'best::99', 'gold beaten: chase your own best');
assert.equal(chased({ savedMedal: 'silver' }), 'medal:gold:100', 'a saved medal counts when the saved run is gone');
assert.equal(chased({ savedMedal: 'gold' }), 'medal:gold:100', 'gold saved, no run saved: gold again');
assert.equal(chased({ own: own(130), savedMedal: 'bronze' }), 'medal:silver:112.5', 'the saved medal is not asked for twice');
assert.equal(chased({ own: own(104), savedMedal: 'gold' }), 'best::104', 'every medal won: your own best');
assert.equal(chased({ own: own(105), savedMedal: 'nonsense' }), 'medal:gold:100', 'a bad saved medal is no medal');
assert.equal(pickTarget({ own: null, staff: null }), null, 'no staff ghosts and no best: nothing, as before');
assert.equal(pickTarget({ own: own(50), staff: null }).kind, 'best', 'no staff ghosts: your best, as before');
assert.equal(pickTarget({ own: own(99), staff }).ghost.time, 99);
assert.equal(pickTarget({ staff }).ghost, staff.bronze);
assert.equal(targetLabel(pickTarget({ staff })), 'vs bronze 2:05.0');
assert.equal(targetLabel(pickTarget({ own: own(59.96), staff })), 'vs your best 1:00.0', 'rounds up into the next minute');
assert.equal(targetLabel(null), '');
console.log('PASS: staff ghost files, the cells that have them, and the selection rule');

// ── What a finish earns ──────────────────────────────────────────────────
assert.equal(medalForTime(staff, 130), null);
assert.equal(medalForTime(staff, 125), 'bronze');
assert.equal(medalForTime(staff, 112.51), 'bronze');
assert.equal(medalForTime(staff, 100.5), 'silver');
assert.equal(medalForTime(staff, 100), 'gold');
assert.equal(medalForTime(null, 100), null);
assert.equal(betterMedal('gold', 'bronze'), 'gold');
assert.equal(betterMedal(null, 'bronze'), 'bronze');
assert.equal(betterMedal('bronze', 'silver'), 'silver');
assert.equal(betterMedal(undefined, undefined), null);
assert.deepEqual(timeTrialOutcome({ staff, time: 130 }), { bestMedal: null, medal: null, next: { kind: 'medal', medal: 'bronze', time: 125 } });
assert.deepEqual(timeTrialOutcome({ staff, time: 120 }), { bestMedal: 'bronze', medal: 'bronze', next: { kind: 'medal', medal: 'silver', time: 112.5 } });
assert.deepEqual(timeTrialOutcome({ ownTime: 104, savedMedal: 'silver', staff, time: 118 }), {
  bestMedal: 'silver', medal: 'bronze', next: { kind: 'medal', medal: 'gold', time: 100 },
});
assert.deepEqual(timeTrialOutcome({ ownTime: 104, savedMedal: 'silver', staff, time: 98 }), {
  bestMedal: 'gold', medal: 'gold', next: { kind: 'best', medal: null, time: 98 },
});
assert.deepEqual(timeTrialOutcome({ staff: null, time: 98 }), { bestMedal: null, medal: null, next: null });
console.log('PASS: medal for a time, best medal, and the next target after a finish');

// ── Medal persistence (kartLocalStore, the backed-up 'cc-kart-results') ──
const storage = new Map();
globalThis.window = { localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) } };
// An entry saved by a version with no medals, plus a field this version does
// not know: both survive.
storage.set('cc-kart-results', JSON.stringify({
  test: { bestLap: 30, bestPlace: 2, bestTime: 118, podiums: 3, runs: 5, wins: 1, marker: 'kept' },
}));
assert.equal(readTimeTrialMedal('test'), null, 'an older save has no medal');
recordRaceFinish({ trackKey: 'test', time: 121, timeTrial: true, medal: null });
assert.equal(readTimeTrialMedal('test'), null, 'a run with no medal saves none');
assert.equal('medal' in readRaceResults().test, false);
recordRaceFinish({ trackKey: 'test', time: 110, timeTrial: true, medal: 'bronze' });
assert.equal(readTimeTrialMedal('test'), 'bronze');
recordRaceFinish({ trackKey: 'test', time: 101, timeTrial: true, medal: 'silver' });
assert.equal(readTimeTrialMedal('test'), 'silver', 'a better medal replaces it');
recordRaceFinish({ trackKey: 'test', time: 119, timeTrial: true, medal: null });
recordRaceFinish({ trackKey: 'test', time: 112, timeTrial: true, medal: 'bronze' });
assert.equal(readTimeTrialMedal('test'), 'silver', 'a worse run never takes a medal away');
recordRaceFinish({ trackKey: 'test', time: 90, timeTrial: true, medal: 'platinum' });
assert.equal(readTimeTrialMedal('test'), 'silver', 'an unknown medal is ignored');
assert.deepEqual(readRaceResults().test, {
  bestLap: 30, bestPlace: 2, bestTime: 90, podiums: 3, runs: 5, wins: 1, marker: 'kept', medal: 'silver',
}, 'everything saved before is still there');
// A normal race on the same record leaves the medal alone.
recordRaceFinish({ trackKey: 'test', time: 95, place: 1 });
assert.equal(readTimeTrialMedal('test'), 'silver');
assert.equal(readRaceResults().test.runs, 6);
// Per record key: mirror and Classic cells do not share a medal.
recordRaceFinish({ trackKey: 'test', time: 100, timeTrial: true, medal: 'gold', mirror: true });
assert.equal(readTimeTrialMedal(raceRecordKey('test', { mirror: true })), 'gold');
assert.equal(readTimeTrialMedal('test'), 'silver');
assert.equal(readTimeTrialMedal(raceRecordKey('test', { classKey: '150cc', handling: 'mix' })), null);
assert.equal(readTimeTrialMedal(raceRecordKey('test', { classKey: '150cc', handling: 'assisted' })), 'silver', 'Assisted is one record in every class');
// A corrupted medal in storage reads as none and is cleaned on the next save.
storage.set('cc-kart-results', JSON.stringify({ test: { bestTime: 100, medal: 7 } }));
assert.equal(readTimeTrialMedal('test'), null);
recordRaceFinish({ trackKey: 'test', time: 99, timeTrial: true, medal: null });
assert.equal('medal' in readRaceResults().test, false);
console.log('PASS: best medal saved per record key; older saves, unknown fields and normal races untouched');
