/** A scripted party that plays the bridge and the king's fight the intended way (oath.ts, oath-king.ts): for its tests and for measuring it. */
import {
  ARCH, BTN, DOOR_IS, EL, FORM, KIND, MAX_SEATS, HANDS, MOVE, N_EL, NO_INPUT, OATH_PHASE, ROW_PHASE, T, doorsNow, formNow, insideRing, kingNow, marches, newBotMemory, oathNow, oathSite, quantize, ringR, rowPhase, step, type BotMemory, type PlayerInput, type World,
} from '../src';
import { markerOf } from '../src/room';
import { laterWants } from './oath-party-later';

/** Fire; a rock, and then whoever stands bare; soaked, frozen and smashed; or soaked, and Lightning. */
export type Way = 'fire' | 'earth' | 'frost' | 'spark';
/** `inside`: goes in to the king and stays there. `dash`: blinks in, casts once and blinks out. `still`: stands well away and never moves. */
export type Style = 'inside' | 'dash' | 'still';
/** What the king and his people did to them, by what did it. */
export interface Harm { over: number; round: number; loose: number; hands: number; forks: number; others: number }
interface Step { els: number[]; button: number; hold: number; at: () => readonly [number, number] }
export interface Party { minds: BotMemory[]; /** Health each has lost. */ lost: number[]; falls: number; aims: (readonly [number, number, number])[]; /** How they take the doors, if not as they like. */ way?: Way; style?: Style; harm: Harm; next: Step[][]; aims2: (Step | null)[]; /** How often somebody blinked in. */ ins: number }
export const party = (way?: Way, style?: Style): Party => ({ minds: Array.from({ length: MAX_SEATS }, newBotMemory), lost: [0, 0, 0, 0], falls: 0, aims: Array.from({ length: MAX_SEATS }, () => [0, 0, -1] as const), way, style, harm: { over: 0, round: 0, loose: 0, hands: 0, forks: 0, others: 0 }, next: [[], [], [], []], aims2: [null, null, null, null], ins: 0 });
const far = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
type Spell = [number[], number, number];

