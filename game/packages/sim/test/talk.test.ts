import { describe, expect, it } from 'vitest';
import { BOUT_PHASE, BS, DRUM_PHASE, DS, LINES, NO_INPUT, SPEAKERS, T, captionNow as shown, createWorld, hears, infirmaryWell, lineBegun, lineId, markerOf, restore, say, sergeantAtGate, snapshot, soundNow, speakerAt, spokenIn, standAt, step, yardSteps, type Line, type World } from '../src';
import { IS } from '../src/infirmary';

import { TALK } from '../src';
import { LESSON_PHASE, TS } from '../src/teaching';
const put = (w: World, i: number, x: number, y: number): void => { w.bodies.x[i] = x; w.bodies.y[i] = y; };
/** The opening, its name already shown, with both wizards by the guards' yard, off its floor: near enough to hear it. */
const opening = (): World => { const w = createWorld(7, 2, { room: 'opening' }); put(w, 0, 53, 25); put(w, 1, 54, 25); w.talk!.told[lineId('academy')] = 1; return w; };
const captionNow = (w: World): Line | undefined => shown(w, [0, 1]);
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
    say(w, 'choked', 30); say(w, 'mostly', 1);
    run(w, T(LINES[lineId('choked')].seconds + 1));
    expect(captionNow(w)).toBeUndefined();
  });

  it('puts the line away while the maul moves, and brings it back', () => {
    const w = opening();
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

  /** Both wizards at the foot of the steps, on the yard's floor. */
  const comeIn = (w: World): void => { for (let i = 0; i < 2; i++) put(w, i, 53 + i, 5); };

  it('has her say why they are here to whoever comes onto the floor, and nobody before', () => {
    const w = opening();
    run(w, T(15)); // (the fight at the gate, and she is back at her place)
    expect([captionNow(w), lineBegun(w, 'dangerous')]).toEqual([undefined, false]);
    comeIn(w);
    run(w, 5);
    expect(captionNow(w)?.key).toBe('dangerous');
  });

  it('has her wait for somebody who is still speaking there', () => {
    const w = opening();
    run(w, 5);
    say(w, 'choked', 1, { first: true }); // (anybody's line in the yard: 5 s)
    run(w, T(1.5));
    comeIn(w);
    run(w, T(1));
    expect(captionNow(w)?.key).toBe('choked');
    let from = -1;
    for (let k = 0; k < T(8) && from < 0; k++) { run(w, 1); if (captionNow(w)?.key === 'dangerous') from = k; }
    expect(from).toBeGreaterThan(0);
  });

  it('leaves what others said alone when the yard wakes', () => {
    const w = createWorld(7, 2, { room: 'opening' });
    say(w, 'postings', 30);
    put(w, 0, 53, 25);
    run(w, 3);
    expect(w.bout!.state[BS.her]).toBeGreaterThanOrEqual(0);
    expect(w.talk!.told[lineId('postings')]).toBeGreaterThan(0);
  });

  it('sends the party on once the drum is stopped', () => {
    const w = opening();
    comeIn(w);
    run(w, 5);
    w.drum!.state[DS.phase] = DRUM_PHASE.done; w.drum!.state[DS.t] = 0; w.drum!.state[DS.split] = T(40);
    const seen = new Set<string>();
    for (let k = 0; k < T(30); k++) { run(w, 1); for (const l of [captionNow(w), soundNow(w)]) if (l) seen.add(l.key); }
    expect([...seen]).toEqual(expect.arrayContaining(['choked', 'mend', 'mostly', 'hornTwice', 'thatsUs']));
  });

  it('says nothing of the well being dark once it is mended, however late the party passes', () => {
    const heard = (mended: boolean): boolean => {
      const w = opening(), m = markerOf(w.def, 'court--gate-battery')!;
      w.drum!.state[DS.phase] = DRUM_PHASE.done; w.drum!.state[DS.split] = T(40);
      if (mended) w.inf!.state[IS.life] = 1;
      put(w, 0, m.x, m.y); put(w, 1, m.x + 1, m.y);
      run(w, T(2));
      return !!w.talk!.told[lineId('wellLight')];
    };
    expect([heard(false), heard(true)]).toEqual([true, false]);
  });
});

