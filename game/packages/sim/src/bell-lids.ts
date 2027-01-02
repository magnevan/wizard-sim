/**
 * The rush under lids ("The supper bell", bell.ts), when the troll has had its supper: the Cook and the last of his goblins draw together under pot lids,
 * shake, and run in a straight line at somebody in the yard, blind. They run on past where that somebody stood, into whatever is there. Rock stops them,
 * a barrier too, and a wall somebody has raised breaks. If it is the troll in the gateway, he swats, and every lid flies.
 *
 * Each time there are fewer lids; without any they are goblins like others, and the Cook runs bare.
 */
import { ARCH } from './archetypes';
import { A, BELL_PHASE, LIDS, S, by, inYard, nearest, note, type BellSite } from './bell';
import { COOK, bares, cookBody, dropsPot } from './bell-cook';
import { TROLL, goes, trollAt, trollSwats } from './bell-troll';
import { WALL } from './compile';
import { BODY, T } from './config';
import { strike } from './enemies';
import { len } from './geom';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { clipRay, damageWall } from './walls';
import { EV, KIND, MAX_SEATS, MAX_WALLS, TERRAIN, type World } from './world';

export const RUSH = { gathers: 1.5, /** u from the gate he backs off to first. */ off: 6.5, /** u to whoever he runs at, and s he takes at most to get as near. */ from: 11, waits: 6, /** u from their places that they count as gathered, and u from the Cook that one of them counts as the rush. */ close: 1.3, with: 3, shakes: 1, /** Share of the shaking that they still turn. */ tracks: 0.65, speed: 9, least: 14, past: 7, hurts: 16, cook: 20, throws: 13, crash: 1.5, pots: 4.5, many: [5, 6, 8, 9] as readonly number[] } as const;
/** What they are at. */
export const RUSHES = { gather: 0, shake: 1, run: 2, crash: 3 } as const;
/** Set in rushHit once they have run into the troll. */
const INTO = 1 << 8;
/** Runner k's place: to the side of the Cook, and behind him. */
const place = (k: number): readonly [side: number, back: number] => [[1.15, -1.15, 0.6, -0.6, 2.1, -2.1, 0, 1.6, -1.6][k], [0.5, 0.5, 1.5, 1.5, 1.3, 1.3, 2.4, 2.3, 2.3][k]];

export interface RushNow { readonly does: number; /** s into it, 0 to 1 of it. */ readonly t: number; readonly k: number; readonly x: number; readonly y: number; /** Where they will run to. */ readonly tx: number; readonly ty: number; readonly face: number; /** Each who runs with him, and whether he has his lid. */ readonly who: readonly { i: number; lid: boolean }[] }
export function rushNow(w: World): RushNow | null {
  const q = w.bell, i = cookBody(w);
  if (!q || i < 0 || !q.state[S.fed] || q.state[S.phase] !== BELL_PHASE.larder) return null;
  const { state: st, at } = q, d = st[S.rush], all = d === RUSHES.shake ? RUSH.shakes : d === RUSHES.crash ? RUSH.crash : RUSH.gathers, who = [];
  for (let k = 0; k < LIDS; k++) if (st[S.runner + k]) who.push({ i: st[S.runner + k] - 1, lid: !st[S.bare + k] });
  return { does: st[S.cDoes] === COOK.rushes ? d : RUSHES.crash, t: st[S.rushT] / 60, k: Math.min(1, st[S.rushT] / T(all)), x: w.bodies.x[i], y: w.bodies.y[i], tx: at[A.tx], ty: at[A.ty], face: at[A.ga], who };
}

/** They come out from behind the Cook's arch, each with a lid, and keep clear of what he and the troll have to settle first. */
export function lidsRun(w: World, site: BellSite): void {
  const st = w.bell!.state, a = site.arches[3];
  for (let k = 0; k < by(RUSH.many, w); k++) { const [side, back] = place(k); st[S.runner + k] = spawnEnemy(w, ARCH.bellLid, a.x + 3.6 + back, a.y + 3.6 + side, { face: 0.5 }) + 1; st[S.bare + k] = 0; }
  goesTo(w, RUSHES.gather);
}
const goesTo = (w: World, what: number): void => { const st = w.bell!.state; st[S.rush] = what; st[S.rushT] = 0; };

