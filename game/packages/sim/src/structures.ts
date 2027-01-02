/**
 * Shield and Sigil: things that stay in the world or on you.
 *
 * Shield (protects, and turns magic back):
 *   Force  Blink (effects.ts); with elements it leaves their Area spell where you stood.
 *   Area   a closed ring around you.   Place  an arc around you facing the cursor, or a wall you drag.
 *   Self   a ward: resist its elements (more max health with Life), stone armour with Earth, a general ward alone.
 *   Rock is stuff (hit points, paid once); barriers, curtains and wards are energy: they drain the
 *   Concentration a little while they stand, more for what they absorb, and at the reserve floor the
 *   oldest breaks (Model A).
 *
 * Sigil (makes devices; each holds one Binding while it stands, and gives it back after a cooldown):
 *   Force  a turret that casts the other elements' Force spell at the nearest enemy, drawing each
 *          shot's runes from your pool (it only stalls when you run dry). Alone: no spell.
 *   Area   orbitals, one per rune, that strike the first enemy close by. Alone: rune motes.
 *   Place  a glyph that goes off as the Place spell when an enemy steps on it; drag for a line glyph.
 *          Alone: the snare glyph, which holds whoever steps on it.
 *   Weapon a conjured weapon (Stone maul, Arcane hook...). Alone: the sculpting wand.
 *   Self   an aura around you (fire burns, cold chills, life regenerates, lightning arcs...). Alone: Haste.
 */
import { compile, WALL, solidWall, type SpellSpec } from './compile';
import { CASTING, COMBAT, DAMAGE, GEAR, DISRUPT, PERKS, RHYTHM, SHAPES, STATUS, STRUCT, T, FRONT } from './config';
import { jarOpen } from './worn';
import { tideHarm, tideMore } from './tide';
import { fighting, healedInFight } from './fighting';
import { boon } from './set-piece';
import { EL, KEYED_EL, N_EL, formCurve, formOf, poolCost, queueFromCounts, slotHolds } from './elements';
import { burstEvent, channelTick, fireSpell, jumpTarget, nearest, yours } from './effects';
import { breakWindup, heldBlow } from './blows';
import { coreWakes } from './ice';
import { hit, hitOpts, payloadOf, spellPayload, stored } from './payload';
import { len } from './geom';
import { HIT_KIND, addChill, addKnock, addSoak, douse, ignite, setHitKind, tryFreeze, onlyEarth } from './hit';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { friendShare, sparedBy } from './friendly';
import { raiseAtRing } from './court-ring';
import { isTear, passesTear } from './enemy-magic';
import { indoorsClip, walledOff } from './indoors';
import { damageWall, drainShield, heldBindings, energyLoad, energyUpkeep, rockShare, segDist, settleWardLife, stoneCasts, wardHolder } from './walls';
import { coatBite } from './wallblow';
import { dropWard, holdsMagic } from './held';
import { endSky } from './weather';
import { auraHolder, auraReach, aurasOn, endAuras, isHaste, packAuras, putAura, tickOpenings } from './auras';
import { LENT, endLife, endWard, wardFrom, wardPlace, wardsOn, wearerOf } from './wards';
import { conjureGuard, wardPoints } from './guards';
import { chainEnds } from './hands';
import { carries } from './gear';
import { lightsOut } from './lights';
import { AURA_SLOTS, EV, DEVICE, KIND, MAX_BIND, MAX_BODIES, MAX_DEVICES, MAX_SEATS, MAX_SKIES, MAX_WALLS, MAX_WAVES, PF, PU, QUEUE_MAX, WARD, alive, anyRunes, bindMax, carriedArm, carriedGuard, freeDevice, lingerSize, loseWeapon, regenOf, runeMax, shapes, stackOf, leavePlace, takePlace, wearPlace, wearers, wearerAt, FRONT_KIND, takesRunes, trialArm, type World, inSeat } from './world';

/** The spell minus its form element: what a Sigil device carries, or what a Shield structure is coated in. */
function restCounts(spec: SpellSpec): Uint8Array {
  const r = spec.counts.slice();
  if (spec.form) r[spec.form - 1] = 0;
  return r;
}

// ---- Shield ------------------------------------------------------------------------------------

/** One Ice rune, as a hit: the Spike aura's stab. */
const SPIKE = spellPayload(compile(['ice'], 'place'));
const SHOCK = spellPayload(compile(['lightning'], 'force'));
/** One Steam rune (a Water and a Fire), as a hit: the Steam veil's scald. */
const STEAM = spellPayload(compile(['water', 'fire'], 'place'));
/** One Arcane rune, as a hit: a charged wall's burst is its stored magic as that rune's damage times a scale. */
const ARCANE = payloadOf(compile(['arcane'], 'place'));
const ARCANE_RUNE = new Uint8Array(N_EL).fill(0, 0, N_EL);
ARCANE_RUNE[EL.arcane - 1] = 1;

/**
 * A charged rock wall segment's stored magic goes off round it, once: Arcane damage equal to what it stored (and the disruption
 * that comes with it), full at the wall and half at the edge of STRUCT.chargeRadius, on whoever is near, allies too.
 * why: code/2026-12-21-shield-rework
 */
function chargeBurst(w: World, k: number): void {
  const wl = w.walls, b = w.bodies, charge = wl.charge[k], r = STRUCT.chargeRadius;
  wl.charge[k] = 0;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: wl.owner[k], x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: r, look: EL.arcane, ev: EV.chargeBurst });
  setHitKind(HIT_KIND.burst);
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i)) continue;
    const d = segDist(b.x[i], b.y[i], wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])[0];
    if (d > r + b.r[i] || walledOff(w, (wl.x1[k] + wl.x2[k]) / 2, (wl.y1[k] + wl.y2[k]) / 2, b.x[i], b.y[i])) continue;
    hit(w, i, stored(ARCANE_RUNE, 0, 0, 0, 0), hitOpts(ARCANE, wl.owner[k], (charge * (1 - 0.5 * Math.min(1, d / r))) / GEAR.arcane));
  }
  setHitKind(HIT_KIND.other);
}

/** Scratch: the walls' types as a tick's pulses begin, so a piece that breaks or runs out as it bites still counts as having bitten. */
const pulsed = new Uint8Array(MAX_WALLS);

function raiseWall(w: World, owner: number, type: number, els: Uint8Array, x1: number, y1: number, x2: number, y2: number, hp: number): boolean {
  const wl = w.walls, now = w.clock[0];
  // Too many segments of yours: the oldest from an earlier cast crumbles. A cast never eats its
  // own segments (that left gaps in long walls): with only this cast's left, the wall stops here.
  let mine = 0, oldest = -1;
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] && wl.owner[k] === owner) { mine++; if (wl.born[k] < now && (oldest < 0 || wl.born[k] < wl.born[oldest])) oldest = k; }
  if (mine >= STRUCT.wallsPerOwner) { if (oldest < 0) return false; if (wl.charge[oldest] > 0) chargeBurst(w, oldest); wl.type[oldest] = WALL.none; }
  for (let k = 0; k < MAX_WALLS; k++) {
    if (wl.type[k] || wl.charge[k] > 0) continue; // a slot with magic waiting to burst isn't free yet
    wl.type[k] = type; wl.owner[k] = owner; wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2;
    wl.hp[k] = wl.maxHp[k] = type === WALL.rock && stackOf(w, owner, PU.bedrock) ? hp * 1.5 : hp; wl.born[k] = w.clock[0]; wl.charge[k] = 0; wl.bit[k] = -T(1);
    wl.els.set(els, k * N_EL);
    if (w.ring) raiseAtRing(w, x1, y1, x2, y2, type === WALL.rock, type === WALL.ice ? EL.ice : EL.shield);
    return true;
  }
  return false;
}

function wallHp(spec: SpellSpec): number {
  const earth = spec.counts[EL.earth - 1], ice = spec.counts[EL.ice - 1];
  if (spec.wall === WALL.rock) return STRUCT.rockHp + STRUCT.rockHpPerRune * (earth - 1);
  if (spec.wall === WALL.ice) return STRUCT.iceHp + STRUCT.iceHpPerRune * (ice - 1); // weaker than rock: a spike barrier
  if (spec.wall === WALL.curtain) return STRUCT.coat; // a coated field's coat budget (each bite spends some)
  return STRUCT.energyHp + STRUCT.energyHpPerRune * (spec.power - 1);
}

/**
 * What each of a cast's `n` pieces gets of a wall's strength (stone, ice) or coat. One cast makes one arc's worth of it
 * (STRUCT.arcSegs pieces at full strength), so a ring or a longer line is the same wall spread thinner. A plain force field
 * has no strength of its own: its longer walls cost more Concentration instead. why: design/2026-12-28-walls-spread-thin
 */
export const spreadOver = (n: number): number => Math.min(1, STRUCT.arcSegs / n);

/** Segments along an arc of `radius` around (cx, cy), centred on `face`, spanning +-half turns. */
function arcWall(w: World, src: number, spec: SpellSpec, cx: number, cy: number, radius: number, face: number, half: number, segs: number): void {
  const els = spec.counts, hp = wallHp(spec) * spreadOver(segs);
  for (let k = 0; k < segs; k++) {
    const a1 = face - half + (2 * half * k) / segs, a2 = face - half + (2 * half * (k + 1)) / segs;
    raiseWall(w, src, spec.wall, els, cx + cosTurns(a1) * radius, cy + sinTurns(a1) * radius, cx + cosTurns(a2) * radius, cy + sinTurns(a2) * radius, hp);
  }
}

