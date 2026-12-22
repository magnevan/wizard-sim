// Scripted players for the sergeant's lesson (yard-lesson.ts), each answering with real keys what a player sees, a while after they see it.
import {
  BOUT_PHASE, BS, BTN, DA, DID, DRUM, DRUM_PHASE, DS, EL, NO_INPUT, T, atHer, canHop, captionNow, drumAt, hopsOf, lineBegun, step, strawPos,
  type LineKey, type PlayerInput, type World,
} from '../src';
import { aimAt, armNear, drum, inputs, pairMid, phase } from './drum-play';

export const her = (w: World): [number, number] => { const i = w.bout!.state[BS.her]; return [w.bodies.x[i], w.bodies.y[i]]; };
export const bp = (w: World): number => w.bout!.state[BS.phase];
export const fromHer = (w: World, i: number): number => Math.hypot(w.bodies.x[i] - her(w)[0], w.bodies.y[i] - her(w)[1]);

export type Way =
  /** Reads each line, then does what it asks. */
  | 'reads'
  /** Knows the moves, and does them as soon as the drum is there. */
  | 'knows'
  /** Reads, but never hops. */
  | 'stands'
  /** Reads, stops the drum, and won't go up to her. */
  | 'shy'
  /** Not at the keys. */
  | 'away';

export class LessonBot {
  private wait = 0;
  private t = 0;
  private asked = '';
  constructor(readonly seat: number, public way: Way, /** s between seeing what to do and doing it. */ readonly react = 1.2) {}

  /** What the lesson wants of them now, as the prompts have it (client drum-text.ts). */
  private wants(w: World): string {
    const i = this.seat, st = w.drum!.state, did = w.drum!.did[i], blade = w.seats.weapon[i] === EL.sigil, reads = this.way !== 'knows';
    switch (st[DS.phase]) {
      case DRUM_PHASE.calm:
        if (reads && !lineBegun(w, 'dangerous')) return '';
        if (!blade) return 'blade';
        if (!(did & DID.strike)) return reads && !lineBegun(w, 'hitOne') ? '' : 'strike';
        if (did & DID.fold) return st[DS.swept] >= T(DRUM.sweptFor) ? 'sweep' : '';
        return reads && !w.bout!.state[BS.shown] ? '' : 'sweep';
      case DRUM_PHASE.wild: case DRUM_PHASE.brake: return st[DS.cracked] & (1 << i) ? '' : blade ? 'heavy' : 'blade';
      case DRUM_PHASE.split: return this.way === 'shy' || !canHop(w, i) || !lineBegun(w, 'comeHere') ? '' : 'hop';
      default: return '';
    }
  }

