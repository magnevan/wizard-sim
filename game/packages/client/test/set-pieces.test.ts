/** The sounds of the opening's second half (audio/set-pieces.ts), against the real opening. */
import { describe, expect, it } from 'vitest';
import { CF, EV, FIGHT, LAMP, LOOSE, LS, NO_INPUT, QS, QUARRY, RIFT, RING_PHASE, RS, T, WAGON_PHASE, benchAt, bySlab, courtHush, createWorld, lampAt, lanternAt, markerOf, onRing, restore, snapshot, step, wagonOf, type World } from '@wizard-sim/sim';
import { LETTER } from '../src/letter-beats';
import { SetPieces, hushed } from '../src/audio/set-pieces';
import { SoundDirector, type SoundSink } from '../src/audio/director';
import { CENTRE, seeded, type Listener } from '../src/audio/variation';
import type { Plan } from '../src/audio/recipes';

const opening = (checkpoint: string): World => createWorld(5, 1, { room: 'opening', checkpoint });
const put = (w: World, x: number, y: number): void => { w.bodies.x[0] = x; w.bodies.y[0] = y; };
const near = (w: World): Listener => ({ cx: w.bodies.x[0], cy: w.bodies.y[0], halfW: 20, earX: w.bodies.x[0], earY: w.bodies.y[0] });
const go = (w: World): void => { step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); };
/** Runs `s` seconds: each beat's name and tick, and each hum's id with how many ticks it was wanted. */
function hear(w: World, s: number, each?: () => void): { beats: { name: string; t: number }[]; hums: Map<string, number> } {
  const p = new SetPieces(seeded(1)), beats: { name: string; t: number }[] = [], hums = new Map<string, number>();
  p.step(w);
  for (let t = 1; t <= T(s); t++) {
    each?.();
    go(w);
    for (const b of p.step(w)) beats.push({ name: b.make().name, t });
    for (const h of p.hums(w, near(w))) hums.set(h.id, (hums.get(h.id) ?? 0) + 1);
  }
  return { beats, hums };
}

describe('the quarry\'s hammer', () => {
  it('rises before each blow and sounds as it comes down, and is quiet once it is stopped', () => {
    const w = opening('quarry');
    put(w, ...bySlab(w, [11, 8]));
    // (only the hammer: whoever stands there has nobody to fight)
    const safe = (): void => { w.bodies.hp[0] = w.bodies.maxHp[0]; put(w, ...bySlab(w, [11, 8])); };
    const { beats, hums } = hear(w, 12, safe), blows = beats.filter((b) => b.name === 'hammer:blow');
    expect(w.quarry!.state[QS.blows]).toBeGreaterThanOrEqual(3);
    expect(blows.length).toBe(w.quarry!.state[QS.blows]);
    expect(blows[1].t - blows[0].t).toBe(T(QUARRY.beat));
    expect(hums.get('hammer|rise')! / blows.length).toBeGreaterThan(T(QUARRY.rises));
    w.quarry!.state[QS.mend] = 1;
    const after = hear(w, 5, safe);
    expect([after.beats, after.hums.size]).toEqual([[], 0]);
  });
});

describe('the haul road\'s wagons', () => {
  it('are heaved, roll until they break up, and get louder as they gather speed', () => {
    const w = opening('quarry'), o = markerOf(w.def, 'quarry-mouth')!, p = new SetPieces(seeded(1)), names: string[] = [], gains: number[] = [];
    for (let t = 0; t < T(2); t++) go(w);
    put(w, o.x + 31, o.y + 4.6);
    p.step(w);
    for (let t = 0; t < T(12) && wagonOf(w, 0).phase !== WAGON_PHASE.wreck; t++) {
      w.bodies.hp[0] = w.bodies.maxHp[0];
      go(w);
      for (const b of p.step(w)) names.push(b.make().name);
      const roll = p.hums(w, near(w)).find((h) => h.id === 'wagon:0|roll');
      expect(!!roll).toBe(wagonOf(w, 0).phase === WAGON_PHASE.roll);
      if (roll) gains.push(roll.gain);
    }
    expect(names).toEqual(['wagon:heave', 'wagon:crash']);
    expect(gains.length).toBeGreaterThan(T(1));
    expect(Math.max(...gains)).toBeGreaterThan(gains[0] + 0.4);
  });
  it('never heave twice with the same three voices in a row, and their two wheels differ', () => {
    const w = opening('quarry'), p = new SetPieces(seeded(2));
    p.step(w);
    w.wagons!.state[1] = WAGON_PHASE.heave; const a = p.step(w)[0].make();
    w.wagons!.state[4] = WAGON_PHASE.heave; const b = p.step(w)[0].make();
    expect(a.layers.map((l) => [l.clip, l.rate])).not.toEqual(b.layers.map((l) => [l.clip, l.rate]));
  });
});

