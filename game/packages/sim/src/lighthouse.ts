/**
 * The lighthouse on its rock: the harbor's other well gone wild (harbor.ts), and the stop where Lightning is learned.
 *
 *   WILD    its lantern throws lightning at the sea, and at whoever stands on the low wet end of its rock: at the wettest of
 *           them. Wet, it throws you back; dry, it only stings. The waves (storm.ts) are what soaks you. The dry rise by the
 *           lighthouse is out of reach of both, but the crystal throws off whoever puts hands on it. Fire makes it flare.
 *   FLASH   Water has reached the crystal: everything in it goes off at once, at nobody.
 *   DARK    X mends it.
 *   MENDED  it burns evenly, everybody has Lightning, and the sea eases.
 *
 * Nothing is blocked: any way of staying dry, or of going round, counts. Every place is counted from the store's crystal, as
 * in harbor.ts. why: design/2026-12-23-wet-it-throws-you
 */
import { handsOn, tellMended, type Work } from './mending';
import { GEAR, T } from './config';
import { EL, N_EL } from './elements';
import { cosTurns, sinTurns } from './trig';
import { len } from './geom';
import { BAY, byStore, harborPhase, isHarbor } from './harbor';
import { HIT_KIND, addKnock, applyHit, setHitKind, soakOf, type HitOpts } from './hit';
import { ICE_PHASE, iceSite, inBox, openWater } from './ice';
import { BTN, type PlayerInput } from './input';
import { getUp } from './rally';
import { ROUTE, grantRoute } from './route';
import { STORM_EDGES, WAVE, WAVE_GO, floorAt, inlandAt, tickStorm, underWave, waveAt, waveCrest, waveEvery, waveReach } from './storm';
import { cellAt } from './surfaces';
import { answerTo, lets, wardsOn } from './wards';
import { isField, rayHitsSeg, wallAt } from './walls';
import { solidWall } from './compile';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, WARD, alive, type Lamp, type World } from './world';

type At = readonly [number, number];

export const LAMP = {
  /** u round its crystal (the marker lightning-well) that Water or Fire has to touch: out to the sill and both sides of the arch, since the stone stops whatever is cast at it. And u from it that X reaches. */
  gem: 3.4, reach: 6,
  /** s of X that mend it once it is dark. */
  hands: 2,
  /** s from one bolt to the next, for one wizard in its reach; each one more makes them come quicker by this share. How long before it falls it has picked whom, and the least time between two at the same one. */
  every: 2.4, more: 0.3, picks: 0.4, spares: 1.5,
  /** s from the first wave that comes over the rock, once somebody is on it, to the first bolt at them; and the longest that it waits for that wave. */
  first: 1, waits: 6,
  /** A bolt's damage on somebody dry, before any ward. It never puts anybody down. */
  dmg: 5,
  /** Soaked this much is wet. */
  wet: 0.25,
  /** What it throws the wet at, u/s, how far that is, u, and s they are off their feet; and s the dry flinch. */
  throws: 46, far: 5.5, floors: 0.45, flinch: 0.2,
  /** Where it strikes with nobody in reach: in the sea between the quay and the rock, and on the rock's wet end. Never the ice, the quay or the dry rise. */
  spots: [[-25, 38], [-50, 49], [-34, 42], [-28, 66], [-56, 50], [-44, 35], [-24, 43], [-60, 30], [-38, 63], [-47, 50], [-30, 36], [-86, 72]] as readonly At[],
  /** The nearest a wizard is, u, for it to throw any. */
  near: 150,
  /** s the flash lasts, the flare that Fire makes, and the sea takes to ease; and the share of its storm that stays: enough that the waves still run in 5 u at the quay. */
  flash: 1.6, flares: 1.1, eases: 6, stays: 0.77,
  /** With nobody thinking of Water: s somebody is by the lighthouse before a wave's spray reaches the crystal and it falters, s between two, s one lasts, and how near they are. */
  hint: 20, again: 12, falters: 1.4, by: 15,
} as const;

/** The place on the old road by which the first wave is told to have come over the rock, and the causeway's end, where a wizard comes ashore. */
const FIRST: At = [-48, 52], ASHORE = -41;

