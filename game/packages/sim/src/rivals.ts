/**
 * Enemy wizards, who fight as you do: each sits in a seat nobody plays, and everything he casts goes through the same code as your spells (cast.ts tickSeat), paid from runes,
 * Concentration and Bindings of his own, of which he has less (rival-tiers.ts). This file is his head: it looks at the fight late, as a person does, and gives the seat an input.
 *
 *   looks   where you were a moment ago, and which elements you have been using against him (`seen`, fading).
 *   picks   one of PLAYS that he has the runes for, by what it is worth here and now, and now and then the second best.
 *   queues  its runes one by one at his staff, where you can read them, holds a big one there for a moment, casts, and rests: that is your opening.
 *   walks   round you at the range of what he is about to cast, out of what is about to land on him.
 *
 * He wards against what you hit him with most, so the answer to his ward is another element. He freezes nobody twice in a row.
 * All of his state is in w.rivals, made only for a fight that has such a wizard. why: design/2027-01-02-enemy-wizards-cast-as-you-do, code/2027-01-02-an-enemy-wizard-takes-a-free-seat
 */
import { rules, type Element } from '@wizard-sim/rules';
import { ARCH, ARCHETYPES } from './archetypes';

import { canAct, tickSeat } from './cast';
import { CASTING, SHAPES, STATUS, STRUCT, T } from './config';
import { EL, N_EL, elementName } from './elements';
import { angleDiff, len } from './geom';
import { AIM_UNIT, BTN, NO_INPUT, quantize, type PlayerInput } from './input';
import { clearWay, steer } from './nav';
import { LATEST, RIVAL, type Rivals } from './rival-tiers';
import { nextFloat } from './rng';
import { spawnEnemy } from './spawn';
import { freeBindings, letAllGo } from './structures';
import { surfAt } from './surfaces';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { wallAt } from './walls';
import { wardsOn } from './wards';
import { DEVICE, KIND, MAX_DEVICES, MAX_MISSILES, MAX_SEATS, MAX_ZONES, PHASE, QUEUE_MAX, SURF, TEAM, WARD, ZONE, concMax, fillSeat, isRival, spawnBody, type World } from './world';

const { water, life, shield, cold, lightning, arcane, sigil, fire, earth, ice, steam } = EL;
const DOES = { looks: 0, queues: 1, holds: 2, casts: 3, ends: 4, rests: 5 } as const;

