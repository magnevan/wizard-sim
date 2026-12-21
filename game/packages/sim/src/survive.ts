/**
 * Survive (docs/explorations/2026-11-05-survive-mode.md): waves (waves.ts) without an end, in a
 * walled arena, with a power-up pick between waves. The loop:
 *
 *   LULL      the next wave's portals are open behind their gates, its mix announced (6 s; 10 s
 *             before the first wave).
 *   WAVE      as in waves.ts. Downed wizards are out until it ends. Everyone down: the run is OVER.
 *   BREATHER  3 s: the downed get back up at half health. Every pool refilled when the wave ended.
 *   PICK      three altars rise in the plaza and the next wave's portals open (so you can pick for
 *             what is coming; nothing leaves them yet). Each player stands on one for STAND_TIME
 *             to take it; two players may take the same one. "+1 to three" then waits for its
 *             wizard to tap three element keys (chooseElement). There is no time limit: once every
 *             wizard has picked, the lull starts.
 *   OVER      the results; any player pressing Self (Space) after a moment starts a new run.
 *
 * Power-ups are per-seat stacks in `w.run` (world.ts PU); the sim reads them where they apply.
 * Rally (reviving a downed ally mid-wave) is not a power-up: every wizard can do it.
 */
import type { Element } from '@wizard-sim/rules';
import { ARCH } from './archetypes';
import { CASTS, canAct } from './cast';
import { compile, type SpellSpec } from './compile';
import { CASTING, PERKS, SHAPES, STRUCT, T } from './config';
import { chain, channelTick, chargeShare, fireSpell } from './effects';
import { EL, KEYED_EL, N_EL, elementName } from './elements';
import { len } from './geom';
import { BTN, type PlayerInput } from './input';
import { nextInt } from './rng';
import { snapshot } from './state';
import { decodeSurf } from './surf-state';
import { poolCap } from './structures';
import { atan2Turns } from './trig';
import {
  EV, ALTAR_SPOTS, ECHO_LAG, ECHO_Q, KIND, MAX_PORTALS, MAX_SEATS, N_ALTARS, N_PU, PHASE, PHASE_ENC, PICK_LOG, PU, PU_CAP, QUEUE_MAX, SURVIVE_GATES, WARD,
  buffers, concMax, joinSeat, stackOf, type World,
} from './world';
import { createWorld } from './create';
import { spawnEnemy } from './spawn';
import { runScript, type Script } from './encounter';

export const SURVIVE_TIMES = { firstLull: 10, lull: 6, breather: 3, stand: 0.75, spawnEvery: 0.45, portalStagger: 1, restartAfter: 1.5, charm: 12 };

/** Eight authored waves; past them they loop with more enemies. Every wave also grows tougher (survivePlan). */
const WAVES: readonly (readonly [number, number])[][] = [
  [[ARCH.swarmer, 4]],
  [[ARCH.swarmer, 4], [ARCH.imp, 1]],
  [[ARCH.shieldbearer, 1], [ARCH.swarmer, 3]],
  [[ARCH.caster, 2], [ARCH.shieldbearer, 1], [ARCH.swarmer, 4]],
  [[ARCH.brute, 1], [ARCH.swarmer, 6]],
  [[ARCH.grabber, 1], [ARCH.imp, 3], [ARCH.caster, 1]],
  [[ARCH.brute, 1], [ARCH.shieldbearer, 2], [ARCH.caster, 2]],
  [[ARCH.brute, 2], [ARCH.grabber, 1], [ARCH.swarmer, 6], [ARCH.imp, 2]],
];

export interface SurvivePlan { groups: [number, number][]; hp: number; dmg: number; speed: number }

/** The big arena takes bigger waves: the authored counts are scaled by this. */
export const SURVIVE_CROWD = 1.3;

/**
 * Wave n for `players` wizards: the authored mix, scaled for the big arena (SURVIVE_CROWD), with
 * counts that grow each loop of eight and with the team's size (a quarter more per extra wizard),
 * and enemies 7% tougher and 4% harder-hitting each wave from the 4th.
 */