export const LAMP_PHASE = { wild: 0, flash: 1, dark: 2, mended: 3 } as const;
/** w.lamp.state slots. */
export const LS = {
  phase: 0, t: 1,
  /** Ticks to the next bolt, bolts so far, and ticks since the last (0: none yet). */
  next: 2, bolts: 3, age: 4,
  /** Whom the next is for, and whom the last one struck: body + 1, 0 for nobody. The last one threw them: 1. */
  aim: 5, struck: 6, threw: 7,
  /** 0: nobody has been on the rock yet; 1: somebody is, and it waits for the wave; 2: it strikes them. And ticks it has waited. */
  met: 8, held: 9,
  /** Ticks left of a flare, and of a falter; ticks somebody has stood by it while it is wild. */
  flare: 10, falter: 11, idle: 12,
  /** 1 once somebody has cast Lightning since it came. */
  cast: 13,
  /** Ticks of hands on the dark crystal. */
  hands: 14,
} as const;

export const newLamp = (): Lamp => ({ state: new Int32Array(15), at: new Float64Array(2), waved: new Int32Array(MAX_BODIES), hitT: new Int32Array(MAX_BODIES).fill(-1e6) });

export const lampPhase = (w: World): number => (w.lamp ? w.lamp.state[LS.phase] : LAMP_PHASE.mended);
/** Is it throwing lightning? */
export const lampWild = (w: World): boolean => isHarbor(w) && lampPhase(w) === LAMP_PHASE.wild && harborPhase(w) !== ICE_PHASE.still;
/** How hard it storms, 0 (calm) to 1: easing once the lighthouse is mended. */
export function lampStorm(w: World): number {
  if (lampPhase(w) !== LAMP_PHASE.mended || !w.lamp) return 1;
  const k = Math.min(1, w.lamp.state[LS.t] / T(LAMP.eases));
  return 1 - (1 - LAMP.stays) * k * k * (3 - 2 * k);
}

const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;
/** Is (x, y) where its bolts come down on somebody: the dark, wet stone of its rock and the ice laid against it, from the causeway's end to the foot of the steps? */
export function inLampReach(w: World, x: number, y: number): boolean {
  const [ox, oy] = byStore(w, [0, 0]);
  if (!inBox(BAY.rock, x - ox, y - oy) || x - ox > ASHORE || openWater(w, x, y)) return false;
  const h = floorAt(w, cellAt(w, x, y));
  return h > -Infinity && h <= STORM_EDGES.saddle.top;
}
export const isWet = (w: World, i: number): boolean => soakOf(w, i) >= LAMP.wet;

const one = (el: number): Uint8Array => { const c = new Uint8Array(N_EL); c[el - 1] = 1; return c; };
const WATER = one(EL.water), LIGHTNING = one(EL.lightning);
const plain = (scale: number, more: Partial<HitOpts> = {}): HitOpts => ({ scale, heal: false, scald: false, freeze: false, source: -1, dirX: 0, dirY: 0, push: 0, ...more });

/** Does a wall somebody has raised stand between (x, y) and the sea, u of the waves' way? */
function sheltered(w: World, x: number, y: number, u: number): boolean {
  const l = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!solidWall(l.type[k]) && !isField(w, k)) continue;
    const d = rayHitsSeg(x, y, -WAVE_GO[0], -WAVE_GO[1], l.x1[k], l.y1[k], l.x2[k], l.y2[k]);
    if (d >= 0 && d <= u) return true;
  }
  return false;
}
/** A wave soaks whoever it reaches, once, as one Water rune: whoever they are, at the quay as well as on the rock. A ward keeps most of it off, and glass or stone in its way all of it. */
function soakWaved(w: World): void {
  const b = w.bodies, seen = w.lamp!.waved;
  if (waveReach(w) <= 0) return;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i)) continue;
    const n = waveAt(w, b.x[i], b.y[i]);
    if (!n || n === seen[i]) continue;
    seen[i] = n;
    if (sheltered(w, b.x[i], b.y[i], WAVE.most)) continue;
    setHitKind(HIT_KIND.other);
    applyHit(w, i, WATER, 0, plain(1, { spell: true, noDamage: true }));
  }
}

