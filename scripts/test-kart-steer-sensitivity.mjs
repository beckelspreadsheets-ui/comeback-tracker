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
// The default is the gentlest: the same drag that was full lock is now under
// half of the turn.
assert.equal(DEFAULT_STEER_SENSITIVITY, 'low');
assert.ok(thumbTurn(96, { sensitivity: 'low' }).turn < 0.5);

// Tilt uses the same reach: the phone must turn further for full lock.
const tiltAt = (deg, key) => {
  const tune = steerSensitivityTune(key);
  return tiltAxis(deg, { lock: TILT_LOCK_DEG * tune.reach }) * tune.cap;
};
assert.equal(tiltAt(30, 'high'), 1);
assert.ok(tiltAt(30, 'low') < 0.5);
assert.ok(tiltAt(20, 'low') < tiltAt(20, 'medium') && tiltAt(20, 'medium') < tiltAt(20, 'high'));

console.log('kart steer sensitivity: ok');
