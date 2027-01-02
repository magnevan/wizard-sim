/**
 * Wall geometry and the low-level structure rules that other systems ask about: does a ray or
 * a missile hit a wall, where do bodies get pushed out of rock, how is
 * the Shield pool drained. Kept free of effects.ts so both effects and structures can use it.
 *
 * Walls (Shield): rock (Earth) and ice are stuff, paid once, with hit points; barriers (Shield alone)
 * and coated fields (Shield + other elements, the curtain type) are energy and drain their owner's
 * Shield pool (Model A). Rock stops everyone's bodies, shots and beams. A wizard's barrier or coated
 * field is a force field: it stops the other team's bodies, shots and beams, and lets its own team's
 * through. A curtain of the place (the battery's gate fire) lets everything through and pulses its
 * elements on whoever is in it.
 */
import { WALL, solidWall } from './compile';
import { doorAt, hitDoor, slip } from './post';
import { hitMine, mineBlockAt } from './mine';
import { CASTING, COMBAT, DAMAGE, DISRUPT, GEAR, STRUCT, SURFACE, T } from './config';
import { floorDisc } from './surfaces';
import { EL, N_EL, elementName, formCurve, formOf } from './elements';
import { len } from './geom';
import { carriedOff, underWater, waterOn } from './lake';
import { terrainAlong, terrainNear } from './terrain';
import { ARCH, ARCHETYPES } from './archetypes';
import { auraHolder, aurasOn } from './auras';
import { HEX, hitGlass } from './enemy-magic';
import { GANG, dropDoor } from './gang';
import { shieldHit } from './class';
import { metInFight } from './fighting';
import { lifeUpkeep, wardLife, wardsOn, wearerOf } from './wards';
import { wears } from './worn';
import { DEVICE, EV, KIND, MAX_DEVICES, MAX_BODIES, MAX_SEATS, MAX_WALLS, TEAM, TERRAIN, WARD, WILD, alive, carriedGuard, freeDevice, normalHp, wearPlace, wearers, type Bodies, trialArm, type World, inSeat } from './world';

/** What clipRay and wallAt return for the room's terrain: never a slot in w.walls. (Which segment it was never matters.) */
export const TERRAIN_HIT = MAX_WALLS;
/** Is what clipRay or wallAt returned rock: the room's, or a cast stone wall? (Not -1, a barrier, or a curtain.) */
export const isRockHit = (w: World, k: number): boolean => k === TERRAIN_HIT || solidWall(w.walls.type[k]); // an ice wall counts: it is solid too

/** Closest point on segment (x1,y1)-(x2,y2) to (px,py): returns [distance, t in 0..1]. */
export function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): [number, number] {
  const t = segT(px, py, x1, y1, x2, y2);
  return [len(px - (x1 + (x2 - x1) * t), py - (y1 + (y2 - y1) * t)), t];
}
/** Where on the segment (x1,y1)-(x2,y2) the closest point to (px,py) is: t in 0..1. */
export function segT(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  const t = l2 > 1e-12 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  return Math.max(0, Math.min(1, t));
}
/** segDist's distance alone, without the array (the same arithmetic, so the same bits): for hot loops. */
export function segLen(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const t = segT(px, py, x1, y1, x2, y2);
  return len(px - (x1 + (x2 - x1) * t), py - (y1 + (y2 - y1) * t));
}
/**
 * Is (px, py) surely farther than `r` from the segment? A box test: points outside the segment's box grown
 * by r (plus a hair for rounding) can't be within r, so callers skip the exact distance for them.
 */
const far = (x1: number, y1: number, x2: number, y2: number, px: number, py: number, r: number): boolean => {
  const m = r + 1e-6;
  return px < Math.min(x1, x2) - m || px > Math.max(x1, x2) + m || py < Math.min(y1, y2) - m || py > Math.max(y1, y2) + m;
};

/** Distance along a ray (unit d) to a segment, or -1 if it misses (thick by `pad`). */
function raySeg(ox: number, oy: number, dx: number, dy: number, x1: number, y1: number, x2: number, y2: number, pad: number): number {
  const ex = x2 - x1, ey = y2 - y1;
  const den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-12) return -1;
  const t = ((x1 - ox) * ey - (y1 - oy) * ex) / den; // along the ray
  const u = ((x1 - ox) * dy - (y1 - oy) * dx) / den; // along the segment
  const el = len(ex, ey) || 1;
  if (t < 0 || u < -pad / el || u > 1 + pad / el) return -1;
  return Math.max(0, t - pad);
}

/** Distance along a ray (unit d) to a segment, or -1 if it misses: raySeg without thickness. */
export const rayHitsSeg = (ox: number, oy: number, dx: number, dy: number, x1: number, y1: number, x2: number, y2: number): number => raySeg(ox, oy, dx, dy, x1, y1, x2, y2, 0);

