/**
 * The room where fights are rated (?room=challenge&at=<fight id>): one fight of challenges/ in each world, begun whole, with the
 * runes, regen and falls of the roads. Each is at one of the PLACES along the first road through the wilds. With no fight named nobody is about, and once one is over nothing more comes: the client
 * asks about it and begins the next (challenge-panel.ts). Its enemies are the same however many play: a fight made for two is one of its own.
 *
 * All of its state is in enc.state: [1] which fight (NONE: none, MADE: the one in World.made, which its checkpoint held), and a bit from 8 up for each group that has come, [2] ticks since
 * it began (0: its enemies keep their places), [3] ticks since it was over, below 0 when it was lost. [0] stays 1: the downed stay down (sink.ts).
 * why: design/2026-12-28-fights-to-rate
 */
import { standsBy } from './archetypes';
import { clearHands } from './battery';
import { giveElement } from './casters';
import { CHALLENGE, FOE_ARCH } from './challenge-sizes';
import { CHALLENGES, PLACES, type Challenge, type Foe, type Foes } from './challenges';
import { WALL } from './compile';
import { RUNES, T } from './config';
import { EL, elementName, N_EL } from './elements';
import { CISTERN, callerKeeps, floodedGround, openGate, risesAt, shutGate } from './cistern';
import { withEnemyMagic } from './enemy-magic';
import { len } from './geom';
import type { Mode, Rest } from './mode';
import { MADE, checkpointOf, madeFight } from './made';
import { clearWay } from './nav';
import { PIECE, beginPiece, boon, hasPiece, newPiece, piecePending, pieceShare, tickPiece, wonByAct } from './set-piece';
import { forgetGear, handsGear, newGear, pressGear } from './gear';
import { takeGear } from './guards';
import { getUp } from './rally';
import { RIVAL_TIER } from './rival-tiers';
import { newRivals, spawnRival, spawnStandIn } from './rivals';
import { ROUTE } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnEnemy } from './spawn';
import { flees, forgetGang, gangBeaten, newGang, ofGang, tellGang } from './gang';
import { aloft, forgetHurl, newHurls } from './hurl';
import { strike } from './enemies';
import { THORNS, putThorns } from './thorns';
import { beginMight, beginPush, beginTwist, mightShare, pushSends, callersSend, forgetTwist, newTwist, stoneSends, tickTwist, twistRegen, hasTwist, keepsPost, outOfThorns, postOutside, tickOutside, TWIST } from './twists';
import { beginMine, mineSleeps, newMine, tickMine } from './mine';
import { GUARD_POST, beginPost, byHatch, climbing, newPost, tickPost } from './post';
import { beginStraw, newStraw, tickStraw } from './straw';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { wallAt } from './walls';
import { firstFoe, KIND, MAX_SEATS, MAX_WALLS, TERRAIN, alive, fillSeat, newSinks, type World } from './world';

/** Where groups that have come start in enc.state[1]. */
const CAME = 8;
const NONE = (1 << CAME) - 1;
/** s from the start in which a choice of weapons is taken though a fight begins at once: what each player chose comes with their first inputs. */
const LATE_CHOICE = 2;
/** None on an empty field. */
const fightOf = (w: World): Challenge | undefined => { const n = w.enc.state[1] & NONE; return n === MADE ? w.made ?? undefined : CHALLENGES[n]; };
const cameOf = (w: World): number => w.enc.state[1] >> CAME;

/** Everybody fight `f` can bring. */
const everyone = (f: Challenge): readonly Foes[] => [...f.groups.flatMap((g) => g.who), ...(f.again?.who ?? []), ...(f.sends?.groups.flat() ?? []), ...(f.push?.flow.groups.flat() ?? []), ...(f.acts ?? []).flatMap((a) => a.does.flatMap((e) => (e.do === 'bring' ? e.who : [])))];

/** Those still to beat (a war drum is none, and a highwayman who runs for it neither). */
function left(w: World): number {
  const b = w.bodies;
  let n = 0;
  for (let i = firstFoe(w); i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && alive(w, i) && b.hp[i] > 0 && !standsBy(b.arch[i]) && !flees(w, i)) n++;
  return n;
}

/**
 * Where each of a group comes in, so that no wizard sees them appear: as far out as the fight has them, on their side of whoever is farthest that way, and on open ground with a way to the wizards where there is
 * any near. Null with no wizard about.
 */
