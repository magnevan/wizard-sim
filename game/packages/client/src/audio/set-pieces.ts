/**
 * What the big things along the opening's second half sound like: the quarry's hammer, the haul road's wagons, the lighthouse's
 * wild crystal and its bolts, and the court's loose ring. Pure: it reads the sim's state against what the last shown step saw,
 * as the director's own watchers do, so a change made inside a replay is heard at the next shown step and nothing sounds twice.
 * No wall muffles them: they stand in or against rock of their own (the crystal in its tower, a wagon on the cliff).
 * why: design/2026-12-24-sounds-of-the-second-half
 */
import { LAMP, LOOSE, LS, QS, QUARRY, RING_PHASE, RS, T, WAGON, WAGON_PHASE, beating, bySlab, courtHush, lampAt, lampWild, onRing, ringPhase, wagonOf, type World } from '@wizard-sim/sim';
import { composeBolt, composeBoltWarning, composeCrystalFalter, composeCrystalWild, composeHammerBlow, composeHammerRise, composeRingGrind, composeRingLand, composeWagonCrash, composeWagonHeave, composeWagonRoll, type Plan } from './recipes';
import type { Listener, Rand } from './variation';

/** One sound to play once. `aimed`: the body it warns, where it is a warning. */
export interface Beat { x: number; y: number; make: () => Plan; aimed?: number }
/** One that lasts as long as the state says so. */
export interface Hum { id: string; x: number; y: number; gain: number; plan: () => Plan }

/** u from you past which a hum isn't worth one of the few sustained sounds. */
const HEARD = 45;
/** s that the ring's landing rings before the silence takes it. */
const RINGS = 0.4;
/** Ticks after a blow at which the hammer's head starts up. */
const LIFTS = T(QUARRY.beat - QUARRY.rises - QUARRY.falls);

/** Is the breath of silence on, once the ring's landing has been heard? */
export const hushed = (w: World): boolean => courtHush(w) && w.ring!.state[RS.t] >= T(RINGS);

export class SetPieces {
  /** What the last shown step saw; null before the first, when nothing has changed yet. */
  private was: { beat: number; bolts: number; aim: number; next: number; falter: number; ring: number; wagons: number[] } | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; }

  /** After each shown step: what has just happened. */
  step(w: World): Beat[] {
    const q = w.quarry?.state, l = w.lamp?.state, r = this.rand, out: Beat[] = [];
    const now = {
      beat: q ? q[QS.beat] : 0, bolts: l ? l[LS.bolts] : 0, falter: l ? l[LS.falter] : 0, ring: ringPhase(w),
      // (it is aimed at somebody for the last moment before it falls)
      aim: l && l[LS.next] <= T(LAMP.picks) ? l[LS.aim] : 0, next: l ? l[LS.next] : 0,
      wagons: w.wagons ? WAGON.at.map((_, k) => wagonOf(w, k).phase) : [],
    };
    const was = this.was;
    this.was = now;
    if (!was) return out;
    // the count goes back to nothing only as the head comes down (a fight begun again puts it to where the head lifts)
    if (q && now.beat < LIFTS && was.beat > LIFTS && q[QS.blows] > 0 && !q[QS.mend] && beating(w)) { const [x, y] = bySlab(w, [0, 0]); out.push({ x, y, make: () => composeHammerBlow(r) }); }
    if (l && lampWild(w)) {
      const [lx, ly] = lampAt(w), b = w.bodies, i = l[LS.aim] - 1;
      // (somebody else may be picked as it was about to fall, and the wait starts over)
      if (now.aim && (now.aim !== was.aim || now.next > was.next)) out.push({ x: b.x[i], y: b.y[i], make: () => composeBoltWarning(), aimed: i });
      if (now.bolts > was.bolts) { const how = l[LS.threw] ? 'wet' : l[LS.struck] ? 'dry' : 'sea'; out.push({ x: w.lamp!.at[0], y: w.lamp!.at[1], make: () => composeBolt(how, r) }); }
      if (now.falter > 0 && !was.falter) out.push({ x: lx, y: ly, make: () => composeCrystalFalter() });
    }
    now.wagons.forEach((p, k) => {
      if (p === was.wagons[k]) return;
      const g = wagonOf(w, k);
      if (p === WAGON_PHASE.heave) out.push({ x: g.x - WAGON.behind, y: g.y, make: () => composeWagonHeave(r) });
      else if (p === WAGON_PHASE.wreck) out.push({ x: g.x + WAGON.long, y: g.y, make: () => composeWagonCrash(r) });
    });
    if (now.ring === RING_PHASE.rises && was.ring === RING_PHASE.hangs) { const [x, y] = onRing(w, 0, LOOSE.foot); out.push({ x, y, make: () => composeRingLand() }); }
    return out;
  }

  /** What should be sounding now. */
  hums(w: World, l: Listener): Hum[] {
    const out: Hum[] = [];
    const add = (id: string, x: number, y: number, gain: number, plan: () => Plan): void => { if (Math.min(Math.hypot(x - l.cx, y - l.cy), Math.hypot(x - l.earX, y - l.earY)) <= HEARD) out.push({ id, x, y, gain, plan }); };
    if (w.quarry && beating(w) && w.quarry.state[QS.beat] >= LIFTS) add('hammer|rise', ...bySlab(w, [0, 0]), 1, composeHammerRise);
    if (w.lamp && lampWild(w) && !w.lamp.state[LS.falter]) add('crystal|wild', ...lampAt(w), 1, () => composeCrystalWild(this.rand));
    if (w.wagons) for (let k = 0; k < WAGON.at.length; k++) {
      const g = wagonOf(w, k);
      // its wheels are as loud as it is fast, and the two don't sound alike
      if (g.phase === WAGON_PHASE.roll) add(`wagon:${k}|roll`, g.x, g.y, 0.3 + 0.7 * Math.min(1, g.speed / WAGON.most), () => composeWagonRoll(k, this.rand));
    }
    if (ringPhase(w) === RING_PHASE.hangs && w.ring!.state[RS.laid]) add('ring|grind', ...onRing(w, 0, LOOSE.foot), 1, () => composeRingGrind(this.rand));
    return out;
  }
}
