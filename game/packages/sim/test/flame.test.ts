// The flame room (flame.ts): the well, the crossing under volleys and the burning cart, played with real inputs.
import { describe, expect, it } from 'vitest';
import { AI, BTN, archerShare, CART, EL, EV, FLAME, FLAME_PHASE, FS, FTAG, FW, KIND, MAX_SEATS, MAX_WALLS, N_EL, T, TERRAIN, WALL, glassEnd, glassStopped, hashWorld, joinSeat, paneInWay, restore, snapshot, stamping, step, warnTicks, type World } from '../src';
import { aimAt, botInput, burned, flame, inputs, lit, phase, play, put, type Hands, type Plan } from './flame-play';

const party = (n: number): Hands[] => Array.from({ length: n }, () => ({ t: 0 }));
const bodies = (w: World, tag: number): number[] => Array.from({ length: w.bodies.kind.length }, (_, i) => i).filter((i) => w.bodies.kind[i] !== KIND.none && w.flame!.tag[i] === tag);
/** Plays a party until `until`, at most `s` seconds. */
const until = (w: World, s: number, done: (w: World) => boolean, hands = party(1), o?: Plan): boolean => done(w) || play(w, T(s), hands, done, o) >= 0;
const press = (w: World): void => { step(w, inputs({})); step(w, inputs({ 0: { buttons: BTN.use } })); };
/** The room as the glass stops and the open stretch begins. */
const atStretch = (n = 1): World => { const w = flame(n); until(w, 60, glassStopped, party(n)); return w; };
/** Seat 0 casts with `el` on `button`, aimed (dx, dy) from it. */
const cast = (w: World, el: number, button: number, dx: number, dy: number, ticks = 70): void => {
  for (let t = 0; t < ticks; t++) step(w, inputs({ 0: { ...(t === 0 ? { press0: el } : {}), ...(t > 1 && t < 14 ? { buttons: button } : {}), aimX: dx * 32, aimY: dy * 32 } }));
};
const panes = (w: World): number[] => Array.from({ length: MAX_WALLS }, (_, k) => k).filter((k) => w.walls.type[k] === WALL.barrier && w.walls.owner[k] === 0);

describe('the well', () => {
  it('has to be cleared before X steadies it; then Shield comes and the glass runs west until it stops short', () => {
    const w = flame();
    expect(w.walls.owner[0]).toBe(TERRAIN);
    expect(w.walls.x1[0]).toBe(FLAME.pylons[0]);
    expect(w.party!.pools[EL.shield - 1]).toBe(0);
    put(w, 0, FLAME.well[0], FLAME.well[1] + 1.5);
    press(w);
    expect(phase(w)).toBe(FLAME_PHASE.well);
    for (const i of bodies(w, FTAG.hauler)) w.bodies.kind[i] = KIND.none;
    put(w, 0, FLAME.well[0] + 8, FLAME.well[1]);
    press(w);
    expect(phase(w)).toBe(FLAME_PHASE.well); // out of reach
    put(w, 0, FLAME.well[0], FLAME.well[1] + 1.5);
    press(w);
    expect(phase(w)).toBe(FLAME_PHASE.cart);
    expect(w.party!.pools[EL.shield - 1]).toBeGreaterThan(0);
    for (let t = 0; t < T(5); t++) step(w, inputs({}));
    expect(glassStopped(w)).toBe(true);
    expect(glassEnd(w)).toBe(FLAME.pylons[1]);
    expect(w.walls.x1[1]).toBe(FLAME.pylons[1]);
  });

  it('opens every Shield cast: a ward, a buckler, a pane', () => {
    const w = atStretch();
    put(w, 0, 12, 6);
    cast(w, EL.shield, BTN.self, 0, 0);
    expect(w.seats.ward[0]).toBeGreaterThan(0);
    cast(w, EL.shield, BTN.weapon, 0, -5);
    expect(w.seats.guard[0]).toBeGreaterThan(0);
    cast(w, EL.shield, BTN.area, 0, -5);
    expect(panes(w).length).toBeGreaterThan(0);
  });
});

/** Seat 0 presses Shield at (x1, y1) and drags its pane to (x2, y2). */
const drag = (w: World, x1: number, y1: number, x2: number, y2: number): void => {
  for (let t = 0; t < 40; t++) step(w, inputs({ 0: { ...aimAt(w, 0, ...((t < 6 ? [x1, y1] : [x2, y2]) as [number, number])), ...(t === 0 ? { press0: EL.shield } : {}), ...(t > 1 && t < 14 ? { buttons: BTN.area } : {}) } }));
};

