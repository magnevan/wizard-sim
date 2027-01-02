import { describe, expect, it } from 'vitest';
import {
  ARCH, BARROW_DOORS, BARROW_ROOMS, BTN, EL, KIND, MAX_SEATS, NO_INPUT, T, barrowNow, compile, createWorld, doorShut, goodsTaken, inLightRoom, nicheOpen, roomEntered, roomSeen, shutLightRoom, spawnEnemy, startBarrow, step, walledOff, type World,
} from '../src';
import { fireSpell } from '../src/effects';

const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, s: number): void => { for (let k = 0; k < T(s); k++) step(w, none); };
const foes = (w: World, arch = 0): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && (!arch || w.bodies.arch[i] === arch));
const put = (w: World, x: number, y: number, s = 0): void => { w.bodies.x[s] = x; w.bodies.y[s] = y; };
const kill = (w: World): void => { for (const i of foes(w)) w.bodies.hp[i] = 0; run(w, 0.1); };
const empty = (w: World): void => { for (const i of foes(w)) w.bodies.kind[i] = KIND.none; };
const make = (players = 1): World => createWorld(5, players, { room: 'barrow' });

describe('walls indoors', () => {
  /** What a spell cast at (x, y) does to a skeleton at (fx, fy). */
  const harm = (els: Parameters<typeof compile>[0], cast: Parameters<typeof compile>[1], [x, y]: number[], [fx, fy]: number[], face: number): number => {
    const w = make(); empty(w); put(w, x, y);
    const i = spawnEnemy(w, ARCH.deadKnight, fx, fy), hp = w.bodies.hp[i];
    fireSpell(w, 0, compile(els, cast), face, fx, fy, 1);
    return hp - w.bodies.hp[i];
  };
  it('stop rings, bursts and lightning, which an open floor lets through', () => {
    // the first chamber's east wall is x -15 to -11
    for (const [els, cast] of [[['fire', 'fire'], 'area'], [['lightning'], 'area'], [['fire', 'fire'], 'conjure']] as const) {
      expect(harm([...els], cast, [-15.8, 5.5], [-10.2, 6.8], 0)).toBe(0);
      expect(harm([...els], cast, [-20, 10], [-17, 10], 0)).toBeGreaterThan(0);
    }
  });
  it('stop a blink and a placed spell short, but a pillar does not', () => {
    const go = (x: number, y: number, tx: number, ty: number): [number, number] => {
      const w = make(); empty(w); startBarrow(w, 'hall'); empty(w); put(w, x, y);
      const aim = { ...NO_INPUT, aimX: Math.round((tx - x) * 32), aimY: Math.round((ty - y) * 32) };
      step(w, [{ ...aim, press0: EL.shield }, ...none.slice(1)]);
      for (let k = 0; k < 20; k++) step(w, [{ ...aim, buttons: k > 2 && k < 8 ? BTN.force : 0 }, ...none.slice(1)]);
      return [w.bodies.x[0], w.bodies.y[0]];
    };
    expect(go(-5, 10, -5, 1)[1]).toBeGreaterThan(5.5);   // from the gallery towards the hall
    expect(go(-3, -9, 4, -9)[0]).toBeGreaterThan(2);     // past the hall's pillar
    expect(go(-4, -9, 0, -9)[0]).toBeLessThan(-0.5);     // aimed at the pillar itself: before it
  });
  it('hold back every kind of spell at a shut door', () => {
    const E = ['fire', 'water', 'cold', 'lightning', 'earth', 'arcane'] as const, through: string[] = []; let open = 0;
    const cast = (els: Parameters<typeof compile>[0], how: Parameters<typeof compile>[1], shut: boolean, x = -6.9): boolean => {
      const w = make(); startBarrow(w, 'hall'); empty(w); put(w, x, -6);
      if (!shut) { w.enc.state[1] |= 1 << 8; step(w, none); }
      const i = spawnEnemy(w, ARCH.deadKnight, -9.5, -6), hp = w.bodies.hp[i];
      const place = how === 'place', tx = place && shut ? x : -9;
      fireSpell(w, 0, compile(els, how), 0.5, tx, -6, 1);
      let hurt = false;
      for (let k = 0; k < T(1.2); k++) { put(w, x, -6); put(w, -9.5, -6, i); w.bodies.hp[0] = 100; step(w, none); hurt ||= w.bodies.hp[i] < hp || w.bodies.chill[i] > 0 || w.bodies.wet[i] > 0 || w.bodies.burn[i] > 0; }
      return hurt;
    };
    for (const how of ['force', 'area', 'place', 'self', 'conjure'] as const) for (const first of [[], ['shield'], ['sigil'], ['earth']] as const) for (const e of E) {
      const els = [...first, e];
      if (cast(els, how, true) || cast(els, how, true, -7.5)) through.push(`${els.join('+')}/${how}`);
      if (cast(els, how, false)) open++;
    }
    expect(through).toEqual([]);
    expect(open).toBeGreaterThan(40);   // with the door open they do reach
  });
  it('are only walls indoors', () => {
    const w = createWorld(5, 1, { room: 'foes' });
    expect(walledOff(w, 0, 0, 100, 0)).toBe(false);
    expect(walledOff(make(), -20, 10, -5, 5)).toBe(true);
  });
});

