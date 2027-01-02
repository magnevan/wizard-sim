import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AI, ARCH, BTN, EL, GUARD, chainAt, NO_INPUT, N_EL, createWorld, freeBindings, quantize, spawnEnemy, step, type PlayerInput, type World } from '../src';
import { FRONT, SHIELD } from '../src/config';
import { armMatches } from '../src/cast';
import { compile } from '../src/compile';
import type { Element } from '../src/elements';
import { breakWindup } from '../src/blows';
import { damageGuard, guardFull, guardMelee, guardOf } from '../src/guards';

const ON = { arms: 1, swing: 1, back: 4, mend: 4 }, OFF = { ...FRONT };
beforeEach(() => void Object.assign(FRONT, ON));
afterEach(() => void Object.assign(FRONT, OFF));

function run(w: World, n: number, input: Partial<PlayerInput> = {}) {
  const events = [];
  for (let t = 0; t < n; t++) { step(w, [quantize({ ...NO_INPUT, aimX: 200, ...input }), NO_INPUT, NO_INPUT, NO_INPUT]); events.push(...w.events); }
  return events;
}
function armed(weapon: number, guard = 0) {
  const w = createWorld(3, 1, { room: 'practice' });
  run(w, 2); w.seats.runes.fill(3, 0, N_EL);
  run(w, 1, { press0: EL.sigil, press1: weapon }); run(w, 2, { buttons: BTN.weapon }); run(w, 45);
  expect(w.seats.weapon[0]).toBe(weapon);
  if (guard) { run(w, 1, { press0: EL.shield, press1: guard }); run(w, 2, { buttons: BTN.weapon }); run(w, 45); expect(w.seats.guard[0]).toBe(GUARD.bulwark); }
  w.seats.runes.fill(3, 0, N_EL);
  return w;
}
/** A body of this kind about to strike, where the next blow lands. */
function striker(w: World, arch: number) { const i = spawnEnemy(w, arch, w.bodies.x[0] + 1.5, w.bodies.y[0]); w.bodies.ai[i] = AI.windup; w.bodies.aiT[i] = 0; w.bodies.target[i] = 0; return i; }

it('takes its own runes through the maul, and no others', () => {
  for (const [els, text] of [[[EL.earth], 'strike'], [[EL.fire], ''], [[EL.life, EL.earth], '']] as const) {
    const w = armed(EL.earth);
    run(w, 1, { press0: els[0], press1: els[1] ?? 0 }); run(w, 1, { buttons: BTN.force });
    expect(run(w, 40).some((e) => e.text === 'strike')).toBe(!!text);
  }
  const w = armed(EL.earth);
  run(w, 1, { press0: EL.earth }); run(w, 40, { buttons: BTN.force });
  expect(run(w, 40).some((e) => e.text === 'fissure')).toBe(true);
});

it('costs no Binding, and the guard does', () => {
  const w = createWorld(3, 1, { room: 'practice' }); run(w, 2);
  const free = freeBindings(w, 0), a = armed(EL.fire, EL.earth);
  expect(freeBindings(a, 0)).toBe(free - 1);
});

it('stops a brute\'s slam with Earth through the maul only', () => {
  for (const runes of [0, 1]) for (const arch of [ARCH.brute, ARCH.swarmer]) {
    const w = armed(EL.earth);
    if (runes) run(w, 1, { press0: EL.earth });
    const i = striker(w, arch); w.bodies.hp[i] = w.bodies.maxHp[i] = 900;
    let broke = false;
    for (let t = 0; t < 30 && !broke; t++) { run(w, 1, { buttons: t === 0 ? BTN.force : 0 }); broke = w.bodies.ai[i] !== AI.windup; } // (Earth may throw it down too, which ends the wind-up as well)
    expect(w.bodies.hp[i]).toBeLessThan(900);
    expect(broke, `${runes} runes, kind ${arch}`).toBe(!!runes || arch === ARCH.swarmer);
    if (runes) expect(w.bodies.down[i]).toBeGreaterThan(60);
  }
});

it('keeps the guard up over strikes and over runes queued behind it', () => {
  const w = armed(EL.fire, EL.earth);
  run(w, 10, { buttons: BTN.self });
  for (let t = 0; t < 60; t++) { run(w, 1, { buttons: BTN.self | (t % 20 < 3 ? BTN.force : 0) }); expect(w.seats.guardT[0]).toBeGreaterThan(0); }
  run(w, 40, { buttons: BTN.self });
  run(w, 1, { buttons: BTN.self, press0: EL.fire }); run(w, 10, { buttons: BTN.self });
  expect(w.seats.guardT[0]).toBeGreaterThan(0);
  run(w, 30); // letting go casts nothing on yourself
  expect(w.seats.queueLen[0]).toBe(1);
});