describe('the volleys', () => {
  it('one pane dragged along the whole stretch lasts a steady walk across', () => {
    const w = atStretch();
    put(w, 0, 7, 3.4);
    const hp = w.bodies.hp[0];
    drag(w, 5, 2, FLAME.stretch[0], 2);
    for (let t = 0; t < T(12) && w.bodies.x[0] > FLAME.stretch[0]; t++) step(w, inputs({ 0: { moveX: -127 } }));
    expect(w.bodies.x[0]).toBeLessThanOrEqual(FLAME.stretch[0]);
    expect(w.bodies.hp[0]).toBe(hp);
    expect(w.flame!.state[FS.volleys]).toBeGreaterThan(0);
  });

  it('the last rank of a volley lands 2.5 s or more before the next one is called, the first one too', () => {
    for (const [every, warn] of [[FLAME.firstEvery, FLAME.firstWarn], [FLAME.volleyEvery, FLAME.warn]]) expect(every - warn - FLAME.rankSpan).toBeGreaterThanOrEqual(2.5 - 1e-9);
  });

  it('a volley costs a pane the same whichever end it is drawn from, also one that starts outside the stretch', () => {
    const cost = (x1: number, x2: number): number => {
      const w = atStretch();
      put(w, 0, 0, 5);
      drag(w, x1, 2, x2, 2);
      until(w, 8, (x) => x.flame!.state[FS.volley] === warnTicks(x) - 1, []);
      w.seats.conc[0] = 90;
      step(w, inputs({}));
      return 90 - w.seats.conc[0];
    };
    expect(cost(8, -4)).toBeCloseTo(cost(-4, 8), 3);
    expect(cost(8, -4)).toBeGreaterThan(FLAME.rankDrain - 0.5);
  });

  it('Blink over the ditch: the volleys miss you there, the archers turn on you, and with them dead no more come', () => {
    const w = atStretch();
    put(w, 0, 0, 3);
    cast(w, EL.shield, BTN.force, -2, -11);
    expect(w.bodies.y[0]).toBeLessThan(FLAME.lineY - 6);
    const volleys = w.flame!.state[FS.volleys], archers = bodies(w, FTAG.archer);
    let windup = false;
    until(w, 6, (x) => (windup = archers.some((i) => x.bodies.ai[i] === AI.windup)), []);
    expect(windup).toBe(true);
    expect(w.flame!.state[FS.volleys]).toBe(volleys); // out of the stretch: nobody to loose at
    for (const i of archers) w.bodies.kind[i] = KIND.none;
    put(w, 0, -8, 5);
    for (let t = 0; t < T(6); t++) step(w, inputs({}));
    expect(w.flame!.state[FS.volleys]).toBe(volleys);
    expect(w.bodies.downed[0]).toBe(0);
  });

  it('on the far bank the cart does not throw you back over the ditch', () => {
    const w = atStretch();
    put(w, 0, (CART[0] + CART[1]) / 2, -9);
    step(w, inputs({}));
    expect(w.bodies.y[0]).toBeCloseTo(-9, 0);
  });

  it('a wizard who walks straight across loses about half their health, and one who plants a pane at each shout is not touched', () => {
    const run = (cross: 'walk' | 'pane') => {
      const w = atStretch(), hands = party(1), hp = w.bodies.hp[0];
      let low = hp;
      until(w, 40, (x) => { low = Math.min(low, x.bodies.hp[0]); return !!x.bodies.downed[0] || lit(x); }, hands, { cross });
      return { down: w.bodies.downed[0], lost: hp - low };
    };
    const walk = run('walk');
    expect(walk.down).toBe(0);
    expect(walk.lost / flame(1).bodies.maxHp[0]).toBeGreaterThan(0.45);
    expect(run('pane')).toEqual({ down: 0, lost: 0 });
  });

  it('alone, falling in the open starts the crossing over: you do not get up halfway and walk on', () => {
    const w = atStretch(), hands = party(1);
    // (hurt already: the next arrow puts them down)
    until(w, 40, (x) => { if (!x.bodies.downed[0]) x.bodies.hp[0] = Math.min(x.bodies.hp[0], 1); return !!x.bodies.downed[0]; }, hands, { cross: 'walk' });
    expect(w.bodies.x[0]).toBeLessThan(FLAME.stretch[1]);
    until(w, 10, (x) => !x.bodies.downed[0], hands, { cross: 'walk' });
    expect(w.bodies.x[0]).toBeGreaterThan(FLAME.stretch[1]);
  });

  it('one volley taken in the open does not put a wizard down', () => {
    const w = atStretch();
    put(w, 0, -8, 5); w.bodies.hp[0] = w.bodies.maxHp[0];
    until(w, 5, (x) => x.flame!.state[FS.volley] > warnTicks(x) + T(FLAME.rankSpan), []);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBeLessThan(w.bodies.maxHp[0] * 0.5);
  });

  it('nobody has to stand there to be safe: past either end no volley is called', () => {
    const w = atStretch();
    put(w, 0, FLAME.stretch[1] + 2, 5);
    for (let t = 0; t < T(6); t++) step(w, inputs({}));
    expect(w.flame!.state[FS.volleys]).toBe(0);
  });

  it('a friend behind your pane is as safe as you are', () => {
    const w = atStretch(2);
    put(w, 0, -8, 5); put(w, 1, -7.4, 5.8);
    const hp = w.bodies.hp[1];
    cast(w, EL.shield, BTN.area, 0, -2.5);
    expect(until(w, 5, (x) => x.flame!.state[FS.volley] > warnTicks(x) + T(FLAME.rankSpan), [])).toBe(true);
    expect(w.bodies.hp[1]).toBe(hp);
  });

  it('of what you have, only a placed spell reaches the archers from the edge of the ditch', () => {
    const hurt: string[] = [];
    for (const [name, el, button] of [['spray', EL.fire, BTN.force], ['nova', EL.fire, BTN.weapon], ['place', EL.fire, BTN.area], ['blade', EL.sigil, BTN.weapon]] as const) {
      const w = atStretch();
      put(w, 0, FLAME.archers[4][0], 2);
      const hp = () => bodies(w, FTAG.archer).reduce((s, i) => s + w.bodies.hp[i] - w.bodies.burn[i], 0), all = hp();
      for (let t = 0; t < T(6); t++) {
        w.bodies.hp[0] = w.bodies.maxHp[0];
        for (let e = 0; e < N_EL; e++) w.seats.runes[e] = w.party!.pools[e];
        const at = t % 100;
        step(w, inputs({ 0: { moveY: -127, ...aimAt(w, 0, ...FLAME.archers[4]), ...(at === 0 ? { press0: el } : {}), ...(at > 1 && at < 50 ? { buttons: button } : {}) } }));
      }
      if (bodies(w, FTAG.archer).length !== FLAME.archers.length || hp() < all) hurt.push(name);
    }
    expect(hurt).toEqual(['place']); // no range limit: the user's call
  });

  it('nobody walks through the cart to the far bank', () => {
    const w = atStretch();
    put(w, 0, (FLAME.pylons[2] + FLAME.pylons[3]) / 2, 4);
    for (let t = 0; t < T(5); t++) step(w, inputs({ 0: { moveY: -127 } }));
    expect(w.bodies.y[0]).toBeGreaterThan(FLAME.lineY);
  });

  it('a friend can\'t wait at the cart and light it before the first volley', () => {
    const w = flame(2);
    for (let t = 0; t < T(12); t++) step(w, inputs({ 1: { moveX: -127 } }));
    expect(w.bodies.x[1]).toBeGreaterThanOrEqual(FLAME.pylons[1] - 0.1);
  });

  it('closing the glass leaves a standing pane whole', () => {
    const w = atStretch();
    put(w, 0, -28, 5);
    cast(w, EL.shield, BTN.area, 0, -5);
    const n = panes(w).length;
    w.flame!.wedge[FW.burned] = 0.9999; w.flame!.wedge[FW.lit] = 1;
    step(w, inputs({})); step(w, inputs({}));
    expect(phase(w)).toBe(FLAME_PHASE.done);
    expect(panes(w).length).toBe(n);
  });

  it('a pane right in front of the archers stops one volley, and breaks', () => {
    const w = atStretch();
    put(w, 0, -8, 5);
    const hp = w.bodies.hp[0], [first, last] = [FLAME.archers[0], FLAME.archers[5]];
    drag(w, last[0] + 1, last[1] + 2, first[0] - 1, first[1] + 2);
    expect(panes(w).length).toBeGreaterThan(0);
    let hits = 0, broke = false;
    until(w, 5, (x) => { for (const e of x.events) if ('ev' in e) { if (e.ev === EV.wallHit) hits++; if (e.ev === EV.wallBreak) broke = true; } return x.flame!.state[FS.volley] > warnTicks(x) + T(FLAME.rankSpan); }, []);
    expect([w.bodies.hp[0], hits, broke, panes(w).length]).toEqual([hp, FLAME.archers.length * FLAME.ranks, true, 0]);
    until(w, 6, (x) => x.bodies.hp[0] < hp, []);
    expect(w.bodies.hp[0]).toBeLessThan(hp); // the next one lands
  });

  it('a pane that comes up halfway through a volley breaks with it, so the next one lands whole', () => {
    const w = atStretch(), [ax, ay] = FLAME.archers[3], late = (x: World) => x.flame!.state[FS.volley] === warnTicks(x) + 25;
    put(w, 0, -8, 5);
    until(w, 5, late, []);
    const wl = w.walls;
    wl.type[40] = WALL.barrier; wl.owner[40] = 0; wl.born[40] = w.clock[0]; wl.x1[40] = ax - 1; wl.x2[40] = ax + 1; wl.y1[40] = wl.y2[40] = ay + 2; wl.els[40 * N_EL + EL.shield - 1] = 1;
    step(w, inputs({}));
    expect(wl.type[40]).toBe(WALL.barrier);
    until(w, 2, (x) => x.flame!.state[FS.volley] > warnTicks(x) + T(FLAME.rankSpan), []);
    expect(wl.type[40]).toBe(WALL.none);
  });

  it('an archer off fighting a wizard who crossed looses no arrows with the others', () => {
    const w = atStretch(2);
    put(w, 1, 20, 8);
    const i = bodies(w, FTAG.archer)[3], hp = w.bodies.hp[0], [from, to] = archerShare(3);
    put(w, 0, (from + to) / 2, 5);
    until(w, 5, (x) => { put(x, i, FLAME.archers[3][0], -20); return x.flame!.state[FS.volley] > warnTicks(x) + T(FLAME.rankSpan); }, []);
    expect(w.bodies.hp[0]).toBe(hp);
  });

  it('a short pane in front of one archer stops only their share', () => {
    const lost = (x: number): number => {
      const w = atStretch(), [ax, ay] = FLAME.archers[3], hp = w.bodies.hp[0];
      put(w, 0, x, 5);
      drag(w, ax + 1, ay + 2, ax - 1, ay + 2);
      until(w, 5, (v) => v.flame!.state[FS.volley] > warnTicks(v) + T(FLAME.rankSpan), []);
      return hp - w.bodies.hp[0];
    };
    expect(lost(-6)).toBe(0);
    expect(lost(-15)).toBeGreaterThan(0);
  });

  it('go on while the cart burns with nobody at it', () => {
    const w = atStretch();
    put(w, 0, -8, 5);
    w.flame!.wedge[FW.lit] = 1;
    for (let t = 0; t < T(3.8); t++) step(w, inputs({}));
    expect(w.bodies.hp[0]).toBeLessThan(w.bodies.maxHp[0] * 0.5);
  });

  it('stop once somebody is at the cart', () => {
    const w = atStretch();
    put(w, 0, -23, 5);
    step(w, inputs({}));
    const n = w.flame!.state[FS.volleys];
    put(w, 0, -8, 5);
    for (let t = 0; t < T(8); t++) step(w, inputs({}));
    expect(w.flame!.state[FS.volleys]).toBe(n);
  });
});

