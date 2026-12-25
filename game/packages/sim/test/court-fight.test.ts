// The opening's last fight (court-fight.ts): the order of its two portals, who comes out of them and when, the two at the edges, and that nobody waits for a goblin.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  AI, ARCH, BTN, CF, EL, FIGHT, HEX, KIND, LAST, LOOSE, MAX_SEATS, RIFT, RING_PHASE, RS, T, byRing, cosTurns, courtBram, courtBrute, courtFriend, courtCalm, courtFoe, createWorld, hashWorld, loadRoom, meetRing, nextRift, onRing, paneOf, restore, riftHeldBy, riftIdle, riftWaits, ringPhase, ringSergeant, shutRift, sinTurns, snapshot, spawnEnemy, stares, step, wideOpens, type World, wideTorn } from '../src';
import { cast, inputs, put } from './ice-play';

beforeAll(() => loadRoom('opening'));

/** `n` wizards at the steps as Arcane comes. */
function arcane(n = 1, seed = 5): World {
  const w = createWorld(seed, n, { room: 'opening', checkpoint: 'court' }), st = w.ring!.state, b = w.bodies;
  for (let i = 0; i < n; i++) put(w, i, ...onRing(w, (i - (n - 1) / 2) * 1.6, 16.5));
  while (st[RS.look] < T(LOOSE.look)) step(w, inputs({}));
  st[RS.steps] = 2; st[RS.since] = 9999;
  meetRing(w, [...b.kind.keys()].find((i) => b.kind[i] === KIND.enemy && b.arch[i] === ARCH.ring)!, true, 0);
  while (ringPhase(w) !== RING_PHASE.mended) step(w, inputs({}));
  return w;
}
/** The same `at` (u from the machine's middle) as the calm after it ends. */
function fight(n = 1, at: readonly [number, number] = [31, 3], seed = 5): World {
  const w = arcane(n, seed);
  while (courtCalm(w)) step(w, inputs({}));
  for (let i = 0; i < n; i++) put(w, i, ...byRing(w, [at[0] + i * 1.5, at[1]]));
  return w;
}
const foes = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && courtFoe(w, i));
const from = (w: World, k: number): number[] => foes(w).filter((i) => w.magic!.from[i] === k + 1);
/** `s` seconds with nobody doing anything, and nobody hurt. */
function idle(w: World, s: number, each?: () => void): void {
  for (let t = 0; t < T(s); t++) { for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) w.bodies.hp[i] = w.bodies.maxHp[i]; step(w, inputs({})); each?.(); }
}
/** Portal k shut, as by a hit in this tick. */
const shut = (w: World, k: number): void => { w.events.length = 0; shutRift(w, k); w.mode.late!(w); };
const clear = (w: World): void => { for (const i of foes(w)) w.bodies.hp[i] = 0; step(w, inputs({})); };
/** The wide portal hauled open and the first of the rush out of it. */
function pouring(n = 1): World {
  const w = fight(n);
  shut(w, 0);
  idle(w, LAST.after + LAST.hauls + 0.2);
  return w;
}

/** The wide portal torn open again by the brute, `s` seconds after Arcane can shut it: he is out, and those right behind him. */
function torn(n = 1, s = 0): World {
  const w = pouring(n);
  idle(w, 2 + n); shut(w, 1);
  while (w.court!.state[CF.phase] !== FIGHT.last) idle(w, 1 / 60);
  while (w.magic!.firm[1] > 0) idle(w, 1 / 60);
  idle(w, s);
  return w;
}

