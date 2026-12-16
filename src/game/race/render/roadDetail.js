// Road detail: one tiling data texture (scripts/make-road-detail.py) gives the
// asphalt its grain, tonal patches, cracks and tyre marks, wears the paint,
// and puts grit, block joints, panels and a contact shadow on the kerb, bank
// and barrier. No new meshes or draw calls: three shader injections on the
// materials addTrack already builds. Two texture reads on the road and the
// paint, one on the edge profile.
//
// R grain, G macro tone (0.5 neutral, cracks dark), B tyre marks. The shared
// strength uniform stays 0 until the image has loaded, so the road is never
// drawn from an empty sampler.
import * as THREE from 'three';
import { addShaderInjection } from './toonRimShader.js';

let shared = null;
const detailUniforms = (url) => {
  if (!shared) {
    const uRd = { value: 0 };
    const map = new THREE.TextureLoader().load(url, () => {
      uRd.value = 1;
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    shared = { uRd, uRdMap: { value: map } };
  }
  return shared;
};

export const applyRoadDetail = ({ asphalt, edge, paint, road, trim, url }) => {
  const base = detailUniforms(url);
  // Road. vMapUv is (lateral offset, arc length) / 24. Fine grain at 16 units
  // a tile, then one coarse read at 96 units for clumps, patches, cracks and
  // tyre marks. Ice keeps a fifth of it; tyre marks follow the racing-line
  // weight so they gather in corners instead of repeating down a straight.
  addShaderInjection(road, {
    fragmentAnchor: '#include <color_fragment>',
    fragmentChunk: /* glsl */ `
	vec3 rdA = texture2D(uRdMap, vMapUv * 1.5).rgb;
	vec3 rdB = texture2D(uRdMap, vMapUv * .25 + .37).rgb;
	float rdD = uRd * (1. - .8 * vRoadIce);
	diffuseColor.rgb *= max(.2, 1. + rdD * ((rdA.r - .48) * 1.7 + (rdB.r - .48) * 1. + (rdB.g - .5) * 1.2 - rdB.b * (.4 + vRdW) * .6));`,
    fragmentPars: /* glsl */ `uniform sampler2D uRdMap;
uniform float uRd;
varying float vRdW;`,
    name: 'road-detail-v1',
    uniforms: base,
    vertexAnchor: '#include <begin_vertex>',
    vertexChunk: 'vRdW = aRoadWear;',
    vertexPars: /* glsl */ `attribute float aRoadWear;
varying float vRdW;`,
  });
  // Paint. World xz stands in for a uv. Where the grain or the macro tone runs
  // high the paint has worn through to the asphalt.
  addShaderInjection(paint, {
    fragmentAnchor: '#include <roughnessmap_fragment>',
    fragmentChunk: /* glsl */ `
	float rdP = texture2D(uRdMap, vRdX * .09).r + texture2D(uRdMap, vRdX * .011).g;
	diffuseColor.rgb = mix(diffuseColor.rgb, uRdAsphalt, uRd * (.14 + .7 * smoothstep(.95, 1.4, rdP)));`,
    fragmentPars: /* glsl */ `uniform sampler2D uRdMap;
uniform float uRd;
uniform vec3 uRdAsphalt;
varying vec2 vRdX;`,
    name: 'road-paint-wear-v1',
    uniforms: { ...base, uRdAsphalt: { value: new THREE.Color(asphalt) } },
    vertexAnchor: '#include <project_vertex>',
    vertexChunk: 'vRdX = (modelMatrix * vec4(transformed, 1.)).xz;',
    vertexPars: 'varying vec2 vRdX;',
  });
  // Kerb, bank and barrier. aRd is (arc, quad role + 0..1 across it, 0..1
  // along the ring quad): see ROAD_EDGE_QUAD_ROLES. toothNdc comes from the
  // checker-resolve injection at the same anchor, so the joints fade out with
  // the checker instead of shimmering.
  addShaderInjection(edge, {
    fragmentAnchor: '#include <roughnessmap_fragment>',
    fragmentChunk: /* glsl */ `
	float rdR = floor(vRd.y);
	float rdT = vRd.y - rdR;
	float rdJ = smoothstep(.86, 1., abs(vRd.z * 2. - 1.)) * vRd.w;
	float rdK = 1. + uRd * (texture2D(uRdMap, vec2(vRd.x * .07, vRd.y * .31)).r - .48) * .5;
	if (rdR == 0.) diffuseColor.rgb = mix(diffuseColor.rgb, uRdTrim, .85);
	else if (rdR < 4.) rdK *= 1. - .3 * rdJ;
	else if (rdR == 5.) rdK *= (1. - .22 * rdJ) * (1. - .55 * rdT * rdT * rdT);
	else if (rdR == 6.) rdK *= (1. - .4 * step(.97, fract(vRd.x / 13.)) * vRd.w) * (rdT > .84 ? 1.3 : rdT < .2 ? .42 + rdT : .74 + .2 * mod(floor(vRd.x / 13.), 2.));
	diffuseColor.rgb *= rdK;`,
    fragmentPars: /* glsl */ `uniform sampler2D uRdMap;
uniform float uRd;
uniform vec3 uRdTrim;
varying vec4 vRd;`,
    name: 'road-edge-detail-v1',
    uniforms: { ...base, uRdTrim: { value: new THREE.Color(trim) } },
    vertexAnchor: '#include <fog_vertex>',
    vertexChunk: 'vRd = vec4(aRd, smoothstep(uToothFadeMin, uToothFadeFull, toothNdc));',
    vertexPars: /* glsl */ `attribute vec3 aRd;
varying vec4 vRd;`,
  });
};
