/**
 * Trial (?snowdepth=2 or 3): the pass's snow as a sheet that stands over the ground, as the snow on roofs does (building/snowcap.ts).
 * A grid over the ground's own height; the vertex shader lifts it by how thick the snow lies there (land-look.ts snowThick, the
 * same field the flat snow is painted from) and dives under the ground where none lies, so its edge is where the two meet.
 * With 3, what walks in it presses it down: a picture of the pressed snow round the camera, kept on the CPU.
 */
import * as THREE from 'three';
import { GROUND_GLSL, GROUND_U, GROUND_VER, cloudify, groundFields } from './kit-ground';
import { LAND_U } from './land-look';
import { reliefAt } from './relief-map';
import { joinedAt } from './slopes';
import { optNum } from '../dev-options';

/** u between the sheet's points, and across one of its pieces. */
const STEP = 0.1, TILE = 16;
/** The pressed snow's picture: its points across, and how many to a u; it slides with the camera, wrapping round. */
const TN = 768, TK = 12;
const U = { snTr: { value: null as THREE.DataTexture | null }, snTrK: { value: TK / TN }, snTrAt: { value: new THREE.Vector3() } };

const HEAD = /* glsl */ `
uniform sampler2D snTr; uniform float snTrK; uniform vec3 snTrAt;
vec2 trodAt(vec2 p) { return textureLod(snTr, p * snTrK, 0.0).rg; }
vec2 trod(vec2 p) { if (snTrAt.z < 0.5) return vec2(0.0); vec2 e = abs(p - snTrAt.xy); float o = 0.05; return 0.25 * (trodAt(p + vec2(o, o)) + trodAt(p + vec2(-o, o)) + trodAt(p + vec2(o, -o)) + trodAt(p - vec2(o, o))) * (1.0 - smoothstep(28.0, 30.0, max(e.x, e.y))); }
// the sheet's height over the ground at p
float sheet(vec2 p, float room) {
  vec2 dd = snowIn(p); dd.x = min(dd.x, (room - 0.1 - 0.7 * lwN(p * 1.1 + 3.0) * (1.0 - smoothstep(1.0, 2.0, room))) * 1.2); float d = dd.x, h = snowThick(p, dd);
  vec2 t = trod(p); h = mix(h, min(h, 0.05), t.x) + 0.10 * t.y * smoothstep(0.1, 0.3, h) * (1.0 - t.x);
  return d > 0.0 ? h : 0.9 * max(d, -0.5);
}`;

