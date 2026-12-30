/**
 * Test wizards who play the land of the oath (oath-land.ts) from its first knight to its last fight: along the roads from place to place, by
 * the way each is meant to be won, and hurt by what hurts them. For oath-land.test.ts and for the lands dealt when the game is published
 * (scripts/deal-lands.mjs).
 */
import {
  AI, ARCH, BTN, DOOR_IS, EL, FORM, KIND, MAX_SEATS, N_EL, NO_INPUT, STOPS, STOP_PHASE, createWorld, doorsNow, formNow, knightsWon, doorsSaved, markerOf, newBotMemory, oathNow, oathSite, quantize, step, stopPhase, stopsNow, swornBody, taleEnded, type BotMemory, type PlayerInput, type Room, type World,
} from '../src';
import { clearWay, wayTo } from '../src/nav';
import { byRoad } from './furrow-walk';
import { oathOnce, party } from './oath-party';

type Pt = readonly [number, number];
type Spell = [number[], number, number];
/** One of its places: s it took from the first blow, how often somebody fell there, and how often all of them did. */
export interface Place { id: string; won: boolean; secs: number; falls: number; again: number }
export interface Walked { ended: boolean; why: string; secs: number; places: Place[]; knights: number; saved: number; falls: number }
const off = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

/** Up to four who walk from place to place, fight whoever is about, and help each other up. */
export class Walker {
  /** Whom they leave alone. */ spares: (i: number) => boolean = () => false;
  readonly minds: BotMemory[] = Array.from({ length: MAX_SEATS }, newBotMemory);
  private aims: [number, number, number][] = Array.from({ length: MAX_SEATS }, () => [0, 0, -1]);
  private still = Array.from({ length: MAX_SEATS }, () => [0, 0, 0]);
  private round = Array.from({ length: MAX_SEATS }, (_, k) => ({ way: k % 2 ? -1 : 1, runs: true, stuck: 0, x: 0, y: 0 }));
  falls = 0;
  constructor(readonly w: World, readonly watch?: (w: World, what: string) => void) {}
  foes(): number[] { const b = this.w.bodies, out: number[] = []; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && b.arch[i] !== ARCH.lamp && b.arch[i] !== ARCH.door && !this.spares(i)) out.push(i); return out; }
  /** Seat s on its way to (x, y), or in a fight on the way there. `far`: u off that it takes somebody on. */
  private input(s: number, x: number, y: number, far: number, goal: string): PlayerInput {
    const w = this.w, b = w.bodies, m = this.minds[s], me: Pt = [b.x[s], b.y[s]];
    if (!w.seats.active[s] || b.downed[s]) { m.plan = []; m.hold = 0; return NO_INPUT; }
    const has = (...els: number[]): boolean => els.every((el) => w.seats.runes[s * N_EL + el - 1] >= 1);
    const go = (tx: number, ty: number): { moveX: number; moveY: number } => { const [ax, ay] = off(...me, tx, ty) < 0.5 ? me : wayTo(w, s, tx, ty), dx = ax - me[0], dy = ay - me[1], l = Math.hypot(dx, dy); return l < 0.2 ? { moveX: 0, moveY: 0 } : { moveX: (dx / l) * 127, moveY: (dy / l) * 127 }; };
    const sworn = (k: number): number => (w.oath ? swornBody(w, k) : -1), spear = sworn(1), shield = sworn(2), counts = sworn(4), levy = stopPhase(w, 'steinar') === STOP_PHASE.fight && this.foes().some((i) => i !== counts && off(b.x[i], b.y[i], ...me) < 26);
    // (nobody hits whoever stands behind that shield, or waits)
    let foe = this.foes().filter((i) => !(i === shield && spear >= 0) && !(i === counts && levy)).sort((p, q) => off(...me, b.x[p], b.y[p]) - off(...me, b.x[q], b.y[q]))[0] ?? -1, fd = foe < 0 ? 99 : off(...me, b.x[foe], b.y[foe]) - b.r[foe];
    const mate = [0, 1, 2, 3].find((i) => i !== s && w.seats.active[i] && b.downed[i] && off(...me, b.x[i], b.y[i]) < 20);
    const row = w.oath ? formNow(w, FORM.row) : null, door = row && doorsNow(w).filter((d) => d.form === FORM.row && d.is === DOOR_IS.up && !d.burnt).sort((p, q) => off(...me, p.x, p.y) - off(...me, q.x, q.y))[0], dd = door ? off(...me, door.x, door.y) : 99;
    // (as long as he drums the others keep getting up: a pair of them goes for him, one alone too once nobody is at their throat)
    const drummer = foe >= 0 && fd > 2.2 ? this.foes().find((i) => b.arch[i] === ARCH.deadDrummer && off(...me, b.x[i], b.y[i]) < 14) : undefined; if (drummer !== undefined) { foe = drummer; fd = off(...me, b.x[foe], b.y[foe]) - b.r[foe]; }
    let move = go(x, y), at: [number, number, number] = this.aims[s], cast: Spell | null = null;
    const harm = (d: number): Spell | null => (d < 5.5 && has(EL.fire, EL.arcane) ? [[EL.fire, EL.arcane], BTN.force, 70] : d < 7 && has(EL.arcane, EL.lightning) ? [[EL.arcane, EL.lightning], BTN.force, 70] : d < 8 && has(EL.earth) ? [[EL.earth], BTN.force, 20] : d < 5 && has(EL.lightning) ? [[EL.lightning], BTN.force, 60] : d < 4 && has(EL.fire) ? [[EL.fire], BTN.force, 60] : d < 8 && has(EL.arcane) ? [[EL.arcane], BTN.force, 60] : d < 6 && has(EL.water) ? [[EL.water], BTN.force, 40] : null);
    if (b.hp[s] < 50 && has(EL.life)) { cast = [[EL.life], BTN.self, 2]; at = [me[0] + 1, me[1], -1]; }
    else if (mate !== undefined && has(EL.life) && fd > 3) { const d = off(...me, b.x[mate], b.y[mate]); if (d > 2.5) move = go(b.x[mate], b.y[mate]); if (d < 4) { cast = [[EL.life], BTN.force, 80]; at = [b.x[mate], b.y[mate], mate]; } }
    else if (dd < 9 && dd < fd) { at = [door!.x, door!.y, -2]; const dx = me[0] - door!.x, dy = me[1] - door!.y, l = Math.hypot(dx, dy) || 1; move = dd < 5 ? go(me[0] + (dx / l) * 3, me[1] + (dy / l) * 3) : { moveX: 0, moveY: 0 }; cast = dd < 6.5 && has(EL.fire) ? [[EL.fire], BTN.force, 60] : has(EL.earth) ? [[EL.earth], BTN.force, 20] : null; }
    else if (fd < far && clearWay(w, ...me, b.x[foe], b.y[foe])) {
      at = [b.x[foe], b.y[foe], foe];
      const ux = (me[0] - at[0]) / (fd + b.r[foe] || 1), uy = (me[1] - at[1]) / (fd + b.r[foe] || 1), blow = b.ai[foe] === AI.windup, keeps = b.arch[foe] === ARCH.oathSpear ? 5 : b.arch[foe] === ARCH.oathSword ? 3.4 : 4;
      if (foe === spear && shield >= 0) {
        // round to where his brother isn't, right behind him, and then at him until the shield is there again: one goes one way and the next the other, and back where a wall is in the way
        const a = Math.atan2(me[1] - at[1], me[0] - at[0]), guard = Math.atan2(b.y[shield] - at[1], b.x[shield] - at[0]), gap = Math.abs(Math.atan2(Math.sin(a - guard), Math.cos(a - guard))), r = this.round[s];
        if (gap > 2.4) r.runs = false; else if (gap < 1.4) r.runs = true;
        if (!r.runs) r.stuck = 0; else if (off(...me, r.x, r.y) < 0.02 && ++r.stuck > 40) { r.way = -r.way; r.stuck = 0; }
        r.x = me[0]; r.y = me[1];
        const to = a + r.way * 0.7; if (r.runs) move = go(at[0] + Math.cos(to) * (keeps + 0.5), at[1] + Math.sin(to) * (keeps + 0.5)); else move = fd < keeps - 1 ? go(at[0] + Math.cos(a) * keeps, at[1] + Math.sin(a) * keeps) : { moveX: 0, moveY: 0 };
        if (!r.runs) cast = harm(fd);
      } else {
        const side = s % 2 ? 1 : -1;
        move = fd < keeps || blow ? go(me[0] + ux * 3 - uy * side * 2, me[1] + uy * 3 + ux * side * 2) : fd > keeps + 1.6 ? go(b.x[foe], b.y[foe]) : go(me[0] - uy * 2 * side, me[1] + ux * 2 * side);
        cast = harm(fd);
      }
    }
    // one that has stood still on its way for a second, wedged between two things, walks off some other way for a moment
    const l = this.still[s];
    if (off(l[0], l[1], ...me) > 0.8) { l[0] = me[0]; l[1] = me[1]; l[2] = 0; } else l[2]++;
    if (l[2] > 60 && (move.moveX || move.moveY)) { const a = Math.floor(l[2] / 45) * 2.4; move = { moveX: Math.cos(a) * 127, moveY: Math.sin(a) * 127 }; }
    const aim = m.plan.length || m.hold > 0 ? this.aims[s] : at, ax = aim[2] >= 0 ? b.x[aim[2]] : aim[0], ay = aim[2] >= 0 ? b.y[aim[2]] : aim[1], look = { aimX: (ax - me[0]) * 32, aimY: (ay - me[1]) * 32 };
    void goal;
    if (m.plan.length) return quantize({ ...NO_INPUT, ...move, ...look, press0: m.plan.shift()!, press1: m.plan.shift() ?? 0 });
    if (m.hold > 0) { m.hold--; return quantize({ ...NO_INPUT, ...move, ...look, buttons: m.button }); }
    if (m.rest > 0) { m.rest--; return quantize({ ...NO_INPUT, ...move, ...look }); }
    if (cast) { [m.plan, m.button, m.hold] = [[...cast[0]], cast[1], cast[2]]; m.rest = 14; this.aims[s] = at; }
    return quantize({ ...NO_INPUT, ...move, ...look });
  }
  tick(x: number, y: number, far = 11, goal = ''): void {
    const b = this.w.bodies, up = [0, 1, 2, 3].map((s) => !b.downed[s]);
    step(this.w, Array.from({ length: MAX_SEATS }, (_, s) => this.input(s, x + (s % 2) * 1.6, y + (s >> 1) * 1.6, far, goal)));
    for (let s = 0; s < MAX_SEATS; s++) if (this.w.seats.active[s] && up[s] && b.downed[s]) this.falls++;
    this.watch?.(this.w, goal);
  }
}

