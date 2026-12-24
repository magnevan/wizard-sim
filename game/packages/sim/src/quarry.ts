/**
 * The opening's quarry, over the opening's rules: the haul road up from the harbor, the floor with its hammer, and the bend
 * above it. It is where Earth is learned. The Earth well that drives the hammer has too much in it, and the hammer pounds by itself:
 *
 *   BEAT   the head lies on its slab, rises, and comes down, the same on every screen. The rise is the warning. On the slab it hurts badly, and
 *          whatever is frozen breaks outright, a brute as well; round it the ground throws everybody off their feet, both sides.
 *   MET    a goblin iced fast by the burst trough stands on the slab, others beside it. The hammer waits until somebody sees it: its
 *          first blow is what shows how it goes.
 *   FIGHT  a brute on the floor, and more down the cut once he is beaten, or after a while. Any way of beating them counts.
 *   CLEAR  nobody is left but the hammer.
 *
 * X held at the well between two blows stops it, with its head in the air, and Earth comes to everybody; each blow throws whoever has hands on
 * the well off it. That can be done while they still fight. All of it sleeps until the haul road is open (harbor.ts roadIced). Places are
 * counted from the map's own markers (tools/opening-paper-map/greybox.py quarry()).
 * why: design/2026-12-24-the-quarry-on-the-haul-road, design/2026-12-24-the-quarrys-hammer
 */
import { handsOn, tellMended, type Work } from './mending';
import { ARCH } from './archetypes';
import { GEAR, STATUS, T } from './config';
import { EL, N_EL } from './elements';
import { beforeFreePlay } from './flame';
import { LOOKS, hitSoon } from './gap';
import { len } from './geom';
import { harborFought, isHarbor, putParty, roadGone, roadIced } from './harbor';
import { HIT_KIND, addKnock, applyHit, setHitKind } from './hit';
import { inBox, type Box } from './ice';
import { BTN, type PlayerInput } from './input';
import { LAMP_PHASE, LS } from './lighthouse';
import type { Mode } from './mode';
import { getUp } from './rally';
import { markerOf, type RoomDef } from './room';
import { ROUTE, grantRoute } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnEnemy } from './spawn';
import { DT, EV, KIND, MAX_BODIES, MAX_SEATS, alive, hopSafe, isApart, type Quarry, type World } from './world';

type At = readonly [number, number];

/** Where the party starts, u from the harbor's crystal: on the haul road's foot, just before where its ice lay. */
const FOOT = [-22, 4] as const;

/** Every place is u from the slab's middle. */
export const QUARRY = {
  /** s from blow to blow, that the head takes to rise, and to fall. A brute soaked and chilled by one placed rune each stays frozen for about 6 s the first time: longer than one beat, so wherever in the beat he freezes on the slab, the blow finds him. Frozen again at once he may thaw before it (STATUS.freezeTires). */
  beat: 3.2, rises: 1.5, falls: 0.2,
  /** The slab, u; its damage on a wizard and on a goblin, before any ward; and how hard it throws outward whoever lives, u/s. */
  slab: 2.5, dmg: 60, dmgFoe: 120, throws: 9,
  /** How far the ground jumps, u, and s that floors a wizard who stands on it, and a goblin. Small enough to stand clear of it and freeze who is on the slab. */
  ring: 6, floors: 0.6, floorsFoe: 1,
  /** The head, u, which nobody stands inside of while it is lower than this share of its rise, and how fast it shoulders them aside, u/s. */
  head: 1.45, low: 0.45, aside: 14,
  /** u round the well's middle that X reaches, and that a blow throws off it; and s of X that stop it. */
  reach: 4.6, hold: 1.8,
  /** s from the hammer's stop until Earth comes. */
  earth: 1.3,
  /** What all of this reaches: the floor, the haul road and the cut. Who is on the floor itself; and how near a wizard is when the first goblins are laid. */
  near: [-34, -46, 82, 40] as Box, floor: [-24, -9, 14, 26] as Box, lays: 38,
  /** s from somebody's first step on the floor until the hammer rises for them, and that the view looks at it (client view3d/quarry-look.ts); u from the slab within which a wizard's view goes; and the shares of the look that the way there ends and the way back begins at. */
  shows: 0.9, look: 5, sees: 32, there: 0.17, back: 0.76,
  /** Where they stand as you come: the iced one, the one beside the slab, the brutes, and the other goblins. */
  iced: [1.75, 0.75] as At, beside: [-3.6, 2.2] as At, brutes: [[8, 5], [-15.5, 9]] as readonly At[], others: [[5.4, 6.6], [-6.5, 7], [10.5, 4], [-12, 8]] as readonly At[],
  /** The second lot: where they come from up the cut, the floor in front of it that they walk to first, and how much faster than their own pace they come down. */
  from: [-20, -16] as At, to: [-16.8, 3] as At, hurry: 2.2,
  /** s after the first blow that the second lot sets out at the latest; as soon as the first brutes are down otherwise, this long after. */
  second: 30, then: 1.5,
  /** Goblins in the first lot and in the second, for one wizard, and more for each one past the first. */
  goblins: [1, 1], also: [2, 1],
  /** s with everyone down before they are up again. */
  retry: 2.5,
} as const;

