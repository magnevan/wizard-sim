// Scripted players for the sergeant's bout (bout.ts): each tick a seat reads what a player would see (her phase, the
// opening, the line of a thrust) and answers with the keys, walking there on its own feet.
import {
  BOUT, BOUT_PHASE, BOUT_SEAT, BS, BTN, DRUM_PHASE, EL, NO_INPUT, T, boutPresence, boutStruck, drumAt, drumStruck, step, tickBout, tickDrum, tickOrderly,
  type PlayerInput, type World,
} from '../src';
import { aimAt, drum, inputs, phase, put } from './drum-play';

/** The practice room with the opening's bout in it (bout.ts), as it was before the line's exercise took its place there. */
export function boutDrum(players = 1): World {
  const w = drum(players), st = w.bout!.state, [x, y] = drumAt(w);
  st.fill(0, BS.line);
  st[BS.phase] = BOUT_PHASE.wait; st[BS.t] = 0;
  put(w, st[BS.her], x + BOUT.standX, y + BOUT.standY);
  w.talk = null;
  w.mode = {
    ...w.mode,
    director: (v) => { boutPresence(v); tickBout(v); tickDrum(v); tickOrderly(v); },
    struck: (v, src, t, o) => boutStruck(v, src, t, o) ?? drumStruck(v, src, t, o),
    pools: (v) => [v.drum!, v.bout!],
  };
  return w;
}

export interface Manner {
  /** Hops swings and thrusts. */
  hops?: boolean;
  /** Takes an opening with: */
  answer?: 'heavy' | 'strike' | 'none';
  /** Walks away from the maul instead of hopping. */
  flees?: boolean;
  /** Not at the keys at all. */
  away?: boolean;
}

export const her = (w: World): [number, number] => { const i = w.bout!.state[BS.her]; return [w.bodies.x[i], w.bodies.y[i]]; };
export const bp = (w: World): number => w.bout!.state[BS.phase];
export const gap = (w: World, i: number): number => Math.hypot(w.bodies.x[i] - her(w)[0], w.bodies.y[i] - her(w)[1]);
export const done = (w: World, i: number): boolean => !!(w.bout!.seat[i] & BOUT_SEAT.done);
/** s of the yard's clock in BS slot `k`. */
export const clock = (w: World, k: number): number => w.bout!.state[k] / 60;

/** A tap of the walk: at the keys, going nowhere to speak of. */
const fidget = (w: World): Partial<PlayerInput> => ({ moveX: w.clock[0] & 1 ? 1 : -1 });

export class Player {
  private held = 0;
  /** Where they first stood: hops carry you backwards, so they walk back there between blows. */
  private home: [number, number] | null = null;
  constructor(readonly seat: number, public how: Manner = {}) {}
  act(w: World): Partial<PlayerInput> {
    const i = this.seat, how = this.how, b = w.bodies, st = w.bout!.state;
    if (how.away) return {};
    this.home ??= [b.x[i], b.y[i]];
    const [hx, hy] = her(w), aim = aimAt(w, i, hx, hy), d = gap(w, i), mine = st[BS.target] === i, left = st[BS.dur] - st[BS.t];
    const toward = (sign: number): Partial<PlayerInput> => ({ moveX: Math.round((sign * 127 * (hx - b.x[i])) / (d || 1)), moveY: Math.round((sign * 127 * (hy - b.y[i])) / (d || 1)) });
    const p = bp(w);
    if (p !== BOUT_PHASE.open) this.held = 0;
    const coming = (p === BOUT_PHASE.raise || p === BOUT_PHASE.swing) && (mine || d <= BOUT.reach);
    if (coming && how.flees) return p === BOUT_PHASE.swing || left < T(1) ? { ...aim, ...toward(-1) } : { ...aim, ...fidget(w) };
    if (how.hops !== false && ((p === BOUT_PHASE.swing && d <= BOUT.reach + 1 && left === T(0.15)) || (p === BOUT_PHASE.thrust && mine && left === T(0.15)))) return { ...aim, buttons: BTN.weapon };
    if (p === BOUT_PHASE.open && (how.answer ?? 'heavy') !== 'none' && phase(w) === DRUM_PHASE.calm) {
      if (d > 2.6) return { ...aim, ...toward(1), ...(this.held ? { buttons: BTN.force } : {}) };
      this.held++;
      if ((how.answer ?? 'heavy') === 'strike') return { ...aim, ...(this.held % 20 < 2 && this.held > 2 ? { buttons: BTN.force } : {}), ...fidget(w) };
      return this.held <= T(0.35) ? { ...aim, buttons: BTN.force } : { ...aim, ...fidget(w) };
    }
    const away = Math.hypot(this.home[0] - b.x[i], this.home[1] - b.y[i]);
    if ((p === BOUT_PHASE.walk || p === BOUT_PHASE.recover) && away > 1) return { ...aim, moveX: Math.round((127 * (this.home[0] - b.x[i])) / away), moveY: Math.round((127 * (this.home[1] - b.y[i])) / away) };
    return { ...aim, ...fidget(w) };
  }
}

/** Plays `players` until `until` says so, or `seconds` have gone: true if it did. */
export function play(w: World, players: Player[], until: (w: World) => boolean, seconds = 60, each?: (w: World) => void): boolean {
  for (let t = 0; t < T(seconds); t++) {
    if (until(w)) return true;
    step(w, inputs(Object.fromEntries(players.map((p) => [p.seat, { ...NO_INPUT, ...p.act(w) }]))));
    each?.(w);
  }
  return until(w);
}

export const loose = (w: World): boolean => phase(w) !== DRUM_PHASE.calm;
export const lit = (w: World, i: number): boolean => w.seats.weapon[i] === EL.sigil;
