// Halving Canyon — the red-rock mining gulch (fourth track, PREVIEW until the
// owner approves it; see PREVIEW_TRACKS in ./index.js). Pure data,
// node-importable.
//
// The one DAYLIGHT track: turquoise desert sky, terracotta sand, banded
// mesas. The other three are a neon dusk, an amber arctic storm and a blue
// hour, so this is the place nobody can mistake for them.
//
// THE LAP, in driving order (anticlockwise, so the big corners are lefts):
//   Rig Row            the start straight along the canyon rim, the lap's
//                      overtaking zone, lined with mining rigs
//   The Plunge         a fast left off the rim and a boost pad down into the
//                      canyon, 36 units below the start
//   The Horseshoe      THE SIGNATURE CORNER: one constant 180-degree left,
//                      flat out for six seconds round Halving Butte and the
//                      giant coin standing on it
//   Rattlesnake        four alternating bends on the canyon floor, pinched to
//                      the narrowest road on the lap
//   Ore Road           the climb back to the rim, a kicker off the line
//   Pickaxe Hairpin    the one stop-and-turn, at the top of the climb
//   Shaft 21           the timbered mine tunnel, lamp-lit, dead straight
//   Gulch Trestle      boost pad -> the trestle whose crest is the free BIG
//                      launch over the glowing gold seam
//   Paydirt            the final left back onto Rig Row
//
// Authored as corners + fillet radii through buildCenterline (zero kinks by
// construction), scaled to the lap length the other three race at.
import { buildCenterline, validateCenterline } from './buildCenterline.js';

// x east / z south. Waypoint 0 is Paydirt, so progress 0 is its exit.
const WAYPOINTS = [
  { x: -1220, z: 1250 }, // W0  PAYDIRT — final left onto Rig Row
  { x: 1120, z: 1250 }, // W1  THE PLUNGE — fast left off the rim
  { x: 1120, z: 150 }, // W2  THE HORSESHOE a
  { x: 320, z: 150 }, // W3  THE HORSESHOE b -> south onto the canyon floor
  { x: 320, z: 640 }, // W4  rattlesnake 1
  { x: -90, z: 470 }, // W5  rattlesnake 2
  { x: -410, z: 770 }, // W6  rattlesnake 3
  { x: -930, z: 570 }, // W7  rattlesnake 4 -> Ore Road north
  { x: -930, z: 200 }, // W8  dynamite kink a
  { x: -1092, z: -80 }, // W9  dynamite kink b
  { x: -1092, z: -620 }, // W10 PICKAXE HAIRPIN a
  { x: -1220, z: -620 }, // W11 PICKAXE HAIRPIN b -> Shaft 21 south
];

// Fillet radii, authored (the waypoints are scaled, the radii are not). The
// Horseshoe's two 490s meet into one half circle; the hairpin's two 80s do
// the same at the one radius on the lap the autoplay has to brake for (the
// autoplay gate wants a corner that costs speed); the rattlesnake runs
// 100-130.
const RADII = [230, 240, 490, 490, 100, 110, 120, 130, 220, 220, 80, 80];

const LAP_SCALE = 1.26;
const SPACING = 26;

const recentreLoop = (points) => {
  const xs = points.map((point) => point.x);
  const zs = points.map((point) => point.z);
  const centreX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centreZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  return points.map((point) => ({ x: point.x - centreX, z: point.z - centreZ }));
};

const centerline = recentreLoop(
  buildCenterline(
    WAYPOINTS.map((point) => ({ x: point.x * LAP_SCALE, z: point.z * LAP_SCALE })),
    { radius: RADII, spacing: SPACING }
  )
);
export const HALVING_CANYON_GEOMETRY = validateCenterline(centerline);

const HALVING_CANYON_COURSE = Object.freeze({
  key: 'halving-canyon',
  mainRoadWidth: 56,
  startProgress: 0.005,
  centerline,
  minimapPath: centerline.map((p) => ({ ...p })),
  // Width carries the read: Rig Row (60) and the Horseshoe (64, the widest road
  // in the game: three lines through one corner) are the open halves of the
  // lap; the rattlesnake pinches to 48 and the tunnel to 52.
  roadRibbons: [
    { key: 'rig-row', role: 'main', width: 60, shoulderWidth: 7, startProgress: 0, endProgress: 0.22 },
    { key: 'the-plunge', role: 'main', width: 58, shoulderWidth: 6.5, startProgress: 0.22, endProgress: 0.315 },
    { key: 'the-horseshoe', role: 'main', width: 64, shoulderWidth: 7, startProgress: 0.315, endProgress: 0.455 },
    { key: 'rattlesnake', role: 'main', width: 48, shoulderWidth: 5.5, startProgress: 0.455, endProgress: 0.64 },
    { key: 'ore-road', role: 'main', width: 54, shoulderWidth: 6, startProgress: 0.64, endProgress: 0.74 },
    { key: 'pickaxe-hairpin', role: 'main', width: 50, shoulderWidth: 5.5, startProgress: 0.74, endProgress: 0.795 },
    { key: 'shaft-21', role: 'main', width: 52, shoulderWidth: 6, startProgress: 0.795, endProgress: 0.865 },
    { key: 'gulch-trestle', role: 'main', width: 56, shoulderWidth: 6.5, startProgress: 0.865, endProgress: 1 },
  ],
  boostPads: [
    { key: 'rig-row-pad', progress: 0.08, side: 0 },
    // Downhill off the rim: the pad is what makes the Horseshoe arrive fast.
    { key: 'plunge-pad', progress: 0.262, side: 0 },
    { key: 'ore-road-pad', progress: 0.722, side: 0.25 },
    // Straight out of the tunnel into the trestle: the pad makes the jump BIG.
    { key: 'gulch-pad', progress: 0.866, side: 0 },
  ],
  itemBoxes: [
    { progress: 0.02, side: -0.18 },
    { progress: 0.15, side: 0.16 },
    { progress: 0.285, side: -0.16 },
    { progress: 0.42, side: 0.18 },
    { progress: 0.585, side: -0.16 },
    { progress: 0.83, side: 0.16 },
    { progress: 0.955, side: -0.16 },
  ],
  // Dressing is placed procedurally by track key (summitDressing.js).
  districtAnchors: [],
  sceneryAnchors: [],
});

