/**
 * The troll of "The supper bell" (bell.ts): four metres of fur that thinks it is being called to supper. It comes to a knock and hits whatever stands beside
 * the ringing link, wizards and goblins alike, and goes looking for somebody if nobody has put out any food. Another knock calls it away from whatever it is at.
 * Beaten, it doesn't die: it goes off and sulks until the next round.
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { ARCHES, BELL, BELL_PHASE, GATE_ARCH, HITS, LEGS, LINK, S, A, SAYS, inYard, isCook, isPlace, isTroll, nearest, note, say, stands, stops, gateFalls, type BellSite } from './bell';
import { bares, breaksLeg, cookBody, lidded, takesLadle } from './bell-cook';
import { flings, swatted } from './bell-lids';
import { BODY, T } from './config';
import { EL } from './elements';
import { strike } from './enemies';
import { angleDiff, len } from './geom';
import { HIT_KIND, addKnock, chillSlowOf } from './hit';
import { wayNear } from './nav';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { clipRay, damageWall, segDist } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';

/** What it is at. `gone`: in the larder, out of sight. */
export const TROLL = { gone: 0, sits: 1, comes: 2, batters: 3, sniffs: 4, hunts: 5, swats: 6, home: 7, sulks: 8, larder: 9, waits: 10, follows: 11, laps: 12, takes: 13, gateway: 14, licks: 15, leaves: 16, staggers: 17, /** On the pass: at the storehouse's wall, at the pot, and asleep. */ store: 18, eats: 19, dozes: 20 } as const;
/** How it moves, by the names of its model's moves, and s into it. */
export interface TrollNow { readonly i: number; readonly does: number; readonly move: 'idle' | 'walk' | 'hurry' | 'sniff' | 'batter' | 'swat' | 'eat' | 'lick' | 'sit' | 'situp' | 'sulk' | 'stagger' | 'sleep' | 'take'; readonly t: number; /** The arch it is off to or at, or -1. */ readonly arch: number; readonly hp: number; readonly victim: number }
export const trollAt = (w: World): number => (w.bell?.state[S.troll] ?? 0) - 1;
export function trollNow(w: World): TrollNow | null {
  const st = w.bell?.state, i = trollAt(w);
  if (!st || i < 0) return null;
  const d = st[S.does], move = d === TROLL.comes ? (st[S.rises] ? 'situp' : st[S.calm] ? 'walk' : 'hurry') : d === TROLL.batters || d === TROLL.store ? 'batter' : d === TROLL.sniffs || d === TROLL.waits ? 'sniff' : d === TROLL.swats ? 'swat' : d === TROLL.laps || d === TROLL.eats ? 'eat' : d === TROLL.dozes ? 'sleep'
    : d === TROLL.gateway && st[S.dt] < T(BELL.troll.takes) ? 'take' : d === TROLL.gateway || d === TROLL.takes ? 'hurry' : d === TROLL.sits ? 'sit' : d === TROLL.sulks ? 'sulk' : d === TROLL.licks ? 'lick' : d === TROLL.staggers ? 'stagger' : d === TROLL.hunts || d === TROLL.follows || d === TROLL.larder ? 'hurry' : 'walk';
  return { i, does: d, move, t: st[S.dt] / 60, arch: d === TROLL.comes || d === TROLL.batters ? st[S.arch] : -1, hp: w.bell!.at[A.troll] / BELL.troll.hp, victim: d === TROLL.hunts || d === TROLL.follows || d === TROLL.swats ? st[S.hunt] - 1 : -1 };
}
/** How it sits in the gateway: its broad side to the wall, its face where the party can see what it is eating. */
const SITS_FACING = 0.14, SITS = { x: -0.45, y: 0.3 } as const;
export const does = (w: World, what: number): void => { const st = w.bell!.state; st[S.does] = what; st[S.dt] = 0; };
/** The yard of one that has had its supper: it has eyes for the ladle, and nothing done to it counts. */
export const trollEats = (w: World): boolean => { const st = w.bell!.state; return st[S.phase] === BELL_PHASE.larder && !!st[S.fed]; };
/** Beside body c and a little behind it, on the side that i comes from: seen from the south, neither the troll nor its arm hides who is before it. */
function beside(w: World, i: number, c: number): [number, number] { const b = w.bodies; return [b.x[c] + (b.x[i] > b.x[c] ? 1 : -1) * 2.1, b.y[c] - 2]; }
/** It is out of the fight: beaten, or busy eating. */
export const trollOut = (w: World): boolean => { const d = w.bell!.state[S.does]; return d === TROLL.sulks || d === TROLL.staggers || d === TROLL.gone || d === TROLL.eats || d === TROLL.dozes; };

