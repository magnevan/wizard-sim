import { Vector3, type Camera, type Object3D, type ShaderMaterial } from 'three';
import { ARMS, GUARD as G, KIND, MAX_SEATS, MAX_ZONES, SHAPES, ZONE, type World } from '@wizard-sim/sim';
import type { Bodies3D } from '../bodies';
import { sceneX, sceneZ } from '../scene-map';
import { Batch, type RGB } from './standins-batch';
import { hash, type V3 } from './math';
import { TickList } from './tick-list';
import { BOLT_K, BoltBatch, boltStrands, channel, fadeOf, volley } from './lightning';
import { L_SPARK, MOLTEN, MoltenBatch, sparkFlight } from './arc-flame';
import { fogShape } from './guard-water';

const tau = 2 * Math.PI,
  white: RGB = [4, 4, 4];
const colours: Record<number, RGB> = {
  [G.mirror]: [3, 1.75, 0.23],
  [G.bulwark]: [0.68, 0.4, 0.22],
  [G.ember]: [4, 0.32, 0.012],
  [G.rime]: [0.77, 1.45, 2],
  [G.spike]: [0.16, 1.65, 3],
  [G.spark]: [1.8, 1.4, 4],
  [G.tide]: [0.02, 0.83, 2],
  [G.prism]: [2, 0.3, 3],
  [G.leaf]: [0.85, 2, 0.08],
};
const spectrum: RGB[] = [
  [3, 0.17, 0.65],
  [3, 1, 0.08],
  [0.28, 3, 0.42],
  [0.04, 2, 3],
  [0.67, 0.25, 3],
];
const retreats = new Set(['backstep', 'shovestep', 'flamestep', 'iceslide', 'spikestep', 'spark', 'surge', 'phase', 'seedstep']);
interface Beat {
  tick: number;
  who: number;
  g: number;
  text: string;
  x: number;
  z: number;
  endX: number;
  endZ: number;
  face: number;
  side: number;
}
type Prop = NonNullable<ReturnType<Bodies3D['guardAt']>>;
/** The guards made of Shield's glass and Lightning's bolts (why: design/2026-12-15-guards-redo): no kit marks on the guard itself. */
const glassGuards = new Set<number>([G.mirror, G.spark, G.tide, G.prism]);
/** The glass meshes (guard-glass.ts) under a carried guard, found once. */
const glassCache = new WeakMap<Object3D, ShaderMaterial[]>();
function glassOf(node: Object3D): ShaderMaterial[] {
  let list = glassCache.get(node);
  if (!list) {
    list = [];
    node.traverse((o) => {
      const m = (o as { material?: ShaderMaterial | ShaderMaterial[] }).material;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x.userData?.guardGlass) list!.push(x);
    });
    glassCache.set(node, list);
  }
  return list;
}
const xyz = (v: Vector3): V3 => [v.x, v.y, v.z];

/** Derive sockets after posing so they follow the blend and the sling. */
function frame({ c, axis }: Prop) {
  const o = c.node.getWorldPosition(new Vector3());
  const up = axis.getWorldPosition(new Vector3()).sub(o).normalize();
  const normal = c.face!.getWorldPosition(new Vector3()).sub(o);
  normal.addScaledVector(up, -up.dot(normal)).normalize();
  const right = new Vector3().crossVectors(up, normal);
  const mid = c.node.localToWorld(c.mid.clone());
  const half = c.node.localToWorld(c.mid.clone().add(c.axes[0])).distanceTo(mid);
  mid.x -= sceneX(0);
  mid.z -= sceneZ(0);
  return { mid, up, normal, right, half };
}

/** Reach and cone half-angle for the response in guards.ts. Lines use the endpoints on the move. */
function markSize(g: number, parry: boolean): [number, number] {
  switch (g) {
    case G.leaf: return [ARMS.leafRange, 0.5];
    case G.bulwark: return [parry ? ARMS.bashRange : ARMS.shoveRange, 0.2];
    case G.ember: return [ARMS.flameBurstRange, ARMS.flameBurstHalf];
    case G.spike: return [parry ? ARMS.spikeBurstRange : ARMS.spikeCaltropR, ARMS.spikeBurstHalf];
    case G.spark: return [ARMS.sparkRadius, 0.5];
    case G.tide: return parry ? [ARMS.tideWaveRange, ARMS.tideWaveHalf] : [ARMS.surgeReach, ARMS.surgeHalf];
    default: return [2, 0.034];
  }
}

