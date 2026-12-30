/**
 * How far a party has come in the opening, as the last of its checkpoints that they have passed: what its save records (Mode.reached), so that
 * Continue starts there. Each is told by the state that its own start lays, or, where a start is only a place on the way, by somebody being there.
 * From the end back, since what comes later stands for all before it. why: code/2026-12-30-the-opening-keeps-how-far
 */
import { ambushAt } from './ambush';
import { RING_PHASE, RS, ringPhase } from './court-ring';
import { BSTEP } from './battery-waves';
import { BEND_PHASE, bendPhase } from './bend';
import { EL } from './elements';
import { FLAME_PHASE, FS } from './flame';
import { nearest } from './folk';
import { BAY, byStore, harborPhase, isHarbor } from './harbor';
import { ICE_PHASE } from './ice';
import { atInfirmary, infirmaryReached } from './infirmary';
import { LAMP_PHASE, lampPhase } from './lighthouse';
import { FOOT, QUARRY_PHASE, quarryPhase } from './quarry';
import { markerOf } from './room';
import type { World } from './world';
import { YF_PHASE, yardFirePhase } from './yard-fire';
import { yardNear } from './yard-gate';

/** u from the courtyard's start, from the ambush's soldier and from the foot of the harbor's stair and of the haul road that somebody has come there. */
const NEAR = { court: 9, ambush: 42, foot: 30 } as const;
const by = (w: World, at: readonly [number, number]): number => nearest(w, ...byStore(w, at))[1];
/** How far the battery's lesson is. */
const step = (w: World): number => (w.battery ? w.enc.state[1] : 0);

const passed: readonly (readonly [string, (w: World) => boolean])[] = [
  ['end', (w) => !!w.ring && ringPhase(w) === RING_PHASE.mended && w.ring.state[RS.over] > 0],
  ['court', (w) => bendPhase(w) === BEND_PHASE.won],
  ['bend', (w) => quarryPhase(w) === QUARRY_PHASE.clear],
  ['quarry', (w) => quarryPhase(w) !== QUARRY_PHASE.asleep || (isHarbor(w) && lampPhase(w) === LAMP_PHASE.mended && by(w, FOOT) < NEAR.foot)],
  ['floes', (w) => isHarbor(w) && lampPhase(w) === LAMP_PHASE.mended],
  ['lighthouse', (w) => harborPhase(w) === ICE_PHASE.over],
  ['harbor', (w) => isHarbor(w) && harborPhase(w) !== ICE_PHASE.still && by(w, BAY.foot) < NEAR.foot],
  ['gate', (w) => yardFirePhase(w) === YF_PHASE.out],
  ['yard-fire', (w) => yardFirePhase(w) !== YF_PHASE.cold],
  ['water', (w) => w.flame?.state[FS.phase] === FLAME_PHASE.done],
  ['shield', (w) => !!w.flame?.state[FS.on]],
  ['battery-repair', (w) => step(w) >= BSTEP.after],
  ['battery-burst', (w) => step(w) >= BSTEP.breath],
  ['battery-well-failing', (w) => step(w) >= BSTEP.free],
  ['battery', (w) => !!w.battery && w.enc.state[0] !== 0],
  ['ambush', (w) => { if (!w.ambush || !w.party?.pools[EL.life - 1]) return false; const [x, y] = ambushAt(w.def); return nearest(w, x, y)[1] < NEAR.ambush; }],
  ['infirmary-lit', (w) => !!w.inf && infirmaryReached(w) === 'lit'],
  ['infirmary-free', (w) => !!w.inf && infirmaryReached(w) === 'free'],
  ['infirmary', atInfirmary],
  ['yard', yardNear],
  ['courtyard', (w) => { const m = markerOf(w.def, 'court--start-0'); return !!m && nearest(w, m.x, m.y)[1] < NEAR.court; }],
];

/** The last checkpoint of the opening that this party has passed, or none; none either with everything unlocked (free play). */
export const openingReached = (w: World): string | undefined => (w.party?.free[0] ? undefined : passed.find(([, is]) => is(w))?.[0]);