it('brings a beaten guard back half whole, and blows mend it', () => {
  const w = armed(EL.fire, EL.earth), s = w.seats;
  damageGuard(w, 0, 999); expect(s.guard[0]).toBe(GUARD.bulwark);
  run(w, 200, { buttons: BTN.self }); expect(s.guardT[0]).toBe(0);
  const back = run(w, 60, { buttons: BTN.self });
  expect(back.some((e) => e.text === 'guardback')).toBe(true);
  expect(s.guardHp[0]).toBeCloseTo(guardFull(w, 0) / 2); expect(s.guardT[0]).toBeGreaterThan(0);
  const i = striker(w, ARCH.swarmer); w.bodies.ai[i] = AI.cooldown;
  const had = s.guardHp[0]; run(w, 1, { buttons: BTN.force }); run(w, 20);
  expect(s.guardHp[0]).toBe(had + FRONT.mend);
});

it('stops blows from the front with any guard and none from behind, and a beaten one does nothing', () => {
  const w = armed(EL.fire, EL.earth), s = w.seats; w.bodies.face[0] = 0;
  s.guard[0] = GUARD.ember; s.guardHp[0] = 60; s.guardT[0] = 40;
  expect(guardMelee(w, 0, -1, 10, -1, 0)).toBe(0); expect(s.guardHp[0]).toBe(50);
  expect(guardMelee(w, 0, -1, 10, 1, 0)).toBeGreaterThan(0);
  damageGuard(w, 0, 999); expect(guardOf(w, 0)).toBe(0); expect(guardMelee(w, 0, -1, 10, -1, 0)).toBe(1);
});

it('charges the Prism once for a blow, and a beaten Prism loses its charge', () => {
  const w = armed(EL.fire, EL.earth), s = w.seats; w.bodies.face[0] = 0;
  s.guard[0] = GUARD.prism; s.guardHp[0] = 60; s.guardT[0] = 40; s.guardCharge[0] = 0;
  guardMelee(w, 0, -1, 10, -1, 0); expect(s.guardCharge[0]).toBe(10);
  damageGuard(w, 0, 999); expect(s.guardCharge[0]).toBe(0);
});

it('raises the guard again after a knockdown with runes queued, while Space stays held', () => {
  const w = armed(EL.fire, EL.earth);
  run(w, 10, { buttons: BTN.self }); run(w, 1, { buttons: BTN.self, press0: EL.fire });
  w.bodies.stun[0] = 10; run(w, 5, { buttons: BTN.self }); expect(w.seats.guardT[0]).toBe(0);
  run(w, 20, { buttons: BTN.self }); expect(w.seats.guardT[0]).toBeGreaterThan(0); expect(w.seats.queueLen[0]).toBe(1);
});

it('sends no shockwave from a slam broken off, and the fissure spares who can\'t be hurt', () => {
  const w = armed(EL.earth), i = striker(w, ARCH.brute), hp = w.bodies.hp[0];
  w.bodies.slamX[i] = w.bodies.x[0]; w.bodies.slamY[i] = w.bodies.y[0];
  breakWindup(w, i, true); w.bodies.down[i] = 0; run(w, 60); expect(w.bodies.hp[0]).toBe(hp);
  const v = armed(EL.earth), j = striker(v, ARCH.brute);
  v.mode = { ...v.mode, unhurt: (_w, k) => k === j };
  run(v, 1, { press0: EL.earth }); run(v, 20, { buttons: BTN.force }); run(v, 20); expect(v.bodies.down[j]).toBe(0);
});