/** The places of the story on this land in the order a party meets them that goes to the nearest next one, and the king last. `skip`: those it walks by. */
export function playOath(id: Room, seats = 1, o: { seed?: number; skip?: readonly string[]; only?: readonly string[]; watch?: (w: World, what: string) => void } = {}): Walked {
  const w = createWorld(o.seed ?? 3, seats, { room: id, dummies: false }), b = w.bodies, p = new Walker(w, o.watch), at = (m: string): Pt => { const q = markerOf(w.def, m)!; return [q.x, q.y]; };
  const here = stopsNow(w).map((s) => STOPS[s.k]).filter((s) => s && s.id !== 'hollow' && s.at && !s.id.startsWith('calm') && !o.skip?.includes(s.id) && (!o.only || o.only.includes(s.id))), left = here.map((s) => s.id), out: Place[] = [], t0 = w.clock[0];
  const me = (): Pt => { const s = [0, 1, 2, 3].find((q) => w.seats.active[q] && !b.downed[q]) ?? 0; return [b.x[s], b.y[s]]; };
  const done = (why: string): Walked => ({ ended: taleEnded(w), why, secs: (w.clock[0] - t0) / 60, places: out, knights: knightsWon(w), saved: doorsSaved(w), falls: p.falls });
  /** Along the roads there. False if it takes far too long. */
  const goTo = (to: Pt, near: number, till: () => boolean, goal: string): boolean => {
    let way = byRoad(w, me(), to), n = 0;
    const most = 60 * (90 + way.length * 3);
    // (the time it takes to fight whoever is met on the way isn't the road's)
    for (; !till() && off(...me(), ...to) > near; n += p.foes().some((i) => off(...me(), b.x[i], b.y[i]) < 16) ? 0 : 1) {
      if (n > most) return false;
      while (way.length > 1 && off(...me(), ...way[0]) < 4) way.shift();
      if (w.clock[0] % 600 === 0) way = byRoad(w, me(), to);
      p.tick(...way[0], 11, goal);
    }
    return true;
  };
  while (left.length) {
    left.sort((c, d) => off(...me(), ...at(STOPS.find((s) => s.id === c)!.at)) - off(...me(), ...at(STOPS.find((s) => s.id === d)!.at)));
    const next = left.shift()!, s = STOPS.find((q) => q.id === next)!, to = at(s.at), f0 = p.falls;
    const over = (): boolean => stopPhase(w, next) === STOP_PHASE.won;
    if (!goTo(to, next === 'smallbarrows' ? 6 : 5, () => over() || stopPhase(w, next) === STOP_PHASE.fight, next)) return done(`${next} isn't reached from ${me().map(Math.round)}`);
    const from = w.clock[0]; let again = 0, was = stopPhase(w, next), n = 0;
    for (; !over() && n < 60 * 240; n++) {
      const foes = p.foes().filter((i) => w.trip!.stop[i] === STOPS.indexOf(s) + 1), i = foes.sort((c, d) => off(...me(), b.x[c], b.y[c]) - off(...me(), b.x[d], b.y[d]))[0];
      const row = next === 'doorbridge' ? formNow(w, FORM.row) : null;
      p.tick(...(i !== undefined ? [b.x[i], b.y[i]] as const : row ? [row.x, row.y] as const : to), 14, next);
      const now = stopPhase(w, next); if (was === STOP_PHASE.fight && (now === STOP_PHASE.ahead || now === STOP_PHASE.laid)) again++; was = now;
    }
    out.push({ id: next, won: over(), secs: Math.round((w.clock[0] - from) / 60), falls: p.falls - f0, again });
    for (let k = 0; k < 180; k++) p.tick(...me(), 11, next);
  }
  if (o.only) return done('');
  // and the king: the walk to his hollow, and the fight as the room's own party plays it
  const site = oathSite(w), f0 = p.falls;
  if (!goTo([site.out.x, site.out.y + 4], 5, () => false, 'hollow')) return done(`the hollow isn't reached from ${me().map(Math.round)}`);
  const from = w.clock[0], team = party(); let again = 0, round = 1, spent = 0;
  for (let n = 0; n < 60 * 1500 && !taleEnded(w); n++) {
    oathOnce(w, team); o.watch?.(w, 'hollow');
    const now = oathNow(w)!; if (now.phase === 0 && spent > 0) again++; spent = now.phase; round = Math.max(round, now.round);
    if (!formNow(w, FORM.ring) && off(...me(), site.mid.x, site.mid.y) > 40) { if (!goTo([site.out.x, site.out.y + 3], 4, () => false, 'hollow')) return done('the way back to the hollow'); }
  }
  p.falls += team.falls;
  out.push({ id: 'hollow', won: taleEnded(w), secs: Math.round((w.clock[0] - from) / 60), falls: p.falls - f0, again });
  return done(taleEnded(w) ? '' : `the king stands in round ${round}`);
}
