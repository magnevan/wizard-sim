/**
 * What happens along the roads through the wilds beside the blows: a street lamp of the dark town catching, shades gathering out
 * of the dark, the dead coming up out of their graves, people coming out of their houses once it is over, and the work somebody
 * is at before they have seen you, or what they mutter while they wait. Pure, like the set pieces: it reads the sim's state against the last shown step.
 * why: design/2026-12-27-the-dark-town-and-the-work-are-heard
 */
import { AI, ARCH, KIND, MAX_LAMPS, MAX_SEATS, STOPS, STOP_PHASE, inLamps, isShade, markerOf, stopPhase, taleEnded, townLamp, townLampLit, lurks, worksAt, type World } from '@wizard-sim/sim';
import { composeDeadRise, composeIdle, composeLampCatch, composeRelief, composeShadesCome, composeWork, type IdleVoice, type WorkSound } from './recipes';
import type { Beat } from './set-pieces';
import type { Rand } from './variation';

/** What is struck at each stop where somebody works. The others are only heard muttering. */
const WORK: Readonly<Record<string, WorkSound>> = { cutters: 'axe', diggers: 'dig', dig: 'pick', hut: 'door', drill: 'club', potmakers: 'jar' };
/** Who makes himself heard while he waits, and as what. A shade never does. */
const IDLE: Readonly<Record<number, IdleVoice>> = {
  [ARCH.swarmer]: 'goblin', [ARCH.caster]: 'goblin', [ARCH.shieldbearer]: 'goblin', [ARCH.grabber]: 'goblin', [ARCH.wheeler]: 'goblin', [ARCH.firepot]: 'goblin', [ARCH.boltcart]: 'goblin', [ARCH.beekeeper]: 'goblin',
  [ARCH.brute]: 'brute', [ARCH.chief]: 'brute', [ARCH.skeleton]: 'bones', [ARCH.deadDrummer]: 'bones', [ARCH.deadKnight]: 'bones', [ARCH.oathSword]: 'bones', [ARCH.oathSpear]: 'bones', [ARCH.oathShield]: 'bones', [ARCH.cultist]: 'cult', [ARCH.cultPriest]: 'cult',
};
const TOWN = STOPS.findIndex((s) => s.id === 'town');
/** The stops whose crews lie in wait for somebody: they keep quiet. */
const HIDES = ['ambush', 'crossfire'];
export const ROAD_LIFE = {
  /** Of those who wait: u from you that one is heard, s from one sound to the next, u between two goblins who may talk to each other, and how often they do. */
  idles: 22, rest: [2.2, 5.5], pair: 5, talk: 0.35,
  /** s after the last enemy has fallen that the people breathe out, and u from you that they are heard. */
  relief: 1.6, hears: 40,
  /** u from a grave that whoever is suddenly there came up out of it. */
  grave: 2,
  /** s with no new shade after which the next is heard again. */
  pack: 3,
} as const;

/** The sound of the work body i is at, if it has one of its own. */
const soundsWork = (w: World, i: number): WorkSound | undefined => { const at = worksAt(w, i); return at === undefined ? undefined : WORK[at]; };

interface Seen { lamps: number[]; kind: Uint8Array; arch: Uint8Array; ai: Uint8Array; phase: number[] }

export class RoadLife {
  private was: Seen | null = null;
  private quiet = 1;
  private spoke = -1;
  private came = 0;
  private due: { t: number; x: number; y: number }[] = [];
  private graves: { def: World['def']; at: readonly { x: number; y: number }[] } | null = null;

  constructor(private rand: Rand) {}

  reset(): void { this.was = null; this.due = []; this.quiet = 1; this.spoke = -1; this.came = 0; }

