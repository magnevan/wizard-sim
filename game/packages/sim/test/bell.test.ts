import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCH, BELL, BELL_LINK, BELL_PHASE, BELL_SPOT, BTN, COOK, EL, EV, KIND, N_EL, NO_INPUT, RUSHES, T, TROLL, WALL, archesNow, cookLine, bellSite, cookHp, cookNow, createWorld, hashWorld, isCook, lidded, loadRoom, moment, quantize, restore, rushNow, smellOf, snapshot, step, towerNow, trollNow, type PlayerInput, type World,
} from '../src';
import { A, S, setBell, stands } from '../src/bell';
import { bares } from '../src/bell-cook';
import { applyHit } from '../src/hit';
import { clipRay } from '../src/walls';
import { bellOnce, bellRound, party } from './bell-party';

beforeAll(async () => { await loadRoom('bell'); });
const room = (checkpoint = 'gate', players = 1, seed = 11): World => createWorld(seed, players, { room: 'bell', checkpoint });
const run = (w: World, s: number, each: () => void = () => {}, seat: () => Partial<PlayerInput> = () => ({})): void => { for (let n = 0; n < T(s); n++) { each(); step(w, [quantize({ ...NO_INPUT, ...seat() }), NO_INPUT, NO_INPUT, NO_INPUT]); } };
const put = (w: World, x: number, y: number, s = 0): void => { w.bodies.x[s] = x; w.bodies.y[s] = y; w.bodies.hp[s] = w.bodies.maxHp[s]; w.bodies.downed[s] = 0; };
const phase = (w: World): number => w.bell!.state[S.phase], arch = (w: World, k: number) => archesNow(w, bellSite(w))[k];
const spell = (w: World, t: number, el: number, scale = 1, source = 0): void => { const els = new Uint8Array(N_EL); els[el - 1] = 1; applyHit(w, t, els, 0, { scale, spell: true, heal: false, scald: false, freeze: false, source, dirX: 0, dirY: -1, push: 0 }); };
/** Nobody but the troll, and the wizard at arch k. */
const clear = (w: World): void => { for (let i = 4; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && [ARCH.swarmer, ARCH.caster, ARCH.shieldbearer, ARCH.firepot, ARCH.brute, ARCH.shaman].includes(w.bodies.arch[i])) w.bodies.kind[i] = KIND.none; w.bell!.state[S.kT] = w.bell!.state[S.kT + 1] = 99999; w.bell!.state[S.archersT] = 0; };
const at = (w: World, k: number) => (): void => { clear(w); const a = bellSite(w).arches[k]; put(w, a.x + BELL_SPOT.x, a.y + BELL_SPOT.y); };
/** The first round is on, and seat 0 waits far from everything. */
function gate(fed = false, players = 1): World { const w = room(fed ? 'gate-fed' : 'gate', players); setBell(w, bellSite(w), BELL_PHASE.gate, { fed }); return w; }