const material = (): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, GROUND_U, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aRoom; varying float vRoom, vUp; varying vec2 vSn;\n${GROUND_GLSL}\n${HEAD}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position; vSn = position.xz; vRoom = aRoom; vUp = sheet(vSn, aRoom); transformed.y += vUp > 0.0 ? vUp + 0.012 : 0.012 + 0.15 * vUp;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vRoom, vUp; varying vec2 vSn;\n${GROUND_GLSL}\n${HEAD}`)
      .replace('#include <map_fragment>', `grDx = dFdx(vSn); grDy = dFdy(vSn);
        float shA = sheet(vSn, vRoom); vec3 shN = normalize(vec3(-(sheet(vSn + vec2(0.1, 0.0), vRoom) - shA) / 0.1, 1.0, -(sheet(vSn + vec2(0.0, 0.1), vRoom) - shA) / 0.1));
        if (shA < 0.004) discard;   // (cut by the pixel: between the grid's points the edge came out as saw teeth)
        diffuseColor.rgb = landT(1.0, vSn, 9.0) * 0.98;
        diffuseColor.rgb *= mix(vec3(0.74, 0.85, 1.03), vec3(1.0), smoothstep(0.45, 0.97, shN.y)) * mix(vec3(1.0), vec3(0.74, 0.83, 0.98), trod(vSn).x);`)
      // (the ground's own tilt is in the mesh's normal, the snow's is worked out here)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        { vec3 gn = inverseTransformDirection(normal, viewMatrix); normal = normalize((viewMatrix * vec4(normalize(vec3(gn.x / gn.y + shN.x / shN.y, 1.0, gn.z / gn.y + shN.z / shN.y)), 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => `snow-sheet${GROUND_VER}${HEAD.length}`;
  return m;
};

export const snowDepth = (): number => (LAND_U.grLand.value === 2 ? optNum('snowdepth') : 0);

/** The sheet over the land just built and bent (relief.ts), or null. `box`: only there (scene x0, z0, x1, z1). */
export function* snowSheet(box?: [number, number, number, number]): Generator<{ text?: string }, THREE.Group | null> {
  const F = groundFields();
  LAND_U.sdMode.value = Math.min(2, snowDepth());
  if (snowDepth() < 2 || !F) return null;
  const { nx, ny, x0, y0 } = F, C = 0.5, g = new THREE.Group(), mat = material();
  const at = (i: number, j: number): [number, number] => [x0 + (i + 0.5) * C, y0 + (j + 0.5) * C];
  // u to the nearest place the sheet can't go on: a step, a wall, water
  const room = new Float32Array(nx * ny).fill(9);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    let shut = !F.lawn[q] || F.walled[q] || F.houses[q] || i === 0 || j === 0 || i === nx - 1 || j === ny - 1;
    if (!shut) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = q + b * nx + a; if (Math.abs(F.top[o] - F.top[q]) > 0.02 && !joinedAt(...at(i, j), ...at(i + a, j + b), F.top[q], F.top[o])) shut = true; }
    if (shut) room[q] = 0;
  }
  const D = C * Math.SQRT2;
  for (let j = 1; j < ny; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i; room[q] = Math.min(room[q], room[q - 1] + C, room[q - nx] + C, room[q - nx - 1] + D, room[q - nx + 1] + D); }
  for (let j = ny - 2; j >= 0; j--) for (let i = nx - 2; i > 0; i--) { const q = j * nx + i; room[q] = Math.min(room[q], room[q + 1] + C, room[q + nx] + C, room[q + nx + 1] + D, room[q + nx - 1] + D); }
  yield { text: 'the snow' };
  const N = TILE / STEP, X0 = Math.max(x0, box?.[0] ?? -1e9), Z0 = Math.max(y0, box?.[1] ?? -1e9), X1 = Math.min(x0 + nx * C, box?.[2] ?? 1e9), Z1 = Math.min(y0 + ny * C, box?.[3] ?? 1e9);
  for (let tz = Z0; tz < Z1; tz += TILE) for (let tx = X0; tx < X1; tx += TILE) {
    const pos = new Float32Array((N + 1) ** 2 * 3), nor = new Float32Array((N + 1) ** 2 * 3), rm = new Float32Array((N + 1) ** 2), cell = new Int32Array((N + 1) ** 2), idx: number[] = [];
    for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) {
      const k = b * (N + 1) + a, x = tx + a * STEP, z = tz + b * STEP, i = Math.min(nx - 2, Math.max(1, Math.floor((x - x0) / C))), j = Math.min(ny - 2, Math.max(1, Math.floor((z - y0) / C))), q = j * nx + i, f = F.top[q] / 0.6;
      const h = f + reliefAt(x, z, f);
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; cell[k] = q;
      const u = (x - x0) / C - 0.5, v = (z - y0) / C - 0.5, I = Math.min(nx - 2, Math.max(0, Math.floor(u))), J = Math.min(ny - 2, Math.max(0, Math.floor(v))), fu = Math.min(1, Math.max(0, u - I)), fv = Math.min(1, Math.max(0, v - J)), o = J * nx + I;
      rm[k] = (room[o] * (1 - fu) + room[o + 1] * fu) * (1 - fv) + (room[o + nx] * (1 - fu) + room[o + nx + 1] * fu) * fv;
      const e = 0.4, dx = (reliefAt(x + e, z, f) - reliefAt(x - e, z, f)) / (2 * e), dz = (reliefAt(x, z + e, f) - reliefAt(x, z - e, f)) / (2 * e), s = Math.abs(dx) + Math.abs(dz) > 1.2 ? 0 : 1, l = Math.hypot(dx * s, 1, dz * s);
      nor[k * 3] = (-dx * s) / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = (-dz * s) / l;
    }
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const k = b * (N + 1) + a, c = [k, k + 1, k + N + 1, k + N + 2];
      if (c.every((n) => rm[n] < 0.1 || F.G[cell[n]] < 0.05)) continue;
      const ys = c.map((n) => pos[n * 3 + 1]); if (Math.max(...ys) - Math.min(...ys) > 0.5) continue;
      idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
    }
    if (idx.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('aRoom', new THREE.BufferAttribute(rm, 1)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.raycast = () => undefined; m.name = 'snow-sheet'; geo.computeBoundingSphere(); geo.boundingSphere!.radius += 1; g.add(m);
    }
    yield {};
  }
  cloudify(g);
  return g;
}

/** What walks here leaves its track. */
export class SnowTracks {
  private px = new Uint8Array(TN * TN * 2);
  private tex = new THREE.DataTexture(this.px, TN, TN, THREE.RGFormat);
  private last = new Map<number, { x: number; z: number; run: number; foot: number }>();
  constructor() { Object.assign(this.tex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 2 }); U.snTr.value = this.tex; }
  /** Press the snow at (x, z), r u wide, `deep` 0 to 1; what is pressed out stands up round it. */
  press(x: number, z: number, r: number, deep: number): void {
    const R = r + 0.55, n = Math.ceil(R * TK), cx = Math.round(x * TK), cz = Math.round(z * TK);
    for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) {
      const d = Math.hypot((cx + a) / TK - x, (cz + b) / TK - z) / r, q = (((((cz + b) % TN) + TN) % TN) * TN + ((((cx + a) % TN) + TN) % TN)) * 2;
      const t = Math.min(1, Math.max(0, 0.5 + ((1 - d) * r) / 0.34)), down = t * t * (3 - 2 * t) * deep * 255, up = Math.max(0, 1 - Math.abs((d - 1) * r - 0.26) / 0.26) * deep * 200;
      if (down > this.px[q]) this.px[q] = down;
      if (up > this.px[q + 1]) this.px[q + 1] = up;
    }
    this.tex.needsUpdate = true;
  }
  /** `bodies`: who stands where (scene u); `c`: what the camera looks at. */
  sync(bodies: readonly { id: number; x: number; z: number; r: number }[], c: THREE.Vector3): void {
    U.snTrAt.value.set(c.x, c.z, 1);
    for (const b of bodies) {
      let l = this.last.get(b.id);
      const far = l ? Math.hypot(b.x - l.x, b.z - l.z) : 9;
      if (!l || far > 4) { this.last.set(b.id, l = { x: b.x, z: b.z, run: 0, foot: 1 }); this.press(b.x, b.z, b.r * 0.9, 0.9); continue; }
      if (far < 0.12) continue;
      // a shallow furrow the robe drags, and deep prints in it, left and right
      const ux = (b.x - l.x) / far, uz = (b.z - l.z) / far;
      for (let s = 0.06; s <= far; s += 0.06) {
        const x = l.x + ux * s, z = l.z + uz * s; this.press(x, z, b.r * 0.85 + 0.04 * Math.sin(x * 1.7 + z * 1.1), 0.66); l.run += 0.06;
        if (l.run > 0.95) { l.run = 0; l.foot = -l.foot; this.press(x - uz * 0.27 * l.foot, z + ux * 0.27 * l.foot, 0.24, 1); }
      }
      l.x = b.x; l.z = b.z;
    }
  }
}
