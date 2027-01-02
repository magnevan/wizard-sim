import { AI, ARCH, HOUR, KIND, MAX_MISSILES, MAX_SEATS, MISSILE, NIGHT_PHASE, SIT, STOPS, STOP_PHASE, NO_INPUT, T, lurks, worksAt, step, stopPhase, townLamp, type World } from '@wizard-sim/sim';
import { describe, expect, it } from 'vitest';
import { BANK } from '../src/audio/bank.gen';
import { CampSounds } from '../src/audio/camp-sounds';
import { CRY, Cries } from '../src/audio/cries';
import { JobSounds } from '../src/audio/job-sounds';
import { LAND, LandLife } from '../src/audio/land-life';
import { LandWater } from '../src/audio/land-water';
import { FALLS, type FallSpot, WaterFalls } from '../src/audio/water-falls';
import { fallNear, setFalls } from '../src/world/kit-fall';
import { fallLinesOf } from '../src/world/kit-render';
import opening from '../src/world/kit-opening.json';
import { RoadLife } from '../src/audio/road-life';
import { at, foes, room } from '../../sim/test/trip-walk';
import { buildGround, underfootAt } from '../src/world/kit-ground';
import * as recipes from '../src/audio/recipes';
import { seeded, type Listener } from '../src/audio/variation';

const N = MAX_SEATS + 20, DT = 1 / 60, A = MAX_SEATS, B = MAX_SEATS + 1;
const EAR = { cx: 0, cy: 0, earX: 0, earY: 0 } as Listener;
/** As much of a world as these sounds read. */
function world(): World {
  const f = (): Float64Array => new Float64Array(N), u = (): Uint8Array => new Uint8Array(N);
  return {
    def: { markers: [] }, trip: { fires: [] },
    bodies: { kind: u(), arch: u(), ai: u(), aiT: f(), hp: f(), x: f(), y: f(), r: f(), stun: f(), frozen: f(), down: f(), root: f(), grabHp: f(), slamY: f(), slamX: f(), target: new Int16Array(N).fill(-1) },
    missiles: { alive: new Uint8Array(MAX_MISSILES), type: new Uint8Array(MAX_MISSILES), owner: new Int16Array(MAX_MISSILES), x: new Float64Array(MAX_MISSILES), y: new Float64Array(MAX_MISSILES) },
  } as unknown as World;
}
const put = (w: World, i: number, arch: number): void => { w.bodies.kind[i] = KIND.enemy; w.bodies.arch[i] = arch; w.bodies.hp[i] = 10; };

describe('the goblins with a job', () => {
  it('a war drum sounds with each blow of whoever beats it', () => {
    const w = world(), b = w.bodies, s = new JobSounds(seeded(1));
    put(w, A, ARCH.wardrum); put(w, B, ARCH.swarmer); b.slamY[A] = B;
    s.step(w);
    b.ai[A] = AI.windup;
    let n = 0;
    const beat = (): void => { b.ai[B] = AI.windup; for (let t = 0; t < 30; t++) { b.aiT[B] = t; n += s.step(w).length; } b.ai[B] = AI.cooldown; for (let t = 0; t < 50; t++) { b.aiT[B] = t; n += s.step(w).length; } };
    beat(); beat(); beat();
    expect(n).toBe(3);
    b.x[B] = 9; beat(); // (knocked away from it)
    expect(n).toBe(3);
  });
  it('the crossbow is winched once after a shot, and the rider\'s arrow is loosed once', () => {
    const w = world(), b = w.bodies, s = new JobSounds(seeded(1));
    put(w, A, ARCH.boltcart); put(w, B, ARCH.carrier); s.step(w);
    b.ai[A] = AI.cooldown;
    let n = 0;
    for (let t = 1; t < T(3); t++) { b.aiT[A] = t; n += s.step(w).length; }
    expect(n).toBe(1);
    w.missiles.alive[0] = 1; w.missiles.type[0] = MISSILE.arrow; w.missiles.owner[0] = B;
    expect([s.step(w).length, s.step(w).length]).toEqual([1, 0]);
  });
  it('the two nearest swarms are heard', () => {
    const w = world(), s = new JobSounds(seeded(1));
    [30, 3, 9, 6].forEach((x, k) => { put(w, A + k, ARCH.bees); w.bodies.x[A + k] = x; });
    expect(s.hums(w, EAR).map((h) => h.x)).toEqual([3, 6]);
    w.bodies.x[A + 2] = 5.5; // (hardly nearer than one already heard)
    expect(s.hums(w, EAR).map((h) => h.x).sort()).toEqual([3, 6]);
  });
});

