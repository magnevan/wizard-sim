import { describe, expect, it } from 'vitest';
import {
  findTunable, resetTuning, ARCH, ARCHETYPES, BTN, DOORS, DOOR_IS, EL, FORM, HANDS, KIND, MOMENTS, MOVE, NO_INPUT, OATH, OATH_PHASE, OATH_ROOM, ROW_PHASE, STRUCT, SWORD, T, WALL, aurasOn, createWorld, devRefillRunes, doorNow, doorsNow, doorsUp, formNow, hashWorld, hornNow, insideRing, kingNow, moment, oathLine, oathNow, oathSite, quantize, restore, rowPhase, seenAt,
  fightsBeside, selfTarget, snapshot, step, wardsOn, wearPlace, type World,
} from '../src';
import { hitsDoor } from '../src/doors';
import { setOath } from '../src/oath-king';
import { oathOnce, party, type Style, type Way } from './oath-party';
import { walkAbout, walksOff } from './oath-walk';

const room = (checkpoint: string, players = 1, seed = 11): World => createWorld(seed, players, { room: 'oath', checkpoint });
const run = (w: World, ticks: number, each: () => void = () => {}): void => { for (let n = 0; n < ticks; n++) { step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); each(); } };
const put = (w: World, x: number, y: number, s = 0): void => { w.bodies.x[s] = x; w.bodies.y[s] = y; w.bodies.hp[s] = w.bodies.maxHp[s]; w.bodies.downed[s] = 0; };
/** The ring walks, with the wizards far behind it, by its front. */
function walking(players = 1): World { const w = room('king', players); run(w, T(OATH.forms) + 2, () => { for (let s = 0; s < players; s++) put(w, s, oathSite(w).mid.y + 20, s); }); expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks); return w; }
const ring = (w: World) => doorsNow(w).filter((d) => d.form === FORM.ring);
const half = (w: World, k: number): number => { const d = doorNow(w, k)!; return [...w.bodies.kind.keys()].find((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.door && Math.hypot(w.bodies.x[i] - d.x, w.bodies.y[i] - d.y) < DOORS.half + 0.1)!; };
const hits = (w: World, k: number, fire: number, water = 0, earth = 0, cold = 0, ice = 0, spark = 0): void => { hitsDoor(w, half(w, k), 0, fire, water, earth, cold, ice, spark); };
/** The round is won, with seat 0 wherever `at` says. */
function wins(w: World, at: () => [number, number]): void {
  const far = (): void => put(w, ...at());
  for (const d of ring(w).slice(0, 3)) hits(w, d.k, 1);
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
    const w = walking(), [a] = ring(w);
    hits(w, a.k, 1); run(w, 2);
    expect(ring(w).filter((d) => d.burnt).map((d) => d.k)).toEqual([a.k]);
    run(w, T(DOORS.spreads)); expect(ring(w).filter((d) => d.burnt).length).toBe(2);
    run(w, T(DOORS.burns - DOORS.spreads)); expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.ash);
    // whoever carried it goes on without
    expect(a.who).toBeGreaterThan(0); expect(w.bodies.kind[a.who]).toBe(KIND.enemy);
  });
  it('are put out by Water, and a soaked one does not catch', () => {
    const w = walking(), [a] = ring(w);
    hits(w, a.k, 1); run(w, 10); hits(w, a.k, 0, 1); run(w, 2);
    expect(doorNow(w, a.k)!.burnt).toBe(0); expect(doorNow(w, a.k)!.soaked).toBe(true);
    hits(w, a.k, 1); run(w, 2); expect(doorNow(w, a.k)!.burnt).toBe(0);
    run(w, T(DOORS.soaked)); hits(w, a.k, 1); run(w, 2); expect(doorNow(w, a.k)!.burnt).toBeGreaterThan(0);
  });
  it('are put out by Cold or Ice, which soak nothing: they catch again', () => {
    for (const el of ['cold', 'ice'] as const) {
      const w = walking(), [a] = ring(w);
      hits(w, a.k, 1); run(w, 10); hits(w, a.k, 0, 0, 0, +(el === 'cold'), +(el === 'ice')); run(w, 2);
      expect(doorNow(w, a.k), el).toMatchObject({ is: DOOR_IS.up, burnt: 0, soaked: false, frozen: false });
      hits(w, a.k, 1); run(w, 2); expect(doorNow(w, a.k)!.burnt, el).toBeGreaterThan(0);
    }
  });
  it('fall flat from Earth, and are lifted again unless whoever carried them fell', () => {
    const w = walking(), [a, b] = ring(w);
    hits(w, a.k, 0, 0, 1); hits(w, b.k, 0, 0, 1); run(w, 2);
    expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.flat);
    w.bodies.hp[b.who] = 0; run(w, 3); expect(doorNow(w, b.k)!.is).toBe(DOOR_IS.ash);
    run(w, T(DOORS.flat)); expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.up);
  });
  it('let Lightning through once soaked, into whoever carries them and on along the row, and not while dry', () => {
    const w = walking(3), [a, b, c] = ring(w), hp = (who: number): number => w.bodies.hp[who];
    hits(w, a.k, 0, 0, 0, 0, 0, 1); run(w, 2); expect(hp(a.who)).toBe(w.bodies.maxHp[a.who]);
    hits(w, a.k, 0, 1); hits(w, b.k, 0, 1); run(w, 2); hits(w, a.k, 0, 0, 0, 0, 0, 1); run(w, 1);
    expect(hp(a.who)).toBeLessThan(hp(b.who)); expect(hp(b.who)).toBeLessThan(w.bodies.maxHp[b.who]); expect(hp(c.who)).toBe(w.bodies.maxHp[c.who]);
    for (let n = 0; n < 12; n++) { hits(w, a.k, 0, 0, 0, 0, 0, 1); run(w, 1); }
    run(w, 3); expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.ash);
  });
  it('freeze from Cold once soaked, are dragged, break for good from a rock, and thaw from Fire', () => {
    const w = walking(), [a, b] = ring(w), step1 = (): number => { const y = formNow(w, FORM.ring)!.y; run(w, 1); return formNow(w, FORM.ring)!.y - y; }, pace = step1();
    hits(w, a.k, 0, 0, 0, 1); run(w, 2); expect(doorNow(w, a.k)!.frozen).toBe(false);
    for (const d of [a, b]) hits(w, d.k, 0, 1);
    run(w, 2); for (const d of [a, b]) hits(w, d.k, 0, 0, 0, 1);
    run(w, 2); expect(doorNow(w, a.k)!.frozen).toBe(true); expect(step1()).toBeCloseTo(pace * (1 - DOORS.drags / 3), 5);
    hits(w, a.k, 0, 0, 1); hits(w, b.k, 1); run(w, 2);
    expect(doorNow(w, a.k)!.is).toBe(DOOR_IS.ash); expect(doorNow(w, b.k)).toMatchObject({ is: DOOR_IS.up, frozen: false, burnt: 0 });
  });
  it('take real spells: a rock knocks one flat, a spray of Fire lights one, a bolt of Arcane does nothing and hurts nobody behind it', () => {
    const cast = (runes: number[], hold: number): World => {
      const w = walking(), f = formNow(w, FORM.ring)!;
      devRefillRunes(w, 0); put(w, f.x, f.y + 8);
      const aim = { aimX: 0, aimY: -120 };
      step(w, [quantize({ ...NO_INPUT, ...aim, press0: runes[0], press1: runes[1] ?? 0 })]);
      for (let n = 0; n < hold; n++) step(w, [quantize({ ...NO_INPUT, ...aim, buttons: BTN.force })]);
      for (let n = 0; n < 40; n++) step(w, [quantize({ ...NO_INPUT, ...aim })]);
      return w;
    };
    expect(ring(cast([EL.earth], 2)).filter((d) => d.is === DOOR_IS.flat).length).toBe(1);
    expect(ring(cast([EL.fire], 70)).filter((d) => d.burnt).length).toBeGreaterThan(0);
    const w = cast([EL.arcane], 60);
    expect(ring(w).every((d) => d.is === DOOR_IS.up && !d.burnt && d.who >= 0 && w.bodies.hp[d.who] === w.bodies.maxHp[d.who])).toBe(true);
    expect(oathNow(w)!.hp).toBe(1);
  });
  it('burn whoever a burning one is pushed against', () => {
    const w = walking(), front = ring(w)[0], out = (u: number) => (): void => { const d = doorNow(w, front.k)!, a = d.face * 2 * Math.PI; put(w, d.x + Math.cos(a) * u, d.y + Math.sin(a) * u); };
    run(w, 5, out(1)); expect(w.bodies.burn[0]).toBe(0);
    hits(w, front.k, 1); run(w, 8, out(0.7));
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

describe("the king's ring", () => {
  it('has six doors for one wizard and nine for four, on a circle with gaps between them, all round open ground', () => {
    expect([1, 2, 3, 4].map((n) => ring(walking(n)).length)).toEqual([6, 7, 8, 9]);
    const w = walking(4), f = formNow(w, FORM.ring)!, all = ring(w), b = w.bodies, k = oathNow(w)!.king;
    for (const [n, d] of all.entries()) { const o = all[(n + 1) % all.length]; expect(Math.hypot(d.x - f.x, d.y - f.y)).toBeGreaterThan(4.3); expect(Math.hypot(d.x - o.x, d.y - o.y) - DOORS.wide).toBeGreaterThan(b.r[0] * 2 + 0.1); expect(Math.hypot(d.x - b.x[k], d.y - b.y[k]) - b.r[k]).toBeGreaterThan(1.5); }
  });
  it('turns slowly as it walks, so that the gaps come round', () => {
    const w = walking(), a = formNow(w, FORM.ring)!.a; run(w, T(OATH.round / 6), () => put(w, 0, oathSite(w).mid.y + 24));
    expect((formNow(w, FORM.ring)!.a - a + 1) % 1).toBeCloseTo(1 / 6, 2);
  });
  it('is shoved back at the way out, and walks again', () => {
    const w = walking();
    let far = 0;
    for (let n = 0; n < T(40) && !oathNow(w)!.shoved; n++) { put(w, 0, oathSite(w).mid.y + 24); run(w, 1); far = formNow(w, FORM.ring)!.y; }
    expect(oathNow(w)!.shoved).toBe(1);
    run(w, T(OATH.shove.takes) + 5, () => put(w, 0, oathSite(w).mid.y + 24));
    expect(far - formNow(w, FORM.ring)!.y).toBeCloseTo(OATH.shove.far + 2 * OATH.shove.each, 0);
    expect(oathNow(w)!.dazed).toBe(true);
  });
  it('falls open with half its doors gone, he can be hurt, and new doors close it', () => {
    const w = walking(), king = oathNow(w)!.king, b = w.bodies;
        for (const d of ring(w).slice(0, 3)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) + 4, () => put(w, 0, oathSite(w).mid.y + 24));
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.open);
    b.hp[king] -= 50; run(w, 2); expect(oathNow(w)!.hp).toBeCloseTo(1 - 50 / ARCHETYPES[ARCH.king].hp, 5);
    run(w, T(OATH.open), () => put(w, 0, oathSite(w).mid.y + 24)); expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks); expect(oathNow(w)!.doors).toBe(6);
    // no more than a third in the round, and then everything stands still for the horn
    for (const d of ring(w).slice(0, 3)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) + 4, () => put(w, 0, oathSite(w).mid.y + 24)); b.hp[king] = 1; run(w, 2, () => {});
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.won); expect(oathNow(w)!.hp).toBeCloseTo(2 / 3, 5); expect(moment(w)?.name).toBe('horn');
  });
  it('starts over with new doors when they walk away, and his wounds stay', () => {
    const w = walking(); w.oath!.at[0] *= 0.8;
    hits(w, ring(w)[0].k, 1);
    run(w, T(OATH.away) + 5, () => put(w, 0, 48));
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.waits); expect(oathNow(w)!.hp).toBeCloseTo(0.8, 5); expect(ring(w)).toEqual([]);
  });
  it('stands still for the horn however far Yrsa is, and in a match that has seen it he says it all the same', () => {
    const w = walking(), away = (): [number, number] => { const f = formNow(w, FORM.ring); return [f?.x ?? 0, oathSite(w).mid.y - oathSite(w).r + 1]; };
    // (the wizard behind the square, further from her than a moment allows)
    wins(w, away); const o = oathNow(w)!, b = w.bodies;
    expect(Math.hypot(b.x[0] - b.x[o.yrsa], b.y[0] - b.y[o.yrsa])).toBeGreaterThan(34); expect(moment(w)?.name).toBe('horn');
    const again = walking(); const [slot, bit] = seenAt(MOMENTS.horn.id); again.moment!.n[slot] |= bit; wins(again, () => [0, oathSite(again).mid.y + 12]);
    expect(moment(again)).toBeUndefined(); expect(hornNow(again)).toBeGreaterThanOrEqual(0);
    const said = new Set<string>(); run(again, T(7), () => { const l = oathLine(again); if (l) said.add(`${l.who}: ${l.text}`); });
    expect([...said]).toEqual(['King Sverre: You swore to me first.', 'Yrsa: We did. Then we got to know you.']);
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
    run(w, T(OATH.through.takes) - 5, stay); expect(formNow(w, FORM.ring)!.y).toBeGreaterThan(oathSite(w).mid.y + oathSite(w).r);
    run(w, T(OATH.forms) + 20, stay); expect(oathNow(w)).toMatchObject({ phase: OATH_PHASE.walks, doors: 6, hp: 0.8, kneels: [false, false, false] });
  });
  it('gives them their breath back when it falls open', () => {
    const w = walking(), stay = (): void => put(w, 0, oathSite(w).mid.y - 20);
    while (!oathNow(w)!.kneels.some(Boolean)) run(w, 1, stay);
    for (const d of ring(w).slice(0, 3)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) + 4, stay); expect(oathNow(w)!.phase).toBe(OATH_PHASE.open); expect(oathNow(w)!.kneels.some(Boolean)).toBe(false);
  });
  it('never catches: random parties and random walls hold it no longer than it takes to heave one over', () => {
    // (fifty longer ones: npm run probe -- tools/oath-walk.probe.ts)
    const all = [3, 5, 8, 10].map((seed) => walkAbout(seed, 12));
    expect(all.flatMap((a) => a.odd)).toEqual([]);
    expect(Math.max(...all.map((a) => a.stuck))).toBeLessThan(3); expect(Math.min(...all.map((a) => a.walked))).toBeGreaterThan(3);
  });
});

