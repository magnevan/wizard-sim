/**
 * What the big things along the opening's second half sound like: the quarry's hammer, the haul road's wagons, the lighthouse's
 * source running wild and its bolts, the court's loose ring and its portals, and each wizard's letter. Pure: it reads the sim's state against what the last shown step saw,
 * as the director's own watchers do, so a change made inside a replay is heard at the next shown step and nothing sounds twice.
 * No wall muffles them: they stand in or against rock of their own (the source in its tower, a wagon on the cliff).
 * why: design/2026-12-24-sounds-of-the-second-half
 */
import { BAY, BS_BEND, CF, FIGHT, ICE, ICE_PHASE, IS, LAMP_PHASE, MAIN_PHASE, MAX_WALLS, STORM_EDGES, LAMP, LOOSE, LS, QS, QUARRY, RIFT, RING_PHASE, RS, T, WAGON, WAGON_PHASE, beating, bySlab, courtHush, lampAt, lampWild, harborPhase, inlandAt, isEnemyGlass, isHarbor, lampPhase, lanternAt, lanternFor, mainGateAt, mainPhase, onRing, ringPhase, wagonOf, waveCrest, waveEvery, waveReach, westLamps, WAVE, WAVE_GO, byStore, edgeOn, type World } from '@wizard-sim/sim';
import { composeBolt, composeBoltWarning, composeCrystalFalter, composeCrystalFlash, composeDoorsShut, composeGateOpen, composeLampOut, composePaneHit, composePaneUp, composeRingClang, composeSoldiers, composeWave, composeCrystalWild, composeHammerBlow, composeHammerRise, composeLetterLift, composeLetterOpen, composePortalRip, composePortalSnap, composeRingGrind, composeRingLand, composeWagonCrash, composeWagonHeave, composeWagonRoll, type Plan } from './recipes';
import { LETTER } from '../letter-beats';
import type { Listener, Rand } from './variation';

/** One sound to play once. `aimed`: the body it warns, where it is a warning. */
export interface Beat { x: number; y: number; make: () => Plan; aimed?: number; /** Whose it is, where it is one wizard's own: quieter for the rest. */ seat?: number; gain?: number; /** It is the sound of a blow that has one already: the landings within this many u are left out. */ over?: number }
/** One that lasts as long as the state says so. */
export interface Hum { id: string; x: number; y: number; gain: number; plan: () => Plan }

/** u from you past which a hum isn't worth one of the few sustained sounds. */
const HEARD = 45;
/** s that the ring's landing rings before the silence takes it. */
const RINGS = 0.4;
/** Ticks after a blow at which the hammer's head starts up. */
const LIFTS = T(QUARRY.beat - QUARRY.rises - QUARRY.falls);

/** Ticks into the store's calm at which its doors' sound starts, so that they meet in it as they do in the picture. */
const DOORS = T(BAY.doors.waits + BAY.doors.swings - 0.75);
/** Ticks into the wide portal's hauling at which the soldiers' boots are heard. */
const BOOTS = T(1.1);
/** What one blow takes out of an enemy's pane, at the least: a beam that drains it a little each tick is no blow. */
const KNOCK = 0.9;

/** Which wave has last come over the nearest bit of the quay or the rock to (x, y), counted on from the first, and where that is; null where no wave runs. */
function wash(w: World, x: number, y: number): { n: number; x: number; y: number } | null {
  if (!isHarbor(w) || waveReach(w) <= 1) return null;
  let edge = 0, far = Infinity;
  for (const id in STORM_EDGES) { const at = edgeOn(w, STORM_EDGES[id]) ? inlandAt(w, x, y, STORM_EDGES[id]) : null; if (at && at.in < far) { far = at.in; edge = at.edge; } }
  if (far === Infinity) return null;
  const apart = (WAVE.pace * waveEvery()) / T(1);
  return { n: Math.floor(w.ice!.state[IS.waves] + (waveCrest(w) - edge) / apart), x: x - WAVE_GO[0] * far, y: y - WAVE_GO[1] * far };
}

/** Is the breath of silence on, once the ring's landing has been heard? */
export const hushed = (w: World): boolean => courtHush(w) && w.ring!.state[RS.t] >= T(RINGS);

