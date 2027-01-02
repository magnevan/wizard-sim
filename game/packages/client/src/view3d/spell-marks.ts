/**
 * What marks the ground (world/spell-marks.ts): every spray, nova, burst, bolt and placed spell, and
 * blows that throw the grass down, whoever cast them. Read from the sim after each step. A mark spreads for a moment after it
 * is made, so it comes out from under its spell and doesn't just appear.
 */
import { burstLineHalf, CELL, challengeNow, EL, EV, isRival, MAX_SEATS, PLACES, SHAPES, specOf, ZONE, type SimEvent, type World, inSeat } from '@wizard-sim/sim';
import { disc, SpellMarks, type Mark, type Shape } from '../world/spell-marks';
import { burstLead, burstSpec, sprays, thinned, type SprayIn } from './fx/from-sim';
import { healingSprays } from './fx/life';
import { sceneX, sceneZ, simX, simY } from './scene-map';

/** What an element leaves on the ground. */
const LEAVES: Partial<Record<number, Mark>> = { [EL.fire]: 'burnt', [EL.cold]: 'frost', [EL.ice]: 'frost', [EL.life]: 'bloom' };
/** How hard its bursts throw the grass down (0 to 1), and how far past their own edge. Life lays nothing down. */
const BLOWS: Partial<Record<number, readonly [number, number]>> = {
  [EL.earth]: [1, 1.6], [EL.arcane]: [0.85, 1.4], [EL.fire]: [0.65, 1.3], [EL.water]: [0.6, 1.25], [EL.lightning]: [0.55, 1.3], [EL.ice]: [0.5, 1.2], [EL.cold]: [0.45, 1.2],
};
/** The share of an Earth burst's radius where the turf is torn open; s a mark takes to spread; how much of it is there at once; ticks between two looks at it, at a spray, and at what a spell left standing. */
const TORN = 0.4, SPREADS = 0.35, AT_ONCE = 0.35, EVERY = 4, SPRAYED = 6, STANDS = 10;
/** Rounds of flattened grass along an Earth burst's line (the ground shows BLOW.max at once, everybody's together). */
const LINE_BLOWS = 2;
/** What stands on the ground a while and marks it all that time. */
const STANDING: Partial<Record<number, Mark>> = { [ZONE.spring]: 'bloom', [ZONE.frost]: 'frost', [ZONE.hail]: 'frost' };
/** u a narrow mark comes to its full strength over (a spray's, a line's), or it would hardly show. */
const NARROW = 0.5;
/** What a spray adds to the mark under it each time it is looked at: a second and a half on one spot is enough to burn it black, which shows a second later (SpellMarks.ease). */
const HELD = 0.06;
/** u past its cells a patch of fire still burns what stands there: its flames lean out. */
const LICKS = 0.5;
/** The share of its reach over which a burst of Fire goes from its full heat to none (a flash singes the grass at its edge, and only what burns on chars it), and how strong it is. */
const FLASH = { soft: 0.6, k: 0.82 };
/** Ticks back on the clock that no netcode rewind reaches (ROLLBACK_FAR in net/netplay.ts), so it is a new start. */
const AGAIN = 400;
/** u past itself that a mark's frayed edge can reach. */
const FRAYS = 1;
/** u round a bolt's foot that is burnt. */
const BOLT = 0.95;

/** A cone from (x, z) along the angle `a` (rad), `half` (rad) to each side and `len` u long. */
export function cone(x: number, z: number, a: number, half: number, len: number): Shape {
  const ux = Math.cos(a), uz = Math.sin(a), s = Math.sin(Math.min(half, 1.55)), c = Math.cos(Math.min(half, 1.55));
  return { ...disc(x, z, len), inside: (px, pz) => { const dx = px - x, dz = pz - z, along = dx * ux + dz * uz, off = Math.abs(dx * uz - dz * ux); return Math.min(along * s - off * c, len - Math.hypot(dx, dz)); } };
}
/** A strip from (x0, z0) to (x1, z1), `half` u to each side. */
export function strip(x0: number, z0: number, x1: number, z1: number, half: number): Shape {
  const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1;
  return { inside: (x, z) => { const k = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)); return half - Math.hypot(x - x0 - dx * k, z - z0 - dz * k); }, x0: Math.min(x0, x1) - half, x1: Math.max(x0, x1) + half, z0: Math.min(z0, z1) - half, z1: Math.max(z0, z1) + half };
}
/** A spray's raindrop (spray-drop.ts), as far as it reaches. */
export function drop(p: SprayIn): Shape {
  const { half, range, rb } = thinned(p), x = sceneX(p.x), z = sceneZ(p.z), ux = Math.cos(p.ang), uz = Math.sin(p.ang), c = range - rb, s = Math.sin(half), co = Math.cos(half), len = Math.min(range, p.reach);
  return { ...disc(x, z, len), inside: (px, pz) => {
    const dx = px - x, dz = pz - z, along = dx * ux + dz * uz, off = Math.abs(dx * uz - dz * ux);
    return Math.min(len - along, along - 0.6, Math.max(rb - Math.hypot(along - c, off), Math.min(along * s - off * co, c - along)));
  } };
}

