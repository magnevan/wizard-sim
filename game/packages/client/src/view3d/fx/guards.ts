import { Vector3, type Camera } from 'three';
import { ARMS, GUARD as G, KIND, MAX_SEATS, type World } from '@wizard-sim/sim';
import type { Bodies3D } from '../bodies';
import { sceneX, sceneZ } from '../scene-map';
import { Batch, type RGB } from './standins-batch';
import { hash, type V3 } from './math';
import { TickList } from './tick-list';
import { optOn } from '../../dev-options';

/** The Tide guard's variant (round shield-12's note): water wheeling round the bar instead of the curtain. */
const tideOrbit = optOn('tideorbit');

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
  private readonly beats = new TickList<Beat>(
    r => r,
    () => 1,
  );
  // Sim samples, independent of render rate. Falling material stays behind when the wizard walks.
  private readonly trail = new TickList<{ tick: number; who: number; x: number; z: number }>(
    r => r,
    () => 1.1,
  );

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
  }

  draw(w: World, t: number, cam: Camera, guardAt?: Bodies3D['guardAt']): void {
    const B = this.batch;
    B.begin(cam);
    for (const r of this.beats.items) {
      const age = t - r.tick / 60;
      if (age >= 0 && age < 0.65 && (retreats.has(r.text) || r.text === 'parry')) this.mark(r, age / 0.65);
    }
    for (let i = 0; i < MAX_SEATS; i++) {
      const g = w.seats.guard[i];
      if (!g || !w.seats.active[i] || w.bodies.downed[i]) continue;
      const prop = guardAt?.(i);
      if (prop) this.emit(w, i, g, t, prop);
    }
    B.end();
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
    // the redone guards (shield-12) show a raise in their own parts: bolts, spectrum, water
    if (flare && g !== G.mirror && g !== G.spark && g !== G.tide && g !== G.prism) {
      for (let j = 0; j < 14; j++) {
        const p = rim((j * tau) / 14, 0.97, 0.12);
        B.blob(buf, ...xyz(p), 0.3, g === G.prism ? spectrum[j % 5] : col, 0.65 * flare);
      }
    }
    const time = t + i * 13;
    if (g === G.spark) {
      // bolts held between the prongs: each a still frame, redrawn on jittered beats (Lightning never wiggles)
      // the prongs' curve (wizard-arms.ts sparkProngs) over the prop's half size, 0.51 with the side shards
      const prong = (y: number) => (0.42 - 0.22 * ((y * 0.51) / 0.42) ** 2) / 0.51;
      const beat = Math.floor(time * 9 + 0.6 * hash(Math.floor(time * 9)));
      const n = held ? 5 : 3;
      for (let j = 0; j < n; j++) {
        const seed = beat * 71 + j * 13,
          y0 = (hash(seed) - 0.5) * 1.1,
          y1 = Math.max(-0.6, Math.min(0.6, y0 + (hash(seed + 1) - 0.5) * 0.4));
        const pts: V3[] = Array.from({ length: 9 }, (_, k) => {
          const u = k / 8,
            x = -prong(y0) + u * (prong(y0) + prong(y1)),
            y = y0 + u * (y1 - y0);
          const jag = k && k < 8 ? (hash(seed + k * 3) - 0.5) * 0.3 : 0;
          return xyz(at(x, y + jag, 0));
        });
        const life = (time * 9 + 0.6 * hash(Math.floor(time * 9))) % 1,
          bright = 1 - life * 0.7;
        B.ribbon(buf, pts, 0.07, col, 0.3 * bright);
        B.ribbon(buf, pts, 0.016 + 0.012 * flare, white, bright);
        // a twin streak now and then, a fork ending in the air on others
        if (hash(seed + 40) < 0.35) B.ribbon(buf, pts.map(([x, y, z]) => [x, y + 0.035, z] as V3), 0.01, white, 0.6 * bright);
        if (hash(seed + 41) < 0.4) {
          const k = 2 + Math.floor(hash(seed + 42) * 5),
            p = new Vector3(...pts[k]);
          const tip = p.clone().addScaledVector(up, (hash(seed + 43) - 0.5) * 0.5 * half).addScaledVector(right, 0.12 * half);
          B.ribbon(buf, [xyz(p), xyz(p.clone().lerp(tip, 0.5).addScaledVector(up, 0.04)), xyz(tip)], 0.01, white, 0.8 * bright);
        }
        B.blob(buf, ...pts[0], 0.09, col, 0.7 * bright);
        B.blob(buf, ...pts[8], 0.09, col, 0.7 * bright);
      }
      return;
    }
    if (g === G.tide) {
      if (tideOrbit) {
        // the variant: two streams of water wheeling round the bar's middle, beading off their tails
        for (let s = 0; s < 2; s++)
          for (let k = 0; k < 3; k++) {
            const a0 = time * 2.6 + s * Math.PI + k * 0.5;
            const pts = Array.from({ length: 10 }, (_, m) => xyz(rim(a0 - m * 0.13, 0.78 + 0.05 * Math.sin(m + k), 0.04 * k)));
            B.ribbon(B.tintBuf, pts, 0.09 - 0.02 * k, [0.1, 0.55, 0.7], 0.85, [0.8, 1, 1], 0.5, 0.02);
            B.ball(...pts[0], 0.045, [0.9, 1, 1]);
          }
      }
      // drops falling off the foot (or flung off the streams) to the paving
      for (let j = 0; j < 14; j++) {
        const h = hash(j + 7),
          u = (time * 1.6 + h) % 1;
        const p = tideOrbit ? rim(j * 2.4 + time * 2.6, 0.82) : at((h - 0.5) * 1.7, -0.95, 0.02);
        p.y -= 2.2 * u * u;
        const y = B.gy(p.x, p.z);
        if (p.y > y) B.ball(p.x, p.y, p.z, 0.03 + 0.02 * h, [0.75, 0.95, 1]);
        else B.ball(p.x + 0.12 * (u - 0.5) * Math.sin(j), y + 0.05 * Math.sin(u * Math.PI), p.z + 0.12 * (u - 0.5) * Math.cos(j), 0.022, [0.9, 1, 1]);
      }
      return;
    }
    if (g === G.prism) {
      // light split off its far edge into a faint spectrum, brighter while raised or struck
      const edge = at(0.9, 0.15, 0.05);
      for (let k = 0; k < 5; k++) {
        const end = edge.clone().addScaledVector(right, 0.9 * half).addScaledVector(up, (0.25 - k * 0.14) * half).addScaledVector(normal, 0.1 * half);
        B.ribbon(buf, [xyz(edge), xyz(end)], 0.03 + 0.03 * k / 4, spectrum[k], 0.22 + 0.4 * flare, spectrum[k], 0, 0.02);
      }
    }
    const count = g === G.ember ? 24 : g === G.tide ? 36 : g === G.rime ? 26 : 12;
    for (let j = 0; j < count; j++) {
      const a = j * 2.4,
        h = hash(j + 7),
        u = (time * (g === G.ember ? 2.8 : g === G.tide ? 2 : 1) + h) % 1;
      const fade = Math.sin(u * Math.PI);
      if (g === G.mirror || g === G.prism) {
        if (u < 0.24)
          this.star(
            rim(a, 0.96, g === G.prism ? 0.23 : 0.1),
            Math.sin((u * Math.PI) / 0.24) * (0.135 + (0.1 * w.seats.guardCharge[i]) / ARMS.chargeMax),
            g === G.prism ? spectrum[j % 5] : col,
          );
      } else if (g === G.ember) {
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
      } else if (g === G.tide) {
        const angle = a - time * 1.25,
          d = (0.22 + 0.44 * h) * (1 + flare + 0.22 * Number(held > 0));
        const p = rim(angle, 0.86),
          q = rim(angle, 1 + d);
        B.ribbon(buf, [xyz(p), xyz(q)], 0.093 * fade, [0.02, 0.46, 1.6], 0.95, [0.08, 1.6, 2.5], 0.62, 0.016);
        const drop = rim(angle, 1 + d + u * 0.48);
        drop.y -= u * u * 0.9;
        B.blob(buf, drop.x, Math.max(ground, drop.y), drop.z, 0.066 * fade, white, 0.91);
        if (drop.y <= ground) B.circle(buf, drop.x, drop.z, 0.19 * u, 0.026, col, fade);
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

  /** World-space marks. The sim also emits the actual reflected shot, zap targets, freezes, heals and zones. */
  private mark(r: Beat, u: number): void {
    const B = this.batch,
      buf = B.glowBuf,
      g = r.g,
      col = colours[g],
      parry = r.text === 'parry';
    const spread = 1 - (1 - u) ** 3,
      fade = 1 - u;
    // A discharge already has one zap per target. Rime only freezes a melee attacker.
    if (parry && (g === G.spark || g === G.rime)) return;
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
