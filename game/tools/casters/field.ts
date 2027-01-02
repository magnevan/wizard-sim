/** Enemy casters on a bare field, as they are and as proposed, for the page beside this file. The bodies move by the game's own rules; the proposed spells are this page's own sketch. README.md. */
import { ARCH, ARCHETYPES, EL, HUNT, KIND, MAX_SEATS, giveElement, paneOf, spawnEnemy, type World } from '../../packages/sim/src';
import { castHeld, castSpec } from '../../packages/sim/src/casters';
import { placeRadius } from '../../packages/sim/src/effects';
import { hitGlass } from '../../packages/sim/src/enemy-magic';
import { clearWay } from '../../packages/sim/src/nav';
import { GROUNDS, field, flee, look, ready, tick, type Dot } from '../chase/chase';

export { GROUNDS, flee, look, ready };
export type Kind = 'fire' | 'cold' | 'life' | 'shield' | 'bones';
/** Numbers of the proposal, in u and s. */
export const IDEA = {
  /** Who casts keeps up with the fight: u/s at a run (today none of them runs). */
  run: 5.2,
  fire: { warns: 1, burns: 4.5, rests: 2.5, ahead: 3.2, long: 9, bite: 10, burn: 12 },
  cold: { warns: 0.8, lasts: 8, rests: 3, v: 3.4, r: 2.8, slow: 0.6, grace: 1, harm: 12 },
  life: { reach: 13, mends: 18, yours: 8, wide: 0.7 },
  shield: { wide: 7, ahead: 1.8, v: 4, hp: 130, again: 7 },
  bones: { calls: 1.1, rests: 1.6, lies: 2, climbs: 1.5, health: 0.7, most: 9 },
};
/** What the player has: a shot at a spot, a burst round them, a short Blink. */
export const HANDS = { health: 200, shot: 30, reach: 13, again: 0.8, burst: 100, r: 4, every: 7, blink: 7, blinks: 6 };
interface Scene { casters: Kind[]; ground: string; with: [arch: number, n: number][]; small: number }
export const SCENES: Record<string, Scene> = {
  fire: { casters: ['fire'], ground: 'open', with: [], small: 22 },
  cold: { casters: ['cold'], ground: 'walls', with: [[ARCH.caster, 2]], small: 14 },
  life: { casters: ['life'], ground: 'open', with: [[ARCH.deadKnight, 1], [ARCH.cultBruiser, 1]], small: 6 },
  shield: { casters: ['shield'], ground: 'open', with: [[ARCH.caster, 5]], small: 10 },
  bones: { casters: ['bones'], ground: 'open', with: [], small: 12 },
  two: { casters: ['fire', 'cold'], ground: 'boulders', with: [[ARCH.cultBruiser, 1]], small: 16 },
};
export type Shape = { k: 'mark' | 'fire'; line: [number, number][]; u: number } | { k: 'pool' | 'ring'; x: number; y: number; r: number; u: number } | { k: 'cloud'; x: number; y: number; r: number; u: number } | { k: 'mend' | 'frost' | 'glass' | 'call'; x: number; y: number; x2: number; y2: number; u: number } | { k: 'bones'; x: number; y: number; u: number };
interface Caster { i: number; kind: Kind; t: number; on: number; at: number; line: [number, number][]; x: number; y: number; x2: number; y2: number; hp: number; in: number }
export interface Field { w: World; idea: boolean; casters: Caster[]; bones: { x: number; y: number; t: number; by: number }[]; up: Map<number, [number, number]>; hp: number; secs: number; over: '' | 'won' | 'down'; shotT: number; burstT: number; blinkT: number; took: Record<string, number>; raised: number; mended: number; /** What today's casters have dealt that hasn't been taken off the health yet. */ due: number }
const S = 60, body = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
const E: Record<Kind, number> = { fire: EL.fire, cold: EL.cold, life: EL.life, shield: EL.shield, bones: 0 };

