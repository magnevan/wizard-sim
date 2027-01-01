import { describe, expect, it } from 'vitest';
import { CHALLENGES, LOBBY, LOBBY_DOORS, NEXT_UP, NO_INPUT, T, aimWord, byBook, createWorld, doorOpening, fightBehind, onStep, stepAt, step, turnBook, type PlayerInput, type World } from '../src/index';

const lobby = (players = 1): World => createWorld(7, players, { room: 'lobby' });
const stand = (w: World, s: number, door: number): void => { const q = stepAt(w, door); w.bodies.x[s] = q.x + s * 0.9; w.bodies.y[s] = q.y; };
const run = (w: World, n: number, inputs: PlayerInput[] = w.seats.active.length ? [NO_INPUT, NO_INPUT] : []): void => { for (let k = 0; k < n; k++) step(w, inputs); };
/** What the client sends as the book is turned (client input.ts clickHud). */
const turned = (k: number): PlayerInput => { const [press0, say, word] = turnBook(CHALLENGES[k]); return { ...NO_INPUT, press0, press1: say + 1, ...aimWord(word) }; };

describe('the lobby', () => {
  it('has a fight behind each small door, none behind the great one until the book is turned, and dummies', () => {
    const w = lobby();
    expect(w.def.dummies.length).toBeGreaterThan(8);
    expect(Array.from({ length: LOBBY_DOORS }, (_, d) => fightBehind(w, d)?.id)).toEqual([undefined, ...NEXT_UP.map((f) => f.id)]);
    const two = lobby(2);
    for (let d = 1; d < LOBBY_DOORS; d++) expect(fightBehind(two, d), `door ${d} for two`).toBeDefined();
  });

  it('turns the great door to the last fight of the list too, and the wizard keeps looking where they looked', () => {
    const w = lobby(), last = CHALLENGES.length - 1;
    run(w, 5, [{ ...NO_INPUT, aimX: 300, aimY: 0 }]);
    const aim = w.seats.aimX[0];
    run(w, 1, [turned(last)]);
    expect(fightBehind(w, 0)).toBe(CHALLENGES[last]);
    expect(w.seats.aimX[0]).toBeCloseTo(aim, 1);
  });

  it('opens a door once everybody stands on its step, not before', () => {
    const w = lobby(2);
    stand(w, 0, 3);
    run(w, T(LOBBY.opens) * 2);
    expect(doorOpening(w)).toBeNull();
    stand(w, 1, 4);
    run(w, T(LOBBY.opens) * 2);
    expect(w.mode.leaveTo!(w)).toBeUndefined();
    stand(w, 1, 3);
    run(w, T(LOBBY.opens) - 2);
    expect(w.mode.leaveTo!(w)).toBeUndefined();
    run(w, 3);
    expect(w.mode.leaveTo!(w)).toEqual({ room: 'challenge', checkpoint: fightBehind(w, 3)!.id });
  });

  it('waits for a friend who looks about or reads, not for one who has dropped out', () => {
    const w = lobby(2), here = { ...NO_INPUT, aimX: 200 };
    stand(w, 0, 3);
    run(w, T(LOBBY.awayAfter) * 2, [here, here]);
    expect(doorOpening(w)).toBeNull();
    run(w, T(LOBBY.awayAfter + LOBBY.opens) + 2, [here, NO_INPUT]);
    expect(w.mode.leaveTo!(w)?.checkpoint).toBe(fightBehind(w, 3)!.id);
  });

  it('keeps a shut great door shut', () => {
    const w = lobby(); stand(w, 0, 0);
    run(w, T(LOBBY.opens) * 2, [NO_INPUT]);
    expect(w.mode.leaveTo!(w)).toBeUndefined();
  });

  it('can be walked: from the start to the book and onto every step', () => {
    const missed: string[] = [];
    for (let d = 0; d < LOBBY_DOORS; d++) {
      const w = lobby(), to = stepAt(w, d), b = w.bodies;
      // (round the book first, to its side)
      for (const [x, y] of [[d % 2 ? -4 : 4, -2], [d % 2 ? -4 : 4, -9], [to.x, -12], [to.x, to.y]]) for (let k = 0; k < 900 && Math.hypot(x - b.x[0], y - b.y[0]) > 0.5; k++) {
        const dx = x - b.x[0], dy = y - b.y[0], n = Math.hypot(dx, dy); step(w, [{ ...NO_INPUT, moveX: Math.round((127 * dx) / n), moveY: Math.round((127 * dy) / n) }]);
      }
      if (onStep(w, 0) !== d) missed.push(`door ${d}: at ${b.x[0].toFixed(1)}, ${b.y[0].toFixed(1)}`);
    }
    expect(missed).toEqual([]);
    const w = lobby();
    for (let k = 0; k < 50; k++) step(w, [{ ...NO_INPUT, moveY: -127 }]);
    expect(byBook(w, 0)).toBe(true);
  });

});
