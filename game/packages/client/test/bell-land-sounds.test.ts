/** The supper bell's land as it is heard away from the Cook's gate (bell-land-sounds.ts, bell-sounds.ts): the quilt, the goats, the storehouse, the troll set out, its supper, the watchmen, and four knocks at the end. */
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, BELL_SPOT, KIND, MAX_SEATS, NO_INPUT, POT, STOPS, STOP_PHASE, TROLL, archesAll, createWorld, devBell, markerOf, potNow, step, stopPhase, trollNow, watchmanLies, type Room, type World } from '@wizard-sim/sim';
import { kept } from '../../sim/test/kept-land';
import { BELL_LAND_SOUNDS, BellLandSounds } from '../src/audio/bell-land-sounds';
import { BellSounds } from '../src/audio/bell-sounds';
import { seeded } from '../src/audio/variation';

const ID = 'landb1be0042' as Room;
beforeAll(() => kept(ID));
const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
interface Heard { name: string; x: number; y: number; tick: number }
interface Land { w: World; at: (x: number, y: number, secs: number, each?: () => void, till?: () => boolean) => Heard[] }
/** Seat 0 stands where it is told to, whole, and what is heard there meanwhile. */
function land(): Land {
  const w = createWorld(3, 1, { room: ID, dummies: false }), s = new BellSounds(seeded(3)), l = new BellLandSounds(seeded(5)), b = w.bodies;
  return { w, at: (x, y, secs, each = () => {}, till = () => false) => {
    const heard: Heard[] = [];
    for (let n = 0; n < secs * 60 && !till(); n++) {
      b.x[0] = x; b.y[0] = y; b.vx[0] = b.vy[0] = b.kx[0] = b.ky[0] = 0; b.hp[0] = b.maxHp[0]; b.downed[0] = 0; each(); step(w, still);
      for (const q of [...s.step(w, 1 / 60), ...l.step(w, 1 / 60, 0)]) heard.push({ name: q.make().name, x: q.x, y: q.y, tick: w.clock[0] });
    }
    return heard;
  } };
}
const by = (l: Land, id: string, dx: number, dy: number, secs: number, each?: () => void, till?: () => boolean): Heard[] => { const m = markerOf(l.w.def, id)!; return l.at(m.x + dx, m.y + dy, secs, each, till); };
const knock = (l: Land, id: string, secs: number, each?: () => void, till?: () => boolean): Heard[] => { const a = archesAll(l.w).find((q) => q.id === id)!; return l.at(a.x + BELL_SPOT.x, a.y + BELL_SPOT.y, secs, each, till); };
const theirs = (w: World, id: string): number[] => { const k = STOPS.findIndex((s) => s.id === id) + 1; return [...w.bodies.kind].flatMap((q, i) => (i >= MAX_SEATS && q === KIND.enemy && w.trip!.stop[i] === k && w.bodies.hp[i] > 0 ? [i] : [])); };
const fell = (w: World, id: string) => (): void => { for (const i of theirs(w, id)) w.bodies.hp[i] = 0; };
const count = (heard: Heard[], name: string): number => heard.filter((q) => q.name === name).length;

