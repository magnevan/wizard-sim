/**
 * The pack bench: one group of enemies against one scripted way of playing, in the foes room with the roads' own numbers (one rune of each
 * element, enemies who hunt, shamans who cast). `person` plays nearest to a person: it wards, heals and can fall. The other wizards only
 * attack and can't fall: what a pack takes from them is counted in healths, so an easy pack and a hopeless one are on one scale.
 */
import {
  ARCH, ARCHETYPES, BTN, CASTING, EL, FOES_MODE, KIND, MAX_SEATS, NO_INPUT, N_EL, PHASE, PODS, TERRAIN, WALL, createWorldWith, giveElement, quantize, spawnEnemy, step, withEnemyMagic,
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
  /** Moves: stands where it is, walks a circle and never casts, keeps its distance, or first gets out past those on its right, then keeps its distance. */
  feet: 'stand' | 'circle' | 'keep' | 'push';
  /** How far it keeps from the one it goes for, u (5.5 if left out). */
  gap?: number;
  /** Drops a burst on two or more who stand close together (aimed where they will be when it goes off). */
  bursts?: boolean;
  casts: boolean;
  /** Ticks between one spell and the next choice (8 if left out), and the most elements it mixes: the two that make it as slow as a person. */
  pace?: number;
  mix?: number;
  /** While more are to come and no more than this many enemies stand, it casts one rune at a time and only with more than three ready, to have them for whoever comes next. */
  saves?: number;
  /** While more are to come and no more than this many stand, it keeps away until its runes and its health are back, and only then goes on. */
  lingers?: number;
  /** Under this share of its health it puts a ward on, and from then on keeps one up while it has the Concentration; and under this share it heals itself. */
  wards?: number;
  heals?: number;
  /** Under this share of a standing friend's health it holds a Life beam at them. */
  mends?: number;
  /** Can fall: its health isn't put back, and the fight ends with it. */
  falls?: boolean;
  /** Casts Water on whoever is dry and Cold on whoever is wet while it has them, and its other spells only when it hasn't. */
  chills?: boolean;
}
const PERSON = { aim: 'nearest', dry: 'leave', feet: 'keep', casts: true, pace: 90, mix: 3, bursts: true, wards: 0.6, heals: 0.6, falls: true } as const satisfies Pilot;
export const PILOTS = {
  stands: { aim: 'nearest', dry: 'strike', feet: 'stand', casts: true },
  circles: { aim: 'nearest', dry: 'strike', feet: 'circle', casts: false },
  front: { aim: 'nearest', dry: 'strike', feet: 'keep', casts: true },
  back: { aim: 'back', dry: 'strike', feet: 'keep', casts: true },
  /** Only attacks, at Magne's pace, fitted to six fights replayed from his own reports (human.probe.ts). */
  human: { aim: 'nearest', dry: 'leave', feet: 'keep', casts: true, pace: 120, mix: 3 },
  /** The nearest to Magne: habits read from his replayed fights (docs/explorations/2026-12-28-a-script-closer-to-the-user.md). */
  person: PERSON,
  /** The same without the ward, to see what that alone does. */
  bare: { aim: 'nearest', dry: 'leave', feet: 'keep', casts: true, pace: 90, mix: 3, bursts: true, heals: 0.6, falls: true },
  /** `person` with another plan (plans.probe.ts): stands its ground, keeps far off, goes for those at the back from afar or close up, runs through to one side. */
  stand: { ...PERSON, feet: 'stand' },
  kite: { ...PERSON, gap: 9 },
  snipe: { ...PERSON, aim: 'back' },
  dive: { ...PERSON, aim: 'back', gap: 2.5 },
  /** Two roles for a pair (party.probe.ts): stays among the nearest enemies, and stays well off them and mends its friend. */
  line: { ...PERSON, gap: 2 },
  aid: { ...PERSON, gap: 9, mends: 0.7 },
  chills: { ...PERSON, chills: true },
  breakout: { ...PERSON, feet: 'push' },
  /** `person`, sparing with its runes until the last wave is here, or keeping away from the last three of a wave to recover (waves.probe.ts). */
  saver: { ...PERSON, saves: 6 },
  lingerer: { ...PERSON, lingers: 3 },
  /** `human`, and it drops bursts on groups; `holds` stands its ground and `pushes` breaks out to one side. */
  bursts: { aim: 'nearest', dry: 'leave', feet: 'keep', casts: true, pace: 120, mix: 3, bursts: true },
  holds: { aim: 'nearest', dry: 'strike', feet: 'stand', casts: true, pace: 120, mix: 3, bursts: true },
  pushes: { aim: 'nearest', dry: 'leave', feet: 'push', casts: true, pace: 120, mix: 3, bursts: true },
  /** Drops its bursts on those at the back first. */
  snipes: { aim: 'back', dry: 'leave', feet: 'keep', casts: true, pace: 120, mix: 3, bursts: true },
  leaves: { aim: 'nearest', dry: 'leave', feet: 'keep', casts: true },
} as const satisfies Record<string, Pilot>;

