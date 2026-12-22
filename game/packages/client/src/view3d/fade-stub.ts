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

/** How thick the wall is (u); a pier too narrow for two such walls is solid. */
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

/** A stretch of wall along a footprint's edge: from `a` along unit `d` between `from` and `to`, inward `n`, `thick` deep; `beside`: the volume against it, or -1. */
export interface Wall { vol: number; beside: number; y: number; a: P; d: P; n: P; from: number; to: number; thick: number }

/** The walls round the footprints: each outline's edges, split where another volume stands against them. */
export function wallsOf(floors: readonly FadeFloor[]): Wall[] {
  const all = floors.flatMap(({ vol, y, polys }) => polys.map((pl) => {
    const area = pl.reduce((s, [x, z], i) => { const [x2, z2] = pl[(i + 1) % pl.length]; return s + x * z2 - x2 * z; }, 0);
    return { vol, y, p: area < 0 ? [...pl].reverse() : pl };
  }));
  const out: Wall[] = [];
  for (const f of all) {
    const span = (k: 0 | 1) => { const v = f.p.map((q) => q[k]); return Math.max(...v) - Math.min(...v); };
    const thick = Math.min(THICK, span(0) / 2, span(1) / 2);
    f.p.forEach((a, i) => {
      const b = f.p[(i + 1) % f.p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.05) return;
      const d: P = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n: P = [-d[1], d[0]];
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
      const us = cuts.filter((u) => u >= 0 && u <= len).sort((x, y) => x - y), runs: [number, number, number][] = [];
      for (let k = 0; k + 1 < us.length; k++) {
        if (us[k + 1] - us[k] < 0.02) continue;
        const [x, z] = at((us[k] + us[k + 1]) / 2, -JOIN);
        const beside = all.find((g) => g !== f && inside(g.p, x, z))?.vol ?? -1, last = runs[runs.length - 1];
        if (last?.[2] === beside && us[k] - last[1] < 0.03) last[1] = us[k + 1]; else runs.push([us[k], us[k + 1], beside]);
      }
      for (let [from, to, beside] of runs) {
        // at an inward corner the wall runs on by its thickness, to meet the one it turns into
        const within = (u: number) => { const [x, z] = at(u, thick / 2); return all.some((g) => inside(g.p, x, z)); };
        if (within(from - thick / 2)) from -= thick;
        if (within(to + thick / 2)) to += thick;
        out.push({ vol: f.vol, beside: beside === f.vol ? -1 : beside, y: f.y, a, d, n, from, to, thick });
      }
    });
  }
  return out;
}

/** The walls and floors as one geometry in the building's space. `rise` is 1 at the walls' tops, which the shader lifts to the height kept. */
function geometryOf(floors: readonly FadeFloor[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], tone: number[] = [], slab: number[] = [], rise: number[] = [], vol: number[] = [];
  let against = -1;
  const corner = (v: number, part: keyof typeof PARTS, p: V, u: P, up: number) => { pos.push(...p); uv.push(...u); tone.push(...PARTS[part].tone); slab.push(...PARTS[part].slab); rise.push(up); vol.push(v, against); };
  for (const { vol: v, y, polys } of floors) for (const pl of polys) {
    for (const t of THREE.ShapeUtils.triangulateShape(pl.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const i of t) corner(v, 'floor', [pl[i][0], y + FLOOR, pl[i][1]], [pl[i][0], pl[i][1]], 0);
  }
  for (const { vol: v, beside, y, a, d, n, from, to, thick } of wallsOf(floors)) {
    against = beside;
    // a face by two corners in plan (along the edge, inward), foot to top
    const at = (u: number, s: number, h: number): V => [a[0] + d[0] * u + n[0] * s, h, a[1] + d[1] * u + n[1] * s];
    const quad = (part: keyof typeof PARTS, q: [V, P, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) corner(v, part, ...q[i]); };
    const face = (part: keyof typeof PARTS, u0: number, s0: number, u1: number, s1: number) => quad(part, [
      [at(u0, s0, y - FOOT), [u0 + s0, -FOOT], 0], [at(u1, s1, y - FOOT), [u1 + s1, -FOOT], 0], [at(u1, s1, y), [u1 + s1, 0], 1], [at(u0, s0, y), [u0 + s0, 0], 1]]);
    face('outer', from, IN, to, IN);
    face('inner', from, thick, to, thick);
    face('outer', from, IN, from, thick);
    face('outer', to, IN, to, thick);
    quad('top', [[at(from, IN, y), [0, 0], 1], [at(to, IN, y), [0, 0], 1], [at(to, thick, y), [0, 0], 1], [at(from, thick, y), [0, 0], 1]]);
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
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (cutVol[int(floor(vStubVol.x + 0.5))] <= 0.0 || (vStubVol.y > -0.5 && cutVol[int(floor(vStubVol.y + 0.5))] > 0.0)) discard;')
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