/** One batch for all seats. Only the sim writes history, so rendering a frame twice cannot change the next frame. */
export class GuardsFx {
  readonly batch = new Batch();
  /** The Spark guard's bolts, in Lightning's own renderer. */
  private readonly bolts = new BoltBatch();
  /** Sparks and droplets thrown off a guard: the Flame arc's grinding sparks (arc-flame.ts), in gold, Arcane or water. */
  private readonly sparks = new MoltenBatch();
  private readonly beats = new TickList<Beat>(
    r => r,
    // the Spark's Retreat leaves ionised air on its path for uKHazeLife (sparkGround): keep its beat until that has faded
    r => (r.text === 'spark' ? Math.max(1, BOLT_K.k.uKHazeLife.v) : 1),
  );
  // Sim samples, independent of render rate. Falling material stays behind when the wizard walks.
  private readonly trail = new TickList<{ tick: number; who: number; x: number; z: number }>(
    r => r,
    () => 1.1,
  );

  constructor() {
    this.bolts.mesh.name = 'guards.bolts';   // ?fxoff= (view3d/fx-off.ts)
    // a tighter glow than Lightning's own (stream-lightning.ts does the same for short hops): on a hand-sized gap the
    // full glow swamps the white cores into a band
    const u = (this.bolts.mesh.material as ShaderMaterial).uniforms,
      base = u.uKSpread;
    u.uKSpread = { get value() { return base.value * 0.8; }, set value(_v: number) { /* the knobs own it */ } };
    this.batch.group.add(this.bolts.mesh);
    this.sparks.mesh.name = 'guards.sparks';
    this.batch.group.add(this.sparks.mesh);
  }

  afterStep(w: World): void {
    const tick = w.clock[0],
      b = w.bodies;
    this.beats.prune(tick);
    this.trail.prune(tick);
    for (let i = 0; i < MAX_SEATS; i++) {
      const g = w.seats.guard[i];
      if (!g || !w.seats.active[i]) continue;
      const x = b.x[i],
        z = b.y[i],
        face = tau * b.face[i];
      if (g === G.bulwark || g === G.rime || g === G.spike || g === G.leaf) this.trail.push({ tick, who: i, x, z });
      for (const e of w.events) {
        if (e.who !== i) continue;
        let text = e.kind === 'move' ? e.text : undefined;
        let side = 0;
        // A resisted melee blow can still land. Enemy strikes report physical damage, without a source id.
        if (e.kind === 'hit' && e.look === 0 && e.amount && w.seats.guardT[i]) {
          let closest = 2.5;
          const arc = Math.cos(tau * (g === G.mirror ? ARMS.blockMirror : ARMS.block));
          for (let j = MAX_SEATS; j < b.kind.length; j++) {
            if (b.kind[j] !== KIND.enemy) continue;
            const dx = b.x[j] - x,
              dz = b.y[j] - z,
              d = Math.hypot(dx, dz);
            if (d >= closest || !d || dx * Math.cos(face) + dz * Math.sin(face) < d * arc) continue;
            closest = d;
            side = (dx * Math.sin(face) - dz * Math.cos(face)) / d;
            text = 'contact';
          }
        }
        if (!text || !(retreats.has(text) || ['block', 'parry', 'glance', 'contact'].includes(text))) continue;
        if (text === 'block' || text === 'glance' || text === 'parry') {
          // The move is at the seat. A spent missile fizzles at contact, a reflected one keeps lastHit.
          let nearest = b.r[i] + 0.5;
          const project = (px: number, pz: number) => {
            const dx = px - x,
              dz = pz - z,
              d = Math.hypot(dx, dz);
            if (d >= nearest) return;
            nearest = d;
            side = Math.max(-0.62, Math.min(0.62, (dx * Math.sin(face) - dz * Math.cos(face)) / b.r[i]));
          };
          for (const f of w.events) if (f.kind === 'fizzle' && f.who !== i) project(f.x, f.y);
          const m = w.missiles;
          for (let j = 0; j < m.alive.length; j++) if (m.alive[j] && m.lastHit[j] === i) project(m.x[j], m.y[j]);
        }
        this.beats.push({ tick, who: i, g, text, x: e.x, z: e.y, endX: e.x2 ?? x, endZ: e.y2 ?? z, face, side });
      }
    }
  }
  rewind(tick: number): void {
    this.beats.rewind(tick);
    this.trail.rewind(tick);
  }
  reset(): void {
    this.beats.reset();
    this.trail.reset();
  }
  dispose(): void {
    this.batch.dispose();
    this.bolts.dispose();
    this.sparks.dispose();
  }

  draw(w: World, t: number, cam: Camera, guardAt?: Bodies3D['guardAt']): void {
    const B = this.batch;
    B.begin(cam);
    this.bolts.begin();
    this.sparks.begin();
    this.sparks.u.uT.value = t;
    // the haze texture drifts on the effect clock, as Lightning's own (lightning.ts update)
    ((this.bolts.mesh.material as ShaderMaterial).uniforms.uHazeT as { value: number }).value = t;
    this.sparkGround(w, t);
    for (const r of this.beats.items) {
      const age = t - r.tick / 60;
      if (age >= 0 && age < 0.65 && (retreats.has(r.text) || r.text === 'parry')) this.mark(r, age / 0.65);
    }
    for (let i = 0; i < MAX_SEATS; i++) {
      const g = w.seats.guard[i];
      if (!g || !w.seats.active[i]) continue;
      const prop = guardAt?.(i);
      if (!prop) continue;
      // a downed wizard's guard lies beside the body (dropProps): closed and still, not frozen mid-spray or mid-hit
      if (w.bodies.downed[i]) { this.rest(prop); continue; }
      this.emit(w, i, g, t, prop);
    }
    B.end();
    this.bolts.end();
    this.sparks.end();
  }

