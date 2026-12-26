/**
 * What a faded building leaves standing (fade.ts): a short solid wall round each of its volumes, with a stone top and an
 * inside face, and a dim flagged floor between them. It reads as a building cut off near the ground, that nobody can
 * walk into; without it the ground outside runs on under the building and reads as more of the court.
 *
 * Drawn from the volumes' footprints (place.ts fadeFloors) instead of kept from the building's own walls, which are a
 * shell: cut low, they have no thickness, and those where volumes meet inside would cross the floor. Unlit, in one shaded
 * tone, so it sits back from the sunlit walls round it.
 * why: design/2026-12-21-faded-building-walls
 */
import * as THREE from 'three';
import type { FadeFloor } from '../world/building/place';

/** How thick the wall is (u); a pier too narrow for two such walls is a solid block. */
const THICK = 0.8;
/** Two volumes no further apart than this (u) are one building there: no wall between them once both have faded. No wizard fits through. */
const JOIN = 0.8;
/** How far (u) the wall stands in from the footprint, clear of the whole building's own wall while that thins; and the floor's rise over the ground. */
const IN = 0.04, FLOOR = 0.2;
/** How far (u) the wall runs into the ground. */
const FOOT = 0.5;
/** Each part's colour (linear; the colour grade lifts and warms it) and its slabs' depth and length (u; 0: plain). */
const PARTS = {
  floor: { tone: [0.026, 0.021, 0.019], slab: [1.5, 2.3] },
  top: { tone: [0.118, 0.092, 0.074], slab: [0, 0] },
  outer: { tone: [0.08, 0.062, 0.051], slab: [0.55, 2.6] },
  inner: { tone: [0.057, 0.044, 0.036], slab: [0.55, 2.6] },
} as const;
/** The same for a building in a look (tools/kit/looks): long timbers and a boarded floor. */
const TIMBER: { [k in keyof typeof PARTS]: { tone: readonly number[]; slab: readonly number[] } } = {
  floor: { tone: [0.028, 0.019, 0.012], slab: [0.5, 5] },
  top: { tone: [0.1, 0.066, 0.041], slab: [0, 0] },
  outer: { tone: [0.07, 0.045, 0.028], slab: [0.6, 9] },
  inner: { tone: [0.05, 0.033, 0.021], slab: [0.6, 9] },
};

type P = [number, number];
type V = [number, number, number];

/** Whether (x, z) lies in the outline. */
function inside(p: readonly P[], x: number, z: number): boolean {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd;
  }
  return odd;
}

/**
 * A stretch of wall along a footprint's edge: its outer face from `a` along unit `d` between `from` and `to`, inward `n`,
 * `thick` deep (0: the face of a solid pier), its inner face between `from2` and `to2`; `beside`: the volume against it, or -1, and `gap` how
 * far (u) off that one stands.
 */
export interface Wall { vol: number; beside: number; gap: number; y: number; a: P; d: P; n: P; from: number; to: number; from2: number; to2: number; thick: number }
/** A footprint outline, anticlockwise in (x, z), so inward is to the left of each edge; `solid`: too narrow for two walls and a floor. */
export interface Outline { vol: number; y: number; p: P[]; solid: boolean }

export function outlinesOf(floors: readonly FadeFloor[]): Outline[] {
  return floors.flatMap(({ vol, y, polys }) => polys.map((pl) => {
    const next = (i: number) => pl[(i + 1) % pl.length], area = pl.reduce((s, [x, z], i) => s + x * next(i)[1] - next(i)[0] * z, 0);
    // how wide it is: the least reach of its corners from any of its edges
    const wide = Math.min(...pl.map((a, i) => {
      const b = next(i), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return len < 0.05 ? Infinity : Math.max(...pl.map((q) => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / len));
    }));
    return { vol, y, p: area < 0 ? [...pl].reverse() : pl, solid: wide <= THICK * 2 };
  }));
}

