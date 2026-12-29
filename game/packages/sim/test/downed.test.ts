/** Downed on foot in the battery's fight (#433): friends heal you back from below zero, a won step gets you up, and everyone down starts the step over. */
import { afterEach, describe, expect, it } from 'vitest';
import { ARCH, BSTEP, BTN, EL, KIND, MAX_SEATS, NO_INPUT, SINK, T, WARD, WELL, createWorld, infused, runeMax, spawnEnemy, step, type Room, type World } from '../src';
import { BWAVES } from '../src/battery-waves';
import { siteOf } from '../src/battery';
import { nearest } from '../src/effects';
import { applyHit } from '../src/hit';
import { castStructure } from '../src/structures';
import { compile } from '../src/compile';
import { N_EL } from '../src/elements';

const NONE = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const ticks = (w: World, n: number) => { for (let i = 0; i < n; i++) step(w, NONE); };
const idle = (w: World, s: number) => ticks(w, T(s));
const enemies = (w: World) => { const out: number[] = []; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && !w.yard?.tag[i] && !w.inf?.tag[i] && !w.battery?.raid[i]) out.push(i); return out; };
const clear = (w: World) => { for (const i of enemies(w)) w.bodies.kind[i] = KIND.none; };
const fall = (w: World, s: number) => { w.bodies.hp[s] = 0; };
function take(w: World, s: number, k: number) {
  const [x, y] = siteOf(w.def).circles[k];
  w.bodies.x[s] = x; w.bodies.y[s] = y;
  step(w, NONE.map((n, i) => (i === s ? { ...n, buttons: BTN.use } : n)));
  step(w, NONE);
}
/** Beat 7: on foot, the enemies coming for you. */
function hands(w: World) {
  w.enc.state[0] = 1; w.enc.state[1] = BSTEP.breath; w.enc.state[2] = 1;
  for (let t = 0; t < T(10) && !infused(w); t++) step(w, NONE);
  expect([w.enc.state[1], infused(w)]).toEqual([BSTEP.hands, true]);
}
const WORLDS: [Room, string | undefined][] = [['battery', undefined], ['opening', 'battery']];

