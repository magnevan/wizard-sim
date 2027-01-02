/**
 * What a spell does to a body it touches: damage, healing and statuses, element by element
 * (the rules' PAYLOAD table). Harm lands on whoever is hit, an ally by FRIENDLY's shares
 * (none, as the game is). A Life spell only heals, and its other elements only help.
 */
import { possessed } from './possess';
import { ARMS, CASTING, COMBAT, DAMAGE, DISRUPT, GEAR, JOBS, PERKS, STATUS, STRUCT, T } from './config';
import { tideHarm, tideMore } from './tide';
import { EL, N_EL, elementName, formCurve, formOf } from './elements';
import { ARCH, ARCHETYPES } from './archetypes';
import { coverFor, guardMeets, metAt, wearGuard } from './jobs';
import { disruptShare } from './walls';
import { disruptSeat } from './held';
import { friendShare } from './friendly';
import { meetRing } from './court-ring';
import { hitsIce } from './sledge';
import { hitsBell } from './bell-cook';
import { solidShare } from './shades';
import { hitsDoor } from './doors';
import { disruptEnemy, shutRift } from './enemy-magic';
import { RES, anchored, bless, colOf, guardBeam, prismRaised, resist, taken, takenPlus, unburnable, wardPoints, warm } from './guards';
import { bulldozes, openPrice } from './auras';
import { answerTo, endWard, lets, payWards, wardsOn, type Bill, type Answer } from './wards';
import { nextFloat } from './rng';
import { BURN } from './tally';
import { isRival, EV, KIND, MAX_SEATS, PU, WARD, hopSafe, isApart, normalHp, shapes, sinkOf, sinking, stackOf, wearPlace, type World } from './world';
import { helped } from './worn';
import { healedInFight, metInFight } from './fighting';
import { noMoreFreezes, rivalHarm } from './rivals';

export interface HitOpts {
  /** Multiplier on everything (channels pass DT x rate, charge and spread pass their share). */
  scale: number;
  heal: boolean;
  scald: boolean;
  freeze: boolean;
  /** From a conjured weapon: damage by weaponRunes instead of the forms' curves. */
  arm?: boolean;
  /** From a spell, or an orb, aura or wall one made: DAMAGE per rune, and `scale` carries its form's number. Anything else hits by GEAR. */
  spell?: boolean;
  /** Body index of the caster, or -1. */
  source: number;
  /** Direction of travel, for Push. */
  dirX: number; dirY: number;
  /** Push strength (u/s per water rune), 0 for none. */
  push: number;
  /** Status durations scale with this too (channels apply statuses per tick). */
  statusScale?: number;
  /** Statuses only, no damage: the outer ring of a carried rock's splash (effects.ts splash). */
  noDamage?: boolean;
  /** An enemy's arrow or bolt (Payload.shot). */
  shot?: boolean;
  /** No ward on the target meets this hit: the shield fight's volley, which counts a ward itself (FLAME.warded). */
  pastWards?: boolean;
  /** A shot, beam or spray arriving along (dirX, dirY): a shieldbearer's guard can block it from the front. */
  frontal?: boolean;
  /** A ring or a burst running out over the ground from its caster along (dirX, dirY): a wheel stops it, for whoever is behind it too (jobs.ts); no other guard does. */
  wave?: boolean;
  /** Its Fire burns nobody on (a made fight's blast, whose harm is told as a number). */
  flash?: boolean;
  /** False: Earth in it doesn't knock the body down (Bruise, Earth on yourself). */
  down?: boolean;
  /** false: Ice in it doesn't shatter the frozen (an aura's or a wall's steady stab would undo a friend's freeze). */
  shatter?: boolean;
  /**
   * A weapon blow's physical damage (blows.ts). Stone armour's slab meets it together with the elements' damage, so one
   * blow wears one slab, and then sets `met`: the physical damage is in what this hit deals (its share of what breaks
   * through lands as it is, without the elements' shatter). Ignored by every other hit.
   */
  blow?: { dmg: number; met: boolean; stopped?: boolean; past?: number };
}

const c = (els: Uint8Array, at: number, id: number) => els[at * N_EL + id - 1];

/** A weapon's deepest element: the most runes among those that deal damage; the form wins a tie, then the first. */
export function deepest(els: Uint8Array, at: number, form: number): number {
  let best = 0, most = 0;
  for (let id = 1; id <= N_EL; id++) {
    const n = GEAR[elementName(id)] > 0 ? c(els, at, id) : 0;
    if (n > most || (n > 0 && n === most && id === form)) { best = id; most = n; }
  }
  return best;
}

/** What n runes of an element count for in a weapon's damage (ARMS.deepRune, wideShare). */
export const weaponRunes = (n: number, deep: boolean): number => (n <= 0 ? 0 : deep ? 1 + ARMS.deepRune * (n - 1) : ARMS.wideShare * n);

/**
 * How the current hit is delivered (HIT_KIND), set by the effect code just before it hits, so a
 * death can tell a boulder from an earthquake. Not state: it is set and read within one call.
 */
