/**
 * What a page sends for a recorded input: the recording as it is, or as the build under test would have sampled it.
 */
import { AIM_UNIT, PHASE, possessed, quantize, type PlayerInput, type World } from '../../packages/sim/src';

export type Hands = 'sent' | 'headings';

const HEADINGS = 128, HEADING_AIM = 4 / AIM_UNIT, AIM_LINGERS = 12;

function heading(dx: number, dy: number): { x: number; y: number } {
  const a = (Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * HEADINGS) / HEADINGS) * 2 * Math.PI;
  return { x: Math.cos(a), y: Math.sin(a) };
}

function aimInUse(w: World, seat: number): boolean {
  const s = w.seats, echoes = w.run?.echoAt, each = echoes ? echoes.length / s.active.length : 0;
  return s.phase[seat] !== PHASE.idle || !!s.bufCast[seat] || !!s.handT[seat] || !!s.blowT[seat] || !!s.guardT[seat] || !!s.specT[seat] || !!s.prevButtons[seat] || possessed(w, seat)
    || (!!echoes && echoes.subarray(seat * each, (seat + 1) * each).some((t) => t > 0));
}

/** One seat's hands: call once a tick, with the world the page saw as it sampled. */
export function handsOf(kind: Hands): (w: World, seat: number, raw: PlayerInput) => PlayerInput {
  let idle = 0;
  return (w, seat, raw) => {
    if (kind === 'sent') return raw;
    idle = raw.buttons || raw.press0 || raw.press1 ? 0 : idle + 1;
    const far = Math.hypot(raw.aimX, raw.aimY) * AIM_UNIT > 0.3, walks = raw.moveX !== 0 || raw.moveY !== 0;
    if (!far || raw.press0 || idle <= AIM_LINGERS || w.night?.hold?.[seat] || aimInUse(w, seat)) return raw;
    const look = heading(raw.aimX, raw.aimY), go = walks ? heading(raw.moveX, raw.moveY) : { x: 0, y: 0 };
    const q = quantize({ ...raw, moveX: go.x * 127, moveY: go.y * 127, aimX: look.x * HEADING_AIM, aimY: look.y * HEADING_AIM });
    return { ...q, moveX: q.moveX + 0, moveY: q.moveY + 0, aimX: q.aimX + 0, aimY: q.aimY + 0 };
  };
}
