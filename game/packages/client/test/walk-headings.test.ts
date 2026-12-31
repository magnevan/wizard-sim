/**
 * A mouse player's inputs while they only walk or stand: a rounded heading, which a friend's page guesses right far more often than
 * the exact cursor. The view follows the wizard with a lag, as the game's camera does, so a still hand's cursor drifts
 * over the ground. why: code/2026-12-28-a-walk-is-a-heading
 */
import { expect, it, vi } from 'vitest';
import { AIM_UNIT, ARM, BTN, HOLD, LAKE, NIGHT_PHASE, PHASE, armNow, createWorld, hashWorld, loadRoom, step, trapBy, type PlayerInput, type World } from '@wizard-sim/sim';
import { LoopbackHub, RollbackSession } from '@wizard-sim/net';
import { KeyboardMouse } from '../src/input';

/** A page's mouse over world `w`: px 0, 0 is the middle of the view, 40 px a unit. */
function mouse(w: World, seat: number, under: () => number = () => -1) {
  vi.stubGlobal('addEventListener', () => {});
  const ears: Record<string, (e: unknown) => void> = {}, cam = { x: w.bodies.x[seat], y: w.bodies.y[seat] };
  const camera = { screenToWorld: (x: number, y: number) => ({ x: cam.x + x / 40, y: cam.y + y / 40 }), bodyUnder: under, offBody: () => 9 };
  const km = new KeyboardMouse({ addEventListener: (t: string, f: (e: unknown) => void) => { ears[t] = f; } } as unknown as HTMLElement, camera as never);
  const at = { buttons: 0, shiftKey: false, clientX: 0, clientY: 0, timeStamp: 0 };
  return {
    to(x: number, y: number) { at.clientX = x; at.clientY = y; ears.pointermove(at); },
    press(buttons: number) { ears.pointerdown({ ...at, buttons }); },
    letGo() { (km as unknown as { sync(e: unknown): void }).sync({ ...at, buttons: 0 }); },
    use() { (km as unknown as { tapUse: boolean }).tapUse = true; },
    rune(id: number) { (km as unknown as { presses: number[] }).presses.push(id); },
    letGoOfCast() { (km as unknown as { sync(e: unknown): void }).sync({ ...at, buttons: 1 }); },
    sample(): PlayerInput { cam.x += (w.bodies.x[seat] - cam.x) * 0.1; cam.y += (w.bodies.y[seat] - cam.y) * 0.1; return km.sample(w, seat); },
  };
}

it('while only walking or standing the input is one of 128 headings, and the exact aim is back on the tick a button goes down until its cast is off', () => {
  const w = createWorld(3, 1, { room: 'sanctum' }), m = mouse(w, 0);
  m.to(203, 91); m.press(1);
  let i = m.sample();
  for (let k = 0; k < 20; k++) i = m.sample();
  const turn = (Math.atan2(i.aimY, i.aimX) / (2 * Math.PI)) * 128;
  expect(Math.abs(turn - Math.round(turn))).toBeLessThan(0.2); // (whole aim units round it a little)
  expect(Math.hypot(i.aimX, i.aimY)).toBeCloseTo(128, 0);
  expect(Math.atan2(i.moveY, i.moveX)).toBeCloseTo(Math.atan2(i.aimY, i.aimX), 1);
  const exact = [Math.round((203 / 40) * 32), Math.round((91 / 40) * 32)];
  m.press(3);
  i = m.sample();
  expect([i.buttons, i.aimX, i.aimY]).toEqual([BTN.force, ...exact]);
  m.letGoOfCast();
  for (let k = 0; k < 12; k++) { i = m.sample(); expect([i.buttons, i.aimX, i.aimY]).toEqual([0, ...exact]); }
  w.seats.phase[0] = PHASE.windup;
  for (let k = 0; k < 20; k++) i = m.sample();
  expect([i.aimX, i.aimY]).toEqual(exact);
  w.seats.phase[0] = PHASE.idle;
  expect(Math.hypot(m.sample().aimX, m.sample().aimY)).toBeCloseTo(128, 0);
  m.letGo(); // standing, it is where you look
  i = m.sample();
  expect([i.moveX, i.moveY, Math.round(Math.hypot(i.aimX, i.aimY))]).toEqual([0, 0, 128]);
  m.rune(1); // a rune's key can dismiss what the cursor is on
  i = m.sample();
  expect(i.press0).toBeGreaterThan(0);
  expect([i.aimX, i.aimY]).toEqual(exact);
  expect(Math.round(Math.hypot(m.sample().aimX, m.sample().aimY))).toBe(128);
});

it('a cast is aimed where the cursor was as its button went up, not where it has got to by the tick', () => {
  const w = createWorld(3, 1, { room: 'sanctum' }), m = mouse(w, 0);
  m.to(200, 0); m.press(2); m.sample();
  m.letGo(); m.to(0, 200);
  let i = m.sample();
  expect([i.buttons, i.aimX, i.aimY]).toEqual([0, 160, 0]);
  i = m.sample();
  expect([i.aimX, i.aimY]).toEqual([0, 160]);
});

