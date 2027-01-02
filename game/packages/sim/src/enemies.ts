/**
 * Enemy behaviour, ported from the skeleton (world/ai.ts) to typed arrays. Each enemy chases the
 * nearest wizard or ally (steering around rock; goblins fan out round it, fan.ts), winds up a telegraphed attack (the view draws it from
 * ai, aiT and lockX/Y), strikes, and cools down. Stuns and freezes interrupt a wind-up.
 *
 *   melee (goblin, shieldbearer, imp): a bite in front of it.
 *   slam (brute): locks a circle on its target's spot, then slams the ground: a shockwave rolls out
 *     from its fists and hits whoever is in the circle as it reaches them.
 *   bolt (archer): keeps its distance or hides behind a brute or shieldbearer, aims (tracking, then
 *     locked: the dodge window), then looses an arrow.
 *   A torchbearer strikes too, but the newest flame it can see draws it first (blazes.ts): it runs there and stands round it.
 *   lob, call, great, none: the goblins with a job (jobs.ts).
 *   grab (grabber): dashes, holds a wizard and drags them toward the edge, then throws them.
 *     A hard shove on the held wizard, enough damage, a stun or a freeze breaks the hold.
 *   Some also charge (Archetype.charge: the cult's bruiser, the dead knight): from further off they mark a straight line, then run down it.
 *
 * Allies (KIND.ally, spawn.ts spawnAlly: the soldier) run the same machine the other way round: each goes for the
 * nearest enemy within its archetype's sight, strikes it as a goblin strikes a wizard, and otherwise stands, or walks
 * back to its mode's post (EnemyRules.allyPost). The mode's other rules are for enemies only.
 *
 * A body in a director's group with an order (director.ts) follows the order instead of the mode's rules.
 */
import { ARCHETYPES, ATTACK, ARCH } from './archetypes';
import { bulldozes, openPrice } from './auras';
import { hasteOf } from './structures';
import { BODY, DIRECTOR, FAN, HUNT, JOBS, STATUS, STRUCT, T } from './config';
import { EL, N_EL } from './elements';
import { burstEvent, clearLine, disc } from './effects';
import { drumFor, drumPlace, planWarDrums } from './war-drum';
import { blowMine } from './mine';
import { aheadOf, bowFace, breakCall, burstPot, callHelp, drivenNow, fromAfar, guardSpot, looseGreat, riderSees, riderWaits, mayCall, planDrums, potFlight, throwPot } from './jobs';
import { newestBlaze } from './blazes';
import { spawnMissile } from './missiles';
import { stored, type Payload } from './payload';
import { angleDiff, len } from './geom';
import { walledOff } from './indoors';
import type { Post } from './mode';
import { HIT_KIND, addKnock, applyHit, chillSlowOf, ignite, setHitKind, slabBlock, softenBlow } from './hit';
import { wardsOn } from './wards';
import { awaits, blockSpot, cutsOff } from './roles';
import { cutSpot, huntPace, keepApart, leadOf, lungeOf, ringSpot, runOf, taken } from './hunt';
import { crowdedOut, fanEdge, fanFace, fanSpot, paceOf, planFan, prowl, prowlFace, prowlPace, rushOf, waiting } from './fan';
import { doorAt } from './post';
import { boon } from './set-piece';
import { atBarrier, clearWay, cutOff, enemyWall, steer, wayNear } from './nav';
import { guardMelee, unburnable } from './guards';
import { keepOut } from './body-ticks';
import { solidWall } from './compile';
import { terrainNear } from './terrain';
import { wadePace } from './wade';
import { TERRAIN_HIT, damageWall, glassBetween, isField, landAlong, segDist, walkOf } from './walls';
import { batterWall } from './wallblow';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { shunsFire } from './trades';
import { shadeWork, solidShare, sunk, sweepArm, type ShadeHands } from './shades';
import { EV, AI, KIND, MAX_SEATS, MISSILE, PU, STATUS_BIT, TEAM, TERRAIN, WARD, alive, stackOf, hopSafe, isApart, sweep, sweptBy, type World, isRival, firstFoe } from './world';
import { possessed } from './possess';
import { metInFight } from './fighting';
import { clearSeat } from './rivals';
import { ORDER } from './director';
import { aimSpot, hiddenFrom, veilWork } from './veil';
import { gangPace, gangSpot, gangTarget, gangWork, holdsShot, tickGang } from './gang';
import { HURL, hurlPace, hurlWork, tickHurls } from './hurl';
import { twistWork } from './twists';
import { boarsWay, runBoar, tickBoarThorns } from './boars';
import { drawnTo, dropPods, leansTo, planRoots, tickPod, turnRate, turning } from './roots';

const TRACK_SHARE = 0.55;
/** Is body i winding up a charge, not a blow? (`grabHp`, which only a grabber has a use for, says so from markCharge until its next state: setAi.) */
export const charging = (w: World, i: number): boolean => { const b = w.bodies; return !!ARCHETYPES[b.arch[i]].charge && b.ai[i] === AI.windup && b.grabHp[i] === 1; };
/** s that the wind-up body i is in takes. */
export const windupOf = (w: World, i: number): number => { const a = ARCHETYPES[w.bodies.arch[i]]; return charging(w, i) ? a.charge!.windup : a.windup; };
/** Does body i's charge turn after who it is for (HUNT.bend)? */
const bends = (w: World, i: number): boolean => { const c = ARCHETYPES[w.bodies.arch[i]].charge; return HUNT.bend > 0 && !!w.mode.hunts && !!c && !c.leaps && !c.thorns; };
/** u past its target that a charge which turns still runs. */
const PAST = 0.8;
/** Marks the line of body i's charge, through (x, y). */
function markCharge(w: World, i: number, x: number, y: number): void {
  const b = w.bodies, c = ARCHETYPES[b.arch[i]].charge!, dx = x - b.x[i], dy = y - b.y[i], k = (c.speed * c.time) / (len(dx, dy) || 1);
  b.lockX[i] = b.x[i] + dx * k; b.lockY[i] = b.y[i] + dy * k; b.grabHp[i] = 1;
}
const COVER_DIST = 2.2;
/** u from an archer that such a body may stand: they don't leave a fight for the shelter of one far off, who isn't even in it. */
const COVER_FROM = 16;
const EDGE_MARGIN = 1.7;
/** How fast a grabber pulls whoever it has caught to its side, u/s. */
const PULL = 11;

/** How far an archer's arrow flies, u: further only where its mode lets it shoot from further (EnemyRules.shotRange). */
const BOLT_REACH = 15;
/** How wide an arrow or a bolt is, u from its middle. */
const ARROW_R = 0.28;
/** What an archer's arrow hits with: one arcane rune's worth (about 16 damage). It flies as a MISSILE.arrow. */
const BOLT_ELS = new Uint8Array(N_EL);
BOLT_ELS[EL.arcane - 1] = 1;
const BOLT: Payload = { counts: BOLT_ELS, at: 0, heal: false, scald: false, freeze: false, shot: true, mod: null, look: EL.arcane, formN: 1 };

/** How much of its normal pace a chilled body keeps, walking and attacking. */
const chillPace = (chill: number) => 1 - chillSlowOf(chill);

/** This tick, chill holds back a wind-up or a recovery. A brute's rolling shockwave is exempt: its age is aiT. */
function chillHolds(w: World, i: number): boolean {
  const b = w.bodies, ai = b.ai[i], chill = b.chill[i];
  if (!chill || (ai !== AI.windup && ai !== AI.cooldown)) return false;
  if (ai === AI.cooldown && ARCHETYPES[b.arch[i]].attack === ATTACK.slam && b.aiT[i] < T(0.8)) return false;
  const pace = chillPace(chill), c = w.clock[0];
  return Math.floor(c * pace) === Math.floor((c - 1) * pace);
}

/** From how far out body i's reach counts: an ally strikes past his own stone armour, whose slabs keep his foes off him. */
const ownRoom = (w: World, i: number): number => (w.bodies.kind[i] === KIND.ally ? keepOut(w, i) : w.bodies.r[i]);
/** The ticks Haste adds to this one for an ally: it winds up and recovers as much faster as it walks. */
function hastens(w: World, i: number): number {
  const pace = hasteOf(w, i), c = w.clock[0];
  return pace > 1 ? Math.floor(c * pace) - Math.floor((c - 1) * pace) - 1 : 0;
}

const canAct = (w: World, i: number) => !w.bodies.stun[i] && !w.bodies.frozen[i] && !w.bodies.down[i];