/** Ground that a throw may carry somebody over. */
const holds = (w: World, x: number, y: number): boolean => cellAt(w, x, y) >= 0 && !openWater(w, x, y) && wallAt(w, x, y, 0.3, -1, true) < 0;
/** Turned from straight away: the least first, to both sides. */
const TURNS = [0, 0.04, -0.04, 0.08, -0.08, 0.12, -0.12, 0.17, -0.17, 0.22, -0.22];
/** Throws body i away from the lighthouse, `k` of its full force, never into the sea: turned aside where that has the room, else as far as the ground goes. */
function throwOff(w: World, i: number, k: number): void {
  const b = w.bodies, [lx, ly] = lampAt(w), dx = b.x[i] - lx, dy = b.y[i] - ly, d = len(dx, dy), ux = d > 1e-6 ? dx / d : 0, uy = d > 1e-6 ? dy / d : 1;
  let best = -1, bx = 0, by = 0;
  for (const a of TURNS) {
    const c = cosTurns(a), s = sinTurns(a), x = ux * c - uy * s, y = ux * s + uy * c;
    let r = 0;
    // (0.6 u to spare: they may be walking that way as well)
    while (r < LAMP.far && holds(w, b.x[i] + x * (r + 0.85), b.y[i] + y * (r + 0.85))) r += 0.25;
    if (r > best) { best = r; bx = x; by = y; }
    if (r >= LAMP.far) break;
  }
  b.vx[i] = b.vy[i] = 0;
  addKnock(w, i, bx, by, (LAMP.throws * k * Math.min(best, LAMP.far)) / LAMP.far);
  b.down[i] = Math.max(b.down[i], T(LAMP.floors * k));
}
/** Its lightning on body i: `throws` whoever it is, else only the wet. True if they were thrown. */
function shock(w: World, i: number, throws: boolean): boolean {
  const b = w.bodies, lamp = w.lamp!, hp = b.hp[i], thrown = throws || isWet(w, i), past = i < MAX_SEATS ? lets(answerTo(w, wardsOn(w, i, WARD.ward), EL.lightning)) : 1;
  lamp.hitT[i] = w.clock[0];
  setHitKind(HIT_KIND.other);
  const d = applyHit(w, i, LIGHTNING, 0, plain(LAMP.dmg / GEAR.lightning));
  b.hp[i] = Math.max(Math.min(1, hp), b.hp[i]);
  w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: d, look: EL.lightning });
  if (thrown) throwOff(w, i, past); else b.stun[i] = Math.max(b.stun[i], T(LAMP.flinch * past));
  return thrown;
}

/** Whom the next bolt is for: the wettest in its reach but for the frozen, who can't be thrown, and of those as wet the one it has left alone the longest. How many there are. */
function pick(w: World): [number, number] {
  const b = w.bodies, hitT = w.lamp!.hitT, now = w.clock[0];
  let best = -1, soak = -1, n = 0;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || (i < MAX_SEATS && b.downed[i]) || b.frozen[i] || !inLampReach(w, b.x[i], b.y[i])) continue;
    if (i < MAX_SEATS) n++;
    if (now - hitT[i] < T(LAMP.spares - LAMP.picks)) continue;
    const s = isWet(w, i) ? soakOf(w, i) : 0;
    if (s > soak || (s === soak && hitT[i] < hitT[best])) { best = i; soak = s; }
  }
  return [best, n];
}

