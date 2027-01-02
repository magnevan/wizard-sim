/**
 * Your hands: with no runes queued, the cast gestures are weapon moves (grammar v2,
 * docs/explorations/2026-11-05-weapons-review-1.md; the weapons in 2026-11-05-guards.md and
 * 2026-11-05-guards-round-2.md). Runes queued = magic, none = your hands.
 *
 *   RMB tap     Strike   your weapon's swing, or the staff's shove                     1 use
 *   RMB hold    Heavy    charge, then the weapon's own big move                        2 uses
 *   Shift+LMB   Special  a full-circle Sweep for most (2 uses); the spear's javelin; held: the wand's Siphon, the hands' Mend
 *   Shift+RMB   Retreat  your guard's Retreat (guards.ts), or a quick hop back without one
 *   Space       Defend   hold to block with your guard, tap as a hit lands to parry (cast.ts: guardT)
 *
 *   Weapon            Heavy                                               Special
 *   Bare staff        a big shove                                         Sweep
 *   Tide trident      a wave slash rolling along the floor: shoves, soaks Sweep
 *   Healing hands     Healing link: hold to heal the ally under the cursor, no release      Mend: hold to heal allies around you
 *   Frost spear       an impaling dash 2.5x its reach; frozen targets on the way shatter   Javelin (pins, frosts; 2 uses)
 *   Lightning whip    a chain lash: the first target, then up to 3 more   Sweep
 *   Arcane wand       a charged bolt that pierces                                           Siphon: hold, rooted, runes regenerate fast
 *   Ice bow           a drawn lance: one big icicle that pierces its whole line             Hail: icicles rain on a circle at the cursor (2 uses)
 *                     (its Strike: one quick icicle, the fastest shot in hand)
 *   Flame sword       a rolling crescent of flame that ignites, no lingering fire           Sweep
 *   Stone maul        a fissure down one lane, knocking down all in it    Sweep
 */
import { ARMS, CHAIN, FRONT, KNOCK_DECAY, RHYTHM, SIPHON, STATUS, STRUCT, T, LOADOUT } from './config';
import { EL, N_EL, blowKey, formOf, queueFromCounts, weaponKey } from './elements';
import { ARCH } from './archetypes';
import { compile, type SpellSpec } from './compile';
import { blowOf, heldBlow, weaponBlow } from './blows';
import { hit, hitOpts, spellPayload, weaponPayload, type Payload } from './payload';
import { jumpTarget, zap } from './effects';
import { spawnMissile } from './missiles';
import { spawnZone } from './zones';
import { inCone, len } from './geom';
import { addKnock, douse, soakOf } from './hit';
import { friendShare, spared, sparedBy } from './friendly';
import { blocking, grounded, guardDown, guardRetreat, throughFriend } from './guards';
import { fullMask, spawnFront } from './structures';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { passesTear } from './enemy-magic';
import { clipRay } from './walls';
import { carriedBlow, shoveOff } from './gear-blows';
import { CHAINED, carries } from './gear';
import { siphon, siphonTarget } from './held';
import { DT, GUARD, KIND, MAX_SEATS, PF, ZONE, alive, anyRunes, hopSafe, inWay, loseWeapon, mendable, regenRate, runeMax, FRONT_KIND, trialArm, type World } from './world';
import { helped } from './worn';
import { healedInFight } from './fighting';

/** Ticks a press may last and still be a tap (Strike rather than Heavy). */
export const TAP = T(0.25);

const weaponEls = (w: World, i: number): Uint8Array => w.seats.weaponEls.subarray(i * N_EL, i * N_EL + N_EL);
const held = (w: World, i: number): number => (w.seats.weapon[i] && w.seats.weaponUses[i] > 0 ? w.seats.weapon[i] : 0);

function spend(w: World, i: number, uses: number): void {
  const s = w.seats;
  if (trialArm(w, i)) return;
  s.weaponUses[i] -= uses;
  if (s.weaponUses[i] <= 0) loseWeapon(w, i);
}

const move = (w: World, i: number, text: string, look: number, x2?: number, y2?: number, amount?: number) =>
  w.events.push({ tick: w.clock[0], kind: 'move', who: i, x: w.bodies.x[i], y: w.bodies.y[i], x2, y2, text, look, amount });

/**
 * One blow of your conjured weapon, or the staff's shove when you hold none: a physical hit plus the
 * weapon's elements (effects.ts heldBlow, numbers in ARMS.blow*). Spends `uses`, unless it's freeMiss.
 */
function blow(w: World, i: number, face: number, move: string, o: { half?: number; scale?: number; reach?: number; knock?: number; heavy?: boolean }, uses: number): void {
  const met = heldBlow(w, i, face, move, o);
  if (held(w, i) && !(met === 0 && freeMiss(w, i))) spend(w, i, uses);
}

/** Does a blow of seat i's weapon that meets nobody cost it nothing? The plain blade's: it is what you learn to hit with. why: design/2026-12-22-a-miss-shows */
const freeMiss = (w: World, i: number): boolean => held(w, i) === EL.sigil;

/** A weapon that takes runes (world.ts trialArm): what its blade does on top of its element, and the lane a paid Heavy sends out. */
/**
 * A chain of Strikes with the sword or the maul (FRONT.chain): seat i's place in it, 0 to 2. Kept in linkT, which only the healing hands'
 * Link counts in otherwise: the place times CHAINED and the ticks left to go on. The bow counts its own shots (gear.ts).
 */
