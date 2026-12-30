/**
 * What a run adds up to, a wizard at a time: spells cast and what each came to, who hurt whom, falls, healing, wards.
 * It listens to the sim (world.tally) and reads each step's events, so it works the same on a live match and on a match
 * played again from a report (scripts/run-stats.mjs). No DOM and no clock: times are sim ticks.
 *
 * Every hit is led back to the cast it came from by what it carries: the newest cast of that wizard with the same
 * elements. Two casts of the same elements in the air at once can be mixed up; `guessed` counts the hits that matched none.
 * A burn is its lighter's; one caught from burning ground or an aura goes to their newest Fire cast.
 * why: code/2026-12-30-run-statistics
 */
import { ARCHETYPES, BURN, EL, EV, HIT_KIND, KEYED_EL, KIND, MAX_BODIES, MAX_SEATS, N_EL, SIM_HZ, drillBody, poolCost, standsBy, type SpellSpec, type Tally, type TallyHit, type World } from '@wizard-sim/sim';

/** One spell's row, by its name. */
export interface SpellStat {
  title: string; look: number;
  casts: number; runes: number;
  /** Damage to enemies, no more than they had left. */
  damage: number; kills: number;
  /** Health given back, to oneself and to friends. */
  heal: number;
  /** Damage it kept off, for wards. */
  held: number;
  /** Casts that hurt an enemy, and the enemies they hurt in all. */
  landed: number; bodies: number;
  /** The most enemies one cast killed. */
  bestKills: number;
}
export interface Fall { tick: number; /** The archetype that hurt them most in the last FALL_S seconds (0: none), and how much. */ arch: number; amount: number }

export interface SeatStats {
  casts: number; runes: number;
  spells: Record<string, SpellStat>;
  /** The same runes, by element id (Ice is paid from Water and Cold). */
  elements: number[];
  /** Damage to enemies: all of it, by casts that hurt CROWD or more, to big ones (BIG health), and the largest single hit. */
  damage: number; crowd: number; big: number; bestHit: number;
  /** Largest hit's spell and the archetype it met. */
  bestHitBy: string; bestHitOn: number;
  kills: number; killsBy: Record<number, number>;
  /** Damage taken from enemies, by archetype; from friends, by seat; from oneself; and from the ground and fires nobody lit. */
  taken: number; takenBy: Record<number, number>; fromFriends: number[]; fromSelf: number; fromWorld: number;
  /** Health given to oneself and to each seat; damage one's wards kept off oneself and each seat. */
  healed: number[]; heldFor: number[]; healedOthers: number;
  falls: Fall[];
  /** Times under CLOSE of full health that didn't end in a fall, and the least health got away with. */
  closeCalls: number; least: number;
  walked: number;
}
export interface RunStatsData {
  v: 1; ticks: number; fightTicks: number; seats: (SeatStats | null)[];
  /** Enemies frozen, and frozen ones shattered, by anybody. */
  frozen: number; shattered: number;
  /** Health enemies gave each other. */
  foesHealed: number;
  /** Every BIN_S seconds: damage dealt, damage taken, falls, of all together. */
  line: [number, number, number][];
  guessed: number; matched: number;
}

const FALL_S = 10, CROWD = 3, BIG = 200, CLOSE = 0.2, SAFE = 0.5, KEEP_CASTS = 24;
export const BIN_S = 15;

interface Cast { stat: SpellStat; spec: SpellSpec; tick: number; hit: Set<number>; kills: number; damage: number; n: number }
interface Hurt { tick: number; arch: number; amount: number }

const newSeat = (): SeatStats => ({
  casts: 0, runes: 0, spells: {}, elements: Array(N_EL + 1).fill(0), damage: 0, crowd: 0, big: 0, bestHit: 0, bestHitBy: '', bestHitOn: 0, kills: 0, killsBy: {},
  taken: 0, takenBy: {}, fromFriends: Array(MAX_SEATS).fill(0), fromSelf: 0, fromWorld: 0, healed: Array(MAX_SEATS).fill(0), heldFor: Array(MAX_SEATS).fill(0), healedOthers: 0,
  falls: [], closeCalls: 0, least: 1, walked: 0,
});

