import { describe, expect, it, vi } from 'vitest';
import { Ray, Vector3 } from 'three';
import { AIM_UNIT, ARCH, BATTERY, BTN, CAST_ID, KIND, NO_INPUT, PHASE, SHAPES, createWorld, elementId, glowsNow, step, type World } from '@wizard-sim/sim';
import { Pick, uprightOf, type Limb } from '../src/view3d/body-pick';
import { KeyboardMouse } from '../src/input';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** The game's camera: 46 degrees down, from the south, its ray to the ground at (x, z). */
const rayTo = (x: number, z: number) => { const from = V(x, 40, z + 40 / Math.tan((46 * Math.PI) / 180)); return { ray: new Ray(from, V(x, 0, z).sub(from).normalize()), far: from.distanceTo(V(x, 0, z)) }; };
const upright = (x: number, z: number, h = 1.8) => (limb: Limb) => limb(V(x, 0.2, z), V(x, h, z), 0.25);
/** The ground seen behind the chest (1.2 u up) of someone at (x, z). */
const behind = (z: number) => z - 1.2 / Math.tan((46 * Math.PI) / 180);

const pick = (x: number, z: number, bodies: ((limb: Limb) => void)[], r = 0.3) => {
  const { ray, far } = rayTo(x, z), p = new Pick(ray, far);
  bodies.forEach((b, i) => p.offer(i, r, b));
  return p.best;
};

it('takes the body whose chest the cursor is on, and the ground a step to its side', () => {
  expect(pick(0, behind(0), [upright(0, 0)])).toBe(0);
  expect(pick(1.2, behind(0), [upright(0, 0)])).toBe(-1);
  expect(pick(0, 1.2, [upright(0, 0)])).toBe(-1);   // in front of its feet
});

it('takes the one in front of two, and one squarely under the cursor over one just beside it', () => {
  expect(pick(0, behind(0), [upright(0, -0.8, 2.5), upright(0, 0)])).toBe(1);
  expect(pick(0, behind(0), [upright(0.45, 0.4), upright(0, 0)])).toBe(1);
});

it('takes somebody lying down by any part of them', () => {
  const lying = (limb: Limb) => limb(V(-1, 0.3, 0), V(1, 0.3, 0), 0.25);
  expect(pick(0.9, -0.2, [lying])).toBe(0);
  expect(pick(1.8, -0.2, [lying])).toBe(-1);
});

it('leaves out a body under the ground the cursor meets', () => {
  const { ray, far } = rayTo(0, behind(0)), p = new Pick(ray, far - 4);
  p.offer(0, 0.3, upright(0, 0));
  expect(p.best).toBe(-1);
});

/** Mouse and keys over a world, the ground under the cursor and the body on it set by hand. */
function rig(w: World = createWorld(7, 1, { room: 'sanctum', dummies: false })) {
  const win: Record<string, (e: unknown) => void> = {}, tgt: Record<string, (e: unknown) => void> = {};
  vi.stubGlobal('addEventListener', (t: string, f: (e: unknown) => void) => { win[t] = f; });
  const at = { x: 5, y: -2, body: -1, off: 9 };
  w.bodies.x[0] = w.bodies.y[0] = 0;
  w.bodies.kind[9] = 3; w.bodies.x[9] = 5; w.bodies.y[9] = 0;
  const km = new KeyboardMouse({ addEventListener: (t: string, f: (e: unknown) => void) => { tgt[t] = f; } } as unknown as HTMLElement,
    { screenToWorld: () => ({ x: at.x, y: at.y }), bodyUnder: () => at.body, offBody: () => at.off } as never);
  const buttons = (b: number, shiftKey = false) => { if (b) tgt.pointerdown({ buttons: b, shiftKey, clientX: 0, clientY: 0 }); else win.pointerup({ buttons: 0, shiftKey }); };
  const aim = () => { const i = km.sample(w, 0); return [i.aimX * AIM_UNIT, i.aimY * AIM_UNIT, i.moveX, i.moveY].map((v) => Math.round(v * 10) / 10); };
  const queue = (n: number, rune: 'fire' | 'life' | 'shield' | 'sigil' = 'fire') => { w.seats.queue[0] = elementId(rune); w.seats.queueLen[0] = n; };
  const move = (x: number) => tgt.pointermove({ clientX: x, clientY: 0 });
  const key = (code: string, down: boolean) => win[down ? 'keydown' : 'keyup']({ code });
  return { w, at, buttons, aim, queue, move, key, sample: () => km.sample(w, 0) };
}

