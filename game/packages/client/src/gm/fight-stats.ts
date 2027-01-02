/**
 * How hard one fight was for one player, and what they did in it, for the game master's news and log. Pure, and only looks:
 * step() once after every step the player saw, note() after one that rollback played again.
 *
 * Runes are counted by what leaves the player, pool and queue together, with the regrowth of the tick put back: a queued rune
 * is still theirs, a cancelled one comes back, and what a held beam or a turret takes counts. A hit belongs to the last spell of
 * its element, or else to the last spell; a weapon's swings are no casts, so they too count for a spell. Damage counts past death.
 * why: code/2026-12-25-live-game-master
 */
import { EV, KEYED_EL, KIND, MAX_BODIES, MAX_SEATS, N_EL, SIM_HZ, concMax, elementName, fullMask, poolCap, queuedOf, runeMax, runeRate, standsBy, type SimEvent, type World, ARCH, isRival } from '@wizard-sim/sim';

import { DRY, FightLine, kindName } from './fight-line';

export interface SpellUse { name: string; casts: number; damage: number }
/** Shares are 0 to 1; damage and health are points. */
export interface PlayerFight {
  player: number; secs: number;
  /** The lowest each got: health and Concentration as shares, runes per element (queued ones are still theirs). */
  lowHealth: number; lowConcentration: number | null; lowRunes: Record<string, number>;
  casts: number; runes: number; runesBy: Record<string, number>;
  damage: number; dps: number;
  /** Health got back in any way but getting up. */
  regained: number;
  hurt: { enemies: number; own: number; friends: number; other: number };
  /** `hurt.enemies` by kind of enemy. */
  hurtBy: Record<string, number>;
  spells: SpellUse[];
}

const ELEMENTS = Array.from({ length: KEYED_EL }, (_, k) => k + 1);
/** Spells named in the news: those that did most. */
const NAMED = 4;
/** Runes gone in a tick that are a payment, not the regrowth sum being a hair off. */
const PAID = 0.003;
const one = (v: number): number => Math.round(v * 10) / 10;
const pct = (v: number): string => `${Math.round(v * 100)}%`;

/** What hurt a player, in words. */
const FROM = { enemies: 'enemies', own: 'own spells', friends: 'friends', other: 'the ground or fire' };

export class PlayerTally {
  private ticks = 0;
  private lowHealth = 1;
  private lowConc = Infinity;
  private lowRunes = new Float64Array(N_EL).fill(Infinity);
  private had: Float64Array | null = null;
  /** What grows back in the next tick, up to a full pool. */
  private grows = new Float64Array(N_EL);
  private hp = Infinity;
  private phase = -1;
  private fallen = false;
  private spent = new Float64Array(N_EL);
  private spells = new Map<string, SpellUse>();
  private byLook = new Map<number, SpellUse>();
  private latest: SpellUse | null = null;
  private regained = 0;
  private hurt = { enemies: 0, own: 0, friends: 0, other: 0 };
  private hurtBy: Record<string, number> = {};

  constructor(readonly seat: number) {}

  /** The player as they stand after a step. Says what became of them in it. */
  look(w: World): string[] {
    const b = w.bodies, s = this.seat, hp = Math.max(0, b.hp[s]);
    const notes: string[] = [];
    this.ticks++;
    if (this.phase >= 0 && !!b.downed[s] !== this.fallen) notes.push(b.downed[s] ? 'fell' : 'got up');
    this.fallen = !!b.downed[s];
    this.lowHealth = Math.min(this.lowHealth, hp / b.maxHp[s]);
    if (this.hp > 0 && hp > this.hp && !b.downed[s]) this.regained += hp - this.hp;
    this.hp = b.downed[s] ? 0 : hp;
    if (concMax(w, s) > 0) this.lowConc = Math.min(this.lowConc, w.seats.conc[s] / concMax(w, s));
    // (a spell let go before its full charge gives some of its runes back as it is cast; any other gain is regrowth or a refill)
    const turned = w.seats.phase[s] !== this.phase, now = new Float64Array(N_EL), full = fullMask(w, s);
    this.phase = w.seats.phase[s];
    for (const id of ELEMENTS) {
      if (runeMax(w, s, id) <= 0) continue;
      const k = id - 1;
      now[k] = w.seats.runes[s * N_EL + k] + queuedOf(w, s, id);
      this.lowRunes[k] = Math.min(this.lowRunes[k], now[k]);
      if (this.had) {
        if (now[k] < 1 && this.had[k] >= 1) notes.push(`${DRY}${elementName(id)}`);
        const gone = this.had[k] - now[k] + this.grows[k];
        const most = runeMax(w, s, id), spare = !turned && this.had[k] > most + PAID && Math.abs(now[k] - most) < PAID; // (runes that came back behind the queue, gone with a cancel or the fight's end)
        if ((gone > PAID && !spare) || (turned && gone < -PAID)) this.spent[k] += gone;
      }
      this.grows[k] = Math.min(runeRate(w, s, id, full) / SIM_HZ, Math.max(0, poolCap(w, s, id) - w.seats.runes[s * N_EL + k]));
    }
    this.had = now;
    return notes;
  }

