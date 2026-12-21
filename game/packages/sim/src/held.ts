/**
 * Held magic, and what Arcane's disruption does to it (rule set D: Arcane is damage plus disruption, as Fire is damage plus
 * burn). Disruption acts only on magic a caster is still paying for, by amounts; matter (rock and ice walls, stone armour,
 * caltrops) and what is released into the world (burning, wet) is out of its reach.
 *
 * A hit's disruption D is its Arcane runes' share of the runes in it times its damage (`disruptOf`), so Arcane + Fire
 * disrupts less than pure Arcane. The effects are DISRUPT's. Nothing here is stored: `heldMagic` derives the registry from
 * what stands, as the Bindings do. why: code/2026-12-21-disruption
 */
import { DISPEL, DISRUPT, OPENING, STRUCT, T } from './config';
import { EL, N_EL } from './elements';
import { drainShield, wardCoat } from './walls';
import { DEVICE, MAX_DEVICES, MAX_SEATS, MAX_WALLS, WARD, type World } from './world';
import { WALL } from './compile';

/** What a caster can hold that Arcane can disrupt (matter is not here). */
export const HELD = { field: 1, ward: 2, turret: 3, glyph: 4, orbital: 5, weapon: 6, aura: 7, motes: 8, imbue: 9 } as const;

/**
 * Everything seat pays for that Arcane can reach: [kind (HELD), slot]. The slot is the wall, the seat a ward is worn by,
 * or the device; 0 for the rest. Matter and released effects are absent by design. For the HUD and the tests; the sim's
 * hits go straight to what they struck.
 */
export function heldMagic(w: World, seat: number): [number, number][] {
  const s = w.seats, dv = w.devices, wl = w.walls, out: [number, number][] = [];
  for (let k = 0; k < MAX_WALLS; k++) if (wl.owner[k] === seat && (wl.type[k] === WALL.barrier || wl.type[k] === WALL.curtain)) out.push([HELD.field, k]);
  for (let j = 0; j < MAX_SEATS; j++) if (s.wardBy[j] === seat && (s.ward[j] === WARD.ward || s.ward[j] === WARD.mirror)) out.push([HELD.ward, j]);
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (!dv.type[k] || dv.owner[k] !== seat) continue;
    out.push([dv.type[k] === DEVICE.turret ? HELD.turret : dv.type[k] === DEVICE.orbital ? HELD.orbital : HELD.glyph, k]);
  }
  if (s.weapon[seat] && s.weaponUses[seat] > 0) out.push([HELD.weapon, 0]);
  if (s.aura[seat] > 0) out.push([HELD.aura, 0]);
  if (s.motes[seat] > 0) out.push([HELD.motes, 0]);
  if (w.bodies.blessT[seat] > 0) out.push([HELD.imbue, 0]);
  return out;
}

/** Is seat i opened (Sigil + Arcane aura on it)? Its regen, damage taken and disruption change, and no ward holds (OPENING). */
export const opened = (w: World, i: number): boolean => i >= 0 && i < MAX_SEATS && w.seats.aura[i] > 0 && w.seats.auraEls[i * N_EL + EL.arcane - 1] > 0;

/** Drops whatever ward seat t wears (an elemental or mirror ward, or stone armour). */
export const dropWard = (w: World, t: number): void => { w.seats.ward[t] = WARD.none; };

/**
 * Dispel: Arcane cast on seat t with `runes` of Arcane strips the magic it holds by amount, DISPEL.perRune points of D a
 * rune, through the same registry a hit's disruption uses (buffs and hostile effects alike); a ward or stone armour goes
 * outright once D reaches a ward's cushion (STRUCT.wardHp). No damage, and it dries and extinguishes nothing.
 * why: code/2026-12-21-arcane-casts
 */
export function dispel(w: World, t: number, runes: number): void {
  if (t < 0 || t >= MAX_SEATS || runes <= 0) return;
  const d = DISPEL.perRune * runes * (opened(w, t) ? OPENING.disrupt : 1);
  if (w.seats.ward[t] && d >= STRUCT.wardHp) dropWard(w, t);
  disruptSeat(w, t, DISPEL.perRune * runes);
}

/**
 * Seat t has been hit with disruption `d` (the hit's Arcane amount; x OPENING.disrupt when t is opened): the ward it wears drains its holder's Concentration an
 * extra DISRUPT.shield a point (less an Arcane coat's share), an aura or Haste loses time, a conjured weapon loses uses, and an
 * imbue weakens. Stone armour and the rest of the matter are untouched.
 */
export function disruptSeat(w: World, t: number, d: number): void {
  if (d <= 0 || t < 0 || t >= MAX_SEATS) return;
  const s = w.seats, b = w.bodies;
  if (opened(w, t)) d *= OPENING.disrupt;
  if (s.ward[t] === WARD.ward || s.ward[t] === WARD.mirror) drainShield(w, s.wardBy[t], DISRUPT.shield * d * wardCoat(w, t));
  if (s.aura[t] > 0) s.aura[t] = Math.max(0, s.aura[t] - Math.round(T(DISRUPT.auraSecPerD) * d));
  if (s.weapon[t] && s.weaponUses[t] > 0) {
    // carried between hits, so a beam's trickle costs uses too
    s.useDebt[t] += d / DISRUPT.perUse;
    const n = Math.floor(s.useDebt[t]);
    s.useDebt[t] -= n; s.weaponUses[t] -= n;
    if (s.weaponUses[t] <= 0) { s.weapon[t] = 0; s.linkTo[t] = -1; }
  }
  if (b.blessT[t] > 0) { const k = Math.max(0, 1 - DISRUPT.imbueCut * d); for (let col = 0; col < 5; col++) b.bless[t * 5 + col] *= k; }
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
    if (dv.type[k] === DEVICE.turret) {
      dv.life[k] -= Math.ceil(d);
      if (dv.life[k] <= 0) dv.type[k] = DEVICE.none;
    } else {
      dv.charges[k] = Math.max(0, dv.charges[k] - Math.max(1, Math.floor(d / DISRUPT.perCharge)));
      if (!dv.charges[k]) dv.type[k] = DEVICE.none;
    }
  }
}