/** Can body i (an enemy or an ally) fight body t: a wizard still up or an ally for an enemy (not one the mode spares, while it lies floored), a live enemy that fights for an ally? */
function isPrey(w: World, i: number, t: number): boolean {
  const b = w.bodies, k = b.kind[t];
  if (sunk(w, t)) return false;
  if (b.kind[i] === KIND.ally) return k === KIND.enemy && b.hp[t] > 0 && !ARCHETYPES[b.arch[t]].passive;
  if (k === KIND.enemy) return b.team[t] !== b.team[i] && b.hp[t] > 0 && !ARCHETYPES[b.arch[t]].passive && w.mode.enemies?.feuds?.(w, i, t) === true;
  return (k === KIND.wizard && !b.downed[t]) || (k === KIND.ally && b.hp[t] > 0 && !isApart(w, t) && !ARCHETYPES[b.arch[t]].shrugs && !(b.down[t] && w.mode.spares?.(w, t)));
}

/** The nearest body i can fight (isPrey); an ally looks only as far as its sight, and its mode's leave (allyMinds). -1: none. */
function nearestPrey(w: World, i: number): number {
  const b = w.bodies;
  const minds = b.kind[i] === KIND.ally ? w.mode.enemies?.allyMinds : undefined;
  let best = -1, bd = b.kind[i] === KIND.ally ? ARCHETYPES[b.arch[i]].sight ?? 0 : Infinity;
  for (let s = 0; s < b.kind.length; s++) {
    if (s === i || !isPrey(w, i, s) || (minds && !minds(w, i, s))) continue;
    // steam: a hidden one counts only where this enemy last saw it (veil.ts)
    const lost = hiddenFrom(w, i, s);
    if (lost && b.seenT[i] !== s) continue;
    const d = lost ? len(b.seenX[i] - b.x[i], b.seenY[i] - b.y[i]) : len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    const far = d + (b.kind[i] === KIND.enemy ? crowdedOut(w, i, s) : 0);
    if (far < bd) { bd = far; best = s; }
  }
  return best;
}

/** Who an ordered body fights: the nearest wizard still up (party), or the order's body while it can be fought. -1: the nearest foe, as ever. */
function orderTarget(w: World, i: number, g: number, order: number): number {
  if (order === ORDER.body || order === ORDER.jab) { const t = w.dir.body[g]; return t >= 0 && isPrey(w, i, t) ? t : -1; }
  if (order !== ORDER.party || w.bodies.kind[i] !== KIND.enemy) return -1;
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (b.kind[s] !== KIND.wizard || b.downed[s]) continue;
    const d = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

/**
 * A jab order between blows: member i stands at its place in the arc off body t, and hops back there after striking.
 * False: it is its turn to go in, or it is winding up, and it fights as ever.
 */
function jab(w: World, i: number, a: (typeof ARCHETYPES)[number], t: number, g: number): boolean {
  const b = w.bodies;
  if (b.ai[i] === AI.windup) return false;
  let rank = 0, n = 0;
  for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j] === KIND.enemy && b.grp[j] === g) { if (j < i) rank++; n++; }
  // (the last one left waits out every other turn, so it too is off him half the time)
  if (b.ai[i] === AI.approach && Math.floor(w.clock[0] / T(DIRECTOR.jabEvery)) % Math.max(n, 2) === rank) return false;
  const at = w.dir.face[g] + (rank - (n - 1) / 2) * DIRECTOR.jabSpread;
  const x = b.x[t] + cosTurns(at) * DIRECTOR.jabOff, y = b.y[t] + sinTurns(at) * DIRECTOR.jabOff;
  b.target[i] = t;
  turnToward(w, i, atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]));
  if (len(x - b.x[i], y - b.y[i]) > 0.3) {
    move(w, i, [x, y], -1, a.speed * b.speedMult[i] * chillPace(b.chill[i]) * wadePace(w, i) * (b.ai[i] === AI.cooldown ? DIRECTOR.jabHop : 1));
  }
  if (b.ai[i] === AI.cooldown && b.aiT[i] >= T(a.cooldown)) setAi(w, i, AI.approach);
  return true;
}

/** Where an ordered body keeps busy or stands: the order's spot, or where it is once it's within DIRECTOR.near of it (so a group spreads round the spot). */
function orderSpot(w: World, i: number, g: number): [number, number] {
  const b = w.bodies, x = w.dir.x[g], y = w.dir.y[g];
  return len(x - b.x[i], y - b.y[i]) <= DIRECTOR.near ? [b.x[i], b.y[i]] : [x, y];
}

function setAi(w: World, i: number, state: number): void { const b = w.bodies; b.ai[i] = state; b.aiT[i] = 0; if (ARCHETYPES[b.arch[i]].charge) b.grabHp[i] = 0; }

/** Plain damage from an enemy to a body, plus knockback. Stone armour's coat bites back. */
export function strike(w: World, src: number, t: number, dmg: number, knock: number, dx: number, dy: number, burn?: readonly [number, number]): void {
  const b = w.bodies, s = w.seats;
  if (possessed(w, t) || hopSafe(w, t) || w.mode.unhurt?.(w, t)) return; // a blow at a fixture (possess.ts), or at a wizard mid-hop: nothing lands
  const share = solidShare(w, t);
  if (!share) return;
  metInFight(w, src, t);
  let d = dmg * share;
  // A conjured guard (guards.ts): a parry or a Bulwark block stops the blow; resistance cuts it.
  if (t < MAX_SEATS && s.guard[t]) {
    const land = guardMelee(w, t, src, dmg, dx, dy);
    if (land <= 0) { w.events.push({ tick: w.clock[0], kind: 'fizzle', who: t, x: b.x[t], y: b.y[t], ev: EV.blocked, text: 'Blocked' }); return; }
    d *= land;
  }
  const own = openPrice(w, t, d); // an Opening's price, which no ward stops
  if (own) { w.tally?.harm(w, t, src, own, HIT_KIND.melee, null); b.hp[t] -= own; b.lastHit[t] = w.clock[0]; }
  const stone = wardsOn(w, t, WARD.stone)[0] ?? -1;
  if (stone >= 0) {
    // Melee attackers get the armour's coat (Shield + Earth + Fire burns them, and so on), but never its Life, which would heal them.
    const coat = s.wardEls.slice(stone * N_EL, stone * N_EL + N_EL);
    d = slabBlock(w, t, d, 1, src);
    coat[EL.earth - 1] = coat[EL.life - 1] = 0;
    let any = false;
    for (let k = 0; k < N_EL; k++) if (coat[k]) any = true;
    if (any) applyHit(w, src, coat, 0, { scale: 0.5, heal: false, scald: false, freeze: false, source: t, dirX: -dx, dirY: -dy, push: 0 });
    if (d <= 0 && own) w.events.push({ tick: w.clock[0], kind: 'hit', who: t, src, x: b.x[t], y: b.y[t], amount: own, look: EL.arcane, ev: EV.openPrice });
    if (d <= 0) { w.events.push({ tick: w.clock[0], kind: 'fizzle', who: t, x: b.x[t], y: b.y[t], ev: EV.blocked, text: 'Blocked' }); return; }
  }
  const whole = d;
  d = softenBlow(w, t, d, 1, src); // a general ward softens the blow, and its shove and burn with it
  const past = whole > 0 ? d / whole : 1;
  w.tally?.harm(w, t, src, d, HIT_KIND.melee, null);
  b.hp[t] -= d;
  b.lastHit[t] = w.clock[0];
  // an ally's blow is what an enemy dies of: plain, physical, along the blow (the view picks the death from these)
  if (b.kind[src] === KIND.ally) { b.lastEl[t] = EL.earth; b.lastMix[t] = 0; b.lastKind[t] = HIT_KIND.melee; b.lastDX[t] = dx; b.lastDY[t] = dy; }
  addKnock(w, t, dx, dy, knock * past);
  if (burn && !(t < MAX_SEATS && unburnable(w, t))) ignite(w, t, burn[0] * past, src, T(burn[1]));
  w.events.push({ tick: w.clock[0], kind: 'hit', who: t, by: src, x: b.x[t], y: b.y[t], amount: d + own, look: 0 });
  if (b.kind[src] === KIND.enemy && b.kind[t] === KIND.enemy) w.mode.enemies?.strayed?.(w, src, t);
}

/**
 * Has steam cost enemy i its target: it makes for (or shoots at) where it last saw someone, or stands with nobody to go
 * for while a wizard is up and hidden from it? Read-only, for the view (hud-marks.ts). One that is busy with an order or
 * the mode's spot isn't looking for anybody.
 */
export function lostInSteam(w: World, i: number): boolean {
  const b = w.bodies;
  if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0 || ARCHETYPES[b.arch[i]].passive || !canAct(w, i)) return false;
  if (b.ai[i] === AI.dash || b.ai[i] === AI.grab) return false;
  const order = b.grp[i] >= 0 ? w.dir.order[b.grp[i]] : ORDER.none;
  if (order === ORDER.busy || order === ORDER.flee) return false;
  const rules = order ? undefined : w.mode.enemies;
  if (rules?.holdAt?.(w, i) || rules?.restAt?.(w, i)) return false;
  const t = b.target[i];
  if (t >= 0) return isPrey(w, i, t) && hiddenFrom(w, i, t);
  for (let s = 0; s < MAX_SEATS; s++) if (isPrey(w, i, s) && hiddenFrom(w, i, s)) return true;
  return false;
}