/** Runes a second. */
const REGEN = Number(process.env.REGEN ?? 0.5);
const MODE: Mode = withEnemyMagic({ ...FOES_MODE, setup: () => {}, director: () => {}, regen: () => REGEN, runeMax: (_w, _i, id) => (id === EL.shield ? 4 : id === EL.sigil ? CASTING.bindings : 1) });
/** The pods each rootwalker drops; PODS=0 for none. */
const PODDED = Number(process.env.PODS ?? PODS.each);
/** Those who fight from behind the others. */
const BACK = new Set<number>([ARCH.caster, ARCH.shaman, ARCH.firepot, ARCH.drummer, ARCH.boltcart, ARCH.beekeeper, ARCH.cultPriest, ARCH.necromancer]);
const LONG = 11;
/** The best of what one rune of each can cast, measured (spells.probe.ts): round you, close by, and further than a spray reaches. */
const { fire, cold, lightning, arcane, earth, water } = EL;
const RINGS = [[cold, arcane, water], [fire, arcane], [fire, earth], [fire], [arcane], [earth], [lightning], [cold]];
const FAR = [[fire, lightning, arcane], [cold, arcane, water], [fire, arcane], [cold, earth, water], [fire, earth], [arcane], [cold, earth], [earth], [cold, water]];
const NEAR = [...FAR.slice(0, 5), [fire, lightning], [cold, lightning], [fire], [arcane], [earth], [lightning], [cold]];

/** Bursts dropped at a spot: how far they reach, how long they take to go off, and how far off the wizard drops one (u, s, u). */
const DROP = { r: 2.4, late: 0.75, far: 13 };
const DROPS = [[fire, arcane, earth], [cold, earth, water], [fire, arcane], [fire, earth], [cold, arcane, earth], [cold, earth], [earth, water], [earth], [arcane], [cold]];

/** Where everybody stands: who by who from the wizard in the middle, and rock walls that are there from the start. */
export interface Ground { spots: (n: number, of: number, back: boolean, rnd: () => number) => readonly [number, number]; walls?: readonly (readonly [number, number, number, number])[]; /** Those who come later, each group from its own spots. */ later?: readonly Later[] }
/** They come when at most `left` of those before still stand, or `at` s after the fight began, whichever is first; with neither, once all are beaten. */
export interface Later { who: readonly Who[]; spots: Ground['spots']; left?: number; at?: number }

export interface Fight { secs: number; won: boolean; lost: number; by: Record<string, number>; held: number; runes: number; walked: number; near: number; kills: [string, number][]; most: number; /** It fell, and how much it healed (healths). */ fell: boolean; healed: number }