/**
 * Is wall k a force field: a barrier (Shield alone) or a coated one (Shield + elements, the curtain type), raised by a
 * wizard? It stops the other side's bodies, shots and beams and lets its own team through. A curtain that belongs to
 * the place (the battery's gate fire) is not one: it stops nothing and burns whoever crosses.
 */
export const isField = (w: World, k: number): boolean => k < MAX_WALLS && (w.walls.type[k] === WALL.barrier || (w.walls.type[k] === WALL.curtain && w.walls.owner[k] >= 0));
export const fieldTeam = (w: World, k: number) => w.walls.owner[k] === TERRAIN ? TEAM.players : w.bodies.team[w.walls.owner[k]];
/** Is wall k a pane of glass held by an enemy's body (enemy-magic.ts)? Its pool is Walls.hp. */
export const isEnemyGlass = (w: World, k: number): boolean => k < MAX_WALLS && w.walls.type[k] === WALL.barrier && w.walls.owner[k] >= MAX_SEATS;
/** Is enemy's pane k no glass but a highwayman's coach door (gang.ts)? Its strength is Walls.hp. */
export const isCoachDoor = (w: World, k: number): boolean => isEnemyGlass(w, k) && w.bodies.arch[w.walls.owner[k]] === ARCH.doorwoman;
/** The pane enemy body i holds, or -1. */
export function paneOf(w: World, i: number): number {
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) if (wl.owner[k] === i && isEnemyGlass(w, k) && !isCoachDoor(w, k)) return k;
  return -1;
}
/** An enemy's pane k is gone: burst, or let go by whoever held it (`let`). It is a while before he raises another. */
export function breakGlass(w: World, k: number, letGo = false): void {
  const wl = w.walls, i = wl.owner[k];
  if (isCoachDoor(w, k)) { dropDoor(w, k); return; }
  if (w.magic) w.magic.glassT[i] = T(HEX.again);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.8, look: EL.shield, ev: letGo ? EV.dismiss : EV.wallBreak });
  wl.type[k] = WALL.none;
}
/** The enemies' pane that stands between (ax, ay) and (bx, by), or -1. */
export function glassBetween(w: World, ax: number, ay: number, bx: number, by: number): number {
  const wl = w.walls, d = len(bx - ax, by - ay);
  if (d < 1e-6) return -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!isEnemyGlass(w, k)) continue;
    const t = rayHitsSeg(ax, ay, (bx - ax) / d, (by - ay) / d, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (t >= 0 && t < d) return k;
  }
  return -1;
}
const blocksShots = (w: World, k: number) => solidWall(w.walls.type[k]) || isField(w, k);
/** Does wall k stop something of `team` (-1: anyone's)? A force field lets its own team through. */
const stops = (w: World, k: number, team: number): boolean => blocksShots(w, k) && !(team >= 0 && isField(w, k) && fieldTeam(w, k) === team);

/** Resistance points a coated force field has against element id: STRUCT.wardPerRune a rune of it (Cold and Ice one family). */
function fieldPoints(w: World, k: number, id: number): number {
  if (w.walls.type[k] !== WALL.curtain) return 0;
  const e = w.walls.els, at = k * N_EL;
  const n = id === EL.cold ? Math.max(e[at + EL.cold - 1], e[at + EL.ice - 1]) : e[at + id - 1]; // Ice's impact is matter: only an Ice coat meets it
  return n * STRUCT.wardPerRune;
}

/** What a shot or beam does to wall k: payloadDamage, less what a coated force field resists of each element. */
export function wallDamage(w: World, k: number, els: Uint8Array, at: number, scale: number, spell = false): number {
  if (k < 0 || k >= MAX_WALLS || w.walls.type[k] !== WALL.curtain) return payloadDamage(els, at, scale, spell);
  const per = spell ? DAMAGE : GEAR;
  let d = 0;
  for (let id = 1; id <= N_EL; id++) d += (per[elementName(id)] * els[at * N_EL + id - 1]) / (1 + fieldPoints(w, k, id));
  return Math.max(4, d) * scale;
}

/** Your team's coated force field a shot at (x, y), radius r, is passing through, or -1 (it lends the shot its coat). */
export function fieldAt(w: World, x: number, y: number, r: number, team: number): number {
  const wl = w.walls;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (wl.type[k] !== WALL.curtain || !isField(w, k) || w.bodies.team[wl.owner[k]] !== team) continue;
    if (segLen(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) <= r + STRUCT.wallThickness) return k;
  }
  return -1;
}