/** What a play is for, as far as it changes what it is worth. */
type For = 'harm' | 'soak' | 'chill' | 'ring' | 'floor' | 'ward' | 'glass' | 'blink' | 'mend' | 'dry' | 'douse' | 'turret';
interface Play {
  readonly els: readonly number[];
  /** Which of your buttons sends it: held for `s`, and aimed at you, at the ground by you, at himself, or (a Blink) away. */
  readonly by: 'force' | 'place' | 'self' | 'ring';
  readonly s: number;
  /** From how near to how far it does anything, u. */
  readonly near: number; readonly far: number;
  readonly worth: number;
  readonly is: For;
}
const play = (is: For, by: Play['by'], els: readonly number[], s: number, near: number, far: number, worth = 1): Play => ({ is, by, els, s, near, far, worth });
/** His repertoire: spells of yours, and no others. A ward's elements he picks as he casts it. */
export const PLAYS: readonly Play[] = [
  play('ward', 'self', [shield], 0.05, 0, 99),
  play('glass', 'place', [shield], 0.05, 4, 14),
  play('blink', 'force', [shield], 0.05, 0, 4),
  play('mend', 'self', [life], 0.05, 0, 99),
  play('dry', 'self', [fire], 0.05, 0, 99),
  play('douse', 'self', [water], 0.05, 0, 99),
  play('turret', 'force', [sigil, lightning], 0.2, 5, 13),
  play('turret', 'force', [sigil, fire], 0.2, 4, 9),
  play('harm', 'force', [fire], 1.3, 0, 5.8),
  play('chill', 'force', [cold], 1.2, 0, 5.8, 0.9),
  play('soak', 'force', [water], 0.9, 0, 6, 0.8),
  play('harm', 'force', [lightning], 1.3, 0, 6),
  play('harm', 'force', [arcane], 1.4, 2, 15, 0.9),
  play('harm', 'force', [earth], 0.55, 3, 15),
  play('floor', 'place', [fire], 0.05, 3, 13, 0.9),
  play('chill', 'place', [cold], 0.05, 3, 13, 0.8),
  play('floor', 'place', [lightning], 0.05, 3, 13, 0.9),
  play('floor', 'place', [earth], 0.05, 3, 13, 0.9),
  play('floor', 'place', [water, cold], 0.05, 3, 11, 0.7),
  play('harm', 'force', [water, cold], 1.5, 3, 14, 1.15),
  play('harm', 'force', [fire, arcane], 1.4, 2, 15, 1.2),
  play('harm', 'force', [lightning, arcane], 1.4, 2, 15, 1.15),
  play('harm', 'force', [earth, fire], 0.6, 3, 14, 1.2),
  play('floor', 'place', [fire, arcane], 0.05, 3, 14, 1.15),
  play('floor', 'place', [lightning, fire], 0.05, 3, 14, 1.15),
  play('harm', 'force', [water, fire], 1.3, 0, 5.8, 1.1),
  play('harm', 'force', [lightning, fire, arcane], 1.4, 2, 15, 1.3),
  play('floor', 'place', [earth, fire, arcane], 0.05, 3, 14, 1.3),
  play('ring', 'ring', [fire], 0.05, 0, 2.8),
  play('ring', 'ring', [earth], 0.05, 0, 2.8),
  play('ring', 'ring', [cold], 0.05, 0, 2.8),
  play('ring', 'ring', [lightning, fire], 0.05, 0, 2.8, 1.2),
];
const MENDS = PLAYS.findIndex((p) => p.is === 'mend'), WARDS = PLAYS.findIndex((p) => p.is === 'ward');

/** His numbers that are the same however good he is. */
const MIND = {
  /** How far he likes to keep from you, u, with nothing to cast; and how much nearer another wizard has to be for him to turn to them. */
  keeps: 7.5, turns: 3,
  /** s until what he saw you use counts half; runes' worth a second of a spell in your hands, and of one only queued there. */
  forgets: 7, sees: 1, reads: 0.4,
  /** How much he has to have seen of an element to ward against it, and by how much another has to lead before he changes his ward. */
  wards: 0.5, changes: 1.8,
  /** s after somebody thawed in which no enemy wizard freezes anybody. */
  lock: 5,
  /** u round a blow on its way that he leaves, and how far ahead he sees a stone or a shard come, u. */
  clears: 0.8, ahead: 9,
  /** u a Blink takes him. */
  blinks: 7.5,
  /** s he tries to get a spell off before he lets its runes go. */
  tries: 0.7,
} as const;

export const newRivals = (): Rivals => {
  const n = MAX_SEATS, u8 = () => new Uint8Array(n), i32 = () => new Int32Array(n), f64 = () => new Float64Array(n);
  return {
    tier: u8(), does: u8(), t: i32(), play: u8(), queued: u8(), last: u8(), before: u8(), face: f64(), off: f64(), x: f64(), y: f64(), way: new Int8Array(n).fill(1), wayT: i32(), alarm: i32(),
    mends: u8(), wards: new Uint8Array(n * 2), seen: new Float64Array(n * N_EL), px: new Float64Array(n * LATEST), py: new Float64Array(n * LATEST), lock: new Int32Array(1),
  };
};