export const QUARRY_PHASE = { asleep: 0, met: 1, fight: 2, clear: 3 } as const;
/** w.quarry.state slots. */
export const QS = {
  phase: 0,
  /** Ticks since the last blow, and blows so far. While it waits for somebody to see it the head stays down. */
  beat: 1, blows: 2,
  /** Ticks since somebody first stepped on the floor (0: nobody has). */
  seen: 3,
  /** Ticks of X at the well since the last blow, and ticks since that stopped it (0: it hasn't). */
  hold: 4, mend: 5,
  /** Ticks into the fight, or since it was won; the tick of it that the second lot sets out at (0: not settled yet); and whether it has. */
  since: 6, next: 7, second: 8,
  /** Ticks everybody has been down; and 1 once somebody has cast Earth since it came. */
  down: 9, cast: 10,
  /** How high the head was as it stopped, in thousandths. */
  lift: 11,
  /** Ticks into the view's look at the hammer (0: it hasn't gone). */
  look: 12,
} as const;
/** w.quarry.tag: what a body is there. */
export const QTAG = { none: 0, waits: 1, iced: 2, comes: 3, fights: 4 } as const;

export const newQuarry = (): Quarry => ({ state: new Int32Array(13), tag: new Uint8Array(MAX_BODIES) });

export const hasQuarry = (def: RoomDef): boolean => !!(markerOf(def, 'anvil') && markerOf(def, 'earth-well'));
/** A place counted from the slab's middle, in the world. */
export function bySlab(w: World, [x, y]: At): [number, number] { const o = markerOf(w.def, 'anvil')!; return [o.x + x, o.y + y]; }
export const quarryPhase = (w: World): number => (w.quarry ? w.quarry.state[QS.phase] : QUARRY_PHASE.asleep);
/** Is the hammer stopped for good? */
export const hammerStopped = (w: World): boolean => !!w.quarry && w.quarry.state[QS.mend] > 0;

/** As it stands long after it was won: its goblins gone, the hammer still, Earth given and cast. */
export function hammerDone(w: World): void {
  if (!w.quarry) return;
  const st = w.quarry.state;
  st[QS.phase] = QUARRY_PHASE.clear; st[QS.seen] = st[QS.look] = st[QS.mend] = T(60); st[QS.blows] = st[QS.cast] = 1; st[QS.lift] = 1000;
  grantRoute(w, EL.earth, ROUTE.earth);
}

const smooth = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };
/** How high the head is t ticks after a blow: 0 on the slab, 1 at its highest. */
export function liftAt(t: number): number {
  const beat = T(QUARRY.beat), falls = T(QUARRY.falls), up = beat - falls - T(QUARRY.rises);
  if (t >= beat - falls) { const k = Math.min(1, (t - beat + falls) / falls); return 1 - k * k; }
  return smooth((t - up) / T(QUARRY.rises));
}
/** How high the hammer's head is now, 0 to 1; `alpha`: the share of a tick since the last. Once stopped it rises the rest of the way and stays. */
export function hammerLift(w: World, alpha = 0): number {
  const st = w.quarry?.state;
  if (!st) return 0;
  if (!st[QS.mend]) return liftAt(st[QS.beat] + (beating(w) ? alpha : 0));
  const from = st[QS.lift] / 1000;
  return from + (1 - from) * smooth((st[QS.mend] + alpha) / T(QUARRY.earth));
}
/** Is it pounding: awake, seen, somebody near, and not stopped? */
export function beating(w: World): boolean {
  const st = w.quarry?.state;
  return !!st && !st[QS.mend] && st[QS.phase] !== QUARRY_PHASE.asleep && st[QS.seen] > 0 && anyIn(w, QUARRY.near);
}
/** The first sight of the hammer, once: how far along the look at it is, 0..1, or undefined while there is none. */
export function hammerLook(w: World): number | undefined {
  const t = w.quarry?.state[QS.look] ?? 0;
  return t && t < T(QUARRY.look) ? t / T(QUARRY.look) : undefined;
}

