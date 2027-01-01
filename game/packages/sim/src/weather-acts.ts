/**
 * What each weather (weather.ts) does to the bodies under it, step by step: rain soaks and puts out, a drought dries and passes fire
 * on, hail hurts, a bloom heals and a clear sky wears magic down; bolts and rocks come down one by one. The Stillness is in weather.ts
 * and a fog in veil.ts, where what they change is read.
 * why: design/2026-12-30-weather-over-the-fight
 */
import { underRoof } from './indoors';
import { ARCHETYPES, standsBy } from './archetypes';
import { compile } from './compile';
import { CELL, COMBAT, DAMAGE, STATUS, T, WEATHER } from './config';
import { EL, N_EL, elementName, payloadCounts, queueFromCounts } from './elements';
import { isTear } from './enemy-magic';
import { friendShare } from './friendly';
import { len } from './geom';
import { taken, unburnable, RES } from './guards';
import { disruptDevices, disruptSeat } from './held';
import { HIT_KIND, addSoak, ignite, onlyEarth, setHitKind, soakOf } from './hit';
import { hit, hitOpts, spellPayload, type Payload } from './payload';
import { possessed } from './possess';
import { nextFloat } from './rng';
import { cosTurns, sinTurns } from './trig';
import { lurks } from './trip';
import { answerTo, lets, wardsOn } from './wards';
import { anySky, endSky, grow, over, runesAt, skyReach, skyRunes } from './weather';
import { workAdd } from './work';
import { EV, FALL, KIND, MAX_FALLS, MAX_SEATS, MAX_SKIES, SURF, WARD, alive, fightsBeside, normalHp, wearPlace, type World } from './world';

/** Is body i one that weather touches: a wizard, a soldier who fights beside them, a dummy, or an enemy who has noticed somebody? */
export function underSky(w: World, i: number): boolean {
  const b = w.bodies, k = b.kind[i];
  if (!alive(w, i) || possessed(w, i)) return false;
  if (k === KIND.ally) return fightsBeside(w, i);
  if (k !== KIND.enemy) return true;
  if (b.hp[i] <= 0 || isTear(w, i) || onlyEarth(w, i) || standsBy(b.arch[i]) || lurks(w, i)) return false;
  return !w.mode.enemies?.restAt?.(w, i) || (b.lastHit[i] > 0 && w.clock[0] - b.lastHit[i] < T(5));
}

/** Whose weather of element `id` is over body i: the one with the most runes in it; -1 for none. */
function whose(w: World, i: number, id: number): number {
  let best = -1, most = 0;
  for (let k = 0; k < MAX_SKIES; k++) {
    const by = w.weather.owner[k], r = skyRunes(w, k, id);
    if (r > most && len(w.bodies.x[i] - w.bodies.x[by], w.bodies.y[i] - w.bodies.y[by]) <= skyReach(w, k)) { most = r; best = by; }
  }
  return best;
}

// ---- What each does ----------------------------------------------------------------------------------

const ICE = spellPayload(compile(['ice'], 'place')), LIFE = spellPayload(compile(['life'], 'place')), BOLT = spellPayload(compile(['lightning'], 'place'));

