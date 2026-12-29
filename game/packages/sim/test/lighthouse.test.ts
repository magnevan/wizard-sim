// The lighthouse (lighthouse.ts): waves that soak, lightning that throws the wet and stings the dry, and dousing and mending its well, with real inputs.
import { describe, expect, it } from 'vitest';
import { BAY, BTN, EL, EV, ICE_PHASE, IS, LAMP, LAMP_PHASE, LS, MAX_SEATS, N_EL, STORM, KEYED_EL, T, atLamp, byStore, freezeRound, grantRoute, harborStorm, hashWorld, inBox, inLampReach, iceSite, isWet, lampAt, lampPhase, openWater, restore, snapshot, step, thinFrom, underWave, workOf, type World } from '../src';
import { cellAt } from '../src/surfaces';
import { aimAt, cast, goTo, inputs, put, rune } from './ice-play';
import { BY_LAMP, climb, from, gap, harbor } from './harbor-play';

const at = (w: World, i: number, x: number, y: number): void => put(w, i, ...byStore(w, [x, y]));
const idle = (w: World, s: number, each?: () => void): void => { for (let t = 0; t < T(s); t++) { step(w, inputs({})); each?.(); } };
/** `n` wizards at the well, the store calm. */
const atWell = (n = 1): World => { const w = gap(n); for (let i = 0; i < n; i++) at(w, i, BY_LAMP[0] + i * 1.2, BY_LAMP[1]); step(w, inputs({})); return w; };
const useX = (w: World, i = 0): void => { step(w, inputs({ [i]: { buttons: BTN.use } })); step(w, inputs({})); };
/** On the wet rock, the lightning about to come down in `s`. */
const onRock = (x = -52, y = 53, s = 1, n = 1): World => { const w = gap(n); for (let i = 0; i < n; i++) at(w, i, x + i * 2, y); step(w, inputs({})); const st = w.lamp!.state; st[LS.met] = 2; st[LS.next] = T(s); st[LS.aim] = 0; return w; };
/** Seat 0 queues `els` one after the other and holds `button` for `hold` ticks, aimed at (x, y). */
const castAll = (w: World, els: readonly number[], button: number, x: number, y: number, hold: number): void => {
  const n = els.length * 4;
  for (let t = 0; t < n + hold + 30; t++) step(w, inputs({ 0: { ...aimAt(w, 0, x, y), ...(t < n ? (t % 4 ? {} : { press0: els[t / 4] }) : t < n + hold ? { buttons: button } : {}) } }));
};
const dryUp = (w: World): void => { for (let i = 0; i < MAX_SEATS; i++) w.bodies.wet[i] = w.bodies.soak[i] = 0; };

describe('the waves', () => {
  it('soak whoever they reach once each, about half through, and a ward keeps most of it off', () => {
    const w = gap(2);
    at(w, 0, -50, 53); at(w, 1, -48, 53);
    // seat 1 behind a plain Shield
    for (let t = 0; t < 20; t++) step(w, inputs({ 1: t === 0 ? { press0: EL.shield } : t > 1 && t < 10 ? { buttons: BTN.self } : {} }));
    dryUp(w); w.lamp!.waved.fill(0); w.lamp!.state[LS.next] = T(99); w.lamp!.state[LS.met] = 2;
    const rises: number[] = [];
    let was = 0, bare = 0, warded = 0;
    idle(w, STORM.every * 2, () => { const s = w.bodies.soak[0]; if (s > was + 0.1) rises.push(w.clock[0]); was = s; bare ||= s; warded ||= w.bodies.soak[1]; });
    expect(rises.length).toBe(2);
    expect(rises[1] - rises[0]).toBeCloseTo(T(STORM.every), -1);
    expect(bare).toBeCloseTo(0.48, 1);
    expect(warded).toBeGreaterThan(0); expect(warded).toBeLessThan(LAMP.wet);
  });

  it('soak nobody on the dry rise, and nobody behind a wall raised against them', () => {
    const w = gap(2);
    at(w, 0, ...BY_LAMP); at(w, 1, -50, 54);
    step(w, inputs({}));
    const l = w.walls, k = l.type.indexOf(0), [x, y] = byStore(w, [-50, 54]);
    l.type[k] = 1; l.owner[k] = 0; l.hp[k] = l.maxHp[k] = 1e6; l.x1[k] = x - 4; l.y1[k] = y + 0.6; l.x2[k] = x + 2; l.y2[k] = y - 3.4;
    dryUp(w); w.lamp!.waved.fill(0); w.lamp!.state[LS.next] = T(99); w.lamp!.state[LS.met] = 2;
    let under = false;
    idle(w, STORM.every, () => { under ||= underWave(w, w.bodies.x[1], w.bodies.y[1]); });
    expect(under).toBe(true);
    expect([w.bodies.wet[0], w.bodies.wet[1]]).toEqual([0, 0]);
  });
});