/** What the shades borrow (shades.ts). */
const shadeHands = (w: World): ShadeHands => ({
  go: (i, x, y, pace, seat) => { move(w, i, [x, y], seat, pace); },
  turn: (i, face) => turnToward(w, i, face, WALK_TURN),
  state: (i, ai) => setAi(w, i, ai),
  strike: (i, t, damage, knock, dx, dy) => strike(w, i, t, damage, knock, dx, dy),
  prey: (i, t) => isPrey(w, i, t) && !w.mode.spares?.(w, t),
});

export function tickEnemies(w: World): void {
  const b = w.bodies, modeRules = w.mode.enemies; // the mode's say in what they do (mode.ts EnemyRules)
  const hands = w.shades && shadeHands(w);
  veilWork(w);
  planFan(w);
  planDrums(w);
  planWarDrums(w);
  planRoots(w);
  tickBoarThorns(w);
  tickHurls(w, strike);
  tickGang(w, strike);
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (b.kind[i] !== KIND.enemy && b.kind[i] !== KIND.ally) continue;
    const a = ARCHETYPES[b.arch[i]], ally = b.kind[i] === KIND.ally, g = b.grp[i], order = g >= 0 ? w.dir.order[g] : ORDER.none;
    const rules = ally || order ? undefined : modeRules; // an order comes first: the mode's rules are for bodies without one
    b.vx[i] = 0; b.vy[i] = 0;
    const heaves = a.attack === ATTACK.great ? b.slamY[i] : 0, waited = b.aiT[i];
    if (a.attack === ATTACK.great) b.slamY[i] = 0; // he goes on with it only where manBow says so
    if (a.passive) continue; // straw targets, brambles, vine knots
    if (b.arch[i] === ARCH.pod) { tickPod(w, i); continue; }
    if (!canAct(w, i)) {
      if (b.ai[i] === AI.grab) release(w, i);
      if (a.calls && b.ai[i] === AI.windup) breakCall(w, i);
      else if (b.ai[i] !== AI.approach && !a.calls) setAi(w, i, AI.approach);
      continue;
    }
    const driven = drivenNow(w, i);
    if (!chillHolds(w, i)) b.aiT[i]++;
    if (ally) b.aiT[i] += hastens(w, i);
    if (driven && b.ai[i] === AI.cooldown && a.attack !== ATTACK.slam && w.clock[0] % JOBS.drumRest === 0) b.aiT[i]++; // (a shockwave's age is aiT)
    if (b.ai[i] === AI.cooldown && a.attack === ATTACK.slam) slamWave(w, i);
    if (hands && b.ai[i] === AI.dash && b.arch[i] === ARCH.tallShade) { sweepArm(w, i, hands); continue; }
    if (b.ai[i] === AI.dash && a.charge?.thorns) { if (runBoar(w, i, strike)) setAi(w, i, AI.cooldown); continue; }
    if (b.ai[i] === AI.dash) { (a.charge ? runDown : dash)(w, i); continue; }
    if (b.ai[i] === AI.grab) { grab(w, i); continue; }

    // its group's order (director.ts): keep busy at a spot, or flee to one
    if (order === ORDER.busy) { holdWall(w, i, a, orderSpot(w, i, g), w.dir.face[g]); continue; }
    if (order === ORDER.flee) { standAt(w, i, a, wayNear(w, i, ...orderSpot(w, i, g))); continue; }
    const drum = drumFor(i);
    if (drum >= 0) { const { at, face } = drumPlace(w, drum, i); holdWall(w, i, a, at, face); continue; }
    // the mode may have it hold a spot instead (the battery's lanes: harmless, they batter a wall)
    const hold = rules?.holdAt?.(w, i);
    if (hold) { holdWall(w, i, a, hold, rules?.holdFace?.(w, i) ?? 0.25); continue; }
    const rest = rules?.restAt?.(w, i);
    if (rest) {
      if (rest[3] === undefined) { standAt(w, i, a, [rest[0], rest[1]], rest[2]); continue; }
      // (in no hurry: it turns round before it goes)
      const dx = rest[0] - b.x[i], dy = rest[1] - b.y[i], goes = len(dx, dy) > 0.4, face = goes ? atan2Turns(dy, dx) : rest[3];
      if (goes && Math.abs(angleDiff(face, b.face[i])) < 0.1) standAt(w, i, a, [rest[0], rest[1]], rest[2]);
      else { standAt(w, i, a, [b.x[i], b.y[i]]); turnToward(w, i, face, IDLE_TURN); }
      continue;
    }
    if (w.hurls && !ally && hurlWork(w, i, (face) => turnToward(w, i, face, WALK_TURN), (x, y) => { turnToward(w, i, atan2Turns(y - b.y[i], x - b.x[i]), WALK_TURN); move(w, i, [x, y], -1, a.speed * HURL.pace * chillPace(b.chill[i])); })) continue;
    if (w.twist && !ally && twistWork(w, i, (x, y, pace) => { turnToward(w, i, atan2Turns(y - b.y[i], x - b.x[i]), WALK_TURN); move(w, i, [x, y], -1, pace * chillPace(b.chill[i])); })) continue;
    if (w.gang && !ally && gangWork(w, i, (face) => turnToward(w, i, face, WALK_TURN), (x, y, pace) => { turnToward(w, i, atan2Turns(y - b.y[i], x - b.x[i]), WALK_TURN); move(w, i, [x, y], -1, pace * b.speedMult[i] * chillPace(b.chill[i])); })) continue;
    if (a.lured && toBlaze(w, i, a)) continue;
    let t = b.ai[i] === AI.windup ? b.target[i] : -1;
    if (t < 0 || !isPrey(w, i, t)) {
      if (b.ai[i] === AI.windup) setAi(w, i, AI.approach);
      t = order ? orderTarget(w, i, g, order) : rules?.target?.(w, i) ?? -1; // the order's pick, or the mode's (the battery: your own lane's defence)
      if (t < 0 && a.leans) { t = drawnTo(w, i); if (t >= 0 && !isPrey(w, i, t)) t = -1; }
      if (t < 0 && w.gang && !ally) { t = gangTarget(w, i); if (t >= 0 && !isPrey(w, i, t)) t = -1; }
      if (t < 0) t = nearestPrey(w, i);
    }
    if (order === ORDER.jab && t >= 0 && t === w.dir.body[g] && jab(w, i, a, t, g)) continue;
    // what it aims at: the target where it is, or where it last saw it when steam hides it (veil.ts)
    let spot = t >= 0 ? aimSpot(w, i, t) : null;
    if (t >= 0 && !spot) { t = nearestPrey(w, i); spot = t >= 0 ? aimSpot(w, i, t) : null; }
    if (!spot) { if (b.ai[i] === AI.windup) setAi(w, i, AI.approach); t = -1; }
    if (t >= 0 && b.target[i] < 0 && a.charge?.leaps && b.ai[i] === AI.approach) b.aiT[i] = T(a.charge.rest); // however long they stood about, they don't all leap at once
    b.target[i] = t;
    if (t < 0) {
      const post = ally ? modeRules?.allyPost?.(w, i) : undefined;
      if (post) standAt(w, i, a, post);
      else if (ally && b.ai[i] !== AI.approach && (b.ai[i] !== AI.cooldown || b.aiT[i] >= T(a.cooldown))) setAi(w, i, AI.approach);
      continue;
    }
    const [sx, sy, live] = spot!;
    if (a.leans && b.ai[i] === AI.approach && t === leansTo(w, i) && turning(w, i)) { turnToward(w, i, atan2Turns(sy - b.y[i], sx - b.x[i]), turnRate); continue; }
    const dx = sx - b.x[i], dy = sy - b.y[i], d = len(dx, dy), gap = d - ownRoom(w, i) - keepOut(w, t); // to the slabs, under stone armour
    const hurry = cutsOff(i, t) ? (runOf(w, i) / a.speed) * HUNT.sprint : huntPace(w, i, t, gap);
    const speed = a.speed * b.speedMult[i] * paceOf(w, i) * chillPace(b.chill[i]) * wadePace(w, i) * (driven ? JOBS.drumPace : 1) * hurry * hurlPace(w, i) * gangPace(w, i) * (ally ? hasteOf(w, i) : boon(w, i, 'pace'));
    if (a.rider && riderWaits(w, i) === 0 && riderSees(w, i)) looseArrow(w, i, dx / (d || 1), dy / (d || 1), a.rider.damage * b.dmgMult[i]);
    if (a.attack === ATTACK.great) { manBow(w, i, a, t, sx, sy, live, speed, heaves, waited); continue; }
    if (hands && !ally && shadeWork(w, i, t, live, b.speedMult[i] * chillPace(b.chill[i]) * wadePace(w, i) * boon(w, i, 'pace'), hands)) continue;
    const faced = b.face[i], walked = Math.abs(angleDiff(faced, atan2Turns(dy, dx))) > 0.02; // it looked where it walked, not at its target
    const planted = !!a.plants && (b.ai[i] === AI.windup || (b.ai[i] === AI.cooldown && b.aiT[i] < T(a.plants)));
    if (!planted) turnToward(w, i, atan2Turns(dy, dx), b.ai[i] === AI.approach || a.plants ? WALK_TURN : 0);

    if (b.ai[i] === AI.approach) {
      const c = a.charge;
      if (c && live && !b.root[i] && d >= c.from && d <= c.to && (!c.leaps || w.mode.hunts) && b.aiT[i] > T(c.rest * (c.leaps ? 1 + ((i * 0.618034) % 1) : 1)) && (c.thorns ? boarsWay(w, i, b.x[i], b.y[i], sx, sy) : clearWay(w, b.x[i], b.y[i], sx, sy))) { setAi(w, i, AI.windup); markCharge(w, i, sx, sy); continue; }
      if (live && waiting(i) && clearWay(w, b.x[i], b.y[i], sx, sy)) { // no room at its target; with a wall or a barrier between, they all come on
        const wait = prowl(w, i, sx, sy, walked);
        if (wait.spot) { lookFrom(w, i, faced, prowlFace(w, i, wait.spot, sx, sy)); move(w, i, wait.spot, t, speed * prowlPace(i, d)); }
        if (!wait.far) continue;
      }
      const guards = live && b.arch[i] === ARCH.wheeler ? guardSpot(w, i, sx, sy) : null;
      const cut = live && !guards ? blockSpot(w, i, t) ?? cutSpot(w, i, t, gap, speed) : null; // (ahead of who runs, not after them)
      const fan = cut ?? (live && !guards ? fanSpot(w, i, sx, sy, gap - a.reach) : null), look = fan && fanFace(w, i, fan, d);
      if (look !== null) lookFrom(w, i, faced, look);
      // (blind, it walks straight at the spot: no path field to the wizard)
      const round = move(w, i, guards ?? fan ?? approachSpot(w, i, t, sx, sy), live ? t : -1, speed * rushOf(i));
      if (round && !a.guard) lookFrom(w, i, faced, atan2Turns(b.vy[i], b.vx[i])); // going round a wall it looks where it walks, not at its target through the rock (but a shield stays towards you)
      const ranged = fromAfar(a.attack);
      // Walled off with no way round: a wall it's pressed against is what it attacks.
      const pane = ally && !ranged ? glassBetween(w, b.x[i], b.y[i], sx, sy) : -1; // an ally beats down the glass between it and its foe
      const ready = a.attack === ATTACK.none || (a.attack === ATTACK.call && !mayCall(w, i)) || (w.gang && holdsShot(w, i)) ? false : pane >= 0 ? paneGap(w, i, pane) <= a.reach : ranged ? d <= (a.attack === ATTACK.bolt ? rules?.shotRange?.(w, i) ?? a.reach : a.reach) && b.aiT[i] > T(0.4) && !(live && rockBetween(w, i, sx, sy)) : gap <= a.reach + (a.attack === ATTACK.melee ? awaits(w, i, t, a.windup) : 0) || ((cutOff(w, i, t) || atBarrier(w, i, t)) && wallInReach(w, i, a.reach + 0.45) >= 0); // walled off, or its way is through a barrier
      if (ready && (!a.plants || gap > a.reach || Math.abs(angleDiff(atan2Turns(dy, dx), b.face[i])) < SQUARE)) {
        setAi(w, i, AI.windup); b.lockX[i] = sx; b.lockY[i] = sy;
        if (a.attack === ATTACK.call) b.grabHp[i] = b.hp[i];
        // out of reach of its target, a brute slams the wall in its way: the circle goes where the wall is, not on the target beyond
        if (a.attack === ATTACK.slam && gap > a.reach && wallInReach(w, i, a.reach + 0.45) >= 0) { b.lockX[i] = wallSpot[0]; b.lockY[i] = wallSpot[1]; }
      }
    } else if (b.ai[i] === AI.windup) {
      if ((a.attack === ATTACK.bolt || a.attack === ATTACK.grab || a.burrows) && b.aiT[i] < T(a.windup * TRACK_SHARE)) {
        const flies = a.bolt ? a.bolt.speed * BODY.pace : a.grab ? a.grab.dashSpeed * BODY.pace : a.burrows ? a.slamSpeed! : 0, [ax, ay] = live && flies ? leadOf(w, i, t, a.windup - b.aiT[i] / T(1), flies) : [0, 0];
        b.lockX[i] = sx + ax; b.lockY[i] = sy + ay;
      }
      if (a.attack === ATTACK.lob && b.aiT[i] < T(a.windup * TRACK_SHARE)) { // ahead of who walks, by some of what they'll have walked
        const [ax, ay] = live ? walkOf(w, t, potFlight(d) * JOBS.potAhead) : [0, 0];
        b.lockX[i] = sx + ax; b.lockY[i] = sy + ay;
      }
      if (a.calls && b.hp[i] <= b.grabHp[i] - a.calls.breakDamage) { breakCall(w, i); continue; }
      const runs = charging(w, i);
      const bent = runs && bends(w, i);
      if (bent) { const k = (d + PAST) / (d || 1); b.lockX[i] = b.x[i] + dx * k; b.lockY[i] = b.y[i] + dy * k; }
      else if (runs && b.aiT[i] < T(a.charge!.windup * TRACK_SHARE)) {
        const [ax, ay] = live ? leadOf(w, i, t, a.charge!.windup - b.aiT[i] / T(1), a.charge!.speed * BODY.pace) : [0, 0];
        markCharge(w, i, sx + ax, sy + ay);
      }
      if (runs) b.face[i] = atan2Turns(b.lockY[i] - b.y[i], b.lockX[i] - b.x[i]);
      // its blow, its leap or its grab goes after who runs on
      const follows = runs ? (bent ? gap > a.reach : !!a.charge!.leaps && gap > a.charge!.from) : a.attack === ATTACK.grab ? d > a.reach / 2 : a.attack === ATTACK.melee && gap > a.reach;
      if (follows && live) { const pace = bent ? speed : lungeOf(w, i, t, gap, speed); if (pace) move(w, i, [sx, sy], t, pace); }
      if (b.aiT[i] >= T(windupOf(w, i))) { if (runs) { if (a.attack === ATTACK.slam) b.slamX[i] = NOWHERE; setAi(w, i, AI.dash); } else attack(w, i, t); } // (a charge hurts whoever it meets: no shockwave rolls from the last slam's place after it)
    } else if (b.ai[i] === AI.cooldown) {
      if (planted) { /* its arms are still in the blow */ } else if (a.attack === ATTACK.bolt || a.keeps) move(w, i, approachSpot(w, i, t, sx, sy), live ? t : -1, speed);
      else if (live && gap > a.reach && runOf(w, i)) move(w, i, [sx, sy], t, speed * HUNT.after); // who runs on doesn't lose it by its blow
      else {
        const edge = live ? fanEdge(w, i, sx, sy) : null;
        move(w, i, edge ?? [sx, sy], live ? t : -1, speed * (edge ? FAN.edge : 0.3));
      }
      if (b.aiT[i] >= T(a.cooldown)) setAi(w, i, AI.approach);
    }
  }
}