/** The quick arc for a cursor `dist` from you: its radius and half-angle (turns), STRUCT.arcLen long. */
export function arcShape(dist: number): { r: number; half: number } {
  const r = Math.max(STRUCT.arcMin, dist);
  return { r, half: Math.min(0.5, STRUCT.arcLen / (2 * 6.283185307179586 * r)) }; // length = 2 · half · τ · r
}

function drawnWall(w: World, src: number, spec: SpellSpec, x1: number, y1: number, x2: number, y2: number): void {
  const d = len(x2 - x1, y2 - y1), n = Math.max(1, Math.ceil(d / STRUCT.drawnSeg)), hp = wallHp(spec) * spreadOver(n);
  for (let k = 0; k < n; k++) {
    if (!raiseWall(w, src, spec.wall, spec.counts, x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n, x1 + ((x2 - x1) * (k + 1)) / n, y1 + ((y2 - y1) * (k + 1)) / n, hp)) break;
  }
}

/** u ahead of its caster that a wave begins. */
const WAVE_AHEAD = 0.8;
/** A front sweeping forward from `src` (a Shield wave, or a weapon's wave: the trident slash, the fire wave, the fissure). */
export function spawnFront(w: World, src: number, els: Uint8Array, face: number, half: number, scale: number, range: number, kind: number = FRONT_KIND.ordinary): void {
  const v = w.waves, b = w.bodies;
  for (let k = 0; k < MAX_WAVES; k++) {
    if (v.alive[k]) continue;
    v.alive[k] = kind; v.owner[k] = src; v.dx[k] = cosTurns(face); v.dy[k] = sinTurns(face);
    v.x[k] = b.x[src] + v.dx[k] * WAVE_AHEAD; v.y[k] = b.y[src] + v.dy[k] * WAVE_AHEAD;
    v.half[k] = half; v.travelled[k] = 0; v.scale[k] = scale; v.range[k] = range;
    v.els.set(els.subarray(0, N_EL), k * N_EL);
    v.hit.fill(0, k * MAX_BODIES, (k + 1) * MAX_BODIES);
    v.hit[k * MAX_BODIES + src] = 1;
    return;
  }
}

/**
 * A ward going up on `i` clears them of what it guards against: Water of the wet, Fire of burning, Cold or Ice of chill and
 * a freeze. That costs whoever casts it a lump (CASTING.wardClears), only when there was something to clear, and never so
 * much that the ward falls. why: design/2026-12-26-wards-and-fire-clear-you
 */
function clearWarded(w: World, i: number, k: number, by: number): void {
  const b = w.bodies, s = w.seats;
  const wet = b.wet[i] > 0 && wardPoints(w, k, EL.water) > 0, burn = b.burn[i] > 0 && wardPoints(w, k, EL.fire) > 0;
  const cold = (b.chill[i] > 0 || b.frozen[i] > 0) && wardPoints(w, k, EL.cold) > 0;
  if (!wet && !burn && !cold) return;
  if (wet) b.wet[i] = b.soak[i] = 0;
  if (burn) b.burn[i] = 0;
  if (cold) b.chill[i] = b.frozen[i] = 0;
  s.conc[by] = Math.max(Math.min(s.conc[by], STRUCT.reserve + 1), s.conc[by] - CASTING.wardClears);
}

/**
 * A ward on `i`, kept up by `by` (yourself, or an ally the cursor was on). Each caster keeps one glass ward and one stone armour on
 * a wizard (their new one replaces their old of its kind, never anybody else's: wards.ts); a caster may keep up as many as their
 * Concentration can carry (every ward drains it), so a support player can ward the whole team and themselves.
 */
function putWard(w: World, i: number, spec: SpellSpec, by = i): void {
  if (!takePlace(w, i)) return;
  const s = w.seats, c = spec.counts;
  const kind = c[EL.earth - 1] ? WARD.stone : WARD.ward, k = wardPlace(w, i, by, kind); // (no elements: a general ward)
  s.wardBy[k] = by;
  s.ward[k] = kind;
  s.wardEls.set(restCounts(spec), k * N_EL);
  s.wardHp[k] = s.wardMax[k] = s.ward[k] === WARD.stone ? STRUCT.armourHp + STRUCT.armourHpPerRune * (spec.power - 1) : STRUCT.wardHp;
  if (s.ward[k] === WARD.ward) clearWarded(w, i, k, by); // stone armour stops matter, not elements
  // a little healing at once, into the extra health if they had no hurt to mend; not for the downed, whom a ward never healed up
  const b = w.bodies, life = s.wardEls[k * N_EL + EL.life - 1];
  if (!life || b.downed[i] || b.hp[i] <= 0) return;
  settleWardLife(w, i);
  const h = Math.min(STRUCT.wardLifeHeal * life, b.maxHp[i] - b.hp[i]);
  // (your own names no healer: the prompts that teach healing yourself wait for a real Life cast)
  if (h > 0) { w.tally?.heal(w, i, by, h, null, 'ward'); b.hp[i] += h; healedInFight(w, by, i); w.events.push({ tick: w.clock[0], kind: 'heal', who: i, src: by === i ? -1 : by, x: b.x[i], y: b.y[i], amount: h, look: EL.life }); }
}

// ---- Sigil -------------------------------------------------------------------------------------

/**
 * Where orb p of orbital device k sits on its owner's ring, in turns. All of one wizard's orbitals
 * share the ring (and its phase): their orbs are spaced evenly round it, in device order.
 */
export function orbitAngle(w: World, k: number, p: number): number {
  const dv = w.devices, owner = dv.owner[k];
  let before = 0, total = 0;
  for (let j = 0; j < MAX_DEVICES; j++) {
    if (dv.type[j] !== DEVICE.orbital || dv.owner[j] !== owner) continue;
    if (j < k) before += dv.charges[j];
    total += dv.charges[j];
  }
  return dv.phase[k] + (before + p) / Math.max(1, total);
}

function spawnDevice(w: World, src: number, type: number, spec: SpellSpec, x: number, y: number, x2 = x, y2 = y): number {
  const dv = w.devices;
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (dv.type[k]) continue;
    dv.type[k] = type; dv.owner[k] = src; dv.x[k] = x; dv.y[k] = y; dv.x2[k] = x2; dv.y2[k] = y2;
    dv.els.set(restCounts(spec), k * N_EL);
    dv.timer[k] = 0; dv.life[k] = type === DEVICE.turret ? DISRUPT.turretHp : 0; dv.charges[k] = 0; dv.phase[k] = 0; dv.chan[k] = 0;
    dv.heal[k] = spec.sub === EL.life ? 1 : 0;
    dv.born[k] = w.clock[0];
    dv.look[k] = spec.sub || spec.look;
    return k;
  }
  return -1;
}

/** The spell a device casts: its carried elements, as Force (turrets) or Place (glyphs). */
const deviceSpell = (w: World, k: number, cast: 'force' | 'place'): SpellSpec => compile(queueFromCounts(w.devices.els, k), cast);

/** A seat pays a device's shot from its pool: `share` of every rune of the payload, or nothing (it stalls). */
function payShot(w: World, owner: number, els: Uint8Array, at: number, share = 1): boolean {
  if (owner >= MAX_SEATS) return true; // (an enemy's costs nothing: he laid it before you came)
  const s = w.seats;
  for (let id = 1; id <= KEYED_EL; id++) if (s.runes[owner * N_EL + id - 1] < poolCost(els, at, id) * share) return false;
  for (let id = 1; id <= KEYED_EL; id++) {
    const n = poolCost(els, at, id) * share;
    if (n > 0) w.tally?.runes(w, owner, id, n, { els, at });
    s.runes[owner * N_EL + id - 1] -= n;
  }
  return true;
}

/**
 * Seconds between a turret's shots: slow enough that all your turrets together spend at most
 * STRUCT.turretShare of your regen of any element, so a turret can't empty your pool.
 */
function turretGap(w: World, k: number): number {
  const dv = w.devices, owner = dv.owner[k];
  if (owner >= MAX_SEATS) return STRUCT.turretEnemy;
  let turrets = 0;
  for (let j = 0; j < MAX_DEVICES; j++) if (dv.type[j] === DEVICE.turret && dv.owner[j] === owner) turrets++;
  let most = 0;
  for (let id = 1; id <= N_EL; id++) if (id !== EL.sigil) most = Math.max(most, dv.els[k * N_EL + id - 1]);
  return Math.max(STRUCT.turretInterval, (turrets * most * STRUCT.turretShotCost) / (regenOf(w, owner) * STRUCT.turretShare));
}

// ---- casting -----------------------------------------------------------------------------------

export const STRUCTURE_SHAPES: readonly string[] = ['wave', 'ring', 'arcwall', 'drawnwall', 'ward', 'guard', 'turret', 'orbitals', 'motes', 'glyph', 'lineglyph', 'weapon', 'aura'];