/** An enemy wizard at (x, y), in the last seat that nobody has; the seat, or -1 when all are taken or the fight has no such wizards. */
export function spawnRival(w: World, tier: number, x: number, y: number, face = 0, hpMult = 1): number {
  const q = w.rivals, a = ARCHETYPES[ARCH.rival];
  let i = MAX_SEATS - 1;
  while (i >= 0 && (w.seats.active[i] || w.bodies.kind[i] !== KIND.none)) i--;
  if (!q || i < 0) return -1;
  clearSeat(w, i);
  q.tier[i] = tier; q.does[i] = DOES.looks; q.t[i] = -T(RIVAL[tier].late); q.play[i] = q.queued[i] = q.last[i] = q.before[i] = 0;
  q.face[i] = face; q.off[i] = 0; q.way[i] = i % 2 ? 1 : -1; q.wayT[i] = T(1.5); q.alarm[i] = 0; q.mends[i] = RIVAL[tier].mends; q.seen.fill(0, i * N_EL, (i + 1) * N_EL);
  spawnBody(w, i, KIND.enemy, TEAM.enemies, x, y, a.hp * RIVAL[tier].health * hpMult, a.radius);
  w.bodies.arch[i] = ARCH.rival; w.bodies.face[i] = face;
  fillSeat(w, i);
  for (let k = 0; k < LATEST; k++) { q.px[i * LATEST + k] = x; q.py[i * LATEST + k] = y; }
  return i;
}

/** Nothing of whoever cast from seat i is left: what they kept up, and the spell in their hands. */
export function clearSeat(w: World, i: number): void {
  const s = w.seats;
  letAllGo(w, i);
  s.phase[i] = PHASE.idle; s.timer[i] = s.queueLen[i] = s.castLen[i] = s.castId[i] = s.bufCast[i] = s.bufTicks[i] = s.weaponArm[i] = s.chargeT[i] = s.chanTicks[i] = 0;
  s.prevButtons[i] = s.areaHeld[i] = s.dragged[i] = s.fought[i] = 0; s.owe.fill(0, i * QUEUE_MAX, (i + 1) * QUEUE_MAX);
}

/** Who comes for an enemy wizard when every seat is taken. */
export const spawnStandIn = (w: World, x: number, y: number, face: number): number => spawnEnemy(w, ARCH.cultPriest, x, y, { face });

/**
 * A player comes in at seat i, where an enemy wizard is: he goes on from another seat as hurt as he was, with the runes, Concentration and mending he had left, or a stand-in does when there is none.
 * What he had up is gone, and what he had thrown goes with him.
 */
export function giveUpSeat(w: World, i: number): void {
  const b = w.bodies, x = b.x[i], y = b.y[i], share = b.hp[i] / b.maxHp[i], tier = w.rivals!.tier[i];
  const q = w.rivals!, s = w.seats, m = w.missiles, z = w.zones, seat = spawnRival(w, tier, x, y, b.face[i]), j = seat >= 0 ? seat : spawnStandIn(w, x, y, b.face[i]);
  if (j >= 0) b.hp[j] = b.maxHp[j] * share;
  if (seat >= 0) {
    q.mends[seat] = q.mends[i]; s.conc[seat] = s.conc[i];
    s.runes.copyWithin(seat * N_EL, i * N_EL, (i + 1) * N_EL); q.seen.copyWithin(seat * N_EL, i * N_EL, (i + 1) * N_EL);
  }
  for (let k = 0; k < MAX_MISSILES; k++) if (m.alive[k] && m.owner[k] === i) m.owner[k] = j;
  for (let k = 0; k < MAX_ZONES; k++) if (z.type[k] && z.owner[k] === i) z.owner[k] = j;
  clearSeat(w, i);
  b.kind[i] = KIND.none;
}

const standing = (w: World, t: number): boolean => w.seats.active[t] === 1 && w.bodies.kind[t] === KIND.wizard && !w.bodies.downed[t] && w.bodies.hp[t] > 0;

/** What everybody with eyes remembers of this tick. */
function remember(w: World): void {
  const q = w.rivals!, b = w.bodies, s = w.seats, k = w.clock[0] % LATEST, fade = 1 - 0.693 / T(MIND.forgets);
  for (let t = 0; t < MAX_SEATS; t++) { q.px[t * LATEST + k] = b.x[t]; q.py[t * LATEST + k] = b.y[t]; if (standing(w, t) && b.frozen[t]) q.lock[0] = T(MIND.lock); }
  if (q.lock[0]) q.lock[0]--;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!isRival(w, i)) continue;
    const at = i * N_EL - 1;
    for (let e = 1; e <= N_EL; e++) q.seen[at + e] *= fade;
    for (let t = 0; t < MAX_SEATS; t++) {
      if (!standing(w, t)) continue;
      const casts = s.phase[t] !== PHASE.idle;
      for (let n = 0; casts && n < s.castLen[t]; n++) q.seen[at + s.castQueue[t * QUEUE_MAX + n]] += MIND.sees / 60;
      for (let n = 0; RIVAL[q.tier[i]].reads && n < s.queueLen[t]; n++) q.seen[at + s.queue[t * QUEUE_MAX + n]] += MIND.reads / 60;
    }
    if (b.lastHit[i] === w.clock[0] - 1 && b.lastEl[i]) q.seen[at + b.lastEl[i]] += 1 / 30; // (a turret, or a floor)
  }
}

