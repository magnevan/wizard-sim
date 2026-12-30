import { beforeAll, describe, expect, it } from 'vitest';
import {
  ALLY_PICK, BTN, EL, MAX_SEATS, NO_INPUT, OATH, OATH_PHASE, T, WARD, aurasOn, createWorld, dismissShieldAt, hashWorld, isHaste, loadRoom, oathLine, oathNow, oathSite, quantize, restore, selfReaches, snapshot, step, wardsOn,
  type PlayerInput, type World,
} from '../src';
import { setOath } from '../src/oath-king';
import { whoCanPay } from '../src/wards';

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
  it('takes a shove for them out of its caster\'s Concentration, so that nobody kneels, until they can\'t pay for one', () => {
    const w = walking(2), bare = walking(2);
    self(w, EL.shield); expect(wardsOn(w, her(w), WARD.ward).length).toBe(1); expect(wardsOn(w, 0)).toEqual([]);
    expect([shove(w), shove(bare)]).toEqual([true, true]);
    expect([kneeling(w), kneeling(bare)]).toEqual([0, 1]);
    expect(w.seats.conc[0]).toBeLessThan(100 - OATH.warded + 1);
    let held = 1;
    while (held < 9 && shove(w) && !kneeling(w)) held++;
    expect(held).toBeGreaterThan(1); expect(held).toBeLessThan(5);
    expect(wardsOn(w, her(w)).length).toBe(1); expect(oathNow(w)!.kneels).toEqual([false, false, true]);
  });
  it('does so whatever its element', () => {
    const w = walking(1); self(w, EL.shield, EL.fire);
    const k = wardsOn(w, her(w))[0]; expect(k).toBeGreaterThanOrEqual(MAX_SEATS);
    expect(shove(w)).toBe(true); expect(kneeling(w)).toBe(0);
  });
});

describe('he digs in', () => {
  /** s until he walks out, `kept` run every tick; 300 if he never does. */
  const holds = (w: World, kept: () => void): number => { let n = 0; while (n < T(300) && oathNow(w)!.phase === OATH_PHASE.walks) { kept(); by(w); n++; } return n / T(1); };
  it('so that not even four who keep a ward on her hold him for good', () => {
    const w = createWorld(11, 4, { room: 'oath', checkpoint: 'king' }), b = w.bodies, site = oathSite(w); setOath(w, site, 2, true);
    let t = 0, most = 0;
    for (let n = 0; n < T(300) && oathNow(w)!.phase !== OATH_PHASE.through; n++) {
      const i = her(w), walk = oathNow(w)!.phase === OATH_PHASE.walks; if (walk) t++;
      step(w, [0, 1, 2, 3].map((s) => {
        b.x[s] = b.x[i] - 4.5 + s * 3; b.y[s] = Math.max(b.y[i], site.mid.y + site.r - 6) + 4; b.hp[s] = b.maxHp[s]; b.downed[s] = 0;
        const has = wardsOn(w, i).some((k) => w.seats.wardBy[k] === s), loaded = w.seats.queueLen[s] > 0, c = w.clock[0] % 30;
        return quantize({ ...NO_INPUT, aimX: (b.x[i] - b.x[s]) * 32, aimY: (b.y[i] - b.y[s]) * 32, press0: walk && !has && !loaded && c === 0 ? EL.shield : 0, buttons: loaded && c === 10 ? BTN.self : 0 });
      }));
      most = Math.max(most, wardsOn(w, i).length);
    }
    expect(most).toBe(4); expect(t / T(1)).toBeGreaterThan(75); expect(t / T(1)).toBeLessThan(180);
  });
  it('so that not even Haste that never ends does', () => {
    const w = walking(0); self(w, EL.sigil); const k = aurasOn(w, her(w))[0], s = holds(w, () => { w.seats.aura[k] = T(10); });
    expect(s).toBeGreaterThan(35); expect(s).toBeLessThan(150);
  });
  it('and a ward whose caster can\'t pay the whole of a shove leaves it to them', () => {
    const w = walking(2); self(w, EL.shield); expect(shove(w)).toBe(true); expect(kneeling(w)).toBe(0);
    const n = oathNow(w)!.shoved; while (oathNow(w)!.shoved === n || oathNow(w)!.shoves) { w.seats.conc[0] = 30; by(w); }
    expect(kneeling(w)).toBe(1); expect(wardsOn(w, her(w)).length).toBe(1); expect(w.seats.conc[0]).toBeGreaterThan(25);
  });
});

