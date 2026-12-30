/** The evening class (land-tales.ts `class`, lessons.ts, class-land.ts): its classes along the roads, whom Vidar has lost in the mine, and how it ends. On a land dealt with it. */
import { describe, expect, it } from 'vitest';
import { ARCH, CLASS_PHASE, KIND, LESSONS, MAX_BODIES, MAX_SEATS, NO_INPUT, ROW, STOPS, STOP_PHASE, TEAM, classNow, classSite, closedNow, crystalsNow, folkLine, hashWorld, inClass, markerOf, moment, nearClass, restore, roadChalk, rodNow, rowOf, seatHas, setClass, wearNo, snapshot, step, stopLine, stopPhase, taleEnded, type PlayerInput, type Room, type World } from '../src';
import { stonesFight } from '../src/trip';
import { STOP_SLOTS } from '../src/trip-stops';
import { kept } from './kept-land';
import { room } from './trip-walk';

const ID = 'landb1c30afe' as Room;
const land = (seats = 1): World => { kept(ID); return room(seats, undefined, 3, ID); };
type At = { x: number; y: number };
const m = (w: World, id: string) => markerOf(w.def, id)!, k = (id: string) => STOPS.findIndex((s) => s.id === id);
const of = (w: World, id: string, arch = -1): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && w.trip!.stop[i] === k(id) + 1 && (arch < 0 || w.bodies.arch[i] === arch)) out.push(i); return out; };
const inputs = (): PlayerInput[] => Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** Seat 0 stands at a point, whole; what is said there meanwhile. Stops early once `done`. */
function hold(w: World, at: At, secs: number, done?: () => boolean): string[] {
  const said: string[] = [], b = w.bodies;
  for (let t = 0; t < Math.round(secs * 60) && !done?.(); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; step(w, inputs());
    const l = folkLine(w, [0]) ?? stopLine(w, [0]), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text);
  }
  return said;
}
const comes = (w: World, at: At, secs: number, done?: () => boolean): string[] => { hold(w, { x: at.x, y: at.y + 45 }, 2.5); return hold(w, at, secs, done); };
const now = (w: World) => classNow(w)!;
const crystal = (w: World): At => ({ x: m(w, 'crystal-0').x, y: m(w, 'crystal-0').y + 8 });

