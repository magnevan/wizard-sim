// The Terraces (content/README.md, Height): a wizard walked with real inputs up its stairs, at its cliffs and off its edges.
import { describe, expect, it } from 'vitest';
import { BODY, CELL, NO_INPUT, ROOMS, STRUCT, T, createWorld, firstCliff, quantize, step, type PlayerInput } from '../src';

const def = ROOMS.terraces, hd = def.height!;
/** The room as `packages/content/src/terraces-level.mjs` writes it: the terrace's edge with the wide stair's gap, the balcony's face with the narrow stair's gap, the balcony's south edge. */
const EDGE_Y = -1, WIDE = [-2, 2] as const, FACE_X = 6, NARROW = [-10.5, -8] as const, BALCONY_Y = -7;
const R = BODY.wizardRadius, HELD = R + STRUCT.wallThickness;
/** How far a wizard pressed on a wall may sit from where the wall holds it. */
const SLACK = 0.1;

const cell = (rows: readonly string[], x: number, y: number) => rows[Math.floor((y + def.h / 2) / CELL)]?.[Math.floor((x + def.w / 2) / CELL)];
/** The tier under a point ('0', '1', '2'), or '/' on a stair. The sim keeps no height for a body: this is what the room says it stands on. */
const under = (x: number, y: number) => cell(hd.rows, x, y);
const metresOf = (tier: string | undefined) => hd.metres[Number(tier)];

/** One wizard in the empty room, moved only by its walk input. */
class Walker {
  readonly w = createWorld(3, 1, { room: 'terraces', dummies: false });
  /** The ground under the wizard, one entry each time it changes. */
  readonly trail: string[] = [];
  /** Every step taken between two tiers with no stair cell between, and every tick spent over rock or void. */
  readonly bad: string[] = [];
  private ticks = 0;
  constructor() { this.note(); }
  get x() { return this.w.bodies.x[0]; }
  get y() { return this.w.bodies.y[0]; }
  get ground() { return under(this.x, this.y); }
  private note() {
    const g = this.ground ?? '?', was = this.trail[this.trail.length - 1];
    if (cell(def.terrain, this.x, this.y) !== '.') this.bad.push(`tick ${this.ticks}: over '${cell(def.terrain, this.x, this.y)}' at ${this.x.toFixed(2)}, ${this.y.toFixed(2)}`);
    if (g === was) return;
    if (was !== undefined && was !== '/' && g !== '/') this.bad.push(`tick ${this.ticks}: tier ${was} to tier ${g} at ${this.x.toFixed(2)}, ${this.y.toFixed(2)}`);
    this.trail.push(g);
  }
  private tick(moveX: number, moveY: number) {
    const input: PlayerInput = quantize({ ...NO_INPUT, moveX, moveY });
    step(this.w, [input, NO_INPUT, NO_INPUT, NO_INPUT]);
    this.ticks++;
    this.note();
  }
  /** Holds the stick at (mx, my), each -1..1, for `seconds`. */
  hold(mx: number, my: number, seconds: number): this {
    for (let k = T(seconds); k > 0; k--) this.tick(mx * 127, my * 127);
    return this;
  }
  /** Steers straight at a point until within 0.2 u of it, as a player would; throws if it isn't reached in `seconds`. */
  to(x: number, y: number, seconds = 8): this {
    for (let k = T(seconds); k > 0; k--) {
      const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy);
      if (d < 0.2) return this;
      this.tick((dx / d) * 127, (dy / d) * 127);
    }
    throw new Error(`never reached ${x}, ${y}: stopped at ${this.x.toFixed(2)}, ${this.y.toFixed(2)}`);
  }
  /** From the start: up the wide stair onto the terrace. */
  climb(): this { return this.to(0, 3).to(0, -4); }
  /** From the terrace: up the narrow stair onto the balcony. */
  climbBalcony(): this { return this.to(3, -9.25).to(8, -9.25); }
  /** The trail from its last `n` entries. */
  last(n: number) { return this.trail.slice(-n); }
}

