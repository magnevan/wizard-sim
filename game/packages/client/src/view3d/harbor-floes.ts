/**
 * The goblins' ice floes in the harbor's last fight, drawn (sim floes.ts): three ragged slabs that ride the sea, lift at the
 * quay with the wave that brings them in and go under once they are empty; under Fire they shrink, lose their snow and shine wet, and heel over as they go down with everybody aboard; and the goblins on them held at the ice's height,
 * shaking their weapons at a wizard they can't reach, and in the air as they jump ashore or on to somebody's ice. All of it is read from w.floes, so a rollback needs nothing undone, and nothing is in
 * the scene while no floe is there. why: design/2026-12-24-the-fight-comes-back-to-the-quay, design/2026-12-26-fire-melts-the-floes
 */
import * as THREE from 'three';
import { ARCH, FLOES, FLOE_PHASE, braces, byStore, floeAt, floeBroke, floePhase, floeSize, floeSunk, jumping, rides, rousedBy, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { hash } from './fx/math';
import { CRACKS } from './ice';
import type { BodyFx } from './fx/infusion';
import { sceneX, sceneZ } from './scene-map';

/** How high a floe's top lies over the calm sea, u, how thick it is, how far it bobs, and how high a jump goes. */
const TOP = 0.42, THICK = 1.5, BOB = 0.1, HIGH = 1.3;
/** One that Fire broke: u deeper that it goes, so that a brute's head goes under too, and how far it heels over, radians. The share of its thickness a floe loses as it melts, which its shader reads how wet it is from. */
const DEEPER = 1.4, HEELS = 0.5, THINS = 0.35;
/** Points round a floe's rim. */
const RIM = 19;
/** Weapons shaken at a wizard out of reach: the blow's clip from the weapon drawn back to it raised, s, there and back this often a second, and u they hop with it. */
const SHAKE = { goblin: { move: 'attack0', from: 0.2, to: 0.45 }, brute: { move: 'attack0', from: 0.75, to: 1.15 }, often: 1.5, hop: 0.09 } as const;

/** A floe's ice, in the colours of the bay's sheet that it broke off (harbor.ts), far bluer than they are to look: the golden light turns white to cream. vAt: where on the floe, u, and how far up its side (1: the top). */
const SKIN = /* glsl */`
varying vec3 vAt; varying float vMelt;
${CRACKS}
vec3 skin(vec3 a) {
  vec2 p = a.xy; float n = vnoise(p * .9) * .6 + vnoise(p * 2.6) * .4;
  vec3 ice = mix(vec3(.05, .20, .50), vec3(.20, .44, .86), smoothstep(.25, .75, n));
  ice = mix(ice, vec3(.42, .70, 1.10), (1. - smoothstep(.0, .035, cracks(p * .38 + 3.))) * .8);
  float snow = smoothstep(.42 + .5 * vMelt, .60 + .5 * vMelt, vnoise(p * .75 + 9.) * .7 + vnoise(p * 3.1) * .3);
  ice = mix(ice, mix(vec3(.02, .22, .50), vec3(.10, .50, .92), n), vMelt * .8);
  vec3 top = mix(ice, vec3(.50, .72, 1.06), snow * .85);
  vec3 side = mix(vec3(.02, .16, .34), vec3(.22, .52, .95), smoothstep(.1, .95, a.z)) * (.8 + .4 * vnoise(vec2(p.x + p.y, a.z * 2.) * 3.));
  return mix(side, top, smoothstep(.93, .99, a.z));
}`;

/** Floe k, 1 u in radius and lying at 0: a flat broken top with a chipped rim, steep sides, blocks pushed up on it, and a few loose pieces beside it. */
function slab(k: number): THREE.BufferGeometry {
  const pos: number[] = [], up: number[] = [];
  type P = readonly [number, number, number, number];
  const tri = (...v: readonly P[]): void => { for (const [x, y, z, h] of v) { pos.push(x, y, z); up.push(h + 2 * k); } };
  const piece = (x: number, z: number, r: number, n: number, seed: number, tall: number, lift = 0): void => {
    const rim = Array.from({ length: n }, (_, j) => ({ a: ((j + 0.8 * (hash(seed + j * 1.7) - 0.5)) / n) * Math.PI * 2, d: r * (0.8 + 0.3 * hash(seed * 1.3 + j * 2.9)) }));
    const ring = (f: number, y: number, rough: number, h: number): P[] => rim.map(({ a, d }, j) => [x + Math.cos(a) * d * f, y + lift + rough * (hash(seed * 2.1 + j * 3.1) - 0.5), z + Math.sin(a) * d * f, h]);
    const top = ring(0.95, 0, 0, 1), lip = ring(1.03, -0.22 * tall, 0.16 * tall, 0.75), foot = ring(0.97, -tall, 0, 0), mid: P = [x, lift, z, 1];
    for (let j = 0; j < n; j++) {
      const m = (j + 1) % n;
      tri(mid, top[m], top[j]); tri(top[j], top[m], lip[m]); tri(top[j], lip[m], lip[j]); tri(lip[j], lip[m], foot[m]); tri(lip[j], foot[m], foot[j]);
    }
  };
  piece(0, 0, 1, RIM, 11 + k * 7.7, 0.5);
  // blocks near the rim, where it was pressed against others
  for (let j = 0; j < 5; j++) { const a = k * 1.3 + 0.4 * j + 2.2, d = 0.74 + 0.1 * hash(j + k * 5.1), r = 0.07 + 0.08 * hash(k * 2 + j * 1.9); piece(Math.cos(a) * d, Math.sin(a) * d, r, 5, k * 17 + j * 2.7, 0.2, 0.07 + 0.1 * hash(j * 3.7 + k)); }
  for (let j = 0; j < 4; j++) { const a = 2 + k + j * 1.9 + hash(k * 3 + j), d = 1.3 + 0.35 * hash(k + j * 4.1); piece(Math.cos(a) * d, Math.sin(a) * d, 0.08 + 0.12 * hash(j + k * 2.3), 6, k * 13 + j * 3.3, 0.24, -0.12); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 1)); // (and twice which floe it is, so that no two look the same)
  g.computeVertexNormals();
  return g;
}