export function survivePlan(n: number, players = 1): SurvivePlan {
  const i = Math.max(0, n - 1), loop = Math.floor(i / WAVES.length), ramp = Math.max(0, n - 3);
  const size = SURVIVE_CROWD * (1 + 0.35 * loop) * (0.75 + 0.25 * Math.max(1, players));
  return {
    groups: WAVES[i % WAVES.length].map(([a, c]) => [a, Math.max(1, Math.round(c * size))] as [number, number]),
    hp: 1 + 0.07 * ramp, dmg: 1 + 0.04 * ramp, speed: 1 + 0.015 * Math.min(ramp, 12),
  };
}

const seatsIn = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard) n++; return n; };
const wizardsUp = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s]) n++; return n; };

/**
 * Opens the next wave's portals at the back of the gates farthest from the wizards and from each
 * other (one archetype per gate). The gates are at the far edges, so enemies take a while to come
 * in; the portals start a second apart, so a wave arrives from its gates in turn.
 */
export function openGates(w: World): void {
  const e = w.enc, b = w.bodies, { groups } = survivePlan(e.state[1], seatsIn(w));
  for (let p = 0; p < MAX_PORTALS; p++) e.left[p] = e.total[p] = 0;
  const used: number[] = [];
  groups.forEach(([arch, count], p) => {
    let best = -1, bestD = -1;
    for (let k = 0; k < SURVIVE_GATES.length; k++) {
      if (used.includes(k)) continue;
      const [x, y] = SURVIVE_GATES[k];
      let d = 1e9;
      for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard) d = Math.min(d, len(b.x[s] - x, b.y[s] - y));
      for (const u of used) d = Math.min(d, len(SURVIVE_GATES[u][0] - x, SURVIVE_GATES[u][1] - y) * 1.2);
      if (d > bestD) { bestD = d; best = k; }
    }
    used.push(best);
    e.px[p] = SURVIVE_GATES[best][0]; e.py[p] = SURVIVE_GATES[best][1]; e.arch[p] = arch; e.left[p] = e.total[p] = count; e.next[p] = p * T(SURVIVE_TIMES.portalStagger);
  });
}

/** Which power-ups an altar may offer: everything someone in the team can still take. */
function offerable(w: World, pu: number): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.run!.stacks[s * N_PU + pu] < PU_CAP[pu]) return true;
  return false;
}

/**
 * Raises three altars with three different power-ups, drawn from the world's RNG. Before a key wave
 * (keyWave) Echo is PERKS.echoKeyWeight times as likely: it's the pick for a hard wave.
 */
export function raiseAltars(w: World): void {
  const r = w.run!;
  const pool: number[] = [];
  const echoes = keyWave(w.enc.state[1]) ? PERKS.echoKeyWeight : 1;
  for (let pu = 1; pu < N_PU; pu++) if (offerable(w, pu)) for (let n = pu === PU.echo ? echoes : 1; n > 0; n--) pool.push(pu);
  for (let a = 0; a < N_ALTARS; a++) {
    let pu: number = PU.three;
    if (pool.length) { const k = nextInt(w.rng, 0, pool.length - 1); pu = pool[k]; for (let j = pool.length - 1; j >= 0; j--) if (pool[j] === pu) pool.splice(j, 1); }
    r.offer[a] = pu;
    // Deep (one element) names one of the eight non-Sigil elements.
    r.offerEl[a] = pu === PU.deepEl ? [EL.water, EL.life, EL.shield, EL.cold, EL.lightning, EL.arcane, EL.fire, EL.earth][nextInt(w.rng, 0, 7)] : 0;
    r.ax[a] = ALTAR_SPOTS[a][0]; r.ay[a] = ALTAR_SPOTS[a][1];
  }
  for (let s = 0; s < MAX_SEATS; s++) { r.picked[s] = -1; r.stand[s] = 0; r.standOn[s] = -1; }
  r.state[0] = 0;
}