/** Raises a structure. (tx, ty) is the clamped cursor; (hx, hy) where a Place drag started. */
export function castStructure(w: World, src: number, spec: SpellSpec, face: number, tx: number, ty: number, hx: number, hy: number, on = src): void {
  const b = w.bodies, s = w.seats, x = b.x[src], y = b.y[src];
  switch (spec.shape) {
    case 'ring': arcWall(w, src, spec, x, y, STRUCT.ringRadius, 0, 0.5, STRUCT.ringSegs); break;
    case 'arcwall': { const a = arcShape(len(tx - x, ty - y)); arcWall(w, src, spec, x, y, a.r, face, a.half, STRUCT.arcSegs); break; }
    case 'drawnwall': drawnWall(w, src, spec, hx, hy, tx, ty); break;
    case 'ward': putWard(w, on, spec, src); break;
    case 'guard': conjureGuard(w, src, spec.counts); break; // held alongside your weapon (no two-handed weapons)
    case 'turret': {
      const k = spawnDevice(w, src, DEVICE.turret, spec, tx, ty);
      if (k >= 0) w.devices.timer[k] = T(0.4);
      break;
    }
    case 'orbitals': {
      // feeding a ring you already have costs only its elements: the ring holds one Binding however many orbs it has
      const k = spawnDevice(w, src, DEVICE.orbital, spec, x, y);
      if (k >= 0) {
        let n = 0; for (let e = 0; e < N_EL; e++) if (e !== EL.sigil - 1) n += spec.counts[e]; w.devices.charges[k] = Math.max(1, n);
        trimOrbit(w, src, k);
        // stacked orbitals share one ring: the new one takes up the phase of the caster's others
        for (let j = 0; j < MAX_DEVICES; j++) if (j !== k && w.devices.type[j] === DEVICE.orbital && w.devices.owner[j] === src) { w.devices.phase[k] = w.devices.phase[j]; break; }
      }
      break;
    }
    case 'motes': s.motes[src] = STRUCT.motes; break;
    case 'glyph': case 'lineglyph': {
      const k = spec.shape === 'glyph' ? spawnDevice(w, src, DEVICE.glyph, spec, tx, ty) : spawnDevice(w, src, DEVICE.lineglyph, spec, hx, hy, tx, ty);
      if (k >= 0) { w.devices.timer[k] = T(STRUCT.glyphArm); w.devices.charges[k] = glyphFull(w, k); }
      break;
    }
    case 'weapon': {
      if (carries(w)) { if (!s.weapon[src]) break; s.weaponEls.set(restCounts(spec), src * N_EL); chainEnds(w, src); w.gear!.shots[src] = 0; break; }
      // Ice conjures the Ice bow (hands.ts); Sigil alone the plain blade, which shapes your spells once the technique is unlocked
      s.wand[src] = spec.sub === EL.sigil && w.mode.shaping ? 1 : 0; s.weapon[src] = spec.sub; s.wandBorn[src] = w.clock[0];
      s.weaponEls.set(restCounts(spec), src * N_EL); s.weaponUses[src] = STRUCT.weaponUses;
      chainEnds(w, src);
      if (trialArm(w, src) && !FRONT.infuse) s.weaponEls[src * N_EL + s.weapon[src] - 1] = 1;
      break;
    }
    case 'aura':
      if (takePlace(w, on)) putAura(w, on, src, restCounts(spec), T(STRUCT.auraTime));
      break;
    default: break;
  }
  w.events.push({ tick: w.clock[0], kind: 'cast', who: src, x, y, text: spec.title, look: spec.look });
}

/**
 * Your orbit is one device: every orbital
 * cast adds its orbs to your ring, and the whole ring holds one Binding (heldBindings). Past orbitMax orbs, the oldest go.
 */
function trimOrbit(w: World, src: number, keep: number): void {
  const dv = w.devices;
  for (;;) {
    let total = 0, oldest = -1;
    for (let j = 0; j < MAX_DEVICES; j++) if (dv.type[j] === DEVICE.orbital && dv.owner[j] === src) { total += dv.charges[j]; if (j !== keep && (oldest < 0 || dv.born[j] < dv.born[oldest])) oldest = j; }
    if (total <= STRUCT.orbitMax || oldest < 0) return;
    if (--dv.charges[oldest] <= 0) dv.type[oldest] = DEVICE.none;
  }
}

/**
 * Would casting `spec` hold a Binding that seat doesn't hold yet? A turret, a glyph or an aura always; the rest (motes, a weapon or
 * wand, the orbital ring) replace or join what they already hold, so they hold one only when the seat has none of that kind.
 * `on` is who a Self cast lands on: what you put on an ally is still yours to hold.
 */
export function needsBinding(w: World, seat: number, spec: SpellSpec, on = seat): boolean {
  const s = w.seats, dv = w.devices;
  switch (spec.shape) {
    case 'turret': return !(w.run && stackOf(w, seat, PU.clockwork) > 0);
    case 'glyph': case 'lineglyph': return true;
    case 'orbitals': for (let k = 0; k < MAX_DEVICES; k++) if (dv.type[k] === DEVICE.orbital && dv.owner[k] === seat) return false; return true;
    case 'motes': return s.motes[seat] <= 0;
    case 'weapon': return takesRunes(w, spec.sub) ? false : trialArm(w, seat) || (!s.weapon[seat] && !s.wand[seat]);
    case 'ring': case 'arcwall': case 'drawnwall': return spec.wall === WALL.rock || spec.wall === WALL.ice; // a wall of stuff holds one while it stands
    case 'ward': return !!spec.counts[EL.earth - 1] && wardFrom(w, on, seat, WARD.stone) < 0; // stone armour
    case 'guard': return !s.guard[seat] || carriedGuard(w, seat); // a new guard replaces the one held, and the one you carry held none
    case 'aura': return true; // the same buff twice is two of them
    default: return false;
  }
}

/** A Strike with your conjured weapon (effects.ts heldBlow). Returns false without one. */
export function weaponSwing(w: World, src: number, face: number): boolean {
  const s = w.seats;
  if (!s.weapon[src] || s.weaponUses[src] <= 0) return false;
  heldBlow(w, src, face, 'strike');
  if (!trialArm(w, src) && --s.weaponUses[src] <= 0) loseWeapon(w, src);
  return true;
}

/**
 * Dismissing creations. Your Bindings are how many creations you can keep; each one holds a Binding while it stands.
 *   Double-tap Sigil (Sigil cancels Sigil) while the cursor is on one of yours: that one goes, and
 *   its Binding comes back after the cooldown (tickBindings). On yourself: your wand or weapon, auras and motes go, or with none of those the auras friends gave you. On a friend: the auras you gave them.
 *   Press Sigil with no free Binding twice quickly over nothing: your oldest creation goes (recallOldest).
 */
const HOVER = 1.0;
/** How far off a soldier's body the cursor may be to mean him, u: less than for a friend, since soldiers stand where you aim. */
export const ALLY_PICK = 0.5;
/** How near (x, y) is to body j as a wearer, as a share of HOVER: a big soldier is taken back from as far off as they are picked. */
const nearWearer = (w: World, j: number, x: number, y: number): number => len(x - w.bodies.x[j], y - w.bodies.y[j]) / (j < MAX_SEATS ? 1 : Math.max(1, (w.bodies.r[j] + ALLY_PICK) / HOVER));
const Q = { device: 1, onYou: 2, friend: 3 } as const;

/** Does seat have orbitals circling it? */
const ringOf = (w: World, seat: number): boolean => w.devices.type.some((t, k) => t === DEVICE.orbital && w.devices.owner[k] === seat);

function removeOne(w: World, seat: number, what: number, k: number): void {
  const s = w.seats, b = w.bodies;
  if (what === Q.device) w.devices.type[k] = DEVICE.none;
  else if (what === Q.friend) endAuras(w, k, seat);
  else {
    const kept = carriedArm(w, seat), mine = (!kept && (s.wand[seat] || s.weapon[seat])) || s.motes[seat] || ringOf(w, seat);
    if (!kept) s.wand[seat] = s.weapon[seat] = 0;
    s.motes[seat] = 0;
    // your own first; with nothing of yours there, what friends put on you
    if (!endAuras(w, seat, seat) && !mine) for (let by = 0; by < MAX_SEATS; by++) endAuras(w, seat, by);
  }
  const at = what === Q.friend ? k : seat, x = what === Q.device ? w.devices.x[k] : b.x[at], y = what === Q.device ? w.devices.y[k] : b.y[at];
  w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x, y, amount: 1, look: EL.sigil, ev: EV.dismiss, text: 'dismissed' });
}

