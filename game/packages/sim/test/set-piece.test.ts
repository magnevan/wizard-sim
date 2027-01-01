/** What a fight's things, acts and rooms do (set-piece.ts), each from data as a game master writes it. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  EL, KIND, MAX_SEATS, NO_INPUT, N_EL, PLACES, T, boonsOf, challengeNow, checkpointOf, createWorld, pieceDoor, fightFlaws, hashWorld, indoorsClip, layRooms, loadRoom, pieceSays, pieceWants, readMade, regenOf, restore, snapshotInto, soonOf, step,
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
    const win = [{ do: 'win' }], gate = { at: [0, 0], id: 'gate', shut: true };
    expect(flaws({ rooms, doors: [{ at: [0, 0], shut: true }] })).toMatch(/a shut one that no act can open/);
    expect(flaws({ rooms, doors: [gate], things: [{ id: 'key', parts: gem, at: [[3, -5]] }], acts: [{ when: { take: 'key' }, does: [{ do: 'open', door: 'gate' }] }] })).toMatch(/acts\[0\] can never happen/);
    expect(flaws({ rooms, doors: [gate], things: [{ id: 'key', parts: gem, at: [[3, 5]] }], acts: [{ when: { take: 'key' }, does: [{ do: 'open', door: 'gate' }] }] })).toBe('');
    expect(flaws({ things: [{ id: 'crown', parts: gem }], acts: [{ when: { take: 'crown' }, does: win }] })).toMatch(/nobody can win it/);
    expect(flaws({ groups: [{ who: [['goblin', 0, -9], ['war drum', 3, -9]] }], acts: [{ when: { falls: 'any', nth: 2 }, does: win }] })).toMatch(/nobody can win it/);
    expect(flaws({ acts: [{ when: { falls: 'goblin' }, does: [{ do: 'bring', who: [['goblin', 0, -9]] }] }] })).toMatch(/for ever/);
    expect(flaws({ rooms, doors: [{ at: [0, 0] }], things: [{ id: 'bell', parts: gem, solid: 1.5, near: 3, at: [[5, 4]] }], acts: [{ when: { stand: 'bell', secs: 1 }, does: win }] })).toBe('');
    expect(flaws({ acts: [{ when: { at: 1, every: 3 }, does: [{ do: 'bring', who: [['goblin', 0, -9]] }] }, { when: { falls: 'goblin', nth: 3 }, does: win }] })).toBe('');
    expect(readMade({ ...BASE, rooms, doors: [{ at: [0, 0] }], roams: true })).toMatch(/roams/);
    expect(flaws({ place: 'crossroads', rooms: [{ from: [-28, -10], to: [20, 12] }] })).toMatch(/of the crossroads stands in rooms\[0\]/);
  });
});

describe('what a fight can be written as without being stuck', () => {
  it('a crown that only speaks is taken by a whole wizard, and what follows wins', () => {
    const { w } = begin({ things: [{ id: 'crown', parts: gem, at: [[4, 8]] }], acts: [{ id: 'got', when: { take: 'crown' }, does: [{ do: 'say', text: 'Yours.' }] }, { when: { after: 'got', secs: 1 }, does: [{ do: 'win' }] }] });
    put(w, 0, 4, 8); run(w, T(1.5)); expect(challengeNow(w)!.over).toBe('won');
  });
  it('a hurt friend takes the heart that a whole one stands on', () => {
    const { w } = begin({ things: [{ id: 'heart', parts: gem, at: [[4, 8]] }], acts: [{ when: { take: 'heart' }, does: [{ do: 'heal', health: 30 }] }] }, 2);
    put(w, 0, 4, 8); put(w, 1, 4.5, 8); w.bodies.hp[1] = 30; run(w, 2); expect(w.bodies.hp[1]).toBeGreaterThan(59);
  });
  it('a bell it began with is never pushed out by what is put down later', () => {
    const { w } = begin({ sudden: true, sees: undefined, things: [{ id: 'bell', parts: gem, at: [[4, 0]] }, { id: 'orb', parts: gem }], acts: [{ when: { stand: 'bell', secs: 1 }, does: [{ do: 'win' }] }, { when: { at: 1, every: 1 }, does: [{ do: 'put', thing: 'orb', at: [0, 4] }] }] });
    for (let t = 0; t < 70; t++) { hold(w); run(w, T(1)); } expect(w.piece!.what.includes(1)).toBe(true); expect(w.piece!.what.includes(0)).toBe(false);
  }, 30_000);
  it('waits for a wave that an act brings after another', () => {
    const { w } = begin({ sudden: true, sees: undefined, acts: [{ id: 'x', when: { left: 0 }, does: [{ do: 'say', text: 'More!' }] }, { when: { after: 'x', secs: 2 }, does: [{ do: 'bring', who: [['brute', 0, -9]] }] }] });
    run(w, 3); w.bodies.hp[foes(w)[0]] = 0; run(w, T(1)); expect(challengeNow(w)!.over).toBeUndefined();
    run(w, T(3)); expect(foes(w)).toHaveLength(1); w.bodies.hp[foes(w)[0]] = 0; run(w, 5); expect(challengeNow(w)!.over).toBe('won');
  });
  it('a blast does what it says and leaves nobody burning; who it brings comes up on this side of the wall', () => {
    const { w } = begin({ sudden: true, sees: undefined, start: [0, 5], rooms: [{ from: [-8, 0], to: [8, 10] }, { from: [-8, -12], to: [8, 0] }], doors: [{ at: [0, 0] }], things: [{ id: 'egg', parts: gem, at: [[7, 8]] }], acts: [{ when: { take: 'egg' }, does: [{ do: 'blast', harm: 30, wide: 2, warn: 0.5 }, { do: 'bring', who: [['goblin', 4, 0]], here: true, warn: 2 }] }] }), b = w.bodies;
    hold(w); put(w, 0, 7, 8); run(w, T(0.7)); const after = b.hp[0]; expect(after).toBeGreaterThan(69); expect(after).toBeLessThan(75); expect(b.burn[0]).toBe(0);
    put(w, 0, -6, 2); run(w, T(1.5)); hold(w); expect(foes(w)).toHaveLength(2); for (const i of foes(w)) expect(b.x[i] - PX).toBeLessThan(8);
  });
  it('two narrow gates in a row stop a Blink', () => {
    const { w } = begin({ start: [0, 8], rooms: [{ from: [-8, 4], to: [8, 12] }, { from: [-8, 1], to: [8, 4] }, { from: [-8, -12], to: [8, 1] }], doors: [{ at: [0, 4], wide: 1.8, shut: true }, { at: [0, 1], wide: 1.8, shut: true }] });
    run(w, 2); expect(indoorsClip(w, PX, PY + 5, PX, PY - 1)).toBeLessThan(0.2);
  });
  it('a solid bell brings them up beside whoever rang it, not inside itself', () => {
    const { w } = begin({ sudden: true, sees: undefined, start: [0, 5], rooms: [{ from: [-8, 0], to: [8, 10] }, { from: [-8, -12], to: [8, 0] }], doors: [{ at: [0, 0] }], things: [{ id: 'bell', parts: gem, solid: 1.5, near: 3, at: [[5, 4]] }], acts: [{ when: { stand: 'bell', secs: 0.5 }, times: 1, does: [{ do: 'bring', who: [['goblin', -2, 0]], here: true, warn: 0.5 }] }] }), b = w.bodies, had = foes(w);
    hold(w); put(w, 0, 3, 4); run(w, T(1.3)); const i = foes(w).find((q) => !had.includes(q))!; expect(b.x[i] - PX).toBeLessThan(3);
  });
  it('the one crown an act put down stays, however much is put down after it', () => {
    const { w } = begin({ sudden: true, sees: undefined, things: [{ id: 'crown', parts: gem }, { id: 'orb', parts: gem }], acts: [{ when: { take: 'crown' }, does: [{ do: 'win' }] }, { when: { at: 1 }, does: [{ do: 'put', thing: 'crown', at: [4, 0] }] }, { when: { at: 1, every: 1 }, does: [{ do: 'put', thing: 'orb', at: [0, 4] }] }] });
    for (let t = 0; t < 70; t++) { hold(w); run(w, T(1)); } expect(w.piece!.what.includes(1)).toBe(true);
  }, 30_000);
});