describe("the supper bell's land", () => {
  it('has the quilt pulled at till it is off, and then a goblin knock', () => {
    const l = land(), heard = by(l, 'quilt', 3, 6, 50, undefined, () => !!trollNow(l.w));
    expect(count(heard, 'quilt:tug')).toBeGreaterThan(4); expect(count(heard, 'quilt:off')).toBe(1); expect(count(heard, 'chain:quick')).toBeGreaterThan(2); expect(count(heard, 'chain:rags')).toBe(0);
  });
  it('has the troll heard as it sets out, from its own side and within earshot', () => {
    const l = land(), a = archesAll(l.w).find((q) => q.id === 'dugin')!;
    const heard = knock(l, 'dugin', 25, fell(l.w, 'dugin'), () => !!trollNow(l.w)), hears = heard.filter((q) => q.name === 'troll:hears');
    expect(count(heard, 'chain:slow')).toBe(3); expect(hears).toHaveLength(1); expect(Math.hypot(hears[0].x - a.x, hears[0].y - a.y)).toBeLessThanOrEqual(14.01);
  });
  it('has the goats bleat on their sledge, and get off it once', () => {
    const l = land(), away = by(l, 'goatroad', 0, 40, 3); expect(count(away, 'goats:bleat')).toBe(0);
    expect(count(by(l, 'goatroad', 0, 18, 12), 'goats:bleat')).toBeGreaterThan(1);
    const heard = by(l, 'goatroad', 0, 8, 30, fell(l.w, 'goatroad'), () => stopPhase(l.w, 'goatroad') === STOP_PHASE.won); expect(count([...heard, ...by(l, 'goatroad', 0, 8, 3)], 'goats:loose')).toBe(1);
  });
  it("has the troll's fists on the storehouse heard on its wood", () => {
    const l = land(), heard = by(l, 'village', 0, 10, 10, () => { for (const i of theirs(l.w, 'village')) l.w.bodies.hp[i] = l.w.bodies.maxHp[i]; });
    expect(trollNow(l.w)?.does).toBe(TROLL.store); expect(count(heard, 'gate:rammed') + count(heard, 'gate:holds')).toBeGreaterThan(2); expect(count(heard, 'troll:draws')).toBeGreaterThan(2); expect(count(heard, 'troll:fists')).toBe(0);
  });
  it('has it eat for as long as it is at its pot, and the pot pulled at', () => {
    const l = land(), { w } = l; by(l, 'trollpot', 0, 5, 20, fell(w, 'trollpot'), () => stopPhase(w, 'trollpot') === STOP_PHASE.won); expect(count(by(l, 'trollhollow-pot', 0, 20, 0.2), 'pot:set')).toBe(1);
    knock(l, 'trollhollow', 60, undefined, () => potNow(w)!.is === POT.eaten);
    const heard = by(l, 'trollhollow-pot', 0, 34, 40, undefined, () => potNow(w)!.is === POT.back);
    expect(count(heard, 'troll:eats')).toBeGreaterThan(2); expect(count(heard, 'pot:pulled')).toBeGreaterThan(0); expect(count([...heard, ...by(l, 'trollhollow-pot', 0, 34, 0.1)], 'pot:drops')).toBe(1); expect(count(heard, 'troll:hears')).toBe(1);
  }, 20000);
  it('has the watchman knock four times with his sword, and the other get up', () => {
    const l = land(), { w } = l, b = w.bodies; by(l, 'watchgraves', 0, 12, 1); by(l, 'watchgraves', 0, 5, 2);
    const [one] = theirs(w, 'watchgraves').filter((i) => b.arch[i] === ARCH.deadKnight); b.hp[one] = 0.5;
    const heard = [...by(l, 'watchgraves', 0, 6, 0.2), ...by(l, 'watchgraves', 0, 14, 25, undefined, () => !watchmanLies(w, one))];
    expect(count(heard, 'watchman:falls')).toBe(1); expect(count(heard, 'chain:quick')).toBe(0); expect(count(heard, 'chain:sword') % 4).toBe(0); expect(count(heard, 'chain:sword')).toBeGreaterThan(3); expect(count(heard, 'dead:rise')).toBe(1);
    // both at once: the second one's own death is heard (director.ts), and nobody gets up
    const end = by(l, 'watchgraves', 0, 6, 3, () => { for (const i of theirs(w, 'watchgraves')) b.hp[i] = Math.min(b.hp[i], 0.5); });
    expect(theirs(w, 'watchgraves').filter((i) => b.arch[i] === ARCH.deadKnight)).toEqual([]); expect(count(end, 'watchman:falls')).toBeLessThanOrEqual(1); expect(count(end, 'dead:rise')).toBe(0);
  });
  it('has four knocks from outside, once, when it has been quiet for a while', () => {
    const l = land(), { four } = BELL_LAND_SOUNDS; devBell(l.w, true);
    const heard = by(l, 'thursday', 0, 5, four.quiet + 30);
    expect(count(heard, 'chain:far')).toBe(1); expect(heard.find((q) => q.name === 'chain:far')!.tick).toBeGreaterThan(four.quiet * 60);
    const other = land(); devBell(other.w, true); expect(count(by(other, 'thursday', 0, 45, four.quiet + 5), 'chain:far')).toBe(0);
  });
});