describe('the cart', () => {
  it('lit from behind the closed glass it gets a start, and burns through only once somebody is at it', () => {
    const w = atStretch();
    put(w, 0, 7, 4);
    for (let t = 0; t < T(30); t++) {
      const c = t % 180, el = c < 1 ? EL.fire : c === 1 ? EL.shield : 0;
      step(w, inputs({ 0: { ...aimAt(w, 0, c < 30 ? CART[1] + 1 : CART[0] + 1, -0.8), ...(el ? { press0: el } : {}), ...(c > 3 && c < 40 ? { buttons: BTN.area } : {}) } }));
    }
    expect([burned(w), phase(w)]).toEqual([FLAME.unattended, FLAME_PHASE.cart]);
    put(w, 0, -28, 5);
    w.flame!.wedge[FW.lit] = 1;
    for (let t = 0; t < 30; t++) { for (const i of bodies(w, FTAG.stamper)) w.bodies.kind[i] = KIND.none; step(w, inputs({})); }
    expect(burned(w)).toBeGreaterThan(FLAME.unattended);
  });

  it('a scripted party of one, two and four clears the room', () => {
    const left: number[] = [];
    for (const n of [1, 2, 4]) {
      const w = flame(n);
      if (!until(w, 150, (x) => phase(x) === FLAME_PHASE.done, party(n)) || burned(w) !== 1) left.push(n);
    }
    expect(left).toEqual([]);
  });

  it('left alone the flame is stamped out, and what has burned stays burned', () => {
    const w = atStretch(), hands = party(1);
    expect(until(w, 60, lit, hands)).toBe(true);
    for (let t = 0; t < T(30) && lit(w); t++) step(w, inputs({ 0: w.bodies.y[0] < 16 ? { moveY: 127 } : {} }));
    expect(lit(w)).toBe(false);
    const share = burned(w);
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(1);
    for (let t = 0; t < T(10); t++) step(w, inputs({}));
    expect(burned(w)).toBe(share);
  });

  it('neither a bare blow nor a Life cast lights it', () => {
    const w = atStretch();
    put(w, 0, -28, 2);
    for (let t = 0; t < 180; t++) step(w, inputs({ 0: { aimY: -64, ...(t === 60 ? { press0: EL.life } : {}), buttons: t % 40 < 10 ? BTN.force : t % 40 < 20 && t % 40 > 12 ? BTN.area : 0 } }));
    expect(lit(w)).toBe(false);
  });

  it('a pane beyond it holds a stamper off until it is beaten down', () => {
    const w = atStretch(), hands = party(1);
    until(w, 60, (x) => lit(x) && panes(x).some((k) => x.walls.x1[k] < FLAME.pylons[2]), hands);
    put(w, 0, -28, 14);
    w.seats.conc[0] = 100;
    let held = false, broke = false;
    for (let t = 0; t < T(60) && !broke; t++) {
      w.flame!.wedge[FW.burned] = 0.2; w.flame!.wedge[FW.lit] = 1; // the fire lasts as long as it takes
      step(w, inputs({}));
      held ||= bodies(w, FTAG.stamper).some((i) => paneInWay(w, i) >= 0 && !stamping(w, i));
      broke = w.events.some((e) => 'ev' in e && e.ev === EV.wallBreak);
    }
    expect([held, broke]).toEqual([true, true]);
  });

  it('nobody is left downed when it is ash, and X starts the room over', () => {
    const w = atStretch(2);
    put(w, 0, -28, 5);
    w.bodies.hp[1] = 0;
    step(w, inputs({}));
    expect(w.bodies.downed[1]).toBe(1);
    w.flame!.wedge[FW.burned] = 0.9999; w.flame!.wedge[FW.lit] = 1;
    step(w, inputs({})); step(w, inputs({}));
    expect(phase(w)).toBe(FLAME_PHASE.done);
    expect(w.bodies.downed[1]).toBe(0);
    press(w);
    expect(phase(w)).toBe(FLAME_PHASE.well);
    expect(burned(w)).toBe(0);
    expect(w.party!.pools[EL.shield - 1]).toBe(0);
    expect([bodies(w, FTAG.heap).length, bodies(w, FTAG.guard).length, bodies(w, FTAG.archer).length]).toEqual([4, 1, 0]);
  });
});

