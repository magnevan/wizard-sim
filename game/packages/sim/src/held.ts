/**
 * Held magic, and what Arcane's disruption does to it (rule set D: Arcane is damage plus disruption, as Fire is damage plus
 * burn). Disruption acts only on magic a caster is still paying for, by amounts; matter (rock and ice walls, stone armour,
 * caltrops) and what is released into the world (burning, wet) is out of its reach.
 *
 * A hit's disruption D is its Arcane runes' share of the runes in it times its damage (`disruptOf`), so Arcane + Fire
 * disrupts less than pure Arcane. The effects are DISRUPT's. Nothing here is stored: `heldMagic` derives the registry from
 * what stands, as the Bindings do. why: code/2026-12-21-disruption
 */
import { friendShare, spared } from './friendly';
import { DISPEL, DISRUPT, FRONT, OPENING, SIPHON, STRUCT, T } from './config';
import { EL, KEYED_EL, N_EL } from './elements';
import { len } from './geom';
import { auraHolder, aurasOn, opened, packAuras } from './auras';
import { disruptEnemy, enemyHolds, riftHeldBy } from './enemy-magic';
import { disruptWards, dropWards, endWard, wardsOn } from './wards';
import { DEVICE, DISPELLED, EV, KIND, MAX_DEVICES, MAX_SEATS, MAX_WALLS, WARD, loseWeapon, runeMax, trialArm, wearers, type World } from './world';
import { WALL } from './compile';

/** What a caster can hold that Arcane can disrupt (matter is not here). `portal`: an enemy's alone (enemy-magic.ts), its slot the rift. */
export const HELD = { field: 1, ward: 2, turret: 3, glyph: 4, orbital: 5, weapon: 6, aura: 7, motes: 8, imbue: 9, portal: 10 } as const;

/**
 * Everything seat (or an enemy's body) pays for that Arcane can reach: [kind (HELD), slot]. The slot is the wall, the seat a ward or an aura is worn by,
 * or the device; 0 for the rest. Matter and released effects are absent by design. For the HUD and the tests; the sim's
 * hits go straight to what they struck.
 */
export function heldMagic(w: World, seat: number): [number, number][] {
  const s = w.seats, dv = w.devices, wl = w.walls, out: [number, number][] = [];
  for (let k = 0; k < MAX_WALLS; k++) if (wl.owner[k] === seat && (wl.type[k] === WALL.barrier || wl.type[k] === WALL.curtain)) out.push([HELD.field, k]);
  for (const j of wearers(w)) for (const k of wardsOn(w, j, WARD.ward)) if (s.wardBy[k] === seat) out.push([HELD.ward, j]);
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (!dv.type[k] || dv.owner[k] !== seat) continue;
    out.push([dv.type[k] === DEVICE.turret ? HELD.turret : dv.type[k] === DEVICE.orbital ? HELD.orbital : HELD.glyph, k]);
  }
  if (s.weapon[seat] && s.weaponUses[seat] > 0) out.push([HELD.weapon, 0]);
  for (const j of wearers(w)) for (const k of aurasOn(w, j)) if (auraHolder(w, k) === seat) out.push([HELD.aura, j]);
  if (s.motes[seat] > 0) out.push([HELD.motes, 0]);
  if (w.bodies.blessT[seat] > 0) out.push([HELD.imbue, 0]);
  if (riftHeldBy(w, seat) >= 0) out.push([HELD.portal, riftHeldBy(w, seat)]);
  return out;
}

/**
 * Does body i hold magic Arcane could wake on: a seat wearing a ward, an aura or Haste, an imbue or a conjured weapon, or paying
 * for motes, an orbital ring, a ward on another or a held field (the registry above, less the turrets and glyphs it stands apart from), or an enemy with glass or a portal? Other bodies hold none.
 * why: code/2026-12-21-arcane-gear
 */
export function holdsMagic(w: World, i: number): boolean {
  if (i >= MAX_SEATS) return strippable(w, i);
  if (i < 0 || !w.seats.active[i]) return false;
  if (strippable(w, i)) return true;
  for (const [kind] of heldMagic(w, i)) if (kind !== HELD.turret && kind !== HELD.glyph) return true;
  return false;
}