export function begin(seed: number, scene: string, idea: boolean): Field {
  const s = SCENES[scene], w = field(seed, s.small, false, s.ground, s.casters[0] === 'bones' ? 'skeletons' : 'goblins'), run = HUNT.run as Record<string, number>;
  Object.assign(HUNT, { block: 12, round: 1, ring: 1, big: 2.5, bend: 25 });
  for (const a of ['cult-priest', 'necromancer']) run[a] = idea ? IDEA.run : 0;
  for (const [arch, n] of s.with) for (let k = 0; k < n; k++) spawnEnemy(w, arch, -13.5 - (k % 2), (k - (n - 1) / 2) * 3);
  const casters = s.casters.map((kind, k): Caster => {
    const i = spawnEnemy(w, kind === 'bones' ? ARCH.necromancer : idea ? ARCH.cultPriest : ARCH.shaman, -15.5, (k - (s.casters.length - 1) / 2) * 6);
    if (E[kind]) giveElement(w, i, E[kind]);
    return { i, kind, t: -S, on: 0, at: -1, line: [], x: 0, y: 0, x2: 0, y2: 0, hp: 0, in: 0 };
  });
  return { w, idea, casters, bones: [], up: new Map(), hp: HANDS.health, secs: 0, over: '', shotT: 0, burstT: 0, blinkT: 0, took: {}, raised: 0, mended: 0, due: 0 };
}

/** u from (x, y) to the line a-b, and how far along it, 0..1. */
function off(x: number, y: number, ax: number, ay: number, bx: number, by: number): [number, number] { const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return [Math.hypot(x - ax - dx * k, y - ay - dy * k), k]; }
const cross = (a: number[], b: number[]): boolean => { const o = (p: number, q: number, r: number, s: number, t: number, u: number) => Math.sign((r - p) * (u - q) - (s - q) * (t - p)); return o(a[0], a[1], a[2], a[3], b[0], b[1]) !== o(a[0], a[1], a[2], a[3], b[2], b[3]) && o(b[0], b[1], b[2], b[3], a[0], a[1]) !== o(b[0], b[1], b[2], b[3], a[2], a[3]); };
const nearLine = (x: number, y: number, l: [number, number][]): number => l.slice(1).reduce((d, p, k) => Math.min(d, off(x, y, ...l[k], ...p)[0]), 99);
/** The panes that stand: the sketch's, and the game's own. */
function panes(f: Field): { at: [number, number, number, number]; c?: Caster; k?: number }[] {
  const wl = f.w.walls;
  if (f.idea) return f.casters.filter((c) => c.kind === 'shield' && c.hp > 0 && body(f.w, c.i)).map((c) => ({ at: [c.x, c.y, c.x2, c.y2], c }));
  return f.casters.map((c) => paneOf(f.w, c.i)).filter((k) => k >= 0).map((k) => ({ at: [wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]], k }));
}
/** `dmg` from the wizard at enemy i or at a spot: true when glass took it. */
function stopped(f: Field, x: number, y: number, dmg: number): boolean {
  const b = f.w.bodies;
  for (const p of panes(f)) if (cross([b.x[0], b.y[0], x, y], p.at)) { if (p.c) p.c.hp -= dmg; else hitGlass(f.w, p.k!, dmg, 0); return true; }
  return false;
}
function hurt(f: Field, i: number, dmg: number): void {
  const b = f.w.bodies; b.hp[i] -= dmg; b.lastHit[i] = f.w.clock[0];
  const c = f.casters.find((q) => q.i === i); if (c && b.hp[i] > 0 && c.kind !== 'shield' && !(c.on === 2)) { c.on = 0; c.t = -S * 1.2; } // (any hit breaks off what he is casting; what he has laid stays)
}
/** A shot towards (x, y): the first enemy near that line, as far as it reaches. */
export function shoot(f: Field, x: number, y: number): [number, number] | null {
  const b = f.w.bodies; if (f.shotT > 0 || f.over) return null;
  f.shotT = HANDS.again * S;
  const dx = x - b.x[0], dy = y - b.y[0], d = Math.hypot(dx, dy) || 1, ex = b.x[0] + dx / d * HANDS.reach, ey = b.y[0] + dy / d * HANDS.reach; let best = -1, bk = 1;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (body(f.w, i)) { const [o, k] = off(b.x[i], b.y[i], b.x[0], b.y[0], ex, ey); if (o < b.r[i] + 0.35 && k < bk) { bk = k; best = i; } }
  const tx = best < 0 ? ex : b.x[best], ty = best < 0 ? ey : b.y[best];
  if (!clearWay(f.w, b.x[0], b.y[0], tx, ty)) return [b.x[0] + (tx - b.x[0]) * 0.5, b.y[0] + (ty - b.y[0]) * 0.5];
  if (!stopped(f, tx, ty, HANDS.shot) && best >= 0) hurt(f, best, HANDS.shot);
  return [tx, ty];
}
export function burst(f: Field): boolean {
  const b = f.w.bodies; if (f.burstT > 0 || f.over) return false;
  f.burstT = HANDS.every * S; let spent = false;
  const saved = panes(f).map((p) => p.at);
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (body(f.w, i) && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < HANDS.r + b.r[i]) {
    if (saved.some((at) => cross([b.x[0], b.y[0], b.x[i], b.y[i]], at))) { if (!spent) { spent = true; stopped(f, b.x[i], b.y[i], HANDS.burst); } } else hurt(f, i, HANDS.burst);
  }
  return true;
}
export function blink(f: Field, mx: number, my: number): boolean {
  const b = f.w.bodies; if (f.blinkT > 0 || f.over || !(mx || my)) return false;
  for (let d = HANDS.blink; d > 1; d -= 0.5) { const x = b.x[0] + mx * d, y = b.y[0] + my * d; if (Math.abs(x) < 29 && Math.abs(y) < 19 && clearWay(f.w, b.x[0], b.y[0], x, y)) { b.x[0] = x; b.y[0] = y; f.blinkT = HANDS.blinks * S; return true; } }
  return false;
}
function lose(f: Field, what: string, n: number): void { if (n <= 0 || f.over) return; f.hp -= n; f.took[what] = (f.took[what] ?? 0) + n; if (f.hp <= 0) f.over = 'down'; }