/** The nearest of your team's coated force fields a ray crosses within `reach`: [distance, slot] or [reach, -1]. */
export function fieldAlong(w: World, ox: number, oy: number, dx: number, dy: number, reach: number, team: number): [number, number] {
  const wl = w.walls;
  let best = reach, hit = -1;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (wl.type[k] !== WALL.curtain || !isField(w, k) || w.bodies.team[wl.owner[k]] !== team) continue;
    const t = raySeg(ox, oy, dx, dy, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k], STRUCT.wallThickness);
    if (t >= 0 && t < best) { best = t; hit = k; }
  }
  return [best, hit];
}

/**
 * A hit's disruption at `scale`; 0 when it carries no Arcane. A spell's Arcane runes bring DISRUPT.perRune each, whatever they are
 * mixed with. Anything else's is its Arcane runes' share of the runes in it (Shield and Sigil are styles, not payload) times its plain
 * damage. why: design/2026-12-23-arcane-against-magic
 */
export const disruptOf = (els: Uint8Array, at: number, scale: number, spell = false): number => {
  if (spell) {
    const n = els[at * N_EL + EL.arcane - 1];
    return n ? DISRUPT.perRune * scale * (formOf(els, at) === EL.arcane ? formCurve(EL.arcane, n, COMBAT.formScaling) : n) : 0;
  }
  const share = disruptShare(els, at);
  return share > 0 ? share * payloadDamage(els, at, scale) : 0;
};

/** Arcane's share of the runes in a payload (Shield and Sigil are styles, not payload): 1 for pure Arcane, 0 with none. */
export function disruptShare(els: Uint8Array, at: number): number {
  const arcane = els[at * N_EL + EL.arcane - 1];
  if (!arcane) return 0;
  let all = 0;
  for (let id = 1; id <= N_EL; id++) if (id !== EL.shield && id !== EL.sigil) all += els[at * N_EL + id - 1];
  return all > 0 ? arcane / all : 0;
}

/** The resistance points a ward's `n` runes of an element give: one turns away as much of it as a general ward does of everything, and n let through an n-th of what one does. why: design/2026-12-23-wards-count-every-rune */
export const wardResist = (n: number): number => (n ? n / (1 - STRUCT.wardSoftens) - 1 : 0);

/** Damage a shot or beam does to a wall: the plain element damage of its payload. */
export function payloadDamage(els: Uint8Array, at: number, scale: number, spell = false): number {
  const per = spell ? DAMAGE : GEAR;
  let d = 0;
  for (let id = 1; id <= N_EL; id++) d += per[elementName(id)] * els[at * N_EL + id - 1];
  return Math.max(4, d) * scale;
}

/** How much magic a payload (els at `at`) hands a charged rock wall it hits: its plain damage at `scale`, nothing for a rock (anything with Earth in it is matter). */
export function magicOf(els: Uint8Array, at: number, scale: number, spell = false): number {
  if (els[at * N_EL + EL.earth - 1]) return 0;
  const per = spell ? DAMAGE : GEAR;
  let d = 0;
  for (let id = 1; id <= N_EL; id++) if (id !== EL.shield && id !== EL.sigil) d += per[elementName(id)] * els[at * N_EL + id - 1];
  return d * scale;
}

/** The share of a full piece's strength rock wall segment k was raised with: under 1 in a ring or a long line (structures.ts spreadOver). */
export const rockShare = (w: World, k: number): number => Math.min(1, w.walls.maxHp[k] / (STRUCT.rockHp + STRUCT.rockHpPerRune * Math.max(0, w.walls.els[k * N_EL + EL.earth - 1] - 1)));

/** What rock wall segment k can hold of stored magic: STRUCT.chargePerArcane a rune of Arcane in it, less in a wall spread thin; 0 for any other wall. why: code/2026-12-21-shield-rework */
export function chargeCap(w: World, k: number): number {
  const wl = w.walls;
  return wl.type[k] === WALL.rock && wl.owner[k] >= 0 ? wl.els[k * N_EL + EL.arcane - 1] * STRUCT.chargePerArcane * rockShare(w, k) : 0;
}

/** How full (0..1) the charged rock wall segment k is, for the view's glow; 0 for a wall that can't hold a charge. */
export function chargeOf(w: World, k: number): number {
  const cap = chargeCap(w, k);
  return cap > 0 ? Math.min(1, w.walls.charge[k] / cap) : 0;
}

/** A coated force field's coat is spent: the segment is a plain barrier from now on (its coat's resistances, bites and lent elements go). */
export function spendCoat(w: World, k: number): void {
  const wl = w.walls;
  wl.type[k] = WALL.barrier; wl.hp[k] = wl.maxHp[k] = 0;
  const keep = wl.els[k * N_EL + EL.shield - 1];
  wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  wl.els[k * N_EL + EL.shield - 1] = keep;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: wl.owner[k], x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.5, look: EL.shield, ev: EV.coatSpent });
}