/** The creation of yours under (x, y), if any: [kind, index]. */
function hovered(w: World, seat: number, x: number, y: number): [number, number] | null {
  const dv = w.devices, b = w.bodies, s = w.seats;
  let best: [number, number] | null = null, bd = HOVER;
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (!dv.type[k] || dv.owner[k] !== seat || dv.type[k] === DEVICE.orbital) continue;
    const d = dv.type[k] === DEVICE.lineglyph ? segDist(x, y, dv.x[k], dv.y[k], dv.x2[k], dv.y2[k])[0] : len(x - dv.x[k], y - dv.y[k]);
    if (d < bd) { bd = d; best = [Q.device, k]; }
  }
  // an aura you gave a friend holds your Binding, so it is yours to take back
  for (const j of wearers(w)) {
    if (j === seat || (j < MAX_SEATS && !inSeat(w, j)) || !aurasOn(w, j).some((k) => auraHolder(w, k) === seat)) continue;
    const d = nearWearer(w, j, x, y);
    if (d < bd) { bd = d; best = [Q.friend, j]; }
  }
  const onYou = (!carriedArm(w, seat) && (s.wand[seat] || s.weapon[seat])) || s.aura[seat] > 0 || s.motes[seat] || ringOf(w, seat);
  if (onYou && len(x - b.x[seat], y - b.y[seat]) < bd) best = [Q.onYou, seat];
  return best;
}

/** Sigil-Sigil cancel with the cursor at (x, y): dismiss what's there. True if something went. */
export function dismissAt(w: World, seat: number, x: number, y: number): boolean {
  const h = hovered(w, seat, x, y);
  if (!h) return false;
  if (h[0] === Q.onYou) for (let k = 0; k < MAX_DEVICES; k++) if (w.devices.type[k] === DEVICE.orbital && w.devices.owner[k] === seat) w.devices.type[k] = DEVICE.none;
  removeOne(w, seat, h[0], h[1]);
  return true;
}

/** Seat `seat` ends what `by` keeps on `on` (one of the two is `seat`: WARD_CLICK): the ward of that `kind` (WARD.ward or WARD.stone), or without one both. True if there was any. */
export function dismissWard(w: World, seat: number, on: number, by: number, kind = 0): boolean {
  const b = w.bodies;
  if (on < 0 || wearPlace(w, on) < 0 || by < 0 || by >= MAX_SEATS || (on < MAX_SEATS && !inSeat(w, on))) return false;
  if (!endFrom(w, on, by, kind)) return false;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x: b.x[on], y: b.y[on], amount: 1, look: EL.shield, ev: EV.dismiss, text: 'dismissed' });
  return true;
}

/** Ends the wards `by` keeps on seat `on`, or the one of that `kind`. True if there was any. */
function endFrom(w: World, on: number, by: number, kind = 0): boolean {
  let any = false;
  for (const kd of kind ? [kind] : [WARD.ward, WARD.stone]) { const k = wardFrom(w, on, by, kd); if (k >= 0) { endWard(w, k); any = true; } }
  return any;
}

/**
 * Shield-Shield cancel with the cursor at (x, y): your wall there comes down, the whole cast at once
 * (every segment raised on the same tick), or, with the cursor on you, your own ward and stone armour (with none of your own, the ones friends gave you) and conjured guard, or, on a friend, the ones you gave them.
 * Energy walls stop draining your Concentration; rock was paid once and gives nothing back. True if something went.
 */
export function dismissShieldAt(w: World, seat: number, x: number, y: number): boolean {
  const wl = w.walls, b = w.bodies, s = w.seats;
  let best = -1, bd = HOVER;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!wl.type[k] || wl.owner[k] !== seat) continue;
    const d = segDist(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])[0];
    if (d < bd) { bd = d; best = k; }
  }
  const guard = s.guard[seat] && !carriedGuard(w, seat);
  if ((guard || wardsOn(w, seat).some((k) => s.wardBy[k] !== LENT)) && len(x - b.x[seat], y - b.y[seat]) < bd) {
    if (!endFrom(w, seat, seat) && !guard) dropWard(w, seat);
    if (guard) s.guard[seat] = 0;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x: b.x[seat], y: b.y[seat], amount: 1, look: EL.shield, ev: EV.dismiss, text: 'dismissed' });
    return true;
  }
  for (const j of wearers(w)) {
    if (j !== seat && nearWearer(w, j, x, y) < bd && dismissWard(w, seat, j, seat)) return true;
  }
  if (best < 0) return false;
  dropWallCast(w, seat, wl.born[best]);
  return true;
}

/** Every segment of the wall seat raised on tick `born` comes down. */
function dropWallCast(w: World, seat: number, born: number): void {
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!wl.type[k] || wl.owner[k] !== seat || wl.born[k] !== born) continue;
    const look = wl.type[k] === WALL.rock ? EL.earth : wl.type[k] === WALL.ice ? EL.ice : EL.shield;
    w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.6, look, ev: EV.dismiss, text: 'dismissed' });
    wl.type[k] = WALL.none;
  }
}

/** The aura at index `k` ends, seat `seat` having asked for it. */
function dropAura(w: World, seat: number, k: number): void {
  const b = w.bodies, on = wearerAt(w, k, AURA_SLOTS);
  w.seats.aura[k] = 0;
  packAuras(w, on);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x: b.x[on], y: b.y[on], amount: 1, look: EL.sigil, ev: EV.dismiss, text: 'dismissed' });
}

/** Seat ends the `p`th thing its Bindings hold (bindingsHeld), and that alone. True if there was one. why: design/2026-12-26-buffs-and-bindings-on-the-hud */
export function dismissBinding(w: World, seat: number, p: number): boolean {
  const h = bindingsHeld(w, seat)[p], s = w.seats, b = w.bodies, dv = w.devices;
  if (!h) return false;
  if (h.kind === BIND.aura) { dropAura(w, seat, h.at); return true; }
  if (h.kind === BIND.wall) { dropWallCast(w, seat, h.at); return true; }
  if (h.kind === BIND.weather) { endSky(w, h.at); return true; }
  let x = b.x[seat], y = b.y[seat], look: number = EL.sigil;
  if (h.kind === BIND.stone) { const on = wearerOf(w, h.at); x = b.x[on]; y = b.y[on]; look = EL.shield; endWard(w, h.at); }
  else if (h.kind === BIND.turret || h.kind === BIND.glyph) { x = dv.x[h.at]; y = dv.y[h.at]; dv.type[h.at] = DEVICE.none; }
  else if (h.kind === BIND.orbital) { for (let k = 0; k < MAX_DEVICES; k++) if (dv.type[k] === DEVICE.orbital && dv.owner[k] === seat) dv.type[k] = DEVICE.none; }
  else if (h.kind === BIND.motes) s.motes[seat] = 0;
  else if (h.kind === BIND.guard) { s.guard[seat] = 0; look = EL.shield; }
  else { s.wand[seat] = 0; s.weapon[seat] = 0; }
  w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x, y, amount: 1, look, ev: EV.dismiss, text: 'dismissed' });
  return true;
}

/** Everything seat's magic holds up is gone, and every ward and buff on its wizard, and those it gave soldiers: it has slept. No Binding has to come back after it. */
export function letAllGo(w: World, seat: number): void {
  const s = w.seats, dv = w.devices, wl = w.walls;
  lightsOut(w, seat);
  for (let k = 0; k < MAX_DEVICES; k++) if (dv.type[k] && dv.owner[k] === seat) dv.type[k] = DEVICE.none;
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] && wl.owner[k] === seat) wl.type[k] = WALL.none;
  for (let k = 0; k < MAX_SKIES; k++) if (w.weather.owner[k] === seat) endSky(w, k);
  dropWard(w, seat);
  for (const k of aurasOn(w, seat)) s.aura[k] = 0;
  for (const i of wearers(w)) { // and what it gave the soldiers beside it (friends sleep the same night)
    if (i < MAX_SEATS) continue;
    for (const k of wardsOn(w, i).reverse()) if (s.wardBy[k] === seat) endWard(w, k);
    for (const k of aurasOn(w, i)) if (auraHolder(w, k) === seat) s.aura[k] = 0;
    packAuras(w, i);
  }
  loseWeapon(w, seat); s.motes[seat] = s.guard[seat] = 0;
  w.bodies.blessT[seat] = w.bodies.wet[seat] = 0; w.bodies.bless.fill(0, seat * 5, (seat + 1) * 5);
  s.bindHeld[seat] = 0; s.bindCool.fill(0, seat * MAX_BIND, (seat + 1) * MAX_BIND);
}

/** Seat ends the `p`th buff on itself, its own or a friend's (aurasOn, oldest first; BUFF_CLICK). True if there was one. */
export function dismissBuff(w: World, seat: number, p: number): boolean {
  const k = aurasOn(w, seat)[p];
  if (k === undefined) return false;
  dropAura(w, seat, k);
  return true;
}