it('aims at the feet of the body under the cursor, walks to the ground there, and lets go at once', () => {
  const r = rig();
  r.at.body = 9;
  r.buttons(1);
  const [ax, ay, mx, my] = r.aim();
  expect([ax, ay]).toEqual([5, 0]);
  expect(my / mx).toBeCloseTo(-2 / 5, 1);
  r.at.body = -1;
  expect(r.aim().slice(0, 2)).toEqual([5, -2]);
});

it('settles a Place where it was pressed, until it is cast', () => {
  const r = rig();
  r.queue(1);
  r.buttons(1, true);                       // pressed on bare ground
  expect(r.aim().slice(0, 2)).toEqual([5, -2]);
  r.at.x = 6; r.at.body = 9;                // drawn on, over a body
  expect(r.aim().slice(0, 2)).toEqual([6, -2]);
  r.buttons(0);
  r.w.seats.prevButtons[0] = BTN.area;      // let go; the sim has yet to see it, then winds the cast up
  expect(r.aim().slice(0, 2)).toEqual([6, -2]);
  r.w.seats.prevButtons[0] = 0; r.queue(0); r.w.seats.phase[0] = PHASE.windup; r.w.seats.castId[0] = CAST_ID.place;
  expect(r.aim().slice(0, 2)).toEqual([6, -2]);
  r.w.seats.phase[0] = PHASE.idle;
  expect(r.aim().slice(0, 2)).toEqual([5, 0]);
});

it('starts a Place pressed on a body at its feet, and moves it as the cursor moves', () => {
  const r = rig();
  r.queue(1); r.at.body = 9;
  r.buttons(1, true);
  expect(r.aim().slice(0, 2)).toEqual([5, 0]);
  r.at.x = 7; r.at.body = -1;
  expect(r.aim().slice(0, 2)).toEqual([7, 0]);
});

it('starts a second Place where it is pressed, though the first is still on its way', () => {
  const r = rig();
  r.queue(1); r.at.body = 9;
  r.buttons(1, true); r.aim();
  r.buttons(0); r.w.seats.phase[0] = PHASE.windup; r.w.seats.castId[0] = CAST_ID.place; r.aim();
  r.at.body = -1;
  r.buttons(1, true);
  expect(r.aim().slice(0, 2)).toEqual([5, -2]);
});

it('keeps the ring round you when a body is drawn in front of your feet', () => {
  const r = rig();
  r.at.x = 0.3; r.at.y = 0.3; r.at.body = 9;
  expect(r.aim().slice(0, 2)).toEqual([5, 0]);   // a Strike at them still is one
  r.queue(1); r.buttons(2, true);
  expect(Math.hypot(...(r.aim().slice(0, 2) as [number, number]))).toBeLessThan(1);
});

it("keeps a held burst's arc on the floor as the cursor crosses a body, until it is cast", () => {
  const r = rig(), s = r.w.seats;
  r.queue(1, 'life'); r.at.body = 9;
  expect(r.aim().slice(0, 2)).toEqual([5, 0]);    // only queued: a beam would go to them
  r.buttons(2, true);
  expect(r.aim().slice(0, 2)).toEqual([5, -2]);
  r.buttons(0); s.prevButtons[0] = BTN.weapon;    // let go; the sim has yet to see it
  expect(r.aim().slice(0, 2)).toEqual([5, -2]);
  s.prevButtons[0] = 0; r.queue(0); s.bufCast[0] = CAST_ID.conjure;
  expect(r.aim().slice(0, 2)).toEqual([5, -2]);
  s.bufCast[0] = 0; s.phase[0] = PHASE.windup; s.castId[0] = CAST_ID.conjure;
  expect(r.aim().slice(0, 2)).toEqual([5, -2]);
  s.phase[0] = PHASE.idle;
  expect(r.aim().slice(0, 2)).toEqual([5, 0]);
});