export function fight(pack: readonly Who[], p: Pilot, seed: number, cap = 75, behind: readonly Who[] = [], ground?: Ground, camera?: (w: World) => { tick: (w: World, aim: readonly [number, number], lost: number) => void }, /** Plays instead of the pilot: a wizard that thinks ahead (tools/wizard/mind.ts), given the world and how to make another like it. */ thinks?: (w: World, fresh: () => World) => { next: () => PlayerInput }): Fight {
  const fresh = () => createWorldWith(MODE, seed, 1, { room: 'foes', dummies: false }), w = fresh(), b = w.bodies, s = w.seats;
  let r = (seed * 2654435761) >>> 0; const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 2 ** 32; };
  b.x[0] = (rnd() - 0.5) * 3; b.y[0] = 4 + (rnd() - 0.5) * 2;
  // those in front 9 to 11 u off, the others 4 u behind them, jittered by the seed: without that every seed gives the same fight
  // (`behind`: on the wizard's other side, as far off as those in front)
  const rows = [pack.filter((q) => !BACK.has(typeof q === 'number' ? q : q[0])), pack.filter((q) => BACK.has(typeof q === 'number' ? q : q[0])), behind];
  const enter = (who: readonly Who[], spots: Ground['spots']) => who.forEach((q, n) => { const arch = typeof q === 'number' ? q : q[0], [x, y] = spots(n, who.length, BACK.has(arch), rnd), i = spawnEnemy(w, arch, x, y, { face: Math.atan2(-y, -x) / 2 / Math.PI, pods: PODDED }); if (typeof q !== 'number') giveElement(w, i, q[1], 1 + rnd()); });
  const later = [...ground?.later ?? []];
  if (ground) {
    b.x[0] = (rnd() - 0.5); b.y[0] = (rnd() - 0.5); w.enc.state[1] = 2;
    enter(pack, ground.spots);
    ground.walls?.forEach((s, k) => { const wl = w.walls; wl.type[k] = WALL.rock; [wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]] = s; wl.hp[k] = wl.maxHp[k] = 1; wl.owner[k] = TERRAIN; });
  } else rows.forEach((row, k) => row.forEach((q, n) => {
    const arch = typeof q === 'number' ? q : q[0], i = spawnEnemy(w, arch, (n - (row.length - 1) / 2) * 2 + (rnd() - 0.5) * 1.5, (k === 2 ? 14 : -6 - k * 4) + (rnd() - 0.5) * 2, { face: k === 2 ? 0.75 : 0.25, pods: PODDED });
    if (typeof q !== 'number') giveElement(w, i, q[1], 1 + rnd());
  }));
  const f: Fight = { secs: cap, won: false, lost: 0, by: {}, held: 0, runes: 0, walked: 0, near: 0, kills: [], most: 0, fell: false, healed: 0 };
  const mem = newMem(rnd() < 0.5 ? 1 : -1); mem.warded = !!p.wards; // on the road it is up from the fight before
  const cam = camera?.(w), mind = thinks?.(w, fresh);
  let t = 0;
  for (; t < cap * 60; t++) {
    const foes: number[] = [], look = () => { foes.length = 0; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) foes.push(i); }; look();
    while (later.length && (foes.length <= (later[0].left ?? (later[0].at === undefined ? 0 : -1)) || t >= (later[0].at ?? Infinity) * 60)) { const g = later.shift()!; enter(g.who, g.spots); look(); }
    if (!foes.length && !later.length) { f.won = true; break; }
    const before = b.hp[0], pools = s.runes.slice(0, N_EL);
    mem.more = later.length > 0;
    const input = mind ? mind.next() : foes.length ? pilot(w, p, foes, mem) : between(w, p, mem);
    step(w, [input, ...Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT)]);
    // the room gives a fallen wizard its health back in the same step
    f.fell = !!p.falls && fell(w); if (f.fell) b.hp[0] = 0;
    const lost = Math.max(0, before - b.hp[0]); f.lost += lost; if (p.falls) f.healed += Math.max(0, b.hp[0] - before) / 100; else b.hp[0] = b.maxHp[0]; cam?.tick(w, [input.aimX, input.aimY], lost);
    for (let e = 0; e < N_EL; e++) if (pools[e] - s.runes[e] > 0.5) f.runes++;
    for (const e of w.events) {
      if (e.kind === 'hit' && e.who === 0 && e.amount) { const by = e.by ?? e.src ?? -1, k = by >= MAX_SEATS ? ARCHETYPES[b.arch[by]].id : by === 0 ? 'own' : 'ground'; f.by[k] = (f.by[k] ?? 0) + e.amount / 100; }
      if (e.text === 'dies' && e.who >= MAX_SEATS) f.kills.push([ARCHETYPES[b.arch[e.who]].id, +(t / 60).toFixed(1)]);
    }
    if (f.fell) break;
    if (b.heldBy[0] >= 0) f.held += 1 / 60;
    f.walked += Math.hypot(b.vx[0], b.vy[0]) / 60;
    for (const i of foes) if (Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 4) f.near += 1 / 60;
  }
  f.most = Math.max(0, ...f.kills.map(([, a]) => f.kills.filter(([, c]) => c >= a && c <= a + 0.3).length));
  f.secs = t / 60; f.lost /= 100;
  return f;
}