const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;
const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };
/** Is a wizard in `box`? */
function anyIn(w: World, box: Box): boolean {
  const [ox, oy] = bySlab(w, [0, 0]);
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && inBox(box, w.bodies.x[s] - ox, w.bodies.y[s] - oy)) return true;
  return false;
}
/** Is wizard i in the quarry, from the haul road to the cut? */
export function inQuarry(w: World, i: number): boolean { if (!w.quarry) return false; const [ox, oy] = bySlab(w, [0, 0]); return inBox(QUARRY.near, w.bodies.x[i] - ox, w.bodies.y[i] - oy); }
/** Is it being fought: the downed and starting over are its business then, not the battery's? */
export const quarryFought = (w: World): boolean => !!w.quarry && (quarryPhase(w) === QUARRY_PHASE.met || quarryPhase(w) === QUARRY_PHASE.fight) && w.quarry.state[QS.seen] > 0 && anyIn(w, QUARRY.near);

const ours = (w: World, i: number): boolean => w.quarry!.tag[i] > 0 && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
const left = (w: World, brutes = false): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && (!brutes || w.bodies.arch[i] === ARCH.brute)) n++; return n; };

function put(w: World, arch: number, at: At, tag: number, speed = 1): number {
  const i = spawnEnemy(w, arch, ...bySlab(w, at), { speed, face: 0.25 });
  if (i >= 0) w.quarry!.tag[i] = tag;
  return i;
}
/** Brutes in the first lot: one for one or two wizards, two for more. In both together, as many as there are wizards, and at least two. */
const firstBrutes = (n: number): number => (n > 2 ? 2 : 1);
/** The first lot at their places. */
function lay(w: World): void {
  const st = w.quarry!.state, n = party(w), b = w.bodies;
  st[QS.phase] = QUARRY_PHASE.met; st[QS.since] = st[QS.next] = st[QS.second] = st[QS.hold] = 0;
  const pounds = !st[QS.mend], iced = put(w, ARCH.swarmer, QUARRY.iced, pounds ? QTAG.iced : QTAG.waits);   // (with the hammer stopped nothing would ever break him)
  if (iced >= 0 && pounds) { b.frozen[iced] = T(1); b.chill[iced] = 1; }
  put(w, ARCH.swarmer, QUARRY.beside, QTAG.waits);
  for (let k = 0; k < firstBrutes(n); k++) put(w, ARCH.brute, QUARRY.brutes[k], QTAG.waits);
  for (let k = 0; k < QUARRY.goblins[0] + QUARRY.goblins[1] * (n - 1); k++) put(w, ARCH.swarmer, QUARRY.others[k], QTAG.waits);
}
/** The second lot sets out down the cut. */
function send(w: World): void {
  const n = party(w), [x, y] = QUARRY.from, brutes = Math.max(2, n) - firstBrutes(n);
  w.quarry!.state[QS.second] = 1;
  for (let k = 0; k < brutes; k++) put(w, ARCH.brute, [x - 1.2 + (k % 2) * 2.4, y - Math.floor(k / 2) * 2.6], QTAG.comes, QUARRY.hurry);
  for (let k = 0; k < QUARRY.also[0] + QUARRY.also[1] * (n - 1); k++) put(w, ARCH.swarmer, [x - 1.8 + (k % 4) * 1.2, y + 2.4 + Math.floor(k / 4) * 1.2], QTAG.comes);
}

