/**
 * The people who run up from the harbor out of the cold (sim harbor-folk.ts), as drawn: their own bodies and clothes
 * (tools/sprites-3d/looks.py), white with rime till somebody warms them, looking back over a shoulder as they run; one hangs over
 * another's shoulder (tools/sprites-3d/gate_moves.py), and a goblin at their heels has its hand out after the last (sim court-chase.ts); and the dock worker waves you to a stop to say what is coming, and later,
 * back on the quay, points at what they mean, and waves both arms at whoever is still out on the bay (sim dock-worker.ts).
 */
import { DOCK, DOCK_DOES, HARBOR_FOLK, dockDoes, dockStops, grasps, harborFrost, harborPerson, type World } from '@wizard-sim/sim';
import { model } from '../art/model-pose';
import type { BodyFx } from './fx/infusion';
import { STAND, sway } from './guide';

/** Person k's model now; none for k < 0. */
export const harborModel = (w: World, k: number): string | undefined => (k < 0 ? undefined : HARBOR_FOLK[k].model + (harborFrost(w, k) ? '-rime' : ''));
/** Their models, on their way before the gate opens. */
export function loadHarborFolk(): void { for (const p of HARBOR_FOLK) { model(`${p.model}-rime`); model(p.model); } }

/** u from the ground to the shoulder somebody hangs over, less the height their own hips are at; and u to the carrier's right it is. */
const SHOULDER = 1.05, RIGHT = 0.3;
/** They look back once in this many s, for this share of them, this far round (rad). */
const LOOKS = 2.6, FOR = 0.4, ROUND = 1.25;

/** How high the arm that points is held, and how far it goes up and down from there (radians, 0 level). */
const POINTS = 0.12, JABS = 0.06;
/** Both arms that wave: how high, and how far out to the sides and in again: beside the head, where the words over it don't cover
 * them; and the share of the way they turn from you to the camera, for both arms to show. */
const HAILS = 1.05, OUT = 2.3, SWINGS = 1.5, OPENS = 0.65;

/** The goblin at the sister's heels bends after her and snatches at her with one hand: how far down it bends, how high its arm is held (radians, 0 level), and how far and how often it snatches. */
const BENDS = 0.22, GRABS = 0.35, SNATCH = 0.3, OFTEN = 5;
const grabsAt = (i: number, now: number): BodyFx => ({ lift: 0, lean: 0, away: [1, 0], flash: 0, props: [], stoop: BENDS, reach: [0, 1, GRABS + SNATCH * Math.sin(now * OFTEN + i)] });

/** The pose of one of them, as the body's own clip and its time (bodies.ts fx); null for anybody else. */
export function harborBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const k = harborPerson(w, i);
  if (k < 0) return grasps(w, i) ? grabsAt(i, (w.clock[0] + alpha) / 60) : null;
  const now = (w.clock[0] + alpha) / 60, pose: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  if (HARBOR_FOLK[k].on !== undefined) {
    const a = w.bodies.face[i] * Math.PI * 2;
    return { ...pose, move: 'draped', t: now % 1, turn: Math.PI, lift: SHOULDER + 0.05 * Math.abs(Math.sin(now * 9)), off: [-Math.sin(a) * RIGHT, Math.cos(a) * RIGHT] };
  }
  const does = k === DOCK ? dockDoes(w) : undefined;
  if (does !== undefined) {
    if (does === DOCK_DOES.goes) return pose;
    const stands = { ...pose, move: 'idle', t: sway(STAND, now), props: [] };
    if (does === DOCK_DOES.points) return { ...stands, reach: [0, 1, POINTS + JABS * Math.sin(now * 7)] };
    if (does !== DOCK_DOES.waves) return stands;
    const south = Math.PI / 2 - w.bodies.face[i] * Math.PI * 2;
    return { ...stands, turn: OPENS * Math.atan2(Math.sin(south), Math.cos(south)), reach: [1, 1, HAILS, OUT + SWINGS * Math.sin(now * 8)] };
  }
  if (k === DOCK && dockStops(w)) return { ...pose, move: 'wave', t: now % 2.2 };
  const u = (now / LOOKS + k * 0.37) % 1, back = u < FOR ? Math.sin((u / FOR) * Math.PI) : 0;
  pose.glance = (k % 2 ? 1 : -1) * ROUND * Math.min(1, back * 1.6);
  if (HARBOR_FOLK.some((p) => p.on === k)) return { ...pose, move: 'carry', t: now % 1, walk: 'legs' };
  return pose;
}