/** Pressing Sigil twice with no free Binding: your oldest device or weapon goes (its Binding returns after the cooldown), or with neither your motes, then an aura you gave, your own first. */
export function recallOldest(w: World, seat: number): boolean {
  const dv = w.devices, s = w.seats, b = w.bodies;
  let what = 0, idx = -1, born = Infinity;
  // a Clockwork turret holds no Binding, so recalling it would free none
  for (let k = 0; k < MAX_DEVICES; k++) if (dv.type[k] && dv.owner[k] === seat && !freeDevice(w, k) && dv.born[k] < born) { born = dv.born[k]; what = Q.device; idx = k; }
  if ((s.wand[seat] || s.weapon[seat]) && !trialArm(w, seat) && s.wandBorn[seat] < born) { born = s.wandBorn[seat]; what = Q.onYou; idx = seat; }
  if (!what) {
    const on = s.motes[seat] ? seat : [...Array.from({ length: MAX_SEATS }, (_, d) => (seat + d) % MAX_SEATS), ...wearers(w).slice(MAX_SEATS)].find((j) => aurasOn(w, j).some((k) => auraHolder(w, k) === seat));
    if (on === undefined) {   // (the weather last: what is lost with it is everybody's)
      let sky = -1;
      for (let k = 0; k < MAX_SKIES; k++) if (w.weather.owner[k] === seat && (sky < 0 || w.weather.left[k] < w.weather.left[sky])) sky = k;
      if (sky >= 0) endSky(w, sky);
      return sky >= 0;
    }
    if (s.motes[seat]) s.motes[seat] = 0; else endAuras(w, on, seat);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x: b.x[on], y: b.y[on], amount: 1, look: EL.sigil, ev: EV.dismiss, text: 'dismissed' });
    return true;
  }
  if (what === Q.onYou) { s.wand[seat] = 0; s.weapon[seat] = 0; w.events.push({ tick: w.clock[0], kind: 'burst', who: seat, x: b.x[seat], y: b.y[seat], amount: 1, look: EL.sigil, ev: EV.dismiss, text: 'dismissed' }); }
  else if (what === Q.device && w.devices.type[idx] === DEVICE.orbital) { for (let k = 0; k < MAX_DEVICES; k++) if (w.devices.type[k] === DEVICE.orbital && w.devices.owner[k] === seat) removeOne(w, seat, Q.device, k); } // the ring is one device
  else removeOne(w, seat, what, idx);
  return true;
}

/** Where glyph `k` casts its spell: where it lies, a line's at both ends and its middle. */
function glyphSpots(w: World, k: number): [number, number][] {
  const dv = w.devices;
  if (dv.type[k] !== DEVICE.lineglyph) return [[dv.x[k], dv.y[k]]];
  return [0, 1, 2].map((f) => [dv.x[k] + (dv.x2[k] - dv.x[k]) * f / 2, dv.y[k] + (dv.y2[k] - dv.y[k]) * f / 2]);
}
/** Glyph `k` goes off: its Place spell at each of its spots, and it re-arms after glyphRearm, or goes when the last charge is spent. */
function glyphOff(w: World, k: number, owner: number): void {
  const dv = w.devices;
  if (runesIn(dv.els, k)) {
    const spec = deviceSpell(w, k, 'place');
    for (const [px, py] of glyphSpots(w, k)) fireSpell(w, owner, spec, 0, px, py, 0, { ox: px, oy: py, scale: STRUCT.glyphPower, lasts: STRUCT.glyphLasts });
  }
  burstEvent(w, owner, dv.x[k], dv.y[k], glyphRadiusOf(w, owner) * 1.5, dv.look[k]);
  if (--dv.charges[k] > 0) dv.timer[k] = T(STRUCT.glyphRearm); else dv.type[k] = DEVICE.none;
}

/** Rune motes: each cast spends one and gives back part of a rune of that spell's form element. */
export function spendMote(w: World, seat: number, form: number): void {
  const s = w.seats;
  if (!s.motes[seat] || !form) return;
  s.motes[seat]--;
  if (form === EL.ice) form = EL.cold; // an Ice spell's mote gives back toward Cold (Ice has no pool)
  const k = seat * N_EL + form - 1;
  s.runes[k] = Math.min(runeMax(w, seat, form), s.runes[k] + STRUCT.moteRefund);
}

// ---- per tick ----------------------------------------------------------------------------------

