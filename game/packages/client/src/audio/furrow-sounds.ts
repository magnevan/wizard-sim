/**
 * The long furrow as it is heard (sim ox.ts, furrow-yard.ts, roots.ts, boars.ts): the ox as big as a cottage and the bell he follows, the yoke's roots going into
 * the ground, drawn tight and cut, pods, and hedge boars' thorns. What walkers and boars do when they strike is with the other enemies (enemy-voices.ts). Pure, like the set pieces: it reads the sim's state against the last shown step.
 * why: design/2026-12-29-the-land-stories-are-heard
 */
import { AI, ARCH, EV, KIND, MAX_SEATS, MAX_WALLS, OX_DOES, ROOT_IS, SIM_HZ, THING, YOKE_PHASE, boarThorns, loadBurnt, logFences, markerOf, oxNow, thingOf, yokeNow, type OxNow, type Thing, type World } from '@wizard-sim/sim';
import { LOAD_BURNS } from '../scene-times';
import { composeBoarCrash, composeCampFire, composeFenceBreaks, composeOxBell, composeOxStep, composePod, composeRoot, composeThorns, composeYokeBreaks } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Listener, Rand } from './variation';

export const FURROW_SOUNDS = {
  /** u the ox walks from one of his footfalls to the next, and s between two as he strains and his hooves slip. */
  stride: 1.9, slips: 0.55,
  /** s between two stretches of a boar's thorns that are heard to come up. */
  thorns: 0.25,
  /** s a root has to have hung slack before it is heard drawing tight again. */
  slack: 0.6,
  /** u his bell is carried from one clonk to the next, at least, and up to how many more. */
  clonks: 3.2, more: 3.6,
  /** u from you that the burning load is heard. */
  fire: 30,
} as const;
const F = FURROW_SOUNDS;

interface Root { x: number; y: number }
interface Seen { bell: Thing | null;  went: number; broke: number; roots: Map<number, Root>; cut: number; phase: number; kind: Uint8Array; arch: Uint8Array; ai: Uint8Array; walls: Uint8Array }

