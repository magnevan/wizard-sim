/** Things to use once (pocket.ts): what the flask and the salts do, when they stay, and how they are kept. */
import { describe, expect, it } from 'vitest';
import { BTN, PHASE, QUEUE_MAX, jarOf, jarOpen, queueOf, CAMP_PRESS, CAMP_SAY, CARRY_WORD, ONCE_LENT, bindMax, pocketBit, EL, KEYED_EL, SINK, T, MAX_SEATS, NO_INPUT, N_EL, OWNS, POCKET, POCKET_WORD, WEAR, WEARS, WEAR_POCKET, aimWord, applyCheat, carries, concMax, createWorld, hashWorld, keptOf, onwardCarry, onwardSeats, ownsWord, pocketWorks, restore, runeMax, saltsFor, snapshot, step, type PlayerInput, type World } from '../src';
import { sinkOf } from '../src/world';
import { rubbedOff, setJar, tellOwns } from '../src/worn';
import { room } from './trip-walk';

const BOTH = pocketBit(POCKET.flask) | pocketBit(POCKET.salts);
function arena(players = 1, once: number = BOTH): World { const w = room(players, undefined, 3, 'trip4'); applyCheat(w, { do: 'clear' }); w.items!.once[0] = once; return w; }
const uses = (k: number): PlayerInput => ({ ...NO_INPUT, press0: CAMP_PRESS, press1: CAMP_SAY.wear, ...aimWord(POCKET_WORD + k) });
const use = (w: World, k: number, ...more: PlayerInput[]): void => step(w, [uses(k), ...more]);
const falls = (w: World, s: number): void => { w.bodies.hp[s] = 0; step(w, []); expect(w.bodies.downed[s]).toBe(1); };
const beside = (w: World, s: number, far: number): void => { w.bodies.x[s] = w.bodies.x[0] + far; w.bodies.y[s] = w.bodies.y[0]; };

describe('the warm flask', () => {
  it('fills every rune and the Concentration, once', () => {
    const w = arena(), s = w.seats, most = Array.from({ length: KEYED_EL }, (_, e) => runeMax(w, 0, e + 1));
    s.runes.fill(0, 0, N_EL); s.conc[0] = 3;
    use(w, POCKET.flask);
    expect([...s.runes.slice(0, KEYED_EL)]).toEqual(most);
    expect([s.conc[0], w.items!.once[0]]).toEqual([concMax(w, 0), POCKET.salts]);
    s.conc[0] = 3; use(w, POCKET.flask);
    expect(s.conc[0]).toBeLessThan(20);
  });
  it('gives no second rune for one that is queued', () => {
    const w = arena(); step(w, [{ ...NO_INPUT, press0: EL.fire }]); w.seats.conc[0] = 3;
    use(w, POCKET.flask);
    expect(w.seats.runes[EL.fire - 1]).toBeLessThan(0.1);
  });
  it('stays with who lacks nothing, and with who is down', () => {
    const w = arena(2); step(w, []);
    use(w, POCKET.flask); expect(carries(w, 0, POCKET.flask)).toBe(true);
    falls(w, 0); w.seats.conc[0] = 0; use(w, POCKET.flask); expect(carries(w, 0, POCKET.flask)).toBe(true);
  });
});

describe('the smelling salts', () => {
  it('get the nearest fallen friend up with half their health', () => {
    const w = arena(3), b = w.bodies; falls(w, 1); falls(w, 2); beside(w, 1, 4); beside(w, 2, 2);
    expect(saltsFor(w, 0)).toBe(2);
    use(w, POCKET.salts);
    expect([b.downed[1], b.downed[2], w.items!.once[0]]).toEqual([1, 0, POCKET.flask]);
    expect(b.hp[2] / b.maxHp[2]).toBeCloseTo(WEAR.salts, 1);
  });
  it('stay when nobody in reach is down', () => {
    const w = arena(2); use(w, POCKET.salts); falls(w, 1); beside(w, 1, WEAR.saltsReach + 2); use(w, POCKET.salts);
    expect([w.items!.once[0], w.bodies.downed[1]]).toEqual([BOTH, 1]);
  });
  it('pass over a fallen friend whose player has left', () => {
    const w = arena(3), k = sinkOf(w)!; falls(w, 1); falls(w, 2); beside(w, 1, 2); beside(w, 2, 4);
    k.idle[1] = T(SINK.awayAfter); k.idle[2] = 0; expect(saltsFor(w, 0)).toBe(2);
  });
  it('get you up yourself only when nobody else is left standing', () => {
    const w = arena(2); falls(w, 0); use(w, POCKET.salts); expect(w.bodies.downed[0]).toBe(1);
    falls(w, 1); use(w, POCKET.salts); expect([w.bodies.downed[0], w.bodies.downed[1], w.items!.once[0]]).toEqual([0, 1, POCKET.flask]);
  });
  it('get up a friend who is out too', () => {
    const w = arena(2); falls(w, 1); beside(w, 1, 2);
    const k = sinkOf(w)!; k.out[1] = 1; step(w, []); expect([k.out[1], w.bodies.downed[1]]).toEqual([1, 1]);
    use(w, POCKET.salts); expect([k.out[1], w.bodies.downed[1]]).toEqual([0, 0]);
  });
});