export function tickStructures(w: World): void {
  const b = w.bodies, s = w.seats, wl = w.walls, v = w.waves, dv = w.devices, tick = w.clock[0];

  // A charged rock wall that broke or was dismissed bursts with what it stored, once.
  for (let k = 0; k < MAX_WALLS; k++) if (!wl.type[k] && wl.charge[k] > 0) chargeBurst(w, k);

  // Rock times out: it stands rockLife seconds (more with Earth) and crumbles over the last few. Ice
  // walls likewise, shorter (iceLife, more with Ice), melting over the last iceMeltAway s.
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!solidWall(wl.type[k]) || wl.owner[k] < 0) continue; // the arena's own rock stays, and what grew by itself
    const ice = wl.type[k] === WALL.ice;
    const base = ice
      ? T(STRUCT.iceLife + STRUCT.iceLifePerRune * Math.max(0, wl.els[k * N_EL + EL.ice - 1] - 1))
      : T(STRUCT.rockLife + STRUCT.rockLifePerEarth * Math.max(0, wl.els[k * N_EL + EL.earth - 1] - 1));
    const life = Math.round((!ice && stackOf(w, wl.owner[k], PU.bedrock) ? base * 2 : base) * (stackOf(w, wl.owner[k], PU.lingering) ? PERKS.lingerLife : 1));
    const left = life - (tick - wl.born[k]);
    if (left <= 0) { w.events.push({ tick, kind: 'burst', who: wl.owner[k], x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.5, look: ice ? EL.ice : EL.earth, ev: EV.wallExpired }); if (wl.charge[k] > 0) chargeBurst(w, k); wl.type[k] = WALL.none; continue; } // a charged wall that crumbles away still lets its magic go
    const crumble = T(ice ? STRUCT.iceMeltAway : STRUCT.rockCrumble);
    // a living hedge regrows its own strength (Life runes in it), never past what its crumbling allows
    const mend = wl.type[k] === WALL.rock ? wl.els[k * N_EL + EL.life - 1] * STRUCT.hedgeRegen * rockShare(w, k) / 60 : 0;
    if (mend > 0) wl.hp[k] = Math.min(wl.maxHp[k], wl.hp[k] + mend);
    if (left < crumble) wl.hp[k] = Math.min(wl.hp[k], (wl.maxHp[k] * left) / crumble);
  }

  // Model A: energy drains Concentration; at the reserve floor the oldest energy structure breaks.
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!inSeat(w, i)) continue;
    tickBindings(w, i);
    const load = energyLoad(w, i);
    if (!load) continue;
    drainShield(w, i, (STRUCT.idleDrain * energyUpkeep(w, i)) / 60);
    if (s.conc[i] <= STRUCT.reserve) {
      let oldest = -1;
      for (let k = 0; k < MAX_WALLS; k++) if ((wl.type[k] === WALL.barrier || wl.type[k] === WALL.curtain) && wl.owner[k] === i && (oldest < 0 || wl.born[k] < wl.born[oldest])) oldest = k;
      // the oldest field gives way whole: every segment of its cast at once, each bursting (the view shatters it)
      if (oldest >= 0) {
        const born = wl.born[oldest];
        for (let k = 0; k < MAX_WALLS; k++) {
          if (!(wl.type[k] === WALL.barrier || wl.type[k] === WALL.curtain) || wl.owner[k] !== i || wl.born[k] !== born) continue;
          w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.8, look: EL.shield, ev: EV.wallBreak });
          wl.type[k] = WALL.none;
        }
      } else for (const j of wearers(w)) {
        const stone = wardFrom(w, j, i, WARD.stone), glass = wardFrom(w, j, i, WARD.ward);
        if (stone >= 0) endLife(w, stone); // (the stone itself is matter, and stays)
        if (glass >= 0 && s.wardBy[glass] === i) endWard(w, glass);
      }
    }
  }

  // After the drains above, so a ward that broke this tick no longer counts.
  for (const i of wearers(w)) {
    // an ally who has fallen, or wears nothing any more, leaves its place to another
    if (i >= MAX_SEATS && (w.bodies.kind[i] !== KIND.ally || (!wardsOn(w, i).length && !aurasOn(w, i).length))) leavePlace(w, i);
    else settleWardLife(w, i);
  }

  // Curtains pulse their elements on whoever stands in them (a Life curtain is a healing zone);
  // coated rock pulses its coat on whoever touches it (a Life wall heals those sheltering against
  // it, and the enemies bashing it too; a Fire wall burns them). The Earth is the wall itself.
  // An ice wall is all spikes: whoever presses against it is stabbed by its Ice (and the rest).
  pulsed.set(wl.type);
  for (let k = 0; k < MAX_WALLS; k++) {
    const ty = wl.type[k];
    if ((ty !== WALL.curtain && !solidWall(ty)) || (tick - wl.born[k]) % 30 !== 0) continue;
    const els = wl.els.slice(k * N_EL, k * N_EL + N_EL);
    els[EL.shield - 1] = 0;
    // rock pulses its coat: the Earth is the wall itself, Life is the hedge's growth (it no longer heals those sheltering), and Arcane is its charge
    if (ty === WALL.rock) { els[EL.earth - 1] = 0; els[EL.life - 1] = 0; els[EL.arcane - 1] = 0; if (!els.some((n) => n > 0)) continue; }
    const heal = els[EL.life - 1] > 0;
    // A wizard's coated force field: its harm bites only the other side pressing on it or battering
    // it, and its Life heals only its own team, as they pass through or stand against it. (A curtain of the place, the
    // battery's gate fire, burns whoever crosses it.)
    const field = ty === WALL.curtain && wl.owner[k] >= 0;
    const harm = els.slice(); harm[EL.life - 1] = 0; harm[EL.arcane - 1] = 0; // Arcane in a coat resists disruption and doesn't bite
    const harmful = harm.some((n) => n > 0);
    // A body touching several segments of the same wall is pulsed once.
    const scale = STRUCT.touchPower;
    const touches = (i: number, j: number) => segDist(b.x[i], b.y[i], wl.x1[j], wl.y1[j], wl.x2[j], wl.y2[j])[0] <= b.r[i] + 0.35;
    for (let i = 0; i < b.kind.length; i++) {
      if (wl.type[k] !== ty) break; // the coat ran out on this segment
      if (!alive(w, i) || !touches(i, k)) continue;
      let first = true;
      for (let j = 0; j < k && first; j++) if (pulsed[j] === ty && wl.owner[j] === wl.owner[k] && wl.born[j] === wl.born[k] && touches(i, j)) first = false;
      if (!first) continue;
      if (field) {
        const ally = b.team[i] === b.team[wl.owner[k]];
        if (ally) { if (heal) hit(w, i, stored(els, 0, PF.heal, 0, EL.life), hitOpts(payloadOf(compile(queueFromCounts(els), 'place')), wl.owner[k], scale)); }
        else if (harmful) coatBite(w, k, i); // each bite spends some of the coat
        continue;
      }
      hit(w, i, stored(els, 0, heal ? PF.heal : 0, 0, heal ? EL.life : 0), { ...hitOpts(spellPayload(compile(queueFromCounts(els), 'place')), wl.owner[k], scale), shatter: false });
      if (ty === WALL.ice) { damageWall(w, k, STRUCT.iceStab); if (wl.type[k] !== ty) break; } // the spikes break off in whoever they stab
    }
  }

  // Waves sweep forward and hit each body once.
  for (let k = 0; k < MAX_WAVES; k++) {
    if (!v.alive[k]) continue;
    const step = STRUCT.waveSpeed / 60;
    v.x[k] += v.dx[k] * step; v.y[k] += v.dy[k] * step; v.travelled[k] += step;
    // (indoors a wave ends at a wall, and whoever stands behind a pillar is missed)
    const back = v.travelled[k] + WAVE_AHEAD, wx = v.x[k] - v.dx[k] * back, wy = v.y[k] - v.dy[k] * back;
    if (indoorsClip(w, wx, wy, v.x[k], v.y[k]) < 1) { v.alive[k] = 0; continue; }
    const els = v.els.subarray(k * N_EL, k * N_EL + N_EL);
    const earth = els[EL.earth - 1], water = els[EL.water - 1], life = els[EL.life - 1];
    let onlyShield = true;
    for (let e = 0; e < N_EL; e++) if (e !== EL.shield - 1 && els[e]) onlyShield = false;
    for (let i = 0; i < b.kind.length; i++) {
      if (!alive(w, i) || v.hit[k * MAX_BODIES + i]) continue;
      const rx = b.x[i] - v.x[k], ry = b.y[i] - v.y[k];
      const along = rx * v.dx[k] + ry * v.dy[k], side = -rx * v.dy[k] + ry * v.dx[k];
      if (Math.abs(along) > 0.5 + b.r[i] || Math.abs(side) > v.half[k] + b.r[i] || walledOff(w, wx, wy, b.x[i], b.y[i])) continue;
      v.hit[k * MAX_BODIES + i] = 1;
      const paid = v.alive[k] !== FRONT_KIND.ordinary;
      const p = paid ? stored(v.els, k, PF.spell | (v.els[k * N_EL + EL.water - 1] ? PF.scald : 0) | (v.els[k * N_EL + EL.ice - 1] ? PF.freeze : 0), 0, anyRunes() ? formOf(v.els, k) : v.alive[k] === FRONT_KIND.fissure ? EL.earth : EL.fire)
        : stored(v.els, k, PF.arm | (life ? PF.heal : 0), water ? 1 : 0, earth ? EL.earth : water ? EL.water : EL.shield);
      setHitKind(HIT_KIND.wave);
      const dealt = hit(w, i, p, hitOpts(p, v.owner[k], v.scale[k], v.dx[k], v.dy[k]));
      if (v.alive[k] === FRONT_KIND.fissure && dealt > 0) breakWindup(w, i, true);
      if (onlyShield || water) addKnock(w, i, v.dx[k], v.dy[k], (onlyShield ? STRUCT.shove : 4) * friendShare(w, v.owner[k], i).push * (water ? tideMore(w, v.owner[k], i) : 1));
    }
    // The Shove wave sweeps shots away.
    if (onlyShield) {
      const m = w.missiles;
      for (let j = 0; j < m.alive.length; j++) {
        if (!m.alive[j] || m.owner[j] === v.owner[k]) continue;
        const rx = m.x[j] - v.x[k], ry = m.y[j] - v.y[k];
        if (Math.abs(rx * v.dx[k] + ry * v.dy[k]) < 0.6 && Math.abs(-rx * v.dy[k] + ry * v.dx[k]) < v.half[k]) m.alive[j] = 0;
      }
    }
    if (v.travelled[k] >= v.range[k]) v.alive[k] = 0;
  }

  // Devices.
  for (let k = 0; k < MAX_DEVICES; k++) {
    const type = dv.type[k];
    if (!type) continue;
    const owner = dv.owner[k];
    if (type === DEVICE.turret) {
      const target = dv.heal[k] ? nearest(w, dv.x[k], dv.y[k], STRUCT.turretRange, [], b.team[owner]) : nearestFoe(w, dv.x[k], dv.y[k], STRUCT.turretRange, owner, false, dv.els[k * N_EL + EL.earth - 1] > 0);
      // Channelling its spell (a spray, beam or arc, as you would): it follows the nearest target
      // for the channel's natural length, then rests as long as a shot would.
      if (dv.chan[k] > 0) {
        const spec = deviceSpell(w, k, 'force'), run = T(RHYTHM.naturalChannel) - dv.chan[k];
        if (target >= 0) dv.phase[k] = atan2Of(b.x[target] - dv.x[k], b.y[target] - dv.y[k]);
        if (spec.shape === 'arc') { if (run % T(SHAPES.arcInterval) === 0 && target >= 0) fireArc(w, owner, spec, dv.x[k], dv.y[k], target); }
        else channelTick(w, owner, spec, dv.phase[k], { x: dv.x[k], y: dv.y[k], t: run, aimD: target >= 0 ? len(b.x[target] - dv.x[k], b.y[target] - dv.y[k]) : STRUCT.turretRange, end: (ex, ey) => { dv.x2[k] = ex; dv.y2[k] = ey; } });
        if (--dv.chan[k] === 0) dv.timer[k] = T(turretGap(w, k));
        continue;
      }
      if (dv.timer[k] > 0) { dv.timer[k]--; continue; }
      if (target < 0) { dv.timer[k] = T(0.2); continue; }
      if (!payShot(w, owner, dv.els, k, STRUCT.turretShotCost)) { // dry: it waits for your regen
        if (tick % 30 === 0) w.events.push({ tick, kind: 'dry', who: owner, x: dv.x[k], y: dv.y[k], look: dv.look[k] });
        dv.timer[k] = T(0.25);
        continue;
      }
      // The turret casts the spell it was made with: a channel channels (above), the rest fire once.
      const spec = deviceSpell(w, k, 'force');
      const face = atan2Of(b.x[target] - dv.x[k], b.y[target] - dv.y[k]);
      if (spec.channel) { dv.chan[k] = T(RHYTHM.naturalChannel); dv.phase[k] = face; dv.x2[k] = dv.x[k]; dv.y2[k] = dv.y[k]; }
      else fireSpell(w, owner, spec.charge ? { ...spec, charge: false } : spec, face, b.x[target], b.y[target], 0, { ox: dv.x[k], oy: dv.y[k] });
      w.events.push({ tick, kind: 'zap', who: owner, x: dv.x[k], y: dv.y[k] - 0.5, x2: dv.x[k], y2: dv.y[k], look: dv.look[k] });
      dv.timer[k] = T(turretGap(w, k));
    } else if (type === DEVICE.glyph || type === DEVICE.lineglyph) {
      if (dv.timer[k] > 0) { dv.timer[k]--; continue; }
      const dormant = runesIn(dv.els, k) > 0 && formOf(dv.els, k) === EL.arcane // why: code/2026-12-21-arcane-gear
        && !(STRUCT.glyphWake > 0 && yours(w, owner) && runesIn(dv.els, k) > dv.els[k * N_EL + EL.arcane - 1]);
      const allies = dv.heal[k] === 1; // the Life glyph is for allies only; the rest wait for enemies
      for (let i = 0; i < b.kind.length; i++) {
        if (!alive(w, i)) continue;
        if (allies ? b.team[i] !== b.team[owner] : b.team[i] === b.team[owner]) continue;
        const d = type === DEVICE.glyph ? len(b.x[i] - dv.x[k], b.y[i] - dv.y[k]) : segDist(b.x[i], b.y[i], dv.x[k], dv.y[k], dv.x2[k], dv.y2[k])[0];
        if (d > glyphRadiusOf(w, owner) + b.r[i] || passesTear(w, i, dv.els, k)) continue;
        if (type === DEVICE.glyph && walledOff(w, dv.x[k], dv.y[k], b.x[i], b.y[i])) continue;
        if (dormant && !holdsMagic(w, i)) continue; // an Arcane glyph sleeps under bodies that hold no magic
        if (!runesIn(dv.els, k)) b.root[i] = Math.max(b.root[i], T(STRUCT.snareTime)); // the snare glyph (Sigil alone) holds them
        glyphOff(w, k, owner);
        break;
      }
      // the lighthouse's source wakes a glyph of Water that would reach it, as a portal does one of Arcane
      if (dv.type[k] === type && !dv.timer[k] && coreWakes(w, dv.els, k, (x, y) => Math.min(...glyphSpots(w, k).map(([px, py]) => len(x - px, y - py))) - glyphRadiusOf(w, owner))) glyphOff(w, k, owner);
    } else if (type === DEVICE.orbital) {
      dv.phase[k] += STRUCT.orbitSpeed / 60;
      dv.x[k] = b.x[owner]; dv.y[k] = b.y[owner];
      const n = dv.charges[k];
      for (let o = 0; o < n; o++) {
        const a = orbitAngle(w, k, o), ox = b.x[owner] + cosTurns(a) * STRUCT.orbitRadius, oy = b.y[owner] + sinTurns(a) * STRUCT.orbitRadius;
        if (walledOff(w, b.x[owner], b.y[owner], ox, oy)) continue;
        const target = dv.heal[k] ? nearest(w, ox, oy, STRUCT.orbitStrike, [owner], b.team[owner]) : nearestFoe(w, ox, oy, STRUCT.orbitStrike, owner, dv.els[k * N_EL + EL.arcane - 1] > 0, dv.els[k * N_EL + EL.earth - 1] > 0);
        if (target < 0) continue;
        const spec = deviceSpell(w, k, 'force');
        const p = spellPayload(spec);
        const dx = b.x[target] - ox, dy = b.y[target] - oy, d = len(dx, dy) || 1;
        // all the orbs one cast made strike orbitPower times between them, each at an orb's number
        let made = 0; for (let e = 0; e < N_EL; e++) if (e !== EL.sigil - 1) made += dv.els[k * N_EL + e];
        hit(w, target, p, hitOpts(p, owner, (STRUCT.orbitPower * (spec.heal ? 1 : STRUCT.orbPower)) / Math.max(1, made), dx / d, dy / d));
        // text: tells the sound an orb's strike from a turret's arc (events aren't in the state hash)
        w.events.push({ tick, kind: 'zap', who: owner, x: ox, y: oy, x2: b.x[target], y2: b.y[target], look: dv.look[k], ev: EV.orbital, text: 'orbital' });
        dv.charges[k]--;
        break; // one strike per tick
      }
      if (!dv.charges[k]) dv.type[k] = DEVICE.none;
    }
  }

  // Auras: every half second, those around you get the aura's elements.
  for (const i of wearers(w)) {
    if ((i < MAX_SEATS && !inSeat(w, i)) || !aurasOn(w, i).length) continue;
    tickOpenings(w, i);
    let hastes = 0;
    for (const at of aurasOn(w, i)) {
      if (isHaste(w, at) && hastes++) continue; // a second Haste waits for the first to run out
      if (--s.aura[at] % 30 === 0) pulseAura(w, i, at);
    }
    packAuras(w, i);
  }
}

