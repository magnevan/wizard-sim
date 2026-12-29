import { describe, expect, it } from 'vitest';
import {
  ARCH, BTN, DOORS, DOOR_IS, EL, FORM, KIND, NO_INPUT, OATH, OATH_PHASE, OATH_ROOM, ROW_PHASE, STRUCT, T, WALL, createWorld, devRefillRunes, doorNow, doorsNow, doorsUp, formNow, hashWorld, hornNow, moment, oathLine, oathNow, oathSite, quantize, restore, rowPhase,
  snapshot, step, type World,
} from '../src';
import { hitsDoor } from '../src/doors';
import { oathOnce, party, type Way } from './oath-party';
import { walkAbout } from './oath-walk';

const room = (checkpoint: string, players = 1, seed = 11): World => createWorld(seed, players, { room: 'oath', checkpoint });
const run = (w: World, ticks: number, each: () => void = () => {}): void => { for (let n = 0; n < ticks; n++) { step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); each(); } };
const put = (w: World, x: number, y: number, s = 0): void => { w.bodies.x[s] = x; w.bodies.y[s] = y; w.bodies.hp[s] = w.bodies.maxHp[s]; w.bodies.downed[s] = 0; };
/** The square walks, with the wizards far behind it, by its front. */
function walking(players = 1): World { const w = room('king', players); run(w, T(OATH.forms) + 2, () => { for (let s = 0; s < players; s++) put(w, s, oathSite(w).mid.y + 20, s); }); expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks); return w; }
const square = (w: World) => doorsNow(w).filter((d) => d.form === FORM.square);
const half = (w: World, k: number): number => { const d = doorNow(w, k)!; return [...w.bodies.kind.keys()].find((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.door && Math.hypot(w.bodies.x[i] - d.x, w.bodies.y[i] - d.y) < DOORS.half + 0.1)!; };
const hits = (w: World, k: number, fire: number, water = 0, earth = 0, cold = 0, ice = 0, spark = 0): void => { hitsDoor(w, half(w, k), 0, fire, water, earth, cold, ice, spark); };
/** The round is won, with seat 0 wherever `at` says. */
function wins(w: World, at: () => [number, number]): void {
  const far = (): void => put(w, ...at());
  for (const d of square(w).slice(0, 2)) hits(w, d.k, 1);
  run(w, T(DOORS.burns) + 4, far); expect(oathNow(w)!.phase).toBe(OATH_PHASE.open);
  w.bodies.hp[oathNow(w)!.king] = 1; run(w, 2, far); expect(oathNow(w)!.phase).toBe(OATH_PHASE.won);
}
const wall = (w: World, x1: number, y1: number, x2: number, y2: number): number => {
  const wl = w.walls, k = wl.type.indexOf(WALL.none);
  wl.type[k] = WALL.rock; wl.owner[k] = 0; wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2; wl.hp[k] = wl.maxHp[k] = STRUCT.rockHp; wl.born[k] = w.clock[0]; wl.charge[k] = 0;
  return k;
};

describe('doors the dead carry', () => {
  it('burn from Fire, light the next one, and are ash', () => {
    const w = walking(), [a] = square(w);
    hits(w, a.k, 1); run(w, 2);
    expect(square(w).filter((d) => d.burnt).map((d) => d.k)).toEqual([a.k]);
    run(w, T(DOORS.spreads)); expect(square(w).filter((d) => d.burnt).length).toBe(2);
    run(w, T(DOORS.burns - DOORS.spreads)); expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.ash);
    // whoever carried it goes on without
    expect(a.who).toBeGreaterThan(0); expect(w.bodies.kind[a.who]).toBe(KIND.enemy);
  });
  it('are put out by Water, and a soaked one does not catch', () => {
    const w = walking(), [a] = square(w);
    hits(w, a.k, 1); run(w, 10); hits(w, a.k, 0, 1); run(w, 2);
    expect(doorNow(w, a.k)!.burnt).toBe(0); expect(doorNow(w, a.k)!.soaked).toBe(true);
    hits(w, a.k, 1); run(w, 2); expect(doorNow(w, a.k)!.burnt).toBe(0);
    run(w, T(DOORS.soaked)); hits(w, a.k, 1); run(w, 2); expect(doorNow(w, a.k)!.burnt).toBeGreaterThan(0);
  });
  it('fall flat from Earth, and are lifted again unless whoever carried them fell', () => {
    const w = walking(), [a, b] = square(w);
    hits(w, a.k, 0, 0, 1); hits(w, b.k, 0, 0, 1); run(w, 2);
    expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.flat);
    w.bodies.hp[b.who] = 0; run(w, 3); expect(doorNow(w, b.k)!.is).toBe(DOOR_IS.ash);
    run(w, T(DOORS.flat)); expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.up);
  });
  it('let Lightning through once soaked, into whoever carries them and on along the row, and not while dry', () => {
    const w = walking(3), [a, b, c] = square(w), hp = (who: number): number => w.bodies.hp[who];
    hits(w, a.k, 0, 0, 0, 0, 0, 1); run(w, 2); expect(hp(a.who)).toBe(w.bodies.maxHp[a.who]);
    hits(w, a.k, 0, 1); hits(w, b.k, 0, 1); run(w, 2); hits(w, a.k, 0, 0, 0, 0, 0, 1); run(w, 1);
    expect(hp(a.who)).toBeLessThan(hp(b.who)); expect(hp(b.who)).toBeLessThan(w.bodies.maxHp[b.who]); expect(hp(c.who)).toBe(w.bodies.maxHp[c.who]);
    for (let n = 0; n < 12; n++) { hits(w, a.k, 0, 0, 0, 0, 0, 1); run(w, 1); }
    run(w, 3); expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.ash);
  });
  it('freeze from Cold once soaked, are dragged, break for good from a rock, and thaw from Fire', () => {
    const w = walking(), [a, b] = square(w), step1 = (): number => { const y = formNow(w, FORM.square)!.y; run(w, 1); return formNow(w, FORM.square)!.y - y; }, pace = step1();
    hits(w, a.k, 0, 0, 0, 1); run(w, 2); expect(doorNow(w, a.k)!.frozen).toBe(false);
    for (const d of [a, b]) hits(w, d.k, 0, 1);
    run(w, 2); for (const d of [a, b]) hits(w, d.k, 0, 0, 0, 1);
    run(w, 2); expect(doorNow(w, a.k)!.frozen).toBe(true); expect(step1()).toBeCloseTo(pace * (1 - DOORS.drags / 2), 5);
    hits(w, a.k, 0, 0, 1); hits(w, b.k, 1); run(w, 2);
    expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.ash); expect(doorNow(w, b.k)).toMatchObject({ is: DOOR_IS.up, frozen: false, burnt: 0 });
  });
  it('take real spells: a rock knocks one flat, a spray of Fire lights one, a bolt of Arcane does nothing and hurts nobody behind it', () => {
    const cast = (runes: number[], hold: number): World => {
      const w = walking(), f = formNow(w, FORM.square)!;
      devRefillRunes(w, 0); put(w, f.x, f.y + 5.2);
      const aim = { aimX: 0, aimY: -120 };
      step(w, [quantize({ ...NO_INPUT, ...aim, press0: runes[0], press1: runes[1] ?? 0 })]);
      for (let n = 0; n < hold; n++) step(w, [quantize({ ...NO_INPUT, ...aim, buttons: BTN.force })]);
      for (let n = 0; n < 40; n++) step(w, [quantize({ ...NO_INPUT, ...aim })]);
      return w;
    };
    expect(square(cast([EL.earth], 2)).filter((d) => d.is === DOOR_IS.flat).length).toBe(1);
    expect(square(cast([EL.fire], 70)).filter((d) => d.burnt).length).toBeGreaterThan(0);
    const w = cast([EL.arcane], 60);
    expect(square(w).every((d) => d.is === DOOR_IS.up && !d.burnt && d.who >= 0 && w.bodies.hp[d.who] === w.bodies.maxHp[d.who])).toBe(true);
    expect(oathNow(w)!.hp).toBe(1);
  });
  it('burn whoever a burning one is pushed against', () => {
    const w = walking(), f = formNow(w, FORM.square)!, front = square(w).find((d) => d.side === 0)!;
    put(w, f.x, front.y + 1); run(w, 5); expect(w.bodies.burn[0]).toBe(0);
    hits(w, front.k, 1); run(w, 8, () => put(w, f.x, doorNow(w, front.k)!.y + 0.7));
    expect(w.bodies.burn[0]).toBeGreaterThan(0);
  });
});

