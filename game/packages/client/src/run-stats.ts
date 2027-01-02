/**
 * What a run adds up to, a wizard at a time: spells cast and what each came to, who hurt whom, falls, healing, wards.
 * It listens to the sim (world.tally) and reads each step's events, so it works the same on a live match and on a match
 * played again from a report (scripts/run-stats.mjs). No DOM and no clock: times are sim ticks.
 *
 * What a listener hears it reads off the world at once, and counts later (`count`): in a match with others a tick is stepped
 * on guesses and stepped again, so its counting waits on a tape until every input of it is known (tickBegins, confirmed).
 *
 * Every hit is led back to the cast it came from by what it carries: the newest cast of that wizard with the same
 * elements. Two casts of the same elements in the air at once can be mixed up; `guessed` counts the hits that matched none.
 * A burn is its lighter's; one caught from burning ground or an aura goes to their newest Fire cast.
 * why: code/2026-12-30-run-statistics
 */
import { ARCH, ARCHETYPES, BURN, EL, EV, HIT_KIND, KEYED_EL, KIND, MAX_BODIES, MAX_SEATS, N_EL, SIM_HZ, WARD, drillBody, poolCost, standsBy, wardsOn, type SpellSpec, type Tally, type Protection, type TallyHit, type World, isRival } from '@wizard-sim/sim';

/** One spell's row, by its name. */
export interface SpellStat {
  title: string; look: number; shape: string;
  casts: number; runes: number;
  /** Casts in a fight: up to NEAR_S seconds before a blow lands or OVER_S after one, by anybody. */
  fought: number;
  /** The runes of those casts, with what holding them on cost. */
  foughtRunes: number;
  /** Can it hurt an enemy at all? Heals, wards, plain walls, a plain Blink and buffs can't. A wall's, a shield's or an armour's coat can: those count once they have. */
  hurts: boolean;
  /** Casts by the runes in them, their element ids in order ('6+8+8'): one title holds many mixes. */
  mixes: Record<string, number>;
  /** Damage to enemies, no more than they had left. */
  damage: number; kills: number;
  /** Health given back, to oneself and to friends. */
  heal: number;
  /** Damage it kept off, for wards. */
  held: number;
  /** Casts that hurt an enemy, and the enemies they hurt in all. */
  landed: number; bodies: number;
  /** The most enemies one cast killed; by what stands (a weapon, a turret), within a second. */
  bestKills: number;
}
/** Protection worn: a plain ward, one of elements, a Life ward (it stops nothing: more health and healing), stone armour, a raised guard. */
export type Cover = 'plain' | 'element' | 'life' | 'stone' | 'guard';
/** What one kind of protection kept off, of enemies' and the ground's harm: how much, in how many blows (not a beam's ticks), and the largest of them with who dealt it. */
export interface Kept { amount: number; blows: number; best: number; bestFrom: number }
export interface Fall { tick: number; /** Seconds since something last stood between them and a blow (Cover, a Life ward aside): 0 when it did, -1 when nothing had. */ bare: number; /** The archetype that hurt them most in the last FALL_S seconds (0: none), and how much. */ arch: number; amount: number }

