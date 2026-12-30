/**
 * What shows that a hit was stopped: by a goblin's shield or a wheel (EV.blocked), or by rock (EV.shotStopped). Splinters or stone
 * chips fly off what was struck, and the spell glances off sideways in its own colour, so it never looks like one that landed. A
 * guard throws more of itself the more it has stopped, and bursts as it gives way (EV.guardGone).
 *
 * Remembered from the step it happened in; a rewind drops what came after its tick.
 */
import * as THREE from 'three';
import { rules } from '@wizard-sim/rules';
import { ARCH, EV, HIT_KIND, MAX_SEATS, elementName, type World } from '@wizard-sim/sim';
import { wornOf } from '../../guard-hits';
import type { HeightAt } from './decal';
import { QuadBatch, type RGB, type V3 } from './quad-batch';
import { stoneMaterial } from './rock-mesh';
import { TickList } from './tick-list';

type What = 'shield' | 'wheel' | 'rock' | 'gone';
/** (dx, dz): the way the hit was going. `worn`: how much of what it holds the guard has stopped, 0 to 1. `held`: a beam or spray, met for HELD s on end. */
interface Rec { tick: number; what: What; x: number; z: number; dx: number; dz: number; el: number; worn: number; held: boolean; seed: number }

/** s a glance lasts, chips fly, and between two notes of a beam that is held on a guard (sim hit.ts). */
const GLANCE = 0.26, FLY = 0.7, HELD = 20 / 60;
/** u from a guard's middle to where its splinters break off. */
const RIM = 0.36;
const HIGH = 1.12, CHIPS = 220, GRAVITY = 11;
const WOOD = [0x8a5a2e, 0x6d4523, 0xa87a44].map((h) => new THREE.Color(h)), IRON = new THREE.Color(0x7d828c), STONE = [0x9a948a, 0x7f7a72].map((h) => new THREE.Color(h));

const hash = (a: number, b: number): number => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const colours: RGB[] = [];
/** Element `el`'s colour, linear; pale with none. */
const colourOf = (el: number): RGB => (colours[el] ??= el ? new THREE.Color(rules.ELEMENTS[elementName(el)].color).toArray() as unknown as RGB : [0.9, 0.85, 0.75]);

const SHADE = /* glsl */ `
void shade(vec2 p, float kind, float seed, out float cover, out float light) {
  if (kind < 0.5) {          // a glancing streak: bright at its head, thin behind
    float along = p.x * 0.5 + 0.5, w = mix(0.12, 0.85, along * along);
    float b = smoothstep(w, 0.0, abs(p.y)) * smoothstep(0.0, 0.25, along) * smoothstep(1.0, 0.82, along);
    cover = b; light = b * b * 0.7;
  } else {                   // dust
    float r = length(p); cover = smoothstep(1.0, 0.1, r) * 0.55; light = 0.0;
  }
}`;

export class BlockedFx {
  /** Lit, shadowed: in the world scene, at the sim's origin. */
  readonly meshes = new THREE.Group();
  readonly group = new THREE.Group();
  private readonly mat = stoneMaterial(0.2);
  private readonly chips: THREE.InstancedMesh;
  private readonly quads = new QuadBatch(SHADE, 'blocked', 6);
  private readonly recs = new TickList<Rec>((r) => r, () => FLY + HELD + 0.1);
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly v = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly ax = new THREE.Vector3();

