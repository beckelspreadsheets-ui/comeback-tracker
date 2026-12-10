// The clumsy thumb, in the real game, through real touch events.
//
//   npm run build:kart && node scripts/probe-touch-thumb-live.mjs [--seconds=80] [--class=100cc] [--handling=mix]
//
// scripts/probe-touch-thumb.mjs drives a headless copy of the Classic model.
// This drives the built game itself: the setup screen, a full grid of rivals,
// items, the sensitivity curve, the steer smoothing, the flick-drift detector
// and the steering help, with pointer events on the steering zone (or motion
// events for tilt). The driver is the same idea: it steers by how far the
// kart's nose is off the road 0.8 s ahead (telemetry `thumbAim`), 0.3 s late,
// with a wobbly amount, and it never brakes. The thumb moves in proportion to
// what it wants, up to 90 px of travel (a comfortable reach), whatever the
// sensitivity is set to; tilt turns the phone up to 30 degrees.
//
// Desktop Chromium with software rendering, so the frame rate is lower than a
// phone's (printed with each row). It is a model driver, not a person.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { chromiumGlArgs } from './lib/chromium-gl-args.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.KART_THUMB_PORT || 5431);
const arg = (name, fallback) => (process.argv.find((entry) => entry.startsWith(`--${name}=`)) || '').split('=')[1] || fallback;
const SECONDS = Number(arg('seconds', 80));
const CLASS = arg('class', '100cc');
const HANDLING = arg('handling', 'mix');
const ONLY = arg('only', '');
const baseUrl = `http://127.0.0.1:${PORT}`;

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

const CONFIGS = [
  { input: 'thumb', help: 'off', sensitivity: 'high', note: 'what the owner first played' },
  { input: 'thumb', help: 'light', sensitivity: 'low' },
  { input: 'thumb', help: 'light', sensitivity: 'medium', note: 'the defaults' },
  { input: 'thumb', help: 'light', sensitivity: 'high' },
  { input: 'thumb', help: 'full', sensitivity: 'medium' },
  { input: 'tilt', help: 'off', sensitivity: 'medium' },
  { input: 'tilt', help: 'light', sensitivity: 'medium' },
  // A jabbing thumb: all or nothing, out to full lock for the setting (96 px
  // on High, 134 on Med, 173 on Low) in a tenth of a second. touchFlick.js
  // calls centre to full lock in a tenth of a second a quick steer that must
  // NOT start a drift. With the first version of the help (2026-12-09) this
  // driver still took 13-53 wall hits a lap on Light.
  { input: 'thumb', help: 'off', sensitivity: 'medium', jab: 134 },
  { input: 'thumb', help: 'light', sensitivity: 'low', jab: 173 },
  { input: 'thumb', help: 'light', sensitivity: 'medium', jab: 134 },
  { input: 'thumb', help: 'light', sensitivity: 'high', jab: 96 },
  // A quick thumb: the wobbly driver with full travel in 0.1 s.
  { input: 'thumb', help: 'light', sensitivity: 'medium', quick: true },
].filter((config) => !ONLY || (ONLY === 'jab' && config.jab) || `${config.jab ? 'jab' : config.quick ? 'quick' : config.input}-${config.help}-${config.sensitivity}` === ONLY || (ONLY === 'quick' && config.quick));