export class SetPieces {
  /** What the last shown step saw; null before the first, when nothing has changed yet. */
  private was: { beat: number; bolts: number; aim: number; next: number; falter: number; ring: number; wagons: number[]; rifts: number[]; wide: boolean; lit: number[]; lamp: number; steps: number; gate: number; doors: number; out: number; boots: number; wave: number; panes: number[] } | null = null;

  /** The tick the last wave was heard: walking along the edge doesn't bring the next one early. */
  private washed = -Infinity;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.washed = -Infinity; }

  /** After each shown step: what has just happened. `me`: the wizard whose ears these are, for what is all along a shore. */
  step(w: World, me = 0): Beat[] {
    const q = w.quarry?.state, l = w.lamp?.state, r = this.rand, out: Beat[] = [];
    const c = w.court?.state, sea = me >= 0 ? wash(w, w.bodies.x[me], w.bodies.y[me]) : null, panes: number[] = [];
    if (w.magic) for (let k = 0; k < MAX_WALLS; k++) panes.push(isEnemyGlass(w, k) ? w.walls.hp[k] : 0);
    const now = {
      lamp: lampPhase(w), steps: w.ring ? w.ring.state[RS.steps] : 0, gate: mainPhase(w), out: w.bend && !w.bend.state[BS_BEND.back] ? w.bend.state[BS_BEND.out] : Infinity, panes,
      // (hauled shut by hand they have met already)
      doors: harborPhase(w) === ICE_PHASE.store && w.ice!.state[IS.haul] < T(ICE.haul) ? w.ice!.state[IS.since] : -1,
      boots: c && c[CF.phase] === FIGHT.widens ? c[CF.t] : -1, wave: sea ? sea.n : Infinity,
      beat: q ? q[QS.beat] : 0, bolts: l ? l[LS.bolts] : 0, falter: l ? l[LS.falter] : 0, ring: ringPhase(w),
      // (it is aimed at somebody for the last moment before it falls)
      aim: l && l[LS.next] <= T(LAMP.picks) ? l[LS.aim] : 0, next: l ? l[LS.next] : 0,
      rifts: w.magic ? [...w.magic.st] : [], wide: !!w.court && w.court.state[CF.phase] !== FIGHT.near,
      lit: w.home ? Array.from(w.seats.active, (_, s) => lanternFor(w, s)) : [],
      wagons: w.wagons ? WAGON.at.map((_, k) => wagonOf(w, k).phase) : [],
    };
    const was = this.was;
    this.was = now;
    if (!was) return out;
    // the count goes back to nothing only as the head comes down (a fight begun again puts it to where the head lifts)
    if (q && now.beat < LIFTS && was.beat > LIFTS && q[QS.blows] > 0 && !q[QS.mend] && beating(w)) { const [x, y] = bySlab(w, [0, 0]); out.push({ x, y, make: () => composeHammerBlow(r) }); }
    if (l && lampWild(w)) {
      const [lx, ly] = lampAt(w), b = w.bodies, i = l[LS.aim] - 1;
      // (somebody else may be picked as it was about to fall, and the wait starts over)
      if (now.aim && (now.aim !== was.aim || now.next > was.next)) out.push({ x: b.x[i], y: b.y[i], make: () => composeBoltWarning(), aimed: i });
      if (now.bolts > was.bolts) { const how = l[LS.threw] ? 'wet' : l[LS.struck] ? 'dry' : 'sea'; out.push({ x: w.lamp!.at[0], y: w.lamp!.at[1], make: () => composeBolt(how, r) }); }
      if (now.falter > 0 && !was.falter) out.push({ x: lx, y: ly, make: () => composeCrystalFalter() });
    }
    if (now.lamp === LAMP_PHASE.flash && was.lamp === LAMP_PHASE.wild) { const [x, y] = lampAt(w); out.push({ x, y, make: composeCrystalFlash }); }
    if (now.gate === MAIN_PHASE.push && was.gate !== MAIN_PHASE.push) { const [x, y] = mainGateAt(w.def); out.push({ x, y, make: composeGateOpen }); }
    if (was.doors >= 0 && was.doors < DOORS && now.doors >= DOORS) { const [x, y] = byStore(w, BAY.door); out.push({ x, y, make: composeDoorsShut }); }
    if (now.out > was.out && now.out < Infinity) { const at = westLamps(w.def)[now.out - 1]; if (at) out.push({ x: at[0], y: at[1], make: () => composeLampOut(r) }); }
    if (sea && now.wave > was.wave && w.clock[0] - this.washed > waveEvery() / 2) { this.washed = w.clock[0]; out.push({ x: sea.x, y: sea.y, make: () => composeWave(r) }); }
    if (was.boots >= 0 && was.boots < BOOTS && now.boots >= BOOTS) { const i = c![CF.friends] - 1; if (i >= 0) out.push({ x: w.bodies.x[i], y: w.bodies.y[i], make: composeSoldiers }); }
    now.panes.forEach((hp, k) => {
      const had = was.panes[k] ?? 0, a = w.walls, at = { x: (a.x1[k] + a.x2[k]) / 2, y: (a.y1[k] + a.y2[k]) / 2 };
      if (hp && !had) out.push({ ...at, make: composePaneUp });
      else if (hp && had - hp >= KNOCK) out.push({ ...at, make: () => composePaneHit(r) });
    });
    now.wagons.forEach((p, k) => {
      if (p === was.wagons[k]) return;
      const g = wagonOf(w, k);
      if (p === WAGON_PHASE.heave) out.push({ x: g.x - WAGON.behind, y: g.y, make: () => composeWagonHeave(r) });
      else if (p === WAGON_PHASE.wreck) out.push({ x: g.x + WAGON.long, y: g.y, make: () => composeWagonCrash(r) });
    });
    if (now.steps > was.steps) { const [x, y] = onRing(w, 0, LOOSE.foot), last = now.ring !== RING_PHASE.hangs; out.push({ x, y, over: 8, make: () => composeRingClang(now.steps, last) }); }
    if (now.ring === RING_PHASE.rises && was.ring === RING_PHASE.hangs) { const [x, y] = onRing(w, 0, LOOSE.foot); out.push({ x, y, make: () => composeRingLand() }); }
    if (w.magic) {
      const m = w.magic;
      // (they see it from across the court)
      if (now.wide && !was.wide) out.push({ x: m.x[1], y: m.y[1], gain: 1.7, make: () => composePortalRip() });
      // the last one to go is the loudest
      now.rifts.forEach((st, k) => { if (st === RIFT.shut && was.rifts[k] !== RIFT.shut) out.push({ x: m.x[k], y: m.y[k], gain: now.rifts.some((o) => o === RIFT.open || o === RIFT.hauling) ? 0.55 : 1, make: () => composePortalSnap(r) }); });
    }
    now.lit.forEach((lit, s) => {
      const before = was.lit[s] ?? -1, at = lanternAt(w, s);
      // (put away while its wizard is off elsewhere)
      if (lit < LETTER.lifts || before < 0 || before >= LETTER.breaks || !w.seats.active[s] || !at || Math.hypot(w.bodies.x[s] - at[0], w.bodies.y[s] - at[1]) > LETTER.away) return;
      if (before < LETTER.lifts) out.push({ x: at[0], y: at[1], seat: s, make: () => composeLetterLift() });
      else if (lit >= LETTER.breaks) out.push({ x: at[0], y: at[1], seat: s, make: () => composeLetterOpen() });
    });
    return out;
  }

  /** What should be sounding now. */
  hums(w: World, l: Listener): Hum[] {
    const out: Hum[] = [];
    const add = (id: string, x: number, y: number, gain: number, plan: () => Plan): void => { if (Math.min(Math.hypot(x - l.cx, y - l.cy), Math.hypot(x - l.earX, y - l.earY)) <= HEARD) out.push({ id, x, y, gain, plan }); };
    if (w.quarry && beating(w) && w.quarry.state[QS.beat] >= LIFTS) add('hammer|rise', ...bySlab(w, [0, 0]), 1, composeHammerRise);
    if (w.lamp && lampWild(w) && !w.lamp.state[LS.falter]) add('crystal|wild', ...lampAt(w), 1, () => composeCrystalWild(this.rand));
    if (w.wagons) for (let k = 0; k < WAGON.at.length; k++) {
      const g = wagonOf(w, k);
      // its wheels are as loud as it is fast, and the two don't sound alike
      if (g.phase === WAGON_PHASE.roll) add(`wagon:${k}|roll`, g.x, g.y, 0.3 + 0.7 * Math.min(1, g.speed / WAGON.most), () => composeWagonRoll(k, this.rand));
    }
    if (ringPhase(w) === RING_PHASE.hangs && w.ring!.state[RS.laid]) add('ring|grind', ...onRing(w, 0, LOOSE.foot), 1, () => composeRingGrind(this.rand));
    return out;
  }
}