  /** Something that happened. `foe`: what was hit is an enemy. `arch`: the kind of enemy that did it, 0 if none. */
  take(e: SimEvent, foe: boolean, arch = 0, line?: FightLine): void {
    const s = this.seat, amount = e.amount ?? 0;
    if (e.kind === 'cast' && e.who === s) {
      const name = e.text ?? '?';
      let use = this.spells.get(name);
      if (!use) this.spells.set(name, use = { name, casts: 0, damage: 0 });
      use.casts++; this.latest = use; this.byLook.set(e.look ?? 0, use);
    } else if (e.kind === 'hit' && amount > 0 && e.who === s) {
      const by = e.src === s || e.ev === EV.openPrice ? 'own' : e.src === -1 ? 'other' : e.src !== undefined && e.src < MAX_SEATS && arch !== ARCH.rival ? 'friends' : 'enemies';
      this.hurt[by] += amount;
      const kind = arch && by !== 'own' ? kindName(arch) : by === 'enemies' ? 'enemies' : '';
      if (kind && by === 'enemies') this.hurtBy[kind] = (this.hurtBy[kind] ?? 0) + amount;
      line?.took(e.tick, s, kind || FROM[by], amount);
    } else if (e.kind === 'hit' && amount > 0 && e.src === s && foe) { this.used(e.look ?? 0).damage += amount; line?.dealt(e.tick, s, amount); }
  }

  private used(look: number): SpellUse {
    const use = this.byLook.get(look) ?? this.latest;
    if (use) return use;
    const before = { name: 'something cast before', casts: 0, damage: 0 };
    this.spells.set(before.name, before);
    return this.latest = before;
  }

  report(): PlayerFight {
    const secs = this.ticks / SIM_HZ, spells = [...this.spells.values()].sort((p, q) => q.damage - p.damage || q.casts - p.casts);
    const damage = spells.reduce((n, u) => n + u.damage, 0), runesBy: Record<string, number> = {}, lowRunes: Record<string, number> = {};
    let runes = 0;
    for (const id of ELEMENTS) {
      const n = Math.max(0, this.spent[id - 1]);
      runes += n;
      if (n >= 0.5) runesBy[elementName(id)] = one(n);
      if (this.lowRunes[id - 1] < Infinity) lowRunes[elementName(id)] = one(this.lowRunes[id - 1]);
    }
    return {
      player: this.seat + 1, secs: one(secs), lowHealth: this.lowHealth, lowConcentration: this.lowConc < Infinity ? this.lowConc : null, lowRunes,
      casts: spells.reduce((n, u) => n + u.casts, 0), runes: one(runes), runesBy,
      damage: Math.round(damage), dps: one(damage / Math.max(1, secs)), regained: Math.round(this.regained),
      hurt: { enemies: Math.round(this.hurt.enemies), own: Math.round(this.hurt.own), friends: Math.round(this.hurt.friends), other: Math.round(this.hurt.other) },
      hurtBy: Object.fromEntries(Object.entries(this.hurtBy).sort((p, q) => q[1] - p[1]).map(([k, n]) => [k, Math.round(n)])),
      spells: spells.map((u) => ({ ...u, damage: Math.round(u.damage) })),
    };
  }
}

/** Did they take any part? A friend who left stays in the world as an idle wizard. */
const took = (p: PlayerFight): boolean => p.casts + p.damage + p.runes + p.hurt.enemies + p.hurt.own + p.hurt.friends + p.hurt.other > 0;

/** One player's fight in a line or two. */
export function playerText(p: PlayerFight): string {
  const low = Object.entries(p.lowRunes).filter(([el]) => p.runesBy[el]), dry = low.filter(([, n]) => n < 1).map(([el]) => el), least = low.sort((a, b) => a[1] - b[1])[0];
  const runes = dry.length ? `ran out of ${dry.join(', ')}` : least ? `never ran out of runes (fewest: ${Math.floor(least[1])} ${least[0]})` : 'spent no runes';
  const by = Object.entries(p.runesBy).sort((a, b) => b[1] - a[1]).map(([el, n]) => `${el} ${Math.round(n)}`).join(', ');
  const kinds = Object.entries(p.hurtBy), hurt = (Object.keys(FROM) as (keyof typeof FROM)[]).filter((k) => p.hurt[k] > 0).map((k) => `${p.hurt[k]} from ${FROM[k]}${k === 'enemies' && kinds.length ? ` (${kinds.map(([kind, n]) => `${kind} ${n}`).join(', ')})` : ''}`).join(', ');
  const spells = p.spells.slice(0, NAMED).map((u) => `${u.name} x${u.casts}${u.damage ? ` ${u.damage}` : ''}`).join(', ');
  const conc = p.lowConcentration === null ? '' : p.lowConcentration > 0.995 ? ', Concentration unused' : `, lowest Concentration ${pct(p.lowConcentration)}`;
  return `Player ${p.player}: lowest health ${pct(p.lowHealth)}${conc}, ${runes}. `
    + `Took ${hurt || 'no damage'}${p.regained ? `; got ${p.regained} back` : ''}. Dealt ${p.damage} (${p.dps} a second) in ${p.casts} casts and ${Math.round(p.runes)} runes${by ? ` (${by})` : ''}${spells ? `. Most: ${spells}` : ''}`;
}

