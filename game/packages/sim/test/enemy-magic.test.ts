/** Magic that enemies hold (enemy-magic.ts), in its test room (portals.ts), by real inputs. */
import { describe, expect, it } from 'vitest';
import {
  AIM_UNIT, ARCH, BTN, DEVICE, EL, EV, HEX, KIND, MAX_SEATS, MAX_WALLS, NO_INPUT, RIFT, RITE, T, buffers, createWorld, devSpawnAlly, devSpawnEnemy, holdRift, holderSpot, isEnemyGlass, layRift, paneOf, quantize, restore, riftHeld, snapshot, startRite, step,
  type PlayerInput, type World,
} from '../src';

const room = (checkpoint?: string, players = 1): World => createWorld(7, players, { room: 'portals', checkpoint });
const enemies = (w: World, arch: number): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0);
const put = (w: World, i: number, x: number, y: number): void => { const b = w.bodies; b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; };
const run = (w: World, n: number, p: Partial<PlayerInput> = {}, each?: () => void): number[] => {
  const seen: number[] = [];
  for (let t = 0; t < n; t++) { each?.(); step(w, [{ ...NO_INPUT, ...p }, NO_INPUT, NO_INPUT, NO_INPUT]); for (const e of w.events) if (e.ev) seen.push(e.ev); }
  return seen;
};
/** Seat 0 takes up `els`, then holds `button` for `hold` ticks and lets go, aimed at (x, y) and standing where it stands. */
function cast(w: World, els: number[], button: number, x: number, y: number, hold: number, after = 20): number[] {
  const b = w.bodies, at = [b.x[0], b.y[0]], seen: number[] = [];
  const aim = quantize({ ...NO_INPUT, aimX: (x - at[0]) / AIM_UNIT, aimY: (y - at[1]) / AIM_UNIT }), a = { aimX: aim.aimX, aimY: aim.aimY };
  const still = () => { put(w, 0, at[0], at[1]); b.hp[0] = b.maxHp[0]; b.stun[0] = 0; };
  for (const e of els) seen.push(...run(w, 1, { ...a, press0: e }, still));
  seen.push(...run(w, 1, a, still), ...run(w, hold, { ...a, buttons: button }, still), ...run(w, after, a, still));
  return seen;
}
/** The glass room with the shaman alone behind his pane, seat 0 `dist` south of it. */
function glassed(dist = 5): { w: World; sh: number; k: number; y: number } {
  const w = room(), [sh] = enemies(w, ARCH.shaman);
  for (const i of enemies(w, ARCH.swarmer)) w.bodies.kind[i] = KIND.none;
  put(w, 0, w.bodies.x[sh], w.bodies.y[sh] + 9);
  for (let t = 0; t < 120 && paneOf(w, sh) < 0; t++) run(w, 1);
  const k = paneOf(w, sh), y = w.walls.y1[k];
  put(w, 0, w.bodies.x[sh], y + dist);
  return { w, sh, k, y };
}
/** A portal room run until its portal is open, seat 0 kept well and out of the way. */
function opened(at: 'portal' | 'wide'): World {
  const w = room(at);
  for (let t = 0; t < T(12) && w.magic!.st[0] !== RIFT.open; t++) run(w, 1, {}, () => put(w, 0, 0, 14));
  expect(w.magic!.st[0]).toBe(RIFT.open);
  return w;
}
const clearGoblins = (w: World): void => { for (const i of enemies(w, ARCH.swarmer)) w.bodies.kind[i] = KIND.none; };