describe('charge cries on a road', () => {
  const cries = (): Cries => new Cries(seeded(1), (a) => (a === ARCH.swarmer ? 4 : 0), () => false);
  it('whoever sees you first shouts, the rest of the group don\'t all, and those already after you are silent', () => {
    const w = world(), c = cries(), b = w.bodies;
    for (let k = 0; k < 6; k++) put(w, A + k, ARCH.swarmer);
    b.target[A] = 0;
    expect(c.onRoad(w, DT, 0, 0)).toEqual([]);
    b.target.fill(0, B, A + 6);
    expect(c.onRoad(w, DT, 0, 0).length).toBeGreaterThan(0);
    b.target[B] = -1; c.step(w, DT); c.onRoad(w, DT, 0, 0); b.target[B] = 0; c.step(w, DT);
    expect(c.onRoad(w, DT, 0, 0)).toEqual([]); // (it only lost you for a moment)
  });
  it('one that has forgotten you shouts again; far off or on no road, nobody does', () => {
    const w = world(), c = cries(), b = w.bodies, sees = (): number => { for (let t = 0; t < CRY.forgets + 2; t += DT) { c.step(w, DT); c.onRoad(w, DT, 0, 0); } b.target[A] = 0; const n = c.onRoad(w, DT, 0, 0).length; b.target[A] = -1; return n; };
    put(w, A, ARCH.swarmer);
    expect(sees()).toBeGreaterThan(0);
    expect(sees()).toBeGreaterThan(0);
    b.x[A] = CRY.hears + 5;
    expect(sees()).toBe(0);
    b.x[A] = 0; w.trip = null as never;
    expect(sees()).toBe(0);
  });
});

describe('the party\'s camp', () => {
  const night = (): World => {
    const w = world();
    w.night = { state: new Int32Array(9), act: new Uint8Array(MAX_SEATS), sit: new Uint8Array(MAX_SEATS), trap: new Uint8Array(6), trapAt: new Float64Array(12), sprung: new Uint8Array(6), at: new Float64Array(20) } as never;
    return w;
  };
  it('is heard as it goes up, as you sit down and rise, and as its bells ring', () => {
    const w = night(), n = w.night!, c = new CampSounds(seeded(1)), names = (): string[] => c.step(w, DT, 0).map((o) => o.make().name);
    expect(names()).toEqual([]);
    n.state[0] = NIGHT_PHASE.made; expect(names()).toEqual(['camp:made']);
    n.state[0] = NIGHT_PHASE.lit; expect(names()).toEqual(['camp:lit']);
    n.sit[0] = SIT.goes; expect(names()).toEqual([]);
    n.sit[0] = SIT.sits; expect(names()).toEqual(['camp:sit']);
    n.sit[0] = SIT.up; expect(names()).toEqual(['camp:rise']);
    n.trap[0] = 2; expect(names()).toEqual(['trap:bells-set']);
    n.trap[1] = 3; expect(names()).toEqual(['trap:snare-set']);
    n.state[0] = NIGHT_PHASE.falls; expect(names()).toEqual([]);
    n.state[0] = NIGHT_PHASE.fight; n.sprung[0] = 1; expect(names()).toEqual(['trap:bells-ring']);
    n.sprung[1] = 1; expect(names()).toEqual(['trap:snare-snap']);
    n.state[0] = NIGHT_PHASE.morning; n.trap.fill(0); n.sprung.fill(0); expect(names()).toEqual(['camp:out']);
  });
  it('its fire burns until morning', () => {
    const w = night(), c = new CampSounds(seeded(1));
    w.night!.state[0] = NIGHT_PHASE.lit; expect(c.hums(w, EAR)).toHaveLength(1);
    w.night!.state[0] = NIGHT_PHASE.morning; expect(c.hums(w, EAR)).toHaveLength(0);
  });
});