  /** Puts a guard's glass and water back at rest. */
  private rest(prop: Prop): void {
    for (const m of glassOf(prop.c.node)) {
      if (m.uniforms.uOpen) m.uniforms.uOpen.value = 0;
      m.uniforms.uHit.value.z = -1;
    }
  }

  private star(p: Vector3, size: number, col: RGB): void {
    const B = this.batch;
    B.blob(B.glowBuf, ...xyz(p), size, col, 0.8);
    for (const a of [B.right, B.up]) {
      const d = a === B.up ? size * 1.6 : size;
      B.ribbon(B.glowBuf, [xyz(p.clone().addScaledVector(a, -d)), xyz(p.clone().addScaledVector(a, d))], size * 0.2, white, 1);
    }
  }

  private emit(w: World, i: number, g: number, t: number, prop: Prop): void {
    const B = this.batch,
      buf = B.glowBuf,
      col = colours[g];
    const { mid, up, normal, right, half } = frame(prop);
    const at = (x: number, y: number, depth = 0) =>
      mid
        .clone()
        .addScaledVector(right, x * half)
        .addScaledVector(up, y * half)
        .addScaledVector(normal, depth * half);
    const rim = (a: number, r = 1, depth = 0) => at(Math.cos(a) * r, Math.sin(a) * r, depth);
    const ground = B.gy(mid.x, mid.z),
      held = w.seats.guardT[i];
    const raise = held ? Math.max(0, 1 - held / 18) : 0;
    let hit = 0;
    if (glassGuards.has(g)) {
      this.glassGuard(w, i, g, t, prop, at);
      return;
    }
    for (const r of this.beats.items) {
      if (r.who !== i || r.g !== g || retreats.has(r.text)) continue;
      const a = (t - r.tick / 60) / 0.38;
      if (a < 0 || a >= 1) continue;
      hit = Math.max(hit, 1 - a);
      const p = at(r.side, 0, 0.36);
      if (r.text === 'parry') this.star(p, 1.25 * (1 - a) ** 3, white);
      if (g === G.mirror) {
        const ring = Array.from({ length: 33 }, (_, j) => xyz(rim((tau * j) / 32, a * 1.18, 0.14).addScaledVector(right, r.side * half)));
        B.ribbon(buf, ring, 0.06 * (1 - a), white, 1 - a);
      }
      for (let j = 0; j < 18; j++) {
        const q = rim(j * 2.4, a * (1 + hash(j)), 0.3 + a * hash(j + 28)).addScaledVector(right, r.side * half);
        if (g === G.bulwark) {
          q.x += a * Math.sin(j * 2.4);
          q.z += a * Math.cos(j * 2.4);
          q.y = ground + 0.48 * Math.sin(a * Math.PI) * hash(j);
        }
        if (g === G.bulwark || g === G.rime) B.blob(buf, ...xyz(q), 0.42, col, 0.92 * (1 - a));
        else if (g === G.spike) B.ball(...xyz(q), 0.073 * (1 - a), j % 2 ? white : col, true, [Math.cos(j), Math.sin(j)], 2.5, 4 * a);
        else if (g === G.leaf) B.ball(...xyz(q), 0.08 * (1 - a), j % 2 ? [2, 0.38, 0.6] : col, false, [Math.cos(j), Math.sin(j)], 1.6, 4 * a);
        else B.ribbon(buf, [xyz(q), xyz(q.lerp(p, 0.22))], 0.06 * (1 - a), g === G.prism ? spectrum[j % 5] : col, 1, white, 0.4, 0.01);
      }
    }
    const flare = Math.max(raise, hit);
    if (raise && g === G.bulwark) {
      for (let j = 0; j < 15; j++) {
        const p = at((hash(j) - 0.5) * 2, 0, 0.5 - raise * 0.45);
        B.blob(buf, p.x, ground + 0.14, p.z, 0.36, col, 0.86 * Math.sin(raise * Math.PI));
      }
    }
    if (flare) {
      for (let j = 0; j < 14; j++) {
        const p = rim((j * tau) / 14, 0.97, 0.12);
        B.blob(buf, ...xyz(p), 0.3, g === G.prism ? spectrum[j % 5] : col, 0.65 * flare);
      }
    }
    const time = t + i * 13;
    const count = g === G.ember ? 24 : g === G.rime ? 26 : 12;
    for (let j = 0; j < count; j++) {
      const a = j * 2.4,
        h = hash(j + 7),
        u = (time * (g === G.ember ? 2.8 : 1) + h) % 1;
      const fade = Math.sin(u * Math.PI);
      if (g === G.ember) {
        const p = rim(a, 0.91 + 0.08 * h, 0.12 * Math.sin(j * 4));
        const len = (0.12 + 0.27 * h) * (1 + flare);
        const tongue = [
          xyz(p),
          xyz(p.clone().add(new Vector3(0.08 * Math.sin(a + time * 14), len * 0.46, 0))),
          xyz(p.clone().add(new Vector3(0.11 * Math.sin(a + time * 9), len, 0))),
        ];
        B.ribbon(buf, tongue, 0.16 * fade, [1.8, 0.08, 0.006], 0.92, [2, 0.16, 0.008], 0.28, 0.012);
        B.ribbon(buf, tongue, 0.075 * fade, [4, 2, 0.06], 0.95, col, 0.08, 0.008);
        B.blob(buf, ...xyz(p), 0.19, col, 0.58 * fade);
        if (j % 3 === 0) B.blob(buf, p.x + 0.14 * Math.sin(a + u * 4), p.y + u * 1.1, p.z, 0.055 * fade, [4, 2, 0.2], 1, 0.5);
      } else {
        const p = g === G.bulwark ? at(j % 2 ? 0.71 : -0.71, h * 1.6 - 0.8, 0.29) : rim(g === G.rime ? Math.PI + h * Math.PI : a, 0.94);
        if (g !== G.bulwark && u < 0.2) this.star(p, 0.15 * Math.sin(u * Math.PI * 5), col);
        const old = this.trail.items.find(s => s.who === i && s.tick >= w.clock[0] - u * 60);
        if (old) {
          p.x += old.x - w.bodies.x[i];
          p.z += old.z - w.bodies.y[i];
        }
        p.x += u * 0.37 * Math.sin(a + u * 4);
        p.z += u * 0.42 * Math.cos(a);
        p.y = Math.max(B.gy(p.x, p.z), p.y + (g === G.leaf ? 0.72 * u : -2.8 * u * u));
        if (g === G.rime) {
          B.blob(buf, ...xyz(p), (0.18 + 0.29 * u) * fade, col, 0.46);
          if (p.y <= B.gy(p.x, p.z)) B.ring(buf, p.x, p.z, 0, 0.54 * fade, col, 0.36, col, 0);
        } else if (g === G.bulwark) {
          B.ball(...xyz(p), 0.064 * fade, [0.22, 0.13, 0.074], true);
          B.blob(buf, ...xyz(p), 0.22 * fade, [0.42, 0.24, 0.11], 0.74);
        } else if (g === G.leaf && (!held || j % 2)) B.blob(buf, ...xyz(p), 0.068 * fade, [2, 2, 0.13], 1, 0.6);
        else B.ball(...xyz(p), 0.065 * fade, g === G.leaf ? [3, 0.49, 0.81] : col, false, [Math.sin(a), Math.cos(a)], 2, u * 6);
      }
    }
  }