/** Outside a fight the count starts over this often, s, and one before is kept: a fight begins with the spell that began it. */
const LEAD = 3;
/** Ticks an event waits before it is counted: in a match a friend's spell can come late, and rollback plays those ticks again. */
const LATE = 60;
interface Tick { tick: number; events: { e: SimEvent; foe: boolean; arch: number }[] }

/** Every player's tally of the fight going on, or of the last few seconds while there is none. */
export class FightTally {
  private now = this.fresh();
  private next = this.fresh();
  private foe = new Uint8Array(MAX_BODIES);
  /** What each body was before the step: an archer may be gone when their arrow lands. */
  private arch = new Uint8Array(MAX_BODIES);
  /** How this try has unfolded, and the last one that is over. */
  private line: FightLine | null = null;
  private waits: Tick[] = [];
  /** The last tick seen, and the last whose events are counted (or dropped with a try that is over). */
  private seen = -1;
  private counted = -1;
  private on = false;

  private fresh(): PlayerTally[] { return Array.from({ length: MAX_SEATS }, (_, s) => new PlayerTally(s)); }

  /** What happened in the step just made, in place of what was seen of that tick before. */
  note(w: World): void {
    const tick = w.clock[0], enemy = (i: number): boolean => i >= 0 && i < MAX_BODIES && w.bodies.kind[i] === KIND.enemy && !standsBy(w.bodies.arch[i]);
    // (a body that died in this step may be gone: what it was before counts)
    const events = w.events.filter((e) => e.kind === 'cast' || e.kind === 'hit' || e.ev === EV.death).map((e) => { const by = e.by ?? e.src ?? -1; return { e: { ...e }, foe: enemy(e.who) || !!this.foe[e.who], arch: by >= MAX_SEATS || isRival(w, by) ? this.arch[by] || w.bodies.arch[by] : 0 }; });
    if (tick <= this.counted) return;
    this.seen = Math.max(this.seen, tick);
    const at = this.waits.findIndex((x) => x.tick === tick);
    if (at >= 0) this.waits[at] = { tick, events }; else this.waits.push({ tick, events });
  }

  private count(until: number): void {
    this.counted = Math.max(this.counted, until);
    while (this.waits.length && this.waits[0].tick <= until) for (const { e, foe, arch } of this.waits.shift()!.events) {
      if (e.ev === EV.death) { if (foe) this.line?.died(e.tick, e.look ?? 0); continue; }
      for (let s = 0; s < MAX_SEATS; s++) { this.now[s].take(e, foe, arch, this.line ?? undefined); if (!this.on) this.next[s].take(e, foe, arch); }
    }
  }

  /** After a step. `fight`: one is on. */
  step(w: World, fight: boolean): void {
    if (!fight && this.on) this.reset();
    else if (!fight && w.clock[0] % (LEAD * SIM_HZ) === 0) { this.now = this.next; this.next = this.fresh(); }
    this.on = fight;
    if (fight) this.line ??= new FightLine(w.clock[0]);
    this.note(w);
    this.count(w.clock[0] - LATE);
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) {
      const notes = this.now[s].look(w);
      if (fight) this.line!.stands(w.clock[0], s, Math.max(0, w.bodies.hp[s]) / w.bodies.maxHp[s], notes); else this.next[s].look(w);
    }
    // (a body that is gone keeps what it was: rollback may play the tick it died in again)
    for (let i = 0; i < MAX_BODIES; i++) if (w.bodies.kind[i] !== KIND.none) { this.arch[i] = w.bodies.arch[i]; this.foe[i] = w.bodies.kind[i] === KIND.enemy && !standsBy(w.bodies.arch[i]) ? 1 : 0; }
  }

  /** Something in the fight that is no player's doing alone (fight-line.ts). */
  mark(w: World, what: string): void { this.line?.mark(w.clock[0], what); }

  /** Counts from nothing. */
  reset(): void { this.now = this.fresh(); this.next = this.fresh(); this.waits = []; this.counted = this.seen; this.line = null; }

  /** How the try going on has unfolded, or null with none. `end`: it is over, so the last second counts too. */
  unfolded(w: World, end = false): string | null { if (end) this.count(w.clock[0]); return this.line?.text() ?? null; }

  /** How it has gone so far for everybody here, but for the last second (LATE). */
  report(w: World): PlayerFight[] {
    const all = this.now.filter((t) => w.seats.active[t.seat]).map((t) => t.report());
    return all.some(took) ? all.filter(took) : all;
  }

  /** The same at the end of a try: the next one is counted from nothing. */
  done(w: World): PlayerFight[] { this.count(w.clock[0]); const out = this.report(w); this.reset(); return out; }
}