/** Does body i stand on the slab: a wizard half on it at least, a goblin with any of it, so that whoever you froze at its rim breaks too. */
export function onSlab(w: World, i: number): boolean { const [x, y] = bySlab(w, [0, 0]), b = w.bodies; return len(b.x[i] - x, b.y[i] - y) <= QUARRY.slab + b.r[i] * (b.kind[i] === KIND.enemy ? 1 : 0.5); }
const EARTH = (() => { const c = new Uint8Array(N_EL); c[EL.earth - 1] = 1; return c; })();
/** The head comes down. */
function blow(w: World): void {
  const b = w.bodies, st = w.quarry!.state, [ax, ay] = bySlab(w, [0, 0]), well = markerOf(w.def, 'earth-well')!;
  st[QS.beat] = 0; st[QS.blows]++; st[QS.hold] = 0;
  setHitKind(HIT_KIND.burst);
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || (i < MAX_SEATS && b.downed[i]) || hopSafe(w, i) || isApart(w, i)) continue;
    const dx = b.x[i] - ax, dy = b.y[i] - ay, d = len(dx, dy), ux = d > 1e-6 ? dx / d : 0, uy = d > 1e-6 ? dy / d : 1, foe = b.kind[i] === KIND.enemy;
    if (onSlab(w, i)) {
      const iced = b.frozen[i] > 0, hurt = applyHit(w, i, EARTH, 0, { scale: (foe ? QUARRY.dmgFoe : iced ? QUARRY.dmg / STATUS.shatterMult : QUARRY.dmg) / GEAR.earth, heal: false, scald: false, freeze: false, source: -1, dirX: ux, dirY: uy, push: 0, down: false });
      if (iced && foe) b.hp[i] = Math.min(b.hp[i], 0);
      w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: hurt, look: EL.earth });
      addKnock(w, i, ux, uy, QUARRY.throws);
    } else if (d > QUARRY.ring + b.r[i] && !(i < MAX_SEATS && len(b.x[i] - well.x, b.y[i] - well.y) <= QUARRY.reach)) continue;
    if (!b.frozen[i]) b.down[i] = Math.max(b.down[i], T(foe ? QUARRY.floorsFoe : QUARRY.floors));
  }
  setHitKind(HIT_KIND.other);
}
/** Nobody stands inside the head while it is down: it shoulders them aside. The frozen stay where they are. */
function shoulder(w: World): void {
  const b = w.bodies, [ax, ay] = bySlab(w, [0, 0]);
  if (hammerLift(w) >= QUARRY.low) return;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || b.frozen[i] || hopSafe(w, i)) continue;
    const dx = b.x[i] - ax, dy = b.y[i] - ay, d = len(dx, dy), out = QUARRY.head + b.r[i] - d;
    if (out <= 0) continue;
    const go = Math.min(out, QUARRY.aside * DT);
    b.x[i] += (d > 1e-6 ? dx / d : 0) * go; b.y[i] += (d > 1e-6 ? dy / d : 1) * go;
  }
}

/** Is wizard i near enough to the well for X? */
export function atEarthWell(w: World, i: number): boolean { const at = markerOf(w.def, 'earth-well'); return !!at && len(w.bodies.x[i] - at.x, w.bodies.y[i] - at.y) <= QUARRY.reach; }
const canHold = (w: World, i: number): boolean => { const b = w.bodies; return alive(w, i) && !b.downed[i] && !b.frozen[i] && !b.stun[i] && !b.down[i]; };
/** X held at the well: s of it between two blows stop the hammer. */
function press(w: World, inputs: readonly PlayerInput[]): void {
  const st = w.quarry!.state;
  if (!beating(w) || !st[QS.blows]) return;
  let hands = 0;
  for (let i = 0; i < MAX_SEATS; i++) if (inputs[i] && isWizard(w, i) && inputs[i].buttons & BTN.use && atEarthWell(w, i) && canHold(w, i)) hands++;
  st[QS.hold] = handsOn(w, st[QS.hold], hands);
  if (st[QS.hold] < T(QUARRY.hold)) return;
  st[QS.lift] = Math.round(hammerLift(w) * 1000); st[QS.mend] = 1; st[QS.hold] = 0;
  const { x, y } = markerOf(w.def, 'earth-well')!;
  tellMended(w, x, y, EL.earth);
  raise(w);
}
/** Wizard i's work at the well (mending.ts). */
export function quarryWork(w: World, i: number): Work | null {
  if (!w.quarry || !beating(w) || !w.quarry.state[QS.blows] || !isWizard(w, i) || !atEarthWell(w, i) || !canHold(w, i)) return null;
  const { x, y } = markerOf(w.def, 'earth-well')!;
  return { x, y, el: EL.earth, k: Math.min(1, w.quarry.state[QS.hold] / T(QUARRY.hold)) };
}
/** What is won gets the downed up. */
function raise(w: World): void {
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && w.bodies.downed[s]) getUp(w, s, 0.5);
  forgetFalls(w);
}
/** Earth comes to everybody. */
function takeEarth(w: World): void {
  const { x, y } = markerOf(w.def, 'earth-well')!;
  grantRoute(w, EL.earth, ROUTE.earth);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x, y, amount: 1, look: EL.earth, ev: EV.infuse, text: 'earth' });
}

