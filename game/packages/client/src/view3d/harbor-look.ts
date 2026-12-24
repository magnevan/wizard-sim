/**
 * The camera at the opening's harbor. As the first wizard comes down the stair it looks round once: out and west, until the
 * store that breathes frost and the lighthouse that throws lightning are in one picture, and back (sim harbor.ts lookRound,
 * so everybody near sees it together). And once the store is calm and Cold is theirs, it leans west for whoever stands on
 * the quay's end or the causeway, so that the far side of the gap shows. Not before: Shield teleports as far as the cursor
 * reaches, and until then the far side is to be out of sight. Once the last goblin has fallen it turns to the haul road while
 * the ice there breaks up, as far as it must for the road's foot to show beside the wizards, and back. It is drawn only: the sim doesn't know.
 * why: design/2026-12-23-the-lighthouse-rock
 * why: design/2026-12-24-the-fight-comes-back-to-the-quay
 */
import { BAY, EL, ICE_PHASE, byStore, harborPhase, inBox, isHarbor, lookRound, roadBreaks, type Box, type World } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** Where the look round aims, u from the crystal, the ground it shows top to bottom, and how near to the stair's foot a followed wizard must be for it. */
const AIM = [-34, 40] as const, SHOWS = 90, NEAR = BAY.sees;
/** The shares of it that the way out ends and the way back begins at. */
const OUT = 0.26, BACK = 0.72;
/** Where the lean applies, u from the crystal; how far west it goes at most; the spot it never aims west of, half-way over the gap; and the ground surely in the picture to either side. */
const END: Box = [-32, 43, -1, 68], WEST = 11, MIDDLE = -29, SIDE_ROOM = 15;
/** 1/s: how quickly the lean comes and goes. */
const EASE = 1.6;

/** The road's foot, u from the crystal; u out of the harbor over which the turn to it fades; u up from the middle of the picture, down and to a side that are surely in it, not pulled out; and the furthest it pulls out. */
const ROAD = [-22, -3] as const, FADES = 8, UP = 9.5, DOWN = 7.5, ASIDE = 9, MOST = 3.4;
/** s round the ice's breaking that the turn takes, there and back. */
const TURNS = 0.9;

const smooth = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };
/** How far out the look round is, 0..1, a share k of the way through it. */
export const lookedOut = (k: number | undefined): number => (k === undefined ? 0 : smooth(k / OUT) * (1 - smooth((k - BACK) / (1 - BACK))));

/** How far (u) to aim from (x, y), counted from the crystal, to have the road's foot in the picture as well, and how far to pull out. */
export function roadLook(x: number, y: number, viewH: number): { x: number; y: number; pull: number } {
  const s = viewH / VIEW_H, up = y - ROAD[1], side = Math.abs(x - ROAD[0]);
  if (up <= UP * s && side <= ASIDE * s) return { x: 0, y: 0, pull: 1 };
  const pull = Math.max(1, Math.min(MOST, Math.max(up / ((UP + DOWN) * s), side / (2 * ASIDE * s)))), k = pull * s;
  return { x: Math.sign(ROAD[0] - x) * Math.max(0, side - ASIDE * k), y: -Math.max(0, up - UP * k), pull };
}

export class HarborLook {
  private west = 0;
  /** How much of the look round this screen takes part in, 0..1: eased, so that nobody's view jumps who walks into its reach, or out of it, while it lasts. */
  private joins = 0;
  private begun = false;

  /** How far (sim u) to aim from the followed wizards' middle (cx, cy), who reach halfX either way of it, and how far to pull out; dt in real seconds, viewH the ground the camera shows top to bottom; `still`: one of them is casting. */
  frame(w: World, cx: number, cy: number, halfX: number, dt: number, viewH: number, still = false): { x: number; y: number; pull: number } {
    const here = isHarbor(w), [ox, oy] = here ? byStore(w, [0, 0]) : [0, 0], x = cx - ox, y = cy - oy;
    const near = here && Math.hypot(x - BAY.foot[0], y - BAY.foot[1]) < NEAR ? 1 : 0;
    let to = 0;
    if (here && harborPhase(w) >= ICE_PHASE.store && w.party!.pools[EL.cold - 1] > 0 && inBox(END, x, y)) {
      const scale = viewH / VIEW_H;
      to = Math.max(0, Math.min(WEST * scale, x - MIDDLE, SIDE_ROOM * scale - halfX));
    }
    if (!this.begun) { this.begun = true; this.west = to; this.joins = near; }   // (whoever starts there finds it so)
    const k = 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE);
    if (!still) this.west += (to - this.west) * k;
    this.joins += (near - this.joins) * k;
    const out = here ? this.joins * lookedOut(lookRound(w)) : 0;
    if (!to && this.west < 1e-3) this.west = 0;
    const [nx0, ny0, nx1, ny1] = BAY.near;
    const go = here ? roadBreaks(w) : -1, turn = go > -TURNS && go < BAY.melts + TURNS + 0.5 ? smooth((go + TURNS) / TURNS) * (1 - smooth((go - BAY.melts - 0.5) / TURNS)) * (1 - smooth(Math.hypot(Math.max(nx0 - x, 0, x - nx1), Math.max(ny0 - y, 0, y - ny1)) / FADES)) : 0;
    if (turn > 0) { const r = roadLook(x, y, viewH); return { x: r.x * turn - this.west * (1 - turn), y: r.y * turn, pull: 1 + (r.pull - 1) * turn }; }
    return { x: (AIM[0] - x) * out - this.west * (1 - out), y: (AIM[1] - y) * out, pull: 1 + (SHOWS / VIEW_H - 1) * out };
  }
}
