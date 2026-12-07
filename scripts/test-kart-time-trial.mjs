// Time trial in a real browser: the chased ghost, the live gap, the lap
// split and the medal.
//
// The maths has unit tests (test-kart-time-trial-targets, test-kart-staff-
// ghosts). This checks what those cannot see, in the built game, with the
// game's own autoplay driver at the wheel:
//   - a first time trial fetches the track's staff ghosts and chases BRONZE,
//     says so on the HUD, and shows a gap that changes and reads "ahead";
//   - the lap line flashes the split; the finish shows a medal and the next
//     target, saves the medal, and "Race again" moves on to the next ghost;
//   - with a saved best that is faster, the HUD says YOUR BEST, the gap reads
//     "behind", on a phone-landscape screen with Reduce Motion on;
//   - the new plate overlaps no other HUD plate in either layout.
//
//   npm run build:kart && node scripts/test-kart-time-trial.mjs
//   KART_TT_SHOTS=<dir>  also saves pictures, and runs each scene at both sizes
//
// Desktop Chromium only. About four minutes: it drives a whole race.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { chromiumGlArgs } from './lib/chromium-gl-args.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.KART_TT_PORT || 5419);
const external = process.env.KART_TT_URL;
const baseUrl = external || `http://127.0.0.1:${PORT}`;
const shotsDir = process.env.KART_TT_SHOTS || null;
const TRACK = 'comeback-city';
const DESKTOP = { name: 'desktop-1280x720', query: '', viewport: { width: 1280, height: 720 } };
const PHONE = { name: 'phone-932x430', query: '&touchControls=1', viewport: { width: 932, height: 430 } };

const staffFile = JSON.parse(readFileSync(path.join(root, `src/game/race/staffGhosts/${TRACK}.json`), 'utf8'));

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

const failures = [];
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures.push(label);
};

const text = (page, testId) => page.evaluate((id) => document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null, testId);
const gapOf = async (page) => {
  const value = await text(page, 'race-ghost-gap-value');
  return value === null ? null : Number(value.replace('−', '-'));
};
const shot = async (page, layout, name) => {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  await page.screenshot({ path: path.join(shotsDir, `${name}-${layout.name}.png`) });
};

// Every HUD plate the ghost plate could sit on, and whether it does.
const overlaps = (page) =>
  page.evaluate(() => {
    const plate = document.querySelector('[data-testid="race-ghost-gap"]');
    if (!plate) return ['the ghost plate is missing'];
    const a = plate.getBoundingClientRect();
    // Not the touch joystick: it is an invisible zone over the whole left
    // half that every chip on the strip sits above, and the HUD takes no
    // pointer events, so a thumb goes straight through to it.
    const others = [
      ...document.querySelectorAll(
        '.three-kart-race__hud .three-kart-race__badge, .three-kart-race__item-slot, .three-kart-race__coursemap, [data-testid^="race-touch-"]:not([data-testid="race-touch-joystick"])'
      ),
    ].filter((element) => element !== plate && !plate.contains(element));
    const hits = [];
    for (const element of others) {
      const b = element.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) {
        hits.push(element.getAttribute('data-hud-stat') || element.getAttribute('data-testid') || element.className);
      }
    }
    if (a.left < 0 || a.top < 0 || a.right > window.innerWidth || a.bottom > window.innerHeight) hits.push('off screen');
    return hits;
  });