it('every clip these sounds name is in the bank', () => {
  const have = new Set(BANK.map((c) => c.id)), missing = new Set<string>();
  const made = Object.entries(recipes).filter(([k]) => /^compose(Drum|Pot|Reload|Bolt(Lands)|Wheel|Sting$|Bees|Camp|Fire(Lit|Out)|Sit|Rise|Cook|Bells|Snare|Trap|Coins|Buy|Horse|WagonCreaks)/.test(k));
  expect(made.length).toBeGreaterThan(20);
  for (const [, make] of made) for (let n = 0; n < 24; n++) for (const l of (make as () => recipes.Plan)().layers) if (!have.has(l.clip)) missing.add(l.clip);
  expect([...missing]).toEqual([]);
});

describe('steps by the ground', () => {
  it('a wizard steps on grass, a worn path, the forest floor, paving and into water as they lie', () => {
    const square = (x0: number, x1: number): number[][][][] => [[[[x0, 0], [x1, 0], [x1, 10], [x0, 10], [x0, 0]]]];
    buildGround([{ t: 'A', id: 'a', h: 0, mat: 'meadow', polys: square(0, 20) }, { t: 'B', id: 'b', h: 0, mat: 'woods', polys: square(20, 30) },
      { t: 'C', id: 'c', h: 0, mat: 'flags', polys: square(30, 40) }, { t: 'D', id: 'd', h: 0, mat: 'water', polys: square(40, 50) }] as never,
    [{ p: 'ground.wear', x: 0, y: 0, pts: [[14, 0], [14, 10]], w: 2 }] as never, () => undefined);
    expect([5, 14, 25, 35, 45, 90].map((x) => underfootAt(x, 5))).toEqual(['grass', 'dirt', 'leaves', 'stone', 'water', 'stone']);
    expect(underfootAt(5, 5, 1)).toBe('stone'); // (up on a flight of steps)
  });
  it('fallen leaves lie under a tree in a meadow, and timber on a deck sounds of timber', () => {
    const square = (x0: number, x1: number): number[][][][] => [[[[x0, 0], [x1, 0], [x1, 40], [x0, 40], [x0, 0]]]];
    buildGround([{ h: 0, mat: 'meadow', polys: square(0, 40) }, { h: 0, mat: 'deck', polys: square(40, 50) }] as never,
      [{ p: 'setpiece.tree-oak', x: 10, y: 20, rot: 0 }] as never, () => ({ footprint: [1, 1], height: 8 }));
    expect([[12, 20], [32, 20], [45, 20]].map(([x, z]) => underfootAt(x, z))).toEqual(['leaves', 'grass', 'planks']);
  });
});

