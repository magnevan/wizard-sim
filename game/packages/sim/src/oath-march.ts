/**
 * The army that marches through King Sverre's hollow, the second round of his fight (oath-king.ts): two blocks of levy with levelled forks,
 * each with its own drummer at the foot of the barrow.
 *
 * - A block is one pose: a middle that goes straight down the hollow and back, and files that stand further apart than a wizard is wide.
 *   Everybody in it makes for their own place in it, so one who is frozen, knocked aside or held by a wall falls behind and catches up,
 *   and the block neither stops nor bends for them. A cast wall holds the file that comes up against it, until it is heaved over.
 * - Whoever stands before a fork is stabbed and put aside into the lane beside it. At the barrow end a block turns, steps half a file to
 *   the side, so that its lanes lie elsewhere, and those who fell in it climb out of the ground again.
 * - A block marches as long as its drummer beats: dead, frozen or stunned, he doesn't, and it stops dead with its forks up. A dead one gets up after a while.
 * - The king throws gravestones from the top of the barrow, at one wizard after another. They land where that wizard was, on the levy too.
 *
 * why: design/2026-12-29-the-army-marches
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { solidWall } from './compile';
import { BODY, T } from './config';
import { heaveOver } from './doors';
import { EL } from './elements';
import { strike } from './enemies';
import { len } from './geom';
import { addKnock, chillSlowOf } from './hit';
import { here } from './sink';
import { spawnEnemy } from './spawn';
import { isField, rayHitsSeg, segLen } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';
import { workAdd } from './work';

export const MARCH = {
  /** Files in a block, u between them, ranks by how many wizards there are, u between them; u from the hollow's middle line to a block's own, and u that it steps aside at each turn by the barrow. */
  files: 4, gap: 4, ranks: [3, 3, 4, 4] as readonly number[], apart: 2.6, mid: 9, shift: 2,
  /** How far it goes, u from the hollow's middle towards the way out: its last rank at the one end, its first at the other. */
  from: -13, to: 12.5,
  /** u/s, s a turn takes, s that the second block sets out after the first, and × the pace at which somebody catches up. */
  pace: 2.1, turns: 1.7, later: 6.5, catches: 1.7,
  /** The drummers: u from the hollow's middle (to either side, and towards the way out), × their health by wizards, s until a felled one gets up by wizards, s between two beats, and s that both are frozen or stunned for it to count as having silenced them. */
  drums: { x: 11, y: -16, party: [1, 1.5, 1.8, 2.2] as readonly number[], up: [24, 16, 15, 14] as readonly number[], beat: 0.75, quiet: 1.5 },
  /** The forks: u they reach from whoever holds them, u to either side, damage, u/s to the side, and s until the same wizard is stabbed again. */
  forks: { reach: 1.5, half: 0.5, hurts: 14, throws: 8, again: 0.9 },
  /** s that a wall holds a file. */
  heaves: 2.5,
  /** Shoved on by the king: s that it lasts for all of them, s before that that the one he has his hand on stumbles alone, and × the pace. */
  shoves: { lasts: 1.1, first: 0.25, pace: 2.6 },
  /** s that somebody takes to climb out of the ground. */
  rises: 1.5,
  /** The gravestones: s between two by wizards, s he heaves one up and s it flies, u round where it lands, damage, u/s, and u ahead of a wizard at a run that he aims. */
  stones: { every: [3.8, 3, 2.7, 2.4] as readonly number[], winds: 0.9, flies: 1.25, r: 1.7, hurts: 24, throws: 8, leads: 0.35 },
} as const;
const BLOCKS = 2, RANKS = 4, EACH = MARCH.files * RANKS, STONES = 4;
/** Members a block can have, and all of them. */
export const MARCHERS = BLOCKS * EACH;