describe('any runes through the weapon', () => {
  const cut = (any: number, rune: number, ...at: [number, number][]) => {
    FRONT.any = any; const w = armed(EL.fire), b = w.bodies;
    const ids = at.map(([dx, dy]) => { const i = spawnEnemy(w, ARCH.swarmer, b.x[0] + dx, b.y[0] + dy, { face: 0.5 }); b.hp[i] = b.maxHp[i] = 900; return i; });
    run(w, 1, { press0: rune }); run(w, 2, { buttons: BTN.force }); run(w, 30);
    return { w, hurt: ids.map((i) => b.hp[i] < 900), ids };
  };
  it('takes another element through the blade only when asked to, and gives each lead its own shape', () => {
    const ahead: [number, number] = [1.4, 0], behind: [number, number] = [-1.4, 0], far: [number, number] = [4.6, 0];
    expect(cut(1, EL.cold, ahead, behind).hurt).toEqual([true, false]);
    expect(cut(2, EL.cold, ahead, behind).hurt).toEqual([true, true]);
    expect(cut(1, EL.arcane, far).hurt).toEqual([false]); expect(cut(2, EL.arcane, far).hurt).toEqual([true]);
    expect(cut(2, EL.lightning, ahead, far).hurt).toEqual([true, true]); expect(cut(1, EL.lightning, ahead, far).hurt).toEqual([true, false]);
    expect(cut(2, EL.lightning, [1.2, -0.6], [1.4, 0.6], [3.6, 2.4]).hurt).toEqual([true, true, true]); // on from whoever has somebody near
    FRONT.any = 0;
  });
});

describe('runes built into the weapon', () => {
  const swing = (made: [number, number][], pools: number, dx = 1.4) => {
    Object.assign(FRONT, { any: 2, infuse: 0.25 }); const w = armed(EL.fire), b = w.bodies, s = w.seats;
    s.weaponEls.fill(0, 0, N_EL); for (const [el, n] of made) { s.weaponEls[el - 1] = n; s.runes[el - 1] = pools; }
    w.mode = { ...w.mode, regen: () => 0 };
    const i = spawnEnemy(w, ARCH.swarmer, b.x[0] + dx, b.y[0], { face: 0.5 }); b.hp[i] = b.maxHp[i] = 900;
    run(w, 2, { buttons: BTN.force }); run(w, 30);
    return { lost: 900 - b.hp[i], left: made.map(([el]) => s.runes[el - 1]), cold: b.chill[i] > 0 };
  };
  it('spends a share of each on a blow that lands, and leaves out what you lack', () => {
    const steel = swing([[EL.cold, 1]], 0), one = swing([[EL.cold, 1]], 2), two = swing([[EL.cold, 2]], 2), miss = swing([[EL.cold, 2]], 2, 9);
    expect(steel.left).toEqual([0]); expect(steel.cold).toBe(false); expect(steel.lost).toBeGreaterThan(0);
    expect(one.left).toEqual([1.75]); expect(one.cold).toBe(true); expect(one.lost).toBeGreaterThan(steel.lost);
    expect(two.left).toEqual([1.5]); expect(two.lost).toBeGreaterThan(one.lost);
    expect(miss).toEqual({ lost: 0, left: [2], cold: false });
    Object.assign(FRONT, { any: 0, infuse: 0 });
  });
  it('makes the sword of any runes, and the maul of Earth without Fire', () => {
    const made = (...q: Element[]) => compile(['sigil', ...q], 'conjure').sub;
    expect(made('lightning')).toBe(EL.lightning);
    FRONT.infuse = 0.25;
    expect([made('lightning'), made('fire', 'arcane'), made('cold', 'lightning'), made('earth'), made('earth', 'fire'), made('life'), made()]).toEqual([EL.fire, EL.fire, EL.fire, EL.earth, EL.fire, EL.life, EL.sigil]);
  });
  it('spins as bare steel, and keeps its runes', () => {
    Object.assign(FRONT, { any: 2, infuse: 0.25 }); const w = armed(EL.fire), i = spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 1.4, w.bodies.y[0], { face: 0.5 }); w.bodies.hp[i] = w.bodies.maxHp[i] = 900; w.mode = { ...w.mode, regen: () => 0 };
    expect(run(w, 3, { buttons: BTN.area }).concat(run(w, 60)).some((e) => e.text === 'sweep' && e.el === 0)).toBe(true);
    expect(w.bodies.hp[i]).toBeLessThan(900); expect(w.bodies.burn[i]).toBe(0); expect(w.seats.runes[EL.fire - 1]).toBe(3);
  });
  it('asks both halves of an Ice rune', () => {
    const made: [number, number][] = [[EL.ice, 1], [EL.water, 0], [EL.cold, 0]];
    expect(swing(made, 2).left.slice(1)).toEqual([1.75, 1.75]); expect(swing(made, 0).left.slice(1)).toEqual([0, 0]);
  });
  it('changes nothing of a maul without runes while it is off', () => {
    const down = (any: number) => { Object.assign(FRONT, { any }); const w = armed(EL.earth), i = spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 1.4, w.bodies.y[0], { face: 0.5 }); w.bodies.hp[i] = w.bodies.maxHp[i] = 900; run(w, 2, { buttons: BTN.force }); let most = 0; for (let t = 0; t < 60; t++) { run(w, 1); most = Math.max(most, w.bodies.down[i]); } expect(w.bodies.hp[i]).toBeLessThan(900); return most; };
    expect(down(2)).toBe(down(0));
  });
  it('keeps the runes it was made with, and leaves your casts to your hand', () => {
    Object.assign(FRONT, { any: 2, infuse: 0.25 }); expect(armMatches(EL.fire, ['fire'])).toBe(false);
    FRONT.infuse = 0; expect(armMatches(EL.fire, ['fire'])).toBe(true); FRONT.any = 0;
  });
});

