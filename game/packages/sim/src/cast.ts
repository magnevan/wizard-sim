/**
 * Per-player casting: the rune economy, the element queue and the cast state machine.
 *
 * Shield and Sigil are casting styles, not runes: they take a queue slot and cost nothing to press, and the cast pays in
 * Concentration (Shield; structures.ts) or a Binding (Sigil).
 * Runes: pressing an element reserves one rune of it, or queues it unpaid if you have none. A cast spends what
 * the queue reserved, and goes without the unpaid ones if it has one of each element; clearing the queue, or an element cancelling another, gives the runes back.
 * Pools regenerate slowly; Opening (Sigil + Arcane on yourself) speeds that up while it lasts.
 *
 * Rhythm: idle -> windup -> (charge | channel) -> recovery -> idle. Wind-up grows with the
 * spell's size, not with how hard its keys are to type. A stun breaks wind-up, charge and
 * channel. Channels are free for their natural duration, then every rune in the spell costs
 * upkeep from its own pool (Ice from Water's and Cold's); they end when you let go or any of
 * those pools runs dry.
 *
 * Buttons: Force (press; hold to charge or channel), Area (Place at the cursor on release, drag while
 * holding = drawn Place), Self (with Shift, held: the weather, holdSky), Weapon (with runes: the burst on release, a ring aimed at yourself; onYou).
 */
import { rules, type Cast, type Element } from '@wizard-sim/rules';
import { compile, WALL, type SpellSpec } from './compile';
import { ARMS, CASTING, FRONT, CHARGE, LOADOUT, OPENING, RHYTHM, SHAPES, SHIELD, STRUCT, T, WEATHER } from './config';
import { EL, KEYED_EL, N_EL, PARTS, countsOf, elementName, poolCost, queueFromCounts } from './elements';
import { ARCH, ARCHETYPES } from './archetypes';
import { channelTick, chargeShare, fireSpell, blinkLands, freeSpot, ringReach, type FireExtra } from './effects';
import { openReach, openers } from './auras';
import { fighting, foe } from './fighting';
import { ALLY_PICK, STRUCTURE_SHAPES, bindingBack, bindingComing, castStructure, dismissAt, dismissBinding, dismissBuff, dismissShieldAt, dismissWard, hasteOf, fullMask, freeBindings, needsBinding, poolCap, queuedOf, recallOldest, spendMote, weaponSwing } from './structures';
import { len } from './geom';
import { behindShield, guardDown, guardRelease, paidShield, twoHanded } from './guards';
import { indoorsClip } from './indoors';
import { JEWELS, blinkOff, dimmed, dimming, fromJar, jarOpen, jarSpent, jewelled, settledConc, standing, wears } from './worn';
import { tickTide, turnTide } from './tide';
import { AIM_UNIT, BIND_CLICK, BTN, BUFF_CLICK, CAMP_PRESS, MERCHANT_CLICK, TIDE_CLICK, WARD_CLICK, wardClickKind, type PlayerInput } from './input';
import { tickBuying } from './merchant';
import { castTires } from './tired';
import { TAP, blowSnap, channelsSpecial, heavy, heavyCharge, holdTick, retreat, special, specialTick, stagedCharge, armBlow, chainEnds, chainOn, chainWanes, strike, strikeRecovery, strikeStartup, stepIn, stepOn, steppingIn, sweepEnd, sweepSlice, sweepSpin } from './hands';
import { atan2Turns } from './trig';
import { chooseElement, echoChannel, echoLater } from './survive';
import { callSky, freeSky, makesSky, runesPace } from './weather';
import { onFixture, possessed, possession } from './possess';
import { clipRay } from './walls';
import { blinkedIn, carries, tickGlass } from './gear';
import { AIM_AT, BLOW_SWEEP, BLOW_SWEPT, CAST_ID, CHEAT, EV, KIND, MAX_SEATS, PHASE, QUEUE_MAX, WARD, alive, anyRunes, concMax, fightsBeside, holdsKing, mendable, wearPlace, regenOf, runeFeed, runeMax, runeRate, trialArm, type World, firstFoe } from './world';

/** Do these runes go through a weapon led by `arm`? Its own element has to be left after combinations (FRONT.any: any will do; FRONT.infuse: none, since the blade has its own). Life lends resistance, Shield and Sigil keep their casts. */
export const armMatches = (arm: number, q: readonly Element[]): boolean =>
  q.length > 0 && !FRONT.infuse && (!!anyRunes() || q.includes(elementName(arm))) && !q.some(el => el === 'life' || el === 'shield' || el === 'sigil');

/** The rules' cast for each CAST_ID (index 0, no cast, reads as Force). */
export const CASTS: readonly Cast[] = ['force', 'force', 'area', 'place', 'self', 'conjure'];

export function queueOf(w: World, i: number, cast = false): Element[] {
  const s = w.seats, q = cast ? s.castQueue : s.queue, n = cast ? s.castLen[i] : s.queueLen[i];
  const out: Element[] = [];
  for (let k = 0; k < n; k++) out.push(elementName(q[i * QUEUE_MAX + k]));
  return out;
}

export function setQueue(w: World, i: number, q: readonly Element[]): void {
  const s = w.seats;
  s.queue.fill(0, i * QUEUE_MAX, (i + 1) * QUEUE_MAX);
  for (let k = 0; k < q.length; k++) s.queue[i * QUEUE_MAX + k] = rules.ALL.indexOf(q[k]) + 1;
  s.queueLen[i] = q.length;
}

const rune = (w: World, i: number, id: number) => i * N_EL + id - 1;

/**
 * Ghost runes: pressing an element you have less than a whole rune of queues it unpaid, a
 * ghost. s.owe holds, per queue slot, what it still owes: bit 1 its element (Ice: its Water), bit 2 Ice's Cold. While anything
 * is owed, all your regen goes to it (world.ts runeRate), and a part is paid the moment its pool has a whole rune. A cast
 * goes with what is paid once that makes the same spell (loaded, below), and is refused until then, or waits while Force is held: no pool ever goes below zero.
 */
const OWE_A = 1, OWE_B = 2;
/** The rune ids a queue slot is made of, with the owe bit for each: a combined rune's first part (bit 1) and second (bit 2). */
const parts = (el: Element): [number, number][] => (PARTS[EL[el]].length ? [[PARTS[EL[el]][0], OWE_A], [PARTS[EL[el]][1], OWE_B]] : [[EL[el], OWE_A]]);

/** Gives back the paid runes a queue element was made of (Ice: a Water and a Cold), not what it still owed. */
function refund(w: World, i: number, el: Element, owe = 0): void {
  for (const [id, bit] of parts(el)) if (!(owe & bit) && !isStyle(id)) w.seats.runes[rune(w, i, id)] += 1;
}

/** Shield and Sigil: styles with no rune to spend or refund. */
const isStyle = (id: number): boolean => id === EL.shield || id === EL.sigil;

const oweAt = (w: World, i: number, k: number): number => w.seats.owe[i * QUEUE_MAX + k];

/** Seat `i`'s bottle is shut again: what it holds leaves the queue, and none of it is spent. */
export function shutJar(w: World, i: number): void { setQueue(w, i, []); w.seats.owe.fill(0, i * QUEUE_MAX, (i + 1) * QUEUE_MAX); w.items!.open[i] = 0; }

/** The queue's places `gone` leave it, with the runes that paid for them (they went into the bottle). */
export function leaveQueue(w: World, i: number, gone: readonly number[]): void {
  const counts = Array.from({ length: N_EL }, () => 0);
  queueOf(w, i).forEach((el, k) => { if (gone.includes(k)) counts[EL[el] - 1]++; });
  const left = queueOf(w, i).map((el, k) => ({ el, owe: oweAt(w, i, k) })).filter((_, k) => !gone.includes(k));
  setQueue(w, i, left.map((x) => x.el));
  for (let k = 0; k < QUEUE_MAX; k++) w.seats.owe[i * QUEUE_MAX + k] = left[k]?.owe ?? 0;
  spendJewels(w, i, { counts: Uint8Array.from(counts) });
}

function refundQueue(w: World, i: number): void {
  if (jarOpen(w, i)) { shutJar(w, i); return; }
  for (let k = 0; k < w.seats.queueLen[i]; k++) refund(w, i, elementName(w.seats.queue[i * QUEUE_MAX + k]), oweAt(w, i, k));
  setQueue(w, i, []);
  w.seats.owe.fill(0, i * QUEUE_MAX, (i + 1) * QUEUE_MAX);
}

/** Does seat i hold a weapon that holds a Binding? The next one it conjures takes that Binding over at once. why: design/2026-12-22-weapon-swap-takes-its-binding */
const swaps = (w: World, i: number): boolean => !!w.seats.weapon[i] && !trialArm(w, i);

/** Can seat i cast Sigil now: with a Binding free, also for what holds none (a light, runes into a carried weapon), or to swap a weapon that holds one. why: design/2027-01-02-sigil-needs-a-free-binding */
export const sigilReady = (w: World, i: number): boolean => freeBindings(w, i) >= 1 || swaps(w, i);

/** Is a Sigil of seat i's waiting for a Binding that is cooling down? It can be queued, and cast once the Binding is back. why: design/2026-12-27-sigil-queues-while-it-comes-back */
export const sigilWaits = (w: World, i: number): boolean => !sigilReady(w, i) && bindingComing(w, i);

/**
 * Can one more rune of `id` be queued, paid or a ghost? Only while the queue holds fewer of it, ghosts included, than its pool
 * could ever hold (its max; Sigil's less what devices bind), so neither a ghost nor a rune that came back behind the queue in
 * a fight (structures.ts poolCap) makes a spell deeper than its pool (no cheating rune capacity).
 */
function queueable(w: World, i: number, id: number): boolean {
  const s = w.seats;
  let held = 0;
  for (let k = 0; k < s.queueLen[i]; k++) for (const [p] of parts(elementName(s.queue[i * QUEUE_MAX + k]))) if (p === id) held++;
  const room = id === EL.sigil ? freeBindings(w, i) : runeMax(w, i, id); // a locked element (max 0) has none
  return room - held >= 1;
}