export const chainAt = (w: World, i: number): number => (FRONT.chain && trialArm(w, i) && w.seats.weapon[i] !== EL.ice ? Math.floor(w.seats.linkT[i] / CHAINED) : 0);
/** A Strike begins: the next of the chain, or its first. */
export function chainOn(w: World, i: number): void {
  const t = w.seats.linkT;
  if (FRONT.chain && trialArm(w, i)) t[i] = (t[i] % CHAINED ? (Math.floor(t[i] / CHAINED) + 1) % 3 : 0) * CHAINED + T(CHAIN.gap);
}
/** Free to strike and not striking, the chain's time runs out. */
export function chainWanes(w: World, i: number): void { const t = w.seats.linkT; if (t[i] % CHAINED && --t[i] % CHAINED === 0) t[i] = 0; }
export const chainEnds = (w: World, i: number): void => { if (FRONT.chain) w.seats.linkT[i] = 0; };

export const TAKES: Record<number, { dmg: number; knock: number; heavyKnock: number; rest: number; kind: number; text: string }> = {
  [EL.fire]: { dmg: 7, knock: 4, heavyKnock: 9, rest: 0.62, kind: FRONT_KIND.crescent, text: 'firewave' },
  [EL.earth]: { dmg: 14, knock: 6, heavyKnock: 12, rest: 1.1, kind: FRONT_KIND.fissure, text: 'fissure' },
  // (carried ones alone, which send no wave: gear-blows.ts)
  [EL.cold]: { dmg: 6, knock: 2, heavyKnock: 9, rest: 0.68, kind: 0, text: '' },
  [EL.lightning]: { dmg: 4, knock: 2, heavyKnock: 5, rest: 0.72, kind: 0, text: '' },
  [EL.ice]: { dmg: 0, knock: 1, heavyKnock: 2, rest: 0.75, kind: 0, text: '' },
};

/**
 * What the lead element makes of such a weapon's tapped blow (FRONT.any 2): its cone (half, turns), and its reach and shove as shares of the
 * weapon's own. Lightning also jumps on, Earth knocks goblins down for EARTH_DOWN s.
 */
export const SHAPED: Record<number, { half?: number; reach?: number; knock?: number }> = {
  [EL.fire]: { reach: 1.25 }, [EL.cold]: { half: 0.5 }, [EL.ice]: { half: 0.5 }, [EL.water]: { half: 0.3, knock: 3 }, [EL.arcane]: { half: 0.04, reach: 2 }, [EL.lightning]: {}, [EL.earth]: { knock: 1.5 },
};
const EARTH_DOWN = 0.8, JUMPS = 3;

/** The blow's spell leaps on from one it harmed who has somebody near, past all the others it did. */
export function jumpOn(w: World, i: number, harmed: readonly number[], p: Payload, scale: number): void {
  const b = w.bodies, visited = [i, ...harmed, ...sparedBy(w, i)];
  let cur = harmed.find((j) => jumpTarget(w, b.x[j], b.y[j], ARMS.lashJump, visited, 0) >= 0) ?? harmed[0];
  for (let n = 0; n < JUMPS; n++) {
    const next = jumpTarget(w, b.x[cur], b.y[cur], ARMS.lashJump, visited, 0);
    if (next < 0) return;
    zap(w, cur, next, p, scale, i); visited.push(next); cur = next;
  }
}

const halves = (id: number): number[] => (id === EL.ice ? [EL.water, EL.cold] : id === EL.steam ? [EL.water, EL.fire] : [id]);

/** The runes seat i's weapon was made with that it can pay a share of now (FRONT.infuse x `scale`), as the spell a blow carries, and what each pool owes once it lands. */
export function infused(w: World, i: number, scale: number): { spec: SpellSpec; costs: [number, number][] } | null {
  const s = w.seats, els = new Uint8Array(N_EL), costs: [number, number][] = [];
  for (let id = 1; id <= N_EL; id++) {
    const n = s.weaponEls[i * N_EL + id - 1];
    if (!n || id === EL.life) continue;
    // Ice and Steam have no pool: both of their halves pay, beside what this blow already owes there
    const owed = halves(id).map((e): [number, number] => [i * N_EL + e - 1, n * FRONT.infuse * scale]);
    if (owed.some(([k, cost]) => s.runes[k] < cost + costs.reduce((a, [o, c]) => a + (o === k ? c : 0), 0))) continue;
    els[id - 1] = n; costs.push(...owed);
  }
  return costs.length ? { spec: compile(queueFromCounts(els), 'conjure'), costs } : null;
}

/** How far such a blow reaches (u): runes make a Strike longer, a Heavy a travelling wave, and the lead rune `lead` of its own or queued ones may make a cut longer. */
export function armReach(w: World, i: number, charge: number | null, spell: SpellSpec | null, lead: number): number {
  const el = w.seats.weapon[i], more = spell ? Math.sqrt(spell.power) : 0;
  if (spell && charge !== null) return (el === EL.earth ? ARMS.quakeRange : ARMS.fireRange) + 2 * charge + more - 1;
  return (blowOf(blowKey(el)).reach * (charge !== null ? ARMS.heavyReach : 1) + more) * ((anyRunes() === 2 && FRONT.gear < 3 && SHAPED[lead]?.reach) || 1);
}