describe('she says so', () => {
  it('once, when a shove has first cost them', () => {
    const w = walking(1), said = (): string | undefined => oathLine(w)?.text; let n = 0, was = '';
    for (let k = 0; k < T(60) && oathNow(w)!.phase === OATH_PHASE.walks; k++) { by(w); const t = said() ?? ''; if (t !== was && t.includes('ward')) { n++; expect(kneeling(w)).toBeGreaterThan(0); } was = t; }
    expect(n).toBe(1);
  });
});

describe('several wards on Yrsa', () => {
  it('leave out the caster who has too little for a share', () => {
    const w = createWorld(1, 3, { room: 'oath', checkpoint: 'king' }), c = w.seats.conc;
    c[0] = 100; c[1] = 20; c[2] = 30;
    expect(whoCanPay(w, [0, 1], 50)).toEqual([0]); expect(whoCanPay(w, [0, 1, 2], 50)).toEqual([0, 2, 1]);
    c[0] = 40; expect(whoCanPay(w, [0, 1, 2], 90)).toEqual([]); expect(whoCanPay(w, [], 50)).toEqual([]);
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
  it('leaves your own stone armour refreshed, though its Binding is taken', () => {
    const w = walking(0), b = w.bodies; for (const press0 of [EL.shield, EL.earth]) { by(w, { press0 }); by(w); }
    by(w, { buttons: BTN.self }); for (let n = 0; n < 340; n++) by(w); // (till the runes are back)
    const k = wardsOn(w, 0)[0]; w.seats.wardHp[k] = 5; self(w, EL.shield, EL.earth);
    expect(w.seats.wardHp[wardsOn(w, 0)[0]]).toBeGreaterThan(5); expect(b.kind[her(w)]).toBeGreaterThan(0);
  });
  it('is not Opening, which is refused with its runes kept; and a dispel cuts short what she wears', () => {
    const w = walking(0); w.seats.conc[0] = 100; self(w, EL.sigil, EL.arcane);
    expect(w.seats.queueLen[0]).toBe(2); expect(aurasOn(w, her(w)).length + aurasOn(w, 0).length).toBe(0);
    const left = (cast: boolean): number => { const v = walking(0); self(v, EL.sigil); if (cast) self(v, EL.arcane); else for (let n = 0; n < 43; n++) by(v); return v.seats.aura[aurasOn(v, her(v))[0]] ?? 0; };
    expect(left(true)).toBeLessThan(left(false) - 30);
  });
  it('is taken back from as far off as it is given', () => {
    const w = walking(0), b = w.bodies, i = her(w); self(w, EL.shield);
    const off = b.r[i] + ALLY_PICK - 0.05; expect(off).toBeGreaterThan(1);
    expect(dismissShieldAt(w, 0, b.x[i] + off + 0.1, b.y[i])).toBe(false); expect(dismissShieldAt(w, 0, b.x[i] + off, b.y[i])).toBe(true);
    expect(wardsOn(w, i).length).toBe(0);
  });
  it('goes when the round starts over', () => {
    const w = walking(1); self(w, EL.shield); self(w, EL.sigil); expect([wardsOn(w, her(w)).length, aurasOn(w, her(w)).length]).toEqual([1, 1]);
    setOath(w, oathSite(w), 1, false); by(w); by(w); expect(wardsOn(w, her(w)).length + aurasOn(w, her(w)).length).toBe(0);
  });
  it('is the same again from a snapshot, over a shove the ward takes and one that Haste gets her up from', () => {
    const w = walking(0); self(w, EL.shield); const s = snapshot(w);
    const on = (): number => { shove(w); w.seats.conc[0] = 0; shove(w); expect(kneeling(w)).toBe(1); self(w, EL.sigil); expect(shove(w)).toBe(true); return hashWorld(w); };
    const h = on(); restore(w, s); expect(on()).toBe(h);
  });
});
