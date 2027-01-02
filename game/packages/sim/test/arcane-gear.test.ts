import { describe, expect, it } from 'vitest';
import { ARMS, ARCH, ARCHETYPES, GEAR, DEVICE, DISRUPT, EL, GUARD, KIND, N_EL, NO_INPUT, STRUCT, TEAM, WARD, createWorld, spawnBody, step, type World } from '../src';
import { applyHit, type HitOpts } from '../src/hit';
import { holdsMagic } from '../src/held';
import { RES, resist } from '../src/guards';
import { weaponBlow } from '../src/blows';
import { payloadOf } from '../src/payload';
import { compile } from '../src/compile';
import { queueFromCounts } from '../src/elements';

const opts = (over: Partial<HitOpts> = {}): HitOpts => ({ scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0, ...over });
const els = (c: Partial<Record<keyof typeof EL, number>>): Uint8Array => {
  const a = new Uint8Array(N_EL);
  for (const [k, n] of Object.entries(c)) a[EL[k as keyof typeof EL] - 1] = n as number;
  return a;
};
const world = (): World => createWorld(1, 2, { dummies: false });
const idle = (w: World, n: number) => { for (let k = 0; k < n; k++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); };

describe('the dormant Arcane glyph', () => {
  const setup = (arcane: boolean) => {
    const w = world();
    w.bodies.team[1] = TEAM.enemies; w.bodies.x[1] = 10; w.bodies.y[1] = 10; // the second seat is the foe, out of the way
    const dv = w.devices;
    dv.type[0] = DEVICE.glyph; dv.owner[0] = 0; dv.x[0] = 3; dv.y[0] = 0; dv.charges[0] = 2; dv.timer[0] = 0;
    dv.els[0 * N_EL + (arcane ? EL.arcane : EL.fire) - 1] = 1;
    return w;
  };
  it('a plain body walks over it; a body holding magic wakes it', () => {
    const w = setup(true);
    const g = spawnBody(w, -1, KIND.enemy, TEAM.enemies, 3, 0, ARCHETYPES[ARCH.swarmer ?? 0].hp, 0.4);
    idle(w, 30);
    expect(w.devices.charges[0]).toBe(2);
    expect(w.bodies.hp[g]).toBe(ARCHETYPES[ARCH.swarmer ?? 0].hp);
    expect(holdsMagic(w, 1)).toBe(false);
    w.bodies.x[1] = 3; w.bodies.y[1] = 0; w.seats.aura[1] = 600;
    expect(holdsMagic(w, 1)).toBe(true);
    const hp = w.bodies.hp[1];
    idle(w, 60);
    expect(w.devices.charges[0]).toBe(1);
    expect(w.bodies.hp[1]).toBeLessThan(hp);
  });
  it('another element\'s glyph still fires on a plain body', () => {
    const w = setup(false);
    spawnBody(w, -1, KIND.enemy, TEAM.enemies, 3, 0, 100, 0.4);
    idle(w, 5);
    expect(w.devices.charges[0]).toBe(1);
  });
  // design/2027-01-02-stronger-placed-spells
  it('with glyphWake on, one with another element in it fires on a plain body, and one of Arcane alone still sleeps', () => {
    const left = (mixed: boolean, wake: number): number => {
      const w = setup(true);
      if (mixed) w.devices.els[EL.fire - 1] = w.devices.els[EL.lightning - 1] = 1;
      spawnBody(w, -1, KIND.enemy, TEAM.enemies, 3, 0, 100, 0.4);
      STRUCT.glyphWake = wake;
      try { idle(w, 5); } finally { STRUCT.glyphWake = 0; }
      return w.devices.charges[0];
    };
    expect([left(true, 0), left(false, 0), left(true, 1), left(false, 1)]).toEqual([2, 2, 1, 2]);
  });
  it('what counts as holding magic', () => {
    const w = world(), s = w.seats;
    expect(holdsMagic(w, 0)).toBe(false);
    s.ward[0] = WARD.ward; expect(holdsMagic(w, 0)).toBe(true); s.ward[0] = WARD.none;
    s.weapon[0] = EL.fire; s.weaponUses[0] = 3; expect(holdsMagic(w, 0)).toBe(true); s.weaponUses[0] = 0;
    w.bodies.blessT[0] = 100; expect(holdsMagic(w, 0)).toBe(true); w.bodies.blessT[0] = 0;
    expect(holdsMagic(w, 0)).toBe(false);
    expect(holdsMagic(w, 9)).toBe(false); // an enemy's body holds none
  });
});

