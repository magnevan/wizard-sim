/** World spells (weather.ts): calling one on Shift + Space, how weathers add up and use each other up, and what each of the nine does. */
import { describe, expect, it } from 'vitest';
import {
  ARCH, BIND, BIND_CLICK, BTN, EL, FALL, KIND, MAX_SKIES, NO_INPUT, SURF, T, WEATHER, aurasOn, bindingsHeld, cellAt, createWorld, floorDisc, freeBindings, grow, hashWorld, leadOf, lostInSteam, pace,
  restore, snapshot, soakOf, spawnEnemy, step, tickOf, type PlayerInput, type World,
} from '../src/index';
import { ignite } from '../src/hit';
import { recallOldest } from '../src/structures';
import { callSky } from '../src/weather';

const N = 11, world = (players = 1, room = 'sanctum'): World => createWorld(5, players, { room: room as 'sanctum', dummies: false });
const inp = (o: Partial<PlayerInput> = {}): PlayerInput => ({ ...NO_INPUT, aimX: 320, ...o });
const run = (w: World, n: number, o: Partial<PlayerInput> = {}): void => { for (let t = 0; t < n; t++) step(w, [inp(o), inp(), inp(), inp()].slice(0, w.seats.active.reduce((a, b) => a + b, 0))); };
const queue = (w: World, ...els: number[]): void => { for (const el of els) run(w, 1, { press0: el }); };
const els = (o: Partial<Record<keyof typeof EL, number>>): Uint8Array => { const c = new Uint8Array(N); for (const [k, n] of Object.entries(o)) c[EL[k as keyof typeof EL] - 1] = n!; return c; };
/** A goblin (or another) that only stands there, `x` u to the side of the first wizard. */
const foe = (w: World, x: number, arch: number = ARCH.swarmer, y = 0): number => { const i = spawnEnemy(w, arch, w.bodies.x[0] + x, w.bodies.y[0] + y); w.bodies.speedMult[i] = 0; w.bodies.dmgMult[i] = 0; return i; };
const runes = (w: World, k: number, el: number): number => w.weather.runes[k * N + el - 1];
const skies = (w: World): number => w.weather.owner.reduce((n, o) => n + (o >= 0 ? 1 : 0), 0);

