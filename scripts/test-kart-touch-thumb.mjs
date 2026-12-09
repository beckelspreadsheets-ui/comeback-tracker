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
  check(light.hits <= 12 && light.hits < off.hits / 3, 'Light: a handful of wall hits a lap, under a third of the unhelped count', `${light.hits.toFixed(1)} against ${off.hits.toFixed(1)}`);
  check(light.lap < off.lap * 0.8, 'Light: laps are at least a fifth quicker than unhelped', `${light.lap.toFixed(1)} s against ${off.lap.toFixed(1)} s`);
  check(full.hits <= light.hits + 1, 'Full is no worse than Light for wall hits', `${full.hits.toFixed(1)} against ${light.hits.toFixed(1)}`);
  // Still a driving game: on Light a kart nobody steers loses a lot of time.
  check(light.unsteeredLap > light.lap * 1.25, 'Light: a kart nobody steers is over a quarter slower than the clumsy thumb', `${light.unsteeredLap.toFixed(0)} s against ${light.lap.toFixed(1)} s, ${light.unsteeredContact.toFixed(0)} s on the wall`);
  const careful = row(track, 'careful', 'light');
  check(careful.finished === careful.runs && careful.hits <= 12, 'Light: the careful thumb (brakes for corners) finishes with a handful of hits', `${careful.hits.toFixed(1)} hits a lap`);
}

process.stdout.write(`\n${failures ? `${failures} FAILURES` : 'PASS: Classic is survivable for a clumsy thumb with the help, and still needs steering'}\n`);
if (failures) process.exit(1);