/** The walls round the footprints: each outline's edges, split where another volume stands against them. */
export function wallsOf(all: readonly Outline[]): Wall[] {
  const out: Wall[] = [];
  for (const f of all) {
    // corners closer than a sliver are one
    const p = f.p.filter((q, i) => { const b = f.p[(i + 1) % f.p.length]; return Math.hypot(b[0] - q[0], b[1] - q[1]) >= 0.05; });
    const dirs = p.map((a, i): P => { const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; });
    /** How far the inner face stands back from corner i, for the two walls to meet in a mitre (below 0 at an inward corner). */
    const mitre = (i: number) => {
      const e = dirs[(i + p.length - 1) % p.length], d = dirs[i], turn = Math.atan2(e[0] * d[1] - e[1] * d[0], e[0] * d[0] + e[1] * d[1]);
      return Math.max(-2, Math.min(2, Math.tan(turn / 2))) * THICK;
    };
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), d = dirs[i], n: P = [-d[1], d[0]];
      const at = (u: number, s: number): P => [a[0] + d[0] * u + n[0] * s, a[1] + d[1] * u + n[1] * s];
      // the edge split wherever another outline crosses it or has a corner beside it
      const cuts = [0, len];
      for (const g of all) if (g !== f) g.p.forEach((c, k) => {
        const e = g.p[(k + 1) % g.p.length];
        const side = (q: P) => (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1], along = (q: P) => (q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1];
        const sc = side(c), se = side(e);
        if (Math.abs(sc) <= JOIN) cuts.push(along(c));
        if (sc > 0 !== se > 0) cuts.push(along(c) + ((along(e) - along(c)) * sc) / (sc - se));
      });
      const us = cuts.filter((u) => u >= 0 && u <= len).sort((x, y) => x - y), runs: [number, number, number, number][] = [];
      for (let k = 0; k + 1 < us.length; k++) {
        if (us[k + 1] - us[k] < 0.02) continue;
        const mid = (us[k] + us[k + 1]) / 2, [x, z] = at(mid, -JOIN), g = all.find((q) => q !== f && inside(q.p, x, z));
        let gap = 0;
        while (g && gap < JOIN && !inside(g.p, ...at(mid, -gap - 0.01))) gap += 0.05;
        const beside = g?.vol ?? -1, last = runs[runs.length - 1];
        if (last?.[2] === beside && us[k] - last[1] < 0.03) [last[1], last[3]] = [us[k + 1], Math.max(last[3], gap)]; else runs.push([us[k], us[k + 1], beside, gap]);
      }
      for (const [u0, u1, by, gap] of runs) {
        const w: Wall = { vol: f.vol, beside: by === f.vol ? -1 : by, gap, y: f.y, a, d, n, from: u0, to: u1, from2: u0, to2: u1, thick: f.solid ? 0 : THICK };
        out.push(w);
        if (f.solid) continue;
        // Where the wall meets another volume's it runs on by its thickness, inside the building, to close the corner
        // between them; at its own outline's corner it is mitred.
        const joins = (u: number) => [0.1, THICK - 0.1].every((s) => { const [x, z] = at(u, s); return all.some((g) => g !== f && inside(g.p, x, z)); });
        if (u0 > 0.03) w.from = w.from2 = Math.max(0, u0 - THICK);
        else if (joins(u0 - THICK + 0.1)) w.from = w.from2 = u0 - THICK;
        else w.from2 = u0 + mitre(i);
        if (u1 < len - 0.03) w.to = w.to2 = Math.min(len, u1 + THICK);
        else if (joins(u1 + THICK - 0.1)) w.to = w.to2 = u1 + THICK;
        else w.to2 = u1 - mitre((i + 1) % p.length);
        if (w.from2 > w.to2) w.from2 = w.to2 = (w.from2 + w.to2) / 2;
      }
    });
  }
  return out;
}