export interface SeatStats {
  casts: number; runes: number;
  spells: Record<string, SpellStat>;
  /** The same runes, by element id (Ice is paid from Water and Cold). */
  elements: number[];
  /** Of those, what went into casts in a fight (channels held on and turrets' shots aside). */
  foughtWith: number[];
  /** Damage to enemies: all of it, by casts that hurt CROWD or more, to big ones (BIG health), and the largest single hit. */
  damage: number; crowd: number; big: number; bestHit: number;
  /** Largest hit's spell and the archetype it met. */
  bestHitBy: string; bestHitOn: number;
  kills: number; killsBy: Record<number, number>;
  /** Damage taken from enemies, by archetype; from friends, by seat; from oneself; and from the ground and fires nobody lit. */
  taken: number; takenBy: Record<number, number>; fromFriends: number[]; fromSelf: number; fromWorld: number;
  /** Health given to oneself and to each seat; damage one's protection kept off oneself and each seat (walls aside). */
  healed: number[]; heldFor: number[]; healedOthers: number;
  falls: Fall[];
  /** What their protection kept off anybody, by kind, and what anybody's kept off them. */
  kept: Partial<Record<Protection, Kept>>; keptOn: number;
  /** What enemies did to them in blows that no protection answered at all, by archetype. */
  bareBy: Record<number, number>;
  /** Ticks of fighting on their feet, those with any cover, and those with each kind. */
  upTicks: number; coverTicks: number; cover: Record<Cover, number>;
  /** Of those, ticks with each element in a ward they wore, by its id. */
  wardOf: number[];
  /** Times they stayed up only by protection: it kept off more within SAVE_S seconds than the health they had left. The closest: how much, the health, what did most of it and against whom. */
  saves: number; bestSave: { amount: number; hp: number; how: Protection; from: number; tick: number } | null;
  /** Friends they healed back onto their feet. */
  revives: number;
  /** Times under CLOSE of full health that didn't end in a fall, and the least health got away with. */
  closeCalls: number; least: number;
  walked: number;
}
export interface RunStatsData {
  v: 1; /** The world's tick at the first step counted (-1: none yet), and how many were. */ from: number; ticks: number; fightTicks: number; seats: (SeatStats | null)[];
  /** Enemies frozen, and frozen ones shattered, by anybody. */
  frozen: number; shattered: number;
  /** Health enemies gave each other. */
  foesHealed: number;
  /** Every BIN_S seconds: damage dealt, damage taken, falls, of all together. */
  line: [number, number, number][];
  guessed: number; matched: number;
}

const FALL_S = 10, NEAR_S = 4, OVER_S = 5, CROWD = 3, BIG = 200, CLOSE = 0.2, SAFE = 0.5, BLOW = 2, SAVE_S = 5, KEEP_CASTS = 24;
export const BIN_S = 15;

/** `hit`: whom it hurt, and when last; `damage`: what it did before it met a crowd. */
interface Cast { stat: SpellStat; spec: SpellSpec; hit: Map<number, number>; kills: number; damage: number; killed: number[]; fought: boolean; runes: number }
interface Hurt { tick: number; arch: number; amount: number }

const newSeat = (): SeatStats => ({
  casts: 0, runes: 0, spells: {}, elements: Array(N_EL + 1).fill(0), foughtWith: Array(N_EL + 1).fill(0), damage: 0, crowd: 0, big: 0, bestHit: 0, bestHitBy: '', bestHitOn: 0, kills: 0, killsBy: {},
  taken: 0, takenBy: {}, fromFriends: Array(MAX_SEATS).fill(0), fromSelf: 0, fromWorld: 0, healed: Array(MAX_SEATS).fill(0), heldFor: Array(MAX_SEATS).fill(0), healedOthers: 0,
  falls: [], kept: {}, keptOn: 0, bareBy: {}, upTicks: 0, coverTicks: 0, cover: { plain: 0, element: 0, life: 0, stone: 0, guard: 0 }, wardOf: Array(N_EL + 1).fill(0), saves: 0, bestSave: null, revives: 0, closeCalls: 0, least: 1, walked: 0,
});

/** The shapes whose hits come as each kind; a kind not here fits any. */
const OF_KIND: Record<number, readonly string[]> = {
  [HIT_KIND.channel]: ['beam', 'spray', 'stream', 'turret', 'weapon', 'guard'],
  [HIT_KIND.arc]: ['arc', 'discharge', 'turret', 'nova', 'imbue', 'strike', 'weapon', 'orbitals'],
};

const HELD: readonly string[] = ['weapon', 'guard'];
/** What stays and goes on hitting: a crowd is what it hurts within a second, not in its whole life. */
export const STANDS: readonly string[] = ['weapon', 'guard', 'turret', 'aura', 'orbitals', 'motes', 'glyph', 'lineglyph'];

/** Does a cast hold just the elements a hit carried? `bare`: Sigil and Shield aside, which only shape it. */
function carries(c: Cast, by: TallyHit, bare: boolean): boolean {
  for (let k = 0; k < N_EL; k++) if (!(bare && (k + 1 === EL.sigil || k + 1 === EL.shield)) && c.spec.counts[k] !== by.els[by.at * N_EL + k]) return false;
  return true;
}