function pressElement(w: World, i: number, id: number): void {
  if (id < 1 || id > KEYED_EL) return; // only keyed elements are pressed (Ice is made in the queue)
  if (jarOpen(w, i)) shutJar(w, i); // (a spell of your own runes instead)
  const s = w.seats, b = w.bodies, tick = w.clock[0];
  const before = queueOf(w, i), owes = before.map((_, k) => oweAt(w, i, k));
  const { queue, event, kind } = rules.addElement(before, elementName(id));
  const cancels = kind === 'cancel'; // a cancel costs nothing, so it needs no rune
  const ghost = !cancels && !isStyle(id) && s.runes[rune(w, i, id)] < 1;
  // With no free Binding, two Sigil presses close together are the double-tap, whatever the first one did.
  const bound = id === EL.sigil && freeBindings(w, i) < 1;
  const quick = bound && s.drySigil[i] > 0 && tick + 1 - s.drySigil[i] <= T(RHYTHM.dryTap);
  // Sigil with no free Binding, none coming back and no weapon that holds one to swap (or no room in the queue): two such presses close together are the double-tap. Over a creation of yours it's
  // dismissed; over nothing, your oldest is recalled. (Shield always queues: its Concentration is checked when it's cast.)
  if ((!cancels && !isStyle(id) && !queueable(w, i, id)) || (!cancels && bound && (quick || kind === 'full' || !(sigilReady(w, i) || sigilWaits(w, i))))) {
    if (quick) {
      s.drySigil[i] = 0;
      if (!dismissAt(w, i, b.x[i] + s.aimX[i], b.y[i] + s.aimY[i])) recallOldest(w, i);
      return;
    }
    if (id === EL.sigil) s.drySigil[i] = tick + 1;
    w.events.push({ tick, kind: 'dry', who: i, x: b.x[i], y: b.y[i], look: id });
    return;
  }
  let next = owes;
  if (cancels) {
    // A cancel: the cancelled element's paid runes come back, and the new one is never spent.
    let k = before.findIndex((e, j) => queue[j] !== e);
    if (k < 0) k = before.length - 1;
    const gone = before[k];
    refund(w, i, gone, owes[k]); // Fire melting Ice gives back its Water and Cold
    next = owes.filter((_, j) => j !== k);
    // Double-tap Sigil over one of your creations, or Shield over one of your walls (or yourself, for a ward): it's dismissed.
    if (gone === 'sigil' && id === EL.sigil) {
      // over nothing, the second of a double-tap recalls your oldest, and a first one is remembered
      const hit = dismissAt(w, i, b.x[i] + s.aimX[i], b.y[i] + s.aimY[i]);
      if (!hit && quick) recallOldest(w, i);
      s.drySigil[i] = !hit && !quick && bound ? tick + 1 : 0;
    }
    if (gone === 'shield' && id === EL.shield) dismissShieldAt(w, i, b.x[i] + s.aimX[i], b.y[i] + s.aimY[i]);
    w.events.push({ tick, kind: 'cancel', who: i, x: b.x[i], y: b.y[i], text: event ?? undefined, look: id });
  } else if (kind === 'full') {
    return; // queue full
  } else if (kind === 'combine') {
    // Water + Cold make Ice, Water + Fire Steam: the new rune is spent (or owed), and the two share one slot.
    const k = before.findIndex((e, j) => queue[j] !== e), old = owes[k] & OWE_A ? 1 : 0, now = ghost ? 1 : 0;
    if (!ghost) s.runes[rune(w, i, id)] -= 1;
    next = owes.slice();
    next[k] = EL[before[k]] === PARTS[EL[queue[k]]][0] ? old * OWE_A | now * OWE_B : now * OWE_A | old * OWE_B; // the first part is bit 1
    w.events.push({ tick, kind: 'queue', who: i, x: b.x[i], y: b.y[i], look: EL[queue[k]], text: event ?? undefined });
  } else {
    if (bound) s.drySigil[i] = tick + 1; // queued to swap the weapon, or ahead of its Binding: a quick second press is still the double-tap
    if (!ghost && !isStyle(id)) s.runes[rune(w, i, id)] -= 1;
    next = owes.concat(ghost ? OWE_A : 0);
    w.events.push({ tick, kind: 'queue', who: i, x: b.x[i], y: b.y[i], look: id, text: ghost || (id === EL.sigil && sigilWaits(w, i)) ? 'ghost' : undefined });
  }
  setQueue(w, i, queue);
  s.owe.fill(0, i * QUEUE_MAX, (i + 1) * QUEUE_MAX);
  next.forEach((o, k) => { s.owe[i * QUEUE_MAX + k] = o; });
}

/** Pays queued ghosts whose pools now hold a whole rune (each tick, after regen). */
function payGhosts(w: World, i: number): void {
  const s = w.seats;
  for (let k = 0; k < s.queueLen[i]; k++) {
    const o = oweAt(w, i, k);
    if (!o) continue;
    for (const [id, bit] of parts(elementName(s.queue[i * QUEUE_MAX + k]))) {
      if (s.owe[i * QUEUE_MAX + k] & bit && s.runes[rune(w, i, id)] >= 1) { s.runes[rune(w, i, id)] -= 1; s.owe[i * QUEUE_MAX + k] &= ~bit; }
    }
  }
}

/** What each slot of seat i's queue still owes (OWE_A, OWE_B). */
const owesOf = (w: World, i: number): Uint8Array => w.seats.owe.subarray(i * QUEUE_MAX, (i + 1) * QUEUE_MAX);

/** Does seat i's queue still owe anything (a ghost not yet paid)? */
function owing(w: World, i: number, owe = owesOf(w, i)): boolean {
  for (let k = 0; k < w.seats.queueLen[i]; k++) if (owe[k]) return true;
  return false;
}

/**
 * The queue slots seat i's paid runes fill, true or false for each: first one of every element in the queue, then the
 * rest in the order queued. A Cold paid for a second Cold goes to the Ice that has none, so counting slots isn't enough.
 */
export function paidSlots(w: World, i: number, owe = owesOf(w, i)): boolean[] {
  const q = queueOf(w, i), have = new Float64Array(N_EL + 1), filled = q.map(() => false);
  q.forEach((el, k) => { for (const [id, bit] of parts(el)) if (!(owe[k] & bit)) have[id]++; });
  const fill = (el: Element, k: number): void => {
    if (filled[k] || !parts(el).every(([id]) => have[id] >= 1)) return;
    for (const [id] of parts(el)) have[id]--;
    filled[k] = true;
  };
  q.forEach((el, k) => { if (q.indexOf(el) === k) fill(el, k); });
  q.forEach(fill);
  return filled;
}

/** Two casts that differ only in strength: the same form, shape and look, bending the same way. */
const sameSpell = (a: SpellSpec, b: SpellSpec): boolean =>
  a.shape === b.shape && a.form === b.form && a.sub === b.sub && a.look === b.look && a.mod === b.mod && a.wall === b.wall;

/** The cast whose spell a Sigil or Shield shape carries in its other runes: what a turret shoots, a glyph goes off as, a blink or a ring leaves. */
const CARRIED: Partial<Record<SpellSpec['shape'], Cast>> = { turret: 'force', orbitals: 'force', glyph: 'place', lineglyph: 'place', blink: 'area', ring: 'area' };

/**
 * What seat i's queue would cast as `cast` right now: the paid runes, once there is one of every element queued and they
 * make the same spell as the whole queue (a mix's most numerous element can bend it). Null while it takes more.
 * why: design/2026-12-26-cast-with-the-runes-you-have
 */
function loaded(w: World, i: number, cast: Cast, owe = owesOf(w, i)): Element[] | null {
  const q = queueOf(w, i);
  if (!owing(w, i, owe)) return q;
  const filled = paidSlots(w, i, owe), out = q.filter((_, k) => filled[k]);
  if (!q.every((el) => out.includes(el))) return null;
  const now = compile(out, cast), all = compile(q, cast), inner = CARRIED[all.shape];
  if (!sameSpell(now, all)) return null;
  if (!inner) return out;
  const bare = (els: Element[]): SpellSpec => compile(els.filter((el) => !isStyle(EL[el])), inner);
  return sameSpell(bare(out), bare(q)) ? out : null;
}

/** The rune seat i's cast is short of: a pool whose element has none paid, else the first one owed. */
function lacking(w: World, i: number): number {
  const q = queueOf(w, i), filled = paidSlots(w, i), slots = q.map((_, k) => k).filter((k) => oweAt(w, i, k));
  const k = slots.find((j) => !q.some((el, n) => filled[n] && el === q[j])) ?? slots[0];
  return parts(q[k]).find(([, bit]) => oweAt(w, i, k) & bit)![0];
}

/** What seat i's queued spell waits for: seconds until it can be cast every way it makes a spell (`cast`) and until nothing more is on its way (`full`), and the element that comes last before it can (`el`). */
export interface Wait { cast: number; full: number; el: number }

/**
 * How long seat i's queue still waits for runes, or for a Sigil's Binding, at the regen it has now (payGhosts and runeRate,
 * run ahead). Null when nothing is on its way.
 */
