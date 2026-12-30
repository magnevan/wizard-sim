/** The lake (land-tales.ts `lake`, lakeside.ts): the drowned village on its land, among the land's other stops, and how it ends. On a land dealt with it. */
import { describe, expect, it } from 'vitest';
import { DRY, dryNow, loadNow, DEN, SURF, bedNow, bedOf, cellAt, touchWater, EL, wading, KNOLL, KNOLL_DOES, knollNow, onKnoll, underWater, PIKE_DOES, WALL, pikeNow, pikeSafe, ARCH, ARM, TEAM, quarrelling, KIND, LAKE, LORD, MAX_BODIES, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, airAt, armNow, folkLine, hashWorld, inLakeTale, isLandlord, lakeLine, lakeX, lakeY, landlordNow, lordBeaten, markerOf, moment, nearLake, packHas, restore, snapshot, squareX, squareY, step, stopLine, stopPhase, taleEnded, type PlayerInput, type Room, type World } from '../src';
import { len } from '../src/geom';
import { landlordRested } from '../src/landlord';
import { stonesFight } from '../src/trip';
import { kept } from './kept-land';
import { room } from './trip-walk';

const ID = 'landb168bd3c' as Room;
const land = (seats = 1): World => { kept(ID); return room(seats, undefined, 3, ID); };
const m = (w: World, id: string) => markerOf(w.def, id)!;
const now = (w: World) => landlordNow(w)!;
const still: PlayerInput[] = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** Seat 0 stands at a point, whole; what is said there meanwhile. Stops early once `done`. */
function hold(w: World, at: { x: number; y: number }, secs: number, done: () => boolean = () => false): string[] {
  const said: string[] = [], b = w.bodies;
  for (let t = 0; t < Math.round(secs * 60) && !done(); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; b.downed[0] = 0; step(w, still);
    const l = folkLine(w, [0]) ?? stopLine(w, [0]) ?? lakeLine(w, [0]), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text);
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
    expect(moment(w)?.name).toBe('lordSits'); expect(airAt(w, w.bodies.x[now(w).body], w.bodies.y[now(w).body])).toBeGreaterThan(0); expect(lordBeaten(w, now(w).body)).toBe(true);
    const said = hold(w, square(w), 24); expect(said.join('\n')).toMatch(/The Landlord: But the water was included![^]*Reidar: It's gone!/); expect(armNow(w, ARM.well).there).toBe(true); expect(now(w).fallen).toBeUndefined();
    for (let x = -LAKE.a; x <= LAKE.a; x += 6) for (let y = -LAKE.b; y <= LAKE.b; y += 6) expect(airAt(w, lakeX(w, x), lakeY(w, y))).toBeGreaterThan(0);
    hold(w, m(w, 'before-lakeyard'), 2); expect(isLandlord(w, now(w).body)).toBe(false);
    expect([...said, ...comes(w, { x: m(w, 'reidar').x, y: m(w, 'reidar').y + 3 }, 16)].join('\n')).toMatch(/Reidar: Stolen[^]*Oddny: Forty years/);
    expect(comes(w, m(w, 'liv-home'), 20).join('\n')).toMatch(/Liv: It set me down[^]*Leif: /);
  });
  it('has Reidar and Oddny come out of the church as it ends, and Liv and Leif speak with the beaten Landlord sitting beside them', () => {
    const w = land(); beaten(w); const at = m(w, 'liv-home'), i = now(w).body;
    hold(w, { x: m(w, 'reidar').x + 2, y: m(w, 'reidar').y + 6 }, 22); const out = Array.from(w.bodies.arch).flatMap((a, j) => (a === ARCH.bystander && w.bodies.kind[j] === KIND.ally && Math.hypot(w.bodies.x[j] - m(w, 'reidar').x, w.bodies.y[j] - m(w, 'reidar').y) < 4 ? [j] : []));
    expect(out.length).toBe(2);
    w.bodies.x[i] = at.x + 5; w.bodies.y[i] = at.y + 3; expect(hold(w, at, 16).join('\n')).toMatch(/Liv: It set me down[^]*Leif: /); expect(isLandlord(w, i)).toBe(true);
  });
  it('sends his tenants running once he is beaten, those of the street too', () => {
    const w = land(); hold(w, { x: lakeX(w, -10), y: lakeY(w, 0) }, 1); const n = STOPS.findIndex((s) => s.id === 'lakestreet') + 1, left = (): number => w.bodies.kind.reduce((all, k, i) => all + +(k === KIND.enemy && w.bodies.hp[i] > 0 && w.trip!.stop[i] === n), 0);
    expect(left()).toBeGreaterThan(2); beaten(w); expect(left()).toBeGreaterThan(0);
    const said = hold(w, square(w), 20); expect(left()).toBe(0); expect(said.join('\n')).toMatch(/He had my deposit!/);
  });
  it('has them run away from the wizard, pays nothing for a fight nobody had, and leaves a friend their fight at the yard', () => {
    const w = land(2), b = w.bodies, yard = m(w, 'lakeyard'), n = (id: string): number => STOPS.findIndex((s) => s.id === id) + 1;
    const of = (id: string): number[] => Array.from(b.kind).flatMap((kind, i) => (i >= MAX_SEATS && kind === KIND.enemy && b.hp[i] > 0 && w.trip!.stop[i] === n(id) ? [i] : []));
    const friend = (): boolean => { b.hp[1] = b.maxHp[1]; b.downed[1] = 0; b.x[1] = yard.x + 6; b.y[1] = yard.y; return false; };
    const both = (secs: number, at: { x: number; y: number }, done = (): boolean => false): string[] => hold(w, at, secs, () => friend() || done());
    both(5, square(w)); expect(stopPhase(w, 'lakeyard')).toBe(STOP_PHASE.fight);
    for (let r = 0; r < 3; r++) { both(25, r === 1 ? { x: lakeX(w, 14), y: lakeY(w, -19) } : square(w), () => now(w).round === r && ![LORD.quiet, LORD.comes, LORD.grips].includes(now(w).does as 0) && !moment(w)); bleeds(w); step(w, still); }
    both(1, square(w)); expect(now(w).does).toBe(LORD.beaten);
    const street = of('lakestreet'), fought = +(stopPhase(w, 'lakestreet') === STOP_PHASE.fight) + +(stopPhase(w, 'lakeknoll') === STOP_PHASE.fight), coins = packHas(w, 'coin'); let past = 0;
    expect(street.length).toBeGreaterThan(2);
    both(14, square(w), () => { for (const i of street) if (b.kind[i] === KIND.enemy && b.x[i] > square(w).x + 2) past++; return false; });
    expect(past, 'nobody of the street runs past the wizard').toBe(0); expect(of('lakestreet')).toEqual([]); expect(of('lakeknoll')).toEqual([]);
    expect(stopPhase(w, 'lakestreet')).toBe(STOP_PHASE.won); expect(stopPhase(w, 'lakeknoll')).toBe(STOP_PHASE.won); expect(packHas(w, 'coin') - coins).toBe(3 * fought);
    expect(stopPhase(w, 'lakeyard')).toBe(STOP_PHASE.fight); expect(of('lakeyard').length).toBeGreaterThan(0); expect(of('lakeyard').every((i) => b.grp[i] < 0)).toBe(true);
  });
  it('has the tower say who is up there to the first who come down, and that the square has gone under', () => {
    const w = land(), said = hold(w, { x: lakeX(w, -40), y: lakeY(w, 0) }, 6); expect(said.join('\n')).toMatch(/church tower: You're no tenant! Reidar here/);
    begun(w); bleeds(w); expect(hold(w, square(w), 14).join('\n')).toMatch(/washed you up at the church!/);
  });
  it('comes back the same from a snapshot, and leaves lands without it alone', () => {
    const w = land(); begun(w); hold(w, square(w), 3); const s = snapshot(w); hold(w, square(w), 4); const h = hashWorld(w); restore(w, s); hold(w, square(w), 4); expect(hashWorld(w)).toBe(h);
    const o = room(1); expect(o.lake).toBeNull(); expect(inLakeTale(o)).toBe(false);
  });
  it('has two gangs across the street from each other, and a bolt that hits a neighbour starts a quarrel', () => {
    const w = land(), b = w.bodies, at = m(w, 'lakestreet'), of = (team: number): number[] => Array.from(b.kind.keys()).filter((i) => i >= MAX_SEATS && b.kind[i] === KIND.enemy && b.hp[i] > 0 && b.team[i] === team && len(b.x[i] - at.x, b.y[i] - at.y) < 16);
    hold(w, { x: at.x - 22, y: at.y }, 2);
    expect([of(TEAM.robbers).length, of(TEAM.enemies).length]).toEqual([3, 4]);
    // close to the goblins, the bolts for you go past them
    const goblin = of(TEAM.enemies)[0], said: string[] = [];
    let first = 0;
    for (let t = 0; t < 60 * 40 && !quarrelling(w); t++) { said.push(...hold(w, { x: b.x[goblin] + 0.3, y: b.y[goblin] + 1.6 }, 1 / 60)); first = t; }
    expect(quarrelling(w), `none in ${first / 60} s`).toBe(true);
    const there = [...of(TEAM.robbers), ...of(TEAM.enemies)], left = (): number => there.reduce((n, i) => n + Math.max(0, b.hp[i]), 0), was = left();
    // and then you can stand back and look on
    const more = hold(w, { x: at.x - 14, y: at.y }, 6);
    expect(left()).toBeLessThan(was - 60);
    expect([...said, ...more].some((l) => /^The (highwayman|goblin across the street): /.test(l))).toBe(true);
  });
  it('keeps the highwaymen at their doors, and lets nobody quarrel elsewhere', () => {
    const w = land(), at = m(w, 'lakestreet'); hold(w, { x: at.x - 6, y: at.y }, 5);
    for (let n = 0; n < 3; n++) { const d = m(w, `lakestreet-${n}`), i = w.bodies.arch.findIndex((a, j) => a === ARCH.highwayman && w.trip!.place[j] === n && w.bodies.hp[j] > 0); if (i > 0) expect(len(w.bodies.x[i] - d.x, w.bodies.y[i] - d.y), `${n}`).toBeLessThan(2.5); }
  });
  it('has a pike beside the narrow stretch: it leaps across at whoever stands there, and a wall brings it down on the road', () => {
    const w = land(), b = w.bodies, at = m(w, 'lakepike'), does = (): number => pikeNow(w)?.does ?? 0, quiet = (): void => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.arch[i] === ARCH.caster || b.arch[i] === ARCH.swarmer) b.hp[i] = 0; };
    hold(w, { x: at.x - 24, y: at.y }, 1); quiet();
    const i = pikeNow(w)!.body; expect(b.arch[i]).toBe(ARCH.pike); expect(pikeSafe(w, i)).toBe(true);
    // (it is still for most of a second, and whoever walks on is not where it comes down)
    hold(w, at, 12, () => does() === PIKE_DOES.coils); expect(does()).toBe(PIKE_DOES.coils);
    const side = pikeNow(w)!.side; hold(w, { x: at.x + 4, y: at.y }, 3, () => does() === PIKE_DOES.swims); expect(pikeNow(w)!.side).toBe(-side);
    hold(w, at, 12, () => does() === PIKE_DOES.leaps); let hurt = 0;
    for (let t = 0; t < 40 && does() === PIKE_DOES.leaps; t++) { b.hp[0] = b.maxHp[0]; step(w, still); hurt = Math.max(hurt, b.maxHp[0] - b.hp[0]); }
    expect(hurt).toBeGreaterThan(20);
    // a wall of rock along the road
    hold(w, at, 12, () => does() === PIKE_DOES.coils);
    const wl = w.walls; wl.type[0] = WALL.rock; wl.owner[0] = 0; wl.hp[0] = wl.maxHp[0] = 200; wl.born[0] = w.clock[0]; wl.x1[0] = at.x - 6; wl.x2[0] = at.x + 6; wl.y1[0] = wl.y2[0] = at.y; 
    hold(w, { x: at.x - 9, y: at.y }, 3, () => does() === PIKE_DOES.thrashes); expect(does()).toBe(PIKE_DOES.thrashes);
    hold(w, { x: at.x - 9, y: at.y }, 0.5); expect(pikeSafe(w, i)).toBe(false);
    hold(w, { x: at.x - 9, y: at.y }, 9, () => does() === PIKE_DOES.swims); expect(does()).toBe(PIKE_DOES.swims);
  });
  it('has a knoll by the road: when the bell rings the goblins run for its top, and the lake comes in over its foot and the road', () => {
    const w = land(), b = w.bodies, at = m(w, 'lakeknoll'), foot = { x: lakeX(w, 38), y: lakeY(w, -8) }, top = { x: lakeX(w, 42), y: lakeY(w, -19) }, does = (): number => knollNow(w).does;
    const mine = (): number[] => Array.from(b.kind.keys()).filter((i) => i >= MAX_SEATS && b.kind[i] === KIND.enemy && b.hp[i] > 0 && len(b.x[i] - foot.x, b.y[i] - foot.y) < 24);
    const wet = (x: number, y: number): boolean => underWater(w, lakeX(w, x), lakeY(w, y));
    hold(w, { x: at.x + 22, y: at.y + 4 }, 1); expect(wet(38, -8)).toBe(false); expect(mine().length).toBeGreaterThan(6);
    const said = hold(w, top, 20, () => does() === KNOLL_DOES.rings); expect(does()).toBe(KNOLL_DOES.rings);
    said.push(...hold(w, top, 6, () => does() === KNOLL_DOES.in)); expect(said.join('\n')).toMatch(/church tower: .*bell/);
    const up = mine().filter((i) => onKnoll(w, b.x[i], b.y[i], -1)).length; expect(up).toBeGreaterThan(3);
    hold(w, top, 2.5); expect([wet(38, -8), wet(38, 0), wet(20, 0), wet(50, 0)]).toEqual([true, true, false, false]); expect(underWater(w, b.x[0], b.y[0])).toBe(false);
    // it goes again, and the road is whole
    hold(w, top, 8, () => does() === KNOLL_DOES.dry); hold(w, top, 2.5);
    for (let x = -50; x <= 50; x++) expect(wet(x, 0), `${x}`).toBe(false);
  });
  it('keeps the rest of the road dry when a friend takes the arm while the knoll is flooded, and lets the water draw back again', () => {
    const w = land(2), b = w.bodies, top = { x: lakeX(w, 42), y: lakeY(w, -19) }, arm = armNow(w, ARM.shore), open = (): number => dryNow(w, DRY.knoll).open;
    b.x[1] = lakeX(w, 70); b.y[1] = lakeY(w, 0); hold(w, { x: lakeX(w, 60), y: lakeY(w, 4) }, 1);
    hold(w, top, 30, () => knollNow(w).does === KNOLL_DOES.in); hold(w, top, 2); expect(underWater(w, lakeX(w, 38), lakeY(w, 0))).toBe(true);
    let held = false, wet = 0;
    for (let t = 0; t < 120; t++) { b.hp[1] = b.maxHp[1]; b.x[1] = arm.x; b.y[1] = arm.y + 1; b.face[1] = 0.5; hold(w, top, 1 / 60); held ||= armNow(w, ARM.shore).held; if (Math.abs(armNow(w, ARM.shore).a - 0.5) < 0.005) for (let x = -50; x < 28; x += 3) if (underWater(w, lakeX(w, x), lakeY(w, 0))) wet++; }
    expect(held).toBe(true); expect(wet).toBe(0);
    // (nothing of the foot opens in one step)
    let was = open(), most = 0; for (let t = 0; t < 60 * 9; t++) { hold(w, top, 1 / 60); most = Math.max(most, open() - was); was = open(); }
    expect(was).toBe(1); expect(most).toBeLessThan(0.2);
  });
  it('leaves friends in another fight where they are while one is up at the church with him, and takes who is in the square', () => {
    const w = land(3), b = w.bodies; begun(w);
    const put = (s: number, x: number, y: number): void => { b.hp[s] = b.maxHp[s]; b.downed[s] = 0; b.x[s] = lakeX(w, x); b.y[s] = lakeY(w, y); }, up = (s: number): boolean => b.y[s] < lakeY(w, -14) && b.x[s] < lakeX(w, 31.5);
    for (let t = 0; t < 60 * 20 && !(now(w).round === 0 && !moment(w) && now(w).does > LORD.grips); t++) { put(1, -10, 0); put(2, 34, -11); hold(w, square(w), 1 / 60); }
    bleeds(w);
    for (let t = 0; t < 60 * 20 && now(w).round < 1; t++) { put(1, -10, 0); put(2, 34, -11); b.hp[0] = b.maxHp[0]; step(w, still); }
    for (let t = 0; t < 60 * 8; t++) { b.hp.fill(200, 0, 3); step(w, still); }
    expect([0, 1, 2].map(up)).toEqual([true, false, false]);
  });
  it('has the tower call to those who are at the lake, and to nobody else', () => {
    const w = land(2), b = w.bodies, top = { x: lakeX(w, 42), y: lakeY(w, -19) }; b.x[1] = lakeX(w, -150); b.y[1] = lakeY(w, 0);
    hold(w, top, 20, () => knollNow(w).does === KNOLL_DOES.rings); expect(lakeLine(w, [0])?.text).toMatch(/bell/); expect(lakeLine(w, [1])).toBeUndefined();
  });
  it('has the pike\'s stop won once its goblins are beaten and everybody has walked past it', () => {
    const w = land(), b = w.bodies, at = m(w, 'lakepike'); hold(w, { x: at.x - 24, y: at.y }, 1); hold(w, { x: at.x - 9, y: at.y }, 1);
    const n = STOPS.findIndex((q) => q.id === 'lakepike') + 1, beats = (x: number, secs: number): void => { for (let t = 0; t < secs; t++) { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] !== ARCH.pike && w.trip!.stop[i] === n) b.hp[i] = 0; hold(w, { x, y: at.y }, 1); } };
    beats(at.x - 9, 6); expect(stopPhase(w, 'lakepike')).toBe(STOP_PHASE.fight);
    beats(at.x + 25, 12); expect(stopPhase(w, 'lakepike')).toBe(STOP_PHASE.won); expect(pikeNow(w)).not.toBeNull();
  });
  it('drowns the goblins who are kept off the knoll', () => {
    const w = land(), b = w.bodies, top = { x: lakeX(w, 38), y: lakeY(w, -17) }, wl = w.walls; hold(w, { x: lakeX(w, 60), y: lakeY(w, 4) }, 1);
    const mine = Array.from(b.kind.keys()).filter((i) => i >= MAX_SEATS && b.kind[i] === KIND.enemy && b.hp[i] > 0 && len(b.x[i] - lakeX(w, 38), b.y[i] - lakeY(w, -4)) < 13 && b.y[i] > lakeY(w, -12));
    expect(mine.length).toBeGreaterThan(4);
    hold(w, top, 20, () => knollNow(w).does === KNOLL_DOES.rings);
    // (rock across the foot of the ramp)
    for (let t = 0; t < 60 * 7; t++) { wl.type[0] = WALL.rock; wl.owner[0] = 0; wl.hp[0] = wl.maxHp[0] = 900; wl.born[0] = w.clock[0]; wl.x1[0] = lakeX(w, 34); wl.x2[0] = lakeX(w, 42); wl.y1[0] = wl.y2[0] = lakeY(w, -14.4); hold(w, top, 1 / 60); }
    expect(mine.filter((i) => b.hp[i] > 0 && !onKnoll(w, b.x[i], b.y[i], -1.5)).length).toBeLessThan(2);
  });
  it('has the old den, whose goblins are dry on their beds until a shove puts them in the water', () => {
    const w = land(), b = w.bodies, at = m(w, 'oldden'); hold(w, { x: at.x, y: at.y + 24 }, 1);
    const on = (): number[] => Array.from(b.kind.keys()).filter((i) => i >= MAX_SEATS && b.hp[i] > 0 && bedOf(w, i) >= 0);
    expect(on().length).toBe(DEN.beds); expect(underWater(w, at.x, at.y)).toBe(false);
    const was = bedNow(w, 1)!; hold(w, { x: at.x, y: at.y + 24 }, 3); const now3 = bedNow(w, 1)!; expect(len(now3.x - was.x, now3.y - was.y)).toBeGreaterThan(0.2);
    for (const i of on()) { const d = bedNow(w, bedOf(w, i))!; expect(len(b.x[i] - d.x, b.y[i] - d.y)).toBeLessThan(0.3); expect(wading(w, i)).toBe(0); }
    const i = on().find((j) => b.arch[j] === ARCH.caster)!, k = bedOf(w, i); b.kx[i] = 14; hold(w, { x: at.x, y: at.y + 24 }, 0.5);
    expect(bedOf(w, i)).toBe(-1); expect(bedNow(w, k)!.left).toBe(true); expect(wading(w, i)).toBeGreaterThan(0);
    // ice holds a bed where it is
    const other = m(w, 'oldden-0'), c = cellAt(w, other.x, other.y); touchWater(w, c, EL.cold, 1); hold(w, { x: at.x, y: at.y + 24 }, 0.2); expect(w.surf.kind[c]).toBe(SURF.floe);
    const held = bedNow(w, 0)!; hold(w, { x: at.x, y: at.y + 24 }, 2); expect(bedNow(w, 0)).toEqual(held);
  });
  it('has goblins who carry a bed down the road, and set it down a moment after their archers have seen you', () => {
    const w = land(), b = w.bodies, at = m(w, 'bedbearers'); hold(w, { x: at.x, y: at.y + 45 }, 4);
    const k = STOPS.findIndex((s) => s.id === 'bedbearers') + 1, mine = Array.from(b.kind.keys()).filter((i) => i >= MAX_SEATS && w.trip!.stop[i] === k), four = mine.filter((i) => w.trip!.place[i] < 4);
    expect(four.length).toBe(4); const was = loadNow(w, 'bedbearers')!; hold(w, { x: at.x, y: at.y + 45 }, 3); const now = loadNow(w, 'bedbearers')!;
    expect(len(now.x - was.x, now.y - was.y)).toBeGreaterThan(1); for (const i of four) expect(len(b.x[i] - now.x, b.y[i] - now.y)).toBeLessThan(3.2);
    const archer = mine.find((i) => b.arch[i] === ARCH.caster)!; b.hp[archer] -= 1; hold(w, { x: b.x[archer], y: b.y[archer] + 8 }, 0.5); expect(loadNow(w, 'bedbearers')).toBeDefined();
    hold(w, { x: b.x[archer], y: b.y[archer] + 8 }, 2.5); expect(loadNow(w, 'bedbearers')).toBeUndefined();
  });
});