/** Shapes that only help, or only stand in the way (but for a coat's bite: harm() sees that). */
const HARMLESS: readonly string[] = ['self', 'ward', 'guard', 'ring', 'arcwall', 'drawnwall', 'motes', 'swing', 'light', 'none', 'todo'];
/** What stands by itself: with Life for its element it only heals, whatever else is in it. */
const DEVICES: readonly string[] = ['turret', 'glyph', 'lineglyph', 'orbitals'];
const WALLS: readonly string[] = ['ring', 'arcwall', 'drawnwall'];
/** The harm in a spell's elements: Life, Shield and Sigil have none, nor has Earth in an aura (Bulldoze). */
function canHurt(spec: SpellSpec): boolean {
  if (spec.heal || HARMLESS.includes(spec.shape) || (DEVICES.includes(spec.shape) && spec.sub === EL.life)) return false;
  const c = (id: number): number => spec.counts[id - 1];
  if (spec.shape === 'weapon' || spec.shape === 'blink') { if (c(EL.life)) return false; }
  if (spec.shape === 'weapon') return true;
  if (spec.shape === 'aura') return c(EL.fire) + c(EL.lightning) + c(EL.ice) + c(EL.cold) > 0;
  return c(EL.water) + c(EL.cold) + c(EL.lightning) + c(EL.arcane) + c(EL.fire) + c(EL.earth) + c(EL.ice) > 0;
}

/** Ticks a confirmed tick waits on the tape: a change heard late can still unconfirm it (net/rollback.ts HASH_SETTLE). */
const SETTLE = 60;
/** What a step left of a wizard. */
interface Stood { i: number; x: number; y: number; hp: number; max: number; down: number; on: Cover[]; els: Set<number> }
const kept = (by: TallyHit | null): TallyHit | null => by && { ...by, els: by.els.slice(by.at * N_EL, (by.at + 1) * N_EL), at: 0 };

export class RunStats implements Tally {
  readonly data: RunStatsData = { v: 1, from: -1, ticks: 0, fightTicks: 0, seats: Array(MAX_SEATS).fill(null), frozen: 0, shattered: 0, foesHealed: 0, line: [], guessed: 0, matched: 0 };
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
  /** Per seat: what protection kept off them in the last SAVE_S seconds; what enemies did to them this tick; when they were last covered; until when no other save counts; who healed them last while they were down. */
  private spared: { /** Steps seen before it. */ step: number; amount: number; how: Protection; src: number }[][] = Array.from({ length: MAX_SEATS }, () => []);
  /** Per seat: the blow their protection met last. */
  private met: ({ step: number; on: number; how: Protection; src: number; amount: number } | null)[] = Array(MAX_SEATS).fill(null);
  private struck: { arch: number; amount: number }[][] = Array.from({ length: MAX_SEATS }, () => []);
  private covered = Array(MAX_SEATS).fill(-1);
  private safeTill = Array(MAX_SEATS).fill(0);
  private healer = Array(MAX_SEATS).fill(-1);
  private wasDown = new Uint8Array(MAX_SEATS);
  private lastFight = -Infinity;
  /** Casts that no fight has claimed yet. */
  private early: { seat: SeatStats; cast: Cast; tick: number }[] = [];
  private bin: [number, number, number] = [0, 0, 0];

  /** By tick, what to count of it, in a match with others; `on`: the tick being stepped; `done`: the last one counted. */
  private tape: Map<number, (() => void)[]> | null;
  private on: (() => void)[] = [];
  private done = -1;

  /** `online`: hold every tick until it is confirmed. */
  constructor(online = false) { this.tape = online ? new Map() : null; }
  private count(what: () => void): void { if (this.tape) this.on.push(what); else what(); }
  /** Online, before every step of the world, a repeated one too. */
  tickBegins(tick: number): void { this.on = []; if (this.tape && tick > this.done) this.tape.set(tick, this.on); }
  /** Every input of `tick` and of those before it is known. `settle`: the ticks that still wait. */
  confirmed(tick: number, settle = SETTLE): void {
    for (const [t, all] of this.tape ?? []) { if (t > tick - settle) break; this.tape!.delete(t); this.done = t; for (const what of all) what(); }
  }
  /** The match is over and the world is played on alone: nothing waits any more. */
  alone(): void { this.confirmed(Infinity, 0); this.tape = null; }

  private seat(i: number): SeatStats { return (this.data.seats[i] ??= newSeat()); }
  private row(s: SeatStats, title: string, look: number, shape = '', hurts = false): SpellStat {
    return (s.spells[title] ??= { title, look, shape, casts: 0, runes: 0, fought: 0, foughtRunes: 0, hurts, mixes: {}, damage: 0, kills: 0, heal: 0, held: 0, landed: 0, bodies: 0, bestKills: 0 });
  }