export function waitLeft(w: World, i: number): Wait | null {
  const s = w.seats, q = queueOf(w, i), owe = owesOf(w, i).slice();
  if (!s.active[i] || !q.length) return null;
  if (w.bodies.downed[i]) return null;
  // a weapon that holds a Binding can be swapped at once; anything else waits for a free one
  const sigil = q.includes('sigil') && freeBindings(w, i) < 1, bound = sigil && !swaps(w, i);
  if (bound ? !sigilWaits(w, i) : !owing(w, i) && !(sigil && bindingComing(w, i))) return null;
  const casts = CASTS.slice(1).filter((c) => compile(q, c).shape !== 'none'), goes = (): boolean => casts.every((c) => loaded(w, i, c, owe));
  const have = s.runes.slice(i * N_EL, (i + 1) * N_EL), mult = openedRegen(w, i), R = regenOf(w, i);
  let t = 0, cast = goes() ? 0 : -1, el = 0;
  while (owing(w, i, owe)) {
    const owed = new Float64Array(N_EL + 1);
    let total = 0, dt = Infinity, next = 0;
    q.forEach((e, k) => { for (const [id, bit] of parts(e)) if (owe[k] & bit) { owed[id]++; total++; } });
    const rate = (id: number): number => (R * owed[id] / total + runeFeed(w, i, id)) * mult;
    for (let id = 1; id <= KEYED_EL; id++) if (owed[id]) { const d = Math.max(0, 1 - have[id - 1]) / rate(id); if (d < dt) { dt = d; next = id; } }
    if (!next) return null; // no regen here
    for (let id = 1; id <= KEYED_EL; id++) if (owed[id]) have[id - 1] += rate(id) * dt;
    have[next - 1] = Math.max(1, have[next - 1]);
    t += dt;
    q.forEach((e, k) => { for (const [id, bit] of parts(e)) if (owe[k] & bit && have[id - 1] >= 1) { have[id - 1]--; owe[k] &= ~bit; } });
    if (cast < 0) { el = next; if (goes()) cast = t; }
  }
  if (sigil && bindingComing(w, i)) {
    const back = bindingBack(w, i) / 60;
    if (bound && back >= cast) { cast = back; el = EL.sigil; }
    t = Math.max(t, back);
  }
  return { cast, full: t, el: el || (owing(w, i) ? lacking(w, i) : EL.sigil) };
}

/** The refusal of a cast short of runes: the dull sound and the flash on the missing element's cap. */
const short = (w: World, i: number): void => { w.events.push({ tick: w.clock[0], kind: 'dry', who: i, x: w.bodies.x[i], y: w.bodies.y[i], look: lacking(w, i) }); };

/** The queue a cast button held now is shaping, for previews and charging: what would go off, or all of it while it must wait. */
export const heldQueue = (w: World, i: number, cast: Cast): Element[] => loaded(w, i, cast) ?? queueOf(w, i);

/** What a Blink costs seat i (Concentration), but for what a long one adds where it is priced by distance (blinkFar). */
export const blinkCost = (w: World, i: number): number => Math.max(0, CASTING.blinkCost - blinkOff(w, i));

/** What a Blink of `d` u costs on top of that. */
const blinkFar = (d: number): number => Math.max(0, d - CASTING.blinkNear) * CASTING.blinkPerU;

/** Ticks until seat i can Blink again (CASTING.blinkLock); 0 while a grabber has it, since a Blink is the way out of its claws. */
export const blinkLocked = (w: World, i: number): number => (w.bodies.heldBy[i] >= 0 ? 0 : Math.max(0, w.seats.noBlink[i] - w.clock[0]));
/** The same lock slows seat i's walk now (CASTING.blinkLockPace). */
export const blinkSlowed = (w: World, i: number): boolean => CASTING.blinkLockPace < 1 && blinkLocked(w, i) > 0;

/**
 * Where a Blink of seat i to its aim would have to end, if where it would land is too far to pay for or something it can't go through
 * is in the way (the trials: CASTING.blinkPerU, blinkStops); null when nothing hinders it. For who can pay for a Blink at all.
 * `need`: the Concentration it would have taken, where nothing but that hinders it.
 */
function blinkShort(w: World, i: number): { x: number; y: number; need?: number } | null {
  if (!CASTING.blinkPerU && !CASTING.blinkStops) return null;
  const b = w.bodies, x = b.x[i], y = b.y[i], [tx, ty] = blinkLands(w, i, ...target(w, i)), d = len(tx - x, ty - y);
  if (possessed(w, i) || d < 1e-6) return null;
  const dx = (tx - x) / d, dy = (ty - y) / d;
  const paid = CASTING.blinkPerU > 0 ? CASTING.blinkNear + Math.max(0, w.seats.conc[i] - blinkCost(w, i)) / CASTING.blinkPerU : Infinity;
  let far = blinkWay(w, i, x, y, dx, dy, d, CASTING.blinkStops);
  const clear = far === Infinity;
  far = Math.max(0, Math.min(far, paid));
  if (far >= d) return null;
  const [gx, gy] = freeSpot(w, i, x + dx * far, y + dy * far);
  return { x: gx, y: gy, ...(clear && { need: blinkCost(w, i) + blinkFar(d) }) };
}
/** How far seat i gets from (x, y) along the unit (dx, dy), within `d` u, before something that a Blink can't go through at `stops` (CASTING.blinkStops) is in the way; Infinity when nothing is. */
function blinkWay(w: World, i: number, x: number, y: number, dx: number, dy: number, d: number, stops: number): number {
  const b = w.bodies;
  let far = Infinity;
  if (stops >= 1) { const [at, hit] = clipRay(w, x, y, dx, dy, d, b.team[i]); if (hit !== -1) far = at - b.r[i]; }
  if (stops >= 2) for (let j = firstFoe(w); j < b.kind.length; j++) {
    if (b.kind[j] !== KIND.enemy || b.team[j] === b.team[i] || !alive(w, j) || !blinkWall(b.arch[j])) continue;
    const ax = b.x[j] - x, ay = b.y[j] - y, on = ax * dx + ay * dy;
    if (on > 0 && on < d && Math.abs(ax * dy - ay * dx) < b.r[j]) far = Math.min(far, on - b.r[j] - b.r[i]);
  }
  return far;
}
/** Is the straight way of seat i from (x, y) to (tx, ty) open, no rock, wall or big enemy on it? For who draws a Blink: with the trial off it goes through them. */
export function blinkOpen(w: World, i: number, x: number, y: number, tx: number, ty: number): boolean {
  const d = len(tx - x, ty - y);
  return d < 1e-6 || blinkWay(w, i, x, y, (tx - x) / d, (ty - y) / d, d, 2) === Infinity;
}
/** The enemies a Blink can't go through at blinkStops 2: the big ones, and who carries a shield or a wheel. */
const blinkWall = (arch: number): boolean => !!ARCHETYPES[arch].heavy || arch === ARCH.shieldbearer || arch === ARCH.wheeler;

/** The Concentration a Shield cast spends up front: Blink's lump, or a barrier or force field's (a wall of stuff is paid in a Binding instead). */
const lumpOf = (w: World, i: number, spec: SpellSpec): number => (spec.shape === 'blink' ? blinkCost(w, i) : (spec.shape === 'ring' || spec.shape === 'arcwall' || spec.shape === 'drawnwall') && (spec.wall === WALL.barrier || spec.wall === WALL.curtain) ? CASTING.barrierLump : 0);

/** The Concentration a Shield cast must be above: Blink's lump, else the reserve plus the wall's lump. */
export const concNeed = (w: World, i: number, spec: SpellSpec): number => (spec.shape === 'blink' ? blinkCost(w, i) : STRUCT.reserve + lumpOf(w, i, spec));

/**
 * The Place seat i is holding, as releasing it now would cast it, for the view's preview; `short` when it would be refused for
 * Concentration (the preview says so). Null when no Place is held, or nothing can start.
 */
export function heldPlace(w: World, i: number): { spec: SpellSpec; short: boolean } | null {
  const s = w.seats;
  if (!s.active[i] || !s.queueLen[i] || s.phase[i] !== PHASE.idle || !(s.prevButtons[i] & BTN.area)) return null;
  const cast = CASTS[onYou(w, i, CAST_ID.place)], spec = compile(heldQueue(w, i, cast), cast, { drag: s.dragged[i] === DRAG.line });
  return { spec, short: spec.form === EL.shield && s.conc[i] <= concNeed(w, i, spec) };
}

/**
 * Can seat i pay for `spec`'s style? A Shield cast needs Concentration above the reserve plus its lump (lumpOf), and a free Binding if it makes a wall of stuff,
 * stone armour or a guard; a Sigil cast that makes something new needs a free Binding, and Opening a friend needs them near. Anything else is paid in runes, already.
 */
function stylePays(w: World, i: number, spec: SpellSpec): boolean {
  if (spec.form === EL.shield) {
    const on = landsOn(w, i, spec);
    if (spec.shape === 'blink' && (blinkLocked(w, i) > 0 || blinkShort(w, i))) return false;
    return w.seats.conc[i] > concNeed(w, i, spec) && (!needsBinding(w, i, spec, on) || freeBindings(w, i) >= 1);
  }
  if (spec.form === EL.sigil) {
    // with no Binding free, a queued Sigil is only good for swapping a weapon that holds one
    if (freeBindings(w, i) < 1 && !(spec.shape === 'weapon' && swaps(w, i))) return false;
    if (noRunesToOpen(w, i, spec) || tooFarToOpen(w, i, spec)) return false;
    return !needsBinding(w, i, spec) || freeBindings(w, i) >= 1;
  }
  return true;
}

/** Is this an Opening for somebody with no runes to open: a soldier who fights beside you? */
const noRunesToOpen = (w: World, i: number, spec: SpellSpec): boolean =>
  spec.form === EL.sigil && spec.shape === 'aura' && spec.counts[EL.arcane - 1] > 0 && selfTarget(w, i) >= MAX_SEATS;

/** Is this an Opening for a friend who stands too far off? */
const tooFarToOpen = (w: World, i: number, spec: SpellSpec): boolean =>
  spec.form === EL.sigil && spec.shape === 'aura' && spec.counts[EL.arcane - 1] > 0 && !openReach(w, i, selfTarget(w, i));

/** Would the runes seat i has loaded do something with Space, cast on yourself? */
export function selfWorks(w: World, i: number): boolean {
  if (!w.seats.queueLen[i]) return false;
  const spec = compile(queueOf(w, i), 'self');
  return spec.shape !== 'none' && stylePays(w, i, spec);
}

