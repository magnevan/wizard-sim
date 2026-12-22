// The sergeant playing the goblin (line-bout.ts) in the practice room, from the show to the drum breaking loose, played with real inputs.
import { describe, expect, it } from 'vitest';
import {
  BOUT, BOUT_PHASE, BOUT_SEAT, BRAM, BRAM_AT, BS, BTN, DRUM, DRUM_PHASE, DS, EV, LINE, T, captionNow, drumAt, hashWorld, inFront, lineAt, restore, snapshot, step,
  type World,
} from '../src';
import { aimAt, conjure, drum, inputs, phase, put } from './drum-play';
import { bp, clock, done, gap, her, lineRoom, loose, playLine, type LineBot, type Way } from './line-play';

const st = (w: World) => w.bout!.state;
const is = (p: number) => (w: World): boolean => bp(w) === p;
/** Plays to break-loose: how long from here, and what was seen on the way. */
function through(w: World, bots: LineBot[], seconds = 120) {
  const t0 = w.clock[0], first: Record<number, number> = {}, said: string[] = [];
  const ok = playLine(w, bots, loose, seconds, (x) => {
    first[bp(x)] ??= (x.clock[0] - t0) / 60;
    const key = captionNow(x, [0, 1, 2, 3])?.key;
    if (key && said.at(-1) !== key) said.push(key);
  });
  return { ok, s: (w.clock[0] - t0) / 60, first, said };
}

describe('the show', () => {
  it('runs with nobody on the floor: he throws her once, is beaten once, she taps the line, and round again', () => {
    const w = drum(), seen: string[] = [];
    let was = -1;
    playLine(w, [], () => false, 45, (x) => {
      const p = bp(x);
      if (p !== was && (p === BOUT_PHASE.thrown || p === BOUT_PHASE.tap)) seen.push(p === BOUT_PHASE.tap ? 'tap' : 'throw');
      was = p;
    });
    expect(seen.slice(0, 4)).toEqual(['throw', 'tap', 'throw', 'tap']);
    expect([st(w)[BS.show], st(w)[BS.taps], st(w)[BS.raised], w.bodies.hp[0]]).toEqual([1, 0, 0, w.bodies.maxHp[0]]);
  });

  it('he hops each swing once, and knocked down he gets up before he walks', () => {
    const w = drum(), did: number[] = [];
    let rose = 0;
    playLine(w, [], () => false, 45, (x) => {
      const a = st(x)[BS.bram];
      if (did.at(-1) !== a) did.push(a);
      if (a === BRAM.rise) rose++;
    });
    const downs = did.flatMap((a, k) => (a === BRAM.down && k + 1 < did.length ? [did[k + 1]] : []));
    expect(did.filter((a) => a === BRAM.hop).length).toBe(did.filter((a) => a === BRAM.strike).length);
    expect(downs.length).toBeGreaterThan(1);
    expect(downs.every((a) => a === BRAM.rise)).toBe(true);
    expect(rose).toBeGreaterThanOrEqual(did.filter((a) => a === BRAM.rise).length * T(BRAM_AT.rise));
  });

  it('he walks round her to his side when a wizard ends the show with her in his way', () => {
    const w = drum(), [lx, ly] = lineAt(w);
    playLine(w, [], () => false, 16);
    put(w, 0, lx, ly - 1);
    let near = Infinity;
    playLine(w, [], () => false, 4, (x) => {
      const [hx, hy] = her(x), [bx, by] = x.bout!.at;
      if (st(x)[BS.bram] === BRAM.walk) near = Math.min(near, Math.hypot(hx - bx, hy - by));
    });
    expect(st(w)[BS.bram]).toBe(BRAM.stand);
    expect(near).toBeGreaterThan(1.7);
  });

  it('hurts nobody who stands beside it', () => {
    const w = drum(), i = 0;
    playLine(w, [], () => false, 25, (x) => { const [hx, hy] = her(x); put(x, i, hx - 1.5, Math.min(hy - 1, lineAt(x)[1] - 4.5)); });
    expect([w.bodies.hp[i], w.bodies.down[i], w.bout!.seat[i] & BOUT_SEAT.beaten, st(w)[BS.show]]).toEqual([w.bodies.maxHp[i], 0, 0, 1]);
  });

  it('ends the moment a wizard steps in front of the line, wherever she is in it', () => {
    for (const at of [BOUT_PHASE.walk, BOUT_PHASE.raise, BOUT_PHASE.swing, BOUT_PHASE.open, BOUT_PHASE.thrown, BOUT_PHASE.tap]) {
      const w = drum(), [lx, ly] = lineAt(w);
      expect(playLine(w, [], is(at), 30)).toBe(true);
      put(w, 0, lx, ly - 1);
      for (let k = 0; k < 3; k++) step(w, inputs({ 0: { moveX: k & 1 ? 1 : -1 } }));
      expect([at, st(w)[BS.show]]).toEqual([at, 0]);
      expect(bp(w)).toBe(BOUT_PHASE.back);
      expect(captionNow(w, [0, 1, 2, 3])?.key).toBe('gateLine');
      // she says it from well inside the view, the old soldier off the ground in front of the line
      playLine(w, [], () => false, 2.4);
      expect(captionNow(w, [0, 1, 2, 3])?.key).toBe('gateLine');
      expect(Math.hypot(her(w)[0] - lx, her(w)[1] - ly)).toBeCloseTo(LINE.tellAt, 1);
      const [bx, by] = w.bout!.at;
      expect(Math.abs(bx - lx) > LINE.half + LINE.side || ly - by > LINE.deep, `at ${at}: ${bx - lx}, ${by - ly}`).toBe(true);
    }
  });
});