describe('calling the weather', () => {
  it('comes after Shift and Space are held, for its runes and a Sigil, and gives the Sigil back when it ends', () => {
    const w = world(), free = freeBindings(w, 0);
    queue(w, EL.sigil, EL.water, EL.water);
    run(w, T(WEATHER.cast) - 1, { buttons: BTN.world, moveX: 127 });
    expect([skies(w), w.seats.queueLen[0]]).toEqual([0, 3]);
    run(w, 1, { buttons: BTN.world });
    expect([skies(w), w.seats.queueLen[0], runes(w, 0, EL.water), freeBindings(w, 0)]).toEqual([1, 0, 2, free - 1]);
    expect(bindingsHeld(w, 0)).toEqual([{ kind: BIND.weather, at: 0 }]);
    run(w, T(WEATHER.lasts) + 1);
    expect(skies(w)).toBe(0);
    run(w, 60 * 8);
    expect(freeBindings(w, 0)).toBe(free);
  });
  it('holds you where you stand, once it is no tap', () => {
    const w = world(); queue(w, EL.water, EL.sigil);
    run(w, T(WEATHER.tap) + 20, { buttons: BTN.world, moveX: 127 });
    const x = w.bodies.x[0];
    run(w, 30, { buttons: BTN.world, moveX: 127 });
    expect(Math.abs(w.bodies.x[0] - x)).toBeLessThan(0.05);
  });
  it('is Self on a tap, and keeps the runes when it is let go of half-way', () => {
    const w = world(); queue(w, EL.sigil, EL.water);
    run(w, 5, { buttons: BTN.world }); expect(w.seats.queueLen[0]).toBe(2); run(w, 20);
    expect([skies(w), w.seats.queueLen[0], aurasOn(w, 0).length]).toEqual([0, 0, 1]);
    const v = world(); queue(v, EL.sigil, EL.water);
    run(v, 60, { buttons: BTN.world }); run(v, 20);
    expect([skies(v), v.seats.queueLen[0]]).toEqual([0, 2]);
  });
  it('costs the runes when a stun breaks it', () => {
    const w = world(); queue(w, EL.sigil, EL.water);
    run(w, 60, { buttons: BTN.world }); w.bodies.stun[0] = 10; run(w, 1, { buttons: BTN.world });
    expect([skies(w), w.seats.queueLen[0]]).toEqual([0, 0]);
  });
  it('is Self at once with no Sigil or with nothing but it, or with a Shield', () => {
    for (const q of [[EL.water], [EL.sigil], [EL.sigil, EL.shield]]) {
      const w = world(); queue(w, ...q);
      run(w, T(WEATHER.cast) + 5, { buttons: BTN.world });
      expect([skies(w), w.seats.queueLen[0]], q.join()).toEqual([0, 0]);
    }
  });
  it('is called off by a double-tap of Sigil when nothing else holds one, the oldest first', () => {
    const w = world(); callSky(w, 0, els({ water: 2 })); run(w, 30); callSky(w, 0, els({ lightning: 1 }));
    recallOldest(w, 0);
    expect([skies(w), leadOf(w, w.weather.owner.findIndex((o) => o >= 0))]).toEqual([1, EL.lightning]);
    recallOldest(w, 0);
    expect([skies(w), recallOldest(w, 0)]).toEqual([0, false]);
  });
  it('ends at a click on its ring', () => {
    const w = world(); callSky(w, 0, els({ water: 2 }));
    run(w, 1, { press0: BIND_CLICK, press1: 1 });
    expect(skies(w)).toBe(0);
  });
});

describe('strengths', () => {
  it('go through the numbers for one rune and four, and every further rune adds less', () => {
    for (const s of [WEATHER.rain, WEATHER.still, WEATHER.drought, WEATHER.storm, WEATHER.rocks, WEATHER.bloom, WEATHER.hail, WEATHER.fog, WEATHER.clear]) {
      expect(grow(s, 1)).toBeCloseTo(s.one, 9); expect(grow(s, 4)).toBeCloseTo(s.four, 9);
      for (let n = 1; n < 12; n++) expect(grow(s, n + 1) - grow(s, n)).toBeLessThan(grow(s, n) - grow(s, n - 1));
    }
  });
  it('add up over casters', () => {
    const w = world(2); callSky(w, 0, els({ cold: 2 })); callSky(w, 1, els({ cold: 2 }));
    expect(pace(w)).toBeCloseTo(1 - WEATHER.still.four, 9);
  });
});

describe('opposites', () => {
  it('use each other up rune for rune, and one that is gone gives its Sigil back', () => {
    const w = world(2); callSky(w, 0, els({ water: 4 })); callSky(w, 1, els({ fire: 1 }));
    expect([skies(w), runes(w, 0, EL.water)]).toEqual([1, 3]);
    expect(bindingsHeld(w, 1)).toEqual([]);
  });
  it('take twice as much from one that is half-way through', () => {
    const w = world(2); callSky(w, 0, els({ water: 4 })); w.weather.left[0] = T(WEATHER.lasts) / 2; callSky(w, 1, els({ fire: 1 }));
    expect(runes(w, 0, EL.water)).toBeCloseTo(2, 9);
    callSky(w, 1, els({ fire: 1 }));
    expect(skies(w)).toBe(0);
  });
  it('a clear sky takes two runes for each Arcane, shared over all there is, and what is left of it stays', () => {
    const w = world(2); callSky(w, 0, els({ water: 4 })); callSky(w, 0, els({ lightning: 4 })); callSky(w, 1, els({ arcane: 2 }));
    expect([runes(w, 0, EL.water), runes(w, 1, EL.lightning), skies(w)]).toEqual([2, 2, 2]);
    const v = world(2); callSky(v, 0, els({ water: 2 })); callSky(v, 1, els({ arcane: 3 }));
    expect([skies(v), v.weather.owner[0], runes(v, 1, EL.arcane)]).toEqual([1, -1, 2]);
    callSky(v, 0, els({ life: 5 }));
    expect([Math.round(runes(v, 0, EL.life) * 1e6) / 1e6, v.weather.owner[1]]).toEqual([1, -1]);
  });
  it('leave the rest of a mix alone, and never turn it into a clear sky', () => {
    const w = world(2); callSky(w, 0, els({ water: 2, life: 1 })); callSky(w, 1, els({ fire: 4 }));
    expect([runes(w, 0, EL.water), runes(w, 0, EL.life), leadOf(w, 0), runes(w, 1, EL.fire)]).toEqual([0, 1, EL.life, 2]);
    const v = world(2); callSky(v, 0, els({ water: 2, arcane: 1 })); callSky(v, 1, els({ fire: 4 }));
    expect(v.weather.owner[0]).toBe(-1);
  });
});

