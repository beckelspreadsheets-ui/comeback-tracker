// Time trial: what the player chases, how far off it they are, and medals.
//
// A time trial replays one ghost (race/replayGhost.js). Until now that was
// only ever the player's own best, so a first run chased nothing. Each track
// also ships one recorded lap (race/staffGhosts/<track>.json, made by
// scripts/generate-staff-ghosts.mjs) that plays back at three paces: gold is
// the lap as driven, silver and bronze are the same lap slowed down.
//
// Pure and DOM-free: scripts/test-kart-time-trial-targets.mjs runs it in node.
import { GHOST_STEP_SECONDS, GHOST_STRIDE } from './replayGhost.js';

export const STAFF_GHOST_VERSION = 1;

// Slowest first. A medal is earned by finishing in its time or better.
export const MEDALS = Object.freeze(['bronze', 'silver', 'gold']);

// Replay pace of the one recorded lap: its finish time is run time x scale.
export const MEDAL_SCALES = Object.freeze({ bronze: 1.15, silver: 1.06, gold: 1 });

export const medalRank = (medal) => MEDALS.indexOf(medal) + 1; // 0 = none
export const betterMedal = (a, b) => (medalRank(b) > medalRank(a) ? b : medalRank(a) ? a : null);

// Staff ghosts exist for Assisted only. Assisted drives the same kart in every
// class and Mirror flips the picture, not the simulation, so one recorded lap
// is a fair target for Assisted 50/100/150cc, mirrored or not. Retro and
// Classic Mix are different physics per class and have none.
export const staffCellFor = (handling) => !handling || handling === 'assisted';

// The three playable ghosts from a staff file, or null when the file is not
// for this track as it is built today (a re-authored track changes the
// signature, exactly as it retires a player's saved ghost).
export const staffGhostsFrom = (file, { signature, trackKey } = {}) => {
  if (!file || file.version !== STAFF_GHOST_VERSION || file.track !== trackKey || file.signature !== signature) return null;
  const { samples, step, time } = file;
  if (!(time > 0) || !(step > 0) || !Array.isArray(samples)) return null;
  if (samples.length < GHOST_STRIDE * 2 || samples.length % GHOST_STRIDE !== 0 || !samples.every(Number.isFinite)) return null;
  const ghosts = {};
  for (const medal of MEDALS) {
    const scale = file.medals?.[medal];
    if (!(scale >= 1)) return null;
    ghosts[medal] = { character: file.character, kart: file.kart, medal, samples, signature, step: step * scale, time: time * scale };
  }
  // Each medal has to be harder than the one before it.
  return ghosts.bronze.time > ghosts.silver.time && ghosts.silver.time > ghosts.gold.time ? ghosts : null;
};

// The best medal a finish time earns (a tie earns it), or null.
export const medalForTime = (staff, time) => {
  if (!staff || !(time > 0)) return null;
  let earned = null;
  for (const medal of MEDALS) if (time <= staff[medal].time) earned = medal;
  return earned;
};

// Which ghost to race. `own` is the player's saved best run for this record
// key (or null), `savedMedal` the best medal already won on it.
//
//   - the next medal is the first one the player has not won yet;
//   - the player's own best is chased instead when it already beats that
//     medal, or when every medal is won;
//   - with no staff ghosts this is the old behaviour: own best or nothing.
export const pickTarget = ({ own = null, savedMedal = null, staff = null } = {}) => {
  const ownTarget = own ? { ghost: own, kind: 'best', medal: null, time: own.time } : null;
  if (!staff) return ownTarget;
  const won = Math.max(medalRank(savedMedal), medalRank(medalForTime(staff, own?.time)));
  const medal = MEDALS[won]; // undefined once gold is won
  if (ownTarget && (!medal || own.time <= staff[medal].time)) return ownTarget;
  // Gold already won but the saved run is gone (ghosts are not in the iOS
  // backup): gold is still the lap to beat.
  const chase = medal || 'gold';
  return { ghost: staff[chase], kind: 'medal', medal: chase, time: staff[chase].time };
};