it('is today\'s game while it is off', () => {
  Object.assign(FRONT, OFF);
  const w = armed(EL.fire, EL.earth);
  run(w, 10, { buttons: BTN.self }); expect(guardMelee(w, 0, -1, 10, -1, 0)).toBe(0);
  run(w, 1, { buttons: BTN.self | BTN.force }); run(w, 2, { buttons: BTN.self | BTN.force }); expect(w.seats.guardT[0]).toBe(0);
  damageGuard(w, 0, 999); expect(w.seats.guard[0]).toBe(0);
});

describe('moving up close', () => {
  const swingAt = (d: number, aim: Partial<PlayerInput> = {}, weapon: number = EL.fire) => {
    Object.assign(FRONT, { any: 2, infuse: 0.25, step: 2.5 }); const w = armed(weapon), x = w.bodies.x[0], i = spawnEnemy(w, ARCH.straw, x + d, w.bodies.y[0]);
    const events = run(w, 2, { buttons: BTN.force, ...aim }).concat(run(w, 40, aim)), blow = events.find((e) => e.text === 'strike');
    return { moved: w.bodies.x[0] - x, met: blow?.met !== 0, hurt: events.some((e) => e.kind === 'hit' && e.who === i) };
  };
  it('carries a blow the last step to whom it is meant for', () => {
    const near = swingAt(1.6), out = swingAt(4.6), far = swingAt(9);
    expect([near.moved, near.hurt]).toEqual([0, true]);
    expect(out.hurt).toBe(true); expect(out.moved).toBeGreaterThan(1); expect(out.moved).toBeLessThan(3.2);
    expect([far.moved, far.hurt]).toEqual([0, false]);
    expect(swingAt(4, {}, EL.earth).hurt).toBe(true);
  });
  it('goes nowhere for a blow at the air, so it is no way out', () => expect(swingAt(4.6, { aimX: -200 }).moved).toBe(0));
  it('holds its ground behind a raised shield, and not behind a lowered one', () => {
    const moved = (up: number, then = up): number => {
      Object.assign(FRONT, { any: 2, infuse: 0.25, step: 2.5, pays: 0.5 }); const w = armed(EL.fire, EL.earth), x = w.bodies.x[0]; spawnEnemy(w, ARCH.straw, x + 4.6, w.bodies.y[0]);
      run(w, 5, { buttons: up }); const blow = run(w, 2, { buttons: BTN.force | up }).concat(run(w, 3, { buttons: up }), run(w, 40, { buttons: then }));
      expect(blow.some((e) => e.text === 'strike')).toBe(true);
      return w.bodies.x[0] - x;
    };
    expect(moved(BTN.self)).toBe(0); expect(moved(0)).toBeGreaterThan(1);
    expect(moved(0, BTN.self)).toBeLessThan(0.8 * moved(0)); // (raised on the way, it stops you there)
  });
  it('stays where you are for a long blow that reaches from there', () => {
    const held = (d: number, built: boolean) => {
      Object.assign(FRONT, { any: 2, infuse: built ? 0.25 : 0, step: 2.5 }); const w = armed(EL.fire), x = w.bodies.x[0], i = spawnEnemy(w, ARCH.straw, x + d, w.bodies.y[0]);
      if (!built) run(w, 1, { press0: EL.fire });
      const events = run(w, 40, { buttons: BTN.force }).concat(run(w, 60));
      return [w.bodies.x[0] - x, events.some((e) => e.kind === 'hit' && e.who === i)];
    };
    expect(held(2.8, true)).toEqual([0, true]); expect(held(4.6, false)).toEqual([0, true]);
  });
  it('ends where a stun, a root or a hold catches you, and lets a shove carry you', () => {
    const caught = (f: (w: ReturnType<typeof armed>) => void) => {
      Object.assign(FRONT, { any: 2, infuse: 0.25, step: 2.5 }); const w = armed(EL.fire), b = w.bodies; spawnEnemy(w, ARCH.straw, b.x[0] + 4.6, b.y[0]);
      run(w, 2, { buttons: BTN.force }); run(w, 3); const x = b.x[0], y = b.y[0]; expect(Math.hypot(b.kx[0], b.ky[0])).toBeGreaterThan(6);
      f(w); run(w, 40); return [b.x[0] - x, b.y[0] - y];
    };
    expect(caught((w) => { w.bodies.stun[0] = 30; })[0]).toBeLessThan(0.3);
    expect(caught((w) => { w.bodies.root[0] = 30; })[0]).toBeLessThan(0.3);
    expect(caught((w) => { w.bodies.ky[0] += 20; })[1]).toBeGreaterThan(1.8);
  });
  it('hops back with the shield once, and again after a blow that lands', () => {
    Object.assign(FRONT, { any: 2, infuse: 0.25, leapBack: 3 }); const w = armed(EL.fire, EL.earth), b = w.bodies, back = () => { const x = b.x[0]; run(w, 1, { buttons: BTN.weapon }); run(w, 50); return x - b.x[0]; };
    expect(back()).toBeGreaterThan(2.5); expect(back()).toBeCloseTo(0, 1);
    expect([run(w, 1, { buttons: BTN.weapon }).some((e) => e.kind === 'dry' && e.text === 'rest'), w.seats.timer[0]]).toEqual([true, 0]); run(w, 2); // refused, at no cost
    const i = spawnEnemy(w, ARCH.straw, b.x[0] + 1.5, b.y[0]); run(w, 2, { buttons: BTN.force }); run(w, 60); expect(b.hp[i]).toBeLessThan(b.maxHp[i]);
    expect(back()).toBeGreaterThan(2.5);
  });
});