/** The shapes whose hits come as each kind; a kind not here fits any. */
const OF_KIND: Record<number, readonly string[]> = {
  [HIT_KIND.channel]: ['beam', 'spray', 'stream', 'turret', 'weapon', 'guard'],
  [HIT_KIND.arc]: ['arc', 'discharge', 'turret', 'nova', 'imbue', 'strike', 'weapon', 'orbitals'],
};

export class RunStats implements Tally {
  readonly data: RunStatsData = { v: 1, ticks: 0, fightTicks: 0, seats: Array(MAX_SEATS).fill(null), frozen: 0, shattered: 0, foesHealed: 0, line: [], guessed: 0, matched: 0 };
  /** Newest first. */
  private casts: Cast[][] = Array.from({ length: MAX_SEATS }, () => []);
  /** Per body: the cast that hurt it last and when, the one that set it alight, and the archetype last seen in its slot. */
  private last: ({ seat: number; cast: Cast | null; tick: number } | null)[] = Array(MAX_BODIES).fill(null);
  private lit: ({ seat: number; cast: Cast | null } | null)[] = Array(MAX_BODIES).fill(null);
  private arch = new Int16Array(MAX_BODIES);
  private hurts: Hurt[][] = Array.from({ length: MAX_SEATS }, () => []);
  private low = Array(MAX_SEATS).fill(0);
  private lowest = Array(MAX_SEATS).fill(1);
  private x = new Float64Array(MAX_SEATS); private y = new Float64Array(MAX_SEATS);
  private lastFight = -Infinity;
  private bin: [number, number, number] = [0, 0, 0];

  private seat(i: number): SeatStats { return (this.data.seats[i] ??= newSeat()); }
  private row(s: SeatStats, title: string, look: number): SpellStat {
    return (s.spells[title] ??= { title, look, casts: 0, runes: 0, damage: 0, kills: 0, heal: 0, held: 0, landed: 0, bodies: 0, bestKills: 0 });
  }

  cast(w: World, i: number, spec: SpellSpec): void {
    if (i >= MAX_SEATS || !spec.power) return;
    // what the pools pay: a Steam or an Ice rune is two
    let n = 0;
    const s = this.seat(i), stat = this.row(s, spec.title, spec.look || spec.form || spec.counts.findIndex((c) => c > 0) + 1);
    for (let id = 1; id <= KEYED_EL; id++) { const c = poolCost(spec.counts, 0, id); n += c; s.elements[id] += c; }
    stat.casts++; stat.runes += n; s.casts++; s.runes += n;
    this.casts[i].unshift({ stat, spec, tick: w.clock[0], hit: new Set(), kills: 0, damage: 0, n });
    // the newest are kept, and past them the things that stand: a weapon, a turret, an aura
    const old = this.casts[i];
    if (old.length > KEEP_CASTS * 2) this.casts[i] = [...old.slice(0, KEEP_CASTS), ...old.slice(KEEP_CASTS).filter((c) => c.spec.counts[EL.sigil - 1] || c.spec.counts[EL.shield - 1]).slice(0, KEEP_CASTS)];
  }

  runes(_w: World, i: number, id: number, n: number): void {
    const c = this.casts[i]?.[0];
    if (!c) return;
    const s = this.seat(i);
    c.stat.runes += n; s.runes += n; s.elements[id] += n;
  }