export function tickWeather(w: World): void {
  const y = w.weather, b = w.bodies, n = b.kind.length;
  tickFalls(w);
  if (!anySky(w)) { y.due.fill(0); return; }
  for (let k = 0; k < MAX_SKIES; k++) {
    const by = y.owner[k];
    if (by < 0) continue;
    if (!w.seats.active[by] || b.kind[by] !== KIND.wizard || underRoof(w)) endSky(w, k);
    else if (!skyRunes(w, k, EL.cold) && --y.left[k] <= 0) endSky(w, k);
  }
  workAdd('weather bodies', n * MAX_SKIES);
  const beat = w.clock[0] % 30 === 0, inIt: number[] = [];
  let dries = false;
  for (let i = 0; i < n; i++) {
    if (b.kind[i] === KIND.none || !underSky(w, i)) continue;
    inIt.push(i);
    const rain = over(w, i, EL.water), sun = over(w, i, EL.fire);
    if (rain) rainOn(w, i, grow(WEATHER.rain, rain));
    if (sun) { dries = true; if (b.wet[i]) { b.soak[i] = Math.min(1, Math.max(0, soakOf(w, i) - WEATHER.dries / 60)); if (!b.soak[i]) b.wet[i] = 0; } }
    if (!beat) continue;
    const ice = over(w, i, EL.ice), life = over(w, i, EL.life), clear = over(w, i, EL.arcane);
    if (ice) hailOn(w, i, grow(WEATHER.hail, ice) / 2);
    if (life) hit(w, i, LIFE, hitOpts(LIFE, whose(w, i, EL.life), (grow(WEATHER.bloom, life) * normalHp(w, i)) / 2 / COMBAT.healPerLife));
    if (clear) disruptSeat(w, i, grow(WEATHER.clear, clear) / 2);
  }
  if (dries) spreadFire(w, inIt);
  if (beat) for (let k = 0; k < MAX_SKIES; k++) if (skyRunes(w, k, EL.arcane)) disruptDevices(w, -1, b.x[y.owner[k]], b.y[y.owner[k]], skyReach(w, k), grow(WEATHER.clear, skyRunes(w, k, EL.arcane)) / 2);
  wetFloor(w);
  drop(w, FALL.bolt, inIt); drop(w, FALL.rock, inIt);
}

/** Rain brings body i towards being `soaked` (0 to 1), less a ward's share, and eats at the fire on it. It never freezes anybody by itself. */
function rainOn(w: World, i: number, soaked: number): void {
  const b = w.bodies, at = soaked * lets(answerTo(w, wearPlace(w, i) >= 0 ? wardsOn(w, i, WARD.ward) : [], EL.water)), now = soakOf(w, i);
  if (b.burn[i] && !b.scald[i]) { b.burnPool[i] *= 1 - (WEATHER.dampens * at) / 60; if (b.burnPool[i] < 0.5) b.burn[i] = 0; return; } // (as with a spray: whoever burns is put out first)
  if (now >= at) return;
  if (!b.wet[i]) addSoak(w, i, 1e-6);
  if (b.wet[i]) b.soak[i] = Math.min(at, now + at / (WEATHER.soaks * 60) + STATUS.soakDecay / 60); // (and what dries off meanwhile)
}

/** Fire on the floor goes out sooner in the rain. */
function wetFloor(w: World): void {
  if (w.clock[0] % 10 || !w.live.n) return;
  const b = w.bodies, d = w.dims;
  const rains: { x: number; y: number; r: number; n: number }[] = [];
  for (let k = 0; k < MAX_SKIES; k++) { const n = skyRunes(w, k, EL.water), by = w.weather.owner[k]; if (n > 0) rains.push({ x: b.x[by], y: b.y[by], r: skyReach(w, k), n }); }
  if (!rains.length) return;
  workAdd('weather floor', w.live.n);
  for (let q = 0; q < w.live.n; q++) {
    const c = w.live.cells[q];
    if (w.surf.kind[c] !== SURF.fire) continue;
    const x = ((c % d.gw) + 0.5) * CELL - d.w / 2, y = (Math.floor(c / d.gw) + 0.5) * CELL - d.h / 2;
    let n = 0;
    for (const s of rains) if (len(x - s.x, y - s.y) <= s.r) n += s.n;
    if (n) w.surf.life[c] = Math.max(1, w.surf.life[c] - Math.round(10 * (WEATHER.floorOut - 1) * grow(WEATHER.rain, n)));
  }
}