function waysIn(w: World, who: readonly Foes[], sx: number, sy: number): [x: number, y: number][] | null {
  const b = w.bodies, here: number[] = [], rows = w.def.height?.rows, c = CHALLENGE.sees;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard) here.push(s);
  const up = here.filter((s) => !b.downed[s]), on = up.length ? up : here; // (all down, and one may yet rise)
  if (!on.length) return null;
  const xs = on.map((s) => b.x[s]), left = Math.min(...xs), right = Math.max(...xs), mx = (left + right) / 2, my = on.reduce((n, s) => n + b.y[s], 0) / on.length;
  const level = (x: number, y: number): string | undefined => rows?.[Math.floor((y + w.def.h / 2) * 2)]?.[Math.floor((x + w.def.w / 2) * 2)], floor = level(b.x[on[0]], b.y[on[0]]);
  // (who is seen counts most, then who stands in something, then who has no straight way to the wizards)
  const ill = (x: number, y: number): number => (on.some((s) => Math.abs(x - b.x[s]) < c.side && y - b.y[s] > -c.up && y - b.y[s] < c.down) ? 100 : 0)
    + (Math.abs(x) > w.dims.w / 2 - 1 || Math.abs(y) > w.dims.h / 2 - 1 || level(x, y) !== floor || wallAt(w, x, y, 0.7, -1, true) >= 0 ? 10 : clearWay(w, x, y, mx, my) ? 0 : 1);
  let best: [number, number][] = [], least = Infinity;
  for (let n = 0; n < 60 && least > 0; n++) {
    const flip = n % 2 ? -1 : 1, by = [0, -5, 5, -10, 8][(n >> 1) % 5], far = Math.floor(n / 10) * 3;
    const spots = who.map(([, x, y]): [number, number] => { const out = flip * (x - sx); return [out < 0 ? left + out - far : right + out + far, my + y - sy + by]; });
    const bad = spots.reduce((n, [x, y]) => n + ill(x, y), 0);
    if (bad < least) { least = bad; best = spots; }
  }
  if (!least) return best;
  // (whoever would still be shut off from the wizards, as behind a long fence, comes in from the nearest spot all round them that is right: nobody finds a way round that)
  const set: [number, number][] = best.filter(([x, y]) => !ill(x, y));
  return best.map(([x, y]) => {
    if (!ill(x, y)) return [x, y];
    let to: [number, number] = [x, y], d = Infinity;
    for (let r = 0; r < 5; r++) for (let k = 0; k < 32; k++) {
      const down = sinTurns(k / 32), out = 2 + 3 * r, qx = mx + cosTurns(k / 32) * (c.side + out), qy = my + down * ((down < 0 ? c.up : c.down) + out), l = len(qx - x, qy - y);
      if (l < d && !ill(qx, qy) && set.every(([a, e]) => len(a - qx, e - qy) > 0.9)) { d = l; to = [qx, qy]; }
    }
    set.push(to);
    return to;
  });
}

/** One of them comes: an enemy wizard in a free seat (with every seat taken a cult priest comes for him), anybody else in a slot past the seats. */
function comes(w: World, who: Foes[0], x: number, y: number, face: number): number {
  const tier = RIVAL_TIER[who];
  const seat = tier === undefined ? -1 : spawnRival(w, tier, x, y, face);
  return seat >= 0 ? seat : tier === undefined ? spawnEnemy(w, FOE_ARCH[who], x, y, { face }) : spawnStandIn(w, x, y, face);
}

/** These come, each looking at the wizards. `later`: later than the fight began, from out of sight. `climbs`: s it takes each to get up out of the ground. */
function bring(w: World, they: readonly Foes[], later = true, climbs = 0): void {
  const f = fightOf(w)!, [sx, sy] = f.start ?? [0, 0], [px, py] = PLACES[f.place], ways = later && f.roams ? waysIn(w, they, sx, sy) : null;
  for (const [k, [who, x, y, el]] of they.entries()) {
    const [X, Y] = later && f.outside ? outOfThorns(w, k, they.length) : ways?.[k] ?? [px + x, py + y];
    const i = comes(w, who, X, Y, atan2Turns(sy - y, px + sx - X));
    if (i < 0) continue;
    if (later && f.outside) w.bodies.down[i] = T(TWIST.hedge.crawls);
    if (climbs) w.bodies.down[i] = T(climbs);
    if (el) giveElement(w, i, EL[el]);
    if (w.twist && who === 'powder goblin') w.twist.has[i] = 1;
    if (f.tough) w.bodies.hp[i] = w.bodies.maxHp[i] = w.bodies.maxHp[i] * f.tough;
  }
}