/** Does body t hold something Siphon strips through `disruptSeat`: a ward, an aura or Haste, a conjured weapon, an imbue; an ally, a ward or a buff; an enemy, glass or a portal? */
export function strippable(w: World, t: number): boolean {
  const s = w.seats;
  if (t >= MAX_SEATS) return w.bodies.kind[t] === KIND.ally ? wardsOn(w, t, WARD.ward).length > 0 || aurasOn(w, t).length > 0 : enemyHolds(w, t);
  return t >= 0 && s.active[t] === 1 && (wardsOn(w, t, WARD.ward).length > 0 || s.aura[t] > 0 || (s.weapon[t] > 0 && s.weaponUses[t] > 0) || w.bodies.blessT[t] > 0);
}

/**
 * Who seat i's Siphon is drawing on: the nearest enemy to the cursor (another wizard too, while friendly fire is on), within SIPHON.range of you, holding something
 * to strip; -1 when the cursor is on nothing of the kind. why: code/2026-12-21-arcane-gear
 */
export function siphonTarget(w: World, i: number): number {
  const b = w.bodies, s = w.seats, cx = b.x[i] + s.aimX[i], cy = b.y[i] + s.aimY[i];
  let best = -1, bd = Infinity;
  for (let j = 0; j < (w.magic ? b.kind.length : MAX_SEATS); j++) {
    if (j === i || (b.kind[j] !== KIND.wizard && b.kind[j] !== KIND.enemy) || b.downed[j] || spared(w, i, j) || !strippable(w, j) || len(b.x[j] - b.x[i], b.y[j] - b.y[i]) > SIPHON.range + b.r[j]) continue;
    const d = len(b.x[j] - cx, b.y[j] - cy);
    if (d < b.r[j] + SIPHON.pick && d < bd) { bd = d; best = j; }
  }
  return best;
}

/** What Siphon strips from t this beat (D = SIPHON.perSec x SIPHON.every), handed to i's pools that are not full: SIPHON.runePerD a point. */
export function siphon(w: World, i: number, t: number): void {
  const d = disruptSeat(w, t, SIPHON.perSec * SIPHON.every), gain = d * SIPHON.runePerD;
  if (gain <= 0) return;
  const s = w.seats, open: number[] = [];
  for (let e = 1; e <= KEYED_EL; e++) if (e !== EL.shield && e !== EL.sigil && runeMax(w, i, e) > 0 && s.runes[i * N_EL + e - 1] < runeMax(w, i, e)) open.push(e);
  for (const e of open) s.runes[i * N_EL + e - 1] = Math.min(runeMax(w, i, e), s.runes[i * N_EL + e - 1] + gain / open.length);
}

/** Drops every ward seat t wears (glass, or stone armour). */
export const dropWard = (w: World, t: number): void => dropWards(w, t);

/**
 * Dispel: Arcane cast on seat t with `runes` of Arcane strips the magic it holds by amount, DISPEL.perRune points of D a
 * rune, through the same registry a hit's disruption uses (buffs and hostile effects alike); a ward or stone armour goes
 * outright for each ward's cushion (STRUCT.wardHp) in D, the oldest first. No damage, and it dries and extinguishes nothing. `src` cast it.
 * why: code/2026-12-21-arcane-casts
 */
export function dispel(w: World, t: number, runes: number, src = t): void {
  if (t < 0 || (t >= MAX_SEATS && w.bodies.kind[t] !== KIND.ally) || runes <= 0) return;
  const s = w.seats, b = w.bodies, d = DISPEL.perRune * runes * (opened(w, t) ? OPENING.disrupt : 1);
  // stone armour goes whole or not at all: too few runes take nothing from it
  const fall = wardsOn(w, t).slice(0, Math.floor(d / STRUCT.wardHp)), drops = fall.length > 0, glass = fall.some((k) => s.ward[k] === WARD.ward), held = drops || strippable(w, t), el = heldLead(w, t, fall);
  for (const k of fall.reverse()) endWard(w, k);
  disruptSeat(w, t, DISPEL.perRune * runes, fall.length * STRUCT.wardHp);
  const found = glass ? DISPELLED.wardBroken : held ? DISPELLED.stripped : DISPELLED.nothing;
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.dispel, who: t, src, x: b.x[t], y: b.y[t], x2: b.x[src], y2: b.y[src], amount: found, el });
}

