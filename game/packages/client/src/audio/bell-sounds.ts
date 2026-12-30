/**
 * The old chain and the troll of "The supper bell" as they are heard, in its last fight and all over its land (sim bell.ts, bell-land.ts): a log on a link, slowly by a wizard, quickly by a goblin, and dully through a wrapping, or a dead watchman's sword on it;
 * the troll as it hears one, draws back, strikes and eats; the Cook's gate and tower; his stew; and the lids he and his goblins run about under.
 * The troll's steps are with the other heavy ones' (enemy-voices.ts). Pure, like the set pieces: it reads the sim's state against the last shown step. why: design/2026-12-29-the-land-stories-are-heard
 */
import { BELL, BELL_LINK, EV, MAX_SEATS, RUSHES, TROLL, archesNow, bellPlace, bellSite, cookNow, rushNow, sitSwat, splashesNow, towerNow, trollNow, type TrollNow, type World } from '@wizard-sim/sim';
import { calledFrom } from './bell-land-sounds';
import { composeBellRags, composeChainKnock, composeCookSwings, composeGateRammed, composeGlassDome, composeLids, composePaneBurst, composePotBurst, composeQuilt, composeStew, composeTower, composeTroll } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

/** s at least between two lids that fly off, and u from where a blow or a throw will land that it is a warning to you. */
const LIDS_APART = 0.12, AIMED = 4;

interface Seen { arches: { ago: number; by: number }[]; troll: TrollNow | null; sits: number; stew: ReturnType<typeof splashesNow>; swings: number; rush: number; glass: boolean[] }

/** The wizard nearest to (x, y), if any is as near as that. */
function nearestTo(w: World, x: number, y: number, near = AIMED): number | undefined {
  let best: number | undefined;
  for (let s = 0; s < MAX_SEATS; s++) { const d = Math.hypot(w.bodies.x[s] - x, w.bodies.y[s] - y); if (w.seats.active[s] && !w.bodies.downed[s] && d < near) { near = d; best = s; } }
  return best;
}

