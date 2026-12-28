/**
 * Cuts a recorded match (a leg of an F9 report) into the stretches the netcode scorer plays (score.ts): the world at the
 * start of each, by field name so a later build can take it, and every seat's inputs from there. It runs in the build the
 * report came from, where the replay can be checked against the player's own hashes: what doesn't match is left out.
 */
import { deflateSync } from 'node:zlib';
import { snapshot, useLands, type World } from '../../packages/sim/src';
import { legInputs, type LegFile } from '../../packages/client/src/match-log';
import { replayLeg } from '../../packages/client/src/match-replay';
import { LEAD, SPAN, TAIL, type Pack, type Stretch } from './format';
import { layout } from './layout';

/** Inputs that stay the same for this long (ticks) are a player standing still, or away: not scored. */
const STILL = 60;
/** A stretch shorter than this says nothing. */
const LEAST = 30;

/** The stretches in which somebody does something: [first, end) ticks to score, at most SPAN each. */
export function busy(leg: LegFile): [number, number][] {
  const at = legInputs(leg), end = leg.first + leg.ticks, out: [number, number][] = [];
  const cut = (a: number, b: number) => { for (let t = a; t < b; t += SPAN) if (Math.min(b, t + SPAN) - t >= LEAST) out.push([t, Math.min(b, t + SPAN)]); };
  let from = leg.first, was = '', same = leg.first; // `same`: since when nothing changed
  for (let t = leg.first; t <= end; t++) {
    const now = t < end ? JSON.stringify(at(t)) : '';
    if (now === was && t < end) continue;
    if (t - same >= STILL) { cut(from, same + 1); from = t; }
    if (t === end) cut(from, end);
    same = t; was = now;
  }
  return out;
}

export async function packLeg(leg: LegFile, name: string): Promise<{ pack: Pack; compared: number; wrong: number[]; left: number }> {
  const want = busy(leg), starts = new Map(want.map(([a, b]) => [Math.max(leg.first + 1, a - LEAD), [a, b] as [number, number]]));
  const inputs = legInputs(leg), stretches: Stretch[] = [], end = leg.first + leg.ticks;
  let names: Pack['names'] = [];
  const { compared, wrong } = await replayLeg(leg, (w: World) => {
    const t = w.clock[0], s = starts.get(t);
    if (!s) return;
    names = layout(w);
    const to = Math.min(end, s[1] + TAIL), rows: number[][] = [];
    for (let k = t; k < to; k++) rows.push(inputs(k).flatMap((i) => [i.buttons, i.press0, i.press1, i.moveX, i.moveY, i.aimX, i.aimY]));
    stretches.push({ tick: t, from: s[0], to: s[1], rows, world: deflateSync(Buffer.concat(snapshot(w))).toString('base64'), tuning: leg.tunes.filter((x) => x.at <= t).at(-1)?.map ?? {} });
  });
  // A replay that parted from the player's world picks up again at the next keyframe: what lies between is not the match.
  const keys = leg.keyframes.map((k) => k.tick), bad: [number, number][] = wrong.map((t) => [t - 60, keys.find((k) => k >= t) ?? end]);
  for (const k of leg.keyframes) if (k.edited) bad.push([k.tick - 60, k.tick + 60]);
  for (const x of leg.tunes) if (x.at > leg.first) bad.push([x.at, x.at + 1]);
  const good = stretches.filter((s) => !bad.some(([a, b]) => s.tick < b && a < s.to));
  return {
    pack: { v: 1, name, room: leg.room, checkpoint: leg.checkpoint, party: leg.party, players: leg.players, runes: leg.runes, sword: leg.sword, starts: leg.starts, seats: leg.seats, minutes: leg.ticks / 3600, names, stretches: good },
    compared, wrong, left: stretches.length - good.length,
  };
}
export { useLands };