  /**
   * Shield's glass guards (the Mirror, Tide, Prism) take a hit on the glass itself, as the barrier does; the Spark holds
   * Lightning's own bolts between its prongs, struck brighter by a block.
   */
  private glassGuard(w: World, i: number, g: number, t: number, prop: Prop, at: (x: number, y: number, depth?: number) => Vector3): void {
    let last: Beat | undefined;
    for (const r of this.beats.items) {
      if (r.who !== i || r.g !== g || retreats.has(r.text) || r.tick / 60 > t) continue;
      if (!last || r.tick > last.tick) last = r;
    }
    const age = last ? t - last.tick / 60 : -1,
      { normal, up, right } = frame(prop);
    const strong = last?.text === 'parry' ? 1.6 : 1,
      open = Math.min(1, w.seats.guardT[i] / 6);
    for (const m of glassOf(prop.c.node)) {
      if (m.name === 'guard water') {
        m.uniforms.uOpen.value = open;
        m.uniforms.uHit.value.set(0, 0, last && age < 1.2 ? age : -1, strong);
        continue;
      }
      const size = m.uniforms.uSize.value;
      m.uniforms.uHit.value.set(size.x * (0.5 - 0.5 * (last?.side ?? 0)), size.y * 0.5, last && age < 1.2 ? age : -1, strong);
    }
    // every block throws sparks off the guard where it lands, so the guard is seen to do something
    for (const r of this.beats.items) {
      if (r.who !== i || r.g !== g || retreats.has(r.text)) continue;
      const a = t - r.tick / 60;
      if (a >= 0 && a < 1.2) this.hitSparks(r, a, g, at, normal, up, right);
    }
    if (g === G.tide) this.fogDrops(prop, i, t, open);
    if (g !== G.spark) return;
    // bolts held between the prongs (wizard-arms.ts sparkProngs: x = ±prong(y) of the prop's half size)
    const prong = (y: number) => (0.42 - 0.22 * ((y * 0.51) / 0.42) ** 2) / 0.51;
    const held = w.seats.guardT[i] > 0;
    const lanes = held ? 2 : 1,
      time = t + i * 13;
    const rate = BOLT_K.k.uKRate.v * 1.5,
      fade = BOLT_K.k.uKFade.v * 0.6;
    for (let lane = 0; lane < lanes; lane++) {
      volley(time + lane * 0.37, -1e9, 1e9, rate, fade, (_born, n, k) => {
        const seed = n * 7.3 + lane * 101 + i * 13,
          y0 = (lane - (lanes - 1) / 2) * 0.5 + (hash(seed) - 0.5) * 0.3,
          y1 = y0 + (hash(seed + 1) - 0.5) * 0.3;
        const a = at(-prong(y0), y0),
          b = at(prong(y1), y1);
        this.bolt(a, b, normal, seed, k);
        this.air(a, b, seed, k * 0.5, 0.09);
        // the strike: a flash on both prongs the moment it fires
        if (k > 0.9) {
          this.bolts.dot(xyz(a), 0.035, 1.3 * k);
          this.bolts.dot(xyz(b), 0.035, 1.3 * k);
        }
      }, true);
    }
    // the gap holds a pocket of charged air, brighter while raised
    this.bolts.dot(xyz(at(0, 0)), -0.26 * BOLT_K.k.uKHazeWidth.v, (held ? 0.22 : 0.12) * BOLT_K.k.uKHaze.v);
    // a block strikes a fresh bolt across at once, wider and brighter
    const snap = BOLT_K.k.uKSnapFade.v * 1.5;
    if (last && age >= 0 && age < snap) {
      const k = fadeOf(age, snap) * (last.text === 'parry' ? 1.5 : 1.2),
        y = -0.5 * (last.side ?? 0);
      this.bolt(at(-prong(y), y), at(prong(-y), -y), normal, last.tick * 3.1 + 7, k, 1.4);
      this.air(at(-prong(y), y), at(prong(-y), -y), last.tick, k * 0.6, 0.14);
    }
  }

