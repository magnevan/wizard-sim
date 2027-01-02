/**
 * Films a fight for the storyboard (board.mjs): who was where ten times a second, every spell, and every loss of health. It only reads the
 * world, so a replayed report and a scripted fight are filmed the same way.
 */
import { firstFoe, isRival, ARCHETYPES, ATTACK, EL, KIND, MAX_SEATS, N_EL, WALL, type World } from '../../packages/sim/src';
import { AI, AURA_SLOTS, PHASE, WARD_SLOTS, concMax } from '../../packages/sim/src/world';
import { auraReach, isHaste } from '../../packages/sim/src/auras';
import { queueOf, specOf } from '../../packages/sim/src/cast';
import { RHYTHM } from '../../packages/sim/src/config';

export interface Unit { id: number; kind: string; max: number; r: number; /** t, x, y, health. */ at: [number, number, number, number][]; /** When and where it died. */ died?: [number, number, number] }
export interface Film {
  secs: number;
  you: { max: number; most: number; /** t, x, y, health, runes, concentration (`most` is all of it). */ at: [number, number, number, number, number, number][] };
  units: Unit[];
  /** t, its name, where the wizard stood and where it aimed, its element, and how much of each rune it took: less than was queued if it was let go early. */
  casts: [number, string, number, number, number, number, string, [string, number][]][];
  /** t, the rune, how much of it a held spell used up past its free time. */
  kept: [number, string, number][];
  /** What the wizard's magic did on the ground. */
  marks: Mark[];
  /** Auras and wards on the wizard: from when to when, how far an aura reaches (0: a ward). */
  on: { a: number; b: number; name: string; el: string; r: number }[];
  /** t, who dealt it (a unit's id, -1 for the ground, burning and its own spells), how much. */
  hurt: [number, number, number][];
  /** What enemies shot, whoever it struck: from t to t, whose, and from where to where. */
  shots: [number, number, number, number, number, number, number][];
  /** t, whose blow, charge or grab it was, and 1 if it struck. */
  blows: [number, number, 0 | 1][];
  /** From when to when a grabber held the wizard, and whose arms they were. */
  held?: [number, number, number][];
  /** t, who lost it, how much. */
  dealt: [number, number, number][];
  /** t, how much. */
  healed: [number, number][];
  /** Rock near where the wizard went: x1, y1, x2, y2. */
  rock: [number, number, number, number][];
  /** When the wizard fell, or would have. */
  falls: number[];
}
/**
 * From t `a` to `b`. A `ring` is a burst at a spot (x, y, r), a `zone` one that stays; a `cone` goes from x, y to x2, y2, half as wide as
 * `half` turns; a `bolt` jumps between two spots; a `way` is what flew (x, y each) and a `beam` what was held on (where it ended, at each look).
 */
export type Mark = { a: number; b: number; el: string } & (
  | { kind: 'ring' | 'zone'; x: number; y: number; r: number }
  | { kind: 'cone'; x: number; y: number; x2: number; y2: number; half: number }
  | { kind: 'bolt' | 'blink'; x: number; y: number; x2: number; y2: number }
  | { kind: 'way'; at: [number, number][] }
  | { kind: 'beam'; at: [t: number, x: number, y: number, x2: number, y2: number][] });
const NAMES = Object.fromEntries(Object.entries(EL).map(([name, id]) => [id, name])), named = (look: number | undefined): string => NAMES[look ?? 0] ?? 'none';
/** What the two mixed runes are paid from. */
const PARTS: Record<string, string[]> = { ice: ['water', 'cold'], steam: ['fire', 'water'] };
const counted = (all: string[]): [string, number][] => [...new Set(all)].map((q) => [q, all.filter((o) => o === q).length]);
const EVERY = 6, r1 = (n: number): number => Math.round(n * 10) / 10, r2 = (n: number): number => Math.round(n * 100) / 100;

/** What strikes by hand (shots are filmed as they fly, and a call hurts nobody), and how long after its start or its dash it still may, s: a slam rolls out. */
const BLOWS = new Set<number>([ATTACK.melee, ATTACK.slam, ATTACK.grab]), LANDS = 0.6;

