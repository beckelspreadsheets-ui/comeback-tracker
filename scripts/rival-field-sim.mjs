// The rival field, raced in node: the shipped rivalRacers.js sim on the real
// track curvature, with fish bones, snowballs, boost pads and the lane
// arc-length term, against a stand-in player. No browser, a three-lap race in
// well under a second, so the same race can be run with and without the
// drivers (rivalDrivers.js) over many seeds and the two compared.
//
//   node scripts/rival-field-sim.mjs            the before/after table
//   RIVAL_SIM_SEEDS=24 node scripts/rival-field-sim.mjs
//
// WHAT IT IS NOT. The player here is a pace car: it holds a fixed share of the
// field's pace on the apex line, takes item hits, and never steers around
// anyone. It is there so the bands, the defending and the items have someone
// to act on. Where the real demo driver finishes is the browser probe's job
// (scripts/kart-difficulty-probe.mjs); this measures the rivals.
import { makeSampler } from './track-layout-preview.mjs';
import { trackByKey } from '../src/game/race/tracks/index.js';
import { RACE_CLASSES } from '../src/game/race/raceClasses.js';
import { CLASSIC_RIVALS } from '../src/game/race/classicHandling.js';
import { arcProgressScaleFor, LANE_ARC } from '../src/game/race/physics/kartPhysics.js';
import {
  ageFishBones,
  fishBoneHitFor,
  ITEM_FEEL,
  projectileHitFor,
  updateProjectiles,
} from '../src/game/race/heldItems.js';
import {
  CORNER_LOAD_K,
  createRivalRacers,
  rivalPositionsOf,
  totalProgressOf,
  updateRivalRacers,
} from '../src/game/race/rivalRacers.js';

const wrap01 = (v) => ((v % 1) + 1) % 1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const MAX_SPEED = 228;
const BOOST_SPEED = 300;
const DT = 1 / 60;

// The five seats a six-character roster fills (ComebackCityThreeKartRace RIVALS).
export const SEATS = [
  { lane: -0.46, name: 'Purple Lab' },
  { lane: 0.04, name: 'Blue Speed' },
  { lane: 0.52, name: 'Orange Muscle' },
  { gridOffset: 0.0017, lane: -0.62, name: 'Green Line' },
  { gridOffset: 0.0017, lane: 0.62, name: 'Gold Rush' },
];

const samplers = new Map();
export const trackModelFor = (key) => {
  if (samplers.has(key)) return samplers.get(key);
  const trackDef = trackByKey(key);
  const sampler = makeSampler(trackDef);
  // The monolith's trackCurvatureAt, tabulated: the sim asks for curvature
  // several times per kart per frame and the spline lookup is the slow part.
  const N = 4000;
  const tangent = (p) => sampler.curve.getTangentAt(wrap01(p));
  const table = [];
  const arcTable = [];
  for (let i = 0; i < N; i += 1) {
    const p = i / N;
    const a = tangent(p);
    const b = tangent(p + 3 / sampler.length);
    table.push(((b.x - a.x) * -a.z + (b.z - a.z) * a.x) / 3);
    const half = LANE_ARC.curvatureSpanUnits / 2 / sampler.length;
    const behind = tangent(p - half);
    const ahead = tangent(p + half);
    let mx = behind.x + ahead.x;
    let mz = behind.z + ahead.z;
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml;
    mz /= ml;
    arcTable.push(((ahead.x - behind.x) * -mz + (ahead.z - behind.z) * mx) / LANE_ARC.curvatureSpanUnits);
  }
  const at = (list) => (p) => list[Math.floor(wrap01(p) * N) % N];
  const model = {
    arcCurvatureAt: at(arcTable),
    curvatureAt: at(table),
    key,
    sampler,
    start: wrap01((trackDef.course.startProgress || 0) + (trackDef.startOffset || 0)),
    trackDef,
  };
  samplers.set(key, model);
  return model;
};

const cornerPushFor = (kappa, speed) =>
  -Math.sign(kappa) * Math.min(4, Math.pow(Math.abs(kappa), 0.7) * speed * speed * CORNER_LOAD_K);