describe('the quiet land', () => {
  const heard = (w: World, secs: number, ground: 'grass' | 'leaves' | 'water', land = new LandLife(seeded(3))): string[] => {
    const out: string[] = [];
    for (let t = 0; t < T(secs); t++) for (const { make } of land.step(w, DT, 0, () => ground)) out.push(make().name.replace('land:', ''));
    return out;
  };
  const at = (hour: number): World => Object.assign(world(), { day: { pos: Float64Array.of(hour, 1) }, night: undefined });
  it('one thing at a time, seconds apart, never the same kind twice running', () => {
    const out = heard(at(HOUR.gold), 600, 'leaves');
    expect(out.length).toBeGreaterThan(600 / LAND.rest[1] - 1); expect(out.length).toBeLessThan(600 / LAND.rest[0]);
    out.forEach((what, k) => { if (k) expect(what).not.toBe(out[k - 1]); });
    expect(new Set(out)).toEqual(new Set(['songbird', 'leaves', 'woodpecker', 'pigeon', 'bough', 'jay']));
  });
  it('the night has its own, and nothing sings out on the water', () => {
    expect(new Set(heard(at(HOUR.night), 600, 'grass'))).toEqual(new Set(['cricket', 'owl', 'leaves', 'fox']));
    expect(heard(at(HOUR.dusk), 60, 'grass').some((what) => what === 'songbird')).toBe(false);
    expect(heard(at(HOUR.gold), 60, 'water')).toEqual([]);
  });
  it('a bird in the picture sings from where it sits, one at a time, and the land waits for it', () => {
    const land = new LandLife(seeded(3)), w = at(HOUR.gold), out: { t: number; name: string; x: number }[] = [];
    for (let t = 0; t < T(60); t++) for (const b of land.step(w, DT, 0, () => 'grass', null, () => (t % 60 ? null : { x: 5, y: 1, kind: (t / 60) % 3 ? 'tit' : 'robin' }))) out.push({ t: t * DT, name: b.make().name, x: b.x });
    expect(new Set(out.map((o) => o.name))).toEqual(new Set(['land:robinSong', 'land:titSong'])); expect(out.every((o) => o.x === 5)).toBe(true);
    out.forEach((o, k) => { if (k) expect(o.t - out[k - 1].t).toBeGreaterThanOrEqual(LAND.songs - 1e-6); });
  });
  it('a bird in the picture is silent with an enemy near', () => {
    const w = at(HOUR.gold), land = new LandLife(seeded(3)); put(w, A, ARCH.swarmer); w.bodies.x[A] = 8;
    for (let t = 0; t < T(10); t++) expect(land.step(w, DT, 0, () => 'grass', null, () => ({ x: 3, y: 1, kind: 'robin' }))).toEqual([]);
  });
  it('it is silent with an enemy near, and for a while after', () => {
    const w = at(HOUR.gold), land = new LandLife(seeded(3));
    put(w, A, ARCH.swarmer); w.bodies.x[A] = 8;
    expect(heard(w, 60, 'grass', land)).toEqual([]);
    w.bodies.hp[A] = 0;
    expect(heard(w, LAND.after - 0.5, 'grass', land)).toEqual([]);
    expect(heard(w, 30, 'grass', land).length).toBeGreaterThan(0);
  });
});

describe('the water of a land', () => {
  /** What a minute beside it sounds like: the names of what is heard once, and how many looks the river's hum was there. */
  const beside = (wet: (x: number, y: number) => boolean, pace: number, water = new LandWater(seeded(4))): { once: string[]; river: number } => {
    const once: string[] = [];
    let river = 0;
    for (let t = 0; t < T(60); t++) {
      for (const { make } of water.step(world(), DT, 0, (x, y) => (wet(x, y) ? 'water' : 'grass'), () => pace)) once.push(make().name);
      river += water.hums().length;
    }
    return { once, river };
  };
  it('a river runs past, from the side it is on', () => {
    const water = new LandWater(seeded(4)), out = beside((x) => x > 6 && x < 10, 0.85, water);
    expect(out).toEqual({ once: [], river: T(60) });
    expect(water.hums()[0].x).toBeGreaterThan(5);
  });
  it('a lake only laps at its shore', () => {
    const { once, river } = beside((x) => x > 5, 0.1);
    expect(river).toBe(0);
    expect(new Set(once)).toEqual(new Set(['shore:lap', 'shore:plop']));
  });
  it('far from both it is quiet', () => { expect(beside((x) => x > 20, 0.85)).toEqual({ once: [], river: 0 }); });
});

