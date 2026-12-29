import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import {
  BTN, DAMAGE, DISRUPT, EL, GEAR, KIND, NO_INPUT, N_EL, PHASE, SHAPES, STATUS, STRUCT, T, WARD, compile, createWorld, elementId, imbueReach, quantize, step, type PlayerInput, type World,
} from '../src';
import { applyHit, type HitOpts } from '../src/hit';

const HP = 100000;

/** One wizard at (0, 0) and a still body at each of `at`; tick() steps with the aim at `aim`. */
function range(at: readonly (readonly [number, number])[], aim = at[0]) {
  const w = createWorld(1, 1, { dummies: false }), b = w.bodies;
  b.x[0] = b.y[0] = 0;
  at.forEach(([x, y], k) => { const i = 4 + k; b.kind[i] = KIND.dummy; b.team[i] = 2; b.x[i] = x; b.y[i] = y; b.r[i] = 0.4; b.hp[i] = b.maxHp[i] = HP; });
  const tick = (over: Partial<PlayerInput> = {}, n = 1, to: readonly [number, number] = aim) => {
    for (let k = 0; k < n; k++) step(w, [quantize({ ...NO_INPUT, aimX: (to[0] - b.x[0]) * 32, aimY: (to[1] - b.y[0]) * 32, ...over }), NO_INPUT, NO_INPUT, NO_INPUT]);
  };
  const queue = (els: readonly Element[]) => { w.seats.runes.fill(9); for (const e of els) tick({ press0: elementId(e) }); };
  return { w, b, tick, queue, lost: (k = 0) => HP - b.hp[4 + k] };
}

type Form = 'held' | 'tap' | 'rock' | 'ring' | 'burst' | 'placed';
/** All a spell takes off one still body, its burn and what it leaves on the ground included; a held one runs its free 2.5 s. */
function total(els: readonly Element[], form: Form): number {
  const near = form === 'ring' || form === 'burst', { w, tick, queue, lost } = range([[near ? 1.8 : 4, 0]]);
  const aim: readonly [number, number] | undefined = form === 'ring' ? [0, 0] : form === 'burst' ? [3, 0] : undefined; // (a burst aimed nearer than SHAPES.selfBurst is the ring)
  queue(els);
  if (form === 'held') {
    for (let k = 0; k < 60 && w.seats.phase[0] !== PHASE.channel; k++) tick({ buttons: BTN.force });
    tick({ buttons: BTN.force }, T(2.5) - 1);
  } else if (form === 'tap') tick({ buttons: BTN.force });
  else if (form === 'rock') tick({ buttons: BTN.force }, 90);
  else if (form === 'placed') tick({ buttons: BTN.area });
  else tick({ buttons: BTN.weapon }, els.includes('arcane') ? 90 : 1, aim);
  tick({}, 1, aim);
  let most = 0;
  for (let k = 0; k < T(form === 'placed' ? 20 : 6); k++) { tick(); most = Math.max(most, lost()); } // a dummy left alone heals up
  return most;
}
const times = (n: number, ...els: Element[]): Element[] => Array.from({ length: n }, () => els).flat();

