/** The trip through generated land (trip.ts): its stops wait until you come, the shadow town's lamps and shades, and whether test wizards can walk it to the end. */
import { describe, expect, it } from 'vitest';
import { AIM_UNIT, applyCheat, ARCH, ARCHETYPES, BTN, EL, doused, floorDisc, MAX_ADDED, cheatInput, FIGHT_COINS, FOES, GM_ARG, hashWorld, HELP, KIND, lurks, markerOf, MAX_SEATS, NO_INPUT, packHas, restore, SCREEN, snapshot, step, STOP_PHASE, stopPhase, STOPS, stopsNow, smoky, townLamp, townLampFails, townLampLit, TRIP, TRIP_CREWS, tripMoves, tripSpots, type Cheat, type Room, type World } from '../src';
import { spawnEnemy } from '../src/spawn';
import { castFor } from '../src/trip-stops';
import { joinSeat, registerRoom, unlock } from '../src/world';
import { wayTo } from '../src/nav';
import { roadFaults } from './road-check';
import { at, foes, room as roomOf } from './trip-walk';

/** Every road through the wilds: each has some of the stops. */
const ROADS: Room[] = ['trip', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6'];
const roads = new Map(ROADS.map((id) => [id, roomOf(1, undefined, 3, id)]));
const stopsOn = (road: Room) => STOPS.filter((s) => markerOf(roads.get(road)!.def, s.at));
/** The first road that has this stop. */
const roadOf = (id: string): Room => ROADS.find((road) => stopsOn(road).some((s) => s.id === id))!;
const room = (seats = 1, checkpoint?: string, road: Room = 'trip'): World => roomOf(seats, checkpoint, 3, road);
const still = (w: World, ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); };
/** Those of one stop. */
const of = (w: World, id: string, arch = -1): number[] => foes(w, arch).filter((i) => w.trip!.stop[i] === STOPS.findIndex((s) => s.id === id) + 1);
const put = (w: World, [x, y]: readonly [number, number]): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = x + s; w.bodies.y[s] = y; } };

