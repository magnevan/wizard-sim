/** What a fight's things, acts and rooms do (set-piece.ts), each from data as a game master writes it. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  EL, KIND, MAX_SEATS, NO_INPUT, N_EL, PLACES, T, boonsOf, challengeNow, checkpointOf, createWorld, pieceDoor, fightFlaws, hashWorld, layRooms, loadRoom, pieceSays, pieceWants, readMade, regenOf, restore, snapshotInto, soonOf, step,
  stoodBy, walledOff, type Challenge, type PlayerInput, type World,
} from '../src/index';

const [PX, PY] = PLACES.verge;
const still = Array.from({ length: MAX_SEATS }, (): PlayerInput => NO_INPUT);
const run = (w: World, ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, still); };
const foes = (w: World): number[] => Array.from({ length: w.bodies.kind.length }, (_, i) => i).filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0);
const gem = [{ shape: 'gem', size: [0.5, 0.7, 0.5], color: '#ff4060' }];
/** One goblin far off who never comes near, and what is asked for. */
const BASE = { id: 'a-test', name: 'A test', place: 'verge', start: [0, 8], sees: 2, rule: 'Things do things.', groups: [{ who: [['goblin', 0, -9]] }], guess: { looks: 2, hard: 2, fun: 3, choice: 'None.', why: 'A test.' } };
const made = (more: Record<string, unknown>): Challenge => { const f = readMade({ ...BASE, ...more }); if (typeof f === 'string') throw new Error(f); return f; };
const begin = (more: Record<string, unknown>, seats = 1): { w: World; f: Challenge } => { const f = made(more), w = createWorld(3, seats, { room: 'challenge', checkpoint: checkpointOf(f) }); return { w, f }; };
const put = (w: World, s: number, x: number, y: number): void => { w.bodies.x[s] = PX + x; w.bodies.y[s] = PY + y; };
/** Nobody comes: the enemies are held where they are. */
const hold = (w: World): void => { for (const i of foes(w)) w.bodies.root[i] = T(600); };

beforeAll(async () => { await loadRoom('challenge'); });

describe('a thing that is taken', () => {
  it('heals who walks onto it, is gone, comes back where it says so, and waits for one it would be wasted on', () => {
    const { w } = begin({ things: [{ id: 'heart', parts: gem, at: [[4, 8]], again: 5 }], acts: [{ when: { take: 'heart' }, does: [{ do: 'heal', health: 30 }] }] }), b = w.bodies;
    put(w, 0, 4, 8); run(w, 3);
    expect(w.piece!.did[0]).toBe(0);   // (whole already)
    b.hp[0] = 40; run(w, 1);
    expect(b.hp[0]).toBeCloseTo(70); expect(w.piece!.did[0]).toBe(1);
    run(w, T(4)); expect(b.hp[0]).toBeLessThan(71);
    run(w, T(1.2)); expect(b.hp[0]).toBeGreaterThan(95);
  });
  it('lets runes come back faster for the taker, for as long as it says', () => {
    const { w } = begin({ things: [{ id: 'well', parts: gem, at: [[4, 8]] }], acts: [{ when: { take: 'well' }, does: [{ do: 'boon', kind: 'runes', by: 3, secs: 4 }] }] }, 2), was = regenOf(w, 0);
    put(w, 0, 4, 8); put(w, 1, -4, 8); run(w, 2);
    expect(regenOf(w, 0)).toBeCloseTo(3 * was); expect(regenOf(w, 1)).toBeCloseTo(was);
    expect(boonsOf(w, 0)).toMatchObject([{ kind: 'runes', by: 3 }]); expect(w.piece!.what.some(Boolean)).toBe(false);
    run(w, T(4)); expect(regenOf(w, 0)).toBeCloseTo(was);
  });
  it('drops where somebody falls, and is gone after a while', () => {
    const { w } = begin({ things: [{ id: 'orb', parts: gem, lies: 3 }], acts: [{ when: { falls: 'goblin' }, does: [{ do: 'put', thing: 'orb' }] }], groups: [{ who: [['goblin', 0, -9], ['brute', 3, -9]] }] }), i = foes(w)[0], [x, y] = [w.bodies.x[i], w.bodies.y[i]];
    run(w, 2); w.bodies.hp[i] = 0; run(w, 2);
    expect([w.piece!.what[0], w.piece!.x[0]]).toEqual([1, x]); expect(w.piece!.y[0]).toBeCloseTo(y);
    run(w, T(3)); expect(w.piece!.what[0]).toBe(0);
  });
});