describe('each of them', () => {
  it('Rain soaks everybody in the fight as far as its runes go, and puts out fire', () => {
    for (const [n, soak] of [[1, 0.4], [4, 1]]) {
      const w = world(), i = foe(w, 5); callSky(w, 0, els({ water: n })); run(w, 60 * 4);
      expect(soakOf(w, i)).toBeCloseTo(soak, 1); expect(soakOf(w, 0)).toBeCloseTo(soak, 1);
      expect(w.bodies.frozen[i]).toBe(0);
    }
    const w = world(), i = foe(w, 5, ARCH.brute); ignite(w, i, 60, 0); floorDisc(w, w.bodies.x[0] - 5, w.bodies.y[0], 1, EL.fire);
    callSky(w, 0, els({ water: 4 })); run(w, 60 * 5);
    expect([w.bodies.burn[i], w.surf.kind.some((k) => k === SURF.fire)]).toEqual([0, false]);
    expect(w.bodies.maxHp[i] - w.bodies.hp[i]).toBeLessThan(40);
  });
  it('puts out fire on the floor by the Rain that reaches it, each as far as its own caster\'s fight', () => {
    const w = world(2, 'survive'), b = w.bodies, at = [-19.4, 0, 19.4];
    b.x[0] = -22; b.x[1] = 22; b.y[0] = b.y[1] = 0;
    callSky(w, 0, els({ water: 4 })); callSky(w, 1, els({ water: 1 }));
    for (const x of at) floorDisc(w, x, 0, 1, EL.fire);
    const left = (): number[] => at.map((x) => w.surf.life[cellAt(w, x, 0)]), was = left(); run(w, 20);
    const [first, both, second] = left().map((n, k) => was[k] - n);
    expect(first).toBeGreaterThan(second); expect(both).toBeGreaterThan(first);
  });
  it('reaches no further than its caster\'s fight', () => {
    const w = world(1, 'survive'), i = foe(w, 5); w.bodies.x[i] = w.bodies.x[0] + WEATHER.reach + 3; callSky(w, 0, els({ water: 4 })); run(w, 1);
    expect(w.bodies.wet[i]).toBe(0);
  });
  it('Drought dries, and a burning body lights the next one but no third', () => {
    const w = world(), a = foe(w, 5), b = foe(w, 5.8), c = foe(w, 12); w.bodies.wet[c] = 1; w.bodies.soak[c] = 1;
    callSky(w, 0, els({ fire: 4 })); ignite(w, a, 20, 0); run(w, 2);
    expect([w.bodies.burn[b] > 0, w.weather.jumped[b], w.weather.jumped[a]]).toEqual([true, 1, 0]);
    const d = foe(w, 6.6); w.bodies.burn[a] = 0; w.bodies.kind[a] = KIND.none; run(w, 20);
    expect(w.bodies.burn[d]).toBe(0);
    run(w, 60 * 4); expect(w.bodies.wet[c]).toBe(0);
  });
  it('Hail hurts all alike and steadily, down to nothing, and leaves no other mark', () => {
    const w = world(), i = foe(w, 5, ARCH.brute); w.bodies.wet[i] = 1; w.bodies.soak[i] = 1; const had = w.bodies.hp[i];
    callSky(w, 0, els({ ice: 4 })); run(w, 60 * 5);
    expect(had - w.bodies.hp[i]).toBeCloseTo(WEATHER.hail.four * 5, 0);
    expect([w.bodies.chill[i], w.bodies.frozen[i]]).toEqual([0, 0]);
    const g = foe(w, -5); w.bodies.hp[g] = 1; run(w, 60); expect(w.bodies.kind[g]).toBe(KIND.none);
  });
  it('Bloom heals everybody, enemies too', () => {
    const w = world(), i = foe(w, 5, ARCH.brute); w.bodies.hp[i] = w.bodies.maxHp[i] / 2; w.bodies.hp[0] = 50;
    callSky(w, 0, els({ life: 4 })); run(w, 60 * 4);
    expect(w.bodies.hp[i] / w.bodies.maxHp[i]).toBeCloseTo(0.7, 1); expect(w.bodies.hp[0] / w.bodies.maxHp[0]).toBeCloseTo(0.7, 1);
  });
  it('Fog hides you from who is further off than a few steps', () => {
    const w = world(), far = foe(w, 9, ARCH.archer), near = foe(w, -2.5); callSky(w, 0, els({ steam: 4 })); run(w, 2);
    expect([lostInSteam(w, far), lostInSteam(w, near)]).toEqual([true, false]);
  });
  it('a clear sky wears down auras and wards', () => {
    const w = world(); w.seats.aura[0] = T(30); w.seats.auraEls[EL.life - 1] = 1; const conc = w.seats.aura[0];
    callSky(w, 0, els({ arcane: 4 })); run(w, 120);
    expect(conc - w.seats.aura[0]).toBeGreaterThan(130);
  });
});

