/**
 * The ordinary wizard, who plays the futures that pressure is measured by: it walks some way for a second or so and casts any spell a player
 * might, at a player's pace and with a player's hand, and looks ahead at nothing. README.md beside this file.
 */
import { challengeNow, restore, step, ARCHETYPES, BTN, KIND, MAX_SEATS, N_EL, NO_INPUT, PHASE, type PlayerInput, type Snapshot, type World } from '../../packages/sim/src';
import { concMax } from '../../packages/sim/src/world';
import { clearWay } from '../../packages/sim/src/nav';
import { plainInput } from '../../packages/client/src/match-log';
import { Mind, SKILLS, AWAY, STAY } from '../wizard/mind';

/** How often it does each kind of thing. An assumption: another mix moves the curve's height more than its shape (README.md). */
export const WEIGHT: Record<string, number> = { shoot: 3, burst: 3, place: 2, ring: 2, spray: 1, glyph: 0.4, blink: 1, heal: 1.5, ward: 1.5, wall: 0.5, aura: 0.4, turret: 0.4, blows: 0.4, weapon: 0, sent: 6 };
export const foesIn = (w: World) => { const b = w.bodies, f: number[] = []; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) f.push(i); return f; };
const rest = Array.from({ length: MAX_SEATS - 1 }, () => NO_INPUT);
export interface Future { /** Share of the health it began with, each half second (0 once fallen). */ hp: number[]; /** x, y each half second. */ at: number[]; /** Share of the enemies' health still there, each half second. */ foe: number[]; /** What each kind did to it, shares of full health. */ by: Record<string, number>; /** Its first act. */ did: string; }
export interface Opts { secs: number; came?: boolean; /** What this future's world does besides its own rules, before each tick. */ each?: (w: World, t: number) => void }

