/**
 * Quiet stretches: nothing is going on, so a lost connection may cost less than it does in a fight. Three things go by it.
 * A page plays on for longer while a friend is silent (net rollback.ts `quiet`), and a player who comes back after a drop
 * stands where they had walked meanwhile (comeBack, the cheat 'back'). And Concentration comes back faster (step.ts, CASTING.concQuiet).
 * why: design/2026-12-28-dropped-in-a-quiet-stretch
 */
import { AMBUSH_PHASE } from './ambush';
import { ARCHETYPES, drillBody, standsBy } from './archetypes';
import { doorShut } from './barrow';
import { BSTEP } from './battery-waves';
import { BEND_PHASE, bendPhase } from './bend';
import { CELL, QUIET, T } from './config';
import { FIGHT, CF } from './court-fight';
import { RING_PHASE, ringPhase } from './court-ring';
import { drumLoose } from './drum';
import { standable } from './effects';
import { FLAME_PHASE, FS } from './flame';
import { floesComing } from './floes';
import { len } from './geom';
import { ICE_PHASE, IS } from './ice';
import { roadLine } from './harbor';
import { gateLine } from './main-gate';
import { onFoot } from './nav';
import { NIGHT_PHASE, nightPhase } from './night-camp';
import { possessed } from './possess';
import { quarryFought } from './quarry';
import { townFights } from './townsfolk';
import { fightClose } from './trip';
import { EV, KIND, MAX_BODIES, MAX_SEATS, PHASE_ENC, SURF, alive, type World } from './world';
import { YF_PHASE, yardFirePhase } from './yard-fire';

/** Is a living enemy within QUIET.near u of (x, y)? One that only stands there to be hit, and fights nobody, doesn't count. */
function enemyNear(w: World, x: number, y: number): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.enemy && alive(w, i) && !drillBody(b.arch[i]) && !standsBy(b.arch[i]) && len(b.x[i] - x, b.y[i] - y) < QUIET.near) return true;
  }
  return false;
}

/** Is a wave, an ambush or a scripted fight under way? More enemies may come, with none about at the moment. A new such fight belongs here. */
function fightOn(w: World): boolean {
  const st = w.enc.state;
  if (w.mode.id === 'sandbox' || w.mode.id === 'survive') return st[0] === PHASE_ENC.wave;
  if (w.trip && fightClose(w)) return true;
  const night = nightPhase(w), ice = w.ice?.state[IS.phase];
  return night === NIGHT_PHASE.falls || night === NIGHT_PHASE.fight
    || (!!w.battery && st[0] !== 0 && st[1] > BSTEP.arrive && st[1] < BSTEP.after)
    || (w.mode.id === 'barrow' && doorShut(w, 'south'))
    || w.ambush?.state[0] === AMBUSH_PHASE.fight
    || drumLoose(w) || floesComing(w) || quarryFought(w)
    || w.flame?.state[FS.phase] === FLAME_PHASE.cart
    || ice === ICE_PHASE.quay || ice === ICE_PHASE.crack || ice === ICE_PHASE.swim
    || bendPhase(w) === BEND_PHASE.on
    || yardFirePhase(w) === YF_PHASE.fight
    || (!!w.court && w.court.state[CF.phase] > FIGHT.near && ringPhase(w) < RING_PHASE.hush)
    || (!!w.folk && townFights(w));
}

/** Is nothing going on anywhere near anybody: no enemy close, nobody hurt lately, burning or down, no fight under way? */
export function quiet(w: World): boolean {
  const b = w.bodies, since = w.clock[0] - T(QUIET.unhurt);
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard) continue;
    if (b.downed[s] || !alive(w, s) || b.burn[s] > 0 || (b.lastHit[s] > 0 && b.lastHit[s] > since) || enemyNear(w, b.x[s], b.y[s])) return false;
  }
  return !fightOn(w);
}

/** Is seat `s`'s wizard on their own feet: not held, thrown down, at a defence, or sitting at a camp's fire? */
const free = (w: World, s: number): boolean => {
  const b = w.bodies;
  return !!w.seats.active[s] && b.kind[s] === KIND.wizard && alive(w, s) && !b.downed[s] && !b.down[s] && !b.frozen[s] && !b.stun[s] && b.heldBy[s] < 0 && !possessed(w, s) && !w.night?.sit[s];
};

/** May seat `s`, whose page has just lost the match, keep the ground they walk from now on? Asked in their own world. */
export const keepsGround = (w: World, s: number): boolean => quiet(w) && free(w, s);

/**
 * What bars a way without being a wall: gates and rocks that push whoever walks into them, and enemies that stand rooted in a
 * road (thorns, vines). A new such bar belongs here. (Wagons, bales and the like can be walked round.)
 */
function shutWays(w: World): [number, number, number, number][] {
  const b = w.bodies, out = [gateLine(w), roadLine(w)].filter((l) => l !== undefined);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && alive(w, i) && !ARCHETYPES[b.arch[i]].speed) out.push([b.x[i], b.y[i], b.x[i], b.y[i]]);
  return out;
}

/**
 * Seat `s` is back after a drop and had walked to (x, y) in a world of their own. They stand there if it is quiet here
 * too, there and where their wizard was left, with an open way on foot between the two. False: they stay where they were.
 */
export function comeBack(w: World, s: number, x: number, y: number): boolean {
  const b = w.bodies;
  if (!free(w, s) || len(x - b.x[s], y - b.y[s]) < QUIET.stays || !quiet(w) || enemyNear(w, x, y)) return false;
  const at = spotBy(w, s, x, y);
  if (!at || !onFoot(w, b.x[s], b.y[s], at[0], at[1], shutWays(w))) return false;
  w.events.push({ tick: w.clock[0], kind: 'blink', ev: EV.back, who: s, x: b.x[s], y: b.y[s], x2: at[0], y2: at[1] });
  [b.x[s], b.y[s]] = at;
  b.vx[s] = b.vy[s] = 0;
  return true;
}

/** Eight ways round, as whole steps. */
const ROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const;
/** Free ground at (x, y), or a step or two beside it when somebody stands there by now; null: none. */
function spotBy(w: World, s: number, x: number, y: number): [number, number] | null {
  const dry = (px: number, py: number) => {
    const c = Math.floor((py + w.dims.h / 2) / CELL) * w.dims.gw + Math.floor((px + w.dims.w / 2) / CELL);
    return w.surf.kind[c] !== SURF.hole && w.surf.kind[c] !== SURF.fire;
  };
  for (let r = 0; r <= 2; r++) for (const [dx, dy] of ROUND) {
    const px = x + dx * r * QUIET.beside, py = y + dy * r * QUIET.beside;
    if (standable(w, s, px, py) && dry(px, py)) return [px, py];
    if (!r) break;
  }
  return null;
}
