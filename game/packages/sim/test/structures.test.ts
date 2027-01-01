import { afterEach, describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import {
  ARCH, BODY, BTN, CASTING, DAMAGE, DEVICE, EL, EV, KIND, NO_INPUT, PHASE, T, blinkLocked, concMax, freeBindings, hasted, heldPlace, RUNES, STRUCT, WALL, WARD, ZONE, compile, createWorld, elementId, orbitAngle, quantize, specOf, spawnEnemy, step,
  type PlayerInput, type World,
} from '../src';
import { damageWall } from '../src/walls';
import { TERRAIN } from '../src/world';
import { strike } from '../src/enemies';
import { friendlyFire } from './friendly-fire';

class Driver {
  aim = { x: 1, y: 0 };
  constructor(readonly w: World, readonly seat = 0) {}
  tick(over: Partial<PlayerInput> = {}, n = 1): this {
    const b = this.w.bodies;
    for (let k = 0; k < n; k++) {
      const me = quantize({ ...NO_INPUT, aimX: (this.aim.x - b.x[this.seat]) * 32, aimY: (this.aim.y - b.y[this.seat]) * 32, ...over });
      const all = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
      all[this.seat] = me;
      step(this.w, all);
    }
    return this;
  }
  aimAt(x: number, y: number): this { this.aim = { x, y }; return this; }
  queue(...els: Element[]): this { for (const e of els) this.tick({ press0: elementId(e) }); return this; }
  cast(btn: number, hold = 1, after = 40): this { this.tick({ buttons: btn }, hold); return this.tick({}, after); }
  /**
   * Aimed at yourself and released there (the ring merged into the burst, 2026-11-22): with `btn` Weapon an element's ring,
   * with Area (Place) Shield's ring or Sigil's orbitals and motes.
   */
  onMe(btn: number, hold = 1, after = 40): this {
    const a = this.aim, me = () => { this.aim = { x: this.w.bodies.x[0], y: this.w.bodies.y[0] }; };
    me(); this.tick({ buttons: btn }, hold); me(); this.tick({}, 1); this.aim = a;
    return this.tick({}, Math.max(0, after - 1));
  }
  /** An element's ring: the burst aimed at yourself. */
  ring(hold = 1, after = 40): this { return this.onMe(BTN.weapon, hold, after); }
  place(x: number, y: number, hold = 30): this { this.aimAt(x, y); return this.cast(BTN.area, hold); }
}

function arena(players = 1) {
  const w = createWorld(1, players, { dummies: false });
  w.bodies.x[0] = 0; w.bodies.y[0] = 0;
  if (players > 1) { w.bodies.x[1] = 4; w.bodies.y[1] = 0; }
  const dummy = (x: number, y: number, slot = 8) => {
    const b = w.bodies;
    b.kind[slot] = KIND.dummy; b.team[slot] = 2; b.x[slot] = x; b.y[slot] = y; b.r[slot] = 0.5; b.hp[slot] = b.maxHp[slot] = 400;
    return slot;
  };
  return { w, d: new Driver(w), dummy };
}
const ARC = 2.2; // where these tests aim the quick arc: it stands at the cursor
const walls = (w: World, type: number) => Array.from(w.walls.type).filter((t) => t === type).length;
const devices = (w: World, type: number) => Array.from(w.devices.type).filter((t) => t === type).length;
const rune = (w: World, el: Element, seat = 0) => w.seats.runes[seat * 9 + elementId(el) - 1];

describe('Shield', () => {
  it("your own force field, plain or coated, lets your sprays and arcs through; stone doesn't", () => {
    const dealt = (wall: Element[], ...spell: Element[]) => {
      const { w, d, dummy } = arena();
      const t = dummy(5, 0);
      d.aimAt(ARC, 0).queue(...wall).cast(BTN.area, 20, 20);
      d.aimAt(5, 0).queue(...spell).cast(BTN.force, 60, 1);
      return 400 - w.bodies.hp[t];
    };
    for (const spell of ['fire', 'lightning'] as Element[]) {
      expect(dealt(['shield'], spell), `${spell} through a barrier`).toBeGreaterThan(3);
      expect(dealt(['shield', 'fire'], spell), `${spell} through a coated field`).toBeGreaterThan(3);
      expect(dealt(['shield', 'earth'], spell), `${spell} into stone`).toBe(0);
    }
  });

  it("the other side's force field still stops a spray and an arc", () => {
    for (const spell of ['fire', 'lightning'] as Element[]) {
      const { w, d, dummy } = arena();
      const t = dummy(5, 0);
      d.aimAt(ARC, 0).queue('shield').cast(BTN.area, 20, 20);
      w.bodies.team[1] = 2; w.walls.owner.fill(1); // the pane is now an enemy wizard's
      d.aimAt(5, 0).queue(spell).cast(BTN.force, 60, 1);
      expect(w.bodies.hp[t], spell).toBe(400);
    }
  });

  it('Shield + Earth as Place raises a stone arc that stops a rock', () => {
    const { w, d, dummy } = arena();
    const t = dummy(5, 0);
    d.aimAt(ARC, 0).queue('shield', 'earth').cast(BTN.area, 20, 20); // hold: Place without a drag = the arc
    expect(walls(w, WALL.rock)).toBe(STRUCT.arcSegs);
    d.queue('earth').cast(BTN.force, 70, 40);
    expect(w.bodies.hp[t]).toBe(400);
  });

  it('Shield + Ice as Place raises an ice wall: a spike barrier that stops a rock, weaker than stone', () => {
    const { w, d, dummy } = arena();
    const t = dummy(5, 0);
    d.aimAt(ARC, 0).queue('shield', 'water', 'cold').cast(BTN.area, 20, 20);
    expect(walls(w, WALL.ice)).toBe(STRUCT.arcSegs);
    const k = Array.from(w.walls.type).indexOf(WALL.ice);
    expect(w.walls.maxHp[k]).toBeLessThan(STRUCT.rockHp);
    d.queue('earth').cast(BTN.force, 70, 40);
    expect(w.bodies.hp[t]).toBe(400);
  });

  it('an ice wall stabs whoever presses against it, and stands shorter than rock', () => { friendlyFire();
    const { w, d } = arena(2);
    w.bodies.x[1] = ARC + 0.55; w.bodies.y[1] = 0;
    const hp0 = w.bodies.hp[1];
    d.aimAt(ARC, 0).queue('shield', 'water', 'cold').cast(BTN.area, 20, 90);
    expect(w.bodies.hp[1]).toBeLessThan(hp0);
    d.tick({}, 60 * (STRUCT.iceLife + 1));
    expect(walls(w, WALL.ice)).toBe(0);
  });

  it("an ice wall's touch is touchPower of an Ice hit twice a second, and leaves the frozen frozen", () => { friendlyFire();
    const { w, d } = arena(2);
    w.bodies.x[1] = ARC + 0.55; w.bodies.y[1] = 0;
    d.aimAt(ARC, 0).queue('shield', 'water', 'cold').cast(BTN.area, 20, 20);
    w.bodies.frozen[1] = 600;
    const drops: number[] = [];
    for (let k = 0, hp = w.bodies.hp[1]; k < 65; k++) { d.tick(); if (w.bodies.hp[1] < hp) drops.push(hp - w.bodies.hp[1]); hp = w.bodies.hp[1]; }
    expect(drops.length).toBeGreaterThanOrEqual(2);
    for (const x of drops) expect(x).toBeCloseTo(DAMAGE.ice * STRUCT.touchPower, 3);
    expect(w.bodies.frozen[1]).toBeGreaterThan(0);
  });

  it('a wall broken and a wall run out of life each tell the view so (EV.wallBreak, EV.wallExpired)', () => {
    const { w, d } = arena();
    d.aimAt(ARC, 0).queue('shield', 'water', 'cold').cast(BTN.area, 20, 20);
    const ice = Array.from(w.walls.type).flatMap((t, k) => (t === WALL.ice ? [k] : []));
    damageWall(w, ice[0], w.walls.hp[ice[0]] + 1);
    expect(w.walls.type[ice[0]]).toBe(WALL.none);
    expect(w.events.filter((e) => e.kind === 'burst' && e.ev === EV.wallBreak && e.look === EL.ice)).toHaveLength(1);
    let expired = 0;
    for (let t = 0; t < 60 * (STRUCT.iceLife + 1) && w.walls.type.some((ty) => ty === WALL.ice); t++) {
      d.tick();
      expired += w.events.filter((e) => e.kind === 'burst' && e.ev === EV.wallExpired && e.look === EL.ice).length;
    }
    expect(expired).toBe(ice.length - 1); // the rest melted away
  });

  it('fire melts an ice wall: a hit carrying Fire does STRUCT.iceMelt times the damage (not to stone)', () => {
    const { w, d } = arena();
    d.aimAt(ARC, 0).queue('shield', 'water', 'cold').cast(BTN.area, 20, 20);
    const [k1, k2] = Array.from(w.walls.type).flatMap((t, k) => (t === WALL.ice ? [k] : [])), h1 = w.walls.hp[k1], h2 = w.walls.hp[k2];
    damageWall(w, k1, 10, 0); damageWall(w, k2, 10, 1);
    expect(h1 - w.walls.hp[k1]).toBeCloseTo(10, 6);
    expect(h2 - w.walls.hp[k2]).toBeCloseTo(10 * STRUCT.iceMelt, 6);
  });

  it('coated rock acts on whoever touches it, but a Life stone arc (a hedge) no longer heals those sheltering against it', () => {
    for (const life of [true, false]) {
      const { w, d } = arena(2);
      w.bodies.x[1] = ARC + 0.55; w.bodies.y[1] = 0; w.bodies.hp[1] = 50;
      d.aimAt(ARC, 0).queue(...((life ? ['shield', 'life', 'earth'] : ['shield', 'earth']) as Element[])).cast(BTN.area, 20, 90);
      expect(walls(w, WALL.rock)).toBe(STRUCT.arcSegs);
      expect(w.bodies.hp[1]).toBe(50);
    }
  });

  it('a Life ring is small but heals as much per pulse as a Life arc', () => {
    const healed: number[] = [];
    for (const [r, hold] of [[ARC, 20], [STRUCT.ringRadius, 1]] as const) {
      const { w, d } = arena(2);
      w.bodies.x[1] = r; w.bodies.y[1] = 0; w.bodies.hp[1] = 40;
      d.aimAt(ARC, 0).queue('shield', 'life'); if (hold > 1) d.cast(BTN.area, hold, 100); else d.onMe(BTN.area, hold, 100); // at the cursor: the arc; on yourself: the ring
      healed.push(w.bodies.hp[1] - 40);
    }
    expect(healed[0]).toBeGreaterThan(0);
    expect(healed[1]).toBeCloseTo(healed[0], 5);
  });

  it('a drag that comes back to its start is no line: a wall goes back to the arc, not a ring', () => {
    const { w, d } = arena();
    d.aimAt(5, 0).queue('shield', 'earth').tick({ buttons: BTN.area }, 3);
    d.aimAt(5, 4).tick({ buttons: BTN.area }, 3);
    expect(w.seats.dragged[0]).toBe(1);
    d.aimAt(5, 0).tick({ buttons: BTN.area }, 3);
    expect(w.seats.dragged[0]).toBe(0);
    d.tick({}, 40);
    expect(walls(w, WALL.rock)).toBe(STRUCT.arcSegs);
  });

  it('a Shield line pressed away stays a line all the way to you: no arc, no ring (a doorway shut from beside it)', () => {
    const { w, d } = arena();
    d.aimAt(5, 0).queue('shield', 'earth').tick({ buttons: BTN.area }, 3);
    d.aimAt(5, 4).tick({ buttons: BTN.area }, 3); // sideways: a line
    expect(w.seats.dragged[0]).toBe(1);
    for (const [x, y] of [[2, 2], [0.5, 0.5], [0, 0]]) { d.aimAt(x, y).tick({ buttons: BTN.area }, 3); expect(w.seats.dragged[0]).toBe(1); }
    d.tick({}, 40);
    const n = walls(w, WALL.rock);
    expect(n).toBeGreaterThan(0);
    const k = Array.from(w.walls.type).indexOf(WALL.rock);
    expect(Math.hypot(w.walls.x1[k] - 5, w.walls.y1[k])).toBeLessThan(0.1); // a line from the press point
  });

  it('a Shield Place pressed beside you and pulled straight out or in is the arc, and on you the ring', () => {
    for (const [to, want] of [[STRUCT.arcMin + 2, STRUCT.arcSegs], [0, STRUCT.ringSegs]] as const) {
      const { w, d } = arena();
      d.aimAt(2.5, 0).queue('shield', 'earth').tick({ buttons: BTN.area }, 3);
      d.aimAt(to, 0.2).tick({ buttons: BTN.area }, 3); // nearly radial
      expect(w.seats.dragged[0]).toBe(2);
      d.aimAt(to, 0).tick({ buttons: BTN.area }, 3).tick({}, 40);
      expect(walls(w, WALL.rock)).toBe(want);
      if (want === STRUCT.arcSegs) { const k = Array.from(w.walls.type).indexOf(WALL.rock); expect(Math.hypot(w.walls.x1[k], w.walls.y1[k])).toBeCloseTo(to, 1); }
    }
  });

  it('any other drag is a straight line, however near you or far from you it starts, and lands where it was drawn', () => {
    for (const [from, to] of [[[-2, -2], [5, -2]], [[-1.2, -2.6], [-12, -12]], [[5, 0], [8, 0]], [[14, 0], [22, 0]], [[-16, -12], [-6, -12]]]) {
      const { w, d } = arena();
      d.aimAt(from[0], from[1]).queue('shield', 'earth').tick({ buttons: BTN.area }, 3);
      d.aimAt(to[0], to[1]).tick({ buttons: BTN.area }, 3);
      expect(w.seats.dragged[0], `${from}`).toBe(1);
      d.tick({}, 40);
      const rocks = Array.from(w.walls.type).flatMap((t, k) => (t === WALL.rock ? [k] : [])), last = rocks[rocks.length - 1];
      expect(w.walls.x1[rocks[0]]).toBeCloseTo(from[0], 1); expect(w.walls.y1[rocks[0]]).toBeCloseTo(from[1], 1);
      expect(w.walls.x2[last]).toBeCloseTo(to[0], 1); expect(w.walls.y2[last]).toBeCloseTo(to[1], 1);
    }
  });

  it('the quick arc stands at the cursor, centred on you, the same length near or far', () => {
    for (const r of [STRUCT.arcMin, 4, 7, 20]) {
      const { w, d } = arena();
      d.aimAt(r, 0).queue('shield', 'earth').cast(BTN.area, 20, 20);
      const wl = w.walls, rocks = Array.from(wl.type).flatMap((t, k) => (t === WALL.rock ? [k] : []));
      expect(rocks.length).toBe(STRUCT.arcSegs);
      let length = 0;
      for (const k of rocks) { expect(Math.hypot(wl.x1[k], wl.y1[k])).toBeCloseTo(r, 2); length += Math.hypot(wl.x2[k] - wl.x1[k], wl.y2[k] - wl.y1[k]); }
      expect(length).toBeGreaterThan(STRUCT.arcLen * 0.95); // the chords of an arcLen arc
      expect(length).toBeLessThanOrEqual(STRUCT.arcLen);
    }
  });

  it('Sigil alone moves between the snare glyph and the motes by moving the cursor (#15)', () => {
    for (const end of ['me', 'away'] as const) {
      const { w, d } = arena();
      d.aimAt(end === 'me' ? 4 : 0, 0).queue('sigil').tick({ buttons: BTN.area }, 3);
      d.aimAt(end === 'me' ? 0 : 4, end === 'me' ? 0 : 2).tick({ buttons: BTN.area }, 3);
      d.tick({}, 40);
      expect(w.seats.motes[0] > 0).toBe(end === 'me');
      expect(devices(w, DEVICE.glyph)).toBe(end === 'me' ? 0 : 1);
    }
  });

  it('a glyph dragged out and back is a plain glyph; one released away is a line', () => {
    for (const away of [false, true]) {
      const { w, d } = arena();
      d.aimAt(5, 0).queue('sigil', 'fire').tick({ buttons: BTN.area }, 3);
      d.aimAt(5, 4).tick({ buttons: BTN.area }, 3);
      if (!away) d.aimAt(5, 0).tick({ buttons: BTN.area }, 3);
      d.tick({}, 40);
      expect(devices(w, DEVICE.glyph)).toBe(away ? 0 : 1);
      expect(devices(w, DEVICE.lineglyph)).toBe(away ? 1 : 0);
    }
  });

  it('rock times out: it crumbles over its last seconds, then falls', () => {
    const { w, d } = arena();
    d.aimAt(5, 0).queue('shield', 'earth').cast(BTN.area, 20, 20);
    const hp0 = w.walls.hp[Array.from(w.walls.type).indexOf(WALL.rock)];
    d.tick({}, 60 * (STRUCT.rockLife - 2) - 40);
    const k = Array.from(w.walls.type).indexOf(WALL.rock);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(w.walls.hp[k]).toBeLessThan(hp0); // crumbling
    d.tick({}, 60 * 3);
    expect(walls(w, WALL.rock)).toBe(0);
  });

  it('a long drawn wall has no gaps: it stops at the segments you may keep, never eating itself', () => {
    const cap = STRUCT.wallsPerOwner;
    STRUCT.wallsPerOwner = 12; // a 16 u drag is more than 12 segments
    const { w, d } = arena();
    d.aimAt(0, 3).queue('shield', 'earth').cast(BTN.area, 20, 20); // an arc first (5 segments)
    d.aimAt(-8, -5).queue('shield', 'earth').tick({ buttons: BTN.area }, 4);
    d.aimAt(8, -5).tick({ buttons: BTN.area }, 30).tick({}, 20); // drag 16 u: more than you may keep
    const wl = w.walls, segs: [number, number][] = [];
    for (let k = 0; k < wl.type.length; k++) if (wl.type[k] && Math.abs(wl.y1[k] + 5) < 0.6) segs.push([Math.min(wl.x1[k], wl.x2[k]), Math.max(wl.x1[k], wl.x2[k])]);
    segs.sort((a, b) => a[0] - b[0]);
    expect(segs.length).toBe(STRUCT.wallsPerOwner); // the arc made way
    for (let k = 1; k < segs.length; k++) expect(segs[k][0] - segs[k - 1][1]).toBeLessThan(0.01); // contiguous
    STRUCT.wallsPerOwner = cap;
  });

  it('a rock wall stops bodies', () => {
    const { w, d } = arena(2);
    d.aimAt(4, 0).queue('shield', 'earth').cast(BTN.area, 20, 20);
    // Walk the ally straight at the wall from outside.
    w.bodies.x[1] = 6; w.bodies.y[1] = 0;
    const b = new Driver(w, 1).aimAt(-5, 0);
    b.tick({ moveX: -127 }, 90);
    expect(w.bodies.x[1]).toBeGreaterThan(ARC);
  });

  it('a barrier of Shield alone only blocks: a shot is stopped, not turned back, and the blow drains the Concentration', () => {
    const { w, d } = arena(2);
    d.aimAt(4, 0).queue('shield').cast(BTN.area, 20, 20);
    expect(walls(w, WALL.barrier)).toBe(STRUCT.arcSegs);
    const ctl = arena(2); // the same barrier with nobody shooting it
    ctl.d.aimAt(4, 0).queue('shield').cast(BTN.area, 20, 20);
    // A wizard of the other team throws a rock at the barrier from outside: it stops there.
    w.bodies.team[1] = 9;
    const foe = new Driver(w, 1).aimAt(-5, 0);
    foe.queue('earth').cast(BTN.force, 30, 40);
    expect(w.bodies.hp[1]).toBe(100);
    expect(w.bodies.hp[0]).toBe(100);
    ctl.d.tick({}, 70);
    expect(w.seats.conc[0]).toBeLessThan(ctl.w.seats.conc[0]);
  });

  it('enemies break through a barrier when the way round is long, and walk round when it is short', async () => {
    const { ARCH, ARCHETYPES } = await import('../src/archetypes');
    const { EV, TERRAIN, spawnBody } = await import('../src/world');
    const run = (half: number) => {
      const w = createWorld(1, 1, { dummies: false }), b = w.bodies, wl = w.walls;
      b.x[0] = 0; b.y[0] = 0;
      // a rock wall at x = 2.5 from -half to +half, with a gap at the middle closed by the wizard's barrier
      const seg = (k: number, type: number, owner: number, y1: number, y2: number) => { wl.type[k] = type; wl.owner[k] = owner; wl.x1[k] = 2.5; wl.x2[k] = 2.5; wl.y1[k] = y1; wl.y2[k] = y2; wl.hp[k] = wl.maxHp[k] = type === WALL.rock ? 1e9 : 80; wl.born[k] = 0; };
      seg(0, WALL.rock, TERRAIN, -half, -1); seg(1, WALL.rock, TERRAIN, 1, half); seg(2, WALL.barrier, 0, -1, 1);
      const i = spawnBody(w, -1, KIND.enemy, 2, 6, 0, 1e6, ARCHETYPES[ARCH.swarmer].radius); b.arch[i] = ARCH.swarmer;
      // a field has no hp: a blow on it is a wall-hit note (and a drain on its caster's concentration)
      let hits = 0;
      for (let t = 0; t < 60 * 8; t++) { step(w, [NO_INPUT]); hits += w.events.filter((e) => e.kind === 'note' && e.ev === EV.wallHit && e.who === 2).length; }
      return { battered: wl.type[2] !== WALL.barrier || hits > 0, x: b.x[i] };
    };
    const long = run(12), short = run(2.5);
    expect(long.battered).toBe(true);
    expect(long.x).toBeGreaterThan(2.5); // still on its side, at the barrier
    expect(short.x).toBeLessThan(2.5); // went round
  });

  it('a coated force field (Shield + Fire) holds foes and burns them, lets allies through unharmed, and lends ally shots its Fire', async () => {
    const { wallDamage } = await import('../src/walls');
    const { N_EL } = await import('../src/elements');
    const m = arena(3);
    m.d.aimAt(4, 0).queue('shield', 'fire').cast(BTN.area, 20, 20);
    expect(walls(m.w, WALL.curtain)).toBe(STRUCT.arcSegs);
    m.w.bodies.team[2] = 9;
    for (const i of [1, 2]) { m.w.bodies.x[i] = 4 + i; m.w.bodies.y[i] = 0; }
    for (let t = 0; t < 120; t++) { for (const i of [1, 2]) { m.w.bodies.vx[i] = -4; m.w.bodies.vy[i] = 0; } m.d.tick({}); }
    expect(m.w.bodies.x[1]).toBeLessThan(1); // the ally walked through
    expect(m.w.bodies.hp[1]).toBe(100); // unharmed
    expect(m.w.bodies.x[2]).toBeGreaterThan(1.8); // the foe is held
    expect(m.w.bodies.hp[2]).toBeLessThan(100); // and burnt
    // Fire hits the Fire field softly; an Earth hit doesn't
    const k = Array.from(m.w.walls.type).indexOf(WALL.curtain);
    const fire = new Uint8Array(N_EL), earth = new Uint8Array(N_EL); fire[EL.fire - 1] = 2; earth[EL.earth - 1] = 1;
    expect(wallDamage(m.w, k, fire, 0, 1)).toBeLessThan(wallDamage(m.w, -1, fire, 0, 1));
    expect(wallDamage(m.w, k, earth, 0, 1)).toBe(wallDamage(m.w, -1, earth, 0, 1));
    // an ally's rock thrown out through it picks up its Fire
    const a = arena(2);
    a.d.aimAt(4, 0).queue('shield', 'fire').cast(BTN.area, 20, 20);
    a.w.bodies.x[1] = 0.5; a.w.bodies.y[1] = 0;
    const ally = new Driver(a.w, 1).aimAt(8, 0);
    ally.queue('earth').tick({ buttons: BTN.force }, 30);
    let coated = false;
    for (let t = 0; t < 30; t++) { ally.tick({}); for (let j = 0; j < a.w.missiles.alive.length; j++) if (a.w.missiles.alive[j] && a.w.missiles.els[j * N_EL + EL.fire - 1] > 0) coated = true; }
    expect(coated).toBe(true);
  });

  it('a coat cancels opposites rune for rune, as the queue does: Ice shot out through a Fire field is spent there', async () => {
    const { N_EL, cancelOpposed } = await import('../src/elements');
    // the helper: Fire against Cold and Ice, Water against Lightning, one for one
    const c = new Uint8Array(N_EL); c[EL.fire - 1] = 1; c[EL.water - 1] = 1; c[EL.ice - 1] = 1; c[EL.lightning - 1] = 1;
    expect(cancelOpposed(c)).toBe(false);
    expect(Array.from(c).every((n) => n === 0)).toBe(true);
    // a Shield + Fire field: an ally's Shard stream fired out through it leaves no Ice shard beyond it
    const a = arena(2);
    a.d.aimAt(4, 0).queue('shield', 'fire').cast(BTN.area, 20, 20);
    a.w.bodies.x[1] = 0.5; a.w.bodies.y[1] = 0;
    const ally = new Driver(a.w, 1).aimAt(8, 0);
    ally.queue('water', 'cold');
    let fired = 0, past = 0;
    for (let t = 0; t < 90; t++) {
      ally.tick({ buttons: BTN.force });
      for (let j = 0; j < a.w.missiles.alive.length; j++) {
        if (!a.w.missiles.alive[j] || a.w.missiles.type[j] !== 2) continue;
        fired++;
        if (a.w.missiles.x[j] > 3.5 && a.w.missiles.els[j * N_EL + EL.ice - 1] > 0) past++;
      }
    }
    expect(fired).toBeGreaterThan(0);
    expect(past).toBe(0);
  });

  it('a barrier is a force field: your team walks and shoots through it, the other team is stopped', () => { friendlyFire();
    const { w, d } = arena(2);
    d.aimAt(4, 0).queue('shield').cast(BTN.area, 20, 20);
    // the ally outside throws a rock through it, at you: it lands
    const ally = new Driver(w, 1).aimAt(-5, 0);
    ally.queue('earth').cast(BTN.force, 30, 40);
    expect(w.bodies.hp[0]).toBeLessThan(100);
    // a foe walking at you is held at the barrier, an ally walks through
    const m = arena(3);
    m.d.aimAt(4, 0).queue('shield').cast(BTN.area, 20, 20);
    m.w.bodies.team[2] = 9;
    for (const i of [1, 2]) { m.w.bodies.x[i] = 4 + i; m.w.bodies.y[i] = 0; }
    for (let t = 0; t < 120; t++) { for (const i of [1, 2]) { m.w.bodies.vx[i] = -4; m.w.bodies.vy[i] = 0; } m.d.tick({}); }
    expect(m.w.bodies.x[1]).toBeLessThan(1);
    expect(m.w.bodies.x[2]).toBeGreaterThan(1.8);
  });

  it('Shield + Fire on yourself is a ward that resists fire', () => { friendlyFire();
    const a = arena(2), b = arena(2);
    a.d.queue('shield', 'fire').cast(BTN.self, 1, 20);
    expect(a.w.seats.ward[0]).toBe(WARD.ward);
    for (const { w } of [a, b]) { w.bodies.x[1] = 3; w.bodies.y[1] = 0; new Driver(w, 1).aimAt(0, 0).queue('fire').cast(BTN.force, 60, 5); }
    expect(100 - a.w.bodies.hp[0]).toBeLessThan((100 - b.w.bodies.hp[0]) * 0.8);
  });

  it('a Bulwark held up (Space, nothing queued) blocks shots from the front', () => {
    const { w, d } = arena(2);
    d.aimAt(4, 0).queue('shield', 'earth').cast(BTN.weapon, 1, 20);
    expect(w.seats.guard[0]).toBe(1);
    const ally = new Driver(w, 1).aimAt(0, 0);
    // Block while the ally throws a rock at us.
    for (let t = 0; t < 90; t++) {
      step(w, [quantize({ ...NO_INPUT, buttons: BTN.self, aimX: 4 * 32, aimY: 0 }), t === 0 ? quantize({ ...NO_INPUT, press0: elementId('earth') }) : t < 40 ? quantize({ ...NO_INPUT, buttons: BTN.force, aimX: -4 * 32, aimY: 0 }) : NO_INPUT]);
    }
    void ally;
    expect(w.bodies.hp[0]).toBe(100);
  });

  it('Shield alone on Force blinks you to the cursor, paid with the Shield rune', () => {
    const { w, d } = arena();
    d.aimAt(6, 0).queue('shield').tick({ buttons: BTN.force });
    expect(w.bodies.x[0]).toBeGreaterThan(5);
  });

  it('a Fire blink leaves a fire ring where you stood, and it never catches you', () => {
    const { w, d } = arena(2);
    w.bodies.x[1] = 1.2; w.bodies.y[1] = 0; w.bodies.team[1] = 9; // a chaser at your heels
    const hp1 = w.bodies.hp[1];
    d.aimAt(-8, 0).queue('shield', 'fire').tick({ buttons: BTN.force }).tick({}, 20);
    expect(w.bodies.x[0]).toBeLessThan(-6);
    expect(w.bodies.hp[1]).toBeLessThan(hp1);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });
});

describe('casting styles: Concentration and Bindings', () => {
  it('Shield and Sigil have no rune pool; Concentration and Bindings start full', () => {
    const { w } = arena();
    expect(rune(w, 'shield')).toBe(0);
    expect(rune(w, 'sigil')).toBe(0);
    expect(w.seats.conc[0]).toBe(concMax(w, 0));
    expect(freeBindings(w, 0)).toBe(CASTING.bindings);
  });

  it('a Shield cast needs Concentration above the reserve; pressing it costs nothing', () => {
    const { w, d } = arena();
    w.seats.conc[0] = 0;
    d.aimAt(5, 0).queue('shield', 'earth');
    expect(w.seats.queueLen[0]).toBe(2);
    d.cast(BTN.area, 20, 20);
    expect(Array.from(w.walls.type).some((t) => t === WALL.rock)).toBe(false);
    expect(w.seats.queueLen[0]).toBe(2); // dry: the queue stays
    w.seats.conc[0] = concMax(w, 0);
    d.cast(BTN.area, 20, 20);
    expect(Array.from(w.walls.type).some((t) => t === WALL.rock)).toBe(true);
  });

  it('Blink takes a lump of Concentration, and Concentration regenerates on its own', () => {
    const { w, d } = arena();
    d.aimAt(5, 0).queue('shield').tick({ buttons: BTN.force });
    expect(w.bodies.x[0]).toBeGreaterThan(3);
    expect(w.seats.conc[0]).toBeLessThan(concMax(w, 0) - CASTING.blinkCost + 1);
    d.tick({}, 60);
    expect(w.seats.conc[0]).toBeGreaterThan(concMax(w, 0) - CASTING.blinkCost + CASTING.concRegen - 1);
  });

  describe('the trials of Blink', () => {
    const was = { ...CASTING };
    afterEach(() => { Object.assign(CASTING, was); });
    const leap = (conc: number, to: number, set: (w: World) => void = () => {}) => {
      const { w, d } = arena(), x = w.bodies.x[0] = -10; w.seats.conc[0] = conc; set(w);
      d.aimAt(x + to, w.bodies.y[0]).queue('shield').tick({ buttons: BTN.force });
      const no = w.events.find((e) => e.kind === 'dry');
      return { far: w.bodies.x[0] - x, left: w.seats.conc[0], queued: w.seats.queueLen[0], ghost: no?.x2 === undefined ? undefined : no.x2 - x, need: no?.amount };
    };

    it('priced by distance, a long one costs more, and one you can\'t pay is refused and shows how far you could go', () => {
      CASTING.blinkPerU = 2.5;
      const near = leap(100, 5), long = leap(100, 20), low = leap(50, 20), none = leap(30, 5);
      expect(Math.abs(near.left - 60)).toBeLessThan(0.5);
      expect(long.far).toBeGreaterThan(19); expect(Math.abs(long.left - (60 - 2.5 * (long.far - 12)))).toBeLessThan(0.5);
      expect(low.far).toBeCloseTo(0, 1); expect(low.queued).toBe(1); expect(low.left).toBeGreaterThan(49); expect(Math.abs(low.ghost! - 16)).toBeLessThan(0.5); expect(Math.abs(low.need! - 60)).toBeLessThan(1);
      expect(none.far).toBeCloseTo(0, 1); expect(none.ghost).toBeCloseTo(0, 1); expect(none.need).toBe(CASTING.blinkCost);
    });

    it('goes by where it would land, not by where you aim: into rock, or off the map', () => {
      CASTING.blinkPerU = 2.5; CASTING.blinkStops = 1;
      const slab = (w: World): void => { for (let k = 0; k < 8; k++) { const wl = w.walls; wl.type[k] = WALL.rock; wl.owner[k] = TERRAIN; wl.hp[k] = wl.maxHp[k] = 1; wl.x1[k] = wl.x2[k] = -2 + k; wl.y1[k] = w.bodies.y[0] - 3; wl.y2[k] = w.bodies.y[0] + 3; } };
      const into = leap(100, 13, slab), off = leap(41, -200, (w) => { w.bodies.x[0] = 8 - w.dims.w / 2; });
      expect(into.ghost).toBeUndefined(); expect(into.far).toBeGreaterThan(5); expect(into.far).toBeLessThan(8);
      expect(off.ghost).toBeUndefined(); expect(off.left).toBeLessThan(2);
    });

    it('a wall behind the farthest you can pay for: no price is shown, since paying it wouldn\'t help', () => {
      CASTING.blinkPerU = 2.5; CASTING.blinkStops = 1;
      const r = leap(45, 20, (w) => { const wl = w.walls; wl.type[0] = WALL.rock; wl.owner[0] = TERRAIN; wl.hp[0] = wl.maxHp[0] = 1; wl.x1[0] = wl.x2[0] = 7; wl.y1[0] = w.bodies.y[0] - 3; wl.y2[0] = w.bodies.y[0] + 3; });
      expect(Math.abs(r.ghost! - 14)).toBeLessThan(0.5); expect(r.need).toBeUndefined();
    });

    it('it can be stopped by walls, and by big enemies but not by goblins', () => {
      const rock = (w: World): void => { const wl = w.walls; wl.type[0] = WALL.rock; wl.owner[0] = TERRAIN; wl.hp[0] = wl.maxHp[0] = 1; wl.x1[0] = wl.x2[0] = -4; wl.y1[0] = w.bodies.y[0] - 3; wl.y2[0] = w.bodies.y[0] + 3; };
      const foe = (arch: number) => (w: World): void => { spawnEnemy(w, arch, -4, w.bodies.y[0]); };
      const went = (stops: number, set: (w: World) => void) => { CASTING.blinkStops = stops; const r = leap(100, 12, set); return r.far > 11 ? 'through' : r.ghost! > 3 && r.ghost! < 6 && r.left > 99 ? 'stopped before it' : `odd ${JSON.stringify(r)}`; };
      expect([0, 1, 2].map((s) => went(s, rock))).toEqual(['through', 'stopped before it', 'stopped before it']);
      expect([0, 1, 2].map((s) => went(s, foe(ARCH.brute)))).toEqual(['through', 'through', 'stopped before it']);
      expect([0, 1, 2].map((s) => went(s, foe(ARCH.swarmer)))).toEqual(['through', 'through', 'through']);
    });
  });

  describe('the trial of a Blink to charge with', () => {
    const was = { ...CASTING };
    afterEach(() => { Object.assign(CASTING, was); });
    /** A Blink of `to` u with `el` in among `foes` goblins: what each lost on average, the Concentration it took, and what you lost. */
    const charge = (to: number, foes: number, el: 'fire' | 'lightning' | 'cold' | 'earth' = 'fire', arch: number = ARCH.brute) => {
      const { w, d } = arena(), b = w.bodies, x = b.x[0] = -10, y = b.y[0];
      const at = Array.from({ length: foes }, (_, k) => { const a = (k / foes) * Math.PI * 2, e = spawnEnemy(w, arch, x + to + 2.5 * Math.cos(a), y + 2.5 * Math.sin(a)); b.stun[e] = T(30); return e; }), hp = at.map((e) => b.hp[e]);
      w.seats.conc[0] = 100;
      d.aimAt(x + to, y).queue('shield', el).tick({ buttons: BTN.force });
      return { hurt: at.reduce((s, e, k) => s + hp[k] - b.hp[e], 0) / Math.max(1, foes), took: 100 - w.seats.conc[0], me: b.maxHp[0] - b.hp[0], far: b.x[0] - x, lock: blinkLocked(w, 0), w, d };
    };

    it('its elements go off where you land, harder the farther you came, and never on you', () => {
      expect(charge(18, 2).hurt).toBe(0);
      CASTING.blinkCharge = 2;
      for (const el of ['fire', 'lightning', 'cold', 'earth'] as const) {
        const [near, mid, far] = [5, 13, 20].map((u) => charge(u, 2, el));
        expect(near.hurt, el).toBeGreaterThan(0); expect(far.me, el).toBe(0);
        expect(far.hurt / near.hurt, el).toBeCloseTo(2 / 0.8, 1); expect(mid.hurt / near.hurt, el).toBeCloseTo(1.4 / 0.8, 1);
      }
    });

    it('each enemy hit gives Concentration back, never more than it cost, and nothing without elements or enemies', () => {
      CASTING.blinkCharge = 2; CASTING.blinkBack = 10; CASTING.blinkPerU = 2.5;
      const cost = (r: ReturnType<typeof charge>): number => 40 + 2.5 * (r.far - 12), back = [0, 1, 3, 8].map((n) => { const r = charge(20, n); return { back: cost(r) - r.took, cost: cost(r) }; });
      expect(back.map((r) => Math.round(r.back))).toEqual([0, 10, 30, Math.round(back[3].cost)]);
    });

    it('each enemy hit keeps you from the next Blink for a while, 4 s at most, but not in a grabber\'s claws', () => {
      CASTING.blinkCharge = 2; CASTING.blinkBack = 10;
      const locks = (lock: number, foes: number): number => { CASTING.blinkLock = lock; return charge(12, foes).lock; };
      expect([locks(0, 3), locks(1, 0), locks(1, 1), locks(1, 3), locks(1, 8)]).toEqual([0, 0, T(1) - 1, T(3) - 1, T(4) - 1]); // (read a tick later)
      const { w, d } = charge(12, 2); d.tick({}, 20);
      const x = w.bodies.x[0], again = (): string | undefined => { d.aimAt(x - 5, w.bodies.y[0]).queue('shield').tick({ buttons: BTN.force }); return w.events.find((e) => e.kind === 'dry')?.text; };
      expect(again()).toBe('locked'); expect(w.bodies.x[0]).toBe(x); expect(w.seats.queueLen[0]).toBe(1);
      d.tick({}, T(2)); d.tick({ buttons: BTN.force }); expect(x - w.bodies.x[0]).toBeGreaterThan(3);
      w.seats.noBlink[0] = w.clock[0] + 99; expect(blinkLocked(w, 0)).toBe(99);
      // out of its claws with Fire onto one enemy: the longer lock stays
      w.bodies.heldBy[0] = -1; d.tick({}, 20);
      const y = w.bodies.y[0], e = spawnEnemy(w, ARCH.brute, w.bodies.x[0] + 9, y); w.bodies.stun[e] = T(30); w.bodies.heldBy[0] = e; w.seats.conc[0] = 100; w.seats.noBlink[0] = w.clock[0] + T(4);
      d.aimAt(w.bodies.x[0] + 7, y).queue('shield', 'fire').tick({ buttons: BTN.force });
      expect(w.bodies.heldBy[0]).toBe(-1); expect(blinkLocked(w, 0)).toBeGreaterThan(T(3));
    });

    it('with the slow on, you walk at half speed while the lock lasts, hasted or not, and as ever once it ends', () => {
      const walks = (pace: number, lock: number, haste: boolean): number => {
        CASTING.blinkLockPace = pace;
        const { w, d } = arena(), b = w.bodies; w.seats.conc[0] = 100;
        if (haste) { d.queue('sigil').cast(BTN.self, 1, 20); expect(hasted(w, 0)).toBe(true); }
        w.seats.noBlink[0] = w.clock[0] + T(lock); d.tick({ moveY: 127 }, 20); // (up to speed)
        const y = b.y[0]; d.tick({ moveY: 127 }, 15); return (b.y[0] - y) * 4;
      };
      const usual = walks(1, 0, false);
      expect(usual).toBeCloseTo(BODY.walkSpeed, 1); expect(walks(1, 4, false)).toBeCloseTo(usual, 5); expect(walks(0.5, 0, false)).toBeCloseTo(usual, 5);
      expect(walks(0.5, 4, false)).toBeCloseTo(usual / 2, 1); expect(walks(0.5, 4, true)).toBeCloseTo(usual / 2, 1);
      expect(walks(0.5, 0, true)).toBeCloseTo(usual * STRUCT.hasteMult, 1);
      expect(walks(0.5, 0.1, false)).toBeCloseTo(usual, 1); // (it ran out as they got up to speed)
    });

    it('only enemies who fight count, only within the ring, and a heal grows no stronger', () => {
      CASTING.blinkCharge = 2; CASTING.blinkBack = 10; CASTING.blinkLock = 1;
      expect(charge(12, 3, 'fire', ARCH.bramble).lock).toBe(0);
      const heal = (to: number): number => { const { w, d } = arena(), x = w.bodies.x[0] = -10; w.bodies.hp[0] = 1; d.aimAt(x + to, w.bodies.y[0]).queue('shield', 'life').tick({ buttons: BTN.force }); return w.bodies.hp[0] - 1; };
      expect(heal(20)).toBeGreaterThan(5); expect(heal(20)).toBeCloseTo(heal(5), 5);
    });
  });

  it('Concentration comes back slower for whoever fights, and fast for everybody else, however near an enemy stands', () => {
    const { w } = arena(2), b = w.bodies, s = w.seats;
    b.x[0] = 0; b.y[0] = 0; b.x[1] = 8; b.y[1] = 0;
    const back = (): number[] => { s.conc[0] = s.conc[1] = 20; for (let t = 0; t < 60; t++) step(w, [NO_INPUT, NO_INPUT]); return [s.conc[0] - 20, s.conc[1] - 20].map((v) => Math.round(v)); };
    const e = spawnEnemy(w, ARCH.swarmer, 14, 0); b.stun[e] = T(30);
    expect(back()).toEqual([CASTING.concQuiet, CASTING.concQuiet]);
    strike(w, e, 1, 1, 0, 1, 0);
    expect(back()).toEqual([CASTING.concQuiet, CASTING.concRegen]);
    for (let t = 0; t < T(RUNES.fightFor); t++) step(w, [NO_INPUT, NO_INPUT]);
    expect(back()).toEqual([CASTING.concQuiet, CASTING.concQuiet]);
  });

  it('with every Binding held or cooling, a Sigil cast fails and leaves the queue', () => {
    const { w, d } = arena();
    for (let k = 0; k < CASTING.bindings; k++) d.aimAt(3, -3 + k * 1.5).queue('sigil', 'fire').cast(BTN.area, 30, 20);
    expect(devices(w, DEVICE.glyph)).toBe(CASTING.bindings);
    expect(freeBindings(w, 0)).toBe(0);
    d.aimAt(3, 4).queue('sigil');
    expect(w.seats.queueLen[0]).toBe(0); // no free Binding: the press is dry
  });
});

describe('casting styles: what each thing costs', () => {
  it('a rock wall, ice wall, stone armour and a guard each hold one Binding while they stand; the wall costs no Concentration', () => {
    const { w, d } = arena();
    const c0 = w.seats.conc[0];
    d.aimAt(ARC, 0).queue('shield', 'earth').cast(BTN.area, 20, 20);
    expect(walls(w, WALL.rock)).toBe(STRUCT.arcSegs);
    expect(freeBindings(w, 0)).toBe(CASTING.bindings - 1);
    expect(w.seats.conc[0]).toBeGreaterThan(c0 - 1);
    d.onMe(BTN.area).queue('shield', 'earth').onMe(BTN.self, 1, 20);
    d.queue('shield', 'fire').tick({ buttons: BTN.weapon }, 1).tick({}, 30);
    expect(freeBindings(w, 0)).toBeLessThan(CASTING.bindings);
  });

  it('a wall of stone fails dry with no free Binding', () => {
    const { w, d } = arena();
    for (let k = 0; k < CASTING.bindings; k++) d.aimAt(3, -3 + k * 1.5).queue('sigil', 'fire').cast(BTN.area, 30, 20);
    d.aimAt(ARC, 0).queue('shield', 'earth').cast(BTN.area, 20, 20);
    expect(walls(w, WALL.rock)).toBe(0);
  });

  it('a force field costs a lump to raise, and 0.25 a point of a blow it takes', () => {
    const { w, d } = arena();
    const c0 = w.seats.conc[0];
    w.seats.conc[0] = c0 - 30; // room to regenerate
    d.aimAt(4, 0).queue('shield').cast(BTN.area, 20, 20);
    expect(walls(w, WALL.barrier)).toBe(STRUCT.arcSegs);
    expect(w.seats.conc[0]).toBeLessThan(c0 - 30 + CASTING.concQuiet * 0.7 - CASTING.barrierLump + 1); // regen over the cast, less the lump (nobody is about)
    expect(freeBindings(w, 0)).toBe(CASTING.bindings);
    const k = Array.from(w.walls.type).findIndex((t) => t === WALL.barrier), before = w.seats.conc[0];
    damageWall(w, k, 40);
    expect(before - w.seats.conc[0]).toBeCloseTo(40 * CASTING.barrierBlow, 6);
  });

  it('a barrier needs Concentration above the reserve plus its lump', () => {
    const { w, d } = arena();
    w.seats.conc[0] = STRUCT.reserve + CASTING.barrierLump - 1;
    d.aimAt(ARC, 0).queue('shield').cast(BTN.area, 20, 1);
    expect(walls(w, WALL.barrier)).toBe(0);
  });

  it('a held Place says it is short until enough Concentration is back, and a release before that says how much it needed', () => {
    const { w, d } = arena();
    w.seats.conc[0] = STRUCT.reserve + CASTING.barrierLump - 5;
    d.aimAt(ARC, 0).queue('shield').tick({ buttons: BTN.area }, 2);
    expect(heldPlace(w, 0)).toMatchObject({ short: true, spec: { shape: 'arcwall' } });
    d.tick({ buttons: BTN.area }, 60); // 10 a second brings it past the lump
    expect(heldPlace(w, 0)!.short).toBe(false);
    w.seats.conc[0] = STRUCT.reserve;
    d.tick({});
    expect(w.events.find((e) => e.kind === 'dry')?.amount).toBe(STRUCT.reserve + CASTING.barrierLump);
    expect(walls(w, WALL.barrier)).toBe(0);
    expect(w.seats.queueLen[0]).toBe(1); // the queue stays
    expect(heldPlace(w, 0)).toBeNull();
  });
});

describe('Sigil', () => {
  it('Sigil alone on Force is no spell: nothing happens, the Sigil stays queued and holds no Binding', () => {
    const { w, d } = arena();
    d.aimAt(4, 1).queue('sigil');
    d.cast(BTN.force, 1, 20);
    expect(Array.from(w.devices.type).every((t) => t === DEVICE.none)).toBe(true);
    expect(w.seats.queueLen[0]).toBe(1);
    expect(w.seats.phase[0]).toBe(PHASE.idle);
    expect(freeBindings(w, 0)).toBe(CASTING.bindings);
  });

  it('Sigil alone on yourself is Haste: faster walking; on an ally, theirs', () => {
    const walked: number[] = [];
    for (const haste of [false, true]) {
      const { w, d } = arena();
      if (haste) { d.queue('sigil').cast(BTN.self, 1, 20); expect(hasted(w, 0)).toBe(true); } else d.tick({}, 22);
      const x0 = w.bodies.x[0];
      d.tick({ moveX: 127 }, 60);
      walked.push(w.bodies.x[0] - x0);
    }
    expect(walked[1]).toBeGreaterThan(walked[0] * (STRUCT.hasteMult - 0.1));
    const { w, d } = arena(2);
    w.bodies.x[1] = 4; w.bodies.y[1] = 0;
    d.aimAt(4, 0).queue('sigil').cast(BTN.self, 1, 20);
    expect(hasted(w, 1)).toBe(true);
    expect(hasted(w, 0)).toBe(false);
  });

  it('the Lightning aura arcs to the enemy close by, the wettest first, every half second', () => {
    const { w, d, dummy } = arena();
    const dry = dummy(1.5, 0), wet = dummy(-1.8, 0, 9);
    w.bodies.wet[wet] = 600; // wet for ten seconds
    d.queue('sigil', 'lightning').cast(BTN.self, 1, 20);
    expect(w.seats.aura[0]).toBeGreaterThan(0);
    expect(hasted(w, 0)).toBe(false); // an aura with Lightning is no Haste
    w.bodies.wet[wet] = 600; // wet for ten seconds
    d.tick({}, 31);
    expect(w.bodies.hp[wet]).toBeLessThan(400);
    expect(w.bodies.hp[dry]).toBe(400);
  });

  it('a glyph goes off three times whatever its runes, re-arming between them', () => {
    const { w, d, dummy } = arena();
    const t = dummy(4, 0);
    d.queue('sigil', 'fire', 'fire').place(4, 0);
    const k = Array.from(w.devices.type).indexOf(DEVICE.glyph);
    expect(w.devices.charges[k]).toBe(STRUCT.glyphCharges);
    d.tick({}, Math.round(60 * STRUCT.glyphArm) + 2);
    expect(w.devices.charges[k]).toBe(STRUCT.glyphCharges - 1); // the first went off: it is re-arming
    expect(devices(w, DEVICE.glyph)).toBe(1);
    d.tick({}, (STRUCT.glyphCharges - 1) * (Math.round(60 * STRUCT.glyphRearm) + 2));
    expect(devices(w, DEVICE.glyph)).toBe(0); // the last charge is spent
    expect(w.bodies.burn[t] + (400 - w.bodies.hp[t])).toBeGreaterThan(0);
  });

  it('the snare glyph (Sigil alone placed away) holds whoever steps on it', () => {
    const { w, d, dummy } = arena();
    const t = dummy(4, 0);
    d.queue('sigil').place(4, 0);
    const k = Array.from(w.devices.type).indexOf(DEVICE.glyph);
    expect(w.devices.charges[k]).toBe(1); // its one charge
    d.tick({}, Math.round(60 * STRUCT.glyphArm) + 2);
    expect(w.bodies.root[t]).toBeGreaterThan(0);
    expect(w.bodies.hp[t]).toBe(400); // it holds, it doesn't hurt
    expect(devices(w, DEVICE.glyph)).toBe(0); // spent
    expect(w.devices.charges[k]).toBe(0); // its counter ran down to 0, not round to 255
  });

  it('your orbit is one device: more orbital casts add orbs to the ring, which binds one Sigil rune', () => {
    const { w, d } = arena();
    for (let c = 0; c < 4; c++) d.queue('sigil', 'fire').onMe(BTN.area, 2, 40);
    expect(devices(w, DEVICE.orbital)).toBe(4);
    expect(w.seats.runes[EL.sigil - 1]).toBeGreaterThan(RUNES.max.sigil - 1.05); // one rune bound, the rest given back
    // the ring holds what one full cast makes: a fifth orb pushes out the oldest
    d.queue('sigil', 'fire').onMe(BTN.area, 2, 40);
    let orbs = 0; for (let k = 0; k < w.devices.type.length; k++) if (w.devices.type[k] === DEVICE.orbital) orbs += w.devices.charges[k];
    expect(orbs).toBe(STRUCT.orbitMax);
  });

  it('a turret is held to aim, and stands at the cursor from when you let go, however far that is', () => {
    const { w, d } = arena();
    d.aimAt(6, 1).queue('sigil', 'fire').tick({ buttons: BTN.force }, 30);
    expect(devices(w, DEVICE.turret)).toBe(0);
    d.tick({}, 20);
    const k = Array.from(w.devices.type).indexOf(DEVICE.turret);
    expect(w.devices.x[k]).toBeCloseTo(w.bodies.x[0] + 6);
    expect(w.devices.y[k]).toBeCloseTo(w.bodies.y[0] + 1);
    const far = arena();
    far.d.aimAt(30, 0).queue('sigil', 'fire').cast(BTN.force, 1, 20);
    const j = Array.from(far.w.devices.type).indexOf(DEVICE.turret);
    expect(far.w.devices.x[j] - far.w.bodies.x[0]).toBeCloseTo(30, 0);
  });

  it('a fire turret shoots the nearest enemy, drawing fire runes from you, and holds a Binding', () => {
    const { w, d, dummy } = arena();
    const t = dummy(6, 0);
    d.aimAt(6, 0).queue('sigil', 'fire').cast(BTN.force, 1, 20);
    expect(devices(w, DEVICE.turret)).toBe(1);
    w.seats.runes[elementId('fire') - 1] = 2;
    d.tick({}, 300);
    expect(w.bodies.hp[t]).toBeLessThan(400);
    // It draws fire runes, but slower than you regenerate them: the pool still climbs.
    const climbed = rune(w, 'fire') - 2;
    expect(climbed).toBeLessThan((RUNES.regen * 300) / 60 - 0.1);
    expect(climbed).toBeGreaterThan(0);
    d.tick({}, 600);
    expect(freeBindings(w, 0)).toBe(CASTING.bindings - 1);
  });

  it('a Fire turret sprays fire (the spell you made it with), not a bolt', () => {
    const { w, d, dummy } = arena();
    const t = dummy(5, 0);
    d.aimAt(5, 0).queue('sigil', 'fire').cast(BTN.force, 1, 60); // it takes a moment to set up
    const k = Array.from(w.devices.type).indexOf(DEVICE.turret);
    expect(w.devices.chan[k]).toBeGreaterThan(0);
    expect(Array.from(w.missiles.alive).some((a) => a)).toBe(false); // no bolt in flight
    expect(w.devices.x2[k]).toBeGreaterThan(w.devices.x[k]); // the spray reaches toward the target
    const hp = w.bodies.hp[t];
    d.tick({}, 60);
    expect(w.bodies.hp[t]).toBeLessThan(hp - 3); // a second of spray burns steadily
    d.tick({}, 200);
    expect(w.devices.chan[k]).toBe(0); // done after the natural channel, then it rests
  });

  it('a turret shot hits as hard as your own tap cast (it fires uncharged)', () => {
    const hits: number[] = [];
    for (const turret of [false, true]) {
      const { w, d, dummy } = arena();
      const t = dummy(6, 0);
      if (turret) d.aimAt(2.5, 0).queue('sigil', 'earth', 'fire').cast(BTN.force, 1, 150);
      else d.aimAt(6, 0).queue('earth', 'fire').cast(BTN.force, 1, 150);
      hits.push(400 - w.bodies.hp[t]);
    }
    expect(hits[0]).toBeGreaterThan(0);
    expect(Math.abs(hits[1] - hits[0])).toBeLessThan(hits[0] * 0.1); // burn ticks land a frame or two apart
  });

  it('a turret stalls when you run dry, and picks up as you regenerate', () => {
    const { w, d, dummy } = arena();
    dummy(6, 0);
    d.aimAt(6, 0).queue('sigil', 'fire').cast(BTN.force, 1, 20);
    w.seats.runes[elementId('fire') - 1] = 0;
    d.tick({}, 60); // the one empty pool takes most of the shared regen, so keep this short
    expect(w.events.length >= 0 && rune(w, 'fire')).toBeLessThan(1);
  });

  it('each time it goes off a glyph hits at glyphPower of the hand cast, and what it leaves lasts glyphLasts of it', () => {
    const cast = (glyph: boolean, q: Element[]) => {
      const { w, d, dummy } = arena(), t = dummy(4, 0);
      if (glyph) d.queue('sigil');
      d.queue(...q).place(4, 0);
      const hp = w.bodies.hp[t];
      let lost = 0;
      for (let k = 0; k < 150 && !lost; k++) { d.tick({}, 1); lost = hp - w.bodies.hp[t]; } // up to the first blast
      return lost;
    };
    for (const q of [['earth'], ['earth', 'earth', 'earth']] as Element[][]) expect(cast(true, q) / cast(false, q)).toBeCloseTo(STRUCT.glyphPower, 1);
    const long = (glyph: boolean) => {
      const { w, d, dummy } = arena();
      dummy(4, 0);
      if (glyph) d.queue('sigil');
      d.queue('water').place(4, 0);
      let life = 0;
      for (let k = 0; k < 90; k++) {
        d.tick();
        w.zones.type.forEach((z, i) => { if (z === ZONE.rain) life = Math.max(life, w.zones.life[i]); });
      }
      return life;
    };
    expect(long(true)).toBeGreaterThan(0);
    // the hand cast's rain is seen a few ticks into its life
    expect(long(true) / long(false)).toBeCloseTo(STRUCT.glyphLasts, 1);
  });

  it('a glyph arms, then goes off as its Place spell when an enemy is on it', () => {
    const { w, d, dummy } = arena();
    const t = dummy(4, 0);
    d.place(4, 0).queue('sigil', 'fire');
    d.place(4, 0);
    d.tick({}, 90);
    expect(w.devices.charges[Array.from(w.devices.type).indexOf(DEVICE.glyph)]).toBe(STRUCT.glyphCharges - 1); // it went off
    expect(w.bodies.burn[t] + (400 - w.bodies.hp[t])).toBeGreaterThan(0);
  });

  it('orbitals strike an enemy that comes close', () => {
    const { w, d, dummy } = arena();
    const t = dummy(1.6, 0);
    d.queue('sigil', 'earth', 'earth').onMe(BTN.area, 2, 120);
    expect(w.bodies.hp[t]).toBeLessThan(400);
  });

  it('stacked orbitals share one ring, spaced evenly', () => {
    const { w, d } = arena();
    d.aimAt(6, 0); // aimed at yourself, a Sigil cast would dismiss the orbitals instead
    d.queue('sigil', 'earth', 'earth').onMe(BTN.area, 2, 40);
    w.seats.runes.fill(5); // the first cast emptied Earth
    d.queue('sigil', 'earth', 'earth').onMe(BTN.area, 2, 40);
    const ks = [...w.devices.type.keys()].filter((k) => w.devices.type[k] === DEVICE.orbital);
    expect(ks.length).toBe(2);
    const angles = ks.flatMap((k) => [0, 1].map((p) => ((orbitAngle(w, k, p) % 1) + 1) % 1)).sort((a, b) => a - b);
    for (let i = 0; i < 4; i++) expect(((angles[(i + 1) % 4] - angles[i] + 1) % 1)).toBeCloseTo(0.25, 6);
  });

  it('orbitals strike a foe closing in before it reaches the ring', () => {
    const { w, d, dummy } = arena();
    const t = dummy(2.8, 0);
    d.queue('sigil', 'earth').onMe(BTN.area, 2, 120);
    expect(w.bodies.hp[t]).toBeLessThan(400);
  });

  it("an orbital's strike is marked as one, for its sound", () => {
    const { w, d, dummy } = arena();
    dummy(3.2, 0); // the Sound Lab's distance
    d.queue('sigil', 'fire', 'fire').onMe(BTN.area, 2, 0);
    const at: number[] = [];
    for (let t = 0; t < 400 && at.length < 2; t++) {
      d.tick({}, 1);
      for (const e of w.events) if (e.kind === 'zap') { expect(e.text).toBe('orbital'); at.push(w.clock[0]); }
    }
    expect(at.length).toBe(2);
    // today the ring re-spaces as an orb is spent, so the second jumps into reach and strikes right after
    expect(at[1] - at[0]).toBeLessThan(5);
  });

  it('one orb circles a while before reaching a dummy straight north or south of you (the Sound Lab Orbitals row)', () => {
    for (const dy of [-4.6, 4.6]) {
      const { w, d, dummy } = arena();
      dummy(0, dy);
      d.queue('sigil', 'fire').onMe(BTN.area, 2, 0);
      const cast = w.clock[0];
      let at = -1;
      for (let t = 0; t < 300 && at < 0; t++) { d.tick({}, 1); if (w.events.some((e) => e.kind === 'zap')) at = w.clock[0]; }
      expect(at - cast).toBeGreaterThan(20);
    }
  });

  it('the sculpting wand spares allies from your harm', () => { friendlyFire();
    const lost: number[] = [];
    for (const wand of [true, false]) {
      const { w, d } = arena(2);
      w.bodies.x[1] = 3;
      if (wand) { d.queue('sigil').cast(BTN.weapon, 1, 20); expect(w.seats.wand[0]).toBe(1); } else d.tick({}, 21);
      d.aimAt(6, 0).queue('arcane').cast(BTN.force, 60, 5); // a beam: it leaves nothing burning on the floor
      lost.push(100 - w.bodies.hp[1]);
    }
    expect(lost[0]).toBe(0);
    expect(lost[1]).toBeGreaterThan(10);
  });

  it('a fire aura burns enemies close by', () => {
    const { w, d, dummy } = arena();
    const t = dummy(1.5, 0);
    d.queue('sigil', 'fire').cast(BTN.self, 1, 60);
    expect(w.bodies.burn[t]).toBeGreaterThan(0);
    expect(w.bodies.burnSrc[t]).toBe(0); // the wearer lit it (credit, and Pyre in Survive), not nobody
  });

  it('your hands: with nothing queued, RMB tap strikes with the conjured sword (1 use) and it burns', () => {
    const { w, d, dummy } = arena();
    const t = dummy(1.2, 0);
    d.aimAt(1.2, 0).queue('sigil', 'fire').cast(BTN.weapon, 1, 20);
    expect(w.seats.weapon[0]).toBe(EL.fire);
    const uses = w.seats.weaponUses[0];
    d.cast(BTN.force, 1, 20);
    expect(w.bodies.burn[t]).toBeGreaterThan(0);
    expect(w.seats.weaponUses[0]).toBe(uses - 1);
  });

  it('your hands: a held RMB is a Heavy (harder, 2 uses), Shift+LMB a full-circle Sweep (2 uses)', () => {
    const dealt: number[] = [];
    for (const hold of [1, 80]) { // 80: a full charge (the maul's Heavy snaps to its stage, ARMS.chargeStage2)
      const { w, d, dummy } = arena();
      const t = dummy(1.2, 0);
      d.aimAt(1.2, 0).queue('sigil', 'earth').cast(BTN.weapon, 1, 20);
      const uses = w.seats.weaponUses[0];
      d.cast(BTN.force, hold, 40); // the maul lands after its wind-up (ARMS.strikeStartup)
      dealt.push(400 - w.bodies.hp[t]);
      expect(w.seats.weaponUses[0]).toBe(uses - (hold > 1 ? 2 : 1));
    }
    expect(dealt[1]).toBeGreaterThan(dealt[0] * 1.2); // the maul's fissure: harder per move (and down a whole lane)
    const { w, d, dummy } = arena();
    const behind = dummy(-1.0, 0.2, 9);
    d.aimAt(1.2, 0).queue('sigil', 'earth').cast(BTN.weapon, 1, 20);
    d.cast(BTN.area, 1, 50); // a Sweep hits behind you too, once its blade comes round (ARMS.sweepSpin)
    expect(w.bodies.hp[behind]).toBeLessThan(400);
  });

  it('your hands: the spear Special is a javelin thrown at the cursor', () => {
    const { w, d, dummy } = arena();
    const t = dummy(6, 0);
    d.aimAt(6, 0).queue('sigil', 'cold').cast(BTN.weapon, 1, 20);
    d.cast(BTN.area, 1, 60);
    expect(w.bodies.hp[t]).toBeLessThan(400);
  });

  it('your hands: Shift+RMB with nothing queued hops you backwards', () => {
    const { w, d } = arena();
    d.aimAt(5, 0).cast(BTN.weapon, 1, 30);
    expect(w.bodies.x[0]).toBeLessThan(-0.8);
  });

  it('a guard and a weapon are held together (no two-handed weapons)', () => {
    const { w, d } = arena();
    d.queue('sigil', 'fire').cast(BTN.weapon, 1, 20);
    d.queue('shield', 'earth').cast(BTN.weapon, 1, 20);
    expect(w.seats.weapon[0]).toBe(EL.fire);
    expect(w.seats.guard[0]).not.toBe(0);
    d.queue('sigil', 'cold').cast(BTN.weapon, 1, 20); // a new weapon replaces only the weapon
    expect(w.seats.weapon[0]).toBe(EL.cold);
    expect(w.seats.guard[0]).not.toBe(0);
  });

  it('Blink goes all the way to the cursor', () => {
    const { w, d } = arena();
    d.aimAt(9, 3).queue('shield').tick({ buttons: BTN.force });
    expect(w.bodies.x[0]).toBeCloseTo(9, 0);
    expect(w.bodies.y[0]).toBeCloseTo(3, 0);
  });

  it('Blink stops short of a body standing on the cursor', () => {
    const { w, d, dummy } = arena();
    dummy(8, 0);
    d.aimAt(8, 0).queue('shield').tick({ buttons: BTN.force });
    expect(w.bodies.x[0]).toBeLessThan(8 - 0.9);
    expect(w.bodies.x[0]).toBeGreaterThan(6);
  });

  it('double-tapping Sigil over one of your creations dismisses it, and its Binding comes back after the cooldown', () => {
    const { w, d } = arena();
    d.aimAt(3, 0).queue('sigil', 'fire').cast(BTN.force, 1, 20); // a turret at (3, 0)
    expect(devices(w, DEVICE.turret)).toBe(1);
    expect(freeBindings(w, 0)).toBe(CASTING.bindings - 1);
    d.aimAt(3, 0).queue('sigil', 'sigil');
    expect(devices(w, DEVICE.turret)).toBe(0);
    d.tick({}, 2);
    expect(freeBindings(w, 0)).toBe(CASTING.bindings - 1); // cooling down
    d.tick({}, T(CASTING.bindCooldown));
    expect(freeBindings(w, 0)).toBe(CASTING.bindings);
  });

  it('double-tapping Shield over your wall brings the whole arc down', () => {
    const { w, d } = arena();
    d.aimAt(ARC, 0).queue('shield', 'fire').cast(BTN.area, 20, 20); // a fire curtain arc
    expect(walls(w, WALL.curtain)).toBe(STRUCT.arcSegs);
    d.aimAt(ARC, 0.3).queue('shield', 'shield');
    expect(walls(w, WALL.curtain)).toBe(0);
    d.aimAt(ARC, 0).queue('shield', 'earth').cast(BTN.area, 20, 20);
    d.aimAt(5, 0).queue('shield', 'shield'); // nothing under the cursor: just a cancel
    expect(walls(w, WALL.rock)).toBe(STRUCT.arcSegs);
    d.aimAt(ARC, 0).queue('shield', 'shield');
    expect(walls(w, WALL.rock)).toBe(0);
  });

  it('Self with the cursor on an ally puts the ward on them, kept up by you', () => {
    const { w, d } = arena(2); // the ally stands at (4, 0)
    d.aimAt(4, 0).queue('shield', 'fire').cast(BTN.self, 1, 20);
    expect(w.seats.ward[1]).not.toBe(WARD.none);
    expect(w.seats.ward[0]).toBe(WARD.none);
    expect(w.seats.wardBy[1]).toBe(0);
    d.aimAt(0.1, 0).queue('shield', 'cold').cast(BTN.self, 1, 20); // and one on yourself too: both stand, both drain you
    expect(w.seats.ward[0]).not.toBe(WARD.none);
    expect(w.seats.ward[1]).not.toBe(WARD.none);
    expect(w.seats.wardBy[0]).toBe(0);
  });

  it('plain elements on Self stay on you, even with the cursor on an ally', () => {
    const { w, d } = arena(2);
    w.bodies.hp[0] = 50; w.bodies.hp[1] = 50;
    d.aimAt(4, 0).queue('life').cast(BTN.self, 1, 20);
    expect(w.bodies.hp[0]).toBeGreaterThan(50);
    expect(w.bodies.hp[1]).toBe(50);
  });

  it('Self with Sigil on an ally gives them the aura', () => {
    const { w, d } = arena(2);
    d.aimAt(4, 0).queue('sigil', 'lightning').cast(BTN.self, 1, 20);
    expect(w.seats.aura[1]).toBeGreaterThan(0);
    expect(w.seats.aura[0]).toBe(0);
  });

  it('double-tapping Shield on yourself drops your ward', () => {
    const { w, d } = arena();
    d.queue('shield', 'fire').cast(BTN.self, 1, 20);
    expect(w.seats.ward[0]).not.toBe(WARD.none);
    d.aimAt(0.1, 0).queue('shield', 'shield');
    expect(w.seats.ward[0]).toBe(WARD.none);
  });

  it('a double tap with nothing under the cursor is just a cancel', () => {
    const { w, d } = arena();
    d.aimAt(3, 0).queue('sigil', 'fire').cast(BTN.force, 1, 20);
    d.aimAt(-5, 4).queue('sigil', 'sigil');
    expect(devices(w, DEVICE.turret)).toBe(1);
  });

  it('out of Sigil runes, one press recalls nothing; a double-tap over nothing recalls your oldest creation', () => {
    const { w, d, dummy } = arena();
    dummy(9, 5);
    d.aimAt(3, 0).queue('sigil', 'earth').cast(BTN.force, 1, 20); // 1: an Earth turret
    d.queue('sigil').cast(BTN.self, 1, 20);  // 2: Haste
    d.queue('sigil', 'fire').aimAt(4, 4).cast(BTN.force, 1, 20); // 3: turret
    w.seats.runes[elementId('sigil') - 1] = 0.2; // all bound, none regenerated
    d.aimAt(-6, -6).queue('sigil');          // one dry press: nothing goes
    expect(devices(w, DEVICE.turret)).toBe(2);
    d.tick({}, 5).queue('sigil');            // a second, quickly, over nothing: the oldest (the Earth turret) goes
    expect(devices(w, DEVICE.turret)).toBe(1);
    expect(hasted(w, 0)).toBe(true); // auras run out on their own: recalling takes devices and weapons
  });

  it('every Shield and Sigil cell compiles to an engine shape', () => {
    const extra: (Element | null)[] = [null, 'water', 'life', 'cold', 'lightning', 'arcane', 'fire', 'earth'];
    const todo: string[] = [];
    for (const f of ['shield', 'sigil'] as const) for (const e of extra) for (const cast of ['force', 'area', 'place', 'self', 'conjure'] as const) {
      const q: Element[] = e ? [f, e] : [f];
      const s = compile(q, cast);
      if (s.shape === 'todo') todo.push(`${q.join('+')}/${cast}`);
    }
    expect(todo).toEqual([]);
  });
});

describe('walls stop sprays and arcs', () => {
  function walled() {
    const a = arena();
    const wl = a.w.walls, k = Array.from(wl.type).indexOf(WALL.none);
    wl.type[k] = WALL.rock; wl.owner[k] = 0; wl.hp[k] = 5000; wl.x1[k] = 2; wl.y1[k] = -3; wl.x2[k] = 2; wl.y2[k] = 3;
    return { ...a, k };
  }

  it('a spray ends at the wall, wears it down and leaves what is behind it alone', () => {
    const { w, d, dummy, k } = walled();
    const behind = dummy(3.5, 0), hp = w.bodies.hp[behind];
    d.aimAt(3.5, 0).queue('fire').cast(BTN.force, 40, 0);
    expect(w.seats.chanEndX[0]).toBeLessThan(2);
    expect(w.bodies.hp[behind]).toBe(hp);
    expect(w.walls.hp[k]).toBeLessThan(5000);
  });

  it('a spray still burns what stands on the near side', () => {
    const { w, d, dummy } = walled();
    const near = dummy(1, 0), hp = w.bodies.hp[near];
    d.aimAt(3.5, 0).queue('fire').cast(BTN.force, 40, 0);
    expect(w.bodies.hp[near]).toBeLessThan(hp);
  });

  it('a healing spray does not wear the wall down', () => {
    const { w, d, k } = walled();
    d.aimAt(3.5, 0).queue('life', 'fire').cast(BTN.force, 40, 0);
    expect(specOf(w, 0).shape).toBe('spray');
    expect(w.walls.hp[k]).toBe(5000);
  });

  it('lightning does not arc through a wall, and neither does its jump', () => {
    const { w, d, dummy } = walled();
    const behind = dummy(3, 0), hp = w.bodies.hp[behind];
    d.aimAt(3, 0).queue('lightning').cast(BTN.force, 40, 0);
    expect(w.bodies.hp[behind]).toBe(hp);

    const b = walled();
    const first = b.dummy(1, 0, 8), over = b.dummy(3, 0, 9), hp1 = b.w.bodies.hp[first], hp2 = b.w.bodies.hp[over];
    b.d.aimAt(1, 0).queue('lightning').cast(BTN.force, 40, 0);
    expect(b.w.bodies.hp[first]).toBeLessThan(hp1);
    expect(b.w.bodies.hp[over]).toBe(hp2);
  });
});
