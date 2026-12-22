// Scripted players for the sergeant playing the goblin (line-bout.ts), each answering with real keys what a player sees.
import {
  BOUT, BOUT_PHASE, BOUT_SEAT, BS, BTN, DRUM_PHASE, NO_INPUT, T, captionNow, drumAt, lineAt, lineShow, step,
  type PlayerInput, type World,
} from '../src';
import { aimAt, conjure, drum, inputs, phase } from './drum-play';

export const her = (w: World): [number, number] => { const i = w.bout!.state[BS.her]; return [w.bodies.x[i], w.bodies.y[i]]; };
export const bp = (w: World): number => w.bout!.state[BS.phase];
export const gap = (w: World, i: number): number => Math.hypot(w.bodies.x[i] - her(w)[0], w.bodies.y[i] - her(w)[1]);
export const done = (w: World, i: number): boolean => !!(w.bout!.seat[i] & BOUT_SEAT.done);
/** s of the yard's clock in BS slot `k`. */
export const clock = (w: World, k: number): number => w.bout!.state[k] / 60;
export const loose = (w: World): boolean => phase(w) !== DRUM_PHASE.calm;

export type Way =
  /** In front of the line: hops the fall, Heavies the opening. */
  | 'bars'
  /** The same, but never swings: hop and stand. */
  | 'hops'
  /** In front of the line, at the keys, answering nothing. */
  | 'stands'
  /** The same, and walks off as the maul falls. */
  | 'flees'
  /** Out by the ring, sweeping straw. */
  | 'straw'
  /** Behind her wherever she goes, one Heavy after another. */
  | 'behind'
  /** Not at the keys. */
  | 'away';

/** Reaction time, s. */
const REACT = 0.25;

export class LineBot {
  private held = 0;
  private t = 0;
  constructor(readonly seat: number, public way: Way, /** u along the line from its middle. */ readonly off = 0) {}
  act(w: World): Partial<PlayerInput> {
    const i = this.seat, b = w.bodies, st = w.bout!.state, p = bp(w), [hx, hy] = her(w), [lx, ly] = lineAt(w), [cx, cy] = drumAt(w);
    this.t++;
    if (this.way === 'away') return {};
    const aim = aimAt(w, i, hx, hy), fidget = { moveX: w.clock[0] & 1 ? 1 : -1 };
    const to = (x: number, y: number, near = 0.25): Partial<PlayerInput> => {
      const dx = x - b.x[i], dy = y - b.y[i], d = Math.hypot(dx, dy);
      return d <= near ? fidget : { moveX: Math.round((127 * dx) / d), moveY: Math.round((127 * dy) / d) };
    };
    const heavy = (): Partial<PlayerInput> => { this.held++; return this.held <= T(0.4) ? { buttons: BTN.force } : {}; };
    if (this.way === 'straw') { // walk round to the ring's near side, then a sweep every second and a half
      const at = this.t % 90 < 2 ? { buttons: BTN.area } : {};
      return { ...aimAt(w, i, cx - 3, cy + 5.2), ...to(cx - 3.7, cy + 6.4), ...(Math.hypot(b.x[i] - cx + 3.7, b.y[i] - cy - 6.4) < 0.5 ? at : {}) };
    }
    if (this.way === 'behind') {
      const dx = hx - lx, dy = hy - ly, d = Math.hypot(dx, dy) || 1;
      const go = to(hx + (dx / d) * 2, hy + (dy / d) * 2);
      if (gap(w, i) > 2.8) { this.held = 0; return { ...aim, ...go }; }
      if (this.held > T(0.9)) this.held = 0;
      return { ...aim, ...go, ...heavy() };
    }
    const hopAt = p === BOUT_PHASE.swing && st[BS.t] === T(REACT) && gap(w, i) <= BOUT.reach + 0.5;
    if (hopAt && (this.way === 'bars' || this.way === 'hops')) return { ...aim, buttons: BTN.weapon };
    if (this.way === 'flees' && p === BOUT_PHASE.swing) return { ...aim, moveY: 127 };
    if (p !== BOUT_PHASE.open) this.held = 0;
    if (this.way === 'bars' && p === BOUT_PHASE.open && st[BS.t] >= T(REACT) && phase(w) === DRUM_PHASE.calm && !lineShow(w)) {
      return gap(w, i) > 2.5 ? { ...aim, ...to(hx, hy) } : { ...aim, ...heavy() };
    }
    if (p === BOUT_PHASE.swing) return { ...aim, ...fidget };
    return { ...aim, ...to(lx + this.off, ly - 0.8) };
  }
}

/** Bots for a line of wizards standing side by side, each in their own way. */
export const lineBots = (ways: Way[]): LineBot[] => ways.map((way, i) => new LineBot(i, way, (i - (ways.length - 1) / 2) * 1.3));

/** The practice room with a lit blade for each seat, standing at the foot of the steps. */
export function lineRoom(ways: Way[]): { w: World; bots: LineBot[] } {
  const w = drum(ways.length);
  conjure(w, ways.map((_, i) => i));
  return { w, bots: lineBots(ways) };
}

/** Plays `bots` until `until` says so or `seconds` have gone: true if it did. */
export function playLine(w: World, bots: LineBot[], until: (w: World) => boolean, seconds = 120, each?: (w: World) => void): boolean {
  for (let t = 0; t < T(seconds); t++) {
    if (until(w)) return true;
    step(w, inputs(Object.fromEntries(bots.map((p) => [p.seat, { ...NO_INPUT, ...p.act(w) }]))));
    each?.(w);
  }
  return until(w);
}

/** What happened, by the second: phases as entered, lines as said. */
export function story(log: string[], since: number): (w: World) => void {
  let was = -1, said = '', throws = 0, taps = 0;
  const names = Object.fromEntries(Object.entries(BOUT_PHASE).map(([k, v]) => [v, k]));
  return (x) => {
    const t = ((x.clock[0] - since) / 60).toFixed(1), st = x.bout!.state, p = st[BS.phase], key = captionNow(x, [0, 1, 2, 3])?.key ?? '';
    if (p !== was) log.push(`${t} ${st[BS.show] ? 'show ' : ''}${names[p]}${p === BOUT_PHASE.raise ? ` at ${st[BS.target]}` : ''}`);
    if (key && key !== said) log.push(`${t}   "${key}"`);
    if (st[BS.throws] > throws || st[BS.taps] > taps) log.push(`${t}   throws ${st[BS.throws]} taps ${st[BS.taps]}`);
    was = p; said = key; throws = st[BS.throws]; taps = st[BS.taps];

  };
}

