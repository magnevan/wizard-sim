/** The spare sun (land-tales.ts `cult`, sun-land.ts): the spade by the road, hoods thrown off, the last fight at the pit of its land, the dark after it and the morning. On a land dealt with it. */
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, SPADE, SPARE_MIRROR, STOPS, STOP_PHASE, SUN_PHASE, canTakeSpade, folkLine, hasSpade, hashWorld, holdsSpade, hoodless, inSun, landSun, markerOf, moment, nearSun, restore, setSun, snapshot, step, stopLine, stopPhase, sunNow, sunSets, taleEnded, type PlayerInput, type Room, type World } from '../src';
import { SUN_LAND, sunAgain, sunLine } from '../src/sun';
import { pitFight } from '../src/sun-land';
import { STOP_SLOTS } from '../src/trip-stops';
import { kept } from './kept-land';
import { room } from './trip-walk';

const ID = 'landb146d4e2' as Room;
const land = (seats = 1): World => { kept(ID); return room(seats, undefined, 3, ID); };
const m = (w: World, id: string) => markerOf(w.def, id)!, now = (w: World) => sunNow(w)!;
/** Where a camp that was slept at is noted (night-camp.ts DS.own). */ const NIGHT_OWN = 3;
const X: PlayerInput = { ...NO_INPUT, buttons: BTN.use };
/** Seat 0 stands at a point, whole; what is said there meanwhile. Stops early once `done`. */
function hold(w: World, at: { x: number; y: number }, secs: number, o: { press?: boolean; done?: () => boolean } = {}): string[] {
  const said: string[] = [], b = w.bodies;
  for (let t = 0; t < Math.round(secs * 60) && !o.done?.(); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s || !o.press || t ? NO_INPUT : X)));
    const l = folkLine(w, [0]) ?? stopLine(w, [0]), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text);
  }
  return said;
}
const comes = (w: World, at: { x: number; y: number }, secs: number): string[] => { hold(w, { x: at.x, y: at.y + 45 }, 2.5); return hold(w, at, secs); };
const of = (w: World, id: string): number[] => { const n = STOPS.findIndex((s) => s.id === id) + 1; return Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.trip!.stop[i] === n); };
const wins = (w: World, id: string): void => { w.trip!.stops[STOPS.findIndex((s) => s.id === id) * STOP_SLOTS] = STOP_PHASE.won; };
const field = (w: World) => ({ x: m(w, 'pit').x - 3, y: m(w, 'pit').y + 17 });
const begun = (w: World): World => { hold(w, field(w), 30, { done: () => now(w).phase === SUN_PHASE.light && !moment(w) && now(w).t > 120 }); return w; };
/** One point on the way past the pickets, `d` of the way from where you come from (0) to behind them (1), each `FROM` u from them at most: near enough for them to stand there. */
const FROM = 30;
const past = (w: World, d: number) => { const c = m(w, 'pickets'), [a, z] = ['before-pickets', 'behind-pickets'].map((id) => { const p = m(w, id), k = Math.min(1, FROM / Math.hypot(p.x - c.x, p.y - c.y)); return { x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }; }); return d < 0.5 ? { x: a.x + (c.x - a.x) * d * 2, y: a.y + (c.y - a.y) * d * 2 } : { x: c.x + (z.x - c.x) * (d * 2 - 1), y: c.y + (z.y - c.y) * (d * 2 - 1) }; };