describe('the barrow', () => {
  it('leaves the dead of the first chamber standing until somebody is near', () => {
    const w = make(), at = foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]]);
    expect(at.length).toBe(3);
    run(w, 3);
    expect(foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]])).toEqual(at);
    put(w, -24, 9); run(w, 3);
    expect(w.bodies.hp[0]).toBeLessThan(w.bodies.maxHp[0]);
  });
  it('shows a room, and who waits in it, before you step in, and not past a wall or a shut door', () => {
    for (const [room, x, y, from] of [['gallery', -18, 10, -28], ['tomb', 15, 10, 3]] as const) {
      const w = make(); empty(w); w.enc.state[1] |= 1 << 6; put(w, from, y); run(w, 0.1);
      expect(roomSeen(w, room), room).toBe(false);
      put(w, x, y); run(w, 0.1);
      expect(roomSeen(w, room), room).toBe(true); expect(roomEntered(w, room), room).toBe(false);
    }
    const w = make(); startBarrow(w, 'hall'); put(w, 4, 7); run(w, 0.1);
    expect(roomSeen(w, 'hall')).toBe(false);   // right behind its wall
    put(w, 16, 7); run(w, 0.1);
    expect(roomSeen(w, 'hall')).toBe(true);
    const at = foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]]); run(w, 3);
    expect(at.length).toBe(6);   // (with the tomb's knight)
    expect(foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]])).toEqual(at);
    put(w, -5, -6); run(w, 0.1);
    expect(roomSeen(w, 'last')).toBe(false);   // its door is shut
  });
  it('lets those in the gallery wait for you, and wakes them by a hit', () => {
    const w = make(); empty(w); put(w, -16, 10); run(w, 0.1);
    const at = foes(w).map((i) => w.bodies.x[i]); run(w, 2);
    expect(at.length).toBe(2); expect(foes(w).map((i) => w.bodies.x[i])).toEqual(at);
    w.bodies.hp[foes(w)[0]] -= 1; run(w, 2);
    foes(w).forEach((i, k) => expect(w.bodies.x[i]).toBeLessThan(at[k] - 1));
  });
  it('wakes the rest of a room when one of them is killed at a blow from outside', () => {
    const w = make(); empty(w); put(w, -16, 10); run(w, 0.1);
    const [one, other] = foes(w), x = w.bodies.x[other];
    w.bodies.hp[one] = 0; run(w, 2);
    expect(w.bodies.x[other]).toBeLessThan(x - 1);
  });
  it('gets a friend up after a fight though the next room is seen already', () => {
    const w = make(2); startBarrow(w, 'hall'); put(w, 16, 7); run(w, 0.1);
    expect(foes(w).length).toBeGreaterThan(0);
    w.bodies.hp[1] = 0; run(w, 0.1); w.wilds!.out[1] = 1; w.wilds!.lain[1] = 5; run(w, 0.1);
    expect(w.bodies.downed[1]).toBe(0);
  });
  it('has the dead climb out behind you in the gallery', () => {
    const w = make(); empty(w);
    put(w, -9, 10); run(w, 0.1);
    expect(foes(w).length).toBe(2);
    expect(nicheOpen(w, 0)).toBe(false);
    kill(w); put(w, 9, 12); run(w, 0.1);
    expect(nicheOpen(w, 0)).toBe(true);
    expect(foes(w).filter((i) => w.bodies.x[i] < 9).length).toBe(2);
    expect(foes(w).length).toBe(3);
  });
  it('shuts the hall only once everybody is in, and opens it when all of them are beaten', () => {
    const w = make(2); startBarrow(w, 'hall');
    expect(doorShut(w, 'west')).toBe(true); expect(doorShut(w, 'south')).toBe(false);
    put(w, 16, -2.5); put(w, 15.2, 5.5, 1); run(w, 0.1);
    expect(foes(w, ARCH.necromancer).length).toBe(1);
    expect(doorShut(w, 'south')).toBe(false); expect(barrowNow(w)).toBe('waits');
    put(w, 14.5, -2.5, 1); run(w, 0.1);
    expect(doorShut(w, 'south')).toBe(true);
    put(w, 16, -1); for (let k = 0; k < 60; k++) { w.bodies.hp[0] = w.bodies.hp[1] = 100; step(w, none.map((n, s) => (s ? n : { ...n, moveY: 127 }))); }
    expect(w.bodies.y[0]).toBeLessThan(1.2);   // the door holds
    for (let n = 0; n < 2; n++) { kill(w); w.bodies.hp[0] = w.bodies.hp[1] = 100; run(w, 1.2); expect(foes(w).length).toBeGreaterThan(2); expect(doorShut(w, 'south')).toBe(true); }
    kill(w); run(w, 0.1);
    expect(doorShut(w, 'south')).toBe(false); expect(doorShut(w, 'west')).toBe(false);
    expect([...w.walls.type].some(Boolean)).toBe(false);
    put(w, -20, -8); run(w, 0.1);
    expect(barrowNow(w)).toBe('out');
    put(w, -24, -8); run(w, 2);
    expect(roomEntered(w, 'hall')).toBe(false);   // up the stairs it starts over
  });
  it('lets those in the hall wait until it shuts, somebody comes near or one is hurt', () => {
    const w = make(2); startBarrow(w, 'hall'); put(w, 16, -2.5); put(w, 15.2, 5.5, 1); run(w, 0.1);
    const at = foes(w).map((i) => w.bodies.x[i]); run(w, 2);
    foes(w).forEach((i, k) => expect(Math.abs(w.bodies.x[i] - at[k])).toBeLessThan(0.3));
    w.bodies.hp[foes(w, ARCH.skeleton)[0]] -= 1; run(w, 2);
    expect(foes(w).some((i, k) => Math.abs(w.bodies.x[i] - at[k]) > 1)).toBe(true);
  });
  it('opens the hall though one of the dead stands outside the fallen door', () => {
    const w = make(); startBarrow(w, 'hall'); put(w, 10, -3); run(w, 0.1);
    expect(doorShut(w, 'south')).toBe(true);
    for (let n = 0; n < 2; n++) { kill(w); w.bodies.hp[0] = 100; run(w, 1.2); }
    const [one, ...rest] = foes(w); for (const i of rest) w.bodies.hp[i] = 0;
    w.bodies.x[one] = 16; w.bodies.y[one] = 3; run(w, 0.1);
    expect(doorShut(w, 'south')).toBe(false);
  });
  it('keeps a niche closed until its dead climb out', () => {
    const w = make(); startBarrow(w, 'hall'); put(w, 18, -5);
    for (let k = 0; k < 30; k++) { w.bodies.hp[0] = 100; step(w, none.map((n, s) => (s ? n : { ...n, moveX: 127 }))); }
    expect(w.bodies.x[0]).toBeLessThan(19.2);
  });
  it('gets up whoever sank too deep once the fight is over', () => {
    const w = make(2); empty(w); w.bodies.hp[1] = 0; run(w, 0.1);
    w.wilds!.out[1] = 1; w.wilds!.lain[1] = 5; run(w, 0.1);
    expect(w.bodies.downed[1]).toBe(0);
  });
  it('shuts without a friend who has left, and lets them in to the others when they are back', () => {
    const w = make(2), busy = { ...NO_INPUT, aimX: 40 }; startBarrow(w, 'hall'); put(w, 15.2, 5.5, 1); w.wilds!.idle[1] = T(60);
    const go = (s: number, both = false): void => { for (let k = 0; k < T(s); k++) { w.bodies.hp[0] = w.bodies.hp[1] = 100; step(w, none.map((n, i) => (i === 0 || (both && i === 1) ? busy : n))); } };
    put(w, 16, -2.5); go(0.1);
    expect(doorShut(w, 'south')).toBe(true); expect(w.bodies.y[1]).toBeGreaterThan(5);
    go(0.1, true);
    expect(w.bodies.y[1]).toBeLessThan(0);
  });
  it('gets a party that falls after the hall is won up where they lie', () => {
    const w = make(); startBarrow(w, 'hall'); empty(w); w.enc.state[1] |= 1 << 8; put(w, 0, -4);
    w.wilds!.falls[0] = 3; w.bodies.hp[0] = 0; run(w, 20);
    expect(w.bodies.downed[0]).toBe(0); expect(w.bodies.y[0]).toBeLessThan(0);
  });
  it('starts the hall over, shut in with nobody, when everybody has fallen in it', () => {
    const w = make(); startBarrow(w, 'hall'); put(w, 10, -3); run(w, 0.2);
    expect(doorShut(w, 'south')).toBe(true);
    for (let k = 0; k < T(20) && roomEntered(w, 'hall'); k++) { w.bodies.hp[0] = Math.min(w.bodies.hp[0], 0); step(w, none); }
    expect(roomEntered(w, 'hall')).toBe(false); expect(doorShut(w, 'south')).toBe(false);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]); expect(w.bodies.y[0]).toBeGreaterThan(BARROW_DOORS.south[1]);
  });
  it('keeps its find behind the knight', () => {
    const w = make(); empty(w); w.bodies.hp[0] = 40;
    put(w, 23, 10); run(w, 0.1);
    expect(foes(w, ARCH.deadKnight).length).toBe(1);
    put(w, 31, 10.5); step(w, none); expect(goodsTaken(w)).toBe(false);
    kill(w); put(w, 31, 10); step(w, none);
    expect(goodsTaken(w)).toBe(true); expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });
  it('has every room inside its map', () => {
    const w = make();
    for (const [x0, y0, x1, y1] of Object.values(BARROW_ROOMS)) for (const [x, y] of [[x0 + 1.5, y0 + 1.5], [x1 - 1.5, y1 - 1.5], [(x0 + x1) / 2, (y0 + y1) / 2]]) expect(w.def.terrain[Math.floor((y + w.def.h / 2) / 0.5)][Math.floor((x + w.def.w / 2) / 0.5)]).toBe('.');
  });
});