/** Where wizard `t` was `late` ticks ago, and how fast they went, u/s. */
function sawAt(w: World, t: number, late: number): [x: number, y: number, vx: number, vy: number] {
  const q = w.rivals!, back = (n: number): number => t * LATEST + ((w.clock[0] - Math.min(n, LATEST - 2)) % LATEST + LATEST) % LATEST, a = back(late), o = back(late + 6), n = Math.min(late + 6, LATEST - 2) - late;
  return n > 0 && w.clock[0] > LATEST ? [q.px[a], q.py[a], ((q.px[a] - q.px[o]) * 60) / n, ((q.py[a] - q.py[o]) * 60) / n] : [q.px[a], q.py[a], 0, 0];
}

/** Whom he is after: the nearest wizard, but he stays with the one he has while another isn't much nearer. */
function foeOf(w: World, i: number): number {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let t = 0; t < MAX_SEATS; t++) { const d = standing(w, t) ? len(b.x[t] - b.x[i], b.y[t] - b.y[i]) - (b.target[i] === t ? MIND.turns : 0) : Infinity; if (d < bd) { bd = d; best = t; } }
  return b.target[i] = best;
}

/** The way out of what is about to hit him or already burns under him, or null. */
function wayOut(w: World, i: number): [number, number] | null {
  const b = w.bodies, z = w.zones, m = w.missiles, x = b.x[i], y = b.y[i], mine = (by: number): boolean => by >= 0 && b.team[by] === b.team[i];
  for (let k = 0; k < MAX_ZONES; k++) {
    const kind = z.type[k];
    if (kind === ZONE.none || kind === ZONE.spring || kind === ZONE.steam || mine(z.owner[k])) continue;
    const dx = x - z.x[k], dy = y - z.y[k], d = len(dx, dy);
    if (d < z.r[k] + b.r[i] + MIND.clears) return d > 0.05 ? [dx / d, dy / d] : [1, 0];
  }
  for (let j = 0; j < MAX_MISSILES; j++) {
    if (!m.alive[j] || m.wait[j] || mine(m.owner[j])) continue;
    const v = len(m.vx[j], m.vy[j]), dx = x - m.x[j], dy = y - m.y[j];
    if (v < 1) continue;
    const ux = m.vx[j] / v, uy = m.vy[j] / v, along = dx * ux + dy * uy, side = dy * ux - dx * uy;
    if (along > 0 && along < MIND.ahead && Math.abs(side) < m.r[j] + b.r[i] + 0.3) return side >= 0 ? [-uy, ux] : [uy, -ux];
  }
  if (surfAt(w, x, y) === SURF.fire) for (let r = 1; r < 4; r++) for (let n = 0; n < 8; n++) if (surfAt(w, x + r * cosTurns(n / 8), y + r * sinTurns(n / 8)) !== SURF.fire) return [cosTurns(n / 8), sinTurns(n / 8)];
  return null;
}