export const HIT_KIND = { other: 0, missile: 1, burst: 2, channel: 3, arc: 4, melee: 5, wave: 6, /** The troll's fists, which throw what they kill. */ smash: 7 } as const;
let hitKind = 0;
export function setHitKind(k: number): void { hitKind = k; }
/** The current hit kind, so a client stepping a second world (the help panel's previews) can put it back afterwards. */
export const hitKindNow = (): number => hitKind;
/** The body whose last hit was only what its guard let through (-1 for none): hitEvent tells the view. */
let leaked = -1;
export const leakedTo = (i: number): boolean => leaked === i;

/**
 * Stone armour's current slab meets a blow of `d` on seat `seat` (STRUCT.slabs): returns what reaches the wearer, 0 when the
 * slab stops it whole. Wears the slab (by `wear` of the blow, a friend's: friendShare), breaks it past what is left, and breaks the armour with its last slab.
 * why: design/2026-12-13-stone-ward-slabs
 */
export function slabBlock(w: World, seat: number, d: number, wear = 1, src = -1): number {
  const s = w.seats, b = w.bodies;
  const k = wardsOn(w, seat, WARD.stone)[0] ?? -1; // the oldest armour wears first
  if (k < 0) return d;
  if (d <= 0) return 0;
  const slab = s.wardMax[k] / STRUCT.slabs, left = Math.ceil(s.wardHp[k] / slab - 1e-9);
  const rem = s.wardHp[k] - slab * (left - 1);
  const pass = Math.max(0, d - rem * STRUCT.slabAllowance);
  s.wardHp[k] -= Math.min(d, rem) * wear;
  w.tally?.held(w, seat, s.wardBy[k], (d - pass) * wear, 'stone', src);
  if (s.wardHp[k] <= 1e-9) {
    s.wardHp[k] = 0; endWard(w, k);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x: b.x[seat], y: b.y[seat], amount: 0.7, look: EL.shield });
  }
  return pass;
}

/**
 * A general ward (Shield alone) softens a physical blow of `d` on seat `seat` by STRUCT.wardSoftens and pays for what it turned
 * away, as for magic (several split it; `wear` as in slabBlock); returns what reaches the wearer. Any other ward (or none) leaves `d` as it is.
 * why: design/2026-12-21-general-ward-softens-blows
 */
export function softenBlow(w: World, seat: number, d: number, wear = 1, src = -1): number {
  if (d <= 0) return d;
  const a = answerTo(w, wardsOn(w, seat, WARD.ward), EL.earth, true), past = d * lets(a);
  payWards(w, [{ on: seat, a, held: (d - past) * wear, got: past * wear }], src);
  return past;
}

/**
 * Applies the payload in `els` (9 counts at slot `at`) to body `t`.
 * Returns the damage dealt (negative for healing), for events.
 */