/** Everybody was down: from the head of the haul road again, with the first lot at their places. */
function again(w: World): void {
  const b = w.bodies, st = w.quarry!.state, { x, y } = markerOf(w.def, 'quarry-mouth')!, [ox, oy] = bySlab(w, [0, 0]);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) b.kind[i] = KIND.none;
  setParty(w, [x - ox + 2, y - oy]);
  lay(w);
  st[QS.beat] = T(QUARRY.beat - QUARRY.rises - QUARRY.falls);   // (at rest, about to rise: no blow has just come down)
}
/** Everybody back on their feet at `at`, two by two. */
function setParty(w: World, at: At): void {
  const b = w.bodies, [x, y] = bySlab(w, at);
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s)) continue;
    b.x[s] = x + (s >> 1) * 1.4; b.y[s] = y - 0.7 + (s & 1) * 1.4; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0;
    getUp(w, s, 1);
    b.wet[s] = b.soak[s] = 0;
  }
  forgetFalls(w);
}

/** They are after you: as the first blow falls, or as soon as one of them is hurt. */
function wake(w: World): void {
  const st = w.quarry!.state;
  st[QS.phase] = QUARRY_PHASE.fight; st[QS.since] = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.quarry!.tag[i] === QTAG.waits) w.quarry!.tag[i] = QTAG.fights;
}

/** The hammer starts: for the first who steps on the floor, or who picks the fight from outside it. */
function see(w: World): void { const st = w.quarry!.state; st[QS.seen] = 1; st[QS.beat] = T(QUARRY.beat - QUARRY.rises - QUARRY.falls) - T(QUARRY.shows); }

/** The view goes to it once, as it is first seen or in the first gap after that (gap.ts), and is on its way back before anybody is hit. */
function lookAt(w: World): void {
  const st = w.quarry!.state, [x, y] = bySlab(w, [0, 0]), all = T(QUARRY.look), back = Math.round(all * QUARRY.back);
  if (!st[QS.look]) { if (st[QS.seen] && st[QS.seen] <= T(LOOKS.waits) && !st[QS.mend] && !hitSoon(w, x, y, QUARRY.sees)) st[QS.look] = 1; return; }
  if (st[QS.look] >= all) return;
  st[QS.look]++;
  if (st[QS.look] > all * QUARRY.there && st[QS.look] < back && hitSoon(w, x, y, QUARRY.sees, all * (1 - QUARRY.back) / T(1))) st[QS.look] = back;
}