  cast(w: World, i: number, spec: SpellSpec): void {
    if (!this.player(i) || !spec.power) return;
    const tick = w.clock[0];
    this.count(() => this.addCast(tick, i, spec));
  }
  private addCast(tick: number, i: number, spec: SpellSpec): void {
    // what the pools pay: a Steam or an Ice rune is two
    let n = 0;
    const s = this.seat(i), stat = this.row(s, spec.title, spec.look || spec.form || spec.counts.findIndex((c) => c > 0) + 1, spec.shape, canHurt(spec));
    stat.hurts ||= canHurt(spec);
    for (let id = 1; id <= KEYED_EL; id++) { const c = poolCost(spec.counts, 0, id); n += c; s.elements[id] += c; }
    const mix = Array.from(spec.counts).flatMap((c, k) => Array<number>(c).fill(k + 1)).join('+');
    stat.mixes[mix] = (stat.mixes[mix] ?? 0) + 1;
    stat.casts++; stat.runes += n; s.casts++; s.runes += n;
    const cast: Cast = { stat, spec, hit: new Map(), kills: 0, damage: 0, killed: [], fought: false, runes: n };
    this.early.push({ seat: s, cast, tick });
    this.casts[i].unshift(cast);
    // the newest are kept, and past them the things that stand: a weapon, a turret, an aura
    const old = this.casts[i];
    if (old.length > KEEP_CASTS * 2) this.casts[i] = [...old.slice(0, KEEP_CASTS), ...old.slice(KEEP_CASTS).filter((c) => c.spec.counts[EL.sigil - 1] || c.spec.counts[EL.shield - 1]).slice(0, KEEP_CASTS)];
  }

  runes(_w: World, i: number, id: number, n: number, by?: TallyHit): void {
    const shot = by && kept(by)!;
    this.count(() => this.addRunes(i, id, n, shot));
  }
  private addRunes(i: number, id: number, n: number, shot?: TallyHit): void {
    const c = shot ? this.casts[i]?.find((x) => x.spec.shape === 'turret' && carries(x, shot, true)) : this.casts[i]?.[0];
    if (!c) return;
    const s = this.seat(i);
    if (c.fought) c.stat.foughtRunes += n; else c.runes += n;
    c.stat.runes += n; s.runes += n; s.elements[id] += n;
  }

  /** Which of seat i's casts a hit came from. */
  private from(i: number, kind: number, by: TallyHit): Cast | null {
    const all = this.casts[i], is = (c: Cast, bare: boolean): boolean => carries(c, by, bare);
    if (by.arm || (kind === HIT_KIND.melee && !by.spell)) return all.find((c) => HELD.includes(c.spec.shape) && is(c, true)) ?? all.find((c) => HELD.includes(c.spec.shape)) ?? null;
    const fits = (c: Cast): boolean => OF_KIND[kind]?.includes(c.spec.shape) ?? true;
    const hit = all.find((c) => is(c, false) && fits(c)) ?? all.find((c) => is(c, true) && fits(c)) ?? all.find((c) => is(c, true));
    if (hit) { this.data.matched++; return hit; }
    this.data.guessed++;
    // part of a spell (a coat, what a charge left of it): the newest that holds every element of it
    return all.find((c) => c.spec.counts.every((n, k) => n > 0 || !by.els[by.at * N_EL + k])) ?? null;
  }

  /** Is i a player's slot, and no enemy wizard's (sim rivals.ts)? */
  private player(i: number): boolean { return i >= 0 && i < MAX_SEATS && this.arch[i] !== ARCH.rival; }