export function applyHit(w: World, t: number, els: Uint8Array, at: number, o: HitOpts): number {
  const b = w.bodies;
  if (leaked === t) leaked = -1;
  if (b.kind[t] === KIND.none || possessed(w, t) || hopSafe(w, t) || (!o.heal && w.mode.unhurt?.(w, t))) return 0;
  if (w.sledge && hitsIce(w, t, els, at, o)) return 0; // (all of it: his share below is of what goes on through)
  if (w.bell && hitsBell(w, t, els, at, o)) return 0;
  const given = o; // (what leaks through a guard is hit for again, and takes the mode's share then)
  if (w.mode.share && !o.heal) { const k = w.mode.share(w, t, o.source, els, at, o.scale, o.spell); if (k !== 1) o = { ...o, scale: o.scale * k }; }
  if (!o.heal && w.rivals) o = { ...o, scale: o.scale * rivalHarm(w, o.source) };
  if (w.shades && !o.heal) { const k = solidShare(w, t); if (!k) return 0; if (k !== 1) o = { ...o, scale: o.scale * k, statusScale: (o.statusScale ?? 1) * k }; }
  if (b.downed[t] && sinkOf(w) && !(o.heal && sinking(w, t))) return 0; // below zero nothing makes it worse but time, and once out nothing helps
  if (isApart(w, t)) return 0;
  if (!o.heal) metInFight(w, o.source, t);
  if (b.kind[t] === KIND.ally && ARCHETYPES[b.arch[t]].shrugs) { if (!o.heal) b.lastHit[t] = w.clock[0]; return 0; }
  const ss = o.statusScale ?? 1;
  const tick = w.clock[0];
  let water = c(els, at, EL.water), fire = c(els, at, EL.fire), cold = c(els, at, EL.cold), ice = c(els, at, EL.ice);
  let lightning = c(els, at, EL.lightning), earth = c(els, at, EL.earth);
  const arcane = c(els, at, EL.arcane), life = c(els, at, EL.life), per = o.spell ? DAMAGE : GEAR;
  const s = w.seats, src = o.source;
  const arch = b.kind[t] === KIND.enemy || b.kind[t] === KIND.ally ? ARCHETYPES[b.arch[t]] : null;
  // A guard blunts the shots, beams and sprays that come from in front of it, and wears by what it stops;
  // a wheel bearer's stops them whole for those behind him (jobs.ts).
  // why: design/2026-12-26-shields-give-way
  if (arch && (o.frontal || o.wave) && (o.dirX || o.dirY) && b.kind[t] === KIND.enemy && !(src >= 0 && b.team[src] === b.team[t])) {
    const by = coverFor(w, t, src, o.dirX, o.dirY), covered = by >= 0;
    if (covered || (arch.guard && (o.frontal || b.arch[t] === ARCH.wheeler) && guardMeets(w, t, o.dirX, o.dirY))) {
      if (tick % 20 === 0 || ss >= 1) w.events.push({ tick, kind: 'fizzle', who: t, x: b.x[t], y: b.y[t], ev: EV.blocked, text: 'Blocked', shape: hitKind, src, by: covered ? by : t, look: deepest(els, at, 0), ...metAt(w, covered ? by : t, t, o.dirX, o.dirY) });
      if (covered || o.heal) return 0;
      const leaks = Math.max(0.01, JOBS.guardLeaks), dealt = applyHit(w, t, els, at, { ...given, scale: given.scale * leaks, statusScale: ss * leaks, frontal: false, wave: false });
      wearGuard(w, t, dealt * (1 / leaks - 1));
      leaked = t;
      return dealt;
    }
  }
  if (o.frontal && !o.heal && (o.dirX || o.dirY) && w.mode.blocks?.(w, t, o.dirX, o.dirY)) {
    if (w.clock[0] % 20 === 0 || (o.statusScale ?? 1) >= 1) w.events.push({ tick, kind: 'fizzle', who: t, x: b.x[t], y: b.y[t], ev: EV.blocked, text: 'Blocked' }); // a channel hits every tick
    return 0;
  }
  const srcSeat = src >= 0 && src < MAX_SEATS ? src : -1, tSeat = t < MAX_SEATS ? t : -1;
  // A guard (guards.ts): Clear lets allies' beams through harmlessly; a raised Prism stops them from the front. Resistances below.
  const guard = tSeat >= 0 ? s.guard[tSeat] : 0;
  if (guard && !o.heal && hitKind === HIT_KIND.channel && o.frontal) {
    const k = guardBeam(w, tSeat, src, els, at, o.scale, o.dirX, o.dirY, o.spell);
    if (k === 0) return 0;
    if (k !== 1) o = { ...o, scale: o.scale * k };
  }
  // A portal's tear: Arcane from the other side shuts it, and nothing else touches it (enemy-magic.ts).
  if (arch?.onlyArcane) {
    if (arcane && !o.heal && w.magic?.tear[t] && !(src >= 0 && b.team[src] === b.team[t])) shutRift(w, w.magic.tear[t] - 1);
    return 0;
  }
  // A door the dead carry (doors.ts) has its own answer to each element; what has none stops at the wood.
  if (arch?.wood) {
    if (!o.heal && !(src >= 0 && b.team[src] === b.team[t]) && hitsDoor(w, t, src, fire * o.scale, water * o.scale, earth * o.scale, cold * o.scale, ice * o.scale, lightning * o.scale) && (tick % 20 === 0 || ss >= 1)) w.events.push({ tick, kind: 'fizzle', who: t, x: b.x[t], y: b.y[t], ev: EV.blocked, text: 'Blocked' });
    return 0;
  }
  // The armillary's loose ring: a wizard's Earth moves it, and nothing hurts it (court-ring.ts).
  if (arch?.onlyEarth) {
    if (!(src >= 0 && b.team[src] === b.team[t])) meetRing(w, t, earth > 0, fire ? EL.fire : water ? EL.water : cold || ice ? EL.cold : lightning ? EL.lightning : arcane ? EL.arcane : life ? EL.life : 0);
    return 0;
  }
  // Enemy blows and arrows are physical, whatever they carry; a caster's spell (casters.ts) is its element.
  const physical = o.shot || (!o.spell && src >= MAX_SEATS && b.kind[src] === KIND.enemy);

  // Spell shaping (a plain blade held once the technique is unlocked): your harm spares allies, your heals spare enemies.
  if (srcSeat >= 0 && shapes(w, srcSeat) && t !== src) {
    const same = b.team[t] === b.team[src];
    if (o.heal ? !same : same) return 0;
  }

  if (o.heal) {
    // Support: Life heals; the lending elements only help (Rescue spray, Healing spray).
    const amount = COMBAT.healPerLife * life * o.scale;
    w.tally?.heal(w, t, src, Math.max(0, Math.min(amount, b.maxHp[t] - b.hp[t])), { els, at, spell: o.spell, arm: o.arm });
    b.hp[t] = Math.min(b.maxHp[t], b.hp[t] + amount);
    helped(w, t, src); healedInFight(w, src, t);
    // Water in a heal douses, and its push shoves back only enemies (the Rescue spray clears space); Cold cools the burning
    if (water) { douse(w, t); if (o.source >= 0 && b.team[t] !== b.team[o.source]) addKnock(w, t, o.dirX, o.dirY, o.push * water * ss); }
    if (cold) b.burn[t] = 0;
    if (fire) { b.wet[t] = 0; b.frozen[t] = 0; b.chill[t] = 0; }
    bless(w, t, els, at, o.scale); // and every other element builds up its resistance (the imbue)
    return -amount;
  }

  // A ward resists the elements it was made with (stone armour: Earth, the physical, plus its coats); Arcane has no element to
  // refuse, so its own share of a spell meets no ward (an Arcane coat resists its disruption instead, held.ts) and the rest of the spell does; a
  // wizard's gear with Arcane in it meets none at all. Blows and arrows pass a specific ward (stone armour is the ward against them), but a
  // general ward (Shield alone) softens every element and every blow. An enemy's arrow is such a blow: the Arcane it carries is what it
  // disrupts with, not a way past a ward or a slab.
  // why: design/2026-12-21-general-ward-softens-blows
  const blowHit = physical || o.blow !== undefined || hitKind === HIT_KIND.melee;
  const meets = wearPlace(w, t) >= 0 && !o.pastWards && (o.spell || !arcane || physical), stone = meets && wardsOn(w, t, WARD.stone).length > 0;
  const harm = tideHarm(w, srcSeat, t), more = tideMore(w, srcSeat, t);
  const ff = friendShare(w, src, t), power = o.scale * ff.damage; // wards and armour meet the whole hit, so what they stop of it doesn't hang on ff.damage; what lands and what they pay does
  const glass = meets ? wardsOn(w, t, WARD.ward) : [], answers: Answer[] = []; // which of them answer each element (wards.ts)
  for (let id = 1; id <= N_EL; id++) answers[id] = answerTo(w, glass, physical && id === EL.arcane ? EL.earth : id, blowHit); // (no ward answers Arcane as magic)
  /** The share of element `id`'s own effect a ward lets through: as much as of its damage. why: design/2026-12-23-wards-stop-effects-too */
  const past = (id: number): number => lets(answers[id]);
  const bills: Bill[] = []; // what the wards held off and what came through them
  let dmg = 0, bare = 0, fireD = 0, arcD = 0; // the damage, and what it is with no glass ward; Fire's share, for the burn pool, and Arcane's
  const form = formOf(els, at), deep = o.arm ? deepest(els, at, form) : 0;
  for (let id = 1; id <= N_EL; id++) {
    const n = c(els, at, id);
    // The form element grows on its curve (elements.ts formCurve). The rest add a rune's worth each.
    let d = per[elementName(id)] * (o.arm ? weaponRunes(n, id === deep) : id === form && n > 1 ? formCurve(form, n, COMBAT.formScaling) : n);
    if (arch && id === EL.fire && arch.fireMult !== undefined) d *= arch.fireMult;
    if (arch && (id === EL.cold || id === EL.ice) && arch.coldMult !== undefined) d *= arch.coldMult;
    if (arch?.onlyFire && id !== EL.fire) d = 0; // a bramble: only fire hurts it
    if (id === EL.arcane && tSeat >= 0 && prismRaised(w, tSeat)) d *= 1 - ARMS.prismBlock; // the Prism raised: the anti-magic guard turns most of it away, disruption with it
    // a guard's resistance, a heal's lent one, and a ward's (its points added on the same scale: wardPoints)
    const a = answers[id], xw = a.points; // stone armour blocks instead (slabBlock)
    if (d) {
      const col = physical ? RES.physical : colOf(id), plain = col >= 0 ? d * taken(w, t, col) : d;
      d = xw ? d * takenPlus(w, t, col, xw) : plain * lets(a);
      bare += plain;
      // Cold and Water give up damage for their effect, and a ward that stops it pays as for a full rune (Water in steam or ice has none, so there it pays for its damage)
      const price = (id === EL.cold || (id === EL.water && !o.scald && !o.freeze)) ? CASTING.wardRune / per[elementName(id)] : 1;
      if (a.by.length) bills.push({ on: t, a, held: (plain - d) * price, got: d * price, kept: plain - d });
      if (id === EL.fire) fireD = xw ? plain : d; // a specific ward meets the burn as it burns (tickStatuses), not twice
      if (id === EL.arcane) arcD = d;
    }
    dmg += d;
  }
  const steamed = o.scald && !o.spell ? STATUS.steamDamage : 1, wardScale = o.scale * steamed; // a ward pays for the damage as it lands, steam's below
  const arcShare = dmg > 0 ? arcD / dmg : 0;
  const kept = dmg > 0 ? bare / dmg : 0; // the bare hit's size against what the wards let through
  dmg *= o.scale;
  // Glass heart (survive): your spells and blows hit harder (your health is lower: survive.ts grant).
  const heart = stackOf(w, srcSeat, PU.glass);
  if (heart) dmg *= 1 + PERKS.glassDmg * heart;
  dmg *= steamed;
  let whole = dmg * kept; // the hit as it was before any ward: an Opening's price is a share of it
  let phys = 0, through = 1; // through: the share of the hit that stone armour let past
  // Stone armour comes first: a slab meets the whole blow, a weapon's physical damage with it; stopped whole, nothing of it lands (no status, no push)
  const arcPart = physical ? 0 : dmg * arcShare; // Arcane's goes through the stone, an arrow doesn't
  if (stone && !(arcane && dmg - arcPart <= 1e-9)) {
    if (o.blow) { o.blow.met = true; whole += o.blow.dmg; }
    const met = dmg * kept - arcPart + (o.blow?.dmg ?? 0), pass = slabBlock(w, t, met, ff.damage, src);
    if (pass <= 0 && arcane && !physical) {
      if (o.blow) o.blow.stopped = true;
      water = fire = cold = ice = lightning = earth = 0; // stopped with their damage
    } else if (pass <= 0) {
      if (o.blow) o.blow.stopped = true;
      if (w.clock[0] % 20 === 0 || ss >= 1) w.events.push({ tick, kind: 'fizzle', who: t, x: b.x[t], y: b.y[t], ev: EV.blocked, text: 'Blocked' });
      const own = o.noDamage ? 0 : openPrice(w, t, whole * ff.damage);
      if (own > 0) w.tally?.harm(w, t, src, own, hitKind, { els, at, spell: o.spell, arm: o.arm });
      b.hp[t] -= own;
      if (own > 0) { b.lastHit[t] = tick; b.lastEl[t] = EL.arcane; b.lastMix[t] = 0; }
      return own;
    }
    // what breaks through keeps its split: the physical share lands as it is, after the elements' multipliers below
    through = met > 0 ? pass / met : 1;
    const broke = (o.blow?.dmg ?? 0) * through;
    phys = softenBlow(w, t, broke, ff.damage, src);
    if (o.blow && broke > 0) o.blow.past = phys / broke;
    dmg = (dmg - arcPart) * through + arcPart;
  }
  for (const b of bills) { b.held *= wardScale * through; b.got *= wardScale * through; if (b.kept) b.kept *= wardScale * through; } // the wards meet what gets past the stone

  // Statuses, in the order that lets them interact: water first (it douses), then fire (it dries).
  const wasWet = b.wet[t] > 0; // Cold freezes what was wet before this hit: one spell can't soak and freeze
  if (water) {
    if (arch?.soakDamage && !b.wet[t] && !o.scald) { dmg += arch.soakDamage; w.events.push({ tick, kind: 'hit', who: t, x: b.x[t], y: b.y[t], amount: arch.soakDamage, ev: EV.doused, text: 'Doused' }); }
    // water on someone burning only puts the fire out (they come out dry), as fire on someone wet only dries them
    // Water in an ice spell (o.freeze) freezes into it: it douses but doesn't soak, so it can't set up its own freeze
    // Steam's water is vapour (o.scald): it neither douses its own fire nor soaks, so steam can't set up Lightning or a freeze.
    if (o.scald) { /* steam */ }
    else if (b.burn[t] > 0 && !b.scald[t]) douse(w, t);
    // otherwise each Water rune soaks it a little more (a channel's ticks add up)
    else if (!o.freeze) addSoak(w, t, water * STATUS.soakPerRune * o.scale * ff.control * past(EL.water) * more);
    if (o.push) addKnock(w, t, o.dirX, o.dirY, o.push * water * ss * ff.push * past(EL.water) * more);
    // Water can finish what Cold started, so the order doesn't matter. (Cold in the same spell goes through its own branch; Fire would only thaw it.)
    if (!cold && !ice && !fire && !o.scald && ff.control > 0) tryFreeze(w, t, src);
  }
  if (fire) {
    // Fire on ice is spent freeing the body; on a chilled one each rune thaws some, and what is left of the flame burns
    const iced = b.frozen[t] > 0, thaw = fire * STATUS.thawPerRune * o.scale / frostPool(w, t);
    const lit = b.chill[t] > 0 ? Math.max(0, 1 - Math.min(1, b.chill[t]) / thaw) : 1; // (chill past full costs the flame nothing more)
    if (iced) b.frozen[t] = 0;
    else b.chill[t] = Math.max(0, b.chill[t] - thaw);
    if (iced || lit <= 0) { /* all of it went into the ice */ }
    else if (b.wet[t] && !water) dry(w, t, fire * STATUS.dryPerRune * o.scale); // each Fire rune dries some: a soaked body takes more
    else if (!o.flash && (!water || o.scald) && !arch?.burnImmune && !(guard && unburnable(w, tSeat))) {
      // Fire's own damage burns on, and only that: what it rode in on brings its own status
      ignite(w, t, lit * fireD * STATUS.burnShareFire * power * harm * (!o.scald ? 1 : o.spell ? STATUS.scaldShare : STATUS.steamBurn), o.source, undefined, o.scald);
    }
  }
  // Ice breaks what is frozen, as Earth does below; the thawed body keeps the chill it had left
  if (ice && o.spell && o.shatter !== false && b.frozen[t]) { dmg *= STATUS.shatterMult; whole *= STATUS.shatterMult; b.frozen[t] = 0; w.events.push({ tick, kind: 'shatter', who: t, x: b.x[t], y: b.y[t] }); }
  const noChill = guard > 0 && warm(w, tSeat);
  if ((cold || ice) && !noChill) {
    b.burn[t] = 0;
    // By rune, not by damage: each Cold rune fills the frost pool by chillPerRune, an Ice rune by a share of that, scaled
    // like the hit (a channel tick, a shard) and by the body's cold weakness or resistance. Only Water freezes.
    // a Cold-coated ward refuses the chill (Ice's or Cold's), and Ice's impact above is matter it can't refuse
    const coldK = (arch?.coldMult ?? 1) * taken(w, t, RES.cold) * past(EL.cold);
    addChill(w, t, (cold + ice * STATUS.iceChill) * STATUS.chillPerRune * o.scale * ff.control * coldK * more);
    if (wasWet && ff.control > 0) tryFreeze(w, t, src);
  }
  if (lightning) {
    const col = physical ? RES.physical : RES.lightning, lr = guard ? resist(w, tSeat, col) : 0;
    if (b.wet[t]) { // a damp body conducts a little, a soaked one doubles it; a ward meets this part too
      const more = per.lightning * (o.arm ? weaponRunes(lightning, deep === EL.lightning) : lightning) * o.scale * (STATUS.wetShockMult - 1) * soakOf(w, t);
      const a = answers[EL.lightning], met = more * (guard ? taken(w, tSeat, col) : 1);
      const got = a.points ? more * takenPlus(w, t, col, a.points) : met * lets(a);
      bills.push({ on: t, a, held: met - got, got });
      dmg += got; whole += met;
    }
    // Shock is a chance (STATUS.shockRate): more Lightning, a bigger hit and a smaller body all make a stun likelier.
    // x / (1 + x) rather than 1 - e^-x: the same shape with exact ops only (an exponential may round differently across engines).
    // A stunned body can't be shocked again until it recovers: the stun never renews, so the share of time stunned is
    // a / (1 + a) with a linear in Lightning, like resistance: each rune stretches the time a body
    // needs to act by the same amount, and nothing locks.
    if (lr < ARMS.resStatus && !b.stun[t]) {
      const x = STATUS.shockRate * lightning * o.scale * ff.control * Math.sqrt(STATUS.shockRef / Math.max(1, normalHp(w, t))) * (guard ? taken(w, tSeat, col) : 1) * past(EL.lightning);
      if (nextFloat(w.rng) < x / (1 + x)) b.stun[t] = Math.max(b.stun[t], T(STATUS.stunTime));
    }
  }
  if (earth) {
    if (b.frozen[t]) { dmg *= STATUS.shatterMult; whole *= STATUS.shatterMult; b.frozen[t] = 0; b.chill[t] = 0; w.events.push({ tick, kind: 'shatter', who: t, x: b.x[t], y: b.y[t] }); }
    // Knockdown is a chance shaped like the shock's (STATUS.knockRate), but a hit whose weight is under knockMin never
    // floors: a leak through stone armour, a channel's tick. A floored body isn't rolled again until it is up, so nothing locks.
    // why: design/2026-12-22-knockdown-is-a-chance
    const weight = earth * o.scale * through * (guard ? taken(w, tSeat, RES.physical) : 1) * past(EL.earth);
    if (o.down !== false && !b.down[t] && !bulldozes(w, t) && weight >= (o.spell ? STATUS.knockMin : STATUS.gearKnockMin)) {
      const x = (o.spell ? STATUS.knockRate : STATUS.gearKnockRate) * weight * ff.control * Math.sqrt(STATUS.knockRef / Math.max(1, normalHp(w, t)));
      if (nextFloat(w.rng) < x / (1 + x)) b.down[t] = T(STATUS.knockdown + STATUS.knockPerRune * (earth - 1));
    }
    addKnock(w, t, o.dirX, o.dirY, 3 * earth * ss * ff.push * past(EL.earth));
  }
  if (arch?.onlyFire && !fire) dmg = 0; // nor do the mixes' bonuses without fire in them

  if (o.noDamage) dmg = 0;
  dmg *= ff.damage * harm; phys *= ff.damage * harm; whole *= ff.damage * harm;
  for (const b of bills) { b.held *= ff.damage; b.got *= ff.damage; if (b.kept) b.kept *= ff.damage; }
  payWards(w, bills, src); // a ward is a battery: this drains its caster's Concentration (structures.ts breaks it at the floor)
  const price = o.noDamage ? 0 : openPrice(w, t, whole); // asked first: the disruption may end the Opening
  // Arcane's disruption: damage plus, never instead. A spell's is a number of its own (DISRUPT.perRune), resisted as its damage is
  if (arcane && dmg > 0) {
    const d = o.spell ? DISRUPT.perRune * (arcD / DAMAGE.arcane) * power : (dmg / (harm || 1)) * disruptShare(els, at); // (the tide stone leaves Arcane against magic as it is)
    if (wearPlace(w, t) >= 0) disruptSeat(w, t, d);
    else if (w.magic && !(src >= 0 && b.team[src] === b.team[t])) disruptEnemy(w, t, d);
  }
  dmg += phys + price;
  if (dmg > 0) w.tally?.harm(w, t, src, dmg, hitKind, { els, at, spell: o.spell, arm: o.arm });
  b.hp[t] -= dmg;
  if (dmg > 0) { b.lastHit[t] = tick; b.lastEl[t] = form || EL.earth; b.lastDX[t] = o.dirX; b.lastDY[t] = o.dirY; b.lastMix[t] = o.scald ? 1 : o.freeze ? 2 : 0; b.lastKind[t] = hitKind; }
  if (life) w.tally?.heal(w, t, src, Math.max(0, Math.min(COMBAT.healPerLife * life * o.scale, b.maxHp[t] - b.hp[t])), { els, at, spell: o.spell, arm: o.arm });
  if (life) b.hp[t] = Math.min(b.maxHp[t], b.hp[t] + COMBAT.healPerLife * life * o.scale); // Life inside a Shield/Sigil spell
  return dmg;
}