describe('the trip', () => {
  // (these are on dealt lands alone: a prepared road is 6 MB of git. The deal walks each land before it is published, game/scripts/deal-lands.mjs)
  const DEALT_ONLY = ['drill', 'potmakers', 'apiary', 'crossfire', 'patrol', 'vigil', 'doorkeepers', 'circle', 'pyre', 'carried', 'stones', 'hold', 'bridge', 'calm', 'calm2', 'calm-cart', 'calm-home', 'calm-gate', 'calm-leaving', 'calm-gate-left', 'calm-back', 'calm-barn', 'calm-signe', 'calm-town', 'calm-inn', 'calm-lit', 'oldstones', 'calm-bo', 'calm-bo-there', 'calm-egil', 'calm-egil-still', 'oatfield', 'cabbages', 'loading', 'bell', 'roadhome', 'springwell', 'wallow', 'farm', 'calm-turid', 'calm-jostein', 'calm-asta', 'calm-runner', 'calm-tormod', 'calm-borghild', 'calm-eskil', 'calm-tormod-there', 'fort', 'straw', 'waterhole', 'calm-solfrid', 'calm-poles', 'calm-gaute', 'calm-vidar', 'mine', 'waterclass', 'coldclass', 'cliff', 'lake', 'lakeyard', 'lakepike', 'bedbearers', 'oldden', 'lakeknoll', 'lakestreet', 'calm-liv', 'calm-liv-home', 'calm-reidar', 'calm-arvid', 'calm-ragna', 'calm-supper', 'calm-hill', 'pit',
  // the land of the oath (oath-tale.ts)
  'cutting', 'doorbridge', 'sheepfold', 'stonecamp', 'steinar', 'whitepath', 'smallbarrows', 'hollow', 'calm-ingrid', 'calm-steinar', 'calm-aksel', 'calm-berta', 'calm-wedding', 'quilt', 'goatroad', 'chainbridge', 'lastfold', 'fleeces', 'trollpot', 'trollhollow', 'dugin', 'watchgraves', 'stronghold', 'calm-kaja', 'calm-sigurd', 'calm-anders', 'calm-gunvor', 'calm-torleif', 'calm-thursday',
];
  it('has every stop on some prepared road, but for those only dealt lands have', () => {
    expect(STOPS.filter((s) => !roadOf(s.id)).map((s) => s.id)).toEqual(DEALT_ONLY);
  });

  // (a house that the scene script stood on the road, or a lamp it shut in, can't be seen in its own numbers)
  for (const road of ROADS) it(`${road} has every marker its stops name, and can be walked from end to end and up to everybody on it`, () => {
    expect(roadFaults(room(1, undefined, road))).toEqual([]);
  });

  it('lays a stop only as somebody comes, and they keep busy until they notice', () => {
    const w = room();
    still(w, 10);
    expect(foes(w).length).toBe(0);
    put(w, at(w, 'before-cutters')); still(w, 60 * 5);
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.laid);
    expect(of(w, 'cutters').length).toBe(4);
    put(w, [at(w, 'cut-0')[0] + 4, at(w, 'cut-0')[1]]); still(w, 2);
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.fight);
  });

  /** Holds the wizard where they are, unhurt, for so many s. `each` may look every tick. */
  const hold = (w: World, secs: number, each = (): void => {}): void => { const [x, y] = [w.bodies.x[0], w.bodies.y[0]]; for (let t = 0; t < secs * 60; t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.x[0] = x; w.bodies.y[0] = y; still(w, 1); each(); } };

  it('those who wait stroll and look about near their place, start nothing by it, and stand still in an ambush', () => {
    /** How far each gets from where it first stood, and how often it goes from standing to walking, with a wizard `off` u away for `secs`. */
    const watch = (w: World, who: () => number[], x: number, y: number, off: number, secs: number) => {
      const far = new Map<number, number>(), starts = new Map<number, number>(), from = new Map<number, [number, number]>(), went = new Set<number>(), b = w.bodies;
      for (let t = 0; t < secs * 60; t++) {
        put(w, [x + off, y]); b.hp[0] = 100; still(w, 1);
        if (t >= 120) for (const i of who()) { // (they have found their spot by then)
          const [ax, ay] = from.get(i) ?? [b.x[i], b.y[i]], walks = Math.hypot(b.vx[i], b.vy[i]) > 0.05;
          from.set(i, [ax, ay]);
          far.set(i, Math.max(far.get(i) ?? 0, Math.hypot(b.x[i] - ax, b.y[i] - ay)));
          if (walks && !went.has(i)) starts.set(i, (starts.get(i) ?? 0) + 1);
          if (walks) went.add(i); else went.delete(i);
        }
      }
      return { far: [...far.values()], starts: [...starts.values()] };
    };
    const w = room(1, undefined, roadOf('callers')), m = markerOf(w.def, STOPS.find((s) => s.id === 'callers')!.at)!, all = watch(w, () => of(w, 'callers'), m.x, m.y, 24, 40);
    expect(stopPhase(w, 'callers')).toBe(STOP_PHASE.laid);
    expect(all.far.filter((d) => d > 0.5).length).toBeGreaterThan(all.far.length / 2);
    expect(Math.max(...all.far)).toBeLessThan(2 * TRIP.idles.roams + 1.5);
    expect(Math.max(...all.starts)).toBeLessThan(30); // a walk now and then, not a step and a stop

    const v = room(), spot = tripSpots(v)[2], a = { x: spot.x, y: spot.y };
    expect(tripMoves.add(v, 1, spot.id)).toBe(true);
    const band = watch(v, () => foes(v).filter((i) => v.trip!.stop[i] > STOPS.length), a.x, a.y, 20, 40);
    expect(band.far.length).toBeGreaterThan(3);
    expect(band.far.filter((d) => d > 0.5).length).toBeGreaterThan(band.far.length / 2);
    expect(Math.max(...band.starts)).toBeLessThan(40);

    const u = room(1, undefined, roadOf('ambush')), at0 = STOPS.find((s) => s.id === 'ambush')!, c = markerOf(u.def, at0.at)!;
    const hid = watch(u, () => of(u, 'ambush').filter((i) => at0.who[u.trip!.place[i]][2] < 2), c.x, c.y, 24, 15);
    expect(hid.far.length).toBeGreaterThan(3);
    expect(Math.max(...hid.far)).toBeLessThan(0.5);
  });

  it('nobody notices a wizard by strolling towards him', () => {
    let tried = 0;
    for (const id of ['taken', 'pickets', 'brawl']) for (let d = 0; d < 8; d++) {
      const s = STOPS.find((q) => q.id === id)!, w = room(1, undefined, roadOf(id)), m = markerOf(w.def, s.who[0][0])!, off = s.crews[s.who[0][2]].sees + 1;
      const x = m.x + off * Math.cos(d * Math.PI / 4), y = m.y + off * Math.sin(d * Math.PI / 4);
      if (s.who.some(([at, , crew]) => { const p = markerOf(w.def, at)!; return Math.hypot(p.x - x, p.y - y) < s.crews[crew].sees + 0.9; })) continue; // (somebody else's place is nearer)
      tried++;
      for (let t = 0; t < 30 * 60; t++) { put(w, [x, y]); w.bodies.hp[0] = 100; still(w, 1); }
      expect(stopPhase(w, id), `${id} ${d}`).toBe(STOP_PHASE.laid);
    }
    expect(tried).toBeGreaterThan(4);
  });

  it('a runner fetches the others, and nobody comes if he is stopped', () => {
    for (const s of STOPS.filter((q) => q.runner)) {
      const r = s.runner!, lies = (w: World, crew: number): number => foes(w).filter((i) => { const n = w.trip!.place[i], p = n < s.who.length ? s.who[n] : s.more[(n - s.who.length) % s.more.length]; return w.trip!.stop[i] === STOPS.indexOf(s) + 1 && n < s.who.length && p[2] === crew && !lurks(w, i); }).length; // (without those who close the way out: nobody fetches them)
      const start = (): [World, number] => {
        const w = room(1, undefined, roadOf(s.id));
        put(w, s.id === 'ambush' ? at(w, 'trap') : [at(w, s.who[r.n][0])[0] + 5, at(w, s.who[r.n][0])[1] + 4]); still(w, 2);
        expect(stopPhase(w, s.id), s.id).toBe(STOP_PHASE.fight);
        return [w, foes(w).find((i) => w.trip!.place[i] === r.n && w.trip!.stop[i] === STOPS.indexOf(s) + 1)!];
      };
      const [w] = start();
      let came = -1, t = 0;
      hold(w, 20, () => { t++; if (came < 0 && lies(w, r.wakes)) came = t / 60; });
      expect(came, s.id).toBeGreaterThan(2);
      expect(came, s.id).toBeLessThan(16);
      const [v, i] = start();
      v.bodies.hp[i] = 0; hold(v, 20);
      expect(lies(v, r.wakes), s.id).toBe(0);
      if (s.id !== 'ambush') continue;
      for (const j of foes(v)) v.bodies.hp[j] = 0;
      const purse = packHas(v, 'coin');
      still(v, 3); expect(stopPhase(v, s.id)).toBe(STOP_PHASE.won);
      still(v, 30); expect(packHas(v, 'coin') - purse).toBe(FIGHT_COINS);   // (once, however long you stand there)
    }
    // with the camp beaten there is nobody to fetch at the cart
    const w = room(1, 'ambush'), here = (): number => stopsNow(w).find((q) => q.id === 'ambush')!.foes, all = here();
    put(w, at(w, 'way-0')); expect(tripMoves.skip(w, 'camp')).toBe(true);
    expect(here()).toBeLessThan(all);
    put(w, at(w, 'trap')); hold(w, 20);
    expect(of(w, 'ambush').length).toBe(9);
  });

  it.each(['cutters', 'ambush', 'village', 'added'])('a game master has a runner fetch a crew more, or keeps everybody from running: %s', (id) => {
    const come = (w: World): number[] => foes(w).filter((i) => w.trip!.place[i] >= 200);
    for (const stop of [false, true]) {
      const w = room(1, id === 'added' ? 'cutters' : id), named = STOPS.findIndex((s) => s.id === id);
      put(w, at(w, id === 'village' ? 'way-15' : 'way-0')); still(w, 1);
      const spot = tripSpots(w)[1]?.id;
      if (id === 'added') expect(tripMoves.add(w, 2, spot)).toBe(true);
      const k = named >= 0 ? named : STOPS.length, now = () => stopsNow(w).find((s) => s.k === k)!, had = now().foes;
      expect(tripMoves.help(w, k, 2), id).toBe(true);
      expect(now().foes, id).toBe(had + 6);
      if (named >= 0) { expect(tripMoves.scale(w, id, 1)).toBe(true); expect(now().help).toBe(2); tripMoves.scale(w, id, 0); }
      const r = STOPS[named]?.runner, place = r?.n ?? 3;
      const [x, y] = id === 'added' ? at(w, `way-${spot}`) : id === 'ambush' ? at(w, 'trap') : at(w, STOPS[named].who[place][0]);
      put(w, [x + 5, y + (id === 'ambush' ? 0 : 4)]); still(w, 3);
      expect(now().phase, id).toBe(STOP_PHASE.fight);
      if (stop) w.bodies.hp[foes(w).find((i) => w.trip!.stop[i] === k + 1 && w.trip!.place[i] === place)!] = 0;
      let near = Infinity, first = Infinity;
      hold(w, 40, () => { for (const i of come(w)) { const d = Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]); if (first === Infinity) first = d; near = Math.min(near, d); } });
      if (stop) { expect(come(w).length, id).toBe(0); expect(now().runner, id).toBe('stopped'); continue; }
      expect(come(w).length, id).toBe(6); expect(first, id).toBeGreaterThan(SCREEN.halfH); expect(near, id).toBeLessThan(3);
      // (walk off, and they come after you like the rest)
      if (id === 'ambush') { const [ox, oy] = at(w, 'way-9'); put(w, [ox, oy]); near = Infinity; hold(w, 30, () => { for (const i of come(w)) near = Math.min(near, Math.hypot(w.bodies.x[i] - ox, w.bodies.y[i] - oy)); }); expect(near).toBeLessThan(3); }
      const snap = snapshot(w); still(w, 100); const h = hashWorld(w); restore(w, snap); still(w, 100); expect(hashWorld(w)).toBe(h);
      // (beaten there, they are still about the next time, and busy)
      w.bodies.hp[0] = -200; still(w, 60 * (TRIP.again + 1)); w.bodies.hp[0] = -200; still(w, 60 * (TRIP.again + 1));
      expect(come(w).length, id).toBe(6);
      for (let n = 0; n < 2; n++) { for (const i of foes(w)) w.bodies.hp[i] = 0; still(w, 5); } // (with all of them beaten, those who close the way out come at once)
      expect(now().phase, id).toBe(STOP_PHASE.won);
    }
  });

  it('those in a fight give up once the party has left them far behind, and are all there again when it comes back', () => {
    const w = room(1, 'cutters'), of = (): number => foes(w).filter((i) => w.trip!.stop[i] === STOPS.findIndex((s) => s.id === 'cutters') + 1).length;
    put(w, at(w, 'cut-0')); still(w, 60);
    const all = of(); expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.fight); expect(all).toBeGreaterThan(3);
    w.bodies.hp[foes(w)[0]] = 0; still(w, 30);
    const far = [...Array(60).keys()].map((n) => `way-${n}`).find((id) => markerOf(w.def, id) && Math.hypot(at(w, id)[0] - at(w, 'cut-0')[0], at(w, id)[1] - at(w, 'cut-0')[1]) > TRIP.lay * TRIP.leaves + 30)!;
    put(w, at(w, far)); hold(w, 2);
    expect([stopPhase(w, 'cutters'), of()]).toEqual([STOP_PHASE.ahead, 0]);
    put(w, at(w, 'before-cutters')); still(w, 5);
    expect(of()).toBe(all);
  });

  it('a game master sends help only where somebody can fetch it', () => {
    const come = (w: World): number[] => foes(w).filter((i) => w.trip!.place[i] >= 200);
    const w = room(1, 'cutters'); put(w, at(w, 'way-0')); still(w, 1);
    expect(tripMoves.help(w, STOPS.findIndex((s) => s.id === 'ambush'), HELP.none)).toBe(true);
    expect(stopsNow(w).find((s) => s.id === 'ambush')).toMatchObject({ runner: 'none', coming: 0 });
    for (const id of ['town', 'camp']) expect(tripMoves.help(w, STOPS.findIndex((s) => s.id === id), 1), id).toBe(false); // (nobody runs there)
    // (the camp skipped, so only those the game master sends come to the cart)
    const v = room(1, 'cutters'), cart = STOPS.findIndex((s) => s.id === 'ambush'); put(v, at(v, 'way-0')); still(v, 1);
    expect(tripMoves.skip(v, 'camp')).toBe(true); expect(tripMoves.help(v, cart, 2)).toBe(true);
    expect(stopsNow(v).find((q) => q.k === cart)!.coming).toBe(6);
    put(v, at(v, 'trap')); hold(v, 25);
    expect(come(v).length).toBe(6); expect(of(v, 'ambush').length).toBe(15);
    expect(tripMoves.help(w, STOPS.length, 1)).toBe(false);
  });

  it('nobody of the ambush is on the screen as you come up to the cart, and they come at you from both sides', () => {
    const w = room(1, 'ambush'), b = w.bodies, [x, y] = at(w, 'trap'), [x0, y0] = at(w, 'before-ambush'), seen: string[] = [];
    for (let u = 0; u <= 1; u += 0.02) {
      put(w, [x0 + (x - x0) * u, y0 + (y - y0) * u]); still(w, 1);
      if (stopPhase(w, 'ambush') !== STOP_PHASE.laid) break;
      // (the camera shows about 20 u to the sides, 18 up and 10 down of whoever stands on the road)
      for (const i of foes(w)) if (Math.abs(b.x[i] - b.x[0]) < 20 && b.y[i] - b.y[0] > -18 && b.y[i] - b.y[0] < 10) seen.push(`${w.trip!.place[i]} from ${Math.round(b.x[0])}, ${Math.round(b.y[0])}`);
    }
    expect(seen).toEqual([]);
    put(w, [x, y]);
    const sides = new Set<number>();
    hold(w, 14, () => { for (const i of foes(w)) if (Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 5) sides.add((b.x[i] < b.x[0] ? 1 : 0) + (b.y[i] < b.y[0] ? 2 : 0)); });
    expect(sides.size).toBeGreaterThan(2);
  });

  /** Whoever is there of the town's shades, by kind, and all of them gone at once. */
  const shades = (w: World): number[] => [ARCH.shade, ARCH.follower, ARCH.tallShade].map((a) => foes(w, a).length);
  const fell = (w: World): void => { for (const a of [ARCH.shade, ARCH.follower, ARCH.tallShade]) for (const i of foes(w, a)) w.bodies.hp[i] = 0; };
  /** Ticks with the wizard well, wherever it is put. */
  const well = (w: World, n: number): void => { for (let t = 0; t < n; t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; still(w, 1); } };

  it('the dark town\'s shades come three times, and with the last of them gone every lamp burns', () => {
    const w = room(1, 'town'), seen: number[][] = [];
    put(w, at(w, 'town')); well(w, 30);
    for (let n = 0; n < TRIP.town.comes.length; n++) { seen.push(shades(w)); expect(stopPhase(w, 'town')).toBe(STOP_PHASE.fight); fell(w); well(w, 60 * 7); }
    expect(seen).toEqual([[3, 0, 0], [1, 2, 0], [2, 0, 1]]);
    expect([stopPhase(w, 'town'), ...shades(w)]).toEqual([STOP_PHASE.won, 0, 0, 0]);
    expect([0, 1, 2, 3, 4].every((n) => townLampLit(w, n))).toBe(true);
  });

  it('a shade is smoke in the dark town until it is in a lamp\'s light, where it comes in on its feet; any other shade on the road stays out', () => {
    const w = room(1, 'town'), l = townLamp(w, 0)!, b = w.bodies;
    put(w, [l.x, l.y + 0.8]); well(w, 1); fell(w); well(w, 2);
    const i = spawnEnemy(w, ARCH.shade, l.x, l.y - TRIP.town.light - 3), other = spawnEnemy(w, ARCH.shade, l.x + 3, l.y - TRIP.town.light - 3);
    w.trip!.stop[i] = STOPS.findIndex((s) => s.id === 'town') + 1;
    let smoke = 0, feet = 0, near = Infinity;
    for (let t = 0; t < 60 * 6; t++) {
      put(w, [l.x, l.y + 0.8]); well(w, 1);
      const d = Math.hypot(b.x[i] - l.x, b.y[i] - l.y);
      if (d > TRIP.town.light) smoke += +smoky(w, i); else if (!smoky(w, i)) feet++; else expect.unreachable('smoke in the light');
      near = Math.min(near, Math.hypot(b.x[other] - l.x, b.y[other] - l.y)); expect(smoky(w, other)).toBe(false);
    }
    expect(smoke).toBeGreaterThan(5); expect(feet).toBeGreaterThan(60); expect(near).toBeGreaterThan(TRIP.town.light - 1);
  });

  it('Fire lights a lamp in the dark town, which ends nothing, and a tall shade\'s arm puts it out', () => {
    const w = room(1, 'town'), l = townLamp(w, 0)!, b = w.bodies;
    put(w, [l.x + 1.5, l.y]); well(w, 5);
    const burn = (secs: number): void => { for (let t = 0; t < secs * 60; t++) { for (const i of b.kind.keys()) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.lamp) b.burn[i] = 1; well(w, 1); } }, lit = (): number => [0, 1, 2, 3, 4].filter((n) => townLampLit(w, n)).length;
    burn(TRIP.town.catches / 2); expect(lit()).toBe(TRIP.town.lit); // (one touch isn't enough)
    burn(TRIP.town.catches); expect(lit()).toBe(5);
    expect(stopPhase(w, 'town')).toBe(STOP_PHASE.fight);
    const i = spawnEnemy(w, ARCH.tallShade, l.x - 5, l.y); w.trip!.stop[i] = STOPS.findIndex((s) => s.id === 'town') + 1;
    for (let t = 0; t < 60 * 8 && townLampLit(w, 0); t++) { put(w, [l.x + 1.5, l.y]); well(w, 1); }
    expect(townLampLit(w, 0)).toBe(false);
  });

  it('a shade in a lamp\'s light drinks it until it goes out; with none there, or with Fire on it, it has all its light again', () => {
    const w = room(1, 'town'), l = townLamp(w, 0)!, b = w.bodies, far = at(w, 'before-town'), town = STOPS.findIndex((s) => s.id === 'town') + 1;
    put(w, far); well(w, 1); fell(w); well(w, 1);
    const i = spawnEnemy(w, ARCH.shade, l.x + 3, l.y); w.trip!.stop[i] = town; b.stun[i] = 9999;
    const stands = (secs: number): void => { for (let t = 0; t < secs * 60; t++) { b.x[i] = l.x + 3; b.y[i] = l.y; well(w, 1); } };
    stands(TRIP.town.drains / 2); expect(townLampFails(w, 0)).toBeCloseTo(0.5, 1); expect(townLampFails(w, 1)).toBe(0);
    for (const q of b.kind.keys()) if (b.kind[q] === KIND.enemy && b.arch[q] === ARCH.lamp) b.burn[q] = 1;
    stands(0.1); expect(townLampFails(w, 0)).toBeLessThan(0.05);
    stands(TRIP.town.drains * 0.9); expect(townLampLit(w, 0)).toBe(true); stands(TRIP.town.drains * 0.2); expect(townLampLit(w, 0)).toBe(false);
  });

  it('a shade strikes wizards, never the townsfolk, and a lamp it drank from burns up again once the town is won', () => {
    const w = room(1, 'town'), l = townLamp(w, 0)!, b = w.bodies, town = STOPS.findIndex((s) => s.id === 'town');
    put(w, [l.x, l.y + 2]); well(w, 1); fell(w); well(w, 1);
    const folk = [...b.kind.keys()].find((q) => b.kind[q] === KIND.ally)!, i = spawnEnemy(w, ARCH.shade, l.x + 1.8, l.y); w.trip!.stop[i] = town + 1;
    const hp = b.hp[folk]; let hurt = false;
    for (let t = 0; t < 60 * 8; t++) { b.x[folk] = l.x + 1; b.y[folk] = l.y; put(w, [l.x, l.y]); b.hp[0] = b.maxHp[0]; still(w, 1); hurt ||= b.hp[0] < b.maxHp[0]; }
    expect([b.hp[folk], hurt]).toEqual([hp, true]);
    for (let t = 0; t < 60 * 90 && stopPhase(w, 'town') !== STOP_PHASE.won; t++) { fell(w); well(w, 1); }
    w.trip!.lamps[0] = 1; w.trip!.heat[0] = 300;
    well(w, 1); expect(townLampFails(w, 0)).toBeGreaterThan(0.3);
    well(w, 60 * 6); expect(townLampFails(w, 0)).toBe(0);
  });

  it('whoever falls in the dark town meets those who came last once more, and none from before', () => {
    const w = room(1, 'town'); put(w, at(w, 'town')); well(w, 30); fell(w); well(w, 60 * 7);
    expect(shades(w)).toEqual([1, 2, 0]);
    // (the first time down it gets up by itself)
    const [x] = at(w, 'before-town'); for (let t = 0; t < 60 * 12 && Math.abs(w.bodies.x[0] - x) > 3; t++) { if (!w.bodies.downed[0]) w.bodies.hp[0] = 0; still(w, 1); }
    expect([Math.abs(w.bodies.x[0] - x) < 3, ...shades(w)]).toEqual([true, 0, 0, 0]);
    const town = () => stopsNow(w).find((q) => q.id === 'town')!; expect([town().foes, town().later]).toEqual([0, 6]);
    put(w, at(w, 'town')); well(w, 60 * 3); expect(shades(w)).toEqual([1, 2, 0]); expect([town().foes, town().later]).toEqual([3, 3]);
  });

  it('Water puts a fire on the ground out, and Fire lights it again', () => {
    const w = room(1, 'camp'), [x, y] = at(w, 'fire');
    still(w, 1); expect(doused(w, -1)).toBe(false);
    floorDisc(w, x, y, 1, EL.water); still(w, 1); expect(doused(w, -1)).toBe(true);
    still(w, 60 * 20); expect(doused(w, -1)).toBe(true);
    floorDisc(w, x, y, 1, EL.fire); still(w, 1); expect(doused(w, -1)).toBe(false);
  });

  it('Cold puts it out too: a burst or a delayed blast over it, or a freezing fog on it', () => {
    for (const [els, how] of [[[EL.cold], BTN.weapon], [[EL.cold], BTN.area], [[EL.earth, EL.cold], BTN.area]] as const) {
      const w = room(1, 'camp'), [x, y] = at(w, 'fire'), off = how === BTN.area ? 5 : 2;
      put(w, [x - off, y]); for (const el of els) { unlock(w, el, 4); w.seats.runes[el - 1] = 4; } still(w, 1); expect(doused(w, -1)).toBe(false);
      for (let t = 0; t < 90; t++) step(w, [{ ...NO_INPUT, aimX: how === BTN.area ? Math.round(off / AIM_UNIT) : 0, press0: els[t] ?? 0, buttons: t === 6 ? how : 0 }]);
      expect(doused(w, -1), `${els} ${how}`).toBe(true);
    }
  });

  it('a stop can be passed by or laid again before the party gets there', () => {
    const w = room(1, 'ambush');
    put(w, at(w, 'way-0')); expect(tripMoves.skip(w, 'ambush')).toBe(true); put(w, at(w, 'trap')); still(w, 30);
    expect(foes(w).length).toBe(0);
    expect(tripMoves.reset(w, 'ambush')).toBe(false); // (not under their eyes)
    put(w, at(w, 'way-0')); expect(tripMoves.reset(w, 'ambush')).toBe(true);
    put(w, at(w, 'trap')); still(w, 2);
    expect(foes(w).length).toBe(6);
  });

  it('those who close the way out come up the road behind the party and is there again the next time', () => {
    const fight = (by: number): [World, number] => { const w = room(1, 'cutters'); put(w, at(w, 'way-0')); expect(tripMoves.scale(w, 'cutters', by)).toBe(true); put(w, at(w, 'before-cutters')); still(w, 60); put(w, [at(w, 'cut-0')[0] + 4, at(w, 'cut-0')[1]]); still(w, 2); return [w, of(w, 'cutters').length]; };
    const [w, had] = fight(1), [, plain] = fight(0), k = STOPS.findIndex((s) => s.id === 'cutters'), first = STOPS[k].who.length;
    expect(had).toBe(plain);
    const late = (): number[] => of(w, 'cutters').filter((i) => w.trip!.place[i] >= first && w.trip!.place[i] < 200);
    let off = 0;
    hold(w, TRIP.closes.secs + 1, () => { if (!off && late().length) off = Math.min(...late().map((i) => Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]))); });
    expect(off).toBeGreaterThan(SCREEN.halfH);
    expect(late().length).toBeGreaterThan(0);
    for (let n = 0; n < 2; n++) { w.bodies.hp[0] = -200; still(w, 60 * (TRIP.again + 1)); } // (one alone gets up by themselves the first time)
    expect(late().length).toBe(0);
    // (and with everybody else beaten sooner, they come at once: the fight isn't won before)
    const [v] = fight(1); for (const i of of(v, 'cutters')) v.bodies.hp[i] = 0;
    still(v, 3); expect(stopPhase(v, 'cutters')).toBe(STOP_PHASE.fight); expect(of(v, 'cutters').length).toBeGreaterThan(0);
  });

  it('whoever follows a crew waits their whole time from when it woke, however long the fight before it took', () => {
    const w = room(1, undefined, roadOf('dig')), up = (): number => stopsNow(w).find((s) => s.id === 'dig')!.later;
    put(w, at(w, 'dig-guard-0')); still(w, 3);
    for (const i of of(w, 'dig')) if (w.trip!.place[i] < 2) w.bodies.hp[i] = 0;
    put(w, at(w, 'before-dig')); hold(w, 20);
    const all = up(); expect(all).toBeGreaterThan(0);
    put(w, at(w, 'dig-0')); hold(w, 2); expect(up()).toBe(all);
    hold(w, 20); expect(up()).toBeLessThan(all);
  });

  it('a stop ahead can be made bigger or smaller, and never one in sight, in a fight or beaten', () => {
    const count = (id: string, by: number): number => {
      const w = room(1, undefined, roadOf(id));
      put(w, at(w, 'way-0')); expect(tripMoves.scale(w, id, by)).toBe(true);
      const m = at(w, STOPS.find((s) => s.id === id)!.at);
      put(w, [m[0] + 60, m[1]]); w.bodies.hp[0] = 1e6; still(w, 1);
      const now = stopsNow(w).find((s) => s.id === id)!; return now.foes + now.later;
    };
    for (const id of STOPS.map((s) => s.id).filter(roadOf)) {
      const n = [-2, 0, 3].map((by) => count(id, by));
      expect(n[0], id).toBeGreaterThan(1); expect(n[0], id).toBeLessThan(n[1]); expect(n[2], id).toBeGreaterThan(n[1]);
    }
    const w = room(1, 'camp');
    put(w, [at(w, 'fire')[0] + 20, at(w, 'fire')[1]]); still(w, 1);
    expect(tripMoves.scale(w, 'camp', 1)).toBe(false);
    expect(tripMoves.scale(w, 'nowhere', 1)).toBe(false);
  });

  it('a crew can be added at every free spot ahead, reached on foot, beaten and rolled back', () => {
    const w = room(1, 'camp');
    put(w, at(w, 'way-0')); still(w, 1);
    const spots = tripSpots(w);
    expect(spots.length).toBeGreaterThan(5);
    expect(tripMoves.add(w, 0, 0)).toBe(false);
    expect(tripMoves.add(w, TRIP_CREWS.length, spots[0].id)).toBe(false);
    for (const p of spots) TRIP_CREWS.forEach((c, crew) => {
      const v = room(1, 'camp');
      put(v, at(v, 'way-0')); still(v, 1);
      expect(tripMoves.add(v, crew, p.id)).toBe(true);
      expect(tripMoves.add(v, crew, p.id)).toBe(false);
      put(v, [p.x + 30, p.y]); step(v, Array.from({ length: MAX_SEATS }, () => NO_INPUT));
      const own = foes(v).filter((i) => v.trip!.stop[i] > STOPS.length);
      expect(own.length, `${c.id} at ${p.id}`).toBe(c.who.length + TRIP.base * c.more.length);
      // everybody stands on ground that joins the road
      for (const i of own) {
        const [x, y] = [v.bodies.x[i], v.bodies.y[i]];
        [v.bodies.x[0], v.bodies.y[0]] = [p.x, p.y];
        for (let n = 0; n < 20 && Math.hypot(v.bodies.x[0] - x, v.bodies.y[0] - y) > 0.3; n++) { const [a, b] = wayTo(v, 0, x, y), d = Math.hypot(a - v.bodies.x[0], b - v.bodies.y[0]) || 1, k = Math.min(1, 0.5 / d); v.bodies.x[0] += (a - v.bodies.x[0]) * k; v.bodies.y[0] += (b - v.bodies.y[0]) * k; }
        expect(Math.hypot(v.bodies.x[0] - x, v.bodies.y[0] - y), `${c.id} at ${p.id}`).toBeLessThan(0.7);
      }
    });
    const back = snapshot(w), p = spots[2];
    tripMoves.add(w, 3, p.id); put(w, [p.x + 5, p.y]); still(w, 60);
    expect(stopsNow(w).find((q) => q.k === STOPS.length)!.phase).toBe(STOP_PHASE.fight);
    for (const i of foes(w)) w.bodies.hp[i] = 0;
    still(w, 5);
    expect(stopsNow(w).find((q) => q.k === STOPS.length)!.phase).toBe(STOP_PHASE.won);
    restore(w, back);
    expect(tripSpots(w)).toEqual(spots);
  });

  /** The trip's land with far more road markers, as a wide land has them. */
  const WIDE = 'landb1test00' as Room;
  const wideRoom = (): World => {
    const def = roads.get('trip')!.def, ways = def.markers.filter((m) => /^way-\d+$/.test(m.id)), n = 90;
    const more = Array.from({ length: n }, (_, k) => { const f = (k / (n - 1)) * (ways.length - 1), i = Math.min(ways.length - 2, Math.floor(f)), a = at(roads.get('trip')!, `way-${i}`), b = at(roads.get('trip')!, `way-${i + 1}`); return { ...ways[0], id: `way-${k}`, x: a[0] + (b[0] - a[0]) * (f - i), y: a[1] + (b[1] - a[1]) * (f - i) }; });
    registerRoom(WIDE, { ...def, id: WIDE, markers: [...def.markers.filter((m) => !ways.includes(m)), ...more, { ...ways[0], id: 'road-0-0' }] });
    return room(1, undefined, WIDE);
  };

  it('on a wide land the day goes by the ground covered, not by how far across it somebody is', () => {
    const w = wideRoom(), last = at(w, 'way-88');
    put(w, last); still(w, 5);
    expect(w.trip!.far[0]).toBeLessThan(0.01);
    const v = wideRoom(); put(v, at(v, 'way-0')); still(v, 2);
    const from = v.bodies.x[0];
    for (let t = 0; t < 100; t++) { v.bodies.x[0] += 0.5; still(v, 1); }
    const gone = v.bodies.x[0] - from;
    expect(v.trip!.far[0]).toBeGreaterThan(0);
    expect(v.trip!.far[0]).toBeLessThanOrEqual(gone / (90 * TRIP.wayApart) + 1e-9);
  });

  it('on a wide land every spot offered takes a crew and its help, through the byte a move travels in', () => {
    const w = wideRoom(); put(w, at(w, 'way-0')); still(w, 1);
    const spots = tripSpots(w);
    expect(spots.length).toBeGreaterThan(12);
    expect(new Set(spots.map((p) => `${p.x},${p.y}`)).size).toBe(spots.length);
    for (const p of spots) {
      expect(p.id).toBeLessThan(32);
      const v = wideRoom(); put(v, at(v, 'way-0')); still(v, 1);
      expect(applyCheat(v, { do: 'gmAdd', arg: GM_ARG.add(3, p.id) }), `spot ${p.id}`).toBe(true);
      expect(stopsNow(v).find((s) => s.spot === p.id)).toMatchObject({ x: p.x, y: p.y });
      expect(applyCheat(v, { do: 'gmHelpAt', arg: GM_ARG.help(p.id, 1) }), `help at ${p.id}`).toBe(true);
    }
    // whoever falls there gets up near by, not at the marker with the number before it
    const v = wideRoom(); put(v, at(v, 'way-0')); still(v, 1);
    const p = spots[4]; expect(tripMoves.add(v, 0, p.id)).toBe(true);
    put(v, [p.x + 3, p.y]); still(v, 3);
    for (let t = 0; t < 60 * (TRIP.again + 1); t++) { if (t < 60) v.bodies.hp[0] = 0; still(v, 1); }
    expect(v.bodies.hp[0]).toBeGreaterThan(0);
    const back = Math.hypot(v.bodies.x[0] - p.x, v.bodies.y[0] - p.y);
    expect(back).toBeGreaterThan(15); expect(back).toBeLessThan(60);
    // behind them too, once they are out of sight: on a wide land people come back
    put(w, at(w, 'way-88')); still(w, 1);
    expect(tripSpots(w).some((p) => p.id === 2)).toBe(true);
  });

  /** Everybody falls at once; steps until they are up. */
  const wipe = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) w.bodies.hp[s] = -200; still(w, 60 * (TRIP.again + 1)); };

  it('gets the party up before the fight they fell in, and on quiet road where they lie', () => {
    const w = room(2, 'village');
    // (they ran past the town: it is still on)
    expect(tripMoves.reset(w, 'town')).toBe(true); put(w, at(w, 'town')); still(w, 10);
    expect(stopPhase(w, 'town')).toBe(STOP_PHASE.fight);
    put(w, at(w, 'raid-3')); still(w, 60);
    expect(stopPhase(w, 'village')).toBe(STOP_PHASE.fight);
    wipe(w);
    expect(Math.abs(w.bodies.x[0] - at(w, 'before-village')[0])).toBeLessThan(3);
    const q = room(1, 'camp');
    put(q, at(q, 'way-0')); expect(tripMoves.skip(q, 'camp')).toBe(true); put(q, at(q, 'way-2')); still(q, 5); wipe(q);
    expect(q.bodies.downed[0]).toBe(0);
    expect(Math.hypot(q.bodies.x[0] - at(q, 'way-2')[0], q.bodies.y[0] - at(q, 'way-2')[1])).toBeLessThan(3);
    expect(stopPhase(q, 'camp')).toBe(STOP_PHASE.won);
  });

  it('brings fewer each time from the second that the whole party goes down at one stop, and never nobody', () => {
    const w = room(2, 'part', 'trip2'), id = 'besieged', sizes: number[] = [];
    // (somebody has a hand on the mouse: a seat nobody is at doesn't count as down)
    const there = (ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, () => ({ ...NO_INPUT, aimX: 32 }))); };
    for (let n = 0; n < 5; n++) {
      put(w, at(w, id)); there(30);
      sizes.push(of(w, id).length + stopsNow(w).find((q) => q.id === id)!.later);
      w.bodies.hp[0] = w.bodies.hp[1] = -200; there(60 * (TRIP.again + 1));
    }
    expect(sizes[1]).toBe(sizes[0]);
    expect(sizes[2]).toBeLessThan(sizes[1]);
    expect(sizes[3]).toBeLessThan(sizes[2]);
    expect(sizes[4]).toBeGreaterThan(3);
  });

  it('brings fewer of those still standing, when some have fallen already', () => {
    const w = room(2, undefined, 'trip4'), id = 'callers', left: number[] = [];
    for (let n = 0; n < 3; n++) {
      put(w, at(w, id));
      for (let t = 0; t < 20; t++) step(w, Array.from({ length: MAX_SEATS }, () => ({ ...NO_INPUT, aimX: 32 })));
      if (!n) { const all = of(w, id); w.bodies.hp[all[all.length - 1]] = 0; }
      w.bodies.hp[0] = w.bodies.hp[1] = -200;
      for (let t = 0; t < 60 * (TRIP.again + 1); t++) step(w, Array.from({ length: MAX_SEATS }, () => ({ ...NO_INPUT, aimX: 32 })));
      left.push(of(w, id).length);
    }
    expect(left[0]).toBeGreaterThan(2);
    expect(left[1]).toBeLessThan(left[0]);
  });

  it('the camp can be passed by, and whoever crosses the bend has left the road round it behind', () => {
    const w = room(1), out = (): number[] => tripSpots(w).map((p) => p.id);
    for (const n of [0, 2, 4, 6, 8, 10]) { put(w, at(w, `way-${n}`)); still(w, 2); }
    expect(stopPhase(w, 'camp')).not.toBe(STOP_PHASE.fight);
    expect(tripMoves.replay(w, 'camp', 0)).toBe(false); // (never been there)
    const v = room(1);
    put(v, at(v, 'way-3')); still(v, 5); put(v, at(v, 'behind-camp')); still(v, 5);
    expect(Math.min(...tripSpots(v).map((p) => p.id))).toBeGreaterThan(12);
    put(v, at(v, 'guard-1')); still(v, 5);
    expect(stopPhase(v, 'camp')).toBe(STOP_PHASE.fight);
    put(v, at(v, 'behind-camp')); wipe(v);
    expect(Math.hypot(v.bodies.x[0] - at(v, 'behind-camp')[0], v.bodies.y[0] - at(v, 'behind-camp')[1])).toBeLessThan(4);
    expect(out().length).toBeGreaterThan(0);
    expect(tripMoves.replay(v, 'camp', 0)).toBe(true);
  });

  it('brings a late friend in beside the others', () => {
    const w = room(1, 'town'); still(w, 5);
    joinSeat(w, 1); still(w, 2);
    expect(Math.abs(w.bodies.x[1] - w.bodies.x[0])).toBeLessThan(3);
  });

  it('shades go round a lamp\'s light to somebody behind it', () => {
    const w = room(1, 'town'), l = townLamp(w, 0)!;
    put(w, [l.x, l.y + TRIP.town.light + 2]); still(w, 1);
    const i = spawnEnemy(w, ARCH.shade, l.x + 1, l.y - TRIP.town.light - 2);
    let near = Infinity;
    for (let t = 0; t < 60 * 8; t++) { still(w, 1); w.bodies.hp[0] = w.bodies.maxHp[0]; near = Math.min(near, Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])); }
    expect(near).toBeLessThan(1.6);
  });

  it('plays on the same from a snapshot, as a rollback needs', () => {
    const w = room(2, 'town'); put(w, at(w, 'town')); still(w, 300);
    const snap = snapshot(w); still(w, 200);
    const h = hashWorld(w); restore(w, snap); still(w, 200);
    expect(hashWorld(w)).toBe(h);
  });

  it('a kind of enemy is tuned in all who come and in those who haven\'t noticed anybody, never in a fight', () => {
    const w = room(), goblin = FOES.indexOf(ARCH.swarmer), hp = (): number[] => [...new Set(of(w, 'cutters', ARCH.swarmer).map((i) => w.bodies.maxHp[i]))], own = ARCHETYPES[ARCH.swarmer].hp;
    expect(tripMoves.tune(w, goblin, 0, -2)).toBe(true);
    put(w, at(w, 'before-cutters')); still(w, 5);
    expect(hp()).toEqual([own * 0.6]);
    expect(tripMoves.tune(w, goblin, 0, 1)).toBe(true);
    expect(hp()).toEqual([own * 1.2]);
    put(w, at(w, 'cut-0')); still(w, 2);
    tripMoves.tune(w, goblin, 0, 3);
    expect(hp()).toEqual([own * 1.2]);
    for (const bad of [[99, 0, 1], [goblin, 9, 1], [goblin, 0, 4], [goblin, 0, 0.5]]) expect(tripMoves.tune(w, bad[0], bad[1], bad[2]), String(bad)).toBe(false);
    put(w, at(w, 'town')); still(w, 5);
    expect(tripMoves.tune(w, FOES.indexOf(ARCH.shade), 1, 1)).toBe(false);
  });

  it('a stop is played again, at the size asked for, with the party whole at its start; one they never came to is not', () => {
    const w = room(2);
    expect(tripMoves.replay(w, 'village', 0)).toBe(false);
    tripMoves.skip(w, 'village');
    expect(tripMoves.replay(w, 'village', 0)).toBe(false); // (nobody there is not the same as been there)
    tripMoves.reset(w, 'village');
    put(w, at(w, 'cut-0')); still(w, 5);
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.fight);
    const all = (): number => { const s = stopsNow(w).find((q) => q.id === 'cutters')!; return s.foes + s.later; }, n = all();
    w.bodies.hp[0] = 5; w.bodies.hp[1] = -50; still(w, 2);
    expect(tripMoves.replay(w, 'cutters', -2)).toBe(true); still(w, 2);
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.laid);
    expect(all()).toBeLessThan(n);
    for (const s of [0, 1]) { expect(w.bodies.downed[s]).toBe(0); expect(w.bodies.hp[s]).toBe(w.bodies.maxHp[s]); expect(Math.abs(w.bodies.x[s] - at(w, 'before-cutters')[0])).toBeLessThan(3); }
  });

  it('every game master\'s move comes through a player\'s input as it does by hand', () => {
    const off: string[] = [], named = (id: string): number => STOPS.findIndex((q) => q.id === id), goblin = FOES.indexOf(ARCH.brute);
    const all: [Cheat, (w: World) => boolean][] = [
      [{ do: 'gmSkip', arg: named('ambush') }, (w) => tripMoves.skip(w, 'ambush')], [{ do: 'gmReset', arg: named('village') }, (w) => tripMoves.reset(w, 'village')],
      [{ do: 'gmReplay', arg: GM_ARG.stop(0, 2) }, (w) => tripMoves.replay(w, 'cutters', 2)],
    ];
    for (const help of [HELP.usual, 6, HELP.none]) all.push([{ do: 'gmHelp', arg: GM_ARG.help(named('village'), help) }, (w) => tripMoves.help(w, named('village'), help)]);
    for (const by of [-2, -1, 0, 1, 2, 3]) all.push([{ do: 'gmScale', arg: GM_ARG.stop(named('village'), by) }, (w) => tripMoves.scale(w, 'village', by)]);
    for (const by of [-3, 0, 3]) for (const stat of [0, 2]) for (const f of [goblin, FOES.length - 1]) all.push([{ do: 'gmTune', arg: GM_ARG.tune(f, stat, by) }, (w) => tripMoves.tune(w, f, stat, by)]);
    const start = (): World => { const w = room(); put(w, at(w, 'before-cutters')); still(w, 5); return w; };
    for (const spot of tripSpots(start()).slice(-2)) all.push([{ do: 'gmAdd', arg: GM_ARG.add(5, spot.id) }, (w) => tripMoves.add(w, 5, spot.id)]);
    for (const [c, move] of all) {
      const a = start(), b = start();
      step(a, [cheatInput(a, 0, NO_INPUT, c)]);
      if (!move(b)) off.push(`${c.do} ${c.arg} was refused`);
      b.trip!.made[0]++;
      step(b, [NO_INPUT]);
      if (hashWorld(a) !== hashWorld(b)) off.push(`${c.do} ${c.arg}`);
      if (c.arg! > 255) off.push(`${c.do} ${c.arg} is more than a byte`);
    }
    expect(off).toEqual([]);
    expect(applyCheat(start(), { do: 'gmReset', arg: 200 })).toBe(false);
    const w = start(), spot = tripSpots(w)[0].id;
    expect(applyCheat(w, { do: 'gmHelpAt', arg: GM_ARG.help(spot, 1) })).toBe(false);
    tripMoves.add(w, 0, spot);
    expect(GM_ARG.help(31, 7)).toBe(255); expect(applyCheat(w, { do: 'gmHelpAt', arg: GM_ARG.help(spot, 1) })).toBe(true);
    expect(stopsNow(w).at(-1)!.help).toBe(1);
  });

  it('has other people at a stop on other roads, in the same crews and jobs, and always the same ones on one road', () => {
    for (const s of STOPS) for (const swap of s.or ?? []) for (const [n, arch] of swap) { expect(s.who[n], s.id).toBeDefined(); expect(s.who[n][1] !== arch || s.who[n][4] !== swap.find((x) => x[0] === n)![2], s.id).toBe(true); }
    const names = Array.from({ length: 40 }, (_, k) => `land${(k * 7919 + 1e6).toString(16).padStart(8, '0')}`), seen = new Map<string, Set<string>>();
    for (const name of names) for (const [k, s] of castFor(name).entries()) {
      expect(s.who.map(([at, , crew, does]) => [at, crew, does])).toEqual(STOPS[k].who.map(([at, , crew, does]) => [at, crew, does]));
      (seen.get(s.id) ?? seen.set(s.id, new Set()).get(s.id)!).add(JSON.stringify(s.who));
    }
    for (const s of STOPS) expect(seen.get(s.id)!.size, s.id).toBe((s.or?.length ?? 0) + 1);
    expect(castFor('trip')).toEqual(STOPS);
  });

  it('sends those a war drum called away again when the party is beaten, and lets them come as weak as the rest', () => {
    const w = room(2), id = 'cutters';
    put(w, at(w, id)); still(w, 20);
    const own = of(w, id), by = own[0];
    w.trip!.stops[STOPS.findIndex((s) => s.id === id) * (w.trip!.stops.length / (STOPS.length + MAX_ADDED)) + 10] = TRIP.eases;
    for (let n = 0; n < 4; n++) w.mode.enemies!.fetch!(w, by, ARCH.swarmer, w.bodies.x[by] + n, w.bodies.y[by]);
    const called = of(w, id).filter((i) => !own.includes(i));
    expect(called.length).toBe(4);
    for (const i of called) expect(w.bodies.maxHp[i]).toBeLessThan(ARCHETYPES[ARCH.swarmer].hp);
    w.bodies.hp[0] = w.bodies.hp[1] = -200;
    for (let t = 0; t < 60 * (TRIP.again + 1); t++) step(w, Array.from({ length: MAX_SEATS }, () => ({ ...NO_INPUT, aimX: 32 })));
    expect(stopPhase(w, id)).toBe(STOP_PHASE.laid);
    expect(of(w, id).filter((i) => w.trip!.place[i] >= 230)).toEqual([]);
  });
});