/** Number `n` of group `group` climbs out of the post's hatch at (x, y); false when that was all of them. */
function climb(w: World, group: number, n: number, x: number, y: number): boolean {
  const g = fightOf(w)!.groups[group];
  if (n >= g.who.length) return false;
  const [who, , , el] = g.who[n], side = (n % 3) - 1, i = comes(w, who, x + side * 0.5, y + 0.3, 0.25);
  if (i >= 0) { w.bodies.down[i] = T(GUARD_POST.climbs); if (el) giveElement(w, i, EL[el]); }
  return true;
}

/** Sets out fight `n` at its place. */
function setOut(w: World, n: number): void {
  const b = w.bodies, wl = w.walls, f = n === MADE ? w.made! : CHALLENGES[n], [px, py] = PLACES[f.place], sx = px + (f.start?.[0] ?? 0), sy = py + (f.start?.[1] ?? 0);
  // (from the last slot down, clear of those the wizards raise)
  f.rocks?.forEach(([x1, y1, x2, y2], r) => {
    const k = MAX_WALLS - 1 - r;
    wl.type[k] = WALL.rock; wl.owner[k] = TERRAIN; wl.born[k] = w.clock[0]; wl.hp[k] = wl.maxHp[k] = 1; wl.x1[k] = px + x1; wl.y1[k] = py + y1; wl.x2[k] = px + x2; wl.y2[k] = py + y2;
    wl.els.fill(0, k * N_EL, (k + 1) * N_EL);
  });
  let slot = MAX_WALLS - 1 - (f.rocks?.length ?? 0);
  if (f.straw) slot = beginStraw(w, f.straw.stacks, f.straw.keep, px, py, slot);
  if (f.water) { w.terrain = floodedGround(w.def, w.terrain, f); shutGate(w, f, slot--); }
  f.thorns?.forEach(([x1, y1, x2, y2]) => {
    const n = Math.ceil(len(x2 - x1, y2 - y1) / THORNS.piece), on = (u: number): [number, number] => [px + x1 + (x2 - x1) * u, py + y1 + (y2 - y1) * u];
    for (let q = 0; q < n; q++) { const [ax, ay] = on(q / n), [bx, by] = on((q + 1) / n); putThorns(w, slot--, { x1: ax, y1: ay, x2: bx, y2: by }); }
  });
  if (w.piece) beginPiece(w, f, px, py);
  if (w.mine) beginMine(w);
  if (f.twist) beginTwist(w, [f.twist].flat(), px + (f.push?.stone[0] ?? 0), py + (f.push?.stone[1] ?? 0), slot, f.stone);
  if (f.might) beginMight(w, f.might.at.map(([x, y]) => [px + x, py + y]), f.might.stays ?? 0);
  w.enc.state.set([1, n | (1 << CAME), 0, 0]);
  w.starts = Array.from({ length: MAX_SEATS }, (_, i): [number, number] => { const [x, y] = CHALLENGE.seats[i % CHALLENGE.seats.length]; return [sx + x, sy + y]; });
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1); clearHands(w, i); fillSeat(w, i); takeGear(w, i);
    if (f.spent) { // (from another fight, and still in it as Concentration goes: fighting.ts)
      w.seats.fought[i] = w.clock[0] + 1; w.seats.conc[i] = Math.min(w.seats.conc[i], f.spent.conc);
      for (const e of f.spent.runes) w.seats.runes[i * N_EL + EL[e] - 1] = 0;
    }
    [b.x[i], b.y[i]] = w.starts[i]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
  }
  forgetFalls(w);
  bring(w, f.groups[0].who, false);
  if (f.post) beginPost(w, f.post.doors, f.post.hatch, f.post.help, px, py, true);
  if (f.outside) postOutside(w);
  if (f.push) beginPush(w, f.push.lights.map(([x, y, size]) => [px + x, py + y, size === 'great']), sx, sy, 25);
}

/** Has a wizard been noticed: is one near somebody of the first group, or one of them hurt, gone, or casting at him? */
function noticed(w: World, sees: number): boolean {
  const b = w.bodies;
  if (left(w) < fightOf(w)!.groups[0].who.filter(([who]) => !standsBy(FOE_ARCH[who])).length) return true;
  for (let i = firstFoe(w); i < b.kind.length; i++) {
    if (b.kind[i] !== KIND.enemy) continue;
    if (b.hp[i] < b.maxHp[i] || w.magic!.cast[i]) return true;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !b.downed[s] && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < sees) return true;
  }
  return false;
}