export const HALVING_CANYON_TRACK = Object.freeze({
  key: 'halving-canyon',
  name: 'Halving Canyon',
  tagline: 'Red-rock mining gulch',
  course: HALVING_CANYON_COURSE,
  laps: 3,
  startOffset: 0.0075,
  elevation: {
    // GULCH TRESTLE. A deck over the gold seam on the run south from the
    // tunnel; its crest (p0.8975) is a free BIG launch, ~800 u (3.3 s) before
    // Paydirt's entry, so no corner lands on its shoulder. Peak 26 over 0.045
    // of the lap is the same ~16% the Summit's crevasse bridge ships.
    // base: the deck stands on the rim (36), not on the world's zero.
    bridgeBand: { base: 36, from: 0.875, peak: 26, to: 0.92 },
    crestLaunch: true,
    // THE RIM. The canyon floor is the world's zero (the Horseshoe and the
    // rattlesnake run on it); the rim road stands 36 above it. A plateau is
    // sin^2 humps a half-width apart (they sum to a constant), and the three
    // that cross the lap line are written twice, once either side of it, so
    // the start straight is level at 36 through progress 0. Edges: Ore Road
    // climbs p0.66-0.77, the Plunge falls p0.20-0.31, 4.8% at the steepest.
    terrain: [
      [0.6625, 0.8775],
      [0.77, 0.985],
      [0.8775, 1.0925],
      [-0.1225, 0.0925],
      [0.985, 1.2],
      [-0.015, 0.2],
      [0.0925, 0.3075],
    ].map(([from, to]) => ({ from, to, amp: 36 })),
    // Hillside fill (groundTerrain.js): the ground between passes follows the
    // roads round it, so the floor is one basin under the rim, not trenches.
    fill: { halfReach: 260, radius: 620 },
  },
  ramps: [
    // One kicker, off the racing line on Ore Road. The trestle is the big jump.
    { progress: 0.686, side: -0.55 },
  ],
  shortcut: null,
  palette: {
    clearColor: '#2a7fca',
    skyHorizonPower: 1.7,
    // Clear desert afternoon. horizonPower 1.7 maps the band the camera frames
    // onto offsets ~0.63-0.84, so that band is where the turquoise is; the
    // warm dust is kept to the last tenth, on the horizon line itself.
    sky: [
      [0, '#0c3a8a'],
      [0.3, '#1558b0'],
      [0.5, '#1f78cc'],
      [0.62, '#2f93da'],
      [0.72, '#48abe0'],
      [0.8, '#6cc2e2'],
      [0.88, '#9dd8e0'],
      [0.94, '#d6e6cf'],
      [1, '#ffe0b4'],
    ],
    sun: { azimuthDeg: 215, distance: 190, elevationDeg: 38 },
    sunColor: '#ffe2b0',
    sunIntensity: 5.2,
    skyGlow: [0.2, 0.04],
    clouds: {
      band: [0.5, 0.72],
      baseColor: '#e8d8c8',
      color: '#ffffff',
      deck: [0.3, 0.7],
      litAdd: 0,
      litColor: '#fff4dc',
      litMix: 0.4,
      lowDeck: [0.36, 0.7],
      scale: 0.5,
      strength: 0.35,
      tone: [0.3, 0.6],
    },
    fog: { color: '#e2b48c', density: 0.0011, near: 260, far: 900 },
    hemi: { sky: '#bfe2ff', ground: '#a8603a', intensity: 1.5 },
    rimLightColor: '#ffd08a',
    heroRim: { power: 2.3, strength: 0.4, tint: '#36e2ff' },
    toonRamp: [44, 100, 156, 210, 255],
    ground: {
      base: '#c8794a',
      repeat: 38,
      relief: { displace: 0.24, normalAmplitude: 34 },
      speckles: [
        { color: '#b0623a', count: 320, size: 3.6 },
        { color: '#dc9460', count: 300, size: 4.2 },
        { color: '#8f4a30', count: 170, size: 2.2 },
      ],
    },
    curb: { a: '#f4f1e8', b: '#16b9c9' },
    rail: '#ffd34f',
    wall: { a: '#5a3024', b: '#ffd34f' },
    roadVerge: { apron: '#6e3d2c', slope: '#d98a58' },
    roadPaint: {
      apronA: '#fff3dc',
      apronB: '#3a1f1a',
      centre: '#ffd34f',
      edge: '#fff7e6',
      grid: '#fff7e6',
      lap: '#16b9c9',
    },
    bridge: {
      beam: '#5a3a2a',
      glow: '#ffb42e',
      pillar: '#7a4a32',
      pillarEmissive: '#3a2014',
      rail: '#ffd34f',
      skirt: '#4a2a20',
      underGlow: '#ffb42e',
    },
    backdropHaze: { band: [0.26, 0.86], bottomFade: 0.12, color: '#e6bd98', far: 0.3, near: 0.12 },
    backdropGlow: [0.1, 0.02],
  },
  dressing: { halvingCanyon: true, customStartArch: true },
  budgets: { finishSeconds: 180, speedFloor: 130 },
});
