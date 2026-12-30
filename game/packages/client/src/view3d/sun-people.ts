/** The high priest and his people as "The spare sun" has them move (sim sun.ts). A clip a model hasn't got is left out, and it stands as it would. */
import { ARCH, HOLDS, SUN, SUN_PHASE, hoodless, holdsSpade, isSunPriest, markerOf, moment, sunNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

export const SUN_MODELS = { priest: 'sun-priest' } as const;
/** Who is under the hoods: ordinary people. */
const UNDER = ['farmhand', 'miller', 'smith', 'innkeeper'] as const;
/** The model of a cultist who has thrown off his hood. */
export const underHood = (w: World, i: number): string | null => (hoodless(w, i) ? UNDER[i % UNDER.length] : null);
/** u: the platform's height. */
export const DAIS = 0.4;
/** u from its middle that he stands on it. */
const STEP = 2;
/** Both hands out, with a spade laid across them; his sickle is put away. */
const OFFERS = [1, 1, -0.2, -0.05] as const;
const still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };

/** s into a move of his that the light it calls has come down (tools/sprites-3d/sun_moves.py), and that it is over; and s his longer ones take. */
const CALL = { hit: 0.85, ends: 1.6 }, LONG = { lit: 4, hold: 1, blind: 2, kneel: 5.5 } as const;
const clamp = (k: number, a: number, z: number): number => Math.max(a, Math.min(z, k));
const SOUTH = Math.PI / 2, TAU = Math.PI * 2;

export function sunBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (w.sun && w.bodies.arch[i] === ARCH.cultist && holdsSpade(w, i)) return { ...still, reach: OFFERS, props: [] };
  if (!w.sun || w.bodies.arch[i] !== ARCH.sunpriest || !isSunPriest(w, i)) return null;
  const q = sunNow(w)!, m = moment(w), dais = markerOf(w.def, 'dais'), b = w.bodies, ahead = more / 60, clock = w.clock[0] / 60 + ahead;
  const lift = dais && Math.hypot(b.x[i] - dais.x, b.y[i] - dais.y) < STEP ? DAIS : 0, south = ((SOUTH - b.face[i] * TAU) % TAU + TAU * 1.5) % TAU - TAU / 2;
  const does = (move: string, t: number, loop = false, turn = 0): BodyFx => ({ ...still, lift, move, t, loop, turn });
  // when all stops it is him you look at, and he turns to you (and stands there until the lid is nearly on)
  if (m?.by === i) return does(m.clip, clamp(m.t + ahead - (m.name === 'sunLid' ? m.s - LONG.kneel : 0), 0, m.s - 1e-3), false, south);
  if (q.phase === SUN_PHASE.won) return q.shut >= SUN.goes.after ? null : does('kneel', LONG.kneel - 1e-3, false, south);
  if (q.holds === HOLDS.warns) return does('gather', q.holdT + ahead);
  if (q.holds === HOLDS.on) return does('hold', clock % LONG.hold, true);
  if (q.holds === HOLDS.blind) return does('blind', clock % LONG.blind, true);
  // his arm comes down as the light does
  const t = q.called + ahead, falls = SUN.falls.warns, call = t < falls ? (t / falls) * CALL.hit : t - falls + CALL.hit;
  if (call < CALL.ends && (q.marks.length || t >= falls) && (q.phase === SUN_PHASE.light || b.vx[i] === 0 && b.vy[i] === 0)) return does('attack0', call);
  if (q.phase === SUN_PHASE.light && q.lit) return does('lit', clock % LONG.lit, true);
  return lift ? { ...still, lift } : null;
}