describe('the row on the bridge', () => {
  it('walks to the end of the bridge, and a wall stops the whole row until it is heaved over', () => {
    const w = room('start'), f = formNow(w, FORM.row)!;
    expect(doorsUp(w, FORM.row)).toBe(OATH_ROOM.row);
    run(w, T(1), () => put(w, 0, f.y + 14)); expect(rowPhase(w)).toBe(ROW_PHASE.walks);
    const y = formNow(w, FORM.row)!.y, k = wall(w, -5, y + 1, -3.8, y + 1);
    run(w, T(1.5), () => put(w, 0, f.y + 14)); const held = formNow(w, FORM.row)!;
    expect(held.held).toBe(true); expect(held.y).toBeLessThan(y + 1);
    run(w, T(2.2), () => put(w, 0, f.y + 14)); expect(w.walls.type[k]).toBe(WALL.none); expect(formNow(w, FORM.row)!.y).toBeGreaterThan(held.y + 0.3);
  });
  it('drops its doors and fights once somebody is behind it', () => {
    const w = room('start');
    run(w, T(1)); const f = formNow(w, FORM.row)!;
    run(w, T(OATH_ROOM.breaks) + 5, () => put(w, 0, formNow(w, FORM.row)!.y - 3));
    expect(doorsUp(w, FORM.row)).toBe(0); expect(f.up).toBe(OATH_ROOM.row);
  });
});