/** A block: `goes` 1 down the hollow, -1 back; `turn`: ticks left of its turn; `side`: half a file over or not; `waits`: ticks until it sets out; its drummer, ticks since he fell and since he last beat; `lurch`: ticks that it is shoved on yet, and `shoved` whose back it was (body + 1). */
const B = { goes: 0, turn: 1, side: 2, waits: 3, drum: 4, down: 5, beat: 6, lurch: 7, shoved: 8, size: 9 } as const;
const HEAD = { ranks: 0, on: 1, throws: 2, next: 3, stone: 4, quiet: 4 + STONES } as const, N0 = HEAD.quiet + 1;
const b0 = (k: number): number => N0 + k * B.size, FILES0 = b0(BLOCKS), M0 = FILES0 + BLOCKS * MARCH.files, SORE0 = M0 + MARCHERS, SIZE = SORE0 + MAX_SEATS;
/** Per block its middle; per stone where it left from and where it lands. */
const S0 = BLOCKS * 2, AT = S0 + STONES * 4;
/** What a body is in it: 0 nothing, 1 to MARCHERS a member, then the drummers. */
export interface March { march: Int32Array; marchAt: Float64Array; marchTag: Uint8Array }
export const newMarch = (): March => ({ march: new Int32Array(SIZE), marchAt: new Float64Array(AT), marchTag: new Uint8Array(MAX_BODIES) });
interface Site { readonly mid: { x: number; y: number }; readonly barrow: { x: number; y: number } }

const by = (list: readonly number[], party: number): number => list[Math.max(0, Math.min(3, party - 1))];
const stands = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
const held = (w: World, i: number): boolean => w.bodies.frozen[i] > 0 || w.bodies.stun[i] > 0 || w.bodies.down[i] > 0 || w.bodies.root[i] > 0;
const isHere = (w: World, i: number, arch: number): boolean => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0;

/** Is body i one of the blocks, or a drummer? */
export const marches = (w: World, i: number): boolean => !!w.oath && w.oath.marchTag[i] > 0;
export function marchForgets(w: World, i: number): void { const q = w.oath, tag = q?.marchTag[i]; if (!q || !tag) return; q.marchTag[i] = 0; if (tag <= MARCHERS) q.march[M0 + tag - 1] = 0; else q.march[b0(tag - MARCHERS - 1) + B.drum] = 0; }
/** Nothing hurts a drummer before he has begun to beat. */
export const drumWaits = (w: World, i: number): boolean => !!w.oath && w.oath.marchTag[i] > MARCHERS && !w.oath.march[HEAD.on] && w.oath.march[b0(w.oath.marchTag[i] - MARCHERS - 1) + B.beat] === 0;
/** Block k's drummer beats: it goes on. */
export function drumBeats(w: World, k: number): boolean { const i = w.oath!.march[b0(k) + B.drum] - 1; return isHere(w, i, ARCH.deadDrummer) && !held(w, i); }

export interface BlockNow { x: number; y: number; goes: number; ranks: number; /** It is on its way, not turning, waiting or halted. */ on: boolean; halted: boolean; turning: number; lurches: boolean; /** Whoever he has his hand on goes first, and s since. */ shoved: number; since: number; drummer: number; /** s since the drum was last struck. */ beat: number; members: readonly number[] }
export interface StoneNow { x: number; y: number; x2: number; y2: number; /** 0 as it leaves his hands, 1 as it lands. */ k: number }
export interface MarchNow { on: boolean; blocks: readonly BlockNow[]; stones: readonly StoneNow[]; /** s into heaving one up, or -1; and at whom. */ throws: number; at: number }
export function marchNow(w: World): MarchNow | null {
  const q = w.oath;
  if (!q || !q.march[HEAD.ranks]) return null;
  const n = q.march, at = q.marchAt, stones: StoneNow[] = [];
  for (let j = 0; j < STONES; j++) { const t = n[HEAD.stone + j], a = S0 + j * 4; if (t) stones.push({ x: at[a], y: at[a + 1], x2: at[a + 2], y2: at[a + 3], k: 1 - (t - 1) / T(MARCH.stones.flies / BODY.pace) }); }
  const blocks = [0, 1].map((k): BlockNow => {
    const s = b0(k), beats = drumBeats(w, k), lurches = n[s + B.lurch] > 0;
    return { x: at[k * 2], y: at[k * 2 + 1], goes: n[s + B.goes], ranks: n[HEAD.ranks], on: n[HEAD.on] > 0 && ((beats && !n[s + B.turn] && !n[s + B.waits]) || lurches), halted: !beats && !lurches, turning: n[s + B.turn] / T(MARCH.turns), lurches, shoved: lurches ? n[s + B.shoved] - 1 : -1, since: (T(MARCH.shoves.lasts + MARCH.shoves.first) - n[s + B.lurch]) / 60, drummer: n[s + B.drum] - 1, beat: n[s + B.beat] / 60, members: Array.from(n.subarray(M0 + k * EACH, M0 + (k + 1) * EACH), (i) => i - 1).filter((i) => i >= 0) };
  });
  return { on: n[HEAD.on] > 0, blocks, stones, throws: n[HEAD.throws] ? (n[HEAD.throws] - 1) / 60 : -1, at: n[HEAD.next] };
}