export function setTroll(w: World, site: BellSite, p: number, walks = true): void {
  const { state: st, at } = w.bell!, x = p === BELL_PHASE.larder ? site.door.x : p === BELL_PHASE.yard ? site.gate.x : site.home.x, y = p === BELL_PHASE.larder ? site.door.y : p === BELL_PHASE.yard ? site.gate.y + 6 : site.home.y;
  let i = trollAt(w);
  // (a round that starts over finds it at its supper already)
  if (p === BELL_PHASE.yard && !walks) { does(w, TROLL.gone); return; }
  const face = p === BELL_PHASE.larder ? 0.2 : p === BELL_PHASE.yard ? 0.75 : 0.5;
  if (i < 0) { i = spawnEnemy(w, ARCH.bellTroll, x, y, { face }); st[S.troll] = i + 1; }
  if (i >= 0) { w.bodies.x[i] = x; w.bodies.y[i] = y; w.bodies.face[i] = face; }
  at[A.troll] = BELL.troll.hp; st[S.hunt] = 0; st[S.arch] = -1; st[S.after] = 0;
  does(w, p === BELL_PHASE.larder ? TROLL.waits : p === BELL_PHASE.yard ? TROLL.larder : TROLL.sits);
}
/** Link k has been knocked on, `slow`ly or as goblins do. Does it come? One that is fed only trusts the slow knock, and in the yard it has better things to do. */
export function trollHears(w: World, k: number, slow: boolean): boolean {
  const st = w.bell!.state, d = st[S.does];
  if (st[S.phase] === BELL_PHASE.land && trollAt(w) < 0) return !st[S.hush] && (slow || !st[S.fed]); // (it sets out: bell-land.ts)
  if ((st[S.phase] !== BELL_PHASE.gate && st[S.phase] !== BELL_PHASE.land) || trollAt(w) < 0 || d === TROLL.eats || (st[S.fed] && !slow) || d === TROLL.sulks || d === TROLL.staggers) return false;
  st[S.arch] = k; st[S.rises] = d === TROLL.sits ? T(BELL.troll.rises) : 0; st[S.blows] = 0; st[S.calm] = st[S.fed]; st[S.hunt] = 0;
  does(w, TROLL.comes);
  return true;
}
/** The gate is open, whoever broke it: it goes for the butter. */
export function trollGoesIn(w: World): void { const st = w.bell!.state; st.fill(0, S.calls, S.calls + ARCHES); st[S.hunt] = 0; does(w, TROLL.larder); }
/** Turns it towards (x, y), `rate` turns a second. */
export function turns(w: World, i: number, x: number, y: number, rate = 0.55): void { const b = w.bodies, off = angleDiff(atan2Turns(y - b.y[i], x - b.x[i]), b.face[i]), most = rate / 60; b.face[i] += Math.max(-most, Math.min(most, off)); }
/** On a land: how wide it is to rock that has held it for `after` s, and s that it squeezes past. (Some ways there are laid for smaller feet.) */
const SQUEEZES = { r: 0.55, after: 0.4, for: 2 } as const;
/** Is the troll squeezing past something? */
function squeezes(w: World, i: number, speed: number): boolean {
  const at = w.bell!.at, b = w.bodies, went = len(b.x[i] - at[A.px], b.y[i] - at[A.py]);
  at[A.px] = b.x[i]; at[A.py] = b.y[i];
  if (at[A.held] < 0) at[A.held]++; else at[A.held] = went < (0.3 * speed * BODY.pace) / 60 ? at[A.held] + 1 : 0;
  if (at[A.held] > T(SQUEEZES.after)) at[A.held] = -T(SQUEEZES.for);
  return at[A.held] < 0;
}
/** One step to (x, y), round what stands in the way. Returns u that are left. */
export function goes(w: World, i: number, x: number, y: number, speed: number, rate = 0.55, site?: BellSite): number {
  const b = w.bodies, left = len(x - b.x[i], y - b.y[i]);
  if (left < 0.05 || b.stun[i] || b.frozen[i]) return left;
  const g = site?.gate, inGate = (px: number, py: number): boolean => !!g && Math.abs(px - g.x) < 4.5 && Math.abs(py - g.y) < 4.6;
  // (something as wide as the troll goes through the gateway straight: on a slant its posts hold it)
  const [tx, ty] = g && inGate(b.x[i], b.y[i]) && !inGate(x, y) ? [g.x, g.y + (y > g.y ? 5 : -5)] : wayNear(w, i, x, y);
  let dx = tx - b.x[i], dy = ty - b.y[i], d = len(dx, dy) || 1;
  const troll = !!w.trip && isTroll(w, i), wide = troll ? ARCHETYPES[ARCH.bellTroll].radius : b.r[i], slim = troll && squeezes(w, i, speed);
  if (troll) b.r[i] = slim ? SQUEEZES.r : wide;
  if (wide > 1 && !slim) {
    // (the ways are laid for smaller feet: of the headings it fits through, the one nearest to the way and to where it already faces)
    const way = atan2Turns(dy, dx), side = wide * 0.95;
    let least = 1e9, to = way;
    for (let k = 0; k < 16; k++) {
      const turn = way + k / 16, cx = cosTurns(turn), cy = sinTurns(turn), cost = Math.abs(angleDiff(turn, way)) + 0.3 * Math.abs(angleDiff(turn, b.face[i]));
      if (cost >= least) continue;
      const free = (s: number, reach: number): boolean => clipRay(w, b.x[i] - cy * s, b.y[i] + cx * s, cx, cy, reach, -1, true)[1] === -1;
      if (free(0, wide + 0.5) && free(side, 1) && free(-side, 1)) { least = cost; to = turn; }
    }
    dx = cosTurns(to) * d; dy = sinTurns(to) * d;
  }
  const u = Math.min(d, (speed * BODY.pace * (1 - chillSlowOf(b.chill[i]))) / 60);
  b.x[i] += (dx / d) * u; b.y[i] += (dy / d) * u;
  if (left > 0.4) turns(w, i, tx, ty, rate);
  return left;
}
/** Its fists come down round (x, y): on everybody there, whoever's side they are on, and on what a wizard has raised. */
function hits(w: World, x: number, y: number, r: number, hurts: number, throws: number): void {
  const { state: st } = w.bell!, b = w.bodies, i = trollAt(w), wl = w.walls;
  let took = 0;
  for (let q = 0; q < MAX_BODIES; q++) {
    if (q === i || !alive(w, q) || isPlace(w, q) || (q < MAX_SEATS && !stands(w, q))) continue;
    const dx = b.x[q] - x, dy = b.y[q] - y, d = len(dx, dy);
    if (d > r + b.r[q]) continue;
    // (away from it, not from where its fists land)
    const ex = b.x[q] - b.x[i], ey = b.y[q] - b.y[i], l = len(ex, ey), ux = l > 1e-6 ? ex / l : 0, uy = l > 1e-6 ? ey / l : 1;
    took++;
    if (q < MAX_SEATS) { strike(w, i, q, hurts, throws, ux, uy); continue; }
    if (isCook(w, q)) { bares(w, true); addKnock(w, q, ux, uy, 9); continue; }
    if (b.kind[q] !== KIND.enemy) continue;
    if (b.arch[q] === ARCH.bellLid && lidded(w, q)) { flings(w, b.x[q], b.y[q], 0.1); addKnock(w, q, ux, uy, throws); continue; }
    b.hp[q] -= b.arch[q] === ARCH.brute ? BELL.troll.brute : BELL.troll.own;
    b.lastHit[q] = w.clock[0]; b.lastDX[q] = ux; b.lastDY[q] = uy; b.lastEl[q] = EL.earth; b.lastMix[q] = 0;
    b.lastKind[q] = HIT_KIND.smash;
    addKnock(w, q, ux, uy, throws);
  }
  for (let k = 0; k < LEGS; k++) { const q = st[S.leg + k] - 1; if (q >= 0 && len(b.x[q] - x, b.y[q] - y) < r) breaksLeg(w, k); }
  // (all it reaches first, then they go: one that breaks can free a slot)
  const met: number[] = [];
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] && wl.owner[k] !== TERRAIN && segDist(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])[0] < r) met.push(k);
  for (const k of met) damageWall(w, k, 400, 0, x, y, 0, 0, i);
  note(w, EV.trollHits, x, y, took, i);
}
/** Something a wizard has raised keeps it from getting on: it swats what is round it, and then goes on to what it was `then` at. */
function shutIn(w: World, i: number, then: number, late = false): boolean {
  const { state: st, at } = w.bell!, b = w.bodies, wl = w.walls, n = st[S.dt] % T(2);
  if (n === 1) { at[A.gx] = b.x[i]; at[A.gy] = b.y[i]; }
  if (!late && (n || st[S.dt] < T(2) || b.frozen[i] || b.stun[i] || len(b.x[i] - at[A.gx], b.y[i] - at[A.gy]) > 0.8)) return false;
  let met = false;
  for (let k = 0; k < MAX_WALLS && !met; k++) met = !!wl.type[k] && wl.owner[k] !== TERRAIN && segDist(b.x[i], b.y[i], wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])[0] < b.r[i] + BELL.troll.round;
  if (met) drawsBack(w, -1, then);
  return met;
}
/** It draws back at `victim`, or (-1) at whatever is round it. */
function drawsBack(w: World, victim: number, then: number): void { const st = w.bell!.state; st[S.hunt] = victim + 1; st[S.after] = then; does(w, TROLL.swats); }