describe('the near portal, then the wide one', () => {
  it('has one shaman with his glass at the near one, and nobody out of the wide one while it stands', () => {
    const w = fight();
    expect(nextRift(w)).toBe(0);
    idle(w, 5);
    expect(foes(w).filter((i) => riftHeldBy(w, i) === 0).map((i) => paneOf(w, i) >= 0)).toEqual([true]);
    expect([w.court!.state[CF.phase], from(w, 1).length, w.magic!.half[1]]).toEqual([FIGHT.near, 0, LOOSE.wide.half]);
  });

  it('is shut by one real Arcane beam, and then the wide one is hauled to its full width by its two, glass and all, with a rush out of it', () => {
    const w = fight(), m = w.magic!;
    cast(w, EL.arcane, BTN.force, m.x[0], m.y[0], 40, 0);
    expect(m.st[0]).toBe(RIFT.shut);
    idle(w, LAST.after + LAST.hauls + 0.1);
    expect([w.court!.state[CF.phase], m.half[1], nextRift(w)]).toEqual([FIGHT.pours, LAST.half, 1]);
    expect(wideOpens(w)).toBeGreaterThan(LAST.hauls);
    expect(foes(w).filter((i) => riftHeldBy(w, i) === 1).length).toBe(2);
    idle(w, 3);
    expect(from(w, 1).length).toBeGreaterThanOrEqual(4);
  });

  it('is hauled open as well for whoever walks up to it, and after a while whatever anybody does', () => {
    const near = fight(1, [14, -10]);
    idle(near, 1); expect(near.court!.state[CF.phase]).toBe(FIGHT.widens);
    const never = fight();
    idle(never, LAST.anyway + 1); expect(never.court!.state[CF.phase]).not.toBe(FIGHT.near);
  });

  it('doesn\'t give while it is being hauled and the rush comes out, and does with the next hit after', () => {
    const w = fight();
    shut(w, 0); idle(w, LAST.after + 0.3);
    shut(w, 1); expect(w.magic!.st[1]).toBe(RIFT.open); expect(w.magic!.bit[1]).toBe(w.clock[0]); // (it flinches)
    idle(w, LAST.hauls); expect(w.court!.state[CF.phase]).toBe(FIGHT.pours);
    shut(w, 1); idle(w, 0.1); expect(w.court!.state[CF.phase]).toBe(FIGHT.pours);
    idle(w, LAST.rush * LAST.quick); shut(w, 1); idle(w, 0.1);
    expect(w.court!.state[CF.phase]).toBe(FIGHT.fists);
  });

  it('can\'t be shut before it has been hauled: by a beam in the calm, from far off, or swept on from the near one', () => {
    const real = (w: World, k: number, hold = 40): void => cast(w, EL.arcane, BTN.force, w.magic!.x[k], w.magic!.y[k], hold, 0);
    const far = fight(), m = far.magic!;
    put(far, 0, m.x[1] + 15 * cosTurns(m.face[1]), m.y[1] + 15 * sinTurns(m.face[1]));
    real(far, 1);
    expect([m.st[1], far.court!.state[CF.phase]]).toEqual([RIFT.open, FIGHT.widens]); // (and it sets them off)

    const calm = arcane();
    put(calm, 0, ...byRing(calm, [21, -14]));
    real(calm, 1);
    expect([courtCalm(calm), calm.magic!.st[1], calm.court!.state[CF.phase]]).toEqual([true, RIFT.open, FIGHT.near]);
    while (courtCalm(calm)) step(calm, inputs({}));
    idle(calm, 0.1); expect(calm.court!.state[CF.phase]).toBe(FIGHT.widens);

    const swept = fight();
    real(swept, 0); expect(swept.magic!.st[0]).toBe(RIFT.shut);
    real(swept, 1, 10);
    expect([swept.magic!.st[1], swept.court!.state[CF.phase]]).toEqual([RIFT.open, FIGHT.widens]);
    idle(swept, LAST.hauls + 2); shut(swept, 1); idle(swept, 0.1);
    expect(swept.court!.state[CF.phase]).toBe(FIGHT.fists);
    expect(swept.court!.state[CF.out]).toBeGreaterThan(0);
  });

  it('goes on being hauled when its two come back to it, and their panes cover the way it opens, whoever is about', () => {
    const w = fight(), b = w.bodies, wl = w.walls;
    shut(w, 0); put(w, 0, ...byRing(w, [27, -8]));
    idle(w, LAST.after + 0.6);
    const two = foes(w).filter((i) => riftHeldBy(w, i) === 1);
    for (const i of two) b.stun[i] = T(2);
    idle(w, 1.9); expect(w.magic!.half[1]).toBeLessThan(LAST.half - 0.3);
    idle(w, 2.5); expect(w.magic!.half[1]).toBe(LAST.half);
    for (const i of two) {
      const p = paneOf(w, i), dx = (wl.x1[p] + wl.x2[p]) / 2 - b.x[i], dy = (wl.y1[p] + wl.y2[p]) / 2 - b.y[i];
      expect(dx * cosTurns(w.magic!.face[1]) + dy * sinTurns(w.magic!.face[1])).toBeGreaterThan(HEX.ahead * 0.8);
    }
  });

  it('lets more through for more wizards, and never more at once than there is room for', () => {
    const most = [1, 2, 4].map((n) => { const w = pouring(n); let top = 0; idle(w, 14, () => { top = Math.max(top, from(w, 1).length); }); return top; });
    expect(most[0]).toBeLessThanOrEqual(LAST.cap + 1); expect(most[1]).toBeGreaterThan(most[0]); expect(most[2]).toBeGreaterThan(most[1]);
    expect(most[2]).toBeLessThanOrEqual(Math.round(LAST.cap * 2.5) + 3); // (its casters come on top)
  });
});