describe('the lightning', () => {
  it('never comes down on the dry rise, the steps, the quay or the ice of the store, whoever stands there', () => {
    const w = gap(1), [ox, oy] = byStore(w, [0, 0]), bay = iceSite(w).bay, bad: string[] = [];
    let wet = 0;
    for (let x = -90; x < 20; x++) for (let y = 0; y < 72; y++) if (inLampReach(w, ox + x, oy + y)) { wet++; if (x > -41 || (x < -67 && y < 58) || bay[cellAt(w, ox + x, oy + y)] === 1) bad.push(`${x},${y}`); }
    expect(bad).toEqual([]);
    expect(wet).toBeGreaterThan(250);
    // the places it strikes with nobody there
    for (const [x, y] of LAMP.spots) {
      expect(Array.from({ length: 9 }, (_, i) => x - 4 + i).some((ex) => y - thinFrom(ex) < 5), `${x},${y} by the ice`).toBe(false);
      expect(BAY.land.some(([x0, y0, x1, y1]) => inBox([x0 - 3, y0 - 3, x1 + 3, y1 + 3], x, y)), `${x},${y} by the quay`).toBe(false);
      expect(openWater(w, ox + x, oy + y) || inLampReach(w, ox + x, oy + y), `${x},${y} on the dry top`).toBe(true);
    }
  });

  it('throws the wet back and only stings the dry', () => {
    const run = (wet: boolean): [number, number] => { const w = onRock(-56, 56), b = w.bodies, x = b.x[0]; dryUp(w); if (wet) { b.wet[0] = 1; b.soak[0] = 0.48; } w.lamp!.waved[0] = 1e6; for (let t = 0; t < T(1.02); t++) { w.lamp!.waved[0] = 1e6; step(w, inputs({})); if (!wet) dryUp(w); } const hp = b.hp[0]; idle(w, 0.8); return [b.x[0] - x, 100 - hp]; };
    const [far, hurt] = run(true), [near, sting] = run(false);
    expect(far).toBeGreaterThan(4.5); expect(far).toBeLessThan(6.5);
    expect(hurt).toBeGreaterThan(LAMP.dmg); expect(hurt).toBeLessThan(10);
    expect(Math.abs(near)).toBeLessThan(0.05); expect(sting).toBeCloseTo(LAMP.dmg, 0);
  });

  it('picks the wettest', () => {
    const w = onRock(-56, 56, 1, 4);
    for (let i = 0; i < 4; i++) { w.bodies.wet[i] = 1; w.bodies.soak[i] = [0.3, 0.5, 0.9, 0.4][i]; w.lamp!.waved[i] = 1e6; }
    for (let t = 0; t < T(1.05); t++) { w.lamp!.waved.fill(1e6); step(w, inputs({})); }
    expect(w.lamp!.state[LS.struck]).toBe(3);
  });

  it('throws nobody into the sea, from anywhere on the wet rock', () => {
    const w = gap(1), wet: string[] = [], b = w.bodies;
    for (let x = -64; x <= -41; x += 1.5) for (let y = 44; y <= 66; y += 1.5) {
      const p = byStore(w, [x, y]);
      if (!inLampReach(w, ...p)) continue;
      put(w, 0, ...p); step(w, inputs({}));
      b.hp[0] = 100; b.down[0] = 0; b.wet[0] = b.soak[0] = 1; w.lamp!.hitT[0] = -1e6;
      if (w.ice!.wetT[0] || !inLampReach(w, b.x[0], b.y[0])) continue;
      w.lamp!.state[LS.met] = 2; w.lamp!.state[LS.next] = 2; w.lamp!.state[LS.aim] = 1;
      idle(w, 0.7, () => { if (w.ice!.wetT[0]) wet.push(`${x},${y}`); });
      if (w.lamp!.state[LS.struck] !== 1) wet.push(`${x},${y} not struck`);
    }
    expect([...new Set(wet)]).toEqual([]);
  });

  it('leaves the frozen alone', () => {
    const w = onRock(-54, 55, 1), hold = (): void => { w.bodies.frozen[0] = T(1); w.lamp!.waved[0] = 1e6; };
    hold(); idle(w, 6, hold);
    expect(w.lamp!.state[LS.bolts]).toBeGreaterThan(1);
    expect(w.bodies.hp[0]).toBe(100);
  });

  it('puts nobody down', () => {
    const w = onRock(-54, 55, 0.5);
    w.bodies.hp[0] = 6;
    idle(w, 12, () => expect(w.bodies.downed[0]).toBe(0));
    expect(w.bodies.hp[0]).toBeGreaterThan(0); expect(w.bodies.hp[0]).toBeLessThan(6);
  });
});