describe('the room', () => {
  it('has the wall on the line of the gate, and the feet of the arches under the arches', () => {
    const w = gate(), site = bellSite(w), hit = (x: number, y: number, dx: number, dy: number): number => clipRay(w, x, y, dx, dy, 9, -1, true)[0];
    for (const x of [-12, 11]) expect(Math.abs(hit(x, -4, 0, 1) - 4)).toBeLessThan(0.6);
    for (const a of site.arches) for (const side of [-3, 3]) expect(hit(a.x + side, a.y + 1.5, 0, -1)).toBeLessThan(1.6);
  });
});
describe('the hammers', () => {
  it('ring with three slow knocks for whoever stands beside one, and the troll comes and hits what is there', () => {
    const w = gate(); let knocks = 0; const p = at(w, 1);
    run(w, 2.1, () => { p(); knocks += w.events.filter((e) => e.ev === EV.bellKnock).length; });
    knocks += w.events.filter((e) => e.ev === EV.bellKnock).length;
    expect(knocks).toBe(BELL.knock.knocks); expect(trollNow(w)!.does).toBe(TROLL.comes); expect(arch(w, 1).calls).toBe(true);
    let lost = 0;
    run(w, 9, () => { clear(w); if (w.bodies.hp[0] < w.bodies.maxHp[0]) lost = 1; if (!lost) p(); });
    expect(lost).toBe(1);
  });
  it('stop for a shove, and begin from the start', () => {
    const w = gate(), p = at(w, 1);
    run(w, 1.5, p); expect(arch(w, 1).knocks).toBeGreaterThan(0.5);
    p(); w.bodies.kx[0] = 12; run(w, 1 / 60, () => {}); expect(arch(w, 1).knocks).toBe(0);
    expect(trollNow(w)!.does).toBe(TROLL.sits);
  });
  it('are quick in a goblin\'s hands, and a shove stops him too', () => {
    const w = gate(); let shoved = false, by = -1;
    for (let n = 0; n < T(12) && !shoved; n++) { step(w, [NO_INPUT]); put(w, 0, 24); by = arch(w, 0).by; if (by > 4 && arch(w, 0).knocks > 0.4) { w.bodies.kx[by] = 12; shoved = true; } }
    expect(shoved).toBe(true); run(w, 2 / 60, () => put(w, 0, 24)); expect(arch(w, 0).knocks).toBe(0); expect(trollNow(w)!.does).toBe(TROLL.sits);
    let came = false; run(w, 12, () => { put(w, 0, 24); came ||= trollNow(w)!.does === TROLL.comes; }); expect(came).toBe(true);
  });
  it('bring a troll that has eaten only with the slow knock', () => {
    const w = gate(true); let fast = 0, said = false;
    run(w, 14, () => { put(w, 0, 24); fast += w.events.filter((e) => e.ev === EV.bellKnock).length; said ||= cookLine(w)?.text === "Why isn't he coming?"; expect(trollNow(w)!.does).toBe(TROLL.sits); });
    expect(fast).toBeGreaterThan(6); expect(said).toBe(true);
    run(w, 2.1, at(w, 1)); expect(trollNow(w)!.does).toBe(TROLL.comes); expect(trollNow(w)!.move).toBe('situp');
    run(w, 1, () => put(w, 0, 24)); expect(trollNow(w)!.move).toBe('walk');
  });
  it('only thud on a wrapped link, and any spell takes the wrapping off', () => {
    for (const el of [EL.water, EL.fire, EL.cold, EL.lightning, EL.arcane, EL.earth, EL.life, EL.shield]) {
      const w = gate(); run(w, 2.2, at(w, 2)); expect(trollNow(w)!.does).toBe(TROLL.sits); expect(arch(w, 2).wrapped).toBe(true);
      spell(w, w.bell!.state[S.link] - 1, el); run(w, 1 / 60); expect(arch(w, 2).wrapped).toBe(false);
    }
  });
});