/** Is body t metal only Earth moves (the armillary's loose ring), or a door (doors.ts)? It never burns, chills or gets wet. */
export const onlyEarth = (w: World, t: number): boolean => w.bodies.kind[t] === KIND.enemy && (!!ARCHETYPES[w.bodies.arch[t]].onlyEarth || !!ARCHETYPES[w.bodies.arch[t]].wood);

/**
 * Adds `amount` of damage to a body's burn, to be spent within `ticks` of now if that burns hotter than it already does; if not, the
 * burn keeps its rate and lasts longer. A body not burning starts from nothing. `scald`: steam's, which stays a scald until Fire joins it.
 */
export function ignite(w: World, t: number, amount: number, src: number, ticks = T(STATUS.burn), scald = false): void {
  const b = w.bodies;
  if (amount <= 0 || onlyEarth(w, t)) return;
  if (!b.burn[t]) { b.burnPool[t] = b.burnRate[t] = 0; b.scald[t] = 1; } // a douse leaves the old pool behind
  if (!scald) b.scald[t] = 0;
  b.burnPool[t] += amount;
  b.burnRate[t] = Math.max(b.burnRate[t], b.burnPool[t] / Math.max(b.burn[t], ticks));
  b.burn[t] = burnTicks(b.burnPool[t], b.burnRate[t]);
  b.burnSrc[t] = src;
}

