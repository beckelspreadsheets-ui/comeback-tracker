// A clumsy thumb on Classic handling, with and without the touch steering help.
//
//   node scripts/probe-touch-thumb.mjs [--json]
//
// Why this exists: the owner on the phone, 2026-12-08, after three steering
// changes in a day each failed in his hands: "I feel like you keep fixing
// this too fast instead of testing it". The Classic gate drives every track
// with the autoplay, which steers perfectly every frame. Nobody's thumb does.
// This drives the same model the way a thumb on glass does:
//
//   - it looks down the road like a person (about 0.8 s ahead, steering
//     gently toward that point), not a kart length ahead like the autoplay;
//   - it sees the road a moment late (reaction time plus the phone's own
//     touch-to-screen lag);
//   - it cannot hold a fine amount of steer: the amount it asks for is off by
//     a random share that changes a few times a second, and small steers are
//     either skipped or overdone (no centre to feel);
//   - the thumb takes time to travel;
//   - the "jab" driver steers all or nothing: full lock or none, the way a
//     new player does. In the real game with the first version of the help a
//     jabbing thumb still took 13-53 wall hits a lap;
//   - the throttle is always down, as on touch. The "casual" driver never
//     brakes or slides; the "careful" one brakes when the corner needs it.
//
// It is a model of a clumsy player, not a person. It says whether a change
// makes clumsy steering survivable; it cannot say whether it feels good.
import { makeSampler } from './track-layout-preview.mjs';
import { projectToSpline } from '../src/game/race/splineProjection.js';
import { createFreeBody, headingErrorTo } from '../src/game/race/freeBodyKart.js';
import { classicAutoplayInput } from '../src/game/race/autoplayDriver.js';
import {
  CLASSIC, CLASSIC_TOUCH_HELP_LEVELS, CLASSIC_TOUCH_HELP_ORDER, classicSpeedStep, classicSurfaceAt, classicTouchHelpYaw, classicWallStep, stepClassicBody,
} from '../src/game/race/classicHandling.js';
import { roadEdgeSection } from '../src/game/race/render/buildRoadEdgeProfile.js';
import { KART_TRACKS, PREVIEW_TRACKS } from '../src/game/race/tracks/index.js';

const DT = 1 / 60;
const TOP = 228;
const barrierInset = roadEdgeSection({ curbWidth: 3.2 })[7].u;
export const tracks = [...KART_TRACKS, ...(PREVIEW_TRACKS || [])].filter(
  (track, index, list) => list.findIndex((other) => other.key === track.key) === index
);

// Small seeded generator so a run can be repeated.
const rng = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Why these numbers. Swept on Comeback City with no other flaw: the best
// look-ahead / gain a delayed driver can pick laps cleanly at 0.25 s of delay
// (2-8 wall hits in two laps) and cannot at 0.35 s without help (42 hits,
// ~50 s on the wall). A person's reaction is 0.2-0.3 s and a phone adds
// 0.05-0.1 s, so 0.3 s is the middle of the range, not a worst case.
export const THUMB = Object.freeze({
  reactionSeconds: 0.3,
  lookSeconds: 0.8,
  steerGain: 1.2,
  // The steer asked for is the wanted steer times (1 +/- gainError), redrawn
  // every holdSeconds.
  gainError: 0.4,
  holdSeconds: 0.35,
  // Steers smaller than this are not felt: half the time skipped, half the
  // time bumped up to it.
  coarse: 0.3,
  // Full left to full right takes this long.
  travelSeconds: 0.3,
  // The jabbing driver presses when it wants more than this, and its thumb
  // crosses the whole travel in jabTravelSeconds.
  jabOver: 0.35,
  jabTravelSeconds: 0.2,
});