describe("the king's square", () => {
  it('has four doors for one wizard and nine for four, all standing round him', () => {
    expect([1, 2, 3, 4].map((n) => square(walking(n)).length)).toEqual([4, 6, 8, 9]);
  });
  it('turns to a wizard in quarter steps, slower than they run round it', () => {
    const w = walking(), f0 = formNow(w, FORM.square)!;
    let ticks = 0;
    for (; ticks < T(4) && Math.abs(formNow(w, FORM.square)!.a - f0.a) < 0.25 - 1e-6; ticks++) { const f = formNow(w, FORM.square)!; put(w, f.x + 6, f.y); run(w, 1); }
    expect(ticks / 60).toBeGreaterThan(OATH.quarter - 0.1); expect(ticks / 60).toBeLessThan(OATH.quarter + 0.2);
    const a = formNow(w, FORM.square)!.a; expect(Math.abs(a * 4 - Math.round(a * 4))).toBeLessThan(1e-6);
  });
  it('is shoved back at the way out, and walks again', () => {
    const w = walking();
    let far = 0;
    for (let n = 0; n < T(40) && !oathNow(w)!.shoved; n++) { put(w, 0, oathSite(w).mid.y + 24); run(w, 1); far = formNow(w, FORM.square)!.y; }
    expect(oathNow(w)!.shoved).toBe(1);
    run(w, T(OATH.shove.takes) + 5, () => put(w, 0, oathSite(w).mid.y + 24));
    expect(far - formNow(w, FORM.square)!.y).toBeCloseTo(OATH.shove.far + 2 * OATH.shove.each, 0);
    expect(oathNow(w)!.dazed).toBe(true);
  });
  it('falls open with half its doors gone, only then can he be hurt, and new doors close it', () => {
    const w = walking(), king = oathNow(w)!.king, b = w.bodies;
    b.hp[king] -= 50; run(w, 2); expect(oathNow(w)!.hp).toBe(1);
    for (const d of square(w).slice(0, 2)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) + 4, () => put(w, 0, oathSite(w).mid.y + 24));
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.open);
    b.hp[king] -= 50; run(w, 2); expect(oathNow(w)!.hp).toBeCloseTo(1 - 50 / OATH.hp, 5);
    run(w, T(OATH.open), () => put(w, 0, oathSite(w).mid.y + 24)); expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks); expect(oathNow(w)!.doors).toBe(4);
    // no more than a third in the round, and then everything stands still for the horn
    for (const d of square(w).slice(0, 2)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) + 4, () => put(w, 0, oathSite(w).mid.y + 24)); b.hp[king] = 1; run(w, 2, () => {});
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.won); expect(oathNow(w)!.hp).toBeCloseTo(2 / 3, 5); expect(moment(w)?.name).toBe('horn');
  });
  it('starts over with new doors when they walk away, and his wounds stay', () => {
    const w = walking(); w.oath!.at[0] *= 0.8;
    for (const d of square(w).slice(0, 1)) hits(w, d.k, 1);
    run(w, T(OATH.away) + 5, () => put(w, 0, 48));
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.waits); expect(oathNow(w)!.hp).toBeCloseTo(0.8, 5); expect(square(w)).toEqual([]);
  });
  it('stands still for the horn however far Yrsa is, and in a match that has seen it he says it all the same', () => {
    const w = walking(), away = (): [number, number] => { const f = formNow(w, FORM.square); return [f?.x ?? 0, oathSite(w).mid.y - oathSite(w).r + 1]; };
    // (the wizard behind the square, further from her than a moment allows)
    wins(w, away); const o = oathNow(w)!, b = w.bodies;
    expect(Math.hypot(b.x[0] - b.x[o.yrsa], b.y[0] - b.y[o.yrsa])).toBeGreaterThan(34); expect(moment(w)?.name).toBe('horn');
    const again = walking(); again.moment!.n[4] |= 1 << 5; wins(again, () => [0, oathSite(again).mid.y]);
    expect(moment(again)).toBeUndefined(); expect(hornNow(again)).toBeGreaterThanOrEqual(0);
    const said = new Set<string>(); run(again, T(7), () => { const l = oathLine(again); if (l) said.add(`${l.who}: ${l.text}`); });
    expect([...said]).toEqual(['King Sverre: You swore to me first.', 'Yrsa: We did. Then we got to know you.', 'Yrsa: Three hundred years. You took your time.']);
  });
  it('gets a friend who is out back on their feet as the king comes, and when the round starts over', () => {
    const w = room('king', 2), out = (): void => { w.bodies.downed[1] = 1; w.bodies.hp[1] = -50; const k = w.wilds!; k.lain[1] = 400; k.depth[1] = -1e4; k.falls[1] = 3; };
    put(w, 0, 44); out(); run(w, T(1), () => put(w, 0, 44)); expect(oathNow(w)!.phase).toBe(OATH_PHASE.waits); expect(w.bodies.downed[1]).toBe(1);
    run(w, 3, () => put(w, 0, oathSite(w).mid.y + 20)); expect(w.bodies.downed[1]).toBe(0); expect(w.wilds!.falls[1]).toBe(0);
    out(); run(w, T(OATH.away) + 5, () => put(w, 0, 48)); expect(oathNow(w)!.phase).toBe(OATH_PHASE.waits); expect(w.bodies.downed[1]).toBe(0); expect(w.wilds!.falls[1]).toBe(0);
  });
  it('costs one of them their breath with each shove, Yrsa last, and then he walks out and the round starts over', () => {
    const w = walking(), kneel: number[] = [], stay = (): void => put(w, 0, oathSite(w).mid.y - 20); w.oath!.at[0] *= 0.8;
    for (let n = 0; n < T(90) && oathNow(w)!.phase === OATH_PHASE.walks; n++) { run(w, 1, stay); const k = oathNow(w)!.kneels.filter(Boolean).length; if (k !== (kneel.at(-1) ?? 0)) kneel.push(k); if (k === 2) expect(oathNow(w)!.kneels[0]).toBe(false); }
    expect(kneel).toEqual([1, 2, 3]); expect(oathNow(w)!.phase).toBe(OATH_PHASE.through);
    run(w, T(OATH.through.takes) - 5, stay); expect(formNow(w, FORM.square)!.y).toBeGreaterThan(oathSite(w).mid.y + oathSite(w).r);
    run(w, T(OATH.forms) + 20, stay); expect(oathNow(w)).toMatchObject({ phase: OATH_PHASE.walks, doors: 4, hp: 0.8, kneels: [false, false, false] });
  });
  it('gives them their breath back when it falls open', () => {
    const w = walking(), stay = (): void => put(w, 0, oathSite(w).mid.y - 20);
    while (!oathNow(w)!.kneels.some(Boolean)) run(w, 1, stay);
    for (const d of square(w).slice(0, 2)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) + 4, stay); expect(oathNow(w)!.phase).toBe(OATH_PHASE.open); expect(oathNow(w)!.kneels.some(Boolean)).toBe(false);
  });
  it('never catches: random parties and random walls hold it no longer than it takes to heave one over', () => {
    // (fifty longer ones: npm run probe -- tools/oath-walk.probe.ts)
    const all = [3, 5, 8, 10].map((seed) => walkAbout(seed, 12));
    expect(all.flatMap((a) => a.odd)).toEqual([]);
    expect(Math.max(...all.map((a) => a.stuck))).toBeLessThan(3); expect(Math.min(...all.map((a) => a.walked))).toBeGreaterThan(3);
  });
});

