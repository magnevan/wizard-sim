/** The lake (land-tales.ts `lake`, lakeside.ts): the drowned village on its land, among the land's other stops, and how it ends. On a land dealt with it. */
import { describe, expect, it } from 'vitest';
import { ARCH, ARM, KIND, LAKE, LORD, MAX_BODIES, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, airAt, armNow, folkLine, hashWorld, inLakeTale, isLandlord, lakeLine, lakeX, lakeY, landlordNow, markerOf, moment, nearLake, restore, snapshot, squareX, squareY, step, stopLine, stopPhase, taleEnded, type PlayerInput, type Room, type World } from '../src';
import { landlordRested } from '../src/landlord';
import { stonesFight } from '../src/trip';
import { kept } from './kept-land';
import { room } from './trip-walk';

const ID = 'landb169d9c6' as Room;
const land = (seats = 1): World => { kept(ID); return room(seats, undefined, 3, ID); };
const m = (w: World, id: string) => markerOf(w.def, id)!;
const now = (w: World) => landlordNow(w)!;
const still: PlayerInput[] = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** Seat 0 stands at a point, whole; what is said there meanwhile. Stops early once `done`. */
function hold(w: World, at: { x: number; y: number }, secs: number, done: () => boolean = () => false): string[] {
  const said: string[] = [], b = w.bodies;
  for (let t = 0; t < Math.round(secs * 60) && !done(); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; b.downed[0] = 0; step(w, still);
    const l = folkLine(w, [0]) ?? stopLine(w, [0]) ?? lakeLine(w), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text);
  }
  return said;
}
const comes = (w: World, at: { x: number; y: number }, secs: number): string[] => { hold(w, { x: at.x, y: at.y + 45 }, 2.5); return hold(w, at, secs); };
const square = (w: World) => ({ x: squareX(w) - 3, y: squareY(w) - 4 });
/** He loses a round's share of his health. */
const bleeds = (w: World): void => { const i = now(w).body; w.bodies.hp[i] = w.bodies.maxHp[i] * (1 - (now(w).round + 1) / 3) - 1; };
const begun = (w: World): World => { hold(w, square(w), 8, () => now(w).does === LORD.wades); return w; };
const beaten = (w: World): World => {
  begun(w);
  for (let r = 0; r < 3; r++) { hold(w, r === 1 ? { x: lakeX(w, 14), y: lakeY(w, -19) } : square(w), 20, () => now(w).round === r && ![LORD.quiet, LORD.comes, LORD.grips].includes(now(w).does as 0) && !moment(w)); bleeds(w); step(w, still); }
  hold(w, square(w), 1);
  return w;
};