const halfLong = (ranks: number): number => ((ranks - 1) / 2) * MARCH.apart;
/** Where member j (file and rank in one) of block k belongs. */
function placeOf(w: World, k: number, j: number): readonly [number, number] {
  const { march: n, marchAt: at } = w.oath!, f = j % MARCH.files, r = (j - f) / MARCH.files;
  return [at[k * 2] + (f - (MARCH.files - 1) / 2) * MARCH.gap, at[k * 2 + 1] + (r - (n[HEAD.ranks] - 1) / 2) * MARCH.apart];
}
/** Everybody who is missing from block k climbs out of the ground at their place. */
function fill(w: World, k: number): void {
  const { march: n, marchTag: tag } = w.oath!;
  for (let j = 0; j < n[HEAD.ranks] * MARCH.files; j++) {
    const slot = M0 + k * EACH + j;
    if (n[slot]) continue;
    const [x, y] = placeOf(w, k, j), i = spawnEnemy(w, ARCH.skeleton, x, y, { face: 0.25 });
    if (i < 0) return;
    n[slot] = i + 1; tag[i] = 1 + k * EACH + j; w.bodies.down[i] = T(MARCH.rises + 0.05 * ((j * 7) % 8));
  }
}
function drummer(w: World, site: Site, k: number, party: number): void {
  const { march: n, marchTag: tag } = w.oath!, s = b0(k), hp = ARCHETYPES[ARCH.deadDrummer].hp * by(MARCH.drums.party, party);
  const i = spawnEnemy(w, ARCH.deadDrummer, site.mid.x + (k ? 1 : -1) * MARCH.drums.x, site.mid.y + MARCH.drums.y, { hp, face: 0.25 });
  if (i < 0) return;
  n[s + B.drum] = i + 1; n[s + B.down] = n[s + B.beat] = 0; tag[i] = 1 + MARCHERS + k; w.bodies.down[i] = T(MARCH.rises);
}
/** The blocks and their drummers come up out of the ground at the barrow. They stand there until marchOn. */
export function musters(w: World, site: Site, party: number): void {
  const { march: n, marchAt: at } = w.oath!;
  marchDone(w);
  n[HEAD.ranks] = by(MARCH.ranks, party);
  for (let k = 0; k < BLOCKS; k++) {
    const s = b0(k);
    n[s + B.goes] = 1; n[s + B.waits] = 1 + (k ? T(MARCH.later) : 0);
    at[k * 2] = site.mid.x + (k ? 1 : -1) * MARCH.mid; at[k * 2 + 1] = site.mid.y + MARCH.from + halfLong(n[HEAD.ranks]);
    fill(w, k); drummer(w, site, k, party);
  }
}
/** The drums begin, and he throws. */
export function marchOn(w: World, on: boolean): void { const { march: n } = w.oath!; if (on && !n[HEAD.on]) n[HEAD.next] = -1; n[HEAD.on] = on ? 1 : 0; if (!on) n[HEAD.throws] = 0; }
/** They are no more: gone, or with `fall` they fall where they stand. */
export function marchDone(w: World, fall = false): void {
  const { march: n, marchAt: at, marchTag: tag } = w.oath!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (tag[i]) { if (fall) b.hp[i] = Math.min(b.hp[i], 0); else b.kind[i] = KIND.none; tag[i] = 0; }
  n.fill(0); at.fill(0);
}
/** Both drums are silent, and have been for long enough: at once if both drummers have fallen. */
export const allSilent = (w: World): boolean => { const n = w.oath!.march; return !drumBeats(w, 0) && !drumBeats(w, 1) && ((!n[b0(0) + B.drum] && !n[b0(1) + B.drum]) || n[HEAD.quiet] > T(MARCH.drums.quiet)); };
/** Neither drummer gets up again by himself. */
export function fellDrums(w: World): void { for (let k = 0; k < BLOCKS; k++) { const i = w.oath!.march[b0(k) + B.drum] - 1; if (isHere(w, i, ARCH.deadDrummer)) w.bodies.hp[i] = 0; } }