export class FurrowSounds {
  private was: Seen | null = null;
  private grew = 0;
  private walked = 0;
  /** u the bell is still to be carried until it clonks. */
  private quiet = 0;
  /** s that each root has hung slack, by its number. */
  private slack = new Map<number, number>();

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.grew = this.walked = this.quiet = 0; this.slack.clear(); }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    const b = w.bodies, r = this.rand, was = this.was, out: Beat[] = [], ox = oxNow(w), yoke = yokeNow(w);
    const now: Seen = {
      bell: thingOf(w, THING.bell),
      went: ox?.went ?? 0, broke: ox ? logFences(w).filter((l) => l.broke > 0).length : 0,
      roots: new Map(yoke?.roots.map((q) => [q.k, { x: q.x, y: q.y }])), cut: yoke?.cut ?? 0, phase: yoke?.phase ?? 0,
      kind: Uint8Array.from(b.kind), arch: Uint8Array.from(b.arch), ai: Uint8Array.from(b.ai), walls: new Uint8Array(MAX_WALLS),
    };
    for (let k = 0; k < MAX_WALLS; k++) now.walls[k] = boarThorns(w, k) ? 1 : 0;
    if (was) {
      if (ox) this.ox(w, dt, ox, now, was, out);
      if (yoke) this.yoke(w, dt, ox, yoke, now, was, out);
      this.bodies(w, now, was, out);
      if (now.bell && was.bell) this.bell(now.bell, was.bell, out);
      this.grew -= dt;
      const fresh = now.walls.findIndex((v, k) => v > 0 && !was.walls[k]);
      if (fresh >= 0 && this.grew <= 0) { const wl = w.walls; this.grew = F.thorns; out.push({ x: (wl.x1[fresh] + wl.x2[fresh]) / 2, y: (wl.y1[fresh] + wl.y2[fresh]) / 2, make: () => composeThorns('grow', r) }); }
    }
    this.was = now;
    return out;
  }

  /** The goblins' load, for as long as it is seen to burn. */
  hums(w: World, l: Listener): Hum[] {
    const at = w.furrow && loadBurnt(w) >= 0 ? markerOf(w.def, 'loading-load') : undefined, left = at ? LOAD_BURNS - (w.clock[0] - loadBurnt(w)) / SIM_HZ : 0;
    return at && left > 0 && Math.hypot(at.x - l.cx, at.y - l.cy) < F.fire ? [{ id: 'furrow|load', x: at.x, y: at.y, gain: Math.min(1, left / 4), plan: () => composeCampFire(this.rand) }] : [];
  }

  private ox(w: World, dt: number, ox: OxNow, now: Seen, was: Seen, out: Beat[]): void {
    const r = this.rand;
    // (a jump in how far he has come is another ox, or the room laid anew)
    const came = now.went - was.went;
    if (ox.does === OX_DOES.strains) this.walked += (F.stride * dt) / F.slips; else if (came > 0 && came < 1) this.walked += came;
    if (this.walked >= F.stride) { this.walked -= F.stride; const [hx, hy] = r() < 0.5 ? ox.chest : ox.hind; out.push({ x: hx, y: hy, group: 'foot', make: () => composeOxStep(r) }); }
    if (now.broke > was.broke) out.push({ x: ox.chest[0], y: ox.chest[1], make: () => composeFenceBreaks(r) });
  }

  /** As it is carried, dull and never in time; and as it is taken, put down or hung up. */
  private bell(now: Thing, was: Thing, out: Beat[]): void {
    const r = this.rand, { x, y } = now, went = Math.hypot(x - was.x, y - was.y);
    if ((now.by < 0) !== (was.by < 0) || now.fixed !== was.fixed) { this.quiet = F.clonks; out.push({ x, y, make: () => composeOxBell('set', r) }); return; }
    if (now.by < 0 || went > 1 || (this.quiet -= went) > 0 || went === 0) return;
    this.quiet = F.clonks + F.more * r();
    out.push({ x, y, group: 'foot', make: () => composeOxBell('walks', r) });
  }

  private yoke(w: World, dt: number, ox: OxNow | null, q: NonNullable<ReturnType<typeof yokeNow>>, now: Seen, was: Seen, out: Beat[]): void {
    const r = this.rand, at = ox?.chest ?? [0, 0];
    // as one reaches the ground, or takes him at the door (several at once as a round begins: one sound for them)
    const bites = w.events.find((e) => e.kind === 'note' && e.ev === EV.rootHolds);
    if (bites) out.push({ x: bites.x, y: bites.y, make: () => composeRoot('bite', r) });
    for (const root of q.roots) {
      const slack = this.slack.get(root.k) ?? 0;
      if (!root.taut) this.slack.set(root.k, slack + dt);
      else { if (slack > F.slack && root.is >= ROOT_IS.holds) { const x = (root.x + at[0]) / 2, y = (root.y + at[1]) / 2; out.push({ x, y, make: () => composeRoot('taut', r) }); } this.slack.set(root.k, 0); }
    }
    if (now.cut > was.cut) { const gone = [...was.roots].find(([k]) => !now.roots.has(k))?.[1]; out.push({ x: ((gone?.x ?? at[0]) + at[0]) / 2, y: ((gone?.y ?? at[1]) + at[1]) / 2, make: () => composeRoot('snap', r) }); }
    if (now.phase === YOKE_PHASE.home && was.phase !== YOKE_PHASE.home && was.phase >= YOKE_PHASE.fights) out.push({ x: at[0], y: at[1], make: () => composeYokeBreaks(r) });
  }

  private bodies(w: World, now: Seen, was: Seen, out: Beat[]): void {
    const b = w.bodies, r = this.rand;
    let dropped = false;
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.pod) continue;
      const fresh = was.kind[i] !== KIND.enemy || was.arch[i] !== ARCH.pod;
      if (fresh && !dropped) { dropped = true; out.push({ x: b.x[i], y: b.y[i], make: () => composePod('drop', r) }); }
      if (!fresh && b.ai[i] === AI.windup && was.ai[i] !== AI.windup) out.push({ x: b.x[i], y: b.y[i], group: 'attack', make: () => composePod('stir', r) });
    }
    for (const e of w.events) {
      if (e.kind !== 'note') continue;
      if (e.ev === EV.sprouts) out.push({ x: e.x, y: e.y, make: () => composePod('sprout', r) });
      if (e.ev === EV.crash && e.who >= MAX_SEATS && (b.arch[e.who] === ARCH.boar || b.arch[e.who] === ARCH.greatBoar)) out.push({ x: e.x, y: e.y, make: () => composeBoarCrash(r) });
    }
  }
}