it('puts a wall and a turret on the floor, though pressed on a body', () => {
  const wall = rig();
  wall.queue(1, 'shield'); wall.at.body = 9; wall.buttons(1, true);
  expect(wall.aim().slice(0, 2)).toEqual([5, -2]);
  const turret = rig();
  turret.queue(2, 'sigil'); turret.w.seats.queue[1] = elementId('fire'); turret.at.body = 9;
  expect(turret.aim().slice(0, 2)).toEqual([5, 0]);
  turret.buttons(2);
  expect(turret.aim().slice(0, 2)).toEqual([5, -2]);
});

it('still aims a held beam at the body', () => {
  const r = rig();
  r.queue(1); r.at.body = 9; r.buttons(2);
  expect(r.aim().slice(0, 2)).toEqual([5, 0]);
});

it('aims a Strike at the body, though a turret let go just before is still winding up', () => {
  const r = rig(), s = r.w.seats;
  r.queue(2, 'sigil'); s.queue[1] = elementId('fire'); r.at.body = 9; r.buttons(2); r.aim(); r.buttons(0);
  r.queue(0); s.phase[0] = PHASE.windup; s.castId[0] = CAST_ID.force;
  expect(r.aim().slice(0, 2)).toEqual([5, -2]);
  r.buttons(2); s.prevButtons[0] = BTN.force;
  expect(r.aim().slice(0, 2)).toEqual([5, 0]);
});

describe('on yourself', () => {
  const near = (r: ReturnType<typeof rig>): boolean => Math.hypot(...(r.aim().slice(0, 2) as [number, number])) <= SHAPES.selfBurst;

  it('is a burst with the cursor anywhere on your figure, whoever it is on, and the floor beside it', () => {
    const r = rig();
    r.at.x = 0; r.at.y = -2.4; r.at.off = -0.1; r.at.body = 9;
    r.queue(1, 'life'); r.buttons(2, true);
    expect(near(r)).toBe(true);
    r.at.off = 0.5; r.move(40);
    expect(r.aim().slice(0, 2)).toEqual([0, -2.4]);
  });

  it('gives a little at the edge, once, and the arc is where the cursor is on either side of it', () => {
    const r = rig();
    r.at.x = 0; r.at.y = -2.4; r.at.off = 0.1; r.queue(1, 'life'); r.buttons(2, true);
    const seen = [0.1, 0.01, 0, 0.1, 0.01, 0.14, 0.2, 0.1, 0.01, 0].map((off, k) => { r.at.off = off; r.move(20 + k * 10); return near(r); });
    expect(seen).toEqual([false, false, true, true, true, true, false, false, false, true]);
  });

  it('holds when the view slides under a cursor nobody moves, until it does move', () => {
    const r = rig();
    r.at.x = 0; r.at.y = -1.8; r.at.off = -0.1; r.queue(1, 'life'); r.buttons(2, true);
    expect(near(r)).toBe(true);
    r.at.y = -3; r.at.off = 0.8;
    expect(near(r)).toBe(true);
    r.move(2);
    expect(near(r)).toBe(true);
    r.move(30);
    expect(r.aim().slice(0, 2)).toEqual([0, -3]);
  });

  it('is a Place there too, at your feet, and drawn on from there; whoever stands in front of you comes first', () => {
    const r = rig();
    r.at.x = 0; r.at.y = -2; r.at.off = -0.1; r.at.body = 0; r.queue(1, 'life'); r.buttons(1, true);
    expect(r.aim().slice(0, 2)).toEqual([0, 0]);
    r.at.y = -3;
    expect(r.aim().slice(0, 2)).toEqual([0, 0]);   // the view slid
    r.at.y = -5; r.at.off = 1; r.move(30);
    expect(r.aim().slice(0, 2)).toEqual([0, -2]);
    const q = rig();
    q.at.off = -0.1; q.at.body = 9; q.queue(1, 'life'); q.buttons(1, true);
    expect(q.aim().slice(0, 2)).toEqual([5, 0]);
  });

  it('keeps a Place pressed on you at your feet all over you, and one pressed elsewhere as it is', () => {
    const r = rig();
    r.at.x = 0; r.at.y = -2.4; r.at.off = -0.1; r.queue(1, 'life'); r.buttons(1, true); r.aim();
    r.at.y = 0; r.move(30);
    expect(r.aim().slice(0, 2)).toEqual([0, 0]);
    r.at.y = 1.5; r.at.off = 0.6; r.move(60);
    expect(r.aim().slice(0, 2)).toEqual([0, 1.5]);
    const q = rig();
    q.queue(1, 'life'); q.buttons(1, true); q.aim();
    q.at.x = 0; q.at.y = -2.4; q.at.off = -0.1; q.move(30);
    expect(q.aim().slice(0, 2)).toEqual([0, -2.4]);
  });

  it('is not a burst pressed beside you when your arm passes under a still cursor', () => {
    const r = rig();
    r.at.x = 0; r.at.y = -2.8; r.at.off = 0.3; r.queue(1, 'life'); r.buttons(2, true); r.aim();
    r.at.off = -0.1;
    expect(r.aim().slice(0, 2)).toEqual([0, -2.8]);
    r.move(30);
    expect(near(r)).toBe(true);
  });

  it('is a Self cast until it is made, so the ward is yours and not the friend\'s behind you', () => {
    for (const off of [-0.1, 9]) {
      const w = createWorld(7, 2, { room: 'sanctum', dummies: false }), r = rig(w), b = w.bodies;
      b.x[0] = b.y[0] = b.x[1] = 0; b.y[1] = -2.4;
      r.at.x = 0; r.at.y = -2.4; r.at.off = off;
      r.queue(1, 'shield'); r.key('Space', true);
      for (let t = 0; t < 40; t++) { if (t === 5) r.key('Space', false); step(w, [r.sample(), NO_INPUT]); }
      expect([0, 1].map((s) => w.seats.ward[s] > 0)).toEqual(off < 0 ? [true, false] : [false, true]);
    }
  });

  it('leaves walls, turrets, beams and swings as they are', () => {
    const wall = rig(); wall.at.off = -0.1; wall.queue(1, 'shield'); wall.buttons(1, true);
    expect(wall.aim().slice(0, 2)).toEqual([5, -2]);
    const turret = rig(); turret.at.off = -0.1; turret.queue(2, 'sigil'); turret.w.seats.queue[1] = elementId('fire'); turret.buttons(2);
    expect(turret.aim().slice(0, 2)).toEqual([5, -2]);
    for (const runes of [0, 1]) {
      const hit = rig(); hit.at.off = -0.1; hit.at.body = 9; hit.queue(runes); hit.buttons(2);
      expect(hit.aim().slice(0, 2)).toEqual([5, 0]);
    }
  });
});

