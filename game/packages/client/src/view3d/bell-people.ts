/**
 * How the troll, the Cook and the goblins under lids move in "The supper bell" (sim bell-troll.ts, bell-cook.ts, bell-lids.ts), and what they are drawn with.
 * A move is timed so that a blow lands where the sim says it does. A model without a move is posed by hand, or stands as it would.
 */
import { ARCH, BELL, BODY, BELL_PHASE, BELL_LAND, BELL_LINK, COOK, MAX_SEATS, TROLL, KIND, archesNow, bellPlace, bellSite, cookNow, quiltOff, trollRests, MOMENTS, moment, RUSH, rushNow, shivers, sitSwat, towerNow, trollNow, type World } from '@wizard-sim/sim';
import { liveMeta } from '../art/model-pose';
import { BODY_SCALE } from './bodies';
import type { BodyFx } from './fx/infusion';

/** What they are drawn with. The goblins under lids are the game's hooded ones. */
export const BELL_BODY = { troll: { model: 'bell-troll', size: 1 }, cook: { model: 'bell-cook', size: 1 }, lid: { model: 'raider-hooded', size: 1 } } as const;
export const bellBody = (arch: number): { model: string; size: number } | undefined => (arch === ARCH.bellTroll ? BELL_BODY.troll : arch === ARCH.bellCook ? BELL_BODY.cook : arch === ARCH.bellLid ? BELL_BODY.lid : undefined);
/** u the tower's deck is up with that many storeys under it, and a platform on the wall's front. */
export const DECK = [0, 2.6, 4.8] as const, STAGE = 1.15;
/** s the tower takes to come down one. */
export const FALLS = 0.45;
const smooth = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
/** How high the deck is now. */
export function deckHigh(w: World, more = 0): number {
  const t = towerNow(w, bellSite(w)), since = t.fell + more / 60;
  return t.fell >= 0 && since < FALLS ? DECK[t.storeys + 1] + (DECK[t.storeys] - DECK[t.storeys + 1]) * (since / FALLS) ** 2 : DECK[t.storeys];
}
const still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
const ONCE = new Set(['batter', 'swat', 'sitswat', 'splash', 'swing', 'drop', 'death', 'sit', 'situp', 'stagger', 'take']);
/** Move `move` of a model `t` s in: round and round, or held at its end; with `lands`, its blow comes down then. Undefined where the model hasn't got it. */
function plays(slug: string, move: string, t: number, lands?: number): Pick<BodyFx, 'move' | 't' | 'loop'> | undefined {
  const meta = liveMeta(slug), clip = meta?.clips[move];
  if (!clip) return undefined;
  const hit = meta!.attacks.find((a) => a.clip === move)?.hit, at = lands !== undefined && hit ? (t < lands ? (t / lands) * hit : hit + t - lands) : t;
  return ONCE.has(move) ? { move, t: Math.max(0, Math.min(clip.duration - 1e-3, at)) } : { move, t: at % clip.duration, loop: true };
}

/** s of the moves that lead into another. */
const SITS = 1.5, DROPS = 2, GETS_UP = 1.1, BARE = 2.4, HOPS = 0.45;
/** u/s of his run at its own pace. */
const RUNS = 2.8206 / 0.6333;
/** Does he run with his lid held over him? Else it sits on his hat (bell-marks.ts). */
export function holdsLid(w: World): boolean {
  const c = cookNow(w);
  if (!c || !c.lid || c.up || moment(w)) return false;
  return c.does === COOK.rushes ? rushNow(w)?.does === 2 : c.move === 'run';
}

