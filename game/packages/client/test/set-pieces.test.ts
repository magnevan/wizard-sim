/** The sounds of the opening's second half (audio/set-pieces.ts), against the real opening. */
import { describe, expect, it } from 'vitest';
import { ARCH, BAY, FL, HS, homeDusk, freeRoad, newHome, rideIn, BS_BEND, CF, EL, EV, ICE_PHASE, IS, KIND, LAMP_PHASE, MAIN_PHASE, MAX_SEATS, STORM_EDGES, inlandAt, mainGateAt, waveEvery, westLamps, FIGHT, LAMP, LOOSE, LS, NO_INPUT, QS, QUARRY, RIFT, RING_PHASE, RS, T, WAGON_PHASE, benchAt, bySlab, courtHush, createWorld, lampAt, lanternAt, markerOf, onRing, restore, snapshot, step, wagonOf, type World } from '@wizard-sim/sim';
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

const named = (p: SetPieces, w: World, me = 0): string[] => p.step(w, me).map((b) => b.make().name);

describe('what was approved on 2026-12-26', () => {
  it('the crystal goes dark once', () => {
    const w = opening('lighthouse'), p = new SetPieces(seeded(1)), l = w.lamp!.state;
    named(p, w);
    l[LS.phase] = LAMP_PHASE.flash;
    expect(named(p, w)).toEqual(['crystal:flash']); expect(named(p, w)).toEqual([]);
  });
  it('each knock on the ring rings one higher in its row, takes the place of the rock\'s landing, and the last is quieter', () => {
    const w = opening('court'), p = new SetPieces(seeded(1)), r = w.ring!.state;
    go(w); p.step(w);
    const knock = (): { clip: string; gain: number; over?: number } => { r[RS.steps]++; const b = p.step(w)[0], l = b.make().layers[0]; return { clip: l.clip, gain: l.gain, over: b.over }; };
    const first = knock(), second = knock();
    r[RS.phase] = RING_PHASE.rises; const last = knock();
    expect([first.clip, second.clip, last.clip]).toEqual(['ring-clang-1', 'ring-clang-2', 'ring-clang-3']);
    expect(first.over).toBeGreaterThan(0); expect(last.gain).toBeLessThan(first.gain);
  });
  it('the main gate groans open once', () => {
    const w = opening('main-gate'), p = new SetPieces(seeded(1));
    named(p, w);
    w.mainGate!.state[0] = MAIN_PHASE.push;
    expect(named(p, w)).toContain('gate:open'); expect(named(p, w)).toEqual([]);
  });
  it('the store\'s doors meet as they do in the picture', () => {
    const w = opening('store'), p = new SetPieces(seeded(1)), st = w.ice!.state;
    st[IS.phase] = ICE_PHASE.store; st[IS.haul] = 0;
    let at = -1;
    for (let t = 0; t < T(3); t++) { st[IS.since] = t; if (named(p, w).includes('doors:shut')) { expect(at).toBe(-1); at = t; } }
    // (the clip's knock comes 0.75 s in)
    expect(at / T(1) + 0.75).toBeCloseTo(BAY.doors.waits + BAY.doors.swings, 1);
  });
  it('waves are heard one by one where they come in, at their own pace, and nowhere else', () => {
    const w = opening('lighthouse'), p = new SetPieces(seeded(1)), [x, y] = lampAt(w);
    // the wet saddle of the rock: the nearest floor to the tower that the sea reaches
    let spot: [number, number] | null = null;
    for (let d = 0; d < 40 && !spot; d++) for (let a = 0; a < 32 && !spot; a++) { const q: [number, number] = [x + d * Math.cos(a / 5), y + d * Math.sin(a / 5)]; if (inlandAt(w, ...q, STORM_EDGES.saddle)) spot = q; }
    expect(spot).not.toBeNull();
    const at: number[] = [];
    for (let t = 0; t < T(30); t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; put(w, ...spot!); go(w); put(w, ...spot!); if (named(p, w).includes('sea:wave')) at.push(t); }
    expect(at.length).toBeGreaterThan(2);
    for (let n = 1; n < at.length; n++) expect(Math.abs(at[n] - at[n - 1] - waveEvery())).toBeLessThan(T(0.5));
    put(w, x + 300, y); const far = new SetPieces(seeded(1)); far.step(w);
    for (let t = 0; t < T(10); t++) { go(w); put(w, x + 300, y); expect(named(far, w)).not.toContain('sea:wave'); }
  });
  it('a floe that Fire breaks is heard going under once, and never on the stones, though its clock jumps ahead', () => {
    const w = opening('floes'), p = new SetPieces(seeded(1)), st = w.floes!.state, heard: [string, number][] = [];
    st[FL.phase] = 1; st[FL.t] = T(60);
    for (let t = 0; t < T(8); t++) {
      if (t < T(1)) st[FL.in] = t; else st[FL.broke] = t - T(1) + 1;
      if (t === T(4)) st[FL.in] = T(600);
      for (const b of p.step(w)) if (b.make().name.startsWith('floe:')) heard.push([b.make().name, t]);
    }
    expect(heard).toEqual([['floe:sinks', T(1)]]);
  });
  it('a floe grinds along the quay as it comes to rest, and goes under once, whoever is left on it', () => {
    const w = opening('floes'), p = new SetPieces(seeded(1)), st = w.floes!.state, heard: [string, number][] = [];
    for (let t = 0; t < T(8); t++) { st[FL.in] = t; for (const b of p.step(w)) if (b.make().name.startsWith('floe:')) heard.push([b.make().name, t]); }
    expect(heard.map((h) => h[0])).toEqual(['floe:grind', 'floe:sinks']);
    expect(Math.abs(heard[0][1] - rideIn(0))).toBeLessThan(T(0.3));
    expect(heard[1][1]).toBeGreaterThan(rideIn(0) + T(1));
    // started past the fight they are long gone
    const late = new SetPieces(seeded(1)); st[FL.in + 1] = 0; late.step(w); st[FL.in + 1] = T(600);
    expect(named(late, w)).toEqual([]);
  });
  it('the haul road opening is heard once, a moment before its rocks are gone', () => {
    const w = opening('floes'), p = new SetPieces(seeded(1)), at: number[] = [];
    w.floes!.state.fill(0); p.step(w); freeRoad(w);
    for (let t = 0; t < T(6); t++) { w.ice!.state[IS.road] = 1 + t; if (named(p, w).includes('road:opens')) at.push(t); }
    expect(at.length).toBe(1);
    expect(at[0]).toBeLessThan(T(BAY.holds + BAY.melts / 2));
  });
  it('the road\'s lamps go out one after another, and coming back on is no such sound', () => {
    const w = opening('bend'), p = new SetPieces(seeded(1)), st = w.bend!.state;
    st[BS_BEND.out] = 0; st[BS_BEND.back] = 0; p.step(w);
    st[BS_BEND.out] = 1; const [b] = p.step(w);
    expect([b.make().name, b.x, b.y]).toEqual(['lamp:out', ...westLamps(w.def)[0]]);
    st[BS_BEND.back] = 1; expect(named(p, w)).toEqual([]);
  });
  it('the soldiers are heard coming once the wide portal is hauled open', () => {
    const w = opening('court'), p = new SetPieces(seeded(1)), c = w.court!.state;
    go(w); c[CF.phase] = FIGHT.widens; c[CF.t] = 0; c[CF.friends] = MAX_SEATS + 6; p.step(w);
    c[CF.t] = T(1); expect(named(p, w)).toEqual([]);
    c[CF.t] = T(1.2); expect(named(p, w)).toEqual(['soldiers']); expect(named(p, w)).toEqual([]);
  });
});