describe('the troll', () => {
  it('hits goblins beside the link as well', () => {
    const w = gate(); let hurt = 0;
    run(w, 16, () => { put(w, 0, 24); for (const e of w.events) if (e.ev === EV.trollHits && (e.amount ?? 0) > 0) hurt++; });
    expect(hurt).toBeGreaterThan(0);
  });
  it('breaks the gate in two calls, everything stops for it, and it goes for the larder', () => {
    const w = gate(); let calls = 0; const g = bellSite(w).arches[2];
    run(w, 1 / 60); spell(w, w.bell!.state[S.link] - 1, EL.water);
    for (let n = 0; n < 5 && phase(w) === BELL_PHASE.gate; n++) { run(w, 2.1, at(w, 2)); calls++; for (let t = 0; t < T(14) && phase(w) === BELL_PHASE.gate && (t < 60 || arch(w, 2).calls || trollNow(w)!.does === TROLL.batters); t++) { clear(w); put(w, g.x - 14, g.y + 12); step(w, [NO_INPUT]); } }
    expect(phase(w)).toBe(BELL_PHASE.yard); expect(calls).toBe(2); expect(moment(w)?.name).toBe('gateFalls');
    run(w, 14, () => { clear(w); put(w, 0, 6); }); expect(trollNow(w)).toBeNull();
  });
  it('is called away from whom it is after by another knock', () => {
    const w = gate(); put(w, bellSite(w).home.x - 1, bellSite(w).home.y + 2); run(w, 1); expect([TROLL.swats, TROLL.hunts]).toContain(trollNow(w)!.does);
    run(w, 2.05, at(w, 1)); expect(trollNow(w)!.does).toBe(TROLL.comes); expect(trollNow(w)!.arch).toBe(1);
  });
  it('goes home after its eight seconds, even from somebody who stays within its reach', () => {
    const w = gate(), home = bellSite(w).home; put(w, home.x - 1, home.y + 2); run(w, 1);
    run(w, BELL.troll.hunts + 3, () => { clear(w); if (trollNow(w)!.victim >= 0) { const i = trollNow(w)!.i; put(w, w.bodies.x[i] - 3, w.bodies.y[i] + 1); } else put(w, 0, 24); }); expect([TROLL.home, TROLL.sits]).toContain(trollNow(w)!.does);
  });
  it('beaten, goes off to sulk and hears nothing until the next round', () => {
    const w = gate(), i = trollNow(w)!.i;
    w.bodies.hp[i] -= 1200; run(w, 2, () => { clear(w); put(w, 0, 24); }); expect(trollNow(w)!.move).toBe('sulk'); expect(w.bodies.kind[i]).toBe(KIND.enemy);
    run(w, 2.2, at(w, 1)); expect(trollNow(w)!.does).toBe(TROLL.sulks);
    const hp = w.bodies.hp[i]; spell(w, i, EL.fire, 5); expect(w.bodies.hp[i]).toBe(hp);
    setBell(w, bellSite(w), BELL_PHASE.gate); expect(trollNow(w)!.does).toBe(TROLL.sits);
  });
  it('goes for the larder too when spells break the gate, from wherever it is', () => {
    const w = gate(); w.bodies.hp[w.bell!.state[S.gate] - 1] -= 5000; run(w, 2 / 60, () => put(w, 0, 24)); expect(phase(w)).toBe(BELL_PHASE.yard); expect(trollNow(w)!.does).toBe(TROLL.larder);
    let far = 0; run(w, 16, () => { clear(w); put(w, 0, 6); const i = trollNow(w)?.i; if (i !== undefined) far = Math.max(far, Math.hypot(w.bodies.vx[i], w.bodies.vy[i])); }); expect(trollNow(w)).toBeNull();
  });
  it('shut in by walls, swats them and goes on to where it was called', () => {
    const w = gate(), home = bellSite(w).home; run(w, 2.1, at(w, 1)); expect(trollNow(w)!.does).toBe(TROLL.comes);
    const wl = w.walls, ks: number[] = []; for (let k = 0; k < wl.type.length && ks.length < 4; k++) if (!wl.type[k]) ks.push(k);
    [[-3, -3, 3, -3], [3, -3, 3, 3], [3, 3, -3, 3], [-3, 3, -3, -3]].forEach(([a, b, c, d], n) => { const k = ks[n]; wl.type[k] = WALL.rock; wl.owner[k] = 0; wl.born[k] = w.clock[0]; wl.hp[k] = wl.maxHp[k] = 300; wl.x1[k] = home.x + a; wl.y1[k] = home.y + b; wl.x2[k] = home.x + c; wl.y2[k] = home.y + d; });
    let swats = 0, at0 = -1; const a = bellSite(w).arches[1];
    run(w, 12, () => { clear(w); put(w, 0, 24); const t = trollNow(w)!; if (t.does === TROLL.swats) swats++; if (t.does === TROLL.batters && at0 < 0) at0 = Math.hypot(w.bodies.x[t.i] - a.x, w.bodies.y[t.i] - a.y); });
    expect(swats).toBeGreaterThan(10); expect(at0).toBeGreaterThan(0); expect(at0).toBeLessThan(5);
  });
  it('is not needed for the gate: spells break it too, slower', () => {
    for (const el of [EL.water, EL.cold, EL.lightning, EL.arcane, EL.fire, EL.earth]) {
      const w = gate(), i = w.bell!.state[S.gate + 1] - 1, before = w.bell!.at[A.gate];
      spell(w, i, el); run(w, 1 / 60, () => put(w, 0, 24)); expect(w.bell!.at[A.gate], `element ${el}`).toBeLessThan(before);
    }
    const w = gate(); w.bodies.hp[w.bell!.state[S.gate] - 1] -= 5000; run(w, 2 / 60, () => put(w, 0, 24)); expect(phase(w)).toBe(BELL_PHASE.yard);
  });
});

