// K1: kart-build-local persistence. The standalone kart shell must never
// read or WRITE the fitness atom ('comeback-tracker-v1') — a same-origin
// fitness install would get corrupted. Race results live under their own
// 'cc-kart-*' key family, consistent with the select-flow keys RaceScreen
// already owns (cc-kart-intro-seen / cc-kart-character / cc-kart-kart /
// cc-kart-track), which carry over to this build unchanged.

import { raceRecordKey } from '../game/race/mirrorMode.js';
import { betterMedal } from '../game/race/timeTrialTargets.js';

const RESULTS_KEY = 'cc-kart-results';
const MIGRATED_FLAG_KEY = 'cc-kart-results-migrated';
const LEGACY_ATOM_KEY = 'comeback-tracker-v1';
const REDUCED_MOTION_KEY = 'cc-kart-reduced-motion';

const safeParse = (raw) => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
};

const sanitizeEntry = (entry) => {
  if (!entry || typeof entry !== 'object') return null;
  const clean = {};
  const bestLap = Number(entry.bestLap);
  const bestPlace = Number(entry.bestPlace);
  const bestTime = Number(entry.bestTime);
  clean.bestLap = Number.isFinite(bestLap) && bestLap > 0 ? bestLap : null;
  clean.bestPlace = Number.isFinite(bestPlace) && bestPlace >= 1 ? bestPlace : null;
  clean.bestTime = Number.isFinite(bestTime) && bestTime > 0 ? bestTime : null;
  clean.podiums = Number.isFinite(Number(entry.podiums)) ? Math.max(0, Number(entry.podiums)) : 0;
  clean.runs = Number.isFinite(Number(entry.runs)) ? Math.max(0, Number(entry.runs)) : 0;
  clean.wins = Number.isFinite(Number(entry.wins)) ? Math.max(0, Number(entry.wins)) : 0;
  return clean;
};

export const readRaceResults = () => {
  if (typeof window === 'undefined') return {};
  try {
    return safeParse(window.localStorage?.getItem(RESULTS_KEY)) || {};
  } catch {
    return {};
  }
};

const writeRaceResults = (results) => {
  try {
    window.localStorage?.setItem(RESULTS_KEY, JSON.stringify(results));
  } catch {
    // localStorage unavailable — results just don't persist this session.
  }
};

// One-shot import of best times from a legacy fitness-app atom left on this
// origin (comeback-city-kart.pages.dev served the full fitness build before
// K1). Read-only on the atom; after this the kart build ignores it forever.
export const migrateLegacyRaceResultsOnce = () => {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage?.getItem(MIGRATED_FLAG_KEY) === '1') return;
    const legacy = safeParse(window.localStorage?.getItem(LEGACY_ATOM_KEY));
    const legacyResults = legacy?.game?.raceResults;
    if (legacyResults && typeof legacyResults === 'object') {
      const results = readRaceResults();
      let changed = false;
      for (const [trackKey, entry] of Object.entries(legacyResults)) {
        // Kart-local entries win — migration runs before the first kart-shell
        // race, so in practice this only ever copies.
        if (results[trackKey]) continue;
        const clean = sanitizeEntry(entry);
        if (!clean) continue;
        results[trackKey] = clean;
        changed = true;
      }
      if (changed) writeRaceResults(results);
    }
    window.localStorage?.setItem(MIGRATED_FLAG_KEY, '1');
  } catch {
    // Migration is best-effort; never block the shell on it.
  }
};

// Same merge rules as the fitness RaceScreen handleFinish
// (src/game/RaceScreen.jsx:2149-2182), persisted locally instead of into the
// atom. result = { bestLap, mirror, place, time, trackKey } from onFinish.
export const recordRaceFinish = (result) => {
  if (!result || typeof result !== 'object' || !result.trackKey) return;
  // A non-finite place/time would persist NaN and poison every later min().
  if (!Number.isFinite(result.time) || result.time <= 0) return;
  // Time trials race nobody: they set bests, never places, runs or wins.
  if (!result.timeTrial && (!Number.isFinite(result.place) || result.place < 1)) return;
  const results = readRaceResults();
  // Mirror runs keep their own entry ('<track>:mirror'), so they never
  // overwrite a normal best (src/game/race/mirrorMode.js).
  // Classic handling keeps its own entry per handling and class as well
  // ('<track>@mix-150cc'); Assisted results carry no handling and keep the
  // plain key.
  const recordKey = raceRecordKey(result.trackKey, {
    classKey: result.raceClass,
    handling: result.handling,
    mirror: result.mirror,
  });
  const previous = results[recordKey] || {};
  // Reject invalid new laps and recover bests poisoned by older saves.
  const lap = Number.isFinite(result.bestLap) && result.bestLap > 0 ? result.bestLap : null;
  const previousLap = Number.isFinite(previous.bestLap) && previous.bestLap > 0 ? previous.bestLap : null;
  const bestLap = lap !== null && (previousLap === null || lap < previousLap) ? lap : previousLap;
  if (result.timeTrial) {
    results[recordKey] = {
      ...previous,
      bestLap,
      bestTime: !previous.bestTime || result.time < previous.bestTime ? result.time : previous.bestTime,
    };
    // Time-trial medal: the best one ever won on this record. Entries saved
    // before medals existed simply have none; a medal is never taken away.
    const medal = betterMedal(previous.medal, result.medal);
    if (medal) results[recordKey].medal = medal;
    else delete results[recordKey].medal;
    writeRaceResults(results);
    return;
  }
  const bestTime =
    !previous.bestTime || result.time < previous.bestTime ? result.time : previous.bestTime;
  results[recordKey] = {
    ...previous,
    bestLap,
    bestPlace: previous.bestPlace ? Math.min(previous.bestPlace, result.place) : result.place,
    bestTime,
    podiums: (previous.podiums || 0) + (result.place <= 3 ? 1 : 0),
    runs: (previous.runs || 0) + 1,
    wins: (previous.wins || 0) + (result.place === 1 ? 1 : 0),
  };
  writeRaceResults(results);
};

// The best time-trial medal saved under a record key ('<track>',
// '<track>:mirror', ...), or null.
export const readTimeTrialMedal = (recordKey) => betterMedal(readRaceResults()[recordKey]?.medal, null);

// Reduced motion. The setup screen's switch saves '1' or '0'; until the
// player has touched it, the device's own Reduce Motion setting decides.
export const readReducedMotion = () => {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage?.getItem(REDUCED_MOTION_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {}
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
};

export const writeReducedMotion = (reduced) => {
  try {
    window.localStorage?.setItem(REDUCED_MOTION_KEY, reduced ? '1' : '0');
  } catch {}
};