// One race. `seed` undefined = the field without drivers (the sim as it was).
export const raceField = ({
  cc = '100cc',
  handling = 'assisted',
  items = true,
  laps = 3,
  playerPace = 1,
  seed,
  trace = null,
  track = 'comeback-city',
} = {}) => {
  const model = trackModelFor(track);
  const { sampler, trackDef } = model;
  const raceClass = RACE_CLASSES.find((entry) => entry.key === cc);
  const classic = handling !== 'assisted';
  const rivalPace = classic ? raceClass.classicSpeed * CLASSIC_RIVALS.pace[handling][cc] : raceClass.rivalPace;
  const field = createRivalRacers(SEATS, { gridProgress: model.start, seed });
  const fishBones = [];
  const projectiles = [];
  const player = { cum: 0, hits: 0, lane: 0, progress: model.start, speed: 0, spin: 0 };
  const finish = {};
  const stats = {
    clips: 0,
    fieldChanges: 0,
    frames: 0,
    laneSpread: 0,
    leaderChanges: 0,
    playerLeadShare: 0,
    rivalHits: 0,
    straightFrames: 0,
  };
  let previousField = null;
  let previousLeader = null;
  let orderReadAt = -1;
  let time = 0;
  const playerTotal = () => model.start + player.cum;
  while (time < 400) {
    const total = playerTotal();
    const lap = Math.floor(total) + 1;
    if (finish.player === undefined && player.cum >= laps) finish.player = time;
    field.forEach((rival) => {
      if (finish[rival.name] === undefined && totalProgressOf(rival) >= laps + model.start) finish[rival.name] = time;
    });
    if (Object.keys(finish).length === field.length + 1) break;

    ageFishBones(fishBones, DT);
    updateProjectiles(projectiles, DT, sampler.length, field);

    // The pace car: the field's class pace times playerPace, the same corner
    // governor, the apex line. Item hits spin it like anyone else.
    const kappa = model.curvatureAt(player.progress);
    const kappaAhead = model.curvatureAt(player.progress + 20 / sampler.length);
    const kappaEff = Math.max(Math.abs(kappa), Math.abs(kappaAhead));
    if (player.spin > 0) {
      player.spin -= DT;
      player.speed = Math.max(46, player.speed - 160 * DT);
    } else {
      const cap = kappaEff > 0.0004 ? Math.sqrt(1.15 / (Math.pow(kappaEff, 0.7) * CORNER_LOAD_K)) : Infinity;
      const target = Math.min(MAX_SPEED * rivalPace * 1.03 * playerPace, cap);
      player.speed = player.speed < target ? Math.min(target, player.speed + 112 * DT) : Math.max(target, player.speed - 175 * DT);
      const wantLane = clamp(kappaAhead * 90, -1, 1) * 0.55;
      player.lane = clamp(player.lane + clamp((wantLane - player.lane) * 2.2, -1.2, 1.2) * DT, -0.95, 0.95);
      if (
        fishBoneHitFor(fishBones, 'player', player.progress, player.lane, sampler.length) ||
        projectileHitFor(projectiles, 'player', player.progress, player.lane, sampler.length)
      ) {
        player.spin = ITEM_FEEL.spinDuration;
        player.hits += 1;
      }
    }
    const playerScale = arcProgressScaleFor({
      curvature: model.arcCurvatureAt(player.progress),
      lateralOffset: player.lane * sampler.widthAt(player.progress) * 0.44,
      speed: player.speed,
    });
    const playerStep = ((player.speed / sampler.length) * DT) / playerScale;
    player.cum += playerStep;
    player.progress = wrap01(player.progress + playerStep);

    const before = field.map((rival) => ({ lane: rival.lane, progress: rival.progress, spin: rival.spinTimer }));
    const result = updateRivalRacers(field, {
      boostPads: trackDef.course.boostPads || [],
      boostSpeed: BOOST_SPEED,
      catchUp: raceClass.catchUp,
      cornerPushFor,
      curvatureAt: model.curvatureAt,
      dt: DT,
      finalLap: lap >= laps,
      fishBones: items ? fishBones : undefined,
      laneScale: sampler.widthAt(player.progress) * 0.44,
      maxSpeed: MAX_SPEED,
      player: {
        airborne: false,
        aurora: false,
        bumpCooldown: 0,
        lane: player.lane,
        lateralVel: 0,
        progress: player.progress,
        speed: player.speed,
        spinning: player.spin > 0,
        total,
      },
      projectiles,
      raceLaps: laps,
      raceTime: time,
      rivalErrors: raceClass.rivalErrors,
      rivalPace,
      rubberBand: classic ? CLASSIC_RIVALS.rubberBand : undefined,
      trackLength: sampler.length,
      wallLane: 0.95,
    });
    if (result.playerNudgeLane) player.lane = clamp(player.lane + result.playerNudgeLane, -0.95, 0.95);
    if (result.playerBump) {
      player.lane = clamp(player.lane + result.playerBump.lanePush, -0.95, 0.95);
      player.speed *= result.playerBump.speedScale;
    }
    if (result.playerSpin && player.spin <= 0) player.spin = ITEM_FEEL.spinDuration;
    // The monolith's arc-length correction for rivals, same formula.
    field.forEach((rival, index) => {
      const was = before[index];
      if (was.spin <= 0 && rival.spinTimer > 0) stats.rivalHits += 1;
      const rawDelta = wrap01(rival.progress - was.progress);
      if (!(rawDelta > 0) || rawDelta > 0.2) return;
      const scale = arcProgressScaleFor({
        curvature: model.arcCurvatureAt(rival.progress),
        lateralOffset: rival.lane * sampler.widthAt(rival.progress) * 0.44,
        lateralSpeed: ((rival.lane - was.lane) * sampler.widthAt(rival.progress) * 0.44) / DT,
        speed: rival.speed,
      });
      const corrected = was.progress + rawDelta / scale;
      const lappedRaw = was.progress > 0.86 && wrap01(was.progress + rawDelta) < 0.18;
      const lappedNow = was.progress > 0.86 && wrap01(corrected) < 0.18;
      if (lappedNow !== lappedRaw) rival.lap += lappedNow ? 1 : -1;
      rival.progress = wrap01(corrected);
    });

    // Measurements.
    time += DT;
    stats.frames += 1;
    if (time > 6) {
      const laneScale = sampler.widthAt(field[0].progress) * 0.44;
      // Two rivals drawn inside each other: closer than half a kart both ways.
      for (let a = 0; a < field.length; a += 1) {
        for (let b = a + 1; b < field.length; b += 1) {
          const long = Math.abs(totalProgressOf(field[a]) - totalProgressOf(field[b])) * sampler.length;
          const lat = Math.abs(field[a].lane - field[b].lane) * laneScale;
          if (long < 6 && lat < 3.5 && !field[a].air.airborne && !field[b].air.airborne) stats.clips += 1;
        }
      }
      if (Math.abs(model.curvatureAt(field[0].progress)) < 0.001) {
        const lanes = field.map((rival) => rival.lane);
        const mean = lanes.reduce((sum, lane) => sum + lane, 0) / lanes.length;
        stats.laneSpread += Math.sqrt(lanes.reduce((sum, lane) => sum + (lane - mean) ** 2, 0) / lanes.length);
        stats.straightFrames += 1;
      }
    }
    if (time - orderReadAt >= 0.5) {
      orderReadAt = time;
      if (trace) {
        const lead = Math.max(playerTotal(), ...field.map(totalProgressOf));
        trace.push({
          spinning: field.some((rival) => rival.spinTimer > 0 || rival.bumpCooldown > 1),
          gaps: [playerTotal(), ...field.map(totalProgressOf)].map((value) => ((lead - value) * sampler.length) / MAX_SPEED),
          time,
        });
      }
      const names = rivalPositionsOf(playerTotal(), field).map((entry) => entry.name);
      const fieldOrder = names.filter((name) => name !== 'player').join('>');
      if (previousField !== null && fieldOrder !== previousField) stats.fieldChanges += 1;
      if (previousLeader !== null && names[0] !== previousLeader) stats.leaderChanges += 1;
      if (names[0] === 'player') stats.playerLeadShare += 0.5;
      previousField = fieldOrder;
      previousLeader = names[0];
    }
  }
  const order = Object.entries(finish)
    .sort((a, b) => a[1] - b[1])
    .map(([name]) => name);
  const rivalTimes = field.map((rival) => finish[rival.name] ?? time);
  return {
    clipFrames: stats.clips,
    fieldChanges: stats.fieldChanges,
    finish,
    finishOf: field.map((rival) => finish[rival.name] ?? time),
    laneSpread: stats.straightFrames ? stats.laneSpread / stats.straightFrames : 0,
    leaderChanges: stats.leaderChanges,
    meanRivalTime: rivalTimes.reduce((sum, value) => sum + value, 0) / rivalTimes.length,
    mistakes: field.map((rival) => rival.driver?.mistakes ?? 0),
    order,
    playerHits: player.hits,
    playerPlace: order.indexOf('player') + 1,
    rivalHits: stats.rivalHits,
    rivalOrder: order.filter((name) => name !== 'player'),
  };
};

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

