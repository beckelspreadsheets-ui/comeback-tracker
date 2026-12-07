// Records the time-trial target ghosts ("staff ghosts") that ship with the
// game: src/game/race/staffGhosts/<track>.json, one file per track.
//
//   npm run build:kart && npm run generate:staff-ghosts
//   node scripts/generate-staff-ghosts.mjs --track satoshi-summit   (one track)
//   STAFF_GHOST_RUNS=3 ...   runs per track (default 2); the fastest is kept
//   STAFF_GHOST_PORT=5621 ... preview port (default 5421)
//
// HOW A GHOST IS MADE. Nothing here invents a lap. For each track the BUILT
// game is opened in Chromium as a real Assisted time trial driven by the
// game's own autoplay driver (?playableAutoplay=1, the same driver the QA
// gates race with; it uses the three Hot Cocoas a time trial hands out). The
// race records itself through the ordinary recorder (race/replayGhost.js) and
// saves its ghost to localStorage exactly as a player's run does; this script
// reads that saved ghost back out. So the samples, the finish time and the
// track signature are the game's own.
//
// One real run per track becomes three medals:
//   gold    the run as driven (scale 1)
//   silver  the same run replayed slower, scale 1.06
//   bronze  the same run replayed slower, scale 1.15
// A scaled ghost is the identical line through the identical corners with
// every moment stretched by the scale, so its finish time is run time x scale.
// It is slower than a run that was really driven, never faster.
//
// The saved run samples every 0.05 s; staff ghosts keep every second sample
// (0.1 s) to halve the download. Playback interpolates.
//
// Regenerate whenever a track's geometry changes: the signature stops
// matching, the game stops offering the stale ghosts, and
// scripts/test-kart-staff-ghosts.mjs fails until this is re-run.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { chromiumGlArgs } from './lib/chromium-gl-args.mjs';
import { GHOST_STEP_SECONDS, GHOST_STRIDE } from '../src/game/race/replayGhost.js';
import { MEDAL_SCALES, STAFF_GHOST_VERSION } from '../src/game/race/timeTrialTargets.js';
import { KART_TRACKS } from '../src/game/race/tracks/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'src/game/race/staffGhosts');
const PORT = Number(process.env.STAFF_GHOST_PORT || 5421);
const RUNS = Math.max(1, Number(process.env.STAFF_GHOST_RUNS || 2));
const KEEP_EVERY = 2;
const baseUrl = `http://127.0.0.1:${PORT}`;
const only = process.argv.includes('--track') ? process.argv[process.argv.indexOf('--track') + 1] : null;
const tracks = KART_TRACKS.filter((track) => !only || track.key === only);
if (!tracks.length) throw new Error(`no such track: ${only}`);

const waitForServer = async (url, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return true;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return false;
};

// One autoplay time trial; returns the ghost the game saved for it.
const driveOnce = async (trackKey) => {
  // A browser per run: a second page in one browser is a background tab and
  // gets its frames throttled, which would slow the drive.
  const browser = await chromium.launch({ args: chromiumGlArgs() });
  try {
    const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
    await context.addInitScript(() => {
      // KartApp forces a single race under webdriver; this is a time trial.
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      try {
        window.localStorage.setItem('cc-kart-intro-seen', '1');
        window.localStorage.setItem('cc-kart-mode', 'timetrial');
        window.localStorage.setItem('cc-kart-class', '100cc');
      } catch {}
    });
    const page = await context.newPage();
    // staffGhosts=0: the run is driven alone, with no ghost on the road.
    await page.goto(`${baseUrl}/?playableAutoplay=1&track=${trackKey}&handling=assisted&staffGhosts=0`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__comebackCityKartTelemetry?.timeTrial === true, null, { timeout: 120000 });
    const fps = [];
    const started = Date.now();
    for (;;) {
      const state = await page.evaluate(() => {
        const t = window.__comebackCityKartTelemetry || {};
        return { finished: Boolean(t.finished), fps: t.fpsEstimate ?? 0, raceTime: t.raceTime ?? 0, spinOuts: t.spinOuts ?? 0 };
      });
      if (state.raceTime > 0 && !state.finished) fps.push(state.fps);
      if (state.finished) {
        const raw = await page.evaluate((key) => window.localStorage.getItem(`cc-kart-ghost-v2-${key}`), trackKey);
        if (!raw) throw new Error(`${trackKey}: the run finished but saved no ghost`);
        const ghost = JSON.parse(raw);
        fps.sort((a, b) => a - b);
        return { ...ghost, fpsMedian: fps[Math.floor(fps.length / 2)] ?? 0, fpsMin: fps[0] ?? 0, spinOuts: state.spinOuts };
      }
      if (Date.now() - started > 480000) throw new Error(`${trackKey}: no finish inside 8 minutes`);
      await page.waitForTimeout(1000);
    }
  } finally {
    await browser.close();
  }
};

const thin = (samples) => {
  const count = samples.length / GHOST_STRIDE;
  const kept = [];
  for (let index = 0; index < count; index += KEEP_EVERY) {
    kept.push(...samples.slice(index * GHOST_STRIDE, index * GHOST_STRIDE + GHOST_STRIDE));
  }
  // Always end on the run's last recorded frame, so the ghost stops at the
  // line. When that frame is an odd one it lands half a step early in
  // playback (0.05 s), which nobody can see; the gap readout runs its last
  // stretch to the true finish time (timeTrialTargets.js).
  if ((count - 1) % KEEP_EVERY !== 0) kept.push(...samples.slice(-GHOST_STRIDE));
  return kept;
};

const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;

let server = null;
try {
  server = spawn('npx', ['vite', 'preview', '--config', 'vite.config.kart.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
  if (!(await waitForServer(`${baseUrl}/`, 60000))) throw new Error('preview server did not start (run npm run build:kart first)');
  mkdirSync(outDir, { recursive: true });
  for (const track of tracks) {
    const runs = [];
    for (let run = 0; run < RUNS; run += 1) {
      const ghost = await driveOnce(track.key);
      console.log(`${track.key} run ${run + 1}: ${formatTime(ghost.time)} (${ghost.time.toFixed(3)}s), median ${ghost.fpsMedian} fps, min ${ghost.fpsMin}, spin-outs ${ghost.spinOuts}`);
      // Under 30 fps the engine clamps its step and the drive is not the one a
      // player's device would see.
      if (ghost.fpsMedian < 40) throw new Error(`${track.key}: ${ghost.fpsMedian} fps is too slow to record a fair run; free the machine and retry`);
      runs.push(ghost);
    }
    runs.sort((a, b) => a.time - b.time);
    const best = runs[0];
    const file = {
      version: STAFF_GHOST_VERSION,
      track: track.key,
      signature: best.signature,
      character: best.character,
      kart: best.kart,
      driver: 'autoplay, Assisted, three Hot Cocoas',
      runs: runs.map((run) => Number(run.time.toFixed(3))),
      time: Number(best.time.toFixed(3)),
      step: GHOST_STEP_SECONDS * KEEP_EVERY,
      medals: MEDAL_SCALES,
      samples: thin(best.samples),
    };
    writeFileSync(path.join(outDir, `${track.key}.json`), `${JSON.stringify(file)}\n`);
    console.log(
      `${track.key}: wrote ${file.samples.length / GHOST_STRIDE} frames; ` +
        Object.entries(MEDAL_SCALES).map(([medal, scale]) => `${medal} ${formatTime(best.time * scale)}`).join(', ')
    );
  }
} finally {
  server?.kill();
}
