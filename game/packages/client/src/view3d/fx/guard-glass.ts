/**
 * Shield's glass on a guard (why: design/2026-12-15-guards-redo): the barrier's own pane (force-field.ts polishedPane,
 * its bevel, crest, sky sweep and gold rim light) and its coats (coat-*.ts), drawn on a small hand-held mesh. The mesh's
 * uv runs 0..1 across and up; `size` is that span in the barrier's units, so a guard reads as a barrier in miniature.
 * A hit flashes and rings across it as on the barrier; guards.ts sets `uHit` from the guard's blocks.
 */
import * as THREE from 'three';
import { LOOKS, glassLayers } from './force-field';
import { premulMaterial } from './particles';
import { fxTime } from '../../art/model-pose';
import { INLAY_GLSL, inlayDefines, inlayUniforms, type InlaySpec } from '../../art/inlay';

/** How the glass is cut: a rectangle (its foot, sides and crest), a hexagon (its six edges), or all edge (a thick slab's sides: the bevel's lit lip all over). */
export const GLASS_CUT = { rect: 0, hex: 1, edge: 2 } as const;

const VERT = /* glsl */ `
uniform vec2 uSize;
uniform vec2 uCoat;
varying vec3 vWorld;
varying vec4 vWall;
varying vec4 vUV;
varying float vIntro;
varying vec3 vN, vN0;
varying vec4 vCoat;
#ifdef INLAY
varying vec3 vFx, vFxN, vFxEye;
#endif
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz; vWall = vec4(1.0, 1.0, 1.0, 0.0); vIntro = 0.0;
  vUV = vec4(uv.x * uSize.x, uv.y * uSize.y, 0.0, 0.37);
  vCoat = vec4(uCoat, 0.0, 0.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vN = n; vN0 = n;
#ifdef INLAY
  vFx = position; vFxN = normal; vFxEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;
#endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const frag = (ids: number[]) => /* glsl */ `
${glassLayers(ids)}
${INLAY_GLSL}
#ifdef INLAY
varying vec3 vFx, vFxN, vFxEye;
#endif
uniform vec2 uSize;
uniform float uCrest;   // the crest's height (the glass body stops there, its glow above)
uniform float uCut;     // GLASS_CUT
uniform vec4 uHit;      // where across and up, its age (s, <0 none), its strength
// distance inside a flat-topped hexagon of apothem r (negative outside)
float hexInside(vec2 p, float r) {
  const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  p = abs(p);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return -length(p) * sign(p.y);
}
void main() {
  float u = vUV.x, y = vUV.y, dEdge = min(u, uSize.x - u), sd = vUV.w * 7.0;   // per pixel: a min() per vertex flattens on a one-quad pane
  float dC = y - uCrest;
  if (uCut > 1.5) {
    // a slab's side: all of it the bevel's lip, catching the light
    dEdge = 0.18; dC = -9.0; y = 9.0;
  } else if (uCut > 0.5) {
    // the hexagon: its edges are the bevel; no crest and no foot
    float e = hexInside(vec2(u, y) - 0.5 * uSize, 0.433 * uSize.y);   // uv spans the circumradius both ways
    dEdge = e; dC = -9.0; y = 9.0 + min(e, 0.0);
  }
  float yc = vUV.y;   // the coats run on the real height, also on the hexagon
  float dimG = coatDimOf(vCoat.x, vCoat.y, u, yc, dC, yc, dEdge, sd);
  vec4 glass = vec4(0.0);
  if (dimG < 1.0) glass = polishedPane(u, y, dC, dEdge, sd, 0.0, 0.0, 0.0) * (1.0 - dimG);
  vec4 lead = coatOf(vCoat.x, vCoat.y, u, yc, dC, yc, dEdge, sd);
  float face = 1.0 - smoothstep(-0.16, -0.015, dC);
  if (vCoat.x > 1.5 && vCoat.x < 6.5) lead *= face * smoothstep(0.0, 0.08, dEdge);
  glass = lead + glass * (1.0 - min(1.0, lead.a));
  vec3 col = glass.rgb;
  float a = min(1.0, glass.a);
#ifdef INLAY
  // the elements added to it burn along its rim: the ward marks in the middle stay Arcane's
  inlRim = uCut > 1.5 ? 1.0 : exp(-max(dEdge, 0.0) * 7.0);
  inlay(vFx, normalize(vFxN), normalize(vFxEye), col, uTime);
  float held = clamp(max(inlLight.r, max(inlLight.g, inlLight.b)), 0.0, 1.0) * step(0.0, dEdge) * (uCut > 1.5 ? 0.7 : 1.0);
  col = mix(col * (inlCode == 0 ? 1.0 : 0.75), inlLight, held); a = max(a, held);
#endif
  // a hit, as the barrier takes one: a flash at the point and a bright ring running out over the glass
  float age = uHit.z;
  if (age >= 0.0 && age < 1.2) {
    float d = distance(vec2(u, vUV.y), uHit.xy);
    float front = age * 3.2;
    float k = uHit.w * (exp(-d * d * 10.0) * exp(-age * 9.0) * 2.2
      + exp(-abs(d - front) / 0.05) * exp(-age * 3.2) * smoothstep(0.05, 0.25, d) * 1.1
      + exp(-d * 2.2) * exp(-age * 5.0) * 0.35);
    col += mix(vec3(1.0, 0.7, 0.16), vec3(1.0, 0.95, 0.82), 0.35) * k * step(0.0, dEdge);
    a += min(1.0, k) * 0.6 * step(0.0, dEdge);
  }
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}`;

/**
 * The glass for one guard: `size` its span across and up in the barrier's units, `coat` a coat id (COAT_WATER.id, ...)
 * or 0 for bare glass, `crest` the crest's height (default 0.45 below the top, as the barrier's), `cut` its outline,
 * `k` the coat's strength (the barrier's grows with runes: more of it, brighter), `inlay` how added elements glow in it.
 */
export function guardGlass(size: [number, number], coat = 0, crest = size[1] - 0.45, cut: number = GLASS_CUT.rect, k = 1, inlay?: InlaySpec): THREE.ShaderMaterial {
  const ids = coat ? [coat] : [];
  const m = premulMaterial(new THREE.ShaderMaterial({
    uniforms: {
      ...Object.assign({}, ...LOOKS.map((l) => l.uniforms ?? {})),
      uTime: fxTime, uNHits: { value: 0 }, uNScars: { value: 0 },
      uSize: { value: new THREE.Vector2(...size) }, uCoat: { value: new THREE.Vector2(coat, coat ? k : 0) },
      uCrest: { value: crest }, uCut: { value: cut }, uHit: { value: new THREE.Vector4(0, 0, -1, 0) },
      ...(inlay ? inlayUniforms(inlay, { value: 0 }) : {}),
    },
    defines: inlay ? inlayDefines(inlay) : {},
    vertexShader: VERT, fragmentShader: frag(ids), side: THREE.DoubleSide,
  }));
  m.name = 'guard glass';
  m.userData.guardGlass = true;
  return m;
}