/**
 * Damages wall k. `fire`: Fire runes in what hit it; Fire melts an ice wall (STRUCT.iceMelt) and burns a hedge (STRUCT.hedgeBurn).
 * (px, py): where the blow came from, for the view's note (EV.wallHit) at the nearest point of the wall; the wall's middle when
 * not given; the note's `look` is Fire when Fire was in it, for a hedge catching light. `disrupt`: the hit's disruption
 * (disruptOf): a force field's holder loses that much more Concentration (less an Arcane coat's share); rock and ice are matter
 * and take none. `magic`: the magic the blow carries (magicOf): a charged rock wall stores
 * it, up to its cap, to burst later (structures.ts). A coated field's attacker is bitten by wallblow.ts batterWall.
 */
export function damageWall(w: World, k: number, dmg: number, fire = 0, px = NaN, py = NaN, disrupt = 0, magic = 0, by = -1): void {
  const wl = w.walls;
  if (k === TERRAIN_HIT) return;
  const door = w.post ? doorAt(w, k) : -1, block = w.mine ? mineBlockAt(w, k) : -1;
  if (wl.owner[k] === TERRAIN && door < 0 && block < 0) return; // the room's own rock doesn't break
  metInFight(w, by, wl.owner[k]); // (`by`: the body whose blow it is, or -1)
  const at = px === px ? segT(px, py, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) : 0.5;
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.wallHit, who: k, x: wl.x1[k] + (wl.x2[k] - wl.x1[k]) * at, y: wl.y1[k] + (wl.y2[k] - wl.y1[k]) * at, amount: dmg, src: 0, look: fire > 0 ? EL.fire : 0 });
  if (door >= 0) { hitDoor(w, door, dmg, by); return; }
  if (block >= 0) { hitMine(w, block, dmg, fire, by); return; }
  if (w.twist && by >= MAX_SEATS && wl.owner[k] === WILD) return; // (the ring that closes on a fight: only a wizard opens it, twists.ts)
  if (w.klass && shieldHit(w, k, dmg, disrupt)) return;
  if (isCoachDoor(w, k)) { if ((wl.hp[k] -= fire > 0 ? dmg * GANG.door.fire : dmg) <= 0) dropDoor(w, k, true); return; } // (wood: Arcane does it no more than any blow)
  if (isEnemyGlass(w, k)) { hitGlass(w, k, dmg, disrupt); return; }
  // a force field has no hp of its own: it is held by its caster's concentration, which the blow drains, and it gives
  // way whole when that runs out (structures.ts)
  if (!solidWall(wl.type[k])) { drainShield(w, wl.owner[k], CASTING.barrierBlow * dmg + DISRUPT.shield * disrupt / (1 + fieldPoints(w, k, EL.arcane))); return; }
  if (fire > 0 && wl.type[k] === WALL.ice) floorDisc(w, wl.x1[k] + (wl.x2[k] - wl.x1[k]) * at, wl.y1[k] + (wl.y2[k] - wl.y1[k]) * at, SURFACE.meltPuddle, EL.water); // Fire on ice leaves water
  const hedge = wl.type[k] === WALL.rock && wl.els[k * N_EL + EL.life - 1] > 0;
  wl.hp[k] -= fire > 0 ? dmg * (wl.type[k] === WALL.ice ? STRUCT.iceMelt : hedge ? STRUCT.hedgeBurn : 1) : dmg;
  const cap = magic > 0 ? chargeCap(w, k) : 0;
  if (cap > 0) wl.charge[k] = Math.min(cap, wl.charge[k] + magic);
  if (wl.hp[k] <= 0) {
    w.events.push({ tick: w.clock[0], kind: 'burst', who: wl.owner[k], x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.8, look: wl.type[k] === WALL.rock ? EL.earth : wl.type[k] === WALL.ice ? EL.ice : EL.shield, ev: EV.wallBreak });
    wl.type[k] = WALL.none; // a charge it held stays on the slot until structures.ts bursts it
  }
}

/** The first wall a ray hits within `reach`: [distance, wall slot or TERRAIN_HIT] or [reach, -1]. A shot's ray flies over low water; `feet`: a body's own way, which its banks stop. */
export function clipRay(w: World, ox: number, oy: number, dx: number, dy: number, reach: number, team = -1, feet = false): [number, number] {
  const wl = w.walls, tr = w.terrain, pad = STRUCT.wallThickness;
  let best = reach, hit = -1;
  // Terrain first, as the room's segments always came first. A hit is within reach + pad along the ray, and within pad of it.
  const n = terrainAlong(tr, ox, oy, ox + dx * (reach + pad), oy + dy * (reach + pad), pad);
  for (let q = 0; q < n; q++) {
    const k = tr.out[q];
    if (tr.low[k] && !feet) continue;
    const t = raySeg(ox, oy, dx, dy, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k], pad);
    if (t >= 0 && t < best) { best = t; hit = TERRAIN_HIT; }
  }
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!stops(w, k, team)) continue;
    const t = raySeg(ox, oy, dx, dy, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k], STRUCT.wallThickness);
    if (t >= 0 && t < best) { best = t; hit = k; }
  }
  if (w.lake) { const t = waterOn(w, ox, oy, dx, dy, best); if (t < best) return [t, TERRAIN_HIT]; } // (a wall of water stops everyone's, like rock)
  return [best, hit];
}