describe('how he fights', () => {
  /** Seat 0 kept `u` from the ring's middle, on the side the king is not. */
  const at = (w: World, u: number): void => { const f = formNow(w, FORM.ring)!; put(w, f.x, f.y + u); };
  const until = (w: World, ticks: number, each: () => void, ok: () => boolean): number => { for (let n = 0; n < ticks; n++) { if (ok()) return n; run(w, 1); each(); } return ok() ? ticks : -1; };
  const hitsOn = (w: World): number => w.events.reduce((n, e) => n + (e.kind === 'hit' && e.who === 0 ? e.amount ?? 0 : 0), 0);

  it('brings his sword down over the doors on whoever is close before them, after a wind-up', () => {
    const w = walking(); let lost = 0, first = -1;
    until(w, T(8), () => { const h = hitsOn(w), k = kingNow(w)!; if (first < 0 && k.move === MOVE.over) first = w.clock[0]; if (k.move === MOVE.over && k.struck && h) lost = h; at(w, 6.4); }, () => lost > 0);
    expect(lost).toBe(SWORD.over.hurts); expect(w.clock[0] - first).toBeGreaterThanOrEqual(T(SWORD.over.winds) - 1);
  });
  it('turns on whoever is inside at once: about a second, and harder than a fork; and the forks point inwards', () => {
    const w = walking(2), away = (): void => { const f = formNow(w, FORM.ring)!; put(w, f.x, f.y + 6.2, 1); };
    away(); run(w, 30, away); at(w, 0); w.bodies.x[0] += 2.4; run(w, 1, away);
    expect(insideRing(w, 0)).toBe(true); const from = w.clock[0], was = w.bodies.hp[0];
    let outside = 0; const n = until(w, T(2), () => { away(); outside += w.events.filter((e) => e.kind === 'hit' && e.who === 1).length; }, () => kingNow(w)!.move === MOVE.round && kingNow(w)!.struck);
    expect(n).toBeGreaterThan(0); expect((w.clock[0] - from) / 60).toBeGreaterThan(0.8); expect((w.clock[0] - from) / 60).toBeLessThan(1.15);
    expect(was - w.bodies.hp[0]).toBeGreaterThanOrEqual(SWORD.round.hurts); expect(SWORD.round.hurts).toBeGreaterThan(DOORS.forks.hurts * 2); expect(SWORD.round.winds).toBeLessThan(SWORD.over.winds);
    expect(formNow(w, FORM.ring)!.inward).toBe(true); expect(outside).toBe(0);
  });
  it('is hurt a little through a gap, more from inside, and wholly once his ring is broken', () => {
    const w = walking(), king = oathNow(w)!.king, share = (): number => w.mode.share!(w, king, 0);
    at(w, 9); expect(share()).toBe(OATH.takes.gap); at(w, 2.4); expect(share()).toBe(OATH.takes.inside);
    for (const d of ring(w).slice(0, 3)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) + 4, () => at(w, 12)); expect(oathNow(w)!.phase).toBe(OATH_PHASE.open); expect(share()).toBe(1);
    expect(OATH.takes.gap).toBeLessThan(OATH.takes.inside); expect(OATH.takes.inside).toBeLessThan(1);
  });
  it('comes for them half as fast at half the pace (BODY.pace)', () => {
    const goes = (pace: number): number => {
      const w = walking(), king = oathNow(w)!.king, by = oathSite(w).mid;
      for (const d of ring(w).slice(0, 3)) hits(w, d.k, 1);
      run(w, T(DOORS.burns) + 4, () => at(w, 12)); findTunable('body.pace')!.set(pace);
      let most = 0, x = w.bodies.x[king], y = w.bodies.y[king];
      run(w, T(OATH.open) - 10, () => { put(w, by.x + 12, by.y); most = Math.max(most, Math.hypot(w.bodies.x[king] - x, w.bodies.y[king] - y)); x = w.bodies.x[king]; y = w.bodies.y[king]; });
      resetTuning(); return most;
    };
    expect(goes(0.5) / goes(1)).toBeCloseTo(0.5, 2);
  });

  it('comes for them himself once it is broken, and his ring forms round him where he is', () => {
    const w = walking(), king = oathNow(w)!.king; let blows = 0;
    for (const d of ring(w).slice(0, 3)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) + 4, () => at(w, 12)); const x = w.bodies.x[king];
    const by = oathSite(w).mid; run(w, T(OATH.open) - 10, () => { put(w, by.x + 12, by.y); if (kingNow(w)!.struck) blows++; });
    expect(w.bodies.x[king] - x).toBeGreaterThan(5); expect(blows).toBeGreaterThan(1);
    run(w, 30, () => put(w, by.x + 12, by.y)); const f = formNow(w, FORM.ring)!; expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks); expect(Math.hypot(w.bodies.x[king] - f.x, w.bodies.y[king] - f.y)).toBeLessThan(2.2);
  });
  it('calls hands under whoever is far off: standing there hurts and holds, moving on or a blink lets go, and nothing holds a Bulldozer', () => {
    const called = (): World => { const w = walking(); until(w, T(12), () => at(w, 11), () => kingNow(w)!.hands.length > 0); expect(kingNow(w)!.hands.length).toBe(1); return w; };
    const stays = called(), spot = kingNow(stays)!.hands[0], hold = (): void => { stays.bodies.x[0] = spot.x; stays.bodies.y[0] = spot.y; };
    hold(); run(stays, T(HANDS.bursts) + 1, () => { if (!stays.bodies.root[0]) hold(); }); expect(stays.bodies.hp[0]).toBe(100 - HANDS.hurts); expect(stays.bodies.root[0]).toBeGreaterThan(30);
    const back = snapshot(stays); run(stays, 20); expect(stays.bodies.root[0]).toBeGreaterThan(0);
    restore(stays, back); stays.bodies.x[0] += 3; run(stays, 2); expect(stays.bodies.root[0]).toBe(0);
    const goes = called(), to = kingNow(goes)!.hands[0]; run(goes, T(HANDS.bursts) + 2, () => { goes.bodies.x[0] = to.x + 2.4; goes.bodies.y[0] = to.y; }); expect(goes.bodies.hp[0]).toBe(100); expect(goes.bodies.root[0]).toBe(0);
    // Sigil + Earth on yourself: hurt, and not held
    const dozes = called(), h = kingNow(dozes)!.hands[0], b = dozes.bodies, s = dozes.seats; s.aura[0] = 1; s.auraEls[EL.earth - 1] = 1;
    run(dozes, T(HANDS.bursts) + 2, () => { b.x[0] = h.x; b.y[0] = h.y; s.aura[0] = 1; }); expect(b.root[0]).toBe(0);
  });
  it('never leaves anybody stuck: blinked in and out, down inside as the ring walks on, or in there as it breaks', () => {
    const blinks = (w: World, x: number, y: number): void => { for (let n = 0; n < 5; n++) step(w, [quantize({ ...NO_INPUT, aimX: (x - w.bodies.x[0]) * 32, aimY: (y - w.bodies.y[0]) * 32, press0: n ? 0 : EL.shield, buttons: n > 1 ? BTN.force : 0 })]); };
    const w = walking(), b = w.bodies, k = oathNow(w)!.king; w.seats.conc[0] = 100; at(w, 9);
    const f = formNow(w, FORM.ring)!; blinks(w, b.x[k], b.y[k]); expect(insideRing(w, 0)).toBe(true); expect(Math.hypot(b.x[0] - b.x[k], b.y[0] - b.y[k])).toBeGreaterThanOrEqual(b.r[0] + b.r[k] - 0.05);
    run(w, 20); blinks(w, f.x, f.y + 11); expect(insideRing(w, 0)).toBe(false); expect(Math.hypot(b.x[0] - f.x, b.y[0] - f.y)).toBeGreaterThan(6);
    // whichever way they walk from in there, they come out between two doors before long
    expect(Math.max(...[0.1, 0.35, 0.6, 0.85].map((way, n) => walksOff(3, n * 0.3, 2.6, way)))).toBeLessThan(6);
    // one who is down is left behind
    const left = walking(2); let n = 0; at(left, 2); const lie = (): void => { left.bodies.downed[0] = 1; left.bodies.hp[0] = -20; put(left, 0, oathSite(left).mid.y + 20, 1); }; lie(); const [x, y] = [left.bodies.x[0], left.bodies.y[0]];
    for (; n < T(8) && Math.hypot(left.bodies.x[0] - formNow(left, FORM.ring)!.x, left.bodies.y[0] - formNow(left, FORM.ring)!.y) < 5.5; n++) run(left, 1, lie);
    expect(n).toBeLessThan(T(8)); expect(Math.hypot(left.bodies.x[0] - x, left.bodies.y[0] - y)).toBeLessThan(1);
    // the ring breaks, and the round is won, with somebody in it
    const breaks = walking(), K = oathNow(breaks)!.king; for (const d of ring(breaks).slice(0, 3)) hits(breaks, d.k, 1);
    run(breaks, T(DOORS.burns) + 4, () => at(breaks, 2.6)); expect(oathNow(breaks)!.phase).toBe(OATH_PHASE.open);
    breaks.bodies.hp[K] = 1; run(breaks, 2, () => {}); expect(moment(breaks)?.name).toBe('horn'); run(breaks, T(6)); expect(moment(breaks)).toBeUndefined();
  });
});