/** Seat `s` takes power-up `pu` (element `el` for Deep of one element). Exported for tests and the dev panel. */
export function grant(w: World, s: number, pu: number, el = 0): void {
  const r = w.run;
  if (!r || pu <= 0 || pu >= N_PU || r.stacks[s * N_PU + pu] >= PU_CAP[pu]) return;
  r.stacks[s * N_PU + pu]++;
  // Shield's bonus is Concentration (CASTING.concPerRune a rune); Sigil's is a Binding, free until something holds it
  const add = (id: number, n: number) => {
    r.maxBonus[s * N_EL + id - 1] += n;
    if (id === EL.shield) w.seats.conc[s] += n * CASTING.concPerRune;
    else if (id !== EL.sigil) w.seats.runes[s * N_EL + id - 1] += n;
  };
  if (pu === PU.three) { r.choose[s] = 3; r.chosen.fill(0, s * 3, s * 3 + 3); } // the wizard taps three element keys (chooseElement)
  if (pu === PU.deepEl && el >= 1 && el <= KEYED_EL) add(el, 2); // a keyed element: Ice has no pool to deepen
  if (pu === PU.shieldSigil) { add(EL.shield, 1); add(EL.sigil, 1); }
  if (pu === PU.charm) r.charm[s] = T(1); // the first ward comes almost at once
  if (pu === PU.echo) r.echoOn[s] = 1; // until the next wave is cleared
  if (pu === PU.glass) { // less max health, and your current health shrinks with it
    const b = w.bodies, k = r.stacks[s * N_PU + pu];
    const f = (1 - PERKS.glassHp * k) / (1 - PERKS.glassHp * (k - 1));
    b.maxHp[s] *= f; b.hp[s] *= f;
  }
  const n = r.logN[s];
  if (n < PICK_LOG) { r.log[s * PICK_LOG + n] = pu; r.logEl[s * PICK_LOG + n] = el; r.logN[s] = n + 1; }
}

/**
 * +1 to three: while seat `s` is choosing, an element key picks that element instead of queueing a
 * rune (cast.ts routes the presses here). Three different elements, not Shield or Sigil; each gets
 * +1 max at once, filled. Returns true if the press was taken (always, while choosing).
 */
export function chooseElement(w: World, s: number, id: number): boolean {
  const r = w.run;
  if (!r || !r.choose[s]) return false;
  if (id < 1 || id > KEYED_EL) return true; // only keyed elements, as pressElement takes
  const b = w.bodies, tick = w.clock[0], at = s * 3;
  const taken = r.chosen[at] === id || r.chosen[at + 1] === id || r.chosen[at + 2] === id;
  if (id === EL.shield || id === EL.sigil || taken) { w.events.push({ tick, kind: 'dry', who: s, x: b.x[s], y: b.y[s], look: id }); return true; }
  r.chosen[at + 3 - r.choose[s]] = id;
  r.choose[s]--;
  r.maxBonus[s * N_EL + id - 1] += 1; w.seats.runes[s * N_EL + id - 1] += 1;
  w.events.push({ tick, kind: 'burst', who: s, x: b.x[s], y: b.y[s], amount: 0.6, look: id, text: '+1' });
  return true;
}

/** The altar a wizard stands on, or -1. */
function altarUnder(w: World, s: number): number {
  const r = w.run!, b = w.bodies;
  for (let a = 0; a < N_ALTARS; a++) if (r.offer[a] && len(b.x[s] - r.ax[a], b.y[s] - r.ay[a]) < 0.85) return a;
  return -1;
}