/** Everybody within r of (x, y) who had a lid has none, and lies there until the Cook gets up. */
export function flings(w: World, x: number, y: number, r: number): void {
  const st = w.bell!.state, b = w.bodies;
  for (let k = 0; k < LIDS; k++) {
    const i = st[S.runner + k] - 1;
    if (i < 0 || st[S.bare + k] || len(b.x[i] - x, b.y[i] - y) > r) continue;
    st[S.bare + k] = 1; note(w, EV.lidsOff, b.x[i], b.y[i], 0, i);
  }
}
/** Did they run into the troll? Then all of them near him lose their lids, and the Cook too. */
export function swatted(w: World, x: number, y: number, r: number): void {
  const st = w.bell!.state, b = w.bodies, c = cookBody(w);
  if (!(st[S.rushHit] & INTO)) return;
  st[S.rushHit] = 0;
  flings(w, x, y, r);
  if (c >= 0 && len(b.x[c] - x, b.y[c] - y) < r) bares(w, true);
}
/** The Cook is up again: those who lay there take what lids are left, and the others fight as goblins do. */
export function lidsBack(w: World): void {
  const st = w.bell!.state, b = w.bodies, many = st[S.lids] > 0 ? Math.ceil(by(RUSH.many, w) * 0.6) : 0;
  let have = 0;
  clears(w);
  for (let k = 0; k < LIDS; k++) {
    const i = st[S.runner + k] - 1;
    if (i < 0) continue;
    if (have < many) { have++; st[S.bare + k] = 0; continue; }
    const x = b.x[i], y = b.y[i];
    b.kind[i] = KIND.none; st[S.runner + k] = 0; spawnEnemy(w, ARCH.swarmer, x, y, { face: b.face[i] });
  }
  goesTo(w, RUSHES.gather);
}

/** Whoever has fallen is none of them any more. */
function clears(w: World): void { const st = w.bell!.state, b = w.bodies; for (let k = 0; k < LIDS; k++) { const i = st[S.runner + k] - 1; if (i >= 0 && (b.kind[i] !== KIND.enemy || b.hp[i] <= 0)) st[S.runner + k] = 0; } }

/** One step of body i along the rush. False: something has stopped it. */
function runs(w: World, i: number, dx: number, dy: number): boolean {
  const b = w.bodies, v = RUSH.speed * BODY.pace, u = v / 60;
  for (let n = 0; n < 4; n++) {
    const [d, k] = clipRay(w, b.x[i], b.y[i], dx, dy, u + b.r[i], -1, true);
    if (k < 0 || d >= u + b.r[i]) { b.x[i] += dx * u; b.y[i] += dy * u; b.vx[i] = dx * v; b.vy[i] = dy * v; return true; }
    // (one that a wizard has raised gives way, unless it is a barrier)
    if (k >= MAX_WALLS || w.walls.owner[k] === TERRAIN || w.walls.type[k] === WALL.barrier) return false;
    damageWall(w, k, 400, 0, b.x[i], b.y[i], 0, 0, i);
  }
  return false;
}