/** The half-second beat of the aura at index `at`, worn by seat i: those around get its elements. Each aura beats for itself. */
function pulseAura(w: World, i: number, at: number): void {
  const b = w.bodies, els = w.seats.auraEls;
  const fire = els[at * N_EL + EL.fire - 1], water = els[at * N_EL + EL.water - 1];
  const cold = els[at * N_EL + EL.cold - 1], ice = els[at * N_EL + EL.ice - 1];
  const life = els[at * N_EL + EL.life - 1], earth = els[at * N_EL + EL.earth - 1];
  const shock = els[at * N_EL + EL.lightning - 1];
  const steam = Math.min(fire, water); // the Steam veil: Water and Fire together scald and hide, instead of soaking and burning (why: code/2026-12-21-water-states)
  const reach = auraReach(w, at);
  if (shock) shockAura(w, i, shock, reach);
  for (let t = 0; t < b.kind.length; t++) {
    if (!alive(w, t) || isTear(w, t)) continue;
    const d = len(b.x[t] - b.x[i], b.y[t] - b.y[i]);
    if (d > reach + b.r[t] || (t !== i && walledOff(w, b.x[i], b.y[i], b.x[t], b.y[t]))) continue;
    const foe = b.team[t] !== b.team[i];
    // the damaging auras reach friends too, closer in and no further with more runes (STRUCT.auraFriendShare)
    const harms = foe || (!b.downed[t] && d <= STRUCT.auraRadius * STRUCT.auraFriendShare + b.r[t]);
    if (life && t === i) { // regeneration is the wearer's alone
      const h = Math.min(STRUCT.regenAura * life, b.maxHp[t] - b.hp[t]); // each half second
      if (h > 0) { w.tally?.heal(w, t, auraHolder(w, at), h, null, 'aura'); b.hp[t] += h; w.events.push({ tick: w.clock[0], kind: 'heal', who: t, src: i, x: b.x[t], y: b.y[t], amount: h, look: EL.life }); }
    }
    if (t === i) continue;
    if (steam && foe) hit(w, t, STEAM, hitOpts(STEAM, i, auraScale(EL.fire, steam), (b.x[t] - b.x[i]) / (d || 1), (b.y[t] - b.y[i]) / (d || 1)));
    if (harms && fire > steam && (foe || !shapes(w, i))) ignite(w, t, auraScale(EL.fire, fire - steam) * DAMAGE.fire * (1 + STATUS.burnShareFire) * friendShare(w, i, t).damage * tideHarm(w, i, t), i, T(1.5)); // each half second, a Fire hit all as burn
    if (foe && cold) {
      addChill(w, t, 2.5 * cold * tideMore(w, i, t));
      if (!water) tryFreeze(w, t); // Cold on the wet, as in hit.ts; a Mist + Frost aura can't do both
    }
    if (harms && ice) spikeStab(w, i, t, ice, water);
    if (foe) {
      if (water > steam) addSoak(w, t, STATUS.soakPerRune * 0.5 * (water - steam) * tideMore(w, i, t)); // the mist soaks by its Water, each half second
      if (earth && d < b.r[t] + b.r[i] + 0.3) { const ux = (b.x[t] - b.x[i]) / (d || 1), uy = (b.y[t] - b.y[i]) / (d || 1); addKnock(w, t, ux, uy, 6 * earth); }
    } else if (water > steam) douse(w, t); // the mist douses burning allies
  }
}

/** An aura's half-second hit with `n` runes of element `id`: auraPower, each extra rune worth what it is in any spell. */
const auraScale = (id: number, n: number): number => STRUCT.auraPower * formCurve(id, n, COMBAT.formScaling);

/**
 * The Spike aura's stab on body `t`: an Ice hit (its damage, a little chill, and a freeze if they were already wet). With a
 * Mist aura too, the wet it leaves is hidden from the stab: one aura can't do both.
 */
function spikeStab(w: World, i: number, t: number, ice: number, water: number): void {
  const b = w.bodies, wet = b.wet[t], soak = b.soak[t];
  if (water) b.wet[t] = 0;
  hit(w, t, SPIKE, { ...hitOpts(SPIKE, i, auraScale(EL.ice, ice)), shatter: false });
  if (water && b.wet[t] === 0) { b.wet[t] = wet; b.soak[t] = soak; }
}

/**
 * The Lightning aura's half-second arcs from seat `i`: one to the enemy in reach, and one to a friend inside the closer
 * friendly radius (STRUCT.auraFriendShare), each the wettest first, then the nearest. `reach`: the aura's (auraReach).
 */
function shockAura(w: World, i: number, n: number, reach: number): void {
  const scale = STRUCT.shockAura * formCurve(EL.lightning, n, COMBAT.formScaling);
  const b = w.bodies;
  for (const friend of [false, true]) {
    const best = jumpTarget(w, b.x[i], b.y[i], friend ? STRUCT.auraRadius * STRUCT.auraFriendShare : reach, [i, ...sparedBy(w, i)], b.team[i], undefined, friend ? 1 : -1);
    if (best < 0) continue;
    const dx = b.x[best] - b.x[i], dy = b.y[best] - b.y[i], d = len(dx, dy);
    w.events.push({ tick: w.clock[0], kind: 'zap', who: i, x: b.x[i], y: b.y[i], x2: b.x[best], y2: b.y[best], look: EL.lightning, text: 'aura' });
    hit(w, best, SHOCK, d > 1e-6 ? hitOpts(SHOCK, i, scale, dx / d, dy / d) : hitOpts(SHOCK, i, scale));
  }
}

/** How many times glyph `k` goes off when new: the snare glyph (no elements) once. */
export const glyphFull = (w: World, k: number): number => (runesIn(w.devices.els, k) ? STRUCT.glyphCharges : 1);

/** Element runes (not Sigil) a device carries. */
function runesIn(els: Uint8Array, k: number): number {
  let n = 0;
  for (let e = 0; e < N_EL; e++) if (e !== EL.sigil - 1) n += els[k * N_EL + e];
  return n;
}