  /** Which of seat i's casts a hit came from. */
  private from(i: number, kind: number, by: TallyHit | null): Cast | null {
    const all = this.casts[i];
    if (by?.arm || !by || (kind === HIT_KIND.melee && !by.spell)) return all.find((c) => c.spec.shape === 'weapon') ?? all.find((c) => c.spec.shape === 'guard') ?? null;
    const is = (c: Cast, bare: boolean): boolean => {
      for (let k = 0; k < N_EL; k++) {
        const id = k + 1;
        if (bare && (id === EL.sigil || id === EL.shield)) continue;
        if (c.spec.counts[k] !== by.els[by.at * N_EL + k]) return false;
      }
      return true;
    };
    const fits = (c: Cast): boolean => OF_KIND[kind]?.includes(c.spec.shape) ?? true;
    const hit = all.find((c) => is(c, false) && fits(c)) ?? all.find((c) => is(c, true) && fits(c)) ?? all.find((c) => is(c, true));
    if (hit) { this.data.matched++; return hit; }
    this.data.guessed++;
    // part of a spell (a coat, what a charge left of it): the newest that holds every element of it
    return all.find((c) => c.spec.counts.every((n, k) => n > 0 || !by.els[by.at * N_EL + k])) ?? null;
  }

  harm(w: World, t: number, src: number, amount: number, kind: number, by: TallyHit | null): void {
    const b = w.bodies, tick = w.clock[0], real = Math.max(0, Math.min(amount, b.hp[t]));
    if (t < MAX_SEATS) {
      if (b.kind[t] !== KIND.wizard) return;
      const s = this.seat(t);
      if (src === t) { s.fromSelf += real; return; }
      if (src >= 0 && src < MAX_SEATS) { s.fromFriends[src] += real; return; }
      const arch = src >= 0 && b.kind[src] !== KIND.ally ? this.arch[src] : 0;
      this.hurts[t].push({ tick, arch, amount: real });
      if (!arch) { s.fromWorld += real; return; }
      s.taken += real; s.takenBy[arch] = (s.takenBy[arch] ?? 0) + real;
      this.bin[1] += real; this.lastFight = tick;
      return;
    }
    if (b.kind[t] !== KIND.enemy) return;
    if (src < 0 || src >= MAX_SEATS) { if (real > 0) this.last[t] = null; return; }
    const arch = b.arch[t];
    if (drillBody(arch) || standsBy(arch)) return;
    const s = this.seat(src), cast = kind === BURN ? (this.lit[t]?.seat === src && this.lit[t]!.cast || this.casts[src].find((c) => c.spec.counts[EL.fire - 1] > 0) || null) : this.from(src, kind, by);
    if (kind !== BURN && by && by.els[by.at * N_EL + EL.fire - 1]) this.lit[t] = { seat: src, cast };
    this.last[t] = { seat: src, cast, tick };
    this.lastFight = tick;
    if (!real) return;
    s.damage += real; this.bin[0] += real;
    if (b.maxHp[t] >= BIG) s.big += real;
    const stat = cast?.stat ?? this.row(s, 'Staff', 0);
    stat.damage += real;
    if (real > s.bestHit) { s.bestHit = real; s.bestHitBy = stat.title; s.bestHitOn = arch; }
    if (!cast) return;
    const was = cast.hit.size;
    cast.hit.add(t);
    if (cast.hit.size > was) { stat.bodies++; if (!was) stat.landed++; }
    // what a cast did before it met its third body counts as the crowd's too
    if (cast.hit.size >= CROWD) { s.crowd += was < CROWD && cast.hit.size === CROWD ? cast.damage + real : real; }
    cast.damage += real;
  }

  heal(w: World, t: number, src: number, amount: number, by: TallyHit | null, shape?: 'ward' | 'aura'): void {
    if (src >= MAX_SEATS) { if (w.bodies.kind[src] === KIND.enemy && w.bodies.kind[t] === KIND.enemy) this.data.foesHealed += amount; return; }
    if (src < 0 || amount <= 0 || w.bodies.kind[t] === KIND.enemy) return;
    const s = this.seat(src), c = shape ? this.casts[src].find((x) => x.spec.shape === shape && x.spec.counts[EL.life - 1] > 0) : this.from(src, 0, by);
    if (t < MAX_SEATS) s.healed[t] += amount;
    else s.healedOthers += amount;
    if (c) c.stat.heal += amount;
  }

