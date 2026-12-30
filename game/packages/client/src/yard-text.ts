/**
 * The drill yard's prompts (sim yard.ts has the stations): the keys for each station, drawn as pictures (key-caps.ts),
 * with a few plain words over them, as the battery's are. The words are placeholders: the real lines come from
 * the script stage, after the blockout (docs/campaign/README.md, stage 5).
 */
import { EL, MAX_SEATS, YARD, YST, yardDone, yardMarker, type World } from '@wizard-sim/sim';
import type { Token } from './key-caps';

/** `press`: its keys wait for their moment, dimmed (soon), or are to be pressed this instant, lit and held down (now); else they press themselves in order. */
export interface YardPrompt { keys: Token[]; head?: string; /** What the keys do, small beside them, where `head` says something else. */ after?: string; press?: 'soon' | 'now'; /** How far the work it asks for has come, 0..1: the bar under a key to hold shows that, not the press. */ done?: number }

const RMB: Token = { key: 'rmb' };
export const WALK: YardPrompt = { head: 'Walk', keys: [{ key: 'lmb', hold: true }] };
/** Each station's prompt, by its marker in the level. */
export const STATIONS: readonly { st: number; at: string; p: YardPrompt }[] = [
  { st: YST.strike, at: 'strike', p: { head: 'Strike', keys: [RMB] } },
  { st: YST.heavy, at: 'heavy', p: { head: 'Heavy: shove it into the ring', keys: [{ key: 'rmb', hold: true }] } },
  { st: YST.retreat, at: 'retreat', p: { head: 'Hop out of the slam', keys: [{ key: 'shift' }, 'plus', { key: 'rmb' }] } },
  { st: YST.parry, at: 'parry', p: { head: 'Tap as the bolt lands', keys: [{ key: 'space' }] } },
  { st: YST.hands, at: 'hands', p: { head: 'Sweep: all the way round', keys: [{ key: 'shift' }, 'plus', { key: 'lmb' }] } },
];
/** At the rack: the plain blade, Sigil alone and then the Weapon cast (beat 3). */
export const CONJURE: YardPrompt = { head: 'Conjure a blade', keys: [{ key: 'sigil' }, 'then', { key: 'shift' }, 'plus', { key: 'rmb' }] };
/** The blade is in hand: it holds one of your Bindings until it's gone (the painted HUD's Bindings show it). */
export const BOUND: YardPrompt = { head: 'The blade holds a Binding', keys: [] };

/** What seat i should see now: the station it's at that isn't done (at the rack, what the blade costs once it's drawn), or the first step. */
export function yardPrompt(w: World, i: number): YardPrompt | undefined {
  if (!w.yard || i < 0 || i >= MAX_SEATS) return undefined;
  const b = w.bodies, holding = w.seats.weapon[i] === EL.sigil;
  let best: YardPrompt | undefined, bd: number = YARD.near;
  const at = (id: string, p: YardPrompt | undefined): void => {
    const m = yardMarker(w, id);
    if (!m || !p) return;
    const d = Math.hypot(b.x[i] - m.x, b.y[i] - m.y);
    if (d < bd) { bd = d; best = p; }
  };
  for (const s of STATIONS) at(s.at, yardDone(w, s.st) ? undefined : s.p);
  at('focus', holding ? BOUND : yardDone(w, YST.focus) ? undefined : CONJURE);
  return best ?? (yardDone(w, YST.walk) ? undefined : WALK);
}