function tickPick(w: World): boolean {
  const r = w.run!, b = w.bodies, tick = w.clock[0];
  r.state[0]++;
  let waiting = 0;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || b.downed[s]) continue;
    if (r.picked[s] >= 0) { if (r.choose[s]) waiting++; continue; } // still tapping +1 to three's elements
    waiting++;
    const a = altarUnder(w, s);
    if (a !== r.standOn[s]) { r.standOn[s] = a; r.stand[s] = 0; }
    if (a < 0) continue;
    if (++r.stand[s] < T(SURVIVE_TIMES.stand)) continue;
    r.picked[s] = a;
    grant(w, s, r.offer[a], r.offerEl[a]);
    w.events.push({ tick, kind: 'burst', who: s, x: r.ax[a], y: r.ay[a], amount: 1.2, look: EL.sigil, text: 'Picked' });
    if (!r.choose[s]) waiting--;
  }
  return waiting === 0;
}

/**
 * Echo (docs/explorations/2026-11-06-survive-powerups-2.md): from the pick until
 * the next wave is cleared, every spell you cast goes off a second time, free, PERKS.echoDelay s
 * later, from where you stand then and along your aim then. One-shot spells (missiles, shards,
 * novas, patches, rain, springs, strikes, blasts, geysers, the imbued burst) are queued here and fire
 * in tickEchoes; a beam or spray is followed by a second one trailing your aim by the same delay
 * (echoChannel); an arc zaps again after each zap. Structures, devices, wards, Blink and Self casts
 * don't echo: they would double what stands, not what happens. It's the "be super powerful for
 * the next wave" pick: nothing to babysit, and its cost is the permanent upgrade you didn't take.
 */
export function echoLater(w: World, i: number, charge: number): void {
  const r = w.run, s = w.seats;
  if (!r || i < 0 || i >= MAX_SEATS || !r.echoOn[i]) return;
  for (let q = 0; q < ECHO_Q; q++) {
    const k = i * ECHO_Q + q;
    if (r.echoAt[k]) continue;
    r.echoAt[k] = w.clock[0] + T(PERKS.echoDelay);
    r.echoQ.set(s.castQueue.subarray(i * QUEUE_MAX, (i + 1) * QUEUE_MAX), k * QUEUE_MAX);
    r.echoLen[k] = s.castLen[i]; r.echoCast[k] = s.castId[i]; r.echoDrag[k] = s.dragged[i]; r.echoCharge[k] = charge;
    return;
  }
}

/** Echo's queued repeats go off when due: from the wizard's spot, along their aim now. */
function tickEchoes(w: World): void {
  const r = w.run!, b = w.bodies, s = w.seats, tick = w.clock[0];
  for (let i = 0; i < MAX_SEATS; i++) for (let q = 0; q < ECHO_Q; q++) {
    const k = i * ECHO_Q + q;
    if (!r.echoAt[k] || r.echoAt[k] > tick) continue;
    r.echoAt[k] = 0;
    if (b.kind[i] !== KIND.wizard || b.downed[i]) continue;
    const els: Element[] = [];
    for (let n = 0; n < r.echoLen[k]; n++) els.push(elementName(r.echoQ[k * QUEUE_MAX + n]));
    const spec = compile(els, CASTS[r.echoCast[k]], { drag: r.echoDrag[k] === 1 });
    const ax = s.aimX[i], ay = s.aimY[i], d = len(ax, ay), c = d > SHAPES.placeRange ? SHAPES.placeRange / d : 1;
    const face = ax || ay ? atan2Turns(ay, ax) : b.face[i];
    w.events.push({ tick, kind: 'burst', who: i, x: b.x[i], y: b.y[i], amount: 0.5, look: EL.sigil });
    if (spec.shape === 'arc') chain(w, i, spec, face, 0.5);
    else {
      // an echoed Arcane nova or burst repeats at the share its cast charged (the Rock reads the charge itself)
      const arcaneCharge = !spec.charge && spec.form === EL.arcane && !spec.heal && (spec.shape === 'imbue' || spec.shape === 'nova');
      fireSpell(w, i, spec, face, b.x[i] + ax * c, b.y[i] + ay * c, r.echoCharge[k], arcaneCharge ? { share: chargeShare(r.echoCharge[k]) } : undefined);
    }
  }
}