/** The elements of `els` that stay as they are queued: none cancels another, and no more of them than `most`. */
function keeps(els: readonly number[], most: number): number[] {
  let queue: Element[] = [elementName(shield)];
  const out: number[] = [];
  for (const e of els) {
    if (out.length >= most) break;
    const next = rules.addElement(queue, elementName(e));
    if (next.kind === 'cancel') continue;
    queue = next.queue; out.push(e);
  }
  return out;
}
/** What his next ward is made of besides Shield: what he has seen most of, as far as he has the runes. */
function wardOf(w: World, i: number): number[] {
  const q = w.rivals!, at = i * N_EL - 1, want: [number, number][] = [];
  for (const e of [fire, cold, water, lightning, earth]) {
    let n = q.seen[at + e] + (e === fire ? q.seen[at + steam] : 0) + (e === cold || e === water ? q.seen[at + ice] : 0);
    if (e === earth && freeBindings(w, i) < 1) n = 0; // (stone armour holds one)
    if (n > MIND.wards && w.seats.runes[at + e] >= 1) want.push([e, n]);
  }
  want.sort((p, r) => r[1] - p[1] || p[0] - r[0]);
  return keeps(want.filter(([, n]) => n > 0.4 * want[0][1]).map(([e]) => e), Math.min(2, RIVAL[q.tier[i]].most));
}
/** The runes of play `p`, in order. A ward's are settled as he picks it: each he queues is a rune less to pick from. */
const runesOf = (w: World, i: number, p: number): readonly number[] => (p === WARDS ? [shield, ...w.rivals!.wards.subarray(i * 2, i * 2 + 2)].filter((e) => e) : PLAYS[p].els);
/** Somebody's stream or beam is on him. */
const pressed = (w: World, i: number, t: number): boolean => w.seats.phase[t] === PHASE.channel && w.clock[0] - w.bodies.lastHit[i] < 10;

/** How much a ward on `t` holds off `els`, 0 to 1. */
function warded(w: World, t: number, els: readonly number[]): number {
  let n = 0;
  for (const k of wardsOn(w, t, WARD.ward)) for (const e of els) if (e !== arcane && w.seats.wardEls[k * N_EL + e - 1]) n++;
  return Math.min(1, n / els.length);
}
const has = (w: World, i: number, els: readonly number[]): boolean => els.every((e) => e === shield || e === sigil || w.seats.runes[i * N_EL + e - 1] >= 1);

/** What play `p` is worth to him with wizard `t` `d` u away, before chance has its say; 0: nothing. */
function worth(w: World, i: number, t: number, p: number, d: number): number {
  const q = w.rivals!, b = w.bodies, s = w.seats, a = PLAYS[p], tier = RIVAL[q.tier[i]], hurt = 1 - b.hp[i] / b.maxHp[i], spare = s.conc[i] - STRUCT.reserve;
  if (d < a.near || d > a.far || a.els.filter((e) => e !== shield && e !== sigil).length > tier.most || !has(w, i, a.els)) return 0;
  if (a.els.includes(shield) && !concMax(w, i)) return 0;
  const wet = b.wet[t] > 0 && !b.burn[t], chilled = b.chill[t] >= STATUS.freezeMin, freezes = q.lock[0] === 0;
  let v = a.worth;
  switch (a.is) {
    case 'ward': {
      const els = wardOf(w, i), worn = wardsOn(w, i, WARD.ward);
      if (!els.length || spare < 20) return 0;
      const at = i * N_EL - 1, on = worn.length ? Math.max(0, ...[fire, cold, water, lightning, earth].filter((e) => s.wardEls[worn[0] * N_EL + e - 1]).map((e) => q.seen[at + e])) : 0;
      return els.every((e) => worn.some((k) => s.wardEls[k * N_EL + e - 1])) || (worn.length && q.seen[at + els[0]] < MIND.changes * on) ? 0 : 2.4;
    }
    case 'glass': { // while you pour something at him, or to get his breath back
      for (let k = 0; k < w.walls.type.length; k++) if (w.walls.type[k] && w.walls.owner[k] === i) return 0;
      return spare > CASTING.barrierLump + 30 ? (pressed(w, i, t) ? 2.5 : s.phase[t] === PHASE.channel || s.phase[t] === PHASE.charge ? 1.7 : 0.5) + hurt * 0.6 : 0;
    }
    case 'blink': return s.conc[i] > CASTING.blinkCost ? 1.4 + (1 - d / a.far) * 1.5 + hurt : 0;
    case 'mend': return q.mends[i] && hurt > 0.45 ? 1.2 + hurt : 0;
    case 'dry': return b.chill[i] > 0.45 || (b.wet[i] && b.chill[i] > 0.1) ? 1.4 : 0;
    case 'douse': return b.burn[i] && b.burnPool[i] > 14 ? 1.5 : 0;
    case 'turret': for (let k = 0; k < MAX_DEVICES; k++) if (w.devices.type[k] === DEVICE.turret && w.devices.owner[k] === i) return 0; return freeBindings(w, i) >= 1 ? 1.1 : 0;
    case 'soak': if (chilled && !freezes) return 0; v *= wet ? 0.15 : s.runes[i * N_EL + lightning - 1] >= 1 ? 1.35 : chilled ? 1.8 : 0.6; break;
    case 'chill': if (wet && !freezes) return 0; v *= wet ? 2 : b.chill[t] > 0.5 ? 0.5 : 1; break;
    case 'ring': v *= 2.1; break;
    default:
      if (a.els.includes(lightning) && wet) v *= 1.6;
      if (b.frozen[t] && (a.els.includes(earth) || (a.els.includes(water) && a.els.includes(cold)))) v *= 1.7;
  }
  return v * (1 - 0.75 * warded(w, t, a.els));
}

