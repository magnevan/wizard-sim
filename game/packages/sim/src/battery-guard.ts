/**
 * The sergeant comes to the battery. As the second group of the fight on foot leaves the trees she runs in by the south
 * gate, goes to the goblin nearest a wizard, puts it on its back with the yard's round swing, and goes back to the gate.
 * From there she, one guard and whoever the party saved at the infirmary (patients.ts savedPatients) hold it. Once the
 * crystal is lit again one of them leaves to lead the party west (guide.ts, letGo).
 * The fight won, she walks up beside the crystal to speak of it, and stays there until she has sent the party west.
 *
 *   COME    along the road and through the gate, once; on a return or a later start they are at their posts already.
 *   CHARGE  hers alone, once for each start of the fight on foot. RAISE, SWING, LEAN: the yard's swing, slow as ever.
 *   POST    each stands at a spot of their own, goes only for what comes within GATE_HOLD.keep of it, and goes back.
 *
 * An archer within GATE_HOLD.answer of the post of whoever it is shooting at is answered: the guard raises his shield
 * towards it, which stops what comes from there, and she runs out, puts it on its back and comes back.
 *
 * They stand clear of the well because a wizard's nova reaches 7 u and hurts them. They can be hurt but not killed
 * (Mode.spares): at the last of their health they go down for GATE_HOLD.out s, and nothing goes for them meanwhile. Who is
 * who is in battery.post, what she is doing in battery.guard; their bodies are in the world only while a wizard is
 * within GATE_HOLD.leave of the gate. why: code/2026-12-22-sergeant-at-the-gate
 */
import { ARCH } from './archetypes';
import { siteOf } from './battery';
import { glassFront } from './battery-glass';
import { BSTEP } from './battery-waves';
import { BS } from './bout';
import { BODY, T } from './config';
import { DS, drumOver } from './drum';
import { EL } from './elements';
import { inFight } from './encounter';
import { angleDiff, len } from './geom';
import { addKnock } from './hit';
import { steer } from './nav';
import { savedPatients } from './patients';
import { PATIENTS, type Patient } from './patients-roster';
import { spawnAlly } from './spawn';
import { lineDone, saying, speakingFor } from './talk';
import { atan2Turns } from './trig';
import { AI, KIND, MAX_SEATS, alive, type World } from './world';
import { yardNear } from './yard-gate';

export const GATE_HOLD = {
  /** u south of the gate they come from; and from further down the road while a wizard would see them there. */
  road: 19, further: 34, seen: 22,
  /** u south of the gate from which she calls to the party. */
  hail: 6,
  /** u/s she runs in and charges, and follows with the maul up; how many times a soldier's pace the others run in. */
  run: 7, follow: 4, haste: 1.9,
  /** She charges a goblin this near a wizard and this near the gate (u: the lotuses at the far ends are within it), for this long at most (s: from down the road to the lotuses). */
  upon: 7, charge: 42, chase: 8,
  /** u from her goblin she stops to raise the maul; s it is up, falls, and lies there; u it reaches; s whoever it meets stays down, by the well and at the gate (where she swings again and again). */
  close: 2.4, raise: 1.2, swing: 0.6, lean: 1, reach: 4.5, floor: 3.5, floorHome: 1.5,
  /** u/s her swing pushes: it floors goblins and takes nothing from them. */
  knock: 6,
  /** u from their post within which they go for an enemy. */
  keep: 6,
  /** u from their post within which an archer shooting at them is answered, and the half-angle (turns) the guard's shield covers. */
  answer: 16, cover: 0.18,
  /** s one of them lies at the last of their health, and the share they get up with. */
  out: 4, upHp: 0.4,
  /** u: with no wizard this near the gate their bodies are gone, till one comes back. */
  leave: 60,
} as const;

/** battery.post: nobody of ours; her; the guard; from SAVED on, the patient PATIENTS[post - SAVED]. */
export const POST = { none: 0, her: 1, guard: 2, saved: 3 } as const;
/** battery.guard slots: what she is doing (GP), ticks at it, the goblin she is after or -1, whether they have come, whether she has charged (1), and the post (POST) of whoever has left to lead the party. */
export const GS = { phase: 0, t: 1, prey: 2, came: 3, charged: 4, left: 5 } as const;
export const GP = { post: 0, charge: 1, raise: 2, swing: 3, lean: 4 } as const;

