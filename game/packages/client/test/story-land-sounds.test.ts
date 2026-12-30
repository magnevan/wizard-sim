/** The lands of the oath and the spare sun as they are heard away from their last fights (oath-land-sounds.ts, sun-sounds.ts). */
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, BTN, DAWN, KIND, MAX_SEATS, NO_INPUT, SPADE, STOPS, SUN_LAND, bringsDoor, createWorld, goesUp, holdsSpade, knightsWon, markerOf, step, swornBody, type Room, type World } from '@wizard-sim/sim';
import { kept } from '../../sim/test/kept-land';
import { OathLandSounds } from '../src/audio/oath-land-sounds';
import { SunSounds } from '../src/audio/sun-sounds';
import { seeded } from '../src/audio/variation';

const OATH = 'landb188c8d4' as Room, SUN = 'landb146d4e2' as Room;
beforeAll(() => { kept(OATH); kept(SUN); });
interface Pt { x: number; y: number }
interface Ear { step: (w: World, dt: number) => { make: () => { name: string } }[]; hums?: (l: { cx: number; cy: number }) => { id: string }[] }
/** Seat 0 stands at a point, whole; what is heard there meanwhile, and what hums. */
function stands(w: World, ear: Ear, at: Pt, secs: number, each: () => void = () => {}, buttons = 0): string[] {
  const heard: string[] = [], b = w.bodies;
  for (let n = 0; n < secs * 60; n++) {
    b.x[0] = at.x; b.y[0] = at.y; b.hp[0] = b.maxHp[0]; b.downed[0] = 0; each();
    step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s || n ? NO_INPUT : { ...NO_INPUT, buttons })));
    heard.push(...ear.step(w, 1 / 60).map((q) => q.make().name), ...(ear.hums?.({ cx: at.x, cy: at.y } as never) ?? []).map((h) => h.id));
  }
  return heard;
}
const near = (w: World, id: string, dx: number, dy: number): Pt => { const m = markerOf(w.def, id)!; return { x: m.x + dx, y: m.y + dy }; };
const count = (heard: string[], name: string): number => heard.filter((q) => q === name).length;
const of = (w: World, id: string): number[] => { const k = STOPS.findIndex((s) => s.id === id) + 1; return [...w.bodies.kind].flatMap((q, i) => (i >= MAX_SEATS && q === KIND.enemy && w.trip!.stop[i] === k ? [i] : [])); };

describe("the oath's land", () => {
  const land = (seats = 1) => ({ w: createWorld(3, seats, { room: OATH, dummies: false }), s: new OathLandSounds(seeded(3)) });
  it('has the knight in the cutting take a spell on his stone from afar, and not from close by', () => {
    const { w, s } = land(), b = w.bodies, i = (): number => swornBody(w, 0), hit = (dot: { dot?: 1 } = {}): string[] => { w.events = [{ tick: w.clock[0], kind: 'hit', who: i(), x: b.x[i()], y: b.y[i()], amount: 1, ...dot }]; return s.step(w, 1).map((q) => q.make().name); };
    stands(w, s, near(w, 'cutting-0', -10, 0), 2); expect(count(hit({ dot: 1 }), 'sworn:guards')).toBe(0); expect(count(hit(), 'sworn:guards')).toBe(1);
    b.x[0] = b.x[i()] - 2; b.y[0] = b.y[i()]; expect(count(hit(), 'sworn:guards')).toBe(0);
  });
  it('has a beaten knight take his stone up once, and go off with heavy steps', () => {
    const { w, s } = land(), b = w.bodies, at = near(w, 'cutting-0', -3, 0);
    const heard = stands(w, s, at, 14, () => { const i = swornBody(w, 0); if (i >= 0) b.hp[i] = 0.5; });
    expect(knightsWon(w)).toBe(1); expect(count(heard, 'sworn:takes')).toBe(1); expect(count(heard, 'sworn:steps')).toBeGreaterThan(3); expect(count(heard, 'king:sets')).toBe(0); expect(goesUp(w).length).toBeLessThan(2);
  });
  it('has him go down on one knee for a second wizard, and get up again', () => {
    const { w, s } = land(2), b = w.bodies; let once = false;
    const heard = stands(w, s, near(w, 'cutting-0', -3, 0), 6, () => { b.x[1] = b.x[0] + 1; b.y[1] = b.y[0]; const i = swornBody(w, 0); if (i >= 0 && !once) { once = true; b.hp[i] = 0.5; } });
    expect(count(heard, 'king:sets')).toBe(1); expect(count(heard, 'sworn:takes')).toBe(0);
  });
  it('has the levy heard on its way behind its doors, and the doors as they are thrown down', () => {
    const { w, s } = land(), k = STOPS.findIndex((q) => q.id === 'whitepath') + 1, far = near(w, 'whitepath', 0, 4);
    const comes = stands(w, s, far, 1.5); expect(comes).toContain(`levy:${k}|walk`); expect(count(comes, 'door:falls')).toBe(0);
    expect(of(w, 'whitepath').some((i) => bringsDoor(w, i))).toBe(true);
    const heard = stands(w, s, near(w, 'whitepath', 0, 22), 6); expect(count(heard, 'door:falls')).toBeGreaterThan(1);
  });
  it('says nothing of doors that are gone because everybody left', () => {
    const { w, s } = land(); stands(w, s, near(w, 'whitepath', 0, 30), 2); expect(of(w, 'whitepath').length).toBeGreaterThan(0);
    expect(count(stands(w, s, near(w, 'ingrid', 0, 0), 3), 'door:falls')).toBe(0);
  });
});

describe("the spare sun's land", () => {
  const land = () => ({ w: createWorld(3, 1, { room: SUN, dummies: false }), s: new SunSounds(seeded(3)) });
  const ear = (s: SunSounds): Ear => ({ step: (w) => s.step(w) });
  it('has the spade heard as it is taken, once', () => {
    const { w, s } = land(), b = w.bodies; stands(w, ear(s), near(w, 'pickets', 0, 25), 3);
    const giver = of(w, 'pickets').find((i) => holdsSpade(w, i))!, at = { x: b.x[giver] + 1.6, y: b.y[giver] + 1.2 }; stands(w, ear(s), at, 0.5);
    expect(count(stands(w, ear(s), at, 2, undefined, BTN.use), 'trap:taken')).toBe(1); expect(w.sun!.land[SUN_LAND.spade]).toBe(SPADE.taken);
  });
  it('has a hood heard as it is thrown off, and one sound for all at once', () => {
    const { w, s } = land(), b = w.bodies; stands(w, ear(s), near(w, 'procession', 0, 45), 2.5); stands(w, ear(s), near(w, 'procession', 0, 6), 1);
    const all = of(w, 'procession').filter((i) => b.arch[i] === ARCH.cultist); expect(all.length).toBeGreaterThan(2);
    for (const i of all) b.hp[i] = 0;
    expect(count(stands(w, ear(s), near(w, 'procession', 0, 6), 0.5), 'sun:hood')).toBe(1);
  });
  it('has them cheer as the sun comes up, and not where it came up while the party slept', () => {
    const { w, s } = land(), q = w.sun!.land, hears = (): string[] => s.step(w).map((x) => x.make().name);
    hears(); q[SUN_LAND.dawn] = DAWN.comes; expect(hears()).toEqual([]); q[SUN_LAND.dawn] = DAWN.up; expect(hears()).toEqual(['sun:rises']); expect(hears()).toEqual([]);
    q[SUN_LAND.dawn] = DAWN.dark; hears(); q[SUN_LAND.dawn] = DAWN.up; expect(hears()).toEqual([]);
  });
});