/**
 * The bolt carrier: his bow turns on its post at its own rate, to a limit on either side (JOBS.greatCone), and he shoots along it.
 * Whoever is past that limit he has to heave the whole barrow round to, slower, and he does nothing else meanwhile; so who moves
 * round him close by is ahead of him. Out of range or out of sight he pushes it on, the way it points. `heaves`: which way he was heaving
 * it the tick before, `waited`: how long he had been at what he does then.
 */
function manBow(w: World, i: number, a: (typeof ARCHETYPES)[number], t: number, sx: number, sy: number, live: boolean, speed: number, heaves: number, waited: number): void {
  const b = w.bodies, d = len(sx - b.x[i], sy - b.y[i]), want = aheadOf(w, i, t, sx, sy, live, b.ai[i] === AI.windup ? Math.max(0, a.windup - b.aiT[i] / T(1)) : a.windup);
  if (b.ai[i] === AI.windup) {
    if (b.aiT[i] < T(a.windup * JOBS.greatTracks)) swingBow(w, i, want);
    if (b.aiT[i] >= T(a.windup)) { looseGreat(w, i); setAi(w, i, AI.cooldown); }
  } else if (b.ai[i] === AI.cooldown) {
    if (heave(w, i, a, want, heaves)) b.aiT[i] = waited; // his hands are off the crank
    else swingBow(w, i, want);
    if (b.aiT[i] >= T(a.cooldown)) setAi(w, i, AI.approach);
  } else if (d <= a.reach && clearLine(w, b.x[i], b.y[i], sx, sy, b.team[i])) {
    if (heave(w, i, a, want, heaves)) return;
    swingBow(w, i, want);
    if (b.aiT[i] > T(0.3) && Math.abs(angleDiff(want, bowFace(w, i))) <= JOBS.greatAimed) setAi(w, i, AI.windup);
  } else {
    const [ux, uy] = steer(w, i, sx, sy, live && t < MAX_SEATS ? t : -1), way = atan2Turns(uy, ux);
    if (heave(w, i, a, way, Math.abs(angleDiff(way, b.face[i])) >= 0.06 ? 1 : heaves)) return;
    swingBow(w, i, b.face[i]);
    if (Math.abs(b.slamX[i]) > JOBS.greatSet || b.root[i]) return; // straight ahead first
    turnToward(w, i, way);
    b.vx[i] = cosTurns(b.face[i]) * speed * BODY.pace; b.vy[i] = sinTurns(b.face[i]) * speed * BODY.pace;
  }
}