  /**
   * A block's sparks, thrown off the guard at the point it lands and arcing down to the floor, as the Flame arc's grinding
   * sparks fly (arc-flame.ts): molten gold off the Mirror, Arcane glass off the Prism, crackling violet-white off the Spark
   * (each streak kinked, with a couple of tiny forks of its lightning at the hit), and a splash of water off the Tide's spray. A parry throws more.
   */
  private hitSparks(r: Beat, age: number, g: number, at: (x: number, y: number, depth?: number) => Vector3, normal: Vector3, up: Vector3, right: Vector3): void {
    const tide = g === G.tide,
      parry = r.text === 'parry';
    const p = tide ? at(0.5 * r.side, 0.05, 0.9) : at(0.55 * r.side, 0.05, 0.08),
      P = xyz(p),
      fy = this.batch.gy(p.x, p.z) + 0.02;
    const stuff = g === G.mirror ? 0 : tide ? 2 : 1;
    // per guard: how many, their life (s), speed (u/s), how far back the streak reaches (s of flight), width, first heat
    const S = g === G.mirror ? { n: 16, life: 0.32, sp: 3.4, tail: 0.035, w: 0.02, heat: 0.12 }
      : g === G.prism ? { n: 11, life: 0.45, sp: 2.2, tail: 0.03, w: 0.032, heat: 0 }
      : g === G.spark ? { n: 20, life: 0.24, sp: 4, tail: 0.03, w: 0.015, heat: 0 }
      : { n: 34, life: 0.55, sp: 2.4, tail: 0.03, w: 0.016, heat: 0 };
    const n = Math.round(S.n * (parry ? 1.5 : 1));
    // the instant it lands: a hot point at the contact
    if (age < 0.07) this.sparks.seg(L_SPARK, P, P, (tide ? 0.16 : 0.12) * (1 - age / 0.07), 1, 0, r.tick, MOLTEN.spark, 0, S.heat, stuff);
    for (let j = 0; j < n; j++) {
      const sd = r.tick * 0.37 + r.who * 7.1 + j * 13.7,
        life = S.life * (0.6 + 0.8 * hash(sd)),
        born = 0.04 * hash(sd + 1),
        a = age - born;
      if (a < 0 || a > life) continue;
      // out of the face in a wide cone, more to the side the blow came from, a little up
      const th = hash(sd + 2) * tau,
        spread = (tide ? 0.9 : 1.1) * Math.sqrt(hash(sd + 3));
      const dir = normal.clone().multiplyScalar(Math.cos(spread))
        .addScaledVector(right, Math.sin(spread) * Math.cos(th) + 0.35 * r.side)
        .addScaledVector(up, Math.sin(spread) * Math.sin(th) + 0.25)
        .normalize();
      const sp = S.sp * (0.6 + 0.8 * hash(sd + 4)) * (parry ? 1.2 : 1);
      const v: V3 = [dir.x * sp, dir.y * sp, dir.z * sp];
      const bounce = g === G.mirror && hash(sd + 5) < 0.4;
      const p1 = sparkFlight(P, v, a, fy, bounce);
      if (!p1) continue;
      const p0 = sparkFlight(P, v, Math.max(0, a - S.tail), fy, bounce) ?? p1;
      const heat = Math.min(1, S.heat + (1 - S.heat) * a / life),
        k = 1 - Math.min(1, Math.max(0, (a / life - 0.7) / 0.3));
      const wd = S.w * (0.7 + 0.6 * hash(sd + 6));
      if (g === G.spark) {
        // an electric spark crackles: its streak kinked sideways at a point that jumps every frame
        const f = Math.floor(a * 60), j0 = (hash(sd + f * 3.1) - 0.5) * 0.05, j1 = (hash(sd + f * 3.1 + 1) - 0.5) * 0.05;
        const mid: V3 = [(p0[0] + p1[0]) / 2 + j0, (p0[1] + p1[1]) / 2 + j1, (p0[2] + p1[2]) / 2 - j0];
        this.sparks.seg(L_SPARK, p0, mid, wd, k, 0, sd, MOLTEN.spark, a, heat, stuff);
        this.sparks.seg(L_SPARK, mid, p1, wd, k, 0, sd, MOLTEN.spark, a, heat, stuff);
      } else this.sparks.seg(L_SPARK, p0, p1, wd, k, 0, sd, MOLTEN.spark, a, heat, stuff);
    }
    if (g !== G.spark) return;
    // the Spark: a few short forks of its lightning snapping out of the hit
    const snap = BOLT_K.k.uKSnapFade.v;
    if (age >= snap) return;
    const k = fadeOf(age, snap) * (parry ? 1.4 : 1.1);
    const forks = parry ? 3 : 2;
    for (let j = 0; j < forks; j++) {
      const sd = r.tick * 1.3 + j * 5.7,
        th = (j / forks) * tau + hash(sd) * 1.2;
      const d = normal.clone().multiplyScalar(0.5).addScaledVector(right, Math.cos(th)).addScaledVector(up, Math.sin(th)).normalize();
      // pressed flat against the plane holding the fork and the guard's normal, so it stays the length it was struck
      const flat = new Vector3().crossVectors(d, normal).normalize();
      const end = p.clone().addScaledVector(d, 0.1 + 0.08 * hash(sd + 1));
      this.bolt(p, end, flat.lengthSq() > 0.1 ? flat : up, sd, k, 0.8);
      this.air(p, end, sd, k * 0.5, 0.08);
    }
    this.bolts.dot(P, 0.05, 1.5 * k);
  }

