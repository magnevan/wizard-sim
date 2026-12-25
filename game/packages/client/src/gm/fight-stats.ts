/**
 * How hard one fight was for one player, and what they did in it, for the game master's news and log. Pure, and only looks:
 * add() once after every step, with that step's events.
 *
 * Runes are counted by what leaves the player, pool and queue together: a queued rune is still theirs, a cancelled one comes
 * back, and what a held beam or a turret takes counts. A hit belongs to the last spell of its element, or else to the last spell.
 * why: code/2026-12-25-live-game-master
 */
import { ARCH, EV, KEYED_EL, KIND, MAX_BODIES, MAX_SEATS, N_EL, SIM_HZ, concMax, elementName, queuedOf, runeMax, type World } from '@wizard-sim/sim';

export interface SpellUse { name: string; casts: number; damage: number }
/** Shares are 0 to 1; damage and healing are points of health. */
export interface PlayerFight {
  player: number; secs: number;
  /** The lowest each got: health and Concentration as shares, runes per element. */
  lowHealth: number; lowConcentration: number | null; lowRunes: Record<string, number>;
  casts: number; runes: number; runesBy: Record<string, number>;
  damage: number; dps: number; healed: number;
  hurt: { enemies: number; own: number; friends: number; other: number };
  spells: SpellUse[];
}

const ELEMENTS = Array.from({ length: KEYED_EL }, (_, k) => k + 1);
/** Spells named in the news: those that did most. */
const NAMED = 4;
const one = (v: number): number => Math.round(v * 10) / 10;
const pct = (v: number): string => `${Math.round(v * 100)}%`;

export class PlayerTally {
  private lowHealth = 1;
  private lowConc = Infinity;
  private lowRunes = new Float64Array(N_EL).fill(Infinity);
  private had: Float64Array | null = null;
  private spent = new Float64Array(N_EL);
  private spells = new Map<string, SpellUse>();
  private byLook = new Map<number, SpellUse>();
  private latest: SpellUse | null = null;
  private healed = 0;
  private hurt = { enemies: 0, own: 0, friends: 0, other: 0 };

  constructor(readonly seat: number) {}

  /** `foe`: bodies that were enemies before the step (one that died in it may be gone). */
  add(w: World, foe: Uint8Array): void {
    const b = w.bodies, s = this.seat;
    this.lowHealth = Math.min(this.lowHealth, Math.max(0, b.hp[s]) / b.maxHp[s]);
    if (concMax(w, s) > 0) this.lowConc = Math.min(this.lowConc, w.seats.conc[s] / concMax(w, s));
    let cast = false;
    for (const e of w.events) {
      const amount = e.amount ?? 0;
      if (e.kind === 'cast' && e.who === s) {
        cast = true;
        const name = e.text ?? '?';
        let use = this.spells.get(name);
        if (!use) this.spells.set(name, use = { name, casts: 0, damage: 0 });
        use.casts++; this.latest = use; this.byLook.set(e.look ?? 0, use);
      } else if (e.kind === 'heal' && e.src === s) this.healed += amount;
      else if (e.kind === 'hit' && amount > 0) {
        if (e.who === s) {
          const by = e.src === s || e.ev === EV.openPrice ? 'own' : e.src === -1 ? 'other' : e.src !== undefined && e.src < MAX_SEATS ? 'friends' : 'enemies';
          this.hurt[by] += amount;
        } else if (e.src === s && e.who >= 0 && foe[e.who]) this.used(e.look ?? 0).damage += amount;
      }
    }
    const now = new Float64Array(N_EL);
    for (const id of ELEMENTS) {
      if (runeMax(w, s, id) <= 0) continue;
      const pool = w.seats.runes[s * N_EL + id - 1], k = id - 1;
      this.lowRunes[k] = Math.min(this.lowRunes[k], pool);
      now[k] = pool + queuedOf(w, s, id);
      if (!this.had) continue;
      const gone = this.had[k] - now[k];
      // (a spell let go before its full charge gives some runes back as it is cast; any other gain is regrowth or a refill)
      if (gone > 0 || cast) this.spent[k] += gone;
    }
    this.had = now;
  }