describe('an act', () => {
  it('goes off at a time, for everybody, and again and again', () => {
    const { w } = begin({ sudden: true, sees: undefined, acts: [{ when: { at: 2 }, does: [{ do: 'boon', kind: 'harm', by: 2, secs: 3, to: 'all' }, { do: 'say', text: 'The drums begin!' }] }, { when: { at: 1, every: 2 }, times: 3, does: [{ do: 'refill', runes: ['fire'] }] }] }, 2);
    hold(w); run(w, T(1.8)); expect(boonsOf(w, 0)).toEqual([]);
    run(w, T(0.5)); expect([0, 1, MAX_SEATS].map((r) => boonsOf(w, r)[0]?.by)).toEqual([2, 2, 2]);
    expect(pieceSays(w, challengeNow(w)!.fight)!.text).toBe('The drums begin!');
    w.seats.runes[EL.fire - 1] = 0; run(w, T(1)); expect(w.seats.runes[EL.fire - 1]).toBeGreaterThanOrEqual(1);
    run(w, T(8)); expect(w.piece!.did[1]).toBe(3); expect(boonsOf(w, 0)).toEqual([]);
  });
  it('makes a wizard hit harder, and everybody take less, as it says', () => {
    const shareOf = (to: string, kind: string, by: number, t: 'wizard' | 'foe'): number => { const { w } = begin({ sudden: true, sees: undefined, acts: [{ when: { at: 0 }, does: [{ do: 'boon', kind, by, secs: 30, to }] }] }); hold(w); run(w, 4); const g = foes(w)[0]; return w.mode.share!(w, t === 'foe' ? g : 0, t === 'foe' ? 0 : g, new Uint8Array(N_EL), 0, 1, true); };
    expect([shareOf('wizards', 'harm', 2, 'foe'), shareOf('wizards', 'harm', 2, 'wizard'), shareOf('foes', 'harm', 2, 'wizard'), shareOf('wizards', 'taken', 0.5, 'wizard'), shareOf('foes', 'taken', 0, 'foe')]).toEqual([2, 1, 2, 0.5, 0]);
  });
  it('mends or hurts by the second, and heals the enemies too', () => {
    const { w } = begin({ sudden: true, sees: undefined, acts: [{ when: { at: 0 }, does: [{ do: 'boon', kind: 'mend', by: -5, secs: 4, to: 'wizards' }, { do: 'boon', kind: 'mend', by: 5, secs: 2, to: 'foes' }] }] }), g = foes(w)[0];
    hold(w); w.bodies.hp[g] = 10; const was = w.bodies.hp[0]; run(w, T(5));
    expect(w.bodies.hp[0]).toBeCloseTo(was - 20, 0); expect(w.bodies.hp[g]).toBeGreaterThan(Math.min(19, w.bodies.maxHp[g] - 1));
  });
  it('brings enemies up out of the ground where a ring has shown, and the fight isn\'t won meanwhile', () => {
    const { w, f } = begin({ sudden: true, sees: undefined, acts: [{ when: { left: 0 }, does: [{ do: 'bring', who: [['skeleton', 3, 0], ['skeleton', -3, 0]], warn: 2 }] }] });
    run(w, 3); for (const i of foes(w)) w.bodies.hp[i] = 0;
    run(w, T(1)); expect(challengeNow(w)!.over).toBeUndefined(); expect(soonOf(w, f, PX, PY)).toMatchObject([{ kind: 'bring', x: PX + 3, y: PY }, { x: PX - 3 }]);
    run(w, T(1.2)); expect(foes(w)).toHaveLength(2); expect(soonOf(w, f, PX, PY)).toEqual([]);
    for (const i of foes(w)) w.bodies.hp[i] = 0;
    run(w, 3); expect(challengeNow(w)!.over).toBe('won');
  });
  it('bursts after its warning, on whoever stands there', () => {
    const { w } = begin({ sudden: true, sees: undefined, acts: [{ when: { at: 1 }, does: [{ do: 'blast', harm: 30, wide: 3, at: [0, 8], warn: 1 }] }] }, 2);
    hold(w); put(w, 1, 9, 8); run(w, T(1.8)); const [a, b] = [w.bodies.hp[0], w.bodies.hp[1]];
    run(w, T(0.5)); expect(a - w.bodies.hp[0]).toBeGreaterThan(15); expect(a - w.bodies.hp[0]).toBeLessThan(60); expect(w.bodies.hp[1]).toBe(b);
  });
  it('follows another, and wins the fight where it says so: beating everybody doesn\'t', () => {
    const { w, f } = begin({ things: [{ id: 'bell', parts: gem, at: [[6, 8]], near: 2 }], acts: [{ id: 'rung', when: { stand: 'bell', secs: 2 }, times: 1, does: [{ do: 'say', text: 'Rung!' }] }, { when: { after: 'rung', secs: 3 }, does: [{ do: 'win' }] }] });
    run(w, 2); for (const i of foes(w)) w.bodies.hp[i] = 0;
    run(w, T(2)); expect(challengeNow(w)!.over).toBeUndefined(); expect(pieceWants(w, f, 0)).toMatchObject({ x: PX + 6, y: PY + 8 });
    put(w, 0, 6, 9); run(w, T(1)); expect(stoodBy(w, f, 0)).toBeCloseTo(0.5, 1);
    put(w, 0, 0, 9); run(w, T(1)); expect(stoodBy(w, f, 0)).toBeCloseTo(0.5, 1); // (what was done stays)
    put(w, 0, 6, 9); run(w, T(1.1)); expect(w.piece!.did[0]).toBe(1); expect(stoodBy(w, f, 0)).toBe(-1);
    run(w, T(2.5)); expect(challengeNow(w)!.over).toBeUndefined(); run(w, T(0.6)); expect(challengeNow(w)!.over).toBe('won');
  });
  it('plays the same again, and from a snapshot taken in the middle', () => {
    const more = { sudden: true, sees: undefined, things: [{ id: 'orb', parts: gem, lies: 6 }], acts: [{ when: { at: 1, every: 1 }, does: [{ do: 'bring', who: [['goblin', 5, 0]] }, { do: 'put', thing: 'orb' }, { do: 'boon', kind: 'pace', by: 1.5, secs: 2, to: 'all' }] }] };
    const a = begin(more).w, b = begin(more).w; run(a, T(5)); run(b, T(5)); expect(hashWorld(a)).toBe(hashWorld(b));
    const at = snapshotInto(a); run(a, T(4)); const end = hashWorld(a); restore(a, at); expect(hashWorld(a)).toBe(hashWorld(b)); run(a, T(4)); expect(hashWorld(a)).toBe(end);
  });
});