describe('Arcane at the wide portal', () => {
  it('snaps it nearly shut on the brute\'s fists, throws its holders off it, and he tears it open and climbs out', () => {
    const w = pouring(), m = w.magic!, b = w.bodies;
    idle(w, 2);
    const two = foes(w).filter((i) => riftHeldBy(w, i) === 1);
    shut(w, 1); idle(w, 0.4);
    expect([w.court!.state[CF.phase], m.st[1], m.half[1]]).toEqual([FIGHT.fists, RIFT.open, LAST.fists.half]);
    for (const i of two) { expect(riftHeldBy(w, i)).toBe(-1); expect(paneOf(w, i)).toBe(-1); expect(b.stun[i]).toBeGreaterThan(0); expect(m.el[i]).toBeGreaterThan(0); }
    const br = courtBrute(w, true), came = w.court!.state[CF.out];
    expect(br).toBeGreaterThan(0);
    idle(w, LAST.fists.breath - 0.6);
    expect([w.court!.state[CF.phase], w.court!.state[CF.out]]).toEqual([FIGHT.fists, came]);
    idle(w, 0.4 + LAST.tears.takes);
    expect([w.court!.state[CF.phase], m.half[1]]).toEqual([FIGHT.last, LAST.tears.half]);
    expect([LAST.tears.half < LAST.half * 0.75, wideTorn(w)]).toEqual([true, 1]);
    expect(Math.hypot(b.x[br] - m.x[1], b.y[br] - m.y[1])).toBeGreaterThan(LAST.tears.out - 0.3);
    idle(w, 3);
    expect(foes(w).filter((i) => m.el[i] === EL.life).length).toBe(1); expect(w.court!.state[CF.out]).toBeGreaterThanOrEqual(LAST.behind.rush - 1);
    shut(w, 1); expect(m.st[1]).toBe(RIFT.shut);
  });

  it('does so with nobody left to hold it, too', () => {
    const w = pouring();
    idle(w, 2); clear(w); shut(w, 1); idle(w, 0.2);
    expect(w.court!.state[CF.phase]).toBe(FIGHT.fists);
    idle(w, LAST.fists.breath + LAST.tears.takes + 0.2);
    expect(w.court!.state[CF.phase]).toBe(FIGHT.last); expect(courtBrute(w)).toBeGreaterThan(0);
  });

  it('a hit on his fists holds him back a moment, whatever they do for no longer than so much, and never kills him', () => {
    const until = (each?: (w: World) => void): number => { const w = pouring(); idle(w, 2); shut(w, 1); let t = 0; while (w.court!.state[CF.phase] !== FIGHT.last && t < 2000) { idle(w, 1 / 60); each?.(w); t++; } expect(courtBrute(w)).toBeGreaterThan(0); return t; };
    const plain = until(), hit = until((w) => { const i = courtBrute(w, true); if (i > 0) { w.bodies.hp[i] -= 40; w.bodies.lastHit[i] = w.clock[0] - 1; } });
    expect(hit - plain).toBeGreaterThan(T(LAST.fists.most) - 5); expect(hit - plain).toBeLessThanOrEqual(T(LAST.fists.most) + 5);
  });

  it('has one caster about at once for a lone wizard, Fire first, and more for more', () => {
    const loose = (w: World): number[] => foes(w).filter((i) => w.magic!.el[i] > 0);
    for (const [n, most] of [[1, 1], [2, 2], [4, 3]]) {
      const w = pouring(n), first: number[] = []; let top = 0;
      idle(w, 18, () => { const l = loose(w); top = Math.max(top, l.length); if (l.length && !first.length) first.push(w.magic!.el[l[0]]); });
      expect([top, first[0]], `${n}`).toEqual([most, EL.fire]);
    }
  });

  it('isn\'t stopped from pouring by goblins in ice, and there are never more than half as many again', () => {
    const w = pouring(), b = w.bodies; let top = 0;
    idle(w, 14, () => { for (const i of from(w, 1)) if (b.arch[i] === ARCH.swarmer) b.frozen[i] = 60; top = Math.max(top, from(w, 1).length); });
    expect(top).toBeGreaterThan(LAST.cap); expect(top).toBeLessThanOrEqual(Math.ceil(LAST.cap * 1.5));
  });
});