describe('the lighthouse', () => {
  it('buzzes while it is wild, chokes as water reaches it, and warns before a bolt at somebody but not before one into the sea', () => {
    const w = opening('lighthouse'), l = w.lamp!.state;
    put(w, ...lampAt(w));
    expect(new SetPieces(seeded(1)).hums(w, near(w)).map((h) => h.id)).toContain('crystal|wild');
    l[LS.falter] = T(LAMP.falters);
    const p = new SetPieces(seeded(1));
    l[LS.falter] = 0; p.step(w);
    l[LS.falter] = 5; expect(p.step(w).map((b) => b.make().name)).toEqual(['crystal:falter']);
    expect(p.hums(w, near(w))).toEqual([]);
    l[LS.falter] = 0; l[LS.aim] = 0; l[LS.next] = 90; p.step(w);
    // into the sea: a bolt and no warning
    l[LS.next] = 10; expect(p.step(w)).toEqual([]);
    l[LS.bolts]++; l[LS.struck] = 0; l[LS.threw] = 0; expect(p.step(w).map((b) => b.make().name)).toEqual(['bolt:sea']);
    // at somebody
    l[LS.aim] = 1; l[LS.next] = T(LAMP.picks);
    const [warning] = p.step(w);
    expect([warning.make().name, warning.aimed]).toEqual(['bolt:warn', 0]);
    l[LS.next]--; expect(p.step(w)).toEqual([]);
    // it can't be struck any more, so the next one is picked as it was about to fall
    l[LS.next] = 1; p.step(w);
    l[LS.aim] = 2; l[LS.next] = T(LAMP.picks); expect(p.step(w).map((b) => [b.make().name, b.aimed])).toEqual([['bolt:warn', 1]]);
    l[LS.bolts]++; l[LS.aim] = 0; l[LS.struck] = 1; l[LS.threw] = 1; expect(p.step(w).map((b) => b.make().name)).toEqual(['bolt:wet']);
  });
  it('is not heard from far off', () => {
    const w = opening('lighthouse'), [x, y] = lampAt(w);
    put(w, x + 200, y);
    expect(new SetPieces(seeded(1)).hums(w, near(w))).toEqual([]);
  });
});

describe('the court\'s ring', () => {
  it('grinds while it hangs, lands once, and the silence waits for the landing', () => {
    const w = opening('court'), st = w.ring!.state;
    put(w, ...onRing(w, 0, 16.5));
    go(w);
    st[RS.look] = T(LOOSE.look);
    const p = new SetPieces(seeded(1));
    p.step(w);
    expect(p.hums(w, near(w)).map((h) => h.id)).toEqual(['ring|grind']);
    st[RS.phase] = RING_PHASE.rises; st[RS.t] = 0;
    expect(p.step(w).map((b) => b.make().name)).toEqual(['ring:land']);
    expect(p.hums(w, near(w))).toEqual([]);
    let hush = 0, quiet = 0;
    for (let t = 0; t < T(4); t++) { go(w); expect(p.step(w)).toEqual([]); if (courtHush(w)) hush++; if (hushed(w)) quiet++; }
    expect(hush).toBe(T(LOOSE.hush));
    expect(quiet).toBeGreaterThan(hush / 2); expect(quiet).toBeLessThan(hush);
  });
});

