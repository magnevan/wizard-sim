/**
 * Earth moving the ground itself (the Earth family's first pass over its other casts, 2026-11-29): the Earthquake (the
 * Area on yourself), the Stone burst (Shift+LMB: a tremor in a straight line), the Geyser (the Place: the ground rumbles,
 * then erupts) and Bruise (Earth on yourself: it hits you like a thrown rock). Built from the rock's parts (earth.ts,
 * earth-impact.ts): toon-shaded stone lit by the scene, eroded ochre dust (dust-mesh.ts), dark cracks; no light of its
 * own, its weight in dark values and motion.
 *
 * - **Slabs**: pieces of the floor heaving up as the front passes under them, tilted away from where it came from, then
 *   settling back and sinking. Floor-coloured stone, not the rock's: "chunks of floor standing up would read as the
 *   Earthquake" (earth-impact.ts), which is exactly what these are. With them, chips of grit flung up and falling.
 * - **Dust**: a ring of dust rolling out with the quake's front (or a ribbon along the line behind the tremor), thickening
 *   and thinning away; the geyser's column of dust thrown up and spreading.
 * - **Cracks**: dark cracks on the floor behind the front: radial for the quake, one jagged crack with branches down the
 *   line, a star growing while the geyser's ground rumbles and a dark crater when it goes.
 * - **A shake** for the quake and the geyser going off.
 *
 * Sizes and timing are the sim's (the quake's radius from its burst event, the line's reach from its move event, the
 * geyser's radius and fuse from its zone). Each record is a pure function of the time since it began and its seed, so
 * a frozen moment and a rollback draw the same; records seen after a rewind's tick are dropped and seen again.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, N_EL, SHAPES, T, ZONE, specOf, type SpellSpec, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { DustMesh, paramGrid } from './dust-mesh';
import { rockGeometry, stoneMaterial } from './rock-mesh';

/** Plain Earth's ring (the Earthquake): a nova of Earth alone. */
export const isEarthQuake = (s: SpellSpec | null | undefined): boolean =>
  !!s && s.shape === 'quake' && (s.look || s.form) === EL.earth && !s.heal && Array.from(s.counts).every((c, e) => c === 0 || e === EL.earth - 1);
/** Plain Earth's burst (the Stone burst's line). */
export const isEarthLine = (e: { text?: string; els?: number }): boolean => e.text === 'imbue' && e.els === 1 << EL.earth;
/** Zone k is a plain Earth geyser (a Water one is the water family's). */
export const isEarthGeyser = (w: World, k: number): boolean => {
  const z = w.zones;
  if (z.type[k] !== ZONE.geyser) return false;
  for (let e = 1; e <= N_EL; e++) if (e !== EL.earth && z.els[k * N_EL + e - 1] > 0) return false;
  return true;
};

type Kind = 'quake' | 'line' | 'geyser' | 'bruise';
interface Rec {
  kind: Kind; key: string;
  /** When it began (s): the quake's and line's cast, the geyser's spawn, the bruise's cast. */
  t: number;
  x: number; z: number; r: number; n: number; seed: number;
  /** The line's direction and length; the geyser's eruption time. */
  ux: number; uz: number; len: number; go: number;
}

