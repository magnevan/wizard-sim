/** A fight on a bare field, built and watched second by second: the wizard of `mind.ts` plays it, `Ordinary` plays the futures. Runs in a page or in node. */
import { createWorld, loadRoom, snapshotInto, step, ARCH, ARCHETYPES, BTN, EL, KIND, MAX_SEATS, N_EL, NO_INPUT, type Snapshot, type World } from '../../packages/sim/src';
import { FOE_STAGE, startFoes } from '../../packages/sim/src/foes';
import { concMax } from '../../packages/sim/src/world';
import { createTerrain } from '../../packages/sim/src/terrain';
import { spawnEnemy } from '../../packages/sim/src/spawn';
import { plainInput } from '../../packages/client/src/match-log';
import { Mind, SKILLS } from '../wizard/mind';
import { Ordinary, type Future } from './ordinary';
export const ready = loadRoom('foes');
export type Foe = [kind: string, x: number, y: number];
export interface Setup { foes: Foe[]; rocks?: number[][]; hp?: number; conc?: number; runes?: number; ward?: boolean; seed?: number }
const WHO: Record<string, number> = { goblin: ARCH.swarmer, archer: ARCH.caster, brute: ARCH.brute, 'dead knight': ARCH.deadKnight, skeleton: ARCH.skeleton, shaman: ARCH.shaman };
const rest = Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT);
export function field(o: Setup): World {
  const w = createWorld(o.seed ?? 5, 1, { room: 'foes', dummies: false }), b = w.bodies, s = w.seats; startFoes(w, FOE_STAGE.line);
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  b.x[0] = b.y[0] = 0; if (o.rocks?.length) w.terrain = createTerrain({ ...w.def, rock: [...w.def.rock, ...o.rocks as never] });
  if (o.ward) for (let t = 0; t < 40; t++) { step(w, [{ ...NO_INPUT, press0: t === 2 ? EL.shield : 0, buttons: t > 6 && t < 12 ? BTN.self : 0 }, ...rest]); w.enc.state[2] = 0; }
  if (o.hp !== undefined) b.hp[0] = o.hp * b.maxHp[0]; if (o.conc !== undefined) s.conc[0] = o.conc * concMax(w, 0);
  if (o.runes !== undefined) [EL.fire, EL.arcane, EL.lightning, EL.cold, EL.earth, EL.water, EL.life].forEach((e, i) => { s.runes[e - 1] = i < o.runes! ? 1 : 0; });
  for (const [who, x, y] of o.foes) spawnEnemy(w, WHO[who], b.x[0] + x, b.y[0] + y); return w;
}
/** Futures of one moment. */
export class Seer { private who: Ordinary; constructor(rocks?: number[][]) { this.who = new Ordinary(field({ foes: [], rocks })); } play(snap: Snapshot, seed: number, secs = 6): Future { return this.who.play(snap, seed, { secs }); } }
/** s after which the last two fall by themselves, about as fast as a person catches them: the scripted wizard trails a lone archer for 30 (#1452). */
export const TIDY = 7;
/** Whether the last ones have been alone long enough to count as caught. `many`: there were more than two since the last group came. */
export const caught = (w: World, few: number, many: boolean): boolean => { if (!many || few < TIDY * 60) return false; const b = w.bodies; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.hp[i] = 0; return true; };
/** How far from the middle a group may come, u: the room's walls stand at 32 and 22. */
const IN = [30, 20], within = (v: number, k: number) => Math.max(-IN[k], Math.min(IN[k], v));
/** The fight itself, a tick at a time. */
export class Fight {
  w: World; mind: Mind; t = 0; came = 0; over = ''; lost = 0; private few = 0; private many = false;
  constructor(public groups: { at: number; left?: number; foes: Foe[] }[], o: Omit<Setup, 'foes'> & { level?: string }) { const make = () => field({ ...o, foes: [] }); this.w = make(); this.mind = new Mind(this.w, (SKILLS as any)[o.level ?? 'good'], o.seed ?? 5, 0, make, undefined, { waits: () => false, toward: () => undefined, middle: () => [0, 0], r: 10 } as never); this.send(); }
  private send() { const g = this.groups[this.came++], b = this.w.bodies; for (const [who, x, y] of g.foes) spawnEnemy(this.w, WHO[who], within((this.came > 1 ? b.x[0] : 0) + x, 0), within((this.came > 1 ? b.y[0] : 0) + y, 1)); this.many = false; }
  foes() { const b = this.w.bodies, f: number[] = []; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) f.push(i); return f; }
  tick(): void {
    if (this.over) return; const w = this.w, n = this.foes().length, g = this.groups[this.came];
    this.many ||= n > 2; this.few = n && n <= 2 ? this.few + 1 : 0; if (caught(w, this.few, this.many)) this.few = 0;
    if (g && (this.t >= g.at * 60 || n <= (g.left ?? 0))) this.send(); else if (!g && !n) { this.over = 'won'; return; }
    step(w, [plainInput(this.mind.next()), ...rest]); w.enc.state[2] = 0; this.t++; for (const e of w.events) if (e.kind === 'hit' && e.who === 0 && e.amount) this.lost += e.amount / w.bodies.maxHp[0];
    if (w.bodies.hp[0] <= 0 || w.bodies.downed[0]) this.over = 'lost';
  }
  /** The next group comes now. */
  next(): void { if (this.came < this.groups.length) this.send(); }
  snap(): Snapshot { return snapshotInto(this.w, null); }
}
export { ARCHETYPES, ARCH, MAX_SEATS, KIND, snapshotInto };