// What a finished run earned and what comes next. `ownTime` is the player's
// best before this run.
export const timeTrialOutcome = ({ ownTime = null, savedMedal = null, staff = null, time }) => {
  if (!staff) return { bestMedal: null, medal: null, next: null };
  const medal = medalForTime(staff, time);
  const bestMedal = betterMedal(savedMedal, medal);
  const bestTime = ownTime > 0 ? Math.min(ownTime, time) : time;
  const next = pickTarget({ own: { time: bestTime }, savedMedal: bestMedal, staff });
  return { bestMedal, medal, next: { kind: next.kind, medal: next.medal, time: next.time } };
};

// ── Live gap ────────────────────────────────────────────────────────────────
// For each sample, the furthest the ghost had got by then. A ghost can roll
// back a little (a spin, a reversed free-body kart); the running maximum makes
// "when did it first reach this point" a clean binary search.
const reachCache = new WeakMap();
const reachOf = (ghost) => {
  let reach = reachCache.get(ghost.samples);
  if (!reach) {
    const count = ghost.samples.length / GHOST_STRIDE;
    reach = new Float64Array(count);
    let furthest = -Infinity;
    for (let index = 0; index < count; index += 1) {
      furthest = Math.max(furthest, ghost.samples[index * GHOST_STRIDE]);
      reach[index] = furthest;
    }
    reachCache.set(ghost.samples, reach);
  }
  return reach;
};

// Race time at which the ghost first reached `cum` laps of progress.
// `finishCum` is the race distance in laps: the recording stops a frame short
// of the line, so the last stretch runs from the final sample to the ghost's
// finish time. Past the finish it stays at the finish time.
export const ghostTimeAtProgress = (ghost, cum, finishCum = Infinity) => {
  const step = ghost.step || GHOST_STEP_SECONDS;
  const reach = reachOf(ghost);
  const last = reach.length - 1;
  if (!(cum > reach[0])) return 0;
  // At the line the answer is the finish time itself, whichever side of the
  // line the last recorded frame fell.
  if (cum >= finishCum) return ghost.time;
  if (cum > reach[last]) {
    const lastTime = Math.min(last * step, ghost.time);
    if (!(finishCum > reach[last])) return ghost.time;
    return lastTime + ((cum - reach[last]) / (finishCum - reach[last])) * (ghost.time - lastTime);
  }
  let low = 0;
  let high = last;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (reach[mid] >= cum) high = mid;
    else low = mid;
  }
  return Math.min(ghost.time, (low + (cum - reach[low]) / (reach[high] - reach[low])) * step);
};

// Seconds between the player and the ghost AT THE SAME POINT on the track:
// the player's clock now, minus the ghost's clock when it was here. Negative
// means the player is ahead.
export const gapToGhost = (ghost, raceTime, cum, finishCum) =>
  ghost && Number.isFinite(raceTime) && Number.isFinite(cum) ? raceTime - ghostTimeAtProgress(ghost, cum, finishCum) : null;

// ── Words ───────────────────────────────────────────────────────────────────
// '−0.42' ahead, '+1.07' behind. U+2212 like the position plate's gap.
export const formatDelta = (seconds) =>
  Number.isFinite(seconds) ? `${seconds < -0.004 ? '−' : '+'}${Math.abs(seconds).toFixed(2)}` : '';

export const deltaSign = (seconds) => (seconds < -0.004 ? 'up' : 'down');

const clock = (seconds, digits) => {
  // Round first, so 119.96 reads 2:00.0 and not 1:60.0.
  const rounded = Number(seconds.toFixed(digits));
  const minutes = Math.floor(rounded / 60);
  return `${minutes}:${(rounded - minutes * 60).toFixed(digits).padStart(digits + 3, '0')}`;
};

export const targetName = (target) => (target?.kind === 'medal' ? target.medal : 'your best');

// 'vs gold 1:42.3' (the HUD upper-cases it).
export const targetLabel = (target, digits = 1) =>
  target && target.time > 0 ? `vs ${targetName(target)} ${clock(target.time, digits)}` : '';
