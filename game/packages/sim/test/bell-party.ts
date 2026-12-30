/** A scripted party that plays the last fight of "The supper bell" the intended way (bell.ts): for its tests and for measuring it. */
import {
  ARCH, ARCHETYPES, BELL, BELL_LINK, BELL_PHASE, BELL_SPOT, BTN, COOK, EL, KIND, MAX_SEATS, N_EL, NO_INPUT, RUSHES, TROLL, archesNow, bellSite, burnsNow, cookNow, isBellPlace, isCook, newBotMemory, quantize, rushNow, SURF, surfAt, smellOf, splashesNow, step, towerNow, trollNow,
  type BotMemory, type PlayerInput, type World,
} from '../src';
import { wayNear } from '../src/nav';

type At = readonly [number, number, number];
export interface Party { minds: BotMemory[]; aims: At[]; /** The one element they hurt with, or 0: whatever they have. */ el: number; /** Health each has lost, by what did it, and falls. */ lost: number[]; harm: Record<string, number>; falls: number; /** Tick each round began, by phase. */ began: number[]; /** How often a knock of theirs brought it, and it knocked the Cook's lid off. */ rung: number }
export const party = (el = 0): Party => ({ minds: Array.from({ length: MAX_SEATS }, newBotMemory), aims: Array.from({ length: MAX_SEATS }, () => [0, 0, -1] as const), el, lost: [0, 0, 0, 0], harm: {}, falls: 0, began: [], rung: 0 });
const far = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
type Spell = [number[], number, number];