/** Who stands farther along a way comes as the wizards get on. */
function comeAhead(w: World, f: Challenge): void {
  const b = w.bodies, st = w.enc.state, [px] = PLACES[f.place];
  let far = -Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !b.downed[s]) far = Math.max(far, b.x[s] - px);
  f.groups.forEach((g, k) => { if (g.past !== undefined && far >= g.past && !(cameOf(w) & (1 << k))) { st[1] |= 1 << (CAME + k); bring(w, g.who); } });
}
/** A push: who comes ahead as the wizards get on, and the flow. */
function pushOn(w: World, f: Challenge, push: NonNullable<Challenge['push']>): void {
  const b = w.bodies, [sx] = f.start ?? [0, 0];
  let about = 0;
  comeAhead(w, f);
  for (let i = firstFoe(w); i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !keepsPost(w, i)) about++;
  const { every, most, groups } = push.flow, nth = pushSends(w, about, every, most);
  if (nth >= 0) bring(w, groups[nth < groups.length ? nth : groups.length - 3 + ((nth - groups.length) % 3)].map(([who, x, y, el]): Foes => [who, nth % 2 ? 2 * sx - x : x, y, el]));
}

/** How many of those who send more stand. */
function sending(w: World, who: Foe): number { const b = w.bodies; let n = 0; for (let i = firstFoe(w); i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === FOE_ARCH[who] && b.hp[i] > 0) n++; return n; }

/** Nobody sends the dead: whoever is next comes through the gate, and with nobody next everybody falls. True: it is won. */
function nextCaller(w: World, f: Challenge): boolean {
  if (sending(w, f.sends!.while)) return false;
  const k = f.groups.findIndex((g, q) => g.next && !(cameOf(w) & (1 << q))), b = w.bodies;
  if (k >= 0) { w.enc.state[1] |= 1 << (CAME + k); openGate(w, f); bring(w, f.groups[k].who, false); return false; }
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.hp[i] = 0;
  return true;
}

/** More come for as long as somebody who sends them stands (Challenge.sends). */
function sent(w: World, f: Challenge, { while: who, every, most, groups }: NonNullable<Challenge['sends']>): void {
  const t = w.enc.state[2], [sx] = f.start ?? [0, 0];
  if (t % T(every)) return;
  const senders = sending(w, who);
  for (let c = 0, nth = t / T(every) - 1; c < senders && left(w) < most; c++, nth++) if (f.water) bring(w, risesAt(w, f, groups[nth % groups.length], nth), false, CISTERN.climbs); else bring(w, groups[nth % groups.length].map(([q, x, y, el]): Foes => [q, nth % 2 ? 2 * sx - x : x, y, el]));
}

