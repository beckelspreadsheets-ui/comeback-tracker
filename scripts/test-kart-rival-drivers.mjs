// Rival drivers (src/game/race/rivalDrivers.js): seeded, pace-neutral,
// believable. Runs the shipped sim in node; no browser.
import assert from 'node:assert/strict';
import {
  cornerWeightAt,
  createRivalDrivers,
  DRIVER_FEEL,
  hash01,
  mistakeRateFor,
  paceFor,
  RIVAL_TRAITS,
  rivalItemIntent,
  rivalSeedFor,
  trackProfileFor,
} from '../src/game/race/rivalDrivers.js';
import { createRivalRacers, RIVAL_PERSONALITIES, updateRivalRacers } from '../src/game/race/rivalRacers.js';
import { RACE_CLASSES } from '../src/game/race/raceClasses.js';
import { raceField, SEATS, trackModelFor } from './rival-field-sim.mjs';

const NAMES = SEATS.map((seat) => seat.name);
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const TRACKS = ['comeback-city', 'penguin-village', 'satoshi-summit'];

// A track nobody authored: a rounded rectangle, two long straights, two short
// ones, four corners of radius 110. Nothing in the module may need a track it
// has heard of.
const OVAL_LENGTH = 6000;
const ovalCurvature = (progress) => {
  const p = ((progress % 1) + 1) % 1;
  const inCorner = (p > 0.2 && p < 0.25) || (p > 0.45 && p < 0.5) || (p > 0.7 && p < 0.75) || p > 0.95;
  return inCorner ? 1 / 110 : 0;
};

// ---- Every seat has a driver, and every driver is a different one ----------
NAMES.forEach((name) => assert.ok(RIVAL_TRAITS[name], `${name} has traits`));
// Seats with no entry of their own (the two reserve seats, any new character)
// still get a driver: the metronome's.
assert.deepEqual(createRivalDrivers(['Red Line', 'Somebody New'], 1).map((driver) => driver.traits), [RIVAL_TRAITS['Green Line'], RIVAL_TRAITS['Green Line']]);
assert.ok(Object.keys(RIVAL_TRAITS).every((name) => RIVAL_PERSONALITIES[name]), 'every driver belongs to a seat');
assert.equal(new Set(NAMES.map((name) => JSON.stringify(RIVAL_TRAITS[name]))).size, NAMES.length, 'no two drivers alike');
assert.ok(RIVAL_TRAITS['Blue Speed'].bias > 0 && RIVAL_TRAITS['Purple Lab'].bias < 0, 'a straight-line driver and a cornerer');
Object.values(RIVAL_TRAITS).forEach((traits) => assert.ok(traits.aim >= 0.1, 'nobody throws with perfect aim'));

// ---- Seeded: one seed is one race -------------------------------------------
assert.deepEqual(createRivalDrivers(NAMES, 42), createRivalDrivers(NAMES, 42), 'same seed, same drivers');
assert.notDeepEqual(createRivalDrivers(NAMES, 42), createRivalDrivers(NAMES, 43), 'another seed, another day');
assert.equal(hash01(7, 1, 2, 3), hash01(7, 1, 2, 3));
{
  // The hash is flat enough to set a rate with.
  let low = 0;
  let total = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    for (let a = 0; a < 5; a += 1) {
      for (let b = 0; b < 12; b += 1) {
        total += 1;
        if (hash01(seed, a * 16 + 2, b, 3) < 0.05) low += 1;
      }
    }
  }
  assert.ok(Math.abs(low / total - 0.05) < 0.01, `hash01 under 0.05 about 5% of the time, got ${(low / total).toFixed(4)}`);
}
assert.equal(rivalSeedFor('penguin-village'), rivalSeedFor('penguin-village'), 'the track names its own default seed');
assert.notEqual(rivalSeedFor('penguin-village'), rivalSeedFor('comeback-city'));
assert.ok(createRivalRacers(SEATS).every((rival) => rival.driver === null), 'no seed, no drivers: the plain sim');
assert.ok(createRivalRacers(SEATS, { seed: 3 }).every((rival) => rival.driver), 'a seed seats a driver in every kart');