describe('a chain of swings', () => {
  const chained = (weapon: number, n: number, wait = 0) => {
    Object.assign(FRONT, { any: 2, infuse: 0.25, chain: 1 }); const w = armed(weapon), b = w.bodies, i = spawnEnemy(w, ARCH.straw, b.x[0] + 1.6, b.y[0]), out: { harm: number; took: number; spent: number }[] = [];
    b.hp[i] = b.maxHp[i] = 9000;
    for (let k = 0; k < n; k++) {
      w.seats.runes.fill(3, 0, N_EL); b.x[i] = b.x[0] + 1.6; b.y[i] = b.y[0]; b.burnPool[i] = 0;
      const at = w.clock[0]; let spent = 0, harm = 0;
      run(w, 2, { buttons: BTN.force }); run(w, 1);
      for (let t = 0; t < 200 && (w.seats.blowT[0] || w.seats.phase[0]); t++) { const had = w.seats.runes[weapon - 1]; for (const e of run(w, 1)) if (e.kind === 'hit' && e.who === i && !e.dot) harm += e.amount ?? 0; spent = Math.max(spent, had - w.seats.runes[weapon - 1]); }
      out.push({ harm, took: w.clock[0] - at, spent }); run(w, wait);
    }
    return out;
  };
  it('ends each three with a slower, harder blow that spends more of its runes, then begins again', () => {
    for (const weapon of [EL.fire, EL.earth]) {
      const [a, b, c, d] = chained(weapon, 4);
      expect(b.harm).toBeCloseTo(a.harm, 0); expect(c.harm).toBeGreaterThan(a.harm * 1.4); expect(d.harm).toBeCloseTo(a.harm, 0);
      expect(c.took).toBeGreaterThan(a.took * 1.25); expect(c.spent).toBeGreaterThan(a.spent * 1.4);
    }
  });
  it('starts over after a pause', () => { const all = chained(EL.fire, 3, 50); expect(all[2].harm).toBeCloseTo(all[0].harm, 0); });
  it('starts over after a Heavy, a stun or a new weapon, and goes on over a spell', () => {
    Object.assign(FRONT, { any: 2, infuse: 0.25, chain: 1 });
    const swing = (w: ReturnType<typeof armed>) => { run(w, 2, { buttons: BTN.force }); run(w, 1); for (let t = 0; t < 200 && (w.seats.blowT[0] || w.seats.phase[0]); t++) run(w, 1); return chainAt(w, 0); };
    const w = armed(EL.fire); expect([swing(w), swing(w), swing(w), swing(w)]).toEqual([0, 1, 2, 0]);
    w.bodies.stun[0] = 5; run(w, 6); expect(swing(w)).toBe(0);
    w.seats.runes.fill(3, 0, N_EL); run(w, 1, { press0: EL.fire }); run(w, 2, { buttons: BTN.force }); for (let t = 0; t < 200 && w.seats.phase[0]; t++) run(w, 1); expect(swing(w)).toBeGreaterThan(0);
    w.seats.linkT[0] = 700; run(w, 1, { press0: EL.sigil, press1: EL.fire }); run(w, 2, { buttons: BTN.weapon }); run(w, 60); expect(swing(w)).toBe(0);
    FRONT.chain = 0; w.seats.linkT[0] = 0; swing(w); expect(w.seats.linkT[0]).toBe(0);
  });
});