/** Did the wizard fall in this step? */
export const fell = (w: World): boolean => w.bodies.hp[0] <= 0 || w.events.some((e) => e.who === 0 && e.text === 'downed');
export type Mem = { plan: number[]; button: number; hold: number; rest: number; ring: boolean; leaving: boolean; side: number; drop: boolean; out: boolean; /** Keeps a ward up. */ warded: boolean; /** The pause it still owed when it cast on itself. */ after: number; /** Another wave is to come. */ more: boolean; /** Which wizard it plays. */ seat: number; /** The fallen friend it is healing, or -1. */ friend: number };
export const newMem = (side: 1 | -1 = 1, seat = 0): Mem => ({ plan: [], button: 0, hold: 0, rest: 20, ring: false, leaving: false, side, drop: false, out: false, warded: false, after: 0, more: false, seat, friend: -1 });
/** Between two waves: it heals itself and puts its ward back up, and waits. */
function between(w: World, p: Pilot, m: Mem): PlayerInput {
  const s = w.seats, b = w.bodies, me = m.seat; let buttons = 0, press0 = 0;
  if (m.button !== BTN.self) { m.plan = []; m.hold = 0; m.button = BTN.self; m.ring = m.drop = false; }
  if (m.rest > 0) m.rest--;
  else if (m.plan.length) press0 = m.plan.shift()!;
  else if (m.hold > 0) { buttons = m.button; if (!--m.hold) m.rest = 30; }
  else if (p.casts && s.phase[me] === PHASE.idle && !s.queueLen[me]) { const own = p.heals && b.hp[me] < 0.9 * b.maxHp[me] && s.runes[me * N_EL + EL.life - 1] >= 1 ? EL.life : m.warded && !s.ward[me] && s.conc[me] > 50 ? EL.shield : 0; if (own) { m.plan = [own]; m.hold = 3; } }
  return quantize({ ...NO_INPUT, buttons, press0 });
}
/** The spot where a burst takes most of them in, and how many. */
function crowd(w: World, foes: number[], me: number): [n: number, x: number, y: number] {
  const b = w.bodies, at = foes.map((i) => [b.x[i] + b.vx[i] * DROP.late, b.y[i] + b.vy[i] * DROP.late]); let best: [number, number, number] = [0, 0, 0];
  for (const c of at) { const inn = at.filter((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < DROP.r); if (inn.length > best[0] && Math.hypot(c[0] - b.x[me], c[1] - b.y[me]) < DROP.far) best = [inn.length, inn.reduce((a, q) => a + q[0], 0) / inn.length, inn.reduce((a, q) => a + q[1], 0) / inn.length]; }
  return best;
}
/** Its next input. `mem` is its own, from newMem. */
export function pilot(w: World, p: Pilot, foes: number[], m: Mem): PlayerInput {
  const b = w.bodies, s = w.seats, me = m.seat, x = b.x[me], y = b.y[me], off = (i: number) => Math.hypot(b.x[i] - x, b.y[i] - y);
  const near = foes.reduce((a, i) => (off(i) < off(a) ? i : a), foes[0]), close = foes.filter((i) => off(i) < 3.2).length;
  const pick = (of: number[]) => of.reduce((a, i) => (off(i) < off(a) ? i : a), of[0]);
  const wanted = p.first !== undefined ? foes.filter((i) => b.arch[i] === p.first) : p.aim === 'back' ? foes.filter((i) => BACK.has(b.arch[i])) : [];
  const others = p.last !== undefined ? foes.filter((i) => b.arch[i] !== p.last) : foes;
  const t = wanted.length ? pick(wanted) : pick(others.length ? others : foes), d = off(t), has = (e: number) => s.runes[me * N_EL + e - 1] >= 1;
  const free = [EL.fire, EL.cold, EL.lightning, EL.arcane, EL.earth, EL.water].filter(has);
  if (p.dry === 'leave' && !m.plan.length && !m.hold) m.leaving = m.leaving ? free.length < 5 : free.length === 0;
  // hurt, it keeps away and casts at nothing but who is on it, so that its next runes are Life
  const rests = m.more && foes.length <= (p.lingers ?? 0) && (free.length < 6 || b.hp[me] < 0.9 * b.maxHp[me]);
  // (its own next Life is a fallen friend's, unless it is about to fall itself)
  const fallen = p.heals ? [...b.downed.subarray(0, MAX_SEATS)].findIndex((v, i) => v > 0 && i !== me && s.active[i] === 1) : -1;
  const needs = fallen >= 0 ? fallen : p.mends ? [...b.hp.subarray(0, MAX_SEATS)].findIndex((v, i) => i !== me && s.active[i] === 1 && v < (m.friend === i ? 0.95 : p.mends!) * b.maxHp[i]) : -1;
  const hurt = !!p.heals && b.hp[me] < (rests ? 0.9 : fallen >= 0 ? 0.35 : p.heals) * b.maxHp[me];
  if (hurt && !m.plan.length && !m.hold) m.leaving = off(near) > 2.5 || !free.length;
  if (rests && !m.plan.length && !m.hold) m.leaving = true;
  // whom a burst is for: those at the back while two of them stand together, or anybody
  const group = wanted.length > 1 && crowd(w, wanted, me)[0] >= 2 ? wanted : foes;
  let mx = 0, my = 0, aimAt = t;
  const hugs = wanted.length > 0 || p.dry === 'strike', gap = m.leaving ? 99 : free.length ? p.gap ?? 5.5 : hugs ? 1.2 : 5;
  if (p.feet === 'circle') { const a = Math.atan2(y, x) + 0.35 * m.side, k = 9; mx = Math.cos(a) * k - x; my = Math.sin(a) * k - y; }
  else if (p.feet === 'push' && !m.out) { mx = 1; my = -y * 0.3; m.out = !foes.some((i) => b.x[i] > x - 1); }
  else if (p.feet === 'keep' || p.feet === 'push') {
    if (d > gap + 1) { const [gx, gy] = wayTo(w, me, b.x[t], b.y[t]); mx = (gx - x) / d; my = (gy - y) / d; } else if (d < gap - 1) { mx = (x - b.x[t]) / d; my = (y - b.y[t]) / d; } else { mx = (-(b.y[t] - y) / d) * 0.6 * m.side; my = ((b.x[t] - x) / d) * 0.6 * m.side; }
    for (const i of foes) { const e = off(i); if (i !== t && e < 4) { mx += ((x - b.x[i]) / e) * (4 - e) * 0.4; my += ((y - b.y[i]) / e) * (4 - e) * 0.4; } }
    // off the room's edge: round, not into it
    const ex = w.dims.w / 2 - 6, ey = w.dims.h / 2 - 6;
    if (Math.abs(x) > ex) { mx = -Math.sign(x); my += m.side; } if (Math.abs(y) > ey) { my = -Math.sign(y); mx += m.side; }
  }
  let buttons = 0, press0 = 0;
  // on itself, also while it keeps away: a heal, or a ward if it wears none
  if (p.casts && !m.plan.length && !m.hold && s.phase[me] === PHASE.idle && !s.queueLen[me]) {
    if (p.wards && (s.ward[me] || b.hp[me] < p.wards * b.maxHp[me])) m.warded = true;
    const own = hurt && has(EL.life) ? EL.life : m.warded && !s.ward[me] && s.conc[me] > 50 ? EL.shield : 0;
    if (own) { m.plan = [own]; m.button = BTN.self; m.hold = 3; m.ring = m.drop = false; m.after = m.rest; m.rest = Math.min(m.rest, 10); }
    else if (needs >= 0 && has(EL.life)) { m.friend = needs; m.plan = [EL.life]; m.button = BTN.force; m.hold = 165; m.ring = m.drop = false; m.rest = Math.min(m.rest, 10); }
  }
  const spares = m.more && p.saves !== undefined && !hurt && foes.length <= p.saves, ready = !spares || free.length > 3;
  if (m.friend >= 0 && (!b.downed[m.friend] && m.friend !== needs || !m.plan.length && !m.hold)) { m.plan = []; m.hold = 0; m.friend = -1; m.rest = 20; }
  const heals = m.friend >= 0;
  if (heals) { const dx = b.x[m.friend] - x, dy = b.y[m.friend] - y, far = Math.hypot(dx, dy); if (far > 7) { mx += (dx / far) * 1.5; my += (dy / far) * 1.5; } }
  if (p.casts && (heals || !m.leaving || m.button === BTN.self && (m.plan.length || m.hold))) {
    if (m.rest > 0) m.rest--;
    else if (m.plan.length) press0 = m.plan.shift()!;
    else if (m.hold > 0) { buttons = m.button; if (!--m.hold) { m.rest = m.button === BTN.self ? Math.max(30, m.after) : p.pace ?? 8; } }
    else if (s.phase[me] === PHASE.idle) {
      const n = Math.min(d, off(near));
      m.ring = m.drop = false;
      if (b.heldBy[me] >= 0) aimAt = b.heldBy[me];
      const wets = p.chills ? (b.wet[t] ? [EL.cold] : [EL.water]).filter(has) : [];
      const best = (list: readonly (readonly number[])[]) => (wets.length ? wets : ready ? list.find((q) => q.length <= (spares ? 1 : p.mix ?? 3) && q.every(has)) : undefined);
      const cast = (q: readonly number[], ring: boolean) => { m.plan = [...q]; m.button = ring ? BTN.weapon : BTN.force; m.hold = ring ? 40 : q.includes(EL.earth) ? 40 : 165; m.ring = ring; };
      // a crowd round it: a ring. One in reach: what reaches it. None left: the staff
      const ring = close >= 3 ? best(RINGS) : undefined, long = d < LONG ? best(d < 5 ? NEAR : FAR) : undefined;
      const drop = p.bursts && !hurt && !(close >= 3) && crowd(w, group, me)[0] >= 2 ? best(DROPS) : undefined;
      if (ring) cast(ring, true); else if (drop) { m.plan = [...drop]; m.button = BTN.area; m.hold = 3; m.drop = true; } else if (long) cast(long, false);
      else if (n < 2) { m.plan = []; m.button = BTN.force; m.hold = 2; }
    }
  }
  if (!free.length && off(near) < 2 && p.last === undefined) aimAt = near;
  if (heals) aimAt = m.friend;
  const l = Math.hypot(mx, my) || 1, ring = m.ring && (buttons || m.hold > 0);
  const spot = m.drop && (m.plan.length || m.hold > 0) ? crowd(w, group, me) : undefined;
  return quantize({ ...NO_INPUT, buttons, press0, moveX: Math.abs(mx) + Math.abs(my) > 0.05 ? (mx / l) * 127 : 0, moveY: Math.abs(mx) + Math.abs(my) > 0.05 ? (my / l) * 127 : 0, aimX: ring || m.button === BTN.self && (buttons || m.hold > 0) ? 0 : ((spot?.[0] ? spot[1] : b.x[aimAt]) - x) * 32, aimY: ring || m.button === BTN.self && (buttons || m.hold > 0) ? 0 : ((spot?.[0] ? spot[2] : b.y[aimAt]) - y) * 32 });
}

/** The mean of several fights that differ in where everybody starts. */
export function many(pack: readonly Who[], p: Pilot, n: number, cap?: number, behind?: readonly Who[], ground?: Ground) {
  const all = Array.from({ length: n }, (_, k) => fight(pack, p, 11 + k * 7, cap, behind, ground)), mean = (g: (f: Fight) => number) => all.reduce((a, f) => a + g(f), 0) / n;
  const by: Record<string, number> = {}; for (const f of all) for (const [k, v] of Object.entries(f.by)) by[k] = (by[k] ?? 0) + v / n;
  const lost = mean((f) => f.lost);
  return { lost, sd: Math.sqrt(mean((f) => (f.lost - lost) ** 2)), secs: mean((f) => f.secs), won: mean((f) => +f.won), fell: mean((f) => +f.fell), healed: mean((f) => f.healed), held: mean((f) => f.held), runes: mean((f) => f.runes), walked: mean((f) => f.walked), near: mean((f) => f.near), most: mean((f) => f.most), by };
}
