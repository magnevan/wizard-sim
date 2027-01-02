import { isDeepStrictEqual } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CHALLENGES, KIND, LOBBY, MADE, MAX_SEATS, NO_INPUT, T, aimWord, challengeNow, checkpointOf, createWorld, doorOpening, fightBehind, fightFlaws, hashWorld, isMade, loadRoom, madeFight, readMade, replaceWorld, stepAt, step,
  turnBook, turnedToMade, type Challenge, type PlayerInput, type World,
} from '../src/index';

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, ticks: number, inputs: PlayerInput[] = still): void => { for (let t = 0; t < ticks; t++) step(w, inputs); };
const foes = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) n++; return n; };
/** What a game master writes. */
const SKETCH = {
  id: 'bows-at-the-door', name: 'Bows at the door', place: 'verge', layout: 'door', shift: [0, 6], ready: 12, sees: 3, rule: 'You have 12 seconds before they come, by the one door.',
  groups: [{ who: [['goblin', -2, -6], ['goblin', 2, -6], ['archer', 0, -8]] }, { left: 1, who: [['brute', 0, -21]] }],
  aim: { feel: 'Clever', most: 'cover' }, guess: { looks: 2, hard: 3, fun: 4, choice: 'Hold the door or go out to the bows.', why: 'The last one was easy.' },
};
const made = (more: Record<string, unknown> = {}): Challenge => { const f = readMade({ ...SKETCH, ...more }); if (typeof f === 'string') throw new Error(f); return f; };
const wrong = (more: Record<string, unknown>): unknown => readMade({ ...SKETCH, ...more });

beforeAll(async () => { await loadRoom('challenge'); await loadRoom('lobby'); });

