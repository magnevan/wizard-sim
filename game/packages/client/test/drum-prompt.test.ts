// The drum room's prompts in the sergeant's bout (drum-text.ts): the hop and the Heavy, each away once it has worked,
// and the hop's keys only while a press beats the blow.
import { describe, expect, it } from 'vitest';
import { BOUT, BOUT_PHASE, BOUT_SEAT, BS, BTN, EL, NO_INPUT, T, breakLoose, createWorld, inFront, restore, snapshot, step, type World } from '@wizard-sim/sim';
import { drumPrompt } from '../src/drum-text';
import { Player, boutDrum, bp, play } from '../../sim/test/bout-play';
import { lineRoom, playLine } from '../../sim/test/line-play';
import { conjure, drum, foldCalm, inputs, stand } from '../../sim/test/drum-play';

describe('the bout’s prompts', () => {
  it('asks for the hop as a blow comes and the Heavy in an opening, one at a time, until each has worked', () => {
    const w = boutDrum();
    w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 30;
    const st = w.bout!.state, her = st[BS.her], head = () => drumPrompt(w, 0)?.head;
    expect(head()).toBe('Strike');
    w.bodies.x[0] = w.bodies.x[her] - 2; w.bodies.y[0] = w.bodies.y[her];
    st[BS.phase] = BOUT_PHASE.raise; st[BS.target] = 0;
    expect(head()).toBe('Hop when it falls');
    expect(drumPrompt(w, 0)?.keys).toEqual([]);
    st[BS.phase] = BOUT_PHASE.swing;
    expect(head()).toBe('Hop back');
    w.bout!.seat[0] |= BOUT_SEAT.hopOk;
    expect(head()).toBeUndefined();
    st[BS.phase] = BOUT_PHASE.open;
    expect(head()).toBe('Heavy');
    w.bodies.x[0] = w.bodies.x[her] - 9;
    expect(head()).toBeUndefined();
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
    expect(heads.filter((h) => h && h !== 'Stand in front of the chalk line')).toEqual(expect.arrayContaining(['Hop when it falls', 'Hop back', 'Heavy']));
    playLine(w, bots, (x) => bp(x) === BOUT_PHASE.walk && inFront(x, 0), 20);
    expect(head(0)).toBe('Let your friend stop her');
    expect(head(1)).not.toBe('Let your friend stop her');
  });
});

describe('the hop’s lit prompt is honest', () => {
  const lit = (w: World) => drumPrompt(w, 0)?.head === 'Hop back';
  /** A yard with a pair felled; seat 1 (if any) never answers an opening, so she owes seat 0 thrusts. */
  function yard(n: number) {
    const w = boutDrum(n), seats = Array.from({ length: n }, (_, i) => i);
    conjure(w, seats);
    foldCalm(w, 0);
    seats.forEach((i) => stand(w, i, 8.5 + i, 0.25));
    return { w, players: seats.map((i) => new Player(i, i ? { answer: 'none' } : {})) };
  }
  /** Runs until the keys light for seat 0, then has it press the hop `react` ticks later: was it hit? */
  function hit(w: World, react: number): boolean {
    const me = new Player(0, { hops: false, answer: 'none' });
    let struck = false;
    for (let t = 0; bp(w) === BOUT_PHASE.swing || bp(w) === BOUT_PHASE.thrust; t++) {
      step(w, inputs({ 0: { ...me.act(w), buttons: t === react ? BTN.weapon : 0 } }));
      struck ||= w.events.some((e) => e.kind === 'hit' && e.who === 0);
    }
    return struck;
  }
  function check(w: World): void {
    expect(lit(w)).toBe(true);
    const s = snapshot(w);
    expect(hit(w, -1)).toBe(true);
    // every reaction from none to the end of what is lit
    const left = (restore(w, s), w.bout!.state[BS.dur] - w.bout!.state[BS.t]);
    expect(left).toBeGreaterThanOrEqual(T(0.4));
    for (let react = 0; react < Math.min(left, T(BOUT.swing)); react++) { restore(w, s); expect([react, hit(w, react)]).toEqual([react, false]); }
  }
  /** To the tick the keys first light in a blow of `phase`, seat 0 not yet counting the hop as learned. */
  function toLit(w: World, players: Player[], phase: number): void {
    expect(play(w, players, (x) => { x.bout!.seat[0] &= ~BOUT_SEAT.hopOk; return bp(x) === phase && lit(x); }, 30)).toBe(true);
  }

  it('on the first swing', () => {
    const { w, players } = yard(1);
    toLit(w, players, BOUT_PHASE.swing);
    check(w);
  });

  it('on a later swing', () => {
    const { w, players } = yard(2);
    toLit(w, players, BOUT_PHASE.swing);
    play(w, players, (x) => bp(x) === BOUT_PHASE.open);
    toLit(w, players, BOUT_PHASE.swing);
    expect(w.bout!.seat[0] & BOUT_SEAT.swung).toBeTruthy();
    check(w);
  });

  it('after a hop pressed too soon', () => {
    const { w, players } = yard(1);
    const me = new Player(0, { hops: false });
    play(w, players, (x) => bp(x) === BOUT_PHASE.raise && x.bout!.state[BS.dur] - x.bout!.state[BS.t] === T(0.45));
    step(w, inputs({ 0: { ...me.act(w), buttons: BTN.weapon } }));
    toLit(w, [me], BOUT_PHASE.swing);
    const s = snapshot(w);
    for (const react of [T(0.2), T(0.3), T(0.4)]) { restore(w, s); expect(hit(w, react)).toBe(false); }
  });

  for (const [name, hopped] of [['the first thrust', 0], ['the fastest thrust', 99]] as const) {
    it(`on ${name}`, () => {
      const { w, players } = yard(2);
      play(w, players, (x) => { if (bp(x) !== BOUT_PHASE.thrust) x.bout!.hopped[0] = hopped; return bp(x) === BOUT_PHASE.stalk; }, 30);
      toLit(w, players, BOUT_PHASE.thrust);
      expect(w.bout!.state[BS.dur]).toBe(T(hopped ? BOUT.thrustMin : BOUT.thrust));
      check(w);
    });
  }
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