/**
 * Echo of a channel, called each tick seat `i` channels: a free beam or spray from you, aimed where
 * you aimed ECHO_LAG ticks ago (so it sweeps after yours), starting that long after yours.
 */
export function echoChannel(w: World, i: number, spec: SpellSpec, face: number): void {
  const r = w.run, b = w.bodies;
  if (!r || !r.echoOn[i]) return;
  if (spec.shape === 'arc') { if (w.seats.chanTimer[i] === T(SHAPES.arcInterval)) echoLater(w, i, 0); return; } // it just zapped
  const t = w.seats.chanTicks[i], at = i * ECHO_LAG + (t % ECHO_LAG);
  const lagged = r.echoFace[at]; // written ECHO_LAG ticks ago, before this overwrite
  r.echoFace[at] = face;
  if (t < ECHO_LAG) return;
  channelTick(w, i, spec, lagged, { x: b.x[i], y: b.y[i], t: t - ECHO_LAG, end: (ex, ey) => { r.echoEndX[i] = ex; r.echoEndY[i] = ey; } });
}

/** Echo's key waves: the 5th and the 8th of every eight (the first brute, and everything at once). */
export const keyWave = (n: number): boolean => n >= 1 && (n % 8 === 5 || n % 8 === 0);

/** The wave is cleared: every wizard's pools refill to full, Concentration too (Bindings come back on their own cooldown). */
function refillPools(w: World): void {
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    for (let e = 1; e <= N_EL; e++) {
      const k = s * N_EL + e - 1;
      w.seats.runes[k] = Math.max(w.seats.runes[k], poolCap(w, s, e));
    }
    w.seats.conc[s] = Math.max(w.seats.conc[s], concMax(w, s));
  }
}

/** The wave is cleared: Echo ends (a repeat still on its way is dropped). */
function endEchoes(w: World): void {
  const r = w.run!;
  r.echoOn.fill(0); r.echoAt.fill(0);
}

/** Seat `s` can rally right now: up, and with hands and mind free (not casting, swinging, blocking or held). */
function canRally(w: World, s: number): boolean {
  const b = w.bodies, se = w.seats;
  if (!se.active[s] || b.kind[s] !== KIND.wizard || b.downed[s]) return false;
  if (!canAct(w, s) || b.heldBy[s] >= 0) return false;
  return !(se.phase[s] !== PHASE.idle || se.handT[s] || se.blowT[s] || se.specT[s] || se.guardT[s] || se.linkTo[s] >= 0);
}
/** Seat `s` took a hit since the last tick. */
const justHit = (w: World, s: number): boolean => w.bodies.lastHit[s] > 0 && w.bodies.lastHit[s] >= w.clock[0] - 1;

/**
 * Rally (every wizard can): a wizard who stands within PERKS.rallyRange of a downed ally, hands free, fills
 * that ally's ring; after PERKS.rallyTime the ally gets up with PERKS.rallyHp of their health. Your
 * own break (a cast, a weapon move, a block, a grab, a stun, stepping away) empties the ring; a hit
 * only drains PERKS.rallyDrain of it, so one arrow doesn't undo a nearly finished rally.
 * Two rescuers don't fill it faster: one is enough, and the other can cover them.
 */