describe('who says them, and to whom', () => {
  const bench = (w: World) => markerOf(w.def, 'start--bench')!;

  it('keeps a queue for each place, so two talk at once and neither waits', () => {
    const w = opening(), at = bench(w);
    put(w, 1, at.x, at.y + 4);
    say(w, 'choked', 30); say(w, 'mend', 30); say(w, 'postings', 30);
    run(w, 5);
    expect([spokenIn(w, 'yard')?.key, spokenIn(w, 'court')?.key]).toEqual(['choked', 'postings']);
    expect([shown(w, [0])?.key, shown(w, [1])?.key]).toEqual(['choked', 'postings']);
    w.bout!.state[BS.phase] = BOUT_PHASE.swing; // the maul hushes its own yard only
    expect([spokenIn(w, 'yard'), spokenIn(w, 'court')?.key]).toEqual([undefined, 'postings']);
  });

  it('starts no line till somebody can hear it, and drops it when its moment is past', () => {
    const w = opening(), at = bench(w);
    say(w, 'postings', 4);
    run(w, T(2));
    expect(spokenIn(w, 'court')).toBeUndefined();
    put(w, 1, at.x, at.y + 4);
    run(w, 2);
    expect(spokenIn(w, 'court')?.key).toBe('postings');
    const late = opening();
    say(late, 'postings', 1);
    run(late, T(2));
    put(late, 1, at.x, at.y + 4);
    run(late, 5);
    expect(spokenIn(late, 'court')).toBeUndefined();
  });

  it('is heard within reach of whoever says it, and a far-off sound by all', () => {
    const w = opening(), [x, y] = speakerAt(w, 'teacher')!, r = SPEAKERS.teacher.reach;
    put(w, 0, x + r - 1, y); put(w, 1, x + r + 1, y);
    expect([hears(w, 0, 'postings'), hears(w, 1, 'postings'), hears(w, 0, 'hornTwice'), hears(w, 1, 'hornTwice')]).toEqual([true, false, true, true]);
    say(w, 'postings', 3); say(w, 'hornTwice', 3);
    run(w, 3);
    // begun, it is followed further than that, and then lost
    put(w, 1, x + r * 1.5 + 1, y);
    expect([shown(w, [0])?.key, shown(w, [1])?.key, soundNow(w)?.key]).toEqual(['postings', undefined, 'hornTwice']);
    put(w, 1, x + r * 1.5 - 1, y);
    expect(shown(w, [1])?.key).toBe('postings');
  });

  it('shows one screen the line of the nearest speaker', () => {
    const w = opening(), well = infirmaryWell(w.def)!, guard = speakerAt(w, 'roadGuard')!, nurse = speakerAt(w, 'nurse')!;
    put(w, 0, well.x, well.y); put(w, 1, guard[0] - 4, guard[1]);
    say(w, 'goOn', 3); say(w, 'going', 3);
    run(w, 2);
    expect([shown(w, [0])?.key, shown(w, [1])?.key]).toEqual(['going', 'goOn']);
    // a screen with both on it, one nearer her nurse than the other is to his guard
    put(w, 0, nurse[0] + 2, nurse[1]);
    expect(shown(w, [0, 1])?.key).toBe('going');
  });

  it('rolls back with what is waiting and being said at every place', () => {
    const w = opening(), at = bench(w), other = opening();
    put(w, 1, at.x, at.y + 4);
    say(w, 'mend', 30); say(w, 'mostly', 30); say(w, 'postings', 30);
    run(w, 20);
    const then = snapshot(w);
    run(w, T(2)); const once = [...w.talk!.state, ...w.talk!.queue, ...w.talk!.by, ...w.talk!.told];
    restore(other, then); run(other, T(2));
    expect([...other.talk!.state, ...other.talk!.queue, ...other.talk!.by, ...other.talk!.told]).toEqual(once);
    expect([spokenIn(other, 'yard')?.key, spokenIn(other, 'court')?.key]).toEqual(['mostly', 'postings']);
  });

  it('has the sergeant turn to the wizard she speaks to', () => {
    const w = opening();
    run(w, 2);
    w.drum!.state[DS.phase] = DRUM_PHASE.done; w.drum!.state[DS.entered] = 1; w.drum!.state[DS.t] = 0;
    put(w, 0, 53, 9); put(w, 1, 53, 25);
    say(w, 'mostly', 30);
    run(w, 5);
    expect(captionNow(w)?.key).toBe('mostly');
    const [x, y] = speakerAt(w, 'sergeant')!, d = Math.hypot(53 - x, 9 - y), a = w.bodies.face[w.bout!.state[BS.her]] * Math.PI * 2;
    expect(Math.cos(a) * (53 - x) / d + Math.sin(a) * (9 - y) / d).toBeGreaterThan(0.99);
  });

  it('has a place in the opening for everyone who has a line, and each line is somebody\'s or somewhere\'s', () => {
    const w = opening();
    run(w, 1);
    // those who aren't in the world yet: the nurse who comes, Bram at the well, the sergeant at the battery, the soldier at the shield fight and the guard with the news after it, the bucket people at the dry basin, Bram at the burning yard, the harbor's dock worker, the sergeant at the court's ring, and those who lead the way
    const later = ['ambushSoldier', 'comingNurse', 'bram', 'wellSoldier', 'gateSergeant', 'lineGuard', 'newsGuard', 'youngGuard', 'youngGuardOnWay', 'youngGuardAtYard', 'leadOrderly', 'leadOrderlyThere', 'westGuide', 'bucketHand', 'fireBram', 'dockWorker', 'courtSergeant'];
    const lost = Object.keys(SPEAKERS).filter((k) => !later.includes(k) && !speakerAt(w, k as keyof typeof SPEAKERS));
    expect(lost).toEqual([]);
    expect(LINES.filter((l) => !l.by && !(l.who && l.place)).map((l) => l.key)).toEqual([]);
    expect(standAt(w.def, 'slingSoldier', 'over')).not.toEqual(standAt(w.def, 'slingSoldier', 'calm'));
  });

  it('has the sergeant speak from the battery once she has come to it, and no more from the yard', () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'battery-repair' });
    run(w, 2);
    const her = sergeantAtGate(w), [x, y] = speakerAt(w, 'gateSergeant')!;
    expect([x, y]).toEqual([w.bodies.x[her], w.bodies.y[her]]);
    put(w, 0, x, y - 20);
    say(w, 'keepAt', 3, { first: true });
    run(w, 3);
    expect(shown(w, [0])?.key).toBe('keepAt');
  });
});

describe('what waits for its moment', () => {
  it('holds the young guard\'s news until he is in the picture, for 3 s at most', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    w.teach!.state[TS.phase] = LESSON_PHASE.dead;
    put(w, 0, -23, -65);
    let asked = -1, said = -1;
    for (let k = 0; k < T(30) && said < 0; k++) {
      run(w, 1);
      if (asked < 0 && w.talk!.told[lineId('gotIn')]) asked = k;
      if (spokenIn(w, 'court')?.key === 'gotIn') said = k;
    }
    expect(said - asked).toBeGreaterThanOrEqual(T(TALK.shown) - 1);
    expect(said - asked).toBeLessThanOrEqual(T(TALK.shown) + 2);
  });
});