describe('a made fight', () => {
  it('can be anything a listed one is, but for what is laid out by hand', () => {
    const bad: string[] = [];
    let n = 0;
    for (const f of CHALLENGES.filter((q) => !q.push && !q.outside && !q.post && !q.water && !q.mine && !q.straw && !q.look && ![q.twist].flat().includes('hedge'))) {
      const { step: _, ...rest } = f, back = readMade(JSON.stringify(rest)); n++;
      if (typeof back === 'string') { bad.push(`${f.id}: ${back}`); continue; }
      if (!isDeepStrictEqual(back, { ...rest, id: `gm-${f.id}`, ...(f.twist ? { twist: [f.twist].flat() } : {}) })) bad.push(`${f.id} came back another fight`);
    }
    expect(bad).toEqual([]);
    expect(n).toBeGreaterThan(60);
  });

  it('has one written form, which its checkpoint holds and every go finds again', () => {
    const f = made(), at = checkpointOf(f);
    expect(f.id).toBe('gm-bows-at-the-door');
    expect(f.indoors).toBe(true); expect(f.start).toEqual([0, 10]); expect(f.rocks!.length).toBeGreaterThan(4);
    expect(readMade(JSON.stringify(f))).toEqual(f);
    expect(checkpointOf(madeFight(at)!)).toBe(at);
    expect(madeFight(at)).toBe(madeFight(at));
    expect([madeFight('two-stones'), madeFight(undefined), madeFight('made:{"id":1}'), madeFight('made:nonsense')]).toEqual([undefined, undefined, undefined, undefined]);
    expect(isMade(CHALLENGES[0])).toBe(false); expect(checkpointOf(CHALLENGES[0])).toBe(CHALLENGES[0].id);
  });

  it('is refused with words that say what to mend', () => {
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ name: undefined }, /^name should be text/], [{ name: 'x'.repeat(41) }, /^name should/], [{ name: 'two\nlines' }, /one line/], [{ id: 'No Spaces' }, /lower-case/], [{ place: 'moon' }, /place is "moon"; it can be glade/], [{ colour: 1 }, /unknown field "colour"/],
      [{ groups: [] }, /groups should be a list of 1/], [{ groups: [{ who: [['dragon', 0, -8]] }] }, /who is "dragon"/], [{ groups: [{ who: [['goblin', 99, 0]] }] }, /x should be a number from -31/], [{ groups: [{ at: 3, who: [['goblin', 0, -8]] }] }, /there from the start/],
      [{ groups: [{ who: [['goblin', NaN, -8]] }] }, /x should be/], [{ rocks: [[0, 0, 4, 0]] }, /leave out rocks/], [{ rule: undefined }, /rule is missing/], [{ sudden: true }, /only one of them/], [{ push: {} }, /only a fight in the list/], [{ twist: 'hedge' }, /twist is "hedge"/],
      [{ twist: 'stone', groups: SKETCH.groups.slice(0, 1) }, /second group/], [{ twist: 'bones', again: { every: 9, who: [['goblin', 24, 0]] } }, /necromancer/], [{ guess: { ...SKETCH.guess, hard: 6 } }, /guess.hard should be a whole number from 1 to 5/], [{ guess: undefined }, /guess should be an object/],
      [{ sends: { while: 'grabber', every: 9, most: 9, groups: [[['goblin', 24, 0]]] } }, /there is none/], [{ sends: { while: 'archer', every: 9, most: 9, groups: [[['archer', 24, 0]]] } }, /never end/],
      [{ groups: [{ who: [['goblin', 0, -11], ['war drum', 3, -11]] }], sends: { while: 'war drum', every: 9, most: 9, groups: [[['goblin', 24, 0]]] } }, /have to be beaten/],
      [{ groups: [{ who: [['goblin', 0, -11], ['powder goblin', 3, -11]] }], sends: { while: 'powder goblin', every: 9, most: 9, groups: [[['archer', 24, 0]]] } }, /one kind/],
      [{ tough: 50 }, /tough should be/], [{ __proto__: null, constructor: 1 }, /unknown field/],
    ];
    expect(cases.filter(([more, says]) => { const w = wrong(more); return typeof w !== 'string' || !says.test(w); }).map(([more, says]) => `${says} but ${JSON.stringify(wrong(more))}`)).toEqual([]);
    expect(readMade('{')).toMatch(/^not JSON/); expect(readMade(`"${'x'.repeat(20000)}"`)).toMatch(/longer/); expect(readMade(null)).toMatch(/object/);
  });

  it('is told where somebody stands wrong, as no listed fight has it', () => {
    const w = createWorld(1, 1, { room: 'challenge' });
    expect(CHALLENGES.filter((f) => !f.push && !f.outside && !f.mine).flatMap((f) => fightFlaws(f, w).map((s) => `${f.id}: ${s}`))).toEqual([]);
    expect(fightFlaws(made(), w)).toEqual([]);
    const flaws = (groups: unknown, more = {}): string => fightFlaws(made({ groups, ...more }), w).join('\n');
    expect(flaws([{ who: [['goblin', -11, 5]] }])).toMatch(/stands in a wall of the fight/);
    expect(flaws([{ who: [['goblin', 0, 9.5]] }], { ready: undefined, sees: undefined })).toMatch(/notices the wizards at once/);
    // (made for two, the second wizard's place counts too)
    const near = [{ who: [['goblin', 8.5, 0]] }], from = { place: 'crossroads', layout: 'open', start: [0, 0], ready: undefined, sees: 7.5 };
    expect([flaws(near, from), flaws(near, { ...from, players: 2 })]).toEqual(['', expect.stringMatching(/second wizard stands/)]);
    expect([made({ players: 1 }).players, made({ players: 2 }).players, wrong({ players: 3 })]).toEqual([undefined, 2, expect.stringMatching(/players/)]);
    expect(flaws([{ who: [['goblin', 25, 9]] }])).toMatch(/off the screen/);
    expect(flaws([{ who: [['goblin', 0, -6]] }, { who: [['goblin', 9, 0]] }])).toMatch(/appear in sight/);
    expect(flaws([{ who: [['war drum', 0, -6]] }])).toMatch(/nobody to beat/);
    expect(flaws([{ who: [['goblin', 0, -6]] }, ...Array.from({ length: 4 }, () => ({ who: Array.from({ length: 20 }, (_, k) => ['goblin', k, -21]) }))])).toMatch(/too many/);
  });

  it('can be read again from its checkpoint whenever it was taken at all', () => {
    const open = { place: 'crossroads', layout: 'open', groups: [{ who: [['goblin', 0, -11]] }] };
    expect(wrong({ id: 'a'.repeat(48) })).toMatch(/47 characters/); expect(typeof wrong({ id: 'a'.repeat(47) })).toBe('object');
    expect(wrong({ ...open, shift: [0, 19] })).toMatch(/start should be/); expect(wrong({ layout: 'gap5', shift: [20, 0] })).toMatch(/rocks/);
    expect(typeof wrong({ ...open, shift: [0, 10] })).toBe('object');
  });

  it('has those who come again and again on free ground, on both sides', () => {
    const w = createWorld(1, 1, { room: 'challenge' }), flaws = (x: number, y: number): string => fightFlaws(made({ place: 'crossroads', layout: undefined, shift: undefined, ready: undefined, twist: 'bones', groups: [{ who: [['necromancer', 0, -12]] }], again: { every: 8, who: [['skeleton', x, y]] } }), w).join('\n');
    expect(flaws(-26, 0)).toMatch(/of again stands in something/); expect(flaws(26, 0)).toMatch(/of again stands in something/); expect(flaws(5, 0)).toMatch(/appear in sight/);
  });

  it('is told a free spot for whoever stands in something, and has no flaw with them there', () => {
    const w = createWorld(1, 1, { room: 'challenge' }), who = [['brute', -26, 0], ['powder goblin', -26, -1]], at = { layout: undefined, shift: undefined, ready: undefined, rule: undefined, place: 'crossroads' };
    const crowd = (later: unknown): Challenge => made({ ...at, groups: [{ who: [['goblin', 0, -11]] }, { who: later }] }), flaws = fightFlaws(crowd(who), w);
    expect(flaws).toHaveLength(2);
    const moved = flaws.map((f, k) => { const [, x, y] = /: (-?\d+), (-?\d+) is free$/.exec(f)!; return [who[k][0], Number(x), Number(y)]; });
    expect(fightFlaws(crowd(moved), w)).toEqual([]);
  });

  it('plays as a listed one does: from its checkpoint, the same each time, and to its end', () => {
    const at = checkpointOf(made()), w = createWorld(7, 1, { room: 'challenge', checkpoint: at }), again = createWorld(7, 1, { room: 'challenge', checkpoint: at });
    expect(challengeNow(w)!.fight.name).toBe('Bows at the door'); expect(foes(w)).toBe(3); expect(w.mode.reached!(w)).toBe(at);
    run(w, T(20)); run(again, T(20));
    expect(hashWorld(w)).toBe(hashWorld(again)); expect(challengeNow(w)!.secs).toBeGreaterThan(5);
    const listed = CHALLENGES.find((f) => f.id === 'two-stones')!, a = createWorld(7, 1, { room: 'challenge', checkpoint: 'two-stones' }), b = createWorld(7, 1, { room: 'challenge', checkpoint: checkpointOf({ ...listed }) });
    run(a, T(12)); run(b, T(12));
    expect([...b.bodies.x]).toEqual([...a.bodies.x]); expect([...b.bodies.hp]).toEqual([...a.bodies.hp]);
    // (the page keeps its world and makes it another)
    replaceWorld(w, createWorld(7, 1, { room: 'challenge', checkpoint: 'two-stones' })); expect([w.made, challengeNow(w)!.fight.id]).toEqual([null, 'two-stones']);
    replaceWorld(w, createWorld(7, 1, { room: 'challenge', checkpoint: at })); expect(challengeNow(w)!.fight.name).toBe('Bows at the door');
  });

  it('can stand behind the lobby\'s great door', () => {
    const w = createWorld(7, 1, { room: 'lobby' }), f = made(), [press0, say, word] = turnBook(f);
    w.made = f; run(w, 1, [{ ...NO_INPUT, press0, press1: say + 1, ...aimWord(word) }]);
    expect(word).toBe(MADE); expect(turnedToMade(w)).toBe(true); expect(fightBehind(w, 0)).toBe(f);
    const q = stepAt(w, 0); w.bodies.x[0] = q.x; w.bodies.y[0] = q.y;
    run(w, T(LOBBY.opens) + 2);
    expect(doorOpening(w)).toEqual({ door: 0, k: 1 });
    expect(w.mode.leaveTo!(w)).toEqual({ room: 'challenge', checkpoint: checkpointOf(f) });
    expect(CHALLENGES.length).toBeLessThan(MADE);
  });

  it('can be turned to by any of several, and the door is the same for who has not heard which it is', () => {
    const w = createWorld(7, 2, { room: 'lobby' }), other = createWorld(7, 2, { room: 'lobby' }), f = made({ players: 2 }), [press0, say, word] = turnBook(f);
    w.made = f;
    for (const v of [w, other]) run(v, 1, [NO_INPUT, { ...NO_INPUT, press0, press1: say + 1, ...aimWord(word) }]);
    expect([turnedToMade(w), turnedToMade(other), fightBehind(w, 0), fightBehind(other, 0)]).toEqual([true, true, f, undefined]);
    const q = stepAt(w, 0); for (const v of [w, other]) { for (const s of [0, 1]) { v.bodies.x[s] = q.x; v.bodies.y[s] = q.y; } run(v, T(LOBBY.opens) + 2); }
    expect(doorOpening(w)).toEqual({ door: 0, k: 1 }); expect(hashWorld(other)).toBe(hashWorld(w));
  });
});
