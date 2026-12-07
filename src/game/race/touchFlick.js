// Flick-to-drift on the steering thumb, kept pure so it can be tested
// without a phone.
//
// A drag steers; a deliberate fast flick during the drag starts a drift that
// holds until the thumb lifts. The hard part is telling that flick from an
// ordinary quick steer. Twice the test was a single pointer step (first 0.55
// px/ms, then 12 px at 0.9 px/ms, owner 2026-11-12: "Stop accidental
// drifts"), and a single step cannot tell them apart: one fast sample in the
// middle of a brisk turn-in already passed, and on a 120 Hz phone the same
// thumb gives twice as many chances. On the phone that read as "the turn to
// drift is way too aggressive" (owner 2026-11-25): steer quickly into a bend
// and the kart was thrown into a slide nobody asked for.
//
// So the flick is now judged over a short window: the thumb has to cover a
// real distance, fast, and in one direction. Going from centre to full lock
// (96 px) in a tenth of a second is a quick steer, about 1 px/ms, and does
// not count; snapping across in half that time does.
export const FLICK_WINDOW_MS = 80;
export const FLICK_MIN_TRAVEL_PX = 48;
export const FLICK_MIN_SPEED_PX_MS = 1.4;

export const createFlickDetector = ({ minSpeed = FLICK_MIN_SPEED_PX_MS, minTravel = FLICK_MIN_TRAVEL_PX, windowMs = FLICK_WINDOW_MS } = {}) => {
  let samples = [];
  return {
    // Start of a drag.
    reset(timeMs, position) {
      samples = [{ position, timeMs }];
    },
    // A move during the drag. True when it completes a flick.
    push(timeMs, position) {
      const last = samples[samples.length - 1];
      // A change of direction starts the measurement again from the turn.
      if (samples.length >= 2) {
        const before = samples[samples.length - 2];
        if ((last.position - before.position) * (position - last.position) < 0) samples = [last];
      }
      samples.push({ position, timeMs });
      while (samples.length > 2 && timeMs - samples[0].timeMs > windowMs) samples.shift();
      const first = samples[0];
      const span = timeMs - first.timeMs;
      if (!(span > 0) || span > windowMs) return false;
      const travel = Math.abs(position - first.position);
      return travel >= minTravel && travel / span >= minSpeed;
    },
  };
};