/** `walkOf`: where it is by then, u a step (far less than any body and wall are thick together, so it skips none). */
const walker = { x: [0], y: [0] }, STRIDE = 0.4, STRAIGHT = [1, 0] as const;
/**
 * How far body t gets in `s` seconds if it keeps walking as it does, [x, y] u: rock and barriers stop it, or it slides along them. Who
 * walks against a wall has their full speed in `vx` and `vy` and gets nowhere, so aim ahead by this. `bend` turns and shortens the
 * straight way they walk, for somebody thought to walk a bow (hunt.ts).
 */
export function walkOf(w: World, t: number, s: number, bend: readonly [cos: number, sin: number] = STRAIGHT): [number, number] {
  const b = w.bodies, wl = w.walls, tr = w.terrain, x = b.x[t], y = b.y[t], mx = (b.vx[t] * bend[0] - b.vy[t] * bend[1]) * s, my = (b.vy[t] * bend[0] + b.vx[t] * bend[1]) * s, d = len(mx, my), min = b.r[t] + STRUCT.wallThickness;
  if (d < 1e-6 || clipRay(w, x, y, mx / d, my / d, d + min, -1, true)[1] < 0) return [mx, my];
  const steps = Math.ceil(d / STRIDE);
  walker.x[0] = x; walker.y[0] = y;
  for (let n = 0; n < steps; n++) {
    walker.x[0] += mx / steps; walker.y[0] += my / steps;
    for (let q = 0, near = terrainNear(tr, walker.x[0], walker.y[0], min); q < near; q++) { const k = tr.out[q]; pushOut(walker, 0, min, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]); }
    for (let k = 0; k < MAX_WALLS; k++) if (solidWall(wl.type[k]) || (isField(w, k) && b.team[t] !== fieldTeam(w, k))) pushOut(walker, 0, min, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
  }
  return [walker.x[0] - x, walker.y[0] - y];
}

/** The rock or barrier a missile at (x, y) with radius r touches (a wall slot or TERRAIN_HIT), or -1. Rock stops everyone's shots; a barrier only the other team's (`team`: the shooter's, -1 for anyone). `feet`: a body standing there, which low water's banks stop too. */
export function wallAt(w: World, x: number, y: number, r: number, team = -1, feet = false): number {
  if (underWater(w, x, y)) return TERRAIN_HIT;
  const wl = w.walls, tr = w.terrain, reach = r + STRUCT.wallThickness;
  for (let q = 0, n = terrainNear(tr, x, y, reach); q < n; q++) {
    const k = tr.out[q];
    if (tr.low[k] && !feet) continue;
    if (segLen(x, y, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]) <= reach) return TERRAIN_HIT;
  }
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!stops(w, k, team)) continue;
    if (segLen(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) <= r + STRUCT.wallThickness) return k;
  }
  return -1;
}

/** Scratch for stopAlong: the walls that could be met. */
const metWalls = new Int32Array(MAX_WALLS);
/** Where something `r` u wide that flies from (x, y) along the unit way (dx, dy) in steps of `by` u is stopped, u, as wallAt says it at each step; -1 when nothing does within `reach`. */
export function stopAlong(w: World, x: number, y: number, dx: number, dy: number, r: number, by: number, reach: number, team = -1): number {
  const wl = w.walls, tr = w.terrain, wide = r + STRUCT.wallThickness, n = terrainAlong(tr, x, y, x + dx * reach, y + dy * reach, wide);
  let m = 0;
  for (let k = 0; k < MAX_WALLS; k++) if (stops(w, k, team)) metWalls[m++] = k;
  if (!n && !m && !w.lake) return -1;
  for (let d = by; d < reach; d += by) {
    const px = x + dx * d, py = y + dy * d;
    if (underWater(w, px, py)) return d;
    for (let q = 0; q < n; q++) { const k = tr.out[q]; if (!tr.low[k] && !far(tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k], px, py, wide) && segLen(px, py, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]) <= wide) return d; }
    for (let q = 0; q < m; q++) { const k = metWalls[q]; if (segLen(px, py, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) <= wide) return d; }
  }
  return -1;
}

