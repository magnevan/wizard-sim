import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import {
  ARCH, BTN, EL, KIND, MAX_SEATS, NO_INPUT, botInput, createWorld, elementId, hashWorld, newBotMemory, quantize, restore, snapshot, spawnEnemy, step, tickOf,
  type PlayerInput, type Tally, type World,
} from '@wizard-sim/sim';
import { RunStats } from '../src/run-stats';
import { friendlyFire } from '../../sim/test/friendly-fire';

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
  cast(): void {} runes(): void {} held(): void {} moved(): void {}
  harm(_w: World, t: number, _s: number, n: number): void { this.told.set(t, (this.told.get(t) ?? 0) - n); this.harmed += n; }
  heal(_w: World, t: number, _s: number, n: number): void { this.told.set(t, (this.told.get(t) ?? 0) + n); this.healed += n; }
  /** Steps `w`, and gives the health that moved unsaid, by body. */
  unsaid(w: World, inputs: PlayerInput[]): string[] {
    const b = w.bodies, hp = [...b.hp], max = [...b.maxHp], kind = [...b.kind], down = [...b.downed], out: string[] = [];
    this.told.clear();
    step(w, inputs);
    for (let i = 0; i < kind.length; i++) {
      if ((kind[i] !== KIND.wizard && kind[i] !== KIND.enemy) || kind[i] !== b.kind[i] || max[i] !== b.maxHp[i] || down[i] || b.downed[i]) continue;
      if (b.hp[i] <= 0) { if (hp[i] + (this.told.get(i) ?? 0) > 1e-6) out.push(`body ${i} died with ${hp[i] + (this.told.get(i) ?? 0)} left`); continue; }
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
    expect(led.healed).toBeGreaterThan(0);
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
    expect(spell.mixes).toEqual({ [[EL.fire, EL.fire, EL.fire].join('+')]: 1 });
    expect(spell.runes).toBeGreaterThan(3); // (held on, it costs more than it began with)
    expect(s.elements[EL.fire]).toBeCloseTo(spell.runes);
    expect(spell.damage).toBeGreaterThan(0);
    expect(s.damage).toBeCloseTo(had - hp(), 3);
    expect(s.damage).toBeCloseTo(spell.damage + (s.spells.Staff?.damage ?? 0)); // (the one who came close got a shove)
    expect(s.kills).toBe(spell.kills);
    expect(spell.bodies).toBe(3);
    expect(s.crowd).toBeCloseTo(spell.damage);
  });

  it('keep healing a friend, yourself and hurting a friend apart', () => { friendlyFire();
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

  it('count what a ward keeps off as damage, whatever the ward pays for it', () => { friendlyFire();
    const held = (ward: boolean): { run: RunStats; lost: number } => {
      const { w, run } = pair(), b = w.bodies;
      if (ward) { w.seats.conc[1] = 100; step(w, [NO_INPUT, quantize({ ...NO_INPUT, press0: elementId('shield') })]); for (let k = 0; k < 40; k++) step(w, [NO_INPUT, quantize({ ...NO_INPUT, buttons: k ? 0 : BTN.self })]); }
      const was = b.hp[1];
      cast(w, run, ['cold'], BTN.force, 1, 30, 30);
      return { run, lost: was - b.hp[1] };
    };
    const bare = held(false), warded = held(true);
    expect(warded.lost).toBeLessThan(bare.lost);
    expect(warded.run.data.seats[1]!.heldFor[1]).toBeCloseTo(bare.lost - warded.lost, 1);
  });

  it('put a turret\'s runes on the turret, whatever was cast since', () => {
    const { w, run } = pair();
    w.bodies.x[1] = 40;
    cast(w, run, ['sigil', 'fire'], BTN.force, 1, 1, 30);
    const at = Object.values(run.data.seats[0]!.spells).find((x) => x.shape === 'turret');
    expect(at).toBeDefined();
    const began = at!.runes;
    spawnEnemy(w, ARCH.brute, 4, 0);
    cast(w, run, ['life'], BTN.self, 0, 1, 300);
    expect(at!.runes).toBeGreaterThan(began);
    expect(run.data.seats[0]!.spells.Heal.runes).toBe(1);
  });

  it('take a sword drawn long before the fight into it, once it hits', () => {
    const { w, run } = pair();
    w.bodies.x[1] = 40;
    cast(w, run, ['sigil', 'fire'], BTN.weapon, 1, 1, 420);
    const s = run.data.seats[0]!, at = Object.values(s.spells).find((x) => x.shape === 'weapon')!;
    expect(at.fought).toBe(0);
    spawnEnemy(w, ARCH.brute, 1.6, 0);
    cast(w, run, [], BTN.force, 1, 1, 60);
    expect(at.damage).toBeGreaterThan(0);
    expect([at.fought, s.foughtWith[EL.fire]]).toEqual([1, 1]);
  });

  it('tell casts in a fight from casts between fights', () => {
    const { w, run } = pair();
    w.bodies.x[1] = 40;
    cast(w, run, ['life'], BTN.self, 0, 1, 600);
    spawnEnemy(w, ARCH.brute, 2.5, 0);
    cast(w, run, ['fire'], BTN.force, 1, 30, 30);
    cast(w, run, ['life'], BTN.self, 0);
    const s = run.data.seats[0]!;
    expect([s.spells.Heal.casts, s.spells.Heal.fought]).toEqual([2, 1]);
    expect(Object.values(s.spells).find((x) => x.damage > 0)!.fought).toBe(1);
    expect(s.foughtWith[EL.life]).toBe(1);
  });

  it('tell each kind of protection apart, and a blow it saved you from', () => {
    const { w, run } = pair(), b = w.bodies;
    b.x[1] = 40;
    spawnEnemy(w, ARCH.brute, 1.6, 0);
    const wait = (n: number): void => { for (let k = 0; k < n; k++) { step(w, [NO_INPUT, NO_INPUT]); run.after(w); } };
    cast(w, run, ['shield', 'earth'], BTN.self, 0, 1, 40);
    b.hp[0] = 25;
    for (let k = 0; k < 600 && !run.data.seats[0]!.saves; k++) wait(1);
    const me = run.data.seats[0]!;
    expect(me.kept.stone!.amount).toBeGreaterThan(5);
    expect(me.kept.stone!.bestFrom).toBe(ARCH.brute);
    expect(me.keptOn).toBeCloseTo(me.kept.stone!.amount + (me.kept.ward?.amount ?? 0));
    expect(me.saves).toBe(1);
    expect(me.bestSave).toMatchObject({ how: 'stone', from: ARCH.brute, hp: 5.75 });
    expect(me.cover.stone).toBeGreaterThan(0);
    expect(me.cover.plain).toBe(0);
  });

  it('count what a wall of yours meets, and no harmless spell as an attack', () => {
    const { w, run } = pair(), b = w.bodies;
    b.x[1] = 40;
    cast(w, run, ['shield', 'earth'], BTN.area, 0, 1, 60); // (on yourself: a ring)
    spawnEnemy(w, ARCH.swarmer, 5, 0); spawnEnemy(w, ARCH.brute, -5, 0);
    for (let k = 0; k < 900; k++) { step(w, [NO_INPUT, NO_INPUT]); run.after(w); }
    const me = run.data.seats[0]!;
    expect(me.kept.wall!.blows).toBeGreaterThan(0);
    expect(me.kept.wall!.bestFrom).toBe(ARCH.brute);
    expect(me.keptOn).toBe(0); // (a wall meets it before anybody)
    expect(Object.values(me.spells).filter((x) => x.casts && x.hurts)).toEqual([]);
  });

  it('give a wall its own blows, not a Blink cast since, and none that a wizard dealt it', () => {
    const { w, run } = pair(), me = run.data.seats;
    w.bodies.x[1] = 40;
    cast(w, run, ['shield', 'earth'], BTN.area, 0, 1, 60);
    cast(w, run, ['shield', 'sigil'], BTN.self, 0, 1, 10);
    const wall = Object.values(me[0]!.spells).find((x) => x.shape === 'ring')!;
    run.held(w, -1, 0, 10, 'wall', 0);
    expect(wall.held).toBe(0);
    run.held(w, -1, 0, 10, 'wall', 20);
    expect(wall.held).toBe(10);
  });

  it('take a blow told an element at a time for one', () => {
    const { w, run } = pair();
    run.held(w, 0, 0, 1.5, 'element', 20); run.held(w, 0, 0, 1.5, 'element', 20);
    expect(run.data.seats[0]!.kept.element).toMatchObject({ amount: 3, blows: 1, best: 3 });
    run.after(w);
    run.held(w, 0, 0, 4, 'element', 20);
    expect(run.data.seats[0]!.kept.element).toMatchObject({ amount: 7, blows: 2, best: 4 });
  });

  it('know which spells can hurt', () => {
    const hurts = (keys: string[], button: number): [string, boolean][] => {
      const { w, run } = pair();
      cast(w, run, keys, button, 1, 1, 30);
      return Object.values(run.data.seats[0]!.spells).filter((x) => x.casts).map((x) => [x.shape, x.hurts]);
    };
    expect(hurts(['fire'], BTN.force)).toEqual([[expect.any(String), true]]);
    expect(hurts(['sigil', 'fire'], BTN.force)).toEqual([['turret', true]]);
    expect(hurts(['sigil', 'life', 'fire'], BTN.force)).toEqual([['turret', false]]);
    expect(hurts(['life'], BTN.force)).toEqual([[expect.any(String), false]]);
    expect(hurts(['shield'], BTN.self)).toEqual([['ward', false]]);
  });

  it('count a wall\'s coat as an attack once it has hurt somebody', () => {
    const { w, run } = pair();
    w.bodies.x[1] = 40;
    cast(w, run, ['shield', 'fire'], BTN.area, 0, 1, 60);
    const wall = Object.values(run.data.seats[0]!.spells).find((x) => x.shape === 'ring')!;
    expect(wall.hurts).toBe(false);
    spawnEnemy(w, ARCH.brute, 5, 0);
    for (let k = 0; k < 900 && !wall.hurts; k++) { step(w, [NO_INPUT, NO_INPUT]); run.after(w); }
    expect(wall.damage).toBeGreaterThan(0);
    expect(wall.hurts).toBe(true);
  });

  it('say what hit them with nothing in the way, and how long before a fall they were last covered', () => {
    const { w, run } = pair(), b = w.bodies, me = (): NonNullable<typeof run.data.seats[0]> => run.data.seats[0]!;
    b.x[1] = 40;
    spawnEnemy(w, ARCH.brute, 1.6, 0);
    const until = (done: () => boolean): void => { for (let k = 0; k < 900 && !done(); k++) { step(w, [NO_INPUT, NO_INPUT]); run.after(w); } };
    until(() => !!me()?.taken);
    expect(me().bareBy[ARCH.brute]).toBeCloseTo(me().taken);
    cast(w, run, ['shield'], BTN.self, 0, 1, 30);
    const open = me().bareBy[ARCH.brute];
    until(() => !!me().kept.ward);
    expect(me().kept.ward).toMatchObject({ blows: 1, bestFrom: ARCH.brute });
    expect(me().bareBy[ARCH.brute]).toBe(open);
    expect(me().cover.plain).toBeGreaterThan(0);
    b.hp[0] = 1;
    until(() => me().falls.length > 0);
    expect(me().falls[0]).toMatchObject({ arch: ARCH.brute, bare: 0 });
  });

  it('count the same when ticks are guessed, taken back and stepped again', () => {
    const { w } = pair(), other = pair().w, plain = new RunStats(), taped = new RunStats(true);
    for (const x of [w, other]) for (const y of [-1, 0, 1]) spawnEnemy(x, ARCH.brute, 2.5, y);
    other.tally = taped; w.tally = plain;
    const at = (k: number): PlayerInput[] => [quantize({ ...NO_INPUT, press0: k % 90 === 5 ? elementId('fire') : k % 200 === 60 ? elementId('shield') : 0, buttons: k % 90 > 20 && k % 90 < 60 ? BTN.force : k % 200 === 80 ? BTN.self : 0, aimX: 2.5, aimY: 0 }), NO_INPUT];
    for (let k = 0; k < 900; k += 5) {
      const back = snapshot(other);
      // (guesses: the other input, and a step too many)
      for (let j = 0; j < 7; j++) { taped.tickBegins(tickOf(other)); step(other, [NO_INPUT, at(k + j)[0]]); taped.after(other); }
      restore(other, back);
      for (let j = 0; j < 5; j++) {
        step(w, at(k + j)); plain.after(w);
        const t = tickOf(other);
        taped.tickBegins(t); step(other, at(k + j)); taped.after(other); taped.confirmed(t);
      }
    }
    expect(plain.data.seats[0]!.casts).toBeGreaterThan(3);
    expect(plain.data.seats[0]!.taken).toBeGreaterThan(0);
    expect(taped.data.ticks).toBe(900 - 60);
    taped.confirmed(tickOf(other) - 1, 0);
    expect(taped.end()).toEqual(plain.end());
  });
});