describe('the king, once his ring is broken', () => {
  /** It has just broken, with the wizards where `at` has them. */
  const breaks = (w: World, each: () => void): number => { for (const d of ring(w).slice(0, 4)) hits(w, d.k, 1); for (let n = 0; n < T(DOORS.burns) + 4 && oathNow(w)!.phase !== OATH_PHASE.open; n++) run(w, 1, each); expect(oathNow(w)!.phase).toBe(OATH_PHASE.open); return oathNow(w)!.king; };
  it('has his blow taken by a wall for both of the two behind it', () => {
    const w = walking(2), b = w.bodies, far = (): void => { put(w, 0, oathSite(w).mid.y + 20, 0); put(w, 2, oathSite(w).mid.y + 20, 1); }, king = breaks(w, far);
    let struck = false, k = -1;
    for (let n = 0; n < T(4) && !struck; n++) {
      const x = b.x[king], y = b.y[king];
      for (const s of [0, 1]) put(w, x + (s ? 0.45 : -0.45), y + 2.4, s);
      if (k >= 0) w.walls.type[k] = WALL.none;
      k = wall(w, x - 1.5, y + 1.5, x + 1.5, y + 1.5); run(w, 1); struck = kingNow(w)!.struck;
    }
    expect(struck).toBe(true); expect([b.hp[0], b.hp[1]]).toEqual([b.maxHp[0], b.maxHp[1]]); expect(w.walls.type[k]).toBe(WALL.none);
  });
  it('reaches somebody at the very rim of the hollow, and is back when the new doors close, never at a jump', () => {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0.8, -0.6], [0, -1]]) { // (the last is behind the barrow's wall, which he doesn't go through)
      const w = walking(), b = w.bodies, { mid, r } = oathSite(w), l = Math.hypot(dx, dy), rim = (): void => put(w, mid.x + (dx / l) * (r - 0.7), mid.y + (dy / l) * (r - 0.7)), king = breaks(w, rim);
      let hurt = 0, most = 0, x = b.x[king], y = b.y[king];
      for (let n = 0; n < T(OATH.open) + 4; n++) { rim(); step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); if (kingNow(w)!.struck && b.hp[0] < b.maxHp[0]) hurt++; most = Math.max(most, Math.hypot(b.x[king] - x, b.y[king] - y)); x = b.x[king]; y = b.y[king]; }
      if (dx) expect(hurt, `${dx},${dy}`).toBeGreaterThan(0); expect(most * 60).toBeLessThan(SWORD.comes * 2 + 0.1); expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks);
    }
  });
  it('is broken as well on his way out, once he is past Yrsa', () => {
    const w = walking(), b = w.bodies, far = (): void => put(w, 0, oathSite(w).mid.y + 20);
    for (const d of ring(w).slice(0, 4)) hits(w, d.k, 1);
    run(w, T(DOORS.burns) - T(2), far); w.oath!.state[0] = OATH_PHASE.through; w.oath!.state[1] = 0; run(w, T(1), far); expect(oathNow(w)!.phase).toBe(OATH_PHASE.through);
    run(w, T(1) + 4, far); expect(oathNow(w)!.phase).toBe(OATH_PHASE.open);
    const king = oathNow(w)!.king; let x = b.x[king], y = b.y[king], most = 0;
    run(w, T(OATH.open) + 2, () => { far(); most = Math.max(most, Math.hypot(b.x[king] - x, b.y[king] - y)); x = b.x[king]; y = b.y[king]; });
    expect(most * 60).toBeLessThan(SWORD.comes * 2 + 0.1); expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks);
  });
  it('reels first, and stays near the middle of a ring that is held, so that his sword is clear of the doors', () => {
    const w = walking(), b = w.bodies, near = (): void => put(w, b.x[oathNow(w)!.king] + 3, b.y[oathNow(w)!.king]), king = breaks(w, near), x = b.x[king], y = b.y[king];
    run(w, T(OATH.reels) - 2, near); expect(Math.hypot(b.x[king] - x, b.y[king] - y)).toBe(0); expect(kingNow(w)!.move).toBe(MOVE.none);
    run(w, T(1.5), near); expect(kingNow(w)!.move).not.toBe(MOVE.none);
    const held = walking(), at = (v: World, u: number): void => { const f = formNow(v, FORM.ring)!; put(v, f.x + u, f.y); }, off = (): number => Math.hypot(kingNow(held)!.x, kingNow(held)!.y); run(held, T(2), () => at(held, 9)); expect(off()).toBeGreaterThan(1.5);
    run(held, T(0.9), () => { at(held, 9); held.oath!.state[5] = 5; }); expect(off()).toBeLessThan(OATH.packed + 0.1);
  });
  it('leaves no hands behind when the round starts over, and counts only those who are there', () => {
    const w = room('king', 3); w.oath!.sword.fill(7); w.oath!.swordAt.fill(3); w.bodies.root[0] = 50; w.wilds!.idle[2] = 1e6;
    setOath(w, oathSite(w), 2, false);
    expect(kingNow(w)!.hands).toEqual([]); expect(kingNow(w)!.move).toBe(MOVE.none); expect(w.bodies.root[0]).toBe(0);
    expect(oathNow(w)!.hp).toBe(1); expect(w.oath!.at[1]).toBeCloseTo(ARCHETYPES[ARCH.king].hp * OATH.party[1]);
  });
  it('is not to be had from the Tools panel, nor is a door', () => {
    expect([ARCH.king, ARCH.door, ARCH.swarmer].map((a) => !!ARCHETYPES[a].staged)).toEqual([true, true, false]);
  });
});