it("is on yourself in a lotus with the cursor on its plinth or its flower, and aims a fan from anywhere else", () => {
  const r = rig(), b = r.w.bodies;
  r.w.mode = { ...r.w.mode, possession: { of: () => 0, open: BATTERY.lotus } } as never;
  const off = () => { const [x, y] = r.aim(); return Math.hypot(x, y); };
  r.queue(1);
  r.at.x = b.x[0] + 1.5; r.at.y = b.y[0];
  r.buttons(2, true);
  expect(off()).toBeLessThan(BATTERY.lotus.at);
  r.at.x = 5; r.move(40);
  expect(off()).toBeGreaterThan(BATTERY.lotus.at);
  r.at.off = 0; r.move(80);                   // the flower, drawn over the ground 5 u behind it
  expect(off()).toBeLessThan(BATTERY.lotus.at);
  expect(r.aim()[0]).toBeGreaterThan(0);      // and it goes on facing the cursor
});

it('takes a lamp that is out, its lantern too, and looks past one that burns', () => {
  const w = createWorld(1, 1, { room: 'stag' }), b = w.bodies; for (let t = 0; t < 30; t++) step(w, [NO_INPUT]);
  const i = b.arch.findIndex((a, n) => a === ARCH.lamp && b.kind[n] === KIND.enemy); expect(i).toBeGreaterThan(0);
  expect(uprightOf(w, i)).toBeNull();
  w.stag!.state[17 + glowsNow(w).findIndex((g) => Math.hypot(g.x - b.x[i], g.y - b.y[i]) < 0.1)] = 1; expect(uprightOf(w, i)).not.toBeNull();
});