function tickBolts(w: World): void {
  const st = w.lamp!.state, b = w.bodies, [who, n] = pick(w);
  if (st[LS.age]) st[LS.age]++;
  if (n && st[LS.met] < 2) {
    // the first wave comes before the first bolt
    if (!st[LS.met]) { st[LS.met] = 1; st[LS.held] = 0; }
    if (underWave(w, ...byStore(w, FIRST)) || ++st[LS.held] >= T(LAMP.waits)) { st[LS.met] = 2; st[LS.next] = T(LAMP.first); st[LS.aim] = 0; }
  }
  const at = st[LS.met] === 2 ? who : -1;
  st[LS.next]--;
  if (st[LS.next] > 0) {
    if (st[LS.next] <= T(LAMP.picks) && !st[LS.aim] && at >= 0) st[LS.aim] = at + 1;
    return;
  }
  const i = st[LS.aim] - 1, hit = i >= 0 && alive(w, i) && !(i < MAX_SEATS && b.downed[i]) && !b.frozen[i] && inLampReach(w, b.x[i], b.y[i]);
  // whoever is there but wasn't picked in time is picked now; and nothing comes down close by somebody without being for them
  if (!hit && at >= 0) { st[LS.aim] = at + 1; st[LS.next] = T(LAMP.picks); return; }
  const [x, y] = hit ? [b.x[i], b.y[i]] : byStore(w, spot(w, n > 0, st[LS.bolts]));
  st[LS.bolts]++; st[LS.age] = 1; st[LS.aim] = 0; st[LS.struck] = hit ? i + 1 : 0;
  w.lamp!.at[0] = x; w.lamp!.at[1] = y;
  st[LS.threw] = hit && shock(w, i, false) ? 1 : 0;
  st[LS.next] = Math.round(T(LAMP.every) / (1 + LAMP.more * Math.max(0, n - 1)));
}
/** Where the nth comes down with nobody to strike; in the sea while somebody is on the rock. */
function spot(w: World, sea: boolean, n: number): At {
  for (let k = 0; ; k++) { const at = LAMP.spots[(n * 5 + k) % LAMP.spots.length]; if (!sea || k >= LAMP.spots.length || !inLampReach(w, ...byStore(w, at))) return at; }
}

/** Before anybody has been on the rock, the waves' clock runs up to half as fast again, or as slow, so that one comes over it as the first of them steps ashore. Ticks for this one. */
function haste(w: World): number {
  const [ox, oy] = byStore(w, [0, 0]), b = w.bodies, st = w.lamp!.state;
  if (st[LS.met] || st[LS.phase] !== LAMP_PHASE.wild || w.clock[0] % 2) return 1;
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) { const x = b.x[s] - ox, y = b.y[s] - oy; if (isWizard(w, s) && x > ASHORE && x < BAY.land[1][0] && y > 40 && y < 68) d = Math.min(d, x - ASHORE); }
  if (d === Infinity) return 1;
  const over = inlandAt(w, ...byStore(w, FIRST), STORM_EDGES.saddle);
  if (!over) return 1;
  const every = waveEvery(), comes = (((over.edge - waveCrest(w)) / WAVE.pace) * T(1)) % every, off = (((comes + T(0.4) - (d / 3.5) * T(1)) % every) + every * 1.5) % every - every / 2;
  return off > T(0.15) ? 2 : off < -T(0.15) ? 0 : 1;
}

/** Would Water put it out now: wild, and the store calm? */
export const douses = (w: World): boolean => lampWild(w) && harborPhase(w) >= ICE_PHASE.store;
/** Water or Fire has reached its crystal. Water only counts once the store is calm: until then nobody can get back over the sea. */
export function touchLamp(w: World, el: number): void {
  const st = w.lamp?.state;
  if (!st || !lampWild(w)) return;
  if (el === EL.water && douses(w)) { st[LS.phase] = LAMP_PHASE.flash; st[LS.t] = 0; st[LS.aim] = st[LS.flare] = st[LS.falter] = 0; }
  else if (!st[LS.flare]) st[LS.flare] = T(LAMP.flares);
}
/** Where its crystal hangs, in the world. */
export function lampAt(w: World): [number, number] { const { x, y } = iceSite(w).core!; return [x, y]; }
/** Is wizard i near enough to its crystal for X? */
export const atLamp = (w: World, i: number): boolean => { const [x, y] = lampAt(w); return len(w.bodies.x[i] - x, w.bodies.y[i] - y) <= LAMP.reach; };