/**
 * A Strike (`charge` null) or a Heavy of such a weapon, with the runes that were queued (`spell`) or none. Runes make a Strike longer and a
 * Heavy a travelling wave. Any blow of the sword and the maul breaks a goblin's wind-up; one of the maul's with runes breaks anybody's.
 */
export function armBlow(w: World, i: number, face: number, charge: number | null, spell: SpellSpec | null): void {
  if (carries(w)) { carriedBlow(w, i, face, charge); return; }
  const el = w.seats.weapon[i], a = TAKES[el], blade = blowOf(blowKey(el)), heavy = charge !== null, quake = el === EL.earth;
  if (spell && heavy) {
    const range = armReach(w, i, charge, spell, 0);
    spawnFront(w, i, spell.counts, face, quake ? ARMS.quakeHalf : ARMS.fireHalf, 1.3 + charge, range, a.kind);
    move(w, i, a.text, anyRunes() ? formOf(spell.counts) : el, w.bodies.x[i] + cosTurns(face) * range, w.bodies.y[i] + sinTurns(face) * range);
    return;
  }
  const at = heavy ? 0 : chainAt(w, i), scale = heavy ? 1.4 + charge : CHAIN.scale[at], own = spell || !FRONT.infuse ? null : infused(w, i, scale), made = spell ?? own?.spec;
  const lead = anyRunes() && made ? formOf(made.counts) : el, shape = (made && anyRunes() === 2 && SHAPED[lead]) || {}, harmed: number[] = [];
  const p = made ? spellPayload(made) : FRONT.infuse ? null : weaponPayload(w.seats.weaponEls, i);
  let reach = armReach(w, i, charge, spell, made ? lead : 0);
  if (shape.reach) reach = clipRay(w, w.bodies.x[i], w.bodies.y[i], cosTurns(face), sinTurns(face), reach, w.bodies.team[i])[0]; // a longer cut stops at rock, as the beam it replaces
  weaponBlow(w, i, face, {
    move: 'strike', look: el, heavy, dmg: a.dmg, knock: (heavy ? a.heavyKnock : a.knock * CHAIN.knock[at]) * (shape.knock ?? 1),
    half: shape.half ?? (heavy ? 0.22 : blade.half), swing: (ARMS.swingHalf as Record<string, number>)[blowKey(el)],
    reach,
    scale, power: own ? FRONT.infuse * scale * 1.6 : undefined, lead: !spell && FRONT.infuse ? (own ? lead : 0) : undefined,
    p, breaks: quake && spell ? 'all' : 'goblins', each: (j) => harmed.push(j),
  });
  if (!harmed.length) return;
  if (own) for (const [k, cost] of own.costs) w.seats.runes[k] -= cost;
  if (!p || !made || anyRunes() !== 2) return;
  if (lead === EL.lightning) jumpOn(w, i, harmed, p, own ? FRONT.infuse * scale : 1);
  if (lead === EL.earth) for (const j of harmed) if (w.bodies.arch[j] === ARCH.swarmer) w.bodies.down[j] = Math.max(w.bodies.down[j], T(EARTH_DOWN));
}

/** u/s of the step up to an enemy, and the share of the weapon's reach it stops at. */
const STEP_SPEED = 14, STEP_TO = 0.8;
/** Whom a blow is meant for: near the cursor (u), or this close to the line of the aim (turns). */
const MEANT = { near: 1.5, turn: 0.08 };

/** Is seat i being carried up to the enemy it strikes at (FRONT.step)? */
export const steppingIn = (w: World, i: number): boolean => FRONT.step > 0 && i < MAX_SEATS && w.seats.blowT[i] > 0 && w.seats.dashT[i] > 0 && trialArm(w, i);

/**
 * A blow (`charge` and `spell` as in armBlow) starts with the sword or the maul: if nobody it is meant for is in reach, and the nearest of them is out of it by FRONT.step at most, you
 * are carried up to that one while the blow winds up. Returns the ticks that takes, 0 for no step. It goes to an enemy or not at all, so it is no way out, and never from behind a raised guard, which would pull you out of a doorway you hold.
 * why: design/2027-01-01-step-in-and-heavier-hits
 */