describe('the evening class on its land', () => {
  it('starts with Solfrid by the road, who sends you after her kettles and to the wizard', () => {
    const w = land(); expect(inClass(w)).toBe(true);
    const said = comes(w, m(w, 'solfrid'), 30).join('\n');
    expect(said).toMatch(/Solfrid: Goblins![^]*spelled right[^]*(old mill|academy keeps a wizard)/);
  });
  it('has pupils who cast three spells, run back to the crystal, and are caught there', () => {
    const w = land(), c = m(w, 'waterclass-crystal'), at = m(w, 'waterclass-5'); let wet = 0, empty = -1, filled = false, atIt = 99;
    comes(w, at, 40, () => {
      wet = Math.max(wet, w.bodies.soak[0]);
      const them = of(w, 'waterclass', ARCH.pupil); for (const g of of(w, 'waterclass', ARCH.grabber)) w.bodies.stun[g] = 9;
      if (empty < 0) empty = them.find((i) => rodNow(w, i)?.left === 0) ?? -1; else { atIt = Math.min(atIt, Math.hypot(w.bodies.x[empty] - c.x, w.bodies.y[empty] - c.y)); filled ||= (rodNow(w, empty)?.left ?? 0) === LESSONS.rod; }
      return filled;
    });
    expect(wet).toBeGreaterThan(0); expect(empty).toBeGreaterThan(0); expect(atIt).toBeLessThan(LESSONS.near); expect(filled).toBe(true);
  });
  it('slows you with Cold behind shields', () => {
    const w = land(); let chill = 0; comes(w, m(w, 'coldclass-5'), 12, () => { for (const g of of(w, 'coldclass', ARCH.shieldbearer)) w.bodies.stun[g] = 9; chill = Math.max(chill, w.bodies.chill[0]); return chill > 0; });
    expect(chill).toBeGreaterThan(0);
  });
  it('has archers over the road who shoot at the class too, and chalk that falls after the bell', () => {
    const w = land(), at = m(w, 'cliff-6'); let falls = 0, hurt = false; comes(w, { x: at.x, y: at.y + 3 }, 30, () => {
      falls = Math.max(falls, roadChalk(w).length); hurt ||= [ARCH.pupil, ARCH.brute].some((a) => of(w, 'cliff', a).some((i) => w.bodies.hp[i] < w.bodies.maxHp[i])) && !falls; return hurt && falls === 3; });
    const up = of(w, 'cliff', ARCH.caster).filter((i) => w.bodies.team[i] === TEAM.strays); expect(up).toHaveLength(3); expect(up.every((i) => ['cliff-0', 'cliff-1', 'cliff-2', 'cliff-3'].some((id) => Math.hypot(w.bodies.x[i] - m(w, id).x, w.bodies.y[i] - m(w, id).y) < 3))).toBe(true); expect(hurt).toBe(true); expect(falls).toBe(3);
  });
  it('gives a crystal back once its class is beaten, and its row in the mine stays dark', () => {
    const w = land(); hold(w, { x: m(w, 'waterclass').x, y: m(w, 'waterclass').y + 30 }, 2);
    expect(crystalsNow(w).map((c) => c.row).sort()).toEqual([ROW.water, ROW.cold]);
    for (const i of of(w, 'waterclass')) w.bodies.hp[i] = 0;
    hold(w, { x: m(w, 'waterclass').x, y: m(w, 'waterclass').y + 4 }, 30, () => { for (const i of of(w, 'waterclass')) w.bodies.hp[i] = 0; return stopPhase(w, 'waterclass') === STOP_PHASE.won; });
    expect(stopPhase(w, 'waterclass')).toBe(STOP_PHASE.won); expect(crystalsNow(w).map((c) => c.row)).toEqual([ROW.cold]); expect(closedNow(w)).toBe(1 << ROW.water);
    expect(hold(w, { x: m(w, 'miller-0').x, y: m(w, 'miller-0').y - 1 }, 25).join('\n')).toMatch(/The miller: That was my mill's/);
    hold(w, crystal(w), 3); expect(now(w).closed).toBe(1 << ROW.water); expect(now(w).phase).toBe(CLASS_PHASE.lesson); expect(stopPhase(w, 'mine')).toBe(STOP_PHASE.fight);
  });
  it('keeps his round when you leave him, and nobody is there meanwhile', () => {
    const w = land(), c = crystal(w); hold(w, c, 2); setClass(w, classSite(w), CLASS_PHASE.place); hold(w, c, 2); expect(now(w).phase).toBe(CLASS_PHASE.place); expect(stonesFight(w, c.x, c.y)).toBe(true); expect(nearClass(w, [0])).toBe(true);
    hold(w, m(w, 'solfrid'), 2); expect(nearClass(w, [0])).toBe(false); expect(now(w).vidar).toBe(-1); expect(w.bodies.kind.some((q, i) => q === KIND.enemy && rowOf(w, i) > 0)).toBe(false);
    hold(w, c, 3); expect(now(w).phase).toBe(CLASS_PHASE.place); expect(now(w).vidar).toBeGreaterThan(0);
  });
  it('leaves a friend alone who is somewhere else on the land, and meets as many as are there', () => {
    const w = land(2), c = crystal(w), b = w.bodies, far = m(w, 'solfrid'); hold(w, c, 2);
    for (let t = 0; t < 60 * 40; t++) { for (const [s, at] of [[0, c], [1, far]] as const) { b.x[s] = at.x; b.y[s] = at.y; } b.hp[0] = b.maxHp[0]; step(w, inputs()); }
    expect(now(w).phase).toBe(CLASS_PHASE.lesson); expect(b.hp[1]).toBe(b.maxHp[1]); expect(b.frozen[1]).toBe(0);
  });
  it('loses a class that a friend closes while you already stand by the mine', () => {
    const w = land(2), c = crystal(w), b = w.bodies, p = m(w, 'waterclass'), near = { x: c.x, y: c.y + 22 };
    const both = (secs: number, dy: number): void => { for (let t = 0; t < 60 * secs; t++) { b.hp[0] = b.maxHp[0]; b.hp[1] = b.maxHp[1]; b.x[0] = near.x; b.y[0] = near.y; b.x[1] = p.x; b.y[1] = p.y + dy; if (dy < 10) for (const i of of(w, 'waterclass')) b.hp[i] = 0; step(w, inputs()); } };
    both(2, 30); expect(now(w).closed).toBe(0); both(20, 4); expect(stopPhase(w, 'waterclass')).toBe(STOP_PHASE.won); expect(now(w).closed).toBe(1 << ROW.water);
  });
  it('starts the round again when everybody is down', () => {
    const w = land(), c = crystal(w); hold(w, c, 2); setClass(w, classSite(w), CLASS_PHASE.place); hold(w, c, 2);
    w.bodies.hp[0] = 0; for (let t = 0; t < 60 * 20 && (w.bodies.downed[0] || t < 60); t++) step(w, inputs());
    expect(w.bodies.downed[0]).toBe(0); hold(w, c, 2); expect(now(w).phase).toBe(CLASS_PHASE.place);
  });
  it('ends with his staff broken, the class packing up, Gaute out, and Vidar by his hut', () => {
    const w = land(), c = crystal(w); hold(w, c, 2); setClass(w, classSite(w), CLASS_PHASE.all); hold(w, c, 2);
    w.klass!.at[0] = 1; w.bodies.hp[now(w).vidar] = 1; hold(w, c, 20, () => now(w).phase === CLASS_PHASE.won && !moment(w)); hold(w, c, 20);
    expect(now(w).phase).toBe(CLASS_PHASE.won); expect(taleEnded(w)).toBe(true); expect(crystalsNow(w)).toEqual([]);
    const g = m(w, 'gaute-0'); expect(hold(w, { x: g.x + 3, y: g.y + 1 }, 20).join('\n')).toMatch(/Gaute: He's back at his own hut[^]*Solfrid: I've got my kettles back/); expect(seatHas(w, 0, wearNo('rod'))).toBeGreaterThan(0);
    const v = m(w, 'vidar-home-0'); expect(comes(w, { x: v.x + 1.5, y: v.y + 1.5 }, 20).join('\n')).toMatch(/Vidar: You're this year's/); expect(now(w).vidar).toBe(-1);
    const p = m(w, 'coldclass'); comes(w, { x: p.x, y: p.y + 7 }, 2); expect(of(w, 'coldclass').length).toBe(3); expect(of(w, 'coldclass').every((i) => !w.klass!.cast[i])).toBe(true);
  });
  it('plays the same again from a snapshot', () => {
    const w = land(2); hold(w, { x: m(w, 'cliff').x, y: m(w, 'cliff').y + 45 }, 2.5); hold(w, m(w, 'cliff-4'), 13); const s = snapshot(w), run = (): number => { for (let t = 0; t < 300; t++) step(w, inputs()); return hashWorld(w); };
    const a = run(); restore(w, s); expect(run()).toBe(a);
  });
});