describe('the Prism as the anti-magic guard', () => {
  const guarded = (g: number, raised: boolean) => {
    const w = world();
    w.seats.guard[1] = g; w.seats.guardHp[1] = 100; w.seats.guardT[1] = raised ? 30 : 0;
    return w;
  };
  it('raised, it blocks most of Arcane damage and the disruption with it; lowered, it resists as carried', () => {
    const dmg = (w: World) => { const hp = w.bodies.hp[1]; applyHit(w, 1, els({ arcane: 1 }), 0, opts()); return hp - w.bodies.hp[1]; };
    const lowered = dmg(guarded(GUARD.prism, false)), raised = dmg(guarded(GUARD.prism, true));
    expect(raised).toBeCloseTo(lowered * (1 - ARMS.prismBlock), 5);
    expect(lowered).toBeCloseTo(GEAR.arcane / (1 + resist(guarded(GUARD.prism, false), 1, RES.arcane)), 5);
    const drained = (w: World) => { w.seats.aura[1] = 600; applyHit(w, 1, els({ arcane: 1 }), 0, opts()); return 600 - w.seats.aura[1]; };
    expect(drained(guarded(GUARD.prism, true))).toBeLessThan(drained(guarded(GUARD.prism, false)) * 0.4);
  });
  it('no weakness to blows, and another raised guard gets no extra block', () => {
    expect(resist(guarded(GUARD.prism, true), 1, RES.physical)).toBe(0);
    const w = guarded(GUARD.ember, true), hp = w.bodies.hp[1];
    applyHit(w, 1, els({ arcane: 1 }), 0, opts());
    expect(hp - w.bodies.hp[1]).toBeCloseTo(GEAR.arcane);
  });
  it('Arcane in another guard resists Arcane and disruption', () => {
    const w = guarded(GUARD.bulwark, false);
    w.seats.guard[1] = GUARD.bulwark; w.seats.guardEls[1 * N_EL + EL.earth - 1] = 1; w.seats.guardEls[1 * N_EL + EL.arcane - 1] = 2;
    expect(resist(w, 1, RES.arcane)).toBeGreaterThan(0.5);
    expect(resist(w, 1, RES.physical)).toBeCloseTo(1 / 9); // the Bulwark's own, with no weakness added
  });
});

describe('Arcane on a weapon', () => {
  it('its blows disrupt a little, on top of their payload', () => {
    const run = (arcane: boolean) => {
      const w = world();
      w.bodies.x[0] = 0; w.bodies.y[0] = 0; w.bodies.x[1] = 1; w.bodies.y[1] = 0; w.bodies.team[1] = TEAM.enemies; w.seats.aura[1] = 600;
      const q = arcane ? ['arcane'] : ['fire'];
      const p = payloadOf(compile(queueFromCounts(els({ [q[0]]: 1 } as never), 0), 'conjure'));
      weaponBlow(w, 0, 0, { half: 0.2, reach: 3, dmg: 10, knock: 0, scale: 1, look: 0, p, move: 'strike' });
      return 600 - w.seats.aura[1];
    };
    expect(run(false)).toBe(0);
    expect(run(true)).toBeGreaterThanOrEqual(Math.round(6 * (GEAR.arcane * ARMS.blowPayload + 10 * DISRUPT.blow))); // the payload's own D plus the blow's
  });
});