function seatInput(w: World, s: number, p: Party): PlayerInput {
  const b = w.bodies, m = p.minds[s], me = [b.x[s], b.y[s]] as const, now = oathNow(w)!, site = oathSite(w), ring = formNow(w, FORM.ring), king = kingNow(w)!, row = rowPhase(w) === ROW_PHASE.over ? null : formNow(w, FORM.row);
  const has = (...els: number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1);
  const foes: number[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.skeleton && b.hp[i] > 0 && !marches(w, i) && !doorsNow(w).some((d) => d.who === i)) foes.push(i);
  const f = now.phase >= OATH_PHASE.forms ? ring : row;
  /** The walk to a spot, round the ring and out of reach of its forks. */
  const go = (x: number, y: number): { moveX: number; moveY: number } => {
    let tx = x, ty = y;
    if (ring && p.style !== 'inside' && (now.phase === OATH_PHASE.walks || now.phase === OATH_PHASE.through)) {
      const dx = x - me[0], dy = y - me[1], l = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(l, ((ring.x - me[0]) * dx + (ring.y - me[1]) * dy) / l)), room = ringR(ring.n) + 3.3;
      if (far(me[0] + (dx / l) * t, me[1] + (dy / l) * t, ring.x, ring.y) < room - 0.4) {
        const from = Math.atan2(me[1] - ring.y, me[0] - ring.x), to = Math.atan2(y - ring.y, x - ring.x), d = Math.atan2(Math.sin(to - from), Math.cos(to - from)), a = from + Math.sign(d) * Math.min(Math.abs(d), 0.5);
        tx = ring.x + Math.cos(a) * room; ty = ring.y + Math.sin(a) * room;
      }
    }
    const dx = tx - me[0], dy = ty - me[1], n = Math.hypot(dx, dy);
    return n < 0.4 ? { moveX: 0, moveY: 0 } : { moveX: (dx / n) * 127, moveY: (dy / n) * 127 };
  };
  let move = { moveX: 0, moveY: 0 }, at: readonly [number, number, number] = p.aims[s], cast: Spell | null = null;
  const mate = [0, 1, 2, 3].find((i) => i !== s && w.seats.active[i] && b.downed[i] && !(now.round > 1 && w.wilds!.out[i])), foe = foes.reduce((a, i) => (a < 0 || far(...me, b.x[i], b.y[i]) < far(...me, b.x[a], b.y[a]) ? i : a), -1), fd = foe < 0 ? 99 : far(...me, b.x[foe], b.y[foe]);
  /** Whoever stands bare behind a door that lies flat. */
  const bare = doorsNow(w).filter((d) => d.is === DOOR_IS.flat && d.who >= 0).map((d) => d.who).sort((a, c) => far(...me, b.x[a], b.y[a]) - far(...me, b.x[c], b.y[c]))[0] ?? -1;
  const harm = (d: number, alone: boolean): Spell | null => (d < 6 && has(EL.fire, EL.arcane) ? [[EL.fire, EL.arcane], BTN.force, 80] : has(EL.arcane, EL.lightning) ? [[EL.arcane, EL.lightning], BTN.force, 80] : has(EL.earth) && alone ? [[EL.earth], BTN.force, 2] : d < 6 && has(EL.lightning) ? [[EL.lightning], BTN.force, 60] : d < 4 && has(EL.fire) ? [[EL.fire], BTN.force, 60] : has(EL.arcane) ? [[EL.arcane], BTN.force, 60] : null);
  if (now.phase === OATH_PHASE.won || now.phase === OATH_PHASE.ended) return NO_INPUT;
  const later = laterWants(w, s);
  if (later?.flees) move = go(later.x, later.y);
  if (b.hp[s] < 50 && has(EL.life)) { cast = [[EL.life], BTN.self, 2]; at = [me[0] + 1, me[1], -1]; if (later) move = go(later.x, later.y); }
  else if (mate !== undefined && has(EL.life) && fd > 3) { const d = far(...me, b.x[mate], b.y[mate]); move = d > 2.5 ? go(b.x[mate], b.y[mate]) : move; if (d < 4) { cast = [[EL.life], BTN.force, 80]; at = [b.x[mate], b.y[mate], mate]; } }
  else if (now.phase === OATH_PHASE.open && now.king >= 0 && !(fd < 1.8)) { const k = now.king, d = far(...me, b.x[k], b.y[k]); at = [b.x[k], b.y[k], k]; if (d > 6) move = go(b.x[k], b.y[k]); else if (d < 4.6) move = go(2 * me[0] - b.x[k] + (site.mid.x - me[0]) * 0.3, 2 * me[1] - b.y[k] + (site.mid.y - me[1]) * 0.3); if (d < 7.5) cast = harm(d - b.r[k], true); }
  else if (fd < 5) { at = [b.x[foe], b.y[foe], foe]; cast = harm(fd, true); if (fd < 1.8 && !later?.flees) move = go(2 * me[0] - b.x[foe], 2 * me[1] - b.y[foe]); }
  else if (later) { if (!later.flees) move = go(later.x, later.y); if (later.at >= 0 && later.d < 7.5) { at = [b.x[later.at], b.y[later.at], later.at]; cast = harm(later.d - b.r[later.at], true); } }
  else if (bare >= 0 && now.phase !== OATH_PHASE.open && far(...me, b.x[bare], b.y[bare]) < 8) { at = [b.x[bare], b.y[bare], bare]; cast = harm(far(...me, b.x[bare], b.y[bare]), true); }
  else if (f && now.phase !== OATH_PHASE.open) {
    // out of reach of its forks, spread round it, and with it as it goes
    const doors = doorsNow(w).filter((d) => d.form === f.form && d.is === DOOR_IS.up && !d.burnt && (!d.soaked || p.way === 'frost' || p.way === 'spark')), active = [0, 1, 2, 3].filter((i) => w.seats.active[i]).length;
    const side = Math.atan2(site.mid.y - f.y, site.mid.x - f.x) + (active > 1 ? (s / active) * 2 * Math.PI : 0), away = f.form === FORM.row ? 5.5 : ringR(f.n) + 3.4;
    let gx = f.x + Math.cos(side) * away, gy = f.y + Math.sin(side) * away;
    if (f.form === FORM.row) { gx = f.x + (s - 1.5) * 2.2; gy = f.y + away; } else if (active < 2) { const l = far(...me, f.x, f.y) || 1; gx = f.x + ((me[0] - f.x) / l) * away; gy = f.y + ((me[1] - f.y) / l) * away; }
    const dm = far(gx, gy, site.mid.x, site.mid.y); if (f.form === FORM.ring && dm > site.r - 1.2) { gx = site.mid.x + ((gx - site.mid.x) / dm) * (site.r - 1.2); gy = site.mid.y + ((gy - site.mid.y) / dm) * (site.r - 1.2); }
    const door = doors.sort((a, c) => far(...me, a.x, a.y) - far(...me, c.x, c.y))[0], d = door ? far(...me, door.x, door.y) : 99;
    // (up to the last doors of a row, wherever in it they stand)
    if (f.form === FORM.row && door && Math.abs(door.x - gx) > 3) gx = door.x + (s - 1.5) * 0.8;
    move = go(gx, gy);
    if (door && now.phase !== OATH_PHASE.forms && d < 7 && (p.way && p.way !== 'fire' || !doorsNow(w).some((o) => o.form === f.form && o.burnt && far(o.x, o.y, door.x, door.y) < (f.form === FORM.row ? 2.8 : 4.7) && active < 2))) {
      at = [door.x, door.y, -2];
      const one = (el: number, hold: number): Spell | null => (has(el) ? [[el], BTN.force, hold] : null), mixed = !p.way;
      cast = p.way === 'earth' ? one(EL.earth, 2) : p.way === 'spark' ? (door.soaked ? one(EL.lightning, 60) : one(EL.water, 50))
        : p.way === 'frost' ? (door.frozen ? (has(EL.water, EL.cold) ? [[EL.water, EL.cold], BTN.force, 2] : one(EL.earth, 2)) : door.soaked ? one(EL.cold, 40) : one(EL.water, 35))
        : mixed && has(EL.fire, EL.earth) ? [[EL.fire, EL.earth], BTN.force, 2] : d < 6.5 && has(EL.fire, EL.arcane) ? [[EL.fire, EL.arcane], BTN.force, 60] : has(EL.fire) && !mixed ? [[EL.fire], BTN.force, 70] : has(EL.earth) && mixed ? [[EL.earth], BTN.force, 2] : null;
    }
  } else if (now.phase === OATH_PHASE.waits && !row) { const out = markerOf(w.def, 'out-0')!; move = me[1] > out.y + 1 ? go(out.x, out.y) : go(site.mid.x + s - 1.5, site.mid.y + 8); }
  else if (now.phase === OATH_PHASE.open) move = go(site.mid.x, site.mid.y);
  // out from under the hands, and out of the way of a blow it sees coming, a moment after it could have
  const hand = king.hands.find((h) => h.t > 0.35 && h.t < HANDS.bursts && far(...me, h.x, h.y) < HANDS.r + 0.8), reach = king.how && king.t > 0.35 && king.t < king.how.winds ? king.how.reach + 0.8 : 0;
  if (p.style !== 'still' && p.style !== 'inside') {
    if (hand) { const l = far(...me, hand.x, hand.y), dx = l > 0.1 ? (me[0] - hand.x) / l : -1, dy = l > 0.1 ? (me[1] - hand.y) / l : 0; move = { moveX: dx * 127, moveY: dy * 127 }; }
    else if (reach && now.king >= 0) { const dx = me[0] - b.x[now.king], dy = me[1] - b.y[now.king], l = Math.hypot(dx, dy) || 1; if (l < reach) move = { moveX: (dx / l) * 127, moveY: (dy / l) * 127 }; }
  }
  const styled = p.style && ring && now.phase === OATH_PHASE.walks ? stylish(w, s, p, m) : null;
  if (styled) return styled;
  // a spell begun is ended at what it was begun at
  const aim = m.plan.length || m.hold > 0 ? p.aims[s] : at, x = aim[2] >= 0 ? b.x[aim[2]] : aim[0], y = aim[2] >= 0 ? b.y[aim[2]] : aim[1], look = { aimX: (x - me[0]) * 32, aimY: (y - me[1]) * 32 };
  if (m.plan.length) return quantize({ ...NO_INPUT, ...move, ...look, press0: m.plan.shift()!, press1: m.plan.shift() ?? 0 });
  if (m.hold > 0) { m.hold--; return quantize({ ...NO_INPUT, ...move, ...look, buttons: m.button }); }
  if (m.rest > 0) { m.rest--; return quantize({ ...NO_INPUT, ...move, ...look }); }
  if (cast) { [m.plan, m.button, m.hold] = [[...cast[0]], cast[1], cast[2]]; m.rest = 14; p.aims[s] = at; }
  return quantize({ ...NO_INPUT, ...move, ...look });
}
/** The three who don't play it as meant (Style), while the ring walks. */
function stylish(w: World, s: number, p: Party, m: BotMemory): PlayerInput | null {
  const b = w.bodies, ring = formNow(w, FORM.ring)!, k = oathNow(w)!.king, { mid } = oathSite(w), has = (...els: number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1), steps = p.next[s], inside = insideRing(w, s);
  const look = (x: number, y: number): { aimX: number; aimY: number } => ({ aimX: (x - b.x[s]) * 32, aimY: (y - b.y[s]) * 32 });
  if (p.style === 'still') return NO_INPUT;
  const deep = (): readonly [number, number] => { const dx = ring.x - b.x[k], dy = ring.y - b.y[k], l = Math.hypot(dx, dy) || 1; return [ring.x + (dx / l) * 1.8, ring.y + (dy / l) * 1.8]; };
  const out = (): readonly [number, number] => { const a = Math.atan2(mid.y - ring.y, mid.x - ring.x); return [ring.x + Math.cos(a) * (ringR(ring.n) + 5), ring.y + Math.sin(a) * (ringR(ring.n) + 5)]; };
  const at = (): readonly [number, number] => [b.x[k], b.y[k]], one = has(EL.fire, EL.earth) ? [EL.fire, EL.earth] : has(EL.earth) ? [EL.earth] : null;
  if (!steps.length && !p.aims2[s] && !m.plan.length && m.hold <= 0) {
    const near = Math.hypot(b.x[s] - ring.x, b.y[s] - ring.y) < 12;
    if (p.style === 'dash') { if (!inside && one && near && b.hp[s] > 55 && w.seats.conc[s] > 82) { p.ins++; steps.push({ els: [EL.shield], button: BTN.force, hold: 2, at: deep }, { els: one, button: BTN.force, hold: 20, at }, { els: [EL.shield], button: BTN.force, hold: 2, at: out }); } }
    else if (inside) { const el = [EL.arcane, EL.fire, EL.lightning].find((e) => has(e)); if (el) steps.push({ els: [el], button: BTN.force, hold: 50, at }); }
    else if (near && w.seats.conc[s] > 42) { p.ins++; steps.push({ els: [EL.shield], button: BTN.force, hold: 2, at: deep }); }
  }
  if (!p.aims2[s] && steps.length && !m.plan.length) {
    p.aims2[s] = steps.shift()!;
    const { els, at: to } = p.aims2[s]!;
    return quantize({ ...NO_INPUT, ...look(...to()), press0: els[0], press1: els[1] ?? 0 });
  }
  const now = p.aims2[s];
  if (now) { if (--now.hold < -3) p.aims2[s] = null; return quantize({ ...NO_INPUT, ...look(...now.at()), buttons: now.hold >= 0 ? now.button : 0 }); }
  if (p.style === 'inside') { const [x, y] = [ring.x, ring.y], l = Math.hypot(x - b.x[s], y - b.y[s]) || 1; return quantize({ ...NO_INPUT, moveX: l > 1 ? ((x - b.x[s]) / l) * 127 : 0, moveY: l > 1 ? ((y - b.y[s]) / l) * 127 : 0 }); }
  return null;
}
/** One tick of the fight, and what it cost each of them. */
export function oathOnce(w: World, p: Party): void {
  const b = w.bodies, was = [0, 1, 2, 3].map((s) => b.hp[s]), up = [0, 1, 2, 3].map((s) => !b.downed[s]);
  step(w, Array.from({ length: MAX_SEATS }, (_, s) => (w.seats.active[s] && !b.downed[s] ? seatInput(w, s, p) : NO_INPUT)));
  const k = kingNow(w)!, o = oathNow(w)!.king;
  for (const e of w.events) if (e.kind === 'hit' && e.who < MAX_SEATS && e.by !== undefined && e.by >= MAX_SEATS) {
    const what: keyof Harm = e.by !== o ? (doorsNow(w).some((d) => d.who === e.by) ? 'forks' : 'others') : k.hands.some((h) => Math.round(h.t * 60) === T(HANDS.bursts)) && !k.struck ? 'hands' : k.move === MOVE.over ? 'over' : k.move === MOVE.round ? 'round' : 'loose';
    p.harm[what] += e.amount ?? 0;
  }
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && up[s]) { p.lost[s] += Math.max(0, was[s] - Math.max(0, b.downed[s] ? 0 : b.hp[s])); if (b.downed[s]) p.falls++; }
}
export const harmOf = (p: Party): string => Object.entries(p.harm).map(([k, v]) => `${k} ${(v as number).toFixed(0)}`).join(', ');