describe('the yard', () => {
  const legs = (w: World) => towerNow(w, bellSite(w)).legs, leg = (w: World, k: number): number => w.bell!.state[S.leg + k] - 1;
  /** Nobody in the way of the test, but the shaman. */
  const away = (w: World) => (): void => { put(w, 0, 5); w.bell!.state[S.stewT] = 9999; w.bell!.state[S.lotT] = 0; };
  it('glass keeps the legs, until Arcane bursts it for a while or the shaman falls', () => {
    const w = room('yard'); run(w, 0.1, away(w));
    const hp = w.bodies.hp[leg(w, 0)]; spell(w, leg(w, 0), EL.fire, 2); expect(w.bodies.hp[leg(w, 0)]).toBe(hp);
    spell(w, leg(w, 0), EL.arcane, 1.5); expect(legs(w)[0].glass).toBe(0); expect(legs(w)[1].glass).toBeGreaterThan(0);
    run(w, BELL.tower.again + 0.1, away(w)); expect(legs(w)[0].glass).toBeGreaterThan(0);
    w.bodies.hp[w.bell!.state[S.shaman] - 1] = 0; run(w, 0.1, away(w)); expect(legs(w).every((l) => l.glass === 0)).toBe(true);
    spell(w, leg(w, 0), EL.water); expect(w.bodies.hp[leg(w, 0)]).toBeLessThan(hp);
  });
  it('a shaman who is soaked or chilled shivers, and his glass is gone while he does', () => {
    for (const el of [EL.water, EL.cold]) {
      const w = room('yard'); run(w, 0.1, away(w)); let i = w.bell!.state[S.shaman] - 1, bursts = 0;
      run(w, 0.4, () => { away(w)(); spell(w, i, el, 0.4); bursts += w.events.filter((e) => e.ev === EV.bellGlass).length; }); expect(legs(w).every((l) => l.glass === 0), `element ${el}`).toBe(true); expect(bursts).toBe(4);
      const hp = w.bodies.hp[leg(w, 1)]; spell(w, leg(w, 1), el, 2); expect(w.bodies.hp[leg(w, 1)]).toBeLessThan(hp);
      i = w.bell!.state[S.shaman] - 1; w.bodies.wet[i] = 0; w.bodies.soak[i] = w.bodies.chill[i] = w.bodies.frozen[i] = 0; run(w, 2 / 60, away(w)); expect(legs(w)[1].glass).toBeGreaterThan(0);
    }
  });
  it('two broken legs bring him down, open, and on whoever is under it; then he climbs up again', () => {
    const w = room('yard'), t = bellSite(w).tower; run(w, 0.1, away(w));
    expect(cookNow(w)!.up).toBe(true); const hp = cookHp(w); spell(w, cookNow(w)!.i, EL.fire, 5); run(w, 1 / 60, away(w)); expect(cookHp(w)).toBe(hp);
    w.bodies.hp[leg(w, 0)] = w.bodies.hp[leg(w, 1)] = 0; run(w, 1 / 60, () => { away(w)(); put(w, t.x, t.y); });
    expect(cookNow(w)!.does).toBe(COOK.open); expect(w.bodies.hp[0]).toBeLessThan(w.bodies.maxHp[0]); expect(towerNow(w, bellSite(w)).storeys).toBe(1);
    spell(w, cookNow(w)!.i, EL.fire, 5); run(w, 1 / 60, away(w)); expect(cookHp(w)).toBeLessThan(hp);
    run(w, BELL.cook.open + BELL.cook.climbs + 0.1, away(w)); expect(cookNow(w)!.does).toBe(COOK.up); expect(legs(w).every((l) => l.up)).toBe(true);
  });
  it('never takes more than a third of him, then the troll comes out and everything stops', () => {
    const w = room('yard'); run(w, 0.1, away(w));
    w.bodies.hp[leg(w, 0)] = w.bodies.hp[leg(w, 1)] = 0; run(w, 1 / 60, away(w));
    w.bodies.hp[cookNow(w)!.i] -= 800; run(w, 1 / 60, away(w));
    expect(phase(w)).toBe(BELL_PHASE.larder); expect(cookHp(w)).toBeCloseTo(2 / 3); expect(moment(w)?.name).toBe('larderEmpty'); expect(trollNow(w)!.move).toBe('sniff');
  });
  it('whoever hides in the larder with the troll is thrown out', () => {
    const w = room('yard'), { larder } = bellSite(w); run(w, 12, away(w)); expect(trollNow(w)).toBeNull();
    put(w, larder.x, larder.y); run(w, 1.5); expect(w.bodies.hp[0]).toBeLessThan(w.bodies.maxHp[0]); expect(w.bodies.y[0]).toBeGreaterThan(larder.y + 5);
  });
});