describe('what each element does in each form', () => {
  // The table the user reviewed, in damage to one still body. A held spell counts its free 2.5 s, burn tail included. why: design/2026-12-23-element-times-form
  const rows: [Element[], Form, one: number, four: number][] = [
    [['fire'], 'held', 51.2, 235.6], [['fire'], 'ring', 33, 151.8], [['fire'], 'burst', 26.4, 121.4], [['fire'], 'placed', 56.2, 258.4],
    [['lightning'], 'held', 42, 193.2], [['lightning'], 'ring', 20, 92], [['lightning'], 'burst', 16, 73.6], [['lightning'], 'placed', 16, 73.6],
    [['arcane'], 'held', 40.2, 185.1], [['arcane'], 'ring', 20.3, 93.2], [['arcane'], 'burst', 15.2, 69.9], [['arcane'], 'placed', 16.2, 74.5],
    [['earth'], 'tap', 14, 64.4], [['earth'], 'rock', 32, 147.2], [['earth'], 'ring', 20, 92], [['earth'], 'burst', 16, 73.6], [['earth'], 'placed', 18, 82.8],
    [['cold'], 'held', 15.5, 71.4], [['cold'], 'ring', 10, 46], [['cold'], 'burst', 8, 36.8], [['cold'], 'placed', 22.5, 103.5],
    [['water'], 'held', 12.4, 57.1], [['water'], 'ring', 8, 36.8], [['water'], 'burst', 6.4, 29.4], [['water'], 'placed', 2, 9.2],
    [['water', 'cold'], 'ring', 48, 220.8], [['water', 'cold'], 'burst', 38.4, 176.6],
  ];
  it.each(rows)('%s, %s: %d for one and %d for four', (els, form, one, four) => {
    expect(Math.abs(total(els, form) - one)).toBeLessThan(0.1);
    expect(Math.abs(total(times(4, ...els), form) - four)).toBeLessThan(0.2);
  });

  it('a mix counts each element by its own rune, and the form counts for all of it', () => {
    expect(total(['earth', 'fire'], 'rock')).toBeCloseTo(SHAPES.rockFull * (DAMAGE.earth + DAMAGE.fire * (1 + STATUS.burnShareFire)), 1);
    expect(total(['water', 'fire'], 'ring')).toBeCloseTo(SHAPES.ringPower * (DAMAGE.water + DAMAGE.fire * (1 + STATUS.burnShareFire * STATUS.scaldShare)), 1);
  });

  it('a tapped Arcane ring is weak, and a burst never reaches past its cap', () => {
    const { w, tick, queue, lost } = range([[1.8, 0]]);
    queue(['arcane']);
    tick({ buttons: BTN.weapon }, 1, [0, 0]); tick({}, 1, [0, 0]); tick({}, 40);
    expect(w.seats.castCharge[0]).toBeLessThan(0.1);
    expect(lost()).toBeCloseTo(DAMAGE.arcane * SHAPES.arcaneTap, 0);
    for (const els of [times(5, 'earth'), times(5, 'fire'), times(5, 'lightning')]) expect(imbueReach(compile(els, 'conjure'), 1)).toBe(SHAPES.imbueReachMax);
  });
});

describe('what a spell leaves standing', () => {
  /** All a cast's orbs, or an aura's whole time, take off one still body beside you, burn tail included. */
  const made = (els: readonly Element[], button: number, secs: number): number => {
    const { tick, queue, lost } = range([[1.8, 0]]);
    queue(['sigil', ...els]);
    tick({ buttons: button }, 1, [0, 0]);
    let most = 0;
    for (let k = 0; k < T(secs); k++) { tick({}, 1, [0, 0]); most = Math.max(most, lost()); }
    return most;
  };
  const fire = DAMAGE.fire * (1 + STATUS.burnShareFire), four = 1 + 3 * 1.2;
  // why: design/2026-12-23-orbs-and-auras-on-the-baseline
  it.each([['water', DAMAGE.water], ['cold', DAMAGE.cold], ['lightning', DAMAGE.lightning], ['arcane', DAMAGE.arcane], ['earth', DAMAGE.earth], ['fire', fire]] as const)('one cast of %s orbs is a burst and a half', (e, dmg) => {
    const full = STRUCT.orbPower * STRUCT.orbitPower * dmg;
    expect(made([e], BTN.area, 8)).toBeCloseTo(full, 0);
    expect(made(times(4, e), BTN.area, 8) / full).toBeCloseTo(four, 1);
  });

  it.each([['fire', ['fire'], fire * STRUCT.auraPower], ['ice', ['water', 'cold'], DAMAGE.ice * STRUCT.auraPower], ['lightning', ['lightning'], DAMAGE.lightning * STRUCT.shockAura],
    ['steam', ['water', 'fire'], (DAMAGE.water + DAMAGE.fire * (1 + STATUS.burnShareFire * STATUS.scaldShare)) * STRUCT.auraPower]] as const)('a %s aura does its number twice a second, and an extra rune adds 1.2', (_, els, tickDmg) => {
    const one = made(els, BTN.self, STRUCT.auraTime + 4), beats = one / tickDmg;
    expect(beats).toBeGreaterThan(2 * STRUCT.auraTime - 2);
    expect(beats).toBeLessThan(2 * STRUCT.auraTime + 1);
    expect(made(times(2, ...els), BTN.self, STRUCT.auraTime + 4) / one).toBeCloseTo(2.2, 1);
  });

  it('an Ice orb and a Steam orb hit by the same rule', () => {
    const k = STRUCT.orbPower * STRUCT.orbitPower;
    expect(made(['water', 'cold'], BTN.area, 8)).toBeCloseTo(k * DAMAGE.ice, 0);
    expect(made(['water', 'fire'], BTN.area, 8)).toBeCloseTo(k * (DAMAGE.water + DAMAGE.fire * (1 + STATUS.burnShareFire * STATUS.scaldShare)), 0);
  });

  it("an aura's stab doesn't break a friend's freeze", () => {
    const { b, tick, queue, lost } = range([[1.8, 0]]);
    queue(['sigil', 'water', 'cold']);
    tick({ buttons: BTN.self }, 1, [0, 0]); tick({}, 25, [0, 0]);
    b.frozen[4] = 200;
    const before = lost();
    tick({}, 60, [0, 0]);
    expect(lost()).toBeGreaterThan(before);
    expect(b.frozen[4]).toBeGreaterThan(0);
  });
});