  constructor(private heightAt: HeightAt) {
    const g = new THREE.BoxGeometry(1, 1, 1);
    // (a white one: each chip brings its colour)
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3));
    this.chips = new THREE.InstancedMesh(g, this.mat, CHIPS);
    this.chips.setColorAt(0, IRON);
    this.chips.frustumCulled = false; this.chips.castShadow = true; this.chips.count = 0; this.chips.visible = false;
    this.meshes.add(this.chips); this.group.add(this.quads.mesh);
  }

  afterStep(w: World): void {
    const tick = w.clock[0], b = w.bodies;
    if (this.recs.length) { this.recs.rewind(tick - 1); this.recs.prune(tick); }
    let n = 0;
    for (const e of w.events) {
      const seed = tick * 7 + n++;
      if (e.ev === EV.blocked && e.by !== undefined && e.by >= MAX_SEATS && e.x2 !== undefined && e.y2 !== undefined) {
        const j = e.by, d = Math.hypot(b.x[j] - e.x2, b.y[j] - e.y2) || 1, from = e.src ?? -1;
        const dx = from >= 0 ? e.x2 - b.x[from] : b.x[j] - e.x2, dz = from >= 0 ? e.y2 - b.y[from] : b.y[j] - e.y2, l = Math.hypot(dx, dz) || d;
        this.recs.push({ tick, what: b.arch[j] === ARCH.wheeler ? 'wheel' : 'shield', x: e.x2, z: e.y2, dx: dx / l, dz: dz / l, el: e.look ?? 0, worn: wornOf(w, j), held: e.shape === HIT_KIND.channel, seed });
      } else if (e.ev === EV.guardGone) {
        const f = b.face[e.who] * Math.PI * 2;
        this.recs.push({ tick, what: 'gone', x: e.x + Math.cos(f) * 0.6, z: e.y + Math.sin(f) * 0.6, dx: -Math.cos(f), dz: -Math.sin(f), el: 0, worn: 1, held: false, seed });
      } else if (e.ev === EV.shotStopped && e.x2 !== undefined && e.y2 !== undefined) {
        const dx = e.x2 - e.x, dz = e.y2 - e.y, l = Math.hypot(dx, dz) || 1;
        this.recs.push({ tick, what: 'rock', x: e.x, z: e.y, dx: dx / l, dz: dz / l, el: e.look ?? 0, worn: 0, held: false, seed });
      }
    }
  }
  /** Is there anything to draw? */
  get any(): boolean { return this.recs.length > 0; }
  rewind(tick: number): void { this.recs.rewind(tick); }
  reset(): void { this.recs.reset(); }

  /** Draw at effect time t (s; the sim's clock), `alpha` of the way to the next step. */
  update(t: number, alpha: number, cam: THREE.Camera): void {
    const now = t + alpha / 60; let c = 0;
    this.quads.begin(cam);
    for (const r of this.recs.items) {
      const age = now - r.tick / 60, g = this.heightAt(r.x, r.z);
      if (age < 0) continue;
      if (r.what !== 'gone') this.glance(r, age, g);
      if (r.what === 'gone' || r.what === 'rock') this.dust(r, age, g);
      c = this.splinters(r, age, g, c);
    }
    this.quads.end();
    this.chips.count = c; this.chips.visible = c > 0;
    if (c) { this.chips.instanceMatrix.needsUpdate = true; this.chips.instanceColor!.needsUpdate = true; }
  }

  /** The spell sliding off to both sides, along the guard's face. */
  private glance(r: Rec, age: number, g: number): void {
    const n = r.held ? 14 : 7, col = colourOf(r.el);
    for (let k = 0; k < n; k++) {
      const a = age - (r.held ? (k / n) * HELD : 0);
      if (a < 0 || a > GLANCE) continue;
      const side = k % 2 ? 1 : -1, out = 0.55 + 0.75 * hash(r.seed, k), back = 0.15 + 0.5 * hash(r.seed, k + 20), up = 0.1 + 1.1 * hash(r.seed, k + 40), far = 1.5 * (1 - (1 - a / GLANCE) ** 2), y = g + HIGH + 0.5 * (hash(r.seed, k + 60) - 0.4);
      const at = (d: number): V3 => [r.x + (-r.dz * side * out - r.dx * back) * d, y + up * d * 0.7, r.z + (r.dx * side * out - r.dz * back) * d];
      const p = at(far), q = at(far + 0.1), left = 1 - a / GLANCE;
      this.quads.sprite({ at: p, w: 0.42 * (0.5 + 0.5 * left), h: 0.075, color: col, a: 1.1 * Math.sqrt(left), kind: 0, rot: this.quads.heading(p, q) });
    }
  }
  private dust(r: Rec, age: number, g: number): void {
    const big = r.what === 'gone', last = big ? 0.6 : 0.4;
    if (age > last) return;
    for (let k = 0; k < (big ? 6 : 3); k++) {
      const a = hash(r.seed, k) * 6.28, d = (big ? 0.9 : 0.35) * (1 - (1 - age / last) ** 2);
      this.quads.sprite({ at: [r.x - r.dx * 0.15 + Math.cos(a) * d, g + HIGH * (big ? 0.7 : 1) + Math.sin(a) * d * 0.5, r.z - r.dz * 0.15], w: (big ? 0.5 : 0.28) * (0.6 + age / last), color: big ? [0.3, 0.22, 0.14] : [0.45, 0.43, 0.4], a: 0.6 * (1 - age / last), kind: 1 });
    }
  }

  /** Bits of what was struck, thrown back the way the hit came. Returns the next free chip. */
  private splinters(r: Rec, age: number, g: number, c: number): number {
    const wears = r.worn, n = r.what === 'gone' ? 26 : r.what === 'rock' ? 5 : Math.round(2 + 5 * wears) * (r.held ? 2 : 1), big = r.what === 'gone' ? 1.35 : 0.7 + 0.8 * wears;
    for (let k = 0; k < n && c < CHIPS; k++) {
      const a = age - (r.held ? (k / n) * HELD : 0), left = Math.min(1, (FLY - a) / 0.2);
      if (a < 0 || left <= 0) continue;
      const h = (q: number): number => hash(r.seed + k * 3.1, q), guard = r.what === 'shield' || r.what === 'wheel', side = k % 2 ? 1 : -1;
      // (off a guard's rim and to the sides, so that its face stays in sight)
      const turn = r.what === 'gone' ? (h(1) - 0.5) * 5 : guard ? side * (0.75 + 0.8 * h(1)) : (h(1) - 0.5) * 2.6, sp = (r.what === 'gone' ? 2.2 : guard ? 2 : 1.3) + 2.4 * h(2), off = guard ? side * RIM : 0;
      const bx = -r.dx * Math.cos(turn) - r.dz * Math.sin(turn), bz = -r.dz * Math.cos(turn) + r.dx * Math.sin(turn), y = g + HIGH + (0.8 + 2.6 * h(3)) * a - (GRAVITY / 2) * a * a, iron = r.what !== 'rock' && h(4) < 0.18;
      this.q.setFromAxisAngle(this.ax.set(h(5) - 0.5, h(6) - 0.5, h(7) - 0.5).normalize(), a * 15 + k);
      const size = big * left * (0.7 + 0.7 * h(8));
      if (r.what === 'rock') this.s.set(0.11 * size, 0.09 * size, 0.1 * size); else if (iron) this.s.set(0.1 * size, 0.1 * size, 0.04 * size); else this.s.set((0.14 + 0.2 * h(9)) * size, 0.04 * size, (0.04 + 0.05 * h(10)) * size);
      this.m.compose(this.v.set(r.x - r.dz * off + bx * sp * a, Math.max(g + 0.03, y), r.z + r.dx * off + bz * sp * a), this.q, this.s);
      this.chips.setMatrixAt(c, this.m); this.chips.setColorAt(c++, r.what === 'rock' ? STONE[k % 2] : iron ? IRON : WOOD[k % 3]);
    }
    return c;
  }

  dispose(): void { this.chips.geometry.dispose(); this.chips.dispose(); this.mat.dispose(); this.quads.dispose(); }
}