/** u behind somebody, and to the side of them, that he stands for his left hand to be on their back. */
const REACHES = { back: 2.4, side: 0.45 } as const;
/** The nearest to (x, y) of those with nobody of their file behind them: who and in which block, and where to shove them on from. */
export function toShove(w: World, x: number, y: number): { k: number; who: number; x: number; y: number } | null {
  const { march: n } = w.oath!, b = w.bodies;
  let best: { k: number; who: number; x: number; y: number } | null = null, bd = Infinity;
  for (let k = 0; k < BLOCKS; k++) {
    if (n[b0(k) + B.lurch]) continue;
    for (let f = 0; f < MARCH.files; f++) for (let r = 0; r < n[HEAD.ranks]; r++) {
      const i = n[M0 + k * EACH + r * MARCH.files + f] - 1;
      if (i < 0 || !isHere(w, i, ARCH.skeleton)) continue;
      const gx = b.x[i] - REACHES.side, gy = b.y[i] - REACHES.back, d = len(gx - x, gy - y);
      if (d < bd) { bd = d; best = { k, who: i, x: gx, y: gy }; }
      break;
    }
  }
  return best;
}
/** He shoves block k on, his hand on the back of body `who`: it stumbles down the hollow, that one first and forks before them. */
export function lurch(w: World, k: number, who: number): void { const n = w.oath!.march; n[b0(k) + B.lurch] = T(MARCH.shoves.lasts + MARCH.shoves.first); n[b0(k) + B.shoved] = who + 1; n[b0(k) + B.goes] = 1; n[b0(k) + B.turn] = 0; }

// ---- once a tick ----

