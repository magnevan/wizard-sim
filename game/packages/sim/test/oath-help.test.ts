import { beforeAll, describe, expect, it } from 'vitest';
import {
  BTN, EL, MAX_SEATS, NO_INPUT, OATH, OATH_PHASE, T, WARD, aurasOn, createWorld, hashWorld, isHaste, loadRoom, oathNow, oathSite, quantize, restore, selfReaches, snapshot, step, wardsOn,
  type PlayerInput, type World,
} from '../src';
import { setOath } from '../src/oath-king';

beforeAll(async () => { await loadRoom('oath'); });

const her = (w: World): number => oathNow(w)!.yrsa;
const kneeling = (w: World): number => oathNow(w)!.kneels.filter(Boolean).length;
/** A tick with seat 0 kept well and 5 u behind Yrsa, the cursor on her. */
function by(w: World, over: Partial<PlayerInput> = {}): void {
  const b = w.bodies, i = her(w), site = oathSite(w);
  b.x[0] = b.x[i] + 3; b.y[0] = Math.max(b.y[i], site.mid.y + site.r - 6) + 4; b.hp[0] = b.maxHp[0]; b.downed[0] = 0;
  step(w, [quantize({ ...NO_INPUT, aimX: (b.x[i] - b.x[0]) * 32, aimY: (b.y[i] - b.y[0]) * 32, ...over }), NO_INPUT, NO_INPUT, NO_INPUT]);
}
/** The king walks in his ring, with `knights` beside Yrsa. */
function walking(knights: number): World {
  const w = createWorld(11, 1, { room: 'oath', checkpoint: 'king' });
  setOath(w, oathSite(w), knights, true);
  for (let n = 0; n < T(OATH.forms) + 60 && oathNow(w)!.phase !== OATH_PHASE.walks; n++) by(w);
  expect(oathNow(w)!.phase).toBe(OATH_PHASE.walks);
  return w;
}
function self(w: World, ...runes: number[]): void {
  for (const press0 of runes) { by(w, { press0 }); by(w); }
  by(w, { buttons: BTN.self }); for (let n = 0; n < 40; n++) by(w);
}
/** On to the end of the next shove. False: he walked out, or `most` s went by. */
function shove(w: World, most = 40): boolean {
  const n = oathNow(w)!.shoved;
  for (let k = 0; k < T(most); k++) { by(w); const o = oathNow(w)!; if (o.phase !== OATH_PHASE.walks) return false; if (o.shoved > n && !o.shoves) return true; }
  return false;
}

describe('a ward on Yrsa', () => {
  it('takes a shove for them out of its caster\'s Concentration, so that nobody kneels, until it runs dry', () => {
    const w = walking(2), bare = walking(2);
    self(w, EL.shield); expect(wardsOn(w, her(w), WARD.ward).length).toBe(1); expect(wardsOn(w, 0)).toEqual([]);
    expect([shove(w), shove(bare)]).toEqual([true, true]);
    expect([kneeling(w), kneeling(bare)]).toEqual([0, 1]);
    expect(w.seats.conc[0]).toBeLessThan(100 - OATH.warded + 1);
    let held = 1;
    while (held < 9 && shove(w) && !kneeling(w)) held++;
    expect(held).toBeGreaterThan(1); expect(held).toBeLessThan(5);
    expect(wardsOn(w, her(w)).length).toBe(0); expect(oathNow(w)!.kneels).toEqual([false, false, true]);
  });
  it('does so whatever its element', () => {
    const w = walking(1); self(w, EL.shield, EL.fire);
    const k = wardsOn(w, her(w))[0]; expect(k).toBeGreaterThanOrEqual(MAX_SEATS);
    expect(shove(w)).toBe(true); expect(kneeling(w)).toBe(0);
  });
});

describe('Haste on Yrsa', () => {
  it('has her up again before he is back, where he would walk out', () => {
    const bare = walking(0); expect(shove(bare)).toBe(true); expect(shove(bare)).toBe(false); expect(oathNow(bare)!.phase).toBe(OATH_PHASE.through);
    const w = walking(0); expect(shove(w)).toBe(true); expect(kneeling(w)).toBe(1);
    self(w, EL.sigil); expect(aurasOn(w, her(w)).some((k) => isHaste(w, k))).toBe(true);
    expect(shove(w)).toBe(true); expect(oathNow(w)!.shoved).toBe(2);
  });
  it('leaves her kneeling as long as ever once it is over', () => {
    const w = walking(0); self(w, EL.sigil); w.seats.aura.fill(0);
    expect(shove(w)).toBe(true); for (let n = 0; n < T(4); n++) by(w);
    expect(kneeling(w)).toBe(1);
  });
});

describe('what else is meant for Yrsa', () => {
  it('stays on yourself: stone armour, and every buff but Haste', () => {
    for (const runes of [[EL.shield, EL.earth], [EL.sigil, EL.life], [EL.sigil, EL.earth]]) {
      const w = walking(0); for (const press0 of runes) { by(w, { press0 }); by(w); }
      expect(selfReaches(w, 0)).toBeNull(); by(w, { buttons: BTN.self }); for (let n = 0; n < 40; n++) by(w);
      expect(wardsOn(w, her(w)).length + aurasOn(w, her(w)).length).toBe(0); expect(wardsOn(w, 0).length + aurasOn(w, 0).length).toBe(1);
    }
    const w = walking(0); by(w, { press0: EL.shield }); by(w); expect(selfReaches(w, 0)?.on).toBe(her(w));
  });
  it('goes when the round starts over, and is the same again from a snapshot', () => {
    const w = walking(1); self(w, EL.shield); self(w, EL.sigil);
    const s = snapshot(w); for (let n = 0; n < 900; n++) by(w); const h = hashWorld(w);
    restore(w, s); for (let n = 0; n < 900; n++) by(w); expect(hashWorld(w)).toBe(h);
    setOath(w, oathSite(w), 1, false); by(w); by(w); expect(wardsOn(w, her(w)).length + aurasOn(w, her(w)).length).toBe(0);
  });
});
