/**
 * The blows of the weapons a wizard carries by choice (gear.ts, FRONT.gear 3). All of them spend a share of each rune in them on a blow that lands,
 * and a chain's third swing ends in a small burst of the spell those runes would make. What is its own of each (numbers in LOADOUT, CHAIN and hands.ts TAKES):
 *
 *   Sword   the swing after a Blink next to an enemy is the heavy third, and gives most of the Blink back
 *   Maul    breaks off anybody's wind-up; its third throws down everyone round you
 *   Spear   long and thin through all in line; its third pushes them back
 *   Whip    twice the sword's reach; its third jumps on
 *   Bow     an arrow over everybody onto one enemy, harder the longer you stand and shoot at the same one
 */
import { bulldozes } from './auras';
import { ARCH, ARCHETYPES } from './archetypes';
import { blowOf, breakWindup, weaponBlow } from './blows';
import { ARMS, CHAIN, FRONT, LOADOUT, T } from './config';
import { burstEvent, disc, jumpTarget, zap } from './effects';
import { EL, N_EL, blowKey, elementName, formOf } from './elements';
import { sparedBy } from './friendly';
import { len } from './geom';
import { armReach, chainAt, infused, jumpOn, TAKES } from './hands';
import { addKnock } from './hit';
import { walledOff } from './indoors';
import { spawnMissile } from './missiles';
import { spellPayload, stored, type Payload } from './payload';
import { cosTurns, sinTurns } from './trig';
import { clipRay } from './walls';
import { KIND, MAX_SEATS, MISSILE, alive, concMax, hopSafe, type World } from './world';

/** A cone wider than the weapon's own (ARMS.blowHalf). */
const WIDE: Record<number, number> = { [EL.lightning]: 0.15 };
/** What a weapon's runes land at for each `scale` of its blow. */
const powerOf = (el: number, scale: number): number => FRONT.infuse * scale * 1.6 * (LOADOUT.power[elementName(el)] ?? 1);
const isFoe = (w: World, i: number, j: number): boolean => alive(w, j) && w.bodies.team[j] !== w.bodies.team[i] && !hopSafe(w, j);

/** A Strike (`charge` null) or a Heavy of the weapon seat i carries. */
export function carriedBlow(w: World, i: number, face: number, charge: number | null): void {
  const s = w.seats, b = w.bodies, el = s.weapon[i], a = TAKES[el], g = w.gear!;
  if (el === EL.ice) { shoot(w, i, face, charge); return; }
  const at = charge === null ? chainAt(w, i) : 0, third = at === 2, scale = charge === null ? CHAIN.scale[at] : 1.4 + charge;
  const own = infused(w, i, scale), p = own && spellPayload(own.spec), power = powerOf(el, scale), harmed: number[] = [];
  const knock = third && el === EL.cold ? LOADOUT.spearPush : charge === null ? a.knock * CHAIN.knock[at] : a.heavyKnock;
  weaponBlow(w, i, face, {
    move: 'strike', look: el, heavy: charge !== null, dmg: a.dmg, knock, half: WIDE[el] ?? blowOf(blowKey(el)).half, swing: (ARMS.swingHalf as Record<string, number>)[blowKey(el)],
    reach: armReach(w, i, charge, null, 0), scale, power, lead: p ? formOf(p.counts) : 0, p,
    breaks: el === EL.earth ? undefined : 'goblins', each: (j) => harmed.push(j),
  });
  if (el === EL.earth) { for (const j of harmed) stagger(w, j); if (third) slam(w, i); }
  if (!harmed.length) return;
  if (own) for (const [k, cost] of own.costs) s.runes[k] -= cost;
  if (g.back[i] > 0) { if (w.clock[0] <= g.backT[i]) s.conc[i] = Math.min(concMax(w, i), s.conc[i] + g.back[i]); g.back[i] = 0; }
  if (!third) return;
  const mid = harmed.reduce((m, j) => (len(b.x[j] - b.x[i], b.y[j] - b.y[i]) < len(b.x[m] - b.x[i], b.y[m] - b.y[i]) ? j : m));
  if (el === EL.lightning) leap(w, i, harmed, mid, p, power, a.dmg);
  if (p) burst(w, i, p, b.x[mid], b.y[mid], LOADOUT.burstR, power, el === EL.lightning ? [] : harmed);
}