export function stepIn(w: World, i: number, face: number, charge: number | null, spell: SpellSpec | null): number {
  const b = w.bodies, s = w.seats;
  if (b.heldBy[i] >= 0 || b.root[i] > 0 || blocking(w, i) || s.weapon[i] === EL.ice) return 0; // (a raised shield holds its ground)
  const made = spell ?? (FRONT.infuse ? infused(w, i, charge === null ? CHAIN.scale[chainAt(w, i)] : 1.4 + charge)?.spec : undefined);
  const reach = armReach(w, i, charge, spell, made && anyRunes() ? formOf(made.counts) : 0);
  let at = -1, gap = Infinity;
  for (let j = 0; j < b.kind.length; j++) {
    if (j === i || b.team[j] === b.team[i] || !inWay(w, j) || hopSafe(w, j)) continue;
    const dx = b.x[j] - b.x[i], dy = b.y[j] - b.y[i], turn = Math.abs(((atan2Turns(dy, dx) - face + 1.5) % 1) - 0.5);
    if (turn > MEANT.turn && len(dx - s.aimX[i], dy - s.aimY[i]) > MEANT.near + b.r[j]) continue;
    const g = len(dx, dy) - b.r[j] - reach; // how far out of reach he is
    if (g < gap) { gap = g; at = j; }
  }
  if (at < 0 || gap <= 0 || gap > FRONT.step) return 0;
  gap += blowOf(armKey(w, i)).reach * (1 - STEP_TO);
  const n = Math.max(2, Math.round((gap / STEP_SPEED) * 60));
  const dx = b.x[at] - b.x[i], dy = b.y[at] - b.y[i], d = len(dx, dy);
  if (clipRay(w, b.x[i], b.y[i], dx / d, dy / d, d, b.team[i], true)[1] >= 0) return 0; // (not at a wall with him behind it)
  b.kx[i] = (dx / d) * STEP_SPEED; b.ky[i] = (dy / d) * STEP_SPEED;
  s.dashT[i] = n; // past whoever stands in between (guards.ts phased)
  move(w, i, 'stepin', s.weapon[i], b.x[i] + (dx / d) * gap, b.y[i] + (dy / d) * gap);
  return n;
}
/** Each tick of the step: it keeps its pace and ends at a stand, at once if `broken` (stunned, rooted or held) or as you raise a guard. A wall or a shove ends it too, and the shove then carries you. */
export function stepOn(w: World, i: number, broken: boolean): void {
  broken ||= blocking(w, i);
  const b = w.bodies, s = w.seats, v = len(b.kx[i], b.ky[i]);
  const own = v > STEP_SPEED * (KNOCK_DECAY - 0.02) && v < STEP_SPEED + 0.01; // what last tick's pace has left by now
  const k = !own ? 1 : broken || s.dashT[i] <= 1 ? 0.1 : STEP_SPEED / v;
  if (broken || !own) s.dashT[i] = 0;
  b.kx[i] *= k; b.ky[i] *= k;
}

export function strike(w: World, i: number, face: number): void {
  if (held(w, i) === EL.arcane) { bolt(w, i, face, ARMS.boltScale, false); move(w, i, 'bolt', EL.arcane); spend(w, i, 1); return; } // the wand: a light bolt (the move plays its cast: #7)
  if (held(w, i) === EL.ice) { arrow(w, i, face, ARMS.arrowScale, false); w.seats.bowShot[i] = w.clock[0] + 1; move(w, i, 'arrow', EL.ice); spend(w, i, 1); return; } // the bow: one quick icicle
  blow(w, i, face, 'strike', {}, 1);
}

/**
 * The Ice bow's icicle: a thin shard that flies fast (ARMS.arrowSpeed, quicker than the wand's bolt) and carries
 * the bow's elements. `pierce`: a full draw goes through the first body.
 */
function arrow(w: World, i: number, face: number, scale: number, pierce: boolean): number {
  const dx = cosTurns(face), dy = sinTurns(face), p = weaponPayload(w.seats.weaponEls, i);
  const m = spawnMissile(w, i, p, dx, dy, 2, scale, 0, 0);
  if (m < 0) return -1;
  const mm = w.missiles;
  mm.vx[m] = dx * ARMS.arrowSpeed; mm.vy[m] = dy * ARMS.arrowSpeed; mm.life[m] = T(ARMS.arrowLife);
  mm.r[m] = 0.15; mm.pierce[m] = pierce ? 1 : 0;
  return m;
}

/**
 * The bow's drawn shot (Heavy): a lance, one big icicle that pierces everyone in its line (issue #8: a fan of three was
 * no better than three clicks). The draw makes it harder, wider and longer-flying; walls still stop it.
 */
function lance(w: World, i: number, face: number, charge: number): void {
  const m = arrow(w, i, face, ARMS.lanceScale * (0.6 + 0.4 * charge), true);
  if (m >= 0) { w.missiles.r[m] = ARMS.lanceRadius * (0.6 + 0.4 * charge); w.missiles.life[m] = T(ARMS.lanceLife * (0.7 + 0.3 * charge)); }
  move(w, i, 'volley', EL.ice);
}

/** The Arcane wand's bolt: a light one (Strike) or a charged one that pierces (Heavy). */
function bolt(w: World, i: number, face: number, scale: number, pierce: boolean): void {
  const dx = cosTurns(face), dy = sinTurns(face);
  const m = spawnMissile(w, i, weaponPayload(w.seats.weaponEls, i), dx, dy, 0, scale, 0, 0);
  if (m < 0) return;
  const mm = w.missiles;
  mm.vx[m] = dx * ARMS.boltSpeed; mm.vy[m] = dy * ARMS.boltSpeed; mm.r[m] = pierce ? 0.3 : 0.2; mm.pierce[m] = pierce ? 1 : 0;
}