/** An ordinary wizard: picks a way to walk every second or so and a spell when its hands are free, with a player's pace and hand, and looks ahead at nothing. */
export class Ordinary {
  private m: any; private r = 1; private way = 0; private first = '';
  /** `how`: another ordinary wizard, to see what rests on this one. `walks` never casts, `quick` casts three times as often, `stands` stays where it is. */
  constructor(public w: World, private how: '' | 'walks' | 'quick' | 'stands' = '') { this.m = new Mind(w, { ...SKILLS.player, leap: 14 } as never, 1, 0, () => w); }
  private rnd(): number { this.r = (Math.imul(this.r, 1664525) + 1013904223) >>> 0; return this.r / 2 ** 32; }
  private pick<Q>(list: readonly (readonly [Q, number])[]): Q { let u = this.rnd() * list.reduce((p, q) => p + q[1], 0); for (const [q, v] of list) if ((u -= v) <= 0) return q; return list.at(-1)![0]; }
  play(snap: Snapshot, seed: number, o: Opts, now?: PlayerInput, edit?: (w: World) => void): Future {
    const w = this.w, b = w.bodies, s = w.seats, m = this.m; restore(w, snap); edit?.(w);
    this.r = (Math.imul(seed + 1, 2654435761) ^ 0x5bd1e995) >>> 0; for (let i = 0; i < 4; i++) this.rnd();
    w.rng[0] = (w.rng[0] ^ Math.imul(seed + 7, 2246822519)) >>> 0; const made = w.mode.id === "challenge"; if (made && o.came) w.enc.state[1] |= 0x7fff00; w.nav.timer[0] = 1e6;
    const h0 = Math.max(1, b.hp[0]), x0 = b.x[0], y0 = b.y[0], f: Future = { hp: [], at: [], foe: [], by: {}, did: '' }, full = b.maxHp[0], sumOf = () => foesIn(w).reduce((p, i) => p + b.hp[i], 0), e0 = sumOf() || 1; let left = 1;
    m.s = { act: null, keys: [], key: 0, hold: 0, rest: Math.floor(this.rnd() * 45), way: 0, side: this.rnd() < 0.5 ? 1 : -1, cx: now ? now.aimX / 32 : 0, cy: now ? now.aimY / 32 : 3, late: 0 };
    // what it was already doing it goes on with for a while, half of the time
    let on = now && s.phase[0] === PHASE.channel && this.rnd() < 0.5 ? Math.floor(this.rnd() * 60) : 0, turn = 0, low = 1, stuck = 0;
    for (let t = 1; t <= o.secs * 60; t++) {
      if (!made) w.enc.state[2] = 0; if (low > 0 && (!made || !challengeNow(w)!.over)) {
        const foes = foesIn(w); let input: PlayerInput = NO_INPUT;
        if (on > 0) { on--; input = now!; } else if (foes.length) {
          if (turn-- <= 0) { turn = 40 + Math.floor(this.rnd() * 70); m.s.way = this.how === 'stands' ? STAY : this.pick([[0, 1], [1, 2], [2, 1], [4, 1], [STAY, 2], ...Array.from({ length: 8 }, (_, q) => [AWAY + q, 1] as [number, number])]); }
          const idle = !m.s.act && m.s.rest <= 0 && s.phase[0] === PHASE.idle;
          if (idle) {
            // a spell it has ready goes off, whatever it is; otherwise any it could cast, kinds first
            if (s.queueLen[0]) { const i = foes.reduce((p, q) => (Math.hypot(b.x[q] - b.x[0], b.y[q] - b.y[0]) < Math.hypot(b.x[p] - b.x[0], b.y[p] - b.y[0]) ? q : p)); m.s.act = { name: 'sent', els: [], button: this.pick([[BTN.force, 3], [BTN.weapon, 3], [BTN.area, 2], [BTN.self, 1]]), hold: 50, at: i, ox: 0, oy: 0 }; Object.assign(m.s, { keys: [], key: 0, late: 0, hold: 50 }); if (++stuck > 2) { input = { ...NO_INPUT, buttons: BTN.clear }; stuck = 0; m.s.act = null; } }
            else {
              stuck = 0; const all = (this.how === 'walks' ? [] : m.ideas(w)) as { name: string; els: number[]; hold: number }[], kinds = [...new Set(all.map((a) => a.name))].map((n) => [n, WEIGHT[n] ?? 0.3] as [string, number]).filter((q) => q[1] > 0);
              if (kinds.length) { const n = this.pick(kinds), a = this.pick(all.filter((q) => q.name === n).map((q) => [q, 1] as [typeof q, number])); Object.assign(m.s, { act: a, keys: [...a.els], key: 0, late: 0, hold: a.hold }); } else m.s.rest = 15;
            }
            if (!this.first && m.s.act) { this.first = m.s.act.name; }
          }
          if (m.s.act && m.s.act.at >= 0 && !b.kind[m.s.act.at]) m.s.act = m.s.keys.length || s.queueLen[0] ? { ...m.s.act, at: foes[0] } : null;
          if (!input.buttons) input = m.act(w, m.s, foes);
          if (!m.s.act && m.s.rest > 60) m.s.rest = this.how === 'quick' ? 10 + Math.floor(this.rnd() * 50) : 30 + Math.floor(this.rnd() * 150); // (its pace: a spell every two to four seconds)
        }
        o.each?.(w, t); input = plainInput(input); step(w, [input, ...rest]); for (const e of w.events) if (e.kind === 'hit' && e.who === 0 && e.amount) { const by = e.by ?? e.src ?? -1, q = by >= MAX_SEATS ? ARCHETYPES[b.arch[by]]?.id ?? '?' : 'ground'; f.by[q] = +((f.by[q] ?? 0) + e.amount / full).toFixed(3); } low = b.hp[0] <= 0 || b.downed[0] ? 0 : Math.min(1, b.hp[0] / h0);
      }
      if (t % 30 === 0) { if (low > 0) left = sumOf() / e0; f.foe.push(+left.toFixed(3)); f.hp.push(+low.toFixed(3)); f.at.push(+(b.x[0] - x0).toFixed(1), +(b.y[0] - y0).toFixed(1)); }
    }
    f.did = this.first; this.first = ''; return f;
  }
}
/** What a formula could go by. */
export function look(w: World): Record<string, unknown> {
  const b = w.bodies, s = w.seats, x = b.x[0], y = b.y[0], max = b.maxHp[0];
  const foes = foesIn(w).map((i) => [ARCHETYPES[b.arch[i]].id, +(b.x[i] - x).toFixed(2), +(b.y[i] - y).toFixed(2), +b.r[i].toFixed(2), +(b.hp[i] / b.maxHp[i]).toFixed(2), +clearWay(w, x, y, b.x[i], b.y[i]), b.ai[i], i]);
  const shut = Array.from({ length: 16 }, (_, q) => +!clearWay(w, x, y, x + 6 * Math.cos(q * Math.PI / 8), y + 6 * Math.sin(q * Math.PI / 8)));
  return { x: +x.toFixed(2), y: +y.toFixed(2), hp: +(b.hp[0] / max).toFixed(3), conc: +(s.conc[0] / concMax(w, 0)).toFixed(3), runes: Array.from(s.runes.slice(0, N_EL)).map((q) => +q.toFixed(2)), queue: s.queueLen[0], ward: +!!s.ward[0], aura: +!!s.aura[0], foes, shut };
}