const server = spawn('npx', ['vite', 'preview', '--config', 'vite.config.kart.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
let browser = null;
const rows = [];
try {
  if (!(await waitForServer(`${baseUrl}/`, 60000))) throw new Error('preview server did not start (run npm run build:kart first)');
  browser = await chromium.launch({ args: chromiumGlArgs() });
  for (const config of CONFIGS) {
    for (const seed of [11, 37]) {
      const context = await browser.newContext({ hasTouch: true, viewport: { width: 956, height: 440 } });
      await context.addInitScript(
        ({ help, input, sensitivity }) => {
          Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
          try {
            window.localStorage.setItem('cc-kart-intro-seen', '1');
            window.localStorage.setItem('cc-kart-steer-help', help);
            window.localStorage.setItem('cc-kart-steer-sensitivity', sensitivity);
            window.localStorage.setItem('cc-kart-tilt', input === 'tilt' ? '1' : '0');
          } catch {}
        },
        config
      );
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (error) => pageErrors.push(String(error).slice(0, 160)));
      await page.goto(`${baseUrl}/?touchControls=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.querySelector('[data-testid="race-character-start"]'), null, { timeout: 60000 });
      for (const id of ['race-mode-single', 'race-track-comeback-city', `race-class-${CLASS}`, `race-handling-${HANDLING}`, 'race-character-start']) {
        await page.evaluate((testId) => document.querySelector(`[data-testid="${testId}"]`).click(), id);
        await page.waitForTimeout(200);
      }
      await page.waitForFunction(() => document.querySelector('[data-testid="race-touch-joystick"]'), null, { timeout: 60000 });
      await page.waitForFunction(() => (window.__comebackCityKartTelemetry?.speed ?? 0) > 40, null, { timeout: 60000 });
      const result = await page.evaluate(
        async ({ input, jab, quick, seconds, seed: seedValue }) => {
          let s = seedValue >>> 0;
          const random = () => {
            s = (s + 0x6d2b79f5) >>> 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
          };
          const tel = () => window.__comebackCityKartTelemetry;
          const zone = document.querySelector('[data-testid="race-touch-joystick"]');
          const box = zone.getBoundingClientRect();
          const x0 = box.left + box.width / 2;
          const y0 = box.top + box.height / 2;
          const pointer = (type, x) =>
            zone.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y0, isPrimary: true, pointerId: 77, pointerType: 'touch' }));
          // A phone turned `wheel` degrees clockwise, leaned back 35, right-hand edge up.
          const tilt = (wheel) => {
            const rad = Math.PI / 180;
            const up = [Math.cos(wheel * rad) * Math.cos(35 * rad), Math.sin(wheel * rad) * Math.cos(35 * rad), Math.sin(35 * rad)];
            const beta = Math.asin(up[1]) / rad;
            const gamma = Math.atan2(-up[0], up[2]) / rad;
            const reading = Math.abs(gamma) > 90 ? { beta: (beta >= 0 ? 180 : -180) - beta, gamma: gamma - Math.sign(gamma) * 180 } : { beta, gamma };
            window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: reading.beta, gamma: reading.gamma }));
          };
          const REACTION = 300, GAIN = 1.2, GAIN_ERROR = 0.4, HOLD = 350, COARSE = 0.3, TRAVEL = jab ? 200 : quick ? 100 : 300, THUMB_PX = jab || 90, TILT_DEG = 30;
          const start = tel();
          const begin = performance.now();
          const trace = [];
          let travelled = 0;
          let lastProgress = start.routeProgress;
          const queue = [];
          let seen = 0, gain = 1, bump = false, heldAt = -Infinity, thumb = 0, last = begin, frames = 0, down = false, mostSteer = 0, drifts = 0, wasDrift = false, driftMs = 0;
          const fps = [];
          while (performance.now() - begin < seconds * 1000) {
            const now = performance.now();
            const t = tel();
            // Classic's sign: a road centre at a larger heading needs negative (left) steer.
            queue.push({ at: now, want: Math.max(-1, Math.min(1, -(t.thumbAim ?? 0) * GAIN)) });
            while (queue.length && queue[0].at <= now - REACTION) seen = queue.shift().want;
            if (now - heldAt >= HOLD) {
              heldAt = now;
              gain = 1 + (random() * 2 - 1) * GAIN_ERROR;
              bump = random() < 0.5;
            }
            let want = Math.max(-1, Math.min(1, seen * gain));
            if (Math.abs(want) < COARSE) want = bump && Math.abs(want) > 0.05 ? Math.sign(want) * COARSE : 0;
            if (jab) want = Math.abs(seen * gain) > 0.35 ? Math.sign(seen) : 0;
            const step = (2 / TRAVEL) * (now - last);
            thumb += Math.max(-step, Math.min(step, want - thumb));
            last = now;
            if (input === 'tilt') {
              tilt(thumb * TILT_DEG);
            } else {
              if (!down) {
                pointer('pointerdown', x0);
                down = true;
              }
              pointer('pointermove', x0 + thumb * THUMB_PX);
            }
            frames += 1;
            mostSteer = Math.max(mostSteer, Math.abs(t.steer));
            if (t.drift && !wasDrift) drifts += 1;
            wasDrift = Boolean(t.drift);
            if (t.drift) driftMs += 16;
            let delta = t.routeProgress - lastProgress;
            if (delta > 0.5) delta -= 1;
            if (delta < -0.5) delta += 1;
            travelled += delta;
            lastProgress = t.routeProgress;
            if (typeof t.fpsEstimate === 'number') fps.push(t.fpsEstimate);
            if (frames % 300 === 0) trace.push(`${((now - begin) / 1000).toFixed(0)}s lap ${t.lap} p ${t.routeProgress} v ${t.speed} lane ${t.lane} wrongWay ${t.wrongWay ?? '-'} fin ${t.finished ?? '-'}`);
            await new Promise((resolve) => setTimeout(resolve, 16));
          }
          if (down) pointer('pointerup', x0);
          const end = tel();
          // Summed frame by frame: the lap counter ticks a moment after the track
          // position wraps, and a run ending in between read as no progress.
          const covered = travelled;
          return {
            covered,
            trace,
            drifts,
            driftSeconds: driftMs / 1000,
            fps: fps.length ? fps.reduce((a, b) => a + b, 0) / fps.length : null,
            hits: end.classicWallHits - start.classicWallHits,
            mostSteer,
            position: end.position,
            rescues: end.rescues - start.rescues,
            spinOuts: end.spinOuts - start.spinOuts,
          };
        },
        { input: config.input, jab: config.jab || 0, quick: Boolean(config.quick), seconds: SECONDS, seed }
      );
      rows.push({ ...config, ...result, errors: pageErrors.length, seed });
      const perLap = (value) => (result.covered > 0.05 ? (value / result.covered).toFixed(1) : 'n/a');
      console.log(
        `${(config.jab ? 'jab' : config.quick ? 'quick' : config.input).padEnd(5)} help ${config.help.padEnd(5)} steer ${config.sensitivity.padEnd(6)} seed ${seed}: ` +
          `${(result.covered * 100).toFixed(0).padStart(3)}% of a lap in ${SECONDS} s, wall hits ${String(result.hits).padStart(3)} (${perLap(result.hits)} a lap), ` +
          `spin-outs ${result.spinOuts}, rescues ${result.rescues}, drifts ${result.drifts} (${result.driftSeconds.toFixed(0)} s sliding), most steer ${result.mostSteer.toFixed(2)}, place ${result.position}, ` +
          `${result.fps ? `${result.fps.toFixed(0)} fps` : 'fps n/a'}${pageErrors.length ? `, PAGE ERRORS ${pageErrors.join(' | ')}` : ''}${config.note ? `  <- ${config.note}` : ''}`
      );
      if (process.argv.includes('--trace')) console.log(result.trace.join('\n'));
      await context.close();
    }
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  server.kill();
}
if (process.argv.includes('--json')) console.log(JSON.stringify(rows));
