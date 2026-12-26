// The lesson's prompts (drum-text.ts): one at a time, for each wizard by what they have done, and each comes in time to be read.
import { describe, expect, it } from 'vitest';
import { BOUT_PHASE, BTN, CASTING, DRUM_PHASE, DS, EL, NO_INPUT, T, lineBegun, step, type World } from '@wizard-sim/sim';
import { drumPrompt } from '../src/drum-text';
import { bp, lesson, play, type Way } from '../../sim/test/lesson-play';
import { drum, inputs, phase, run } from '../../sim/test/drum-play';

/** The prompts seat i is shown, in order, once each time it changes. */
const heads = (ways: Way[], i = 0): string[] => {
  const { w, bots } = lesson(ways), out: string[] = [];
  play(w, bots, (x) => phase(x) === DRUM_PHASE.done, 100, (x) => { const h = drumPrompt(x, i)?.head ?? ''; if (out.at(-1) !== h) out.push(h); });
  return out.filter(Boolean);
};

describe('the lesson\'s prompts', () => {
  it('ask for each step in turn, and for no more than the one', () => {
    const seen = heads(['reads']);
    expect(seen.filter((h, k) => seen.indexOf(h) === k)).toEqual([
      'Conjure a blade', 'Strike a goblin', 'Sweep: both at once', 'Run in close to the drum', 'Heavy: hit the drum',
      'Walk up to the sergeant', 'When it falls', 'Hop back', 'Once more: walk up to the sergeant',
    ]);
  });

  it('say nothing before the sergeant does, while it breaks loose, or once she is done', () => {
    const { w, bots } = lesson(['reads']);
    w.talk!.told.fill(0);
    play(w, bots, (x) => phase(x) === DRUM_PHASE.done, 100, (x) => {
      if (phase(x) === DRUM_PHASE.breaking || (phase(x) === DRUM_PHASE.calm && !lineBegun(x, 'dangerous'))) expect(drumPrompt(x, 0)).toBeUndefined();
    });
    expect(phase(w)).toBe(DRUM_PHASE.done);
    expect(drumPrompt(w, 0)).toBeUndefined();
  });

  it('show the hop from the moment the maul goes up, and light it for as long as a press beats the blow', () => {
    const { w, bots } = lesson(['reads']);
    let soon = 0, now = 0;
    play(w, bots, (x) => phase(x) === DRUM_PHASE.done, 100, (x: World) => {
      const p = drumPrompt(x, 0);
      if (bp(x) === BOUT_PHASE.raise) { expect(p?.press).toBe('soon'); soon++; }
      if (p?.press === 'now') { expect(bp(x)).toBe(BOUT_PHASE.swing); now++; }
    });
    expect(soon).toBeGreaterThan(T(3));
    expect(now).toBeGreaterThan(T(0.4));
  });

  it('are each wizard\'s own: one who has done theirs waits, and is asked again if a friend is slow', () => {
    const { w, bots } = lesson(['knows', 'away'], 0.3);
    play(w, bots, (x) => x.drum!.state[DS.swept] > 0, 30);
    expect(drumPrompt(w, 0)).toBeUndefined();
    expect(drumPrompt(w, 1)?.head).toBe('Conjure a blade');
    for (let t = 0; t < T(15.1); t++) step(w, inputs({}));
    expect(drumPrompt(w, 0)?.head).toBe('Sweep: both at once');
    w.seats.weapon[0] = w.seats.bindHeld[0] = 0;
    expect(drumPrompt(w, 0)?.head).toBe('Conjure a blade');
  });

  it('say how to get Sigil back when it is in another spell, wherever you point, until the blade can be conjured', () => {
    for (const [what, buttons, aimX] of [['a snare', BTN.area, 200], ['motes', BTN.area, 0], ['Haste', BTN.self, 200]] as const) {
      const w = drum(); run(w, 5);
      const tap = (): void => { step(w, inputs({ 0: { ...NO_INPUT, press0: EL.sigil, aimX: 200, aimY: 90 } })); run(w, 3); };
      tap();
      for (let t = 0; t < 5; t++) step(w, inputs({ 0: { ...NO_INPUT, buttons, aimX } }));
      step(w, inputs({ 0: { ...NO_INPUT, aimX } }));
      run(w, T(0.5));
      expect([what, drumPrompt(w, 0)?.head]).toEqual([what, 'Sigil is in use: tap twice to let it go']);
      tap(); tap();
      expect([what, drumPrompt(w, 0)?.head]).toEqual([what, 'Sigil is coming back']);
      run(w, T(CASTING.bindCooldown) + 2);
      expect([what, drumPrompt(w, 0)?.head]).toEqual([what, 'Conjure a blade']);
    }
  });

  it('are for the seats in play', () => {
    const w = drum(); run(w, 5);
    expect(drumPrompt(w, 0)?.head).toBe('Conjure a blade');
    expect([drumPrompt(w, 1), drumPrompt(w, -1)]).toEqual([undefined, undefined]);
  });
});
