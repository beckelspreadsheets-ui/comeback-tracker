// Touch steering in a real browser: tilt and the thumb flick.
//
// The maths has unit tests (test-kart-tilt-steer, test-kart-touch-flick).
// This checks the wiring those cannot see, in the built game with the touch
// controls on:
//   - tilt steers the kart the way the phone is turned, either way round,
//     with NO help from screen.orientation (desktop Chromium reports 0 for a
//     landscape window, which is the case that used to fall back to raw
//     gamma and steer by leaning the phone back and forth);
//   - a saved "Tilt on" asks iOS for motion access again on the first touch
//     of a new launch (iOS forgets the permission, the game remembered the
//     choice, and the toggle read "on" with no readings);
//   - a quick steer on the thumb stick does not start a drift, a deliberate
//     flick does, and the drift ends when the thumb lifts.
//
//   npm run build:kart && node scripts/test-kart-touch-controls.mjs
//
// Desktop Chromium with synthetic sensor and pointer events. It does not
// show how any of this feels in the hand; only a phone does.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { chromiumGlArgs } from './lib/chromium-gl-args.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.KART_TOUCH_PORT || 5417);
const external = process.env.KART_TOUCH_URL;
const baseUrl = external || `http://127.0.0.1:${PORT}`;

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

// A phone turned `wheel` degrees clockwise (as the player sees it) and leaned
// back `lean` degrees, as the browser reports it. side +1: the phone's
// right-hand short edge is up; -1: the left-hand one.
const pose = (wheel, lean, side) => {
  const rad = Math.PI / 180;
  const turn = side * wheel;
  const up = [side * Math.cos(turn * rad) * Math.cos(lean * rad), Math.sin(turn * rad) * Math.cos(lean * rad), Math.sin(lean * rad)];
  const beta = Math.asin(up[1]) / rad;
  const gamma = Math.atan2(-up[0], up[2]) / rad;
  return Math.abs(gamma) > 90 ? { beta: (beta >= 0 ? 180 : -180) - beta, gamma: gamma - Math.sign(gamma) * 180 } : { beta, gamma };
};

const failures = [];
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures.push(label);
};