export const makeThumb = (seed, { careful = false, flaws = THUMB, jab = false } = {}) => {
  const THUMB = flaws;
  const random = rng(seed);
  const queue = [];
  let gain = 1;
  let bump = false;
  let heldFor = Infinity;
  let thumb = 0;
  return ({ body, progress, sampler, speed, verge }) => {
    const ideal = classicAutoplayInput({
      freeBody: body, offRoad: verge, pointAt: (p, lane) => sampler.pointAt(p, lane), progress, speed, trackLength: sampler.length,
    });
    const target = sampler.pointAt(progress + (THUMB.lookSeconds * Math.max(speed, 80)) / sampler.length, 0);
    const err = headingErrorTo(body.heading, target.x - body.x, target.z - body.z);
    // Classic's sign: a target at a larger heading needs negative steer.
    queue.push({ brake: ideal.brake, steerAxis: Math.max(-1, Math.min(1, -err * THUMB.steerGain)) });
    const seen = queue.length > THUMB.reactionSeconds / DT ? queue.shift() : { steerAxis: 0, brake: false };
    heldFor += DT;
    if (heldFor >= THUMB.holdSeconds) {
      heldFor = 0;
      gain = 1 + (random() * 2 - 1) * THUMB.gainError;
      bump = random() < 0.5;
    }
    let want = Math.max(-1, Math.min(1, seen.steerAxis * gain));
    if (Math.abs(want) < THUMB.coarse) want = bump && Math.abs(want) > 0.05 ? Math.sign(want) * THUMB.coarse : 0;
    // Jab: all or nothing, and the thumb gets there in a tenth of a second.
    if (jab) want = Math.abs(seen.steerAxis * gain) > THUMB.jabOver ? Math.sign(seen.steerAxis) : 0;
    const step = (2 / (jab ? THUMB.jabTravelSeconds : THUMB.travelSeconds)) * DT;
    thumb += Math.max(-step, Math.min(step, want - thumb));
    return { brake: careful && seen.brake, steerAxis: thumb, throttle: true };
  };
};

export const drive = (trackDef, policy, { help = 'off', laps = 2, seconds = 240 } = {}) => {
  const helpTune = CLASSIC_TOUCH_HELP_LEVELS[help] ?? (help && typeof help === 'object' ? help : null);
  const sampler = makeSampler(trackDef);
  const startProgress = 0.01;
  const seat = sampler.pointAt(startProgress, 0);
  const ahead = sampler.pointAt(startProgress + 0.001, 0);
  const body = createFreeBody({ heading: Math.atan2(ahead.x - seat.x, ahead.z - seat.z), x: seat.x, z: seat.z });
  let progress = startProgress;
  let cumulative = 0;
  let speed = 0;
  let steer = 0;
  let slip = 0;
  let verge = false;
  let stun = 0;
  let lostTimer = 0;
  const stats = { contactFrames: 0, frames: 0, hits: 0, laps: [], rescues: 0, vergeFrames: 0 };
  let lapStart = 0;
  let lapsDone = 0;
  for (let frame = 0; frame < seconds / DT && lapsDone < laps; frame += 1) {
    const t = frame * DT;
    const input = policy({ body, progress, sampler, speed, verge });
    steer += ((input.steerAxis ?? 0) - steer) * (1 - Math.pow(0.001, DT));
    stun = Math.max(0, stun - DT);
    speed = classicSpeedStep(speed, {
      accelStat: 1, boostAccel: 0, boostTop: TOP, boosting: false, brake: Boolean(input.brake), dt: DT, sliding: false, slip, steer,
      stunned: stun > 0, throttle: !input.brake, top: TOP, verge,
    });
    // The same help the race applies (ComebackCityThreeKartRace.jsx).
    if (helpTune && speed > 20) {
      const here = projectToSpline(sampler.curve, sampler.widthAt, body.x, body.z, progress);
      const lead = (speed * helpTune.lookAhead) / sampler.length;
      const a = sampler.pointAt(here.progress + lead, 0);
      const b = sampler.pointAt(here.progress + lead + 0.0005, 0);
      body.heading +=
        classicTouchHelpYaw({
          distance: here.distance,
          heading: body.heading,
          limit: sampler.widthAt(here.progress) * 0.44 + barrierInset - CLASSIC.kartHalfWidth,
          normal: here.normal,
          roadHeading: Math.atan2(b.x - a.x, b.z - a.z),
          roadHeadingHere: Math.atan2(here.tangent.x, here.tangent.z),
          speed,
          stick: steer,
          tune: helpTune,
        }) * DT;
    }
    const moved = stepClassicBody(body, { dt: DT, gripScale: verge ? CLASSIC.vergeGrip : 1, speed, steer });
    speed = moved.speed;
    slip = moved.slip;
    let solved = projectToSpline(sampler.curve, sampler.widthAt, body.x, body.z, progress);
    const wall = classicWallStep(body, {
      barrierOffset: sampler.widthAt(solved.progress) * 0.44 + barrierInset, distance: solved.distance, normal: solved.normal, speed,
    });
    speed = wall.speed;
    if (wall.contact) stats.contactFrames += 1;
    if (wall.hit) {
      stats.hits += 1;
      stun = CLASSIC.wallStun;
    }
    if (wall.contact) solved = projectToSpline(sampler.curve, sampler.widthAt, body.x, body.z, progress);
    verge = classicSurfaceAt(solved.distance, sampler.widthAt(solved.progress) * 0.44) === 'verge';
    if (verge) stats.vergeFrames += 1;
    let delta = solved.progress - progress;
    if (delta > 0.5) delta -= 1;
    if (delta < -0.5) delta += 1;
    cumulative += delta;
    progress = solved.progress;
    lostTimer = Math.abs(solved.lane) > 2.6 || (Math.abs(solved.lane) > 1 && speed < 30) ? lostTimer + DT : 0;
    if (lostTimer > 2.2) {
      const home = sampler.pointAt(progress, 0);
      const next = sampler.pointAt(progress + 0.001, 0);
      body.x = home.x;
      body.z = home.z;
      body.heading = Math.atan2(next.x - home.x, next.z - home.z);
      speed = Math.min(speed, 90);
      lostTimer = 0;
      stats.rescues += 1;
    }
    if (cumulative >= lapsDone + 1) {
      stats.laps.push(t - lapStart);
      lapStart = t;
      lapsDone += 1;
    }
    stats.frames = frame + 1;
  }
  stats.lapsDone = lapsDone;
  return stats;
};

