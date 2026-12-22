/**
 * The hurt who come to the freed well (docs/explorations/2026-12-22-flow-after-the-yard.md, "The infirmary: mend"):
 * your first magic is choosing whom to help. Who they are and where they go: patients-roster.ts.
 *
 *   OLD      the yard's old soldier lies on a stretcher by the well from the start, with all the time in the world.
 *   ARRIVE   once the well is free, 3 and 2 more for each wizard come in by the east road to its light. Most sit down in
 *            a bunch, close enough for one ring; two (three with 3 or more wizards) are SINKING, on opposite sides.
 *   SINK     a sinking one has PATIENT.sink s from when they lie down, counted only while a wizard is near enough to
 *            see them. Any healing stops the count while it lasts. Healed to PATIENT.safe, they get up.
 *   OUT      left too long they pass out. A nurse (drawn by the client from these clocks) kneels by them, gets them on
 *            their feet and walks them to a cot.
 *
 * Nobody dies here: a blade only nudges them, and nothing takes their last health (Mode.spares). Whoever was mended is
 * kept by name in w.party.saved (savedPatients). Their bodies are there only while a wizard is near; what became of them
 * stays in w.inf. All of it runs inside step(). why: code/2026-12-22-patients-in-the-sim
 */
import { ARCH, ARCHETYPES } from './archetypes';
import type { Blow } from './blows';
import { T } from './config';
import { len } from './geom';
import { IS, infirmaryWell, wellFree } from './infirmary';
import { OLD, PATIENTS, type Patient } from './patients-roster';
import { spawnAlly } from './spawn';
import { atan2Turns } from './trig';
import { workAdd } from './work';
import { KIND, MAX_SEATS, type World } from './world';

export const PATIENT = {
  /** Their full health is the soldier's; the share they come in with (sinking, and the rest), and the share at which they are mended, and well again. */
  sinkingHp: 0.1, hurtHp: 0.35, safe: 0.8,
  /** s a sinking one has, and how near (u) a wizard must be for it to count. */
  sink: 9, seen: 20,
  /** s after a tick of healing that still counts as being healed. */
  held: 0.4,
  /** The others set out once the old soldier is mended and this many s after the well is free, or `latest` s after it. */
  soonest: 3, latest: 7,
  /** u/s they walk in, and to where they stand or are led. */
  pace: 3, slow: 1.8,
  /** Passed out: s until the nurse is there, until they are up and led off. */
  nurse: 2.5, led: 5,
  /** u: with no wizard this near the well their bodies are gone, till one comes back. */
  leave: 55,
  /** u either way from every wizard that is off everybody's screen: where they come into the world. */
  offX: 34, offY: 22,
  /** s after which a taken spot is as good as reached. */
  patience: 30,
  /** The most a hit pushes one (u/s), and how far the old soldier can be pushed along his stretcher (u). */
  nudge: 3, stretcher: 0.4,
  /** s the ring's prompt shows in all, and how near the bunch (u). */
  ringShown: 8, ringNear: 10,
} as const;

/** w.inf.phase: where a patient has got to. */
export const PT = { away: 0, coming: 1, down: 2, safe: 3, out: 4, led: 5, cot: 6 } as const;
/** w.inf.care slots: ticks since the well came free, how many wizards the hurt came for (0: not yet), ticks the ring's prompt has shown. */
export const CARE = { free: 0, came: 1, ring: 2 } as const;

/** The road in, u from the well, from where the bunch turns off to past the guard at its far end. */
export const WAY_IN: readonly (readonly [number, number])[] = [
  [11, 11], [14, 12.3], [16.5, 14.5], [16.5, 16.5], [20, 24], [30, 34], [48, 35], [92, 35], [104, 38],
];

/** The state the patients add to w.inf. */
export const newPatients = () => ({
  care: new Int32Array(3), slot: new Int16Array(PATIENTS.length).fill(-1), phase: new Uint8Array(PATIENTS.length),
  /** Which point of their way they are walking to. */
  leg: new Uint8Array(PATIENTS.length),
  /** Ticks in this phase, ticks left before they pass out, ticks they still count as being healed. */
  phaseT: new Int32Array(PATIENTS.length), sink: new Int32Array(PATIENTS.length).fill(T(PATIENT.sink)), heldT: new Int32Array(PATIENTS.length),
  health: new Float64Array(PATIENTS.length),
});