describe('the room to try the light in', () => {
  it('is open all through, and nobody in it fights, whatever you do', () => {
    const w = createWorld(5, 1, { room: 'barrow', checkpoint: 'light' }), at = foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]]);
    expect(at.length).toBe(5);
    for (const r of Object.keys(BARROW_ROOMS) as (keyof typeof BARROW_ROOMS)[]) expect(roomSeen(w, r)).toBe(true);
    expect(doorShut(w, 'south') || doorShut(w, 'west')).toBe(false);
    const hp = w.bodies.hp[0], i = foes(w)[1];
    put(w, w.bodies.x[i] + 1, w.bodies.y[i]); w.bodies.hp[i] -= 1; run(w, 8);
    expect(w.bodies.hp[0]).toBe(hp);
    for (let k = 0; k < 3; k++) { w.bodies.hp[0] = -5; run(w, 6); expect(w.bodies.hp[0], `fall ${k}`).toBeGreaterThan(0); }
    put(w, -24, -8); run(w, 4);   // (on the stairs, where the barrow starts over)
    expect(inLightRoom(w)).toBe(true);
    shutLightRoom(w, true); run(w, 0.1);
    expect(doorShut(w, 'south') && doorShut(w, 'west')).toBe(true);
    kill(w); run(w, 20);
    expect(foes(w).length).toBe(0); expect(doorShut(w, 'south')).toBe(true);
    shutLightRoom(w, false); run(w, 0.1);
    expect(doorShut(w, 'south')).toBe(false);
  });
});