function director(w: World): void {
  const st = w.enc.state, f = fightOf(w);
  st[0] = 1;
  tickSink(w);
  if (!f) return;
  if (st[3]) { st[3] += Math.sign(st[3]); return; }
  if (allDown(w)) { st[3] = -1; return; }
  if (w.straw && tickStraw(w)) { st[3] = -1; return; }
  if (w.piece) { const [px, py] = PLACES[f.place]; if (tickPiece(w, f, st[2] > 0, px, py, cameOf(w) === (1 << f.groups.length) - 1, () => left(w), (who) => bring(w, who, false, PIECE.climbs))) { st[3] = 1; return; } }
  if (w.twist && tickTwist(w, st[2] > 0, strike, f.might?.stays)) { st[3] = 1; return; }
  if (w.post && tickPost(w, st[2] > 0, (group, n, x, y) => climb(w, group, n, x, y))) { for (let i = firstFoe(w); i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0; st[3] = 1; return; }
  if (!st[2]) { if (f.sudden || (f.ready !== undefined && w.clock[0] >= T(f.ready)) || noticed(w, f.sees ?? CHALLENGE.near)) st[2] = 1; return; }
  st[2]++;
  if (gangBeaten(w) && f.groups.every((g) => g.who.every(([who]) => ofGang(FOE_ARCH[who])))) st[1] |= ((1 << f.groups.length) - 1) << CAME;
  tellGang(w, cameOf(w) === (1 << f.groups.length) - 1 && !f.sends && !f.push && !f.again);
  if (f.outside && tickOutside(w, cameOf(w) === (1 << f.groups.length) - 1)) st[1] |= ((1 << f.groups.length) - 1) << CAME;
  if (f.push) return pushOn(w, f, f.push);
  if (f.water && nextCaller(w, f)) { st[3] = 1; return; }
  if (w.mine) {
    if (!tickMine(w)) return comeAhead(w, f);
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0;
    st[3] = 1;
    return;
  }
  if (f.sends) sent(w, f, f.sends);
  const came = cameOf(w), k = f.groups.findIndex((g, q) => !g.next && !(came & (1 << q))), still = left(w) + (climbing(w) ? 1 : 0) + piecePending(w, f);
  if (k < 0) {
    if (hasTwist(w, 'stone')) { const nth = stoneSends(w, still), from = f.stone ? f.groups.length - 3 : 1; if (nth >= 0) bring(w, f.groups[from + (nth % (f.groups.length - from))].who); }
    else if (!still) { if (!wonByAct(f)) st[3] = 1; }
    else if (f.again) {
      const more = callersSend(w, f.again.every), [sx] = f.start ?? [0, 0];
      if (more) bring(w, f.again.who.slice(0, more.callers).map(([who, x, y, el]): Foes => [who, more.nth % 2 ? 2 * sx - x : x, y, el]));
    }
    return;
  }
  const g = f.groups[k];
  if (still <= (g.left ?? 0) || (g.at !== undefined && st[2] >= T(g.at))) { if (g.hatch) { if (climbing(w)) return; byHatch(w, k); } else bring(w, g.who); st[1] |= 1 << (CAME + k); }
}

/** The fight that is on, or null on the empty field: how long it has lasted (s), whether it is over, and the s since. */
export function challengeNow(w: World): { fight: Challenge; secs: number; over?: 'won' | 'lost'; since: number } | null {
  const f = w.mode.id === 'challenge' ? fightOf(w) : undefined;
  if (!f) return null;
  const st = w.enc.state;
  return { fight: f, secs: st[2] / T(1), over: st[3] > 0 ? 'won' : st[3] < 0 ? 'lost' : undefined, since: Math.abs(st[3]) / T(1) };
}

/** Before anybody has noticed the wizards, each keeps to where they are. */
function waits(w: World, i: number): Rest | undefined {
  if (!w.enc.state[2] || keepsPost(w, i) || mineSleeps(w, i)) return [w.bodies.x[i], w.bodies.y[i]];
  const f = w.terrain.depth.length ? fightOf(w) : undefined;
  return f?.water && callerKeeps(w, f, i, f.groups.some((g, q) => !!g.next && (cameOf(w) & (1 << q)) !== 0));
}

export const CHALLENGE_MODE: Mode = withEnemyMagic({
  id: 'challenge',
  shaping: true,
  hunts: true,
  shades: true,
  indoors: (w) => { const f = fightOf(w); return !!(f?.indoors || f?.rooms); },
  state: (w, opts) => { w.gear = newGear(); w.wilds = newSinks(); w.made = madeFight(opts.checkpoint) ?? null; const f = w.made ?? CHALLENGES.find((q) => q.id === opts.checkpoint); if (f?.hurls) w.hurls = newHurls(); if (f && everyone(f).some(([who]) => ofGang(FOE_ARCH[who]))) w.gang = newGang(); if (f?.twist) w.twist = newTwist(); if (f?.post || f?.doors?.some((d) => d.bar)) w.post = newPost(); if (f?.straw) w.straw = newStraw(); if (f?.mine) w.mine = newMine(f); if (f && hasPiece(f)) w.piece = newPiece(); if (f && everyone(f).some(([who]) => RIVAL_TIER[who] !== undefined)) w.rivals = newRivals(); },
  // (the fights are no checkpoints: the start page lists those, and these grow with every round)
  setup: (w, opts) => { const n = w.made ? MADE : CHALLENGES.findIndex((f) => f.id === opts.checkpoint); if (n < 0) w.enc.state.set([1, NONE, 0, 0]); else setOut(w, n); },
  director,
  runeMax: (_w, _i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  press: (w, inputs) => pressGear(w, inputs, !w.enc.state[2] || w.clock[0] < T(LATE_CHOICE)),
  hands: handsGear,
  pools: (w) => [w.wilds!, w.gear!, ...(w.hurls ? [w.hurls] : []), ...(w.gang ? [w.gang] : []), ...(w.twist ? [w.twist] : []), ...(w.post ? [w.post] : []), ...(w.straw ? [w.straw] : []), ...(w.mine ? [w.mine.st] : []), ...(w.piece ? [w.piece] : []), ...(w.rivals ? [w.rivals] : [])],
  passes: aloft,
  onSpawn: (w, i) => { forgetGear(w, i); forgetHurl(w, i); forgetGang(w, i); forgetTwist(w, i); if (w.mine) w.mine.st.woke[i] = 0; },
  share: (w, i, src) => (w.twist ? mightShare(w, i, src) : 1) * (w.piece ? pieceShare(w, i, src) : 1),
  regen: (w, i) => { const own = w.enc.state[2] ? twistRegen(w, i) : undefined, k = boon(w, i, 'runes'); return k === 1 ? own : (own ?? RUNES.regen) * k; },
  enemies: { restAt: waits },
  reached: (w) => { const f = fightOf(w); return f && checkpointOf(f); },
});