  harm(w: World, t: number, src: number, amount: number, kind: number, by: TallyHit | null): void {
    const b = w.bodies, tick = w.clock[0], real = Math.max(0, Math.min(amount, b.hp[t])), is = b.kind[t], from = src >= 0 ? b.kind[src] : 0, arch = b.arch[t], big = b.maxHp[t] >= BIG, hit = kept(by);
    this.count(() => this.addHarm(tick, t, is, arch, big, src, from, real, kind, hit));
  }
  private addHarm(tick: number, t: number, is: number, arch: number, big: boolean, src: number, from: number, real: number, kind: number, by: TallyHit | null): void {
    if (this.player(t)) {
      if (is !== KIND.wizard) return;
      const s = this.seat(t);
      if (src === t) { s.fromSelf += real; return; }
      if (this.player(src)) { s.fromFriends[src] += real; return; }
      const foe = src >= 0 && from !== KIND.ally ? this.arch[src] : 0;
      this.hurts[t].push({ tick, arch: foe, amount: real });
      if (!foe) { s.fromWorld += real; return; }
      this.struck[t].push({ arch: foe, amount: real });
      s.taken += real; s.takenBy[foe] = (s.takenBy[foe] ?? 0) + real;
      this.bin[1] += real; this.lastFight = tick;
      return;
    }
    if (is !== KIND.enemy) return;
    if (!this.player(src)) { if (real > 0) this.last[t] = null; return; }
    if (drillBody(arch) || standsBy(arch)) return;
    const s = this.seat(src), cast = kind === BURN ? (this.lit[t]?.seat === src && this.lit[t]!.cast || this.casts[src].find((c) => c.spec.counts[EL.fire - 1] > 0) || null) : by && this.from(src, kind, by);
    if (kind !== BURN && by && by.els[by.at * N_EL + EL.fire - 1]) this.lit[t] = { seat: src, cast };
    this.last[t] = { seat: src, cast, tick };
    this.lastFight = tick;
    if (!real) return;
    s.damage += real; this.bin[0] += real;
    if (big) s.big += real;
    const stat = cast?.stat ?? this.row(s, 'Staff', 0);
    stat.damage += real; stat.hurts = true;
    if (real > s.bestHit) { s.bestHit = real; s.bestHitBy = stat.title; s.bestHitOn = arch; }
    if (!cast) return;
    this.fights(s, cast); // (a sword drawn or a glyph laid long before is in the fight once it hits)
    if (!cast.hit.has(t)) { stat.bodies++; if (!cast.hit.size) stat.landed++; }
    cast.hit.set(t, tick);
    // what a spell did before it met its third body counts as the crowd's too; what stands is judged second by second
    const stands = STANDS.includes(cast.spec.shape);
    let near = cast.hit.size;
    if (stands) { near = 0; for (const at of cast.hit.values()) if (tick - at < SIM_HZ) near++; }
    if (near >= CROWD) { s.crowd += real + (stands ? 0 : cast.damage); cast.damage = 0; }
    else cast.damage += real;
  }

  moved(w: World, from: number, to: number, amount: number): void {
    const big = w.bodies.maxHp[from] >= BIG;
    this.count(() => this.addMoved(big, from, to, amount));
  }
  private addMoved(big: boolean, from: number, to: number, amount: number): void {
    const l = this.last[from];
    if (!l) return;
    if (to >= 0) { this.last[to] = { ...l }; return; }
    const s = this.seat(l.seat), stat = l.cast?.stat ?? this.row(s, 'Staff', 0), back = Math.min(amount, stat.damage);
    s.damage -= back; stat.damage -= back; this.bin[0] -= back;
    if (big) s.big = Math.max(0, s.big - back);
    if (l.cast && l.cast.hit.size >= CROWD) s.crowd = Math.max(0, s.crowd - back);
  }

  heal(w: World, t: number, src: number, amount: number, by: TallyHit | null, shape?: 'ward' | 'aura' | 'guard'): void {
    const b = w.bodies, foe = b.kind[t] === KIND.enemy, down = !!b.downed[t], hit = kept(by);
    if (src >= MAX_SEATS || isRival(w, src)) { if (foe && b.kind[src] === KIND.enemy) this.count(() => { this.data.foesHealed += amount; }); return; }
    if (src < 0 || amount <= 0 || foe) return;
    this.count(() => this.addHeal(t, down, src, amount, hit, shape));
  }
  private addHeal(t: number, down: boolean, src: number, amount: number, by: TallyHit | null, shape?: 'ward' | 'aura' | 'guard'): void {
    const s = this.seat(src), c = shape ? this.casts[src].find((x) => x.spec.shape === shape && x.spec.counts[EL.life - 1] > 0) : by ? this.from(src, 0, by) : this.casts[src].find((x) => x.spec.shape === 'weapon');
    if (t < MAX_SEATS) { s.healed[t] += amount; if (down) this.healer[t] = src; }
    else s.healedOthers += amount;
    if (c) c.stat.heal += amount;
  }

