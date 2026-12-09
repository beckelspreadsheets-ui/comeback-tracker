// Touch steering sensitivity: one setting for the thumb drag and for tilt.
//
// The owner's phone reports kept coming back the same after three curve
// retunes made at a desk (2026-11-12 "SUPER hard", 2026-12-07 "too weak, then
// sudden", 2026-12-08 on Classic Mix: "still SUPER hard to be able to handle
// ... turning turns you way too fast"). So the player picks it, on the
// phone, mid-race, with no rebuild.
//
// reach: how much further the thumb must travel (or the phone must turn) for
//        the same steer. 1 is the reach before this setting existed.
// cap:   the most of the full-lock turn touch steering may ask for.
export const STEER_SENSITIVITY = {
  low: { cap: 0.85, label: 'Low', reach: 1.8 },
  medium: { cap: 0.95, label: 'Med', reach: 1.4 },
  high: { cap: 1, label: 'High', reach: 1 },
};
export const STEER_SENSITIVITY_ORDER = ['low', 'medium', 'high'];
export const DEFAULT_STEER_SENSITIVITY = 'low';
export const STEER_SENSITIVITY_STORAGE_KEY = 'cc-kart-steer-sensitivity';

export const normalizeSteerSensitivity = (value) =>
  STEER_SENSITIVITY_ORDER.includes(value) ? value : DEFAULT_STEER_SENSITIVITY;

export const nextSteerSensitivity = (value) => {
  const index = STEER_SENSITIVITY_ORDER.indexOf(normalizeSteerSensitivity(value));
  return STEER_SENSITIVITY_ORDER[(index + 1) % STEER_SENSITIVITY_ORDER.length];
};

export const steerSensitivityTune = (value) => STEER_SENSITIVITY[normalizeSteerSensitivity(value)];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Thumb drag in pixels to the share of the full-lock turn asked for (-1..1).
export const thumbTurn = (dragPx, { curve = 1.3, rangePx = 96, sensitivity } = {}) => {
  const tune = steerSensitivityTune(sensitivity);
  const drag = clamp((Number.isFinite(dragPx) ? dragPx : 0) / (rangePx * tune.reach), -1, 1);
  return { drag, turn: Math.sign(drag) * Math.pow(Math.abs(drag), curve) * tune.cap };
};