describe('the four soldiers', () => {
  it('come running as it is hauled wide, take their places beside the beam\'s way, and get up again', () => {
    for (const n of [1, 4]) {
      const w = pouring(n), b = w.bodies, four = [...b.kind.keys()].filter((i) => courtFriend(w, i) >= 0);
      expect(four.length).toBe(4);
      let nearest = 99;
      idle(w, 7, () => { for (const i of foes(w)) if (b.arch[i] === ARCH.swarmer) b.hp[i] = 0; });
      for (const i of four) { const [x, y] = byRing(w, LAST.friends.at[courtFriend(w, i)]); nearest = Math.min(nearest, Math.abs(b.x[i] - w.magic!.x[1])); expect(Math.hypot(b.x[i] - x, b.y[i] - y), `${n}: ${courtFriend(w, i)}`).toBeLessThan(1); }
      expect(nearest).toBeGreaterThan(LAST.half);
      b.hp[four[0]] = 0.5; idle(w, 0.1); expect(b.down[four[0]]).toBeGreaterThan(0);
      idle(w, LAST.out + 0.5); expect(b.down[four[0]]).toBe(0); expect(courtFriend(w, four[0])).toBe(0);
    }
  });

  it('never go for a caster or whoever holds a portal', () => {
    const w = pouring(4), b = w.bodies;
    idle(w, 20, () => { for (let i = MAX_SEATS; i < b.kind.length; i++) if (courtFriend(w, i) >= 0 && b.target[i] >= 0) expect(b.arch[b.target[i]]).not.toBe(ARCH.shaman); });
  });
});

describe('a portal shut', () => {
  it('leaves whoever was halfway through on this side, standing and staring', () => {
    const held = fight();
    for (const i of from(held, 0)) held.bodies.hp[i] = 0;
    step(held, inputs({}));
    shut(held, 0); step(held, inputs({}));
    const left = from(held, 0);
    expect(left.length).toBe(1); expect(stares(held, left[0])).toBe(true);
    const at = [held.bodies.x[left[0]], held.bodies.y[left[0]]];
    idle(held, 1);
    expect(Math.hypot(held.bodies.x[left[0]] - at[0], held.bodies.y[left[0]] - at[1])).toBeLessThan(0.4);
  });

  it('spills the rest of the rush if it goes before they are out, apart from each other, and takes its holders with it', () => {
    const w = torn();
    clear(w); w.court!.state[CF.out] = 2; w.magic!.firm[1] = 0;
    shut(w, 1); step(w, inputs({}));
    const all = from(w, 1), b = w.bodies;
    expect(all.length).toBe(LAST.behind.rush - 2);
    for (const i of all) for (const j of all) if (i < j) expect(Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j])).toBeGreaterThan(0.2);
    idle(w, 1);
    expect(foes(w).some((i) => paneOf(w, i) >= 0)).toBe(false);
  });
});

describe('Arcane held on the wide portal', () => {
  it('never shuts it for good before the brute has had it, whichever tick it lands on', () => {
    const w = fight();
    shut(w, 0);
    for (let t = 0; t < T(20) && w.court!.state[CF.phase] !== FIGHT.fists; t++) { idle(w, 1 / 60); if (w.court!.state[CF.phase] > FIGHT.near) shut(w, 1); expect(w.magic!.st[1]).toBe(RIFT.open); }
    expect(w.court!.state[CF.phase]).toBe(FIGHT.fists);
  });
});

