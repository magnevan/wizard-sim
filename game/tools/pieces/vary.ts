/** One process's share of vary.mjs: fights in rooms nobody drew, each played again with one thing about it changed. A line of JSON for each room, with a result for each way it was played. */
import { KIND, MAX_SEATS, NO_INPUT, challengeNow, createWorld, findTunable, loadRoom, step } from '../../packages/sim/src';
import { CHALLENGES, PLACES, type Challenge, type Foes, type Group } from '../../packages/sim/src/challenges';
import { trialNamed } from '../../packages/client/src/trial-rules';
import { plainInput } from '../../packages/client/src/match-log';
import { Mind, SKILLS } from '../wizard/mind';

const o = JSON.parse(process.argv[2]) as { from: number; to: number; shard: number; of: number; trial: string; ask: 'walls' | 'sides' | 'waves' | 'later' | 'more'; kind: string };
if (o.trial && !trialNamed(o.trial)) throw new Error(`no trial ${o.trial} in trial-rules.ts`);
for (const [id, v] of Object.entries(trialNamed(o.trial)?.set ?? {})) findTunable(id)!.set(v);
type Line = readonly [number, number, number, number];
/** A number from 0 to 1 that depends on the try alone. */
const dice = (seed: number) => { let a = seed * 2654435761 >>> 0; return () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const cut = ([a, b, c, d]: Line): Line[] => { const n = Math.max(1, Math.floor(Math.hypot(c - a, d - b) / 8)); return Array.from({ length: n }, (_, k): Line => [a + (c - a) * k / n, b + (d - b) * k / n, a + (c - a) * (k + 1) / n, b + (d - b) * (k + 1) / n]); };

/** One try: a room, who is in it, who plays and how. */
function draw(n: number) {
  const r = dice(n + 1), int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  // (from a small room to four screens, as many small as large; who comes begins some 15 u off in all of them)
  const w = 10 * 9 ** r(), h = 20 * 3.5 ** r(), x0 = -(3 + r() * (w - 6)), x1 = x0 + w, y1 = 7 + r() * (h - 20), y0 = y1 - h, exits = pick([0, 0, 1, 2]), walls: Line[] = [];
  // (the way out is 4 u wide, in the wall behind the wizard and then in a side)
  const gap = r() * (w - 8) + x0 + 2;
  walls.push([x0, y0, x1, y0], ...(exits ? [[x0, y1, gap, y1], [gap + 4, y1, x1, y1]] as Line[] : [[x0, y1, x1, y1]] as Line[]), [x0, y0, x0, y1], ...(exits > 1 ? [[x1, y0, x1, y1 - 8], [x1, y1 - 4, x1, y1]] as Line[] : [[x1, y0, x1, y1]] as Line[]));
  const kind = pick(['big', 'big', 'small', 'bows'] as const), players = pick([1, 1, 2]), more = players === 2 ? 1.5 : 1;
  const smalls = ['goblin', 'skeleton', 'cultist'] as const, one = pick(smalls), other = pick(smalls), line: Foes[0][] = [];
  if (kind === 'big') for (let k = Math.round(int(1, 3) * more); k > 0; k--) line.push(pick(['brute', 'dead knight', 'cult bruiser'] as const));
  if (kind === 'bows') for (let k = Math.round(int(3, 6) * more); k > 0; k--) line.push('archer');
  for (let k = Math.round((kind === 'small' ? int(6, 16) : int(0, 7)) * more); k > 0; k--) line.push(r() < 0.6 ? one : other);
  // rows as wide as the room allows, the big ones behind
  const wide = Math.max(2, Math.min(9, Math.floor((w - 3) / 2.2))), across = (Math.min(wide, line.length) - 1) * 1.1, mid = Math.min(x1 - 1.5 - across, Math.max(x0 + 1.5 + across, 0)), who = line.map((q, k): Foes => [q, mid - across + (k % wide) * 2.2, -11.5 + (line.length > wide ? Math.floor((line.length - 1) / wide) - Math.floor(k / wide) : 0) * 2]);
  const pillars: [number, number, number][] = [];
  for (let k = Math.round(int(0, 5) * Math.max(1, w * h / 500)), t = 0; k > 0 && t < 300; t++) { const s = 0.7 + r() * 0.8, x = x0 + 2.5 + s + r() * (w - 5 - 2 * s), y = y0 + 2.5 + s + r() * (h - 5 - 2 * s); if (Math.hypot(x, y - 4) < 3 + s || who.some((f) => Math.hypot(f[1] - x, f[2] - y) < 2 + s) || pillars.some(([a, b, c]) => Math.hypot(x - a, y - b) < 2.5 + s + c)) continue; pillars.push([x, y, s]); k--; }
  for (const [x, y, s] of pillars) walls.push([x - s, y - s, x + s, y - s], [x + s, y - s, x + s, y + s], [x + s, y + s, x - s, y + s], [x - s, y + s, x - s, y - s]);
  return { n, w, h, exits, pillars: pillars.length, kind, line, who, players, walls: walls.flatMap(cut), way: pick(['free', 'free', 'stays'] as const), level: pick(['player', 'player', 'good', 'fair'] as const) };
}
type Draw = ReturnType<typeof draw>;
/** `passes`: Blinks go through its rocks, as bursts do outdoors. */
type Way = { walls?: Line[]; indoors?: boolean; passes?: boolean; roams?: true; groups: Group[] };
/** `line` in rows around the wizard, `turn` of a full circle from straight ahead, 15.5 u off. */
const rows = (line: readonly Foes[0][], turn: number): Foes[] => { const wide = Math.min(9, line.length), c = Math.cos(turn * 2 * Math.PI), s = Math.sin(turn * 2 * Math.PI); return line.map((q, k): Foes => { const x = ((k % wide) - (Math.min(wide, line.length) - 1) / 2) * 2, y = -15.5 - Math.floor(k / wide) * 2; return [q, x * c - y * s, 4 + x * s + y * c]; }); };
/** A wider room with the wizard near its middle, for the asks that set enemies on more sides than one: walls in half of them, pillars clear of where anybody begins. */
function wider(d: Draw) {
  const r = dice(d.n + 77777), w = 46 + r() * 44, h = 50 + r() * 20, walled = r() < 0.5, walls: Line[] = walled ? [[-w / 2, 4 - h / 2, w / 2, 4 - h / 2], [-w / 2, 4 + h / 2, w / 2, 4 + h / 2], [-w / 2, 4 - h / 2, -w / 2, 4 + h / 2], [w / 2, 4 - h / 2, w / 2, 4 + h / 2]] : [];
  for (let k = Math.floor(r() * 9); k > 0; k--) { const a = r() * 7, q = 4 + r() * 6, x = Math.cos(a) * q, y = 4 + Math.sin(a) * q, s = 0.7 + r() * 0.6; walls.push([x - s, y - s, x + s, y - s], [x + s, y - s, x + s, y + s], [x + s, y + s, x - s, y + s], [x - s, y + s, x - s, y - s]); }
  return { r, walled, walls: walls.flatMap(cut) };
}
/** About as much trouble each. */
const SHARE: [job: string, who: Foes[0], n: number][] = [['small', 'goblin', 8], ['small', 'skeleton', 6], ['far', 'archer', 4], ['big', 'brute', 2], ['big', 'dead knight', 1], ['big', 'cult bruiser', 2]];
function ways(d: Draw): { said: object; ways: Record<string, Way> } {
  if (o.ask === 'walls') return { said: {}, ways: { in: { walls: d.walls, indoors: true, groups: [{ who: d.who }] }, rocks: { walls: d.walls, passes: true, groups: [{ who: d.who }] }, out: { groups: [{ who: d.who }] } } };
  const { r, walled, walls } = wider(d), place = { walls, indoors: walled }, more = d.players === 2 ? 1.5 : 1, many = (q: Foes[0], n: number) => Array.from({ length: Math.round(n * more) }, () => q);
  // (dealt out like cards, so that every side and every wave gets some of each)
  const deal = (line: readonly Foes[0][], n: number) => Array.from({ length: n }, (_, k) => line.filter((_, i) => i % n === k)).filter((q) => q.length);
  const line = [...d.line].sort();
  if (o.ask === 'sides') return { said: { walled }, ways: { one: { ...place, groups: [{ who: rows(line, 0) }] }, two: { ...place, groups: [{ who: deal(line, 2).flatMap((q, k) => rows(q, k / 2)) }] }, round: { ...place, groups: [{ who: deal(line, 4).flatMap((q, k) => rows(q, k / 4)) }] } } };
  if (o.ask === 'waves') { const all = deal([...line, ...line].sort(), 3), come = (every: number): Way => ({ ...place, groups: all.map((q, k) => ({ who: rows(q, 0), ...(k && { at: every * k }) })) }); return { said: { walled }, ways: { once: { ...place, groups: [{ who: rows(all.flat(), 0) }] }, by8: come(8), by16: come(16), by24: come(24) } }; }
  // (waves again, but on open ground, each from just off the screen of where the wizards are by then: as soon as the one before is beaten, or never before its time)
  if (o.ask === 'later') { const all = deal([...line, ...line].sort(), 3), open = { walls: walls.filter((q) => Math.hypot(q[2] - q[0], q[3] - q[1]) < 3) }, come = (left?: number): Way => ({ ...open, roams: true, groups: all.map((q, k) => ({ who: rows(q, 0), ...(k && { at: 16 * k, left }) })) }); return { said: {}, ways: { once: { ...open, groups: [{ who: rows(all.flat(), 0) }] }, by16: come(), waits: come(-1) } }; }
  const a = SHARE[Math.floor(r() * SHARE.length)], rest = SHARE.filter((q) => q[0] !== a[0]), b = rest[Math.floor(r() * rest.length)], A = many(a[1], a[2]), B = many(b[1], b[2]), side = (...l: Foes[0][][]): Way => ({ ...place, groups: [{ who: rows(l.flat(), 0) }] });
  return { said: { walled, kindA: a[1], kindB: b[1] }, ways: { a: side(A), b: side(B), aa: side(A, A), ab: side(A, B), bb: side(B, B) } };
}
const mine = Array.from({ length: o.to - o.from }, (_, k) => o.from + k).filter((n) => n % o.of === o.shard).map(draw).filter((d) => !o.kind || d.kind === o.kind).map((d) => ({ d, ...ways(d) }));
const idOf = (d: Draw, way: string) => `vary${d.n}${way}`;
(CHALLENGES as Challenge[]).push(...mine.flatMap((m) => Object.entries(m.ways).map(([k, { walls, indoors, roams, groups }]): Challenge => ({ id: idOf(m.d, k), name: '-', place: 'deep', dark: true, start: [0, 4], sudden: true, ...(roams && { roams }), ...(walls?.length && { rocks: walls, ...(indoors && { indoors: true }) }), groups, guess: { looks: 3, hard: 3, fun: 3, choice: '-', why: '-' } }))));
await loadRoom('challenge');

function fight(d: Draw, way: string) {
  const f = { id: idOf(d, way) }, seed = 11 + d.n * 7, w = createWorld(seed, d.players, { room: 'challenge', checkpoint: f.id }), b = w.bodies, [px, py] = PLACES.deep;
  const stays = d.way === 'stays' ? { waits: () => false, toward: () => undefined, middle: () => [px, py + 4] as const, r: 2 } : undefined;
  const minds = Array.from({ length: d.players }, (_, s) => new Mind(w, SKILLS[d.level], seed + s * 13, s, () => createWorld(1, d.players, { room: 'challenge', checkpoint: f.id }), undefined, stays));
  let lost = 0, t = 0; const hp = minds.map((_, s) => b.hp[s]);
  for (; t < 120 * 60 && !challengeNow(w)!.over; t++) {
    const inputs = minds.map((m) => plainInput(m.next())); step(w, [...inputs, ...Array.from({ length: MAX_SEATS - d.players }, () => NO_INPUT)]);
    minds.forEach((_, s) => { if (b.hp[s] < hp[s]) lost += hp[s] - Math.max(0, b.hp[s]); hp[s] = Math.max(0, b.hp[s]); });
  }
  let up = 0; for (let q = MAX_SEATS; q < b.kind.length; q++) if (b.kind[q] === KIND.enemy && b.hp[q] > 0) up++;
  return { lost: Math.round(lost / d.players) / 100, over: challengeNow(w)!.over ?? 'unfinished', secs: Math.round(t / 60), up };
}
for (const { d, said, ways: all } of mine) {
  const { who, walls, line, ...drawn } = d; void who; void walls;
  const stops = findTunable('casting.blinkStops')!, was = stops.get();
  const played = Object.entries(all).map(([k, way]) => { stops.set(way.passes ? 0 : was); return [k, fight(d, k)]; }); stops.set(was);
  console.log(JSON.stringify({ ...drawn, line: line.join(' '), ...said, ...Object.fromEntries(played) }));
}