describe('the room', () => {
  it('a new pane leaves the one before standing', () => {
    const w = atStretch();
    put(w, 0, -2, 6);
    cast(w, EL.shield, BTN.area, -3, -5);
    const n = panes(w).length;
    cast(w, EL.shield, BTN.area, 3, -5);
    expect(panes(w).length).toBe(2 * n);
  });

  it('everyone down starts again at the last closed glass, keeping what burned; a late joiner starts with the party', () => {
    const w = atStretch();
    w.flame!.wedge[FW.burned] = 0.4;
    w.flame!.falls[0] = 1; // alone, the first fall isn't the end (sink.ts)
    w.bodies.hp[0] = 0;
    for (let t = 0; t < T(FLAME.again) + 5; t++) step(w, inputs({}));
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.x[0]).toBe(FLAME.retry[0][0]);
    expect(burned(w)).toBe(0.4);
    expect([bodies(w, FTAG.archer).length, bodies(w, FTAG.guard).length]).toEqual([FLAME.archers.length, 1]);
    joinSeat(w, 2);
    step(w, inputs({}));
    expect(w.bodies.x[2]).toBe(FLAME.retry[2][0]);
  });

  it('restores and replays to the same world', () => {
    const w = atStretch(2), hands = party(2);
    play(w, T(4), hands);
    const s = snapshot(w), script = Array.from({ length: T(6) }, () => inputs(Object.fromEntries(Array.from({ length: MAX_SEATS }, (_, i) => [i, i < 2 ? botInput(w, i, hands[i]) : {}]))));
    for (const inp of script) step(w, inp);
    const end = hashWorld(w);
    restore(w, s);
    for (const inp of script) step(w, inp);
    expect(hashWorld(w)).toBe(end);
  });
});