/** Released after a hold: `charge` 0..1 is how long past a tap it was held, against RHYTHM.chargeMax. */
export function heavy(w: World, i: number, face: number, charge: number): void {
  const el = held(w, i), k = ARMS.heavyScale * (0.6 + 0.4 * charge);
  switch (el) {
    case EL.sigil: blow(w, i, face, 'strike', { scale: ARMS.bladeHeavy * (0.6 + 0.4 * charge), reach: ARMS.heavyReach, heavy: true }, 2); return;
    case 0: blow(w, i, face, 'strike', { scale: k, reach: ARMS.heavyReach, knock: (8 / 3) * k }, 2); return; // the staff's big shove
    case EL.life: return; // the Healing link was the hold itself (holdTick): nothing on release
    case EL.water: case EL.fire: case EL.earth: {
      // a wave from the weapon: the trident's slash, the flame sword's rolling crescent, the maul's fissure down one lane
      const half = el === EL.water ? ARMS.tideHalf : el === EL.fire ? ARMS.fireHalf : ARMS.quakeHalf;
      const range = el === EL.water ? ARMS.tideRange : el === EL.fire ? ARMS.fireRange : ARMS.quakeRange;
      spawnFront(w, i, weaponEls(w, i), face, half, ARMS.waveScale * (0.6 + 0.4 * charge), range);
      move(w, i, el === EL.water ? 'tideslash' : el === EL.fire ? 'firewave' : 'fissure', el, w.bodies.x[i] + cosTurns(face) * range, w.bodies.y[i] + sinTurns(face) * range);
      spend(w, i, 2);
      return;
    }
    case EL.cold: dash(w, i, face, k); spend(w, i, 2); return;
    case EL.ice: lance(w, i, face, charge); spend(w, i, 2); return;
    case EL.lightning: lash(w, i, face, k); spend(w, i, 2); return;
    case EL.arcane: bolt(w, i, face, ARMS.chargedBolt * (0.5 + 0.5 * charge), charge >= 0.5); move(w, i, 'chargedbolt', EL.arcane); spend(w, i, 2); return;
    default: blow(w, i, face, 'strike', { scale: k, reach: ARMS.heavyReach }, 2); return;
  }
}

/** The spear's impaling dash: far forward, through frozen bodies (they shatter), stopping at the first one that isn't. */
function dash(w: World, i: number, face: number, k: number): void {
  const b = w.bodies, x = b.x[i], y = b.y[i], dx = cosTurns(face), dy = sinTurns(face);
  let reach = (STRUCT.reach.cold ?? 2.8) * ARMS.dashMult;
  const [wd, wk] = clipRay(w, x, y, dx, dy, reach, b.team[i], true);
  if (wk >= 0) reach = Math.max(0, wd - b.r[i]);
  const p = weaponPayload(w.seats.weaponEls, i);
  // bodies along the lane, nearest first
  const lane: number[] = [];
  for (let j = 0; j < b.kind.length; j++) {
    if (j === i || !alive(w, j) || passesTear(w, j, w.seats.weaponEls, i) || throughFriend(w, i, j, w.seats.weaponEls, i, dx, dy)) continue;
    const rx = b.x[j] - x, ry = b.y[j] - y, along = rx * dx + ry * dy, side = Math.abs(-rx * dy + ry * dx);
    if (along > 0 && along < reach + b.r[j] && side < b.r[j] + 0.5) lane.push(j);
  }
  lane.sort((a, c) => (b.x[a] - x) * dx + (b.y[a] - y) * dy - ((b.x[c] - x) * dx + (b.y[c] - y) * dy) || a - c);
  let stop = reach;
  for (const j of lane) {
    if (b.frozen[j]) { // straight through: it shatters
      hit(w, j, p, hitOpts(p, i, k * STATUS.shatterMult, dx, dy));
      b.frozen[j] = 0; b.chill[j] = 0;
      w.events.push({ tick: w.clock[0], kind: 'shatter', who: j, x: b.x[j], y: b.y[j] });
      continue;
    }
    hit(w, j, p, hitOpts(p, i, k, dx, dy)); // impaled: the dash ends on it
    addKnock(w, j, dx, dy, 6 * friendShare(w, i, j).push);
    stop = Math.max(0, (b.x[j] - x) * dx + (b.y[j] - y) * dy - b.r[j] - b.r[i] - 0.05);
    break;
  }
  b.kx[i] += dx * stop * 0.14 * 60; b.ky[i] += dy * stop * 0.14 * 60; // your own lunge: not stopped by Anchored
  w.seats.dashT[i] = T(0.3); // through the bodies it shattered (guards.ts phased)
  move(w, i, 'dash', EL.cold, x + dx * stop, y + dy * stop);
}

/** The whip's chain lash: the first body in front within the whip's reach, then up to ARMS.lashJumps more. */
function lash(w: World, i: number, face: number, k: number): void {
  const b = w.bodies, x = b.x[i], y = b.y[i], range = (STRUCT.reach.lightning ?? 3.4) * ARMS.heavyReach, p = weaponPayload(w.seats.weaponEls, i);
  let first = -1, bd = range + 1;
  for (let j = 0; j < b.kind.length; j++) {
    if (j === i || !alive(w, j) || grounded(w, j) || spared(w, i, j) || passesTear(w, j, w.seats.weaponEls, i) || !inCone(x, y, face, 0.12, range, b.x[j], b.y[j], b.r[j])) continue;
    const d = len(b.x[j] - x, b.y[j] - y);
    if (d < bd) { bd = d; first = j; }
  }
  move(w, i, 'lash', EL.lightning, first >= 0 ? b.x[first] : x + cosTurns(face) * range, first >= 0 ? b.y[first] : y + sinTurns(face) * range);
  if (first < 0) { w.events.push({ tick: w.clock[0], kind: 'zap', who: i, x, y, x2: x + cosTurns(face) * range, y2: y + sinTurns(face) * range, look: EL.lightning }); return; }
  zap(w, i, first, p, k * 0.8);
  const visited = [i, first, ...sparedBy(w, i)];
  for (let g = 0; g < MAX_SEATS; g++) if (grounded(w, g)) visited.push(g);
  let cur = first;
  for (let n = 0; n < ARMS.lashJumps; n++) {
    const next = jumpTarget(w, b.x[cur], b.y[cur], ARMS.lashJump * (1 + 0.5 * soakOf(w, cur)), visited, 0);
    if (next < 0) break;
    zap(w, cur, next, p, k * 0.6, i);
    visited.push(next);
    cur = next;
  }
}

