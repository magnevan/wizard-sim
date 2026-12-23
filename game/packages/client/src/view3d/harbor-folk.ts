/**
 * The people who run up from the harbor out of the cold (sim harbor-folk.ts), as drawn: their own bodies and clothes
 * (tools/sprites-3d/looks.py), white with rime till somebody warms them, looking back over a shoulder as they run; one hangs over
 * another's shoulder (tools/sprites-3d/gate_moves.py); and the dock worker waves you to a stop to say what is coming.
 */
import { DOCK, HARBOR_FOLK, dockStops, harborFrost, harborPerson, type World } from '@wizard-sim/sim';
import { model } from '../art/model-pose';
import type { BodyFx } from './fx/infusion';

/** Person k's model now; none for k < 0. */
export const harborModel = (w: World, k: number): string | undefined => (k < 0 ? undefined : HARBOR_FOLK[k].model + (harborFrost(w, k) ? '-rime' : ''));
/** Their models, on their way before the gate opens. */
export function loadHarborFolk(): void { for (const p of HARBOR_FOLK) { model(`${p.model}-rime`); model(p.model); } }

/** u from the ground to the shoulder somebody hangs over, less the height their own hips are at; and u to the carrier's right it is. */
const SHOULDER = 1.05, RIGHT = 0.3;
/** They look back once in this many s, for this share of them, this far round (rad). */
const LOOKS = 2.6, FOR = 0.4, ROUND = 1.25;

/** The pose of one of them, as the body's own clip and its time (bodies.ts fx); null for anybody else. */
export function harborBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const k = harborPerson(w, i);
  if (k < 0) return null;
  const now = (w.clock[0] + alpha) / 60, pose: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  if (HARBOR_FOLK[k].on !== undefined) {
    const a = w.bodies.face[i] * Math.PI * 2;
    return { ...pose, move: 'draped', t: now % 1, turn: Math.PI, lift: SHOULDER + 0.05 * Math.abs(Math.sin(now * 9)), off: [-Math.sin(a) * RIGHT, Math.cos(a) * RIGHT] };
  }
  if (k === DOCK && dockStops(w)) return { ...pose, move: 'wave', t: now % 2.2 };
  const u = (now / LOOKS + k * 0.37) % 1, back = u < FOR ? Math.sin((u / FOR) * Math.PI) : 0;
  pose.glance = (k % 2 ? 1 : -1) * ROUND * Math.min(1, back * 1.6);
  if (HARBOR_FOLK.some((p) => p.on === k)) return { ...pose, move: 'carry', t: now % 1, walk: 'legs' };
  return pose;
}