describe('the stick of chalk', () => {
  const CHALK = pocketBit(POCKET.chalk);
  it('gives one more Sigil until they next sleep, and a second stick waits till then', () => {
    const w = arena(1, CHALK), had = bindMax(w, 0);
    use(w, POCKET.chalk); expect([bindMax(w, 0), w.items!.once[0]]).toEqual([had + WEAR.chalk, 0]);
    w.items!.once[0] = CHALK; use(w, POCKET.chalk); expect([bindMax(w, 0), w.items!.once[0]]).toEqual([had + WEAR.chalk, CHALK]);
    rubbedOff(w, 0); expect(bindMax(w, 0)).toBe(had);
  });
  it('is still on them in the next land, on nobody else, and gone for somebody new', () => {
    const w = arena(2, CHALK); use(w, POCKET.chalk); expect(bindMax(w, 1)).toBe(bindMax(w, 0) - WEAR.chalk);
    const next = createWorld(5, 2, { room: 'trip4', party: { v: 1, pools: {}, road: onwardSeats(onwardCarry(w), [-1, 0, -1, -1]) } });
    expect([...next.items!.chalked].slice(0, 2)).toEqual([0, 1]);
  });
});

describe('the bottle', () => {
  const JAR = pocketBit(POCKET.bottle), queue = (w: World, ...els: number[]): void => { for (const el of els) step(w, [{ ...NO_INPUT, press0: el }]); };
  const full = (w: World): void => { w.seats.runes.fill(1, 0, N_EL); };
  /** Five of `el`, poured in one at a time. */
  const filled = (el: number): World => { const w = arena(1, JAR); for (let n = 0; n < 5; n++) { full(w); queue(w, el); use(w, POCKET.bottle); } return w; };
  const calm = (w: World, n = 60): void => { for (let t = 0; t < n; t++) step(w, [NO_INPUT]); };
  it('takes the queued runes, one at a time up to five, whatever the pool holds', () => {
    const w = filled(EL.fire); expect([runeMax(w, 0, EL.fire), jarOf(w, 0)]).toEqual([1, Array(5).fill(EL.fire)]);
    full(w); queue(w, EL.fire); use(w, POCKET.bottle);
    expect([jarOf(w, 0).length, queueOf(w, 0)]).toEqual([5, ['fire']]);
  });
  it('mixes Ice in it, and leaves out what would cancel or is not paid', () => {
    const w = arena(1, JAR); queue(w, EL.water); use(w, POCKET.bottle); queue(w, EL.cold); use(w, POCKET.bottle); expect(jarOf(w, 0)).toEqual([EL.ice]);
    full(w); queue(w, EL.fire); use(w, POCKET.bottle); expect([jarOf(w, 0), queueOf(w, 0)]).toEqual([[EL.ice], ['fire']]);
    const v = arena(1, JAR); v.seats.runes.fill(0, 0, N_EL); queue(v, EL.fire); use(v, POCKET.bottle); expect([jarOf(v, 0), queueOf(v, 0)]).toEqual([[], ['fire']]);
  });
  it('opened it is the queue, with your own runes untouched, and shut again it keeps all', () => {
    const w = filled(EL.fire); full(w); use(w, POCKET.bottle); calm(w, 30);
    expect([queueOf(w, 0).length, jarOpen(w, 0), w.seats.runes[EL.fire - 1]]).toEqual([5, true, 1]);
    use(w, POCKET.bottle); expect([queueOf(w, 0), jarOf(w, 0).length]).toEqual([[], 5]);
    use(w, POCKET.bottle); step(w, [{ ...NO_INPUT, buttons: BTN.clear }]); expect([queueOf(w, 0), jarOf(w, 0).length, w.seats.runes[EL.fire - 1]]).toEqual([[], 5, 1]);
    use(w, POCKET.bottle); queue(w, EL.life); expect([queueOf(w, 0), jarOf(w, 0).length, jarOpen(w, 0)]).toEqual([['life'], 5, false]);
  });
  it('is gone once what it holds is cast, and costs no rune', () => {
    const w = filled(EL.fire); full(w); use(w, POCKET.bottle);
    step(w, [{ ...NO_INPUT, aimX: 200, buttons: BTN.weapon }]); step(w, [{ ...NO_INPUT, aimX: 200 }]);
    expect(w.seats.castLen[0]).toBe(QUEUE_MAX); calm(w);
    expect([w.items!.once[0], jarOf(w, 0), queueOf(w, 0), w.seats.runes[EL.fire - 1]]).toEqual([0, [], [], 1]);
  });
  it('is not cast by a press that was still waiting when it was opened', () => {
    const w = filled(EL.fire); setJar(w, 0, Array(4).fill(EL.fire)); full(w); queue(w, EL.fire); w.seats.phase[0] = PHASE.recover; w.seats.timer[0] = 30;
    step(w, [{ ...NO_INPUT, aimX: 200, buttons: BTN.weapon }]); step(w, [{ ...NO_INPUT, aimX: 200 }]); expect(w.seats.bufCast[0]).not.toBe(0);
    use(w, POCKET.bottle); use(w, POCKET.bottle); calm(w); expect([jarOpen(w, 0), queueOf(w, 0).length]).toEqual([true, 5]);
  });
  it('gives nothing back for a beam let go early', () => {
    const w = filled(EL.fire); w.seats.runes.fill(0, 0, N_EL); use(w, POCKET.bottle);
    for (let t = 0; t < 14; t++) step(w, [{ ...NO_INPUT, aimX: 200, buttons: BTN.force }]);
    step(w, []); expect([w.items!.once[0], w.seats.runes[EL.fire - 1] < 0.5]).toEqual([0, true]);
  });
  it('goes along to the next land shut, with what it holds', () => {
    const w = filled(EL.fire); use(w, POCKET.bottle);
    const next = createWorld(5, 1, { room: 'trip4', party: { v: 1, pools: {}, road: onwardSeats(onwardCarry(w), [0, -1, -1, -1]) } });
    expect([jarOf(next, 0).length, jarOpen(next, 0), queueOf(next, 0)]).toEqual([5, false, []]);
  });
  it('is the same through a rollback', () => {
    const w = filled(EL.fire), was = snapshot(w), run = (): number => { use(w, POCKET.bottle); step(w, [{ ...NO_INPUT, buttons: BTN.self }]); calm(w); return hashWorld(w); };
    const a = run(); restore(w, was); expect(run()).toBe(a);
  });
});