/** Timing (s). */
const Q = { front: 0.45, drag: 5, dustLife: 1.7, crackLife: 3.2, line: 0.38 };
const GRAV = 20;
const SLAB_CAP = 520, LIFE = 4;
const h01 = (a: number, b: number, c = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
/** The quake's front at `a` s: thrown out fast, slowing under drag, reaching r at Q.front. */
const frontAt = (r: number, a: number): number => r * Math.min(1, (1 - Math.exp(-Q.drag * a)) / (1 - Math.exp(-Q.drag * Q.front)));
/** When the quake's front reaches radius d (the inverse of frontAt). */
const reachT = (r: number, d: number): number => -Math.log(1 - Math.min(0.999, d / r) * (1 - Math.exp(-Q.drag * Q.front))) / Q.drag;

/** The quake's dust: a torus rolling out with the front, its tube growing and eroding with age. */
const RING = /* glsl */ `
uniform vec3 uC; uniform float uFront, uT, uLife, uTube;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float th = q.x * 6.2832, ph = q.y * 6.2832;
  vec3 rd = vec3(cos(th), 0.0, sin(th)), up = vec3(0.0, 1.0, 0.0);
  float tube = uTube * (0.55 + 0.6 * clamp(uT / 0.6, 0.0, 1.0)) * (0.6 + 0.8 * vnoise3(vec3(rd.xz * 2.4, uSeed * 0.01)));
  vec3 c = uC + rd * uFront + up * tube * 0.7;
  nrm = rd * cos(ph) + up * sin(ph);
  wp = c + vec3(nrm.x, nrm.y * 1.3, nrm.z) * tube;
  age = clamp(uT / uLife, 0.0, 1.0);
}`;

/** The line's dust: a ribbon along the tremor from the caster to its front, each point aging from when the front passed. */
const RIBBON = /* glsl */ `
uniform vec3 uC; uniform vec2 uU; uniform float uLen, uFront, uT, uLife, uTube, uLineT;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float s = q.x * uFront, ph = q.y * 6.2832, since = uT - (s / max(uLen, 1e-3)) * uLineT;
  vec3 fw = vec3(uU.x, 0.0, uU.y), side = vec3(-uU.y, 0.0, uU.x), up = vec3(0.0, 1.0, 0.0);
  float tube = uTube * (0.5 + 0.7 * clamp(since / 0.6, 0.0, 1.0)) * (0.6 + 0.8 * vnoise3(vec3(s * 1.3, 0.0, uSeed * 0.01)));
  vec3 c = uC + fw * s + up * tube * 0.7;
  nrm = side * cos(ph) + up * sin(ph);
  wp = c + vec3(nrm.x, nrm.y * 1.3, nrm.z) * tube;
  age = clamp(since / uLife, 0.0, 1.0);
}`;

/** The geyser's column: thrown up fast from its patch, spreading at the top as it slows, thinning away. */
const COLUMN = /* glsl */ `
uniform vec3 uC; uniform float uR, uT, uLife, uH;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age) {
  float th = q.x * 6.2832, v = q.y, go = 1.0 - exp(-uT * 5.0);
  float h = uH * go * v, spread = uR * (0.45 + 0.55 * v * v * go + 0.25 * go);
  float rad = spread * (0.75 + 0.5 * vnoise3(vec3(cos(th) * 1.7, v * 3.0, sin(th) * 1.7) + uSeed * 0.01));
  vec3 rd = vec3(cos(th), 0.0, sin(th));
  nrm = normalize(rd + vec3(0.0, 0.3 * v, 0.0));
  wp = uC + rd * rad + vec3(0.0, h - 0.6 * uT * uT * v, 0.0);
  age = clamp(uT / uLife, 0.0, 1.0);
}`;

/**
 * The cracks (one decal per record), drawn dark: uK.x the kind (0 quake: radial, 1 line: a jagged crack with branches,
 * 2 geyser: a star growing over the fuse, a crater after), uK.y how far they've run (u), uK.z age (s), uK.w the seed.
 */
const CRACKS = /* glsl */ `
uniform vec2 uC, uU; uniform vec4 uK; uniform float uN, uR;
float hash1(float x) { return fract(sin(x * 91.3 + uK.w) * 43758.5); }
float lineCrack(float along, float across, float w) {
  // a crack wandering either side of its line, thinner toward its end
  float wob = (vnoise3(vec3(along * 1.6, uK.w, 0.0)) - 0.5) * 0.35 + (vnoise3(vec3(along * 5.0, uK.w, 1.0)) - 0.5) * 0.1;
  return 1.0 - smoothstep(w * 0.5, w * 0.5 + 0.025, abs(across - wob));
}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float rr = length(d), t = uK.z, run = uK.y;
  float fade = 1.0 - smoothstep(${(Q.crackLife * 0.6).toFixed(2)}, ${Q.crackLife.toFixed(2)}, t);
  float c = 0.0, bruise = 0.0;
  if (uK.x < 0.5) {
    // radial cracks out to the front, each wandering, a few rings of breaks between them
    if (rr > run + 0.1) return vec4(0.0);
    float k = 6.0 + uN, th = atan(d.y, d.x), cell = floor((th / 6.2832 + 0.5) * k), f = (th / 6.2832 + 0.5) * k - cell;
    float wob = (vnoise3(vec3(rr * 2.2, cell, uK.w)) - 0.5) * 0.18;
    float w = (0.035 + 0.015 * uN) * (1.0 - 0.6 * rr / max(uR, 0.1)) / max(rr, 0.3);
    c = 1.0 - smoothstep(w, w + 0.02, abs(f - 0.5 - wob) / k * 6.2832);
    c *= step(0.35, rr) * step(hash1(cell), 0.85);
    float ringB = 1.0 - smoothstep(0.02, 0.05, abs(fract(rr / max(uR * 0.33, 0.4) + hash1(cell) * 0.3) - 0.5) * max(uR * 0.33, 0.4));
    c = max(c, ringB * step(0.75, hash1(cell + 7.0)) * step(rr, run) * 0.8);
    bruise = (1.0 - smoothstep(0.0, 1.2, rr)) * 0.3;
  } else if (uK.x < 1.5) {
    // the line: one jagged crack down the middle to the front, short branches off it
    float along = dot(d, uU), across = dot(d, vec2(-uU.y, uU.x));
    if (along < -0.3 || along > run + 0.1 || abs(across) > 1.2) return vec4(0.0);
    c = lineCrack(along, across, 0.07 + 0.015 * uN);
    float seg = floor(along / 0.7), sf = along / 0.7 - seg, sd = hash1(seg) > 0.5 ? 1.0 : -1.0;
    float bx = across - sd * sf * 0.5 * (0.6 + hash1(seg + 3.0));
    c = max(c, (1.0 - smoothstep(0.02, 0.045, abs(bx))) * step(sf, 0.7) * step(0.45, hash1(seg + 9.0)));
    bruise = (1.0 - smoothstep(0.2, ${(SHAPES.imbueLineHalf + 0.2).toFixed(2)}, abs(across))) * 0.22 * step(along, run);
  } else {
    // the geyser: a star growing over its patch as the fuse runs (run = how far), a dark crater once it's gone off
    if (rr > uR + 0.4) return vec4(0.0);
    float k = 7.0 + uN, th = atan(d.y, d.x), cell = floor((th / 6.2832 + 0.5) * k), f = (th / 6.2832 + 0.5) * k - cell;
    float wob = (vnoise3(vec3(rr * 2.0, cell, uK.w)) - 0.5) * 0.4;
    c = (1.0 - smoothstep(0.04, 0.07, abs(f - 0.5 - wob) / k * 6.2832 * max(rr, 0.2))) * step(rr, run);
    float crater = uU.x > 0.5 ? (1.0 - smoothstep(uR * 0.55, uR * 0.8, rr)) * 0.6 : 0.0;
    bruise = max(crater, (1.0 - smoothstep(0.0, uR, rr)) * 0.18 * clamp(run / max(uR, 0.1), 0.0, 1.0));
  }
  float a = max(c * 0.85, bruise) * fade * smoothstep(0.0, 0.04, t);
  vec3 col = c > bruise ? vec3(0.012, 0.008, 0.006) : vec3(0.05, 0.03, 0.015);
  return vec4(col * a, a);
}`;

export class EarthGround {
  /** Slabs and chips: in the world scene (lit by the sun and the spell lights, casting shadows). */
  readonly meshes = new THREE.Group();
  /** Dust and cracks: in the effects scene. */
  readonly group = new THREE.Group();
  private recs: Rec[] = [];
  private slabs: THREE.InstancedMesh;
  private chips: THREE.InstancedMesh;
  private rings: DustMesh[] = [];
  private ribbons: DustMesh[] = [];
  private columns: DustMesh[] = [];
  private cracks: GroundDecal[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor(private heightAt: HeightAt) {
    // the court's pale warm stone: these are the floor breaking, not the rock
    this.slabs = new THREE.InstancedMesh(rockGeometry(311, 0, [1, 0.42, 0.9], 3), stoneMaterial(0.5, 0xe2b27a), SLAB_CAP);
    this.chips = new THREE.InstancedMesh(rockGeometry(57, 0, [1, 0.8, 0.9], 2), stoneMaterial(0.5, 0xc89a68), SLAB_CAP);
    for (const im of [this.slabs, this.chips]) { im.castShadow = true; im.frustumCulled = false; im.count = 0; this.meshes.add(im); }
    const torus = paramGrid(48, 10), tube = paramGrid(48, 10), col = paramGrid(28, 16);
    for (let i = 0; i < 4; i++) {
      const r = new DustMesh(RING, torus, { uC: { value: new THREE.Vector3() }, uFront: { value: 1 }, uT: { value: 0 }, uLife: { value: 1 }, uTube: { value: 0.3 } }, { freq: 2.1, body: 0.04, order: 2 });
      const b = new DustMesh(RIBBON, tube, { uC: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector2(1, 0) }, uLen: { value: 1 }, uFront: { value: 1 }, uT: { value: 0 }, uLife: { value: 1 }, uTube: { value: 0.3 }, uLineT: { value: Q.line } }, { freq: 2.2, body: 0.04, order: 2 });
      const c = new DustMesh(COLUMN, col, { uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uT: { value: 0 }, uLife: { value: 1 }, uH: { value: 2 } }, { dark: 0.35, freq: 1.9, body: 0.06, order: 3 });
      this.rings.push(r); this.ribbons.push(b); this.columns.push(c);
      this.group.add(r.mesh, b.mesh, c.mesh);
    }
    for (let i = 0; i < 8; i++) {
      const d = new GroundDecal({ look: CRACKS, step: 0.25, order: -1, uniforms: { uC: { value: new THREE.Vector2() }, uU: { value: new THREE.Vector2(1, 0) }, uK: { value: new THREE.Vector4() }, uN: { value: 1 }, uR: { value: 1 } } }, heightAt);
      this.cracks.push(d); this.group.add(d.mesh);
    }
  }

  private add(r: Rec): void { if (!this.recs.some((o) => o.key === r.key)) this.recs.push(r); }

  /** After each sim step, shown or replayed: quakes, lines and bruises cast, geysers placed. */
  afterStep(w: World): void {
    const tick = w.clock[0], t = tick / 60;
    for (const e of w.events) {
      const seat = e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who];
      if (e.kind === 'burst' && seat && isEarthQuake(specOf(w, e.who))) {
        const sp = specOf(w, e.who);
        this.add({ kind: 'quake', key: `q${tick}:${e.who}`, t, x: e.x, z: e.y, r: e.amount ?? 3, n: Math.max(1, Math.min(5, sp.sizeN || sp.formN || 1)), seed: (tick * 13 + e.who * 7) % 9973, ux: 0, uz: 0, len: 0, go: 0 });
      }
      if (e.kind === 'move' && seat && isEarthLine(e)) {
        const dx = (e.x2 ?? e.x) - e.x, dz = (e.y2 ?? e.y) - e.y, L = Math.hypot(dx, dz) || 1;
        const n = Math.max(1, Math.min(5, specOf(w, e.who).formN || 1));
        this.add({ kind: 'line', key: `l${tick}:${e.who}`, t, x: e.x, z: e.y, r: SHAPES.imbueLineHalf, n, seed: (tick * 17 + e.who * 3) % 9973, ux: dx / L, uz: dz / L, len: e.amount ?? L, go: 0 });
      }
      if (e.kind === 'cast' && seat) {
        const sp = specOf(w, e.who);
        const onlyEarth = sp.counts[EL.earth - 1] > 0 && Array.from(sp.counts).every((c, i) => c === 0 || i === EL.earth - 1);
        if (sp.shape === 'self' && onlyEarth) this.add({ kind: 'bruise', key: `b${tick}:${e.who}`, t, x: w.bodies.x[e.who], z: w.bodies.y[e.who], r: 0.8, n: sp.counts[EL.earth - 1], seed: (tick * 19 + e.who) % 9973, ux: 0, uz: 0, len: 0, go: 0 });
      }
    }
    // a geyser seen in the world: when it was placed (its fuse counts down from the full delay) and when it goes off
    const z = w.zones, full = T(SHAPES.delayedBlast) / 60;
    for (let k = 0; k < z.type.length; k++) {
      if (!isEarthGeyser(w, k) || z.timer[k] <= 0) continue;
      const t0 = Math.round((t - (full - z.timer[k] / 60)) * 60) / 60;
      const n = Math.max(1, Math.min(5, z.els[k * N_EL + EL.earth - 1] || 1));
      this.add({ kind: 'geyser', key: `g${k}:${Math.round(t0 * 60)}`, t: t0, x: z.x[k], z: z.y[k], r: z.r[k], n, seed: (Math.round(t0 * 60) * 23 + k) % 9973, ux: 0, uz: 0, len: 0, go: t0 + full });
    }
  }

  /** A rewind to tick time t (s): what began after it goes (the replay sees it again). */
  rewind(t: number): void { this.recs = t < 0 ? [] : this.recs.filter((r) => r.t <= t + 1e-6); }

  /** The view's jolt at time t: the quake as its front runs, the geyser as it goes off. */
  shake(t: number): THREE.Vector3 {
    const o = new THREE.Vector3();
    for (const r of this.recs) {
      const a = t - (r.kind === 'geyser' ? r.go : r.t), len = r.kind === 'quake' ? 0.5 : r.kind === 'geyser' ? 0.35 : r.kind === 'line' ? 0.3 : 0;
      if (a < 0 || a > len) continue;
      const amp = (r.kind === 'quake' ? 0.03 : 0.022) * Math.pow(r.n, 1.1) * Math.pow(1 - a / len, 2);
      o.x += amp * Math.sin(a * 80 + r.seed); o.y += amp * 0.5 * Math.sin(a * 110 + r.seed * 2.1); o.z += amp * Math.cos(a * 70 + r.seed * 0.7);
    }
    return o;
  }

  /** Draw at effect time t (s). */
  update(t: number): void {
    this.recs = this.recs.filter((r) => t - (r.kind === 'geyser' ? r.go : r.t) < LIFE && r.t <= t + 1e-6);
    let si = 0, ci = 0, ri = 0, bi = 0, oi = 0, di = 0;
    for (const r of this.recs) {
      const a = t - r.t, g = this.heightAt(r.x, r.z);
      if (r.kind === 'quake' || r.kind === 'bruise') {
        const front = frontAt(r.r, a);
        if (r.kind === 'quake') { [si, ci] = this.quakeSlabs(r, a, si, ci); }
        else ci = this.bruiseChips(r, a, g, ci);
        if (ri < this.rings.length && a < Q.dustLife) {
          const d = this.rings[ri++], u = d.u;
          d.mesh.visible = true;
          (u.uC.value as THREE.Vector3).set(r.x, g, r.z); u.uFront.value = r.kind === 'bruise' ? 0.35 + 0.7 * Math.min(1, a / 0.25) : front;
          u.uT.value = a; u.uLife.value = r.kind === 'bruise' ? 0.9 : Q.dustLife; u.uTube.value = r.kind === 'bruise' ? 0.16 : 0.2 + 0.05 * r.n;
          u.uSeed.value = r.seed % 997; u.uSalt.value = (r.seed % 61) * 1.7; u.uClock.value = a;
        }
        if (r.kind === 'quake' && di < this.cracks.length) this.crack(this.cracks[di++], r, 0, front, a);
      } else if (r.kind === 'line') {
        const front = r.len * Math.min(1, 1 - Math.pow(1 - Math.min(1, a / Q.line), 2));
        [si, ci] = this.lineSlabs(r, a, si, ci);
        if (bi < this.ribbons.length && a < Q.dustLife + Q.line) {
          const d = this.ribbons[bi++], u = d.u;
          d.mesh.visible = true;
          (u.uC.value as THREE.Vector3).set(r.x, g, r.z); (u.uU.value as THREE.Vector2).set(r.ux, r.uz);
          u.uLen.value = r.len; u.uFront.value = Math.max(0.05, front); u.uT.value = a; u.uLife.value = Q.dustLife; u.uTube.value = 0.18 + 0.04 * r.n;
          u.uSeed.value = r.seed % 997; u.uSalt.value = (r.seed % 61) * 1.7; u.uClock.value = a;
        }
        if (di < this.cracks.length) this.crack(this.cracks[di++], r, 1, front, a);
      } else {
        // the geyser: rumbling over its fuse, then the eruption
        const f = Math.min(1, Math.max(0, a / (r.go - r.t))), since = t - r.go;
        ci = this.geyserChips(r, a, since, g, ci);
        if (since >= 0) {
          si = this.geyserSlabs(r, since, g, si);
          if (oi < this.columns.length && since < 2.2) {
            const d = this.columns[oi++], u = d.u;
            d.mesh.visible = true;
            (u.uC.value as THREE.Vector3).set(r.x, g, r.z); u.uR.value = r.r * 0.7; u.uT.value = since; u.uLife.value = 2.2; u.uH.value = 2.2 + 0.4 * r.n;
            u.uSeed.value = r.seed % 997; u.uSalt.value = (r.seed % 61) * 1.7; u.uClock.value = since;
          }
        }
        if (di < this.cracks.length) this.crack(this.cracks[di++], r, 2, since >= 0 ? r.r : r.r * (0.2 + 0.8 * f), since >= 0 ? since : 0.5, since >= 0);
      }
    }
    for (let i = ri; i < this.rings.length; i++) this.rings[i].mesh.visible = false;
    for (let i = bi; i < this.ribbons.length; i++) this.ribbons[i].mesh.visible = false;
    for (let i = oi; i < this.columns.length; i++) this.columns[i].mesh.visible = false;
    for (let i = di; i < this.cracks.length; i++) this.cracks[i].mesh.visible = false;
    this.slabs.count = si; this.chips.count = ci;
    this.slabs.instanceMatrix.needsUpdate = true; this.chips.instanceMatrix.needsUpdate = true;
    this.group.visible = this.meshes.visible = this.recs.length > 0;
  }

  /** Point a cracks decal at record r: `kind` (0 radial, 1 line, 2 star), how far they've run, their age. */
  private crack(dc: GroundDecal, r: Rec, kind: number, run: number, age: number, crater = false): void {
    dc.mesh.visible = true;
    (dc.u.uC.value as THREE.Vector2).set(r.x, r.z);
    (dc.u.uU.value as THREE.Vector2).set(kind === 1 ? r.ux : crater ? 1 : 0, kind === 1 ? r.uz : 0);
    (dc.u.uK.value as THREE.Vector4).set(kind, run, age, r.seed % 97);
    dc.u.uN.value = r.n; dc.u.uR.value = r.r;
    const p = kind === 1 ? r.len + 1 : r.r + 1;
    dc.cover({ x0: r.x - p, z0: r.z - p, x1: r.x + p, z1: r.z + p });
  }

  /**
   * One slab of floor heaving up at (x, z) when the front reaches it (`a` s after that): up fast, tilted away from
   * `away` (rad), hanging a moment, settling back and sinking into the floor. Returns the next free instance.
   */
  private slab(x: number, z: number, size: number, away: number, a: number, sd: number, k: number, lift = 1): number {
    if (a < 0 || k >= SLAB_CAP) return k;
    const up = Math.min(1, a / 0.07), settle = Math.max(0, Math.min(1, (a - 0.35) / 0.5)), sink = Math.max(0, Math.min(1, (a - 1.6) / 0.9));
    if (sink >= 1) return k;
    const peak = size * (0.55 + 0.5 * h01(sd, 1)) * lift, hgt = peak * (up * (1 - up) * 0.6 + up) * (1 - 0.65 * settle);
    const g = this.heightAt(x, z), tilt = (0.35 + 0.35 * h01(sd, 2)) * up * (1 - 0.5 * settle);
    this.e.set(Math.sin(away) * tilt, h01(sd, 3) * 6.28, -Math.cos(away) * tilt, 'YXZ');
    this.q.setFromEuler(this.e);
    this.s.set(size * (0.9 + 0.3 * h01(sd, 4)), size * (0.8 + 0.3 * h01(sd, 5)), size * (0.8 + 0.3 * h01(sd, 6)));
    this.m.compose(this.v.set(x, g - size * 0.25 + hgt - sink * size * 0.8, z), this.q, this.s);
    this.slabs.setMatrixAt(k, this.m);
    return k + 1;
  }

  /** A chip thrown from (x, y, z) at (vx, vy, vz), `a` s after: flying, landing, lying a moment, sinking. */
  private chip(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, a: number, sd: number, k: number): number {
    if (a < 0 || k >= SLAB_CAP) return k;
    const g = this.heightAt(x, z), land = (vy + Math.sqrt(vy * vy + 2 * GRAV * Math.max(0, y - g - size))) / GRAV;
    const tf = Math.min(a, land), life = land + 0.9 + 0.5 * h01(sd, 7);
    if (a > life + 0.4) return k;
    const shrink = 1 - Math.min(1, Math.max(0, (a - life) / 0.4));
    const px = x + vx * tf, pz = z + vz * tf, py = a < land ? y + vy * tf - 0.5 * GRAV * tf * tf : g + size * 0.5;
    this.e.set(h01(sd, 8) * 6.28 + tf * 9, h01(sd, 9) * 6.28, tf * 6);
    this.q.setFromEuler(this.e);
    this.s.setScalar(size * shrink);
    this.m.compose(this.v.set(px, py, pz), this.q, this.s);
    this.chips.setMatrixAt(k, this.m);
    return k + 1;
  }

  /** The quake's slabs in rings out to its reach, each heaving as the front passes, and a chip thrown from each. */
  private quakeSlabs(r: Rec, a: number, si: number, ci: number): [number, number] {
    const step = 0.8, rings = Math.max(1, Math.floor((r.r - 0.5) / step));
    for (let j = 0; j < rings; j++) {
      const rad = 0.8 + j * step + 0.15 * h01(r.seed, j), count = Math.max(5, Math.round((rad * Math.PI * 2) / 0.9));
      for (let i = 0; i < count; i++) {
        const sd = r.seed + j * 101 + i * 7;
        if (h01(sd, 20) < 0.45) continue;
        const ang = ((i + 0.5 * h01(sd, 21)) / count) * Math.PI * 2, rr = rad + 0.15 * (h01(sd, 22) - 0.5);
        const x = r.x + Math.cos(ang) * rr, z = r.z + Math.sin(ang) * rr, ts = reachT(r.r, rr);
        const size = 0.2 + 0.08 * h01(sd, 23) + 0.025 * r.n;
        si = this.slab(x, z, size, ang, a - ts, sd, si, 1 - 0.35 * rr / r.r);
        const vy = 2.5 + 3 * h01(sd, 24), sp = 0.8 + 1.5 * h01(sd, 25);
        ci = this.chip(x, this.heightAt(x, z) + 0.1, z, Math.cos(ang) * sp, vy, Math.sin(ang) * sp, 0.05 + 0.05 * h01(sd, 26), a - ts, sd, ci);
      }
    }
    return [si, ci];
  }

  /** The line's slabs heaving along it behind the tremor, chips thrown out sideways. */
  private lineSlabs(r: Rec, a: number, si: number, ci: number): [number, number] {
    const count = Math.max(4, Math.round(r.len / 0.42)), side = Math.atan2(r.ux, -r.uz);
    for (let i = 0; i < count; i++) {
      for (const s of [-1, 1]) {
        const sd = r.seed + i * 13 + (s > 0 ? 5 : 0);
        if (h01(sd, 30) < 0.2) continue;
        const along = 0.5 + (i + 0.5 * h01(sd, 31)) * (r.len - 0.5) / count, off = s * (0.18 + 0.2 * h01(sd, 32));
        const x = r.x + r.ux * along - r.uz * off, z = r.z + r.uz * along + r.ux * off;
        const ts = Q.line * (1 - Math.sqrt(1 - Math.min(1, along / r.len)));
        const size = 0.19 + 0.08 * h01(sd, 33) + 0.025 * r.n;
        si = this.slab(x, z, size, s > 0 ? side : side + Math.PI, a - ts, sd, si);
        const sp = 0.6 + 1.2 * h01(sd, 34);
        ci = this.chip(x, this.heightAt(x, z) + 0.1, z, -r.uz * s * sp + r.ux * 0.5, 2.5 + 2.5 * h01(sd, 35), r.ux * s * sp + r.uz * 0.5, 0.05 + 0.05 * h01(sd, 36), a - ts, sd, ci);
      }
    }
    return [si, ci];
  }

  /** The geyser's ground rumbling over its fuse (grit hopping, more as it nears), and stone thrown high when it goes. */
  private geyserChips(r: Rec, a: number, since: number, g: number, ci: number): number {
    const fuse = r.go - r.t;
    // the rumble: grit hopping in short arcs, one hop each, more of them as the fuse runs down
    for (let i = 0; i < 24 && since < 0; i++) {
      const sd = r.seed + i * 11, period = 0.45 - 0.25 * Math.min(1, a / fuse), at = a - h01(sd, 40) * period, cyc = Math.floor(at / period);
      if (at < 0) continue;
      const ph = at - cyc * period, ang = h01(sd + cyc, 41) * 6.28, rr = r.r * Math.sqrt(h01(sd + cyc, 42)) * 0.85;
      ci = this.chip(r.x + Math.cos(ang) * rr, g + 0.05, r.z + Math.sin(ang) * rr, 0, 1.2 + 1.6 * Math.min(1, a / fuse), 0, 0.04 + 0.03 * h01(sd, 43), ph, sd + cyc * 7, ci);
    }
    // the eruption: stone thrown high out of the patch, falling round it
    for (let i = 0; i < 18 + 4 * r.n && since >= 0; i++) {
      const sd = r.seed + i * 17, ang = h01(sd, 44) * 6.28, rr = r.r * 0.6 * Math.sqrt(h01(sd, 45)), sp = 1 + 2.5 * h01(sd, 46);
      ci = this.chip(r.x + Math.cos(ang) * rr, g + 0.2, r.z + Math.sin(ang) * rr, Math.cos(ang) * sp, 7 + 5 * h01(sd, 47), Math.sin(ang) * sp, 0.07 + 0.1 * h01(sd, 48) + 0.02 * r.n, since - 0.04 * h01(sd, 49), sd, ci);
    }
    return ci;
  }

  /** The geyser's patch breaking up as it goes: slabs heaving round its rim. */
  private geyserSlabs(r: Rec, since: number, g: number, si: number): number {
    const count = Math.max(6, Math.round((r.r * Math.PI * 2) / 0.55));
    for (let i = 0; i < count; i++) {
      const sd = r.seed + i * 29, ang = ((i + 0.4 * h01(sd, 50)) / count) * Math.PI * 2, rr = r.r * (0.75 + 0.2 * h01(sd, 51));
      si = this.slab(r.x + Math.cos(ang) * rr, r.z + Math.sin(ang) * rr, 0.24 + 0.08 * h01(sd, 52) + 0.03 * r.n, ang, since - 0.03 * h01(sd, 53), sd, si, 1.3);
    }
    void g;
    return si;
  }

  /** Bruise: grit and stone chips bursting round the caster's feet, as a rock breaking on them would. */
  private bruiseChips(r: Rec, a: number, g: number, ci: number): number {
    for (let i = 0; i < 8 + 3 * r.n; i++) {
      const sd = r.seed + i * 5, ang = h01(sd, 60) * 6.28, sp = 1.2 + 2 * h01(sd, 61);
      ci = this.chip(r.x + Math.cos(ang) * 0.25, g + 0.6 + 0.6 * h01(sd, 62), r.z + Math.sin(ang) * 0.25, Math.cos(ang) * sp, 1.5 + 2.5 * h01(sd, 63), Math.sin(ang) * sp, 0.05 + 0.06 * h01(sd, 64), a, sd, ci);
    }
    return ci;
  }

  dispose(): void {
    for (const im of [this.slabs, this.chips]) { im.geometry.dispose(); (im.material as THREE.Material).dispose(); }
    for (const d of [...this.rings, ...this.ribbons, ...this.columns]) d.dispose();
    for (const d of this.cracks) d.dispose();
  }
}