/**
 * The crown's jewels (worn.ts): `spec` has just been paid, or kept up, and left less than one whole rune of a jewel's element
 * (runes in the queue aren't spent). The jewel goes dark when the cast is over, unless a whole rune came back (refundUnspent).
 */
function spendJewels(w: World, i: number, spec: Pick<SpellSpec, 'counts'>): void {
  if (!wears(w, i, 'crown') || possessed(w, i) || w.cheats.flags[i] & CHEAT.infinite) return;
  for (const el of JEWELS) if (jewelled(w, i, el) && poolCost(spec.counts, 0, el) && w.seats.runes[rune(w, i, el)] + queuedOf(w, i, el) < 1) dimming(w, i, el, true);
}

/** Pays for the queue's runes in `q` (loaded): what is paid beyond them goes back to its pool, and what is still owed is let go. */
function payCast(w: World, i: number, castId: number, q: readonly Element[]): SpellSpec {
  const s = w.seats;
  if (q.length < s.queueLen[i]) {
    for (let k = 0; k < s.queueLen[i]; k++) refund(w, i, elementName(s.queue[i * QUEUE_MAX + k]), oweAt(w, i, k));
    for (const el of q) for (const [id] of parts(el)) if (!isStyle(id)) s.runes[rune(w, i, id)] -= 1;
    setQueue(w, i, q);
  }
  s.owe.fill(0, i * QUEUE_MAX, (i + 1) * QUEUE_MAX);
  s.castId[i] = castId;
  s.castQueue.set(s.queue.subarray(i * QUEUE_MAX, (i + 1) * QUEUE_MAX), i * QUEUE_MAX);
  s.castLen[i] = s.queueLen[i];
  setQueue(w, i, []); // the reserved runes are now spent
  s.drySigil[i] = 0; // a cast between two Sigil presses: no double-tap
  castTires(w, s.castLen[i]);
  const spec = specOf(w, i);
  if (spec.shape !== 'light') spendMote(w, i, spec.form);
  s.castCharge[i] = charges(w, i, spec) && castId !== CAST_ID.force ? Math.min(1, s.bufCharge[i] / chargeTicks(spec)) : 0; // an Arcane cast carries the charge its hold built; a Rock charges after its wind-up
  s.bufCharge[i] = 0;
  s.conc[i] -= lumpOf(w, i, spec);
  if (!jarSpent(w, i)) spendJewels(w, i, spec);
  w.tally?.cast(w, i, spec);
  return spec;
}

function startCast(w: World, i: number, castId: number, q: readonly Element[]): void {
  const s = w.seats, spec = payCast(w, i, castId, q);
  s.phase[i] = PHASE.windup;
  // Blink is instant: it must feel snappy. Haste speeds every wind-up.
  s.timer[i] = spec.shape === 'blink' ? 0 : Math.round(T(RHYTHM.windup + RHYTHM.windupPerRune * s.castLen[i]) / hasteOf(w, i));
  s.chanTicks[i] = 0; s.chanTimer[i] = 0;
  s.castAim.set(s.bufAim.subarray(i * AIM_AT, (i + 1) * AIM_AT), i * AIM_AT);
}

export function specOf(w: World, i: number): SpellSpec {
  return compile(queueOf(w, i, true), CASTS[w.seats.castId[i]], { drag: w.seats.dragged[i] === 1 });
}

/**
 * Does this cast charge? The one charge rule (config.ts CHARGE): every charged cast, the Rock and the heal-stone (`spec.charge`)
 * and the Arcane nova and burst, holds to charge, spends only the share it charged and scales with it. A fixture's
 * (possessed) cast never charges.
 */
const charges = (w: World, i: number, spec: SpellSpec): boolean =>
  !possessed(w, i) && (spec.charge || (spec.form === EL.arcane && !spec.heal && (spec.shape === 'imbue' || spec.shape === 'nova')));

/** The runes a cast is made of, not counting its style (Shield, Sigil), at least one: the n in its full charge time. */
const runeCount = (spec: SpellSpec): number => Math.max(1, spec.power - spec.counts[EL.shield - 1] - spec.counts[EL.sigil - 1]);

/** Seconds a one-rune cast takes to charge fully: a rock's or a heal-stone's, or an Arcane ring's or burst's. */
export const chargeSec = (spec: SpellSpec): number => (spec.charge ? CHARGE.fullSec : CHARGE.arcaneSec);

/** Ticks a cast takes to charge fully: chargeSec x sqrt(n) for n runes. */
export const chargeTicks = (spec: SpellSpec): number => Math.max(1, Math.round(T(chargeSec(spec) * Math.sqrt(runeCount(spec)))));

/** Tell the view seat i's charge is full now (EV.chargeFull): `thrown` its runes when it is thrown from the hand, else 0. */
const chargeFull = (w: World, i: number, spec: SpellSpec, thrown: number): void => {
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.chargeFull, who: i, x: w.bodies.x[i], y: w.bodies.y[i], el: spec.heal ? EL.life : spec.look || spec.form, amount: thrown });
};

/** Does the held Weapon button's burst (on yourself, its ring) have the runes to go off, and so to charge? */
const burstPaid = (w: World, i: number): boolean => !!loaded(w, i, CASTS[onYou(w, i, CAST_ID.conjure)]);

/** The burst or nova the held Weapon button is charging (the view reads `seats.chargeT` against its chargeTicks), else null: one short of runes doesn't. */
export const chargingSpec = (w: World, i: number): SpellSpec | null => (burstPaid(w, i) ? armedCharge(w, i) : null);

/** The burst or nova the held Weapon button has armed, if it is one that charges. */
function armedCharge(w: World, i: number): SpellSpec | null {
  if (!w.seats.weaponArm[i] || w.seats.queueLen[i] === 0) return null;
  const spec = compile(heldQueue(w, i, 'conjure'), 'conjure');
  return charges(w, i, spec) ? spec : null;
}

/** The share of itself seat i's held burst or nova would go off at now (its reach and strength): 1 for one that doesn't charge. */
export function heldShare(w: World, i: number): number {
  const spec = armedCharge(w, i);
  return spec ? chargeShare(w.seats.chargeT[i] / chargeTicks(spec)) : 1;
}

/** Gives back the runes a cast did not spend (a charge or a channel let go early): all but `share` of each pool's cost. */
function refundUnspent(w: World, i: number, spec: SpellSpec, share: number): void {
  if (fromJar(w, i)) return; // (a bottle's runes don't come back)
  const grew = (regenOf(w, i) * openedRegen(w, i) * w.seats.chanTicks[i]) / 60; // (what regen can have added since it was paid doesn't save a jewel)
  for (let id = 1; id <= KEYED_EL; id++) {
    if (isStyle(id)) continue;
    const back = poolCost(spec.counts, 0, id) * (1 - share);
    if (back > 0 && w.seats.runes[rune(w, i, id)] + queuedOf(w, i, id) - grew + back >= 1) dimming(w, i, id, false);
    if (back > 0) w.tally?.runes(w, i, id, -back);
    if (back > 0) w.seats.runes[rune(w, i, id)] = Math.min(poolCap(w, i, id), w.seats.runes[rune(w, i, id)] + back);
  }
}

const aimFace = (w: World, i: number) => (possessed(w, i) ? possession(w).face(w, i) : atan2Turns(w.seats.aimY[i], w.seats.aimX[i]));

/** Would Force plant a turret? It's placed: held to aim, it goes at the cursor on release. */
const forcePlaces = (w: World, i: number) => { if (w.seats.queueLen[i] === 0) return false; const sh = compile(queueOf(w, i), 'force').shape; return sh === 'turret'; };

/** Is the queued Force spell one that is held to aim: a beam, a spray, a stream, an arc, or a charged rock? */
const goesOnAiming = (w: World, i: number): boolean => { const spec = compile(queueOf(w, i), 'force'); return spec.channel || spec.charge; };

/** The target point for Place (and Blink, a turret and a floating light): the aim point, however far off. why: design/2026-12-23-shield-walls-anywhere */
export function target(w: World, i: number): [number, number] {
  if (possessed(w, i)) return possession(w).target(w, i);
  const x = w.bodies.x[i], y = w.bodies.y[i], k = indoorsClip(w, x, y, x + w.seats.aimX[i], y + w.seats.aimY[i]);
  return [x + w.seats.aimX[i] * k, y + w.seats.aimY[i] * k];
}


/**
 * Who a Self cast lands on: the ally wizard the cursor is on (near enough to their body), else a soldier fighting beside you with
 * the cursor on him and not on you too, else you. A miss lands on you, which is harmless (explorations/2026-11-03-full-tree.md).
 * why: design/2026-12-29-ward-the-soldiers-beside-you
 */
export function selfTarget(w: World, i: number): number {
  const b = w.bodies, s = w.seats, cx = b.x[i] + s.aimX[i], cy = b.y[i] + s.aimY[i];
  let best = i, bd = Infinity;
  for (let j = 0; j < s.active.length; j++) {
    if (j === i || !s.active[j] || b.kind[j] !== KIND.wizard || !mendable(w, j) || b.team[j] !== b.team[i]) continue;
    const d = len(b.x[j] - cx, b.y[j] - cy);
    if (d < b.r[j] + 0.9 && d < bd) { bd = d; best = j; } // as generous as the inspect card
  }
  if (best !== i || len(s.aimX[i], s.aimY[i]) < b.r[i] + SHAPES.selfAim) return best;
  for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (!(fightsBeside(w, j) || holdsKing(w, j)) || b.team[j] !== b.team[i] || (wearPlace(w, j) < 0 && !s.wearer.includes(-1))) continue;
    const d = len(b.x[j] - cx, b.y[j] - cy);
    if (d < b.r[j] + ALLY_PICK && d < bd) { bd = d; best = j; }
  }
  return best;
}