describe.each(WORLDS)('downed in the battery\'s fight, in %s', (room, checkpoint) => {
  const world = (n: number) => createWorld(1, n, { room, checkpoint });

  it.each(['battery', 'battery-well-failing', 'battery-repair'])('alone, from checkpoint %s, you are never stuck', (id) => {
    const w = createWorld(1, 1, { room, checkpoint: room === 'opening' ? id : id.replace(/^battery-?/, '') || 'start' });
    idle(w, 5);
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 0.5);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBeCloseTo(w.bodies.maxHp[0] * (id === 'battery-repair' ? 1 : SINK.aloneHp), 6); // nobody goes down at the repair
  });

  it('everyone down on foot: the attackers go, you get up refilled, and the step comes again from its first group', () => {
    const w = world(2);
    idle(w, 1); hands(w);
    idle(w, 1);
    expect(enemies(w).length).toBeGreaterThan(0);
    w.seats.runes.fill(0);
    fall(w, 0); fall(w, 1);
    idle(w, BWAVES.restartAfter - 0.2);
    expect(w.bodies.downed[0] && w.bodies.downed[1]).toBe(1);
    idle(w, 0.3);
    for (const s of [0, 1]) {
      expect(w.bodies.downed[s]).toBe(0);
      expect(w.bodies.hp[s]).toBe(w.bodies.maxHp[s]);
      expect(w.seats.runes[s * w.seats.runes.length / MAX_SEATS + EL.fire - 1]).toBeCloseTo(runeMax(w, s, EL.fire), 6);
    }
    expect(enemies(w)).toHaveLength(0);
    idle(w, WELL.through + 3);
    expect(w.enc.state[1]).toBe(BSTEP.hands);
    expect(w.enc.state[3]).toBe(0);
    expect(enemies(w).length).toBeGreaterThan(0);
    // and it can still be won
    for (let k = 0; k < 40 && w.enc.state[1] === BSTEP.hands; k++) { clear(w); w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.hp[1] = w.bodies.maxHp[1]; idle(w, 0.5); }
    expect(w.enc.state[1]).toBe(BSTEP.after);
  });

  it.each([['spray', ARCH.swarmer], ['place', ARCH.caster], ['brute', ARCH.brute], ['free', ARCH.swarmer]] as const)('everyone down during %s: its group comes again once a defence is taken', (name, arch) => {
    const w = world(1), s = BSTEP[name];
    idle(w, 1); take(w, 0, 1);
    clear(w); w.enc.state[1] = s - 1;
    idle(w, BWAVES.pause + 1.5);
    expect(w.enc.state[1]).toBe(s);
    const place = w.enc.state[3];
    expect(enemies(w).length + w.enc.left[1]).toBeGreaterThan(0);
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]); // step away
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 0.2);
    // twice over, with nothing sent in between, changes nothing
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 0.2);
    expect(enemies(w)).toHaveLength(0);
    take(w, 0, 1);
    expect(w.enc.state[1]).toBe(s); // at once, so its own prompt shows, not the last lesson's
    idle(w, 1.5);
    expect(w.enc.state[1]).toBe(s);
    expect(w.enc.state[3]).toBe(place);
    expect(enemies(w).map((i) => w.bodies.arch[i])).toContain(arch);
  });

  /** Two on foot with nothing coming, the second about to fall 6 u from the first, who is `busy` (moving, so a player is there). */
  const pair = () => {
    const w = world(2);
    idle(w, 1); hands(w); clear(w); w.enc.left.fill(0); w.enc.state[2] = T(60);
    w.bodies.x[1] = w.bodies.x[0] + 6; w.bodies.y[1] = w.bodies.y[0];
    return w;
  };
  const busy = (over: object = {}) => [{ ...NO_INPUT, aimX: 1, ...over }, { ...NO_INPUT, aimX: 1 }, NO_INPUT, NO_INPUT];
  const run = (w: World, s: number, input = busy()) => { for (let i = 0; i < T(s); i++) { w.enc.state[2] = T(60); step(w, input); } };
  const heal = (w: World, t: number, hp: number) => { const els = new Uint8Array(N_EL); els[EL.life - 1] = 1; applyHit(w, t, els, 0, { scale: hp / 14, heal: true, scald: false, freeze: false, source: 0, dirX: 1, dirY: 0, push: 0 }); };

  // Sinking is a knob, 0 in the game: these set a rate of their own.
  const RATE = SINK.rate, sinks = () => { SINK.rate = 0.05; };
  afterEach(() => { SINK.rate = RATE; });

  it('you lose no life while you lie there, and a friend can still get you up after a minute', () => {
    const w = pair(), max = w.bodies.maxHp[1];
    fall(w, 1); step(w, busy()); step(w, busy());
    const hp = w.bodies.hp[1];
    run(w, 60);
    expect([w.bodies.hp[1], w.bodies.downed[1], w.battery!.out[1]]).toEqual([hp, 1, 0]);
    heal(w, 1, 2 * max); step(w, busy());
    expect(w.bodies.downed[1]).toBe(0);
  });

  it('you fall to below zero, sink, and are out at the floor: healing no longer reaches you', () => {
    sinks();
    const w = pair(), max = w.bodies.maxHp[1];
    fall(w, 1); step(w, busy()); step(w, busy());
    expect(w.bodies.hp[1]).toBeCloseTo(-SINK.start * max, 0);
    run(w, SINK.held + 4);
    expect(w.bodies.hp[1] / max).toBeCloseTo(-SINK.start - 4 * SINK.rate, 1);
    run(w, (SINK.floor - SINK.start) / SINK.rate);
    expect(w.bodies.hp[1]).toBeCloseTo(-SINK.floor * max, 6);
    heal(w, 1, 2 * max); run(w, 0.2);
    expect(w.bodies.downed[1]).toBe(1);
  });

  it('healed back what you owe, you stand; less is kept, harm is not, and the next fall is deeper', () => {
    const w = pair(), max = w.bodies.maxHp[1];
    fall(w, 1); step(w, busy()); step(w, busy());
    heal(w, 1, 0.4 * max); step(w, busy());
    expect(w.bodies.hp[1]).toBeCloseTo((0.4 - SINK.start) * max, 0);
    w.bodies.hp[1] -= 30; step(w, busy());
    expect(w.bodies.hp[1]).toBeCloseTo((0.4 - SINK.start) * max, 0);
    heal(w, 1, 0.25 * max); step(w, busy());
    expect(w.bodies.downed[1]).toBe(0);
    expect(w.bodies.hp[1]).toBeCloseTo(SINK.upHp * max, 6);
    fall(w, 1); step(w, busy()); step(w, busy());
    expect(w.bodies.hp[1]).toBeCloseTo(-(SINK.start + SINK.deeper) * max, 0);
  });

  it('knockdown stops walking immediately but still allows knockback', () => {
    const w = pair(), b = w.bodies, walk = busy();
    walk[1] = { ...NO_INPUT, moveX: 127 };
    step(w, walk);
    expect(b.vx[1]).toBeGreaterThan(0);
    const x = b.x[1], y = b.y[1];
    b.down[1] = 2;
    b.ky[1] = 1;
    step(w, walk);
    expect(b.x[1]).toBe(x);
    expect(b.y[1]).toBeGreaterThan(y);
    step(w, walk);
    expect(b.x[1]).toBe(x);
    step(w, walk);
    expect(b.x[1]).toBeGreaterThan(x);
  });

  it('you cannot walk or self-cast until a friend gets you up with a Life beam', () => {
    const w = pair(), b = w.bodies;
    w.seats.runes[EL.life - 1] = 2;
    fall(w, 1); step(w, busy()); step(w, busy());
    const x = b.x[1], walk = busy();
    walk[1] = { ...NO_INPUT, aimX: 1, moveX: 127, press0: EL.life, buttons: BTN.self };
    run(w, 1, walk);
    expect(b.x[1]).toBe(x);
    expect(b.downed[1]).toBe(1);
    step(w, busy({ press0: EL.life, aimX: 60 }));
    let t = 0;
    for (; t < T(12) && b.downed[1]; t++) step(w, busy({ aimX: 60, buttons: BTN.force }));
    expect(b.downed[1]).toBe(0);
    const revivedX = b.x[1];
    step(w, walk);
    expect(b.x[1]).toBeGreaterThan(revivedX);
  });

  it('alone, the first fall gets you back up and throws the enemies back; the second starts the step over', () => {
    const w = world(1), b = w.bodies;
    idle(w, 1); hands(w); clear(w); w.enc.left.fill(0); w.enc.state[2] = T(60);
    fall(w, 0); ticks(w, 2);
    const g = spawnEnemy(w, ARCH.swarmer, b.x[0] + 1.2, b.y[0], {});
    w.enc.state[2] = T(60);
    idle(w, SINK.aloneAfter - 0.2);
    expect(b.downed[0]).toBe(1);
    b.x[g] = b.x[0] + 1.2; b.y[g] = b.y[0];
    for (let i = 0; i < 60 && b.downed[0]; i++) ticks(w, 1);
    expect(b.hp[0]).toBeCloseTo(b.maxHp[0] * SINK.aloneHp, 6);
    ticks(w, 15);
    expect(b.x[g] - b.x[0]).toBeGreaterThan(2.2);
    fall(w, 0); idle(w, BWAVES.restartAfter + 0.2);
    expect(b.downed[0]).toBe(0);
    expect(b.hp[0]).toBe(b.maxHp[0]);
    expect(b.kind[g]).toBe(KIND.none);
  });

  it('a friend whose player has left doesn\'t keep you lying there', () => {
    const w = pair();
    run(w, SINK.awayAfter + 0.5, [NO_INPUT, { ...NO_INPUT, aimX: 1 }, NO_INPUT, NO_INPUT]);
    fall(w, 1); run(w, SINK.aloneAfter + 0.3, [NO_INPUT, { ...NO_INPUT, aimX: 1 }, NO_INPUT, NO_INPUT]);
    expect(w.bodies.downed[1]).toBe(0);
  });

  it.each([3, 12.5])('a friend who leaves %s s after you fall doesn\'t leave you stuck', (after) => {
    const w = pair(), gone = [NO_INPUT, { ...NO_INPUT, aimX: 1 }, NO_INPUT, NO_INPUT];
    fall(w, 1); run(w, after); expect(w.bodies.downed[1]).toBe(1);
    let t = 0;
    for (; t < T(30) && w.bodies.downed[1]; t++) step(w, gone);
    expect(w.bodies.downed[1]).toBe(0);
  });

  it('a won step forgets your falls: alone you rise again in the next', () => {
    const w = world(1);
    idle(w, 1); take(w, 0, 1); step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
    fall(w, 0); idle(w, SINK.aloneAfter + 0.2);
    expect(w.battery!.falls[0]).toBe(1);
    take(w, 0, 1);
    const s = w.enc.state[1];
    for (let k = 0; k < 40 && w.enc.state[1] === s; k++) { clear(w); idle(w, 0.25); }
    expect(w.enc.state[1]).toBe(s + 1);
    expect(w.battery!.falls[0]).toBe(0);
  });

  it('going down ends a Life ward, so you fall no deeper for the health it added', () => {
    const w = pair(), b = w.bodies, s = w.seats, max = b.maxHp[1];
    s.ward[1] = WARD.ward; s.wardBy[1] = -1; s.wardEls[N_EL + EL.life - 1] = 2; // (nobody has Concentration to hold it with here)
    run(w, 0.1);
    expect(b.maxHp[1]).toBeGreaterThan(max);
    fall(w, 1); step(w, busy()); step(w, busy());
    expect([s.ward[1], b.maxHp[1]]).toEqual([WARD.none, max]);
    expect(b.hp[1]).toBeCloseTo(-SINK.start * max, 0);
  });

  it('a Life ward cast on somebody down waits: it heals nobody up', () => {
    const w = pair(), b = w.bodies, max = b.maxHp[1];
    fall(w, 1); step(w, busy()); step(w, busy());
    const hp = b.hp[1];
    castStructure(w, 0, compile(['shield', 'life'], 'self'), 0, b.x[1], b.y[1], 0, 0, 1);
    expect([w.seats.ward[1], b.hp[1], b.maxHp[1]]).toEqual([WARD.ward, hp, max]);
  });

  it('nothing heals or picks whoever is out', () => {
    sinks();
    const w = pair(), b = w.bodies, max = b.maxHp[1];
    fall(w, 1); step(w, busy()); step(w, busy());
    expect(nearest(w, b.x[0], b.y[0], 20, [0], b.team[0])).toBe(1);
    run(w, 20); expect(w.battery!.out[1]).toBe(1);
    expect(nearest(w, b.x[0], b.y[0], 20, [0], b.team[0])).toBe(-1);
    heal(w, 1, 0.1 * max);
    expect(b.hp[1]).toBeCloseTo(-SINK.floor * max, 6);
  });

  it('downed in a possession circle, you can\'t take its defence', () => {
    const w = world(2);
    idle(w, 1);
    const [x, y] = siteOf(w.def).circles[1];
    w.bodies.x[0] = x; w.bodies.y[0] = y; w.enc.state[0] = 1;
    fall(w, 0); step(w, NONE);
    expect(w.bodies.downed[0]).toBe(1);
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(w.battery!.drive[0]).toBe(-1);
  });

  it('a won step gets the downed up at half health', () => {
    const w = world(2);
    idle(w, 1); take(w, 1, 1);
    w.bodies.x[0] += 6;
    fall(w, 0);
    idle(w, BWAVES.restartAfter + 1);
    expect(w.bodies.downed[0]).toBe(1); // the driver is up, so nothing starts over
    clear(w);
    idle(w, BWAVES.pause + 0.3);
    expect(w.enc.state[1]).toBe(BSTEP.spray);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0] * BWAVES.wonHp);
  });

  it('once the fight is won, nobody stays down', () => {
    const w = world(2);
    idle(w, 1); w.enc.state[0] = 1; w.enc.state[1] = BSTEP.after; clear(w);
    fall(w, 0); idle(w, 0.1);
    expect(w.bodies.downed[0]).toBe(0);
  });
});

it('a restart leaves the drill\'s and the infirmary\'s own bodies alone', () => {
  const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' });
  idle(w, 1);
  const a = spawnEnemy(w, ARCH.sergeant, w.bodies.x[0] + 40, w.bodies.y[0], {}), b = spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 44, w.bodies.y[0], {});
  w.inf!.tag[b] = 1;
  const kinds = () => [w.bodies.kind[a], w.bodies.kind[b]];
  fall(w, 0);
  idle(w, BWAVES.restartAfter + 0.2);
  expect(w.bodies.downed[0]).toBe(0);
  expect(kinds()).toEqual([KIND.enemy, KIND.enemy]);
});