export const newGuard = () => new Int32Array([GP.post, 0, -1, 0, 0, POST.none]);

/** Where they stand, u from the gate's middle: she in the middle, the guard, then whoever was saved. */
const SPOTS: readonly (readonly [number, number])[] = [[0, -3.8], [3.4, -3.6], [-3.4, -3.6], [6.6, -3.4], [-6.6, -3.4]];

/** Who of the saved comes: the ones who were sinking, who are soldiers and stand by the well since. */
export const comrades = (w: World): Patient[] => savedPatients(w).filter((p) => p.sinking);
/** The patient body i was, as an index into PATIENTS, or -1 (the view draws them as the same person). */
export const comradeAt = (w: World, i: number): number => w.battery && w.bodies.kind[i] === KIND.ally ? Math.max(-1, w.battery.post[i] - POST.saved) : -1;
export const comradeOf = (w: World, i: number): Patient | undefined => PATIENTS[comradeAt(w, i)];
export const atGate = (w: World, i: number): boolean => !!w.battery && w.battery.post[i] !== POST.none && w.bodies.kind[i] === KIND.ally;
/** Her body here, or -1. */
export function sergeantAtGate(w: World): number {
  const i = w.battery ? w.battery.post.indexOf(POST.her) : -1;
  return i >= 0 && atGate(w, i) ? i : -1;
}

/** Where she stands to speak of the crystal, u from its middle: beside it, where whoever she speaks to sees her. */
const BY_CRYSTAL = [5, 0.5] as const;
/** The fight is won and she has more to say: she is up by the crystal, until she has sent the party west. */
const hasWord = (w: World): boolean => !!w.talk && w.enc.state[1] >= BSTEP.after && !lineDone(w, 'goWest');
/** Is she where she speaks of the crystal? */
export function byCrystal(w: World): boolean {
  const i = sergeantAtGate(w), at = i >= 0 && hasWord(w) ? guardPost(w, i) : undefined;
  return !!at && len(w.bodies.x[i] - at[0], w.bodies.y[i] - at[1]) < 0.5;
}

/** Body i's own spot, or undefined when it holds none here (EnemyRules.allyPost). */
export function guardPost(w: World, i: number): [number, number] | undefined {
  if (!atGate(w, i)) return undefined;
  const p = w.battery!.post[i], { south, well } = siteOf(w.def), gate = south!;
  if (p === POST.her && well && hasWord(w)) return [well[0] + BY_CRYSTAL[0], well[1] + BY_CRYSTAL[1]];
  const at = SPOTS[p < POST.saved ? p - POST.her : 2 + comrades(w).indexOf(PATIENTS[p - POST.saved])] ?? SPOTS[0];
  return [gate[0] + at[0], gate[1] + at[1]];
}
/** The archer shooting at the gate's people that they answer (the nearest to whom it shoots at), or -1. One on its back shoots nobody. */
export function gateShooter(w: World): number {
  if (!w.battery) return -1;
  const b = w.bodies;
  let best = -1, bd: number = GATE_HOLD.answer;
  for (let k = MAX_SEATS; k < b.kind.length; k++) {
    if (b.arch[k] !== ARCH.caster || !inFight(w, k) || b.hp[k] <= 0 || b.down[k] > 0) continue;
    const t = b.target[k];
    if (t < 0 || !atGate(w, t)) continue;
    const [x, y] = guardPost(w, t)!, d = len(b.x[k] - x, b.y[k] - y);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/** The archer the guard, body i, has his shield up against, or -1: not while he is down, held by cold or lightning, or fighting. */
export function shieldAgainst(w: World, i: number): number {
  const b = w.bodies;
  return atGate(w, i) && w.battery!.post[i] === POST.guard && b.down[i] <= 0 && b.frozen[i] <= 0 && b.stun[i] <= 0 && b.target[i] < 0 ? gateShooter(w) : -1;
}

/** Does a raised shield stop what reaches body t going (dirX, dirY) (Mode.blocks)? */
export function shieldStops(w: World, t: number, dirX: number, dirY: number): boolean {
  return shieldAgainst(w, t) >= 0 && Math.abs(angleDiff(atan2Turns(-dirY, -dirX), w.bodies.face[t])) <= GATE_HOLD.cover;
}

/** May ally i go for enemy t: near enough its post (EnemyRules.allyMinds). */
export function guardMinds(w: World, i: number, t: number): boolean {
  const at = guardPost(w, i);
  return !at || (inFight(w, t) && len(w.bodies.x[t] - at[0], w.bodies.y[t] - at[1]) < GATE_HOLD.keep);
}

/** The nearest standing wizard to (x, y), as [how far, who]; [Infinity, -1] with none. */
function wizardBy(w: World, x: number, y: number): [number, number] {
  let d = Infinity, who = -1;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || !alive(w, s)) continue;
    const l = len(w.bodies.x[s] - x, w.bodies.y[s] - y);
    if (l < d) { d = l; who = s; }
  }
  return [d, who];
}

