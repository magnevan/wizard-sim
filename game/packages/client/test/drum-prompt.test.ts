// The lesson's prompts (drum-text.ts): one at a time, for each wizard by what they have done, and each comes in time to be read.
import { describe, expect, it } from 'vitest';
import { BOUT_PHASE, DRUM_PHASE, DS, T, lineBegun, step, type World } from '@wizard-sim/sim';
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
    ].filter((h) => seen.includes(h)));
    for (const h of ['Conjure a blade', 'Strike a goblin', 'Sweep: both at once', 'Heavy: hit the drum', 'Walk up to the sergeant', 'When it falls', 'Hop back']) expect(seen).toContain(h);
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
  });

  it('are for the seats in play', () => {
    const w = drum(); run(w, 5);
    expect(drumPrompt(w, 0)?.head).toBe('Conjure a blade');
    expect([drumPrompt(w, 1), drumPrompt(w, -1)]).toEqual([undefined, undefined]);
  });
});
