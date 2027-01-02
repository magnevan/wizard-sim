/**
 * One fixed step: step(world, inputs) advances the world by DT. It is the whole game as far as
 * netcode is concerned: same world + same inputs => same world, on every machine.
 *
 * In a moment (moment.ts) none of it runs: the world stands still, as it does in part of the steps under the Stillness (weather.ts). Else, in order: cheats (cheats.ts) -> the mode's presses -> seats (runes, queue, casts and channels; walking intent) -> the mode's
 * director (its encounter) -> nav -> enemies -> movement -> missiles -> floating lights -> zones -> structures -> surfaces -> weather ->
 * guards -> statuses -> collisions -> health -> deaths -> Doubles -> the mode's late checks (mode.ts) -> cheats that stay on.
 */
import { noteUsed } from './used';
import { blinkSlowed, callingSky, canAct, tickSeat } from './cast';
import { holdCheats, takeCheats } from './cheats';
import { BODY, CASTING, KNOCK_DECAY } from './config';
import { TAP, steppingIn } from './hands';
import { collide, fixedBody, tickHealth } from './body-ticks';
import { onIce, tickSurfaces } from './surfaces';
import { tickMissiles } from './missiles';
import { tickLights } from './lights';
import { tickZones } from './zones';
import { throughStillness } from './weather';
import { tickWeather } from './weather-acts';
import { workAdd } from './work';
import { tickDeaths, tickEnemies } from './enemies';
import { dropOrphans } from './enemy-magic';
import { tickDirector } from './director';
import { tickNav } from './nav';
import { hasteOf, tickStructures } from './structures';
import { tiredWalk } from './tired';
import { carried, tickRafts } from './rafts';
import { holdInWater, wadePace } from './wade';
import { holdAtWall, noteBegan } from './walls';
import { HIT_KIND, chillSlowOf, setHitKind, tickStatuses } from './hit';
import { sureFooted, tickGuards, walkMult } from './guards';
import { BTN, type PlayerInput } from './input';
import { tickMoment, unmuted } from './moment';
import { possessed } from './possess';
import { DT, KIND, MAX_SEATS, PHASE, isRival, joinSeat, type World } from './world';
import { giveUpSeat, tickRivals } from './rivals';

export { elementId, elementName } from './elements';

/** One tick of seat i's walk. */
function walk(w: World, i: number, inp: PlayerInput): void {
  const b = w.bodies, s = w.seats;
  // Toward the stick, slowed by chill, by casting, and not at all while stunned, frozen or down.
  let mx = inp.moveX / 127, my = inp.moveY / 127;
  const m = Math.sqrt(mx * mx + my * my);
  if (m > 1) { mx /= m; my /= m; }
  let speed = BODY.walkSpeed * BODY.pace * (1 - chillSlowOf(b.chill[i])) * (blinkSlowed(w, i) ? CASTING.blinkLockPace : hasteOf(w, i)) * walkMult(w, i) * tiredWalk(w, i) * wadePace(w, i); // carrying a guard or weapon, blocking, the Bulwark, a held Special
  const ph = s.phase[i];
  if (ph === PHASE.channel || ph === PHASE.charge || s.handT[i] > TAP || s.chargeT[i] > 0) speed *= BODY.castWalk; // a Heavy charges like a spell
  if (!canAct(w, i) || b.heldBy[i] >= 0 || b.root[i] > 0 || possessed(w, i) || callingSky(w, i)) speed = 0; // held by a grabber or pinned: you can still cast, not walk
  if (s.hopT[i] > 0 || steppingIn(w, i)) { speed = 0; b.vx[i] = b.vy[i] = 0; } // a hop goes where it goes: walking can't cancel it
  const grip = BODY.friction; // nobody slips on ice (sliding isn't a helpful mechanic)
  b.vx[i] += (mx * speed - b.vx[i]) * grip;
  b.vy[i] += (my * speed - b.vy[i]) * grip;
}

export function step(w: World, given: readonly PlayerInput[]): void {
  w.events.length = 0;
  setHitKind(HIT_KIND.other); // module state isn't in the snapshot: a hit that names no kind must not see last tick's
  const b = w.bodies, s = w.seats, mode = w.mode;
  const asked = takeCheats(w, given);
  if (tickMoment(w, asked)) return;
  const slowed = throughStillness(w, asked);
  if (!slowed) return;
  const inputs = unmuted(w, slowed);
  mode.press?.(w, inputs);

  for (let i = 0; i < MAX_SEATS; i++) {
    const given = inputs[i];
    if (!given) continue;
    const inp = mode.hands?.(w, i, given) ?? given;
    if (!s.active[i] && inp.buttons & BTN.join) { if (isRival(w, i)) giveUpSeat(w, i); joinSeat(w, i); }
    if (!s.active[i] || b.kind[i] !== KIND.wizard) continue;
    tickSeat(w, i, inp);

    walk(w, i, inp);
  }
  tickRivals(w, (i, inp) => walk(w, i, inp));

  tickDirector(w);
  mode.director(w);
  tickNav(w);
  tickEnemies(w);

  tickRafts(w);
  workAdd('move bodies', b.kind.length);
  noteBegan(w);
  // Everyone moves: own velocity plus knockback (which decays). Frozen bodies are held in place.
  for (let i = 0; i < b.kind.length; i++) {
    if (b.kind[i] === KIND.none) continue;
    // Stop a fallen wizard immediately, even without fresh input. Hits still move them via knockback.
    if (b.kind[i] === KIND.wizard && (b.down[i] || b.downed[i])) b.vx[i] = b.vy[i] = 0;
    const rooted = fixedBody(w, i); // dummies, brambles and vine knots
    if (w.rafts && !rooted) { const [x, y] = carried(w, i); if (x || y) { const ox = b.x[i], oy = b.y[i]; b.x[i] += x * DT; b.y[i] += y * DT; holdInWater(w, i, ox, oy); } }
    if (b.frozen[i]) { b.kx[i] = b.ky[i] = 0; continue; }
    const pinned = b.root[i] > 0; // pinned by the spear's javelin: no walking, but blows still move it
    if (!rooted) { const ox = b.x[i], oy = b.y[i]; b.x[i] += ((pinned ? 0 : b.vx[i]) + b.kx[i]) * DT; b.y[i] += ((pinned ? 0 : b.vy[i]) + b.ky[i]) * DT; holdAtWall(w, i, ox, oy); holdInWater(w, i, ox, oy); }
    const decay = onIce(w, i) && sureFooted(w, i) ? 0.985 : KNOCK_DECAY; // only the Rime kite skates on ice (its Ice slide)
    b.kx[i] *= decay; b.ky[i] *= decay;
    if (Math.abs(b.kx[i]) < 1e-3) b.kx[i] = 0;
    if (Math.abs(b.ky[i]) < 1e-3) b.ky[i] = 0;
  }

  tickMissiles(w);
  tickLights(w);
  tickZones(w);
  tickStructures(w);
  tickSurfaces(w);
  tickWeather(w);
  tickGuards(w);
  tickStatuses(w);
  collide(w);
  tickHealth(w);
  tickDeaths(w);
  if (w.magic) dropOrphans(w);
  mode.late?.(w); // last, so a mode's checks see every event of the tick
  noteUsed(w);
  holdCheats(w);
  w.clock[0]++;
}