describe('through the director', () => {
  it('a goblin\'s own blow, a brute\'s feet and a caster\'s spell have their own sounds', () => {
    const plays: string[] = [], sink: SoundSink = { ready: true, play: (p: Plan) => { plays.push(...p.layers.map((l) => l.clip)); }, loop() {}, place() {}, stop() {}, dip() {}, setEnv() {}, ambience() {}, mute() {} };
    const w = opening('court'), d = new SoundDirector(sink, seeded(1)), i = MAX_SEATS + 3, [x, y] = [w.bodies.x[0], w.bodies.y[0]];
    go(w);
    w.bodies.kind[i] = KIND.enemy; w.bodies.hp[i] = 10; w.bodies.arch[i] = ARCH.swarmer; w.bodies.x[i] = x + 1; w.bodies.y[i] = y;
    w.events = [{ tick: 1, kind: 'hit', who: 0, by: i, x, y, amount: 8, look: 0 }, { tick: 1, kind: 'note', ev: EV.castBegins, who: i, x: x + 1, y, look: EL.fire }];
    d.afterStep(w, (s) => s === 0); d.frame(w, near(w), 1);
    expect(plays.some((c) => /^goblin-hit-/.test(c))).toBe(true);
    expect(plays).toContain('caster-fire');
  });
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

describe('home again', () => {
  it('the graduates cheer for the first lantern and once after it, also if its wizard leaves, and the birds come with the dusk', () => {
    const w = opening('court'), p = new SetPieces(seeded(1)), names: string[] = [], b = benchAt(w)!;
    w.home ??= newHome();
    put(w, b.x, b.y); w.home.state[HS.t] = 1; p.step(w);
    expect(p.hums(w, near(w)).map((h) => h.id)).not.toContain('home|evening');
    w.home.pos[3] = 0.5; expect(homeDusk(w)).toBe(0.5);
    expect(p.hums(w, near(w)).find((h) => h.id === 'home|evening')?.gain).toBe(0.5);
    w.home.seat[0] = 10; w.home.seat[1] = 60; w.seats.active[1] = 1;
    for (let t = 2; t < T(12); t++) { w.home.state[HS.t] = t; if (t === T(3)) w.home.seat[0] = 0; names.push(...named(p, w).filter((n) => n.startsWith('home:'))); }
    expect(names).toEqual(['home:cheer', 'home:cheer-after']);
  });
});