describe('the oath, and what is cast on her knights', () => {
  it('a ward or a Haste meant for one of them stays on the wizard: nothing hurts them, so they are no soldiers who fight beside you (Yrsa: oath-help.test.ts)', () => {
    for (const [name, second] of [['ward', 0], ['haste', EL.life]] as const) {
      const w = walking(), b = w.bodies, now = oathNow(w)!;
      for (const i of now.allies.slice(1)) {
        const by = (over = {}): void => { put(w, b.x[i] + 4, b.y[i] + 4); step(w, [quantize({ ...NO_INPUT, aimX: (b.x[i] - b.x[0]) * 32, aimY: (b.y[i] - b.y[0]) * 32, ...over }), NO_INPUT, NO_INPUT, NO_INPUT]); };
        expect(fightsBeside(w, i)).toBe(false); by(); expect(selfTarget(w, 0)).toBe(0);
        by({ press0: name === 'ward' ? EL.shield : EL.sigil }); if (second) by({ press0: second }); by({ buttons: BTN.self }); for (let n = 0; n < 40; n++) by();
        expect([wearPlace(w, i), wardsOn(w, i).length, aurasOn(w, i).length]).toEqual([-1, 0, 0]);
      }
      expect(wardsOn(w, 0).length + aurasOn(w, 0).length, name).toBeGreaterThan(0);
    }
  });
});