describe('carrying them', () => {
  const none = { own: WEARS.map(() => 0), worn: [0, 0], rod: 0 };
  it('is told as a player comes in, beside what they own, and goes along to the next land', () => {
    const w = arena(2, 0);
    step(w, [NO_INPUT, { ...NO_INPUT, press0: CAMP_PRESS, press1: CAMP_SAY.wear, ...aimWord(CARRY_WORD | (BOTH << 16)) }]); tellOwns(w, 1, ownsWord(none));
    expect([keptOf(w, 1).once, carries(w, 0, POCKET.flask)]).toEqual([BOTH, false]);
    const next = createWorld(5, 2, { room: 'trip4', party: { v: 1, pools: {}, road: onwardSeats(onwardCarry(w), [1, -1, -1, -1]) } });
    expect([...next.items!.once].slice(0, MAX_SEATS)).toEqual([BOTH, 0, 0, 0]);
  });
  it('one lent by the Tools panel is used first and never kept', () => {
    const w = arena(1, POCKET.flask); applyCheat(w, { do: 'wear', who: 0, arg: WEAR_POCKET * 4 + BOTH });
    expect(keptOf(w, 0).once).toBe(POCKET.flask);
    w.seats.conc[0] = 3; use(w, POCKET.flask);
    expect(w.items!.once[0]).toBe(POCKET.flask | (POCKET.salts << ONCE_LENT));
  });
  it('is the same for every peer, through a rollback, and does nothing off the roads', () => {
    const w = arena(2); w.seats.conc[0] = 3; const was = snapshot(w);
    const run = (): number => { use(w, POCKET.flask); for (let t = 0; t < 30; t++) step(w, []); return hashWorld(w); };
    const a = run(); restore(w, was); expect(run()).toBe(a);
    const bare = createWorld(3, 1, { room: 'sanctum' }); expect([carries(bare, 0, POCKET.flask), pocketWorks(bare, 0, POCKET.flask)]).toEqual([false, false]);
  });
});