  act(w: World): Partial<PlayerInput> {
    const i = this.seat, b = w.bodies, [cx, cy] = drumAt(w);
    if (this.way === 'away' || b.down[i] > 0) return {};
    const want = this.wants(w);
    if (want !== this.asked) { this.asked = want; this.wait = T(want === 'heavy' || want === 'hop' ? this.react / 2 : this.react); this.t = 0; }
    const fidget = { moveX: w.clock[0] % 120 < 2 ? (w.clock[0] & 1 ? 1 : -1) : 0 };
    if (!want || this.wait-- > 0) return fidget;
    const to = (x: number, y: number, near: number): Partial<PlayerInput> | undefined => {
      const dx = x - b.x[i], dy = y - b.y[i], d = Math.hypot(dx, dy);
      return d <= near ? undefined : { moveX: Math.round((127 * dx) / d), moveY: Math.round((127 * dy) / d) };
    };
    const t = this.t++;
    if (want === 'blade') return { press0: t % 90 === 0 ? EL.sigil : 0, buttons: t % 90 >= 12 && t % 90 < 15 ? BTN.weapon : 0 };
    if (want === 'strike' || want === 'sweep') { // the arm nearest their own bearing round the drum
      const arm = armNear(w, 0.25 + i * 0.25), [mx, my] = want === 'sweep' ? pairMid(w, arm) : strawPos(w, arm * 2, w.drum!.arm[DA.angle]), out = 7.3 / DRUM.ring;
      // round the ring, never through it
      const a = Math.atan2(my - cy, mx - cx), at = Math.atan2(b.y[i] - cy, b.x[i] - cx), off = Math.atan2(Math.sin(a - at), Math.cos(a - at));
      const go = Math.abs(off) > 0.5 ? to(cx + 9 * Math.cos(at + Math.sign(off) * 0.5), cy + 9 * Math.sin(at + Math.sign(off) * 0.5), 0.4) : to(cx + (mx - cx) * out, cy + (my - cy) * out, 0.35);
      if (go) { this.t = 0; return { ...aimAt(w, i, mx, my), ...go }; }
      return { ...aimAt(w, i, mx, my), buttons: t % 70 < 3 ? (want === 'sweep' ? BTN.area : BTN.force) : 0 };
    }
    if (want === 'heavy') {
      const r = Math.hypot(b.x[i] - cx, b.y[i] - cy) || 1, go = r > 2.7 ? to(cx + ((b.x[i] - cx) / r) * 2.5, cy + ((b.y[i] - cy) / r) * 2.5, 0.2) : undefined;
      if (go) { this.t = 0; return { ...aimAt(w, i, cx, cy), ...go }; }
      return { ...aimAt(w, i, cx, cy), buttons: t % 90 < 70 ? BTN.force : 0 };
    }
    const [hx, hy] = her(w), st = w.bout!.state;
    if (bp(w) === BOUT_PHASE.swing && atHer(w, i) && this.way !== 'stands' && st[BS.t] === T(0.25)) return { ...aimAt(w, i, hx, hy), buttons: BTN.weapon };
    // side by side in front of her
    const go = bp(w) === BOUT_PHASE.swing || atHer(w, i) ? undefined : to(hx - 2.2, hy + (i - 1.5) * 0.9 + 0.4, 0.3);
    return { ...aimAt(w, i, hx, hy), ...(go ?? fidget) };
  }
}

/** The practice room with a wizard for each way, on the floor by the steps. */
export function lesson(ways: Way[], react?: number): { w: World; bots: LessonBot[] } {
  return { w: drum(ways.length), bots: ways.map((way, i) => new LessonBot(i, way, react)) };
}

/** Plays `bots` until `until` says so or `seconds` have gone: true if it did. */
export function play(w: World, bots: LessonBot[], until: (w: World) => boolean, seconds = 200, each?: (w: World) => void): boolean {
  for (let t = 0; t < T(seconds); t++) {
    if (until(w)) return true;
    step(w, inputs(Object.fromEntries(bots.map((p) => [p.seat, { ...NO_INPUT, ...p.act(w) }]))));
    each?.(w);
  }
  return until(w);
}

/** What happened, by the second: phases as entered, lines as said. */
export function story(log: string[], since: number): (w: World) => void {
  let drumWas = -1, her_ = -1, said = '', hops = '';
  const name = (o: Record<string, number>, v: number) => Object.keys(o).find((k) => o[k] === v)!;
  return (x) => {
    const t = ((x.clock[0] - since) / 60).toFixed(1), key: LineKey | '' = captionNow(x, [0, 1, 2, 3])?.key as LineKey ?? '', n = [0, 1, 2, 3].map((i) => hopsOf(x, i)).join('');
    if (phase(x) !== drumWas) log.push(`${t} drum ${name(DRUM_PHASE, phase(x))}`);
    if (bp(x) !== her_) log.push(`${t}   she ${name(BOUT_PHASE, bp(x))}`);
    if (key && key !== said) log.push(`${t}     "${key}"`);
    if (n !== hops) log.push(`${t}     hops ${n}`);
    drumWas = phase(x); her_ = bp(x); said = key; hops = n;
  };
}