describe('the shard stream and the rock', () => {
  it('a shard goes through to one more body, at icePierce of the hit, and no further', () => {
    const { tick, queue, lost } = range([[4, 0], [5.2, 0], [6.4, 0]]);
    queue(['water', 'cold']);
    tick({ buttons: BTN.force }, 150); tick({}, 40);
    expect(lost(1)).toBeGreaterThan(lost(0) * SHAPES.icePierce * 0.7);
    expect(lost(1)).toBeLessThan(lost(0) * SHAPES.icePierce * 1.1);
    expect(lost(2)).toBeLessThan(lost(0) * 0.1);
  });

  it('a fully charged rock splashes whoever stands beside its target, and floors only the target; a tapped one splashes nobody', () => {
    const { knockRate } = STATUS;
    STATUS.knockRate = 1e12; // the fall is a chance: make it certain
    try {
      const run = (hold: number) => {
        const r = range([[4, 0], [4, 1.5]]);
        let fell = 0;
        r.queue(['earth']);
        r.tick({ buttons: BTN.force }, hold);
        for (let k = 0; k < 60; k++) { r.tick(); fell |= (r.b.down[4] ? 1 : 0) | (r.b.down[5] ? 2 : 0); }
        return { hit: r.lost(0), beside: r.lost(1), fell };
      };
      const full = run(60), tap = run(1);
      expect(full.beside).toBeCloseTo(full.hit * SHAPES.splashPower, 3);
      expect(full.fell).toBe(1);
      expect(tap).toEqual({ hit: tap.hit, beside: 0, fell: 1 });
    } finally { STATUS.knockRate = knockRate; }
  });
});

