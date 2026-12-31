/** The gang's chief in his armchair (chair.ts): what hurts whom, how he falls, who picks him up, where he goes, and how it ends. On the first road, with the story's marker put on it. */
import { describe, expect, it } from 'vitest';
import { AI, ARCH, CHAIR, CHAIR_PHASE as P, chairNow, chairTold, KIND, markerOf, MAX_BODIES, MAX_MISSILES, MAX_SEATS, MISSILE, moment, neighbourAt, NEIGHBOURS, NO_INPUT, slamRolling, step, stopLine, STOP_PHASE, STOPS, taleEnded, type Room, type World } from '../src';
import { registerRoom, ROOMS } from '../src/world';
import { STOP_SLOTS } from '../src/trip-stops';
import { room } from './trip-walk';

const ID = 'landb1000008' as Room;
/** Where trip.ts keeps how often a stop has beaten the party (SS.fell). */
const FELL = 10;
let made = false;
const land = (seats = 1): World => {
  room(1, undefined, 3, 'trip');
  if (!made) { made = true; const def = ROOMS['trip' as Room]; registerRoom(ID, { ...def, id: ID, markers: [...def.markers, { ...def.markers.find((m) => m.id === 'fire')!, id: 'tale-chief' }] }); }
  return room(seats, undefined, 3, ID);
};
const k = (id: string): number => STOPS.findIndex((s) => s.id === id), phase = (w: World, id: string): number => w.trip!.stops[k(id) * STOP_SLOTS];
const mid = (w: World, id: string) => markerOf(w.def, STOPS[k(id)].at)!;
interface At { x: number; y: number }
/** Seat 0 stands at `at` (or goes after him, `stay` u off) and can't be hurt, for so long or until `done`, the pauses (moment.ts) not counted. */
function hold(w: World, at: At, secs: number, done = (): boolean => false): string[] {
  const said: string[] = [], b = w.bodies;
  for (let t = 0; t < secs * 60 && !done(); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; b.stun[0] = b.down[0] = 0; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); if (moment(w)) t--;
    const l = stopLine(w, [0]); if (l?.who === 'The chief' && !said.includes(l.text)) said.push(l.text);
  }
  return said;
}
/** The party comes to the camp and he has seen them. */
function met(w: World): At {
  const c = mid(w, 'camp'); hold(w, { x: c.x, y: c.y - 60 }, 2);
  const n = chairNow(w)!, at = { x: n.x, y: n.y + 9 }; hold(w, at, 1); return at;
}
const drop = (w: World): void => { for (const i of chairNow(w)!.bearers) if (i >= 0) w.bodies.hp[i] = 0; };
const is = (w: World, p: number) => (): boolean => chairNow(w)?.phase === p;