/** Which patient body i is, or -1. */
export const patientOf = (w: World, i: number): number => (w.inf && w.bodies.kind[i] === KIND.ally ? w.inf.slot.indexOf(i) : -1);
export const isPatient = (w: World, i: number): boolean => patientOf(w, i) >= 0;
/** A blade only nudges a patient; healing hands heal them (Mode.struck). */
export const patientStruck = (w: World, _src: number, t: number, o: Blow): 'nudge' | undefined => (isPatient(w, t) && !o.p?.heal ? 'nudge' : undefined);
/** Is patient k still sinking: down, and not yet safe? */
export const isSinking = (w: World, k: number): boolean => !!w.inf && PATIENTS[k].sinking && w.inf.phase[k] === PT.down;
/** Is body i a patient sitting or lying down? Nobody walking into them shoves them (Mode.planted). */
export function patientDown(w: World, i: number): boolean {
  const k = patientOf(w, i);
  return k >= 0 && (w.inf!.phase[k] === PT.down || w.inf!.phase[k] === PT.out);
}
/** Are the hurt's bodies in the world: is a wizard near enough to the well? */
export const patientsHere = (w: World): boolean => !!w.inf && w.inf.slot.some((i) => i >= 0);
/** The patients mended so far, in PATIENTS order: none in a world with no party. */
export const savedPatients = (w: World): Patient[] => (w.party ? PATIENTS.filter((_, k) => w.party!.saved[k]) : []);

/** The way in for patient k, as u from the well, from point `leg` 0 (the far end of the road) to their spot. */
const wayIn = (k: number): readonly (readonly [number, number])[] => [...[...WAY_IN].reverse(), ...PATIENTS[k].way, PATIENTS[k].spot];
const WAYS = PATIENTS.map((_, k) => wayIn(k));

/** Where patient k's body walks to now (EnemyRules.allyPost), or undefined to stay where it is. */
export function patientPost(w: World, i: number): [number, number] | undefined {
  const k = patientOf(w, i);
  if (k < 0) return undefined;
  const well = infirmaryWell(w.def)!, inf = w.inf!, p = PATIENTS[k], ph = inf.phase[k];
  const to = ph === PT.coming ? WAYS[k][inf.leg[k]] : ph === PT.led ? p.toCot![inf.leg[k]] : ph === PT.safe && inf.phaseT[k] > T(1.5) ? p.stand : undefined;
  return to && [well.x + to[0], well.y + to[1]];
}

function setPhase(w: World, k: number, phase: number): void {
  const inf = w.inf!;
  inf.phase[k] = phase; inf.phaseT[k] = 0; inf.leg[k] = 0;
  if (inf.slot[k] >= 0) w.bodies.speedMult[inf.slot[k]] = phase === PT.coming ? 1 : PATIENT.slow / PATIENT.pace;
}

/** Is a wizard within r of (x, y)? */
function wizardWithin(w: World, x: number, y: number, r: number): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && len(w.bodies.x[s] - x, w.bodies.y[s] - y) < r) return true;
  return false;
}

/** Patient k's body at (x, y), as hurt as they were. */
function lay(w: World, k: number, x: number, y: number): void {
  const inf = w.inf!, i = spawnAlly(w, ARCH.patient, x, y, { face: 0.25 });
  if (i < 0) return; // no room: tried again next tick
  if (!inf.health[k]) inf.health[k] = w.bodies.maxHp[i] * (PATIENTS[k].sinking ? PATIENT.sinkingHp : PATIENT.hurtHp);
  w.bodies.hp[i] = inf.health[k];
  if (inf.phase[k] !== PT.coming) w.bodies.speedMult[i] = PATIENT.slow / PATIENT.pace;
  inf.slot[k] = i;
}

