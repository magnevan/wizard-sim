import { describe, expect, it } from 'vitest';
import { EV, LESSON, LESSON_PHASE, LINES, NO_INPUT, T, TS, benchAt, captionNow, createWorld, soundNow, step, unasked, type World } from '../src';

const opening = (players = 2, checkpoint?: string): World => createWorld(7, players, { room: 'opening', checkpoint });
const run = (w: World, ticks: number): void => { for (let k = 0; k < ticks; k++) step(w, [NO_INPUT, NO_INPUT]); };
/** Seat i walked up to their own lantern. */
const walkUp = (w: World, i: number): void => { const at = benchAt(w)!; w.bodies.x[i] = at.x + LESSON.lamps[i + 1]; w.bodies.y[i] = at.y + LESSON.front + 0.5; };
const phase = (w: World): number => w.teach!.state[TS.phase];

describe('graduation in the start court', () => {
  it('opens with its name, the first graduate lights her lantern, then the teacher calls', () => {
    const w = opening(), heard: string[] = [], chimes: number[] = [];
    for (let k = 0; k < T(LESSON.call + 2); k++) {
      run(w, 1);
      const line = (soundNow(w) ?? captionNow(w, [0]))?.key;
      if (line && heard.at(-1) !== line) heard.push(line);
      for (const e of w.events) if (e.ev === EV.benchChime && e.tick === w.clock[0] - 1) chimes.push(e.who);
    }
    expect(heard).toEqual(['academy', 'yourTurn']);
    expect(chimes).toEqual([-1]);
    expect(phase(w)).toBe(LESSON_PHASE.on);
  });

  it('lights a lantern only for its own wizard, and only as they reach it; nobody is asked for a rune', () => {
    const w = opening(), at = benchAt(w)!;
    run(w, T(LESSON.call));
    expect([...w.teach!.lit]).toEqual([0, 0, 0, 0]);
    w.bodies.x[0] = at.x + LESSON.lamps[1] - LESSON.light - 1; w.bodies.y[0] = at.y + LESSON.front + 0.5;
    run(w, 1);
    expect(w.teach!.lit[0]).toBe(0);
    walkUp(w, 0); run(w, 1);
    expect(w.teach!.lit[0]).toBeGreaterThan(0);
    expect(w.teach!.lit[1]).toBe(0);
    expect([unasked(w, 0), unasked(w, 1)]).toEqual([true, true]);
  });

  it('lets the first graduate have her moment before somebody already at theirs ends it, and calls nobody who is done', () => {
    const w = opening(1);
    run(w, 1); walkUp(w, 0); run(w, T(LESSON.first) + 5);
    expect(phase(w)).toBe(LESSON_PHASE.on);
    expect(w.teach!.lit[0]).toBe(0);
    run(w, T(LESSON.shown - LESSON.first));
    expect(phase(w)).toBe(LESSON_PHASE.dying);
    run(w, T(LESSON.call));
    expect(w.talk!.told[LINES.findIndex((l) => l.key === 'yourTurn')]).toBe(0);
  });

  it('gives a player who takes a left seat an unlit lantern', () => {
    const w = opening();
    run(w, T(LESSON.shown)); walkUp(w, 1); run(w, 2);
    expect(w.teach!.lit[1]).toBeGreaterThan(0);
    w.seats.active[1] = 0; run(w, 1);
    expect(w.teach!.lit[1]).toBe(0);
  });

  it('has no first lantern when somebody walks out before it', () => {
    const w = opening(1), chimes: number[] = [];
    run(w, 5);
    w.bodies.y[0] = benchAt(w)!.y + LESSON.out + 1;
    for (let k = 0; k < T(LESSON.first + 1); k++) { run(w, 1); for (const e of w.events) if (e.ev === EV.benchChime) chimes.push(e.who); }
    expect(chimes).toEqual([]);
  });

  it('shows the keys at once to someone who has queued a rune already', () => {
    const w = opening(1);
    run(w, 5);
    expect(unasked(w, 0)).toBe(true);
    w.seats.queueLen[0] = 1; run(w, 1);
    expect(unasked(w, 0)).toBe(false);
  });

  it('chimes for each lantern and dies once everyone in the court has theirs, then the teacher speaks and sends them on', () => {
    const w = opening();
    run(w, T(LESSON.shown));
    expect(phase(w)).toBe(LESSON_PHASE.on);
    walkUp(w, 0); run(w, 1);
    expect(w.events.some((e) => e.ev === EV.benchChime && e.who === 0)).toBe(true);
    expect(phase(w)).toBe(LESSON_PHASE.on);
    walkUp(w, 1); run(w, 1);
    expect(phase(w)).toBe(LESSON_PHASE.dying);
    run(w, T(LESSON.dies) + T(1.5));   // (the place's name is still up when they are this quick)
    expect(phase(w)).toBe(LESSON_PHASE.dead);
    expect(captionNow(w, [0])?.key).toBe('notYourFault');
    // (the guard's news may wait for him to be in the picture, and hers follows it)
    const heard: string[] = [];
    for (let k = 0; k < T(LESSON.go + 8); k++) { run(w, 1); const key = captionNow(w, [0])?.key; if (key && heard.at(-1) !== key) heard.push(key); }
    expect(heard).toContain('postings');
  });

  it('does not wait for a slow friend past its limit', () => {
    const w = opening();
    run(w, T(LESSON.shown)); walkUp(w, 0); run(w, T(LESSON.after) - 5);
    expect(phase(w)).toBe(LESSON_PHASE.on);
    run(w, 10);
    expect(phase(w)).toBe(LESSON_PHASE.dying);
  });

  it('dies as soon as someone walks out, lantern or no lantern', () => {
    const w = opening();
    run(w, 5);
    w.bodies.y[1] = benchAt(w)!.y + LESSON.out + 1;
    run(w, 1);
    expect(phase(w)).toBe(LESSON_PHASE.dying);
  });

  it('is already dead for a start past the court', () => {
    for (const at of ['courtyard', 'yard', 'infirmary', 'battery']) expect(phase(opening(1, at))).toBe(LESSON_PHASE.dead);
  });

  it('says nothing of it at a start past the court', () => {
    const w = opening(1, 'yard');
    run(w, T(LESSON.go + 2));
    for (const key of ['academy', 'yourTurn', 'notYourFault', 'postings']) expect(w.talk!.told[LINES.findIndex((l) => l.key === key)]).toBe(0);
  });
});