/** Each tick RMB is held past a tap: the Healing link (Life) finds and holds an ally. */
export function holdTick(w: World, i: number): void {
  const s = w.seats, b = w.bodies;
  if (held(w, i) !== EL.life) { s.linkTo[i] = -1; return; }
  const x = b.x[i], y = b.y[i];
  if (s.linkTo[i] < 0) {
    // the ally under (or near) the cursor, within the link's range
    const cx = x + s.aimX[i], cy = y + s.aimY[i];
    let best = -1, bd = ARMS.linkPick;
    for (let j = 0; j < MAX_SEATS; j++) {
      if (j === i || !s.active[j] || b.kind[j] !== KIND.wizard || !mendable(w, j) || b.team[j] !== b.team[i]) continue;
      const d = len(b.x[j] - cx, b.y[j] - cy);
      if (d < bd && len(b.x[j] - x, b.y[j] - y) <= ARMS.linkRange) { bd = d; best = j; }
    }
    if (best < 0) return;
    s.linkTo[i] = best; s.linkT[i] = 0;
    move(w, i, 'link', EL.life, b.x[best], b.y[best]);
  }
  const j = s.linkTo[i], dx = b.x[j] - x, dy = b.y[j] - y, d = len(dx, dy);
  // It holds while they move, up to the link's range or until a wall comes between you.
  const walled = d > 1e-6 && clipRay(w, x, y, dx / d, dy / d, d, b.team[i])[1] >= 0;
  if (b.kind[j] !== KIND.wizard || !mendable(w, j) || d > ARMS.linkRange || walled) { s.linkTo[i] = -1; move(w, i, 'linkbreak', EL.life, b.x[j], b.y[j]); return; }
  w.tally?.heal(w, j, i, Math.max(0, Math.min(ARMS.linkHeal / 60, b.maxHp[j] - b.hp[j])), null);
  b.hp[j] = Math.min(b.maxHp[j], b.hp[j] + ARMS.linkHeal / 60); helped(w, j, i); healedInFight(w, i, j);
  if (s.linkT[i] % 30 === 0) w.events.push({ tick: w.clock[0], kind: 'heal', who: j, src: i, x: b.x[j], y: b.y[j], amount: ARMS.linkHeal / 2, look: EL.life });
  if (++s.linkT[i] % 60 === 0) spend(w, i, ARMS.linkUses);
}

export function special(w: World, i: number, face: number, tx: number, ty: number): void {
  const b = w.bodies, el = held(w, i);
  if (carries(w) && el === EL.ice) { shoveOff(w, i, face); return; }
  if (el === EL.cold && !carries(w)) { // the spear's javelin: an ice copy splits off and flies; the spear stays in your hand
    const dx = tx - b.x[i], dy = ty - b.y[i], d = len(dx, dy);
    const ux = d > 1e-6 ? dx / d : cosTurns(face), uy = d > 1e-6 ? dy / d : sinTurns(face);
    const m = spawnMissile(w, i, weaponPayload(w.seats.weaponEls, i), ux, uy, 2, 1, 0, 0);
    if (m >= 0) {
      const mm = w.missiles;
      mm.vx[m] = ux * ARMS.javelinSpeed; mm.vy[m] = uy * ARMS.javelinSpeed; mm.life[m] = T(1.1); mm.r[m] = 0.22; mm.flags[m] |= PF.pin;
    }
    move(w, i, 'javelin', EL.cold, tx, ty);
    spend(w, i, ARMS.javelinUses);
    return;
  }
  if (el === EL.ice) { // the bow's Hail: an arrow lobbed at the cursor marks a circle there, then icicles rain on it
    const z = spawnZone(w, ZONE.hail, i, weaponPayload(w.seats.weaponEls, i), tx, ty, ARMS.hailRadius, T(ARMS.hailFall), T(ARMS.hailFuse));
    if (z >= 0) w.zones.scale[z] = ARMS.hailScale / ARMS.hailPulses;
    move(w, i, 'hail', EL.ice, tx, ty);
    spend(w, i, 2);
    return;
  }
  if (el === EL.arcane || el === EL.life) return; // Siphon and Mend are held (specialTick); a tap does nothing
  blow(w, i, face, 'sweep', { half: 0.5, scale: ARMS.sweepScale, reach: sweepReach(w, i) }, 2); // a full circle round you, your partner too
}

/** How far (u) seat i's Strike catches a body's rim now. */
export const strikeReach = (w: World, i: number): number => blowOf(armKey(w, i)).reach;
/** How far (u) seat i's Sweep catches a body's rim now. */
export const sweepSpan = (w: World, i: number): number => blowOf(armKey(w, i)).reach * sweepReach(w, i);
/** How far a Sweep reaches, times the Strike's reach. */
const sweepReach = (w: World, i: number): number => (held(w, i) === EL.sigil ? ARMS.bladeSweepReach : 1);