describe('a hit, element by element', () => {
  const els = (o: Partial<Record<Element, number>>) => { const c = new Uint8Array(N_EL); for (const k in o) c[EL[k as Element] - 1] = o[k as Element]!; return c; };
  const opts = (o: Partial<HitOpts> = {}): HitOpts => ({ scale: 1, spell: true, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0, ...o });
  const world = () => { const w = createWorld(1, 1, { dummies: false }); w.bodies.hp[0] = w.bodies.maxHp[0] = 1000; return w; };
  const ward = (w: World, kind: number, o: Partial<Record<Element, number>>) => { const s = w.seats; s.ward[0] = kind; s.wardBy[0] = 0; s.wardHp[0] = s.wardMax[0] = 60; s.wardEls.set(els(o)); return w; };

  it('only the Arcane in a mixed spell ignores a ward or stone armour', () => {
    const mix = els({ arcane: 1, lightning: 1 }), shield = ward(world(), WARD.ward, { shield: 1 }), stone = ward(world(), WARD.stone, { shield: 1, earth: 1 });
    expect(applyHit(shield, 0, mix, 0, opts())).toBeCloseTo(DAMAGE.arcane + DAMAGE.lightning / 4, 5);
    expect(applyHit(stone, 0, mix, 0, opts())).toBeCloseTo(DAMAGE.arcane, 5); // the slab stops the bolt, and its stun
    expect(stone.bodies.stun[0]).toBe(0);
    expect(stone.seats.wardHp[0]).toBeCloseTo(60 - DAMAGE.lightning, 5);
    expect(applyHit(stone, 0, els({ arcane: 1 }), 0, opts())).toBeCloseTo(DAMAGE.arcane, 5); // alone, it leaves the slab be
    expect(stone.seats.wardHp[0]).toBeCloseTo(60 - DAMAGE.lightning, 5);
  });

  it('gear with Arcane in it still meets no ward or stone armour', () => {
    for (const kind of [WARD.ward, WARD.stone]) {
      const w = ward(world(), kind, { shield: 1 });
      expect(applyHit(w, 0, els({ arcane: 1, lightning: 1 }), 0, opts({ spell: false }))).toBeCloseTo(GEAR.arcane + GEAR.lightning, 5);
      expect(w.seats.wardHp[0]).toBe(60);
    }
  });

  it('each Arcane rune disrupts by the same, whatever it is mixed with', () => {
    const taken = (o: Partial<Record<Element, number>>, scale = 1) => { const w = world(); w.seats.aura[0] = 60000; applyHit(w, 0, els(o), 0, opts({ scale })); return 60000 - w.seats.aura[0]; };
    const one = taken({ arcane: 1 });
    expect(one).toBe(Math.round(T(DISRUPT.auraSecPerD) * DISRUPT.perRune));
    expect(taken({ arcane: 1, fire: 1 })).toBe(one);
    expect(taken({ arcane: 1, earth: 2 })).toBe(one);
    expect(taken({ arcane: 1 }, 2)).toBe(2 * one);
  });

  it('an Ice spell breaks the frozen for double and leaves them chilled; other Cold does not', () => {
    const hit = (o: Partial<Record<Element, number>>, frozen: number) => { const w = world(), b = w.bodies; b.frozen[0] = frozen; b.chill[0] = 0.5; return [applyHit(w, 0, els(o), 0, opts()), b.frozen[0], b.chill[0]]; };
    const [plain] = hit({ ice: 1 }, 0), [broke, frozen, chill] = hit({ ice: 1 }, 60);
    expect([broke, frozen]).toEqual([plain * STATUS.shatterMult, 0]);
    expect(chill).toBeGreaterThanOrEqual(0.5);
    expect(hit({ cold: 1 }, 60).slice(0, 2)).toEqual([DAMAGE.cold, 60]);
  });

  it("Water doesn't put out a scald, Cold does, and Fire on top makes it a fire again", () => {
    const scalded = () => { const w = world(); applyHit(w, 0, els({ water: 1, fire: 1 }), 0, opts({ scald: true })); return w; };
    const w = scalded();
    expect(w.bodies.burnPool[0]).toBeCloseTo(10, 1);
    applyHit(w, 0, els({ water: 1 }), 0, opts());
    expect(w.bodies.burn[0]).toBeGreaterThan(0);
    applyHit(w, 0, els({ cold: 1 }), 0, opts());
    expect(w.bodies.burn[0]).toBe(0);
    const v = scalded();
    applyHit(v, 0, els({ fire: 1 }), 0, opts());
    applyHit(v, 0, els({ water: 1 }), 0, opts());
    expect(v.bodies.burn[0]).toBe(0);
  });

  it('weapons and guards keep their own numbers', () => {
    for (const e of ['water', 'cold', 'lightning', 'arcane', 'fire', 'earth', 'ice'] as const) expect(applyHit(world(), 0, els({ [e]: 1 }), 0, opts({ spell: false }))).toBeCloseTo(GEAR[e], 5);
  });
});