/** Turns the bow on its post towards `want`, as far as it goes, `rate` turns a second. */
function swingBow(w: World, i: number, want: number, rate = JOBS.greatSwings): void {
  const b = w.bodies, most = (rate * BODY.pace) / 60, to = Math.max(-JOBS.greatCone, Math.min(JOBS.greatCone, angleDiff(want, b.face[i])));
  b.slamX[i] += Math.max(-most, Math.min(most, to - b.slamX[i]));
}

/** Heaves the barrow round towards `want` if that is past the bow's limit, until it is straight ahead, or on, if he was at it already: true while he does. The wheel stays where it is, and he goes round it. */
function heave(w: World, i: number, a: (typeof ARCHETYPES)[number], want: number, heaves: number): boolean {
  const b = w.bodies, off = angleDiff(want, b.face[i]);
  if (Math.abs(off) <= (heaves ? JOBS.greatSet : JOBS.greatCone) || b.root[i]) return false;
  b.slamY[i] = off < 0 ? -1 : 1;
  swingBow(w, i, b.face[i], a.turn); // as fast as the barrow comes round under it, so it never swings away from whom he is after
  const was = b.face[i], face = was + b.slamY[i] * Math.min(Math.abs(off), (a.turn! * BODY.pace) / 60), far = JOBS.greatWheel * 60;
  b.vx[i] = (cosTurns(was) - cosTurns(face)) * far; b.vy[i] = (sinTurns(was) - sinTurns(face)) * far;
  b.face[i] = face;
  return true;
}

/**
 * The battery: an enemy goes to a spot and batters what's south of it, harmlessly, wind-up and blow over and over (the
 * view draws them as it would any attack): the stakes as you arrive, else the wall in front of a defence (holdSpot).
 */
function holdWall(w: World, i: number, a: (typeof ARCHETYPES)[number], [sx, sy]: [number, number], face: number): void {
  const b = w.bodies;
  if (len(sx - b.x[i], sy - b.y[i]) > 0.5) {
    if (b.ai[i] !== AI.approach) setAi(w, i, AI.approach);
    b.target[i] = -1; // it is after nobody (it has no place in anyone's fan)
    turnToward(w, i, atan2Turns(sy - b.y[i], sx - b.x[i]));
    move(w, i, [sx, sy], -1, a.speed * b.speedMult[i] * chillPace(b.chill[i]) * wadePace(w, i));
    return;
  }
  turnToward(w, i, face); // facing south, the wall or the stakes, unless the mode says otherwise
  b.target[i] = -1;
  if (face === 0.25) { b.lockX[i] = b.x[i]; b.lockY[i] = b.y[i] + 1.5; } // south, exactly (the battery's replays)
  else { b.lockX[i] = b.x[i] + cosTurns(face) * 1.5; b.lockY[i] = b.y[i] + sinTurns(face) * 1.5; }
  if (b.ai[i] === AI.approach && b.aiT[i] > T(0.3)) setAi(w, i, AI.windup);
  else if (b.ai[i] === AI.windup && b.aiT[i] >= T(a.windup)) {
    setAi(w, i, AI.cooldown);
    if (a.attack === ATTACK.slam) b.slamX[i] = b.slamY[i] = NOWHERE; // battering sends no shockwave (slamRolling)
  } else if (b.ai[i] === AI.cooldown && b.aiT[i] >= T(a.cooldown)) setAi(w, i, AI.approach);
}

/** A shockwave's start that is off any map: none was sent, or an old one's start would be taken for it. */
export const NOWHERE = 1e9;

/** The mode has it wait at a spot (mode.ts restAt): it walks back there and stands, out of any attack. */
function standAt(w: World, i: number, a: (typeof ARCHETYPES)[number], [sx, sy, seat = -1]: Post, pace = 1): void {
  const b = w.bodies;
  if (b.ai[i] !== AI.approach) setAi(w, i, AI.approach);
  b.target[i] = -1;
  if (len(sx - b.x[i], sy - b.y[i]) <= 0.4) return;
  turnToward(w, i, atan2Turns(sy - b.y[i], sx - b.x[i]));
  move(w, i, [sx, sy], seat, a.speed * b.speedMult[i] * chillPace(b.chill[i]) * wadePace(w, i) * pace * (b.kind[i] === KIND.ally ? hasteOf(w, i) : boon(w, i, 'pace')));
}

/** u within which a body counts as at its flame's ring; u it keeps from the next one there, and the most of a turn it makes for at a time to get them. */
const AT_RING = 0.6, ABREAST = 1, ROUND = 0.06;
/** Where body i goes at the flame of slot k: straight to the ring round it, never across the fire, then along that away from whoever stands too close, or `on` turns further round. Something in the way: it stays where it is. */
function placeRound(w: World, i: number, k: number, ring: number, on = 0): [number, number] {
  const b = w.bodies, z = w.blazes, x = b.x[i], y = b.y[i], dx = x - z.x[k], dy = y - z.y[k], d = len(dx, dy), r = z.r[k] + ring;
  const here = d > 1e-6 ? atan2Turns(dy, dx) : i * 0.618034;
  let off = 0;
  if (Math.abs(d - r) <= AT_RING) {
    for (let j = MAX_SEATS; j < b.kind.length; j++) {
      if (j === i || b.kind[j] !== KIND.enemy || !ARCHETYPES[b.arch[j]].lured) continue;
      const apart = len(b.x[j] - x, b.y[j] - y);
      if (apart >= ABREAST) continue;
      const side = angleDiff(here, atan2Turns(b.y[j] - z.y[k], b.x[j] - z.x[k]));
      off += (side > 0 || (side === 0 && i > j) ? 1 : -1) * (1 - apart / ABREAST);
    }
    if (Math.abs(off) < 0.1) off = on;
    if (!off) return [x, y];
    off = Math.max(-ROUND, Math.min(ROUND, off));
  }
  const tx = z.x[k] + cosTurns(here + off) * r, ty = z.y[k] + sinTurns(here + off) * r;
  return off && !clearLine(w, x, y, tx, ty, b.team[i]) ? [x, y] : [tx, ty];
}

/** The newest flame body i can see, or -1: walls and shields hide one. (Only as far as its edge: a burning cart is itself in the way.) */
function flameFor(w: World, i: number, sight: number): number {
  const b = w.bodies, z = w.blazes, x = b.x[i], y = b.y[i], draws = w.mode.enemies?.draws;
  return newestBlaze(w, x, y, sight, (k) => {
    if (draws && !draws(w, i, k)) return false;
    const dx = z.x[k] - x, dy = z.y[k] - y, d = len(dx, dy), s = d > z.r[k] ? (d - z.r[k]) / d : 0;
    return clearLine(w, x, y, x + dx * s, y + dy * s, b.team[i]);
  });
}

/** The slot of the flame body i stands at, or -1. */
export function baskingIn(w: World, i: number): number {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]];
  if (b.kind[i] !== KIND.enemy || !a.lured || b.ai[i] !== AI.approach || b.target[i] >= 0) return -1;
  const k = flameFor(w, i, a.lured.sight);
  return k >= 0 && len(w.blazes.x[k] - b.x[i], w.blazes.y[k] - b.y[i]) <= w.blazes.r[k] + a.lured.ring + AT_RING ? k : -1;
}