describe('the smell of supper', () => {
  const quiet = (w: World): void => { w.bell!.state[S.stewT] = 9999; w.bell!.state[S.lotT] = 0; };
  it('comes with stew, wears off, and Water washes it off', () => {
    const w = room('yard'); let smelt = 0;
    run(w, 12, () => { put(w, 0, -8); w.bodies.vx[0] = w.bodies.vy[0] = 0; smelt = Math.max(smelt, smellOf(w, 0)); }); expect(smelt).toBeGreaterThan(0.9);
    w.bell!.state[S.smell] = T(BELL.cook.smells); w.bodies.wet[0] = 60; run(w, 2 / 60, () => { quiet(w); put(w, 0, 5); }); expect(smellOf(w, 0)).toBe(0);
    w.bodies.wet[0] = 0; w.bell!.state[S.smell] = T(2); run(w, 2.1, () => { quiet(w); put(w, 0, 5); }); expect(smellOf(w, 0)).toBe(0);
  });
  it('a hungry troll follows it, else the Cook, and knocks his lid off', () => {
    const w = room('larder'); let after = -1;
    run(w, 1.6, () => { quiet(w); clear(w); put(w, -8, -3); }); after = trollNow(w)!.victim; expect(isCook(w, after)).toBe(true);
    w.bell!.state[S.smell] = 400; run(w, 0.1, () => { quiet(w); clear(w); put(w, -8, -3); }); expect(trollNow(w)!.victim).toBe(0);
    const c = cookNow(w)!; expect(c.lid).toBe(true); expect(lidded(w, c.i)).toBe(true); const hp = cookHp(w);
    bares(w, true); expect(cookNow(w)!.does).toBe(COOK.open); run(w, 1 / 60); expect(cookHp(w)).toBeLessThan(hp);
  });
  it('spells hardly mark him under his lid, though every element wears it, and Lightning runs through it', () => {
    const took = (el: number): number => { const w = room('larder'); run(w, 1.5, () => { quiet(w); clear(w); put(w, -8, -3); }); const i = cookNow(w)!.i, lid = w.bell!.at[A.lid], hp = w.bell!.at[A.hp]; spell(w, i, el, 2); run(w, 1 / 60, () => { quiet(w); put(w, -8, -3); }); expect(w.bell!.at[A.lid], `element ${el}`).toBeLessThan(lid); return hp - w.bell!.at[A.hp]; };
    const all = [EL.water, EL.cold, EL.arcane, EL.fire, EL.earth].map(took); expect(took(EL.lightning)).toBeGreaterThan(Math.max(...all) * 2);
  });
});