// ---- Form is zero-sum across the field, and small ---------------------------
for (let seed = 1; seed <= 200; seed += 1) {
  const drivers = createRivalDrivers(NAMES, seed);
  assert.ok(Math.abs(drivers.reduce((sum, driver) => sum + driver.form, 0)) < 1e-12, `seed ${seed}: form sums to zero`);
  drivers.forEach((driver) => assert.ok(Math.abs(driver.form) <= DRIVER_FEEL.form * 2.5, 'form stays small'));
  // One home lane each, spread across the road and off the walls.
  const homes = drivers.map((driver) => driver.home).sort((a, b) => a - b);
  for (let i = 1; i < homes.length; i += 1) assert.ok(homes[i] - homes[i - 1] > 0.2, 'home lanes a kart apart');
  assert.ok(homes[0] >= -0.46 && homes[homes.length - 1] <= 0.46);
}

// ---- Straight/corner offsets sum to zero over a lap, on ANY track -----------
const profilesToCheck = [
  ...TRACKS.map((key) => {
    const model = trackModelFor(key);
    return [key, trackProfileFor(model.curvatureAt, model.sampler.length)];
  }),
  ['an unauthored oval', trackProfileFor(ovalCurvature, OVAL_LENGTH)],
];
profilesToCheck.forEach(([label, profile]) => {
  assert.ok(profile.share > 0.1 && profile.share < 0.6, `${label}: has both straights and corners (share ${profile.share.toFixed(2)})`);
  assert.ok(profile.zones.length >= 3, `${label}: has corners to make mistakes in (${profile.zones.length})`);
  createRivalDrivers(Object.keys(RIVAL_TRAITS), 5).forEach((driver, index) => {
    const steps = 7200;
    let sum = 0;
    let fastest = -Infinity;
    let slowest = Infinity;
    // Class errors 0: no mistake credit in the number, just form and offset.
    for (let i = 0; i < steps; i += 1) {
      const pace = paceFor(driver, profile, i / steps, 0, 50) / (1 + driver.form);
      sum += pace - 1;
      fastest = Math.max(fastest, pace);
      slowest = Math.min(slowest, pace);
    }
    assert.ok(Math.abs(sum / steps) < 2e-4, `${label}, driver ${index}: offsets average ${(sum / steps).toExponential(2)} over a lap`);
    assert.ok(fastest - slowest <= Math.abs(driver.traits.bias) + 1e-9, 'offset never wider than the trait');
  });
});
{
  // Degenerate roads still give a usable profile: no corners, or all corner.
  const flat = trackProfileFor(() => 0, 5000);
  assert.equal(flat.zones.length, 0);
  assert.ok(Number.isFinite(flat.share) && Number.isFinite(cornerWeightAt(flat, 0.37)));
  const ring = trackProfileFor(() => 0.004, 5000);
  assert.ok(Number.isFinite(ring.share) && ring.weight.every(Number.isFinite));
}

