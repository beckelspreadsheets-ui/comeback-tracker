// Rival DRIVERS: who is in each kart, on top of how fast the kart is.
//
// rivalRacers.js gives every seat a pace, a braking distance and a race arc.
// That makes five karts that differ by one number each, and they raced as a
// queue on one line. This module adds the driver: where on the lap each one
// is strong, which piece of road they like, how they pass and defend, the
// mistakes they make, and when they choose to use an item.
//
// Three rules hold all of it together:
//
//   1. SEEDED. Everything that varies comes from hash01(seed, ...), never
//      Math.random, so one seed is one race and the gates can repeat it.
//   2. PACE-NEUTRAL. Every offset here is built to average out: the straight
//      and corner offsets cancel over a lap of whatever track is loaded, the
//      per-race form cancels across the field, the lap form cancels over the
//      race, and the time the mistakes cost is paid back as a small steady
//      pace credit. The class pace tables (raceClasses.js, CLASSIC_RIVALS)
//      were tuned by racing; this must not move them. The one thing here
//      that is not zero-sum by construction is the slipstream (the player's
//      own rule, handed to the rivals): it moves karts past each other, and
//      the field's mean race time measured with it on is within 0.3% of
//      without (npm run probe:rivals), because the bands in rivalRacers.js
//      set the field's pace, not the tow.
//   3. NO TRACK TABLES. Straights and corners are read off the loaded track's
//      own curvature (trackProfileFor), so a new track needs nothing here.
//
// A field made without a seed has no drivers and runs exactly the old sim.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap01 = (value) => ((value % 1) + 1) % 1;

