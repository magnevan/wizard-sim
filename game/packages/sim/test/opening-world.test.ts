import { describe, expect, it } from 'vitest';
import {
  ARCH, BATTERY, BIND, BODY, TEAM, BSTEP, BTN, CAMPAIGN, CASTING, EL, KIND, MAX_SEATS, NO_INPUT, ROOMS, ROUTE, RUNES, T, WALL, WELL, bindMax, bindingSlots, createTerrain, createWorld, markerOf, runeMax, specOf, step, terrainNear,
  wellDry, yardSteps, type PlayerInput, type RoomDef,
} from '../src';
import { siteOf } from '../src/battery';
import { USED } from '../src/used';
import { BWAVES } from '../src/battery-waves';
import { clipRay, segLen } from '../src/walls';

/** The cells (1 u) a wizard can stand in, and a walk over them from a to b, or null if there's none. */
function walk(def: RoomDef, a: readonly [number, number], b: readonly [number, number]): number | null {
  const t = createTerrain(def), W = Math.floor(def.w), H = Math.floor(def.h), r = BODY.wizardRadius + 0.1;
  const free = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = i + 0.5 - def.w / 2, y = j + 0.5 - def.h / 2;
    let ok = 1;
    for (let q = 0, n = terrainNear(t, x, y, r); q < n && ok; q++) {
      const k = t.out[q];
      if (segLen(x, y, t.x1[k], t.y1[k], t.x2[k], t.y2[k]) <= r) ok = 0;
    }
    free[j * W + i] = ok;
  }
  const cell = (p: readonly [number, number]): number => Math.floor(p[1] + def.h / 2) * W + Math.floor(p[0] + def.w / 2);
  const from = cell(a), to = cell(b), dist = new Int32Array(W * H).fill(-1), queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  dist[from] = 0; queue[tail++] = from;
  while (head < tail) {
    const c = queue[head++];
    if (c === to) return dist[c];
    const i = c % W, j = (c - i) / W;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj, n = nj * W + ni;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H || !free[n] || dist[n] >= 0) continue;
      dist[n] = dist[c] + 1; queue[tail++] = n;
    }
  }
  return null;
}