describe('for those who fight the goblins first', () => {
  /** Goblins alive after each swell is out, everybody else spared: how many each swell was. */
  const swells = (w: World, s: number): number[] => {
    const st = w.court!.state, out: number[] = [];
    let was = 0;
    idle(w, s, () => {
      if (st[CF.swell] && st[CF.comes] === 0 && was > 0) out.push(foes(w).filter((i) => w.bodies.arch[i] === ARCH.swarmer).length);
      was = st[CF.comes]!;
      if (!st[CF.comes]) for (const i of foes(w)) if (w.bodies.arch[i] === ARCH.swarmer) w.bodies.hp[i] = 0;
    });
    return out;
  };

  it('has the goblins come in smaller and smaller swells once Arcane has been left alone for a while, down to two', () => {
    const w = fight();
    idle(w, LAST.tires.after - 1);
    expect(w.court!.state[CF.swell]).toBe(0);
    const n = swells(w, 60);
    expect(n.slice(0, 4)).toEqual([LAST.tires.first, 3, 2, 2]);
    expect(n.every((x) => x >= LAST.tires.least)).toBe(true);
  });

  it('starts over with the first touch of Arcane at a portal, and tires sooner the next time', () => {
    const w = fight(), m = w.magic!;
    idle(w, LAST.tires.after + 10);
    expect(riftIdle(w)).toBeGreaterThan(LAST.tires.after);
    cast(w, EL.arcane, BTN.force, m.x[0], m.y[0], 40, 0);
    expect(riftIdle(w)).toBeLessThan(2);
    expect(w.court!.state[CF.swell]).toBe(0);
    idle(w, LAST.tires.again + 12, () => { for (const i of foes(w)) if (w.bodies.arch[i] === ARCH.swarmer) w.bodies.hp[i] = 0; });
    expect(riftIdle(w)).toBeLessThan(LAST.tires.after);
    expect(w.court!.state[CF.swell]).toBeGreaterThan(0);
  });

  it('brings the brute back with the wounds he had when everybody was down', () => {
    const w = torn(), b = w.bodies, i = courtBrute(w);
    // (nobody else about: the one who mends him would)
    for (const f of foes(w)) if (f !== i) b.hp[f] = 0;
    b.hp[i] = 50; step(w, inputs({}));
    b.hp[0] = -60;
    for (let t = 0; t < T(30) && !(w.ring!.state[RS.down] === 0 && w.court!.state[CF.phase] === FIGHT.fists); t++) step(w, inputs({}));
    step(w, inputs({})); step(w, inputs({}));
    expect(w.court!.state[CF.phase]).toBe(FIGHT.fists);
    // (in the portal nothing brings him down; the wounds count again once he is out)
    const back = courtBrute(w);
    while (w.court!.state[CF.phase] !== FIGHT.last) { b.hp[back] -= 60; idle(w, 1 / 60); expect(courtBrute(w)).toBe(back); }
    expect(b.hp[back]).toBeLessThanOrEqual(60);
  });
});

describe('winning', () => {
  it('stops them with the casters down, and the portal hangs there till Arcane comes, however late', () => {
    const w = torn(1, 1);
    // (whoever is left of the camp comes, and then nobody)
    idle(w, 60, () => { for (const i of foes(w)) w.bodies.hp[i] = 0; });
    expect([foes(w).length, w.magic!.st[1], w.ring!.state[RS.over]]).toEqual([0, RIFT.open, 0]);
    expect(riftWaits(w)).toBeGreaterThan(18);
    put(w, 0, ...byRing(w, [21, -14]));
    cast(w, EL.arcane, BTN.force, w.magic!.x[1], w.magic!.y[1], 40, 0);
    expect(w.magic!.st[1]).toBe(RIFT.shut);
    idle(w, 0.2);
    expect(w.ring!.state[RS.over]).toBe(1);
  });

  it('counts the near one as waiting as well once its caster is dead, whoever else is about', () => {
    const w = fight();
    for (const i of foes(w)) if (riftHeldBy(w, i) === 0) w.bodies.hp[i] = 0;
    idle(w, 10);
    expect(foes(w).length).toBeGreaterThan(0); expect(riftWaits(w)).toBeGreaterThan(9);
  });

  it('doesn\'t wait for a goblin that can\'t get to anybody', () => {
    const w = torn();
    shut(w, 1); step(w, inputs({}));
    for (const i of foes(w).slice(1)) w.bodies.hp[i] = 0;
    const stuck = foes(w)[0], [x, y] = byRing(w, [-20, -20]);
    let t = 0;
    for (; t < T(LAST.longest + 5) && !w.ring!.state[RS.over]; t++) { w.bodies.x[stuck] = x; w.bodies.y[stuck] = y; idle(w, 1 / 60); }
    expect(t).toBeLessThan(T(LAST.lost + 1));
  });

  it('is over in the end with a goblin that nobody ever hits', () => {
    const w = torn();
    shut(w, 1);
    let t = 0;
    for (; t < T(LAST.longest + 5) && !w.ring!.state[RS.over]; t++) idle(w, 1 / 60);
    expect(t).toBeLessThan(T(LAST.longest + 1));
  });
});