/** The hurt set out: from the nearest point of the road that is off everybody's screen, one behind the other. */
function setOut(w: World, n: number): void {
  const inf = w.inf!, well = infirmaryWell(w.def)!, far = WAY_IN.length - 1;
  const hidden = ([x, y]: readonly [number, number]): boolean => {
    for (let s = 0; s < MAX_SEATS; s++) {
      if (w.seats.active[s] && Math.abs(w.bodies.x[s] - well.x - x) < PATIENT.offX && Math.abs(w.bodies.y[s] - well.y - y) < PATIENT.offY) return false;
    }
    return true;
  };
  let from = WAY_IN.findIndex((p, k) => k >= 4 && hidden(p));
  if (from < 0) from = far; // wizards all along the road: from its end
  inf.care[CARE.came] = n;
  for (let k = OLD + 1; k < PATIENTS.length; k++) {
    if (PATIENTS[k].wizards > n || inf.phase[k] !== PT.away) continue;
    // PATIENTS' `back` u further out along the road than its starting point
    let q = from, left = PATIENTS[k].back;
    while (q < far && left > len(WAY_IN[q + 1][0] - WAY_IN[q][0], WAY_IN[q + 1][1] - WAY_IN[q][1])) { left -= len(WAY_IN[q + 1][0] - WAY_IN[q][0], WAY_IN[q + 1][1] - WAY_IN[q][1]); q++; }
    const a = WAY_IN[q], b = WAY_IN[Math.min(far, q + 1)], d = len(b[0] - a[0], b[1] - a[1]);
    const u = d > 0 ? Math.min(1, left / d) : 0;
    setPhase(w, k, PT.coming);
    inf.leg[k] = far - q;
    lay(w, k, well.x + a[0] + (b[0] - a[0]) * u, well.y + a[1] + (b[1] - a[1]) * u);
  }
}

/** Where patient k is when their body comes back into the world. */
function placeOf(w: World, k: number): readonly [number, number] {
  const inf = w.inf!, p = PATIENTS[k], ph = inf.phase[k];
  return ph === PT.safe ? p.stand : ph === PT.led ? p.toCot![0] : ph === PT.coming ? WAYS[k][inf.leg[k]] : p.spot;
}

/** Walks patient k along `way`; true once they are at its end. */
function walked(w: World, k: number, way: readonly (readonly [number, number])[]): boolean {
  const inf = w.inf!, i = inf.slot[k], well = infirmaryWell(w.def)!, last = inf.leg[k] >= way.length - 1, [x, y] = way[inf.leg[k]];
  const d = len(w.bodies.x[i] - well.x - x, w.bodies.y[i] - well.y - y);
  // someone may be standing where they mean to go: then beside it will do
  if (d > (last ? (inf.phaseT[k] > T(PATIENT.patience) ? 3 : 0.6) : 1.2)) return false;
  if (last) return true;
  inf.leg[k]++;
  return false;
}

/** The bunch's hurt still sitting, when at least three are; and is a wizard near them? */
function ringWanted(w: World): boolean {
  const inf = w.inf!, b = w.bodies;
  let n = 0, x = 0, y = 0;
  for (let k = OLD + 1; k < PATIENTS.length; k++) {
    if (isSinking(w, k)) return false; // first things first
    if (inf.phase[k] !== PT.down || inf.slot[k] < 0) continue;
    n++; x += b.x[inf.slot[k]]; y += b.y[inf.slot[k]];
  }
  return n >= 3 && wizardWithin(w, x / n, y / n, PATIENT.ringNear);
}
/** Does the ring's prompt show now? */
export const ringPromptOn = (w: World): boolean => !!w.inf && w.inf.care[CARE.ring] > 0 && w.inf.care[CARE.ring] < T(PATIENT.ringShown) && ringWanted(w);