  held(_w: World, on: number, by: number, amount: number, how: Protection, src: number): void { if (amount > 0) this.count(() => this.addHeld(on, by, amount, how, src)); }
  private addHeld(on: number, by: number, amount: number, how: Protection, src: number): void {
    const friendly = this.player(src);
    if (this.player(on) && !friendly) {
      this.seat(on).keptOn += amount;
      // (one blow is told an element at a time)
      const x = this.spared[on].at(-1);
      if (x && x.step === this.data.ticks && x.how === how && x.src === src) x.amount += amount; else this.spared[on].push({ step: this.data.ticks, amount, how, src });
    }
    if (!this.player(by) || (friendly && how === 'wall')) return;
    const s = this.seat(by);
    if (this.player(on)) s.heldFor[on] += amount;
    const c = this.casts[by].find((x) => x.spec.shape === (how === 'guard' || how === 'parry' ? 'guard' : how === 'wall' ? WALLS.find((q) => q === x.spec.shape) : 'ward'));
    if (c) c.stat.held += amount;
    if (friendly) return;
    const k = (s.kept[how] ??= { amount: 0, blows: 0, best: 0, bestFrom: 0 });
    k.amount += amount;
    const l = this.met[by], same = l && l.step === this.data.ticks && l.on === on && l.how === how && l.src === src ? l : null, was = same?.amount ?? 0, all = was + amount;
    this.met[by] = { step: this.data.ticks, on, how, src, amount: all };
    if (was < BLOW && all >= BLOW) k.blows++;
    if (all > k.best) { k.best = all; k.bestFrom = src >= 0 ? this.arch[src] : 0; }
  }