describe('the two at the edges', () => {
  it('are at their posts, fight, and leave the portals to the wizards', () => {
    const w = pouring(), b = w.bodies, bram = courtBram(w), her = ringSergeant(w);
    let shoved = 0, hit = 0;
    for (let k = 0; k < 6; k++) { spawnEnemy(w, ARCH.swarmer, ...byRing(w, [(k & 1 ? LAST.her : LAST.bram).at[0] + 1 - k * 0.3, (k & 1 ? LAST.her : LAST.bram).at[1] + 2])); }
    idle(w, 25, () => { shoved += w.court!.state[CF.shove] === T(LAST.shove.push) ? 1 : 0; hit += b.ai[bram] === AI.windup ? 1 : 0; });
    expect(Math.hypot(b.x[her] - byRing(w, LAST.her.at)[0], b.y[her] - byRing(w, LAST.her.at)[1])).toBeLessThan(3);
    expect(Math.hypot(b.x[bram] - byRing(w, LAST.bram.at)[0], b.y[bram] - byRing(w, LAST.bram.at)[1])).toBeLessThan(LAST.bram.keep + 3);
    expect(shoved).toBeGreaterThan(0); expect(hit).toBeGreaterThan(0);
    expect(w.magic!.st[1]).toBe(RIFT.open);
  });

  it('sees Bram finish whoever is left once both are shut, for wizards who only stand there', () => {
    for (const n of [1, 4]) {
      const w = torn(n);
      shut(w, 1);
      for (let i = 0; i < n; i++) put(w, i, ...byRing(w, [-30, 5 + i]));
      step(w, inputs({})); step(w, inputs({}));
      for (const i of foes(w)) expect(w.bodies.hp[i]).toBeLessThanOrEqual(w.bodies.arch[i] === ARCH.brute ? LAST.bruteLeft : LAST.hpLeft);
      let killed = 0;
      const was = foes(w).length;
      idle(w, LAST.longest + 0.5, () => { if (w.court!.state[CF.shut] < T(LAST.longest) - 2 && !w.ring!.state[RS.over]) killed = was - foes(w).length; });
      expect(killed, `${n}`).toBeGreaterThan(1);
      expect(w.ring!.state[RS.over]).toBe(1);
    }
  });

  it('doesn\'t let her walk while she is frozen', () => {
    const w = fight(), i = ringSergeant(w), b = w.bodies;
    shut(w, 0); idle(w, LAST.after + 0.3);
    b.frozen[i] = T(2);
    const at = [b.x[i], b.y[i]]; idle(w, 1);
    expect(Math.hypot(b.x[i] - at[0], b.y[i] - at[1])).toBeLessThan(0.05);
  });

  it('gets Bram up again when he is out of health', () => {
    const w = pouring(), i = courtBram(w);
    w.bodies.hp[i] = 0.5; idle(w, 0.1);
    expect(w.bodies.down[i]).toBeGreaterThan(0);
    idle(w, LAST.out + 0.5);
    expect(courtBram(w)).toBe(i); expect(w.bodies.down[i]).toBe(0);
  });
});

it('starts the rush again for a party that was all down', () => {
  const w = pouring(), b = w.bodies;
  idle(w, 3);
  for (let t = 0; t < T(LOOSE.retry + 1); t++) { if (!w.ring!.state[RS.down] && t < 5) { b.hp[0] = 0; } step(w, inputs({})); if (w.court!.state[CF.out] === 0) break; }
  expect(w.court!.state[CF.out]).toBe(0);
  expect(w.magic!.st).toContain(RIFT.shut); // what they had shut stays shut
});

it('replays the same from a snapshot in the middle of the haul', () => {
  const w = fight(2);
  shut(w, 0); idle(w, LAST.after + 0.9);
  const at = snapshot(w), end = (): number => { for (let t = 0; t < T(6); t++) step(w, inputs({ 0: { moveY: -127 } })); return hashWorld(w); };
  const once = end();
  restore(w, at);
  expect(end()).toBe(once);
});