/** The patients each tick, before nav and the enemies. */
export function tickPatients(w: World): void {
  const inf = w.inf!, well = infirmaryWell(w.def);
  if (!well || !inf.state[IS.laid]) return;
  const b = w.bodies;
  if (!wizardWithin(w, well.x, well.y, PATIENT.leave)) {
    for (let k = 0; k < PATIENTS.length; k++) if (inf.slot[k] >= 0) { b.kind[inf.slot[k]] = KIND.none; inf.slot[k] = -1; }
    return;
  }
  workAdd('patients', PATIENTS.length);
  if (inf.phase[OLD] === PT.away) {
    setPhase(w, OLD, PT.down);
    // a save picked up here: whoever was mended already stands by the well
    if (w.party) for (let k = 0; k < PATIENTS.length; k++) if (w.party.saved[k]) { setPhase(w, k, PT.safe); inf.health[k] = ARCHETYPES[ARCH.patient].hp; }
  }
  if (wellFree(w)) {
    const t = ++inf.care[CARE.free];
    if (!inf.care[CARE.came] && ((inf.phase[OLD] === PT.safe && t >= T(PATIENT.soonest)) || t >= T(PATIENT.latest))) {
      let n = 0;
      for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++;
      setOut(w, n);
    }
  }
  let ringed = 0;
  for (let k = 0; k < PATIENTS.length; k++) {
    const p = PATIENTS[k];
    if (inf.phase[k] === PT.away || inf.phase[k] === PT.cot) continue;
    if (inf.slot[k] < 0) { const [x, y] = placeOf(w, k); lay(w, k, well.x + x, well.y + y); if (inf.slot[k] < 0) continue; }
    const i = inf.slot[k];
    inf.phaseT[k]++;
    // a push moves them a little, whatever pushed
    const kn = len(b.kx[i], b.ky[i]);
    if (kn > PATIENT.nudge) { b.kx[i] *= PATIENT.nudge / kn; b.ky[i] *= PATIENT.nudge / kn; }
    const healed = b.hp[i] > inf.health[k] + 1e-9;
    if (healed) { inf.heldT[k] = T(PATIENT.held); if (!p.sinking) ringed++; } else if (inf.heldT[k] > 0) inf.heldT[k]--;
    inf.health[k] = b.hp[i];
    if (k === OLD && inf.phase[k] === PT.down) {
      const dx = b.x[i] - well.x - p.spot[0], dy = b.y[i] - well.y - p.spot[1], d = len(dx, dy);
      if (d > PATIENT.stretcher) { b.x[i] -= dx * (1 - PATIENT.stretcher / d); b.y[i] -= dy * (1 - PATIENT.stretcher / d); }
    }
    switch (inf.phase[k]) {
      case PT.safe: // on their feet where they meant to stand, they look to the well
        if (p.sinking && inf.phaseT[k] > T(1.5) && len(b.x[i] - well.x - p.stand[0], b.y[i] - well.y - p.stand[1]) < 0.7) b.face[i] = atan2Turns(-p.stand[1], -p.stand[0]);
        break;
      case PT.coming:
        if (walked(w, k, WAYS[k])) { setPhase(w, k, PT.down); b.face[i] = 0.25; }
        break;
      case PT.down:
        if (b.hp[i] >= PATIENT.safe * b.maxHp[i]) { // past it they are well again, so nobody goes on spending Life on them
          setPhase(w, k, PT.safe); b.hp[i] = inf.health[k] = b.maxHp[i];
          if (w.party) w.party.saved[k] = 1; break; }
        if (!p.sinking || inf.heldT[k] || !wizardWithin(w, b.x[i], b.y[i], PATIENT.seen)) break;
        if (--inf.sink[k] <= 0) setPhase(w, k, PT.out);
        break;
      case PT.out:
        if (inf.phaseT[k] >= T(PATIENT.led)) setPhase(w, k, PT.led);
        break;
      case PT.led:
        if (walked(w, k, p.toCot!)) { setPhase(w, k, PT.cot); b.kind[i] = KIND.none; inf.slot[k] = -1; }
        break;
    }
  }
  if (ringed >= 3) inf.care[CARE.ring] = T(PATIENT.ringShown); // they have found the ring
  else if (inf.care[CARE.ring] < T(PATIENT.ringShown) && ringWanted(w)) inf.care[CARE.ring]++;
}