  private used(look: number): SpellUse {
    const use = this.byLook.get(look) ?? this.latest;
    if (use) return use;
    const before = { name: 'something cast before', casts: 0, damage: 0 };
    this.spells.set(before.name, before);
    return this.latest = before;
  }

  report(ticks: number): PlayerFight {
    const secs = ticks / SIM_HZ, spells = [...this.spells.values()].sort((p, q) => q.damage - p.damage || q.casts - p.casts);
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
      damage: Math.round(damage), dps: one(damage / Math.max(1, secs)), healed: Math.round(this.healed),
      hurt: { enemies: Math.round(this.hurt.enemies), own: Math.round(this.hurt.own), friends: Math.round(this.hurt.friends), other: Math.round(this.hurt.other) },
      spells: spells.map((u) => ({ ...u, damage: Math.round(u.damage) })),
    };
  }
}

/** One player's fight in a line or two. */
export function playerText(p: PlayerFight): string {
  const low = Object.entries(p.lowRunes), dry = low.filter(([, n]) => n < 1).map(([el]) => el), least = low.sort((a, b) => a[1] - b[1])[0];
  const runes = dry.length ? `ran out of ${dry.join(', ')}` : least ? `fewest runes left: ${Math.floor(least[1])} ${least[0]}` : 'no runes';
  const by = Object.entries(p.runesBy).sort((a, b) => b[1] - a[1]).map(([el, n]) => `${el} ${Math.round(n)}`).join(', ');
  const hurt = ([['enemies', p.hurt.enemies], ['own spells', p.hurt.own], ['friends', p.hurt.friends], ['the ground or fire', p.hurt.other]] as const).filter(([, n]) => n > 0).map(([who, n]) => `${n} from ${who}`).join(', ');
  const spells = p.spells.slice(0, NAMED).map((u) => `${u.name} x${u.casts}${u.damage ? ` ${u.damage}` : ''}`).join(', ');
  return `Player ${p.player}: lowest health ${pct(p.lowHealth)}${p.lowConcentration === null ? '' : p.lowConcentration > 0.995 ? ', Concentration unused' : `, lowest Concentration ${pct(p.lowConcentration)}`}, ${runes}. `
    + `Took ${hurt || 'no damage'}${p.healed ? `; healed ${p.healed}` : ''}. Dealt ${p.damage} (${p.dps} a second) in ${p.casts} casts and ${Math.round(p.runes)} runes${by ? ` (${by})` : ''}${spells ? `. Most: ${spells}` : ''}`;
}

/** s of play before a fight that belong to it: the spell that began it. */
const LEAD = 3;

/** Every player's tally of the fight going on, or of the last few seconds while there is none. */
export class FightTally {
  private now = this.fresh();
  private next = this.fresh();
  private foe = new Uint8Array(MAX_BODIES);
  private ticks = 0;
  private on = false;

  private fresh(): PlayerTally[] { return Array.from({ length: MAX_SEATS }, (_, s) => new PlayerTally(s)); }

  /** After a step. `fight`: one is on. */
  step(w: World, fight: boolean): void {
    if (fight && !this.on) this.ticks = 0;
    else if (!fight && this.on) this.reset();
    else if (!fight && w.clock[0] % (LEAD * SIM_HZ) === 0) { this.now = this.next; this.next = this.fresh(); }
    this.on = fight;
    if (fight) this.ticks++;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { this.now[s].add(w, this.foe); if (!fight) this.next[s].add(w, this.foe); }
    for (let i = 0; i < MAX_BODIES; i++) this.foe[i] = w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] !== ARCH.lamp ? 1 : 0;
  }

  reset(): void { this.now = this.fresh(); this.next = this.fresh(); this.ticks = 0; }

  /** How it has gone so far for everybody here. */
  report(w: World): PlayerFight[] { return this.now.filter((t) => w.seats.active[t.seat]).map((t) => t.report(this.ticks)); }

  /** The same at the end of a try: the next one is counted from nothing. */
  done(w: World): PlayerFight[] { const out = this.report(w); this.reset(); return out; }
}