describe('the way up', () => {
  it.each([1, 2, 4])('takes %i of them 5 to 7 s dry and up to 14 s wet, and everybody arrives', (n) => {
    const dry = climb(n, 'shielded'), all = [0, 150, 300].map((s) => climb(n, 'careless', s)), mean = all.reduce((m, r) => m + r.longest, 0) / all.length;
    expect(dry.thrown).toBe(0); expect(dry.stung).toBeGreaterThan(0);
    expect(dry.longest).toBeGreaterThan(5); expect(dry.longest).toBeLessThan(7);
    // (one start alone can be lucky: thrown on the way it was going)
    expect(mean).toBeGreaterThan(8);
    expect(all.filter((r) => r.thrown < 1 || r.longest > 14 || r.falls || r.hp < 50)).toEqual([]); expect(dry.falls).toBe(0);
  });
});

describe('the rock', () => {
  // why: issue 773, two pockets among the boulders that held a wizard where the ground looked open; in the world
  it.each([['where your ice meets the rock', -269.3, 117.8], ['by the boat at the top of the steps', -291, 104.5]] as const)('holds nobody %s', (_, x, y) => {
    const held: string[] = [];
    for (const [ux, uy] of [[1, 0], [0.92, 0.38], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]]) {
      const w = gap(1), b = w.bodies, x0 = x + ux * 7, y0 = y + uy * 7;
      if (openWater(w, x0, y0)) freezeRound(w, x0, y0, 1.5);
      freezeRound(w, x + ux * 4, y + uy * 4, 3); put(w, 0, x0, y0);
      for (let t = 0; t < T(3); t++) { w.lamp!.waved[0] = 1e6; step(w, inputs({ 0: goTo(w, 0, x, y) })); dryUp(w); }
      if (Math.hypot(b.x[0] - x, b.y[0] - y) < 1) held.push(`${ux},${uy}`);
    }
    expect(held).toEqual([]);
  });
});

