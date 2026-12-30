/**
 * What the party's own camp for the night sounds like, the fires people have lit on the roads and goblins round their camp, the merchant by the road, and the
 * party's coins. Pure, like the set pieces: it reads the sim's state against the last shown step. why: design/2026-12-26-the-road-has-sounds
 */
import { CAMP_ACT, HOLD, MAX_SEATS, NIGHT_PHASE, SIT, TRAPS, WARES, byMerchant, doused, fireOut, markerOf, nightFire, nightPhase, packHas, watchFires, type World } from '@wizard-sim/sim';
import {
  composeBellsRing, composeBellsSet, composeBuy, composeCampFire, composeCampMade, composeCoins, composeCook, composeFireLit, composeFireOut, composeHorse, composeRise, composeSit, composeSnareSet,
  composeSnareSnap, composeTrapTaken, composeWagonCreaks,
} from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

/** u from you that a fire is heard, and the merchant's horse and wagon. */
const HEARD = { fire: 18, merchant: 15 };
/** s from one sound of the merchant's horse, and of his wagon, to the next. */
const IDLES = { horse: [6, 17], wagon: [14, 34] } as const;

interface Seen { watch: boolean[]; phase: number; sit: number[]; cook: boolean; trap: number[]; sprung: number[]; coins: number; goods: number }

export class CampSounds {
  private was: Seen | null = null;
  private horse = 3;
  private wagon = 9;
  /** The fires people have lit in this room, looked up once. */
  private lit: { def: World['def']; at: { n: number; x: number; y: number }[] } | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.horse = 3; this.wagon = 9; }

  /** After each shown step, `dt` s after the last one. `me`: the seat it is heard by, or -1. */
  step(w: World, dt: number, me: number): Beat[] {
    const out: Beat[] = [], r = this.rand, was = this.was, n = w.night;
    const now: Seen = this.was = {
      watch: watchFires(w).map((f) => f.lit),
      phase: nightPhase(w), sit: n ? [...n.sit] : [], cook: !!n && n.act.includes(CAMP_ACT.cook), trap: n ? [...n.trap] : [], sprung: n ? [...n.sprung] : [],
      coins: packHas(w, 'coin'), goods: WARES.reduce((sum, t) => sum + packHas(w, t.item), 0),
    };
    if (!was || me < 0) return out;
    const b = w.bodies, x = b.x[me], y = b.y[me];
    // (the goblins' ring of fires: as night falls all of it is lit, and by day what still burns goes out: that is nobody's doing)
    const turned = now.watch.flatMap((lit, q) => (lit !== was.watch[q] ? [q] : []));
    if (turned.length === 1 || now.watch.some((lit) => lit !== now.watch[0]) && turned.length) { const f = watchFires(w)[turned[0]]; out.push({ x: f.x, y: f.y, make: f.lit ? composeFireLit : composeFireOut }); }
    if (n) this.camp(w, was, now, x, y, out);
    if (w.pack && now.coins > was.coins) out.push({ x, y, make: () => composeCoins(r) });
    else if (now.coins < was.coins && now.goods > was.goods) {
      const who = Array.from(b.x.slice(0, MAX_SEATS), (_, i) => i).find((i) => w.seats.active[i] && byMerchant(w, i)) ?? me;
      out.push({ x: b.x[who], y: b.y[who], make: () => composeBuy(r) });
    }
    const m = w.pack && markerOf(w.def, 'merchant');
    if (m && Math.hypot(m.x - x, m.y - y) < HEARD.merchant) {
      this.horse -= dt; this.wagon -= dt;
      if (this.horse <= 0) { this.horse = this.between(IDLES.horse); out.push({ x: m.x, y: m.y, make: () => composeHorse(r) }); }
      if (this.wagon <= 0) { this.wagon = this.between(IDLES.wagon); out.push({ x: m.x, y: m.y, make: () => composeWagonCreaks(r) }); }
    }
    return out;
  }

  private camp(w: World, was: Seen, now: Seen, x: number, y: number, out: Beat[]): void {
    const r = this.rand, b = w.bodies, f = nightFire(w), turned = (p: number): boolean => now.phase === p && was.phase !== p;
    // (it is dark while the camp goes up: heard from where you are)
    if (turned(NIGHT_PHASE.made)) out.push({ x, y, make: () => composeCampMade(r) });
    if (f && turned(NIGHT_PHASE.lit) && was.phase === NIGHT_PHASE.made) out.push({ x: f.x, y: f.y, make: composeFireLit });
    if (f && turned(NIGHT_PHASE.morning)) out.push({ x: f.x, y: f.y, make: composeFireOut });
    const evening = now.phase === NIGHT_PHASE.lit && was.phase === NIGHT_PHASE.lit;
    if (evening) for (let i = 0; i < MAX_SEATS; i++) {
      if (now.sit[i] === SIT.sits && was.sit[i] !== SIT.sits) out.push({ x: b.x[i], y: b.y[i], make: () => composeSit(r) });
      if (now.sit[i] !== SIT.sits && was.sit[i] === SIT.sits) out.push({ x: b.x[i], y: b.y[i], make: () => composeRise(r) });
    }
    if (evening && f && now.cook && !was.cook) out.push({ x: f.x, y: f.y, make: composeCook });
    for (let k = 0; k < TRAPS; k++) {
      const at = { x: w.night!.trapAt[k * 2], y: w.night!.trapAt[k * 2 + 1] };
      if (evening && now.trap[k] && !was.trap[k]) out.push({ ...at, make: now.trap[k] === HOLD.bell ? () => composeBellsSet(r) : () => composeSnareSet(r) });
      if (evening && !now.trap[k] && was.trap[k]) out.push({ ...at, make: () => composeTrapTaken(r) });
      // (the bells are to wake you, however far out they hang)
      if (now.sprung[k] > was.sprung[k]) out.push(now.trap[k] === HOLD.bell ? { ...at, gain: 1.6, make: () => composeBellsRing(r) } : { ...at, make: () => composeSnareSnap(r) });
    }
  }

  /** The fire nearest you: the party's own, or one that people have lit on the road. */
  hums(w: World, l: Listener): Hum[] {
    let best: { id: string; x: number; y: number } | null = null, near = HEARD.fire;
    const look = (id: string, f: { x: number; y: number } | undefined): void => {
      const d = f ? Math.min(Math.hypot(f.x - l.cx, f.y - l.cy), Math.hypot(f.x - l.earX, f.y - l.earY)) : Infinity;
      if (d < near) { near = d; best = { id, x: f!.x, y: f!.y }; }
    };
    if (!fireOut(w)) look('own', nightFire(w));
    if (w.trip || w.mode.id === 'challenge') for (const f of this.fires(w)) if (!doused(w, f.n)) look(`${f.n}`, f);
    watchFires(w).forEach((f, q) => { if (f.lit) look(`watch${q}`, f); });
    const f = best as { id: string; x: number; y: number } | null;
    return f ? [{ id: `campfire:${f.id}|fire`, x: f.x, y: f.y, gain: 1, plan: () => composeCampFire(this.rand) }] : [];
  }

  private fires(w: World): { n: number; x: number; y: number }[] {
    if (this.lit?.def === w.def) return this.lit.at;
    const at: { n: number; x: number; y: number }[] = [];
    for (let n = -1; ; n++) {
      const f = markerOf(w.def, n < 0 ? 'fire' : `fire-${n}`);
      if (!f && n >= 0) break;
      if (f) at.push({ n, x: f.x, y: f.y });
    }
    this.lit = { def: w.def, at };
    return at;
  }

  private between([a, z]: readonly [number, number]): number { return a + (z - a) * this.rand(); }
}