/** One tick of the hammer and its fight. */
function tickQuarry(w: World): void {
  const st = w.quarry!.state, b = w.bodies, tag = w.quarry!.tag;
  if (st[QS.mend]) {
    if (st[QS.mend] < T(60)) st[QS.mend]++;
    if (st[QS.mend] === T(QUARRY.earth)) takeEarth(w);
  }
  if (!anyIn(w, QUARRY.near)) return; // (left alone it waits as it is)
  if (st[QS.phase] === QUARRY_PHASE.asleep) {
    if (roadIced(w)) return;
    const [ox, oy] = bySlab(w, [0, 0]);
    let near = false;
    for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && len(b.x[s] - ox, b.y[s] - oy) < QUARRY.lays) near = true;
    if (near) lay(w);
    return;
  }
  if (st[QS.seen]) { if (st[QS.seen] < T(60)) st[QS.seen]++; }
  else if (anyIn(w, QUARRY.floor)) see(w);
  lookAt(w);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!ours(w, i)) continue;
    // the ice on the first one holds until the hammer has had it, or until he is off the slab
    if (tag[i] === QTAG.iced && b.frozen[i] && onSlab(w, i)) { b.frozen[i] = Math.max(b.frozen[i], T(1)); b.iced[i] = 0; }
    else if (tag[i] === QTAG.iced && !b.frozen[i]) tag[i] = st[QS.phase] === QUARRY_PHASE.met ? QTAG.waits : QTAG.fights;
    if ((tag[i] === QTAG.waits || tag[i] === QTAG.iced) && b.lastHit[i] > 0 && st[QS.phase] === QUARRY_PHASE.met) { wake(w); if (!st[QS.seen]) see(w); }
    if (tag[i] === QTAG.comes) { const [x, y] = bySlab(w, QUARRY.to); if (len(b.x[i] - x, b.y[i] - y) < 3 || b.lastHit[i] > 0) { tag[i] = QTAG.fights; b.speedMult[i] = 1; } }
  }
  if (beating(w) && ++st[QS.beat] >= T(QUARRY.beat)) { blow(w); if (st[QS.phase] === QUARRY_PHASE.met) wake(w); }
  if (st[QS.phase] === QUARRY_PHASE.met || st[QS.phase] === QUARRY_PHASE.fight) {
    if (quarryFought(w) && !harborFought(w)) tickSink(w);   // (friends still at the harbor's fight: it counts for everybody)
    st[QS.down] = quarryFought(w) && allDown(w) ? st[QS.down] + 1 : 0;
    if (st[QS.down] >= T(QUARRY.retry)) { st[QS.down] = 0; again(w); return; }
  }
  if (st[QS.phase] === QUARRY_PHASE.met) { if (st[QS.mend]) wake(w); return; }
  if (st[QS.since] < T(600)) st[QS.since]++;
  if (st[QS.phase] !== QUARRY_PHASE.fight) return;
  if (!st[QS.second]) {
    if (!st[QS.next]) st[QS.next] = T(QUARRY.second);
    if (!left(w, true)) st[QS.next] = Math.min(st[QS.next], st[QS.since] + T(QUARRY.then));
    if (st[QS.since] >= st[QS.next]) send(w);
  } else if (!left(w)) { raise(w); st[QS.phase] = QUARRY_PHASE.clear; st[QS.since] = 0; }
}

/** Where one of its goblins stands that isn't after anybody yet. */
function rest(w: World, i: number): [number, number] | undefined {
  const tag = w.quarry!.tag[i];
  if (!tag || !ours(w, i)) return undefined;
  if (tag === QTAG.comes) return bySlab(w, QUARRY.to);
  return tag === QTAG.waits || tag === QTAG.iced || !anyIn(w, QUARRY.near) ? [w.bodies.x[i], w.bodies.y[i]] : undefined;
}

/** A world with the quarry among its places, over that world's own rules. */
export function withQuarry(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (isHarbor(w) && hasQuarry(w.def)) w.quarry = newQuarry(); },
    press: (w, inputs) => { m.press?.(w, inputs); if (w.quarry) press(w, inputs); },
    director: (w) => { m.director(w); if (w.quarry) tickQuarry(w); },
    late: (w) => {
      m.late?.(w);
      if (!w.quarry) return;
      const st = w.quarry.state;
      if (st[QS.mend] >= T(QUARRY.earth) && !st[QS.cast] && w.events.some((e) => e.kind === 'cast' && e.look === EL.earth && e.who >= 0 && e.who < MAX_SEATS)) st[QS.cast] = 1;
      if (anyIn(w, QUARRY.near)) shoulder(w);
    },
    enemies: { ...m.enemies, restAt: (w, i) => (w.quarry ? rest(w, i) : undefined) ?? m.enemies?.restAt?.(w, i) },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.quarry ? [w.quarry] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.quarry) w.quarry.tag[i] = 0; },
    checkpoints: beforeFreePlay(m.checkpoints ?? [], { id: 'quarry', name: 'The quarry: the haul road up from the harbor', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'lighthouse')?.apply(w);
      if (!isHarbor(w)) return;
      const lamp = w.lamp!.state;
      lamp[LS.phase] = LAMP_PHASE.mended; lamp[LS.t] = T(60); lamp[LS.cast] = 1; // (long since: the sea has eased)
      grantRoute(w, EL.lightning, ROUTE.lightning);
      roadGone(w);
      putParty(w, FOOT);
    } }),
  };
}