/** The cast walls that stand now: read once a tick. */
const WALLS = { n: 0, k: new Int32Array(MAX_WALLS) };
function wallBefore(w: World, x: number, y: number, dy: number, r: number): number {
  const wl = w.walls;
  for (let j = 0; j < WALLS.n; j++) {
    const k = WALLS.k[j], t = rayHitsSeg(x, y, 0, dy, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if ((t >= 0 && t <= r + 0.35) || segLen(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) < r) return k;
  }
  return -1;
}

function tickBlock(w: World, site: Site, k: number, party: number): void {
  const { march: n, marchAt: at } = w.oath!, b = w.bodies, s = b0(k), beats = drumBeats(w, k), half = halfLong(n[HEAD.ranks]);
  // its drummer: he beats, or lies there until he gets up
  const drum = n[s + B.drum] - 1;
  if (drum >= 0) {
    if (!isHere(w, drum, ARCH.deadDrummer)) { w.oath!.marchTag[drum] = 0; n[s + B.drum] = 0; n[s + B.down] = 1; w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: at[k * 2], y: at[k * 2 + 1], ev: EV.drumFalls }); }
    else if (!held(w, drum)) { b.vx[drum] = b.vy[drum] = 0; b.face[drum] = 0.25; }
  } else if (n[s + B.down] && n[HEAD.on] && ++n[s + B.down] > T(by(MARCH.drums.up, party))) drummer(w, site, k, party);
  if (beats && n[HEAD.on]) n[s + B.beat] = (n[s + B.beat] + 1) % T(MARCH.drums.beat);
  const speed = (MARCH.pace * BODY.pace) / 60, lurches = n[s + B.lurch] > 0;
  let moves = 0;
  if (lurches) { const all = --n[s + B.lurch] < T(MARCH.shoves.lasts); moves = Math.min(all ? speed * MARCH.shoves.pace : 0, Math.max(0, site.mid.y + MARCH.to - half - at[k * 2 + 1])); }
  else if (beats && n[HEAD.on]) {
    if (n[s + B.waits]) n[s + B.waits]--;
    else if (n[s + B.turn]) {
      // the turn: about where they stand, and by the barrow half a file over
      n[s + B.turn]--;
      const x = site.mid.x + (k ? 1 : -1) * (MARCH.mid - n[s + B.side] * MARCH.shift), d = x - at[k * 2], u = (MARCH.shift * 1.25) / T(MARCH.turns);
      at[k * 2] += Math.max(-u, Math.min(u, d));
    } else {
      moves = speed * n[s + B.goes];
      const end = site.mid.y + (n[s + B.goes] > 0 ? MARCH.to - half : MARCH.from + half);
      if ((end - at[k * 2 + 1]) * n[s + B.goes] <= speed) {
        moves = end - at[k * 2 + 1]; n[s + B.turn] = T(MARCH.turns); n[s + B.goes] *= -1;
        if (n[s + B.goes] > 0) { n[s + B.side] = 1 - n[s + B.side]; fill(w, k); }
      }
    }
  }
  at[k * 2 + 1] += moves;
  const live = lurches || (moves !== 0 && !n[s + B.turn]);
  const stop = new Array<number>(MARCH.files).fill(-1);
  for (let j = 0; j < n[HEAD.ranks] * MARCH.files; j++) {
    const slot = M0 + k * EACH + j, i = n[slot] - 1;
    if (i < 0) continue;
    if (!isHere(w, i, ARCH.skeleton)) { n[slot] = 0; w.oath!.marchTag[i] = 0; continue; }
    b.vx[i] = b.vy[i] = 0;
    if (held(w, i)) continue;
    b.face[i] = n[s + B.goes] > 0 ? 0.25 : 0.75;
    const [x, y] = placeOf(w, k, j), dx = x - b.x[i], dy = y - b.y[i], d = len(dx, dy);
    if (!beats && !lurches && d < 1.2) continue; // (they stop dead where they are)
    // (the one he shoves goes before the rest, and they come up with it)
    if (lurches && i === n[s + B.shoved] - 1) { if (n[s + B.lurch] >= T(MARCH.shoves.lasts)) { b.y[i] += speed * MARCH.shoves.pace; continue; } if (dy < 0) continue; }
    if (d < 1e-9) continue;
    const slow = 1 - chillSlowOf(b.chill[i]), u = Math.min(d, (lurches ? 3 : MARCH.catches) * speed * slow), way = Math.abs(dy) > 0.02 ? Math.sign(dy) : 0, f = j % MARCH.files;
    const met = way && WALLS.n ? wallBefore(w, b.x[i], b.y[i], way, b.r[i] + 0.1) : -1;
    if (met >= 0) { stop[f] = met; if (Math.abs(dx) > 0.02) b.x[i] += Math.sign(dx) * Math.min(Math.abs(dx), u); continue; }
    b.x[i] += (dx / d) * u; b.y[i] += (dy / d) * u;
    if (live && way === n[s + B.goes]) stabs(w, i, way, f);
  }
  for (let f = 0; f < MARCH.files; f++) {
    const c = FILES0 + k * MARCH.files + f;
    if (stop[f] < 0) n[c] = 0; else if (++n[c] >= T(MARCH.heaves)) { heaveOver(w, stop[f]); n[c] = 0; }
  }
}
/** Whoever stands before member i's fork as it comes on is stabbed, and put aside into the nearer lane. */
function stabs(w: World, i: number, way: number, file: number): void {
  const b = w.bodies, o = MARCH.forks, sore = SORE0;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!stands(w, s) || w.oath!.march[sore + s]) continue;
    const dx = b.x[s] - b.x[i], u = (b.y[s] - b.y[i]) * way;
    if (u < -0.2 || u > o.reach + b.r[s] || Math.abs(dx) > o.half + b.r[s] * 0.5) continue;
    w.oath!.march[sore + s] = T(o.again);
    strike(w, i, s, o.hurts, 0, 0, way);
    const side = Math.abs(dx) > 0.03 ? Math.sign(dx) : file % 2 ? 1 : -1;
    addKnock(w, s, side, 0, o.throws);
    w.events.push({ tick: w.clock[0], kind: 'note', who: i, x: b.x[i], y: b.y[i], ev: EV.forks });
  }
}

