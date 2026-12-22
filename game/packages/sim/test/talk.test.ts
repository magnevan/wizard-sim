import { describe, expect, it } from 'vitest';
import { BOUT_PHASE, BS, DID, DRUM_PHASE, DS, LINES, NO_INPUT, T, captionNow, createWorld, lineId, markerOf, restore, say, snapshot, step, type World } from '../src';

const opening = (): World => createWorld(7, 2, { room: 'opening' });
const run = (w: World, ticks: number): void => { for (let k = 0; k < ticks; k++) step(w, [NO_INPUT, NO_INPUT]); };

describe('spoken lines', () => {
  it('shows one line at a time, in order, and says each once', () => {
    const w = opening();
    say(w, 'mend', 30); say(w, 'mostly', 30); say(w, 'mend', 30);
    const seen: string[] = [];
    for (let k = 0; k < T(10); k++) {
      run(w, 1);
      const key = captionNow(w)?.key;
      if (key && seen.at(-1) !== key) seen.push(key);
    }
    expect(seen).toEqual(['mend', 'mostly']);
  });

  it('drops a line whose moment has passed', () => {
    const w = opening();
    say(w, 'choked', 30); say(w, 'both', 1);
    run(w, T(LINES[lineId('choked')].seconds + 1));
    expect(captionNow(w)).toBeUndefined();
  });

  it('puts the line away while the maul moves, and brings it back', () => {
    const w = opening();
    w.bodies.x[0] = 53; w.bodies.y[0] = 25; // near enough that the yard is awake, off its floor
    say(w, 'mend', 30);
    run(w, 5);
    const st = w.bout!.state, p = st[BS.phase];
    st[BS.phase] = BOUT_PHASE.swing;
    expect(captionNow(w)).toBeUndefined();
    st[BS.phase] = p;
    expect(captionNow(w)?.key).toBe('mend');
  });

  it('is part of the state a snapshot carries', () => {
    const w = opening(), other = opening();
    say(w, 'mend', 30); say(w, 'mostly', 30);
    run(w, 20);
    restore(other, snapshot(w));
    run(w, T(2)); run(other, T(2));
    expect(captionNow(other)?.key).toBe(captionNow(w)?.key);
    expect(captionNow(w)?.key).toBe('mostly');
  });

  it('drops the welcome once the bout has begun', () => {
    const w = opening();
    for (let i = 0; i < 2; i++) { w.bodies.x[i] = 53 + i; w.bodies.y[i] = 5; }
    run(w, 5);
    expect(captionNow(w)?.key).toBe('greet');
    w.bout!.state[BS.phase] = BOUT_PHASE.walk;
    run(w, T(1));
    expect(captionNow(w)?.key).toBe('hitBack');
  });

  it('says the hints in time through a real bout', () => {
    const w = opening(), seen = new Set<string>();
    for (let i = 0; i < 2; i++) { w.bodies.x[i] = 53 + i; w.bodies.y[i] = 5; }
    for (let k = 0; k < T(40); k++) {
      if (k === T(2)) w.drum!.did[0] |= DID.strike;
      if (k === T(8)) w.drum!.did[0] |= DID.fold;
      run(w, 1);
      const key = captionNow(w)?.key;
      if (key) seen.add(key);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['greet', 'both', 'hitBack', 'dontWalk', 'notUs']));
  });

  it('greets whoever comes onto the yard floor, and sends the party on once the drum is stopped', () => {
    const w = opening(), [x, y] = [53, -5];
    for (let i = 0; i < 2; i++) { w.bodies.x[i] = x + i; w.bodies.y[i] = y + 10; }
    run(w, 5);
    expect(captionNow(w)?.key).toBe('greet');
    w.drum!.state[DS.phase] = DRUM_PHASE.done; w.drum!.state[DS.t] = 0;
    const seen = new Set<string>();
    for (let k = 0; k < T(30); k++) { run(w, 1); const key = captionNow(w)?.key; if (key) seen.add(key); }
    expect([...seen]).toEqual(expect.arrayContaining(['choked', 'mend', 'mostly', 'thatsUs']));
  });

  it('has the sergeant call after whoever leaves by the main gate, drill or no drill', () => {
    for (const checkpoint of ['court', 'infirmary']) { // the drill not begun, and over
      const w = createWorld(7, 1, { room: 'opening', checkpoint }), m = markerOf(w.def, 'court--gate-battery')!;
      w.bodies.x[0] = m.x; w.bodies.y[0] = m.y + 3;
      run(w, 3);
      expect(captionNow(w)?.key).toBe('horn');
    }
  });
});