let server = null;
let browser = null;
try {
  if (!external) {
    server = spawn('npx', ['vite', 'preview', '--config', 'vite.config.kart.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
    if (!(await waitForServer(`${baseUrl}/`, 60000))) throw new Error('preview server did not start (run npm run build:kart first)');
  }
  browser = await chromium.launch({ args: chromiumGlArgs() });

  // The steer numbers checked below are the High sensitivity level (the reach
  // before the setting existed); pass sensitivity: null for a fresh install.
  const openRace = async ({ handling = 'assisted', savedTilt = false, iosPermission = false, sensitivity = 'high' } = {}) => {
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 932, height: 430 } });
    await context.addInitScript(
      ({ savedTilt: saved, iosPermission: ios, sensitivity: level }) => {
        Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
        try {
          window.localStorage.setItem('cc-kart-intro-seen', '1');
          if (saved) window.localStorage.setItem('cc-kart-tilt', '1');
          if (level && !window.localStorage.getItem('cc-kart-steer-sensitivity')) window.localStorage.setItem('cc-kart-steer-sensitivity', level);
        } catch {}
        if (ios) {
          window.__motionAsks = 0;
          window.DeviceOrientationEvent.requestPermission = async () => {
            window.__motionAsks += 1;
            return 'granted';
          };
        }
      },
      { iosPermission, savedTilt, sensitivity }
    );
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error).slice(0, 200)));
    await page.goto(`${baseUrl}/?touchControls=1`, { waitUntil: 'networkidle' });
    // Through the real setup screen: single race, Comeback City, the chosen
    // handling, Start. In-page clicks, so the setup screen is not kept alive.
    await page.waitForFunction(() => document.querySelector('[data-testid="race-character-start"]'), null, { timeout: 60000 });
    for (const id of ['race-mode-single', 'race-track-comeback-city', `race-handling-${handling}`, 'race-character-start']) {
      await page.evaluate((testId) => document.querySelector(`[data-testid="${testId}"]`).click(), id);
      await page.waitForTimeout(200);
    }
    await page.waitForFunction(() => document.querySelector('[data-testid="race-touch-tilt"]'), null, { timeout: 60000 });
    // Lights out and rolling (touch sessions accelerate by themselves).
    await page.waitForFunction(() => (window.__comebackCityKartTelemetry?.speed ?? 0) > 40, null, { timeout: 60000 });
    return { context, page, pageErrors };
  };
  const telemetry = (page) => page.evaluate(() => ({ ...window.__comebackCityKartTelemetry }));
  // Hold a phone pose for `ms`, sending readings at 60 a second, and return
  // the kart's steer at the end.
  const hold = (page, reading, ms = 700) =>
    page.evaluate(
      async ({ reading: r, ms: duration }) => {
        const end = performance.now() + duration;
        while (performance.now() < end) {
          window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: r.beta, gamma: r.gamma }));
          await new Promise((resolve) => setTimeout(resolve, 16));
        }
        return window.__comebackCityKartTelemetry?.steer ?? null;
      },
      { ms, reading }
    );

  // ── Tilt ────────────────────────────────────────────────────────────────
  {
    const { context, page, pageErrors } = await openRace();
    const angle = await page.evaluate(() => window.screen?.orientation?.angle ?? null);
    console.log(`screen.orientation.angle here: ${angle} (the game must not need it)`);
    const before = await telemetry(page);
    check('tilt is off to begin with and the kart steers straight', Math.abs(before.steer) < 0.05, `steer ${before.steer}`);
    await page.evaluate(() => document.querySelector('[data-testid="race-touch-tilt"]').click());
    await page.waitForFunction(() => document.querySelector('[data-testid="race-touch-tilt"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5000 });

    for (const side of [1, -1]) {
      const name = side === 1 ? 'right-hand edge up' : 'left-hand edge up';
      for (const lean of [20, 50]) {
        const right = await hold(page, pose(25, lean, side));
        check(`${name}, leaned back ${lean}: turning clockwise steers right`, right > 0.5, `steer ${right}`);
        const left = await hold(page, pose(-25, lean, side));
        check(`${name}, leaned back ${lean}: turning anticlockwise steers left`, left < -0.5, `steer ${left}`);
      }
      const level = await hold(page, pose(0, 35, side));
      check(`${name}: held level steers straight`, Math.abs(level) < 0.05, `steer ${level}`);
      const gentle = await hold(page, pose(12, 35, side));
      check(`${name}: a 12 degree turn steers gently right`, gentle > 0.1 && gentle < 0.45, `steer ${gentle}`);
    }
    // Leaning the phone back and forth with the wheel level is not steering.
    const leanOnly = await hold(page, pose(0, 65, 1));
    check('leaning the phone back without turning it does not steer', Math.abs(leanOnly) < 0.05, `steer ${leanOnly}`);

    // The thumb wins over tilt while it is down, and tilt comes back after.
    await hold(page, pose(25, 35, 1), 300);
    const thumb = await page.evaluate(async () => {
      const zone = document.querySelector('[data-testid="race-touch-joystick"]');
      const box = zone.getBoundingClientRect();
      const at = (type, x) =>
        zone.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: box.top + box.height / 2, isPrimary: true, pointerId: 7, pointerType: 'touch' }));
      const x0 = box.left + box.width / 2;
      at('pointerdown', x0);
      const end = performance.now() + 600;
      let x = x0;
      while (performance.now() < end) {
        x = Math.max(x0 - 96, x - 3);
        at('pointermove', x);
        window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 25, gamma: -60 }));
        await new Promise((resolve) => setTimeout(resolve, 16));
      }
      const during = window.__comebackCityKartTelemetry.steer;
      at('pointerup', x);
      return during;
    });
    check('a thumb drag left wins over a tilt right', thumb < -0.5, `steer ${thumb}`);
    const after = await hold(page, pose(25, 35, 1));
    check('tilt steers again once the thumb lifts', after > 0.5, `steer ${after}`);

    await page.evaluate(() => document.querySelector('[data-testid="race-touch-tilt"]').click());
    await page.waitForFunction(() => document.querySelector('[data-testid="race-touch-tilt"]')?.getAttribute('aria-pressed') === 'false', null, { timeout: 5000 });
    const off = await hold(page, pose(25, 35, 1));
    check('with tilt switched off, tilting does nothing', Math.abs(off) < 0.05, `steer ${off}`);
    check('no page errors (tilt)', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // ── Tilt in Retro: Classic squares the stick, tilt must not be squared twice ──
  {
    const { context, page, pageErrors } = await openRace({ handling: 'retro' });
    await page.evaluate(() => document.querySelector('[data-testid="race-touch-tilt"]').click());
    await page.waitForFunction(() => document.querySelector('[data-testid="race-touch-tilt"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5000 });
    // 15 degrees is about a third of the turn (0.34). Classic turns
    // stick^2, so the stick has to read about 0.58 for the kart to get it;
    // the tilt curve alone (0.34) would be an eighth of the turn.
    const gentle = await hold(page, pose(15, 35, 1));
    check('Retro: a 15 degree tilt asks for about a third of the turn', gentle ** 2 > 0.27 && gentle ** 2 < 0.42, `stick ${gentle}, turn ${(gentle ** 2).toFixed(2)}`);
    const full = await hold(page, pose(32, 35, 1));
    check('Retro: a 30 degree tilt is full lock', full > 0.97, `stick ${full}`);
    const left = await hold(page, pose(-15, 35, -1));
    check('Retro: and the same to the left, the other way round', left < 0 && left ** 2 > 0.27 && left ** 2 < 0.42, `stick ${left}`);
    // The thumb in Retro: half a drag (48 of 96 px) asks for about 40% of
    // the turn (its own 1.3 curve), not the sixth that both curves gave.
    await page.evaluate(() => document.querySelector('[data-testid="race-touch-tilt"]').click());
    const halfDrag = await page.evaluate(async () => {
      const zone = document.querySelector('[data-testid="race-touch-joystick"]');
      const box = zone.getBoundingClientRect();
      const y = box.top + box.height / 2;
      const x0 = box.left + box.width / 2;
      const at = (type, x) => zone.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, isPrimary: true, pointerId: 11, pointerType: 'touch' }));
      at('pointerdown', x0);
      const end = performance.now() + 900;
      let x = x0;
      while (performance.now() < end) {
        x = Math.min(x0 + 48, x + 2);
        at('pointermove', x);
        await new Promise((resolve) => setTimeout(resolve, 16));
      }
      const steer = window.__comebackCityKartTelemetry.steer;
      at('pointerup', x);
      return steer;
    });
    check('Retro: half a thumb drag asks for about 40% of the turn', halfDrag ** 2 > 0.33 && halfDrag ** 2 < 0.48, `stick ${halfDrag}, turn ${(halfDrag ** 2).toFixed(2)}`);
    check('no page errors (Retro tilt)', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // ── Saved "Tilt on" on a new launch (iOS motion permission) ─────────────
  {
    const { context, page, pageErrors } = await openRace({ iosPermission: true, savedTilt: true });
    const pressed = await page.evaluate(() => document.querySelector('[data-testid="race-touch-tilt"]').getAttribute('aria-pressed'));
    check('the saved choice shows as Tilt on', pressed === 'true');
    check('nothing asks for motion access before a touch', (await page.evaluate(() => window.__motionAsks)) === 0);
    await page.touchscreen.tap(466, 120);
    await page.waitForFunction(() => window.__motionAsks > 0, null, { timeout: 5000 }).catch(() => {});
    check('the first touch asks for motion access, once', (await page.evaluate(() => window.__motionAsks)) === 1);
    await page.touchscreen.tap(466, 120);
    await page.waitForTimeout(300);
    check('a second touch does not ask again', (await page.evaluate(() => window.__motionAsks)) === 1);
    const steer = await hold(page, pose(25, 35, 1));
    check('and tilt steers', steer > 0.5, `steer ${steer}`);
    check('no page errors (saved tilt)', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // ── Thumb stick: quick steer against flick ──────────────────────────────
  {
    const { context, page, pageErrors } = await openRace();
    // Drag `px` in `ms`, hold `holdMs`, and report the drift state while the
    // thumb is still down. Position follows the clock, so the speed is right
    // even when a timer fires late.
    const drag = (px, ms, holdMs = 500) =>
      page.evaluate(
        async ({ px: distance, ms: duration, holdMs: rest }) => {
          const zone = document.querySelector('[data-testid="race-touch-joystick"]');
          const box = zone.getBoundingClientRect();
          const y = box.top + box.height / 2;
          const x0 = box.left + box.width / 2 - distance / 2;
          const at = (type, x) => zone.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, isPrimary: true, pointerId: 9, pointerType: 'touch' }));
          at('pointerdown', x0);
          const start = performance.now();
          let x = x0;
          for (;;) {
            await new Promise((resolve) => requestAnimationFrame(resolve));
            const t = Math.min(1, (performance.now() - start) / duration);
            x = x0 + distance * t;
            at('pointermove', x);
            if (t >= 1) break;
          }
          const until = performance.now() + rest;
          let drifted = false;
          while (performance.now() < until) {
            at('pointermove', x);
            drifted = drifted || window.__comebackCityKartTelemetry.drift;
            await new Promise((resolve) => setTimeout(resolve, 16));
          }
          const held = window.__comebackCityKartTelemetry.drift;
          at('pointerup', x);
          await new Promise((resolve) => setTimeout(resolve, 250));
          return { after: window.__comebackCityKartTelemetry.drift, drifted, held };
        },
        { holdMs, ms, px }
      );
    await page.waitForFunction(() => (window.__comebackCityKartTelemetry?.speed ?? 0) > 80, null, { timeout: 30000 });
    const steady = await drag(96, 300);
    check('a steady steer to full lock does not drift', !steady.drifted);
    // 96 px in 85 ms is 1.1 px/ms: the old single-step test (0.9 px/ms)
    // called this a flick.
    const quick = await drag(-96, 85);
    check('a quick steer to full lock does not drift', !quick.drifted);
    const quickBack = await drag(96, 85);
    check('a quick steer back does not drift', !quickBack.drifted);
    await page.waitForFunction(() => (window.__comebackCityKartTelemetry?.speed ?? 0) > 80, null, { timeout: 30000 });
    const flick = await drag(150, 55);
    check('a deliberate flick starts a drift', flick.drifted, JSON.stringify(flick));
    check('and the drift ends when the thumb lifts', !flick.after);
    check('no page errors (thumb stick)', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // Steering sensitivity: a fresh install starts on Low, the pill cycles
  // Low, Med, High and the choice is saved.
  {
    const { context, page, pageErrors } = await openRace({ sensitivity: null });
    const pill = () => page.evaluate(() => document.querySelector('[data-testid="race-touch-steer-sensitivity"]')?.textContent.trim());
    const tap = () => page.evaluate(() => document.querySelector('[data-testid="race-touch-steer-sensitivity"]').click());
    check('a fresh install starts on Steer Low', (await pill()) === 'Steer Low', await pill());
    const steerAfterDrag = () =>
      page.evaluate(async () => {
        const zone = document.querySelector('[data-testid="race-touch-joystick"]');
        const box = zone.getBoundingClientRect();
        const y = box.top + box.height / 2;
        const x0 = box.left + box.width / 2;
        const at = (type, x) => zone.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, isPrimary: true, pointerId: 31, pointerType: 'touch' }));
        at('pointerdown', x0);
        for (let i = 1; i <= 12; i += 1) {
          at('pointermove', x0 + i * 8);
          await new Promise((resolve) => setTimeout(resolve, 30));
        }
        const until = performance.now() + 700;
        while (performance.now() < until) {
          at('pointermove', x0 + 96);
          await new Promise((resolve) => setTimeout(resolve, 16));
        }
        const steer = window.__comebackCityKartTelemetry.steer;
        at('pointerup', x0 + 96);
        await new Promise((resolve) => setTimeout(resolve, 400));
        return steer;
      });
    await page.waitForFunction(() => (window.__comebackCityKartTelemetry?.speed ?? 0) > 40, null, { timeout: 30000 });
    const low = await steerAfterDrag();
    check('Low: the old full-lock drag asks for under half the steer', low > 0.2 && low < 0.5, `steer ${low}`);
    await tap();
    check('a tap moves it to Steer Med', (await pill()) === 'Steer Med', await pill());
    const medium = await steerAfterDrag();
    check('Med steers more than Low from the same drag', medium > low + 0.1 && medium < 0.8, `steer ${medium}`);
    await tap();
    check('another tap moves it to Steer High', (await pill()) === 'Steer High', await pill());
    const high = await steerAfterDrag();
    check('High: the same drag is full lock', high > 0.95, `steer ${high}`);
    check('the choice is saved', (await page.evaluate(() => window.localStorage.getItem('cc-kart-steer-sensitivity'))) === 'high');
    await tap();
    check('and a third tap wraps back to Steer Low', (await pill()) === 'Steer Low', await pill());
    check('Assisted shows no steering help pill', (await page.evaluate(() => document.querySelector('[data-testid="race-touch-steer-help"]'))) === null);
    check('no page errors (steer sensitivity)', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }

  // Steering help (Retro / Classic Mix on touch): starts on Light, the pill
  // cycles Light, Full, Off, the choice is saved, and the help is really
  // steering: with the thumb off the glass the kart is turned toward the road.
  {
    const { context, page, pageErrors } = await openRace({ handling: 'retro' });
    const pill = () => page.evaluate(() => document.querySelector('[data-testid="race-touch-steer-help"]')?.textContent.trim());
    const tap = () => page.evaluate(() => document.querySelector('[data-testid="race-touch-steer-help"]').click());
    check('Retro on touch starts on Help Light', (await pill()) === 'Help Light', await pill());
    await page.waitForFunction(() => (window.__comebackCityKartTelemetry?.speed ?? 0) > 60, null, { timeout: 30000 });
    const helpSeen = async (ms) =>
      page.evaluate(async (duration) => {
        let most = 0;
        const until = performance.now() + duration;
        while (performance.now() < until) {
          most = Math.max(most, Math.abs(window.__comebackCityKartTelemetry.classicHelpYaw || 0));
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        return most;
      }, ms);
    const light = await helpSeen(12000);
    check('Light: hands off, the help turns the kart toward the road', light > 0.02 && light <= 2.6, `most ${light} rad/s`);
    await tap();
    check('a tap moves it to Help Full', (await pill()) === 'Help Full', await pill());
    await tap();
    check('another tap moves it to Help Off', (await pill()) === 'Help Off', await pill());
    check('the choice is saved', (await page.evaluate(() => window.localStorage.getItem('cc-kart-steer-help'))) === 'off');
    await page.waitForTimeout(600);
    const off = await helpSeen(4000);
    check('Off: the help does nothing', off === 0, `most ${off} rad/s`);
    await tap();
    check('and a third tap wraps back to Help Light', (await pill()) === 'Help Light', await pill());
    check('no page errors (steering help)', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close();
  }
} catch (error) {
  console.error(error);
  failures.push(String(error).slice(0, 200));
} finally {
  await browser?.close().catch(() => {});
  server?.kill();
}

if (failures.length) {
  console.error(`TOUCH CONTROLS FAILED: ${failures.length} check(s)`);
  process.exit(1);
}
console.log('TOUCH CONTROLS PASSED');
