// Touch steering sensitivity (src/game/race/steerSensitivity.js).
import assert from 'node:assert/strict';
import {
  DEFAULT_STEER_SENSITIVITY, nextSteerSensitivity, normalizeSteerSensitivity, STEER_SENSITIVITY,
  STEER_SENSITIVITY_ORDER, steerSensitivityTune, thumbTurn,
} from '../src/game/race/steerSensitivity.js';
import { TILT_LOCK_DEG, tiltAxis } from '../src/game/race/tiltSteer.js';

// Unknown or missing saved values fall back to the default; the button cycles
// through every level and wraps.
assert.equal(normalizeSteerSensitivity(undefined), DEFAULT_STEER_SENSITIVITY);
assert.equal(normalizeSteerSensitivity('turbo'), DEFAULT_STEER_SENSITIVITY);
let level = 'low';
assert.equal(nextSteerSensitivity(undefined), 'high');
const seen = [];
for (let i = 0; i < STEER_SENSITIVITY_ORDER.length; i += 1) { seen.push(level); level = nextSteerSensitivity(level); }
assert.deepEqual(seen, STEER_SENSITIVITY_ORDER);
assert.equal(level, 'low');

// High is the steering as it was before the setting: 96 px for full lock.
assert.equal(thumbTurn(96, { sensitivity: 'high' }).turn, 1);
assert.equal(thumbTurn(-96, { sensitivity: 'high' }).turn, -1);
assert.ok(Math.abs(thumbTurn(48, { sensitivity: 'high' }).turn - 0.5 ** 1.3) < 1e-9);

// Each lower level asks for less turn from the same thumb travel, and never
// more than its cap.
for (const px of [20, 48, 96, 140, 400]) {
  const [low, medium, high] = STEER_SENSITIVITY_ORDER.map((key) => thumbTurn(px, { sensitivity: key }).turn);
  assert.ok(low < medium && medium <= high, `${px}px: ${low} ${medium} ${high}`);
}
for (const key of STEER_SENSITIVITY_ORDER) {
  assert.equal(thumbTurn(9999, { sensitivity: key }).turn, STEER_SENSITIVITY[key].cap);
  assert.equal(thumbTurn(0, { sensitivity: key }).turn, 0);
}
// Low is the gentlest: the drag that is full lock on High is under half of
// the turn. The default is the middle level.
assert.equal(DEFAULT_STEER_SENSITIVITY, 'medium');
assert.ok(thumbTurn(96, { sensitivity: 'low' }).turn < 0.5);
assert.ok(thumbTurn(96, {}).turn > 0.5 && thumbTurn(96, {}).turn < 0.8);

// Tilt uses the same reach: the phone must turn further for full lock.
const tiltAt = (deg, key) => {
  const tune = steerSensitivityTune(key);
  return tiltAxis(deg, { lock: TILT_LOCK_DEG * tune.reach }) * tune.cap;
};
assert.equal(tiltAt(30, 'high'), 1);
assert.ok(tiltAt(30, 'low') < 0.5);
assert.ok(tiltAt(20, 'low') < tiltAt(20, 'medium') && tiltAt(20, 'medium') < tiltAt(20, 'high'));

// The flick is judged in thumb travel at the High reach (the race divides the
// thumb's position by the level's reach). Centre to full lock in a tenth of a
// second is a quick steer on every level; in half that time it is a flick on
// every level.
{
  const { createFlickDetector } = await import('../src/game/race/touchFlick.js');
  const sweep = (px, ms, reach, hz) => {
    const detector = createFlickDetector();
    detector.reset(0, 0);
    let flicked = false;
    const stepMs = 1000 / hz;
    for (let t = stepMs; t <= ms + 1e-6; t += stepMs) flicked = detector.push(t, ((px * t) / ms) / reach) || flicked;
    return flicked;
  };
  for (const key of STEER_SENSITIVITY_ORDER) {
    const reach = steerSensitivityTune(key).reach;
    const lock = 96 * reach;
    for (const hz of [60, 120]) {
      assert.equal(sweep(lock, 100, reach, hz), false, `${key} at ${hz} Hz: centre to full lock in 100 ms is a steer`);
      assert.equal(sweep(lock, 50, reach, hz), true, `${key} at ${hz} Hz: centre to full lock in 50 ms is a flick`);
    }
    // What went wrong: judged in raw pixels, the same 100 ms steer on Low is a flick.
    if (key === 'low') assert.equal(sweep(lock, 100, 1, 60), true, 'raw pixels on Low: the quick steer reads as a flick');
  }
}

console.log('kart steer sensitivity: ok');