/** One tick with the wizard walking towards (mx, my). Returns the health it cost. */
export function play(f: Field, mx: number, my: number): number {
  if (f.over) return 0;
  const { w } = f, b = w.bodies, was = f.hp, x0 = b.x[0], y0 = b.y[0];
  const cloud = f.casters.find((c) => c.kind === 'cold' && c.on === 2 && Math.hypot(b.x[0] - c.x, b.y[0] - c.y) < IDEA.cold.r), k = cloud ? IDEA.cold.slow : 1;
  const caster = f.casters.map((c) => c.i);
  const { lost } = tick(w, mx * k, my * k);
  // (a spray tells its harm in lumps, and the ground's fire names nobody: here only the casters light any)
  for (const e of w.events) if (e.kind === 'hit' && e.who === 0 && (caster.includes(e.by ?? e.src ?? -1) || (e.dot && e.look === EL.fire))) f.due += e.amount ?? 0;
  const own = Math.min(f.due, lost); f.due -= own;
  lose(f, 'casters', own); lose(f, 'the rest', lost - own);
  f.secs += 1 / S; for (const q of ['shotT', 'burstT', 'blinkT'] as const) if (f[q] > 0) f[q]--;
  if (f.idea) for (const c of f.casters) { if (body(w, c.i)) cast(f, c); else { c.on = c.kind === 'fire' || c.kind === 'cold' ? c.on : 0; lingers(f, c); } }
  for (const p of panes(f)) if (cross([x0, y0, b.x[0], b.y[0]], p.at) || off(b.x[0], b.y[0], ...p.at)[0] < Math.min(0.6, off(x0, y0, ...p.at)[0])) { b.x[0] = x0; b.y[0] = y0; }
  const bones = f.casters.find((c) => c.kind === 'bones');
  if (bones && f.idea) {
    for (const [i, [x, y]] of f.up) if (!body(w, i) && body(w, bones.i)) { f.bones.push({ x, y, t: 0, by: 0 }); f.up.delete(i); }
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (body(w, i) && b.arch[i] === ARCH.skeleton) f.up.set(i, [b.x[i], b.y[i]]);
    if (!body(w, bones.i)) { f.bones = []; for (const i of f.up.keys()) b.hp[i] = 0; }
    for (const q of f.bones) q.t++;
  }
  if (!look(w).length) f.over = 'won';
  return was - f.hp;
}
/** What he has laid goes on by itself. */
function lingers(f: Field, c: Caster): void {
  const b = f.w.bodies, x = b.x[0], y = b.y[0];
  if (c.kind === 'fire' && c.on === 2) {
    if (nearLine(x, y, c.line) < 0.75) { lose(f, 'casters', (c.in ? 0 : IDEA.fire.bite) + IDEA.fire.burn / S); c.in = 1; } else c.in = 0;
    if (++c.t > IDEA.fire.burns * S) { c.on = 0; c.t = -IDEA.fire.rests * S; }
  } else if (c.kind === 'cold' && c.on === 2) {
    const d = Math.hypot(x - c.x, y - c.y) || 1, v = Math.min(d, IDEA.cold.v / S); c.x += (x - c.x) / d * v; c.y += (y - c.y) / d * v;
    c.in = d < IDEA.cold.r ? c.in + 1 : 0; if (c.in > IDEA.cold.grace * S) lose(f, 'casters', IDEA.cold.harm / S);
    if (++c.t > IDEA.cold.lasts * S) { c.on = 0; c.t = -IDEA.cold.rests * S; }
  }
}
function cast(f: Field, c: Caster): void {
  const { w } = f, b = w.bodies, m = w.magic!, x = b.x[0], y = b.y[0], d = Math.hypot(x - b.x[c.i], y - b.y[c.i]), stun = b.stun[c.i] || b.down[c.i];
  m.cast[c.i] = c.on === 1 ? 1 : 0; // (he stands while he casts)
  if (c.kind === 'fire') {
    if (c.on === 0 && ++c.t >= 0 && d < 14 && !stun) {
      // across the way you run; on your far side from his friends if you stand
      const v = Math.hypot(b.vx[0], b.vy[0]), foes = look(w), gx = foes.reduce((a, e) => a + e.x, 0) / foes.length, gy = foes.reduce((a, e) => a + e.y, 0) / foes.length, q = Math.hypot(x - gx, y - gy) || 1;
      const ux = v > 1 ? b.vx[0] / v : (x - gx) / q, uy = v > 1 ? b.vy[0] / v : (y - gy) / q, o = IDEA.fire, r = 6, far = v * o.warns + o.ahead;
      const ox = x + ux * (far - r), oy = y + uy * (far - r), a0 = Math.atan2(uy, ux); c.line = Array.from({ length: 13 }, (_, k): [number, number] => { const a = a0 + (k / 12 - 0.5) * o.long / r; return [ox + Math.cos(a) * r, oy + Math.sin(a) * r]; });
      c.on = 1; c.t = 0;
    } else if (c.on === 1 && ++c.t >= IDEA.fire.warns * S) { c.on = 2; c.t = 0; c.in = 0; }
    else if (c.on === 2) lingers(f, c);
  } else if (c.kind === 'cold') {
    if (c.on === 0 && ++c.t >= 0 && d < 15 && !stun) { c.on = 1; c.t = 0; } else if (c.on === 1 && ++c.t >= IDEA.cold.warns * S) { c.on = 2; c.t = 0; c.in = 0; c.x = b.x[c.i]; c.y = b.y[c.i]; } else if (c.on === 2) lingers(f, c);
  } else if (c.kind === 'life') {
    let best = -1, least = 1; for (let i = MAX_SEATS; i < b.kind.length; i++) if (body(w, i) && i !== c.i && b.maxHp[i] >= 100 && Math.hypot(b.x[i] - b.x[c.i], b.y[i] - b.y[c.i]) < IDEA.life.reach && clearWay(w, b.x[c.i], b.y[c.i], b.x[i], b.y[i]) && b.hp[i] / b.maxHp[i] < least) { least = b.hp[i] / b.maxHp[i]; best = i; }
    if (c.t < 0) { c.t++; c.at = -1; c.on = 0; return; }
    c.at = best; c.on = best >= 0 && !stun ? 1 : 0; if (!c.on) return;
    if (off(x, y, b.x[c.i], b.y[c.i], b.x[best], b.y[best])[0] < IDEA.life.wide) { c.in = 1; f.hp = Math.min(HANDS.health, f.hp + IDEA.life.yours / S); } else { c.in = 0; const n = Math.min(b.maxHp[best] - b.hp[best], IDEA.life.mends / S); b.hp[best] += n; f.mended += n; }
  } else if (c.kind === 'shield') {
    // before the friends nearest to you, and on with them
    if (c.hp <= 0) { if (c.on) { c.on = 0; c.t = -IDEA.shield.again * S; } if (++c.t < 0 || stun) return; c.hp = IDEA.shield.hp; c.on = 2; c.in = 0; }
    const front = look(w).filter((e) => e.arch !== ARCH.cultPriest && Math.hypot(e.x - x, e.y - y) < 16).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y)).filter((e) => e.arch === ARCH.caster), on = front.length ? front : look(w);
    const gx = on.reduce((a, e) => a + e.x, 0) / on.length, gy = on.reduce((a, e) => a + e.y, 0) / on.length, q = Math.hypot(x - gx, y - gy) || 1, ux = (x - gx) / q, uy = (y - gy) / q, far = Math.min(Math.max(IDEA.shield.ahead, q - 5), q - 1.5);
    let mx = gx + ux * far, my = gy + uy * far; const now = [(c.x + c.x2) / 2, (c.y + c.y2) / 2], s = Math.hypot(mx - now[0], my - now[1]); if (c.in && s > IDEA.shield.v / S) { mx = now[0] + (mx - now[0]) / s * IDEA.shield.v / S; my = now[1] + (my - now[1]) / s * IDEA.shield.v / S; }
    let a = Math.atan2(y - my, x - mx); if (c.in) { const was = Math.atan2(c.y2 - c.y, c.x2 - c.x) - Math.PI / 2; let t = a - was; t = Math.atan2(Math.sin(t), Math.cos(t)); a = was + Math.max(-0.7 / S, Math.min(0.7 / S, t)); }
    const h = IDEA.shield.wide / 2, to = [mx + Math.sin(a) * h, my - Math.cos(a) * h, mx - Math.sin(a) * h, my + Math.cos(a) * h] as const;
    // (it stops before a wizard in its way, and never goes through them)
    if (c.in && off(x, y, ...to)[0] < Math.min(1, off(x, y, c.x, c.y, c.x2, c.y2)[0])) return;
    c.in = 1; [c.x, c.y, c.x2, c.y2] = to;
  } else {
    const o = IDEA.bones; if (stun) { c.on = 0; c.t = -o.rests * S; return; }
    if (c.on === 0) { if (++c.t < 0) return; const up = look(w).filter((e) => e.arch === ARCH.skeleton).length, n = f.bones.findIndex((q) => q.t > o.lies * S); if (n < 0 || up >= o.most) return; c.at = n; c.on = 1; c.t = 0; } else if (++c.t >= o.calls * S) {
      const q = f.bones.splice(c.at, 1)[0], i = q ? spawnEnemy(w, ARCH.skeleton, q.x, q.y, { hpMult: o.health }) : -1; if (i >= 0) { b.down[i] = o.climbs * S; f.raised++; } c.on = 0; c.t = -o.rests * S;
    }
  }
}
export function shapes(f: Field): Shape[] {
  const { w } = f, b = w.bodies, m = w.magic!, out: Shape[] = [];
  for (const q of f.bones) out.push({ k: 'bones', x: q.x, y: q.y, u: 1 });
  for (const c of f.casters) {
    const i = c.i, x = b.x[i], y = b.y[i], live = body(w, i);
    if (f.idea) {
      if (c.kind === 'fire' && c.on) out.push({ k: c.on === 1 ? 'mark' : 'fire', line: c.line, u: c.on === 1 ? c.t / (IDEA.fire.warns * S) : 1 - c.t / (IDEA.fire.burns * S) });
      if (c.kind === 'cold' && c.on) out.push(c.on === 1 ? { k: 'cloud', x, y, r: IDEA.cold.r * c.t / (IDEA.cold.warns * S), u: 0.4 } : { k: 'cloud', x: c.x, y: c.y, r: IDEA.cold.r, u: Math.min(1, (IDEA.cold.lasts * S - c.t) / S) });
      if (c.kind === 'life' && c.on && live && body(w, c.at)) out.push({ k: 'mend', x, y, x2: c.in ? b.x[0] : b.x[c.at], y2: c.in ? b.y[0] : b.y[c.at], u: 1 });
      if (c.kind === 'bones' && c.on && live && f.bones[c.at]) out.push({ k: 'call', x, y, x2: f.bones[c.at].x, y2: f.bones[c.at].y, u: c.t / (IDEA.bones.calls * S) });
    } else if (c.kind !== 'bones') {
      const r = c.kind === 'fire' ? placeRadius(w, i, castSpec(EL.fire)) : 0;
      if (c.kind === 'fire' && m.laid[i] > 0) out.push({ k: 'pool', x: m.lx[i], y: m.ly[i], r, u: 1 });
      if (live && m.cast[i]) { if (c.kind === 'fire' && !castHeld(w, i)) out.push({ k: 'ring', x: m.cx[i], y: m.cy[i], r, u: m.cast[i] / S }); if (castHeld(w, i) && (c.kind === 'cold' || c.kind === 'life')) out.push({ k: c.kind === 'cold' ? 'frost' : 'mend', x, y, x2: m.cx[i], y2: m.cy[i], u: 1 }); }
    }
  }
  for (const p of panes(f)) out.push({ k: 'glass', x: p.at[0], y: p.at[1], x2: p.at[2], y2: p.at[3], u: p.c ? p.c.hp / IDEA.shield.hp : 1 });
  return out;
}
export const isCaster = (f: Field, d: Dot): Kind | undefined => f.casters.find((c) => Math.abs(f.w.bodies.x[c.i] - d.x) < 1e-6 && Math.abs(f.w.bodies.y[c.i] - d.y) < 1e-6 && body(f.w, c.i))?.kind;
/** What a scripted wizard does this tick: runs for room, and round fire; shoots the caster first (`first`) or whoever is nearest; bursts on three. */
export function pilot(f: Field, first: boolean): [number, number] {
  const b = f.w.bodies, foes = look(f.w), dist = (d: Dot) => Math.hypot(d.x - b.x[0], d.y - b.y[0]), c = first ? foes.find((d) => isCaster(f, d)) : undefined, near = [...foes].sort((p, q) => dist(p) - dist(q))[0];
  if (foes.filter((d) => dist(d) < HANDS.r).length >= 3) burst(f);
  const t = c && dist(c) < HANDS.reach - 1 ? c : near; if (t && f.shotT <= 0) shoot(f, t.x, t.y);
  let go = flee(f.w); if (foes.length <= 2 && near && dist(near) > 7) { const d = dist(near); go = [(near.x - b.x[0]) / d, (near.y - b.y[0]) / d]; } else if (c && dist(c) > HANDS.reach - 2) { const d = dist(c); go = [go[0] * 0.5 + (c.x - b.x[0]) / d, go[1] * 0.5 + (c.y - b.y[0]) / d]; }
  const ahead = (g: [number, number]) => shapes(f).some((s) => (s.k === 'fire' || (s.k === 'mark' && s.u > 0.4)) && [1, 2, 3].some((q) => nearLine(b.x[0] + g[0] * q, b.y[0] + g[1] * q, s.line) < 1));
  for (let k = 1; k < 8 && ahead(go); k++) { const a = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.75, [gx, gy] = flee(f.w); go = [gx * Math.cos(a) - gy * Math.sin(a), gx * Math.sin(a) + gy * Math.cos(a)]; }
  const l = Math.hypot(...go) || 1; return [go[0] / l, go[1] / l];
}
export const nameOf = (arch: number): string => ARCHETYPES[arch].name;