describe('the opening, one world of places (tools/kit/compose.py)', () => {
  const def = ROOMS.opening;
  const at = (id: string): [number, number] => { const m = markerOf(def, id)!; return [m.x, m.y]; };

  it('carries every place\'s markers, named for the place', () => {
    for (const id of ['court--armillary', 'court--start-0', 'infirmary--well', 'infirmary--start-0']) expect(markerOf(def, id), id).toBeDefined();
    // the courtyard and the infirmary keep their own layout: the well is where it is in the infirmary's room
    const [wx, wy] = at('infirmary--well'), [sx, sy] = at('infirmary--start-0'), own = ROOMS.infirmary;
    const ow = markerOf(own, 'well')!, [ox, oy] = own.starts[0];
    expect([wx - sx, wy - sy]).toEqual([ow.x - ox, ow.y - oy]);
  });

  it('lets a wizard through the bridge tower\'s arch and into the crop fields (#326, #327)', () => {
    expect(walk(def, [189, 2], [189, -12])).toBeLessThanOrEqual(16);       // straight under the tower, not round it
    expect(walk(def, [151, 75], [151, 97])).not.toBeNull();                 // the middle of a field is a place to stand
  });

  it('walks from the courtyard to the infirmary without a room change', () => {
    const d = walk(def, at('court--start-0'), at('infirmary--start-0'));
    expect(d).not.toBeNull();
    // and not a long way round: walk A from the yard is about 640 u with its hairpin down the cliff, so well under that
    // from the courtyard
    expect(d!).toBeLessThan(520);
  });

  it('walks from the start court to the yard\'s steps and on to the infirmary', () => {
    const steps = yardSteps(createWorld(1, 1, { room: 'opening' }));
    expect(walk(def, [def.starts[0][0], def.starts[0][1]], steps), 'start court to the yard').not.toBeNull();
    expect(walk(def, steps, at('infirmary--start-0')), 'the yard to the infirmary').not.toBeNull();
    const y = createWorld(1, 2, { room: 'opening', checkpoint: 'yard' });
    for (const i of [0, 1]) expect(Math.hypot(y.bodies.x[i] - steps[0], y.bodies.y[i] - steps[1])).toBeLessThan(2);
  });

  const NONE = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];

  it('gives by its checkpoints what the route has by then, and everything in free play', () => {
    const pools = (checkpoint?: string) => { const w = createWorld(1, 1, { room: 'opening', checkpoint }); return [runeMax(w, 0, EL.life), runeMax(w, 0, EL.fire), runeMax(w, 0, EL.cold), bindMax(w, 0)]; };
    expect(pools()).toEqual([0, 0, 0, ROUTE.sigil]);
    expect(pools('yard')).toEqual([0, 0, 0, ROUTE.sigil]);
    expect(pools('battery')).toEqual([ROUTE.life, 0, 0, ROUTE.sigil]);
    expect(pools('battery-repair')).toEqual([ROUTE.life, ROUTE.fire, 0, ROUTE.sigil]);
    expect(pools('freeplay')).toEqual([RUNES.max.life, RUNES.max.fire, RUNES.max.cold, CASTING.bindings]);
  });

  it('starts with every Sigil spell, one Binding\'s worth at a time', () => {
    const casts: [string, number, Partial<PlayerInput>][] = [['glyph', BTN.area, { aimX: 200 }], ['aura', BTN.self, {}], ['weapon', BTN.weapon, {}]];
    for (const [shape, buttons, aim] of casts) {
      const w = createWorld(1, 1, { room: 'opening' });
      step(w, [{ ...NO_INPUT, press0: EL.sigil }]);
      step(w, [NO_INPUT]);
      for (let t = 0; t < 6; t++) step(w, [{ ...NO_INPUT, ...aim, buttons }]);
      for (let t = 0; t < T(0.6); t++) step(w, [{ ...NO_INPUT, ...aim }]);
      expect([shape, bindingSlots(w, 0)[0][0]]).toEqual([shape, { glyph: BIND.glyph, aura: BIND.aura, weapon: BIND.weapon }[shape]]);
    }
  });

  it('is a world like any other', () => {
    const w = createWorld(1, 1, { room: 'opening' });
    expect(w.def).toBe(def);
    expect(w.terrain.n).toBe(def.rock.length + def.propRock.length);
  });
});