describe('the sergeant playing the goblin', () => {
  it('one wizard who bars her way: told why before the first raise, two throws, she sits, the drum breaks loose', () => {
    const { w, bots } = lineRoom(['bars']);
    const why = { over: false };
    let raisedAt = -1;
    playLine(w, bots, is(BOUT_PHASE.raise), 20, (x) => { if (captionNow(x, [0, 1, 2, 3])?.key === 'gateLine') why.over = true; else if (why.over && raisedAt < 0) raisedAt = x.clock[0]; });
    expect(raisedAt).toBeGreaterThan(0); // the line had come and gone
    const { ok, s, said } = through(w, bots, 40);
    expect(ok).toBe(true);
    expect(s).toBeLessThan(20);
    expect([st(w)[BS.throws], st(w)[BS.taps]]).toEqual([LINE.throws, 0]);
    expect(said).toEqual(expect.arrayContaining(['whenFalls', 'hitHard', 'notPast']));
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });

  it('four who bar her way together: everyone lands one, each is told to hop, and it is over well inside the limit', () => {
    const { w, bots } = lineRoom(['bars', 'bars', 'bars', 'bars']);
    const { ok, s, said } = through(w, bots);
    expect(said.filter((k) => k === 'whenFalls')).toHaveLength(4);
    expect(ok).toBe(true);
    expect(s).toBeLessThan(45);
    for (let i = 0; i < 4; i++) expect(done(w, i)).toBe(true);
    expect(st(w)[BS.taps]).toBe(0);
  });

  it('one who only hits straw is asked once, she sets off anyway, and four taps end it', () => {
    const { w, bots } = lineRoom(['straw']);
    const { ok, first, s, said } = through(w, bots);
    expect(ok).toBe(true);
    expect(first[BOUT_PHASE.raise]).toBeUndefined();
    expect(st(w)[BS.taps]).toBe(LINE.taps);
    expect(said.filter((k) => k === 'gateLine')).toHaveLength(1);
    expect(clock(w, BS.felled)).toBeGreaterThan(LINE.afterFold);
    expect(s).toBeLessThan(75);
  });

  it('one who stands there at the keys is put down and passed, four times', () => {
    const { w, bots } = lineRoom(['stands']);
    const { ok, s } = through(w, bots);
    expect(ok).toBe(true);
    expect(st(w)[BS.taps]).toBe(LINE.taps);
    expect(w.bodies.maxHp[0] - w.bodies.hp[0]).toBeLessThanOrEqual(LINE.taps * BOUT.dmg + 1);
    expect(s).toBeLessThan(75);
  });

  it('one who takes their place and then only waits, pressing nothing, is swung at, not walked away from', () => {
    for (const [dx, dy] of [[0, 0], [0, 0.9], [0, -1], [2, -0.5]]) {
      const w = drum(), [lx, ly] = lineAt(w);
      conjure(w);
      put(w, 0, lx + dx, ly + dy);
      step(w, inputs({ 0: { moveX: 1 } }));
      expect([dx, dy, playLine(w, [], is(BOUT_PHASE.open), 15)]).toEqual([dx, dy, true]);
      expect(w.bodies.down[0]).toBeGreaterThan(0);
    }
  });

  it('swings at a wizard anywhere on the ground in front of the line', () => {
    const missed: number[][] = [];
    for (let dx = -6.4; dx <= 6.41; dx += 1.6) for (let dy = -3.4; dy <= 1.11; dy += 1.5) {
      const w = drum(), [lx, ly] = lineAt(w);
      conjure(w);
      put(w, 0, lx + dx, ly + dy);
      for (let k = 0; k < T(16) && bp(w) !== BOUT_PHASE.open && bp(w) !== BOUT_PHASE.tap; k++) step(w, inputs({ 0: { moveX: k & 1 ? 1 : -1 } }));
      if (bp(w) !== BOUT_PHASE.open) missed.push([dx, dy]);
    }
    expect(missed).toEqual([]);
  });

  it('a newcomer who steps nearer during a raise gets their own warning', () => {
    const { w, bots } = lineRoom(['hops', 'stands']);
    const [cx, cy] = drumAt(w);
    bots[1].act = () => ({ moveX: w.clock[0] & 1 ? 1 : -1 });
    put(w, 1, cx - 10, cy);
    playLine(w, bots, is(BOUT_PHASE.open), 20);
    playLine(w, bots, is(BOUT_PHASE.raise), 10);
    expect(st(w)[BS.dur]).toBe(T(LINE.raise));
    const [hx, hy] = her(w), [lx, ly] = lineAt(w), d = Math.hypot(lx - hx, ly - hy);
    put(w, 1, hx + ((lx - hx) / d) * 1.1, hy + ((ly - hy) / d) * 1.1);
    step(w, inputs({ 1: { moveX: 1 } }));
    expect([bp(w), st(w)[BS.target], st(w)[BS.t], st(w)[BS.dur]]).toEqual([BOUT_PHASE.raise, 1, 0, T(LINE.raiseLong)]);
    step(w, inputs({ 1: { moveX: 1 } }));
    expect(captionNow(w, [0, 1, 2, 3])?.key).toBe('whenFalls');
  });

  it('walking off as the maul falls saves nobody', () => {
    const { w, bots } = lineRoom(['flees']);
    expect(playLine(w, bots, is(BOUT_PHASE.open), 20)).toBe(true);
    expect(w.bodies.down[0]).toBeGreaterThan(0);
    expect(w.bout!.seat[0] & BOUT_SEAT.beaten).toBeTruthy();
  });

  it('one who only hits her from behind never stops her: no swing, no throw, and four taps end it', () => {
    const { w, bots } = lineRoom(['behind']);
    const { ok, first, s } = through(w, bots);
    expect(ok).toBe(true);
    expect([first[BOUT_PHASE.raise], first[BOUT_PHASE.thrown]]).toEqual([undefined, undefined]);
    expect(st(w)[BS.taps]).toBe(LINE.taps);
    expect(s).toBeLessThan(80);
  });

  it('hopping without ever hitting ends LINE.limit s after her first raise, never in the middle of a blow', () => {
    const { w, bots } = lineRoom(['hops']);
    let last = -1;
    expect(playLine(w, bots, loose, 90, (x) => { if (!loose(x)) last = bp(x); })).toBe(true);
    expect([BOUT_PHASE.walk, BOUT_PHASE.raise]).toContain(last);
    expect(clock(w, BS.raised)).toBeGreaterThanOrEqual(LINE.limit);
    expect(clock(w, BS.raised)).toBeLessThan(LINE.limit + 6);
  });

  it('the yard waits while nobody is at the keys', () => {
    const { w, bots } = lineRoom(['bars']);
    playLine(w, bots, is(BOUT_PHASE.recover), 20);
    bots[0].way = 'away';
    expect(playLine(w, bots, loose, LINE.limit + 40)).toBe(false);
    expect(bp(w)).toBe(BOUT_PHASE.wait);
    expect(st(w)[BS.taps]).toBeLessThan(LINE.taps); // those before they stopped counting
    bots[0].way = 'bars';
    expect(playLine(w, bots, loose, 40)).toBe(true);
  });

  it('a Heavy from her far side in the opening throws her back up her path all the same, once', () => {
    const { w, bots } = lineRoom(['bars']);
    playLine(w, bots, is(BOUT_PHASE.open), 20);
    const [x, y] = her(w), [cx, cy] = drumAt(w), sx = cx + LINE.startX, sy = cy + LINE.startY, far = Math.hypot(sx - x, sy - y);
    put(w, 0, x + ((sx - x) / far) * 2, y + ((sy - y) / far) * 2);
    const from = gap(w, 0);
    expect(from).toBeCloseTo(2, 1);
    expect(playLine(w, bots, is(BOUT_PHASE.recover), 4)).toBe(true);
    expect(st(w)[BS.throws]).toBe(1);
    expect(Math.hypot(sx - her(w)[0], sy - her(w)[1])).toBeCloseTo(far - LINE.throwBack, 1);
  });

  it('a Heavy into the raised maul and a Strike into the opening ring off her, and nothing hurts her', () => {
    const { w, bots } = lineRoom(['stands']), rang = (): boolean => w.events.some((e) => e.kind === 'note' && e.ev === EV.boutRing && e.who === 0);
    let heavy = false, strike = false;
    const near = () => { const [x, y] = her(w); put(w, 0, x - 1.8, y); return aimAt(w, 0, x, y); };
    playLine(w, bots, is(BOUT_PHASE.raise), 20);
    for (let t = 0; t < T(1.1); t++) { step(w, inputs({ 0: { ...near(), buttons: t < T(0.6) ? BTN.force : 0 } })); heavy ||= rang(); }
    bots[0].way = 'hops';
    playLine(w, bots, is(BOUT_PHASE.open), 10);
    for (let t = 0; bp(w) === BOUT_PHASE.open; t++) { step(w, inputs({ 0: { ...near(), buttons: t > 30 && t < 33 ? BTN.force : 0 } })); strike ||= rang(); }
    expect([heavy, strike, st(w)[BS.throws], done(w, 0)]).toEqual([true, true, 0, false]);
    expect(w.bodies.hp[st(w)[BS.her]]).toBe(w.bodies.maxHp[st(w)[BS.her]]);
  });

  it('a wizard who has done it neither stops her nor takes the opening while a friend still has to', () => {
    const { w, bots } = lineRoom(['bars', 'hops']);
    expect(playLine(w, bots, (x) => done(x, 0), 40)).toBe(true);
    expect(playLine(w, bots, loose, 40, (x) => { if (bp(x) === BOUT_PHASE.raise) expect(st(x)[BS.target]).toBe(1); })).toBe(false);
    expect(st(w)[BS.throws]).toBe(1);
    bots[1].way = 'bars';
    expect(playLine(w, bots, loose, 30)).toBe(true);
    expect([done(w, 1), st(w)[BS.throws]]).toEqual([true, 2]);
  });

  it('nobody with a lit blade: she waits at her place', () => {
    const w = drum(), [lx, ly] = lineAt(w);
    put(w, 0, lx, ly - 1);
    playLine(w, [], () => false, 40, (x) => { step(x, inputs({ 0: { moveX: x.clock[0] & 1 ? 1 : -1 } })); });
    expect(inFront(w, 0)).toBe(true);
    expect([st(w)[BS.show], bp(w), st(w)[BS.taps]]).toEqual([0, BOUT_PHASE.wait, 0]);
  });

  it('starts over with the show once the drum is calm again, and the old soldier is on his feet', () => {
    const { w, bots } = lineRoom(['bars']);
    playLine(w, bots, loose, 40);
    playLine(w, [], (x) => phase(x) === DRUM_PHASE.wild, 10);
    step(w, inputs({}));
    expect(st(w)[BS.bram]).toBe(BRAM.down);
    put(w, 0, lineAt(w)[0], lineAt(w)[1] + 4); // back on the steps
    expect(playLine(w, [], (x) => phase(x) === DRUM_PHASE.calm, DRUM.stopAt + DRUM.replay + 2)).toBe(true);
    step(w, inputs({})); step(w, inputs({}));
    expect([st(w)[BS.show], st(w)[BS.throws], st(w)[BS.raised], w.drum!.state[DS.cracks]]).toEqual([1, 0, 0, 0]);
    expect(done(w, 0)).toBe(false);
  });

  it('rolls back and replays to the same bytes, in the show and at the line', () => {
    const { w } = lineRoom(['bars', 'bars']);
    for (const ways of [[], ['bars', 'bars']] as Way[][]) {
      const s = snapshot(w);
      const go = () => { playLine(w, lineRoom(ways.length ? ways : ['away', 'away']).bots, loose, 22); return hashWorld(w); };
      const first = go();
      restore(w, s);
      expect(go()).toBe(first);
      restore(w, s);
    }
  });
});