  /** After every step of the world. */
  after(w: World): void {
    const b = w.bodies, tick = w.clock[0], arch: [number, number][] = [], all: Stood[] = [];
    for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy) arch.push([i, b.arch[i]]); else if (i < MAX_SEATS && w.seats.active[i]) arch.push([i, 0]);
    const said = w.events.filter((e) => e.kind === 'freeze' || e.kind === 'shatter' || (e.kind === 'fizzle' && (e.ev === EV.death || e.ev === EV.downed)));
    for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && b.kind[i] === KIND.wizard) all.push({ i, x: b.x[i], y: b.y[i], hp: b.hp[i], max: b.maxHp[i], down: b.downed[i], on: b.downed[i] ? [] : this.coverOf(w, i), els: this.wornEls(w, i) });
    this.count(() => this.addStep(tick, arch, said, all));
  }
  private addStep(tick: number, arch: readonly [number, number][], said: World['events'], all: readonly Stood[]): void {
    const d = this.data;
    if (d.from < 0) d.from = tick;
    d.ticks++;
    if (tick - this.lastFight < OVER_S * SIM_HZ) {
      d.fightTicks++;
      for (const { seat, cast } of this.early) this.fights(seat, cast);
      this.early = [];
    } else this.early = this.early.filter((c) => tick - c.tick < NEAR_S * SIM_HZ);
    for (const [i, a] of arch) this.arch[i] = a;
    for (const e of said) {
      if (e.kind === 'freeze' && !this.player(e.who)) d.frozen++;
      else if (e.kind === 'shatter' && !this.player(e.who)) d.shattered++;
      else if (e.kind === 'fizzle' && e.ev === EV.death && !this.player(e.who)) this.died(e.who, e.look ?? 0, tick);
      else if (e.kind === 'fizzle' && e.ev === EV.downed && e.who >= 0 && e.who < MAX_SEATS) this.fell(e.who, tick);
    }
    for (const { i, x, y, hp: health, max, down, on, els } of all) {
      const s = this.seat(i), step = Math.hypot(x - this.x[i], y - this.y[i]), hp = health / max;
      if (step < 0.5) s.walked += step; // (a blink or a new land is further)
      this.x[i] = x; this.y[i] = y;
      if (this.wasDown[i] && !down && this.healer[i] >= 0 && this.healer[i] !== i) this.seat(this.healer[i]).revives++;
      if (this.wasDown[i] && !down) this.healer[i] = -1;
      this.wasDown[i] = down;
      const sp = (this.spared[i] = this.spared[i].filter((q) => d.ticks - q.step <= SAVE_S * SIM_HZ)), now = sp.at(-1)?.step === d.ticks - 1;
      if (on.some((k) => k !== 'life')) this.covered[i] = tick;
      if (!down && tick - this.lastFight < OVER_S * SIM_HZ) { s.upTicks++; if (on.length) s.coverTicks++; for (const k of on) s.cover[k]++; for (const e of els) s.wardOf[e]++; }
      if (!now) for (const q of this.struck[i]) s.bareBy[q.arch] = (s.bareBy[q.arch] ?? 0) + q.amount;
      this.struck[i] = [];
      if (down) this.spared[i] = [];
      else if (now && health > 0) this.saved(s, i, sp, health, tick);
      if (down) { this.low[i] = 0; this.lowest[i] = 1; continue; }
      if (hp < CLOSE) { this.low[i] = 1; this.lowest[i] = Math.min(this.lowest[i], hp); }
      else if (hp > SAFE && this.low[i]) { s.closeCalls++; s.least = Math.min(s.least, this.lowest[i]); this.low[i] = 0; this.lowest[i] = 1; }
    }
    if (d.ticks % (BIN_S * SIM_HZ) === 0) this.endBin();
  }

  private fights(seat: SeatStats, cast: Cast): void {
    if (cast.fought) return;
    cast.fought = true; cast.stat.fought++; cast.stat.foughtRunes += cast.runes;
    for (let id = 1; id <= KEYED_EL; id++) seat.foughtWith[id] += poolCost(cast.spec.counts, 0, id);
  }

  /** What seat i wears that can take a blow. */
  private coverOf(w: World, i: number): Cover[] {
    const out = new Set<Cover>(), s = w.seats;
    for (const k of wardsOn(w, i)) {
      if (s.ward[k] === WARD.stone) { out.add('stone'); continue; }
      const els = Array.from(s.wardEls.subarray(k * N_EL, (k + 1) * N_EL), (n, e) => (n && e + 1 !== EL.shield ? e + 1 : 0)).filter(Boolean);
      out.add(!els.length ? 'plain' : els.every((e) => e === EL.life) ? 'life' : 'element');
    }
    if (s.guard[i] && s.guardT[i]) out.add('guard');
    return [...out];
  }

  /** The elements in the glass wards seat i wears. */
  private wornEls(w: World, i: number): Set<number> {
    const out = new Set<number>();
    for (const k of wardsOn(w, i, WARD.ward)) for (let e = 1; e <= N_EL; e++) if (e !== EL.shield && w.seats.wardEls[k * N_EL + e - 1]) out.add(e);
    return out;
  }

  /** Would they have gone down but for what was kept off lately? */
  private saved(s: SeatStats, i: number, sp: { amount: number; how: Protection; src: number }[], hp: number, tick: number): void {
    const amount = sp.reduce((n, x) => n + x.amount, 0);
    if (amount < hp) return;
    if (tick >= this.safeTill[i]) s.saves++;
    this.safeTill[i] = tick + SAVE_S * SIM_HZ;
    if (s.bestSave && s.bestSave.hp <= hp) return;
    const most = sp.reduce((p, x) => (x.amount > p.amount ? x : p));
    s.bestSave = { amount, hp, how: most.how, from: most.src >= 0 ? this.arch[most.src] : 0, tick };
  }

  /** What there is so far, the unfinished stretch of the line too; the count goes on. */
  sofar(): RunStatsData { const d = structuredClone(this.data); if (d.ticks % (BIN_S * SIM_HZ)) d.line.push(this.bin.map((n) => Math.round(n)) as [number, number, number]); return d; }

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
    if (!l.cast) return;
    l.cast.kills++; l.cast.killed = [...l.cast.killed.filter((at) => tick - at < SIM_HZ), tick];
    stat.bestKills = Math.max(stat.bestKills, STANDS.includes(l.cast.spec.shape) ? l.cast.killed.length : l.cast.kills);
  }

  private fell(i: number, tick: number): void {
    const by = new Map<number, number>();
    for (const h of this.hurts[i]) if (tick - h.tick < FALL_S * SIM_HZ) by.set(h.arch, (by.get(h.arch) ?? 0) + h.amount);
    const [arch, amount] = [...by].sort((p, q) => q[1] - p[1])[0] ?? [0, 0];
    this.seat(i).falls.push({ tick, bare: this.covered[i] < 0 ? -1 : this.covered[i] >= tick - 1 ? 0 : (tick - this.covered[i]) / SIM_HZ, arch, amount }); this.bin[2]++;
    this.hurts[i] = []; this.low[i] = 0; this.lowest[i] = 1;
  }
}

export const foeName = (arch: number): string => ARCHETYPES[arch]?.name || 'the ground';