export class BellSounds {
  private was: Seen | null = null;
  private lids = 0;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.lids = 0; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    // (the numbers of these notes are other stories' too)
    if (!w.bell) { this.was = null; return []; }
    const r = this.rand, b = w.bodies, site = bellSite(w), out: Beat[] = [], was = this.was, cook = cookNow(w), tower = towerNow(w, site);
    const now: Seen = {
      arches: archesNow(w, site).map((a) => ({ ago: a.struck, by: a.by })), troll: trollNow(w), rush: rushNow(w)?.does ?? -1,
      sits: sitSwat(w), stew: splashesNow(w), swings: cook?.move === 'swing' ? cook.t : -1, glass: tower.legs.map((l) => l.up && l.glass > 0),
    };
    this.lids -= dt;
    this.was = now;
    for (const e of w.events) {
      if (e.kind !== 'note') continue;
      const { x, y } = e;
      if (e.ev === EV.bellStrip) out.push({ x, y, make: () => (bellPlace(w) === 'quilt' ? composeQuilt('off', r) : composeBellRags(r)) });
      else if (e.ev === EV.bellGateHit) out.push({ x, y, make: () => composeGateRammed('holds', r) });
      else if (e.ev === EV.bellGateFalls) out.push({ x, y, make: () => composeGateRammed('breaks', r) });
      // (at the storehouse it is the wall that takes them)
      else if (e.ev === EV.trollHits) out.push({ x, y, group: 'attack', make: now.troll?.does === TROLL.store ? () => composeGateRammed('holds', r) : () => composeTroll('fists', r) });
      else if (e.ev === EV.trollSulks) out.push({ x, y, make: () => composeTroll('sulks', r) });
      else if (e.ev === EV.trollEats) out.push({ x, y, make: () => composeTroll('eats', r) });
      // (once, also where a shaman's shivers take it off every leg)
      else if (e.ev === EV.bellGlass && w.events.find((q) => q.kind === 'note' && q.ev === EV.bellGlass) === e) out.push({ x, y, make: composePaneBurst });
      // (the second one that goes brings the tower down: that is one sound)
      else if (e.ev === EV.legBreaks && !w.events.some((q) => q.kind === 'note' && q.ev === EV.towerFalls)) out.push({ x, y, make: () => composeTower('leg', r) });
      else if (e.ev === EV.towerFalls) out.push({ x, y, make: () => composeTower('falls', r) });
      else if (e.ev === EV.stewLands) out.push({ x, y, group: 'attack', make: () => composeStew('lands', r) });
      else if (e.ev === EV.potDrops) out.push({ x, y, group: 'attack', make: () => composePotBurst(r) });
      else if (e.ev === EV.lidsOff && this.lids <= 0) { this.lids = LIDS_APART; out.push({ x, y, make: () => composeLids('off', r) }); }
      else if (e.ev === EV.lidsCrash) out.push({ x, y, make: () => composeLids('crash', r) });
    }
    if (!was) return out;
    // by the state and not by its note: this is what everybody goes by, and a friend's late input can put a note in a step that is never shown
    now.arches.forEach((a, k) => {
      const old = was.arches[k], at = site.arches[k];
      if (!old || a.ago < 0 || (old.ago >= 0 && a.ago >= old.ago)) return;
      // (the last knock lets go of the hammer)
      const by = a.by >= 0 ? a.by : old.by, wrapped = archesNow(w, site)[k].wrapped;
      out.push({ x: at.x + BELL_LINK.x, y: at.y + BELL_LINK.y, group: 'knock', make: () => composeChainKnock(wrapped ? 'wrapped' : by < MAX_SEATS ? 'slow' : site.four ? 'sword' : 'quick', r) });
    });
    this.troll(w, was.troll, now.troll, out);
    if (now.troll && now.sits >= 0 && (was.sits < 0 || now.sits < was.sits)) { const x = b.x[now.troll.i], y = b.y[now.troll.i]; out.push({ x, y, group: 'attack', aimed: nearestTo(w, x, y), make: () => composeTroll('draws', r) }); }
    // (heard from where he is, not from where it will land)
    for (const q of now.stew) if (!was.stew.some((o) => o.x === q.x && o.y === q.y && o.k <= q.k)) out.push({ x: q.fx, y: q.fy, group: 'attack', aimed: nearestTo(w, q.x, q.y), make: () => composeStew('thrown', r) });
    const shuts = tower.legs.find((l, k) => now.glass[k] && !was.glass[k]);
    if (shuts) out.push({ x: shuts.x, y: shuts.y, make: () => composeGlassDome('shuts', r) });
    if (cook && now.swings >= 0 && (was.swings < 0 || now.swings < was.swings)) out.push({ x: b.x[cook.i], y: b.y[cook.i], group: 'attack', aimed: nearestTo(w, b.x[cook.i], b.y[cook.i]), make: () => composeCookSwings(r) });
    if (cook && now.rush === RUSHES.shake && was.rush !== RUSHES.shake) out.push({ x: b.x[cook.i], y: b.y[cook.i], group: 'attack', make: () => composeLids('shake', r) });
    return out;
  }

  /** It has heard a knock, or it draws back its fists: at whoever stands beside the link, or at somebody. */
  private troll(w: World, was: TrollNow | null, now: TrollNow | null, out: Beat[]): void {
    if (!now) return;
    const r = this.rand, x = w.bodies.x[now.i], y = w.bodies.y[now.i];
    // (on the land it wasn't there at all until somebody knocked)
    if (!was) { if (now.does === TROLL.comes) out.push({ ...calledFrom(w, now.arch, x, y), group: 'knock', make: () => composeTroll('hears', r) }); return; }
    const begins = now.does !== was.does || now.t < was.t, s = BELL.troll.batter.s;
    if (now.does === TROLL.comes && (begins || now.arch !== was.arch)) out.push({ x, y, make: () => composeTroll('hears', r) });
    else if (now.does === TROLL.batters && (begins || Math.floor(now.t / s) !== Math.floor(was.t / s)) && now.t < s * BELL.troll.batter.n) {
      const at = bellSite(w).arches[now.arch];
      out.push({ x, y, group: 'attack', aimed: at && nearestTo(w, at.x + BELL_LINK.x, at.y + BELL_LINK.y, BELL.troll.batter.r + 1), make: () => composeTroll('draws', r) });
    } else if (now.does === TROLL.store && (begins || Math.floor(now.t / s) !== Math.floor(was.t / s))) out.push({ x, y, group: 'attack', make: () => composeTroll('draws', r) });
    else if (now.does === TROLL.swats && begins) out.push({ x, y, group: 'attack', aimed: now.victim >= 0 && now.victim < MAX_SEATS ? now.victim : undefined, make: () => composeTroll('draws', r) });
    else if (now.does === TROLL.laps && begins) out.push({ x, y, make: () => composeTroll('eats', r) });
  }
}