/** The newest flame draws it: it runs there and stands round it, facing it. False: nothing burns that it can see, or it is there and somebody stands close enough to bite. */
function toBlaze(w: World, i: number, a: (typeof ARCHETYPES)[number]): boolean {
  const b = w.bodies, l = a.lured!, k = flameFor(w, i, l.sight);
  if (k < 0) return false;
  const dx = w.blazes.x[k] - b.x[i], dy = w.blazes.y[k] - b.y[i];
  if (len(dx, dy) <= w.blazes.r[k] + l.ring + l.snap) {
    if (b.ai[i] !== AI.approach) return false; // a blow it has begun, or is getting over
    const t = nearestPrey(w, i);
    if (t >= 0 && len(b.x[t] - b.x[i], b.y[t] - b.y[i]) - b.r[t] - b.r[i] <= l.snap) return false;
  }
  const [x, y] = placeRound(w, i, k, l.ring, w.mode.enemies?.circles?.(w, i));
  standAt(w, i, a, [x, y], l.rush);
  if (len(x - b.x[i], y - b.y[i]) <= 0.4) turnToward(w, i, atan2Turns(dy, dx));
  return true;
}

/** How fast a body turns on its way to its target, turns a second: coming round a corner takes a few steps, not one frame. */
const WALK_TURN = 1.8;
/** The same for one who waits, in no hurry. */
const IDLE_TURN = 0.45;
/** How near to facing its target whoever plants itself for a blow has to be to begin it, turns. */
const SQUARE = 0.04;
/** Turns body i towards `face` for this tick from where it looked before it (`faced`). */
function lookFrom(w: World, i: number, faced: number, face: number): void { w.bodies.face[i] = faced; turnToward(w, i, face, WALK_TURN); }
/** Shieldbearers turn slowly (flank them), and whoever has a `turn` at that rate; everything else faces its target at once, or at `most` turns a second. */
export function turnToward(w: World, i: number, face: number, most = 0): void {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], own = a.guard?.turnRate ?? a.turn, rate = own === undefined ? most : own * BODY.pace;
  if (!rate) { b.face[i] = face; return; }
  const step = rate / 60, d = angleDiff(face, b.face[i]);
  b.face[i] += Math.max(-step, Math.min(step, d));
}

/** Walks body i towards a spot, at `speed` u/s before BODY.pace. True: a wall is in the way, and it is going round. */
function move(w: World, i: number, [tx, ty]: [number, number], seat: number, speed: number): boolean {
  const b = w.bodies;
  const [ux, uy, detour] = steer(w, i, tx, ty, seat < MAX_SEATS ? seat : -1);
  const v = speed * BODY.pace * (detour ? 0.8 : 1);
  if (len(tx - b.x[i], ty - b.y[i]) < 0.3 || shunsFire(w, i, ux, uy)) return false;
  b.vx[i] = ux * v; b.vy[i] = uy * v;
  return detour;
}

/** Who others hide behind. */
const inFront = (arch: number): boolean => arch === ARCH.brute || arch === ARCH.carrier || arch === ARCH.shieldbearer || arch === ARCH.wheeler;
/** Where to walk. Archers hide behind the nearest such body, else keep their distance; whoever `keeps` back does only that, since the front ends up on top of you. Where they hunt, one takes each such place, and the others keep apart (hunt.ts). */
function approachSpot(w: World, i: number, t: number, tx: number, ty: number): [number, number] {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], keep = a.bolt?.keepAway ?? a.keeps;
  if (!keep) return [tx, ty];
  const off = w.mode.enemies?.standoff?.(w, i, t); // the mode's (the battery: past a defence's flamethrower, where Place reaches them)
  if (off) return off;
  const planned = gangSpot(w, i, t, tx, ty); // (round rock first, if that is in the way)
  if (planned && !rockBetween(w, i, tx, ty) && !rockBetween(w, i, tx, ty, ...planned)) return planned;
  if (rockBetween(w, i, tx, ty)) return [tx, ty]; // round the rock, until it has a shot
  const ring = ringSpot(w, i, t, keep);
  if (ring && !rockBetween(w, i, tx, ty, ring[0], ring[1])) return ring;
  const [x, y] = keepSpot(w, i, keep, tx, ty), dx = x - b.x[i], dy = y - b.y[i], d = len(dx, dy), on = Math.min(1, LOOK_ON / (d || 1));
  if (!rockBetween(w, i, tx, ty, b.x[i] + dx * on, b.y[i] + dy * on) && !rockBetween(w, i, tx, ty, x, y)) return [x, y];
  // going there would put the rock between them again: it shoots from here, or comes nearer
  return len(tx - b.x[i], ty - b.y[i]) <= a.reach ? [b.x[i], b.y[i]] : [tx, ty];
}
/** How far on along its way an archer looks for rock that would cost it its shot, u. */
const LOOK_ON = 0.5;
/** Where one who `keep`s its distance goes. */
function keepSpot(w: World, i: number, keep: number, tx: number, ty: number): [number, number] {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]];
  let front = -1, fd: number = COVER_FROM;
  if (!a.keeps) for (let j = MAX_SEATS; j < b.kind.length; j++) {
    if (b.kind[j] !== KIND.enemy || !inFront(b.arch[j])) continue;
    const d = len(b.x[j] - b.x[i], b.y[j] - b.y[i]);
    if (d < fd && !taken(w, i, ...behind(w, j, tx, ty))) { fd = d; front = j; }
  }
  if (front >= 0) return behind(w, front, tx, ty);
  const ax = b.x[i] - tx, ay = b.y[i] - ty, al = len(ax, ay) || 1;
  return keepApart(w, i, tx, ty, tx + (ax / al) * keep, ty + (ay / al) * keep);
}
/**
 * Has archer i, at (x, y), the land's own rock (a hedge or a wall of water too) in its arrow's way to (tx, ty)? Then it walks
 * on instead. A wall that wizards made it shoots at: that wears it down. Only where enemies hunt. why: design/2026-12-31-archers-need-a-line-of-sight
 */
function rockBetween(w: World, i: number, tx: number, ty: number, x = w.bodies.x[i], y = w.bodies.y[i]): boolean {
  const a = ARCHETYPES[w.bodies.arch[i]], dx = tx - x, dy = ty - y, d = len(dx, dy), far = d - 0.8; // (up to the target's body)
  return !!w.mode.hunts && a.attack === ATTACK.bolt && far > 0 && landAlong(w, x, y, dx / d, dy / d, ARROW_R, far);
}
/** The spot behind body j, seen from (tx, ty). */
function behind(w: World, j: number, tx: number, ty: number): [number, number] {
  const b = w.bodies, fx = b.x[j] - tx, fy = b.y[j] - ty, fl = len(fx, fy) || 1;
  return [b.x[j] + (fx / fl) * (COVER_DIST + b.r[j]), b.y[j] + (fy / fl) * (COVER_DIST + b.r[j])];
}

/** Where the wall wallInReach last found is nearest to the body that asked. */
const wallSpot: [number, number] = [0, 0];

/**
 * The nearest rock wall within `reach` of the body's edge (a wall slot or TERRAIN_HIT), or -1. The
 * room's own rock counts (terrain first, as ever): an enemy cut off beside it winds up as at any wall,
 * and the blow does nothing (damageWall). Leaves the wall's nearest point in wallSpot.
 */