describe('a shaman behind his glass', () => {
  it('raises a pane between himself and the wizard, and stays behind it', () => {
    const { w, sh, k, y } = glassed(8), b = w.bodies;
    expect(k).toBeGreaterThanOrEqual(0);
    expect(y).toBeCloseTo(b.y[sh] + HEX.ahead, 1);
    const at = [b.x[sh], b.y[sh]];
    run(w, T(4), {}, () => { b.hp[0] = b.maxHp[0]; put(w, 0, at[0], y + 8); });
    expect(Math.hypot(b.x[sh] - at[0], b.y[sh] - at[1])).toBeLessThan(0.3);
  });

  it('stops a wizard, and lets goblins walk through', () => {
    const { w, sh, k, y } = glassed(3), b = w.bodies;
    run(w, T(1.5), { moveY: -127 }, () => { b.hp[0] = b.maxHp[0]; w.walls.hp[k] = HEX.pool; });
    expect(b.y[0]).toBeGreaterThan(y);
    const g = devSpawnEnemy(w, ARCH.swarmer, b.x[sh], b.y[sh] - 2);
    put(w, 0, b.x[sh], y + 6);
    run(w, T(2), {}, () => { b.hp[0] = b.maxHp[0]; put(w, 0, b.x[sh], y + 6); });
    expect(b.y[g]).toBeGreaterThan(y); // straight through, not round
    expect(Math.abs(b.x[g] - b.x[sh])).toBeLessThan(HEX.wide / 2);
  });

  it('stops a beam, which reaches him once the glass is gone', () => {
    const { w, sh, k } = glassed(), hp = w.bodies.hp[sh];
    cast(w, [EL.fire], BTN.force, w.bodies.x[sh], w.bodies.y[sh], 30, 1);
    expect(w.bodies.hp[sh]).toBe(hp);
    expect(w.walls.hp[k]).toBeLessThan(HEX.pool);
    w.walls.type[k] = 0; w.magic!.glassT[sh] = T(HEX.again);
    cast(w, [EL.fire], BTN.force, w.bodies.x[sh], w.bodies.y[sh], 30, 1);
    expect(w.bodies.hp[sh]).toBeLessThan(hp);
  });

  it('is undone, glass and all, by a burst that reaches him too', () => {
    const { w, sh, k } = glassed(1.2);
    cast(w, [EL.arcane], BTN.weapon, w.bodies.x[sh], w.bodies.y[sh], 1, 20);
    expect(w.walls.type[k]).toBe(0);
    expect(w.magic!.undone[sh]).toBeGreaterThan(0);
  });

  it('is burst fast by Arcane and worn down slowly by anything else', () => {
    const secs = (el: number): number => {
      const { w, sh, k } = glassed(), at = w.bodies.x[sh], y = w.bodies.y[sh];
      for (let t = 0; t < 40; t++) {
        const from = w.clock[0];
        cast(w, [el], BTN.force, at, y, 70, 10);
        if (w.walls.type[k] === 0) return (t * 82 + (w.clock[0] - from)) / 60;
      }
      return Infinity;
    };
    const arcane = secs(EL.arcane);
    expect(arcane).toBeLessThan(1.5);
    for (const el of [EL.fire, EL.cold, EL.water]) expect(secs(el)).toBeGreaterThan(arcane * 2);
  });

  it('goes when he falls, and comes back a while after it is burst', () => {
    const { w, sh, k } = glassed();
    w.bodies.hp[sh] = 0; run(w, 2);
    expect(w.walls.type[k]).toBe(0);
    const two = glassed();
    cast(two.w, [EL.arcane, EL.arcane, EL.arcane], BTN.force, two.w.bodies.x[two.sh], two.w.bodies.y[two.sh], 60);
    expect(paneOf(two.w, two.sh)).toBe(-1);
    const tend = () => { two.w.bodies.hp[0] = two.w.bodies.maxHp[0]; two.w.bodies.hp[two.sh] = 60; put(two.w, 0, 0, -1); };
    run(two.w, T(HEX.again - 3), {}, tend);
    expect(paneOf(two.w, two.sh)).toBe(-1);
    run(two.w, T(5), {}, tend);
    expect(paneOf(two.w, two.sh)).toBeGreaterThanOrEqual(0);
  });

  it('never outlives a cleared room: no pane is left without its owner', () => {
    const { w } = glassed();
    startRite(w, RITE.portal); // its shaman may well take the old one's slot
    for (let k = 0; k < MAX_WALLS; k++) expect(isEnemyGlass(w, k)).toBe(false);
  });

  it('is let go by a shaman sent to a portal, who raises another there', () => {
    const { w, sh } = glassed(8), b = w.bodies;
    layRift(w, 0, 0, -16, 0.25, 1.6, 0); holdRift(w, 0, 1, sh);
    run(w, T(12), {}, () => { b.hp[0] = 100; put(w, 0, 0, -8); });
    expect(w.magic!.st[0]).toBe(RIFT.open);
    const k = paneOf(w, sh), wl = w.walls;
    expect(k).toBeGreaterThanOrEqual(0);
    expect(Math.hypot((wl.x1[k] + wl.x2[k]) / 2 - b.x[sh], (wl.y1[k] + wl.y2[k]) / 2 - b.y[sh])).toBeLessThan(HEX.ahead + HEX.stray);
  });

  it('a soldier on your side beats it down', () => {
    const { w, sh, k, y } = glassed(9), i = devSpawnAlly(w, ARCH.soldier, w.bodies.x[sh], y + 1.5);
    run(w, T(8), {}, () => { w.bodies.hp[i] = w.bodies.maxHp[i]; put(w, 0, 0, 14); });
    expect(w.walls.type[k] === 0 || w.walls.hp[k] < HEX.pool).toBe(true);
  });
});

