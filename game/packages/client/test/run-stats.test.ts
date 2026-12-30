import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import {
  ARCH, BTN, EL, KIND, MAX_SEATS, NO_INPUT, botInput, createWorld, elementId, hashWorld, newBotMemory, quantize, spawnEnemy, step,
  type PlayerInput, type Tally, type World,
} from '@wizard-sim/sim';
import { RunStats } from '../src/run-stats';

/** Two wizards 3 u apart in an empty place, with the count listening. */
function pair(): { w: World; run: RunStats } {
  const w = createWorld(7, 2, { dummies: false }), b = w.bodies, run = new RunStats();
  b.x[0] = 0; b.y[0] = 0; b.x[1] = 3; b.y[1] = 0;
  w.mode = { ...w.mode, shaping: undefined };
  w.tally = run;
  return { w, run };
}
/** Seat 0 casts `els` with `buttons` held for `hold` ticks, its cursor on seat `on`; then it all plays out. */
function cast(w: World, run: RunStats, els: readonly Element[], buttons: number, on = 1, hold = 1, after = 90): void {
  const b = w.bodies, act = (over: Partial<PlayerInput>): void => {
    step(w, [quantize({ ...NO_INPUT, aimX: (b.x[on] - b.x[0]) * 32, aimY: (b.y[on] - b.y[0]) * 32, ...over }), NO_INPUT]);
    run.after(w);
  };
  for (const e of els) act({ press0: elementId(e) });
  for (let k = 0; k < hold; k++) act({ buttons });
  for (let k = 0; k < after; k++) act({});
}

/** Whether what is told of each body adds up to what its health did, tick by tick. */
class Ledger implements Tally {
  private told = new Map<number, number>();
  harmed = 0; healed = 0;
  cast(): void {} runes(): void {} held(): void {}
  harm(_w: World, t: number, _s: number, n: number): void { this.told.set(t, (this.told.get(t) ?? 0) - n); this.harmed += n; }
  heal(_w: World, t: number, _s: number, n: number): void { this.told.set(t, (this.told.get(t) ?? 0) + n); this.healed += n; }
  /** Steps `w`, and gives the health that moved unsaid, by body. */
  unsaid(w: World, inputs: PlayerInput[]): string[] {
    const b = w.bodies, hp = [...b.hp], max = [...b.maxHp], kind = [...b.kind], down = [...b.downed], out: string[] = [];
    this.told.clear();
    step(w, inputs);
    for (let i = 0; i < kind.length; i++) {
      if ((kind[i] !== KIND.wizard && kind[i] !== KIND.enemy) || kind[i] !== b.kind[i] || max[i] !== b.maxHp[i] || down[i] || b.downed[i] || b.hp[i] <= 0) continue;
      if (kind[i] === KIND.wizard && b.hp[i] === b.maxHp[i]) continue; // (fell and is back on their feet within the tick, as in every room without a fight's rules)
      const d = b.hp[i] - hp[i] - (this.told.get(i) ?? 0);
      if (Math.abs(d) > 1e-6) out.push(`body ${i} (${b.kind[i] === KIND.wizard ? 'wizard' : b.arch[i]}) at ${w.clock[0]}: ${d}`);
    }
    return out;
  }
}

describe("a run's statistics", () => {
  it('are told of every bit of health that moves, and change nothing by listening', () => {
    const bots = [newBotMemory(), newBotMemory()], led = new Ledger(), unsaid: string[] = [];
    const foes = [ARCH.swarmer, ARCH.caster, ARCH.brute, ARCH.shieldbearer, ARCH.grabber, ARCH.shaman, ARCH.swarmer, ARCH.caster];
    const fight = (): World => { const w = createWorld(5, 2, { dummies: false }); foes.forEach((a, k) => spawnEnemy(w, a, 8 * Math.cos(k), 8 * Math.sin(k))); return w; };
    const w = fight(), quiet = fight();
    w.tally = led;
    for (let k = 0; k < 3600; k++) {
      const inputs = Array.from({ length: MAX_SEATS }, (_, p) => (p < 2 ? botInput(w, p, bots[p]) : NO_INPUT));
      unsaid.push(...led.unsaid(w, inputs));
      step(quiet, inputs);
    }
    expect(unsaid).toEqual([]);
    expect(led.harmed).toBeGreaterThan(200);
    expect(hashWorld(w)).toBe(hashWorld(quiet));
  });

  it('lead damage and kills back to the spell and its runes', () => {
    const { w, run } = pair();
    for (const y of [-1, 0, 1]) spawnEnemy(w, ARCH.swarmer, 2.5, y);
    w.bodies.x[1] = 40; // (out of the way)
    const hp = (): number => [...w.bodies.hp].reduce((n, h, i) => n + (w.bodies.kind[i] === KIND.enemy ? Math.max(0, h) : 0), 0), had = hp();
    cast(w, run, ['fire', 'fire', 'fire'], BTN.area | BTN.force, 1, 240);
    const s = run.end().seats[0]!, spell = Object.values(s.spells).find((x) => x.casts)!;
    expect(s.casts).toBe(1);
    expect(spell.runes).toBeGreaterThan(3); // (held on, it costs more than it began with)
    expect(s.elements[EL.fire]).toBeCloseTo(spell.runes);
    expect(spell.damage).toBeGreaterThan(0);
    expect(s.damage).toBeCloseTo(had - hp(), 3);
    expect(s.damage).toBeCloseTo(spell.damage + (s.spells.Staff?.damage ?? 0)); // (the one who came close got a shove)
    expect(s.kills).toBe(spell.kills);
    expect(spell.bodies).toBe(3);
    expect(s.crowd).toBeCloseTo(spell.damage);
  });

  it('keep healing a friend, yourself and hurting a friend apart', () => {
    const { w, run } = pair(), b = w.bodies;
    b.hp[0] = b.hp[1] = 40;
    cast(w, run, ['life'], BTN.self, 0);
    cast(w, run, ['sigil', 'life'], BTN.self, 0);
    const own = b.hp[0] - 40;
    cast(w, run, ['life'], BTN.force, 1, 60);
    cast(w, run, ['sigil', 'life'], BTN.self, 1); // (theirs to wear, and yours to be thanked for)
    const friend = b.hp[1] - 40;
    let s = run.data.seats[0]!;
    expect(s.healed[0]).toBeGreaterThanOrEqual(own - 1e-6);
    expect(s.spells.Heal.heal).toBeGreaterThan(0);
    expect(s.spells.Regeneration.heal).toBeGreaterThan(0);
    expect(friend).toBeGreaterThan(0);
    expect(s.healed[1]).toBeCloseTo(friend, 3);
    expect(run.data.seats[1]!.healed).toEqual([0, 0, 0, 0]);
    const was = b.hp[1], mended = s.healed[1];
    cast(w, run, ['fire'], BTN.force, 1, 60);
    s = run.data.seats[1]!;
    expect(s.fromFriends[0]).toBeGreaterThan(0);
    expect(s.fromFriends[0]).toBeCloseTo(was - b.hp[1] + run.data.seats[0]!.healed[1] - mended, 3); // (the aura goes on)
    expect(s.taken).toBe(0);
  });
});