/** Water on a burning body puts the flames out. A scald has none, so it stays. */
export function douse(w: World, t: number): void { if (!w.bodies.scald[t]) w.bodies.burn[t] = 0; }

/** How much frost damage fills a body's chill. */
const frostPool = (w: World, t: number): number => STATUS.chillPool * Math.sqrt(Math.max(1, normalHp(w, t)));

/** Fills a body's frost pool with `amount` frost damage. The pool grows with the square root of max HP: see STATUS.chillPool. */
export function addChill(w: World, t: number, amount: number): void {
  const b = w.bodies;
  if (onlyEarth(w, t)) return;
  b.chill[t] = Math.min(b.kind[t] === KIND.enemy ? Math.max(1, STATUS.chillMax) : 1, b.chill[t] + amount / frostPool(w, t));
}

/** How much a body this chilled is slowed, 0..STATUS.chillSlow: by chill^(3/8), so the first of it slows most (square roots, as an engine's pow may round differently). */
export function chillSlowOf(chill: number): number {
  if (chill <= 0) return 0;
  const quarter = Math.sqrt(Math.sqrt(Math.min(1, chill)));
  return STATUS.chillSlow * quarter * Math.sqrt(quarter);
}

/** Soaks a body with `amount` water (by rune, like chill): the pool grows with the square root of max HP. */
export function addSoak(w: World, t: number, amount: number): void {
  const b = w.bodies;
  if (amount <= 0 || onlyEarth(w, t)) return;
  if (!b.wet[t]) b.soak[t] = 0;
  b.soak[t] = Math.min(1, b.soak[t] + amount / (STATUS.soakPool * Math.sqrt(Math.max(1, normalHp(w, t)))));
  b.wet[t] = 1;
}