/** The end of a third swing: the spell of its runes, small. Lightning forks on from those it harmed (`from`). */
function burst(w: World, i: number, p: Payload, x: number, y: number, r: number, power: number, from: readonly number[]): void {
  disc(w, p, i, x, y, r, power * LOADOUT.burst, i);
  burstEvent(w, i, x, y, r, p.look);
  if (p.counts[p.at * N_EL + EL.lightning - 1] && from.length) jumpOn(w, i, from, p, power * LOADOUT.burst);
}

/** The maul breaks off what body j was about to do, and throws it down unless it lay there a moment ago. */
function stagger(w: World, j: number): void {
  const again = w.clock[0] >= w.gear!.slam[j] || w.bodies.arch[j] === ARCH.swarmer, was = w.bodies.down[j];
  breakWindup(w, j, true, again ? FRONT.floors : 0);
  if (w.bodies.down[j] > was) w.gear!.slam[j] = w.clock[0] + T(LOADOUT.slamAgain);
}
/** Its third swing: everyone round you goes down. */
function slam(w: World, i: number): void {
  const b = w.bodies, g = w.gear!;
  for (let j = 0; j < b.kind.length; j++) {
    if (!isFoe(w, i, j) || b.kind[j] !== KIND.enemy || ARCHETYPES[b.arch[j]].passive || bulldozes(w, j)) continue;
    if (len(b.x[j] - b.x[i], b.y[j] - b.y[i]) > LOADOUT.slamR + b.r[j] || walledOff(w, b.x[i], b.y[i], b.x[j], b.y[j])) continue;
    if (w.clock[0] < g.slam[j] && b.arch[j] !== ARCH.swarmer) continue;
    breakWindup(w, j, true);
    b.down[j] = Math.max(b.down[j], T(LOADOUT.slamDown)); g.slam[j] = w.clock[0] + T(LOADOUT.slamAgain);
  }
  burstEvent(w, i, b.x[i], b.y[i], LOADOUT.slamR, EL.earth);
}

/** The whip's third goes on from `mid` to more enemies, with its runes or as a plain lash. */
function leap(w: World, i: number, harmed: readonly number[], mid: number, p: Payload | null, power: number, dmg: number): void {
  const b = w.bodies, seen = [i, ...harmed, ...sparedBy(w, i)];
  let cur = mid;
  for (let n = 0; n < LOADOUT.whipJumps; n++) {
    const next = jumpTarget(w, b.x[cur], b.y[cur], ARMS.lashJump, seen, 0);
    if (next < 0) return;
    if (p) zap(w, cur, next, p, power, i);
    else w.events.push({ tick: w.clock[0], kind: 'zap', who: cur, x: b.x[cur], y: b.y[cur], x2: b.x[next], y2: b.y[next], look: EL.lightning });
    strikeOn(w, i, next, dmg, null, 0);
    seen.push(next); cur = next;
  }
}
/** A blow on body j alone, wherever it is: `dmg` of steel, and `p` at `power`. */
function strikeOn(w: World, i: number, j: number, dmg: number, p: Payload | null, power: number): void {
  const b = w.bodies;
  weaponBlow(w, i, b.face[i], { half: 0.5, reach: 0.01, ox: b.x[j], oy: b.y[j], dmg, knock: 1, scale: 1, look: w.seats.weapon[i], p, power, move: '', quiet: true });
}

// ---- the bow -------------------------------------------------------------------------------------

/** The enemy under seat i's cursor, or as good as, that an arrow can come down on; else -1. */
export function shotAt(w: World, i: number): number {
  const b = w.bodies, x = b.x[i] + w.seats.aimX[i], y = b.y[i] + w.seats.aimY[i];
  let best = -1, bd = LOADOUT.shotPick;
  for (let j = 0; j < b.kind.length; j++) {
    if (!isFoe(w, i, j) || len(b.x[j] - b.x[i], b.y[j] - b.y[i]) > LOADOUT.shotFar || walledOff(w, b.x[i], b.y[i], b.x[j], b.y[j])) continue;
    const d = len(b.x[j] - x, b.y[j] - y) - b.r[j];
    if (d < bd) { bd = d; best = j; }
  }
  return best;
}