  /**
   * The Tide's spray throwing droplets off its rim (guard-water.ts): each leaves the rim at a seeded angle, flies on out
   * along the cone and falls to the floor. A steady stream, a pure function of the time; only a few while carried.
   */
  private fogDrops(prop: Prop, i: number, t: number, open: number): void {
    let fog: Object3D | undefined;
    prop.c.node.traverse((o) => { if (o.name === 'tide_fog') fog = o; });
    if (!fog) return;
    const { half, len } = fogShape(open),
      rate = 10 + 60 * open,
      life = 0.7;
    const toWorld = (v: Vector3) => {
      fog!.localToWorld(v);
      v.x -= sceneX(0);
      v.z -= sceneZ(0);
      return v;
    };
    const origin = toWorld(new Vector3());
    for (let j = 0; j < Math.ceil(rate * life); j++) {
      const kk = Math.floor(t * rate) - j,
        a = t - kk / rate,
        sd = kk * 1.618 + i * 31;
      if (a < 0 || a > life) continue;
      const th = hash(sd) * tau,
        r = 0.035 + 0.9 * len * Math.tan(half),
        z = 0.02 + 0.9 * len * (1 - 0.135 * open);
      const from = toWorld(new Vector3(Math.cos(th) * r, Math.sin(th) * r - 0.08 * open, z));
      const dir = from.clone().sub(origin).normalize(),
        sp = 1.2 + 1.6 * hash(sd + 1);
      const v: V3 = [dir.x * sp, dir.y * sp, dir.z * sp];
      const P = xyz(from),
        fy = this.batch.gy(from.x, from.z) + 0.02;
      const p1 = sparkFlight(P, v, a, fy, false);
      if (!p1) continue;
      const p0 = sparkFlight(P, v, Math.max(0, a - 0.03), fy, false) ?? p1;
      this.sparks.seg(L_SPARK, p0, p1, 0.008 + 0.008 * hash(sd + 2), 0.7 * Math.min(1, a / 0.05), 0, sd, MOLTEN.spark, a, 0.3 + 0.7 * a / life, 2);
    }
  }