/** Keeps seat i's aim of this tick for a cast (`into`: seats.bufAim or castAim), and for a Self cast whom it is on. */
function lockAim(w: World, i: number, into: Float64Array, self = false): void {
  const s = w.seats, on = self ? selfTarget(w, i) : i;
  into.set([s.aimX[i], s.aimY[i], w.bodies.x[i] + s.aimX[i], w.bodies.y[i] + s.aimY[i], on === i ? -1 : on], i * AIM_AT);
}

/**
 * Runs `f` with seat i aiming as its cast `spec` was aimed when the button was let go (`from`), wherever the cursor is by now: at
 * the same spot, however far you have walked since. A cast at your own feet, or at a spot you have all but walked onto, keeps
 * the way it was aimed instead, and so does a curved Shield wall, which stands round you; what lands on the ground never does. One for
 * somebody else is for them wherever they walk. why: design/2026-12-31-a-cast-keeps-the-aim-of-its-click
 */
function asAimed<R>(w: World, i: number, from: Float64Array, spec: SpellSpec, f: () => R): R {
  const s = w.seats, k = i * AIM_AT, x = s.aimX[i], y = s.aimY[i], dx = from[k], dy = from[k + 1], nx = from[k + 2] - w.bodies.x[i], ny = from[k + 3] - w.bodies.y[i];
  const keeps = spec.shape === 'arcwall' || spec.cast !== 'place' && spec.shape !== 'turret' && spec.shape !== 'light' && spec.shape !== 'blink' && Math.min(len(dx, dy), len(nx, ny)) <= SHAPES.selfBurst;
  const on = from[k + 4];
  s.aimX[i] = on >= 0 ? w.bodies.x[on] - w.bodies.x[i] : keeps ? dx : nx; s.aimY[i] = on >= 0 ? w.bodies.y[on] - w.bodies.y[i] : keeps ? dy : ny;
  try { return f(); } finally { s.aimX[i] = x; s.aimY[i] = y; }
}

/** Does a Weapon press arm a burst (fired on release) rather than conjure at once? Elements queued, not led by Shield or Sigil. */
function burstArms(w: World, i: number): boolean {
  if (w.seats.queueLen[i] === 0) return false;
  const f = compile(queueOf(w, i), 'conjure').form;
  return f !== EL.shield && f !== EL.sigil;
}

/**
 * A cast released with the cursor on yourself: an element's Weapon cast is its ring (the Area cast, which no button makes any
 * more; within SHAPES.selfBurst), and Shield's or Sigil's undragged Place is theirs: the closed ring, the orbitals, the
 * motes (within SHAPES.selfAim). Possessed fixtures keep their own shapes.
 */
function onYou(w: World, i: number, c: number): number {
  if (c === CAST_ID.conjure && onFixture(w, i)) return CAST_ID.area;
  if (!aimOnYou(w, i, c === CAST_ID.conjure ? SHAPES.selfBurst : SHAPES.selfAim)) return c;
  const made = madeOnYou(w, i);
  if (c === CAST_ID.conjure) return made ? c : CAST_ID.area;
  return made && w.seats.dragged[i] !== DRAG.line ? CAST_ID.area : c; // a Shield line stays a line, even on you
}

/** What a held Place has become (seats.dragged). Readers that only ask "is it drawn?" compare with DRAG.line (1). */
const DRAG = { none: 0, line: 1, arc: 2 } as const;

const aimOnYou = (w: World, i: number, within: number = SHAPES.selfAim): boolean => !possessed(w, i) && w.seats.queueLen[i] > 0 && len(w.seats.aimX[i], w.seats.aimY[i]) <= within;
const madeOnYou = (w: World, i: number): boolean => { const f = compile(queueOf(w, i), 'area').form; return f === EL.shield || f === EL.sigil; };

/**
 * Is a held Sigil Place on yourself right now? Then it draws no line: it's the orbitals or the motes, whatever came
 * before, and a glyph line starts afresh where the cursor leaves you (#15).
 */
const placeOnYou = (w: World, i: number): boolean => aimOnYou(w, i) && madeOnYou(w, i);

/** Is this a Shield Place? It reads the player's intent from the press and the first move (tickSeat). */
const shieldPlace = (w: World, i: number): boolean => !possessed(w, i) && w.seats.queueLen[i] > 0 && compile(queueOf(w, i), 'place').form === EL.shield;

/**
 * Was it pressed on you, or beside you (within STRUCT.arcZone) and moved roughly straight toward or away from you (within
 * STRUCT.arcRadial)? Then the player is sizing an arc, not drawing a line.
 */
function sizesArc(w: World, i: number): boolean {
  const s = w.seats, b = w.bodies;
  const ux = s.holdX[i] - b.x[i], uy = s.holdY[i] - b.y[i], vx = b.x[i] + s.aimX[i] - s.holdX[i], vy = b.y[i] + s.aimY[i] - s.holdY[i];
  const lu = len(ux, uy), lv = len(vx, vy);
  if (lu > STRUCT.arcZone) return false;
  return lu <= SHAPES.selfAim || lv < 1e-6 || Math.abs(ux * vy - uy * vx) / (lu * lv) <= STRUCT.arcRadial;
}

/** Arcane alone on yourself: the dispel, which may land on the ally under the cursor. */
const dispelOnly = (spec: SpellSpec): boolean => spec.shape === 'self' && spec.counts[EL.arcane - 1] > 0 && spec.counts.every((c, k) => c === 0 || k === EL.arcane - 1);

/** What helps Yrsa hold the king: a ward (not of stone, which stops blows), and Haste. */
const helpsHold = (spec: SpellSpec): boolean => (spec.shape === 'ward' ? !spec.counts[EL.earth - 1] : spec.counts.every((c, k) => c === 0 || k === EL.sigil - 1));

/** Whom `spec`, cast on Self, lands on: a Shield ward, a Sigil aura (Haste included) and a dispel go to whoever the cursor is on. Plain elements stay on you. */
export function landsOn(w: World, i: number, spec: SpellSpec): number {
  const dispels = dispelOnly(spec);
  if (spec.shape !== 'ward' && spec.shape !== 'aura' && !dispels) return i;
  const on = selfTarget(w, i);
  if (on >= MAX_SEATS && !dispels && holdsKing(w, on) && !helpsHold(spec)) return i;
  // a soldier who wears nothing has nothing to dispel, and one who comes under the cursor after the press is never opened
  return on >= MAX_SEATS && (dispels ? wearPlace(w, on) < 0 : noRunesToOpen(w, i, spec)) ? i : on;
}

/** The friend or soldier seat i's queued spell would land on if cast on Self now, and that spell; null when it stays on yourself, or is an Opening that would be refused. */
export function selfReaches(w: World, i: number): { on: number; spec: SpellSpec } | null {
  if (!w.seats.queueLen[i]) return null;
  const spec = compile(queueOf(w, i), 'self'), on = landsOn(w, i, spec);
  return on === i || noRunesToOpen(w, i, spec) || tooFarToOpen(w, i, spec) ? null : { on, spec };
}

/**
 * How many enemies who fight the elements of seat i's Blink `spec`, just landed, hit: by the events from number `from` on, and no
 * farther off than the ring reaches (water carries Lightning on).
 */
function foesHit(w: World, i: number, spec: SpellSpec, from: number): number {
  if (!(CASTING.blinkBack > 0 || CASTING.blinkLock > 0)) return 0;
  const b = w.bodies, rest = spec.counts.slice(), hit: number[] = [];
  rest[EL.shield - 1] = 0;
  const reach = ringReach(compile(queueFromCounts(rest), 'area'));
  for (let k = from; k < w.events.length; k++) {
    const e = w.events[k];
    if (e.kind === 'hit' && e.src === i && foe(w, e.who) && !ARCHETYPES[b.arch[e.who]].passive && b.team[e.who] !== b.team[i] && !hit.includes(e.who) && len(b.x[e.who] - b.x[i], b.y[e.who] - b.y[i]) <= reach + b.r[e.who]) hit.push(e.who);
  }
  return hit.length;
}

function release(w: World, i: number, spec: SpellSpec, charge: number): void {
  const [tx, ty] = target(w, i), on = landsOn(w, i, spec);
  if (STRUCTURE_SHAPES.includes(spec.shape)) { castStructure(w, i, spec, aimFace(w, i), tx, ty, w.seats.holdX[i], w.seats.holdY[i], on); return; }
  // An empty Weapon cast swings your conjured weapon, if you hold one.
  if (spec.cast === 'conjure' && spec.power === 0 && weaponSwing(w, i, aimFace(w, i))) return;
  const ex: FireExtra = { on };
  if (charges(w, i, spec)) {
    const share = chargeShare(charge);
    refundUnspent(w, i, spec, share);
    w.seats.castCharge[i] = charge;
    if (!spec.charge) ex.share = share; // the Rock's strength reads the charge itself (effects.ts)
  }
  const b = w.bodies, x = b.x[i], y = b.y[i], told = w.events.length, had = w.seats.conc[i];
  fireSpell(w, i, spec, aimFace(w, i), tx, ty, charge, ex);
  if (spec.shape === 'blink') {
    const far = blinkFar(len(b.x[i] - x, b.y[i] - y)); // (for the way it went, which rock or thorns may have cut short)
    const foes = foesHit(w, i, spec, told);
    w.seats.conc[i] = Math.max(0, w.seats.conc[i] - far) + Math.min(blinkCost(w, i) + far, CASTING.blinkBack * foes);
    blinkedIn(w, i, blinkCost(w, i) + had - w.seats.conc[i]);
    if (foes && CASTING.blinkLock > 0) w.seats.noBlink[i] = Math.max(w.seats.noBlink[i], w.clock[0] + T(Math.min(CASTING.blinkLockMax, CASTING.blinkLock * foes)));
  }
  if (spec.shape !== 'blink' && spec.shape !== 'self' && spec.shape !== 'light') echoLater(w, i, charge);
  w.events.push({ tick: w.clock[0], kind: 'cast', who: i, x: w.bodies.x[i], y: w.bodies.y[i], text: spec.title, look: spec.look });
}