/** The walls and floors as one geometry in the building's space. `rise` is 1 at the walls' tops, which the shader lifts to the height kept. */
function geometryOf(floors: readonly FadeFloor[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], tone: number[] = [], slab: number[] = [], rise: number[] = [], vol: number[] = [];
  let against = -1;
  const timber = new Set(floors.filter((f) => f.timber).map((f) => f.vol));
  const corner = (v: number, part: keyof typeof PARTS, p: V, u: P, up: number) => { pos.push(...p); uv.push(...u); const look = (timber.has(v) ? TIMBER : PARTS)[part]; tone.push(...look.tone); slab.push(...look.slab); rise.push(up); vol.push(v, against); };
  const all = outlinesOf(floors);
  for (const { vol: v, y, p, solid } of all) {
    for (const t of THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const i of t) corner(v, solid ? 'top' : 'floor', [p[i][0], solid ? y : y + FLOOR, p[i][1]], [p[i][0], p[i][1]], solid ? 1 : 0);
  }
  for (const { vol: v, beside, gap, y, a, d, n, from, to, from2, to2, thick } of wallsOf(all)) {
    const own = thick ? beside : -1;   // a solid pier's faces are all it has: always drawn
    against = own;
    // a face by two corners in plan (along the edge, inward), foot to top
    const at = (u: number, s: number, h: number): V => [a[0] + d[0] * u + n[0] * s, h, a[1] + d[1] * u + n[1] * s];
    const quad = (part: keyof typeof PARTS, q: [V, P, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) corner(v, part, ...q[i]); };
    const face = (part: keyof typeof PARTS, u0: number, s0: number, u1: number, s1: number) => quad(part, [
      [at(u0, s0, y - FOOT), [u0 + s0, -FOOT], 0], [at(u1, s1, y - FOOT), [u1 + s1, -FOOT], 0], [at(u1, s1, y), [u1 + s1, 0], 1], [at(u0, s0, y), [u0 + s0, 0], 1]]);
    face('outer', from, IN, to, IN);
    if (beside >= 0 && gap > 0) {   // the floor runs on across the gap, once both volumes have faded
      against = -2 - beside;
      const lie = (u: number, s: number): [V, P, number] => { const q = at(u, s, y + FLOOR); return [q, [q[0], q[2]], 0]; };
      quad('floor', [lie(from, -gap), lie(to, -gap), lie(to, thick), lie(from, thick)]);
      against = own;
    }
    if (!thick) continue;
    face('inner', from2, thick, to2, thick);
    face('outer', from, IN, from2, thick);
    face('outer', to, IN, to2, thick);
    quad('top', [[at(from, IN, y), [0, 0], 1], [at(to, IN, y), [0, 0], 1], [at(to2, thick, y), [0, 0], 1], [at(from2, thick, y), [0, 0], 1]]);
  }
  const g = new THREE.BufferGeometry(), set = (name: string, a: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
  set('position', pos, 3); set('stubUv', uv, 2); set('color', tone, 3); set('stubSlab', slab, 2); set('rise', rise, 1); set('stubVol', vol, 2);
  return g;
}

/**
 * A building's short walls and floor as one mesh, added to it in its own space, each volume's drawn while that volume
 * fades (`cutVol`: the walls' own amounts, by index), as high as `low` says, and a wall between two only until both do; null for a building with none.
 */
export function stubOf(obj: THREE.Object3D, cutVol: { value: number[] }, low: { value: number }): THREE.Mesh | null {
  let own: THREE.Object3D | null = null;
  obj.traverse((x) => { if (x.userData.fadeFloors) own = x; });
  const home = own as THREE.Object3D | null, max = cutVol.value.length;
  const floors = ((home?.userData.fadeFloors ?? []) as FadeFloor[]).filter((f) => f.vol < max);
  if (!home || !floors.length) return null;
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { cutVol, stubLow: low });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float rise; attribute vec2 stubVol, stubUv, stubSlab; uniform float stubLow; varying vec2 vStubVol, vStubUv, vStubSlab;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += rise * stubLow; vStubVol = stubVol; vStubUv = stubUv + vec2(0.0, rise * stubLow); vStubSlab = stubSlab;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float cutVol[${max}]; varying vec2 vStubVol, vStubUv, vStubSlab;
float stubRnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (cutVol[int(floor(vStubVol.x + 0.5))] <= 0.0 || (vStubVol.y > -0.5 && cutVol[int(floor(vStubVol.y + 0.5))] > 0.0)\n  || (vStubVol.y < -1.5 && cutVol[int(floor(-vStubVol.y - 1.5))] <= 0.0)) discard;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (vStubSlab.x > 0.0) {   // rows of slabs, each row shifted and each slab its own shade, a dark joint between
    float row = floor(vStubUv.y / vStubSlab.x), x = vStubUv.x + stubRnd(vec2(row, 3.0)) * vStubSlab.y;
    vec2 f = vec2(mod(x, vStubSlab.y), mod(vStubUv.y, vStubSlab.x));
    float joint = min(min(f.x, vStubSlab.y - f.x), min(f.y, vStubSlab.x - f.y));
    diffuseColor.rgb *= (0.88 + 0.24 * stubRnd(vec2(row, floor(x / vStubSlab.y)))) * mix(0.6, 1.0, smoothstep(0.0, 0.08, joint));
  }`);
  };
  mat.customProgramCacheKey = () => 'fade-stub';
  const m = new THREE.Mesh(geometryOf(floors), mat);
  m.name = 'fade-stub';
  m.raycast = () => {};
  home.add(m);
  m.updateWorldMatrix(true, false);   // a built scene's matrices stand still: nothing else would place it
  return m;
}