describe('waterfalls', () => {
  /** What is heard of a fall `away` u east of you after a second, whose water drops `drop` u. */
  const from = (away: number, drop = 18, falls = new WaterFalls(seeded(5))) => {
    const w = world(), x = w.bodies.x[0] + away, y = w.bodies.y[0];
    for (let t = 0; t < T(1); t++) falls.step(w, DT, 0, (): FallSpot => ({ x, y, which: 0, drop }));
    return falls.hums();
  };
  it('one is heard from afar, louder the nearer you are, and out of reach not at all', () => {
    expect(from(FALLS.heard + 1)).toEqual([]);
    const [far] = from(FALLS.heard - 4), [near] = from(8);
    expect(far.gain).toBeGreaterThan(0);
    expect(far.gain).toBeLessThan(near.gain);
    expect(near.gain).toBe(1);
  });
  it('a high one and a low one are two sounds', () => {
    expect(from(8)[0].plan().name).toBe('fall:high');
    expect(from(8, 3)[0].plan().name).toBe('fall:low');
  });
  it('a scene without one is silent, and so is the next scene after one', () => {
    const falls = new WaterFalls(seeded(5));
    expect(from(8, 18, falls)).toHaveLength(1);
    for (let t = 0; t < T(1); t++) falls.step(world(), DT, 0, () => null);
    expect(falls.hums()).toEqual([]);
  });
  it('the nearest spot of the nearest lip is where it is heard from', () => {
    setFalls([{ pts: [[0, 0], [10, 0], [10, 10]], drop: 18 }, { pts: [[50, 0], [60, 0]], drop: 3 }]);
    expect(fallNear(4, 3)).toEqual({ x: 4, z: 0, which: 0, drop: 18 });
    expect(fallNear(70, 4)).toEqual({ x: 60, z: 0, which: 1, drop: 3 });
    setFalls([]);
    expect(fallNear(4, 3)).toBeNull();
  });
  it('the opening has a high one beside the road past the gate, and a low one', () => {
    setFalls(fallLinesOf(opening.instances as unknown as Parameters<typeof fallLinesOf>[0]));
    const byRoad = fallNear(403, 299)!, low = fallNear(475, 385)!;
    expect(Math.hypot(byRoad.x - 403, byRoad.z - 299)).toBeLessThan(FALLS.heard / 2);
    expect(byRoad.drop).toBeGreaterThan(FALLS.high);
    expect(low.drop).toBeLessThan(FALLS.high);
    setFalls([]);
  });
});