/**
 * Is the land's own rock (a hedge or a wall of water too; no wall a wizard made) in the way of something `r` u wide that flies from (x, y) along the
 * unit way (dx, dy) for `reach` u? As stopAlong has it, but for every place on the way at once.
 */
export function landAlong(w: World, x: number, y: number, dx: number, dy: number, r: number, reach: number): boolean {
  const wl = w.walls, tr = w.terrain, wide = r + STRUCT.wallThickness, ex = x + dx * reach, ey = y + dy * reach, n = terrainAlong(tr, x, y, ex, ey, wide);
  const meets = (x1: number, y1: number, x2: number, y2: number): boolean => {
    const t = rayHitsSeg(x, y, dx, dy, x1, y1, x2, y2);
    return (t >= 0 && t <= reach) || Math.min(segLen(x, y, x1, y1, x2, y2), segLen(ex, ey, x1, y1, x2, y2), segLen(x1, y1, x, y, ex, ey), segLen(x2, y2, x, y, ex, ey)) <= wide;
  };
  for (let q = 0; q < n; q++) { const k = tr.out[q]; if (!tr.low[k] && meets(tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k])) return true; }
  for (let k = 0; k < MAX_WALLS; k++) if ((wl.owner[k] === TERRAIN || wl.owner[k] === WILD) && stops(w, k, -1) && meets(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])) return true;
  return !!w.lake && waterOn(w, x, y, dx, dy, reach) < reach;
}

/** Scratch for collideWalls: this step's rock walls, in slot order. */
const rocks = new Int32Array(MAX_WALLS);
function findRocks(w: World): number { let nr = 0; for (let k = 0; k < MAX_WALLS; k++) if (solidWall(w.walls.type[k]) || isField(w, k)) rocks[nr++] = k; return nr; } // ice walls stop bodies too, and force fields the other team's
/** Does no wall push body i out: a thing that stands, one who passes through stone, or one somebody carries? */
const noWall = (w: World, i: number): boolean => { const b = w.bodies, foe = b.kind[i] === KIND.enemy; return b.kind[i] === KIND.dummy || (foe && (ARCHETYPES[b.arch[i]].inStone || ARCHETYPES[b.arch[i]].onlyArcane)) || carriedOff(w, i); };
/** Does body i cross walls? (the Landlord and the pike cross the edges of the lake: landlord.ts and pike.ts say where they go) */
const climbsWalls = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && (w.bodies.arch[i] === ARCH.landlord || w.bodies.arch[i] === ARCH.pike || !!w.mode.overWalls?.(w, i));
/** u less than a body stands from a wall it leans on: moving further than that in one tick could carry its middle past the wall, which then pushes it out on the far side. */
const SLACK = 0.1;
/** Where each body stood before anything moved this tick, for collideWalls (set anew every tick, for every slot: it is no state); whoever is further off than this, u, was set down elsewhere since. */
const beganX = new Float64Array(MAX_BODIES), beganY = new Float64Array(MAX_BODIES), SAME = 2;
/** Notes where everybody stands, before they move. */
export function noteBegan(w: World): void { beganX.set(w.bodies.x); beganY.set(w.bodies.y); }
/** Body i has just moved from (ox, oy) by its own speed, with the blows it took in it: no wall is passed that way. why: code/2027-01-02-no-blow-through-a-wall */
export function holdAtWall(w: World, i: number, ox: number, oy: number): void {
  const b = w.bodies;
  if (len(b.x[i] - ox, b.y[i] - oy) < b.r[i] + STRUCT.wallThickness - SLACK || noWall(w, i) || climbsWalls(w, i) || !shovedThrough(w, i, ox, oy, findRocks(w))) return;
  b.x[i] = ox; b.y[i] = oy;
}

/** Pushes body i out of the segment if it is within `min` of it. True if it moved. */
function pushOut(b: { x: Bodies['x'] | number[]; y: Bodies['y'] | number[] }, i: number, min: number, x1: number, y1: number, x2: number, y2: number): boolean {
  if (far(x1, y1, x2, y2, b.x[i], b.y[i], min)) return false;
  const t = segT(b.x[i], b.y[i], x1, y1, x2, y2);
  const d = len(b.x[i] - (x1 + (x2 - x1) * t), b.y[i] - (y1 + (y2 - y1) * t));
  if (d >= min) return false;
  const cx = x1 + (x2 - x1) * t, cy = y1 + (y2 - y1) * t;
  let nx = b.x[i] - cx, ny = b.y[i] - cy;
  const nl = len(nx, ny);
  if (nl < 1e-9) { nx = -(y2 - y1); ny = x2 - x1; } // dead centre: push to one side
  const l = len(nx, ny) || 1;
  b.x[i] += (nx / l) * (min - d); b.y[i] += (ny / l) * (min - d);
  return true;
}