/** A timed weapon's Sweep spin (s, ARMS.sweepSpin), or 0 for a weapon whose Sweep lands all at once. */
export const sweepSpin = (w: World, i: number): number => (carries(w) && held(w, i) === EL.cold ? LOADOUT.spearSpin : ARMS.sweepSpin[armKey(w, i)] ?? 0);
/**
 * How far round (turns) a timed Sweep's blade has gone at share u of its spin, as the body turns: starting at `fling`
 * turns per spin (ARMS.sweepFling; 0 eases in from rest) and easing out to a stop.
 */
export const sweepTurn = (u: number, fling = 0): number => { const k = Math.max(0, Math.min(1, u)); return k * (fling + k * (3 - 2 * fling + k * (fling - 2))); };
/** A weapon's Sweep fling (ARMS.sweepFling) by its element's name. */
export const sweepFling = (key: string): number => ARMS.sweepFling[key] ?? 0;
/**
 * One tick of a timed Sweep's spin, from share u0 to u1 of it: the blade turns from `face0` (the facing it started
 * on) against the clock, hitting each body as it passes that body's bearing. The first tick sends the move event.
 * Returns how many bodies it met.
 */
export function sweepSlice(w: World, i: number, face0: number, u0: number, u1: number): number {
  return heldBlow(w, i, face0, 'sweep', { half: 0.5, scale: ARMS.sweepScale, reach: sweepReach(w, i), arc: [sweepTurn(u0, sweepFling(armKey(w, i))), sweepTurn(u1, sweepFling(armKey(w, i)))] });
}
/** A timed Sweep's spin is done: it spends its 2 uses (the last takes the weapon), unless it met nobody and that is free. */
export function sweepEnd(w: World, i: number, met: boolean): void { if (held(w, i) && (met || !freeMiss(w, i))) spend(w, i, 2); }

/** Does seat i's weapon have a held Special (the wand's Siphon, the hands' Mend)? */
export const channelsSpecial = (w: World, i: number): boolean => held(w, i) === EL.arcane || held(w, i) === EL.life;

/**
 * Each tick Shift+LMB is held past a tap with a channelling weapon. Siphon (SIPHON): aimed at a wizard holding magic it strips
 * that magic into your regen; aimed at nothing you stand still and your runes regenerate ARMS.siphonMult times as fast.
 * why: code/2026-12-21-arcane-gear. Mend: allies around you (not you) heal while you
 * walk slowly. Either costs uses each second.
 */
export function specialTick(w: World, i: number): void {
  const s = w.seats, b = w.bodies, el = held(w, i);
  const t = s.specT[i]++;
  if (el === EL.arcane) {
    // Siphon: on a body holding magic it strips that magic into your regen; on nothing you stand rooted and regenerate faster (walkMult roots you)
    const at = siphonTarget(w, i);
    if (at >= 0) { if (t % Math.max(1, T(SIPHON.every)) === 0) siphon(w, i, at); }
    else {
      const full = fullMask(w, i);
      for (let e = 1; e <= N_EL; e++) {
        if (e !== EL.sigil) s.runes[i * N_EL + e - 1] = Math.min(runeMax(w, i, e), s.runes[i * N_EL + e - 1] + (regenRate(w, i, e, full) * (ARMS.siphonMult - 1)) / 60);
      }
    }
    if (t % 30 === 0) move(w, i, 'siphon', EL.arcane);
    if (t > 0 && t % 60 === 0) spend(w, i, ARMS.siphonUses);
    return;
  }
  // Every rune past the first heals more; Water or Cold in the hands also puts out burning, Fire dries and thaws.
  const els = weaponEls(w, i);
  let runes = 0;
  for (let e = 0; e < N_EL; e++) runes += els[e];
  const heal = (ARMS.auraHeal / 60) * (1 + ARMS.specialRune * Math.max(0, runes - 1));
  const cools = els[EL.cold - 1] > 0 || els[EL.ice - 1] > 0, wets = els[EL.water - 1] > 0, warmth = els[EL.fire - 1] > 0;
  for (let j = 0; j < MAX_SEATS; j++) {
    if (j === i || !s.active[j] || b.kind[j] !== KIND.wizard || !mendable(w, j) || b.team[j] !== b.team[i]) continue;
    if (len(b.x[j] - b.x[i], b.y[j] - b.y[i]) > ARMS.auraRange) continue;
    if (cools) b.burn[j] = 0; else if (wets) douse(w, j);
    if (warmth) { b.wet[j] = 0; b.chill[j] = 0; b.frozen[j] = 0; }
    w.tally?.heal(w, j, i, Math.max(0, Math.min(heal, b.maxHp[j] - b.hp[j])), null);
    b.hp[j] = Math.min(b.maxHp[j], b.hp[j] + heal); helped(w, j, i); healedInFight(w, i, j);
    if (t % 30 === 0) w.events.push({ tick: w.clock[0], kind: 'heal', who: j, src: i, x: b.x[j], y: b.y[j], amount: ARMS.auraHeal / 2, look: EL.life });
  }
  if (t % 30 === 0) move(w, i, 'mend', EL.life, b.x[i], b.y[i], ARMS.auraRange);
  if (t > 0 && t % 60 === 0) spend(w, i, ARMS.auraUses);
}

