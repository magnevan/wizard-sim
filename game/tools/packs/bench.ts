/**
 * The pack bench: one group of enemies against one scripted way of playing, in the foes room with the roads' own numbers (one rune of each
 * element, enemies who hunt, shamans who cast). The wizard can't fall: what a pack takes is counted in healths, so an easy pack and a
 * hopeless one are on one scale. It says how packs differ from each other, never how hard one is for a person.
 */
import {
  ARCH, ARCHETYPES, BTN, CASTING, EL, FOES_MODE, KIND, MAX_SEATS, NO_INPUT, N_EL, PHASE, createWorldWith, giveElement, quantize, spawnEnemy, step, withEnemyMagic,
  type Mode, type PlayerInput, type World,
} from '../../packages/sim/src';
import { wayTo } from '../../packages/sim/src/nav';

/** Who stands where: an archetype, or a caster with its element. */
export type Who = number | readonly [arch: number, el: number];
export interface Pilot {
  /** Whom it goes for: the nearest, those who keep back, or a kind named by `first` (then the nearest); `last` is left for the end. */
  aim: 'nearest' | 'back';
  first?: number;
  last?: number;
  /** What it does with no rune left: strike with the staff, or walk off until `rests` runes are back. */
  dry: 'strike' | 'leave';
  /** Moves: stands where it is, walks a circle and never casts, or keeps its distance. */
  feet: 'stand' | 'circle' | 'keep';
  casts: boolean;
  /** Ticks between one spell and the next choice (8 if left out), and the most elements it mixes: the two that make it as slow as a person. */
  pace?: number;
  mix?: number;
}
export const PILOTS = {
  stands: { aim: 'nearest', dry: 'strike', feet: 'stand', casts: true },
  circles: { aim: 'nearest', dry: 'strike', feet: 'circle', casts: false },
  front: { aim: 'nearest', dry: 'strike', feet: 'keep', casts: true },
  back: { aim: 'back', dry: 'strike', feet: 'keep', casts: true },
  /** As Magne plays, fitted to six fights replayed from his own reports (human.probe.ts). */
  human: { aim: 'nearest', dry: 'leave', feet: 'keep', casts: true, pace: 120, mix: 3 },
  leaves: { aim: 'nearest', dry: 'leave', feet: 'keep', casts: true },
} as const satisfies Record<string, Pilot>;

/** Runes a second: what Magne set on his roads. The game's own is 0.8. */
const REGEN = Number(process.env.REGEN ?? 0.5);
const MODE: Mode = withEnemyMagic({ ...FOES_MODE, setup: () => {}, director: () => {}, regen: () => REGEN, runeMax: (_w, _i, id) => (id === EL.shield ? 4 : id === EL.sigil ? CASTING.bindings : 1) });
/** Those who fight from behind the others. */
const BACK = new Set<number>([ARCH.caster, ARCH.shaman, ARCH.firepot, ARCH.drummer, ARCH.boltcart, ARCH.beekeeper, ARCH.cultPriest, ARCH.necromancer]);
const LONG = 11;
/** The best of what one rune of each can cast, measured (spells.probe.ts): round you, close by, and further than a spray reaches. */
const { fire, cold, lightning, arcane, earth, water } = EL;
const RINGS = [[cold, arcane, water], [fire, arcane], [fire, earth], [fire], [arcane], [earth], [lightning], [cold]];
const FAR = [[fire, lightning, arcane], [cold, arcane, water], [fire, arcane], [cold, earth, water], [fire, earth], [arcane], [cold, earth], [earth], [cold, water]];
const NEAR = [...FAR.slice(0, 5), [fire, lightning], [cold, lightning], [fire], [arcane], [earth], [lightning], [cold]];

export interface Fight { secs: number; won: boolean; lost: number; by: Record<string, number>; held: number; runes: number; walked: number; near: number; kills: [string, number][] }