describe('the spare sun on its land', () => {
  // (region-scene.mjs holds every land to it by road; on this one the straight line tells as well)
  it('is met in its order: Arvid, those with the spade, the wagon, and the pit and the cult\'s other fights after them', () => {
    const w = land(), s = w.def.starts[0], [arvid, spade, wagon, ...rest] = ['arvid', 'pickets', 'haulers', 'pit', 'procession', 'circle'].map((id) => Math.hypot(m(w, id).x - s[0], m(w, id).y - s[1]));
    expect(arvid).toBeLessThan(spade); expect(spade).toBeLessThan(wagon); expect(wagon).toBeLessThan(Math.min(...rest));
  });
  it('starts with Arvid by the road, and Ragna at the pit says what to do', () => {
    const w = land(); expect(inSun(w)).toBe(true);
    expect(comes(w, m(w, 'arvid'), 25).join('\n')).toMatch(/Arvid: She said she'd be home for supper[^]*Her name's Ragna/);
    const r = m(w, 'calm-ragna-0'); expect(comes(w, { x: r.x, y: r.y + 3 }, 30).join('\n')).toMatch(/Ragna: They think the sun's going out[^]*Break the mirrors/);
  });
  it('has the first ones hold out a spade: with it nobody there fights you', () => {
    const w = land(); hold(w, past(w, 0), 3); const all = of(w, 'pickets'); expect(all.length).toBeGreaterThan(2);
    expect(hold(w, past(w, 0.42), 8).join('\n')).toMatch(/A cultist: You've come to help! Here's a spade/);
    expect(stopPhase(w, 'pickets')).toBe(STOP_PHASE.laid);
    const giver = all.find((i) => holdsSpade(w, i))!, b = w.bodies; expect(giver).toBeDefined();
    hold(w, { x: b.x[giver] + 1.6, y: b.y[giver] + 1.2 }, 0.5); expect(canTakeSpade(w, 0)).toBe(true);
    expect(hold(w, { x: b.x[giver] + 1.6, y: b.y[giver] + 1.2 }, 2, { press: true }).join('\n')).toMatch(/Oh, lovely/); expect(hasSpade(w)).toBe(true);
    const hp = b.maxHp[0]; hold(w, past(w, 0.8), 8); expect(b.hp[0]).toBe(hp); expect(stopPhase(w, 'pickets')).not.toBe(STOP_PHASE.fight);
  });
  it('and they turn on whoever walks on without it', () => {
    const w = land(); hold(w, past(w, 0), 3); hold(w, past(w, 0.42), 4); hold(w, past(w, 0.75), 1.5);
    expect(w.sun!.land[0]).toBe(SPADE.refused); expect(stopPhase(w, 'pickets')).toBe(STOP_PHASE.fight);
  });
  it('kills none of the cult anywhere: beaten, they throw off the hood and are gone', () => {
    const w = land(), at = m(w, 'procession'), b = w.bodies; hold(w, { x: at.x, y: at.y + 45 }, 2.5); hold(w, { x: at.x, y: at.y + 6 }, 2);
    const all = of(w, 'procession').filter((i) => b.arch[i] === ARCH.cultist); expect(all.length).toBeGreaterThan(2);
    for (const i of all) b.hp[i] = 0; hold(w, { x: at.x, y: at.y + 6 }, 0.2);
    expect(all.filter((i) => hoodless(w, i)).length).toBe(all.length); expect(all.every((i) => b.kind[i] !== KIND.none)).toBe(true);
    expect(hold(w, { x: at.x, y: at.y + 6 }, 3).join('\n')).toMatch(/A cultist: /);
    hold(w, { x: at.x, y: at.y + 6 }, 14); expect(all.filter((i) => hoodless(w, i)).length).toBe(0);
  });
  it('has its last fight at the pit, which waits for you when you leave it, with one mirror up again', () => {
    const w = land(); hold(w, m(w, 'arvid'), 2); expect(nearSun(w, [0])).toBe(false); expect(stopPhase(w, 'pit')).toBe(STOP_PHASE.ahead);
    begun(w); expect(now(w).phase).toBe(SUN_PHASE.light); expect(now(w).lit).toBeTruthy(); expect(stopPhase(w, 'pit')).toBe(STOP_PHASE.fight); expect(pitFight(w, field(w).x, field(w).y)).toBe(true); expect(nearSun(w, [0])).toBe(true);
    const up = (): number => now(w).mirrors.filter((q) => q.body >= 0).length;
    for (const k of [0, 2]) w.bodies.hp[now(w).mirrors[k].body] = 0; hold(w, field(w), 1); expect(up()).toBe(1);
    hold(w, m(w, 'arvid'), 3); expect(now(w).priest).toBe(-1); expect(stopPhase(w, 'pit')).toBe(STOP_PHASE.ahead);
    hold(w, field(w), 6); expect(now(w).phase).toBe(SUN_PHASE.light); expect(up()).toBe(2); expect(now(w).priest).toBeGreaterThan(0);
    // (cracked, and so it is still after they have been away again)
    const cracked = (): number => now(w).mirrors.filter((q) => q.cracked).length; expect(cracked()).toBe(1);
    hold(w, m(w, 'arvid'), 3); hold(w, field(w), 6); expect(up()).toBe(3); expect(cracked()).toBe(2);
  });
  it('has Ragna call out who she is and what to do while the fight goes on', () => {
    const w = land(), r = m(w, 'calm-ragna-0'), by = { x: r.x, y: r.y + 4 }; hold(w, { x: r.x, y: r.y + 45 }, 2.5); hold(w, by, 2); setSun(w, landSun(w), SUN_PHASE.light);
    const said = hold(w, by, 40).filter((l) => l.startsWith('Ragna')); expect(said.join('\n')).toMatch(/Ragna: I'm Ragna\. Break the mirrors/); expect(said.length).toBeGreaterThan(1);
  });
  it('ends with the lid going on for all to see, and both of them saying where to go', () => {
    const w = land(), r = m(w, 'calm-ragna-0'), by = { x: r.x, y: r.y + 4 }; hold(w, { x: r.x, y: r.y + 45 }, 2.5); hold(w, by, 2); setSun(w, landSun(w), SUN_PHASE.edge);
    hold(w, by, 12, { done: () => !moment(w) && now(w).t > 60 }); w.bodies.hp[now(w).priest] = 1; const said = hold(w, by, 7);
    expect(said.join('\n')).toMatch(/Ragna: Right\. Help me with this stone/); expect(moment(w)?.name).toBe('sunLid'); expect(sunLine(w)?.text).toMatch(/dark for everybody/); expect(now(w).lid).toBe(1);
    const after = hold(w, by, 13).join('\n'); expect(after).toMatch(/Ragna: That's shut[^]*it's (north|south|east|west)[^]*The high priest: I'll sit on the hill, (north|south|east|west)/); expect(sunSets(w, [0])).toBe(true);
    expect(hold(w, by, 14).join('\n')).toMatch(/Ragna: Go on, I'm right behind you/);
    // (he waits where he went until nobody sees him)
    const him = now(w).priest; if (him >= 0) expect(Math.hypot(w.bodies.x[him] - m(w, 'pit').x, w.bodies.y[him] - m(w, 'pit').y)).toBeGreaterThan(14); hold(w, { x: by.x, y: by.y + 40 }, 2); expect(now(w).priest).toBe(-1);
  });
  it('has the mirror off the wagon standing cracked there, once the wagon has been stopped', () => {
    const a = begun(land()); expect(now(a).mirrors.some((q) => q.cracked)).toBe(false);
    const w = land(); wins(w, 'haulers'); begun(w); expect(now(w).mirrors.map((q) => !!q.cracked)).toEqual([0, 1, 2].map((k) => k === SPARE_MIRROR));
  });
  it('offers the spade whatever was said before, and from either side, and minds only who was asked', () => {
    const w = land(); hold(w, past(w, 0), 1); w.sun!.land[SUN_LAND.line] = 5; w.sun!.land[SUN_LAND.lineAt] = w.clock[0] - 900;
    expect(hold(w, past(w, 0.42), 5).join('\n')).toMatch(/Here's a spade/);
    // off again without it, and back from the far end
    hold(w, past(w, 0), 1); hold(w, { x: past(w, 1).x, y: past(w, 1).y }, 3); expect(w.sun!.land[SUN_LAND.spade]).toBe(SPADE.offered);
    expect(hold(w, past(w, 0.62), 5).join('\n')).toMatch(/Here's a spade/); expect(w.sun!.land[SUN_LAND.spade]).toBe(SPADE.offered);
  });
  it('keeps a broken mirror broken when all were down, however long they wait before they come back', () => {
    const v = begun(land()); v.bodies.hp[now(v).mirrors[0].body] = 0; hold(v, field(v), 1); const left = () => now(v).mirrors.filter((q) => q.body >= 0).length; expect(left()).toBe(2);
    sunAgain(v, landSun(v)); hold(v, m(v, 'before-pit'), 10); expect(left()).toBe(2);
  });
  it('brings the sun up once for a party that has slept before, and it stays up', () => {
    const w = begun(land()); w.night!.since[NIGHT_OWN] = 1; setSun(w, landSun(w), SUN_PHASE.won); hold(w, field(w), 2);
    const hill = { x: m(w, 'hill').x + 4, y: m(w, 'hill').y + 3 }, hour = (): number => w.day!.pos[0];
    hold(w, m(w, 'arvid'), 60); expect(hour()).toBeGreaterThan(6.5); comes(w, hill, 25);
    expect(hold(w, hill, 60).join('\n')).toMatch(/It came back! All by itself!/);
    for (let k = 0; k < 8; k++) { const was = hour(); hold(w, hill, 10); expect(hour()).toBeGreaterThanOrEqual(was); }
  });
  it('gets properly dark once the lid is on, and light again when those on the hill have been heard out', () => {
    const w = begun(land()); setSun(w, landSun(w), SUN_PHASE.won); hold(w, field(w), 2); expect(taleEnded(w)).toBe(true);
    const hill = { x: m(w, 'hill').x + 4, y: m(w, 'hill').y + 3 }, hour = (): number => w.day!.pos[0];
    hold(w, m(w, 'arvid'), 60); expect(hour()).toBeGreaterThan(6.5);
    expect(comes(w, m(w, 'arvid'), 20).join('\n')).toMatch(/Arvid: I said Sunday, she said/);
    expect(comes(w, hill, 25).join('\n')).toMatch(/The high priest: It went down over there[^]*It's been twenty minutes/);
    expect(hold(w, hill, 70).join('\n')).toMatch(/The high priest: It came back! All by itself!/); expect(hour()).toBeGreaterThan(1); expect(hour()).toBeLessThan(2.1);
  });
  it('has the letter on the table, and people asleep all over the village they kept awake', () => {
    const w = begun(land()); setSun(w, landSun(w), SUN_PHASE.won); hold(w, field(w), 2); const l = m(w, 'letter');
    expect(hold(w, { x: l.x, y: l.y + 2.3 }, 9).join('\n')).toMatch(/A letter on the table: "Dig under the heavy stones/);
  });
  it('goes back and forward again to the same world', () => {
    const w = begun(land()), at = snapshot(w); hold(w, field(w), 2); const h = hashWorld(w); restore(w, at); hold(w, field(w), 2); expect(hashWorld(w)).toBe(h);
  });
});