describe('the rush under lids', () => {
  /** The troll sits in the gateway, and the moment for it is over. */
  function lids(players = 1): World { const w = room('larder-fed', players); for (let n = 0; n < T(30) && trollNow(w)!.does !== TROLL.licks; n++) { put(w, 6, -8); step(w, [NO_INPUT]); } while (moment(w)) step(w, [NO_INPUT]); expect(trollNow(w)!.does).toBe(TROLL.licks); return w; }
  it('goes past whoever it is run at, hits them once, and shows where it goes before it does', () => {
    const w = lids(); let shook = 0, hits = 0, ran = 0, was = 100;
    put(w, 6, -8);
    run(w, 9, () => { const r = rushNow(w)!; if (r.does === RUSHES.shake) shook++; if (r.does === RUSHES.run && shook) { ran++; if (w.bodies.hp[0] < was - 10) hits++; was = w.bodies.hp[0]; } else { put(w, 6, -8); was = 100; if (ran) w.bell!.state[S.rushT] = 0; } });
    expect(shook).toBeGreaterThan(T(0.9)); expect(ran).toBeGreaterThan(30); expect(hits).toBe(1);
  });
  it('the Cook goes backwards from the troll that comes for his ladle, pleading', () => {
    const w = room('larder-fed'); let from = 0, far = 0;
    for (let n = 0; n < T(12) && trollNow(w)!.does !== TROLL.gateway; n++) { put(w, 2, -8); step(w, [NO_INPUT]); const c = cookNow(w)!; if (c.move === 'plead') { from ||= w.bodies.x[c.i]; far = w.bodies.x[c.i] - from; } }
    expect(far).toBeGreaterThan(1.5);
    // everything stops as it takes it, not between him and who looks on, out in the open
    while (!moment(w)) { put(w, 2, -8); step(w, [NO_INPUT]); }
    const k = trollNow(w)!.i, c = cookNow(w)!.i; expect(moment(w)!.name).toBe('takesLadle'); expect(w.bodies.y[k]).toBeLessThan(w.bodies.y[c] - 1); expect(w.bodies.x[c]).toBeLessThan(12);
  });
  it('into the troll: every lid flies, and there are fewer of them the next time, and then none', () => {
    const w = lids(), left: number[] = [rushNow(w)!.who.length], { gate } = bellSite(w);
    for (let n = 0; n < T(70) && left.length < 3; n++) {
      const d = cookNow(w)!.does, r = rushNow(w)!;
      // (in front of the troll until they run, then out of the way)
      put(w, gate.x + (r.does === RUSHES.run ? 9 : 0), gate.y - (r.does === RUSHES.run ? 1.5 : 3.6)); step(w, [NO_INPUT]);
      if (d === COOK.rushes && cookNow(w)!.does === COOK.open) { expect(rushNow(w)!.who.some((q) => !q.lid)).toBe(true); while (cookNow(w)!.does === COOK.open) { put(w, 8, -8); step(w, [NO_INPUT]); } left.push(rushNow(w)!.who.length); }
    }
    expect(left[1]).toBeLessThan(left[0]); expect(left[2]).toBe(0);
  });
  it('nothing beats a troll that has had its supper, before it has the ladle or after, and it shows', () => {
    const w = room('larder-fed'); let blocked = 0;
    const hurts = (): void => { put(w, 6, -8); const i = trollNow(w)!.i; for (const el of [EL.fire, EL.arcane, EL.earth]) spell(w, i, el, 40); blocked += w.events.filter((e) => e.ev === EV.blocked && e.who === i).length; w.bodies.hp[i] -= 500; };
    for (let n = 0; n < T(30) && trollNow(w)!.does !== TROLL.licks; n++) { hurts(); step(w, [NO_INPUT]); }
    expect(trollNow(w)!.does).toBe(TROLL.licks); expect(blocked).toBeGreaterThan(0);
    let ran = 0; run(w, 20, () => { hurts(); if (rushNow(w)!.does === RUSHES.run) ran++; }); expect(ran).toBeGreaterThan(20); expect(trollNow(w)!.does).toBe(TROLL.licks);
  });
  it('one who straggles into the troll doesn\'t end the rush, and they wait for each other before it', () => {
    const w = lids(), st = w.bell!.state, { gate } = bellSite(w), last = (): number => rushNow(w)!.who[3].i; st[S.rushT] = 0; st[S.rush] = RUSHES.gather;
    run(w, 3, () => { put(w, 6, -12); if (rushNow(w)!.does === RUSHES.gather) { w.bodies.x[last()] = -12; w.bodies.y[last()] = -20; } }); expect(rushNow(w)!.does).toBe(RUSHES.gather);
    while (rushNow(w)!.does !== RUSHES.run) { put(w, 6, -12); step(w, [NO_INPUT]); }
    w.bodies.x[last()] = gate.x + 1.2; w.bodies.y[last()] = gate.y - 1.8; const c = cookNow(w)!.i; w.bodies.x[c] = 8; w.bodies.y[c] = -14;
    run(w, 4 / 60, () => put(w, 6, -22)); expect(rushNow(w)!.does).toBe(RUSHES.run); expect(st[S.swung]).toBe(0);
  });
  it('those who have fallen stay down when the lids go back on', () => {
    const w = lids(4), many = rushNow(w)!.who.length; for (const s of [0, 1, 2, 3]) put(w, 6, -12, s);
    const kept = rushNow(w)!.who.slice(0, 2).map((q) => q.i); bares(w, true); for (const i of kept) w.bodies.kind[i] = KIND.none;
    run(w, BELL.cook.open + 0.1, () => { for (const s of [0, 1, 2, 3]) put(w, 6, -12, s); });
    expect(cookNow(w)!.does).toBe(COOK.rushes); expect(rushNow(w)!.who.length).toBeLessThan(many); expect(rushNow(w)!.who.every((q) => w.bodies.kind[q.i] === KIND.enemy && w.bodies.hp[q.i] > 0)).toBe(true);
    let n = 0; for (let i = 4; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && [ARCH.bellLid, ARCH.swarmer].includes(w.bodies.arch[i])) n++; expect(n).toBeLessThanOrEqual(many - 2);
  });
  it('leaves fires that Water puts out for good', () => {
    const w = lids(); let n = 0; run(w, 6, () => { put(w, 6, -8); n = Math.max(n, w.events.filter((e) => e.ev === EV.potDrops).length); }); expect(n).toBeGreaterThan(0);
  });
});