// ---- A field on the oval: mistakes at the stated rate, and never a bug ------
const ovalRace = ({ cc, laps, seed }) => {
  const raceClass = RACE_CLASSES.find((entry) => entry.key === cc);
  const field = createRivalRacers(SEATS, { gridProgress: 0, seed });
  const dt = 1 / 60;
  const mistakeFrames = field.map(() => 0);
  let worstLaneStep = 0;
  let slowestInMistake = Infinity;
  // Contact still spins karts (that is rivalRacers' business, and a spin is
  // not a mistake); speeds are only judged well clear of one.
  const sinceSpin = field.map(() => 99);
  let time = 0;
  while (field.some((rival) => rival.lap <= laps) && time < laps * 60) {
    const before = field.map((rival) => ({ lane: rival.lane, progress: rival.progress, speed: rival.speed }));
    updateRivalRacers(field, {
      boostPads: [],
      boostSpeed: 300,
      catchUp: raceClass.catchUp,
      cornerPushFor: () => 0,
      curvatureAt: ovalCurvature,
      dt,
      finalLap: false,
      laneScale: 26,
      maxSpeed: 228,
      // Parked a long way back: no pressure, no passing, a steady band.
      player: { airborne: false, lane: 0, progress: 0, speed: 0, spinning: false, total: -50 },
      raceLaps: laps,
      raceTime: time,
      rivalErrors: raceClass.rivalErrors,
      rivalPace: raceClass.rivalPace,
      trackLength: OVAL_LENGTH,
      wallLane: 0.95,
    });
    field.forEach((rival, index) => {
      const moved = (((rival.progress - before[index].progress) % 1) + 1) % 1;
      assert.ok(moved > 0 && moved < 0.002, 'always moving forward, never jumping');
      sinceSpin[index] = rival.spinTimer > 0 || rival.bumpCooldown > 0 ? 0 : sinceSpin[index] + dt;
      // Outside a contact shove (which is an impulse by design), a frame is
      // steering plus at most the push-apart: no driver move is a jump.
      if (sinceSpin[index] > 0) worstLaneStep = Math.max(worstLaneStep, Math.abs(rival.lane - before[index].lane));
      if (rival.driver.mistake?.waitFor === null) {
        mistakeFrames[index] += 1;
        if (time > 8 && sinceSpin[index] > 3) slowestInMistake = Math.min(slowestInMistake, rival.speed);
      }
    });
    time += dt;
  }
  return { field, mistakeFrames, slowestInMistake, worstLaneStep };
};
const perLapByClass = {};
for (const cc of ['50cc', '100cc', '150cc']) {
  const raceClass = RACE_CLASSES.find((entry) => entry.key === cc);
  const laps = 40;
  const counts = NAMES.map(() => 0);
  let slowest = Infinity;
  let worstStep = 0;
  const seeds = [1, 2, 3, 4, 5, 6];
  seeds.forEach((seed) => {
    const run = ovalRace({ cc, laps, seed });
    run.field.forEach((rival, index) => {
      counts[index] += rival.driver.mistakes;
    });
    slowest = Math.min(slowest, run.slowestInMistake);
    worstStep = Math.max(worstStep, run.worstLaneStep);
  });
  const perLap = counts.map((count) => count / (laps * seeds.length));
  perLapByClass[cc] = mean(perLap);
  NAMES.forEach((name, index) => {
    const expected = mistakeRateFor(RIVAL_TRAITS[name], raceClass.rivalErrors);
    assert.ok(
      perLap[index] > expected * 0.6 && perLap[index] < expected * 1.4,
      `${cc} ${name}: ${perLap[index].toFixed(3)} mistakes a lap, stated ${expected.toFixed(3)}`
    );
    // Low: the busiest driver at the sloppiest class still errs less than
    // once a lap.
    assert.ok(perLap[index] < 1, `${cc} ${name}: under one mistake a lap`);
  });
  // A mistake is a lift, not a stop: the kart keeps most of its speed.
  assert.ok(slowest > 228 * raceClass.rivalPace * 0.7, `${cc}: slowest speed in a mistake ${slowest.toFixed(0)}`);
  // And no kart ever jumps sideways: a frame moves it a few hundredths of a lane.
  assert.ok(worstStep < 0.06, `${cc}: largest one-frame lane move ${worstStep.toFixed(4)}`);
}
assert.ok(perLapByClass['50cc'] > perLapByClass['100cc'] && perLapByClass['100cc'] > perLapByClass['150cc'], 'more mistakes at lower classes');
{
  const purple = mistakeRateFor(RIVAL_TRAITS['Purple Lab']);
  const green = mistakeRateFor(RIVAL_TRAITS['Green Line']);
  assert.ok(purple > green * 3, 'the erratic one errs far more than the metronome');
}
assert.ok(Math.max(DRIVER_FEEL.deepLift, DRIVER_FEEL.wideLift, DRIVER_FEEL.bobbleLift) <= 0.25, 'no mistake lifts more than a quarter');