describe('bolts and rocks', () => {
  /** Where each that came down in `s` seconds landed, and how many of them within reach of the body at (5, 0). */
  const fell = (w: World, fall: number, s: number): [number, number][] => {
    const out: [number, number][] = [], seen = new Uint8Array(w.weather.fall.length);
    for (let t = 0; t < s * 60; t++) { run(w, 1); w.weather.fall.forEach((f, q) => { if (f === fall && !seen[q]) out.push([w.weather.fallX[q], w.weather.fallY[q]]); seen[q] = f ? 1 : 0; }); }
    return out;
  };
  it('fall all over the place, about one in three at somebody', () => {
    for (const [o, fall, each] of [[{ lightning: 4 }, FALL.bolt, 2], [{ earth: 4 }, FALL.rock, 1.5]] as const) {
      const w = world(); w.cheats.flags[0] = 2; callSky(w, 0, els(o));
      const at = fell(w, fall, 28), mine = at.filter(([x, y]) => Math.hypot(x - w.bodies.x[0], y - w.bodies.y[0]) < 0.6);
      expect(Math.abs(at.length - (28 / each) * 3)).toBeLessThan(3);
      expect(mine.length).toBeGreaterThan(at.length * 0.15); expect(mine.length).toBeLessThan(at.length * 0.65);
    }
  });
  it('hurt whoever still stands there, for their damage', () => {
    const w = world(), i = foe(w, 5, ARCH.brute), hp = w.bodies.hp[i]; callSky(w, 0, els({ earth: 1 }));
    w.weather.fall[0] = FALL.rock; w.weather.fallT[0] = 3; w.weather.fallX[0] = w.bodies.x[i]; w.weather.fallY[0] = w.bodies.y[i]; w.weather.fallEls[EL.earth - 1] = 1;
    run(w, 3); expect(hp - w.bodies.hp[i]).toBeCloseTo(WEATHER.rock.damage, 5);
  });
  it('carry the other runes: meteors burn, and healing stones heal', () => {
    const land = (o: Parameters<typeof els>[0]): World => {
      const w = world(), i = foe(w, 5, ARCH.brute); w.bodies.hp[i] = 100; callSky(w, 0, els(o)); w.weather.owner[0] = -1;
      w.weather.fall[0] = FALL.rock; w.weather.fallT[0] = 1; w.weather.fallX[0] = w.bodies.x[i]; w.weather.fallY[0] = w.bodies.y[i]; w.weather.fallEls.set(els(o)); run(w, 1); return w;
    };
    const meteor = land({ earth: 1, fire: 1 }), stone = land({ earth: 1, life: 1 }), i = 4;
    expect([meteor.bodies.burn[i] > 0, meteor.bodies.hp[i] < 80]).toEqual([true, true]);
    expect(stone.bodies.hp[i]).toBeGreaterThan(110);
    expect(pace(land({ earth: 2, cold: 2 }))).toBe(1);
  });
});