describe('the chief in his chair', () => {
  it('sits up there with four who carry him, and nothing touches him: it goes to whoever carries him', () => {
    const w = land(), at = met(w), c = chairNow(w)!, b = w.bodies;
    expect(c.phase).toBe(P.borne); expect(c.bearers.filter((i) => i >= 0)).toHaveLength(4); expect(b.arch[c.chief]).toBe(ARCH.chief);
    const before = c.bearers.reduce((s, i) => s + b.hp[i], 0); b.hp[c.chief] -= 10; hold(w, at, 1 / 60);
    expect(b.hp[c.chief]).toBe(b.maxHp[c.chief]); expect(c.bearers.reduce((s, i) => s + b.hp[i], 0)).toBeCloseTo(before - 10, 3);
  });
  it('throws hams, one at a time, that hurt whoever stands where they come down', () => {
    const w = land(), at = met(w); let thrown = 0, hurt = 0, last = -1;
    for (let t = 0; t < 60 * 11; t++) { hold(w, at, 1 / 60); const c = chairNow(w)!; if (c.phase !== P.borne) break;
      for (let j = 0; j < MAX_MISSILES; j++) if (w.missiles.alive[j] && w.missiles.type[j] === MISSILE.ham && w.missiles.owner[j] === c.chief && c.threw < 2 / 60 && w.clock[0] > last + 30) { thrown++; last = w.clock[0]; }
      hurt += w.events.filter((e) => e.kind === 'hit' && e.who === 0 && e.by === c.chief).length; }
    expect(thrown).toBeGreaterThanOrEqual(2); expect(thrown).toBeLessThanOrEqual(5); expect(hurt).toBeGreaterThan(0);
  });
  it('falls with fewer than two to hold it, and loses no more than his share before they pick him up and run', () => {
    const w = land(), at = met(w), b = w.bodies, i = chairNow(w)!.chief, full = b.maxHp[i];
    const [one] = chairNow(w)!.bearers; b.hp[one] = 0; hold(w, at, 0.2); expect(chairNow(w)!.phase).toBe(P.borne);
    drop(w); hold(w, at, 0.2); expect(chairNow(w)!.phase).toBe(P.down);
    for (let q = 0; q < 5; q++) { b.hp[i] -= full * 0.2; hold(w, at, 0.2); }
    expect(b.hp[i]).toBeCloseTo(full * CHAIR.floors[0], 0);
    hold(w, at, 40, () => !is(w, P.down)());
    expect(chairNow(w)!.phase).toBe(P.flees); expect(chairNow(w)!.t).toBeLessThan(1); expect(chairTold(w)).toBeGreaterThanOrEqual(0); expect(chairTold(w)).not.toBe(k('camp'));
  });
  it('keeps what he has lost, isn\'t sent back to where he was, and ends on foot, sulking, with the land\'s story over', () => {
    const w = land(), b = w.bodies; let at = met(w); const been = [k('camp')], said: string[] = [];
    for (let fall = 1; fall <= 3; fall++) {
      drop(w); said.push(...hold(w, at, CHAIR.stays + 0.2)); expect(chairNow(w)!.phase, `fall ${fall}`).toBe(P.down);
      const i = chairNow(w)!.chief; b.hp[i] = 1; hold(w, at, 0.1); const left = b.hp[i] / b.maxHp[i]; expect(left).toBeCloseTo(CHAIR.floors[fall - 1], 2);
      said.push(...hold(w, at, 40, () => !is(w, P.down)()));
      if (fall === 3) break;
      const to = chairTold(w);
      // (on this road only one of the three is there: the second time he has nowhere left to go, and fights on)
      if (fall === 2) { expect(chairNow(w)!.phase).toBe(P.borne); expect(to).toBe(been[1]); hold(w, at, 0.3); continue; }
      expect(been).not.toContain(to); been.push(to); hold(w, at, 45, () => !chairNow(w));
      const m = mid(w, STOPS[to].id); hold(w, { x: m.x, y: m.y - 80 }, 2); hold(w, { x: m.x, y: m.y - 60 }, 1);
      const n = chairNow(w)!; expect(n.phase).toBe(P.borne); expect(b.hp[n.chief] / b.maxHp[n.chief]).toBeCloseTo(left, 2);
      at = { x: n.x, y: n.y + 9 }; said.push(...hold(w, at, 1));
    }
    expect(chairNow(w)!.phase).toBe(P.afoot); expect(taleEnded(w)).toBe(false);
    hold(w, at, CHAIR.stands + 0.5); const i = chairNow(w)!.chief; b.hp[i] = 0; said.push(...hold(w, at, 1));
    expect(chairNow(w)!.phase).toBe(P.sulks); expect(b.kind[i]).toBe(KIND.ally); expect(taleEnded(w)).toBe(true); expect(phase(w, 'camp')).toBe(STOP_PHASE.won);
    expect(said).toContain("Up! Up! Not you lot. The chair!"); expect(said).toContain("All right. All right! It wasn't even that comfortable."); expect(new Set(said).size).toBeGreaterThanOrEqual(6);
  });
  it('hangs there for a moment the first time nobody has him, and nobody loses any time to hurt him by it', () => {
    const w = land(), at = met(w), go = (): void => { w.bodies.x[0] = at.x; w.bodies.y[0] = at.y; w.bodies.hp[0] = w.bodies.maxHp[0]; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); };
    drop(w); for (let t = 0; t < 5 && !is(w, P.down)(); t++) go(); const whole = w.bodies.hp[chairNow(w)!.chief]; for (let t = 0; t < 60 && !moment(w); t++) { if (t < 30) w.bodies.hp[chairNow(w)!.chief] = 1; go(); }
    expect(w.bodies.hp[chairNow(w)!.chief]).toBe(whole); expect(Math.abs(chairNow(w)!.face)).toBeLessThanOrEqual(CHAIR.shown);
    expect(Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => w.bodies.hp[i] <= 0 && w.bodies.kind[i] === KIND.enemy)).toEqual([]);
    expect([moment(w)?.name, moment(w)?.by, stopLine(w, [0])?.text]).toEqual(['hangs', chairNow(w)!.chief, 'Lads?']); const { t, phase: p } = chairNow(w)!;
    while (moment(w)) go();
    expect([chairNow(w)!.t, chairNow(w)!.phase, p]).toEqual([t, P.down, P.down]);
    hold(w, at, CHAIR.falls + 0.1); expect(stopLine(w, [0])?.text).toContain('I meant to do that');
    hold(w, at, 40, () => !is(w, P.down)()); hold(w, at, 45, () => !chairNow(w)); const m = mid(w, STOPS[chairTold(w)].id); hold(w, { x: m.x, y: m.y - 80 }, 2); hold(w, { x: m.x, y: m.y - 60 }, 1);
    const n = chairNow(w)!; hold(w, { x: n.x, y: n.y + 9 }, 1); drop(w); let again = false; for (let q = 0; q < 60; q++) { step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); again ||= !!moment(w); }
    expect([chairNow(w)!.phase, again]).toEqual([P.down, false]);
  });
  it('has what is left of the gang come to him from two sides, once there is no leader to be carried off to', () => {
    const w = land(), at = met(w), b = w.bodies; for (const id of ['bridge', 'village', 'potmakers']) w.trip!.stops[k(id) * STOP_SLOTS] = STOP_PHASE.won;
    for (const who of CHAIR.comes) {
      drop(w); hold(w, at, 40, is(w, P.down)); hold(w, at, 40, () => !is(w, P.down)()); expect(chairNow(w)!.phase).toBe(P.borne);
      const c = chairNow(w)!, come = Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => i >= MAX_SEATS && b.kind[i] === KIND.enemy && b.hp[i] > 0 && Math.hypot(b.x[i] - at.x, b.y[i] - at.y) > 20 && who.includes(b.arch[i]));
      expect(come.length).toBeGreaterThanOrEqual(who.length);
      const angles = come.map((i) => Math.atan2(b.y[i] - c.y, b.x[i] - c.x)); expect(angles.some((p) => angles.some((q) => Math.cos(p - q) < 0))).toBe(true);
      expect(hold(w, at, 2)).toContain('There you are! Where have you all BEEN? Get them!'); for (const i of come) b.hp[i] = 0;
    }
  });
  it('on foot is winded by the wreck, and runs at whoever stays away; never while he is carried', () => {
    const w = land(), at = met(w), b = w.bodies, i = chairNow(w)!.chief; let ran = false;
    hold(w, at, 8, () => { ran ||= b.ai[i] === AI.dash; return false; }); expect(ran).toBe(false);
    drop(w); hold(w, at, 40, () => { for (let q = MAX_SEATS; q < MAX_BODIES; q++) if (b.kind[q] === KIND.enemy && q !== i) b.hp[q] = 0; return is(w, P.afoot)(); });
    expect(b.hp[i]).toBeGreaterThan(b.maxHp[i] * 0.6); hold(w, at, CHAIR.stands + 0.1); expect(b.hp[i] / b.maxHp[i]).toBeCloseTo(CHAIR.winded, 1);
    b.slamX[i] = b.x[i]; b.slamY[i] = b.y[i];   // (as after a slam)
    hold(w, { x: b.x[i], y: b.y[i] + 7 }, 6, () => (ran ||= b.ai[i] === AI.dash)); expect(ran).toBe(true);
    // (it hurts by running into somebody: no shockwave rolls after it)
    hold(w, { x: b.x[i] + 30, y: b.y[i] }, 1.2, () => b.ai[i] === AI.cooldown); expect(b.ai[i]).toBe(AI.cooldown); expect(slamRolling(w, i)).toBe(-1);
  });
  it('gets up by himself when nobody comes for him', () => {
    const w = land(), at = met(w), b = w.bodies; drop(w); hold(w, at, 0.5);
    hold(w, at, 30, () => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && i !== chairNow(w)!.chief) b.hp[i] = 0; return !is(w, P.down)(); });
    expect(chairNow(w)!.phase).toBe(P.afoot);
  });
  it('is up there with four again after a party that left, no healthier than they left him', () => {
    const w = land(), at = met(w), b = w.bodies; drop(w); hold(w, at, CHAIR.stays + 0.2); b.hp[chairNow(w)!.chief] = 1; hold(w, at, 0.5);
    const left = b.hp[chairNow(w)!.chief]; hold(w, { x: at.x - 160, y: at.y - 160 }, 20);
    const to = chairTold(w), m = mid(w, STOPS[to].id); hold(w, { x: m.x, y: m.y - 80 }, 2); hold(w, { x: m.x, y: m.y - 55 }, 1);
    const n = chairNow(w)!; expect(n.phase).toBe(P.borne); expect(n.bearers.filter((i) => i >= 0)).toHaveLength(4); expect(b.hp[n.chief]).toBeCloseTo(left, 0);
  });
  it('ends with the village round him once every leader the land has is beaten, and has that fall before him again if the party leaves', () => {
    const w = land(), b = w.bodies, folk = (): number => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => neighbourAt(w, i) >= 0).length;
    for (const id of ['bridge', 'village', 'potmakers']) if (markerOf(w.def, STOPS[k(id)].at)) w.trip!.stops[k(id) * STOP_SLOTS] = STOP_PHASE.won;
    let at = met(w);
    const last = (): void => { for (let q = 0; q < 3 && !folk(); q++) { hold(w, at, 40, is(w, P.borne)); hold(w, at, 0.3); drop(w); hold(w, at, 0.5); expect(chairNow(w)!.phase).toBe(P.down); if (folk()) break; hold(w, at, 40, () => !is(w, P.down)()); } };
    last(); expect(folk()).toBe(NEIGHBOURS.who.length);
    hold(w, { x: at.x - 160, y: at.y - 160 }, 5); expect(folk()).toBe(0); expect(taleEnded(w)).toBe(false);
    at = met(w); expect(chairNow(w)!.phase).toBe(P.borne); last(); expect(folk()).toBe(NEIGHBOURS.who.length);
    hold(w, at, 45, () => moment(w)?.name === 'village'); expect([moment(w)?.name, chairNow(w)!.phase]).toEqual(['village', P.down]);
    // (he has looked round by then, and sits down at once)
    hold(w, at, 0.1); expect(chairNow(w)!.phase).toBe(P.sulks); hold(w, at, 45, () => taleEnded(w)); expect(taleEnded(w)).toBe(true); expect(b.kind[chairNow(w)!.chief]).toBe(KIND.ally);
  });
  it('has the village come to him also when he was beaten on foot, and mutters at whoever goes on standing there', () => {
    const w = land(), b = w.bodies, folk = (): number => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => neighbourAt(w, i) >= 0).length;
    for (const id of ['bridge', 'village', 'potmakers']) if (markerOf(w.def, STOPS[k(id)].at)) w.trip!.stops[k(id) * STOP_SLOTS] = STOP_PHASE.won;
    const at = met(w); w.trip!.chair[5] = 3; w.trip!.chair[0] = P.afoot; w.trip!.chair[3] = 0;   // (falls, phase, t)
    hold(w, at, CHAIR.stands + 0.5); const i = chairNow(w)!.chief; b.hp[i] = 0; expect(hold(w, at, 1)).toContain("All right. All right! It wasn't even that comfortable.");
    expect([chairNow(w)!.phase, folk()]).toEqual([P.sulks, NEIGHBOURS.who.length]);
    const by = { x: b.x[i], y: b.y[i] + 2.5 }; hold(w, by, 30, () => moment(w)?.name === 'village'); expect([moment(w)?.name, moment(w)?.by]).toEqual(['village', i]);
    const said = hold(w, by, 60); expect(said).toContain("Oh. That's everybody. Is that everybody? ...I'll just sit here, then."); expect(new Set(said).size).toBeGreaterThanOrEqual(3);
    hold(w, { x: at.x - 160, y: at.y - 160 }, 5); expect(folk()).toBe(0);
  });
  it('has the village wait by him, beaten beside the last leader, for a party that stood far off', () => {
    const w = land(), b = w.bodies, folk = (): number => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => neighbourAt(w, i) >= 0).length;
    let at = met(w); drop(w); hold(w, at, CHAIR.stays + 0.2); b.hp[chairNow(w)!.chief] = 1; hold(w, at, 40, () => !is(w, P.down)());
    const to = chairTold(w), m = mid(w, STOPS[to].id); expect(to).not.toBe(k('camp')); hold(w, at, 45, () => !chairNow(w)); hold(w, { x: m.x, y: m.y - 80 }, 2); hold(w, { x: m.x, y: m.y - 60 }, 1);
    const n = chairNow(w)!, i = n.chief; at = { x: n.x, y: n.y + 9 }; hold(w, at, 1); w.trip!.chair[5] = 3; w.trip!.chair[0] = P.afoot; w.trip!.chair[3] = 0;   // (falls, phase, t)
    hold(w, at, CHAIR.stands + 0.5); const far = { x: b.x[i] + 70, y: b.y[i] }; b.hp[i] = 0; hold(w, at, 0.1); hold(w, far, 40);
    expect([chairNow(w)!.phase, taleEnded(w), folk(), moment(w)]).toEqual([P.sulks, true, NEIGHBOURS.who.length, undefined]);
    hold(w, { x: b.x[i], y: b.y[i] + 2.5 }, 5, () => !!moment(w)); expect(moment(w)?.name).toBe('village');
  });
  it('is as much weaker as the rest of a camp that has beaten the party again and again, and still sits there unbothered', () => {
    const w = land(), b = w.bodies, c = mid(w, 'camp'), far = { x: c.x, y: c.y - 60 }, off = { x: c.x - 160, y: c.y - 160 }; met(w); const full = b.maxHp[chairNow(w)!.chief];
    hold(w, off, 20); w.trip!.stops[k('camp') * STOP_SLOTS + FELL] = 4;
    hold(w, far, 2); const n = chairNow(w)!;
    expect(b.maxHp[n.chief]).toBeLessThan(full); expect(b.hp[n.chief]).toBe(b.maxHp[n.chief]); expect(n.roused).toBe(false); expect(n.bearers.every((i) => b.hp[i] === b.maxHp[i])).toBe(true);
  });
  it('isn\'t there at all on another land', () => { const w = room(1, undefined, 3, 'trip'), c = mid(w, 'camp'); hold(w, { x: c.x, y: c.y - 60 }, 2); expect(chairNow(w)).toBeUndefined(); });
});