  /** Lightning's ionised air along a bolt's path (lightning.ts air): a soft violet band, `w` wide. */
  private air(a: Vector3, b: Vector3, seed: number, k: number, w: number): void {
    const pts = channel(xyz(a), xyz(b), seed, 5, 0.08 * BOLT_K.k.uKJag.v);
    this.bolts.line(pts, -w * BOLT_K.k.uKHazeWidth.v, 0.6 * BOLT_K.k.uKHaze.v * k);
  }

  /**
   * The Spark's Retreat in Lightning's own bolts: the blink is a bolt struck from where the wizard stood to where they
   * land, leaving ionised air on its path, and the charged ground left behind (ZONE.spark) crackles with short arcs
   * hugging the paving under a pocket of charged air, as a Stunned body does (lightning.ts), until it runs out.
   */
  private sparkGround(w: World, t: number): void {
    const up = new Vector3(0, 1, 0),
      gy = (x: number, z: number) => this.batch.gy(x, z);
    for (const r of this.beats.items) {
      if (r.text !== 'spark') continue;
      const age = t - r.tick / 60,
        life = BOLT_K.k.uKHazeLife.v;
      if (age < 0 || age >= life) continue;
      const a = new Vector3(r.x, gy(r.x, r.z) + 0.9, r.z),
        b = new Vector3(r.endX, gy(r.endX, r.endZ) + 0.9, r.endZ);
      const k = fadeOf(age, BOLT_K.k.uKSnapFade.v * 1.4) * 1.5;
      if (k > 0) {
        this.bolt(a, b, up, r.tick * 1.7 + 3, k, 2.2);
        if (k >= 1) {
          this.bolts.dot(xyz(a), 0.06, 1.6);
          this.bolts.dot(xyz(b), 0.06, 1.6);
        }
      }
      this.air(a, b, r.tick, (1 - age / life) * Math.min(1, age / 0.08 + 0.3), 0.4);
    }
    const z = w.zones;
    for (let k = 0; k < MAX_ZONES; k++) {
      if (z.type[k] !== ZONE.spark) continue;
      const x = z.x[k], y = z.y[k], R = z.r[k], g = gy(x, y), left = Math.min(1, z.life[k] / 30);
      this.bolts.dot([x, g + 0.2, y], -1.1 * R * BOLT_K.k.uKHazeWidth.v, 0.45 * BOLT_K.k.uKHaze.v * left);
      for (let lane = 0; lane < 3; lane++) {
        volley(t + lane * 0.29 + k, -1e9, 1e9, BOLT_K.k.uKStun.v, BOLT_K.k.uKStunFade.v, (_born, n, kk) => {
          const s = n * 5.1 + lane * 37 + k * 11,
            a0 = hash(s) * Math.PI * 2,
            a1 = a0 + 1.2 + 2 * hash(s + 1),
            r0 = 0.25 * R * hash(s + 2);
          const p = new Vector3(x + Math.cos(a0) * r0, g + 0.06, y + Math.sin(a0) * r0),
            q = new Vector3(x + Math.cos(a1) * R, g + 0.04, y + Math.sin(a1) * R);
          this.bolt(p, q, up, s, kk * left, 1.2);
        }, true);
      }
    }
  }

  /**
   * One of Lightning's bolts from a to b, drawn at a full arc's length and shrunk onto the gap (stream-lightning.ts hop),
   * pressed nearly flat against the guard's plane (`flat` its normal) so it stays between the prongs.
   */
  private bolt(a: Vector3, b: Vector3, flat: Vector3, seed: number, k: number, wide = 1): void {
    const A = xyz(a),
      len = a.distanceTo(b) || 0.1,
      S = Math.max(1, SHAPES.arcJump / len);
    const d = b.clone().sub(a).divideScalar(len),
      big: V3 = [A[0] + d.x * len * S, A[1] + d.y * len * S, A[2] + d.z * len * S],
      q = S ** -0.25;   // across by less than the hop's √S: on a hand-sized gap the kinks still read
    const shrink = ([x, y, z]: V3): V3 => {
      const v0 = x - A[0], v1 = y - A[1], v2 = z - A[2], al = v0 * d.x + v1 * d.y + v2 * d.z;
      const p: V3 = [(d.x * al) / S + (v0 - d.x * al) * q, (d.y * al) / S + (v1 - d.y * al) * q, (d.z * al) / S + (v2 - d.z * al) * q];
      const out = 0.85 * (p[0] * flat.x + p[1] * flat.y + p[2] * flat.z);
      return [A[0] + p[0] - flat.x * out, A[1] + p[1] - flat.y * out, A[2] + p[2] - flat.z * out];
    };
    const W = BOLT_K.k.uKWidth.v * 0.35 * wide;
    for (const s of boltStrands(A, big, 1, seed, true, (x, z) => this.batch.gy(x, z))) {
      if (s.kind === 'tendril') continue;
      const pts = s.pts.map(shrink);
      if (s.taper) for (let m = 0; m < pts.length - 1; m++) this.bolts.seg(pts[m], pts[m + 1], s.half * W * (1 - m / (pts.length - 1)) + 0.003, s.i * k);
      else this.bolts.line(pts, s.half * W, s.i * (s.squared ? k * k : k));
    }
  }