export function fight(pack: readonly Who[], p: Pilot, seed: number, cap = 75, behind: readonly Who[] = []): Fight {
  const w = createWorldWith(MODE, seed, 1, { room: 'foes', dummies: false }), b = w.bodies, s = w.seats;
  let r = (seed * 2654435761) >>> 0; const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 2 ** 32; };
  b.x[0] = (rnd() - 0.5) * 3; b.y[0] = 4 + (rnd() - 0.5) * 2;
  // those in front 9 to 11 u off, the others 4 u behind them, jittered by the seed: without that every seed gives the same fight
  // (`behind`: on the wizard's other side, as far off as those in front)
  const rows = [pack.filter((q) => !BACK.has(typeof q === 'number' ? q : q[0])), pack.filter((q) => BACK.has(typeof q === 'number' ? q : q[0])), behind];
  rows.forEach((row, k) => row.forEach((q, n) => {
    const arch = typeof q === 'number' ? q : q[0], i = spawnEnemy(w, arch, (n - (row.length - 1) / 2) * 2 + (rnd() - 0.5) * 1.5, (k === 2 ? 14 : -6 - k * 4) + (rnd() - 0.5) * 2, { face: k === 2 ? 0.75 : 0.25 });
    if (typeof q !== 'number') giveElement(w, i, q[1], 1 + rnd());
  }));
  const f: Fight = { secs: cap, won: false, lost: 0, by: {}, held: 0, runes: 0, walked: 0, near: 0, kills: [] };
  const mem = { plan: [] as number[], button: 0, hold: 0, rest: 20, ring: false, leaving: false, side: rnd() < 0.5 ? 1 : -1 };
  let t = 0;
  for (; t < cap * 60; t++) {
    const foes: number[] = [];
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) foes.push(i);
    if (!foes.length) { f.won = true; break; }
    const before = b.hp[0], pools = s.runes.slice(0, N_EL);
    step(w, [pilot(w, p, foes, mem), ...Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT)]);
    f.lost += Math.max(0, before - b.hp[0]); b.hp[0] = b.maxHp[0];
    for (let e = 0; e < N_EL; e++) if (pools[e] - s.runes[e] > 0.5) f.runes++;
    for (const e of w.events) {
      if (e.kind === 'hit' && e.who === 0 && e.amount) { const by = e.by ?? e.src ?? -1, k = by >= MAX_SEATS ? ARCHETYPES[b.arch[by]].id : by === 0 ? 'own' : 'ground'; f.by[k] = (f.by[k] ?? 0) + e.amount / 100; }
      if (e.text === 'dies' && e.who >= MAX_SEATS) f.kills.push([ARCHETYPES[b.arch[e.who]].id, +(t / 60).toFixed(1)]);
    }
    if (b.heldBy[0] >= 0) f.held += 1 / 60;
    f.walked += Math.hypot(b.vx[0], b.vy[0]) / 60;
    for (const i of foes) if (Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 4) f.near += 1 / 60;
  }
  f.secs = t / 60; f.lost /= 100;
  return f;
}