/** Where a guardless hop made now would put wizard i, down on open ground: away from the way they face. */
export function hopLanding(w: World, i: number): [number, number] {
  const b = w.bodies, face = atan2Turns(w.seats.aimY[i], w.seats.aimX[i]), far = (ARMS.retreatPush * DT) / (1 - KNOCK_DECAY);
  return [b.x[i] - cosTurns(face) * far, b.y[i] - sinTurns(face) * far];
}

/** Shift+RMB with nothing queued: your guard's Retreat, or a quick hop backwards without one. False when the shield's hop still rests (FRONT.leapRest): refused, at no cost. */
export function retreat(w: World, i: number, face: number): boolean {
  const s = w.seats;
  if (s.guard[i] && !guardDown(w, i) && !(carries(w) && s.guard[i] === GUARD.prism)) {
    if (FRONT.leapBack && s.guard[i] === GUARD.bulwark && s.retreatT[i] > 0) { w.events.push({ tick: w.clock[0], kind: 'dry', who: i, x: w.bodies.x[i], y: w.bodies.y[i], text: 'rest', refused: 1 }); return false; }
    if (!s.guardCd[i]) guardRetreat(w, i, face);
  }
  else {
    // the hop: it replaces whatever was carrying you, and protects unless the last safe window is too recent (ARMS.hopGap)
    s.hopT[i] = T(ARMS.hopSafe);
    if (!s.hopCd[i]) s.hopCd[i] = T(ARMS.hopSafe) + T(ARMS.hopGap);
    w.bodies.vx[i] = w.bodies.vy[i] = 0;
    w.bodies.kx[i] = -cosTurns(face) * ARMS.retreatPush; w.bodies.ky[i] = -sinTurns(face) * ARMS.retreatPush;
  }
  return true;
}

/**
 * The recovery (s) after a Strike or Sweep with seat i's weapon (the staff's with none): its follow-through,
 * drawn as the weapon swinging back to rest (ARMS.strikeRecovery). Heavies and Specials keep RHYTHM.recovery.
 */
export function strikeRecovery(w: World, i: number): number {
  const el = held(w, i), t = ARMS.strikeRecovery as Record<string, number>;
  if (trialArm(w, i)) return TAKES[el].rest * (FRONT.chain ? CHAIN.rest[chainAt(w, i)] : 1);
  return t[el ? blowKey(el) : 'staff'] ?? RHYTHM.recovery;
}

/** How far a held RMB has charged a Heavy (0 at the end of the tap window, 1 when full). */
export const heavyCharge = (held: number): number => Math.max(0, Math.min(1, (held - TAP) / T(RHYTHM.chargeMax)));

/** The element name a weapon's per-weapon tables are keyed by ('staff' with none held). */
const armKey = (w: World, i: number): string => { const el = held(w, i); return el ? weaponKey(el) : 'staff'; };
/** A timed weapon's Strike startup (s, ARMS.strikeStartup; the bow's longer when it must be raised first), or 0 for a weapon that strikes on the release. */
export const strikeStartup = (w: World, i: number): number => { const k = armKey(w, i); return k === 'ice' && !bowDrawn(w, i) ? ARMS.bowRaise : (ARMS.strikeStartup[k] ?? 0) * CHAIN.startup[chainAt(w, i)]; };
/** Is seat i's bow drawn: a shot within ARMS.bowLinger, or its aim on an enemy in range (the view raises it then too)? */
export function bowDrawn(w: World, i: number): boolean {
  const s = w.seats, b = w.bodies;
  if (s.bowShot[i] && w.clock[0] + 1 - s.bowShot[i] < T(ARMS.bowLinger)) return true;
  const dx = cosTurns(b.face[i]), dy = sinTurns(b.face[i]), range = ARMS.arrowSpeed * ARMS.arrowLife * ARMS.bowAimReach;
  for (let j = 0; j < b.kind.length; j++) {
    if (!b.kind[j] || j === i || b.team[j] === b.team[i] || b.downed[j] || b.kind[j] === KIND.wizard || passesTear(w, j, s.weaponEls, i)) continue;
    const rx = b.x[j] - b.x[i], ry = b.y[j] - b.y[i], along = rx * dx + ry * dy;
    if (along > 0 && along < range && Math.abs(-rx * dy + ry * dx) < ARMS.bowAimSide + b.r[j]) return true;
  }
  return false;
}
/** A timed weapon's snap (s): the Strike's swing from its cocked pose to contact, or the Heavy's from the charge pose. */
export const blowSnap = (w: World, i: number, heavyBlow: boolean): number => (heavyBlow ? ARMS.heavySnap : ARMS.strikeSnap)[armKey(w, i)] ?? 0;
/** A timed weapon's charge stage after `held` ticks: 0 a tap, 1 the pose, 2 the second stage, 3 full. */
export const chargeStage = (held: number): number => (held <= TAP ? 0 : held >= TAP + T(RHYTHM.chargeMax) ? 3 : held >= T(ARMS.chargeStage2) ? 2 : 1);
/** A timed weapon's Heavy power snaps to its stage: what the pose shows is what lands. */
export const stagedCharge = (held: number): number => [0, 0, 0.5, 1][chargeStage(held)];
