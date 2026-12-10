// Classic handling must be survivable for a clumsy thumb (the touch steering
// help), and must still need driving.
//
//   node scripts/test-kart-touch-thumb.mjs
//
// The driver is scripts/probe-touch-thumb.mjs: it looks ahead like a person,
// reacts 0.3 s late, cannot hold a fine amount of steer and never lifts off.
// It is a model, not a person: this gate keeps a change from making clumsy
// steering unsurvivable again; it cannot say the steering feels good.
import { thumbReport } from './probe-touch-thumb.mjs';

let failures = 0;
const check = (ok, label, detail = '') => {
  if (!ok) failures += 1;
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}\n`);
};

const rows = thumbReport();
const row = (track, driver, help) => rows.find((entry) => entry.track === track && entry.driver === driver && entry.help === help);
for (const track of [...new Set(rows.map((entry) => entry.track))]) {
  const off = row(track, 'casual', 'off');
  const light = row(track, 'casual', 'light');
  const full = row(track, 'casual', 'full');
  process.stdout.write(`\n${track}\n`);
  // The baseline has to stay bad, or this gate is measuring nothing.
  check(off.hits > 20, 'without help the clumsy thumb is on the walls all lap', `${off.hits.toFixed(1)} hits a lap, ${off.lap.toFixed(0)} s laps`);
  check(light.finished === light.runs, 'Light: every run finishes', `${light.finished}/${light.runs}`);
  // Measured 2.4-4.5 a lap (audit, 20 seeds: 3.3, worst single run 8.0).
  check(light.hits <= 7 && light.worstHits <= 11, 'Light: a handful of wall hits a lap, and no single run a bad one', `${light.hits.toFixed(1)} a lap, worst run ${light.worstHits.toFixed(1)}, against ${off.hits.toFixed(1)} unhelped`);
  check(light.lap < off.lap * 0.7, 'Light: laps are at least 30% quicker than unhelped', `${light.lap.toFixed(1)} s against ${off.lap.toFixed(1)} s`);
  // What the help is worth to a driver who does not need it. It is not
  // nothing (2.1 s on Comeback City); this keeps it from growing.
  check(off.competentLap - light.competentLap <= 2.6, 'Light: worth no more than 2.6 s a lap to a competent driver', `${off.competentLap.toFixed(1)} s unhelped, ${light.competentLap.toFixed(1)} s on Light, ${full.competentLap.toFixed(1)} s on Full`);
  check(light.competentLap <= off.competentLap + 0.3, 'Light: never slows a competent driver', `${light.competentLap.toFixed(1)} s against ${off.competentLap.toFixed(1)} s`);
  check(full.hits <= light.hits + 1, 'Full is no worse than Light for wall hits', `${full.hits.toFixed(1)} against ${light.hits.toFixed(1)}`);
  // Still a driving game: on Light a kart nobody steers loses a lot of time.
  check(light.unsteeredLap > light.lap * 1.25, 'Light: a kart nobody steers is over a quarter slower than the clumsy thumb', `${light.unsteeredLap.toFixed(0)} s against ${light.lap.toFixed(1)} s, ${light.unsteeredContact.toFixed(0)} s on the wall`);
  // All-or-nothing steering is how a new player drives, and the first
  // version of the help did not survive it.
  for (const help of ['light', 'full']) {
    const jab = row(track, 'jab', help);
    check(jab.finished === jab.runs && jab.hits <= 5 && jab.worstHits <= 9, `${help}: a jabbing thumb (full lock or nothing) finishes with a handful of wall hits`, `${jab.hits.toFixed(1)} hits a lap, ${jab.lap.toFixed(1)} s laps`);
  }
  // Hits are only the hard ones. Scraping along the barrier feels like
  // hitting the sides too, so time on the wall is held down as well.
  for (const driver of ['casual', 'jab']) {
    const entry = row(track, driver, 'light');
    // Measured 0.2-1.6 s a lap on Light. Not a comparison with unhelped (an
    // unhelped kart bounces off the wall rather than scraping along it, so
    // its figure is similar): a cap on scraping itself.
    check(entry.contact <= 2.5, `Light: the ${driver} thumb spends little time scraping the wall`, `${entry.contact.toFixed(1)} s a lap, ${entry.runoff.toFixed(1)} s on the run-off`);
  }
  const careful = row(track, 'careful', 'light');
  check(careful.finished === careful.runs && careful.hits <= 12, 'Light: the careful thumb (brakes for corners) finishes with a handful of hits', `${careful.hits.toFixed(1)} hits a lap`);
}

process.stdout.write(`\n${failures ? `${failures} FAILURES` : 'PASS: on Light a clumsy or jabbing thumb survives Classic, a kart nobody steers does not, and the help is worth little to a competent driver. Full drives itself and is not held to that.'}\n`);
if (failures) process.exit(1);