function seatInput(w: World, s: number, p: Party): PlayerInput {
  const b = w.bodies, m = p.minds[s], me = [b.x[s], b.y[s]] as const, site = bellSite(w), st = w.bell!.state, phase = st[0], troll = trollNow(w), cook = cookNow(w)!, arches = archesNow(w, site), rush = rushNow(w);
  if (phase === BELL_PHASE.won) return NO_INPUT;
  const has = (...els: number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1), n = w.seats.active.reduce((a, x) => a + x, 0);
  const go = (x: number, y: number, near = 0.35): [number, number] => { if (far(...me, x, y) < near) return [0, 0]; const [wx, wy] = near && far(...me, x, y) > 1 ? wayNear(w, s, x, y) : [x, y], dx = wx - me[0], dy = wy - me[1], l = Math.hypot(dx, dy) || 1; return [(dx / l) * 127, (dy / l) * 127]; };
  /** Through the gate and round nothing else. */
  const to = (x: number, y: number, near = 0.35): [number, number] => ((me[1] > site.gate.y + 0.5) !== (y > site.gate.y + 0.5) && Math.abs(me[0] - site.gate.x) > 2 ? go(site.gate.x, site.gate.y + (me[1] > site.gate.y ? 1.8 : -1.8)) : go(x, y, near));
  const from = (x: number, y: number): [number, number] => { const [ax, ay] = go(x, y, 0); return [-ax, -ay]; };
  const harm = (d: number): Spell | null => {
    if (p.el) return has(p.el) ? [[p.el], BTN.force, p.el === EL.earth ? 2 : 60] : null;
    return d < 6 && has(EL.fire, EL.arcane) ? [[EL.fire, EL.arcane], BTN.force, 70] : has(EL.arcane, EL.lightning) && d < 9 ? [[EL.arcane, EL.lightning], BTN.force, 70] : has(EL.earth) ? [[EL.earth], BTN.force, 2] : d < 6 && has(EL.fire) ? [[EL.fire], BTN.force, 60] : has(EL.arcane) ? [[EL.arcane], BTN.force, 60] : d < 6 && has(EL.cold) ? [[EL.cold], BTN.force, 50] : null;
  };
  let move: [number, number] = [0, 0], at: At = p.aims[s], cast: Spell | null = null;
  const foes: number[] = [];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !isBellPlace(w, i) && !isCook(w, i) && b.arch[i] !== ARCH.bellTroll && b.arch[i] !== ARCH.bellLid && !(phase === BELL_PHASE.gate && b.y[i] < site.gate.y + 0.5) && Math.abs(b.x[i] - site.gate.x) < 24) foes.push(i);
  const foe = foes.reduce((a, i) => (a < 0 || far(...me, b.x[i], b.y[i]) < far(...me, b.x[a], b.y[a]) ? i : a), -1), fd = foe < 0 ? 99 : far(...me, b.x[foe], b.y[foe]);
  const shoot = (i: number, d = 6.5): void => { const e = far(...me, b.x[i], b.y[i]); at = [b.x[i], b.y[i], i]; if (e > d) move = to(b.x[i], b.y[i]); if (e < 8) cast = harm(e - b.r[i]); };
  const mate = [0, 1, 2, 3].find((i) => i !== s && w.seats.active[i] && b.downed[i]);
  const leader = [0, 1, 2, 3].find((i) => w.seats.active[i] && !b.downed[i]) === s;
  if (b.hp[s] < 62 && has(EL.life)) { cast = [[EL.life], BTN.self, 2]; at = [me[0] + 1, me[1], -1]; }
  else if (mate !== undefined && has(EL.life) && fd > 2.5) { const d = far(...me, b.x[mate], b.y[mate]); if (d > 2.5) move = to(b.x[mate], b.y[mate]); if (d < 4) { cast = [[EL.life], BTN.force, 80]; at = [b.x[mate], b.y[mate], mate]; } }
  else if (phase <= BELL_PHASE.gate) {
    const g = arches[2], [sx, sy] = [g.x + BELL_SPOT.x, g.y + BELL_SPOT.y], called = g.calls;
    if (phase === BELL_PHASE.waits) move = go(site.gate.x + s, site.gate.y + 15);
    else if (called) { move = far(...me, g.x + BELL_LINK.x, g.y) < 9 ? go(site.gate.x - 7 + s, site.gate.y + 9) : [0, 0]; if (fd < 7) { at = [b.x[foe], b.y[foe], foe]; cast = harm(fd); } }
    else if (fd < (leader && !g.wrapped && fd > 2.4 ? 0 : 5)) { shoot(foe); if (fd < 1.8) move = from(b.x[foe], b.y[foe]); }
    else if (leader && troll && troll.does !== TROLL.batters) { if (g.wrapped) { at = [g.x + BELL_LINK.x, g.y + 0.5, -1]; if (far(...me, sx, sy) > 2.2) move = go(sx, sy); else cast = harm(3); } else move = go(sx, sy, 0.5); }
    else if (foe >= 0) shoot(foe);
  } else if (phase === BELL_PHASE.yard) {
    const t = towerNow(w, site), sham = foes.find((i) => b.arch[i] === ARCH.shaman);
    if (cook.does === COOK.open || cook.does === COOK.foot) shoot(cook.i, 5);
    else if (fd < 3.2) { shoot(foe); if (fd < 1.8) move = from(b.x[foe], b.y[foe]); }
    else if (sham !== undefined && !p.el || sham !== undefined && p.el !== EL.arcane) shoot(sham!);
    else { const l = t.legs.filter((q) => q.up && !(q.glass && p.el !== EL.arcane && p.el)).sort((a, c) => far(...me, a.x, a.y) - far(...me, c.x, c.y))[0]; if (l) { const d = far(...me, l.x, l.y); at = [l.x, l.y, -1]; if (d > 5) move = to(l.x, l.y); else if (d < 3.6) move = from(site.tower.x, site.tower.y); if (d < 6) cast = harm(d); } }
  } else if (rush) {
    const T0 = troll!, tx = b.x[T0.i], ty = b.y[T0.i], dx = b.x[cook.i] - tx, dy = b.y[cook.i] - ty, l = Math.hypot(dx, dy) || 1;
    if (cook.does === COOK.open || !cook.lids && !cook.lid) shoot(cook.i, 5);
    else if (T0.does !== TROLL.licks) move = to(site.gate.x + (s - 1.5) * 2, site.gate.y - 9);
    else if (rush.does === RUSHES.run || (rush.does === RUSHES.shake && rush.k > 0.68)) { const c = Math.cos(rush.face * 2 * Math.PI), sn = Math.sin(rush.face * 2 * Math.PI), side = (me[0] - rush.x) * -sn + (me[1] - rush.y) * c, on = Math.abs(side) < 3.8; if (on) { const q = me[1] - site.gate.y > -3 ? Math.sign(me[0] - tx || 1) * Math.sign(-sn || 1) : Math.sign(side || 1); move = [-sn * q * 127, c * q * 127]; } }
    else { move = to(tx + (dx / l) * (4.3 + s * 0.8), ty + (dy / l) * (4.3 + s * 0.8)); at = [b.x[cook.i], b.y[cook.i], cook.i]; if (far(...me, b.x[cook.i], b.y[cook.i]) < 8) cast = harm(5); }
  } else {
    const T0 = troll!, tx = b.x[T0.i], ty = b.y[T0.i], td = far(...me, tx, ty), cx = b.x[cook.i], cy = b.y[cook.i];
    if (cook.does === COOK.open || !cook.lid) { shoot(cook.i, 5); if (td < 4) move = from(tx, ty); }
    else if (T0.victim === s) { const d = far(...me, cx, cy); /* it comes after me: past him */ move = d > 2.4 ? to(cx + ((cx - tx) / (far(cx, cy, tx, ty) || 1)) * 2, cy + ((cy - ty) / (far(cx, cy, tx, ty) || 1)) * 2) : from(tx, ty); at = [cx, cy, cook.i]; if (d < 7) cast = harm(d); }
    else if (fd < 3) { shoot(foe); if (fd < 1.8 || (b.arch[foe] === ARCH.brute && fd < 4.5)) move = from(b.x[foe], b.y[foe]); }
    else { shoot(cook.i, 6); if (td < 5) move = from(tx, ty); }
  }
  // out of the way of what it sees coming
  const stew = splashesNow(w).find((q) => q.k > 0.3 && far(...me, q.x, q.y) < BELL.cook.stew.r + 0.7), fire = burnsNow(w).find((q) => far(...me, q.x, q.y) < 1.9);
  if (stew && !(rush && rush.does === RUSHES.run)) move = from(stew.x, stew.y + 0.01); else if (fire && !(rush && rush.does === RUSHES.run)) move = from(fire.x, fire.y + 0.01);
  if (!stew && surfAt(w, ...me) === SURF.fire) { const c = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [Math.cos(k * 0.785), Math.sin(k * 0.785)] as const).find(([x, y]) => surfAt(w, me[0] + x * 1.6, me[1] + y * 1.6) !== SURF.fire); if (c) move = [c[0] * 127, c[1] * 127]; }
  const shield = b.hp[s] > 60 && fd > 1.9 ? undefined : foes.find((i) => b.arch[i] === ARCH.shieldbearer && far(...me, b.x[i], b.y[i]) < 3.4);
  if (shield !== undefined && !stew) move = from(b.x[shield], b.y[shield]);
  if (troll && (troll.does === TROLL.swats || troll.does === TROLL.hunts || troll.does === TROLL.batters) && far(...me, b.x[troll.i], b.y[troll.i]) < 6.5) move = from(b.x[troll.i], b.y[troll.i]);
  const gx = me[0] - site.gate.x, gy = me[1] - site.gate.y; // (from the gate: in the room that is where 0, 0 is)
  if (Math.abs(gx) > 16 && Math.sign(move[0]) === Math.sign(gx)) move = [0, Math.abs(move[1]) > 30 ? Math.sign(move[1]) * 127 : -Math.sign(Math.round(gy - (gy > 0 ? 12 : -12))) * 127];
  if (Math.abs(gx) > 16 && !move[0] && !move[1] && phase === BELL_PHASE.yard) move = [-Math.sign(gx) * 127, 0];
  if (phase === BELL_PHASE.yard && Math.abs(me[0] + move[0] / 60 - site.larder.x) < 5 && me[1] < site.door.y + 1.5) move = [me[0] < site.larder.x ? 60 : 110, 90];
  // (out from between the arch and the wall, through the arch)
  if (phase === BELL_PHASE.gate && gy < 1.5 && gx > 2.4 && gx < 10.5) move = gx < 4.7 ? [127, 0] : gx < 8.4 ? [0, 127] : [127, 0];
  const aim = m.plan.length || m.hold > 0 ? p.aims[s] : at, x = aim[2] >= 0 ? b.x[aim[2]] : aim[0], y = aim[2] >= 0 ? b.y[aim[2]] : aim[1], rest = { moveX: move[0], moveY: move[1], aimX: (x - me[0]) * 32, aimY: (y - me[1]) * 32 };
  if (m.plan.length) return quantize({ ...NO_INPUT, ...rest, press0: m.plan.shift()!, press1: m.plan.shift() ?? 0 });
  if (m.hold > 0) { m.hold--; return quantize({ ...NO_INPUT, ...rest, buttons: m.button }); }
  if (m.rest > 0) { m.rest--; return quantize({ ...NO_INPUT, ...rest }); }
  if (cast) { [m.plan, m.button, m.hold] = [[...cast[0]], cast[1], cast[2]]; m.rest = 14; p.aims[s] = at; }
  void n; void smellOf;
  return quantize({ ...NO_INPUT, ...rest });
}
/** One tick of the fight, and what it cost each of them. */
export function bellOnce(w: World, p: Party): void {
  const b = w.bodies, was = [0, 1, 2, 3].map((s) => b.hp[s]), up = [0, 1, 2, 3].map((s) => !b.downed[s]);
  step(w, Array.from({ length: MAX_SEATS }, (_, s) => (w.seats.active[s] && !b.downed[s] ? seatInput(w, s, p) : NO_INPUT)));
  const phase = w.bell!.state[0];
  if (p.began[phase] === undefined) p.began[phase] = w.clock[0];
  for (const e of w.events) if (e.kind === 'hit' && e.who < MAX_SEATS && e.by !== undefined && e.by >= MAX_SEATS) { const what = ARCHETYPES[b.arch[e.by]].id.replace('bell-', ''); p.harm[what] = (p.harm[what] ?? 0) + (e.amount ?? 0); }
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && up[s]) { p.lost[s] += Math.max(0, was[s] - Math.max(0, b.downed[s] ? 0 : b.hp[s])); if (b.downed[s]) p.falls++; }
}
/** Round `at` until it is won: s it took, or -1. */
export function bellRound(w: World, p: Party, phase: number, most: number): number {
  const from = w.clock[0];
  while (w.clock[0] - from < 60 * most) { bellOnce(w, p); if (w.bell!.state[0] > phase) return (w.clock[0] - from) / 60; }
  return -1;
}
export const harmOf = (p: Party): string => Object.entries(p.harm).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ');