function tickRally(w: World): void {
  const r = w.run!, b = w.bodies, tick = w.clock[0];
  for (let d = 0; d < MAX_SEATS; d++) {
    if (b.kind[d] !== KIND.wizard || !b.downed[d]) { r.rally[d] = 0; r.rallyBy[d] = -1; continue; }
    let by = -1;
    // whoever was already rallying keeps it while they can; otherwise the first able seat in range
    const keep = r.rallyBy[d];
    const inRange = (s: number) => len(b.x[s] - b.x[d], b.y[s] - b.y[d]) <= PERKS.rallyRange;
    if (keep >= 0 && canRally(w, keep) && inRange(keep)) by = keep;
    else for (let s = 0; s < MAX_SEATS && by < 0; s++) if (s !== d && b.team[s] === b.team[d] && canRally(w, s) && inRange(s)) by = s;
    if (by < 0 || by !== keep) {
      if (r.rally[d] > T(0.25) && keep >= 0) w.events.push({ tick, kind: 'fizzle', who: d, src: keep, x: b.x[d], y: b.y[d], ev: EV.rallyBroken, text: 'rally broken' });
      r.rally[d] = 0;
    }
    r.rallyBy[d] = by;
    if (r.rallyCd[d] > 0) r.rallyCd[d]--;
    if (by >= 0 && justHit(w, by)) { // the ring doesn't fill while you're hit, and each hit drains some
      if (!r.rallyCd[d]) { r.rally[d] = Math.max(0, r.rally[d] - T(PERKS.rallyDrain)); r.rallyCd[d] = T(PERKS.rallyDrainGap); }
      continue;
    }
    if (by < 0 || ++r.rally[d] < T(PERKS.rallyTime)) continue;
    b.downed[d] = 0; b.hp[d] = b.maxHp[d] * PERKS.rallyHp;
    b.burn[d] = b.frozen[d] = b.stun[d] = b.down[d] = 0; b.chill[d] = 0;
    r.rally[d] = 0; r.rallyBy[d] = -1;
    w.events.push({ tick, kind: 'burst', who: d, src: by, x: b.x[d], y: b.y[d], amount: 1.2, look: EL.life, ev: EV.rally, text: 'Rally' });
    w.events.push({ tick, kind: 'heal', who: d, src: by, x: b.x[d], y: b.y[d], amount: 0, look: EL.life, text: 'RALLIED' });
  }
}

/** What ticks per seat: Rally, Echo's repeats, and Charm's ward. */
function tickPerks(w: World): void {
  tickRally(w);
  tickEchoes(w);
  const r = w.run!, s = w.seats, b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!stackOf(w, i, PU.charm) || b.kind[i] !== KIND.wizard) continue;
    if (s.ward[i] !== WARD.none) { r.charm[i] = T(SURVIVE_TIMES.charm); continue; }
    if (b.downed[i] || --r.charm[i] > 0) continue;
    // A general ward of its own: nobody keeps it up, so it drains no Concentration and wears out on its own cushion (hit.ts).
    s.ward[i] = WARD.ward; s.wardHp[i] = STRUCT.wardHp; s.wardBy[i] = -1;
    s.wardEls.fill(0, i * N_EL, (i + 1) * N_EL);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: b.x[i], y: b.y[i], amount: 0.8, look: EL.shield, text: 'Charm' });
  }
}

/**
 * A new run in place: a fresh survive world for the same seats, copied over this one. The tick and
 * the RNG carry on (the netcode counts ticks, and the next run's altars differ), as do the held buttons.
 */
export function restartRun(w: World): void {
  const fresh = createWorld(w.clock[1], 0, { room: 'survive' });
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) joinSeat(fresh, s);
  fresh.clock[0] = w.clock[0];
  fresh.rng.set(w.rng);
  fresh.seats.prevButtons.set(w.seats.prevButtons);
  fresh.run!.state[2] = w.run!.state[2] + 1;
  const src = snapshot(fresh), dst = buffers(w);
  for (let k = 0; k < dst.length; k++) new Uint8Array(dst[k].buffer, dst[k].byteOffset, dst[k].byteLength).set(src[k]);
  decodeSurf(w, src[dst.length]);
  w.events.push({ tick: w.clock[0], kind: 'cast', who: -1, x: 0, y: 0, ev: EV.newRun, text: 'New run' });
}

/**
 * After a run ends, any player pressing Self (Space) starts a new one. Called by step() before the
 * seats read their buttons, so it sees the press edge. Returns true if the world was reset.
 */