describe('a Bulwark paid with Concentration', () => {
  const up = (conc = 100) => { FRONT.pays = 0.5; const w = armed(EL.fire, EL.earth); run(w, 20, { buttons: BTN.self }); w.bodies.face[0] = 0; w.seats.conc[0] = conc; return w; };
  it('stops a blow from the front for half its worth, and nothing from behind or while lowered', () => {
    const w = up(), s = w.seats, hp = s.guardHp[0];
    expect(guardMelee(w, 0, -1, 20, -1, 0)).toBe(0); expect(s.conc[0]).toBeCloseTo(90); expect(s.guardHp[0]).toBe(hp);
    expect(guardMelee(w, 0, -1, 20, 1, 0)).toBe(1); run(w, 2); expect(guardMelee(w, 0, -1, 20, -1, 0)).toBe(1); expect(s.conc[0]).toBeLessThan(91);
  });
  it('is paid for from the first moment, and can\'t go up with nothing left to pay', () => {
    FRONT.pays = 0.5; const w = armed(EL.fire, EL.earth), s = w.seats; w.bodies.face[0] = 0; run(w, 1, { buttons: BTN.self }); s.conc[0] = 100;
    expect(guardMelee(w, 0, -1, 20, -1, 0)).toBe(0); expect(s.conc[0]).toBeCloseTo(90);
    run(w, 1); s.conc[0] = 5; run(w, 3, { buttons: BTN.self }); expect(s.guardT[0]).toBe(0);
  });
  it('falls when Concentration runs out, and comes up again once some is back', () => {
    const w = up(20), s = w.seats;
    guardMelee(w, 0, -1, 20, -1, 0); expect(s.guardT[0]).toBe(0); expect(s.conc[0]).toBeCloseTo(10);
    run(w, 5, { buttons: BTN.self }); expect(s.guardT[0]).toBe(0); expect(s.guard[0]).toBe(GUARD.bulwark);
    s.conc[0] = SHIELD.rises; run(w, 3, { buttons: BTN.self }); expect(s.guardT[0]).toBeGreaterThan(0);
  });
  it('keeps Concentration from coming back, and a swing that lands gives some, once for all it hits', () => {
    const w = up(70), s = w.seats; run(w, 60, { buttons: BTN.self }); expect(s.conc[0]).toBe(70);
    for (const y of [-0.5, 0.5]) { const i = spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 1.5, w.bodies.y[0] + y); w.bodies.hp[i] = w.bodies.maxHp[i] = 900; w.bodies.stun[i] = 600; }
    run(w, 2, { buttons: BTN.self | BTN.force }); run(w, 20, { buttons: BTN.self }); expect(s.conc[0]).toBe(70 + SHIELD.gives);
  });
  it('leaves you your hands and no spells: runes wait, and go off once it is lowered', () => {
    const w = up(), s = w.seats; run(w, 1, { buttons: BTN.self, press0: EL.cold });
    for (const b of [BTN.force, BTN.area]) { const e = run(w, 2, { buttons: BTN.self | b }); e.push(...run(w, 60, { buttons: BTN.self })); expect(e.some((q) => q.kind === 'move' && q.who === 0)).toBe(true); expect(s.queueLen[0]).toBe(1); }
    run(w, 5); run(w, 3, { buttons: BTN.area }); run(w, 20); expect(s.queueLen[0]).toBe(0);
  });
});