describe('along the road', () => {
  /** The world as it stands before `cutters` or in the town, and what is heard as it plays on. */
  const heard = (w: World, secs: number, each = (): void => {}): string[] => {
    const road = new RoadLife(seeded(2)), out: string[] = [];
    road.step(w, DT, 0);
    for (let t = 0; t < T(secs); t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; each(); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); for (const { make } of road.step(w, DT, 0)) out.push(make().name); }
    return out;
  };
  const stand = (w: World, id: string, dx = 0): void => { const [x, y] = at(w, id); w.bodies.x[0] = x + dx; w.bodies.y[0] = y; };

  it('those who cut wood are heard at it until they notice you', () => {
    const w = room(1, undefined, 3, 'trip');
    stand(w, 'before-cutters');
    const out = heard(w, 12);
    expect(out.length).toBeGreaterThan(3); expect(out.filter((name) => !name.startsWith('idle:')).every((name) => name === 'work:axe')).toBe(true); expect(out).toContain('work:axe');
    const worker = foes(w).find((i) => worksAt(w, i))!;
    expect(worker).toBeDefined();
    stand(w, 'cut-0', 4); heard(w, 1);
    expect(foes(w).some((i) => worksAt(w, i))).toBe(false);
  });
  it('those who wait are heard now and then, but nobody who lies in wait or has seen you', () => {
    const w = room(1, undefined, 3, 'trip');
    stand(w, 'before-cutters'); heard(w, 5);
    const b = w.bodies, i = foes(w).find((n) => lurks(w, n))!;
    b.x[0] = b.x[i] + 14; b.y[0] = b.y[i] + 6;
    const road = new RoadLife(seeded(5)), out: string[] = [];
    for (let t = 0; t < T(30); t++) for (const { make } of road.step(w, DT, 0)) out.push(make().name);
    expect(out.length).toBeGreaterThan(4); expect(out.length).toBeLessThan(15); expect(out.every((name) => name.startsWith('idle:'))).toBe(true);
    w.trip!.stop.fill(STOPS.findIndex((s) => s.id === 'ambush') + 1);
    out.length = 0;
    for (let t = 0; t < T(20); t++) for (const { make } of road.step(w, DT, 0)) out.push(make().name);
    expect(out).toEqual([]);
  });
  it('people breathe out once, a moment after the last enemy fell', () => {
    const w = room(1, undefined, 3, 'trip'), b = w.bodies, k = STOPS.findIndex((s) => s.id === 'village');
    stand(w, STOPS[k].at); heard(w, 1);
    expect(stopPhase(w, 'village')).toBe(STOP_PHASE.fight);
    const out = heard(w, 12, () => { for (const i of foes(w)) b.hp[i] = 0; });
    expect(stopPhase(w, 'village')).toBe(STOP_PHASE.won);
    expect(out.filter((name) => name === 'folk:relief').length).toBe(1);
  });
  it('the two lamps that burn as the town is laid were not lit by anybody; shades gather once each time they come; and with them beaten each lamp is heard to catch', () => {
    const w = room(1, undefined, 3, 'trip'), b = w.bodies, all = [ARCH.shade, ARCH.follower, ARCH.tallShade], beaten = (): void => { for (const a of all) for (const i of foes(w, a)) b.hp[i] = 0; };
    const sounds = (secs: number): string[] => heard(w, secs, () => stand(w, 'town')).filter((name) => name === 'town:lamp' || name === 'shades:come');
    stand(w, 'town');
    expect(sounds(6)).toEqual([]); expect([0, 1].map((n) => w.trip!.lamps[n])).toEqual([1, 1]);
    for (let n = 0; n < 2; n++) { beaten(); expect(sounds(6)).toEqual(['shades:come']); }
    // (the tall one may have put some out)
    beaten(); const dark = w.trip!.lamps.slice(0, 5).filter((v) => !v).length;
    expect(sounds(6)).toEqual(Array.from({ length: dark }, () => 'town:lamp'));
  });
  it('the dead are heard where they come up, and those who have seen you no longer mutter', () => {
    const w = room(1, undefined, 3, 'trip2');
    stand(w, 'before-diggers'); heard(w, 1);
    stand(w, 'diggers', 4);
    const out = heard(w, 12);
    expect(out).toContain('dead:rise');
    expect(foes(w).some((i) => lurks(w, i) && w.trip!.stop[i] === STOPS.findIndex((s) => s.id === 'diggers') + 1)).toBe(false);
    expect(heard(w, 10).filter((name) => name.startsWith('idle:'))).toEqual([]);
  });
  it('a street lamp catches once', () => {
    const w = room(1, undefined, 3, 'trip'), road = new RoadLife(seeded(2)), names: string[] = [];
    stand(w, 'town'); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); road.step(w, DT, 0); w.trip!.lamps[3] = 1;
    for (let t = 0; t < 30; t++) for (const { x, y, make } of road.step(w, DT, 0)) { names.push(make().name); expect([x, y]).toEqual([townLamp(w, 3)!.x, townLamp(w, 3)!.y]); }
    expect(names).toEqual(['town:lamp']);
  });
});
