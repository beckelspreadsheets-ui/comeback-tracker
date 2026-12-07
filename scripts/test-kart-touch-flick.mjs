// Flick-to-drift detection (src/game/race/touchFlick.js).
import assert from 'node:assert/strict';
import { createFlickDetector, FLICK_MIN_TRAVEL_PX } from '../src/game/race/touchFlick.js';

// Drag the thumb `px` in `ms` at a steady speed, sampled every `stepMs`
// (16.7 = a 60 Hz phone, 8.3 = 120 Hz). Returns whether a flick fired.
const drag = (px, ms, stepMs, { detector = createFlickDetector(), from = 0, startAt = 0 } = {}) => {
  if (startAt === 0 && from === 0) detector.reset(0, 0);
  let fired = false;
  for (let t = stepMs; t < ms + stepMs - 1e-9; t += stepMs) {
    const at = Math.min(t, ms);
    fired = detector.push(startAt + at, from + (px * at) / ms) || fired;
  }
  return fired;
};

for (const stepMs of [16.7, 8.3]) {
  const hz = stepMs > 10 ? '60 Hz' : '120 Hz';
  // Ordinary steering never drifts: slow, brisk, and centre to full lock in
  // a tenth of a second, either way.
  assert.equal(drag(96, 400, stepMs), false, `${hz}: slow steer`);
  assert.equal(drag(96, 150, stepMs), false, `${hz}: brisk steer`);
  assert.equal(drag(96, 100, stepMs), false, `${hz}: quick steer to full lock`);
  assert.equal(drag(-96, 100, stepMs), false, `${hz}: quick steer left`);
  // A short jab is not a flick however fast it is.
  assert.equal(drag(FLICK_MIN_TRAVEL_PX - 10, 12, stepMs), false, `${hz}: short jab`);
  // A deliberate flick is: a real distance, fast, either way.
  assert.equal(drag(120, 50, stepMs), true, `${hz}: flick right`);
  assert.equal(drag(-120, 50, stepMs), true, `${hz}: flick left`);
  assert.equal(drag(90, 45, stepMs), true, `${hz}: shorter flick`);
}

// One fast sample in the middle of a steady turn-in (the old single-step
// test fired on this) is not a flick.
{
  const detector = createFlickDetector();
  detector.reset(0, 0);
  let fired = false;
  let x = 0;
  for (let i = 1; i <= 12; i += 1) {
    x += i === 6 ? 22 : 6; // one 22 px step among 6 px steps, 16.7 ms apart
    fired = detector.push(i * 16.7, x) || fired;
  }
  assert.equal(fired, false, 'one fast sample in a steady turn');
}

// Wiggling quickly left and right is not a flick: the distance is counted
// from the last change of direction.
{
  const detector = createFlickDetector();
  detector.reset(0, 0);
  let fired = false;
  let t = 0;
  let x = 0;
  for (let swing = 0; swing < 6; swing += 1) {
    for (let i = 0; i < 2; i += 1) {
      t += 8.3;
      x += (swing % 2 ? -1 : 1) * 18;
      fired = detector.push(t, x) || fired;
    }
  }
  assert.equal(fired, false, 'fast wiggle');
}

// A flick can come at the end of a slow drag, and after a reversal.
{
  const detector = createFlickDetector();
  assert.equal(drag(30, 300, 16.7, { detector }), false);
  assert.equal(drag(110, 50, 16.7, { detector, from: 30, startAt: 300 }), true, 'flick after a slow drag');
}
{
  const detector = createFlickDetector();
  assert.equal(drag(40, 200, 16.7, { detector }), false);
  assert.equal(drag(-120, 55, 16.7, { detector, from: 40, startAt: 200 }), true, 'flick back the other way');
}

// A pause in the middle (a stale first sample) does not make a slow move a flick.
{
  const detector = createFlickDetector();
  detector.reset(0, 0);
  assert.equal(detector.push(500, 60), false, 'one late sample');
  assert.equal(detector.push(516, 64), false);
}

console.log('kart touch flick: ok');
