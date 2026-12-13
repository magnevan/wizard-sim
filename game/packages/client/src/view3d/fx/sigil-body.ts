import { CAST_ID, EL, KIND, MAX_SEATS, N_EL, PHASE, QUEUE_MAX, compile, elementName, type SpellSpec, type World } from '@wizard-sim/sim';
import { sceneX, sceneZ } from '../scene-map';
import { bodySigilKnobs as K } from './knobs3d';
import { hash, type V3 } from './math';
import { DoubleLines } from './sigil-double';
import type { Family } from './standins-notes';
import type { Pal, StandinFrame } from './standins';
import type { Batch, RGB } from './standins-batch';
import { TickList } from './tick-list';

const tau = Math.PI * 2, violet: RGB = [.66, 0, 1], lilac: RGB = [2.1, 1.05, 3];
const polar = (x: number, h: number, z: number, r: number, a: number): V3 => [x + r * Math.cos(a), h, z + r * Math.sin(a)];
type End = { tick: number; seat: number; x: number; z: number; release?: Pal };
type Sample = { tick: number; seat: number; x: number; z: number; born: number; held?: Pal; cast: number; length: number };

export function heldSpell(w: World, i: number): SpellSpec | undefined {
  const s = w.seats, start = i * QUEUE_MAX;
  if (!s.storeLen[i]) return;
  const q = Array.from(s.storeQ.subarray(start, start + s.storeLen[i]), id => elementName(id));
  const cast = s.storeCast[i];
  return compile(q, cast === CAST_ID.area ? 'area' : cast === CAST_ID.place ? 'place' :
    cast === CAST_ID.self ? 'self' : cast === CAST_ID.conjure ? 'conjure' : 'force');
}

export class BodySigils {
  readonly lines = new DoubleLines();
  // Compare adjacent sim ticks, including the tick before a replay starts.
  private samples = new TickList<Sample>(r => r, () => 2);
  private ends = new TickList<End>(r => r, () => 2);

  get endings(): readonly End[] { return this.ends.items; }

  rewind(tick: number): void { this.samples.rewind(tick); this.ends.rewind(tick); }

  afterStep(w: World, palette: (s: SpellSpec) => Pal): void {
    const tick = w.clock[0], s = w.seats, b = w.bodies;
    if ((this.samples.items.at(-1)?.tick ?? -1) >= tick || (this.ends.items.at(-1)?.tick ?? -1) >= tick) this.rewind(tick - 1);
    for (let i = 0; i < MAX_SEATS; i++) {
      const d = s.double[i], born = d >= 0 && b.kind[d] === KIND.double ? s.dblBorn[i] : -1;
      let prev: Sample | undefined;
      for (let j = this.samples.length - 1; j >= 0; j--) {
        const r = this.samples.items[j];
        if (r.tick < tick - 1) break;
        if (r.seat === i && r.tick === tick - 1) { prev = r; break; }
      }
      if (prev && prev.born >= 0 && prev.born !== born)
        this.ends.push({ tick, seat: i, x: prev.x, z: prev.z });
      // A dismissal also empties the staff. A release transfers the held
      // queue into the cast, including when a rock starts charging.
      if (prev?.held && !s.storeLen[i] && s.castId[i] === prev.cast && s.castLen[i] === prev.length &&
          (s.phase[i] === PHASE.charge || s.phase[i] === PHASE.windup || w.events.some(e => e.kind === 'cast' && e.who === i)))
        this.ends.push({ tick, seat: i, x: b.x[i], z: b.y[i], release: prev.held });
      if (born < 0 && !s.storeLen[i]) continue;
      const spec = s.storeLen[i] && !prev?.held ? heldSpell(w, i) : undefined;
      this.samples.push({ tick, seat: i, born, cast: s.storeCast[i], length: s.storeLen[i], x: b.x[d] ?? 0, z: b.y[d] ?? 0,
        held: s.storeLen[i] ? spec ? palette(spec) : prev?.held : undefined });
    }
    if (!(tick % 30)) { this.samples.prune(tick); this.ends.prune(tick); }
  }