describe('rooms', () => {
  const two = [{ from: [-8, 0], to: [4, 12] }, { from: [4, 2], to: [14, 10] }] as const;
  it('have one wall where they touch, none where they lie over each other, and doors left open', () => {
    const { walls, doors } = layRooms(two, [{ at: [4, 6] }]);
    expect(doors).toEqual([[4, 4.5, 4, 7.5]]);
    expect(walls.filter(([x1, , x2]) => x1 === 4 && x2 === 4)).toEqual([[4, 0, 4, 4.5], [4, 7.5, 4, 12]]);
    const cross = layRooms([{ from: [-10, -2], to: [10, 2] }, { from: [-2, -10], to: [2, 10] }], []).walls;
    expect(cross).toHaveLength(12); expect(cross.some(([x1, y1, x2, y2]) => Math.abs(x1 + x2) < 2 && Math.abs(y1 + y2) < 2)).toBe(false);
    expect(layRooms(two, [{ at: [9, 6] }]).doors).toEqual([undefined]);
  });
  const house = { rooms: [{ from: [-8, 0], to: [4, 12] }, { from: [4, 2], to: [14, 10] }], start: [-2, 8], groups: [{ who: [['brute', 11, 6]] }] };
  it('stop spells, and let nobody through but by their doors', () => {
    const { w } = begin({ ...house, doors: [{ at: [4, 6] }] });
    expect(walledOff(w, PX, PY + 6, PX + 8, PY + 6)).toBe(false); expect(walledOff(w, PX, PY + 3, PX + 8, PY + 3)).toBe(true); expect(walledOff(w, PX, PY + 3.8, PX + 8, PY + 3.8)).toBe(true);
  });
  it('have doors that an act opens, and that hold till then', () => {
    const { w, f } = begin({ ...house, doors: [{ id: 'gate', at: [4, 6], shut: true }], sudden: true, sees: undefined, acts: [{ when: { at: 4 }, does: [{ do: 'open', door: 'gate' }] }] }), i = foes(w)[0];
    expect(pieceDoor(w, f, 0)).toEqual({ shut: true, whole: 1, bar: -1 });
    run(w, T(3.8)); expect(w.bodies.x[i]).toBeGreaterThan(PX + 4);
    run(w, T(4)); expect(pieceDoor(w, f, 0).shut).toBe(false); expect(w.bodies.x[i]).toBeLessThan(PX + 4);
  });
  it('have doors that a wizard bars, and a brute breaks', () => {
    const { w, f } = begin({ ...house, doors: [{ id: 'gate', at: [4, 6], bar: [2.5, 3.8] }], ready: 4, sees: undefined });
    put(w, 0, 2.5, 3.8); run(w, T(1.5)); expect(pieceDoor(w, f, 0).shut).toBe(true);
    put(w, 0, -6, 10); run(w, T(10)); expect(pieceDoor(w, f, 0).whole).toBeLessThan(190); run(w, T(25)); expect(pieceDoor(w, f, 0)).toMatchObject({ shut: false, whole: 0 });
  });
});