describe('the lake on its land', () => {
  it('starts with Liv on the shore, who sends you down the road', () => {
    const w = land(); expect(inLakeTale(w)).toBe(true);
    expect(comes(w, m(w, 'liv'), 28).join('\n')).toMatch(/Liv: I'm the ferrywoman[^]*brass arms[^]*village is just down the road/);
  });
  it('has the road dry from shore to shore, and deep water beside it that carries you back out', () => {
    const w = land(), b = w.bodies; hold(w, m(w, 'liv'), 1);
    for (let x = -50; x <= 50; x += 2) expect(airAt(w, lakeX(w, x), lakeY(w, 0)), `${x}`).toBeGreaterThan(1);
    b.x[0] = lakeX(w, -30); b.y[0] = lakeY(w, 25); expect(airAt(w, b.x[0], b.y[0])).toBeLessThan(0);
    for (let t = 0; t < 240; t++) step(w, still);
    expect(airAt(w, b.x[0], b.y[0])).toBeGreaterThan(0);
  });
  it('lets the Landlord wait until somebody is in his square, and then Reidar calls from the tower', () => {
    const w = land(); hold(w, m(w, 'liv'), 1); expect(landlordRested(w)).toBe(true);
    hold(w, { x: lakeX(w, -40), y: lakeY(w, 0) }, 6); expect(now(w).does).toBe(LORD.quiet); expect(stopPhase(w, 'lake')).toBe(STOP_PHASE.laid); expect(isLandlord(w, now(w).body)).toBe(true);
    const said = hold(w, square(w), 6); expect(now(w).does).not.toBe(LORD.quiet); expect(stopPhase(w, 'lake')).toBe(STOP_PHASE.fight); expect(said.join()).toMatch(/He's in the lake!/);
    expect(stonesFight(w, square(w).x, square(w).y)).toBe(true); expect(nearLake(w, [0])).toBe(true);
  });
  it('starts the round over once everybody has gone, and keeps his wounds', () => {
    const w = land(); begun(w); bleeds(w); hold(w, square(w), 25, () => now(w).round === 1 && now(w).does !== LORD.under && !moment(w)); expect(now(w).round).toBe(1);
    const share = now(w).share; hold(w, m(w, 'before-lakeyard'), 2); expect(stopPhase(w, 'lake')).toBe(STOP_PHASE.ahead); expect(w.bodies.arch.some((a, i) => a === ARCH.landlord && w.bodies.kind[i] === KIND.enemy)).toBe(false);
    expect(armNow(w, ARM.well).there).toBe(false); expect(airAt(w, squareX(w), squareY(w))).toBeLessThan(4.1);
    hold(w, { x: lakeX(w, -12), y: lakeY(w, 0) }, 1); expect(now(w).round).toBe(1); expect(now(w).share).toBeCloseTo(share); expect(stopPhase(w, 'lake')).toBe(STOP_PHASE.fight);
  });
  it('gets everybody up on the dry road when all are down there, with the round before them', () => {
    const w = land(2), b = w.bodies; begun(w);
    b.x[1] = square(w).x + 4; b.y[1] = square(w).y; for (const s of [0, 1]) { b.hp[s] = 0; }
    for (let t = 0; t < 60 * 12 && (b.downed[0] || b.hp[0] <= 0 || t < 60); t++) step(w, still);
    expect(b.hp[0]).toBeGreaterThan(0); expect(airAt(w, b.x[0], b.y[0])).toBeGreaterThan(0); expect(Math.min(...['before-lake', 'behind-lake'].map((id) => Math.hypot(b.x[0] - m(w, id).x, b.y[0] - m(w, id).y)))).toBeLessThan(5); expect(now(w).does).toBe(LORD.quiet);
  });
  it('has a yard on the shore where more come up out of the lake while the drummer stands, and the arm shuts the road on them', () => {
    const w = land(), b = w.bodies, n = STOPS.findIndex((s) => s.id === 'lakeyard') + 1, at = { x: armNow(w, ARM.shore).x + 1, y: armNow(w, ARM.shore).y }, mine = (): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && w.trip!.stop[i] === n) out.push(i); return out; };
    hold(w, m(w, 'before-lakeyard'), 2); expect(mine().length).toBeGreaterThanOrEqual(6); expect(mine().some((i) => b.arch[i] === ARCH.drummer)).toBe(true);
    const onFloor = (): number[] => mine().filter((i) => { const x = b.x[i] - lakeX(w, 0); return x > 33 && x < 44; });
    const aims = (x: number, y: number, secs: number, done = (): boolean => false): void => { for (let t = 0; t < 60 * secs && !done(); t++) { b.hp[0] = b.maxHp[0]; b.downed[0] = 0; b.x[0] = at.x; b.y[0] = at.y; step(w, still.map((q, s) => (s ? q : { ...q, aimX: x, aimY: y }))); } };
    aims(-3000, 0, 30, () => onFloor().length > 1); expect(onFloor().length).toBeGreaterThan(1);
    const were = onFloor(); aims(0, -3000, 8);
    expect(were.some((i) => !mine().includes(i))).toBe(true);
  });
  it('ends with the lake drawn back and everybody down in the street', () => {
    const w = land(); beaten(w); expect(now(w).does).toBe(LORD.beaten); expect(taleEnded(w)).toBe(true); expect(stopPhase(w, 'lake')).toBe(STOP_PHASE.won);
    const said = hold(w, square(w), 24); expect(armNow(w, ARM.well).there).toBe(true); expect(now(w).fallen).toBeUndefined();
    for (let x = -LAKE.a; x <= LAKE.a; x += 6) for (let y = -LAKE.b; y <= LAKE.b; y += 6) expect(airAt(w, lakeX(w, x), lakeY(w, y))).toBeGreaterThan(0);
    hold(w, m(w, 'before-lakeyard'), 2); expect(isLandlord(w, now(w).body)).toBe(false);
    expect([...said, ...comes(w, { x: m(w, 'reidar').x, y: m(w, 'reidar').y + 3 }, 16)].join('\n')).toMatch(/Reidar: Stolen[^]*Oddny: Forty years/);
    expect(comes(w, m(w, 'liv-home'), 20).join('\n')).toMatch(/Liv: It set me down[^]*Leif: /);
  });
  it('comes back the same from a snapshot, and leaves lands without it alone', () => {
    const w = land(); begun(w); hold(w, square(w), 3); const s = snapshot(w); hold(w, square(w), 4); const h = hashWorld(w); restore(w, s); hold(w, square(w), 4); expect(hashWorld(w)).toBe(h);
    const o = room(1); expect(o.lake).toBeNull(); expect(inLakeTale(o)).toBe(false);
  });
});
