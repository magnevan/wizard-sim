/** A scripted party that plays the bridge and the first round of the king's fight the intended way (oath.ts, oath-king.ts): for its tests and for measuring it. */
import {
  ARCH, BTN, DOOR_IS, EL, FORM, KIND, MAX_SEATS, N_EL, NO_INPUT, OATH_PHASE, ROW_PHASE, doorsNow, formNow, newBotMemory, oathNow, oathSite, quantize, rowPhase, step, type BotMemory, type PlayerInput, type World,
} from '../src';
import { markerOf } from '../src/room';

/** Fire; a rock, and then whoever stands bare; soaked, frozen and smashed; or soaked, and Lightning. */
export type Way = 'fire' | 'earth' | 'frost' | 'spark';
export interface Party { minds: BotMemory[]; /** Health each has lost. */ lost: number[]; falls: number; aims: (readonly [number, number, number])[]; /** How they take the doors, if not as they like. */ way?: Way; mends: number[] }
export const party = (way?: Way): Party => ({ minds: Array.from({ length: MAX_SEATS }, newBotMemory), lost: [0, 0, 0, 0], falls: 0, aims: Array.from({ length: MAX_SEATS }, () => [0, 0, -1] as const), mends: [-1, -1, -1, -1], way });
const far = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
type Spell = [number[], number, number];