const SEEDS = [11, 23, 37, 41, 59, 67];
const mean = (values) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
export const noSteer = () => ({ steerAxis: 0, throttle: true });
// A driver who does not need the help: the autoplay's steering and braking,
// no slides. Used to measure what the help is worth to a competent player.
export const competent = ({ body, progress, sampler, speed, verge }) => {
  const ideal = classicAutoplayInput({
    freeBody: body, offRoad: verge, pointAt: (p, lane) => sampler.pointAt(p, lane), progress, speed, trackLength: sampler.length,
  });
  return { brake: ideal.brake, steerAxis: ideal.steerAxis, throttle: true };
};

// Per track and help level: the clumsy thumb (casual and careful) and a kart
// nobody steers. Figures are per lap.
export const thumbReport = () => {
  const rows = [];
  for (const trackDef of tracks) {
    for (const help of CLASSIC_TOUCH_HELP_ORDER) {
      const unsteered = drive(trackDef, noSteer, { help, seconds: 200 });
      const expert = drive(trackDef, competent, { help });
      for (const driver of ['casual', 'careful', 'jab']) {
        const runs = SEEDS.map((seed) => drive(trackDef, makeThumb(seed, { careful: driver === 'careful', jab: driver === 'jab' }), { help }));
        const perLap = (pick) => mean(runs.map((run) => pick(run) / Math.max(1, run.lapsDone)));
        rows.push({
          contact: perLap((run) => run.contactFrames * DT),
          driver,
          finished: runs.filter((run) => run.lapsDone === 2).length,
          help,
          hits: perLap((run) => run.hits),
          lap: mean(runs.flatMap((run) => (run.laps.length ? run.laps : [240]))),
          runoff: perLap((run) => run.vergeFrames * DT),
          runs: runs.length,
          track: trackDef.key,
          competentLap: expert.laps.length ? mean(expert.laps) : 240,
          worstHits: Math.max(...runs.map((run) => run.hits / Math.max(1, run.lapsDone))),
          unsteeredContact: (unsteered.contactFrames * DT) / Math.max(1, unsteered.lapsDone),
          unsteeredLap: unsteered.laps.length ? mean(unsteered.laps) : 200,
        });
      }
    }
  }
  return rows;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = thumbReport();
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
  } else {
    process.stdout.write(`clumsy thumb, ${SEEDS.length} runs of 2 laps each; figures are per lap\n\n`);
    process.stdout.write('track             driver   help   wall hits  on the wall  run-off   lap      finished  nobody steering\n');
    for (const row of rows) {
      process.stdout.write(
        `${row.track.padEnd(17)} ${row.driver.padEnd(8)} ${row.help.padEnd(6)} ` +
          `${row.hits.toFixed(1).padStart(8)}  ${`${row.contact.toFixed(1)} s`.padStart(10)}  ${`${row.runoff.toFixed(1)} s`.padStart(7)}  ` +
          `${`${row.lap.toFixed(1)} s`.padStart(7)}  ${`${row.finished}/${row.runs}`.padStart(7)}   ` +
          `${row.unsteeredLap.toFixed(0)} s lap, ${row.unsteeredContact.toFixed(0)} s on the wall\n`
      );
    }
  }
}