describe('the battery in the one world, and its fight', () => {
  const def = ROOMS.opening, site = siteOf(def);
  const at = (id: string): [number, number] => { const m = markerOf(def, id)!; return [m.x, m.y]; };
  const NO_INPUTS = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
  type W = ReturnType<typeof createWorld>;
  const idle = (w: W, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) step(w, NO_INPUTS); };
  const enemies = (w: W) => {
    const out: number[] = [];
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) out.push(i);
    return out;
  };
  const clear = (w: W) => { for (const i of enemies(w)) w.bodies.kind[i] = KIND.none; };
  /** Seat 0 takes defence 1, the second from the west. */
  const take = (w: W) => {
    const [x, y] = site.circles[1];
    w.bodies.x[0] = x + 1.2; w.bodies.y[0] = y;
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
    step(w, NO_INPUTS);
  };

  it('has four open islands behind one friendly force field', () => {
    expect(site.towers).toHaveLength(4);
    expect(site.circles).toHaveLength(4);
    expect(site.gaps).toHaveLength(3);
    expect(site.stakes).toHaveLength(0);
    const w = createWorld(1, 1, { room: 'opening' });
    for (const [x, y] of site.towers) {
      expect(clipRay(w, x, site.wallY - 2, 0, 1, 4, TEAM.enemies)[1]).toBe(0);
      expect(clipRay(w, x, y, 0, -1, y - site.wallY + 2, TEAM.players)[1]).toBe(-1);
    }
  });

  it('is walked to up the road from the infirmary, in by its south gate, and through its gate to the killing ground', () => {
    expect(walk(def, at('infirmary--start-0'), at('battery--start-0')), 'the infirmary to the battery').not.toBeNull();
    expect(walk(def, at('battery--start-0'), [site.towers[0][0], site.wallY - 6]), 'out through the gate').not.toBeNull();
    for (const [k, c] of site.circles.entries()) expect(walk(def, at('battery--start-0'), [c[0], c[1]]), `circle ${k}`).not.toBeNull();
    for (const [k, g] of site.gaps.entries()) expect(walk(def, [site.towers[1][0], site.wallY - 6], [g[0], g[1]]), `gap ${k}`).not.toBeNull();
  });

  it('waits for the party, with its shield up, then has goblins at the shield as the first wizard comes up', () => {
    const w = createWorld(1, 1, { room: 'opening' });
    expect(w.battery).toBeTruthy();
    expect(w.walls.type[0]).toBe(WALL.barrier);
    expect(w.walls.y1[0]).toBe(site.wallY);
    idle(w, 3);
    expect(enemies(w)).toHaveLength(0);
    expect(w.enc.state[0]).toBe(0);
    // the route's start: Sigil and nothing else
    expect(runeMax(w, 0, EL.cold)).toBe(0);
    expect(bindMax(w, 0)).toBe(ROUTE.sigil);
    const [sx, sy] = at('battery--start-0');
    w.bodies.x[0] = sx; w.bodies.y[0] = sy;
    idle(w, 12);
    const es = enemies(w);
    expect(es).toHaveLength(4 * BWAVES.lotusArrivals);
    for (const i of es) expect(w.bodies.y[i]).toBeLessThan(site.wallY);
    expect(w.enc.state[1]).toBe(BSTEP.arrive);
  });

  it('starts the party at the courtyard or the infirmary where the opening puts them', () => {
    for (const place of ['courtyard', 'infirmary']) {
      const w = createWorld(1, 2, { room: 'opening', checkpoint: place });
      for (const i of [0, 1]) {
        const m = markerOf(w.def, `${place === 'courtyard' ? 'court' : place}--start-${i}`)!;
        expect([w.bodies.x[i], w.bodies.y[i]]).toEqual([m.x, m.y]);
      }
    }
  });

  it('blinks two drivers independently through the breach and back under attack', () => {
    const w = createWorld(1, 2, { room: 'opening', checkpoint: 'battery' }), b = w.bodies;
    idle(w, 1);
    const use = { ...NO_INPUT, buttons: BTN.use };
    for (const i of [0, 1]) [b.x[i], b.y[i]] = site.circles[i];
    step(w, [use, use, NO_INPUT, NO_INPUT]);
    expect(w.events.filter(e => e.kind === 'blink').map(e => e.who)).toEqual([0, 1]);
    const hp = [b.hp[0], b.hp[1]];
    idle(w, 16);
    for (const i of [0, 1]) {
      expect([b.x[i], b.y[i]]).toEqual(site.towers[i]);
      expect(b.hp[i]).toBe(hp[i]);
    }
    step(w, [NO_INPUT, use, NO_INPUT, NO_INPUT]);
    expect(w.events.find(e => e.kind === 'blink')).toMatchObject({ who: 1, x2: site.circles[1][0], y2: site.circles[1][1] });
    expect(Array.from(w.battery!.drive.slice(0, 2))).toEqual([0, -1]);
  });

  it('drives a defence from its circle, Fire only, and stepping away gives your own pools back full', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' });
    idle(w, 1);
    take(w);
    expect(w.battery!.drive[0]).toBe(1);
    expect(w.bodies.x[0]).toBeCloseTo(site.towers[1][0], 5);
    expect(w.bodies.y[0]).toBe(site.towers[1][1]);
    expect(w.walls.type[0]).toBe(WALL.none);
    expect(enemies(w).every(i => w.bodies.y[i] < w.bodies.y[0])).toBe(true); // nobody appears beside or behind you
    expect(runeMax(w, 0, EL.cold)).toBe(0);
    expect(w.enc.state[1]).toBe(BSTEP.ring);
    step(w, [{ ...NO_INPUT, buttons: BTN.use }, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(w.battery!.drive[0]).toBe(-1);
    expect(w.bodies.y[0]).toBeGreaterThan(site.wallY);
    expect(w.seats.runes[EL.life - 1]).toBe(CAMPAIGN.life);
    expect(w.seats.runes[EL.cold - 1]).toBe(0);
  });

  it.each([BTN.force, BTN.weapon, BTN.area])('fires behind the lotus with gesture %i', (buttons) => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' });
    idle(w, 1);
    take(w);
    const b = w.bodies, rear = enemies(w)[0]; // put one behind: nothing comes from there by itself
    b.x[rear] = b.x[0]; b.y[rear] = b.y[0] + 4;
    const hp = b.hp[rear];
    for (let t = 0; t < 60; t++) {
      step(w, [{ ...NO_INPUT, aimY: 4 * 32, press0: t === 0 ? EL.fire : 0,
        buttons: t > 0 && (t === 1 || buttons === BTN.force) ? buttons : 0 }, NO_INPUT, NO_INPUT, NO_INPUT]);
    }
    if (buttons === BTN.weapon) expect(specOf(w, 0).shape).toBe('imbue');
    expect(b.hp[rear]).toBeLessThan(hp);
  });

  it('throws a fan aimed out from the lotus and a ring aimed at it: the fan reaches further, the ring all round', () => {
    /** Which of two goblins one Fire hurts, `out` u the way it is aimed and 4 u behind, and the cast's shape. */
    const cast = (aim: number, out: number, runes = 1) => {
      const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' });
      idle(w, 1);
      take(w);
      const b = w.bodies, [front, rear, ...rest] = enemies(w);
      for (const i of rest) b.kind[i] = KIND.none;
      const hp = b.hp[front];
      for (let t = 0; t < 30; t++) {
        b.x[front] = b.x[rear] = b.x[0]; b.y[front] = b.y[0] - out; b.y[rear] = b.y[0] + 4;
        step(w, [{ ...NO_INPUT, aimY: Math.round(-aim * 32), press0: t < runes ? EL.fire : 0, buttons: t === runes ? BTN.weapon : 0 }, NO_INPUT, NO_INPUT, NO_INPUT]);
      }
      expect(w.seats.used[0] & USED.ring).toBeTruthy(); // either shape takes the hint away
      return { shape: specOf(w, 0).shape, front: b.hp[front] < hp, rear: b.hp[rear] < hp };
    };
    expect(cast(9, 9.5)).toEqual({ shape: 'imbue', front: true, rear: false });
    expect(cast(3, 9.5)).toEqual({ shape: 'imbue', front: true, rear: false }); // its shape doesn't go by how far out the cursor is
    expect(cast(1, 9.5)).toEqual({ shape: 'nova', front: false, rear: true });
    expect(cast(1, 6)).toEqual({ shape: 'nova', front: true, rear: true });
    // the archers stay Place's: the longest fan stops short of where they stand
    expect(cast(9, BWAVES.archerStandoff, 5).front).toBe(false);
  });

  it('keeps a walking wizard outside the plinth and a driver above their own fire floor', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' });
    const [x, y] = site.towers[1], b = w.bodies;
    b.x[0] = x; b.y[0] = y;
    step(w, NO_INPUTS);
    expect(b.y[0] - y).toBeGreaterThan(BATTERY.baseRadius);
    take(w);
    const hp = b.hp[0];
    for (let t = 0; t < 90; t++) step(w, [{ ...NO_INPUT, press0: t === 0 ? EL.fire : 0,
      buttons: t === 1 ? BTN.area : 0 }, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(specOf(w, 0).shape).toBe('patch');
    expect(b.hp[0]).toBe(hp);
  });

  it('teaches the ring, the flamethrower, Place and the brute down the driven lane, then the free fights', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' });
    idle(w, 1);
    take(w);
    for (const s of [BSTEP.spray, BSTEP.place, BSTEP.brute, BSTEP.free]) {
      clear(w);
      idle(w, BWAVES.pause + 4);
      expect(w.enc.state[1]).toBe(s);
      for (const i of enemies(w)) expect(Math.abs(w.bodies.x[i] - site.towers[1][0])).toBeLessThan(14);
    }
  });

  it('has each group in the flame\'s reach within 7.5 s of the last one falling, at its own pace by the time it is on screen', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' }), b = w.bodies, waits: number[] = [], fast: number[] = [];
    idle(w, 1);
    take(w);
    for (let group = 0; group < 6; group++) { // spray, Place, brute, and the three after
      clear(w);
      let t = 0;
      for (const near = () => enemies(w).some((i) => Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < (b.arch[i] === ARCH.caster ? BATTERY.placeRange : BATTERY.sprayMax)); t < T(20) && !near(); t++) {
        step(w, NO_INPUTS);
        for (const i of enemies(w)) if (b.y[0] - b.y[i] < 19 && b.speedMult[i] > 1) fast.push(i);
      }
      idle(w, 3); // all of them out
      waits.push(t / 60);
    }
    expect(Math.max(...waits)).toBeLessThan(7.5);
    expect(fast).toEqual([]);
  });

  it('sends every group of the lesson and the last fights out of the treeline gaps, north and off screen', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery' });
    idle(w, 1);
    take(w);
    const north = Math.max(...site.gaps.map((g) => g[1]));
    expect(site.towers[1][1] - north).toBeGreaterThan(25); // the game camera shows about 20 u north of a driver
    for (let group = 0; group < 6; group++) { // spray, Place, brute, and the three after
      clear(w);
      let seen: number[] = [];
      for (let t = 0; t < 900 && !seen.length; t++) { step(w, NO_INPUTS); seen = enemies(w); }
      expect(seen.length).toBeGreaterThan(0);
      // each as it appears, till the whole group is out
      do { for (const i of seen) expect(w.bodies.y[i]).toBeLessThan(north + 1); clear(w); step(w, NO_INPUTS); seen = enemies(w); }
      while (w.enc.left.some((n) => n > 0) || seen.length);
    }
    expect(w.enc.state[1]).toBe(BSTEP.free);
  });

  it('bursts the crystal from its checkpoint, and Fire at it after the fight lights it', () => {
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'battery-well-failing' });
    take(w);
    for (let t = 0; t < 20 && !wellDry(w); t++) { clear(w); idle(w, 1); }
    expect(wellDry(w)).toBe(true);
    expect(w.battery!.drive[0]).toBe(-1);
    const r = createWorld(1, 1, { room: 'opening', checkpoint: 'battery-repair' });
    expect(r.walls.type[0]).toBe(WALL.none);
    const [x, y] = site.well!;
    r.bodies.x[0] = x; r.bodies.y[0] = y + 3;
    r.bodies.face[0] = 0.75;
    for (let t = 0; t < T(WELL.wait + 2); t++) step(r, [{ ...NO_INPUT, aimY: -96, press0: r.battery!.mend[2] && t % 60 === 0 ? EL.fire : 0, buttons: t % 60 > 3 && t % 60 < 40 ? BTN.force : 0 }, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(r.enc.state[1]).toBe(BSTEP.repair);
    expect(BATTERY.arriveReach).toBeGreaterThan(Math.hypot(at('battery--start-0')[0] - x, at('battery--start-0')[1] - y));
  });
});