describe('the oath, played', () => {
  it.each([[1, 11], [2, 12], [4, 13]])('a party of %i takes the bridge and wins the round (seed %i)', (players, seed) => {
    const w = room('start', players, seed), p = party();
    for (let s = 0; s < players; s++) { w.bodies.x[s] += (seed - 12) * 1.5; w.bodies.y[s] += seed - 12; }
    let n = 0;
    for (; n < T(260) && oathNow(w)!.phase !== OATH_PHASE.won; n++) oathOnce(w, p);
    expect(oathNow(w)!.phase).toBe(OATH_PHASE.won); expect(oathNow(w)!.hp).toBeCloseTo(2 / 3, 5); expect(n / 60).toBeGreaterThan(40);
    // and the second follows by itself
    run(w, T(MOMENTS.horn.s + 8)); expect(oathNow(w)!.round).toBe(2); expect(rowPhase(w)).toBe(ROW_PHASE.over);
  }, 60000);
  it('is won alone with any one answer to the doors, none much slower than Fire (eight seeds each: npm run probe -- tools/oath-ways.probe.ts)', () => {
    const takes = (way: Way): number => [1, 2, 3].reduce((sum, seed) => { const w = room('king', 1, seed), p = party(way); while (w.clock[0] < T(150) && oathNow(w)!.phase !== OATH_PHASE.won) oathOnce(w, p); return sum + w.clock[0] / 60; }, 0) / 3;
    const fire = takes('fire'); expect(fire).toBeLessThan(60);
    for (const way of ['earth', 'frost', 'spark'] as const) { const s = takes(way); expect(s, way).toBeGreaterThan(28); expect(s / fire, way).toBeLessThan(1.75); } // (over 16 seeds spark is 1.65: 74 s to 45)
  }, 60000);
  it('is not won from a safe spot: standing far off is no answer, and living inside is a worse one', () => {
    const runs = (style: Style, s: number) => { const w = room('king', 1, 3), p = party(undefined, style); let over = 0, was = 0; while (w.clock[0] < T(s)) { oathOnce(w, p); const now = oathNow(w)!.phase; if (now === OATH_PHASE.waits && was !== now) over++; was = now; } return { p, over, hp: oathNow(w)!.hp }; };
    const still = runs('still', 60); expect(still.p.falls).toBeGreaterThan(0); expect(still.p.harm.hands).toBeGreaterThan(HANDS.hurts * 2); expect(still.hp).toBe(1);
    const inside = runs('inside', 40); expect(inside.over).toBeGreaterThan(1); expect(inside.hp).toBeGreaterThan(2 / 3); expect(inside.p.harm.round).toBeGreaterThan(200);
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
