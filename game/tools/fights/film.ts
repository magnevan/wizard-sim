/**
 * Films a fight for the storyboard (board.mjs): who was where ten times a second, every spell, and every loss of health. It only reads the
 * world, so a replayed report and a scripted fight are filmed the same way.
 */
import { ARCHETYPES, KIND, MAX_SEATS, N_EL, WALL, type World } from '../../packages/sim/src';

export interface Unit { id: number; kind: string; max: number; r: number; /** t, x, y, health. */ at: [number, number, number, number][]; /** When and where it died. */ died?: [number, number, number] }
export interface Film {
  secs: number;
  you: { max: number; /** t, x, y, health, runes. */ at: [number, number, number, number, number][] };
  units: Unit[];
  /** t, its name, where the wizard stood and where it aimed. */
  casts: [number, string, number, number, number, number][];
  /** t, who dealt it (a unit's id, -1 for the ground, burning and its own spells), how much. */
  hurt: [number, number, number][];
  /** t, who lost it, how much. */
  dealt: [number, number, number][];
  /** t, how much. */
  healed: [number, number][];
  /** Rock near where the wizard went: x1, y1, x2, y2. */
  rock: [number, number, number, number][];
  /** When the wizard fell, or would have. */
  falls: number[];
}
const EVERY = 6, r1 = (n: number): number => Math.round(n * 10) / 10, r2 = (n: number): number => Math.round(n * 100) / 100;

export class Camera {
  readonly film: Film;
  private t = 0;
  private last = new Map<number, { unit: Unit; hp: number }>();
  /** Who last stood in each slot, alive or dead: an arrow can land after its archer fell. */
  private who = new Map<number, number>();
  private hp: number;
  /** `only`: the units of this fight, if the world has others. `whole`: the wizard's health is put back by whoever drives the fight, so count it here. */
  constructor(w: World, private only?: (w: World, i: number) => boolean, private whole = false) {
    this.hp = w.bodies.hp[0];
    this.film = { secs: 0, you: { max: w.bodies.maxHp[0], at: [] }, units: [], casts: [], hurt: [], dealt: [], healed: [], rock: [], falls: [] };
    this.look(w);
  }
  /** After every step. `lost`: what the wizard lost in it, if `whole`. */
  tick(w: World, aim: readonly [number, number], lost = 0): void {
    const b = w.bodies, f = this.film, t = r2(++this.t / 60);
    for (const [i, u] of this.last) {
      const gone = b.kind[i] !== KIND.enemy || b.hp[i] <= 0, now = gone ? 0 : b.hp[i];
      if (now < u.hp - 0.05) f.dealt.push([t, u.unit.id, r1(u.hp - now)]);
      u.hp = now;
      if (gone) { u.unit.died = [t, r1(b.x[i]), r1(b.y[i])]; this.last.delete(i); }
    }
    for (const e of w.events) if (e.kind === 'hit' && e.who === 0 && e.amount) { const by = e.by ?? e.src ?? -1; f.hurt.push([t, this.who.get(by) ?? -1, r1(e.amount)]); }
    // a spell counts from the tick it goes off
    for (const e of w.events) if (e.kind === 'cast' && e.who === 0) f.casts.push([t, e.text ?? 'Spell', r1(b.x[0]), r1(b.y[0]), r1(b.x[0] + aim[0] / 32), r1(b.y[0] + aim[1] / 32)]);
    if (this.whole) { this.hp -= lost; if (this.hp <= 0) { f.falls.push(t); this.hp = b.maxHp[0]; } } else {
      if (b.hp[0] > this.hp + 0.05) f.healed.push([t, r1(b.hp[0] - this.hp)]);
      if (b.hp[0] <= 0 && this.hp > 0) f.falls.push(t);
      this.hp = b.hp[0];
    }
    if (this.t % EVERY === 0) this.look(w);
    f.secs = t;
  }
  /** Keeps the rock the wizard came near: the room's own, and any that stands in the world. */
  ground(w: World, rock: readonly (readonly number[])[] = []): Film {
    const wl = w.walls, own = Array.from(wl.type, (q, k) => (q === WALL.rock ? [wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]] : [])).filter((q) => q.length), way = this.film.you.at.filter((_, k) => k % 10 === 0);
    this.film.rock = [...rock, ...own].filter((q) => way.some((p) => Math.hypot((q[0] + q[2]) / 2 - p[1], (q[1] + q[3]) / 2 - p[2]) < 24)).map((q) => q.map(r1) as [number, number, number, number]);
    return this.film;
  }
  private look(w: World): void {
    const b = w.bodies, t = r2(this.t / 60), s = w.seats;
    let runes = 0; for (let e = 0; e < N_EL; e++) runes += s.runes[e];
    this.film.you.at.push([t, r2(b.x[0]), r2(b.y[0]), r1(this.hp), r1(runes)]);
    for (let i = MAX_SEATS; i < b.kind.length; i++) {
      if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0 || (this.only && !this.only(w, i) && !this.last.has(i))) continue;
      let u = this.last.get(i);
      if (!u) { const a = ARCHETYPES[b.arch[i]]; u = { unit: { id: this.film.units.length, kind: a.id, max: r1(b.maxHp[i]), r: r2(b.r[i]), at: [] }, hp: b.hp[i] }; this.film.units.push(u.unit); this.last.set(i, u); this.who.set(i, u.unit.id); }
      u.unit.at.push([t, r2(b.x[i]), r2(b.y[i]), r1(b.hp[i])]);
    }
  }
}
