import { describe, expect, it } from 'vitest';
import { EL, EV, LESSON, LESSON_PHASE, NO_INPUT, T, TS, benchAt, captionNow, createWorld, step, type World } from '../src';

const opening = (players = 2, checkpoint?: string): World => createWorld(7, players, { room: 'opening', checkpoint });
const run = (w: World, ticks: number): void => { for (let k = 0; k < ticks; k++) step(w, [NO_INPUT, NO_INPUT]); };
const blade = (w: World, i: number): void => { w.seats.weapon[i] = EL.sigil; w.seats.weaponUses[i] = 30; };
const phase = (w: World): number => w.teach!.state[TS.phase];

describe('the teaching court', () => {
  it('chimes for each blade and dies once everyone in the court has one, then the master speaks', () => {
    const w = opening();
    run(w, 5);
    expect(phase(w)).toBe(LESSON_PHASE.on);
    blade(w, 0); run(w, 1);
    expect(w.events.some((e) => e.ev === EV.benchChime && e.who === 0)).toBe(true);
    expect(phase(w)).toBe(LESSON_PHASE.on);
    blade(w, 1); run(w, 1);
    expect(phase(w)).toBe(LESSON_PHASE.dying);
    run(w, T(LESSON.dies) + 5);
    expect(phase(w)).toBe(LESSON_PHASE.dead);
    expect(captionNow(w, [0])?.key).toBe('postings');
  });

  it('does not wait for a slow friend past its limit', () => {
    const w = opening();
    blade(w, 0); run(w, T(LESSON.after) - 5);
    expect(phase(w)).toBe(LESSON_PHASE.on);
    run(w, 10);
    expect(phase(w)).toBe(LESSON_PHASE.dying);
  });

  it('dies as soon as someone walks out, blade or no blade', () => {
    const w = opening();
    run(w, 5);
    w.bodies.y[1] = benchAt(w)!.y + LESSON.out + 1;
    run(w, 1);
    expect(phase(w)).toBe(LESSON_PHASE.dying);
  });

  it('is already dead for a start past the court', () => {
    for (const at of ['court', 'yard', 'infirmary', 'battery']) expect(phase(opening(1, at))).toBe(LESSON_PHASE.dead);
  });
});