/** Is body `i` under Haste (Sigil alone on themselves: an aura with no elements)? */
export function hasted(w: World, i: number): boolean {
  return aurasOn(w, i).some((k) => isHaste(w, k));
}

/**
 * Haste: how many times as fast seat `i` walks, winds up and recovers. Haste (Sigil alone on
 * yourself or an ally) gives STRUCT.hasteMult; Survive's Quickstep is a permanent, weaker one
 * (PERKS.quickstep a stack), and the two multiply.
 */
export const hasteOf = (w: World, i: number): number => {
  if (i < 0) return 1;
  const aura = hasted(w, i) ? STRUCT.hasteMult : 1;
  const q = stackOf(w, i, PU.quickstep);
  return (q ? aura * (1 + PERKS.quickstep * q) : aura) * boon(w, i, 'pace');
};

/** A glyph's trigger radius: STRUCT.glyphRadius, wider with Lingering. */
export const glyphRadiusOf = (w: World, owner: number): number => STRUCT.glyphRadius * lingerSize(w, owner);

/** What a Binding can be doing, for the drum lesson's text (bindingSlots). */
export const BIND = { free: 0, cooling: 1, turret: 2, glyph: 3, orbital: 4, aura: 5, motes: 6, weapon: 7, wand: 8, wall: 9, stone: 10, guard: 11, weather: 12 } as const;

/** How many of seat's Bindings are cooling down. */
const coolingBindings = (w: World, seat: number): number => {
  let n = 0;
  for (let j = 0; j < MAX_BIND; j++) if (w.seats.bindCool[seat * MAX_BIND + j] > 0) n++;
  return n;
};

/** Bindings seat can spend on a new thing now: its count, less those held and those cooling. */
export const freeBindings = (w: World, seat: number): number =>
  Math.max(0, bindMax(w, seat) - Math.max(heldBindings(w, seat), w.seats.bindHeld[seat]) - coolingBindings(w, seat)); // one just ended counts as held until tickBindings starts its cooldown

/** Is one of seat's Bindings on its way back? (A cooldown left over from a bigger count brings none.) */
export const bindingComing = (w: World, seat: number): boolean =>
  coolingBindings(w, seat) > 0 && bindMax(w, seat) > heldBindings(w, seat);

/** Ticks until seat has a free Binding again, by the cooldowns running; Infinity with none that would free one. */
export function bindingBack(w: World, seat: number): number {
  const at = seat * MAX_BIND, cool = Array.from(w.seats.bindCool.subarray(at, at + MAX_BIND)).filter((n) => n > 0).sort((a, b) => a - b);
  const first = heldBindings(w, seat) + cool.length - bindMax(w, seat); // cooldowns past the count free nothing
  return cool[Math.max(0, first)] ?? Infinity;
}

/** One thing a Binding holds: its kind (BIND) and where it is: a device, the aura's or the stone armour's index, a wall cast's birth tick, a weather's place; else the seat. */
export interface Held { kind: number; at: number }

/** What seat's Bindings hold, one entry a Binding, in the order the HUD draws them; a click names one by its place here (BIND_CLICK). */
export function bindingsHeld(w: World, seat: number): Held[] {
  const dv = w.devices, s = w.seats, out: Held[] = [];
  let ring = false;
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (!dv.type[k] || dv.owner[k] !== seat || freeDevice(w, k)) continue;
    if (dv.type[k] === DEVICE.orbital) { if (!ring) out.push({ kind: BIND.orbital, at: k }); ring = true; }
    else out.push({ kind: dv.type[k] === DEVICE.turret ? BIND.turret : BIND.glyph, at: k });
  }
  for (const j of wearers(w)) for (const k of aurasOn(w, j)) if (auraHolder(w, k) === seat) out.push({ kind: BIND.aura, at: k });
  if (s.motes[seat] > 0) out.push({ kind: BIND.motes, at: seat });
  if (s.weapon[seat] && !trialArm(w, seat)) out.push({ kind: BIND.weapon, at: seat });
  else if (s.wand[seat]) out.push({ kind: BIND.wand, at: seat });
  for (const j of wearers(w)) for (const k of wardsOn(w, j, WARD.stone)) if (wardHolder(w, k) === seat) out.push({ kind: BIND.stone, at: k });
  if (s.guard[seat] && !carriedGuard(w, seat)) out.push({ kind: BIND.guard, at: seat });
  for (const born of stoneCasts(w, seat)) out.push({ kind: BIND.wall, at: born });
  for (let k = 0; k < MAX_SKIES; k++) if (w.weather.owner[k] === seat) out.push({ kind: BIND.weather, at: k });
  return out;
}

/** Each of seat's Bindings in turn (held ones first, then cooling, then free): [kind (BIND), ticks left while cooling]. */
export function bindingSlots(w: World, seat: number): [number, number][] {
  const s = w.seats, out = bindingsHeld(w, seat).map((h): [number, number] => [h.kind, 0]);
  const cool: number[] = [];
  for (let j = 0; j < MAX_BIND; j++) if (s.bindCool[seat * MAX_BIND + j] > 0) cool.push(s.bindCool[seat * MAX_BIND + j]);
  cool.sort((a, b) => a - b);
  for (const t of cool) out.push([BIND.cooling, t]);
  const n = bindMax(w, seat);
  while (out.length < n) out.push([BIND.free, 0]);
  return out.slice(0, n);
}

/**
 * Bindings come back a cooldown after what they held ends, however it ended (spent, broken, dismissed, timed out): each tick
 * the number held is compared with last tick's, and every one fewer starts a cooldown. A wizard whose count shrank (a
 * power-up, a new room) drops cooldowns that no longer fit.
 */
function tickBindings(w: World, seat: number): void {
  const s = w.seats, at = seat * MAX_BIND, held = heldBindings(w, seat);
  for (let j = 0; j < MAX_BIND; j++) if (s.bindCool[at + j] > 0 && --s.bindCool[at + j] === 0) w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.bindingBack, who: seat, x: w.bodies.x[seat], y: w.bodies.y[seat] });
  for (let n = s.bindHeld[seat] - held; n > 0; n--) {
    let j = 0;
    while (j < MAX_BIND && s.bindCool[at + j] > 0) j++;
    if (j < MAX_BIND) s.bindCool[at + j] = T(CASTING.bindCooldown);
  }
  s.bindHeld[seat] = held;
}

/**
 * The most element `id`'s pool holds now: its max, less what's queued, so that nobody walks into a fight with more runes than
 * their pools. While the wizard fights (fighting.ts) it is the whole max; what came back behind the queue goes when they stop.
 * Never below 0 (Shield and Sigil have no pool). why: design/2026-12-30-queued-runes-come-back-in-a-fight
 */
export const poolCap = (w: World, seat: number, id: number): number => (fighting(w, seat) ? runeMax(w, seat, id) : Math.max(0, runeMax(w, seat, id) - queuedOf(w, seat, id)));

/** Runes of element `id` held in seat's queue. Ice holds a Water and a Cold, Steam a Water and a Fire. */
export function queuedOf(w: World, seat: number, id: number): number {
  if (jarOpen(w, seat)) return 0; // (a bottle's runes are none of yours)
  const s = w.seats;
  let n = 0;
  for (let k = 0; k < s.queueLen[seat]; k++) {
    const q = s.queue[seat * QUEUE_MAX + k], o = s.owe[seat * QUEUE_MAX + k]; // a ghost's unpaid part isn't held
    n += slotHolds(q, o, id);
  }
  return n;
}

/** Which of seat's pools are full, as a bitmask (1 << element id), for the shared regen budget (world.ts regenRate). */
export function fullMask(w: World, seat: number): number {
  let m = 0;
  for (let e = 1; e <= N_EL; e++) if (w.seats.runes[seat * N_EL + e - 1] >= poolCap(w, seat, e)) m |= 1 << e;
  return m;
}

function nearestFoe(w: World, x: number, y: number, r: number, owner: number, tears = false, stone = false): number {
  const b = w.bodies;
  let best = -1, bd = r;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || i === owner || b.team[i] === b.team[owner] || (!tears && isTear(w, i)) || (!stone && onlyEarth(w, i))) continue; // (a turret shoots at whoever holds a portal, not at it, and at the loose ring only with Earth)
    const d = len(b.x[i] - x, b.y[i] - y) - b.r[i];
    if (d < bd && !walledOff(w, x, y, b.x[i], b.y[i])) { bd = d; best = i; }
  }
  return best;
}

const atan2Of = (dx: number, dy: number): number => atan2Turns(dy, dx);

/** A turret's lightning: one arc from the device to its target, carrying the payload. */
function fireArc(w: World, owner: number, spec: SpellSpec, ox: number, oy: number, target: number): void {
  const b = w.bodies, p = spellPayload(spec);
  const dx = b.x[target] - ox, dy = b.y[target] - oy, d = len(dx, dy) || 1;
  w.events.push({ tick: w.clock[0], kind: 'zap', who: owner, x: ox, y: oy, x2: b.x[target], y2: b.y[target], look: spec.look });
  hit(w, target, p, hitOpts(p, owner, spec.heal ? SHAPES.chainHealPower : SHAPES.arcPower, dx / d, dy / d)); // your own arc's power
}

