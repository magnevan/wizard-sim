import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, KIND, MAX_SEATS, NO_INPUT, PHASE, SHAPES, STRUCT, createWorld, grown, heldSplash, placeReach, ringReach, specOf, splashRings, step, type PlayerInput, type World } from '../src';
import { compile, imbueHalf, imbueReach } from '../src/compile';
import { fireSpell, placeRadius, ringRadius } from '../src/effects';
import { putAura } from '../src/auras';
import { EL, N_EL } from '../src/elements';
import { friendlyFire } from './friendly-fire';

// More runes, more ground: n runes cover n times what one covers (design/2026-12-24-more-runes-more-ground).

const of = (e: Element, n: number): Element[] => Array.from({ length: n }, () => e);
const area = (r: number): number => r * r;
const room = (): World => { const w = createWorld(1, 2, { dummies: false }); w.bodies.x[0] = 0; w.bodies.y[0] = 0; w.bodies.x[1] = 0; w.bodies.y[1] = -20; return w; };
const put = (w: World, i: number, x: number, y = 0): void => { const b = w.bodies; b.kind[i] = KIND.dummy; b.team[i] = 2; b.x[i] = x; b.y[i] = y; b.r[i] = 0.5; b.hp[i] = b.maxHp[i] = 4000; };

describe('more runes, more ground', () => {
  it('rings and placed spells cover n times the ground of one rune', () => {
    for (let n = 2; n <= 5; n++) {
      for (const e of ['fire', 'cold', 'water', 'arcane', 'life'] as const) expect(area(ringReach(compile(of(e, n), 'area'))) / area(ringReach(compile([e], 'area')))).toBeCloseTo(n);
      for (const e of ['fire', 'arcane', 'earth', 'lightning', 'life'] as const) expect(area(placeReach(compile(of(e, n), 'place'))) / area(placeReach(compile([e], 'place')))).toBeCloseTo(n);
    }
  });

  // design/2027-01-02-stronger-placed-spells
  it('the trial widens what a wizard places to harm, and nothing else', () => {
    const w = room(), all = (['fire', 'cold', 'water', 'arcane', 'earth', 'lightning', 'ice', 'steam', 'life'] as const).map((e) => compile(e === 'steam' ? ['water', 'fire'] : [e], 'place'));
    all.push(compile(['life', 'lightning'], 'place'));
    const at = (src: number): number[] => all.map((s) => placeRadius(w, src, s));
    const before = at(0), foe = at(MAX_SEATS);
    expect(foe).toEqual(before);
    SHAPES.placeWide = 1.35;
    try {
      expect(at(0).map((r, i) => +(r / before[i]).toFixed(3))).toEqual([1.35, 1.35, 1.35, 1.35, 1.35, 1.35, 1, 1, 1, 1]);
      expect(at(MAX_SEATS)).toEqual(before);
    } finally { SHAPES.placeWide = 1; }
  });

  it('a Fire patch lands at patchHit, a Cold one at half whatever that is', () => {
    const hit = (e: Element, src = 0): number => { const w = room(); put(w, MAX_SEATS, 6); if (src) { put(w, src, 0, 20); w.bodies.team[src] = 1; } fireSpell(w, src, compile([e], 'place'), 0, 6, 0); return 4000 - w.bodies.hp[MAX_SEATS]; };
    const fire = hit('fire'), cold = hit('cold'), foes = hit('fire', MAX_SEATS + 1);
    expect(foes).toBeGreaterThan(0);
    SHAPES.patchHit = 1;
    try { expect(hit('fire') / fire).toBeCloseTo(2, 1); expect(hit('cold')).toBe(cold); expect(hit('fire', MAX_SEATS + 1)).toBe(foes); } finally { SHAPES.patchHit = 0.5; }
  });

  it('a harmful cone aimed far stops at its cap and widens, never past the close one', () => {
    const far = (n: number): number => imbueReach(compile(of('fire', n), 'conjure'), 1);
    expect(far(1)).toBeCloseTo(SHAPES.imbueRange * SHAPES.imbueFarReach);
    expect(far(3)).toBe(SHAPES.imbueReachMax);
    expect(far(5)).toBe(SHAPES.imbueReachMax);
    expect(imbueHalf(1, 5) / imbueHalf(1, 1)).toBeCloseTo(Math.sqrt(5));
    for (let n = 1; n <= 5; n++) expect(imbueHalf(0, n)).toBe(SHAPES.imbueHalf);
  });

  // design/2026-12-30-aimed-bursts-reach-out
  it('an aimed cone outreaches the ring and covers 35 to 45 % of its ground, near or far, at one rune', () => {
    for (const st of [0, 1]) {
      const reach = imbueReach(compile(['fire'], 'conjure'), st), ring = ringReach(compile(['fire'], 'area'));
      expect(reach).toBeGreaterThan(ring);
      const share = (2 * imbueHalf(st) * area(reach)) / area(ring);
      expect(share).toBeGreaterThan(0.35);
      expect(share).toBeLessThan(0.45);
    }
  });

  it("Earth's line is its full length wherever you aim, twice the Earthquake's reach at one rune", () => {
    for (let n = 1; n <= 5; n++) expect(imbueReach(compile(of('earth', n), 'conjure'), 0)).toBe(imbueReach(compile(of('earth', n), 'conjure'), 1));
    expect(imbueReach(compile(['earth'], 'conjure'))).toBeGreaterThan(2 * ringReach(compile(['earth'], 'area')));
  });

  it("a battery defence's own spells keep the sizes set for its lane", () => {
    const w = createWorld(1, 1, { room: 'battery' });
    w.battery!.drive[0] = 0;
    expect(ringRadius(w, 0, compile(of('fire', 3), 'area')) - ringRadius(w, 0, compile(['fire'], 'area'))).toBeCloseTo(1.2);
    expect(placeRadius(w, 0, compile(of('fire', 3), 'place'))).toBeCloseTo(SHAPES.patchRadius + 0.8);
    expect(placeRadius(w, 0, compile(of('lightning', 3), 'place'))).toBeCloseTo(placeReach(compile(['lightning'], 'place')));
  });

  it('a Fire aura of four burns goblins twice as far off, and friends no further than one of one', () => { friendlyFire();
    const burnt = (n: number, friend: number, foe: number): [boolean, boolean] => {
      const w = room(), b = w.bodies, els = new Uint8Array(N_EL);
      els[EL.fire - 1] = n; els[EL.sigil - 1] = 1;
      put(w, 10, foe); b.x[1] = 0; b.y[1] = friend;
      putAura(w, 0, 0, els, 60);
      for (let k = 0; k < 40; k++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
      return [b.burn[1] > 0, b.burn[10] > 0];
    };
    const near = STRUCT.auraRadius * STRUCT.auraFriendShare;
    expect(burnt(1, near + 1, STRUCT.auraRadius + 1.5)).toEqual([false, false]);
    expect(burnt(4, near + 1, STRUCT.auraRadius + 1.5)).toEqual([false, true]);
    expect(burnt(4, near, grown(STRUCT.auraRadius, 4) + 1)).toEqual([true, false]);
  });
});

describe("a held rock's splash mark", () => {
  /** Holds `q`'s rock at (6, 0) for `ticks`, then returns the world. */
  const hold = (q: number[], ticks: number): World => {
    const w = room();
    put(w, 10, 6);
    const at: PlayerInput = { ...NO_INPUT, aimX: 6 * 32, aimY: 0 };
    const go = (i: PlayerInput): void => step(w, [i, NO_INPUT, NO_INPUT, NO_INPUT]);
    for (const e of q) { go({ ...at, press0: e }); go(at); }
    for (let k = 0; k < ticks; k++) go({ ...at, buttons: BTN.force });
    return w;
  };

  it('shows the size the thrown rock really splashes, round whoever it would strike', () => {
    for (const q of [[EL.earth], [EL.earth, EL.earth, EL.earth], [EL.earth, EL.earth, EL.fire]]) {
      const w = hold(q, 90);
      expect(w.seats.phase[0]).toBe(PHASE.charge);
      const m = heldSplash(w, 0, specOf(w, 0), 1)!;
      expect(m).not.toBeNull();
      if (q.every((e) => e === EL.earth)) expect([m.x, m.y]).toEqual([w.bodies.x[10], w.bodies.y[10]]);
      fireSpell(w, 0, specOf(w, 0), 0, 6, 0, 1);
      const j = w.missiles.alive.findIndex((a) => a > 0), real = splashRings(w, j);
      m.rings.forEach((r, k) => expect(r).toBeCloseTo(real[k]));
    }
  });

  it('is past a friend at your shoulder, whom the rock leaves behind', () => {
    const w = hold([EL.earth], 90), b = w.bodies;
    b.x[1] = b.x[0]; b.y[1] = b.y[0] + b.r[0] + b.r[1]; b.kind[1] = KIND.wizard; b.hp[1] = 100;
    const m = heldSplash(w, 0, specOf(w, 0), 1)!;
    expect([m.x, m.y]).toEqual([b.x[10], b.y[10]]);
  });

  it("isn't there for a plain rock before it is fully charged, or with nothing in its way", () => {
    const w = hold([EL.earth], 90);
    expect(heldSplash(w, 0, specOf(w, 0), 0.9)).toBeNull();
    w.bodies.kind[10] = KIND.none;
    const m = heldSplash(w, 0, specOf(w, 0), 1);
    if (m) expect(Math.hypot(m.x, m.y)).toBeGreaterThan(8); // the room's far wall
  });
});