// ---- Passing and defending ---------------------------------------------------
const duel = ({ frames, playerAt, playerLane, playerSpeed, rivalName = 'Green Line', rivalSpeed }) => {
  const field = createRivalRacers([{ lane: 0, name: rivalName }], { gridProgress: 0.1, seed: 9 });
  const rival = field[0];
  rival.progress = 0.1;
  rival.speed = rivalSpeed;
  let playerProgress = 0.1 + playerAt / OVAL_LENGTH;
  let contact = false;
  const lanes = [];
  for (let i = 0; i < frames; i += 1) {
    const result = updateRivalRacers(field, {
      boostPads: [],
      boostSpeed: 300,
      cornerPushFor: () => 0,
      curvatureAt: () => 0,
      dt: 1 / 60,
      finalLap: false,
      laneScale: 26,
      maxSpeed: rivalSpeed / RIVAL_PERSONALITIES[rivalName].pace,
      player: { airborne: false, lane: playerLane, progress: playerProgress, speed: playerSpeed, spinning: false, total: playerProgress },
      raceTime: i / 60,
      trackLength: OVAL_LENGTH,
      wallLane: 0.95,
    });
    if (result.playerBump) contact = true;
    playerProgress += playerSpeed / OVAL_LENGTH / 60;
    lanes.push(rival.lane);
  }
  return { contact, lanes, rival, gap: (playerProgress - rival.progress) * OVAL_LENGTH };
};
{
  // A much slower player 80 units up the road, same lane: the rival goes round.
  const pass = duel({ frames: 420, playerAt: 80, playerLane: 0, playerSpeed: 150, rivalSpeed: 215 });
  assert.equal(pass.contact, false, 'passes without touching');
  assert.ok(pass.gap < -20, `ends up ahead (player ${pass.gap.toFixed(0)} units behind... or ahead)`);
  assert.ok(Math.max(...pass.lanes.map(Math.abs)) > 0.3, 'pulled out of line to do it');
  // The same driver with nobody in the way stays on their own line.
  const clear = duel({ frames: 420, playerAt: 80, playerLane: 0.8, playerSpeed: 150, rivalSpeed: 215 });
  assert.ok(Math.max(...clear.lanes.map((lane) => Math.abs(lane - clear.lanes[0]))) < 0.2, 'no move when the road is clear');
}
{
  // Player 15 units behind at matched speed, half a lane across: a defender
  // covers part of it, never more than the cap, and Orange Muscle (who has his
  // own lane hunt) is handled by rivalRacers, not here.
  const hold = duel({ frames: 240, playerAt: -15, playerLane: 0.5, playerSpeed: 215, rivalName: 'Blue Speed', rivalSpeed: 215 });
  const moved = hold.rival.driver.offset;
  assert.ok(moved > 0.05 && moved <= DRIVER_FEEL.defendMaxLane + 1e-9, `covers toward the player, capped (${moved.toFixed(3)})`);
  // Alongside (inside the minimum) there is no squeeze.
  const beside = duel({ frames: 20, playerAt: -4, playerLane: 0.5, playerSpeed: 215, rivalName: 'Blue Speed', rivalSpeed: 215 });
  assert.ok(Math.abs(beside.rival.driver.offset) < 1e-9, 'leaves room once the player is alongside');
}

// ---- Slipstream: the player's rule, for the rivals --------------------------
{
  // 55 units behind a kart at matched speed, in line: the tow charges, fires
  // once, and the cooldown keeps it from chaining.
  const towed = duel({ frames: 60 * 4, playerAt: 55, playerLane: 0, playerSpeed: 215, rivalSpeed: 215 });
  assert.equal(towed.rival.driver.tows, 1, 'one slingshot from a held tow');
  const early = duel({ frames: 60, playerAt: 55, playerLane: 0, playerSpeed: 215, rivalSpeed: 215 });
  assert.equal(early.rival.driver.tows, 0, `not before the ${DRIVER_FEEL.draftChargeSeconds} s charge`);
  // A lane across there is no tow at all.
  const beside = duel({ frames: 60 * 4, playerAt: 55, playerLane: 0.7, playerSpeed: 215, rivalSpeed: 215 });
  assert.equal(beside.rival.driver.tows, 0, 'no tow out of line');
}