/** An arrow up and over onto the enemy you point at, or to where you point. A full draw counts as one more in a row. */
function shoot(w: World, i: number, face: number, charge: number | null): void {
  const b = w.bodies, s = w.seats, g = w.gear!, t = shotAt(w, i);
  if (t < 0 || t !== g.mark[i]) { g.mark[i] = t; g.shots[i] = 0; }
  const n = Math.min(2, g.shots[i] + (charge !== null && charge >= 0.5 ? 1 : 0)), scale = CHAIN.scale[n], own = t < 0 ? null : infused(w, i, scale);
  let tx = b.x[i] + s.aimX[i], ty = b.y[i] + s.aimY[i], far = len(s.aimX[i], s.aimY[i]);
  if (t >= 0) { tx = b.x[t]; ty = b.y[t]; far = len(tx - b.x[i], ty - b.y[i]); }
  else if (far > LOADOUT.shotFar || far < 1) { far = Math.max(1, Math.min(far, LOADOUT.shotFar)); tx = b.x[i] + cosTurns(face) * far; ty = b.y[i] + sinTurns(face) * far; }
  const p: Payload = own ? spellPayload(own.spec) : { counts: new Uint8Array(N_EL), at: 0, heal: false, scald: false, freeze: false, mod: null, look: EL.ice, formN: 1 };
  const d = far || 1, j = spawnMissile(w, i, p, (tx - b.x[i]) / d, (ty - b.y[i]) / d, MISSILE.shot, FRONT.infuse * 1.6 * LOADOUT.shots[n], 0, 0), m = w.missiles;
  w.events.push({ tick: w.clock[0], kind: 'move', who: i, x: b.x[i], y: b.y[i], text: 'arrow', look: EL.ice });
  s.bowShot[i] = w.clock[0] + 1;
  if (j < 0) return;
  m.pierce[j] = n; m.lastHit[j] = t; m.tx[j] = tx; m.ty[j] = ty; m.life[j] = Math.max(T(0.2), Math.round((far / LOADOUT.shotSpeed) * 60)); m.arcR[j] = m.life[j];
  shotSteers(w, j);
  if (t < 0) return;
  if (own) for (const [k, cost] of own.costs) s.runes[k] -= cost;
  g.shots[i] = Math.min(2, g.shots[i] + 1); g.shotT[i] = w.clock[0] + T(LOADOUT.shotGap);
}
/** Arrow j bends after the one it was loosed at, as long as they stand. */
export function shotSteers(w: World, j: number): void {
  const m = w.missiles, b = w.bodies, t = m.lastHit[j];
  if (t >= 0 && alive(w, t) && b.team[t] !== b.team[m.owner[j]]) { m.tx[j] = b.x[t]; m.ty[j] = b.y[t]; } else m.lastHit[j] = -1;
  const k = 60 / Math.max(1, m.life[j]);
  m.vx[j] = (m.tx[j] - m.x[j]) * k; m.vy[j] = (m.ty[j] - m.y[j]) * k;
}
export function shotLands(w: World, j: number): void {
  const m = w.missiles, i = m.owner[j], n = Math.min(2, m.pierce[j]), t = m.lastHit[j], runed = m.els.subarray(j * N_EL, (j + 1) * N_EL).some((c) => c > 0);
  if (i >= MAX_SEATS || t < 0 || !alive(w, t)) return;
  const p = runed ? { ...stored(m.els, j, m.flags[j], m.mod[j], m.look[j]) } : null;
  strikeOn(w, i, t, LOADOUT.shotSteel[n], p, m.scale[j]);
  if (p && n === 2) burst(w, i, p, m.x[j], m.y[j], 1, m.scale[j] / 2, [t]);
}

/** The bow's Shift and left click: who is right in front of you is pushed off, unharmed. */
export function shoveOff(w: World, i: number, face: number): void {
  const b = w.bodies, dx = cosTurns(face), dy = sinTurns(face), reach = 1.8;
  for (let j = 0; j < b.kind.length; j++) {
    if (!isFoe(w, i, j)) continue;
    const rx = b.x[j] - b.x[i], ry = b.y[j] - b.y[i], d = len(rx, ry) || 1;
    if (d > reach + b.r[j] || rx * dx + ry * dy < 0 || clipRay(w, b.x[i], b.y[i], rx / d, ry / d, d, b.team[i])[0] < d - b.r[j]) continue;
    addKnock(w, j, rx / d, ry / d, 11);
  }
  w.events.push({ tick: w.clock[0], kind: 'move', who: i, x: b.x[i], y: b.y[i], x2: b.x[i] + dx * reach, y2: b.y[i] + dy * reach, text: 'strike', look: 0, amount: reach });
}