  draw(w: World, B: Batch, f: StandinFrame, at: (i: number) => [number, number], flags: Record<Family, boolean>,
    pal: (id: number) => Pal, specPal: (s: SpellSpec) => Pal, lead: (a: Uint8Array, i: number) => number): void {
    const s = w.seats, b = w.bodies, t = f.t;
    this.lines.begin();
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!s.active[i] || !b.kind[i]) continue;
      const [x, z] = at(i);
      if (!flags.aura && s.aura[i]) {
        const id = lead(s.auraEls, i);
        const flicker = id === EL.arcane ? .68 + .32 * Math.sin(16 * t + 2 * Math.sin(29 * t)) : 1;
        const power = K.uKAura.v * flicker;
        ring(B, x, z, 1.14, t * .23, power, pal(id));
        rise(B, x, z, t, power, pal(id));
        if (s.auraEls[i * N_EL + EL.lightning - 1]) haste(B, x, z, b.vx[i], b.vy[i], t, power);
      }
      const d = s.double[i];
      if (!flags.double && d >= 0 && b.kind[d] === KIND.double) {
        const [dx, dz] = at(d), age = t - s.dblBorn[i] / 60;
        ring(B, dx, dz, .78, -t * .38, K.uKDouble.v);
        this.lines.draw(f, i, d, B.ground(dx, dz), age, K.uKDouble.v);
      }
      if (!flags.store && (s.storeArm[i] || s.storeLen[i])) {
        const spec = heldSpell(w, i);
        staff(B, f, i, x, z, spec && specPal(spec), 0);
      }
    }
    for (const e of this.endings) {
      const age = t - e.tick / 60;
      if (age < 0 || age > .78) continue;
      if (e.release) {
        if (!flags.store && age < .28) staff(B, f, e.seat, e.x, e.z, e.release, age / .28);
      } else if (!flags.double) {
        for (let i = 0; i < 64; i++) {
          const a = i * 2.4, h = hash(i) * 2.55, k = Math.max(0, (age - h * .055) / .64);
          if (k >= 1) continue;
          const p = polar(e.x + .4 * k, B.gy(e.x, e.z) + h * (1 - k) + .42 * k, e.z, .4 + k * hash(i + 5), a);
          B.blob(B.glowBuf, ...p, .065 * (1 - k), i % 2 ? lilac : violet, K.uKDouble.v * (1 - k), .6);
        }
      }
    }
  }
}

function line(B: Batch, path: V3[], width: number, power: number, tint: RGB = lilac) {
  B.ribbon(B.glowBuf, path, width * 3, violet, power * .26);
  B.ribbon(B.glowBuf, path, width * 1.7, violet, power);
  B.ribbon(B.glowBuf, path, width * .78, tint, power);
}

function ring(B: Batch, x: number, z: number, r: number, turn: number, power: number, pal?: Pal) {
  const at = (a: number, radius = 1): V3 => {
    const px = x + r * radius * Math.cos(a), pz = z + r * radius * Math.sin(a);
    return [px, B.gy(px, pz), pz];
  };
  line(B, Array.from({ length: 57 }, (_, i) => at(turn + i * tau / 56)), .039, power);
  for (let i = 0; i < 7; i++) {
    const a = turn + i * tau / 7, p = at(a, .82), b = a + tau / 14;
    line(B, [p, at(a + 2 * tau / 7, .82)], .031, power * .76);
    line(B, [at(b - .09, .84), at(b, .93), at(b + .09, .84), at(b, .76), at(b - .09, .84)], .025, power);
    if (pal) {
      B.ribbon(B.glowBuf, [at(a - .25), at(a), at(a + .25)], .097, pal.mid, power);
      B.ring(B.glowBuf, p[0], p[2], 0, .27, pal.mid, power, pal.mid, 0);
      B.ring(B.glowBuf, p[0], p[2], 0, .133, pal.light, power, pal.deep, power);
    }
    B.blob(B.glowBuf, ...p, .076, pal?.light ?? lilac, power, .72);
  }
}

