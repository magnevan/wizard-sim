/**
 * How the troll, the Cook and the goblins under lids move in "The supper bell" (sim bell-troll.ts, bell-cook.ts, bell-lids.ts), and what they are drawn with.
 * A move is timed so that a blow lands where the sim says it does. A model without a move is posed by hand, or stands as it would.
 */
import { ARCH, BELL, COOK, TROLL, KIND, bellSite, cookNow, moment, rushNow, sitSwat, towerNow, trollNow, type World } from '@wizard-sim/sim';
import { liveMeta } from '../art/model-pose';
import type { BodyFx } from './fx/infusion';

/** Their models, and how much bigger than made. STAND-INS until the two bodies are in: then bell-troll and bell-cook, at 1. */
export const BELL_BODY = { troll: { model: 'chieftain', size: 1.85 }, cook: { model: 'raider-hooded', size: 1.4 }, lid: { model: 'raider-hooded', size: 1 } } as const;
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
/** A blow, done with whatever blow the stand-in has. */
const strikes = (slug: string, t: number, lands: number): Pick<BodyFx, 'move' | 't'> => { const a = liveMeta(slug)?.attacks[0]; return a ? { move: a.clip, t: Math.max(0, Math.min(a.last, t < lands ? a.hit * (0.25 + 0.75 * (t / lands)) : a.hit + (t - lands))) } : {}; };

export function bellBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (!w.bell || w.bodies.kind[i] !== KIND.enemy) return null;
  const a = w.bodies.arch[i], clock = (w.clock[0] + more) / 60, m = moment(w), acts = m?.by === i;
  if (a === ARCH.bellTroll) {
    const q = trollNow(w), slug = BELL_BODY.troll.model;
    if (!q || q.i !== i) return null;
    const t = q.t + (acts ? m!.t : 0) + more / 60, sit = sitSwat(w), has = (name: string): boolean => !!liveMeta(slug)?.clips[name];
    const props = liveMeta(slug)?.props?.some((p) => p.name === 'ladle') ? { props: q.does === TROLL.licks || q.does === TROLL.gateway || (q.does === TROLL.leaves && w.bell.state[3]) ? ['ladle'] : [] } : {};
    if (sit >= 0) return { ...still, ...props, ...(plays(slug, 'sitswat', sit + more / 60, 0.4) ?? { ...strikes(slug, sit + more / 60, 0.4), seated: 0.7 }) };
    if (q.move === 'batter') { const c = BELL.troll.batter, n = t % c.s; return { ...still, ...props, ...(plays(slug, 'batter', n, c.lands) ?? strikes(slug, n, c.lands)) }; }
    if (q.move === 'swat') return { ...still, ...props, ...(plays(slug, 'swat', t, BELL.troll.swat.lands) ?? strikes(slug, t, BELL.troll.swat.lands)) };
    if (q.move === 'walk') return { ...still, ...props, walk: 'whole', ...(plays(slug, 'idle', clock) ?? {}) };
    // (its legs say how fast; a hurry is its run)
    if (q.move === 'hurry') return has('hurry') ? { ...still, ...props, ...plays(slug, 'hurry', clock) } : { ...still, ...props, stoop: 0.25 };
    const own = plays(slug, q.move, t);
    if (own) return { ...still, ...props, ...own };
    const down = smooth(t / 0.8);
    if (q.move === 'sit' || q.move === 'lick' || q.move === 'sleep') return { ...still, seated: down, ...(q.move === 'lick' ? { reach: [0, 1, 0.5, 0.2] as const, stoop: 0.15 } : { stoop: 0.12 }) };
    if (q.move === 'situp') return { ...still, seated: 1 - down };
    if (q.move === 'sulk') return { ...still, seated: down, stoop: 0.45 };
    if (q.move === 'sniff') return { ...still, stoop: -0.12 + 0.05 * Math.sin(clock * 9), glance: 0.5 * Math.sin(clock * 1.6) };
    if (q.move === 'eat') return { ...still, stoop: 0.75 + 0.08 * Math.sin(clock * 7), reach: [0.8, 0.8, 0.6, 0.25] };
    return { ...still, stoop: 0.35 * Math.sin(Math.min(1, t) * Math.PI) };
  }
  if (a === ARCH.bellCook) {
    const c = cookNow(w)!, slug = BELL_BODY.cook.model, t = c.t + (acts ? m!.t : 0) + more / 60, r = rushNow(w), lift = c.up || (c.does === COOK.open && towerNow(w, bellSite(w)).fell * 60 + more < FALLS * 60) ? deckHigh(w, more) : 0;
    const props = liveMeta(slug)?.props?.length ? { props: [...(c.empty ? [] : ['ladle']), ...(c.lid && !c.up ? ['lid'] : [])] } : {};
    const base = { ...still, ...props, lift };
    if (c.move === 'run') return { ...base, walk: 'whole', ...(plays(slug, 'idle', clock) ?? {}) };
    if (c.move === 'idle') return r && c.lid ? { ...base, ...(plays(slug, 'idle', clock) ?? { stoop: 0.55 }), off: r.does === 1 ? [0.05 * Math.sin(clock * 47), 0.04 * Math.sin(clock * 53 + 1)] : [0, 0] } : { ...base, walk: 'whole', ...(plays(slug, 'idle', clock) ?? {}) };
    if (c.move === 'splash') return { ...base, ...(plays(slug, 'splash', t + 0.35) ?? strikes(slug, t + 0.4, 0.6)) };
    if (c.move === 'swing') return { ...base, ...(plays(slug, 'swing', t, BELL.cook.swing.lands) ?? strikes(slug, t, BELL.cook.swing.lands)) };
    const own = plays(slug, c.move, t);
    if (own) return { ...base, ...own };
    if (c.move === 'hammer') return { ...base, reach: [1, 1, 0.25 * Math.sin(clock * 10), 0.2], stoop: 0.12 * Math.sin(clock * 10) };
    if (c.move === 'rush') return { ...base, stoop: 0.5, reach: [1, 1, -0.9, 0.3] };
    if (c.move === 'bare') return { ...base, seated: 0.85, stoop: 0.2 + 0.1 * Math.sin(clock * 5) };
    if (c.move === 'plead') return { ...base, stoop: 0.35, reach: [1, 1, -0.2, 0.15] };
    return { ...base, stoop: 0.6 * smooth(t / 0.4) };
  }
  if (a === ARCH.bellLid) {
    const r = rushNow(w), me = r?.who.find((q) => q.i === i);
    if (!r || !me) return null;
    if (!me.lid) return { ...still, seated: 0.85, stoop: 0.15 + 0.1 * Math.sin(clock * 6 + i) };
    return r.does === 2 ? { ...still, stoop: 0.45, reach: [1, 1, -0.95, 0.3] } : { ...still, stoop: 0.6, reach: [1, 1, -0.95, 0.3], off: r.does === 1 ? [0.06 * Math.sin(clock * 43 + i * 2), 0.05 * Math.sin(clock * 51 + i)] : [0, 0] };
  }
  // the archers stand on the platforms before the wall, and whoever knocks swings the hammer
  if (a === ARCH.caster) { const s = bellSite(w), d = Math.min(...s.walls.map((p) => Math.hypot(p.x - w.bodies.x[i], p.y - w.bodies.y[i]))); return d < 1.3 ? { ...still, lift: STAGE * smooth((1.3 - d) / 0.5) } : null; }
  return null;
}