describe('the oath, played', () => {
  it.each([[1, 11], [2, 12], [4, 13]])('a party of %i takes the bridge and wins the round (seed %i)', (players, seed) => {
    const w = room('start', players, seed), p = party();
    for (let s = 0; s < players; s++) { w.bodies.x[s] += (seed - 12) * 1.5; w.bodies.y[s] += seed - 12; }
    let n = 0;
    for (; n < T(260) && oathNow(w)!.phase !== OATH_PHASE.won; n++) oathOnce(w, p);
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.won); expect(oathNow(w)!.hp).toBeCloseTo(2 / 3, 5); expect(n / 60).toBeGreaterThan(40);
    // and the room starts over
    run(w, T(OATH.won) + T(5)); expect(oathNow(w)!.phase).toBe(OATH_PHASE.waits); expect(rowPhase(w)).not.toBe(ROW_PHASE.over);
  }, 60000);
  it('is won alone with any one answer to the doors, none much slower than Fire (eight seeds each: npm run probe -- tools/oath-ways.probe.ts)', () => {
    const takes = (way: Way): number => { const w = room('king', 1, 3), p = party(way); while (w.clock[0] < T(150) && oathNow(w)!.phase !== OATH_PHASE.won) oathOnce(w, p); return w.clock[0] / 60; };
    const fire = takes('fire'); expect(fire).toBeLessThan(60);
    for (const way of ['earth', 'frost', 'spark'] as const) { const s = takes(way); expect(s, way).toBeGreaterThan(28); expect(s / fire, way).toBeLessThan(1.6); }
  }, 60000);
  // (three seeds each: npm run probe -- tools/oath-walk.probe.ts)
  it('is the same again from a snapshot, at any time', () => {
    const w = room('king', 2, 5), p = party();
    for (const until of [T(4), T(9), T(16)]) {
      while (w.clock[0] < until) oathOnce(w, p);
      const back = snapshot(w), inputs = Array.from({ length: 150 }, (_, n) => [0, 1].map((s) => quantize({ ...NO_INPUT, moveX: ((n * 7 + s * 50) % 200) - 100, moveY: ((n * 3) % 200) - 100, aimX: 60, aimY: -90, press0: n % 40 === 0 ? EL.fire : 0, buttons: n % 40 > 3 && n % 40 < 30 ? BTN.force : 0 })));
      const on = (): string => { for (const i of inputs) step(w, i); return String(hashWorld(w)); }, first = on();
      restore(w, back); expect(on()).toBe(first);
      restore(w, back);
    }
  });
});