describe('the well', () => {
  it.each([['placed', BTN.area, 6], ['sprayed', BTN.force, 60], ['as a ring', BTN.weapon, 6]] as const)('goes off and is dark once Water reaches it, %s', (_, button, hold) => {
    const w = atWell();
    cast(w, EL.water, button, ...lampAt(w), hold);
    expect([LAMP_PHASE.flash, LAMP_PHASE.dark]).toContain(lampPhase(w));
    idle(w, 2);
    expect(lampPhase(w)).toBe(LAMP_PHASE.dark);
    const n = w.lamp!.state[LS.bolts]; at(w, 0, -52, 54); idle(w, 6);
    expect(w.lamp!.state[LS.bolts]).toBe(n);
  });

  // u from the crystal, as far to each side as its arch is open and a little more, right up to the stone and a few steps off
  const ROW = [-3, -2, -1, 0, 1, 2, 3], FORMS: [string, number[], number, number, number, number, number?][] = [
    ['sprayed', [EL.water], BTN.force, 60, 4, 6.5], ['in a beam', [EL.water, EL.arcane], BTN.force, 60, 4, 9], ['placed', [EL.water], BTN.area, 6, 4, 9], ['placed with Arcane', [EL.water, EL.arcane], BTN.area, 6, 4, 9],
    ['as a burst', [EL.water], BTN.weapon, 6, 4, 5], ['as a ring round you', [EL.water], BTN.area, 6, 4, 4, 2], ['laid as a glyph', [EL.sigil, EL.water], BTN.area, 6, 4, 9],
    ['on a blade', [EL.sigil, EL.water], BTN.weapon, 6, 4, 5],
  ];
  it.each(FORMS)('hears Water from all along the front of its arch, %s', (how, els, button, hold, near, off, wide = 3) => {
    const deaf: string[] = [], w = atWell(), [cx, cy] = lampAt(w);
    for (let id = 1; id <= KEYED_EL; id++) grantRoute(w, id, 4);
    const fresh = snapshot(w);
    for (const dx of ROW) for (const dy of [near, off]) {
      if (Math.abs(dx) > wide) continue; // (a ring from further aside doesn't reach the opening)
      restore(w, fresh);
      put(w, 0, cx + dx, cy + dy);
      castAll(w, els, button, ...(how === 'as a ring round you' ? [w.bodies.x[0], w.bodies.y[0]] as const : [cx, cy] as const), hold);
      if (how === 'on a blade') { expect(lampPhase(w)).toBe(LAMP_PHASE.wild); castAll(w, [], BTN.force, cx, cy, 4); }
      idle(w, 1.5);
      if (lampPhase(w) === LAMP_PHASE.wild) deaf.push(`${dx},${dy}`);
    }
    expect(deaf).toEqual([]);
  });

  it('doesn\'t hear Water that falls short of it', () => {
    const w = atWell(), [cx, cy] = lampAt(w);
    put(w, 0, cx, cy + 10); castAll(w, [EL.water], BTN.force, cx, cy, 30); castAll(w, [EL.water], BTN.area, cx, cy + 6, 6); idle(w, 1);
    expect(lampPhase(w)).toBe(LAMP_PHASE.wild);
  });

  it('is within reach of X all along the front of its arch', () => {
    const w = atWell(), [cx, cy] = lampAt(w);
    for (const dx of ROW) { put(w, 0, cx + dx, cy + 4.5); expect(atLamp(w, 0), `${dx}`).toBe(true); }
  });

  it('only flares under Fire, and throws off whoever puts hands on it', () => {
    const w = atWell();
    cast(w, EL.fire, BTN.area, ...lampAt(w), 6, 12);
    expect(lampPhase(w)).toBe(LAMP_PHASE.wild);
    let flared = false; idle(w, 1, () => { flared ||= w.lamp!.state[LS.flare] > 0; });
    expect(flared).toBe(true);
    at(w, 0, ...BY_LAMP); w.bodies.stun[0] = 0; w.bodies.hp[0] = 100;
    const y = w.bodies.y[0];
    useX(w); idle(w, 1);
    expect(lampPhase(w)).toBe(LAMP_PHASE.wild);
    expect(w.bodies.y[0] - y).toBeGreaterThan(3);
    expect(w.bodies.hp[0]).toBeLessThan(100);
    expect(rune(w, 0, EL.lightning)).toBe(0);
  });

  it('throws one under Bulldoze without knocking them down', () => {
    const floored = (worn: boolean): boolean => {
      const w = atWell(), b = w.bodies;
      if (worn) { w.seats.aura[0] = 6000; w.seats.auraBy[0] = 0; w.seats.auraEls[0 * N_EL + EL.earth - 1] = 1; }
      b.hp[0] = 100; b.stun[0] = b.down[0] = 0; w.lamp!.hitT[0] = -1e6;
      useX(w);
      expect(w.lamp!.hitT[0]).toBeGreaterThan(0);
      return b.down[0] > 0;
    };
    expect(floored(false)).toBe(true); expect(floored(true)).toBe(false);
  });

  it('throws nobody off it into the sea', () => {
    const w = atWell(), wet: string[] = [];
    let threw = 0;
    for (let x = -4; x <= 4; x++) for (let y = 3; y <= 5; y++) {
      put(w, 0, lampAt(w)[0] + x, lampAt(w)[1] + y);
      const b = w.bodies; b.hp[0] = 100; b.stun[0] = b.down[0] = 0; w.lamp!.hitT[0] = -1e6; idle(w, 0.1);
      useX(w); if (w.lamp!.hitT[0] > 0) threw++;
      idle(w, 0.8, () => { if (w.ice!.wetT[0]) wet.push(`${x},${y}`); });
    }
    expect(threw).toBeGreaterThan(20); expect(wet).toEqual([]);
  });

  it('is mended by hands held on it, sooner by two pairs, and slips back without; gives everybody Lightning, the downed too, and the sea eases', () => {
    const w = atWell(2);
    cast(w, EL.water, BTN.area, ...lampAt(w)); idle(w, 2);
    w.bodies.hp[1] = 0; idle(w, 0.2);
    expect(w.bodies.downed[1]).toBe(1);
    let came = 0, told = 0;
    const hold = (n: number): void => { for (let t = 0; t < n; t++) { step(w, inputs({ 0: { buttons: BTN.use }, 1: { buttons: BTN.use } })); for (const e of w.events) { if (e.ev === EV.infuse && e.look === EL.lightning) came++; if (e.ev === EV.mended) { told++; expect(e.hands).toBe(1); } } } };   // (one is down: only the other's hands count)
    hold(T(LAMP.hands) - 2);
    expect(workOf(w, 0)).toMatchObject({ el: EL.lightning }); expect(workOf(w, 1)).toBe(null);
    const had = w.lamp!.state[LS.hands]; idle(w, 0.5);
    expect(w.lamp!.state[LS.hands]).toBe(had - T(0.25)); expect(workOf(w, 0)).toBe(null); expect(came).toBe(0);
    hold(T(0.25) + 2);
    expect(told).toBe(1);
    expect(came).toBe(1);
    expect(lampPhase(w)).toBe(LAMP_PHASE.mended);
    expect([rune(w, 0, EL.lightning), rune(w, 1, EL.lightning), w.bodies.downed[1]]).toEqual([1, 1, 0]);
    expect(harborStorm(w)).toBeCloseTo(1, 3); idle(w, LAMP.eases + 0.1); expect(harborStorm(w)).toBeCloseTo(LAMP.stays, 5);
  });

  it('lets nobody have Lightning before the store is calm', () => {
    const w = harbor(1), st = w.lamp!.state;
    at(w, 0, ...BY_LAMP); w.ice!.state[IS.gust] = T(99);
    cast(w, EL.water, BTN.area, ...lampAt(w));
    expect(w.ice!.state[IS.phase]).toBe(ICE_PHASE.quay);
    expect(st[LS.phase]).toBe(LAMP_PHASE.wild);
  });

  it('falters when nobody thinks of Water, and only then', () => {
    const w = atWell(), when: number[] = [];
    let was = 0;
    idle(w, LAMP.hint + LAMP.again + 1, () => { const f = w.lamp!.state[LS.falter]; if (f > was) when.push(w.clock[0]); was = f; });
    expect(when).toHaveLength(2);
    expect(when[0]).toBeGreaterThan(T(LAMP.hint) - 5);
    expect(lampPhase(w)).toBe(LAMP_PHASE.wild);
  });
});

it('a snapshot in the middle of it plays on the same', () => {
  const w = onRock(-50, 54, 1, 3);
  idle(w, 3);
  const s = snapshot(w); idle(w, 5);
  const then = hashWorld(w);
  restore(w, s); idle(w, 5);
  expect(hashWorld(w)).toBe(then);
  expect(isWet(w, 0)).toBe(true);
  expect(from(w, 0)[0]).toBeGreaterThan(-60);
});