describe('the court\'s portals', () => {
  it('rip once as the wide one is hauled open, and snap as they shut, the last one loudest', () => {
    const w = opening('court'), p = new SetPieces(seeded(1)), m = w.magic!, names = (): [string, number | undefined][] => p.step(w).map((b) => [b.make().name, b.gain]);
    go(w);
    m.st[0] = m.st[1] = RIFT.open;
    p.step(w);
    w.court!.state[CF.phase] = FIGHT.widens; expect(names().map(([n]) => n)).toEqual(['portal:rip']);
    w.court!.state[CF.phase] = FIGHT.pours; expect(names()).toEqual([]);
    m.st[0] = RIFT.shut; const [near] = names();
    m.st[1] = RIFT.shut; const [last] = names();
    expect([near[0], last[0]]).toEqual(['portal:snap', 'portal:snap']);
    expect(last[1]!).toBeGreaterThan(near[1]!);
    expect(names()).toEqual([]);
    // somebody who comes only now, or whose screen starts over, hears none of it
    p.reset(); expect(names()).toEqual([]);
    expect(new SetPieces(seeded(1)).step(w)).toEqual([]);
  });
});

describe('the letter', () => {
  const after = (off: number): [string, number][] => {
    const w = opening('end'), p = new SetPieces(seeded(1)), out: [string, number][] = [];
    go(w);
    const [x, y] = lanternAt(w, 0)!, st = w.home!.state;
    st[0] = Math.max(st[0], 1); w.home!.seat[0] = st[0];
    for (let t = 0; t < T(LETTER.opens); t++) { put(w, x + off, y + 1); st[0]++; for (const b of p.step(w)) if (b.seat === 0) out.push([b.make().name, t / T(1)]); }
    return out;
  };
  it('is lifted, and its seal breaks, as they do in the picture', () => {
    const [lift, open, ...rest] = after(0);
    expect([lift[0], open[0], rest]).toEqual(['letter:lift', 'letter:open', []]);
    expect(lift[1]).toBeCloseTo(LETTER.lifts, 1); expect(open[1]).toBeCloseTo(LETTER.breaks, 1);
  });
  it('is quieter where it is a friend\'s', () => {
    const heard: { name: string; gain: number }[] = [], w = opening('end');
    const sink: SoundSink = { ready: true, play: (p: Plan, _at, gain) => { heard.push({ name: p.name, gain }); }, loop() {}, place() {}, stop() {}, dip() {}, setEnv() {}, ambience() {}, mute() {} };
    const d = new SoundDirector(sink, seeded(1)), st = w.home!.state;
    go(w);
    w.seats.active[1] = 1; st[0] = T(5);
    for (const s of [0, 1]) { const [x, y] = lanternAt(w, s)!; w.bodies.x[s] = x; w.bodies.y[s] = y + 1; }
    const show = (lit0: number, lit1: number, now: number): void => { w.home!.seat[0] = st[0] - T(lit0); w.home!.seat[1] = st[0] - T(lit1); w.events = []; d.afterStep(w, (s) => s === 0); d.frame(w, near(w), now); };
    show(1, 0.5, 1); show(2, 0.5, 2); show(2.1, 2, 3);
    const [mine, theirs] = heard.filter((h) => h.name === 'letter:lift');
    expect(mine.gain).toBeGreaterThan(theirs.gain * 2);
  });
  it('makes no sound with its wizard off elsewhere', () => { expect(after(LETTER.away + 3)).toEqual([]); });
});

it('nothing sounds for what was there when you came, and nothing twice after a replay', () => {
  const w = opening('quarry'), p = new SetPieces(seeded(1));
  put(w, ...bySlab(w, [11, 8]));
  w.wagons!.state[1] = WAGON_PHASE.wreck;
  expect(p.step(w)).toEqual([]);
  const keep = (): void => { w.bodies.hp[0] = w.bodies.maxHp[0]; put(w, ...bySlab(w, [11, 8])); };
  let blows = 0;
  for (let t = 0; t < T(8) && !blows; t++) {
    const snap = snapshot(w);
    keep(); go(w);
    // a correction: back a step and over it again, unseen, before it is shown
    restore(w, snap); keep(); go(w);
    blows += p.step(w).length;
  }
  expect(blows).toBe(1);
});