/** Is there a wall that stops body i between (x, y) and where it is now? Of the cast ones, the first `nr` of `rocks`. */
function shovedThrough(w: World, i: number, x: number, y: number, nr: number): boolean {
  const b = w.bodies, wl = w.walls, tr = w.terrain, d = len(b.x[i] - x, b.y[i] - y);
  if (d < 1e-9) return false;
  const dx = (b.x[i] - x) / d, dy = (b.y[i] - y) / d;
  const across = (x1: number, y1: number, x2: number, y2: number): boolean => { const t = raySeg(x, y, dx, dy, x1, y1, x2, y2, 1e-6); return t >= 0 && t < d; };
  for (let q = 0, n = terrainAlong(tr, x, y, b.x[i], b.y[i], 0); q < n; q++) { const k = tr.out[q]; if (across(tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k])) return true; }
  for (let q = 0; q < nr; q++) { const k = rocks[q]; if ((solidWall(wl.type[k]) || b.team[i] !== fieldTeam(w, k)) && across(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])) return true; }
  return false;
}

/** Puts body i, which walls push to and fro, back where it began this tick, but for what it moved along one of them without coming nearer to any. (ox, oy): where it had moved to. */
function backAlong(w: World, i: number, ox: number, oy: number, min: number, nr: number): void {
  const b = w.bodies, wl = w.walls, x = beganX[i], y = beganY[i], off = (k: number, px: number, py: number): number => segLen(px, py, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
  b.x[i] = x; b.y[i] = y;
  for (let q = 0; q < nr; q++) {
    const k = rocks[q], ax = wl.x2[k] - wl.x1[k], ay = wl.y2[k] - wl.y1[k], l = len(ax, ay);
    if (l < 1e-9 || off(k, ox, oy) >= min) continue;
    const by = ((ox - x) * ax + (oy - y) * ay) / (l * l), nx = x + ax * by, ny = y + ay * by;
    let nearer = false;
    for (let p = 0; p < nr && !nearer; p++) { const d = off(rocks[p], nx, ny); nearer = d < min && d < off(rocks[p], x, y) - 1e-6; }
    if (nearer) continue;
    b.x[i] = nx; b.y[i] = ny;
    if (!shovedThrough(w, i, x, y, nr)) return;
    b.x[i] = x; b.y[i] = y;
  }
}

/**
 * Rock walls push bodies out. Body by body, each through the rock walls in order (the room's own first,
 * then the cast ones by slot): each push moves the body, so the order matters and is kept. When a body
 * moves, what's nearby is asked again and the walk carries on after the wall that moved it.
 * `fromX`, `fromY`: where everyone stood before the others pushed them. A wall pushes a body out on the side it is on, so whoever a crowd
 * pushed right through one is put back first. why: code/2026-12-29-no-shove-through-a-wall
 */
export function collideWalls(w: World, fromX?: Float64Array, fromY?: Float64Array): void {
  const b = w.bodies, wl = w.walls, tr = w.terrain;
  const nr = findRocks(w);
  if (!nr && !tr.n) return;
  const out = tr.out;
  for (let i = 0; i < b.kind.length; i++) {
    if (!alive(w, i) || noWall(w, i)) continue;
    const min = b.r[i] + STRUCT.wallThickness;
    const climbs = climbsWalls(w, i);
    if (fromX && fromY && !climbs && shovedThrough(w, i, fromX[i], fromY[i], nr)) { b.x[i] = fromX[i]; b.y[i] = fromY[i]; }
    let n = climbs ? 0 : terrainNear(tr, b.x[i], b.y[i], min);
    for (let q = 0; q < n; q++) {
      const k = out[q];
      if (!pushOut(b, i, min, tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k])) continue;
      n = terrainNear(tr, b.x[i], b.y[i], min);
      q = -1;
      while (q + 1 < n && out[q + 1] <= k) q++;
    }
    let pushes = 0, ox = b.x[i], oy = b.y[i];
    for (let q = 0; q < nr; q++) {
      const k = rocks[q];
      if (!solidWall(wl.type[k]) && b.team[i] === fieldTeam(w, k)) continue; // your team walks through your force field
      if (w.post && i < MAX_SEATS && slip(w, i, k, min)) { ox = b.x[i]; oy = b.y[i]; continue; } // (a wizard walks through a guard post's door, inward)
      if (pushOut(b, i, min, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])) pushes++;
    }
    // (in a corner one wall can push somebody over the other, which then puts them out on its far side)
    if (pushes > 1 && fromX && shovedThrough(w, i, ox, oy, nr)) {
      if (len(beganX[i] - ox, beganY[i] - oy) < SAME) backAlong(w, i, ox, oy, min, nr); else { b.x[i] = ox; b.y[i] = oy; }
    }
  }
}