  /** World-space marks. The sim also emits the actual reflected shot, zap targets, freezes, heals and zones. */
  private mark(r: Beat, u: number): void {
    const B = this.batch,
      buf = B.glowBuf,
      g = r.g,
      col = colours[g],
      parry = r.text === 'parry';
    const spread = 1 - (1 - u) ** 3,
      fade = 1 - u;
    // A discharge already has one zap per target. Rime only freezes a melee attacker. The glass guards draw no kit marks
    // (the sim's reflected shots, zaps and pushes show their parries; why: design/2026-12-15-guards-redo).
    if ((parry && g === G.rime) || glassGuards.has(g)) return;
    const forward = parry || g === G.bulwark || g === G.tide;
    const bloom = g === G.leaf,
      patch = !parry && (g === G.spike || g === G.spark);
    const x = bloom ? r.endX : r.x,
      z = bloom ? r.endZ : r.z;
    const [reach, halfTurns] = markSize(g, parry);
    const arc = tau * halfTurns;
    if (patch || bloom) B.ring(buf, x, z, reach * spread * 0.72, reach * spread, col, fade, col, 0);
    if (g === G.tide || g === G.bulwark) {
      B.ring(buf, x, z, reach * spread * 0.65, reach * spread, col, 0, col, fade, r.face - arc, r.face + arc);
    }
    if (r.text === 'iceslide' || r.text === 'phase' || r.text === 'backstep') {
      const ex = x + spread * (r.endX - x),
        ez = z + spread * (r.endZ - z);
      const width = g === G.rime ? 0.74 : 0.25;
      B.strip(buf, x, z, ex, ez, width, col, 0, col, fade);
    }
    for (let j = 0; j < 32; j++) {
      const h = hash(j),
        a = r.face + (bloom || patch ? j * 2.4 : (2 * h - 1) * arc);
      const d = spread * reach * (0.62 + 0.38 * hash(j + 30));
      const k = Math.min(spread, h);
      const px = forward || patch || bloom ? x + d * Math.cos(a) : x + k * (r.endX - x) + 0.15 * Math.sin(j);
      const pz = forward || patch || bloom ? z + d * Math.sin(a) : z + k * (r.endZ - z) + 0.15 * Math.cos(j);
      const y = B.gy(px, pz),
        c = g === G.prism ? spectrum[j % 5] : col;
      if (g === G.tide) {
        const crest = 0.92 * Math.sin(Math.PI * u) * (0.7 + 0.4 * h);
        const foot: V3 = [px, y, pz],
          lip: V3 = [px + 0.29 * Math.cos(a), y + crest, pz + 0.29 * Math.sin(a)];
        B.ribbon(buf, [foot, lip], 0.29, col, fade, white, 0.65 * fade, 0.07);
        B.blob(buf, ...lip, 0.22, white, fade);
      } else if (bloom) {
        const petal: V3 = [px, y + u * (1 + h), pz];
        B.ball(...petal, 0.09 * fade, j % 2 ? [2, 0.3, 0.54] : col, false, [Math.cos(a), Math.sin(a)], 1.8, u * 7);
        if (j % 4 === 0) this.star(new Vector3(...petal), 0.18 * fade, col);
      } else if (g === G.ember || g === G.spike) {
        const rise = (g === G.spike ? 0.7 : 1.35) * fade * (0.45 + h);
        B.ribbon(
          buf,
          [
            [px, y, pz],
            [px + 0.13 * Math.sin(j), y + rise, pz],
          ],
          0.18 * fade,
          c,
          1,
          g === G.ember ? [4, 1.65, 0.04] : white,
          0.57,
          0.01,
        );
      } else if (g === G.bulwark || g === G.rime) {
        B.blob(buf, px, y + 0.38 * h * fade, pz, 0.48 * fade, c, 0.8);
      } else {
        const height = y + (forward ? 1.05 + h * 0.55 : 0.18 + h * 0.66);
        B.ribbon(
          buf,
          [
            [px, height, pz],
            [px - 0.45 * Math.cos(a), height + 0.14 * Math.sin(j), pz - 0.45 * Math.sin(a)],
          ],
          0.065 * fade,
          c,
          0.9,
          white,
          0.2,
          0.01,
        );
      }
    }
  }
}
