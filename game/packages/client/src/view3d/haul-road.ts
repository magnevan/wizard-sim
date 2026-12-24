/**
 * The haul road's foot at the harbor: pale, trodden earth with a wagon's two ruts, laid over the shore from the quay's planks
 * to the ramp's foot along the map's `haul-foot` line (greybox.py HAUL_FOOT; the grass keeps off it by the same line). Its first
 * end lies on the ramp and frays out over the quarry's dust (world/kit-ground.ts groundQuarry), whose ruts run on under it.
 * A lit surface like any other, so the snow lies on it and thaws off it. why: design/2026-12-24-the-harbor-thaws
 */
import * as THREE from 'three';
import { cloudify } from '../world/kit-ground';

/** u it is wide with its frayed edges, u its ruts lie from its middle, how far apart it is measured along and across, u it lies over the ground, and u its first end frays out over. */
const WIDE = 7.6, RUTS = 1.25, STEP = 0.8, ACROSS = 6, OVER = 0.035, FRAY = 5;

const COLOUR = /* glsl */ `
  float rdFar = abs(vRoad.x), rdN = clN(vRoad.zw * .55) * .6 + clN(vRoad.zw * 2.1 + 9.) * .4, rdFine = clN(vRoad.zw * 5.5 + 3.);
  if (rdFar > ${(WIDE / 2 - 0.15).toFixed(2)} - 1.5 * rdN) discard;
  if (vRoad.y < ${FRAY.toFixed(1)} * (.7 * rdN + .3 * rdFine)) discard;
  // each rut wanders a little, and its floor is broken by stones
  float rdRut = abs(rdFar - ${RUTS.toFixed(2)} - .22 * (clN(vec2(vRoad.y * .35, sign(vRoad.x) * 7.)) - .5));
  float rdIn = 1. - smoothstep(.16, .40, rdRut + .16 * (rdFine - .5)), rdLip = smoothstep(.34, .46, rdRut) * (1. - smoothstep(.46, .8, rdRut));
  vec3 rdC = mix(vec3(.46, .30, .165), vec3(.62, .44, .26), smoothstep(.3, .7, rdN)) * (.86 + .28 * rdFine);
  rdC = mix(rdC, vec3(.27, .165, .09) * (.8 + .4 * rdFine), rdIn * .8);
  rdC *= 1. + .16 * rdLip;
  rdC = mix(rdC, vec3(.66, .56, .43), .8 * smoothstep(.77, .82, clN(vRoad.zw * 3.4 + 21.)));   // (pebbles)
  diffuseColor.rgb = rdC;`;

/** `line`: points in the scene, x and z; `height`: of the ground there. */
export function haulRoad(line: readonly (readonly number[])[], height: (x: number, z: number) => number): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), n = Math.ceil(curve.getLength() / STEP);
  const pos: number[] = [], road: number[] = [], index: number[] = [];
  for (let k = 0; k <= n; k++) {
    const p = curve.getPointAt(k / n), t = curve.getTangentAt(k / n), y = height(p.x, p.z) + OVER;   // (level across: its side may lie under the cliff's foot)
    for (let j = 0; j <= ACROSS; j++) {
      const off = (j / ACROSS - 0.5) * WIDE, x = p.x - t.z * off, z = p.z + t.x * off;
      pos.push(x, y, z); road.push(off, (k / n) * curve.getLength(), x, z);
      if (k && j) { const a = k * (ACROSS + 1) + j, b = a - ACROSS - 1; index.push(a, b - 1, a - 1, a, b, b - 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(road, 4)); g.setIndex(index);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRoad; varying vec4 vRoad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vRoad;`).replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`);
  };
  mat.customProgramCacheKey = () => 'haul road';
  const m = new THREE.Mesh(g, mat);
  m.name = 'haul-road'; m.receiveShadow = true; m.raycast = () => undefined;
  cloudify(m);
  return m;
}