  /** After each shown step, `dt` s after the last one. `me`: the seat it is heard by, or -1. */
  step(w: World, dt: number, me: number): Beat[] {
    if (!w.trip) { this.reset(); return []; }
    const b = w.bodies, r = this.rand, was = this.was, out: Beat[] = [];
    const lamps = Array.from({ length: MAX_LAMPS }, (_, n) => (townLampLit(w, n) ? 1 : 0)), phase = STOPS.map((s) => stopPhase(w, s.id));
    if (was) {
      // (two burn already as the town is laid, and a town that is skipped lights up at once: nobody hears those. Once it is won they catch one by one)
      const byHand = was.phase[TOWN] !== STOP_PHASE.ahead && (phase[TOWN] !== STOP_PHASE.won || (lamps.filter((lit, n) => lit && !was.lamps[n]).length === 1 && !(inLamps(w) && taleEnded(w))));
      if (byHand) lamps.forEach((lit, n) => { const at = lit && !was.lamps[n] ? townLamp(w, n) : undefined; if (at) out.push({ x: at.x, y: at.y, make: () => composeLampCatch(r) }); });
      this.came -= dt;
      for (let i = MAX_SEATS; i < b.kind.length; i++) {
        if (b.kind[i] !== KIND.enemy) continue;
        const what = b.ai[i] === AI.cooldown && was.ai[i] === AI.windup ? soundsWork(w, i) : undefined;
        if (what) out.push({ x: b.x[i], y: b.y[i], group: 'attack', make: () => composeWork(what, r) });
        if (was.kind[i] === KIND.enemy && was.arch[i] === b.arch[i]) continue;
        // (they come one after the other: one sound for all of them. Those who stand round the dark lamps as the town is laid were there before)
        if (isShade(b.arch[i]) && stopPhase(w, 'town') === STOP_PHASE.fight) { if (this.came <= 0) out.push({ x: b.x[i], y: b.y[i], make: () => composeShadesCome(r) }); this.came = ROAD_LIFE.pack; }
        if (b.arch[i] === ARCH.skeleton && this.byGrave(w, b.x[i], b.y[i])) out.push({ x: b.x[i], y: b.y[i], make: () => composeDeadRise(r) });
      }
      phase.forEach((p, k) => {
        const s = STOPS[k], at = p === STOP_PHASE.won && was.phase[k] === STOP_PHASE.fight && (s.out || s.id === 'town') ? markerOf(w.def, s.at) : undefined;
        if (at && me >= 0 && Math.hypot(at.x - b.x[me], at.y - b.y[me]) < ROAD_LIFE.hears) this.due.push({ t: ROAD_LIFE.relief, x: at.x, y: at.y });
      });
    }
    this.due = this.due.filter((d) => { if ((d.t -= dt) > 0) return true; out.push({ x: d.x, y: d.y, make: () => composeRelief(r) }); return false; });
    if ((this.quiet -= dt) <= 0) { this.quiet = ROAD_LIFE.rest[0] + (ROAD_LIFE.rest[1] - ROAD_LIFE.rest[0]) * r(); const one = me < 0 ? undefined : this.idle(w, me); if (one) out.push(one); }
    this.was = { lamps, phase, kind: Uint8Array.from(b.kind), arch: Uint8Array.from(b.arch), ai: Uint8Array.from(b.ai) };
    return out;
  }

  /** One of those near you who haven't noticed anybody, not the same twice running where there is another; two goblins who stand together may talk. */
  private idle(w: World, me: number): Beat | undefined {
    const b = w.bodies, r = this.rand, near: number[] = [], hides = HIDES.map((id) => STOPS.findIndex((s) => s.id === id) + 1);
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (IDLE[b.arch[i]] && b.hp[i] > 0 && lurks(w, i) && !hides.includes(w.trip!.stop[i]) && Math.hypot(b.x[i] - b.x[me], b.y[i] - b.y[me]) < ROAD_LIFE.idles) near.push(i);
    const others = near.length > 1 ? near.filter((i) => i !== this.spoke) : near, i = others[Math.floor(r() * others.length)];
    if (i === undefined) return undefined;
    this.spoke = i;
    const who = IDLE[b.arch[i]], two = who === 'goblin' && r() < ROAD_LIFE.talk && near.some((j) => j !== i && IDLE[b.arch[j]] === 'goblin' && Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]) < ROAD_LIFE.pair);
    return { x: b.x[i], y: b.y[i], group: 'attack', make: () => composeIdle(two ? 'pair' : who, r) };
  }

  private byGrave(w: World, x: number, y: number): boolean {
    if (this.graves?.def !== w.def) this.graves = { def: w.def, at: w.def.markers.filter((m) => m.id.includes('-grave-')) };
    return this.graves!.at.some((m) => Math.hypot(m.x - x, m.y - y) < ROAD_LIFE.grave);
  }
}