/** The enemy nearest any standing wizard, and how near; `ok` says which count. */
function threat(w: World, ok: (i: number) => boolean): [number, number] {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (!inFight(w, i) || b.hp[i] <= 0 || !ok(i)) continue;
    const [d] = wizardBy(w, b.x[i], b.y[i]);
    if (d < bd) { bd = d; best = i; }
  }
  return [best, bd];
}

/** They come: `there`, at their posts already; else from down the road, out of everybody's sight. */
function send(w: World, there: boolean): void {
  const d = w.battery!, [gx, gy] = siteOf(w.def).south!;
  let y0 = gy + GATE_HOLD.road;
  if (wizardBy(w, gx, y0)[0] < GATE_HOLD.seen) y0 = gy + GATE_HOLD.further;
  const posts = [POST.her, POST.guard, ...comrades(w).map((p) => POST.saved + PATIENTS.indexOf(p))];
  posts.forEach((post, k) => {
    if (post === d.guard[GS.left]) return;
    const x = there ? gx + SPOTS[k][0] : gx + (k % 2 ? 1 : -1) * (k ? 1 : 0), y = there ? gy + SPOTS[k][1] : y0 + k * 1.3;
    const i = spawnAlly(w, post === POST.her ? ARCH.sergeant : ARCH.soldier, x, y, { face: 0.75, speed: there ? 1 : GATE_HOLD.haste });
    if (i >= 0) d.post[i] = post;
  });
  d.guard[GS.came] = 1; d.guard[GS.phase] = GP.post; d.guard[GS.t] = 0; d.guard[GS.prey] = -1;
}

/**
 * One of them leaves the gate to lead the party: the first saved at the infirmary, else the guard. Their body, and the
 * patient they are (an index into PATIENTS; -1: the guard). With nobody near enough for them to be in the world the body is -1.
 */
export function letGo(w: World): { body: number; who: number } | undefined {
  const d = w.battery;
  if (!d) return undefined;
  let body = -1;
  const rank = (post: number): number => (post >= POST.saved ? post : POST.saved + PATIENTS.length);
  for (let i = MAX_SEATS; i < d.post.length; i++) {
    if (atGate(w, i) && d.post[i] !== POST.her && (body < 0 || rank(d.post[i]) < rank(d.post[body]))) body = i;
  }
  const first = comrades(w)[0], post = body >= 0 ? d.post[body] : first ? POST.saved + PATIENTS.indexOf(first) : POST.guard;
  d.guard[GS.left] = post;
  if (body >= 0) d.post[body] = POST.none;
  return { body, who: post - POST.saved < 0 ? -1 : post - POST.saved };
}

/** Out of the world while nobody is near; the next time one is, they are at their posts. */
function dismiss(w: World): void {
  const d = w.battery!;
  for (let i = MAX_SEATS; i < d.post.length; i++) {
    if (atGate(w, i)) w.bodies.kind[i] = KIND.none;
    d.post[i] = POST.none;
  }
}