/** A timed blow's snap in ticks (at least one), Haste shortening it as it does a wind-up. */
const snapTicks = (w: World, i: number, heavyBlow: boolean): number => Math.max(1, Math.round(T(blowSnap(w, i, heavyBlow)) / hasteOf(w, i)));

/**
 * A Strike, `t` ticks after its press. A timed weapon (ARMS.strikeStartup) winds up from the press and lands on its
 * contact tick, the press plus its startup or the release plus its snap, whichever is later (landBlow); any other
 * weapon strikes now. A Strike's recovery is its weapon's follow-through, read before the blow (the last use takes the
 * weapon).
 */
function strikeFrom(w: World, i: number, face: number, t: number): void {
  const st = strikeStartup(w, i);
  if (st > 0) {
    w.seats.blowK[i] = 1; w.seats.blowQ[i] = st; // the startup it took (the bow's depends on its draw at the press)
    w.seats.blowT[i] = Math.max(Math.round(T(st) / hasteOf(w, i)) - t, snapTicks(w, i, false), FRONT.step && trialArm(w, i) ? stepIn(w, i, face, null, w.seats.castLen[i] ? specOf(w, i) : null) : 0);
    return;
  }
  const r = strikeRecovery(w, i); strike(w, i, face); toRecovery(w, i, r, true);
}

/** A timed blow reaches contact: the Strike (its startup taken out of the recovery, so the rhythm stays) or the Heavy. */
function landBlow(w: World, i: number, face: number): void {
  const s = w.seats, k = s.blowK[i];
  s.blowK[i] = 0;
  // The press reserved the payload in castQueue. Runes typed during the swing belong to the next cast.
  if (trialArm(w, i) && k < BLOW_SWEEP) {
    const runes = s.castLen[i] ? specOf(w, i) : null;
    armBlow(w, i, face, k === 2 ? s.blowQ[i] : null, runes);
    s.castLen[i] = 0;
    if (k === 1) toRecovery(w, i, Math.max(0, strikeRecovery(w, i) - s.blowQ[i]), true);
    else toRecovery(w, i);
    return;
  }
  if (k === 1) { const r = Math.max(0, strikeRecovery(w, i) - s.blowQ[i]); strike(w, i, face); toRecovery(w, i, r, true); }
  else if (k >= BLOW_SWEEP) { const r = Math.max(0, strikeRecovery(w, i) - strikeStartup(w, i) - sweepSpin(w, i)); sweepEnd(w, i, k === BLOW_SWEPT); toRecovery(w, i, r, true); }
  else { heavy(w, i, face, s.blowQ[i]); toRecovery(w, i); }
}

/** A timed Sweep's spin in ticks (not hastened: the blade's turn is the hit pattern). */
const spinTicks = (w: World, i: number): number => Math.max(1, Math.round(T(sweepSpin(w, i))));

/**
 * One tick of a timed Sweep, with `n` ticks left before it lands: the wind-up, then the spin's last spinTicks ticks.
 * The spin keeps the facing it started on (blowQ), whatever the aim does.
 */
function sweepTick(w: World, i: number, face: number, n: number): void {
  const S = spinTicks(w, i);
  if (n > S) return;
  if (n === S) w.seats.blowQ[i] = face;
  if (sweepSlice(w, i, w.seats.blowQ[i], (S - n) / S, (S - n + 1) / S) > 0) w.seats.blowK[i] = BLOW_SWEPT;
}

/** Recovery after a cast or a hand move; Haste (and Quickstep) shorten it as they do the wind-up. */
function toRecovery(w: World, i: number, seconds = RHYTHM.recovery, cancels = false): void {
  w.seats.phase[i] = PHASE.recover;
  w.seats.timer[i] = Math.round(T(seconds) / hasteOf(w, i));
  // a weapon blow's follow-through: past its committed share a spell or a Retreat may cut the rest (cast() below)
  w.seats.cancelAt[i] = cancels ? Math.round(w.seats.timer[i] * (1 - (trialArm(w, i) ? 0.18 : ARMS.strikeCommit))) : 0;
}

function windupTick(w: World, i: number, held: number, released: number, act: boolean): void {
  const s = w.seats, b = w.bodies;
  if (!act) { toRecovery(w, i); return; } // a stun breaks the cast; its runes are spent
  // Force still held goes on aiming; any other cast goes where it was let go, and you face that way until it is off
  const spec = specOf(w, i);
  if ((held | released) & BTN.force && !s.bufCast[i] && (spec.channel || spec.charge)) lockAim(w, i, s.castAim);
  asAimed(w, i, s.castAim, spec, () => { if (s.aimX[i] || s.aimY[i]) b.face[i] = aimFace(w, i); });
  if (s.timer[i] > 0) { s.timer[i]--; return; }
  if (spec.charge && held & BTN.force && !possessed(w, i)) { s.phase[i] = PHASE.charge; s.chanTicks[i] = 0; return; }
  if (spec.channel) {
    s.phase[i] = PHASE.channel; s.chanTicks[i] = 0;
    w.events.push({ tick: w.clock[0], kind: 'cast', who: i, x: b.x[i], y: b.y[i], text: spec.title, look: spec.look });
  } else { asAimed(w, i, s.castAim, spec, () => release(w, i, spec, s.castCharge[i])); toRecovery(w, i); }
}

/** Can this body act at all this tick? */
export const canAct = (w: World, i: number): boolean => !w.bodies.stun[i] && !w.bodies.frozen[i] && !w.bodies.down[i] && !w.bodies.downed[i];

/** What the Openings on seat i multiply its regen by. */
const openedRegen = (w: World, i: number): number => 1 + (OPENING.regen - 1) * openers(w, i).length;

/** Has seat i held a world spell past a tap, so that it stands still and calls it? */
export const callingSky = (w: World, i: number): boolean => w.weather.hold[i] > T(WEATHER.tap);
/** How far seat i is with a world spell, 0 to 1; 0 while it may still be a tap. */
export const skyCalled = (w: World, i: number): number => (callingSky(w, i) ? Math.min(1, w.weather.hold[i] / T(WEATHER.cast)) : 0);

/**
 * Shift + Space with a Sigil and other runes queued (weather.ts): let go within WEATHER.tap, it is a Self cast ('self'); held for WEATHER.cast
 * seconds, standing still, the weather turns. Let go of between the two, the runes stay queued; a stun, a freeze or a fall costs them, as in
 * any wind-up. Runes that make no weather are cast on Self at once. 'busy': the seat does nothing else this tick, and a rune pressed
 * now isn't taken: the weather that comes is the one that was called.
 */
function holdSky(w: World, i: number, held: number, pressed: number): 'self' | 'busy' | null {
  const h = w.weather.hold, s = w.seats, tap = T(WEATHER.tap), down = !!(held & BTN.world);
  const makes = s.queueLen[i] > 0 && makesSky(w, i, countsOf(queueOf(w, i)));
  if (pressed & BTN.world) { if (!makes) return 'self'; h[i] = 1; }
  if (!h[i]) return null;
  const n = h[i];
  if (!down || !makes) { h[i] = 0; return !down && n <= tap ? 'self' : null; }
  if (!canAct(w, i)) { h[i] = 0; if (n > tap) { payCast(w, i, CAST_ID.self, queueOf(w, i)); toRecovery(w, i); } return null; }
  if (n <= tap && (s.phase[i] !== PHASE.idle || s.handT[i] || s.blowT[i])) return null; // (it waits its turn, as any cast)
  if (n === tap) {
    const filled = paidSlots(w, i), q = queueOf(w, i), all = q.every((el) => q.some((e, k) => e === el && filled[k]));
    if (!all || freeBindings(w, i) < 1 || freeSky(w) < 0) {
      if (all) w.events.push({ tick: w.clock[0], kind: 'dry', who: i, x: w.bodies.x[i], y: w.bodies.y[i], look: EL.sigil }); else short(w, i);
      h[i] = 0;
      return null;
    }
  }
  h[i]++;
  if (h[i] > T(WEATHER.cast)) {
    const filled = paidSlots(w, i), q = queueOf(w, i).filter((_, k) => filled[k]), els = countsOf(q);
    h[i] = 0;
    payCast(w, i, CAST_ID.self, q); toRecovery(w, i);
    callSky(w, i, els);
    return 'busy';
  }
  return h[i] > tap ? 'busy' : null;
}