type Mem = { plan: number[]; button: number; hold: number; rest: number; ring: boolean; leaving: boolean; side: number };
function pilot(w: World, p: Pilot, foes: number[], m: Mem): PlayerInput {
  const b = w.bodies, s = w.seats, x = b.x[0], y = b.y[0], off = (i: number) => Math.hypot(b.x[i] - x, b.y[i] - y);
  const near = foes.reduce((a, i) => (off(i) < off(a) ? i : a), foes[0]), close = foes.filter((i) => off(i) < 3.2).length;
  const pick = (of: number[]) => of.reduce((a, i) => (off(i) < off(a) ? i : a), of[0]);
  const wanted = p.first !== undefined ? foes.filter((i) => b.arch[i] === p.first) : p.aim === 'back' ? foes.filter((i) => BACK.has(b.arch[i])) : [];
  const others = p.last !== undefined ? foes.filter((i) => b.arch[i] !== p.last) : foes;
  const t = wanted.length ? pick(wanted) : pick(others.length ? others : foes), d = off(t), has = (e: number) => s.runes[e - 1] >= 1;
  const free = [EL.fire, EL.cold, EL.lightning, EL.arcane, EL.earth, EL.water].filter(has);
  if (p.dry === 'leave' && !m.plan.length && !m.hold) m.leaving = m.leaving ? free.length < 5 : free.length === 0;
  let mx = 0, my = 0, aimAt = t;
  const hugs = wanted.length > 0 || p.dry === 'strike', gap = m.leaving ? 99 : free.length ? 5.5 : hugs ? 1.2 : 5;
  if (p.feet === 'circle') { const a = Math.atan2(y, x) + 0.35 * m.side, k = 9; mx = Math.cos(a) * k - x; my = Math.sin(a) * k - y; }
  else if (p.feet === 'keep') {
    if (d > gap + 1) { const [gx, gy] = wayTo(w, 0, b.x[t], b.y[t]); mx = (gx - x) / d; my = (gy - y) / d; } else if (d < gap - 1) { mx = (x - b.x[t]) / d; my = (y - b.y[t]) / d; } else { mx = (-(b.y[t] - y) / d) * 0.6 * m.side; my = ((b.x[t] - x) / d) * 0.6 * m.side; }
    for (const i of foes) { const e = off(i); if (i !== t && e < 4) { mx += ((x - b.x[i]) / e) * (4 - e) * 0.4; my += ((y - b.y[i]) / e) * (4 - e) * 0.4; } }
    // off the room's edge: round, not into it
    const ex = w.dims.w / 2 - 6, ey = w.dims.h / 2 - 6;
    if (Math.abs(x) > ex) { mx = -Math.sign(x); my += m.side; } if (Math.abs(y) > ey) { my = -Math.sign(y); mx += m.side; }
  }
  let buttons = 0, press0 = 0;
  if (p.casts && !m.leaving) {
    if (m.rest > 0) m.rest--;
    else if (m.plan.length) press0 = m.plan.shift()!;
    else if (m.hold > 0) { buttons = m.button; if (!--m.hold) { m.rest = p.pace ?? 8; } }
    else if (s.phase[0] === PHASE.idle) {
      const n = Math.min(d, off(near));
      m.ring = false;
      if (b.heldBy[0] >= 0) aimAt = b.heldBy[0];
      const best = (list: readonly (readonly number[])[]) => list.find((q) => q.length <= (p.mix ?? 3) && q.every(has));
      const cast = (q: readonly number[], ring: boolean) => { m.plan = [...q]; m.button = ring ? BTN.weapon : BTN.force; m.hold = ring ? 40 : q.includes(EL.earth) ? 40 : 165; m.ring = ring; };
      // a crowd round it: a ring. One in reach: what reaches it. None left: the staff
      const ring = close >= 3 ? best(RINGS) : undefined, long = d < LONG ? best(d < 5 ? NEAR : FAR) : undefined;
      if (ring) cast(ring, true); else if (long) cast(long, false);
      else if (n < 2) { m.plan = []; m.button = BTN.force; m.hold = 2; }
    }
  }
  if (!free.length && off(near) < 2 && p.last === undefined) aimAt = near;
  const l = Math.hypot(mx, my) || 1, ring = m.ring && (buttons || m.hold > 0);
  return quantize({ ...NO_INPUT, buttons, press0, moveX: Math.abs(mx) + Math.abs(my) > 0.05 ? (mx / l) * 127 : 0, moveY: Math.abs(mx) + Math.abs(my) > 0.05 ? (my / l) * 127 : 0, aimX: ring ? 0 : (b.x[aimAt] - x) * 32, aimY: ring ? 0 : (b.y[aimAt] - y) * 32 });
}

/** The mean of several fights that differ in where everybody starts. */
export function many(pack: readonly Who[], p: Pilot, n: number, cap?: number, behind?: readonly Who[]) {
  const all = Array.from({ length: n }, (_, k) => fight(pack, p, 11 + k * 7, cap, behind)), mean = (g: (f: Fight) => number) => all.reduce((a, f) => a + g(f), 0) / n;
  const by: Record<string, number> = {}; for (const f of all) for (const [k, v] of Object.entries(f.by)) by[k] = (by[k] ?? 0) + v / n;
  const lost = mean((f) => f.lost);
  return { lost, sd: Math.sqrt(mean((f) => (f.lost - lost) ** 2)), secs: mean((f) => f.secs), won: mean((f) => +f.won), held: mean((f) => f.held), runes: mean((f) => f.runes), walked: mean((f) => f.walked), near: mean((f) => f.near), by };
}