/** How far a floe's top is over the calm sea now, u: it bobs, and goes under in the end. */
const rides0 = (w: World, k: number, t: number, alpha: number): number => TOP * (1 - 0.5 * w.floes!.melt[k]) + BOB * Math.sin(t * 1.5 + k * 2.1) + 0.5 * BOB * Math.sin(t * 2.7 + k) - (THICK + TOP + (floeBroke(w, k) ? DEEPER : 0)) * floeSunk(w, k, alpha) ** 2;

type Ground = (x: number, y: number) => THREE.Vector3;

export class FloesView {
  private group = tag(new THREE.Group(), 'ground');
  private slabs: THREE.Mesh[];

  constructor(private parent: THREE.Object3D) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, flatShading: true });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aUp; varying vec3 vAt; varying float vMelt;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvMelt = clamp((1. - length(modelMatrix[1].xyz) / ${(THICK * 1.2).toFixed(3)}) / ${THINS.toFixed(3)}, 0., 1.);\nfloat nth = floor(aUp * .5 + .001); vAt = vec3(position.xz * length(modelMatrix[0].xyz) + nth * 11., aUp - nth * 2.);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SKIN}`).replace('#include <color_fragment>', '#include <color_fragment>\nvec3 own = skin(vAt); diffuseColor.rgb = own * vec3(.34, .5, .72);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .12, vMelt);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += own * .5;');
    };
    this.slabs = FLOES.lands.map((_, k) => { const m = new THREE.Mesh(slab(k), mat); m.castShadow = m.receiveShadow = true; this.group.add(m); return m; });
  }

  sync(w: World, alpha: number, ground: Ground): void {
    if (floePhase(w) === FLOE_PHASE.none) { this.hide(); return; }
    const [ox, oy] = byStore(w, [0, 0]), sea = ground(...byStore(w, [-28, 30])).y, t = (w.clock[0] + alpha) / 60;
    let any = false;
    this.slabs.forEach((m, k) => {
      const p = floeAt(w, k, alpha);
      m.visible = !!p;
      if (!p) return;
      any = true;
      const size = floeSize(w, k), sunk = floeSunk(w, k, alpha), heel = floeBroke(w, k) ? HEELS : 0.3;
      m.position.set(sceneX(ox + p[0]), sea + rides0(w, k, t, alpha), sceneZ(oy + p[1]));
      m.scale.set(size * 1.12, THICK * 1.2 * (1 - THINS * w.floes!.melt[k]), size * 1.12);
      m.rotation.set(0.035 * Math.sin(t * 1.3 + k), k * 2.4, 0.035 * Math.sin(t * 1.7 + k * 1.9) + heel * sunk);
    });
    if (any && !this.group.parent) this.parent.add(this.group); else if (!any) this.hide();
  }
  hide(): void { this.group.removeFromParent(); }
}

/** rousedBy of each floe, worked out once a tick and not for every body on it. */
const roused = { w: null as World | null, tick: -1, by: [-1, -1, -1] };
const rousedNow = (w: World) => (k: number): number => {
  if (roused.w !== w || roused.tick !== w.clock[0]) { roused.w = w; roused.tick = w.clock[0]; roused.by = [0, 1, 2].map((j) => rousedBy(w, j)); }
  return roused.by[k];
};
/** Body i on a floe, or in its jump off one. */
export function floeBodyFx(w: World, i: number, alpha: number, x: number, y: number, ground: Ground): BodyFx | null {
  if (!rides(w, i) || !w.bodies.kind[i]) return null;
  const f = w.floes!, sea = ground(...byStore(w, [-28, 30])).y, t = (w.clock[0] + alpha) / 60, here = ground(x, y).y, still = { lean: 0, away: [1, 0] as [number, number], flash: 0 };
  if (!f.air[i]) {
    const lift = sea + rides0(w, f.on[i] - 1, t, alpha) - here;
    if (!braces(w, i, rousedNow(w))) return { ...still, lift };
    const s = w.bodies.arch[i] === ARCH.brute ? SHAKE.brute : SHAKE.goblin, a = (t * SHAKE.often + hash(i * 3.7)) * Math.PI * 2;
    return { ...still, lift: lift + SHAKE.hop * Math.max(0, Math.sin(a)), move: s.move, t: s.from + (s.to - s.from) * (0.5 + 0.5 * Math.sin(a)) };
  }
  const k = jumping(w, i, alpha) ?? 0, to = ground(f.toX[i], f.toY[i]).y;
  return { ...still, lift: sea + TOP + (to - sea - TOP) * k + HIGH * 4 * k * (1 - k) - here };
}