export function survivePress(w: World, inputs: readonly PlayerInput[]): boolean {
  const r = w.run!;
  if (w.enc.state[0] !== PHASE_ENC.over || r.state[3] < T(SURVIVE_TIMES.restartAfter)) return false;
  for (let s = 0; s < MAX_SEATS; s++) {
    const inp = inputs[s];
    if (w.seats.active[s] && inp && inp.buttons & BTN.self && !(w.seats.prevButtons[s] & BTN.self)) { restartRun(w); return true; }
  }
  return false;
}

/** A banner for everyone (who -1): the HUD shows its text, the sound reads its ev. */
const banner = (w: World, ev: number, text: string) => w.events.push({ tick: w.clock[0], kind: 'cast', who: -1, x: 0, y: 0, ev, text });

/**
 * Survive's run as an encounter script (encounter.ts): lull, wave, breather, pick, and round again, until everyone is
 * down. Its steps are in PHASE_ENC's order, so the step in enc.state[0] is the phase the HUD, the bots and the dev
 * tools read; [1] is the wave, [2] the phase's timer (a wave counts up its ticks), [3] the waves cleared.
 */
export const SURVIVE_RUN: Script = {
  every: SURVIVE_TIMES.spawnEvery,
  pause: 0,
  slots: { started: -1, step: 0 },
  before: (w) => {
    if (w.enc.state[0] === PHASE_ENC.over) { w.run!.state[3]++; return true; } // the run is over: time since, for the restart prompt
    tickPerks(w);
    return false;
  },
  open: () => {}, // the gates open themselves (openGates), one archetype each
  spawn: (w, k, arch) => {
    const e = w.enc, plan = survivePlan(e.state[1], seatsIn(w));
    spawnEnemy(w, arch, e.px[k], e.py[k], { hpMult: plan.hp, dmg: plan.dmg, speed: plan.speed });
  },
  steps: [
    { id: 'off', end: true }, // the dev panel's stop
    {
      id: 'lull',
      tick: (w) => { if (!w.enc.total[0]) openGates(w); },
      wait: (w) => (w.enc.state[1] === 1 ? SURVIVE_TIMES.firstLull : SURVIVE_TIMES.lull),
    },
    {
      id: 'wave', sends: true, pause: 0,
      enter: (w) => banner(w, EV.waveStart, `Wave ${w.enc.state[1]}`),
      tick: (w) => { w.enc.state[2]++; },
      after: (w) => { // everyone is down: the run ends here
        if (wizardsUp(w)) return false;
        const st = w.enc.state, r = w.run!;
        st[0] = PHASE_ENC.over; r.state[1] = st[3]; r.state[3] = 0; r.state[4] = st[1];
        banner(w, EV.runOver, 'Run over');
        return true;
      },
    },
    {
      id: 'breather',
      enter: (w) => {
        const e = w.enc, st = e.state;
        st[2] = T(SURVIVE_TIMES.breather); st[3]++; st[1]++;
        for (let p = 0; p < MAX_PORTALS; p++) e.total[p] = 0;
        endEchoes(w);
        refillPools(w);
        banner(w, EV.waveClear, 'Cleared');
      },
      tick: (w) => { const b = w.bodies; for (let s = 0; s < MAX_SEATS; s++) if (b.downed[s]) { b.downed[s] = 0; b.hp[s] = b.maxHp[s] / 2; } },
      wait: () => SURVIVE_TIMES.breather,
    },
    {
      id: 'pick', next: 'lull',
      enter: (w) => { openGates(w); raiseAltars(w); }, // the next wave shows itself now, so the pick can answer it
      until: (w) => {
        if (!tickPick(w)) return false;
        const r = w.run!;
        for (let a = 0; a < N_ALTARS; a++) r.offer[a] = 0;
        r.choose.fill(0);
        return true;
      },
    },
    { id: 'over', end: true },
  ],
};

/** The survive director, called by step() where the other modes' directors run. */
export function tickSurvive(w: World): void {
  runScript(w, SURVIVE_RUN);
}