describe('the Terraces: walking its stairs and cliffs', () => {
  it('is the room these walks assume: three tiers, two gaps in the cliffs, the wizard on the floor below the wide stair', () => {
    expect(hd.metres).toEqual([0, 3, 6]);
    expect(def.rock.slice(firstCliff(def))).toEqual([
      [FACE_X, BALCONY_Y, 16, BALCONY_Y],
      [-16, EDGE_Y, WIDE[0], EDGE_Y], [WIDE[1], EDGE_Y, 16, EDGE_Y],
      [FACE_X, -12, FACE_X, NARROW[0]], [FACE_X, NARROW[1], FACE_X, BALCONY_Y],
    ]);
    expect(hd.cliffs).toEqual([[2, 1], [1, 0], [1, 0], [2, 1], [2, 1]]);
    const a = new Walker();
    expect([a.x, a.y]).toEqual([-1.5, 7]);
    expect(a.ground).toBe('0');
    expect(a.x).toBeGreaterThan(WIDE[0]); expect(a.x).toBeLessThan(WIDE[1]); // straight below the wide stair
  });

  it('walking north at the wide stair carries the wizard from the floor up onto the 3 m terrace', () => {
    const a = new Walker();
    const flat = (a.y - -4) / BODY.walkSpeed; // the seconds the same walk takes on open floor
    a.hold(0, -1, flat + 0.5);
    expect(a.trail).toEqual(['0', '/', '1']);
    expect(a.y).toBeLessThan(-4); // no slower than open floor: nothing on the stair catches the feet
    expect(metresOf(a.ground)).toBe(3);
    expect(a.bad).toEqual([]);
  });

  it('walking north at the cliff face, either side of the stair, stops at the foot of the wall', () => {
    for (const x of [-8, 8]) {
      const a = new Walker().to(x, 5).hold(0, -1, 3);
      expect(a.trail).toEqual(['0']);
      expect(a.y - EDGE_Y).toBeGreaterThan(HELD - SLACK); // held off the wall
      expect(a.y - EDGE_Y).toBeLessThan(HELD + SLACK); // and right up against it
      expect(Math.abs(a.x - x)).toBeLessThan(0.3);
    }
  });

  it('pressed on the cliff face and sliding toward the stair, the wizard rounds the cliff\'s end and goes up', () => {
    for (const side of [-1, 1]) {
      const a = new Walker().to(side * 8, 5).hold(0, -1, 1.5).hold(-side, -1, 3);
      expect(a.trail).toEqual(['0', '/', '1']);
      expect(a.y).toBeLessThan(EDGE_Y - 2);
      expect(a.bad).toEqual([]);
    }
  });

  it('pressed on the cliff face and sliding away from the stair, the wizard runs the whole wall and never gets up', () => {
    for (const side of [-1, 1]) {
      const a = new Walker().to(side * 3.5, 2).hold(side, -1, 6);
      expect(a.trail).toEqual(['0']);
      expect(Math.abs(a.x)).toBeGreaterThan(15); // slid to the room's side wall
      expect(a.y - EDGE_Y).toBeGreaterThan(HELD - SLACK);
    }
  });

  it('walking off the terrace\'s edge away from the stair stops at the edge; sliding along it to the stair walks down', () => {
    for (const side of [-1, 1]) {
      const a = new Walker().climb().to(side * 8, -4).hold(0, 1, 3);
      expect(a.last(1)).toEqual(['1']);
      expect(EDGE_Y - a.y).toBeGreaterThan(HELD - SLACK);
      expect(EDGE_Y - a.y).toBeLessThan(HELD + SLACK);
      a.hold(-side, 1, 4);
      expect(a.last(3)).toEqual(['1', '/', '0']);
      expect(a.y).toBeGreaterThan(EDGE_Y + 2);
      expect(metresOf(a.ground)).toBe(0);
      expect(a.bad).toEqual([]);
    }
  });

  it('the narrow stair carries the wizard from the terrace up onto the 6 m balcony', () => {
    const a = new Walker().climb().to(3, -9.25).hold(1, 0, 1.5);
    expect(a.trail).toEqual(['0', '/', '1', '/', '2']);
    expect(a.x).toBeGreaterThan(FACE_X + 2);
    expect(metresOf(a.ground)).toBe(6);
    expect(a.bad).toEqual([]);
  });

  it('the balcony\'s face stops a wizard beside the narrow stair, and its foot stops one below it', () => {
    for (const y of [-11.5, -7.5]) { // north and south of the stair's gap
      const a = new Walker().climb().to(3, y).hold(1, 0, 3);
      expect(a.last(1)).toEqual(['1']);
      expect(FACE_X - a.x).toBeGreaterThan(HELD - SLACK);
      expect(FACE_X - a.x).toBeLessThan(HELD + SLACK);
    }
    const b = new Walker().climb().to(11, -4).hold(0, -1, 3);
    expect(b.last(1)).toEqual(['1']);
    expect(b.y - BALCONY_Y).toBeGreaterThan(HELD - SLACK);
    expect(b.y - BALCONY_Y).toBeLessThan(HELD + SLACK);
  });

  it('pressed on the balcony\'s face and sliding toward the narrow stair, the wizard rounds the cliff\'s end and goes up', () => {
    for (const [y, my] of [[-11.5, 1], [-7.5, -1]]) {
      const a = new Walker().climb().to(3, y).hold(1, 0, 2).hold(1, my, 3);
      expect(a.last(3)).toEqual(['1', '/', '2']);
      expect(a.x).toBeGreaterThan(FACE_X + 2);
      expect(a.bad).toEqual([]);
    }
  });

  it('walking off the balcony stops at its edges: south over the terrace, west beside the stair, and in the corner between', () => {
    const a = new Walker().climb().climbBalcony().to(11, -9).hold(0, 1, 3);
    expect(a.last(1)).toEqual(['2']);
    expect(BALCONY_Y - a.y).toBeGreaterThan(HELD - SLACK);
    expect(BALCONY_Y - a.y).toBeLessThan(HELD + SLACK);
    a.to(9, -11.5).hold(-1, 0, 3); // north of the stair's gap
    expect(a.last(1)).toEqual(['2']);
    expect(a.x - FACE_X).toBeGreaterThan(HELD - SLACK);
    expect(a.x - FACE_X).toBeLessThan(HELD + SLACK);
    a.to(11, -9).hold(-1, 1, 3); // into the south-west corner, where the two cliffs meet
    expect(a.last(1)).toEqual(['2']);
    expect(a.x - FACE_X).toBeGreaterThan(HELD - SLACK);
    expect(a.x - FACE_X).toBeLessThan(HELD + SLACK);
    expect(BALCONY_Y - a.y).toBeGreaterThan(HELD - SLACK);
    expect(BALCONY_Y - a.y).toBeLessThan(HELD + SLACK);
    expect(a.bad).toEqual([]);
  });

  it('wandering at random never changes tier except over a stair, and never stands in rock or void', () => {
    const bad: string[] = [], seen = new Set<string>();
    for (let seed = 1; seed <= 6; seed++) {
      let s = seed * 7919;
      const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
      const a = new Walker();
      if (seed % 3 > 0) a.climb();
      if (seed % 3 > 1) a.climbBalcony();
      // each leg: a stick direction held a while, so the wizard runs into walls, corners and stair mouths at every angle
      for (let leg = 0; leg < 90; leg++) {
        const dir = r() * Math.PI * 2, push = r() < 0.2 ? 0.4 : 1;
        a.hold(Math.cos(dir) * push, Math.sin(dir) * push, 0.2 + r() * 1.3);
      }
      for (const g of a.trail) seen.add(g);
      for (const line of a.bad) bad.push(`seed ${seed}, ${line}`);
    }
    expect(bad).toEqual([]);
    expect([...seen].sort()).toEqual(['/', '0', '1', '2']);
  });
});