// CLI: the before/after table.
if (import.meta.url === `file://${process.argv[1]}`) {
  const seeds = Number(process.env.RIVAL_SIM_SEEDS || 12);
  const tracks = (process.env.RIVAL_SIM_TRACKS || 'comeback-city,penguin-village,satoshi-summit').split(',');
  const cells = [
    ['assisted', '50cc'],
    ['assisted', '100cc'],
    ['assisted', '150cc'],
    ['retro', '50cc'],
    ['retro', '100cc'],
    ['mix', '50cc'],
    ['mix', '100cc'],
  ];
  const playerPace = Number(process.env.RIVAL_SIM_PLAYER_PACE || 1);
  process.stdout.write(
    `RIVAL FIELD SIM  pace car x${playerPace}, ${seeds} seeds a cell.  "before" = no drivers\n` +
      'cell / track                    rival time   pace-car place  order chg  leader chg  lane spread  clip fr  hits p/r  mistakes  distinct orders\n'
  );
  for (const [handling, cc] of cells) {
    for (const track of tracks) {
      // The field without drivers has no seed, so one race is all it has. The
      // pace car is moved a hair each run (0.1% steps) to give "before" a
      // spread of its own; "after" gets the same pace cars plus a seed each.
      const before = [];
      const after = [];
      for (let seed = 1; seed <= seeds; seed += 1) {
        const pace = playerPace * (1 + (seed - (seeds + 1) / 2) * 0.001);
        before.push(raceField({ cc, handling, playerPace: pace, track }));
        after.push(raceField({ cc, handling, playerPace: pace, seed, track }));
      }
      const row = (label, runs) =>
        `${label.padEnd(30)} ${mean(runs.map((r) => r.meanRivalTime)).toFixed(2).padStart(8)} s  ${mean(runs.map((r) => r.playerPlace)).toFixed(2).padStart(10)}  ${mean(
          runs.map((r) => r.fieldChanges)
        )
          .toFixed(1)
          .padStart(11)}  ${mean(runs.map((r) => r.leaderChanges)).toFixed(1).padStart(9)}  ${mean(runs.map((r) => r.laneSpread))
          .toFixed(3)
          .padStart(10)}  ${mean(runs.map((r) => r.clipFrames)).toFixed(0).padStart(7)}  ${mean(runs.map((r) => r.playerHits)).toFixed(1)}/${mean(
          runs.map((r) => r.rivalHits)
        ).toFixed(1)}  ${mean(runs.map((r) => mean(r.mistakes) * 5)).toFixed(1).padStart(7)}  ${new Set(runs.map((r) => r.rivalOrder.join('>'))).size}`;
      process.stdout.write(`${row(`${handling} ${cc} ${track} before`, before)}\n`);
      process.stdout.write(`${row(`${''.padEnd(handling.length + cc.length + track.length + 2)} after`, after)}\n`);
    }
  }
}