// ---- Items with intent -------------------------------------------------------
{
  const flat = trackProfileFor(() => 0, OVAL_LENGTH);
  const setup = (playerGapUnits, playerLane = 0) => {
    const field = createRivalRacers([{ lane: 0, name: 'Green Line' }], { gridProgress: 0.3, seed: 4 });
    const rival = field[0];
    const ctx = {
      dt: 1 / 60,
      maxSpeed: 228,
      player: { lane: playerLane, total: rival.progress + playerGapUnits / OVAL_LENGTH },
      trackLength: OVAL_LENGTH,
    };
    return { ctx, field, rival };
  };
  const waitFor = (state, granted, seconds) => {
    let intent = rivalItemIntent(state.rival, 0, state.field, state.ctx, granted, flat);
    let frames = 1;
    while (!intent && frames < seconds * 60) {
      intent = rivalItemIntent(state.rival, 0, state.field, state.ctx, null, flat);
      frames += 1;
    }
    return { intent, seconds: frames / 60 };
  };
  // Leading with nobody near: the defensive item stays in the pocket.
  const leader = setup(-400);
  assert.equal(waitFor(leader, 'fishbone', 30).intent, null, 'a clear leader holds the item');
  // Someone arrives behind, in line: it is dropped, after a reaction time.
  leader.ctx.player.total = leader.rival.progress - 50 / OVAL_LENGTH;
  const dropped = waitFor(leader, null, 5);
  assert.deepEqual(dropped.intent, { drop: true }, 'drops it on the kart behind');
  assert.ok(dropped.seconds >= 0.3 && dropped.seconds <= 0.85, `after a human reaction time (${dropped.seconds.toFixed(2)} s)`);
  // A kart ahead in range and in line: thrown, with the driver's aim error.
  const hunter = setup(45);
  const thrown = waitFor(hunter, 'fishbone', 5);
  assert.ok(thrown.intent && 'throwLane' in thrown.intent, 'throws at the kart ahead');
  assert.ok(thrown.seconds >= 0.3, 'not on the frame it was handed over');
  assert.ok(Math.abs(thrown.intent.throwLane - hunter.rival.lane) <= RIVAL_TRAITS['Green Line'].aim + 1e-9, 'aim error within the trait');
  // Ahead but a lane away: no shot. Chasing with no shot, it is used in the end.
  const wide = setup(45, 0.6);
  assert.equal(waitFor(wide, 'fishbone', DRIVER_FEEL.holdSeconds - 1).intent, null, 'no throw without a line');
  assert.ok(waitFor(wide, null, 3).intent, 'a chaser does not sit on it for ever');
  // Cocoa: used on a straight with someone to chase, not the instant it lands
  // in a corner.
  const corner = trackProfileFor(ovalCurvature, OVAL_LENGTH);
  const boosted = setup(60);
  boosted.rival.progress = 0.22; // mid-corner on the oval
  boosted.ctx.player.total = 0.22 + 60 / OVAL_LENGTH;
  assert.equal(rivalItemIntent(boosted.rival, 0, boosted.field, boosted.ctx, 'cocoa', corner), null, 'no boost mid-corner');
  boosted.rival.progress = 0.3;
  boosted.ctx.player.total = 0.3 + 60 / OVAL_LENGTH;
  assert.deepEqual(rivalItemIntent(boosted.rival, 0, boosted.field, boosted.ctx, null, corner), { boost: true }, 'boosts on the straight');
}

// ---- Whole races on the real tracks -----------------------------------------
{
  const first = raceField({ cc: '100cc', seed: 11, track: 'penguin-village' });
  const again = raceField({ cc: '100cc', seed: 11, track: 'penguin-village' });
  assert.deepEqual(first, again, 'same seed, same race, to the frame');
  const orders = new Set();
  let before = 0;
  let after = 0;
  let clips = 0;
  let spread = 0;
  let races = 0;
  for (const track of TRACKS) {
    // No items and the pace car parked: nothing but the drivers differs.
    before += raceField({ cc: '100cc', items: false, playerPace: 0.5, track }).meanRivalTime;
    for (let seed = 1; seed <= 4; seed += 1) {
      const quiet = raceField({ cc: '100cc', items: false, playerPace: 0.5, seed, track });
      after += quiet.meanRivalTime / 4;
      const race = raceField({ cc: '100cc', playerPace: 1.08, seed, track });
      orders.add(race.rivalOrder.join('>'));
      clips += race.clipFrames;
      spread += race.laneSpread;
      races += 1;
    }
  }
  // Difficulty: the field's mean race time moves by well under the 1% the
  // class pace tables are stepped in. (Measured over 24 seeds a track it is
  // about +0.25% here, alone on the road, and about -0.3% in traffic with
  // items, where spread-out karts spin each other less.)
  const shift = after / before - 1;
  assert.ok(Math.abs(shift) < 0.006, `field pace with drivers within 0.6% of without (${(shift * 100).toFixed(3)}%)`);
  assert.ok(orders.size >= 5, `the order at the flag varies with the seed (${orders.size} orders in ${races} races)`);
  // Rivals spread across the road on the straights instead of queueing...
  assert.ok(spread / races > 0.18, `mean lane spread on straights ${(spread / races).toFixed(3)}`);
  // ...and are not drawn inside each other (frames with two rivals closer
  // than half a kart both ways, out of ~8,500 a race).
  assert.ok(clips / races < 12, `overlap frames a race ${(clips / races).toFixed(1)}`);
}

process.stdout.write('rival drivers: seeded, pace-neutral, mistakes in bounds, items with intent -> PASS\n');
