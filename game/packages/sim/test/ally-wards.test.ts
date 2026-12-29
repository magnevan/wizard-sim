import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import {
  ALLY_WEARERS, ARCH, BTN, EL, MAX_SEATS, N_EL, NO_INPUT, STRUCT, WARD, WARD_CLICK, allyClick, aurasOn, bindingsHeld, createWorld, elementId, hashWorld, hasteOf, lifeHpOf,
  normalHp, quantize, restore, selfReaches, selfTarget, snapshot, spawnAlly, spawnEnemy, step, wardsOn, wearPlace, type PlayerInput, type World,
} from '../src';
import { letAllGo } from '../src/structures';
import { applyHit, type HitOpts } from '../src/hit';

const opts = (over: Partial<HitOpts> = {}): HitOpts => ({ scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0, ...over });
const els = (...es: Element[]): Uint8Array => { const a = new Uint8Array(N_EL); for (const e of es) a[elementId(e) - 1]++; return a; };
/** What a hit on body `on` costs it. */
const hit = (w: World, on: number, ...es: Element[]): number => { const hp = w.bodies.hp[on]; applyHit(w, on, els(...es), 0, opts()); return hp - w.bodies.hp[on]; };

/** Two wizards 8 u apart, and a soldier between them who has nobody to fight. */
function field(): { w: World; him: number } {
  const w = createWorld(1, 2, { dummies: false }), b = w.bodies;
  b.x[0] = -4; b.y[0] = 0; b.x[1] = 4; b.y[1] = 0;
  return { w, him: spawnAlly(w, ARCH.soldier, 0, 0) };
}
/** `n` ticks with seat's cursor on body `on`. */
function act(w: World, seat: number, on: number, over: Partial<PlayerInput> = {}, n = 1): void {
  const b = w.bodies;
  for (let k = 0; k < n; k++) step(w, [0, 1, 2, 3].map((i) => (i === seat ? quantize({ ...NO_INPUT, aimX: (b.x[on] - b.x[seat]) * 32, aimY: (b.y[on] - b.y[seat]) * 32, ...over }) : NO_INPUT)));
}
const load = (w: World, seat: number, on: number, ...runes: Element[]): void => { for (const e of runes) act(w, seat, on, { press0: elementId(e) }); };
/** Seat `seat` casts `runes` with Self, its cursor on `on`. */
function self(w: World, seat: number, on: number, ...runes: Element[]): void {
  load(w, seat, on, ...runes); act(w, seat, on, { buttons: BTN.self }); act(w, seat, on, {}, 40);
}
const twice = (w: World, seat: number, on: number, id: number): void => { act(w, seat, on, { press0: id }); act(w, seat, on); act(w, seat, on, { press0: id }); act(w, seat, on, {}, 3); };