function seatInput(w: World, s: number, p: Party): PlayerInput {
  const b = w.bodies, m = p.minds[s], me = [b.x[s], b.y[s]] as const, now = oathNow(w)!, site = oathSite(w), sq = formNow(w, FORM.square), row = rowPhase(w) === ROW_PHASE.over ? null : formNow(w, FORM.row);
  const has = (...els: number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1);
  const foes: number[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.skeleton && b.hp[i] > 0 && !doorsNow(w).some((d) => d.who === i)) foes.push(i);
  const f = now.phase >= OATH_PHASE.forms ? sq : row;
  /** The walk to a spot, round the square, and with it whatever is being cast. */
  const go = (x: number, y: number): { moveX: number; moveY: number } => {
    let tx = x, ty = y;
    if (sq && (now.phase === OATH_PHASE.walks || now.phase === OATH_PHASE.through)) {
      // round it: along a circle clear of its corners while the straight way goes through it
      const dx = x - me[0], dy = y - me[1], l = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(l, ((sq.x - me[0]) * dx + (sq.y - me[1]) * dy) / l)), room = 5.2;
      if (far(me[0] + (dx / l) * t, me[1] + (dy / l) * t, sq.x, sq.y) < room - 0.4) {
        const from = Math.atan2(me[1] - sq.y, me[0] - sq.x), to = Math.atan2(y - sq.y, x - sq.x), d = Math.atan2(Math.sin(to - from), Math.cos(to - from)), a = from + Math.sign(d) * Math.min(Math.abs(d), 0.5);
        tx = sq.x + Math.cos(a) * room; ty = sq.y + Math.sin(a) * room;
      }
    }
    const dx = tx - me[0], dy = ty - me[1], n = Math.hypot(dx, dy);
    return n < 0.4 ? { moveX: 0, moveY: 0 } : { moveX: (dx / n) * 127, moveY: (dy / n) * 127 };
  };
  let move = { moveX: 0, moveY: 0 }, at: readonly [number, number, number] = p.aims[s], cast: Spell | null = null;
  const mate = [0, 1, 2, 3].find((i) => i !== s && w.seats.active[i] && b.downed[i]), foe = foes.reduce((a, i) => (a < 0 || far(...me, b.x[i], b.y[i]) < far(...me, b.x[a], b.y[a]) ? i : a), -1), fd = foe < 0 ? 99 : far(...me, b.x[foe], b.y[foe]);
  /** Whoever stands bare behind a door that lies flat. */
  const bare = doorsNow(w).filter((d) => d.is === DOOR_IS.flat && d.who >= 0).map((d) => d.who).sort((a, c) => far(...me, b.x[a], b.y[a]) - far(...me, b.x[c], b.y[c]))[0] ?? -1;
  const harm = (d: number, alone: boolean): Spell | null => (d < 6 && has(EL.fire, EL.arcane) ? [[EL.fire, EL.arcane], BTN.force, 80] : has(EL.arcane, EL.lightning) ? [[EL.arcane, EL.lightning], BTN.force, 80] : has(EL.earth) && alone ? [[EL.earth], BTN.force, 2] : d < 6 && has(EL.lightning) ? [[EL.lightning], BTN.force, 60] : d < 4 && has(EL.fire) ? [[EL.fire], BTN.force, 60] : has(EL.arcane) ? [[EL.arcane], BTN.force, 60] : null);
  if (now.phase === OATH_PHASE.won) return NO_INPUT;
  if (b.hp[s] < 50 && has(EL.life)) { cast = [[EL.life], BTN.self, 2]; at = [me[0] + 1, me[1], -1]; }
  else if (mate !== undefined && has(EL.life) && fd > 3) { const d = far(...me, b.x[mate], b.y[mate]); move = d > 2.5 ? go(b.x[mate], b.y[mate]) : move; if (d < 4) { cast = [[EL.life], BTN.force, 80]; at = [b.x[mate], b.y[mate], mate]; } }
  else if (now.phase === OATH_PHASE.open && now.king >= 0 && !(fd < 1.8)) { const k = now.king, d = far(...me, b.x[k], b.y[k]); at = [b.x[k], b.y[k], k]; if (d > 3.6) move = go(b.x[k], b.y[k]); if (d < 7) cast = harm(d - b.r[k], true); }
  else if (fd < 5) { at = [b.x[foe], b.y[foe], foe]; cast = harm(fd, true); if (fd < 1.8) move = go(2 * me[0] - b.x[foe], 2 * me[1] - b.y[foe]); }
  else if (bare >= 0 && now.phase !== OATH_PHASE.open && far(...me, b.x[bare], b.y[bare]) < 7) { at = [b.x[bare], b.y[bare], bare]; cast = harm(far(...me, b.x[bare], b.y[bare]), true); }
  else if (f && now.phase !== OATH_PHASE.open) {
    // a side its forks don't point to, and the first of them before them, to keep them there
    const doors = doorsNow(w).filter((d) => d.form === f.form && d.is === DOOR_IS.up && !d.burnt && (!d.soaked || p.way === 'frost' || p.way === 'spark')), active = [0, 1, 2, 3].filter((i) => w.seats.active[i]).length;
    const lure = f.form === FORM.row || (active > 1 && s === [0, 1, 2, 3].find((i) => w.seats.active[i] && !b.downed[i])), front = f.front * 2 * Math.PI, side = lure ? front : front + (s % 2 ? 1 : -1) * (active > 1 ? 2.4 : 1.9), away = f.form === FORM.row ? 5.5 : lure ? 6.6 : 5.6;
    let gx = f.x + Math.cos(side) * away, gy = f.y + Math.sin(side) * away;
    if (f.form === FORM.row) { gx = f.x + (s - 1.5) * 2.2; gy = f.y + away; }
    const dm = far(gx, gy, site.mid.x, site.mid.y); if (f.form === FORM.square && dm > site.r - 1.2) { gx = site.mid.x + ((gx - site.mid.x) / dm) * (site.r - 1.2); gy = site.mid.y + ((gy - site.mid.y) / dm) * (site.r - 1.2); }
    const door = doors.sort((a, c) => far(...me, a.x, a.y) - far(...me, c.x, c.y))[0], d = door ? far(...me, door.x, door.y) : 99;
    // (up to the last doors of a row, wherever in it they stand)
    if (f.form === FORM.row && door && Math.abs(door.x - gx) > 3) gx = door.x + (s - 1.5) * 0.8;
    move = go(gx, gy);
    if (door && now.phase !== OATH_PHASE.forms && d < 7 && (p.way && p.way !== 'fire' || !doorsNow(w).some((o) => o.form === f.form && o.burnt && far(o.x, o.y, door.x, door.y) < 2.8 && active < 2))) {
      at = [door.x, door.y, -2];
      const one = (el: number, hold: number): Spell | null => (has(el) ? [[el], BTN.force, hold] : null), mixed = !p.way;
      cast = p.way === 'earth' ? one(EL.earth, 2) : p.way === 'spark' ? (door.soaked ? one(EL.lightning, 60) : one(EL.water, 50))
        : p.way === 'frost' ? (door.frozen ? (has(EL.water, EL.cold) ? [[EL.water, EL.cold], BTN.force, 2] : one(EL.earth, 2)) : door.soaked ? one(EL.cold, 60) : one(EL.water, 50))
        : mixed && has(EL.fire, EL.earth) ? [[EL.fire, EL.earth], BTN.force, 2] : d < 6.5 && has(EL.fire, EL.arcane) ? [[EL.fire, EL.arcane], BTN.force, 60] : has(EL.fire) && !mixed ? [[EL.fire], BTN.force, 70] : has(EL.earth) && mixed ? [[EL.earth], BTN.force, 2] : null;
    }
  } else if (now.phase === OATH_PHASE.waits && !row) { const out = markerOf(w.def, 'out-0')!; move = me[1] > out.y + 1 ? go(out.x, out.y) : go(site.mid.x + s - 1.5, site.mid.y + 8); }
  else if (now.phase === OATH_PHASE.open) move = go(site.mid.x, site.mid.y);
  // a spell begun is ended at what it was begun at
  const aim = m.plan.length || m.hold > 0 ? p.aims[s] : at, x = aim[2] >= 0 ? b.x[aim[2]] : aim[0], y = aim[2] >= 0 ? b.y[aim[2]] : aim[1], look = { aimX: (x - me[0]) * 32, aimY: (y - me[1]) * 32 };
  if (m.plan.length) return quantize({ ...NO_INPUT, ...move, ...look, press0: m.plan.shift()!, press1: m.plan.shift() ?? 0 });
  if (m.hold > 0) { m.hold--; return quantize({ ...NO_INPUT, ...move, ...look, buttons: m.button }); }
  if (m.rest > 0) { m.rest--; return quantize({ ...NO_INPUT, ...move, ...look }); }
  if (cast) { [m.plan, m.button, m.hold] = [[...cast[0]], cast[1], cast[2]]; m.rest = 14; p.aims[s] = at; }
  return quantize({ ...NO_INPUT, ...move, ...look });
}
/** One tick of the fight, and what it cost each of them. */
export function oathOnce(w: World, p: Party): void {
  const b = w.bodies, was = [0, 1, 2, 3].map((s) => b.hp[s]), up = [0, 1, 2, 3].map((s) => !b.downed[s]);
  step(w, Array.from({ length: MAX_SEATS }, (_, s) => (w.seats.active[s] && !b.downed[s] ? seatInput(w, s, p) : NO_INPUT)));
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && up[s]) { p.lost[s] += Math.max(0, was[s] - Math.max(0, b.downed[s] ? 0 : b.hp[s])); if (b.downed[s]) p.falls++; }
}