/** Hail strikes body i for `dmg`: plain damage, which wards meet as any Ice. It leaves no chill, breaks no freeze and puts out no fire. */
function hailOn(w: World, i: number, dmg: number): void {
  const b = w.bodies, chill = b.chill[i], burn = b.burn[i], wet = b.wet[i], soak = b.soak[i], src = whose(w, i, EL.ice);
  b.wet[i] = 0;
  setHitKind(HIT_KIND.other);
  hit(w, i, ICE, { ...hitOpts(ICE, src, dmg / DAMAGE.ice), shatter: false });
  b.chill[i] = chill; b.burn[i] = burn; b.wet[i] = wet; b.soak[i] = soak;
}

/** In a drought a burning body passes part of its fire to whoever it touches: once to each body until that one has burned out, and fire that jumped never jumps again. */
function spreadFire(w: World, inIt: readonly number[]): void {
  const b = w.bodies, y = w.weather, lit = inIt.filter((i) => { if (!b.burn[i]) y.jumped[i] = 0; return b.burn[i] > 0 && !b.scald[i] && !y.jumped[i] && b.burnPool[i] > 0; });
  workAdd('drought pairs', lit.length * inIt.length);
  for (const i of lit) {
    const share = grow(WEATHER.drought, over(w, i, EL.fire));
    for (const t of inIt) {
      if (t === i || b.burn[t] || b.wet[t] || b.frozen[t] || len(b.x[t] - b.x[i], b.y[t] - b.y[i]) > b.r[t] + b.r[i] + WEATHER.touch) continue;
      if ((b.kind[t] === KIND.enemy && ARCHETYPES[b.arch[t]].burnImmune) || (t < MAX_SEATS && w.seats.guard[t] && unburnable(w, t))) continue;
      const got = b.burnPool[i] * share * friendShare(w, b.burnSrc[i], t).damage * taken(w, t, RES.fire);
      if (got <= 0) continue;
      ignite(w, t, got, b.burnSrc[i]); y.jumped[t] = 1;
      w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.fireJumps, who: t, src: b.burnSrc[i], x: b.x[t], y: b.y[t], x2: b.x[i], y2: b.y[i], look: EL.fire });
    }
  }
}

// ---- Bolts and rocks ----------------------------------------------------------------------------------

const kindOf = (fall: number) => (fall === FALL.bolt ? { el: EL.lightning, rate: WEATHER.storm, ahead: WEATHER.bolt.ahead } : { el: EL.earth, rate: WEATHER.rocks, ahead: WEATHER.rock.ahead });

/**
 * The next bolts or rocks set out. They come one by one at no fixed place: one in (1 + atRandom) is meant for a body, where it stands
 * now, and the others fall anywhere within WEATHER.spread of somebody in the fight. Each that is seen hurts where it lands.
 */
function drop(w: World, fall: number, inIt: readonly number[]): void {
  const y = w.weather, b = w.bodies, { el, rate, ahead } = kindOf(fall), at: number[] = [];
  let all = 0;
  for (let k = 0; k < MAX_SKIES; k++) { at[k] = skyRunes(w, k, el); all += at[k]; }
  if (!all) { y.due[fall - 1] = 0; return; }
  y.due[fall - 1] += (grow(rate, all) * (1 + WEATHER.atRandom)) / 60;
  while (y.due[fall - 1] >= 1) {
    y.due[fall - 1]--;
    let pick = nextFloat(w.rng) * all, k = 0;
    while (k < MAX_SKIES - 1 && (pick -= at[k]) >= 0) k++;
    const by = y.owner[k], here = inIt.filter((i) => len(b.x[i] - b.x[by], b.y[i] - b.y[by]) <= skyReach(w, k));
    if (by < 0 || !here.length) continue;
    const meant = nextFloat(w.rng) * (1 + WEATHER.atRandom) < 1, i = drawn(w, here, meant && fall === FALL.bolt);
    const turn = nextFloat(w.rng), far = meant ? 0 : WEATHER.spread * Math.sqrt(nextFloat(w.rng)), slot = y.fall.indexOf(FALL.none);
    if (slot < 0) return;
    y.fall[slot] = fall; y.fallT[slot] = T(ahead); y.fallBy[slot] = by; y.fallX[slot] = b.x[i] + cosTurns(turn) * far; y.fallY[slot] = b.y[i] + sinTurns(turn) * far;
    // a rock carries its share of the other runes
    const earth = runesAt(w, k, EL.earth);
    for (let id = 1; id <= N_EL; id++) {
      const n = runesAt(w, k, id);
      y.fallEls[slot * N_EL + id - 1] = fall === FALL.bolt || id === EL.arcane ? (id === el ? 1 : 0) : id === el ? Math.max(1, Math.round(n / earth)) : n > 0.05 ? Math.max(1, Math.round(n / earth)) : 0;
    }
  }
}