/** After whoever it smells: a wizard with stew on them, else the Cook. -1: nobody. */
function smells(w: World, site: BellSite, i: number): number {
  const b = w.bodies, st = w.bell!.state, [s] = nearest(w, b.x[i], b.y[i], (q) => st[S.smell + q] > 0 && (inYard(w, site, q) || b.y[q] < site.gate.y + 12));
  return s >= 0 ? s : cookBody(w);
}
export function tickTroll(w: World, site: BellSite): void {
  const { state: st, at } = w.bell!, b = w.bodies, i = trollAt(w), k = BELL.troll, p = st[S.phase];
  if (i < 0) return;
  const lost = Math.max(0, b.maxHp[i] - b.hp[i]);
  st[S.dt]++;
  if (!trollEats(w)) at[A.troll] = Math.max(0, at[A.troll] - lost);
  b.hp[i] = b.maxHp[i]; b.kx[i] = b.ky[i] = 0;
  if (at[A.troll] <= 0 && !trollOut(w) && bellFights(p) && !trollEats(w)) { does(w, TROLL.staggers); st.fill(0, S.calls, S.calls + ARCHES); note(w, EV.trollSulks, b.x[i], b.y[i], 0, i); }
  // (a supper heals it, so that what goes astray in the yard doesn't add up)
  if (st[S.does] === TROLL.licks) at[A.troll] = Math.min(k.hp, at[A.troll] + 0.6);
  switch (st[S.does]) {
    case TROLL.sits: {
      // whoever comes too near, or hurts it
      const [s, d] = nearest(w, b.x[i], b.y[i]);
      if (p === BELL_PHASE.gate && s >= 0 && (d < k.minds || (lost > 0 && d < k.sees))) { st[S.blows] = T(k.hunts); drawsBack(w, s, TROLL.hunts); }
      return;
    }
    case TROLL.comes: {
      const a = site.arches[st[S.arch]];
      if (st[S.rises]) { st[S.rises]--; turns(w, i, a.x, a.y, 0.4); return; }
      if (goes(w, i, a.x + HITS.x, a.y + HITS.y, st[S.calm] ? k.calm : k.hurries, 0.55, site) < 0.7) { does(w, TROLL.batters); return; }
      // (what it can't get to at all, it gives up)
      if (!shutIn(w, i, TROLL.comes) && st[S.dt] > T(14) && !shutIn(w, i, TROLL.comes, true)) { st.fill(0, S.calls, S.calls + ARCHES); does(w, TROLL.sniffs); }
      return;
    }
    case TROLL.batters: {
      const a = site.arches[st[S.arch]], x = a.x + LINK.x, y = a.y + LINK.y + 1.2, c = k.batter;
      turns(w, i, st[S.arch] === GATE_ARCH ? site.gate.x + site.gateHalf : x, st[S.arch] === GATE_ARCH ? site.gate.y : y, 0.8);
      const n = st[S.dt] % T(c.s);
      if (n === T(c.lands)) {
        st[S.calls + st[S.arch]] = 0; st[S.blows]++;
        hits(w, x, y, c.r, c.hurts, c.throws);
        if (st[S.arch] === GATE_ARCH && at[A.gate] > 0) { at[A.gate] -= at[A.gateMax] * BELL.gate.blow; if (at[A.gate] <= 1) { gateFalls(w, site, true); return; } note(w, EV.bellGateHit, site.gate.x, site.gate.y); }
      }
      if (st[S.dt] >= T(c.s) * c.n) { st[S.blows] = 0; does(w, TROLL.sniffs); }
      return;
    }
    case TROLL.sniffs:
      if (st[S.dt] < T(k.sniffs)) return;
      if (st[S.fed]) { does(w, TROLL.home); return; }
      st[S.blows] = T(k.hunts); does(w, TROLL.hunts);
      return;
    case TROLL.hunts: {
      const [s, d] = nearest(w, b.x[i], b.y[i], (q) => b.y[q] > site.gate.y);
      if (--st[S.blows] <= 0 || s < 0 || d > k.sees) { st[S.hunt] = 0; does(w, TROLL.home); return; }
      st[S.hunt] = s + 1;
      goes(w, i, b.x[s], b.y[s], k.chases, 0.55, site);
      if (d < k.swat.from) drawsBack(w, s, TROLL.hunts);
      return;
    }
    case TROLL.swats: {
      const c = k.swat, v = st[S.hunt] - 1;
      // (the time it goes on looking for somebody runs while it swats at them too)
      if (st[S.after] === TROLL.hunts) st[S.blows]--;
      if (v >= 0 && alive(w, v) && st[S.dt] < T(c.lands * c.tracks)) turns(w, i, b.x[v], b.y[v], 1.2);
      if (st[S.dt] === T(c.lands)) {
        st[S.hit] = 0;
        if (v < 0) hits(w, b.x[i], b.y[i], b.r[i] + k.round, c.hurts, c.throws);
        else hits(w, b.x[i] + cosTurns(b.face[i]) * c.ahead, b.y[i] + sinTurns(b.face[i]) * c.ahead, c.r, c.hurts, c.throws);
      }
      if (st[S.dt] >= T(c.s)) { does(w, st[S.hit] ? TROLL.laps : st[S.after]); if (st[S.does] === TROLL.gateway) st[S.dt] = T(k.takes); }
      return;
    }
    // (on the pass it goes off the way it came: bell-land.ts takes it away once nobody sees it)
    case TROLL.home: if (p === BELL_PHASE.land) { goes(w, i, at[A.hx], at[A.hy], k.walks, 0.55, site); return; } if (goes(w, i, site.home.x, site.home.y, k.walks, 0.55, site) < 0.6) does(w, TROLL.sits); else if (st[S.dt] > T(20)) does(w, TROLL.sits); return;
    case TROLL.staggers: if (st[S.dt] >= T(k.staggers)) does(w, TROLL.sulks); return;
    case TROLL.sulks: if (p === BELL_PHASE.land && st[S.dt] >= T(k.sulks)) does(w, TROLL.home); return;
    case TROLL.larder:
      // (between the arch and the wall there is no room for it: from out in the field it comes at the gate from the front)
      if (b.y[i] > site.gate.y + 0.5 && Math.abs(b.x[i] - site.gate.x) > 2.5) { goes(w, i, site.gate.x, site.gate.y + 6, k.hurries, 0.55, site); shutIn(w, i, TROLL.larder); return; }
      if (goes(w, i, site.door.x, site.door.y, k.hurries, 0.55, site) < 0.7) { b.kind[i] = KIND.none; st[S.troll] = 0; does(w, TROLL.gone); note(w, EV.trollEats, site.door.x, site.door.y); }
      else shutIn(w, i, TROLL.larder);
      return;
    case TROLL.waits: if (st[S.dt] < T(1)) return; does(w, st[S.fed] ? TROLL.takes : TROLL.follows); return;
    case TROLL.follows: {
      const v = smells(w, site, i);
      if (v < 0) return;
      st[S.hunt] = v + 1;
      const d = len(b.x[v] - b.x[i], b.y[v] - b.y[i]);
      if (v < MAX_SEATS) { goes(w, i, b.x[v], b.y[v], k.chases, 0.55, site); if (d < k.swat.from) drawsBack(w, v, TROLL.follows); return; }
      // (the Cook it comes at from the side, so that both can be seen as his lid goes; if it can't for long, from anywhere)
      const [x, y] = beside(w, i, v);
      goes(w, i, x, y, k.chases, 0.55, site);
      if (d < k.swat.from - 0.6 && (b.y[i] - b.y[v] < Math.abs(b.x[i] - b.x[v]) * 0.6 || st[S.dt] > T(5))) drawsBack(w, v, TROLL.follows);
      return;
    }
    case TROLL.laps: if (st[S.dt] >= T(k.laps)) does(w, TROLL.follows); return;
    case TROLL.takes: {
      const c = cookBody(w), late = st[S.dt] > T(16);
      if (c < 0) { does(w, TROLL.gateway); return; }
      const [x, y] = beside(w, i, c);
      if (goes(w, i, x, y, k.hurries, 0.55, site) > 0.5 && !late) { shutIn(w, i, TROLL.takes); return; }
      turns(w, i, b.x[c], b.y[c], 1.2);
      if (!late && Math.abs(angleDiff(atan2Turns(b.y[c] - b.y[i], b.x[c] - b.x[i]), b.face[i])) > 0.04) return;
      does(w, TROLL.gateway);
      // (with everything stopped for it, the ladle changes hands meanwhile)
      if (stops(w, 'takesLadle', i)) { takesLadle(w); st[S.dt] = T(k.takes); }
      return;
    }
    case TROLL.gateway:
      if (st[S.dt] === T(k.has)) takesLadle(w);
      if (st[S.dt] < T(k.takes)) return;
      if (goes(w, i, site.gate.x + SITS.x, site.gate.y + SITS.y, k.hurries, 0.8, site) > 0.4 && st[S.dt] < T(16)) { if (st[S.dt] > T(k.takes)) shutIn(w, i, TROLL.gateway); return; }
      // (nobody is left outside behind its back)
      for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && b.y[s] > site.gate.y - 2.6 && (!w.trip || b.y[s] < site.gate.y + BELL.outside) && Math.abs(b.x[s] - site.gate.x) < site.wide) { b.x[s] = site.gate.x + (s - 1.5) * 1.5; b.y[s] = site.gate.y - 3.5; b.kx[s] = b.ky[s] = 0; }
      b.x[i] = site.gate.x + SITS.x; b.y[i] = site.gate.y + SITS.y; b.face[i] = SITS_FACING; does(w, TROLL.licks); say(w, SAYS.lids); stops(w, 'sitsDown', i);
      return;
    case TROLL.licks: {
      // whoever bumps into it, from any side
      b.x[i] = site.gate.x + SITS.x; b.y[i] = site.gate.y + SITS.y; b.face[i] = SITS_FACING;
      if (st[S.swung]) { if (--st[S.swung] === T(k.sit[1] - k.sit[0])) { hits(w, b.x[i], b.y[i], b.r[i] + 1.2, k.swat.hurts, k.swat.throws); swatted(w, b.x[i], b.y[i], b.r[i] + 3.6); } return; }
      const [s, d] = nearest(w, b.x[i], b.y[i]);
      if (s >= 0 && d < b.r[i] + b.r[s] + 0.35) st[S.swung] = T(k.sit[1]);
      return;
    }
    case TROLL.leaves: goes(w, i, site.gate.x, site.gate.y + site.south + 12, k.calm, 0.55, site); return;
    default:
  }
}
const bellFights = (p: number): boolean => p === BELL_PHASE.gate || p === BELL_PHASE.yard || p === BELL_PHASE.larder || p === BELL_PHASE.land;
/** Three slow knocks from the village: it goes down to them. */
export function trollLeaves(w: World): void { if (trollAt(w) >= 0 && w.bell!.state[S.does] !== TROLL.leaves) does(w, TROLL.leaves); }
/** It has caught the Cook, and has his stew before it. */
export const trollFeeds = (w: World): void => { w.bell!.state[S.hit] = 1; };
/** The one in the gateway swats at what has run into it. */
export function trollSwats(w: World): void { w.bell!.state[S.swung] = T(BELL.troll.sit[1]); }
/** s since it began to swat from where it sits, or -1. */
export const sitSwat = (w: World): number => { const s = w.bell?.state[S.swung] ?? 0; return s ? BELL.troll.sit[1] - s / 60 : -1; };
/** What of the harm done to it counts: none while it sulks, or once the fight is over. */
export const trollShut = (w: World, i: number): boolean => { const st = w.bell!.state; return isTroll(w, i) && (st[S.does] === TROLL.sulks || st[S.does] === TROLL.staggers || st[S.does] === TROLL.eats || st[S.does] === TROLL.dozes || !bellFights(st[S.phase])); };