it('beside a camp the cursor itself goes out while something set is near enough to take up by pointing, and X takes it', async () => {
  await loadRoom('trip4');
  const w = createWorld(3, 1, { room: 'trip4' }), m = mouse(w, 0), n = w.night!, b = w.bodies;
  n.state[0] = NIGHT_PHASE.lit; n.at[0] = b.x[0]; n.at[1] = b.y[0] - 6;
  n.trap[0] = HOLD.snare; n.trapAt[0] = b.x[0] + 7; n.trapAt[1] = b.y[0];
  const go = (): void => step(w, [m.sample()]);
  m.to(-120, 0); for (let k = 0; k < 30; k++) go();
  expect(trapBy(w, 0)).toBe(-1);
  m.to(280, 0); for (let k = 0; k < 30; k++) go();
  expect(trapBy(w, 0)).toBe(0);
  m.use(); go();
  expect([n.trap[0], n.hold[0]]).toEqual([HOLD.none, HOLD.snare]);
  n.hold[0] = HOLD.none; n.trap[0] = HOLD.snare; n.trapAt[0] = b.x[0] + 20; // (out of reach: a heading again)
  let i = m.sample(); for (let k = 0; k < 20; k++) i = m.sample();
  expect(Math.round(Math.hypot(i.aimX, i.aimY))).toBe(128);
});

it('at a lake\'s arm the cursor itself goes out, and the arm points at it', async () => {
  await loadRoom('lake');
  const w = createWorld(3, 1, { room: 'lake', checkpoint: 'calm' }), b = w.bodies;
  b.x[0] = LAKE.square.x + 0.6; b.y[0] = LAKE.square.y + 1.2;
  const m = mouse(w, 0);
  m.to(400, 130);
  let i = m.sample();
  for (let k = 0; k < 90; k++) { i = m.sample(); step(w, [i]); }
  expect(Math.hypot(i.aimX, i.aimY)).toBeGreaterThan(200);
  const at = armNow(w, ARM.well), want = Math.atan2(b.y[0] + i.aimY * AIM_UNIT - at.y, b.x[0] + i.aimX * AIM_UNIT - at.x) / (2 * Math.PI);
  expect(at.held).toBe(true);
  expect(at.a).toBeCloseTo(want, 2);
});

it('standing or walking with the cursor on a body, you face its feet and walk to the ground under the cursor', () => {
  const w = createWorld(3, 2, { room: 'sanctum' }), m = mouse(w, 0, () => 1), b = w.bodies;
  b.x[1] = b.x[0] + 2; b.y[1] = b.y[0];
  m.to(80, -80); // its head, with the ground 2 u behind it up the screen
  let i = m.sample();
  for (let k = 0; k < 20; k++) i = m.sample();
  expect([i.moveX, i.moveY, i.aimX, i.aimY]).toEqual([0, 0, 128, 0]);
  m.press(1);
  i = m.sample();
  expect([i.aimX, i.aimY]).toEqual([128, 0]);
  expect(Math.atan2(i.moveY, i.moveX)).toBeCloseTo(-Math.PI / 4, 1);
});

it.each([[90, 0.12], [240, 0.08]])('a friend\'s page guesses a walker who turns every %i ticks with a still hand between', (every, most) => {
  const hub = new LoopbackHub(2, { latency: 6, jitter: 3, seed: 9 }), seats = [0, 1];
  const pages = seats.map((s) => {
    const w = createWorld(3, 2, { room: 'sanctum' }), m = mouse(w, s);
    return { x: new RollbackSession(w, hub.endpoint(s), seats, 2, false), m };
  });
  for (let f = 0; f < 5000 && pages.some((p) => p.x.tick < 1200); f++) {
    pages.forEach(({ x, m }, p) => {
      x.poll();
      while (x.tick < 1200 && x.nextScheduled <= x.tick + x.delay) {
        const leg = Math.floor(x.nextScheduled / every) + p, a = leg * 2.3;
        m.to(Math.cos(a) * 170, Math.sin(a) * 170);
        if (x.nextScheduled < 5) m.press(1);
        x.pushLocal(m.sample());
      }
      if (f % 2 === 0) x.flush();
      if (x.tick < 1200) x.advance(1);
    });
    hub.tick();
  }
  for (let k = 0; k < 60; k++) { pages.forEach(({ x }) => { x.poll(); x.flush(); x.advance(0); }); hub.tick(); }
  const [a, b] = pages.map((p) => p.x), wrong = (a.guesses.wrong + b.guesses.wrong) / (a.guesses.checked + b.guesses.checked);
  expect(a.guesses.checked).toBeGreaterThan(800);
  expect(wrong).toBeLessThan(most);
  expect(hashWorld(a.world)).toBe(hashWorld(b.world));
});
