import { beforeAll, describe, expect, it } from 'vitest';
import { BTN, EL, createWorld, elementId, loadRoom, step, type World } from '../src/index';
import { NO_INPUT } from '../src/input';
import { cellAt, floorDisc } from '../src/surfaces';
import { clipRay, wallAt } from '../src/walls';

// Survive's river: at y -10 its banks are open, x 9 to 19; the bridge crosses it at y -3, between two parapets
const BANK = 6, FAR = 22, Y = -10, MID = 14, BRIDGE = -3;
let w: World;
beforeAll(async () => { await loadRoom('crossing'); });
const fresh = () => { w = createWorld(3, 1, { room: 'crossing' }); return w; };

describe('low water', () => {
  it('lets a shot over and stops feet', () => {
    fresh();
    expect(clipRay(w, BANK, Y, 1, 0, FAR - BANK)[1]).toBe(-1);
    const [d, hit] = clipRay(w, BANK, Y, 1, 0, FAR - BANK, -1, true);
    expect(hit).not.toBe(-1); expect(d).toBeLessThan(MID - BANK);
    expect(wallAt(w, BANK + d, Y, 0.3)).toBe(-1);
    expect(wallAt(w, BANK + d, Y, 0.3, -1, true)).not.toBe(-1);
  });
  it('keeps a wizard who walks at it on the bank', () => {
    fresh();
    w.bodies.x[0] = BANK; w.bodies.y[0] = Y;
    for (let k = 0; k < 240; k++) step(w, [{ ...NO_INPUT, moveX: 127, moveY: 0 }]);
    expect(w.bodies.x[0]).toBeGreaterThan(BANK); expect(w.bodies.x[0]).toBeLessThan(MID - 2);
  });
  it('takes nobody who blinks at it', () => {
    fresh();
    w.bodies.x[0] = BANK; w.bodies.y[0] = Y;
    const aim = { aimX: (MID - BANK) * 32, aimY: 0 };
    step(w, [{ ...NO_INPUT, ...aim, press0: elementId('shield') }]);
    let went = false;
    for (let k = 0; k < 60; k++) { step(w, [{ ...NO_INPUT, ...aim, buttons: k > 2 && k < 40 ? BTN.force : 0 }]); went ||= w.events.some((e) => e.kind === 'blink'); }
    expect(went).toBe(true);
    expect(w.terrain.water[cellAt(w, w.bodies.x[0], w.bodies.y[0])]).toBe(0);
  });
  it("leaves the bridge's parapets as cover", () => {
    fresh();
    expect(clipRay(w, MID, BRIDGE, 0, -1, 8)[1]).not.toBe(-1);
    expect(clipRay(w, MID, BRIDGE, 0, 1, 8)[1]).not.toBe(-1);
    expect(w.terrain.low.some((v) => v === 1)).toBe(true);
    for (let k = 0; k < w.terrain.n; k++) if (w.terrain.low[k]) expect(k).toBeLessThan(w.def.rock.length);
  });
  it('is walled where it meets other ground nobody walks, so a shot over it stops there', () => {
    fresh();
    const t = w.def.terrain, gw = t[0].length;
    let far = 0;
    for (let y = 1; y < t.length; y++) for (let x = 1; x < gw; x++) {
      const here = t[y][x], px = x * 0.5 - w.dims.w / 2, py = y * 0.5 - w.dims.h / 2;
      if ((here === '~' && t[y][x - 1] === '#') || (here === '#' && t[y][x - 1] === '~')) { far++; expect(wallAt(w, px, py + 0.25, 0)).not.toBe(-1); }
      if ((here === '~' && t[y - 1][x] === '#') || (here === '#' && t[y - 1][x] === '~')) { far++; expect(wallAt(w, px + 0.25, py, 0)).not.toBe(-1); }
    }
    expect(far).toBeGreaterThan(0);
  });
  it('takes no fire, ice or puddle', () => {
    fresh();
    floorDisc(w, MID, Y, 1, EL.fire); floorDisc(w, BANK, Y, 1, EL.fire);
    expect(w.surf.kind[cellAt(w, MID, Y)]).toBe(0); expect(w.surf.kind[cellAt(w, BANK, Y)]).not.toBe(0);
  });
});