export class Camera {
  readonly film: Film;
  private t = 0;
  private last = new Map<number, { unit: Unit; hp: number }>();
  /** Who last stood in each slot, alive or dead: an arrow can land after its archer fell. */
  private who = new Map<number, number>();
  private hp: number;
  /** What is still going on, by its slot. */
  private live = new Map<string, { b: number }>();
  /** Enemies' missiles in the air, and what each enemy was doing. */
  private air = new Map<number, Film['shots'][number]>();
  private doing = new Map<number, number>();
  /** Blows that may still strike: until when, by enemy. */
  private swings = new Map<number, { blow: Film['blows'][number]; until: number }>();
  private pools: number[] = [];
  private held = false;
  /** `only`: the units of this fight, if the world has others. `whole`: the wizard's health is put back by whoever drives the fight, so count it here. */
  constructor(w: World, private only?: (w: World, i: number) => boolean, private whole = false) {
    this.hp = w.bodies.hp[0];
    this.film = { secs: 0, you: { max: w.bodies.maxHp[0], most: concMax(w, 0), at: [] }, units: [], casts: [], kept: [], marks: [], on: [], hurt: [], shots: [], blows: [], held: [], dealt: [], healed: [], rock: [], falls: [] };
    this.look(w);
  }
  /** After every step. `lost`: what the wizard lost in it, if `whole`. */
  tick(w: World, aim: readonly [number, number], lost = 0): void {
    const b = w.bodies, f = this.film, t = r2(++this.t / 60);
    for (const [i, u] of this.last) {
      const gone = b.kind[i] !== KIND.enemy || b.hp[i] <= 0, now = gone ? 0 : b.hp[i];
      if (now < u.hp - 0.05) f.dealt.push([t, u.unit.id, r1(u.hp - now)]);
      u.hp = now;
      if (gone) { u.unit.died = [t, r1(b.x[i]), r1(b.y[i])]; this.last.delete(i); }
    }
    for (const e of w.events) if (e.kind === 'hit' && e.who === 0 && e.amount) { const by = e.by ?? e.src ?? -1; f.hurt.push([t, this.who.get(by) ?? -1, r1(e.amount)]); }
    // a spell counts from the tick it goes off
    for (const e of w.events) if (e.kind === 'cast' && e.who === 0) f.casts.push([t, e.text ?? 'Spell', r1(b.x[0]), r1(b.y[0]), r1(b.x[0] + aim[0] / 32), r1(b.y[0] + aim[1] / 32), named(e.look), counted(queueOf(w, 0, true).flatMap((q) => PARTS[q] ?? [q]))]);
    this.magic(w, t);
    this.attacks(w, t);
    const arms = this.who.get(b.heldBy[0]) ?? -1, was = this.film.held!.at(-1);
    if (b.heldBy[0] >= 0 && was && was[2] === arms && t - was[1] < 0.1) was[1] = t; else if (b.heldBy[0] >= 0) this.film.held!.push([t, t, arms]);
    if (this.whole) { this.hp -= lost; if (this.hp <= 0) { f.falls.push(t); this.hp = b.maxHp[0]; } } else {
      if (b.hp[0] > this.hp + 0.05) f.healed.push([t, r1(b.hp[0] - this.hp)]);
      if (b.hp[0] <= 0 && this.hp > 0) f.falls.push(t);
      this.hp = b.hp[0];
    }
    if (this.t % EVERY === 0) this.look(w);
    f.secs = t;
  }
  /** Every shot and blow, so one that misses is seen too. */
  private attacks(w: World, t: number): void {
    const b = w.bodies, m = w.missiles;
    for (let i = 0; i < m.alive.length; i++) {
      const id = m.alive[i] && (m.owner[i] >= MAX_SEATS || isRival(w, m.owner[i])) ? this.who.get(m.owner[i]) : undefined, q = this.air.get(i);
      if (id === undefined) { this.air.delete(i); continue; }
      if (q && q[2] === id && Math.hypot(m.x[i] - q[5], m.y[i] - q[6]) < 2) { q[1] = t; q[5] = r1(m.x[i]); q[6] = r1(m.y[i]); } else { const shot: Film['shots'][number] = [t, t, id, r1(m.x[i]), r1(m.y[i]), r1(m.x[i]), r1(m.y[i])]; this.air.set(i, shot); this.film.shots.push(shot); }
    }
    for (const [i, u] of this.last) {
      const a = ARCHETYPES[b.arch[i]];
      if (this.doing.get(i) === AI.windup && (b.ai[i] === AI.cooldown || b.ai[i] === AI.dash) && (BLOWS.has(a.attack) || b.ai[i] === AI.dash)) { const blow: Film['blows'][number] = [t, u.unit.id, 0]; this.film.blows.push(blow); this.swings.set(i, { blow, until: t }); }
      const q = this.swings.get(i);
      if (!q) { this.doing.set(i, b.ai[i]); continue; }
      if (b.ai[i] === AI.dash || t === q.blow[0]) q.until = t + LANDS;
      if (b.heldBy[0] === i || this.film.hurt.some((h) => h[0] === t && h[1] === u.unit.id)) q.blow[2] = 1;
      if (q.blow[2] || t > q.until) this.swings.delete(i);
      this.doing.set(i, b.ai[i]);
    }
  }
  private magic(w: World, t: number): void {
    const b = w.bodies, s = w.seats, m = w.missiles, z = w.zones, f = this.film, now = new Set<string>();
    const last = f.casts.at(-1), fresh = last && last[0] === t ? last[1] : undefined;
    const keep = <T extends { b: number }>(key: string, make: () => T, list: T[]): T => { now.add(key); let q = this.live.get(key) as T | undefined; if (!q) { q = make(); list.push(q); this.live.set(key, q); } q.b = t; return q; };
    // what a spell didn't use of its runes comes back as it goes off, or as it is let go: far more at once than regen gives
    const channel = s.phase[0] === PHASE.channel, was = this.pools; this.pools = Array.from(s.runes.slice(0, N_EL));
    if (last && (fresh || this.held && !channel)) for (const q of last[7]) { const e = EL[q[0] as keyof typeof EL] - 1, back = this.pools[e] - (was[e] ?? 99); if (back > 0.05) q[1] = Math.max(0, r2(q[1] - back)); }
    this.held = channel;
    const bolts: Mark[] = [];
    for (const e of w.events) {
      if (e.who !== 0 && e.kind !== 'zap') continue;
      const at = { a: t, b: t, el: named(e.look), x: r1(e.x), y: r1(e.y) }, to = { x2: r1(e.x2 ?? e.x), y2: r1(e.y2 ?? e.y) };
      if (e.kind === 'burst' && e.ev === undefined) f.marks.push({ ...at, kind: 'ring', r: r1(e.amount ?? 1) });
      // (a chain's later jumps start from whoever it struck)
      else if (e.kind === 'zap') { if (e.who === 0 || bolts.some((q) => q.kind === 'bolt' && Math.hypot(q.x2 - at.x, q.y2 - at.y) < 1)) { const bolt: Mark = { ...at, ...to, kind: 'bolt' }; bolts.push(bolt); f.marks.push(bolt); } }
      else if (e.kind === 'blink') f.marks.push({ ...at, ...to, kind: 'blink' });
      else if (e.kind === 'move' && e.text === 'imbue') f.marks.push({ ...at, ...to, kind: 'cone', half: r2(e.half ?? 0.1) });
    }
    for (let i = 0; i < z.type.length; i++) if (z.type[i] && z.owner[i] === 0) keep(`z${i} ${z.type[i]} ${z.x[i]} ${z.y[i]}`, () => ({ kind: 'zone' as const, a: t, b: t, el: named(z.look[i]), x: r1(z.x[i]), y: r1(z.y[i]), r: r1(z.r[i]) }), f.marks as (Mark & { kind: 'ring' | 'zone' })[]);
    for (let i = 0; i < m.alive.length; i++) if (m.alive[i] && m.owner[i] === 0 && !m.wait[i]) {
      const q = keep(`m${i}`, () => ({ kind: 'way' as const, a: t, b: t, el: named(m.look[i]), at: [] as [number, number][] }), f.marks as (Mark & { kind: 'way' })[]);
      if (this.t % 3 === 0 || q.at.length < 1) q.at.push([r1(m.x[i]), r1(m.y[i])]);
    }
    if (channel && last) {
      if (s.chanTicks[0] > RHYTHM.naturalChannel * 60) for (const [q] of last[7]) if (q !== 'shield' && q !== 'sigil') { const o = f.kept.find((k) => k[1] === q && t - k[0] < 0.5); if (o) o[2] += RHYTHM.upkeep / 60; else f.kept.push([t, q, RHYTHM.upkeep / 60]); }
      // (an arc strikes in bolts, and those say where)
      if (specOf(w, 0).shape !== 'arc') { const q = keep('beam', () => ({ kind: 'beam' as const, a: t, b: t, el: last[6], at: [] as [number, number, number, number, number][] }), f.marks as (Mark & { kind: 'beam' })[]);
      if (this.t % 12 === 0 || !q.at.length) q.at.push([t, r1(b.x[0]), r1(b.y[0]), r1(s.chanEndX[0]), r1(s.chanEndY[0])]); }
    }
    const most = (els: Uint8Array, k: number): string => { let best = 0; for (let e = 1; e < N_EL; e++) if (els[k * N_EL + e] > els[k * N_EL + best]) best = e; return els[k * N_EL + best] ? named(best + 1) : 'shield'; };
    for (let p = 0, k = 0; p < AURA_SLOTS; p++, k += MAX_SEATS) if (s.aura[k] > 0) { const els = s.auraEls.slice(k * N_EL, (k + 1) * N_EL), show = els.slice(); show[EL.sigil - 1] = 0; keep(`a ${els}`, () => ({ a: t, b: t, name: fresh ?? 'Aura', el: isHaste(w, k) ? 'sigil' : most(show, 0), r: isHaste(w, k) ? 0 : r1(auraReach(w, k)) }), f.on); }
    for (let p = 0, k = 0; p < WARD_SLOTS; p++, k += MAX_SEATS) if (s.ward[k]) keep(`w ${s.ward[k]} ${s.wardEls.slice(k * N_EL, (k + 1) * N_EL)}`, () => ({ a: t, b: t, name: fresh ?? 'Ward', el: most(s.wardEls, k), r: 0 }), f.on);
    for (const key of this.live.keys()) if (!now.has(key)) this.live.delete(key);
  }
  /** Keeps the rock the wizard came near: the room's own, and any that stands in the world. */
  ground(w: World, rock: readonly (readonly number[])[] = []): Film {
    for (const q of this.film.kept) q[2] = r2(q[2]);
    const wl = w.walls, own = Array.from(wl.type, (q, k) => (q === WALL.rock ? [wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]] : [])).filter((q) => q.length), way = this.film.you.at.filter((_, k) => k % 10 === 0);
    this.film.rock = [...rock, ...own].filter((q) => way.some((p) => Math.hypot((q[0] + q[2]) / 2 - p[1], (q[1] + q[3]) / 2 - p[2]) < 24)).map((q) => q.map(r1) as [number, number, number, number]);
    return this.film;
  }
  private look(w: World): void {
    const b = w.bodies, t = r2(this.t / 60), s = w.seats;
    let runes = 0; for (let e = 0; e < N_EL; e++) runes += s.runes[e];
    this.film.you.at.push([t, r2(b.x[0]), r2(b.y[0]), r1(this.hp), r1(runes), r1(s.conc[0])]);
    for (let i = firstFoe(w); i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0 || (this.only && !this.only(w, i) && !this.last.has(i))) continue;
      let u = this.last.get(i);
      if (!u) { const a = ARCHETYPES[b.arch[i]]; u = { unit: { id: this.film.units.length, kind: a.id, max: r1(b.maxHp[i]), r: r2(b.r[i]), at: [] }, hp: b.hp[i] }; this.film.units.push(u.unit); this.last.set(i, u); this.who.set(i, u.unit.id); }
      u.unit.at.push([t, r2(b.x[i]), r2(b.y[i]), r1(b.hp[i])]);
    }
  }
}
/** The room's own rock, for `ground`. */
export const rockOf = (w: World): [number, number, number, number][] => { const t = w.terrain; return Array.from({ length: t.n }, (_, k) => k).filter((k) => !t.bank[k]).map((k) => [t.x1[k], t.y1[k], t.x2[k], t.y2[k]]); };