describe('the Stillness', () => {
  it('slows everything by a share of the steps, for its time on the wall', () => {
    const w = world(), i = foe(w, 5, ARCH.swarmer, 8); w.bodies.stun[i] = 600; w.seats.runes[EL.fire - 1] = 0; const v = createWorld(5, 1, { dummies: false }); v.seats.runes[EL.fire - 1] = 0;
    callSky(w, 0, els({ cold: 4 }));
    const from = w.clock[0], tick = tickOf(w);
    run(w, 600, { moveX: 127 }); run(v, 300, { moveX: 127 });
    expect([w.clock[0] - from, tickOf(w) - tick, w.bodies.stun[i]]).toEqual([300, 600, 300]);
    expect(w.bodies.x[0]).toBeCloseTo(v.bodies.x[0], 6); expect(w.seats.runes[EL.fire - 1]).toBeCloseTo(v.seats.runes[EL.fire - 1], 9);
    run(w, T(WEATHER.lasts) - 600); expect([skies(w), pace(w)]).toEqual([0, 1]);
  });
  it('loses no key pressed while the world stands still', () => {
    const w = world(); callSky(w, 0, els({ cold: 4 })); run(w, 3);
    for (const el of [EL.fire, EL.earth, EL.earth]) { step(w, [inp({ press0: el })]); }
    run(w, 8); expect(Array.from(w.seats.queue.slice(0, 3))).toEqual([EL.fire, EL.earth, EL.earth]);
    for (let q = 0; q < 2; q++) { // a tap of one step, on either kind of step
      const x = world(); callSky(x, 0, els({ cold: 4 })); run(x, 1 + q); x.seats.queue[0] = EL.water; x.seats.queueLen[0] = 1;
      step(x, [inp({ buttons: BTN.self })]); run(x, 40); expect([q, x.seats.queueLen[0]]).toEqual([q, 0]);
    }
  });
  it('gives the party\'s runes their speed back with two Arcane, and half of it with one', () => {
    const back = (arcane: number): number => { const w = world(); callSky(w, 0, els({ cold: 4, arcane })); w.seats.runes[EL.fire - 1] = 0; w.seats.fought[0] = 1; run(w, 120); return w.seats.runes[EL.fire - 1]; };
    expect(back(1) / back(0)).toBeCloseTo(1.5, 1); expect(back(2) / back(0)).toBeCloseTo(2, 1);
  });
  it('goes on the same from a snapshot', () => {
    const w = world(); foe(w, 5); callSky(w, 0, els({ cold: 3, lightning: 0 })); callSky(w, 0, els({ lightning: 3 })); run(w, 101, { press0: EL.fire, moveX: 60 });
    const at = snapshot(w); run(w, 200, { press0: EL.earth, buttons: BTN.force }); const h = hashWorld(w);
    restore(w, at); run(w, 200, { press0: EL.earth, buttons: BTN.force }); expect(hashWorld(w)).toBe(h);
  });
});
it('has places enough for every caster', () => expect(MAX_SKIES).toBeGreaterThanOrEqual(8));