/** One tick of seat i: runes, queue, buttons, the cast phases. Movement happens in step.ts. */
export function tickSeat(w: World, i: number, inp: PlayerInput): void {
  const s = w.seats, b = w.bodies;
  const held = possessed(w, i) ? possession(w).buttons(w, i, inp.buttons) : inp.buttons, released = s.prevButtons[i] & ~held;
  let pressed = held & ~s.prevButtons[i];
  s.prevButtons[i] = held;
  s.aimX[i] = inp.aimX * AIM_UNIT;
  s.aimY[i] = inp.aimY * AIM_UNIT;
  if (s.aimX[i] !== 0 || s.aimY[i] !== 0) b.face[i] = aimFace(w, i);

  if (s.phase[i] === PHASE.idle || s.phase[i] === PHASE.recover) dimmed(w, i);
  if (s.hopT[i] > 0) s.hopT[i]--;
  if (s.hopCd[i] > 0) s.hopCd[i]--;
  tickTide(w, i);

  // Regen: one shared budget R among the pools that aren't full (world.ts regenRate). Opening multiplies R.
  const mult = openedRegen(w, i) * runesPace(w);
  const full = fullMask(w, i);
  for (let e = 1; e <= N_EL; e++) {
    const k = rune(w, i, e);
    // Sigil runes bound in devices don't come back while those devices stand.
    s.runes[k] = Math.min(poolCap(w, i, e), s.runes[k] + (runeRate(w, i, e, full) * mult) / 60);
  }
  standing(w, i, !!(inp.moveX || inp.moveY));
  const glass = tickGlass(w, i, held, s.phase[i] === PHASE.idle && !s.blowT[i] && !s.handT[i] && canAct(w, i));
  if (glass) { pressed &= ~BTN.self; for (let e = 1; e <= N_EL; e++) { const k = rune(w, i, e); s.runes[k] = Math.min(Math.max(s.runes[k], poolCap(w, i, e)), s.runes[k] + (runeRate(w, i, e, full) * mult * (LOADOUT.glassGives - 1)) / 60); } }
  if (!glass && !behindShield(w, i)) s.conc[i] = Math.min(concMax(w, i), s.conc[i] + (settledConc(w, i) * (fighting(w, i) ? CASTING.concRegen : Math.max(CASTING.concRegen, CASTING.concQuiet))) / 60);
  payGhosts(w, i);

  // A conjured guard blocks while Space is held with an empty queue (Defend, grammar v2; guards.ts).
  // Any weapon move or spell drops the block, and so does the fixed recovery after a Retreat. A two-handed weapon (the
  // bow, the maul) leaves no hand for it: the guard rides on the back.
  // (FRONT.swing: one that is up stays up over your strikes, and while runes are queued behind it; knocked down, it goes up again for
  // as long as Space stays held. Space pressed with runes queued is still the Self cast.)
  const wasUp = s.guardT[i] > 0;
  const defend = s.guard[i] && held & BTN.self && (s.queueLen[i] === 0 || (!!FRONT.swing && (wasUp || (!(pressed & BTN.self) && s.bufCast[i] !== CAST_ID.self)))) && !twoHanded(s.weapon[i]);
  s.guardT[i] = defend && !s.guardCd[i] && !(paidShield(w, i) && (guardDown(w, i) || (!wasUp && s.conc[i] <= SHIELD.falls))) && (FRONT.swing ? s.phase[i] === PHASE.idle || s.phase[i] === PHASE.recover : s.phase[i] === PHASE.idle && !s.handT[i] && !s.blowT[i]) && canAct(w, i) ? s.guardT[i] + 1 : 0;
  if (wasUp && !s.guardT[i]) guardRelease(w, i); // the Prism's Lance
  if (defend) pressed &= ~BTN.self; // holding it to block is not a Self cast

  const hands = behindShield(w, i); // no spells from behind a shield: runes wait, and the gestures are your hands'
  if (pressed & BTN.clear) refundQueue(w, i);
  const sky = holdSky(w, i, held, pressed);
  if (sky === 'self') pressed |= BTN.self;
  if (sky === 'busy') { s.bufCast[i] = 0; s.weaponArm[i] = 0; s.chargeT[i] = 0; return; }
  // Survive's +1 to three: while choosing, the element keys pick elements instead of queueing runes.
  if (inp.press1 > 2 * MAX_SEATS && (inp.press0 === WARD_CLICK.held || inp.press0 === WARD_CLICK.worn)) dismissWard(w, i, s.wearer[inp.press1 - 1 - 2 * MAX_SEATS], i, inp.press0 === WARD_CLICK.held ? WARD.ward : WARD.stone);
  else if (inp.press0 === WARD_CLICK.held) dismissWard(w, i, (inp.press1 - 1) % MAX_SEATS, i, wardClickKind(inp));
  else if (inp.press0 === WARD_CLICK.worn) dismissWard(w, i, i, (inp.press1 - 1) % MAX_SEATS, wardClickKind(inp));
  else if (inp.press0 === BIND_CLICK) dismissBinding(w, i, inp.press1 - 1);
  else if (inp.press0 === BUFF_CLICK && inp.press1 - 1 === TIDE_CLICK) turnTide(w, i);
  else if (inp.press0 === BUFF_CLICK) dismissBuff(w, i, inp.press1 - 1);
  else if (inp.press0 === MERCHANT_CLICK) tickBuying(w, i, inp);
  else if (inp.press0 !== CAMP_PRESS) {
    if (!chooseElement(w, i, inp.press0)) pressElement(w, i, inp.press0);
    if (!chooseElement(w, i, inp.press1)) pressElement(w, i, inp.press1);
  }

  // Shift+LMB is Place, on release: drag while holding for a drawn Place. There's no Area tap to wait out (the ring is the
  // burst aimed at yourself), so a tap places at once; released on yourself, Shield and Sigil raise their ring (onYou).
  // A Shield Place is the curved arc until its first move of dragMin, which makes it a straight line; that stays a line even
  // near you (a doorway shut from beside it), and back at the press point it is undecided again. Only pulling straight out
  // from beside you (sizesArc) goes on as the arc, or on you the ring. A Sigil Place moves between its line and its motes or orbitals on
  // you (placeOnYou).
  if (pressed & BTN.area) {
    s.areaHeld[i] = 0; s.holdX[i] = b.x[i] + s.aimX[i]; s.holdY[i] = b.y[i] + s.aimY[i];
    s.dragged[i] = DRAG.none;
  }
  let areaCast = 0;
  if (held & BTN.area) {
    s.areaHeld[i]++;
    const moved = len(b.x[i] + s.aimX[i] - s.holdX[i], b.y[i] + s.aimY[i] - s.holdY[i]) > RHYTHM.dragMin;
    if (shieldPlace(w, i)) {
      if (s.dragged[i] === DRAG.none && moved) s.dragged[i] = sizesArc(w, i) ? DRAG.arc : DRAG.line;
      else if (s.dragged[i] === DRAG.line && !moved) s.dragged[i] = DRAG.none;
    } else if (placeOnYou(w, i)) { s.dragged[i] = DRAG.none; s.holdX[i] = b.x[i] + s.aimX[i]; s.holdY[i] = b.y[i] + s.aimY[i]; }
    else s.dragged[i] = moved ? DRAG.line : DRAG.none; // back at the start: no line after all, the plain glyph
  } else if (released & BTN.area && !(pressed & BTN.weapon)) areaCast = onYou(w, i, CAST_ID.place);
  // Shift+RMB with elements queued is the burst: armed on the press (held, the view previews its shape), cast on release,
  // so the aim at release shapes it (onYou, imbue). A guard or weapon (Shield or Sigil leading) has no shape to preview and
  // is conjured on the press, as is a hand move (Retreat) with nothing queued.
  let weaponCast = 0;
  // An Arcane burst or nova charges while the button is held (the one charge rule, CHARGE); the release carries for how many ticks.
  let weaponCharge = 0;
  // One let go on the very tick the other goes down is a change of mind (input.ts swaps them): nothing is cast, and the new one takes over.
  if (pressed & BTN.weapon) { s.weaponArm[i] = !hands && burstArms(w, i) ? 1 : 0; s.chargeT[i] = 0; if (!s.weaponArm[i]) weaponCast = CAST_ID.conjure;
    else if (!burstPaid(w, i)) short(w, i); // said now, as nothing charges; it may still be held until the rune comes
  }
  else if (released & BTN.weapon && s.weaponArm[i]) {
    const spec = chargingSpec(w, i);
    s.weaponArm[i] = 0;
    if (s.queueLen[i] > 0 && !(pressed & BTN.area) && burstPaid(w, i)) { weaponCast = onYou(w, i, CAST_ID.conjure); if (spec) weaponCharge = s.chargeT[i]; }
    s.chargeT[i] = 0;
  } else if (s.weaponArm[i] && held & BTN.weapon && (!canAct(w, i) || burstPaid(w, i))) { // short of a rune, the charge stays where it is
    const spec = canAct(w, i) ? chargingSpec(w, i) : null;
    const was = s.chargeT[i], full = spec ? chargeTicks(spec) : 0;
    s.chargeT[i] = Math.min(full, was + 1);
    if (spec && was < full && s.chargeT[i] === full) chargeFull(w, i, spec, 0);
  } else if (!s.weaponArm[i] || !(held & BTN.weapon)) s.chargeT[i] = 0;

  // A cast pressed while busy is buffered, so no press is lost to recovery: it waits through the whole recovery, then
  // castBuffer more (so a jab then W+Space keeps the Space). It keeps the meaning it had when pressed:
  // pressed with no runes queued it's a weapon gesture, even if a rune is queued before it goes off.
  const forceCast = (pressed | released) & BTN.force && !hands && forcePlaces(w, i) ? released & BTN.force : pressed & BTN.force;
  const want = forceCast ? CAST_ID.force : areaCast || (pressed & BTN.self ? CAST_ID.self : weaponCast);
  if (want || (s.bufCast[i] === CAST_ID.force && (held | released) & BTN.force && goesOnAiming(w, i))) lockAim(w, i, s.bufAim, want === CAST_ID.self);
  if (want) { s.bufCast[i] = want; s.bufTicks[i] = T(RHYTHM.castBuffer); s.bufHand[i] = s.queueLen[i] === 0 || hands ? 1 : 0; s.bufCharge[i] = want === weaponCast ? weaponCharge : 0; }
  else if (s.bufTicks[i] > 0 && s.phase[i] !== PHASE.recover && !s.blowT[i] && --s.bufTicks[i] === 0) s.bufCast[i] = 0; // a cast waiting on a blow still landing stays buffered
  // Only a held Force waits for runes (the idle phase below): let go, or with the queue cleared, it is forgotten.
  else if (s.bufCast[i] && !s.bufTicks[i] && (!(held & BTN.force) || !s.queueLen[i])) s.bufCast[i] = 0;
  // A weapon's follow-through is cut short, once its committed share has passed, by a waiting spell or Retreat;
  // the body eases from the blow into the cast.
  if (s.phase[i] === PHASE.recover && s.cancelAt[i] > 0 && s.timer[i] <= s.cancelAt[i] && s.bufCast[i] && (s.bufHand[i] ? s.bufCast[i] === CAST_ID.conjure : s.queueLen[i] > 0)) {
    s.phase[i] = PHASE.idle; s.timer[i] = 0; s.cancelAt[i] = 0;
  }

  const act = canAct(w, i);
  if (steppingIn(w, i)) stepOn(w, i, !act || b.root[i] > 0 || b.heldBy[i] >= 0);
  if (FRONT.chain && s.phase[i] === PHASE.idle && !s.handT[i] && !s.blowT[i] && trialArm(w, i)) chainWanes(w, i);
  const hand = s.bufHand[i] && s.bufCast[i];   // a gesture pressed before runes were queued
  // Your hands (hands.ts): with no runes queued, the gestures are weapon moves.
  if (s.phase[i] === PHASE.idle && act && (s.queueLen[i] === 0 || s.handT[i] > 0 || s.blowT[i] > 0 || hand)) {
    const face = aimFace(w, i);
    // A timed blow on its way to contact: nothing else starts until it lands.
    if (s.blowT[i] > 0) {
      // the weapon dismissed or spent before contact: the blow goes with it
      if (strikeStartup(w, i) <= 0) { s.blowT[i] = 0; s.blowK[i] = 0; return; }
      const n = s.blowT[i]--;
      if (s.blowK[i] >= BLOW_SWEEP) sweepTick(w, i, face, n);
      if (s.blowT[i] === 0) landBlow(w, i, face);
      return;
    }
    // Gestures pressed during the last recovery wait in the cast buffer, as spells do.
    const c = s.handT[i] === 0 && (s.queueLen[i] === 0 || hand) ? s.bufCast[i] : 0;
    if (c) { s.bufCast[i] = 0; s.bufTicks[i] = 0; s.bufHand[i] = 0; }
    if (c === CAST_ID.force) {
      if (trialArm(w, i)) s.castLen[i] = 0;
      chainOn(w, i);
      if (held & BTN.force) s.handT[i] = 1;
      else { strikeFrom(w, i, face, 0); return; } // tapped while busy: a Strike
    } else if (s.handT[i] > 0 && held & BTN.force) { if (++s.handT[i] > TAP) holdTick(w, i); }
    else if (s.handT[i] > 0) {
      const t = s.handT[i];
      s.handT[i] = 0; s.linkTo[i] = -1;
      if (t <= TAP) strikeFrom(w, i, face, t);
      else if (strikeStartup(w, i) > 0 && s.weapon[i] !== EL.life) { chainEnds(w, i); s.blowK[i] = 2; s.blowQ[i] = stagedCharge(t); s.blowT[i] = Math.max(FRONT.step && trialArm(w, i) ? stepIn(w, i, face, s.blowQ[i], s.castLen[i] ? specOf(w, i) : null) : 0, snapTicks(w, i, true)); }
      else { heavy(w, i, face, heavyCharge(t)); toRecovery(w, i); }
      return;
    }
    if (c === CAST_ID.area || c === CAST_ID.place) {
      const ch = s.specT[i] > 0; s.specT[i] = 0; chainEnds(w, i);
      // a held Special (Siphon, Mend) ended on release; a Sweep recovers as a Strike does
      const sweeps = !ch && !channelsSpecial(w, i) && (w.seats.weapon[i] !== EL.cold || carries(w)), r = sweeps ? strikeRecovery(w, i) : RHYTHM.recovery;
      // a timed weapon's Sweep winds up from the press, then spins (sweepTick)
      if (!ch && sweeps && sweepSpin(w, i) > 0) {
        const st = Math.round(T(strikeStartup(w, i)) / hasteOf(w, i));
        s.blowK[i] = BLOW_SWEEP; s.blowT[i] = Math.max(st - s.areaHeld[i], snapTicks(w, i, false)) + spinTicks(w, i); return;
      }
      if (!ch) { const [tx, ty] = target(w, i); special(w, i, face, tx, ty); }
      toRecovery(w, i, r, sweeps); return;
    }
    // Shift+LMB held: the wand's Siphon and the hands' Mend channel while it's down.
    if (held & BTN.area && s.areaHeld[i] > TAP && channelsSpecial(w, i)) { specialTick(w, i); return; }
    if (c === CAST_ID.conjure) { if (retreat(w, i, face)) toRecovery(w, i); return; }
    if (c === CAST_ID.self) return; // Space with nothing queued: Defend, when you hold a guard (guardT above)
    if (s.handT[i] > 0) return;
  }
  if (!act) { s.handT[i] = 0; s.blowT[i] = 0; s.blowK[i] = 0; chainEnds(w, i); } // a stun breaks a blow's wind-up, as it does a spell's
  if (!act || !(held & BTN.area)) s.specT[i] = 0;
  if (!s.handT[i]) s.linkTo[i] = -1;
  switch (s.phase[i]) {
    case PHASE.idle: {
      const c = s.bufCast[i];
      if (!act || !c || (s.queueLen[i] === 0 && c !== CAST_ID.conjure)) break;
      const runes = loaded(w, i, CASTS[c]);
      if (!runes) {
        // Too few runes for this spell. A click is refused, so it never goes off later wherever the cursor is by then; a
        // held spell or charge waits as long as Force stays down. why: design/2026-12-26-a-click-short-of-runes-is-refused
        const all = compile(queueOf(w, i), CASTS[c]);
        if (s.bufTicks[i] > 0) short(w, i);
        s.bufTicks[i] = 0;
        if (c !== CAST_ID.force || !(held & BTN.force) || !(all.channel || all.charge)) s.bufCast[i] = 0;
        break;
      }
      const queued = compile(runes, CASTS[c]);
      if (queued.shape === 'none') { s.bufCast[i] = 0; s.bufTicks[i] = 0; w.events.push({ tick: w.clock[0], kind: 'dry', who: i, x: b.x[i], y: b.y[i], look: queued.form, text: 'none', refused: 1 }); break; } // no spell: nothing happens, the runes stay queued
      s.bufCast[i] = 0; s.bufTicks[i] = 0;
      if (!asAimed(w, i, s.bufAim, queued, () => stylePays(w, i, queued))) { // dry: the queue stays, as with no spell. Short of Concentration, the event says how much it needed.
        if (queued.shape === 'blink' && blinkLocked(w, i) > 0) { w.events.push({ tick: w.clock[0], kind: 'dry', who: i, x: b.x[i], y: b.y[i], look: queued.form, text: 'locked', refused: 1 }); break; }
        const need = queued.form === EL.shield && s.conc[i] <= concNeed(w, i, queued) ? concNeed(w, i, queued) : undefined;
        const far = asAimed(w, i, s.bufAim, queued, () => (noRunesToOpen(w, i, queued) ? { text: 'runeless' } : tooFarToOpen(w, i, queued) ? { text: 'far' } : {}));
        const none = CASTING.blinkPerU || CASTING.blinkStops ? { x: b.x[i], y: b.y[i], need } : null; // (short of any Blink at all: you can go nowhere)
        const ghost = queued.shape !== 'blink' ? null : need !== undefined ? none : asAimed(w, i, s.bufAim, queued, () => blinkShort(w, i)); // where it could have gone
        w.events.push({ tick: w.clock[0], kind: 'dry', who: i, x: b.x[i], y: b.y[i], look: queued.form, amount: need ?? ghost?.need, refused: 1, ...far, ...(ghost && { x2: ghost.x, y2: ghost.y }) }); break;
      }
      if (c === CAST_ID.force && trialArm(w, i) && armMatches(s.weapon[i], runes)) {
        payCast(w, i, c, runes);
        chainOn(w, i);
        if (held & BTN.force) s.handT[i] = 1;
        else strikeFrom(w, i, aimFace(w, i), 0);
        break;
      }
      startCast(w, i, c, runes);
      // Instant spells (Blink) go off this very tick.
      if ((s.phase[i] as number) === PHASE.windup && s.timer[i] === 0) windupTick(w, i, held, released, act);
      break;
    }
    case PHASE.windup:
      windupTick(w, i, held, released, act);
      break;
    case PHASE.charge: {
      if (!act) { toRecovery(w, i); break; }
      const spec = specOf(w, i), full = chargeTicks(spec);
      if (held & BTN.force && s.chanTicks[i] < full) { if (++s.chanTicks[i] === full) chargeFull(w, i, spec, runeCount(spec)); break; }
      if (held & BTN.force) break; // fully charged: hold as long as you like
      release(w, i, spec, s.chanTicks[i] / full);
      toRecovery(w, i);
      break;
    }
    case PHASE.channel: {
      const spec = specOf(w, i);
      if (!act) { toRecovery(w, i); break; } // a stun breaks it; its runes are spent
      if (!(held & BTN.force)) {
        // Let go inside the free time: what is left of it comes back in runes (RHYTHM.channelLeast), and all of it when nothing left your hands. A fixture's stream is paid in full.
        if (!possessed(w, i)) refundUnspent(w, i, spec, s.chanTicks[i] ? Math.min(1, Math.max(RHYTHM.channelLeast, s.chanTicks[i] / T(RHYTHM.naturalChannel))) : 0);
        toRecovery(w, i); break;
      }
      // Past the natural duration every rune in the spell costs upkeep from its own element (in
      // proportion to the runes used); it ends when any of them runs dry.
      if (s.chanTicks[i] >= T(RHYTHM.naturalChannel) && spec.form) {
        let dry = false;
        for (let e = 1; e <= KEYED_EL; e++) {
          const c = isStyle(e) ? 0 : poolCost(spec.counts, 0, e); // an Ice rune has no pool: it is paid from Water and from Cold
          if (!c) continue;
          const k = rune(w, i, e);
          s.runes[k] -= (RHYTHM.upkeep * c) / 60;
          w.tally?.runes(w, i, e, (RHYTHM.upkeep * c) / 60);
          if (s.runes[k] <= 0) { s.runes[k] = 0; dry = true; }
        }
        spendJewels(w, i, spec);
        if (dry) { toRecovery(w, i); break; }
      }
      channelTick(w, i, spec, aimFace(w, i));
      echoChannel(w, i, spec, aimFace(w, i)); // Survive's Echo: a free copy trailing your aim
      s.chanTicks[i]++;
      break;
    }
    case PHASE.recover:
      if (s.timer[i] > 0) s.timer[i]--;
      else { s.phase[i] = PHASE.idle; s.cancelAt[i] = 0; }
      break;
  }
}