/** A mark on its way out over the ground: `shape`, how much of it is there when it has `grown` so far (0 to 1). */
interface Spread { key: string; m: Mark; k: number; t: number; soft?: number; shape: (grown: number) => Shape }

export class MarksFromSim {
  private spreading: Spread[] = [];
  private last = 0;
  /** The latest step whose sprays have been laid: one that is replayed adds nothing more. */
  private sprayed = -1;
  /** The floors of a made fight's rooms, as boxes in the scene: they take no mark, for the layer would lie over them as torn land. */
  private floors: [number, number, number, number][] = [];
  constructor(readonly marks: SpellMarks) {}

  clear(): void { this.spreading = []; this.sprayed = -1; this.marks.clear(); }

  private spread(w: World, id: string, m: Mark, k: number, shape: (grown: number) => Shape, soft?: number): void {
    const key = `${w.clock[0]}:${id}:${m}`;
    if (!this.spreading.some((s) => s.key === key)) this.spreading.push({ key, m, k, t: w.clock[0], shape, soft });
  }

  /** Whether a scene point is on a floor, or within `by` u of one. */
  private floored(x: number, z: number, by: number): boolean { return this.floors.some(([x0, z0, x1, z1]) => x > x0 - by && x < x1 + by && z > z0 - by && z < z1 + by); }

  private blow(key: string, x: number, z: number, r: number, k: number, t: number): void { if (!this.floored(x, z, r)) this.marks.blow(key, x, z, r, k, t); }

  /** After each sim step, shown or replayed: a step played again makes the same marks again, on themselves. */
  afterStep(w: World): void {
    const tick = w.clock[0], wet = w.terrain.water, d = w.dims;
    const dry = (x: number, z: number): boolean => !wet[Math.floor((simY(z) + d.h / 2) / CELL) * d.gw + Math.floor((simX(x) + d.w / 2) / CELL)] && !this.floored(x, z, FRAYS);
    if (tick < this.last - AGAIN) this.clear();   // (the same land begun again)
    this.last = tick;
    const f = w.piece ? challengeNow(w)?.fight : null, [px, py] = f ? PLACES[f.place] : [0, 0];
    this.floors = (f?.rooms ?? []).map((r) => [sceneX(px + r.from[0]), sceneZ(py + r.from[1]), sceneX(px + r.to[0]), sceneZ(py + r.to[1])]);
    for (const e of w.events) this.heard(w, e);
    if (this.spreading.length) {
      this.spreading = this.spreading.filter((s) => {
        const age = tick - s.t;
        if (age < 0) return false;   // (from a step that was taken back)
        if (age % EVERY) return true;
        const grown = Math.min(1, AT_ONCE + (1 - AT_ONCE) * (age / 60 / SPREADS));
        this.marks.lay(s.m, s.shape(grown), s.k, s.soft, dry);
        return grown < 1;
      });
    }
    if (tick % SPRAYED === 0 && tick > this.sprayed) for (const p of [...sprays(w), ...healingSprays(w)]) {
      const m = p.kind === 'fire' ? 'burnt' : p.kind === 'cold' ? 'frost' : p.kind === 'life' ? 'bloom' : null;
      if (m && this.marks.near(sceneX(p.x), sceneZ(p.z))) this.marks.lay(m, drop(p), 0.95, NARROW, dry, HELD);
    }
    if (tick % SPRAYED === 0) this.sprayed = Math.max(this.sprayed, tick);
    const q = w.zones;
    for (let k = 0; k < q.type.length; k++) {
      const m = STANDING[q.type[k]];
      if (!m || q.life[k] <= 0 || q.life[k] % STANDS) continue;
      const x = sceneX(q.x[k]), z = sceneZ(q.y[k]), r = q.r[k];
      if (this.marks.near(x, z)) this.spread(w, `z${k}`, m, 0.95, (g) => disc(x, z, r * g));
    }
  }