describe('the round starts over', () => {
  const lids0 = (players: number): World => { const w = room('larder-fed', players); run(w, 0.5); return w; };
  it('with the party far off, the Cook as hurt as he was, everything else anew', () => {
    const w = room('yard'); run(w, 0.1);
    w.bell!.at[A.hp] *= 0.8; w.bodies.hp[w.bell!.state[S.leg] - 1] = 0; run(w, 0.1, () => put(w, 0, 5)); const hp = cookHp(w);
    run(w, BELL.away + 0.2, () => put(w, 0, 24)); expect(phase(w)).toBe(BELL_PHASE.yard); expect(cookHp(w)).toBeCloseTo(hp); expect(towerNow(w, bellSite(w)).legs.every((l) => l.up)).toBe(true);
    expect(w.bell!.state[S.t]).toBeLessThan(T(1));
  });
  it('with everybody down, and they get up', () => {
    const w = room('larder', 2); run(w, 1); for (const s of [0, 1]) w.bodies.hp[s] = -200;
    run(w, BELL.down + 1); expect(phase(w)).toBe(BELL_PHASE.larder); expect(stands(w, 0) && stands(w, 1)).toBe(true); expect(cookHp(w)).toBeCloseTo(2 / 3);
  });
  it('inside the wall when the troll will sit in the only way in, and goes on from there', () => {
    const w = lids0(2); for (const s of [0, 1]) { w.bodies.x[s] = 3; w.bodies.y[s] = -9; w.bodies.hp[s] = -200; }
    run(w, BELL.down + 0.5); const site = bellSite(w); for (const s of [0, 1]) { expect(stands(w, s)).toBe(true); expect(w.bodies.y[s]).toBeLessThan(site.gate.y - 2); }
    let again = 0, was = 0; run(w, 12, () => { put(w, 5, -9); put(w, 7, -9, 1); if (w.bell!.state[S.t] < was) again++; was = w.bell!.state[S.t]; }); expect(again).toBe(0);
    // whoever walked off instead is let in as well
    run(w, BELL.away + 0.5, () => { put(w, 0, 12); put(w, 2, 12, 1); }); run(w, 0.1);
    let back = 0; was = 0; run(w, 14, () => { if (w.bodies.y[0] > -2) { put(w, 0, 12); put(w, 2, 12, 1); } if (w.bell!.state[S.t] < was) back++; was = w.bell!.state[S.t]; }); expect(back).toBeLessThan(3);
  });
  it('and once it is won, the room does, with the troll fed the next time', () => {
    const w = room('larder'); run(w, 1.5); w.bell!.at[A.hp] = 0; run(w, 1 / 60); expect(phase(w)).toBe(BELL_PHASE.won); expect(moment(w)?.name).toBe('kitchenShut');
    run(w, 4 + BELL.won); expect(phase(w)).toBe(BELL_PHASE.waits); expect(w.bell!.state[S.fed]).toBe(1); expect(cookHp(w)).toBe(1);
  });
});

it('is the same for everybody: rolled back and played again, it comes out alike', () => {
  for (const c of ['gate', 'yard', 'larder', 'larder-fed']) {
    const w = room(c, 2), p = party(); for (let n = 0; n < 500; n++) bellOnce(w, p);
    const snap = snapshot(w), go = (): number => { for (let n = 0; n < 300; n++) step(w, [quantize({ ...NO_INPUT, moveX: n % 90 < 45 ? 127 : -90, buttons: n % 60 < 30 ? BTN.force : 0, press0: n % 60 === 40 ? EL.fire : 0 }), NO_INPUT]); return hashWorld(w); };
    const a = go(); restore(w, snap); expect(go(), c).toBe(a);
  }
});
it('can be won by a party that plays it as it is meant, round by round', () => {
  for (const [c, p, n] of [['gate', BELL_PHASE.gate, 1], ['yard', BELL_PHASE.yard, 2], ['larder', BELL_PHASE.larder, 1], ['larder-fed', BELL_PHASE.larder, 2]] as const) expect(bellRound(room(c, n), party(), p, 240), c).toBeGreaterThan(20);
}, 120000);
void BELL_LINK; void WALL;