let server = null;
const browsers = [];
try {
  if (!external) {
    server = spawn('npx', ['vite', 'preview', '--config', 'vite.config.kart.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
    if (!(await waitForServer(`${baseUrl}/`, 60000))) throw new Error('preview server did not start (run npm run build:kart first)');
  }

  // A time trial on the default track, autoplay driving, straight into the
  // race. `seed` is extra localStorage for the scene.
  const openTimeTrial = async (layout, seed = {}) => {
    const browser = await chromium.launch({ args: chromiumGlArgs() });
    browsers.push(browser);
    const context = await browser.newContext({ hasTouch: layout === PHONE, viewport: layout.viewport });
    await context.addInitScript((entries) => {
      // KartApp forces a single race under webdriver; this is a time trial.
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      try {
        // Once per browser: "Race again" must see what the first run saved.
        if (window.localStorage.getItem('cc-kart-intro-seen') === '1') return;
        window.localStorage.setItem('cc-kart-intro-seen', '1');
        window.localStorage.setItem('cc-kart-mode', 'timetrial');
        window.localStorage.setItem('cc-kart-class', '100cc');
        for (const [key, value] of Object.entries(entries)) window.localStorage.setItem(key, value);
      } catch {}
    }, seed);
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error).slice(0, 200)));
    await page.goto(`${baseUrl}/?playableAutoplay=1&track=${TRACK}&handling=assisted${layout.query}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__comebackCityKartTelemetry?.timeTrial === true, null, { timeout: 120000 });
    return { browser, page, pageErrors };
  };
  const racing = (page) => page.waitForFunction(() => (window.__comebackCityKartTelemetry?.raceTime ?? 0) > 0.2, null, { timeout: 60000 });

  // ── A first run: chase bronze, win a medal ───────────────────────────────
  const firstRun = async (layout) => {
    const tag = `[${layout.name}] first run`;
    const { browser, page, pageErrors } = await openTimeTrial(layout);
    await page.waitForFunction(() => document.querySelector('[data-testid="race-ghost-target"]'), null, { timeout: 30000 });
    const label = await text(page, 'race-ghost-target');
    check(`${tag}: the HUD names the ghost being chased`, /^vs bronze \d:\d\d\.\d$/.test(label || ''), label);
    const before = await page.evaluate(() => window.__comebackCityKartTelemetry?.raceTime ?? 0);
    if (before === 0) {
      check(`${tag}: no gap is shown on the grid`, (await gapOf(page)) === null);
      await shot(page, layout, '1-start-chasing-bronze');
    }
    await racing(page);
    const seen = [];
    for (let index = 0; index < 12; index += 1) {
      await page.waitForTimeout(700);
      seen.push(await gapOf(page));
    }
    const distinct = new Set(seen.filter((value) => value !== null));
    check(`${tag}: a live gap is shown and it changes`, distinct.size >= 4, seen.join(' '));
    check(`${tag}: the gap is written to the hundredth with its sign`, /^[+−]\d+\.\d\d$/.test((await text(page, 'race-ghost-gap-value')) || ''), await text(page, 'race-ghost-gap-value'));
    // The autoplay lap is the gold lap; bronze is the same lap 15% slower.
    await page.waitForFunction(() => (window.__comebackCityKartTelemetry?.raceTime ?? 0) > 14, null, { timeout: 60000 });
    const ahead = await gapOf(page);
    const sign = await page.evaluate(() => document.querySelector('[data-testid="race-ghost-gap"]')?.getAttribute('data-gap-sign'));
    check(`${tag}: ahead of bronze reads negative, in the "ahead" colour`, ahead < -0.5 && sign === 'up', `${ahead}, ${sign}`);
    const hits = await overlaps(page);
    check(`${tag}: the ghost plate overlaps nothing`, hits.length === 0, hits.join(', '));
    await shot(page, layout, '2-mid-lap-ahead-of-bronze');

    await page.waitForFunction(() => document.querySelector('[data-testid="race-lap-split"]'), null, { timeout: 120000 });
    const split = await text(page, 'race-lap-split');
    check(`${tag}: the lap line flashes the split`, /^Lap 1 −\d+\.\d\d$/.test(split || ''), split);
    await page.waitForTimeout(350);
    await shot(page, layout, '3-lap-split-flash');

    await page.waitForFunction(() => document.querySelector('.three-kart-race__results[data-reveal="shown"]'), null, { timeout: 240000 });
    await page.waitForTimeout(2500);
    const medal = await page.evaluate(() => document.querySelector('[data-testid="race-results-medal"]')?.getAttribute('data-medal') ?? null);
    const medalText = await text(page, 'race-results-medal');
    check(`${tag}: the results show the medal earned`, ['silver', 'gold'].includes(medal) && /medal/i.test(medalText || ''), `${medal}: ${medalText}`);
    const next = await text(page, 'race-results-next-target');
    check(`${tag}: and the next target`, /^Next: /.test(next || '') && !/bronze/i.test(next || ''), next);
    check(`${tag}: no ghost plate over the results`, (await text(page, 'race-ghost-target')) === null);
    const saved = await page.evaluate((key) => JSON.parse(window.localStorage.getItem('cc-kart-results') || '{}')[key] ?? null, TRACK);
    check(`${tag}: the medal is saved with the track's record`, saved?.medal === medal && saved?.bestTime > 0, JSON.stringify(saved));
    await shot(page, layout, '4-results-medal');

    // Race again: the next ghost up, not bronze a second time.
    await page.evaluate(() => document.querySelector('[data-testid="race-results-restart"]').click());
    await page.waitForFunction(() => document.querySelector('[data-testid="race-ghost-target"]'), null, { timeout: 30000 });
    const again = await text(page, 'race-ghost-target');
    check(`${tag}: "Race again" chases the next target`, medal === 'gold' ? /^vs your best /.test(again || '') : /^vs gold /.test(again || ''), again);
    await page.waitForTimeout(600);
    await shot(page, layout, '5-race-again-next-target');
    check(`${tag}: no page errors`, pageErrors.length === 0, pageErrors.join(' | '));
    await browser.close();
  };

  // ── Behind your own best ─────────────────────────────────────────────────
  // The saved best here is a fixture, not a lap anyone drove: the staff run's
  // samples read at the recorder's 0.05 s step, which is that lap at about
  // twice the speed, so the autoplay kart is certain to fall behind it.
  const behindBest = async (layout, { toLapLine }) => {
    const tag = `[${layout.name}] behind your best`;
    const fixture = { character: staffFile.character, kart: staffFile.kart, samples: staffFile.samples, signature: staffFile.signature, time: staffFile.time * (0.05 / staffFile.step) };
    const { browser, page, pageErrors } = await openTimeTrial(layout, {
      'cc-kart-reduced-motion': '1',
      [`cc-kart-ghost-v2-${TRACK}`]: JSON.stringify(fixture),
    });
    await page.waitForFunction(() => document.querySelector('[data-testid="race-ghost-target"]'), null, { timeout: 30000 });
    const label = await text(page, 'race-ghost-target');
    check(`${tag}: a best that beats every medal is the ghost chased`, /^vs your best 1:\d\d\.\d$/.test(label || ''), label);
    await shot(page, layout, '1-start-chasing-your-best');
    await racing(page);
    await page.waitForFunction(() => (window.__comebackCityKartTelemetry?.raceTime ?? 0) > 2.2, null, { timeout: 30000 });
    const early = await gapOf(page);
    await shot(page, layout, '2-mid-lap-behind-your-best');
    await page.waitForTimeout(2500);
    const later = await gapOf(page);
    const sign = await page.evaluate(() => document.querySelector('[data-testid="race-ghost-gap"]')?.getAttribute('data-gap-sign'));
    check(`${tag}: behind reads positive, in the "behind" colour, and grows`, early > 0 && later > early && sign === 'down', `${early} then ${later}, ${sign}`);
    const hits = await overlaps(page);
    check(`${tag}: the ghost plate overlaps nothing`, hits.length === 0, hits.join(', '));
    const moving = await page.evaluate(() => document.querySelector('[data-testid="race-ghost-gap"]').getAnimations({ subtree: true }).length);
    check(`${tag}: the plate has no animation`, moving === 0, `${moving}`);
    if (toLapLine) {
      await page.waitForFunction(() => document.querySelector('[data-testid="race-lap-split"]'), null, { timeout: 120000 });
      const split = await text(page, 'race-lap-split');
      const animation = await page.evaluate(() => getComputedStyle(document.querySelector('.three-kart-race__lap-flash')).animationName);
      check(`${tag}: the split at the lap line reads behind`, /^Lap 1 \+\d+\.\d\d$/.test(split || ''), split);
      check(`${tag}: Reduce Motion holds the lap banner still`, animation === 'none', animation);
      await shot(page, layout, '3-lap-split-flash-behind-reduced-motion');
    }
    check(`${tag}: no page errors`, pageErrors.length === 0, pageErrors.join(' | '));
    await browser.close();
  };

  // ── A cell with no staff ghosts behaves as it always did ─────────────────
  const noStaffCell = async () => {
    const tag = '[retro] no staff ghosts';
    const { browser, page, pageErrors } = await openTimeTrial(DESKTOP, { 'cc-kart-handling': 'retro' });
    // The address asks for Assisted; go again asking for Retro.
    await page.goto(`${baseUrl}/?playableAutoplay=1&track=${TRACK}&handling=retro`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__comebackCityKartTelemetry?.timeTrial === true, null, { timeout: 120000 });
    await racing(page);
    await page.waitForTimeout(1500);
    check(`${tag}: a first Retro time trial has no ghost plate`, (await text(page, 'race-ghost-target')) === null);
    check(`${tag}: no page errors`, pageErrors.length === 0, pageErrors.join(' | '));
    await browser.close();
  };

  await firstRun(DESKTOP);
  await behindBest(PHONE, { toLapLine: true });
  await noStaffCell();
  if (shotsDir) {
    await firstRun(PHONE);
    await behindBest(DESKTOP, { toLapLine: false });
  }
} catch (error) {
  check('time trial gate ran to the end', false, String(error).slice(0, 300));
} finally {
  for (const browser of browsers) await browser.close().catch(() => {});
  server?.kill();
}

if (failures.length) {
  console.log(`\n${failures.length} time-trial check(s) failed.`);
  process.exit(1);
}
console.log('\nPASS: chased-ghost label, live gap, lap split, medal, next target and saved medal in the built game');