function wallInReach(w: World, i: number, reach: number): number {
  const b = w.bodies, wl = w.walls, tr = w.terrain;
  let best = -1, bd = b.r[i] + STRUCT.wallThickness + reach;
  for (let q = 0, n = terrainNear(tr, b.x[i], b.y[i], bd); q < n; q++) {
    const k = tr.out[q], [d, t] = segDist(b.x[i], b.y[i], tr.x1[k], tr.y1[k], tr.x2[k], tr.y2[k]);
    if (d < bd) { bd = d; best = TERRAIN_HIT; wallSpot[0] = tr.x1[k] + (tr.x2[k] - tr.x1[k]) * t; wallSpot[1] = tr.y1[k] + (tr.y2[k] - tr.y1[k]) * t; }
  }
  for (let k = 0; k < wl.type.length; k++) {
    if (!enemyWall(w, k) || (w.post && w.walls.owner[k] === TERRAIN && doorAt(w, k) < 0)) continue; // (beside a door it is the door they strike, not the wall) a barrier in the way is battered like rock (its blows drain its caster's Shield pool)
    const [d, t] = segDist(b.x[i], b.y[i], wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
    if (d < bd) { bd = d; best = k; wallSpot[0] = wl.x1[k] + (wl.x2[k] - wl.x1[k]) * t; wallSpot[1] = wl.y1[k] + (wl.y2[k] - wl.y1[k]) * t; }
  }
  return best;
}

/** A shaman or a priest looses a bolt along (dx, dy), a unit vector: what it does is an arrow's, but it is slower, and magic to look at. */
function looseBolt(w: World, i: number, dx: number, dy: number, dmg: number): void {
  const a = ARCHETYPES[w.bodies.arch[i]], j = spawnMissile(w, i, BOLT, dx, dy, MISSILE.bolt, dmg / 14, 0, 0), v = a.bolt!.speed * BODY.pace;
  if (j < 0) return;
  w.missiles.vx[j] = dx * v; w.missiles.vy[j] = dy * v; w.missiles.r[j] = ARROW_R; w.missiles.life[j] = T(BOLT_REACH / v);
}

/** Body i looses an arrow along (dx, dy), a unit vector, for `dmg`. */
export function looseArrow(w: World, i: number, dx: number, dy: number, dmg: number): void {
  const m = w.missiles, v = (ARCHETYPES[w.bodies.arch[i]].bolt ?? ARCHETYPES[ARCH.caster].bolt!).speed * BODY.pace, j = spawnMissile(w, i, BOLT, dx, dy, MISSILE.arrow, dmg / 14, 0, 0);
  if (j < 0) return;
  m.vx[j] = dx * v; m.vy[j] = dy * v; m.r[j] = ARROW_R;
  m.life[j] = T(Math.max(BOLT_REACH, (w.mode.enemies?.shotRange?.(w, i) ?? 0) + 1) / v);
}

/** u from body i's edge to pane k's face. */
const paneGap = (w: World, i: number, k: number): number => segDist(w.bodies.x[i], w.bodies.y[i], w.walls.x1[k], w.walls.y1[k], w.walls.x2[k], w.walls.y2[k])[0] - w.bodies.r[i] - STRUCT.wallThickness;

function attack(w: World, i: number, t: number): void {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]];
  const dmg = a.damage * b.dmgMult[i];
  if (a.attack === ATTACK.melee) {
    const dx = b.x[t] - b.x[i], dy = b.y[t] - b.y[i], d = len(dx, dy) || 1;
    const inFront = Math.abs(angleDiff(atan2Turns(dy, dx), b.face[i])) < 0.19;
    const pane = b.kind[i] === KIND.ally ? glassBetween(w, b.x[i], b.y[i], b.x[t], b.y[t]) : -1;
    if (pane >= 0) { if (paneGap(w, i, pane) <= a.reach + 0.45) batterWall(w, pane, dmg, 0, b.x[i], b.y[i], 0, i, 0); }
    else if (len(dx, dy) - ownRoom(w, i) - keepOut(w, t) <= a.reach + 0.45 && inFront) strike(w, i, t, dmg, a.knockback, dx / d, dy / d, a.hitBurn);
    else if (cutOff(w, i, t) || atBarrier(w, i, t)) { const k = wallInReach(w, i, a.reach + 0.45); if (k >= 0) batterWall(w, k, dmg, 0, b.x[i], b.y[i], 0, i, 0); }
  } else if (a.attack === ATTACK.slam) {
    // the fists hit the ground just ahead; the shockwave rolls out from there (slamWave, during the cooldown)
    b.slamX[i] = b.x[i] + cosTurns(b.face[i]) * b.r[i] * 0.6; b.slamY[i] = b.y[i] + sinTurns(b.face[i]) * b.r[i] * 0.6;
    setAi(w, i, AI.cooldown);
    slamWave(w, i);
    return;
  } else if (a.attack === ATTACK.bolt) {
    const dx = b.lockX[i] - b.x[i], dy = b.lockY[i] - b.y[i], d = len(dx, dy) || 1;
    b.face[i] = atan2Turns(dy, dx);
    (a.bolt!.magic ? looseBolt : looseArrow)(w, i, dx / d, dy / d, dmg);
  } else if (a.attack === ATTACK.lob) throwPot(w, i);
  else if (a.attack === ATTACK.call) callHelp(w, i);
  else if (a.attack === ATTACK.grab) {
    const dx = b.lockX[i] - b.x[i], dy = b.lockY[i] - b.y[i], d = len(dx, dy) || 1, g = a.grab!;
    b.lockX[i] = b.x[i] + (dx / d) * g.dashSpeed * g.dashTime;
    b.lockY[i] = b.y[i] + (dy / d) * g.dashSpeed * g.dashTime;
    b.face[i] = atan2Turns(dy, dx);
    setAi(w, i, AI.dash);
    return;
  }
  setAi(w, i, AI.cooldown);
}

/** How far brute i's shockwave is through its circle, 0 as the fists land to 1 as it leaves it; -1 while none is rolling. */
export function slamRolling(w: World, i: number): number {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]];
  if (b.ai[i] !== AI.cooldown || a.attack !== ATTACK.slam || b.slamX[i] === NOWHERE) return -1;
  const front = (b.aiT[i] * a.slamSpeed!) / 60, end = len(b.lockX[i] - b.slamX[i], b.lockY[i] - b.slamY[i]) + a.slamRadius!;
  return front < end ? front / end : -1;
}

/**
 * A brute's shockwave: a front rolling out from its fists at slamSpeed. It hits the wizards inside the
 * locked circle as it reaches them (each once), and when it reaches the circle's centre breaks rock and batters a force field there.
 * Its age is the cooldown's aiT, so it needs no state of its own beyond the start point.
 */
function slamWave(w: World, i: number): void {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], r = a.slamRadius!, v = a.slamSpeed! / 60;
  const front = b.aiT[i] * v, prev = front - v, at = w.clock[0] - b.aiT[i];
  const ox = b.slamX[i], oy = b.slamY[i], lx = b.lockX[i], ly = b.lockY[i], dc = len(lx - ox, ly - oy);
  if (prev > dc + r) return;
  const dmg = a.damage * b.dmgMult[i];
  for (let s = 0; s < b.kind.length; s++) {
    if (b.team[s] === b.team[i] || !alive(w, s) || b.downed[s]) continue;
    if (sweptBy(w, s, i, at) || ((w.post || w.piece) && walledOff(w, ox, oy, b.x[s], b.y[s]))) continue; // (who bars a door of a guard post is safe behind it)
    const ox2 = b.x[s] - lx, oy2 = b.y[s] - ly, od = len(ox2, oy2);
    if (od - b.r[s] > r || len(b.x[s] - ox, b.y[s] - oy) - b.r[s] > front) continue;
    sweep(w, s, i, at);
    strike(w, i, s, dmg, a.knockback, od > 0.05 ? ox2 / od : cosTurns(b.face[i]), od > 0.05 ? oy2 / od : sinTurns(b.face[i]));
  }
  if (prev < dc && front >= dc) {
    // it breaks the rock it rolls into, too (the room's own rock doesn't break, so it isn't asked about)
    const wl = w.walls;
    let met = -1; // (one blow, however many pieces of the wall it breaks: told once)
    for (let k = 0; k < wl.type.length; k++) if (solidWall(wl.type[k]) && segDist(lx, ly, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])[0] <= r) { if (met < 0) met = wl.owner[k]; damageWall(w, k, dmg, 0, lx, ly, 0, 0, i); }
    // aimed at a force field in its way (the circle's centre is on it), it batters that one segment, as a goblin's blow does
    for (let k = 0; k < wl.type.length; k++) if (isField(w, k) && segDist(lx, ly, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k])[0] <= 0.05) { batterWall(w, k, dmg, 0, lx, ly, 0, i, 0); met = -1; break; }
    if (met >= 0) w.tally?.held(w, -1, met, dmg, 'wall', i);
    if (w.mine) blowMine(w, lx, ly, r);
    w.events.push({ tick: w.clock[0], kind: 'burst', who: i, x: lx, y: ly, amount: r, look: EL.earth });
  }
  if (front >= dc + r) {
    let hit = 0;
    for (let s = 0; s < b.kind.length; s++) if (sweptBy(w, s, i, at)) hit = 1;
    w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.slamDone, who: i, x: lx, y: ly, amount: hit });
  }
}

/** Turns body i's charge, which runs along (ux, uy), after its target and marks where it ends now. True: it is past them, and goes on after them on foot. */
function bend(w: World, i: number, ux: number, uy: number): boolean {
  const b = w.bodies, c = ARCHETYPES[b.arch[i]].charge!, t = b.target[i], spot = t >= 0 && isPrey(w, i, t) ? aimSpot(w, i, t) : null;
  if (!spot) return false;
  const tx = spot[0] - b.x[i], ty = spot[1] - b.y[i], far = len(tx, ty);
  if (tx * ux + ty * uy < 0) { setAi(w, i, AI.approach); return true; }
  const most = (HUNT.bend * BODY.pace) / 360 / 60, turn = Math.max(-most, Math.min(most, angleDiff(atan2Turns(ty, tx), atan2Turns(uy, ux)))), cos = cosTurns(turn), sin = sinTurns(turn), on = Math.min(far + PAST, c.speed * Math.max(0.1, c.time - (b.aiT[i] * BODY.pace) / 60));
  b.lockX[i] = b.x[i] + (ux * cos - uy * sin) * on; b.lockY[i] = b.y[i] + (ux * sin + uy * cos) * on;
  b.face[i] = atan2Turns(b.lockY[i] - b.y[i], b.lockX[i] - b.x[i]);
  return false;
}