describe('a portal', () => {
  it('is hauled open by a shaman, and goblins come through up to its cap', () => {
    const w = opened('portal');
    run(w, T(10), {}, () => { w.bodies.hp[0] = w.bodies.maxHp[0]; put(w, 0, 0, 16); });
    expect(enemies(w, ARCH.swarmer).length).toBe(w.magic!.cap[0]);
    expect(riftHeld(w, 0)).toBe(true);
  });

  it('stays open when its holder falls, and nobody comes through', () => {
    const w = opened('portal');
    w.bodies.hp[enemies(w, ARCH.shaman)[0]] = 0; run(w, 2); clearGoblins(w);
    devSpawnEnemy(w, ARCH.brute, 20, -18); // somebody still up, so the room waits
    run(w, T(5), {}, () => { put(w, 0, 0, 14); w.bodies.hp[0] = 100; });
    expect(w.magic!.st[0]).toBe(RIFT.open);
    expect(enemies(w, ARCH.swarmer)).toHaveLength(0);
  });

  it('either of two holders keeps a wide one going', () => {
    const w = opened('wide'), two = enemies(w, ARCH.shaman);
    expect(two).toHaveLength(2);
    w.bodies.hp[two[0]] = 0; run(w, 2); clearGoblins(w);
    run(w, T(3), {}, () => { put(w, 0, 0, 14); w.bodies.hp[0] = 100; });
    expect(enemies(w, ARCH.swarmer).length).toBeGreaterThan(0);
  });

  // where the wizard stands, u south of the portal, and how it is cast: one rune each time
  const forms: [string, number, number, number, number?][] = [
    ['a beam', BTN.force, 7, 12], ['a cast placed on it', BTN.area, 7, 30, 120], ['a burst', BTN.weapon, 2.4, 40, 40],
  ];
  it.each(forms)('is shut by one Arcane hit of %s, which bursts its holders\' glass', (_name, button, dist, hold, after = 20) => {
    const w = opened('wide'), two = enemies(w, ARCH.shaman), b = w.bodies;
    clearGoblins(w);
    // near enough for both to have raised their glass
    for (let t = 0; t < T(3) && two.some((i) => paneOf(w, i) < 0); t++) run(w, 1, {}, () => { clearGoblins(w); put(w, 0, 0, -13 + 8); b.hp[0] = 100; });
    expect(two.every((i) => paneOf(w, i) >= 0)).toBe(true);
    clearGoblins(w); put(w, 0, 0, -13 + dist);
    const seen = cast(w, [EL.arcane], button, 0, -13, hold, after);
    expect(seen).toContain(EV.riftShut);
    expect(w.magic!.st[0]).toBe(RIFT.shut);
    expect(two.map((i) => paneOf(w, i))).toEqual([-1, -1]);
    expect(enemies(w, ARCH.tear)).toHaveLength(0);
  });

  it('is shut by Arcane on a holder\'s glass, and by an Arcane blade on the portal', () => {
    const w = opened('wide'), two = enemies(w, ARCH.shaman), b = w.bodies;
    for (let t = 0; t < T(3) && paneOf(w, two[1]) < 0; t++) run(w, 1, {}, () => { clearGoblins(w); put(w, 0, 0, -5); b.hp[0] = 100; });
    const k = paneOf(w, two[1]);
    put(w, 0, b.x[two[1]] + 1, b.y[two[1]] + 6);
    cast(w, [EL.arcane], BTN.force, (w.walls.x1[k] + w.walls.x2[k]) / 2, (w.walls.y1[k] + w.walls.y2[k]) / 2, 12);
    expect(w.magic!.st[0]).toBe(RIFT.shut);

    const v = opened('portal');
    clearGoblins(v); put(v, 0, 0, -11.2);
    cast(v, [EL.sigil, EL.arcane], BTN.weapon, 0, -13, 1, 45);
    expect(v.seats.weapon[0]).toBe(EL.arcane);
    cast(v, [], BTN.force, 0, -13, 2, 40);
    expect(v.magic!.st[0]).toBe(RIFT.shut);
  });

  it('lets everything else through', () => {
    for (const el of [EL.fire, EL.cold, EL.lightning, EL.earth, EL.water, EL.life]) {
      const w = opened('portal');
      clearGoblins(w); w.bodies.kind[enemies(w, ARCH.shaman)[0]] = KIND.none; put(w, 0, 0, -13 + 1.5); // (his glass would be in the way)
      const far = devSpawnEnemy(w, ARCH.brute, 0, -13 - 1.5), hp = w.bodies.hp[far];
      cast(w, [el], BTN.force, 0, -16, 40);
      expect(w.magic!.st[0]).toBe(RIFT.open);
      if (el !== EL.life) expect(w.bodies.hp[far], `element ${el}`).toBeLessThan(hp);
    }
  });

  it.each(['frozen', 'stun'] as const)('brings nobody through while its holder is held (%s)', (how) => {
    const w = opened('portal'), [sh] = enemies(w, ARCH.shaman);
    clearGoblins(w);
    run(w, T(4), {}, () => { put(w, 0, 0, 14); w.bodies.hp[0] = 100; w.bodies[how][sh] = 30; });
    expect(enemies(w, ARCH.swarmer)).toHaveLength(0);
  });

  /** An open portal with nobody by it, and somebody far off still up. */
  const alone = (): World => {
    const w = opened('portal');
    devSpawnEnemy(w, ARCH.brute, 28, -18);
    w.bodies.kind[enemies(w, ARCH.shaman)[0]] = KIND.none; clearGoblins(w);
    for (const i of enemies(w, ARCH.brute)) w.bodies.stun[i] = T(60);
    return w;
  };

  it('wakes a glyph of Arcane laid at it, which shuts it, and no other', () => {
    for (const els of [[EL.sigil], [EL.sigil, EL.fire], [EL.sigil, EL.arcane]]) {
      const w = alone(), dv = w.devices, glyph = () => [...dv.type.keys()].find((k) => dv.type[k] === DEVICE.glyph) ?? -1;
      put(w, 0, 0, -8);
      cast(w, els, BTN.area, 0, -11.5, 10, 25);
      const k = glyph(), full = dv.charges[k];
      expect(k).toBeGreaterThanOrEqual(0);
      run(w, T(5), {}, () => { put(w, 0, 0, 14); });
      if (els[1] === EL.arcane) expect(w.magic!.st[0]).toBe(RIFT.shut);
      else { expect(w.magic!.st[0]).toBe(RIFT.open); expect(dv.charges[k]).toBe(full); }
    }
  });

  it('stays where it is under a wizard\'s wall, and never burns or gets wet', () => {
    const w = alone(), b = w.bodies, tears = enemies(w, ARCH.tear), at = tears.map((i) => [b.x[i], b.y[i]]);
    put(w, 0, 0, -9);
    cast(w, [EL.shield, EL.earth], BTN.area, 0, -13, 2, 60);
    cast(w, [EL.fire], BTN.area, 0, -13, 2, 60);
    cast(w, [EL.water], BTN.area, 0, -13, 2, 60);
    expect(tears.map((i) => [b.x[i], b.y[i]])).toEqual(at);
    for (const i of tears) expect([b.burn[i], b.wet[i], b.chill[i]]).toEqual([0, 0, 0]);
  });

  it('is no target for a blade without Arcane: a swing still finds the goblin beside it', () => {
    const w = alone(), b = w.bodies, g = devSpawnEnemy(w, ARCH.brute, 1.9, -11.2);
    put(w, 0, 0, -11.2);
    b.stun[g] = T(20); const hp = b.hp[g];
    cast(w, [EL.sigil, EL.fire], BTN.weapon, 1.9, -11.2, 1, 45);
    b.stun[g] = T(20); put(w, g, 1.9, -11.2); b.hp[g] = hp;
    cast(w, [], BTN.force, 0.7, -12.9, 2, 40);
    expect(b.hp[g]).toBeLessThan(hp);
  });

  it('falls back to a rip when whoever is hauling it dies', () => {
    const w = room('portal'), [sh] = enemies(w, ARCH.shaman);
    for (let t = 0; t < T(8) && w.magic!.st[0] !== RIFT.hauling; t++) run(w, 1, {}, () => put(w, 0, 0, 14));
    run(w, T(1)); w.bodies.hp[sh] = 0; run(w, 3);
    expect(w.magic!.st[0]).toBe(RIFT.rip);
    expect(enemies(w, ARCH.tear)).toHaveLength(0);
  });
});

