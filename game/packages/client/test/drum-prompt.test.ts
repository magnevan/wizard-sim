// The yard's prompts in the sergeant's exercise (drum-text.ts): the hop and the Heavy, each away once it has worked,
// and the hop's keys lit only while a press beats the blow.
import { describe, expect, it } from 'vitest';
import { BOUT, BOUT_PHASE, BOUT_SEAT, BS, BTN, EL, NO_INPUT, T, breakLoose, createWorld, inFront, restore, snapshot, step, type World } from '@wizard-sim/sim';
import { drumPrompt } from '../src/drum-text';
import { LineBot, bp, lineRoom, playLine } from '../../sim/test/line-play';
import { conjure, drum, inputs, stand } from '../../sim/test/drum-play';

describe('the answers to her blows', () => {
  it('asks for the hop as a blow comes and the Heavy in an opening, one at a time, until each has worked', () => {
    const w = drum();
    w.bout!.state[BS.show] = 0;
    w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 30;
    const st = w.bout!.state, her = st[BS.her], head = () => drumPrompt(w, 0)?.head;
    w.bodies.x[0] = w.bodies.x[her] - 2; w.bodies.y[0] = w.bodies.y[her];
    st[BS.phase] = BOUT_PHASE.raise; st[BS.target] = 0;
    const soon = drumPrompt(w, 0)!;
    expect([soon.head, soon.press, soon.keys.length]).toEqual(['When it falls', 'soon', 3]);
    w.seats.hopCd[0] = 20; // pressed already
    expect([head(), drumPrompt(w, 0)?.press]).toEqual(['Wait for it to fall', 'soon']);
    w.seats.hopCd[0] = 0;
    st[BS.phase] = BOUT_PHASE.swing;
    expect(drumPrompt(w, 0)).toEqual({ head: 'Hop back', keys: soon.keys, press: 'now' });
    w.bout!.seat[0] |= BOUT_SEAT.hopOk;
    expect(head()).toBeUndefined();
    st[BS.phase] = BOUT_PHASE.open;
    expect(head()).toBe('Heavy');
    w.bodies.x[0] = w.bodies.x[her] - 9;
    expect(head()).not.toBe('Heavy');
    w.bodies.x[0] = w.bodies.x[her] - 2;
    w.bout!.seat[0] |= BOUT_SEAT.heavyOk;
    expect(head()).toBeUndefined();
    w.bout!.seat[0] &= ~(BOUT_SEAT.heavyOk | BOUT_SEAT.hopOk); // failed since
    expect(head()).toBe('Heavy');
  });

  it('says nothing to a wizard who lies fainted, whatever is going on', () => {
    const w = drum();
    conjure(w);
    for (const loose of [false, true]) {
      if (loose) breakLoose(w);
      expect(drumPrompt(w, 0)).toBeDefined();
      w.bodies.down[0] = 10;
      expect(drumPrompt(w, 0)).toBeUndefined();
      w.bodies.down[0] = 0;
    }
  });
});

describe('the line’s prompts', () => {
  it('ask for a place in front of the line, then the hop and the Heavy, and leave a finished wizard to watch', () => {
    const { w, bots } = lineRoom(['bars', 'hops']), heads: string[] = [];
    const head = (i: number) => drumPrompt(w, i)?.head;
    expect(head(0)).toBe('Stand in front of the chalk line');
    playLine(w, bots, (x) => !!(x.bout!.seat[0] & BOUT_SEAT.done), 40, () => { const h = head(0) ?? ''; if (heads.at(-1) !== h) heads.push(h); });
    expect(heads.filter((h) => h && h !== 'Stand in front of the chalk line')).toEqual(expect.arrayContaining(['When it falls', 'Hop back', 'Heavy']));
    playLine(w, bots, (x) => bp(x) === BOUT_PHASE.walk && inFront(x, 0), 20);
    expect(head(0)).toBe('Let your friend stop her');
    expect(head(1)).not.toBe('Let your friend stop her');
  });
});

describe('the hop’s lit prompt is honest', () => {
  const lit = (w: World) => drumPrompt(w, 0)?.head === 'Hop back';
  /** Runs from when the keys light for seat 0, which presses the hop `react` ticks later: was it hit? */
  function hit(w: World, react: number): boolean {
    let struck = false;
    for (let t = 0; bp(w) === BOUT_PHASE.swing; t++) {
      step(w, inputs({ 0: { moveX: t & 1 ? 1 : -1, buttons: t === react ? BTN.weapon : 0 } }));
      struck ||= w.events.some((e) => e.kind === 'hit' && e.who === 0);
    }
    return struck;
  }
  /** To the tick the keys first light in a swing, seat 0 not yet counting the hop as learned. */
  function toLit(w: World, bots: LineBot[]): void {
    expect(playLine(w, bots, (x) => { x.bout!.seat[0] &= ~BOUT_SEAT.hopOk; return bp(x) === BOUT_PHASE.swing && lit(x); }, 30)).toBe(true);
  }

  it('on the first swing and a later one, for every reaction from none to the end of what is lit', () => {
    const { w, bots } = lineRoom(['hops']);
    for (let n = 0; n < 2; n++) {
      toLit(w, bots);
      const s = snapshot(w), late: number[] = [];
      expect(hit(w, -1)).toBe(true);
      restore(w, s);
      const left = w.bout!.state[BS.dur] - w.bout!.state[BS.t];
      expect(left).toBeGreaterThanOrEqual(T(BOUT.swing) - 2);
      for (let react = 0; react < left; react++) { restore(w, s); if (hit(w, react)) late.push(react); }
      expect(late).toEqual([]);
      restore(w, s);
      playLine(w, bots, (x) => bp(x) === BOUT_PHASE.open, 5);
    }
  });

  it('after a hop pressed too soon', () => {
    const { w, bots } = lineRoom(['stands']);
    playLine(w, bots, (x) => bp(x) === BOUT_PHASE.raise && x.bout!.state[BS.dur] - x.bout!.state[BS.t] === T(0.45), 30);
    step(w, inputs({ 0: { buttons: BTN.weapon } }));
    toLit(w, bots);
    const s = snapshot(w);
    for (const react of [T(0.2), T(0.3), T(0.4)]) { restore(w, s); expect(hit(w, react)).toBe(false); }
  });
});

describe('the break’s prompt', () => {
  it('says to run in close while a wizard is far from the loose drum', () => {
    const w = createWorld(7, 1, { room: 'drum' });
    step(w, [NO_INPUT]);
    w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 30;
    breakLoose(w);
    const conjure = drumPrompt(w, 0)?.head;
    expect(conjure).toBeDefined();
    w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 30;
    expect(drumPrompt(w, 0)?.head).toBe("Run in close to the drum");
  });
});

describe('the drill\'s prompts in the one world', () => {
  it('are for a wizard on the yard\'s floor, and gone once it has stopped', () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'yard' });
    step(w, inputs({}));
    expect(drumPrompt(w, 0)).toBeUndefined(); // still on the steps
    stand(w, 0, 9);
    expect(drumPrompt(w, 0)?.head).toBe('Conjure a blade');
    const done = createWorld(7, 1, { room: 'opening', checkpoint: 'infirmary' });
    stand(done, 0, 9);
    step(done, inputs({}));
    expect(drumPrompt(done, 0)).toBeUndefined();
  });
});
