// Gauntlet wave 1, speed: what comes off the player's kart at pace.
//
// Two light ribbons off the tail lamps and two short white wind streaks off the
// rear tyres, drawn as ONE additive mesh (one draw call, 4 * (points - 1) * 2
// triangles). The ribbons follow the kart's real path, so they bend through a
// corner. Positions are rewritten in place each frame; nothing is allocated.
import * as THREE from 'three';

const VERTEX = /* glsl */ `
attribute vec3 aFade;
uniform vec3 uColor;
uniform vec2 uLevel;
varying vec4 vColor;
varying float vAcross;
void main() {
  float a = aFade.x * aFade.x * aFade.x * mix(uLevel.x, uLevel.y, aFade.y);
  vColor = vec4(mix(uColor, vec3(1.0), aFade.y), a);
  vAcross = aFade.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec4 vColor;
varying float vAcross;
void main() {
  float a = vColor.a * (1.0 - vAcross * vAcross);
  gl_FragColor = vec4(vColor.rgb * a, 1.0);
}`;

// Kart-local emitters: x across, y up, half-width of the ribbon at the kart,
// 0 = lamp ribbon / 1 = wind streak. The kart is 15.6 units long.
const EMITTERS = [
  [-2.5, 3.1, 0.42, 0],
  [2.5, 3.1, 0.42, 0],
  [-4.9, 3.6, 0.26, 1],
  [4.9, 3.6, 0.26, 1],
];
const REAR = 7.4;
const LENGTH = 20;
// The wind streaks use the same path but are gone by this share of it.
const WIND_SHARE = 0.5;

export const createSpeedTrails = ({ mobile = false } = {}) => {
  const points = mobile ? 8 : 12;
  const spacing = LENGTH / (points - 1);
  const vertexCount = EMITTERS.length * points * 2;
  const positions = new Float32Array(vertexCount * 3);
  const fade = new Float32Array(vertexCount * 3);
  const index = [];
  EMITTERS.forEach((emitter, ribbon) => {
    for (let i = 0; i < points; i += 1) {
      const t = i / (points - 1);
      const along = emitter[3] ? Math.max(0, 1 - t / WIND_SHARE) : 1 - t;
      const v = (ribbon * points + i) * 2;
      fade.set([along, emitter[3], -1, along, emitter[3], 1], v * 3);
      if (i < points - 1) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3);
  positionAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttribute);
  geometry.setAttribute('aFade', new THREE.BufferAttribute(fade, 3));
  geometry.setIndex(index);
  const uniforms = {
    uColor: { value: new THREE.Color() },
    uLevel: { value: new THREE.Vector2() },
  };
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fragmentShader: FRAGMENT,
      side: THREE.DoubleSide,
      transparent: true,
      uniforms,
      vertexShader: VERTEX,
    })
  );
  mesh.name = 'speed-trails';
  mesh.frustumCulled = false;
  mesh.renderOrder = 27;
  mesh.visible = false;

  // Path history: rear-axle point and the kart's right vector, one sample per
  // `spacing` of travel. x, y, z, rightX, rightZ.
  const history = new Float32Array(points * 5);
  const lamp = new THREE.Color('#ff4124');
  const hot = new THREE.Color('#ffb648');
  let travelled = 0;
  let seeded = false;
  let level = 0;

  const update = (context, rush, boost) => {
    const dt = context.dt || 0;
    level += (rush - level) * Math.min(1, dt * 6);
    const sin = Math.sin(context.yaw);
    const cos = Math.cos(context.yaw);
    const x = context.kartPosition.x - sin * REAR;
    const y = context.kartPosition.y;
    const z = context.kartPosition.z - cos * REAR;
    const step = seeded ? Math.hypot(x - history[0], z - history[2]) : 1e9;
    travelled += step;
    if (step > 60) {
      // Start, respawn or lap teleport: collapse the trail onto the kart.
      for (let i = 0; i < points; i += 1) history.set([x, y, z, cos, -sin], i * 5);
      travelled = 0;
      seeded = true;
    }
    mesh.visible = level > 0.02;
    if (!mesh.visible) {
      // Keep the head of the path on the kart so the trail starts clean.
      history[0] = x;
      history[1] = y;
      history[2] = z;
      history[3] = cos;
      history[4] = -sin;
      travelled = 0;
      return;
    }
    // history[0] is the live pose; the rest slide back one slot per `spacing`.
    while (travelled >= spacing) {
      history.copyWithin(5, 0, (points - 1) * 5);
      travelled -= spacing;
    }
    history[0] = x;
    history[1] = y;
    history[2] = z;
    history[3] = cos;
    history[4] = -sin;
    const slide = travelled / spacing;
    for (let ribbon = 0; ribbon < EMITTERS.length; ribbon += 1) {
      const emitter = EMITTERS[ribbon];
      for (let i = 0; i < points; i += 1) {
        // Vertex i sits i * spacing behind the kart: between two stored
        // samples, so the tail does not jump when the history shifts.
        const a = i * 5;
        const b = Math.min(points - 1, i + 1) * 5;
        const u = i === 0 ? 0 : slide;
        const px = history[a] + (history[b] - history[a]) * u;
        const py = history[a + 1] + (history[b + 1] - history[a + 1]) * u;
        const pz = history[a + 2] + (history[b + 2] - history[a + 2]) * u;
        const rx = history[a + 3];
        const rz = history[a + 4];
        const half = emitter[2] * (1 - (0.6 * i) / (points - 1));
        const o = (ribbon * points + i) * 6;
        positions[o] = px + rx * (emitter[0] - half);
        positions[o + 1] = py + emitter[1];
        positions[o + 2] = pz + rz * (emitter[0] - half);
        positions[o + 3] = px + rx * (emitter[0] + half);
        positions[o + 4] = py + emitter[1];
        positions[o + 5] = pz + rz * (emitter[0] + half);
      }
    }
    positionAttribute.needsUpdate = true;
    uniforms.uColor.value.copy(lamp).lerp(hot, boost);
    uniforms.uLevel.value.set(level * (0.7 + boost * 0.9), level * (0.5 + boost * 0.3));
  };

  const dispose = () => {
    geometry.dispose();
    mesh.material.dispose();
  };

  return { dispose, mesh, update };
};