describe('the room', () => {
  it('goes on to the next stage when nobody is left, and round again', () => {
    const w = room(), next = () => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0; run(w, T(3.5)); return w.enc.state[1]; };
    expect(w.enc.state[1]).toBe(RITE.glass);
    expect([next(), next(), next(), next(), next(), next(), next()]).toEqual([RITE.portal, RITE.wide, RITE.fire, RITE.cold, RITE.life, RITE.shield, RITE.glass]);
  });

  it('a holder stands beside the portal, clear of its opening', () => {
    const w = opened('wide');
    for (const side of [0, 1]) expect(Math.abs(holderSpot(w, 0, side)[0])).toBeGreaterThan(w.magic!.half[0]);
  });

  it('replays the same from a snapshot, glass and portals and all', () => {
    const w = opened('wide');
    const inputs = (t: number): PlayerInput[] => [quantize({ ...NO_INPUT, moveY: t < 90 ? -127 : 0, aimY: -200, press0: t % 100 === 20 ? EL.arcane : 0, buttons: t % 100 > 22 && t % 100 < 60 ? BTN.force : 0 }), NO_INPUT, NO_INPUT, NO_INPUT];
    const s = snapshot(w), from = w.clock[0], play = () => { for (let t = 0; t < 400; t++) step(w, inputs(t)); return JSON.stringify(buffers(w).map((b) => Array.from(b as ArrayLike<number>))); };
    const first = play();
    restore(w, s);
    expect(w.clock[0]).toBe(from);
    expect(play()).toBe(first);
  });
});