/** The element leading the magic seat t wears: its ward's (of those that `fall` first, glass before stone; a stone that stays never), else its aura's, its weapon's or its imbue's; 0 for none. */
function heldLead(w: World, t: number, fall: number[]): number {
  const s = w.seats;
  const lead = (of: ArrayLike<number>, at: number, n: number): number => { let best = 0, most = 0; for (let k = 0; k < n; k++) if (of[at + k] > most) { most = of[at + k]; best = k + 1; } return best; };
  const glass = fall.find((k) => s.ward[k] === WARD.ward) ?? (fall.length ? undefined : wardsOn(w, t, WARD.ward)[0]);
  if (glass !== undefined) return lead(s.wardEls, glass * N_EL, N_EL) || EL.shield;
  if (fall.length) return EL.earth;
  const aura = aurasOn(w, t)[0];
  if (aura !== undefined) return lead(s.auraEls, aura * N_EL, N_EL) || EL.sigil;
  if (s.weapon[t] && s.weaponUses[t] > 0) return s.weapon[t];
  return w.bodies.blessT[t] > 0 ? EL.life : 0;
}

/**
 * Seat t has been hit with disruption `d` (the hit's Arcane amount; x OPENING.disrupt when t is opened): the ward it wears drains its holder's Concentration an
 * extra DISRUPT.shield a point (less an Arcane coat's share), each aura and Haste loses time, a conjured weapon loses uses, and an
 * imbue weakens. Stone armour and the rest of the matter are untouched. Returns the D that met something to strip (0 for a body
 * holding nothing of the kind), which Siphon turns into regen. `spent`: the part of it that already took wards (a dispel's), which the rest don't pay again.
 */
export function disruptSeat(w: World, t: number, d: number, spent = 0): number {
  if (t >= MAX_SEATS && w.bodies.kind[t] !== KIND.ally) return disruptEnemy(w, t, d);
  if (d <= 0 || t < 0) return 0;
  const s = w.seats, b = w.bodies, strips = strippable(w, t);
  if (opened(w, t)) d *= OPENING.disrupt;
  // what there was to strip, in points of D, so Siphon never gains more than it took (a ward drains its holder, so it takes all of d)
  const glass = wardsOn(w, t, WARD.ward).length > 0;
  const room = glass ? d
    : aurasOn(w, t).reduce((n, k) => n + s.aura[k] / T(DISRUPT.auraSecPerD), 0)
      + (s.weapon[t] && s.weaponUses[t] > 0 ? (s.weaponUses[t] - s.useDebt[t]) * DISRUPT.perUse : 0)
      + (b.blessT[t] > 0 ? 1 / DISRUPT.imbueCut : 0);
  if (glass) disruptWards(w, t, Math.max(0, d - spent));
  for (const k of aurasOn(w, t)) s.aura[k] = Math.max(0, s.aura[k] - Math.round(T(DISRUPT.auraSecPerD) * d));
  packAuras(w, t);
  if (s.weapon[t] && s.weaponUses[t] > 0 && !(FRONT.gear && trialArm(w, t))) { // (what you found isn't worn away)
    // carried between hits, so a beam's trickle costs uses too
    s.useDebt[t] += d / DISRUPT.perUse;
    const n = Math.floor(s.useDebt[t]);
    s.useDebt[t] -= n; s.weaponUses[t] -= n;
    if (s.weaponUses[t] <= 0) loseWeapon(w, t);
  }
  if (b.blessT[t] > 0) { const k = Math.max(0, 1 - DISRUPT.imbueCut * d); for (let col = 0; col < 5; col++) b.bless[t * 5 + col] *= k; }
  return strips ? Math.min(d, room) : 0;
}

/**
 * Devices caught in an Arcane burst at (x, y) of radius r, by anyone but their owner `src`: a turret loses HP equal to the
 * disruption `d`; a glyph or an orbital ring loses one charge per DISRUPT.perCharge of it, at least one. A device with nothing
 * left goes (the Binding it held comes back after its cooldown).
 */
export function disruptDevices(w: World, src: number, x: number, y: number, r: number, d: number): void {
  if (d <= 0) return;
  const dv = w.devices;
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (!dv.type[k] || dv.owner[k] === src) continue;
    const dx = dv.x[k] - x, dy = dv.y[k] - y;
    if (dx * dx + dy * dy > (r + STRUCT.deviceRadius) * (r + STRUCT.deviceRadius)) continue;
    const met = d * friendShare(w, src, dv.owner[k]).damage;
    if (met <= 0) continue;
    if (dv.type[k] === DEVICE.turret) {
      dv.life[k] -= Math.ceil(met);
      if (dv.life[k] <= 0) dv.type[k] = DEVICE.none;
    } else {
      dv.charges[k] = Math.max(0, dv.charges[k] - Math.max(1, Math.floor(met / DISRUPT.perCharge)));
      if (!dv.charges[k]) dv.type[k] = DEVICE.none;
    }
  }
}