it('coming home, the lantern has its own sound in place of graduation\'s chime, louder for whoever lit it', () => {
  const heard: { name: string; gain: number }[] = [];
  const sink: SoundSink = { ready: true, play: (p: Plan, _at, gain) => { heard.push({ name: p.name, gain }); }, loop() {}, place() {}, stop() {}, dip() {}, setEnv() {}, ambience() {}, mute() {} };
  const w = opening('end'), at = benchAt(w)!, d = new SoundDirector(sink, seeded(1));
  put(w, at.x, at.y + 3);
  go(w);
  w.events = [0, 1].map((who) => ({ tick: w.clock[0], kind: 'note' as const, ev: EV.benchChime, who, x: at.x, y: at.y }));
  d.afterStep(w, (s) => s === 0); d.frame(w, near(w), 1);
  const [mine, theirs] = heard.filter((h) => h.name === 'lantern:home');
  expect(heard.some((h) => h.name === 'bench')).toBe(false);
  expect(mine.gain).toBeGreaterThan(theirs.gain * 1.5);
});

describe('through the director', () => {
  const listen = () => {
    const plays: { name: string; muffle: number }[] = [], loops = new Map<string, number>(), dips: true[] = [], mutes: boolean[] = [];
    const sink: SoundSink = { ready: true, play: (p: Plan, at) => { plays.push({ name: p.name, muffle: at.lowpass }); }, loop: (id, _p, at) => { loops.set(id, at.lowpass); }, place() {}, stop() {}, dip: () => { dips.push(true); }, setEnv() {}, ambience() {}, mute: (on) => { mutes.push(on); } };
    return { plays, loops, dips, mutes, d: new SoundDirector(sink, seeded(1)) };
  };
  it('a bolt aimed at you is a warning, one aimed at somebody else is not, and the tower\'s walls hide neither it nor the crystal', () => {
    const heard = (aim: number): ReturnType<typeof listen> => {
      const w = opening('lighthouse'), l = w.lamp!.state, h = listen(), show = (n: number): void => { h.d.afterStep(w, (s) => s === 0); h.d.frame(w, near(w), n); };
      // (outside its tower)
      put(w, lampAt(w)[0], lampAt(w)[1] + 14);
      go(w); l[LS.aim] = 0; l[LS.next] = 90; show(1);
      go(w); l[LS.aim] = aim; l[LS.next] = T(LAMP.picks); w.bodies.x[1] = w.bodies.x[0]; w.bodies.y[1] = w.bodies.y[0]; show(1.1);
      return h;
    };
    const mine = heard(1), theirs = heard(2);
    expect(mine.plays.filter((p) => p.name === 'bolt:warn')).toHaveLength(1);
    expect(theirs.plays.filter((p) => p.name === 'bolt:warn')).toHaveLength(1);
    expect(mine.dips.length).toBeGreaterThan(theirs.dips.length);
    expect(mine.loops.get('crystal|wild')).toBe(CENTRE.lowpass);
  });
  it('the silence waits for the ring\'s landing', () => {
    const w = opening('court'), st = w.ring!.state, h = listen();
    put(w, ...onRing(w, 0, 16.5));
    go(w); h.d.afterStep(w, (s) => s === 0); h.d.frame(w, near(w), 1);
    st[RS.phase] = RING_PHASE.rises; st[RS.t] = 0;
    let first = 0, on = 0;
    for (let t = 1; t < T(4) && !on; t++) { go(w); h.d.afterStep(w, (s) => s === 0); h.d.frame(w, near(w), 1 + t / 60); if (!first && courtHush(w)) first = t; if (h.mutes.at(-1)) on = t; }
    expect(first).toBeGreaterThan(0);
    expect(on).toBeGreaterThan(first);
  });
});