/** A charge: straight down its line, till it meets a wizard or an ally of theirs, or is through. */
function runDown(w: World, i: number): void {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], c = a.charge!, dx = b.lockX[i] - b.x[i], dy = b.lockY[i] - b.y[i], d = len(dx, dy), ux = d ? dx / d : 0, uy = d ? dy / d : 0;
  if (b.root[i] > 0) { setAi(w, i, AI.cooldown); return; }
  if (bends(w, i) && bend(w, i, ux, uy)) return;
  const step = Math.min(d, (c.speed * b.speedMult[i] * BODY.pace) / 60);
  b.x[i] += ux * step; b.y[i] += uy * step;
  for (let s = 0; s < b.kind.length; s++) {
    if (b.team[s] !== TEAM.players || !alive(w, s) || b.downed[s] || isApart(w, s)) continue;
    if (len(b.x[s] - b.x[i], b.y[s] - b.y[i]) > b.r[i] + keepOut(w, s) + 0.25) continue;
    strike(w, i, s, c.damage * b.dmgMult[i], a.knockback, ux, uy);
    setAi(w, i, AI.cooldown);
    return;
  }
  if (b.aiT[i] >= T(c.time / b.speedMult[i] / BODY.pace) || d <= 0.1) setAi(w, i, AI.cooldown);
}

function dash(w: World, i: number): void {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], g = a.grab!;
  const tx = b.lockX[i] - b.x[i], ty = b.lockY[i] - b.y[i], tl = len(tx, ty);
  const step = (g.dashSpeed * BODY.pace) / 60;
  if (tl > 0.05) { const k = Math.min(1, step / tl); b.x[i] += tx * k; b.y[i] += ty * k; }
  for (let s = 0; s < MAX_SEATS; s++) {
    if (b.kind[s] !== KIND.wizard || b.downed[s] || b.heldBy[s] >= 0) continue;
    if (possessed(w, s) || hopSafe(w, s) || w.mode.unhurt?.(w, s) || len(b.x[s] - b.x[i], b.y[s] - b.y[i]) > b.r[s] + b.r[i] + 0.2) continue;
    if (bulldozes(w, s)) { // he runs into a boulder, and it is he who falls
      const dx = b.x[i] - b.x[s], dy = b.y[i] - b.y[s], d = len(dx, dy);
      addKnock(w, i, d > 1e-6 ? dx / d : 0, d > 1e-6 ? dy / d : 1, a.knockback);
      b.down[i] = Math.max(b.down[i], T(STATUS.knockdown));
      w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.knock, who: i, src: s, x: b.x[i], y: b.y[i] });
      setAi(w, i, AI.cooldown);
      return;
    }
    b.holding[i] = s; b.heldBy[s] = i; b.grabHp[i] = b.hp[i];
    w.events.push({ tick: w.clock[0], kind: 'hit', who: s, x: b.x[s], y: b.y[s], amount: 0, ev: EV.grabbed, text: 'Grabbed!' });
    setAi(w, i, AI.grab);
    return;
  }
  if (b.aiT[i] >= T(g.dashTime / BODY.pace) || tl <= 0.05) setAi(w, i, AI.cooldown);
}

function grab(w: World, i: number): void {
  const b = w.bodies, a = ARCHETYPES[b.arch[i]], g = a.grab!, t = b.holding[i];
  if (t < 0 || b.kind[t] !== KIND.wizard || b.downed[t]) { release(w, i); return; }
  if (b.heldBy[t] !== i || bulldozes(w, t)) { release(w, i, 'Broke free!'); return; } // slipped its claws (a Blink), and another grabber may have them by now
  // Broken free by damage, or shoved out of its claws (a big knock on the victim).
  if (b.hp[i] <= b.grabHp[i] - g.breakDamage || len(b.kx[t], b.ky[t]) > 6) { release(w, i, 'Broke free!'); return; }
  // Drag toward the nearest edge.
  const hw = w.dims.w / 2, hh = w.dims.h / 2, ex = b.x[i] < 0 ? -hw + EDGE_MARGIN : hw - EDGE_MARGIN, ey = b.y[i] < 0 ? -hh + EDGE_MARGIN : hh - EDGE_MARGIN;
  const toX = Math.abs(ex - b.x[i]) < Math.abs(ey - b.y[i]);
  const dx = toX ? Math.sign(ex - b.x[i]) : 0, dy = toX ? 0 : Math.sign(ey - b.y[i]);
  const atEdge = toX ? Math.abs(ex - b.x[i]) < 0.3 : Math.abs(ey - b.y[i]) < 0.3;
  if (!atEdge) { b.vx[i] = dx * g.dragSpeed * BODY.pace; b.vy[i] = dy * g.dragSpeed * BODY.pace; }
  // (pulled in behind it, not there at once)
  const hx = b.x[i] - dx * (b.r[i] + b.r[t] + 0.05) - b.x[t], hy = b.y[i] - dy * (b.r[i] + b.r[t] + 0.05) - b.y[t], k = Math.min(1, PULL / 60 / (len(hx, hy) || 1));
  b.x[t] += hx * k; b.y[t] += hy * k;
  b.vx[t] = b.vy[t] = 0;
  if (b.aiT[i] >= T(g.hold)) {
    strike(w, i, t, a.damage * b.dmgMult[i], a.knockback, dx || dy ? dx : 1, dy); // thrown toward the edge (east if exactly on it)
    release(w, i);
  }
}

function release(w: World, i: number, why?: string): void {
  const b = w.bodies, t = b.holding[i];
  if (t >= 0) {
    if (b.heldBy[t] === i) b.heldBy[t] = -1;
    if (why) w.events.push({ tick: w.clock[0], kind: 'hit', who: t, x: b.x[t], y: b.y[t], amount: 0, text: why });
  }
  b.holding[i] = -1;
  setAi(w, i, AI.cooldown);
}

/** Removes dead enemies and allies. */
export function tickDeaths(w: World): void {
  const b = w.bodies;
  for (let i = firstFoe(w); i < b.kind.length; i++) {
    if ((b.kind[i] !== KIND.enemy && b.kind[i] !== KIND.ally) || b.hp[i] > 0) continue;
    if (w.mode.spares?.(w, i)) { b.hp[i] = 1; b.burn[i] = 0; continue; }
    if (b.holding[i] >= 0) release(w, i);
    const status = (b.frozen[i] ? STATUS_BIT.frozen : 0) | (b.wet[i] ? STATUS_BIT.wet : 0) | (b.burn[i] ? STATUS_BIT.burning : 0) | (b.stun[i] ? STATUS_BIT.stunned : 0) | (b.chill[i] > 0.17 ? STATUS_BIT.chilled : 0);
    // look = archetype; el, status and the blow's direction (x2, y2) let the view pick a death that fits.
    w.events.push({ tick: w.clock[0], kind: 'fizzle', who: i, x: b.x[i], y: b.y[i], ev: EV.death, text: 'dies', look: b.arch[i], el: b.lastEl[i], mix: b.lastMix[i], shape: b.lastKind[i], status, x2: b.lastDX[i], y2: b.lastDY[i], amount: -b.hp[i] });
    if (b.arch[i] === ARCH.rootwalker) dropPods(w, i); // (while its slot is still its own: the mode knows whose they are by it)
    if (isRival(w, i)) clearSeat(w, i);
    b.kind[i] = KIND.none;
    // a fire pot goblin killed by fire: his pots go off at his feet
    if (ARCHETYPES[b.arch[i]].lob && (b.burn[i] > 0 || b.lastEl[i] === EL.fire)) burstPot(w, b.burnSrc[i], b.x[i], b.y[i], JOBS.potsBurst, JOBS.potsHarm);
    // Pyre (survive): an enemy you set burning goes up in a fire burst when it dies. It burns allies too.
    const src = b.burnSrc[i];
    if (b.burn[i] > 0 && src >= 0 && src < MAX_SEATS && stackOf(w, src, PU.pyre)) {
      setHitKind(HIT_KIND.burst);
      disc(w, stored(PYRE_ELS, 0, 0, 0, EL.fire), src, b.x[i], b.y[i], PYRE_RADIUS, 1, i);
      burstEvent(w, src, b.x[i], b.y[i], PYRE_RADIUS, EL.fire);
    }
  }
}

/** Pyre's burst: two Fire runes' worth, on everyone within reach. */
const PYRE_ELS = new Uint8Array(N_EL);
PYRE_ELS[EL.fire - 1] = 2;
const PYRE_RADIUS = 1.8;