  held(_w: World, on: number, by: number, amount: number): void {
    if (by < 0 || by >= MAX_SEATS) return;
    const s = this.seat(by);
    if (on < MAX_SEATS) s.heldFor[on] += amount;
    const c = this.casts[by].find((x) => x.spec.shape === 'ward');
    if (c) c.stat.held += amount;
  }

  /** After every step of the world. */
  after(w: World): void {
    const b = w.bodies, d = this.data, tick = w.clock[0];
    d.ticks++;
    if (tick - this.lastFight < 5 * SIM_HZ) d.fightTicks++;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy) this.arch[i] = b.arch[i];
    for (const e of w.events) {
      if (e.kind === 'freeze' && e.who >= MAX_SEATS) d.frozen++;
      else if (e.kind === 'shatter' && e.who >= MAX_SEATS) d.shattered++;
      else if (e.kind === 'fizzle' && e.ev === EV.death && e.who >= MAX_SEATS) this.died(e.who, e.look ?? 0, tick);
      else if (e.kind === 'fizzle' && e.ev === EV.downed && e.who >= 0 && e.who < MAX_SEATS) this.fell(e.who, tick);
    }
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
      const s = this.seat(i), step = Math.hypot(b.x[i] - this.x[i], b.y[i] - this.y[i]), hp = b.hp[i] / b.maxHp[i];
      if (step < 0.5) s.walked += step; // (a blink or a new land is further)
      this.x[i] = b.x[i]; this.y[i] = b.y[i];
      if (b.downed[i]) { this.low[i] = 0; this.lowest[i] = 1; continue; }
      if (hp < CLOSE) { this.low[i] = 1; this.lowest[i] = Math.min(this.lowest[i], hp); }
      else if (hp > SAFE && this.low[i]) { s.closeCalls++; s.least = Math.min(s.least, this.lowest[i]); this.low[i] = 0; this.lowest[i] = 1; }
    }
    if (d.ticks % (BIN_S * SIM_HZ) === 0) this.endBin();
  }

  /** The last, unfinished stretch of the line too. Call once, when the run is over. */
  end(): RunStatsData { if (this.data.ticks % (BIN_S * SIM_HZ)) this.endBin(); return this.data; }

  private endBin(): void { this.data.line.push(this.bin.map((n) => Math.round(n)) as [number, number, number]); this.bin = [0, 0, 0]; }

  private died(t: number, arch: number, tick: number): void {
    const l = this.last[t];
    this.last[t] = this.lit[t] = null;
    if (!l || tick - l.tick > 2 * SIM_HZ || drillBody(arch) || standsBy(arch)) return;
    const s = this.seat(l.seat), stat = l.cast?.stat ?? this.row(s, 'Staff', 0);
    s.kills++; s.killsBy[arch] = (s.killsBy[arch] ?? 0) + 1;
    stat.kills++;
    if (l.cast) stat.bestKills = Math.max(stat.bestKills, ++l.cast.kills);
  }

  private fell(i: number, tick: number): void {
    const by = new Map<number, number>();
    for (const h of this.hurts[i]) if (tick - h.tick < FALL_S * SIM_HZ) by.set(h.arch, (by.get(h.arch) ?? 0) + h.amount);
    const [arch, amount] = [...by].sort((p, q) => q[1] - p[1])[0] ?? [0, 0];
    this.seat(i).falls.push({ tick, arch, amount }); this.bin[2]++;
    this.hurts[i] = []; this.low[i] = 0; this.lowest[i] = 1;
  }
}

export const foeName = (arch: number): string => ARCHETYPES[arch]?.name || 'the ground';