/** It burns evenly again, and Lightning is everybody's. The downed get up with it. */
function mend(w: World): void {
  const st = w.lamp!.state, [x, y] = lampAt(w);
  st[LS.phase] = LAMP_PHASE.mended; st[LS.t] = 0;
  tellMended(w, x, y, EL.lightning);
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && w.bodies.downed[s]) getUp(w, s, 0.5);
  grantRoute(w, EL.lightning, ROUTE.lightning);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x, y, amount: 1, look: EL.lightning, ev: EV.infuse, text: 'lightning' });
}
const canMend = (w: World, i: number): boolean => { const b = w.bodies; return isWizard(w, i) && atLamp(w, i) && alive(w, i) && !b.downed[i] && !b.frozen[i] && !b.stun[i] && !b.down[i]; };
/** Wizard i's work at the dark crystal (mending.ts). */
export function lampWork(w: World, i: number): Work | null {
  if (!w.lamp || harborPhase(w) < ICE_PHASE.store || w.lamp.state[LS.phase] !== LAMP_PHASE.dark || !canMend(w, i)) return null;
  const [x, y] = lampAt(w);
  return { x, y, el: EL.lightning, k: Math.min(1, w.lamp.state[LS.hands] / T(LAMP.hands)) };
}
/** X at the crystal, held: mends it once it is dark, and before that throws whoever tries off it. */
export function pressLamp(w: World, inputs: readonly PlayerInput[]): void {
  const lamp = w.lamp!;
  if (harborPhase(w) < ICE_PHASE.store) return;
  if (lamp.state[LS.phase] === LAMP_PHASE.dark) {
    let hands = 0;
    for (let i = 0; i < MAX_SEATS; i++) if (inputs[i] && inputs[i].buttons & BTN.use && canMend(w, i)) hands++;
    lamp.state[LS.hands] = handsOn(w, lamp.state[LS.hands], hands);
    if (lamp.state[LS.hands] >= T(LAMP.hands)) mend(w);
    return;
  }
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!inputs[i] || !(inputs[i].buttons & BTN.use) || w.seats.prevButtons[i] & BTN.use || !canMend(w, i)) continue;
    if (!lampWild(w) || w.clock[0] - lamp.hitT[i] < T(LAMP.spares)) continue;
    lamp.state[LS.flare] = T(LAMP.flares);
    shock(w, i, true);
  }
}

/** Nobody thinks of Water: now and then the spray of a wave that breaks on the rock's west side reaches the crystal, and for a moment it falters. */
function hint(w: World): void {
  const st = w.lamp!.state, [x, y] = lampAt(w), b = w.bodies;
  let near = false;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && !b.downed[s] && len(b.x[s] - x, b.y[s] - y) < LAMP.by && !inLampReach(w, b.x[s], b.y[s])) near = true;
  if (st[LS.falter]) st[LS.falter]--;
  if (near && harborPhase(w) >= ICE_PHASE.store && ++st[LS.idle] >= T(LAMP.hint)) { st[LS.falter] = T(LAMP.falters); st[LS.idle] = T(LAMP.hint - LAMP.again); }
}

/** One tick of the lighthouse, the storm and its waves. `here`: somebody is at the harbor. */
export function tickLamp(w: World, here: boolean): void {
  const st = w.lamp!.state, b = w.bodies, [x, y] = lampAt(w);
  if (here) { for (let n = haste(w); n > 0; n--) tickStorm(w); soakWaved(w); }
  if (st[LS.flare]) st[LS.flare]--;
  if (st[LS.phase] !== LAMP_PHASE.wild) {
    if (st[LS.age]) st[LS.age]++;
    if (st[LS.t] < T(60)) st[LS.t]++;
    if (st[LS.phase] === LAMP_PHASE.flash && st[LS.t] >= T(LAMP.flash)) { st[LS.phase] = LAMP_PHASE.dark; st[LS.t] = 0; }
    return;
  }
  if (!lampWild(w)) return;
  let near = false;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && len(b.x[s] - x, b.y[s] - y) < LAMP.near) near = true;
  if (!near) return;
  tickBolts(w);
  hint(w);
}
/** Somebody has cast Lightning since it came. */
export function lateLamp(w: World): void {
  const st = w.lamp!.state;
  if (st[LS.phase] === LAMP_PHASE.mended && !st[LS.cast] && w.events.some((e) => e.kind === 'cast' && e.look === EL.lightning && e.who >= 0 && e.who < MAX_SEATS)) st[LS.cast] = 1;
}