/** s that body i has been at what a pause of the whole fight begins with: the pause counts too, so that nobody sits down or falls twice. */
const since = (m: ReturnType<typeof moment>, i: number, name: 'sitsDown' | 'kitchenShut', t: number): number => t + (m?.by === i ? m.t : MOMENTS[name].s);
/** s into the pause for it that the ladle changes hands. */
const TAKEN = BELL.troll.reaches + BELL.troll.has;
/** Is the Cook asking for his ladle, or has he just lost it: his lid pushed back on his head? */
export function cookAsks(w: World): boolean { const m = moment(w); return m?.name === 'takesLadle' || cookNow(w)?.move === 'plead'; }
/** Where the log of a hammer can be touched, from its arch: along it, its near side, and how high (u). How near somebody steps to do so, and how far at most (u). */
const TOUCH = { from: 0.7, to: 2.2, y: 0.82, high: 1.95, near: 0.45, step: 0.3 } as const;
/** Whoever knocks turns to the log and has a hand on it: a goblin both. */
function knocking(w: World, i: number): BodyFx | null {
  const s = bellSite(w), k = w.bell!.state[0] !== BELL_PHASE.won ? archesNow(w, s).findIndex((a) => a.by === i) : -1;
  if (k < 0) return null;
  const b = w.bodies, a = s.arches[k], f = b.face[i] * Math.PI * 2, u = smooth(Math.min(1, archesNow(w, s)[k].knocks * 6));
  const dx = a.x + Math.max(TOUCH.from, Math.min(TOUCH.to, b.x[i] - a.x)) - b.x[i], dy = a.y + TOUCH.y - b.y[i], d = Math.hypot(dx, dy) || 1, on = Math.max(0, Math.min(TOUCH.step, d - TOUCH.near)) * u, x = dx - (dx / d) * on, y = dy - (dy / d) * on;
  const off: [number, number] = [(dx / d) * on, (dy / d) * on], ahead = x * Math.cos(f) + y * Math.sin(f), right = y * Math.cos(f) - x * Math.sin(f);
  if (i >= MAX_SEATS) return { ...still, off, reach: [u, u, 0.7, 0.15] };
  const palm: [number, number, number] = [ahead / BODY_SCALE, TOUCH.high / BODY_SCALE, right / BODY_SCALE];
  return { ...still, off, twist: (Math.atan2(right, ahead) * 180 * u) / Math.PI, ...(u > 0.5 ? { hold: { left: palm } } : {}) };
}
/** The goblins at Kaja's quilt: both hands up in it, leaning back and coming up again. */
function pulling(w: World, i: number): BodyFx | null {
  if (bellPlace(w) !== 'quilt' || w.bodies.arch[i] !== ARCH.swarmer || quiltOff(w) <= 0 || quiltOff(w) >= 1) return null;
  const a = bellSite(w).arches[0], b = w.bodies;
  if (Math.hypot(b.x[i] - a.x - BELL_LINK.x, b.y[i] - a.y - BELL_LINK.y - 1) > BELL_LAND.quilt.near) return null;
  const k = Math.sin((w.clock[0] / 60) * 5 + (i % 2) * 2);
  return { ...still, reach: [1, 1, 0.55 + 0.2 * k, 0.2], stoop: -0.12 + 0.14 * k };
}
/** How far its two fists are down on the ground, 0 to 1, `n` s into a blow beside a link. */
const downs = (n: number): number => { const at = n - BELL.troll.batter.lands; return at < 0 ? Math.max(0, 1 + at / 0.2) ** 2 : 1 - smooth((at - 0.4) / 0.45); };
/** Its chin on its chest and its arms in its lap, breathing. */
const ASLEEP = (w: World): Pick<BodyFx, 'stoop' | 'reach'> => ({ stoop: 0.62 + 0.05 * Math.sin((w.clock[0] / 60) * 1.4), reach: [0.8, 0.8, -0.95, 0.25] });
export function bellBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (!w.bell) return null;
  if (i < MAX_SEATS || w.bodies.arch[i] === ARCH.swarmer || w.bodies.arch[i] === ARCH.deadKnight) return knocking(w, i) ?? (i < MAX_SEATS ? null : pulling(w, i));
  // (Thursdays: it sleeps beside the washtub)
  if (i === trollRests(w)) return { ...still, ...plays(BELL_BODY.troll.model, 'sleep', (w.clock[0] + more) / 60), ...ASLEEP(w) };
  if (w.bodies.kind[i] !== KIND.enemy) return null;
  const a = w.bodies.arch[i], clock = (w.clock[0] + more) / 60, m = moment(w), acts = m?.by === i;
  if (a === ARCH.bellTroll) {
    const q = trollNow(w), slug = BELL_BODY.troll.model;
    if (!q || q.i !== i) return null;
    const t = q.does === TROLL.licks ? since(m, i, 'sitsDown', q.t) + more / 60 : q.t + (acts ? m!.t : 0) + more / 60, sit = sitSwat(w), takes = m?.name === 'takesLadle' ? m.t + more / 60 : -1, fed = takes >= 0 ? takes >= TAKEN : q.does === TROLL.licks || (q.move === 'take' && t >= BELL.troll.has) || (q.does === TROLL.gateway && q.move !== 'take') || (q.does === TROLL.leaves && !!w.bell.state[3]), holds = fed ? { props: ['ladle'] } : {};
    const act = (move: string, at: number, lands?: number): BodyFx => ({ ...still, ...holds, ...plays(slug, move, at, lands) });
    if (takes >= 0) return act('take', takes - BELL.troll.reaches);
    if (sit >= 0) return act('sitswat', sit + more / 60);
    switch (q.move) {
      // (the move stops them at its chest: they go on to the ground)
      case 'batter': { const n = t % BELL.troll.batter.s, k = downs(n); return { ...act('batter', n), stoop: 0.85 * k, reach: [k, k, -1.1, 0.22] }; }
      case 'swat': return act('swat', t, BELL.troll.swat.lands);
      // (its legs go as fast as the ground does under them)
      case 'walk': case 'hurry': return { ...act('idle', clock), walk: 'whole' };
      case 'lick': return t < SITS ? act('sit', t) : act('lick', t - SITS);
      case 'sulk': return t < SITS ? act('sit', t) : act('sulk', t - SITS);
      default: return act(q.move, t);
    }
  }
  if (a === ARCH.bellCook) {
    const c = cookNow(w)!, slug = BELL_BODY.cook.model, t = c.does === COOK.beaten ? since(m, i, 'kitchenShut', c.t) + more / 60 : c.t + (acts ? m!.t : 0) + more / 60, r = rushNow(w), fell = towerNow(w, bellSite(w)).fell + more / 60, yard = w.bell.state[0] === 2;
    const up = c.does === COOK.up || (c.does === COOK.climbs && t > BELL.cook.climbs - HOPS), lift = c.does === COOK.climbs && up ? deckHigh(w, more) * smooth((t - BELL.cook.climbs + HOPS) / HOPS) : up || (c.does === COOK.open && yard && fell < FALLS) ? deckHigh(w, more) : 0;
    // (each move has his ladle and his lid or not; here only that he has no ladle left)
    const base: BodyFx = { ...still, ...(c.empty ? { props: ['lid'] } : {}), lift }, act = (move: string, at: number, lands?: number): BodyFx => ({ ...base, ...plays(slug, move, at, lands) });
    /** Down on his seat, his head going round, and up again by `all`. */
    const down = (all: number): BodyFx => (t < DROPS ? act('drop', t) : t < all - GETS_UP ? act('dazed', t - DROPS) : act('getup', t - all + GETS_UP));
    if (m?.name === 'takesLadle') return m.t < TAKEN ? { ...still, ...plays(slug, 'plead', m.t + more / 60) } : act('bare', m.t + more / 60 - TAKEN);
    if (holdsLid(w)) return act('rush', c.does === COOK.rushes ? (t * RUSH.speed * BODY.pace) / RUNS : (clock * BELL.cook.walks * BODY.pace) / RUNS);
    switch (c.move) {
      case 'bare': case 'drop': return c.does === COOK.beaten ? down((w.bell.state[3] ? 5 : BELL.cook.up) + MOMENTS.kitchenShut.s) : down(BELL.cook.open);
      case 'splash': return act('splash', t);
      case 'swing': return act('swing', t);
      case 'hammer': return act('hammer', clock + 0.15);
      case 'plead': return act('plead', t);
      default:
        if (c.does === COOK.rushes && r) {
          if (!r.t || (c.t < BARE && r.does === 0)) return act('bare', Math.min(BARE - 0.02, t + (c.lids === BELL.cook.lid.many ? MOMENTS.takesLadle.s - TAKEN : 0)));
          return { ...act('idle', clock), walk: 'whole', off: r.does === 1 ? [0.05 * Math.sin(clock * 47), 0.04 * Math.sin(clock * 53 + 1)] : [0, 0] };
        }
        return { ...act('idle', clock), walk: 'whole' };
    }
  }
  if (a === ARCH.bellLid) {
    const r = rushNow(w), me = r?.who.find((q) => q.i === i);
    if (!r || !me) return null;
    if (!me.lid) return { ...still, seated: 0.85, stoop: 0.15 + 0.1 * Math.sin(clock * 6 + i) };
    return r.does === 2 ? { ...still, stoop: 0.45, reach: [1, 1, -0.95, 0.3] } : { ...still, stoop: 0.6, reach: [1, 1, -0.95, 0.3], off: r.does === 1 ? [0.06 * Math.sin(clock * 43 + i * 2), 0.05 * Math.sin(clock * 51 + i)] : [0, 0] };
  }
  if (a === ARCH.shaman && shivers(w, i)) return { ...still, stoop: 0.5, reach: [0.75, 0.75, -0.1, -0.2], off: [0.055 * Math.sin(clock * 49 + i), 0.03 * Math.sin(clock * 57)] };
  // the archers stand on the platforms before the wall, and whoever knocks swings the hammer
  if (a === ARCH.caster) { const s = bellSite(w), d = Math.min(...s.walls.map((p) => Math.hypot(p.x - w.bodies.x[i], p.y - w.bodies.y[i]))); return d < 1.3 ? { ...still, lift: STAGE * smooth((1.3 - d) / 0.5) } : null; }
  return null;
}