/** Somebody of `here`: any of them alike, or, for a bolt that is drawn (`by`), the wet and the big more likely. */
function drawn(w: World, here: readonly number[], by: boolean): number {
  const b = w.bodies, weight = (i: number): number => (by ? 1 + WEATHER.bolt.wet * soakOf(w, i) + (b.kind[i] === KIND.enemy && ARCHETYPES[b.arch[i]].heavy ? WEATHER.bolt.tall : 0) : 1);
  let pick = nextFloat(w.rng) * here.reduce((n, i) => n + weight(i), 0);
  for (const i of here) if ((pick -= weight(i)) < 0) return i;
  return here[here.length - 1];
}

/** What the thing in slot q hits with, and how hard: its damage shared over its runes, a healing stone's health counted as that. */
function falls(w: World, q: number): { p: Payload; scale: number; r: number } {
  const y = w.weather, bolt = y.fall[q] === FALL.bolt;
  if (bolt) return { p: BOLT, scale: WEATHER.bolt.damage / DAMAGE.lightning, r: WEATHER.bolt.r };
  const queue = queueFromCounts(y.fallEls, q), counts = payloadCounts(queue), p: Payload = { ...spellPayload(compile(queue, 'force')), counts, at: 0 };
  let sum = 0;
  for (let id = 1; id <= N_EL; id++) sum += counts[id - 1] * (id === EL.life ? COMBAT.healPerLife : DAMAGE[elementName(id)]);
  return { p, scale: WEATHER.rock.damage / Math.max(1, sum), r: WEATHER.rock.r };
}
/** How wide the thing in slot q lands, u, and the share of its way it has come. */
export const fallOf = (w: World, q: number): { r: number; t: number } => (w.weather.fall[q] === FALL.bolt ? { r: WEATHER.bolt.r, t: 1 - w.weather.fallT[q] / T(WEATHER.bolt.ahead) } : { r: WEATHER.rock.r, t: 1 - w.weather.fallT[q] / T(WEATHER.rock.ahead) });

function tickFalls(w: World): void {
  const y = w.weather, b = w.bodies;
  for (let q = 0; q < MAX_FALLS; q++) {
    if (!y.fall[q] || --y.fallT[q] > 0) continue;
    const { p, scale, r } = falls(w, q), x = y.fallX[q], z = y.fallY[q], by = y.fallBy[q], bolt = y.fall[q] === FALL.bolt;
    y.fall[q] = FALL.none;
    w.events.push({ tick: w.clock[0], kind: 'note', ev: bolt ? EV.skyBolt : EV.skyRock, who: by, x, y: z, amount: r, look: p.look });
    setHitKind(bolt ? HIT_KIND.arc : HIT_KIND.missile);
    for (let i = 0; i < b.kind.length; i++) {
      const dx = b.x[i] - x, dy = b.y[i] - z, d = len(dx, dy);
      if (b.kind[i] === KIND.none || d > r + b.r[i] || !underSky(w, i)) continue;
      hit(w, i, p, d > 1e-6 ? hitOpts(p, by, scale, dx / d, dy / d) : hitOpts(p, by, scale));
    }
    setHitKind(HIT_KIND.other);
  }
}