function rise(B: Batch, x: number, z: number, t: number, k: number, pal: Pal) {
  const g = B.ground(x, z);
  for (let i = 0; i < 3; i++) {
    const path = Array.from({ length: 12 }, (_, j) => polar(x, g + .07 + j * .17, z, .94 - j * .017, t * .74 + i * tau / 3 + j * .09));
    B.ribbon(B.glowBuf, path, .042, pal.mid, k, lilac, 0, .012);
  }
  for (let i = 0; i < 13; i++) {
    const f = (t * .61 + hash(i)) % 1, a = t * .74 + i * 2.4 + f, p = polar(x, g + .08 + f * 2.2, z, .96 - f * .15, a);
    const alpha = Math.sin(f * Math.PI) * k;
    B.blob(B.glowBuf, ...p, .122, pal.mid, alpha, .05);
    B.blob(B.glowBuf, ...p, .044, pal.light, alpha, .8);
  }
}

function haste(B: Batch, x: number, z: number, vx: number, vz: number, t: number, k: number) {
  const speed = Math.hypot(vx, vz);
  if (speed < .4) return;
  for (let i = 0; i < 6; i++) {
    const f = (t * 3.5 + i * .37) % 1, side = (i % 2 ? 1 : -1) * (.47 + hash(i) * .28);
    const h = B.ground(x, z) + .22 + hash(i + 33) * 1.25;
    const at = (r: number): V3 => [x - (vx * r + vz * side) / speed, h, z - (vz * r - vx * side) / speed];
    const a = Math.min(speed / 4, 1) * k * Math.sin(f * Math.PI);
    const path = [at(.16 + f), at(.75 + f), at(1.8 + f)];
    B.ribbon(B.glowBuf, path, .102, violet, a, violet, 0, .006);
    B.ribbon(B.glowBuf, path, .05, lilac, a, lilac, 0, .004);
  }
}

function staff(B: Batch, f: StandinFrame, i: number, x: number, z: number, pal: Pal | undefined, open: number) {
  const tip = f.staffTip?.(i);
  const p: V3 = tip ? [tip.x - sceneX(0), tip.y, tip.z - sceneZ(0)] : [x, B.ground(x, z) + 2.7, z];
  // Lift just clear of the gem in camera depth. The diagram stays centred
  // on the staff in projection while its payload travels to the casting hand.
  const toward = f.cam.matrixWorld.elements;
  for (let j = 0; j < 3; j++) p[j] += toward[j + 8] * .17;
  const r = (pal ? .37 : .25) + open * .64, k = K.uKStore.v * (1 - open), phase = f.t * 1.8 + open * 1.5;
  const at = (a: number, scale = 1): V3 => {
    const u = Math.cos(a) * r * scale, v = Math.sin(a) * r * scale;
    return [p[0] + B.right.x * u + B.up.x * v, p[1] + B.right.y * u + B.up.y * v, p[2] + B.right.z * u + B.up.z * v];
  };
  for (let j = 0; j < 4; j++) {
    const a = phase + j * tau / 4;
    line(B, Array.from({ length: 11 }, (_, n) => at(a + n * tau / 40 * (1 - open * .6))), .034, k);
    line(B, [at(a), at(a + tau / 4)], .024, k);
    B.blob(B.glowBuf, ...at(a), .064, lilac, k, .8);
  }
  if (pal) {
    const hand = open > 0 && f.castAt?.(i);
    const core: V3 = [...p];
    if (hand) {
      const u = Math.min(1, open * 1.55);
      for (let j = 0; j < 3; j++) core[j] += (hand[j] - p[j]) * u;
      const arc: V3 = [(p[0] + core[0]) / 2 + .2 * u, (p[1] + core[1]) / 2, (p[2] + core[2]) / 2];
      line(B, [p, arc, core], .055, k, pal.light);
      B.ribbon(B.glowBuf, [p, arc, core], .09, pal.mid, .22 * k, pal.mid, k, .19);
    }
    B.blob(B.glowBuf, ...core, .46 + open * .45, pal.mid, k);
    B.blob(B.glowBuf, ...core, .196 + open * .22, pal.mid, k, .9);
    B.blob(B.glowBuf, ...core, .14, pal.light, k);
  }
}