/** He heaves up a stone and throws it at whoever's turn it is; it comes down where they were (and a little ahead of one who runs). */
function tickThrows(w: World, site: Site, party: number, king: number): void {
  const { march: n, marchAt: at } = w.oath!, b = w.bodies, o = MARCH.stones;
  if (n[HEAD.on] && king >= 0) {
    if (!n[HEAD.throws]) { if (w.clock[0] % T(by(o.every, party)) === 0) { const s = nextSeat(w, n[HEAD.next]); if (s >= 0) { n[HEAD.next] = s; n[HEAD.throws] = 1; } } }
    else if (++n[HEAD.throws] > T(o.winds)) {
      const s = stands(w, n[HEAD.next]) ? n[HEAD.next] : nextSeat(w, n[HEAD.next]);
      n[HEAD.throws] = 0;
      for (let j = 0; s >= 0 && j < STONES; j++) if (!n[HEAD.stone + j]) {
        const a = S0 + j * 4;
        n[HEAD.stone + j] = T(o.flies / BODY.pace) + 1; at[a] = b.x[king]; at[a + 1] = b.y[king]; at[a + 2] = b.x[s] + (b.vx[s] * o.leads) / BODY.pace; at[a + 3] = Math.max(site.mid.y - 19, b.y[s] + (b.vy[s] * o.leads) / BODY.pace);
        w.events.push({ tick: w.clock[0], kind: 'note', who: king, x: b.x[king], y: b.y[king], ev: EV.kingThrows });
        break;
      }
    }
  }
  for (let j = 0; j < STONES; j++) {
    if (!n[HEAD.stone + j] || --n[HEAD.stone + j] > 0) continue;
    const a = S0 + j * 4, x = at[a + 2], y = at[a + 3];
    w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x, y, amount: o.r, look: EL.earth, ev: EV.stoneLands });
    for (let i = 0; i < MAX_BODIES; i++) {
      if (i < MAX_SEATS ? !stands(w, i) : !marches(w, i) || !alive(w, i)) continue;
      const dx = b.x[i] - x, dy = b.y[i] - y, d = len(dx, dy);
      if (d > o.r + b.r[i]) continue;
      if (i < MAX_SEATS) strike(w, king, i, o.hurts, o.throws, d > 1e-6 ? dx / d : 0, d > 1e-6 ? dy / d : 1);
      else { b.hp[i] -= o.hurts * 2; b.lastHit[i] = w.clock[0]; b.lastEl[i] = EL.earth; b.lastMix[i] = 0; } // (heavy enough for any of the levy)
    }
  }
}
/** Whoever's turn it is after that seat, of those at the keys (or of all of them, if nobody is). */
function nextSeat(w: World, after: number): number {
  let left = -1;
  for (let k = MAX_SEATS; k >= 1; k--) { const s = (after + k + MAX_SEATS) % MAX_SEATS; if (stands(w, s)) left = s; }
  for (let k = 1; k <= MAX_SEATS; k++) { const s = (after + k + MAX_SEATS) % MAX_SEATS; if (stands(w, s) && here(w, s)) return s; }
  return left;
}

/** Once a tick, while they are there. `king`: his body while he is on top, or -1. */
export function tickMarch(w: World, site: Site, party: number, king: number): void {
  const { march: n } = w.oath!;
  if (!n[HEAD.ranks]) return;
  WALLS.n = 0;
  for (let k = 0; k < MAX_WALLS; k++) if (solidWall(w.walls.type[k]) || isField(w, k)) WALLS.k[WALLS.n++] = k;
  workAdd('march', MARCHERS + WALLS.n);
  for (let s = 0; s < MAX_SEATS; s++) if (n[SORE0 + s]) n[SORE0 + s]--;
  for (let k = 0; k < BLOCKS; k++) tickBlock(w, site, k, party);
  n[HEAD.quiet] = drumBeats(w, 0) || drumBeats(w, 1) ? 0 : n[HEAD.quiet] + 1;
  tickThrows(w, site, party, king);
}