/** Takes Concentration from a seat (Model A), never below zero. */
export function drainShield(w: World, owner: number, amount: number): void {
  if (owner < 0 || owner >= MAX_SEATS) return;
  w.seats.conc[owner] = Math.max(0, w.seats.conc[owner] - amount);
}

/** The birth ticks of seat's standing casts of rock or ice wall, in the walls' order (a cast's segments share one): each cast holds one Binding. */
export function stoneCasts(w: World, seat: number): number[] {
  const wl = w.walls, out: number[] = [];
  for (let k = 0; k < MAX_WALLS; k++) {
    if (wl.owner[k] !== seat || (wl.type[k] !== WALL.rock && wl.type[k] !== WALL.ice)) continue;
    if (!out.includes(wl.born[k])) out.push(wl.born[k]); // (a handful at most: Bindings cap them)
  }
  return out;
}

/** Whose Binding holds the stone armour at index k (wards.ts): its caster's, or the wearer's own when nobody cast it. */
export const wardHolder = (w: World, k: number): number => (w.seats.wardBy[k] >= 0 ? w.seats.wardBy[k] : wearerOf(w, k));

/** How many Bindings a seat holds right now: devices, auras, motes, conjured weapons, rock and ice walls, stone armour and guards (Clockwork's turrets hold none). */
export function heldBindings(w: World, seat: number): number {
  const dv = w.devices, s = w.seats;
  let n = 0;
  let orbit = 0;
  for (let k = 0; k < MAX_DEVICES; k++) if (dv.type[k] && dv.owner[k] === seat && !freeDevice(w, k)) { if (dv.type[k] === DEVICE.orbital) orbit = 1; else n++; } // Clockwork's turrets are free
  n += orbit; // your whole ring of orbitals is one device: it binds one rune
  if (s.motes[seat] > 0) n++;
  if ((s.weapon[seat] || s.wand[seat]) && !trialArm(w, seat)) n++;
  // an aura and stone armour are held by whoever cast them, on themselves or on an ally
  for (const j of wearers(w)) {
    for (const k of aurasOn(w, j)) if (auraHolder(w, k) === seat) n++;
    for (const k of wardsOn(w, j, WARD.stone)) if (wardHolder(w, k) === seat) n++;
  }
  if (s.guard[seat] && !carriedGuard(w, seat)) n++;
  n += stoneCasts(w, seat).length;
  for (const by of w.weather.owner) if (by === seat) n++;
  return n;
}

/**
 * Brings body i's max health in line with its wards, and with what its mode adds (Mode.extraLife): wardLife of its normal max a Life rune while it stands up. What is added
 * starts empty (casting the ward heals a little, structures.ts putWard), and only health above the new max is lost when it goes. why: design/2026-12-23-life-ward-raises-max-health
 */
export function settleWardLife(w: World, i: number): void {
  const b = w.bodies, s = w.seats, normal = normalHp(w, i), at = wearPlace(w, i), seat = i < MAX_SEATS;
  if (at < 0) return;
  const extra = (seat ? inSeat(w, i) : b.kind[i]) && !b.downed[i] ? normal * (STRUCT.wardLife * wardLife(w, i) + (seat ? w.mode.extraLife?.(w, i) ?? 0 : 0)) : 0;
  if (Math.abs(extra - s.lifeHp[at]) < 1e-6) return;
  b.maxHp[i] = normal + extra; s.lifeHp[at] = extra;
  b.hp[i] = Math.min(b.hp[i], b.maxHp[i]);
}

/** Energy structures a seat keeps up: a ward counts wardDrainMult, and as much again for each Life rune past the first. Stone armour is matter, so only its Life counts. */
export function energyLoad(w: World, seat: number): number {
  const wl = w.walls;
  let n = 0;
  for (let k = 0; k < MAX_WALLS; k++) if ((wl.type[k] === WALL.barrier || wl.type[k] === WALL.curtain) && wl.owner[k] === seat) n++;
  const s = w.seats;
  for (let k = 0; k < s.ward.length; k++) if (s.ward[k] && s.wardBy[k] === seat) n += STRUCT.wardDrainMult * Math.max(s.ward[k] === WARD.stone ? 0 : 1, lifeUpkeep(w, k));
  return n;
}
/** What of that costs the seat Concentration: all of it, but with the piece of mirror a ward's own share is free, and only Life in it counts. */
export function energyUpkeep(w: World, seat: number): number {
  const all = energyLoad(w, seat), s = w.seats;
  if (!all || !wears(w, seat, 'mirror')) return all;
  let free = 0;
  for (let k = 0; k < s.ward.length; k++) if (s.ward[k] === WARD.ward && s.wardBy[k] === seat && !lifeUpkeep(w, k)) free += STRUCT.wardDrainMult;
  return all - free;
}