// 0..1 from a seed and up to three integers. Avalanche-mixed, so nearby
// inputs (rival 0 and 1, lap 1 and 2) do not give nearby outputs.
export const hash01 = (seed, a = 0, b = 0, c = 0) => {
  let h =
    ((seed | 0) ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// bias     straight-line pace against corner pace. +0.05 is "quick on the
//          straights, careful in the corners"; negative is the cornerer.
//          Zero-sum over a lap (see paceFor).
// depth    how far inside the apex they cut (scales the sim's 0.55 lane).
// setup    how wide they open a corner before turning in, in lanes.
// errors   mistake rate against the class's base rate.
// nerve    how easily the player on their bumper rattles them.
// defend   how far they move to cover the player's line (0 = holds their own).
// passAt   world units behind a slower kart at which they pull out.
// form     how much their pace moves from one race to the next.
// aim      lane error on a thrown snowball. Nobody gets 0.
export const RIVAL_TRAITS = {
  // Front-runner: fast in a straight line, tidy and early on the brakes,
  // covers the inside when you arrive, rarely puts a wheel wrong.
  'Blue Speed': { aim: 0.1, bias: 0.05, defend: 0.7, depth: 0.95, errors: 0.6, form: 1.2, nerve: 0.5, passAt: 30, setup: 0.34 },
  // Late braker: dives to the apex from nowhere, gains in the corners, gives
  // it back on the straights, and overcooks one more often than anyone.
  'Purple Lab': { aim: 0.2, bias: -0.06, defend: 0.35, depth: 1.2, errors: 1.6, form: 1.4, nerve: 1.2, passAt: 20, setup: 0.08 },
  // The bruiser: straight-line grunt, passes late and close. His defending is
  // the lane hunt rivalRacers already gives him (bumper), so none here.
  'Orange Muscle': { aim: 0.14, bias: 0.035, defend: 0, depth: 1, errors: 1.1, form: 1, nerve: 0.6, passAt: 18, setup: 0.2 },
  // The metronome: no strong suit, the same lap every lap, almost no errors.
  'Green Line': { aim: 0.1, bias: 0, defend: 0.5, depth: 1, errors: 0.35, form: 0.3, nerve: 0.4, passAt: 32, setup: 0.3 },
  // Slow starter who comes on late (his arc): good through the corners, and
  // the one who cracks when you sit on his bumper.
  'Gold Rush': { aim: 0.16, bias: -0.04, defend: 0.4, depth: 1.1, errors: 1, form: 1.2, nerve: 1.5, passAt: 26, setup: 0.25 },
  'Red Line': { aim: 0.18, bias: 0.025, defend: 0.6, depth: 1.05, errors: 1.4, form: 1.3, nerve: 0.9, passAt: 22, setup: 0.15 },
  'Silver Arrow': { aim: 0.1, bias: 0, defend: 0.45, depth: 1, errors: 0.3, form: 0.3, nerve: 0.3, passAt: 32, setup: 0.32 },
};
const DEFAULT_TRAITS = RIVAL_TRAITS['Green Line'];

export const DRIVER_FEEL = {
  // Half-width of the per-race form, before the trait: up to about three
  // seconds a race either way. Zero-sum across the field, so the class pace
  // (0.9 / 1.02 / 1.05) is where it was; what moves is who is quick today.
  form: 0.02,
  // And lap to lap inside one race (zero-sum over the race, see lapFormFor).
  lapForm: 0.008,
  // Mistakes per rival per lap at 100cc for a driver with errors 1. The class
  // scales it (RACE_CLASSES.rivalErrors: more at 50cc, fewer at 150cc).
  mistakesPerLap: 0.3,
  // What one mistake costs, for the pace credit. Measured with
  // scripts/rival-field-sim.mjs, not assumed.
  mistakeSeconds: 0.3,
  // A mistake lifts the throttle; it never parks the kart.
  deepLift: 0.2,
  wideLift: 0.14,
  bobbleLift: 0.1,
  deepLane: 0.45,
  wideLane: 0.55,
  mistakeCalm: 5, // seconds before the same driver can make another
  // The player has to sit this close, in line, for this long to rattle one.
  pressureUnits: 16,
  pressureLane: 0.35,
  pressureSeconds: 1.2,
  bobbleChance: 0.22,
  // Lanes a second the extra line offset (pass, defend) may move: a lane
  // change, not a twitch.
  offsetRate: 1.3,
  passClearUnits: 10, // sideways room wanted beside the kart being passed
  passLaneUnits: 9, // "in my way" = this close sideways
  defendMinUnits: 8, // closer than this the player is alongside: leave room
  defendMaxUnits: 24,
  defendMaxLane: 0.22, // never the whole road: under a kart's width
  lineLimit: 0.82, // drivers keep off the wall the sim clamps at
  homeWidth: 0.9, // home lanes are dealt across this much of the road
  // Slipstream, the player's numbers: the cone, the charge, the boost.
  draftMinUnits: 8,
  draftMaxUnits: 70,
  draftHalfWidthUnits: 7,
  draftMinSpeed: 150,
  draftChargeSeconds: 1.25,
  draftBoostSeconds: 0.8,
  draftCooldown: 5,
  // Items. A held item waits for a reason; a reason has to hold for the
  // driver's reaction time before they act on it.
  attackMinUnits: 12,
  attackMaxUnits: 80,
  attackLane: 0.28,
  coverMinUnits: 20,
  coverMaxUnits: 90,
  coverLane: 0.3,
  holdSeconds: 12, // then a driver who is not leading just uses it
  boostHoldSeconds: 7,
  boostChaseUnits: 90,
  boostFleeUnits: 30,
};

const smooth = (value) => value * value * (3 - 2 * value);

// The loaded track as a driver sees it: how much of a corner each point is
// (0 straight .. 1 corner), what share of the lap that adds up to, and where
// the corners start. Built from the track's own curvature, split at its own
// median and 80th percentile, so "straight" and "corner" exist on any track
// and no track needs an entry anywhere.
const PROFILE_SAMPLES = 360;
export const trackProfileFor = (curvatureAt, trackLength) => {
  const n = PROFILE_SAMPLES;
  const raw = [];
  for (let i = 0; i < n; i += 1) raw.push(curvatureAt(i / n) || 0);
  // The centreline spline throws one-sample spikes at its seams; a three-point
  // mean keeps them from reading as corners.
  const kappa = raw.map((value, i) => (raw[(i + n - 1) % n] + value + raw[(i + 1) % n]) / 3);
  const sorted = kappa.map(Math.abs).sort((a, b) => a - b);
  const low = Math.max(sorted[Math.floor(n * 0.5)], 0.0006);
  const high = Math.max(sorted[Math.floor(n * 0.8)], low * 1.5);
  const weight = kappa.map((value) => smooth(clamp((Math.abs(value) - low) / (high - low), 0, 1)));
  const share = weight.reduce((sum, value) => sum + value, 0) / n;
  // Corner zones: in above 0.6, out below 0.3, so one corner is one zone.
  const zones = [];
  let start = weight.findIndex((value) => value < 0.3);
  if (start < 0) start = 0;
  let open = null;
  for (let step = 0; step <= n; step += 1) {
    const i = (start + step) % n;
    if (!open && weight[i] > 0.6) open = { from: i, sign: 0, steps: 0 };
    if (open) {
      open.sign += kappa[i];
      open.steps += 1;
      if (weight[i] < 0.3 || step === n) {
        // The opportunity sits a short run before the corner, where a driver
        // commits to a braking point.
        zones.push({
          at: wrap01(open.from / n - 30 / Math.max(1, trackLength)),
          mid: wrap01((open.from + open.steps / 2) / n),
          sign: Math.sign(open.sign) || 1,
        });
        open = null;
      }
    }
  }
  return { share, weight, zones };
};

export const cornerWeightAt = (profile, progress) => {
  const n = profile.weight.length;
  const at = wrap01(progress) * n;
  const i = Math.floor(at) % n;
  const t = at - Math.floor(at);
  return profile.weight[i] * (1 - t) + profile.weight[(i + 1) % n] * t;
};

// One driver per seat for one race. `seed` picks the day: who is on form,
// which piece of road each one calls home, and the whole mistake schedule.
export const createRivalDrivers = (names, seed) => {
  const count = names.length;
  const raw = names.map((name, index) => {
    const traits = RIVAL_TRAITS[name] || DEFAULT_TRAITS;
    return (hash01(seed, index, 7) * 2 - 1) * DRIVER_FEEL.form * traits.form;
  });
  const mean = raw.reduce((sum, value) => sum + value, 0) / Math.max(1, count);
  // Home lanes: one slot each across the road, dealt by the seed.
  const order = names.map((_, index) => index).sort((a, b) => hash01(seed, a, 11) - hash01(seed, b, 11));
  return names.map((name, index) => ({
    aimTimer: 0,
    boost: -1, // seconds a cocoa has been held; -1 = none
    calm: 0,
    corner: -1,
    cover: null,
    draft: 0,
    draftCool: 0,
    tows: 0,
    // Zero-sum across the field: somebody's good day is somebody's bad one.
    form: raw[index] - mean,
    index,
    home: count > 1 ? (order.indexOf(index) / (count - 1) - 0.5) * DRIVER_FEEL.homeWidth : 0,
    item: -1, // seconds a bone/snowball has been held; -1 = none
    mistake: null,
    mistakes: 0,
    offset: 0,
    passHold: 0,
    passSide: 0,
    pressure: 0,
    rolls: 0,
    seed,
    traits: RIVAL_TRAITS[name] || DEFAULT_TRAITS,
  }));
};

// Expected mistakes per lap for this driver in this class.
export const mistakeRateFor = (traits, classErrors = 1) =>
  DRIVER_FEEL.mistakesPerLap * traits.errors * classErrors;

// A driver's good and bad laps: a seeded offset per lap that sums to zero
// over the race distance, so it reorders the laps and leaves the race time.
export const lapFormFor = (driver, lap, raceLaps = 3) => {
  if (lap < 1 || lap > raceLaps) return 0;
  const roll = (n) => hash01(driver.seed, driver.index, n, 23) * 2 - 1;
  let mean = 0;
  for (let n = 1; n <= raceLaps; n += 1) mean += roll(n) / raceLaps;
  return (roll(lap) - mean) * DRIVER_FEEL.lapForm * driver.traits.form;
};

// Steady pace multiplier: form, the straight/corner offset, and the credit
// that pays the mistakes back. The offset is bias * (share - weight): on a
// straight (weight 0) that is +bias*share, in a corner (weight 1) it is
// -bias*(1-share), and its mean over the lap is bias * (share - mean(weight))
// = 0 by the definition of share.
export const paceFor = (driver, profile, progress, classErrors, lapSeconds, lap = 0, raceLaps = 3) =>
  (1 + driver.form + lapFormFor(driver, lap, raceLaps)) *
  (1 + driver.traits.bias * (profile.share - cornerWeightAt(profile, progress))) *
  (1 + (mistakeRateFor(driver.traits, classErrors) * DRIVER_FEEL.mistakeSeconds) / Math.max(20, lapSeconds));

const crossed = (previous, now, mark) => {
  const moved = wrap01(now - previous);
  return moved < 0.2 && wrap01(mark - previous) <= moved && moved > 0;
};

// One frame of one driver. Returns what rivalRacers folds into its own
// numbers: a pace multiplier, a lift (mistakes), the lane to aim at before
// pads and hazards, and an extra lane offset (pass / defend / mistake).
const profiles = new WeakMap();
export const driveRival = (rival, index, field, ctx, kappaAhead) => {
  const driver = rival.driver;
  const { dt, laneScale, player, trackLength } = ctx;
  const { traits } = driver;
  let profile = profiles.get(field);
  if (!profile) {
    profile = trackProfileFor(ctx.curvatureAt, trackLength);
    profiles.set(field, profile);
  }
  const classErrors = ctx.rivalErrors ?? 1;
  const total = rival.lap - 1 + rival.progress;

  // ---- Mistakes -----------------------------------------------------------
  driver.calm = Math.max(0, driver.calm - dt);
  if (!driver.mistake && driver.calm <= 0 && !rival.air.airborne) {
    const zoneIndex = profile.zones.findIndex((zone) => crossed(rival.previousProgress, rival.progress, zone.at));
    if (zoneIndex >= 0) {
      const chance = Math.min(0.5, mistakeRateFor(traits, classErrors) / profile.zones.length);
      if (hash01(driver.seed, index * 16 + rival.lap, zoneIndex, 3) < chance) {
        const zone = profile.zones[zoneIndex];
        const deep = hash01(driver.seed, index * 16 + rival.lap, zoneIndex, 5) < 0.5;
        // Too late on the brakes runs deep at once; too greedy on the power
        // washes wide from the middle of the corner.
        driver.mistake = {
          kind: deep ? 'deep' : 'wide',
          lane: -zone.sign * (deep ? DRIVER_FEEL.deepLane : DRIVER_FEEL.wideLane),
          length: deep ? 1.3 : 1.2,
          lift: deep ? DRIVER_FEEL.deepLift : DRIVER_FEEL.wideLift,
          time: 0,
          waitFor: deep ? null : zone.mid,
        };
      }
    }
  }
  // Pressure: the player sitting on the bumper, in line, for a while.
  const playerBehind = (total - player.total) * trackLength;
  const pressed =
    playerBehind > 0 &&
    playerBehind < DRIVER_FEEL.pressureUnits &&
    Math.abs(player.lane - rival.lane) < DRIVER_FEEL.pressureLane;
  driver.pressure = pressed ? driver.pressure + dt : 0;
  if (driver.pressure >= DRIVER_FEEL.pressureSeconds) {
    driver.pressure = 0;
    driver.rolls += 1;
    if (
      !driver.mistake &&
      driver.calm <= 0 &&
      hash01(driver.seed, index, driver.rolls, 9) < DRIVER_FEEL.bobbleChance * traits.nerve * classErrors
    ) {
      driver.mistake = {
        kind: 'bobble',
        lane: (hash01(driver.seed, index, driver.rolls, 13) < 0.5 ? -1 : 1) * 0.1,
        length: 0.55,
        lift: DRIVER_FEEL.bobbleLift,
        time: 0,
        waitFor: null,
      };
      rival.wobbleTimer = 0.55;
    }
  }
  let lift = 1;
  let mistakeLane = 0;
  const mistake = driver.mistake;
  if (mistake) {
    if (mistake.waitFor !== null && wrap01(rival.progress - mistake.waitFor) < 0.5) mistake.waitFor = null;
    if (mistake.waitFor === null) {
      if (mistake.time === 0) driver.mistakes += 1;
      mistake.time += dt;
      const envelope = Math.sin(Math.PI * clamp(mistake.time / mistake.length, 0, 1));
      lift = 1 - mistake.lift * envelope;
      mistakeLane = mistake.lane * envelope;
      if (mistake.time >= mistake.length) {
        driver.mistake = null;
        driver.calm = DRIVER_FEEL.mistakeCalm;
      }
    }
  }

  // ---- Line ---------------------------------------------------------------
  // Home lane on the straights, the apex in the corner (how deep is theirs),
  // and a move to the outside first when a corner is coming and they are not
  // in one yet.
  const cornerNow = clamp(Math.abs(kappaAhead) * 90, 0, 1);
  const kappaFar = ctx.curvatureAt(rival.progress + 70 / trackLength);
  const cornerFar = clamp(Math.abs(kappaFar) * 90, 0, 1);
  const baseLane =
    clamp(kappaAhead * 90, -1, 1) * 0.55 * traits.depth +
    (1 - cornerNow) * (driver.home * (1 - cornerFar) - Math.sign(kappaFar) * traits.setup * cornerFar);

  // ---- Pass and defend ----------------------------------------------------
  // Pass: a slower kart close ahead and in the way. Pick a side once, hold it
  // until clear. Whoever it is, player or rival, gets the same treatment.
  let inDraft = false;
  let blocker = null;
  const blockerGap = traits.passAt;
  let nearest = Infinity;
  const look = (other, otherTotal) => {
    const gap = (otherTotal - total) * trackLength;
    if (
      gap > DRIVER_FEEL.draftMinUnits &&
      gap < DRIVER_FEEL.draftMaxUnits &&
      Math.abs(other.lane - rival.lane) * laneScale < DRIVER_FEEL.draftHalfWidthUnits
    ) {
      inDraft = true;
    }
    if (
      gap > 0 &&
      // Seen from further back the faster it is being caught: a lane change
      // takes most of a second, and arriving 60 units a second quicker with
      // the usual 20 units of warning is a ram, not a pass.
      gap < blockerGap + Math.max(0, rival.speed - other.speed) * 0.9 &&
      gap - Math.max(0, rival.speed - other.speed) * 0.9 < nearest &&
      // Once committed to a side the kart being passed stays "the blocker"
      // while it is beside them, or the driver would duck back in behind it
      // the moment the move opened a gap, and weave.
      Math.abs(other.lane - rival.lane) * laneScale <
        DRIVER_FEEL.passLaneUnits + (driver.passSide ? DRIVER_FEEL.passClearUnits : 0) &&
      rival.speed > other.speed - 6
    ) {
      blocker = other;
      nearest = gap - Math.max(0, rival.speed - other.speed) * 0.9;
    }
  };
  look(player, player.total);
  field.forEach((other) => {
    if (other !== rival && !other.air.airborne) look(other, other.lap - 1 + other.progress);
  });
  let want = 0;
  if (blocker) {
    if (!driver.passSide) {
      // Go for the wider side of the road; if they are in the middle, the
      // side this driver is already on.
      driver.passSide = blocker.lane > 0.12 ? -1 : blocker.lane < -0.12 ? 1 : rival.lane >= blocker.lane ? 1 : -1;
    }
    driver.passHold = 0.8;
    want =
      clamp(
        blocker.lane + (driver.passSide * DRIVER_FEEL.passClearUnits) / laneScale,
        -DRIVER_FEEL.lineLimit,
        DRIVER_FEEL.lineLimit
      ) - baseLane;
  } else {
    driver.passHold = Math.max(0, driver.passHold - dt);
    if (driver.passHold <= 0) driver.passSide = 0;
    // Defend: the player arriving from behind on a straight. ONE partial move
    // toward the line they arrived on, capped under a kart's width, then the
    // driver holds it: no following the player across the road, and nothing
    // at all once they are alongside or coming too fast to react to. Go the
    // other way and the door is open.
    if (
      traits.defend &&
      playerBehind > DRIVER_FEEL.defendMinUnits &&
      playerBehind < DRIVER_FEEL.defendMaxUnits &&
      player.speed - rival.speed < 30 &&
      !player.airborne
    ) {
      if (driver.cover === null && cornerNow < 0.5) {
        driver.cover = clamp((player.lane - baseLane) * traits.defend * 0.6, -DRIVER_FEEL.defendMaxLane, DRIVER_FEEL.defendMaxLane);
      }
      want = driver.cover || 0;
    } else if (playerBehind < 0 || playerBehind > DRIVER_FEEL.defendMaxUnits * 2) {
      driver.cover = null; // the encounter is over; the next one gets its own move
    }
  }
  // Slipstream: the player's own rule (SLIPSTREAM in the race file), given to
  // the rivals. Sit in a kart's tow long enough and it slingshots; then the
  // pass above takes over. A cooldown keeps a queue from chaining tows.
  driver.draftCool = Math.max(0, driver.draftCool - dt);
  driver.draft =
    inDraft && rival.speed > DRIVER_FEEL.draftMinSpeed ? driver.draft + dt : Math.max(0, driver.draft - dt * 2.5);
  let tow = 0;
  if (driver.draft >= DRIVER_FEEL.draftChargeSeconds && driver.draftCool <= 0) {
    driver.draft = 0;
    driver.draftCool = DRIVER_FEEL.draftCooldown;
    driver.tows += 1;
    tow = DRIVER_FEEL.draftBoostSeconds;
  }
  const step = DRIVER_FEEL.offsetRate * dt;
  driver.offset += clamp(want - driver.offset, -step, step);

  return {
    baseLane,
    cornerNow,
    lift,
    offset: driver.offset + mistakeLane,
    pace: paceFor(
      driver,
      profile,
      rival.progress,
      classErrors,
      trackLength / Math.max(60, ctx.maxSpeed * (ctx.rivalPace ?? 1)),
      rival.lap,
      ctx.raceLaps || 3
    ),
    profile,
    tow,
  };
};

// Items with intent. rivalRacers calls this every frame with what the gate
// just handed the driver (the old sim's 'fishbone' / 'cocoa' / null); the
// driver pockets it and this returns what to do NOW:
//   { boost } | { throwLane } | { drop } | null
// Everything it looks at is a kart within sight on the road. Aim is the
// driver's own lane plus their error; a reason has to hold for their reaction
// time before they act.
export const rivalItemIntent = (rival, index, field, ctx, granted, profile) => {
  const driver = rival.driver;
  const { dt, player, trackLength } = ctx;
  if (granted === 'fishbone' && driver.item < 0) driver.item = 0;
  if (granted === 'cocoa' && driver.boost < 0) driver.boost = 0;
  if (driver.item < 0 && driver.boost < 0) return null;

  const total = rival.lap - 1 + rival.progress;
  let ahead = Infinity; // nearest kart ahead, world units
  let aheadLane = 0;
  let behind = Infinity;
  let behindLane = 0;
  const see = (lane, otherTotal) => {
    const gap = (otherTotal - total) * trackLength;
    if (gap > 0 && gap < ahead) {
      ahead = gap;
      aheadLane = lane;
    } else if (gap < 0 && -gap < behind) {
      behind = -gap;
      behindLane = lane;
    }
  };
  see(player.lane, player.total);
  field.forEach((other) => {
    if (other !== rival) see(other.lane, other.lap - 1 + other.progress);
  });

  if (driver.boost >= 0) {
    driver.boost += dt;
    // On a straight with more straight to come, and for a reason: someone to
    // catch, someone to drop, or it has simply been held long enough.
    const straight =
      cornerWeightAt(profile, rival.progress) < 0.4 && cornerWeightAt(profile, rival.progress + 70 / trackLength) < 0.4;
    if (
      straight &&
      (ahead < DRIVER_FEEL.boostChaseUnits || behind < DRIVER_FEEL.boostFleeUnits || driver.boost > DRIVER_FEEL.boostHoldSeconds)
    ) {
      driver.boost = -1;
      return { boost: true };
    }
  }

  if (driver.item >= 0) {
    driver.item += dt;
    const attack =
      ahead > DRIVER_FEEL.attackMinUnits &&
      ahead < DRIVER_FEEL.attackMaxUnits &&
      Math.abs(aheadLane - rival.lane) < DRIVER_FEEL.attackLane;
    const cover =
      !attack &&
      behind > DRIVER_FEEL.coverMinUnits &&
      behind < DRIVER_FEEL.coverMaxUnits &&
      Math.abs(behindLane - rival.lane) < DRIVER_FEEL.coverLane;
    driver.aimTimer = attack || cover ? driver.aimTimer + dt : 0;
    const uses = Math.floor(total * 8);
    const reaction = 0.3 + 0.5 * hash01(driver.seed, index, uses, 17);
    if (driver.aimTimer >= reaction) {
      driver.item = -1;
      driver.aimTimer = 0;
      if (cover) return { drop: true };
      return { throwLane: rival.lane + (hash01(driver.seed, index, uses, 19) * 2 - 1) * driver.traits.aim };
    }
    // Held too long with nothing to aim at. The race leader keeps it (that is
    // what a defensive item is for); anyone else lets it go the old way.
    if (driver.item > DRIVER_FEEL.holdSeconds && ahead < Infinity) {
      driver.item = -1;
      driver.aimTimer = 0;
      return (total - player.total) * trackLength < -0.8 * Math.max(60, ctx.maxSpeed) ? { throwLane: rival.lane } : { drop: true };
    }
  }
  return null;
};

// The seed for the race about to start. ?rivalSeed=N pins it. Under
// automation (the gates and probes all drive a headless browser) it is the
// track plus how many races this page has started, so a fresh page always
// runs the same first race. For a person it also takes the clock, so no two
// sittings open with the same race.
let racesStarted = 0;
export const rivalSeedFor = (trackKey = '') => {
  let seed = 0;
  for (let i = 0; i < trackKey.length; i += 1) seed = (Math.imul(seed, 31) + trackKey.charCodeAt(i)) | 0;
  if (typeof window === 'undefined') return seed;
  // Pinned seeds still differ by track, so one switch gives a probe a
  // different day on each.
  const pinned = Number(new URLSearchParams(window.location.search).get('rivalSeed'));
  if (pinned) return (seed + Math.imul(pinned | 0, 40503)) | 0;
  racesStarted += 1;
  const automated = window.navigator?.webdriver || /[?&](playableAutoplay|raceAutoplay)=1/.test(window.location.search);
  return (seed + Math.imul(racesStarted, 7919) + (automated ? 0 : Date.now() % 1e9)) | 0;
};