describe('wards on a soldier beside you', () => {
  it('Shield with the cursor on him wards him and not you; hits on him are softened and paid from your Concentration', () => {
    const { w, him } = field(), bare = field();
    self(w, 0, him, 'shield');
    expect([wardsOn(w, him).length, wardsOn(w, 0).length]).toEqual([1, 0]);
    const conc = w.seats.conc[0], got = hit(w, him, 'lightning'), plain = hit(bare.w, bare.him, 'lightning');
    expect(got).toBeCloseTo(plain * (1 - STRUCT.wardSoftens));
    expect(w.seats.conc[0]).toBeLessThan(conc);
  });

  it('a Life ward gives him more health, and it goes with the ward', () => {
    const { w, him } = field(), own = w.bodies.maxHp[him];
    self(w, 0, him, 'shield', 'life'); act(w, 0, him, {}, 60);
    expect(lifeHpOf(w, him)).toBeGreaterThan(0);
    expect(normalHp(w, him)).toBeCloseTo(own);
    w.bodies.hp[him] = w.bodies.maxHp[him];
    twice(w, 0, him, EL.shield); act(w, 0, him, {}, 60);
    expect([wardsOn(w, him).length, lifeHpOf(w, him), w.bodies.maxHp[him], w.bodies.hp[him]]).toEqual([0, 0, own, own]);
  });

  it('stone armour stands round him on your Binding, which its ring or its chip gives back', () => {
    const { w, him } = field();
    for (const end of ['ring', 'chip'] as const) {
      self(w, 0, him, 'shield', 'earth');
      expect(wardsOn(w, him, WARD.stone).length).toBe(1);
      expect(bindingsHeld(w, 0).length).toBe(1);
      const [press0, on] = end === 'chip' ? allyClick(wearPlace(w, him), true) : [10, 0];
      act(w, 0, him, { press0, press1: on + 1 });
      expect([end, wardsOn(w, him).length]).toEqual([end, 0]);
    }
  });

  it('in stone armour he strikes past the slabs that keep his foes off, as well as without', () => {
    const won = (stone: boolean): number => {
      const { w, him } = field(), b = w.bodies;
      if (stone) self(w, 0, him, 'shield', 'earth'); else act(w, 0, him, {}, 42);
      b.x[0] = -25; b.x[1] = 25;
      const foe = spawnEnemy(w, ARCH.swarmer, 3, 0);
      let t = 0;
      while (b.kind[foe] && t < 1800) { act(w, 0, 0); t++; }
      return t;
    };
    expect(won(true)).toBeLessThan(won(false) * 1.15);
  });

  it('a chip ends the one ward it stands for, and every place fits in a click', () => {
    const { w, him } = field(), other = spawnAlly(w, ARCH.soldier, 0, 4);
    self(w, 0, him, 'shield'); self(w, 0, other, 'shield'); self(w, 1, other, 'shield');
    const [press0, on] = allyClick(wearPlace(w, other), false);
    expect(press0).toBe(WARD_CLICK.held);
    act(w, 0, him, { press0, press1: on + 1 });
    expect(wardsOn(w, him).length).toBe(1);
    expect(wardsOn(w, other).map((k) => w.seats.wardBy[k])).toEqual([1]);
    for (const stone of [false, true]) { const [, n] = allyClick(MAX_SEATS + ALLY_WEARERS - 1, stone); expect(quantize({ ...NO_INPUT, press1: n + 1 }).press1).toBe(n + 1); }
  });

  it('his death frees his place, and whoever takes his slot after him wears nothing', () => {
    const { w, him } = field();
    self(w, 0, him, 'shield', 'fire'); self(w, 0, him, 'sigil');
    w.bodies.hp[him] = 0.01; hit(w, him, 'lightning', 'lightning', 'lightning'); act(w, 0, 0, {}, 2);
    expect(wearPlace(w, him)).toBe(-1);
    expect(bindingsHeld(w, 0).length).toBe(0);
    const next = spawnAlly(w, ARCH.soldier, 0, 0);
    expect([wardsOn(w, next).length, aurasOn(w, next).length]).toEqual([0, 0]);
  });

  it(`${ALLY_WEARERS} soldiers can wear something at once; a ward aimed at one more is yours`, () => {
    const { w, him } = field(), more = Array.from({ length: ALLY_WEARERS }, (_, k) => spawnAlly(w, ARCH.soldier, -9 + 3 * k, 6));
    for (const i of [him, ...more]) if (wearPlace(w, i) < 0) { act(w, 0, i, {}, 1); if (selfTarget(w, 0) === i) { w.seats.runes.fill(9); w.seats.conc[0] = 100; self(w, 0, i, 'shield'); } }
    expect([him, ...more].filter((i) => wardsOn(w, i).length).length).toBe(ALLY_WEARERS);
    act(w, 0, more[ALLY_WEARERS - 1]);
    expect(selfTarget(w, 0)).toBe(0);
  });
});