/** Soaks a body through (a puddle, rain). */
export function drench(w: World, t: number): void { if (onlyEarth(w, t)) return; w.bodies.soak[t] = 1; w.bodies.wet[t] = 1; }

/** How soaked a body is, 0..1: nothing unless it's wet. */
export const soakOf = (w: World, t: number): number => (w.bodies.wet[t] ? (w.bodies.soak[t] > 0 ? w.bodies.soak[t] : 1) : 0); // wet set directly is soaked through

/** Dries `amount` water off a body (Fire's runes); dry through, it's no longer wet. */
export function dry(w: World, t: number, amount: number): void {
  const b = w.bodies;
  b.soak[t] -= amount / (STATUS.soakPool * Math.sqrt(Math.max(1, normalHp(w, t))));
  if (b.soak[t] <= 0) { b.soak[t] = 0; b.wet[t] = 0; }
}

/** A wet body cold enough freezes. `src`: whose cold or water it is, -1 the ground's. */
export function tryFreeze(w: World, t: number, src = -1): void {
  const b = w.bodies;
  if (b.wet[t] > 0 && !b.frozen[t] && b.chill[t] >= STATUS.freezeMin && freezeTime(w, t) >= STATUS.freezeLeast && !w.mode.noFreeze?.(w, t) && !noMoreFreezes(w, src)) freezeBody(w, t, src);
}

