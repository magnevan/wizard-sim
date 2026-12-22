/**
 * Enemy attacks' timing for the bodies' poses (docs/explorations/2026-11-06-enemy-attacks.md). Every enemy's attack reads in
 * four beats: a telegraph pose held for the whole wind-up, a strike frame with a smear, an impact or
 * a release, and a recovery back to rest.
 *
 * Everything here is a pure function of the sim's own attack state, which it already keeps per body:
 * ai (approach / windup / cooldown / dash / grab) and aiT (ticks in that state). The blow lands on the
 * tick a body leaves its wind-up, and the cooldown's aiT counts up from that tick, so "time since the
 * strike" is aiT in cooldown. Nothing is remembered between frames, so a rollback that rewrites the
 * past redraws the right pose, and no sim state was added (the golden hash is untouched).
 *
 * attackK() gives a body its pose (RigState.atk, art/rig-state.ts); hitT() times the model's attack clip.
 */
import { AI, ARCH, ARCHETYPES, BOUT, BOUT_PHASE, BS, T, type World } from '@wizard-sim/sim';

/** Per archetype, seconds: how long the strike pose is held, then how long the recovery takes. */
const BEATS: Record<number, { hold: number; rec: number }> = {
  [ARCH.swarmer]: { hold: 0.1, rec: 0.3 },
  [ARCH.brute]: { hold: 0.3, rec: 0.6 },
  [ARCH.shieldbearer]: { hold: 0.12, rec: 0.4 },
  [ARCH.caster]: { hold: 0, rec: 0.36 },
  [ARCH.grabber]: { hold: 0.15, rec: 0.5 },
  [ARCH.imp]: { hold: 0.15, rec: 0.3 },
};

/**
 * Body i's attack pose for the rig, quantized so the frame cache stays small:
 * -1 none; 0..0.5 the wind-up; 0.55 the blow mid-swing (one tick); 0.6 the strike held; 0.6..1 the recovery.
 * The grabber's dash is the strike pose (0.6): arms thrown forward.
 */
export function attackK(w: World, i: number): number {
  const b = w.bodies, arch = b.arch[i], A = ARCHETYPES[arch], ai = b.ai[i];
  if (ai === AI.windup) return (Math.round(Math.min(1, b.aiT[i] / Math.max(1, A.windup * 60)) * 8) / 8) * 0.5;
  if (ai === AI.dash) return 0.6;
  if (ai !== AI.cooldown) return -1;
  const B = BEATS[arch] ?? { hold: 0.1, rec: 0.3 }, age = b.aiT[i] / 60;
  if (age < 1 / 60 && arch !== ARCH.caster) return 0.55;
  if (age < B.hold) return 0.6;
  const q = (age - B.hold) / B.rec;
  return q >= 1 ? -1 : 0.6 + Math.round(q * 8) / 20;
}

/** The sergeant borrows the brute's swing (chieftain attack0, its hit at HIT s): the clip's times she holds and strikes from. */
const HIT = 1.5417, FIRST = 0.25, RAISED = 1.05, DRAWN = 0.75;

/** Her phase (sim bout.ts) as a time on that clip, from its hit; NaN while she only stands or walks. */
function sergeantHitT(w: World): number {
  const st = w.bout?.state;
  if (!st) return NaN;
  const p = st[BS.phase], t = st[BS.t], u = st[BS.dur] ? Math.min(1, t / st[BS.dur]) : 0;
  const up = (to: number) => FIRST + (to - FIRST) * Math.min(1, t / T(0.45));
  if (p === BOUT_PHASE.raise || p === BOUT_PHASE.lift) return up(RAISED) - HIT;
  if (p === BOUT_PHASE.swing) return (RAISED - HIT) * (1 - u * u);
  if (p === BOUT_PHASE.open) return 0; // the maul's head on the ground
  if (p === BOUT_PHASE.thrust) {
    const jab = Math.max(0, 1 - (st[BS.dur] - t) / T(BOUT.jab));
    return (jab ? DRAWN + (HIT - DRAWN) * jab : up(DRAWN)) - HIT;
  }
  return NaN;
}

/**
 * Seconds from an enemy's hit (the wind-up's end), negative before it; NaN when it isn't attacking. The sprites play
 * their clips at their own speed against this, so the contact frame lands on the hit (the grabber's dash holds it).
 */
export function hitT(w: World, i: number): number {
  const b = w.bodies, ai = b.ai[i];
  if (b.arch[i] === ARCH.sergeant) return sergeantHitT(w);
  if (ai === AI.windup) return (b.aiT[i] - Math.round(ARCHETYPES[b.arch[i]].windup * 60)) / 60; // the sim's T(): it hits on that tick
  if (ai === AI.dash) return 0;
  return ai === AI.cooldown ? b.aiT[i] / 60 : NaN;
}