describe('Sigil buffs on a soldier beside you', () => {
  it('Regeneration heals him, and each holds your Binding until you take it back', () => {
    const { w, him } = field();
    self(w, 0, him, 'sigil', 'life');
    expect([aurasOn(w, him).length, aurasOn(w, 0).length, bindingsHeld(w, 0).length]).toEqual([1, 0, 1]);
    const hp = w.bodies.hp[him] = 50;
    act(w, 0, him, {}, 60);
    expect(w.bodies.hp[him]).toBeGreaterThan(hp);
    twice(w, 0, him, EL.sigil);
    expect([aurasOn(w, him).length, bindingsHeld(w, 0).length]).toEqual([0, 0]);
  });

  it('with Haste he walks and strikes faster', () => {
    const fight = (haste: boolean): { x: number; dealt: number } => {
      const { w, him } = field(), foe = spawnEnemy(w, ARCH.brute, 0, 7);
      if (haste) self(w, 0, him, 'sigil'); else act(w, 0, him, {}, 42);
      expect(hasteOf(w, him) > 1).toBe(haste);
      w.bodies.x[him] = 0; w.bodies.y[him] = 0; w.bodies.x[foe] = 0; w.bodies.y[foe] = 8; w.bodies.stun[foe] = 9999;
      act(w, 0, 0, {}, 40);
      const x = w.bodies.y[him], hp = w.bodies.hp[foe];
      act(w, 0, 0, {}, 420);
      return { x, dealt: hp - w.bodies.hp[foe] };
    };
    const plain = fight(false), quick = fight(true);
    expect(quick.x).toBeGreaterThan(plain.x * 1.15);
    expect(quick.dealt).toBeGreaterThan(plain.dealt * 1.15);
  });

  it('Opening is refused, and keeps its runes', () => {
    const { w, him } = field();
    load(w, 0, him, 'sigil', 'arcane'); act(w, 0, him, { buttons: BTN.self });
    expect(w.events.some((e) => e.kind === 'dry' && e.text === 'runeless')).toBe(true);
    act(w, 0, him, {}, 40);
    expect([w.seats.queueLen[0], aurasOn(w, him).length, aurasOn(w, 0).length]).toEqual([2, 0, 0]);
  });
});

describe('whom a Self cast lands on', () => {
  it('a wizard under the cursor wins over a soldier, and so do you', () => {
    const { w, him } = field(), b = w.bodies;
    b.x[1] = 0.8; b.y[1] = 0;
    load(w, 0, him, 'shield');
    expect(selfTarget(w, 0)).toBe(1);
    b.x[1] = 9;
    act(w, 0, him);
    expect(selfReaches(w, 0)!.on).toBe(him);
    b.x[him] = b.x[0] + 0.3;
    act(w, 0, him);
    expect(selfReaches(w, 0)).toBe(null);
  });

  it('nobody who only stands by or can\'t be hurt', () => {
    for (const arch of [ARCH.patient, ARCH.sergeant, ARCH.ox, ARCH.bystander, ARCH.guide]) {
      const { w, him } = field();
      w.bodies.kind[him] = 0;
      const who = spawnAlly(w, arch, 0, 0);
      load(w, 0, who, 'shield');
      expect([arch, selfTarget(w, 0)]).toEqual([arch, 0]);
    }
  });

  it('plain elements stay on you: Life heals you, not him', () => {
    const { w, him } = field();
    load(w, 0, him, 'life');
    expect(selfReaches(w, 0)).toBe(null);
  });
});

it('a snapshot keeps what soldiers wear', () => {
  const { w, him } = field();
  self(w, 0, him, 'shield', 'cold'); self(w, 1, him, 'sigil');
  const at = snapshot(w), on = (): number => { act(w, 0, him, {}, 90); return hashWorld(w); };
  const first = on();
  restore(w, at);
  expect(on()).toBe(first);
  expect(wardsOn(w, him).length).toBe(1);
});

describe('what the review of soldiers wearing wards found', () => {
  it('an Opening pressed on yourself stays yours when a soldier comes under the cursor before it goes off', () => {
    const { w, him } = field();
    load(w, 0, 0, 'sigil', 'arcane'); act(w, 0, 0, { buttons: BTN.self }); act(w, 0, him, {}, 40);
    expect([aurasOn(w, him).length, aurasOn(w, 0).length]).toEqual([0, 1]);
  });

  it('a dispel passes over a soldier who wears nothing, and cuts short what one wears', () => {
    /** The ticks left of what `on` wears after seat 0 casts Haste on them and then `runes` at the soldier. */
    const left = (onHim: boolean, ...runes: Element[]): number => {
      const { w, him } = field(), on = onHim ? him : 0;
      self(w, 0, on, 'sigil');
      if (runes.length) self(w, 0, him, ...runes); else act(w, 0, him, {}, 42);
      return aurasOn(w, on).reduce((n, k) => n + w.seats.aura[k], 0);
    };
    for (const onHim of [false, true]) expect(left(onHim, 'arcane')).toBeLessThan(left(onHim) - 30);
  });

  it('what a wizard gave a soldier goes when that wizard has slept, and what another gave him stays', () => {
    const { w, him } = field();
    self(w, 0, him, 'shield', 'earth'); self(w, 0, him, 'sigil'); self(w, 1, him, 'shield');
    letAllGo(w, 0);
    expect([wardsOn(w, him).map((k) => w.seats.wardBy[k]), aurasOn(w, him).length]).toEqual([[1], 0]);
  });
});