describe('what is wrong with one', () => {
  it('is said in words that help', () => {
    const wrong = (more: Record<string, unknown>): string => { const f = readMade({ ...BASE, ...more }); return typeof f === 'string' ? f : 'fine'; }, orb = { id: 'orb', parts: gem, at: [[3, 3]] }, room = { from: [-8, 0], to: [8, 12] };
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ things: [{ id: 'orb' }] }, /things\[0\].parts should be a list/], [{ things: [{ ...orb, parts: [{ ...gem[0], shape: 'dragon' }] }] }, /shape is "dragon"; it can be ball/], [{ things: [{ ...orb, parts: [{ ...gem[0], color: 'red' }] }] }, /color should be as #/], [{ things: [orb, orb] }, /two with the id orb/],
      [{ acts: [{ when: { take: 'orb' }, does: [{ do: 'win' }] }] }, /there is no thing orb/], [{ acts: [{ when: {}, does: [{ do: 'win' }] }] }, /should have one of at, take/], [{ acts: [{ when: { at: 1, take: 'orb' }, does: [{ do: 'win' }] }] }, /should have one of/], [{ acts: [{ when: { at: 1 }, does: [{ do: 'heal' }] }] }, /health should be a number/],
      [{ acts: [{ when: { at: 1 }, does: [{ do: 'boon', kind: 'pace', by: 9, secs: 3 }] }] }, /by \(a factor\) should be a number from 0.4 to 2/], [{ acts: [{ when: { at: 1 }, does: [{ do: 'open', door: 'gate' }] }] }, /no door with the id gate/], [{ acts: [{ when: { after: 'x', secs: 1 }, does: [{ do: 'win' }] }] }, /there is no act x/],
      [{ things: [{ ...orb, solid: 2 }], acts: [{ when: { take: 'orb' }, does: [{ do: 'win' }] }] }, /is solid, so nobody can walk onto it/], [{ doors: [{ at: [0, 0] }] }, /belong to rooms/], [{ rooms: [room], doors: [{ at: [0, 6] }] }, /is in no wall/], [{ rooms: [{ from: [0, 0], to: [-5, 5] }] }, /upper left corner/], [{ rooms: [room], layout: 'door' }, /walls of their own/],
      [{ rooms: [room], rule: undefined }, /rule is missing/], [{ rooms: [room], doors: [{ at: [0, 0], bar: [0, 9] }] }, /a step or two from the door/],
    ];
    expect(cases.filter(([more, says]) => !says.test(wrong(more))).map(([more, says]) => `${says} but ${wrong(more)}`)).toEqual([]);
  });
  it('is found in where it all stands', () => {
    const w = createWorld(1, 1, { room: 'challenge' }), flaws = (more: Record<string, unknown>): string => fightFlaws(made(more), w).join('\n'), rooms = [{ from: [-8, 0], to: [8, 12] }, { from: [-8, -12], to: [8, 0] }];
    expect(flaws({ rooms, doors: [{ at: [0, 0] }], dark: true })).toBe('');
    expect(flaws({ rooms })).toMatch(/goblin at 0, -9 has no way to the wizards/);
    expect(flaws({ rooms, doors: [{ at: [0, 0] }], dark: true, groups: [{ who: [['goblin', 12, 0]] }] })).toMatch(/outside the rooms/);
    expect(flaws({ rooms, doors: [{ at: [0, 0] }], acts: [{ when: { at: 3 }, does: [{ do: 'bring', who: [['goblin', 8, 5]] }] }] })).toMatch(/of an act stands in a wall.*is free/);
    expect(flaws({ acts: [{ when: { falls: 'brute' }, does: [{ do: 'win' }] }] })).toMatch(/nobody can win it/);
    expect(flaws({ place: 'crossroads', rooms: [{ from: [-28, -10], to: [20, 12] }] })).toMatch(/of the crossroads stands in rooms\[0\]/);
  });
});