/** Wizards and the guards beside them thaw sooner than enemies: they can do nothing meanwhile. */
export const thawsSoon = (w: World, t: number): boolean => w.bodies.kind[t] === KIND.wizard || w.bodies.kind[t] === KIND.ally || isRival(w, t);

/** s that body t would freeze for now: longer the colder it is, longer the wetter, shorter the more of late it was frozen. */
export function freezeTime(w: World, t: number): number {
  const b = w.bodies, k = Math.min(1, Math.max(0, (b.chill[t] - STATUS.freezeMin) / Math.max(0.01, 1 - STATUS.freezeMin)));
  const [short, full, dry] = thawsSoon(w, t) ? [STATUS.freezeOwnShort, STATUS.freezeOwn, STATUS.freezeOwnDry] : [STATUS.freezeShort, STATUS.freeze, STATUS.freezeDry];
  return (short + (full - short) * k) * (1 - dry * (1 - soakOf(w, t))) * Math.max(0, 1 - b.iced[t] / Math.max(0.01, STATUS.freezeTires));
}

/** The freeze uses up the wet and part of the chill; the rest (STATUS.freezeKeeps) waits in the ice for the thaw. */
export function freezeBody(w: World, t: number, src = -1): void {
  const b = w.bodies;
  const foe = b.kind[t] === KIND.wizard && (src >= MAX_SEATS || isRival(w, src)) && b.kind[src] === KIND.enemy;
  b.frozen[t] = T(foe ? Math.min(STATUS.freezeByFoe, freezeTime(w, t)) : freezeTime(w, t));
  b.chill[t] *= STATUS.freezeKeeps;
  b.wet[t] = 0;
  w.events.push({ tick: w.clock[0], kind: 'freeze', who: t, x: b.x[t], y: b.y[t] });
}