/** He makes up his mind: the play (an index), or -1 for none. */
function choose(w: World, i: number, t: number, d: number): number {
  const q = w.rivals!;
  let best = -1, next = -1, bv = 0, nv = 0;
  for (let p = 0; p < PLAYS.length; p++) {
    let v = worth(w, i, t, p, d);
    if (!v) continue;
    v *= 0.75 + 0.5 * nextFloat(w.rng);
    if (PLAYS[p].is !== 'ward') v *= q.last[i] === p + 1 ? 0.45 : q.before[i] === p + 1 ? 0.7 : 1;
    if (v > bv) { next = best; nv = bv; best = p; bv = v; } else if (v > nv) { next = p; nv = v; }
  }
  return next >= 0 && nextFloat(w.rng) < RIVAL[q.tier[i]].slips ? next : best;
}

/** Where his Blink takes him: as far from every wizard as he can get on open ground, with one still in sight. */
function blinkTo(w: World, i: number, t: number): [number, number] {
  const b = w.bodies, x = b.x[i], y = b.y[i];
  let to: [number, number] = [x, y], best = -Infinity;
  for (let n = 0; n < 16; n++) {
    const px = x + MIND.blinks * cosTurns(n / 16), py = y + MIND.blinks * sinTurns(n / 16);
    if (Math.abs(px) > w.dims.w / 2 - 1 || Math.abs(py) > w.dims.h / 2 - 1 || wallAt(w, px, py, 0.6, -1, true) >= 0 || surfAt(w, px, py) === SURF.fire) continue;
    let near = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) if (standing(w, s)) near = Math.min(near, len(b.x[s] - px, b.y[s] - py));
    const v = Math.min(near, 10) + (clearWay(w, px, py, b.x[t], b.y[t]) ? 3 : 0);
    if (v > best) { best = v; to = [px, py]; }
  }
  return to;
}