/** She left the yard to come here: her body there goes, once nobody is by to see it. */
function leaveYard(w: World): void {
  const st = w.bout?.state;
  if (!st || !w.drum!.state[DS.laid] || st[BS.her] < 0 || !drumOver(w) || yardNear(w)) return;
  w.bodies.kind[st[BS.her]] = KIND.none;
  st[BS.her] = -1;
}

/** Her step toward (x, y), to `near` u from it; true once she is there. `seat`: the wizard it is by, whose way round what stands between she takes (nav.ts). */
export function stride(w: World, her: number, x: number, y: number, near: number, speed: number, seat = -1): boolean {
  const b = w.bodies, dx = x - b.x[her], dy = y - b.y[her], d = len(dx, dy);
  if (d <= near + 0.05) return true;
  const [ux, uy] = steer(w, her, x, y, seat), step = Math.min((speed * BODY.pace) / 60, d - near);
  b.x[her] += ux * step; b.y[her] += uy * step;
  b.face[her] = atan2Turns(dy, dx);
  return false;
}

/** The maul comes down: whatever of theirs is near her is put on its back. */
function floorThem(w: World, her: number): void {
  const b = w.bodies, [px, py] = guardPost(w, her)!, down = T(len(b.x[her] - px, b.y[her] - py) > GATE_HOLD.keep ? GATE_HOLD.floor : GATE_HOLD.floorHome);
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (!inFight(w, i) || b.hp[i] <= 0) continue;
    const dx = b.x[i] - b.x[her], dy = b.y[i] - b.y[her], d = len(dx, dy) || 1;
    if (d - b.r[i] > GATE_HOLD.reach) continue;
    b.down[i] = Math.max(b.down[i], down);
    addKnock(w, i, dx / d, dy / d, GATE_HOLD.knock);
  }
  w.events.push({ tick: w.clock[0], kind: 'burst', who: her, x: b.x[her], y: b.y[her], amount: GATE_HOLD.reach, look: EL.earth });
}

/** What she does now. */
function sergeant(w: World, her: number): void {
  const b = w.bodies, g = w.battery!.guard, [px, py] = guardPost(w, her)!;
  if (b.down[her] <= 0 && (b.frozen[her] > 0 || b.stun[her] > 0)) return; // a wizard's cold or lightning holds her where she is
  const t = ++g[GS.t];
  const go = (phase: number) => { g[GS.phase] = phase; g[GS.t] = 0; };
  b.kx[her] = b.ky[her] = 0;
  if (b.down[her] > 0) { go(GP.post); g[GS.prey] = -1; return; }
  const live = (i: number) => i >= 0 && inFight(w, i) && b.hp[i] > 0;
  switch (g[GS.phase]) {
    case GP.post: {
      if (!g[GS.charged]) {
        const [i, d] = threat(w, (k) => len(b.x[k] - px, b.y[k] - py) < GATE_HOLD.charge);
        if (i >= 0 && d < GATE_HOLD.upon) { g[GS.charged] = 1; g[GS.prey] = i; go(GP.charge); return; }
      }
      let near = nearestTo(w, her, (k) => guardMinds(w, her, k));
      if (near < 0) near = gateShooter(w);
      if (near >= 0) { g[GS.prey] = near; go(GP.charge); return; }
      if (stride(w, her, px, py, 0, GATE_HOLD.run)) lookOut(w, her);
      return;
    }
    case GP.charge: {
      if (t > T(GATE_HOLD.chase)) { go(GP.post); g[GS.prey] = -1; return; }
      if (!live(g[GS.prey])) { // someone else had it: the next nearest to where she has got to
        g[GS.prey] = nearestTo(w, her, (k) => len(b.x[k] - b.x[her], b.y[k] - b.y[her]) < GATE_HOLD.keep);
        if (g[GS.prey] < 0) { go(GP.post); return; }
      }
      const i = g[GS.prey];
      if (stride(w, her, b.x[i], b.y[i], GATE_HOLD.close, GATE_HOLD.run)) go(GP.raise);
      return;
    }
    case GP.raise: {
      const i = g[GS.prey];
      if (live(i)) stride(w, her, b.x[i], b.y[i], GATE_HOLD.close, GATE_HOLD.follow);
      if (t >= T(GATE_HOLD.raise)) go(GP.swing);
      return;
    }
    case GP.swing:
      if (t >= T(GATE_HOLD.swing)) { floorThem(w, her); go(GP.lean); }
      return;
    case GP.lean:
      if (t >= T(GATE_HOLD.lean)) { go(GP.post); g[GS.prey] = -1; }
      return;
  }
}