export function addKnock(w: World, t: number, dx: number, dy: number, speed: number): void {
  if (!speed || isApart(w, t) || w.bodies.frozen[t] || anchored(w, t) || hopSafe(w, t) || w.mode.unhurt?.(w, t)) return; // Anchored (the Bulwark): no knockback
  w.bodies.kx[t] += dx * speed;
  w.bodies.ky[t] += dy * speed;
}

/** Ticks a pool lasts at `rate` a tick, a rounding error of a tick forgiven. */
const burnTicks = (pool: number, rate: number): number => Math.ceil(pool / rate - 1e-6);

/** Ticks statuses down and applies burning. Called once per step for every body. */
export function tickStatuses(w: World): void {
  const b = w.bodies;
  for (let i = 0; i < b.kind.length; i++) {
    if (b.kind[i] === KIND.none) continue;
    const out = b.kind[i] === KIND.enemy ? ARCHETYPES[b.arch[i]].putOut : undefined;
    if (out !== undefined && b.hp[i] > 0 && soakOf(w, i) >= out) { // a torch soaked through is out, and whoever held it beaten
      b.hp[i] = 0; b.lastEl[i] = EL.water; b.lastMix[i] = 0;
      w.events.push({ tick: w.clock[0], kind: 'hit', who: i, x: b.x[i], y: b.y[i], amount: 0, ev: EV.doused, text: 'Out' });
    }
    if (b.burn[i] > 0) {
      if (!b.burnRate[i]) b.burnRate[i] = b.burnPool[i] / b.burn[i]; // set alight by hand (a scripted fire): spent evenly
      const burnt = Math.min(b.burnPool[i], b.burnRate[i]);
      b.burnPool[i] -= burnt;
      b.burn[i] = burnt > 0 ? burnTicks(b.burnPool[i], b.burnRate[i]) : b.burn[i] - 1; // alight with nothing to burn: only the clock runs
      // A ward made with Fire (or stone armour coated in it) resists the burning too.
      const a = answerTo(w, wardsOn(w, i, WARD.ward), EL.fire), coat = Math.max(0, ...wardsOn(w, i, WARD.stone).map((k) => wardPoints(w, k, EL.fire))), xw = Math.max(a.points, coat);
      const got = burnt * (xw ? takenPlus(w, i, RES.fire, xw) : taken(w, i, RES.fire));
      w.tally?.harm(w, i, b.burnSrc[i], got, BURN, null);
      b.hp[i] -= got;
      if (a.points > coat) payWards(w, [{ on: i, a, held: 0, got }]); // the battery pays for the burn as for a hit; a stone coat as good does it for nothing
      if (b.hp[i] <= 0) { b.lastEl[i] = b.scald[i] ? EL.water : EL.fire; b.lastMix[i] = b.scald[i]; } // burned to death, or scalded
      b.lastHit[i] = w.clock[0];
      // Credit the fire to whoever lit it, twice a second (meters; the view's damage pops), by the clock: the time left can stand still.
      if ((w.clock[0] + i) % 30 === 0) w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: b.burnSrc[i], x: b.x[i], y: b.y[i], amount: got * 30, look: b.scald[i] ? EL.water : EL.fire, dot: 1 });
    } else { b.burnSrc[i] = -1; b.burnRate[i] = 0; b.scald[i] = 0; }
    // Soak drains; wet is on while any is left. Code that dries a body sets wet to 0, and the soak goes with it.
    // (wet set directly, with no soak, counts as soaked through)
    if (b.wet[i] > 0) { if (b.soak[i] <= 0) b.soak[i] = 1; b.soak[i] -= STATUS.soakDecay / 60; if (b.soak[i] <= 0) { b.soak[i] = 0; b.wet[i] = 0; } }
    else b.soak[i] = 0;
    if (b.frozen[i] > 0) { b.frozen[i]--; b.iced[i] = Math.min(STATUS.freezeTires, b.iced[i] + 1 / 60); }
    else if (b.iced[i] > 0) b.iced[i] = Math.max(0, b.iced[i] - STATUS.freezeRests / 60);
    if (b.stun[i] > 0) b.stun[i]--;
    // the imbue decays by a share of itself, so a steady heal settles and it fades soon after (guards.ts bless)
    if (b.blessT[i] > 0) {
      let any = false;
      for (let col = 0; col < 5; col++) { const v = b.bless[i * 5 + col] * (1 - ARMS.blessDecay / 60) - ARMS.blessFade / 60; b.bless[i * 5 + col] = v > 0 ? v : 0; if (v > 0) any = true; } // a share of itself and a little flat, so it ends (a cut-off floor would wipe a spray's small per-tick build-up every tick)
      if (!any) b.blessT[i] = 0;
    }
    if (b.down[i] > 0) b.down[i]--;
    if (b.chill[i] > 0 && !b.frozen[i]) b.chill[i] = Math.max(0, b.chill[i] - STATUS.chillDecay / 60);
  }
}