/** His walk, as a stick would give it: round wizard `t`, seen at (tx, ty), at the range he wants, and out of harm's way. */
function walk(w: World, i: number, t: number, tx: number, ty: number): [number, number] {
  const q = w.rivals!, b = w.bodies, tier = RIVAL[q.tier[i]], x = b.x[i], y = b.y[i], dx = tx - x, dy = ty - y, d = len(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const out = wayOut(w, i);
  q.alarm[i] = out ? q.alarm[i] + 1 : 0;
  if (out && q.alarm[i] > T(tier.late)) return out;
  if (!clearWay(w, x, y, tx, ty)) { const [sx, sy] = steer(w, i, tx, ty, t); return [sx, sy]; }
  const a = q.does[i] !== DOES.looks && q.does[i] !== DOES.rests && q.play[i] ? PLAYS[q.play[i] - 1] : null, mid = a && a.far < 90 && a.is !== 'blink' ? Math.min(MIND.keeps, a.near + (a.far - a.near) * 0.7) : MIND.keeps;
  if (--q.wayT[i] <= 0) { q.way[i] = nextFloat(w.rng) < 0.6 ? -q.way[i] : q.way[i]; q.wayT[i] = T(1 + 1.6 * nextFloat(w.rng)); }
  const radial = Math.max(-1, Math.min(1, (d - mid) / 2)), turn = q.way[i] * (1 - 0.6 * Math.abs(radial));
  let mx = ux * radial - uy * turn, my = uy * radial + ux * turn;
  const m = len(mx, my) || 1; mx /= m; my /= m;
  if (clearWay(w, x, y, x + mx * 1.6, y + my * 1.6)) return [mx, my];
  if (q.wayT[i] > T(0.4)) { q.way[i] = -q.way[i]; q.wayT[i] = T(0.4); }
  return clearWay(w, x, y, x + ux * 1.6, y + uy * 1.6) ? [ux * 0.6, uy * 0.6] : [0, 0];
}

/** What he presses this tick. */
function inputOf(w: World, i: number): PlayerInput {
  const q = w.rivals!, b = w.bodies, s = w.seats, tier = RIVAL[q.tier[i]], look = (): { aimX: number; aimY: number } => ({ aimX: (6 * cosTurns(q.face[i])) / AIM_UNIT, aimY: (6 * sinTurns(q.face[i])) / AIM_UNIT });
  const t = foeOf(w, i);
  if (t < 0 || w.mode.enemies?.restAt?.(w, i)) return quantize({ ...NO_INPUT, ...look() });
  const a = q.play[i] ? PLAYS[q.play[i] - 1] : null, [sx, sy, vx, vy] = sawAt(w, t, T(tier.late));
  // where he takes you to be by now, and by when a stone is there
  const ahead = tier.leads * (tier.late + (a?.els.includes(earth) && a.by === 'force' ? len(sx - b.x[i], sy - b.y[i]) / SHAPES.rockSpeed : 0)), tx = sx + vx * ahead, ty = sy + vy * ahead, dx = tx - b.x[i], dy = ty - b.y[i], d = len(dx, dy), to = atan2Turns(dy, dx);
  const [mx, my] = walk(w, i, t, tx, ty), out = { ...NO_INPUT, moveX: mx * 127 * tier.pace, moveY: my * 127 * tier.pace };
  const go = (does: number, ticks = 0): void => { q.does[i] = does; q.t[i] = ticks; };
  const forget = (): void => { q.play[i] = 0; go(DOES.looks, -T(tier.late)); };
  const n = q.t[i]++;
  // he follows you with his eyes: at once with nothing in hand, no faster than he can with a spell that is on
  const casting = q.does[i] === DOES.casts;
  const gap = angleDiff(to + q.off[i], q.face[i]), most = casting ? tier.turns / 60 : 1;
  q.face[i] += Math.max(-most, Math.min(most, gap));
  if (!canAct(w, i)) { // stunned, floored or frozen: whatever he was at is off
    if (q.play[i]) forget();
    return quantize({ ...out, ...look(), buttons: s.queueLen[i] ? BTN.clear : 0 });
  }
  switch (q.does[i]) {
    case DOES.looks: {
      if (s.queueLen[i]) return quantize({ ...out, ...look(), buttons: n % 2 ? BTN.clear : 0 });
      if (n < 0 || s.phase[i] !== PHASE.idle || !clearWay(w, b.x[i], b.y[i], tx, ty)) break;
      const p = choose(w, i, t, d);
      if (p < 0) { go(DOES.looks, -12); break; }
      if (p === WARDS) { const els = wardOf(w, i); q.wards[i * 2] = els[0] ?? 0; q.wards[i * 2 + 1] = els[1] ?? 0; }
      q.before[i] = q.last[i]; q.last[i] = q.play[i] = p + 1; q.queued[i] = 0;
      go(DOES.queues);
      break;
    }
    case DOES.queues: {
      if (n % T(1 / tier.types)) break;
      const els = runesOf(w, i, q.play[i] - 1), e = els[q.queued[i]];
      if (e && q.queued[i] < els.length) { q.queued[i]++; out.press0 = e; break; }
      go(DOES.holds);
      break;
    }
    case DOES.holds: {
      if (n < (els(a!) > 1 ? T(tier.holds) : 6)) break;
      // the aim he goes with: where you will be if you walk on, a little beside it
      q.off[i] = ((2 * nextFloat(w.rng) - 1) * tier.off) / 360;
      const face = to + q.off[i];
      q.face[i] = face;
      const lead = a!.by === 'place' ? tier.leads * 0.6 * nextFloat(w.rng) : 0;
      [q.x[i], q.y[i]] = a!.is === 'blink' ? blinkTo(w, i, t) : a!.is === 'turret' ? [b.x[i] + 1.6 * cosTurns(face + 0.15 * q.way[i]), b.y[i] + 1.6 * sinTurns(face + 0.15 * q.way[i])]
        : a!.is === 'glass' ? [b.x[i] + 2 * cosTurns(to), b.y[i] + 2 * sinTurns(to)] : [b.x[i] + d * cosTurns(face) + vx * lead, b.y[i] + d * sinTurns(face) + vy * lead];
      go(DOES.casts);
      break;
    }
    case DOES.casts: {
      const button = a!.by === 'force' ? BTN.force : a!.by === 'place' ? BTN.area : a!.by === 'self' ? BTN.self : BTN.weapon, held = n < Math.max(3, T(a!.s));
      const spot = a!.by === 'place' || a!.is === 'blink' || a!.is === 'turret', aim = a!.by === 'self' || a!.by === 'ring' ? { aimX: 0, aimY: 0 } : spot ? { aimX: (q.x[i] - b.x[i]) / AIM_UNIT, aimY: (q.y[i] - b.y[i]) / AIM_UNIT } : look();
      if (!held) go(DOES.ends);
      return quantize({ ...out, ...aim, buttons: held ? button : 0 });
    }
    case DOES.ends: {
      if (s.queueLen[i] === 0 && s.phase[i] === PHASE.idle) { if (q.play[i] - 1 === MENDS && q.mends[i]) q.mends[i]--; go(DOES.rests); }
      else if (n > T(MIND.tries)) forget();
      const spot = a!.by === 'place' || a!.is === 'blink' || a!.is === 'turret';
      if (spot || a!.by === 'self' || a!.by === 'ring') return quantize({ ...out, aimX: spot ? (q.x[i] - b.x[i]) / AIM_UNIT : 0, aimY: spot ? (q.y[i] - b.y[i]) / AIM_UNIT : 0 });
      break;
    }
    default: if (n >= T(tier.rests * (a && a.is === 'ward' ? 0.4 : a && els(a) > 1 ? 1.5 : 1)) || (n > T(tier.late) && pressed(w, i, t))) { q.play[i] = 0; go(DOES.looks); }
  }
  return quantize({ ...out, ...look() });
}
const els = (a: Play): number => a.els.filter((e) => e !== shield && e !== sigil).length;

/** Once a tick, after the players: every enemy wizard looks, casts as a seat does, and walks (`walks`: step.ts). */
export function tickRivals(w: World, walks: (i: number, inp: PlayerInput) => void): void {
  if (!w.rivals) return;
  remember(w);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!isRival(w, i) || w.bodies.hp[i] <= 0) continue;
    const inp = inputOf(w, i);
    tickSeat(w, i, inp);
    walks(i, inp);
  }
}

/** What the enemy wizard in seat i has queued or is casting, for whoever draws or tests it. */
export const rivalPlay = (w: World, i: number): Play | null => (isRival(w, i) && w.rivals!.play[i] ? PLAYS[w.rivals!.play[i] - 1] : null);
/** How good the enemy wizard in seat i is, an index of RIVAL; -1 for anybody else. */
export const rivalTier = (w: World, i: number): number => (isRival(w, i) ? w.rivals!.tier[i] : -1);
/** No enemy wizard freezes anybody now: somebody has just been frozen (MIND.lock). */
export const noMoreFreezes = (w: World, src: number): boolean => !!w.rivals && w.rivals.lock[0] > 0 && isRival(w, src);
/** How much of a wizard's harm a hit by `src` does, also by a spell on its way or a floor when he has fallen. */
export const rivalHarm = (w: World, src: number): number => (w.rivals && src >= 0 && src < MAX_SEATS && !w.seats.active[src] ? RIVAL[w.rivals.tier[src]].harm : 1);