/** The enemy of the fight nearest body i that passes `ok`, or -1. */
function nearestTo(w: World, i: number, ok: (k: number) => boolean): number {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let k = MAX_SEATS; k < b.kind.length; k++) {
    if (!inFight(w, k) || b.hp[k] <= 0 || !ok(k)) continue;
    const d = len(b.x[k] - b.x[i], b.y[k] - b.y[i]);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/** On their post with nothing to fight they look to the well (she, by it, from its east side), and west along the glass once it runs. */
function lookOut(w: World, i: number): void { w.bodies.face[i] = glassFront(w) === undefined && !(w.battery!.post[i] === POST.her && hasWord(w)) ? 0.75 : 0.5; }
/** Ticks the sergeant has been pointing west with the maul, as she says where the wall is still open; -1 when she isn't. */
export const pointsWest = (w: World): number => (saying(w, 'goWest') && w.battery!.guard[GS.phase] === GP.post ? speakingFor(w, 'gateSergeant') : -1);

/** The gate's people each tick, ahead of the enemies' own. `fighting`: the fight on foot is on; `over`: it is won; `come`: its second group is out. */
export function tickGuard(w: World, fighting: boolean, over: boolean, come: boolean): void {
  const d = w.battery!, g = d.guard, south = siteOf(w.def).south;
  if (!siteOf(w.def).lotus || !south || !(fighting || over)) return;
  const b = w.bodies, near = wizardBy(w, south[0], south[1])[0] < GATE_HOLD.leave, here = sergeantAtGate(w);
  if (g[GS.came]) leaveYard(w);
  if (here < 0) {
    if (g[GS.came]) { if (near) send(w, true); return; }
    if (over || come) send(w, false);
    return;
  }
  if (!near && wizardBy(w, south[0], south[1])[1] >= 0) { dismiss(w); return; }
  for (let i = MAX_SEATS; i < d.post.length; i++) {
    if (!atGate(w, i)) continue;
    if (b.hp[i] <= 1) { b.hp[i] = b.maxHp[i] * GATE_HOLD.upHp; b.down[i] = T(GATE_HOLD.out); b.burn[i] = 0; }
    if (d.post[i] === POST.her) { sergeant(w, i); continue; }
    const [x, y] = guardPost(w, i)!;
    if (len(b.x[i] - x, b.y[i] - y) > 0.5) continue;
    b.speedMult[i] = 1;
    const k = shieldAgainst(w, i);
    if (k >= 0) b.face[i] = atan2Turns(b.y[k] - b.y[i], b.x[k] - b.x[i]);
    else if (b.ai[i] === AI.approach && b.target[i] < 0) lookOut(w, i);
  }
}

/** The fight on foot starts over: she charges again. */
export function guardAgain(w: World): void { w.battery!.guard[GS.charged] = 0; }
/** A start past the fight: they stand at the gate already. */
export function guardThere(w: World): void { if (siteOf(w.def).lotus) w.battery!.guard[GS.came] = w.battery!.guard[GS.charged] = 1; }
/** Is she in the gate, or past it on her way to the party's goblins? Then she calls to them. */
export function sergeantArrives(w: World): boolean {
  const i = sergeantAtGate(w), g = w.battery?.guard;
  return i >= 0 && !!g && (g[GS.phase] !== GP.post || w.bodies.y[i] < siteOf(w.def).south![1] + GATE_HOLD.hail);
}
/** Has she come to the battery? Then she is in the yard no more. */
export const sergeantCame = (w: World): boolean => !!w.battery && w.battery.guard[GS.came] === 1;