  private heard(w: World, e: SimEvent): void {
    const t = w.clock[0] / 60, seat = e.who >= 0 && e.who < MAX_SEATS && inSeat(w, e.who), id = `${e.who}:${e.x.toFixed(1)}:${e.y.toFixed(1)}`;
    const x = sceneX(e.x), z = sceneZ(e.y), look = e.look ?? 0;
    if (e.kind === 'zap' && e.x2 === e.x && e.y2 !== undefined && Math.abs(e.y2 - e.y - 6) < 1e-3) {   // (a bolt out of the sky: effects.ts strike)
      const at = sceneZ(e.y2);
      if (look !== EL.life) this.spread(w, id, 'burnt', 0.95, (g) => disc(x, at, BOLT * (seat && !isRival(w, e.who) ? SHAPES.placeWide : 1) * g), NARROW); else this.spread(w, id, 'bloom', 0.95, (g) => disc(x, at, 2 * g));
      return;
    }
    if (e.kind === 'burst' && (!e.ev || e.ev === EV.chargeBurst)) {
      const r = e.amount ?? 1.5, spec = seat ? burstSpec(w, e, specOf(w, e.who)) : null, m = LEAVES[look], quake = spec?.shape === 'quake' || look === EL.earth, patch = m === 'burnt' && spec?.shape === 'patch', flash = m === 'burnt' && !patch;
      if (e.half !== undefined && seat) {   // (a palm: the event marks the middle of its cone)
        const bx = sceneX(w.bodies.x[e.who]), bz = sceneZ(w.bodies.y[e.who]), a = Math.atan2(z - bz, x - bx), half = e.half * Math.PI * 2;
        if (m) this.spread(w, id, m, flash ? FLASH.k : 0.95, (g) => cone(bx, bz, a, half, 2 * r * g), flash ? r * FLASH.soft : undefined);
        return;
      }
      if (m) this.spread(w, id, m, flash ? FLASH.k : 0.95, (g) => disc(x, z, r * g + (patch ? LICKS : 0)), flash ? r * FLASH.soft : patch ? LICKS * 2 : undefined);
      if (quake) this.spread(w, id, 'torn', 1, (g) => disc(x, z, r * TORN * g));
      const b = BLOWS[quake ? EL.earth : look];
      if (b && !(look === EL.water && e.who < 0))   // (not ice that breaks or a body that falls in: ice.ts splashAt)
        this.blow(`${w.clock[0]}:${id}`, x, z, Math.max(2, r * b[1]), b[0] * (spec?.shape === 'patch' ? 0.5 : 1), t);
      return;
    }
    if (e.kind === 'move' && e.text === 'imbue' && e.els && e.x2 !== undefined && e.y2 !== undefined) {   // (a weapon's burst: a cone, or Earth's line)
      const x2 = sceneX(e.x2), z2 = sceneZ(e.y2), len = e.amount ?? Math.hypot(x2 - x, z2 - z), a = Math.atan2(z2 - z, x2 - x), lead = burstLead(e.els), line = lead === EL.earth, m = LEAVES[look] ?? LEAVES[lead], half = (e.half ?? 0.08) * Math.PI * 2;
      const wide = line && seat ? burstLineHalf(w, e.who, specOf(w, e.who)) : 0.9;
      if (m) this.spread(w, id, m, m === 'burnt' ? FLASH.k : 0.9, (g) => (line ? strip(x, z, x + (x2 - x) * g, z + (z2 - z) * g, wide) : cone(x, z, a, half, len * g)), m === 'burnt' ? (line ? wide : len * 0.5) * FLASH.soft : undefined);
      if (line) this.spread(w, id, 'torn', 1, (g) => strip(x, z, x + (x2 - x) * g, z + (z2 - z) * g, wide * 0.6), NARROW);
      const b = BLOWS[lead];
      // (a line throws the grass down in a row of rounds along it, a cone in one)
      const rounds = line ? LINE_BLOWS : 1, r = line ? Math.max(len * 0.27, wide * 1.6) : len * 0.75;
      if (b) for (let k = 0; k < rounds; k++) { const u = (k + 0.5) / rounds; this.blow(`${w.clock[0]}:${id}:${k}`, x + (x2 - x) * u, z + (z2 - z) * u, r, b[0] * 0.8, t); }
    }
  }
}