/** One step of the rush, while the Cook is up. */
export function tickLids(w: World, site: BellSite): void {
  const { state: st, at } = w.bell!, b = w.bodies, c = cookBody(w), t = ++st[S.rushT];
  clears(w);
  const dx = cosTurns(at[A.ga]), dy = sinTurns(at[A.ga]), held = b.frozen[c] || b.stun[c];
  const forms = (speed: number): void => { for (let k = 0; k < LIDS; k++) { const i = st[S.runner + k] - 1; if (i < 0) continue; const [side, back] = place(k); goes(w, i, b.x[c] - dx * back - dy * side, b.y[c] - dy * back + dx * side, speed, 2); b.face[i] = at[A.ga]; } };
  const together = (): boolean => { for (let k = 0; k < LIDS; k++) { const i = st[S.runner + k] - 1; if (i < 0) continue; const [side, back] = place(k); if (len(b.x[c] - dx * back - dy * side - b.x[i], b.y[c] - dy * back + dx * side - b.y[i]) > RUSH.close) return false; } return true; };
  const [s] = nearest(w, b.x[c], b.y[c], (q) => inYard(w, site, q));
  const d = s < 0 ? 0 : len(b.x[s] - b.x[c], b.y[s] - b.y[c]), far = s >= 0 && (d > RUSH.from || (d > 1 && clipRay(w, b.x[c], b.y[c], (b.x[s] - b.x[c]) / d, (b.y[s] - b.y[c]) / d, d, -1, true)[0] < d - 0.6));
  const aims = (): void => {
    const x = b.x[s] - b.x[c], y = b.y[s] - b.y[c], d = len(x, y);
    if (d < 1e-6) return;
    at[A.ga] = atan2Turns(y, x);
    const far = Math.max(RUSH.least, d + RUSH.past), free = clipRay(w, b.x[c], b.y[c], x / d, y / d, far, -1, true)[0];
    at[A.tx] = b.x[c] + (x / d) * free; at[A.ty] = b.y[c] + (y / d) * free; at[A.was] = far;
  };
  switch (st[S.rush]) {
    case RUSHES.gather:
      // (from up against the troll or the wall he backs off first, for a run that can be seen coming)
      if (b.y[c] > site.gate.y - RUSH.off && !held) { goes(w, c, b.x[c], site.gate.y - RUSH.off - 1, 5.2, 2); b.kx[c] = b.ky[c] = 0; }
      // (and from the far end of the yard, or behind the wreck, he comes nearer first)
      else if (far && !held) { goes(w, c, b.x[s], b.y[s], 4.6, 2); b.kx[c] = b.ky[c] = 0; }
      if (s >= 0) aims();
      forms(6.5); b.face[c] = at[A.ga];
      // (blind, but not fools: with nobody in the yard to run at they stay as they are)
      if (t >= T(RUSH.gathers) && s >= 0 && ((!far && together()) || t >= T(RUSH.waits)) && !held && st[S.does] === TROLL.licks) goesTo(w, RUSHES.shake);
      return;
    case RUSHES.shake:
      if (s >= 0 && t < T(RUSH.shakes * RUSH.tracks)) aims();
      forms(7); b.face[c] = at[A.ga];
      if (held) { goesTo(w, RUSHES.gather); return; }
      if (t >= T(RUSH.shakes)) { goesTo(w, RUSHES.run); st[S.rushHit] = 0; note(w, EV.lidsRush, b.x[c], b.y[c], 0, c); }
      return;
    case RUSHES.run: {
      const troll = trollAt(w), sits = troll >= 0 && st[S.does] === TROLL.licks;
      let into = false;
      const steps = (i: number): boolean => {
        if (!runs(w, i, dx, dy)) return false;
        // (one who straggles behind bumps into it, and that is all)
        if (sits && (i === c || len(b.x[i] - b.x[c], b.y[i] - b.y[c]) < RUSH.with) && len(b.x[i] - b.x[troll], b.y[i] - b.y[troll]) < b.r[troll] + b.r[i] + 0.4) into = true;
        for (let q = 0; q < MAX_SEATS; q++) {
          const hx = b.x[q] - b.x[i], hy = b.y[q] - b.y[i], d = len(hx, hy);
          if (st[S.rushHit] & (1 << q) || b.kind[q] !== KIND.wizard || b.downed[q] || !w.seats.active[q] || d > b.r[i] + b.r[q] + 0.3) continue;
          st[S.rushHit] |= 1 << q;
          // (aside as much as along, so that nobody is carried off in front of them)
          const side = hx * -dy + hy * dx < 0 ? -1 : 1, ux = dx * 0.6 - dy * 0.8 * side, uy = dy * 0.6 + dx * 0.8 * side;
          strike(w, i, q, i === c ? RUSH.cook : RUSH.hurts, RUSH.throws, ux, uy);
        }
        return true;
      };
      const on = !held && steps(c);
      for (let k = 0; k < LIDS; k++) { const i = st[S.runner + k] - 1; if (i >= 0 && !b.frozen[i] && !b.stun[i]) steps(i); }
      if (t % T(RUSH.pots / RUSH.speed / BODY.pace) === 0) dropsPot(w, b.x[c] - dx * 1.2, b.y[c] - dy * 1.2);
      if (into) { st[S.rushHit] |= INTO; trollSwats(w); }
      if (into || !on || (t / 60) * RUSH.speed * BODY.pace > at[A.was]) { goesTo(w, RUSHES.crash); if (into || !on) note(w, EV.lidsCrash, b.x[c], b.y[c], into ? 1 : 0, c); b.vx[c] = b.vy[c] = 0; for (let k = 0; k < LIDS; k++) { const i = st[S.runner + k] - 1; if (i >= 0) b.vx[i] = b.vy[i] = 0; } }
      return;
    }
    default: if (t >= T(RUSH.crash)) goesTo(w, RUSHES.gather);
  }
}
