/**
 * The last fight in the court, as it is seen (sim court-fight.ts). The camera: from the time it is calm the view leans a
 * little towards the portal the party is to see to next, and as the wide one is hauled open it goes there once, pulled out
 * as far as it must for the portal and the party to be in one picture, and comes back. It is drawn only: the sim doesn't
 * know, and it holds still while a wizard it follows casts, so their aim stays where it was. And the poses of those who
 * hold the edges, the sergeant's shove, Bram's sword and the four soldiers', and of the goblins who find their way home gone. It goes to the wide
 * one once more, and stays, for as long as the brute's fists hold it open.
 * why: design/2026-12-24-the-last-fight
 */
import { AI, CF, FIGHT, LAST, LOOKS, RS, byRing, courtBram, courtFriend, fightShove, hitSoon, homeSaid, wideFists, nextRift, ringSergeant, stares, wideOpens, type World } from '@wizard-sim/sim';
import { hitT } from '../art/enemy-attacks';
import { VIEW_H } from './camera3d';
import type { BodyFx } from './fx/infusion';
import { UP as RISES, smooth, sway } from './patients';

/** u from the portals' middle within which a followed wizard's screen takes part. */
const NEAR = 45;
/** The lean: the share of the way to the portal it goes, and at most, u. */
const SHARE = 0.35, MOST = 5;
/** The look at the wide one: s it takes and the shares of it that the way out ends and the way back begins at; how far out it pulls at most; and u up, down and to a side of the picture's middle that are surely in it, not pulled out. */
const TAKES = 3.2, OUT = 0.22, BACK = 0.62, FAR = 1.7, UP = 8.5, DOWN = 8, ASIDE = 16;
/** The longest it waits for a cast to end, s; and to begin with, for nobody to be about to be hit. */
const WAITS = 3, GAP = LOOKS.waits;
/** How far up the picture the portal's crest stands over its foot, u of ground. */
const TOP = 4.5;
/** 1/s: how quickly the lean follows, and a screen joins in or leaves. */
const EASE = 1.6;

const clamp = (k: number, a = 0, b = 1): number => Math.max(a, Math.min(b, k));

/** How far (u) to aim off the party's middle, which reaches halfX and halfY either way of it, and how far to pull out, for a spot dx, dy from it to be in the picture with them. */
export function bothIn(dx: number, dy: number, halfX: number, halfY: number, viewH: number): { x: number; y: number; pull: number } {
  const s = viewH / VIEW_H, up = dy < 0 ? UP : DOWN, back = dy < 0 ? DOWN : UP;
  const pull = clamp(Math.max((Math.abs(dy) + halfY) / ((UP + DOWN) * s), (Math.abs(dx) + halfX) / (2 * ASIDE * s)), 1, FAR), k = s * pull;
  return {
    x: Math.sign(dx) * Math.min(Math.max(0, Math.abs(dx) - ASIDE * k), Math.max(0, ASIDE * k - halfX)),
    y: Math.sign(dy) * Math.min(Math.max(0, Math.abs(dy) - up * k), Math.max(0, back * k - halfY)), pull,
  };
}

export class FightLook {
  private x = 0;
  private y = 0;
  /** How much of the look this screen takes part in, 0..1. */
  private joins = 0;
  /** The look itself, 0..1; and how far behind the sim it is, s: it waits for a cast to end. */
  private out = 0;
  private late = 0;
  private hold = 0;
  private was = 0;
  /** s somebody has cast while the fists show. */
  private wait = 0;

  /** How far (sim u) to aim from the followed wizards' middle (cx, cy), who reach halfX and halfY either way of it, and how far to pull out; dt in real seconds, viewH the ground the camera shows top to bottom; `still`: one of them is casting. */
  frame(w: World, cx: number, cy: number, halfX: number, halfY: number, dt: number, viewH: number, still = false): { x: number; y: number; pull: number } {
    if (!w.court) return { x: 0, y: 0, pull: 1 };
    const m = w.magic!, near = Math.hypot(cx - m.x[1], cy - m.y[1]) < NEAR ? 1 : 0, step = clamp(dt, 0, 0.1), k = 1 - Math.exp(-step * EASE);
    this.joins += (near - this.joins) * k;
    let tx = 0, ty = 0;
    const n = near ? nextRift(w) : -1;
    if (n >= 0) {
      const dx = m.x[n] - cx, dy = m.y[n] - cy, d = Math.hypot(dx, dy) || 1, by = Math.min(MOST * viewH / VIEW_H, d * SHARE);
      tx = (dx / d) * by; ty = (dy / d) * by;
    }
    const since = w.ring?.state[RS.over] ? 0 : wideOpens(w) ?? 0;   // (its clock stands still once the fight is won)
    if (since < this.was) this.late = this.hold = 0;
    else if (still) this.late += since - this.was;
    // (not yet begun: it waits for a gap, sim gap.ts)
    else if (near && since - this.late - this.hold < 0.1 && this.hold < GAP && hitSoon(w, cx, cy, NEAR)) this.hold += since - this.was;
    this.was = since;
    // (whoever is still at it so long after has seen it for themselves)
    const t = since && this.late < WAITS && this.hold < GAP ? (since - this.late - this.hold) / TAKES : 1, out = smooth(t / OUT) * (1 - smooth((t - BACK) / (1 - BACK)));
    if (!still) { this.x += (tx - this.x) * k; this.y += (ty - this.y) * k; }
    // his fists on its edges, until he has climbed out (and whoever casts through all of it has their aim left alone)
    const fists = near && !!wideFists(w);
    this.wait = fists && still ? this.wait + step : fists ? this.wait : 0;
    if (!still || this.late >= WAITS || this.wait >= WAITS) this.out += clamp(Math.max(out, fists ? 1 : 0) - this.out, -step * 2, step * 3);
    if (!tx && Math.abs(this.x) < 1e-3) this.x = 0;
    if (!ty && Math.abs(this.y) < 1e-3) this.y = 0;
    const to = bothIn(m.x[1] - cx, m.y[1] - TOP - cy, halfX, halfY, viewH), o = this.out * this.joins;
    return { x: this.x * (1 - o) + to.x * o, y: this.y * (1 - o) + to.y * o, pull: 1 + (to.pull - 1) * o };
  }
}

/** The sergeant's clip `shove` (s): it begins here for a goblin, bites, and is done with. */
const SHOVE = { from: 0.35, bites: 0.72, done: 1.5 };
/** How far her walk and her run carry her in one round of `stride`, u. */
const STRIDE = 1.8;
/** The old soldier's `strike` (s): begun, met, and back; s after the blow it takes to come back. */
const STRIKE = { from: 0.1, meets: 0.62, back: 1.3, after: 0.6 };
/** s he takes to sink down, out of health, and to get up. */
const SINKS = 0.5, GETS_UP = 1.3;
/** How far their ears droop who stand and stare. */
const DROOP = [0.9, 0.9] as const;

/** What the last fight's own people do, as the body's clip and its time (bodies.ts fx); null for anybody else, and wherever they move as any body does. */
export function fightBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (!w.court) return null;
  const friend = courtFriend(w, i);
  if (friend >= 0) return friendFx(w, i, friend, alpha);
  const her = ringSergeant(w) === i;
  if (!her && courtBram(w) !== i && !stares(w, i)) return null;
  const b = w.bodies, now = (w.clock[0] + alpha) / 60, none = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
  if (stares(w, i)) return { ...none, ears: DROOP, glance: 0.5 * Math.sin(now * 2.6 + i) };
  if (her) {
    const t = fightShove(w, alpha), s = LAST.shove;
    if (t !== undefined) return { ...none, props: [], move: 'shove', t: t < s.push ? SHOVE.from + (SHOVE.bites - SHOVE.from) * (t / s.push) : SHOVE.bites + (SHOVE.done - SHOVE.bites) * ((t - s.push) / (s.ends - s.push)) };
    // (by the ring she is court-ring's; from the haul on she runs to her edge, and holds it)
    if (w.court.state[CF.phase] === FIGHT.near) return null;
    const [ax, ay] = byRing(w, LAST.her.at), runs = Math.hypot(b.x[i] - ax, b.y[i] - ay) > 0.2;
    return { ...none, props: [], move: runs ? 'stride' : 'stand', t: runs ? (now * LAST.her.runs) / STRIDE : now % 3.5 };
  }
  const sword = { ...none, props: ['practice-sword'] };
  if (b.down[i] > 0) {
    const { sit, feet } = RISES, left = (b.down[i] - alpha) / 60, into = LAST.out - left;
    return { ...sword, move: 'standup', t: left < GETS_UP ? sit + (feet - sit) * smooth(1 - left / GETS_UP) : into < SINKS ? feet + (sit - feet) * smooth(into / SINKS) : sway(sit, sit + 0.25, 2.2, now) };
  }
  const h = hitT(w, i), wind = 0.5;
  if (b.ai[i] !== AI.approach && h === h && h < STRIKE.after) return { ...sword, move: 'strike', t: h < 0 ? STRIKE.meets + (STRIKE.meets - STRIKE.from) * (h / wind) : STRIKE.meets + (STRIKE.back - STRIKE.meets) * (h / STRIKE.after) };
  return sword;
}

/** What each of the four soldiers holds: the one from the lawn his own sword, the young guard a practice sword, one of the two from the wall a shield, and the other his bare hands. */
const HOLDS: readonly (readonly string[] | undefined)[] = [undefined, ['practice-sword'], ['soldier-shield'], []];
/** The young guard's `practise` (s): the cut begun, landed, and done with. */
const CUT = { from: 0.15, meets: 0.6, back: 1.1 } as const;
/** s after the sergeant has said how quiet it is that the first of them throws up an arm, s between them, and s it lasts. */
const CHEER = { from: 0.5, apart: 0.22, lasts: 2.4 } as const;

/** One of the four soldiers: their own clips where they have one for a blow, else a blow with the arms; and a cheer once it is over. */
function friendFx(w: World, i: number, n: number, alpha: number): BodyFx {
  const b = w.bodies, fx: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: HOLDS[n] }, won = homeSaid(w) - CHEER.from - CHEER.apart * n;
  if (b.down[i] > 0) return fx;
  if (won > 0 && won < CHEER.lasts) {
    const k = smooth(won / 0.25) * smooth((CHEER.lasts - won) / 0.4), up = 1.25 + 0.15 * Math.sin(won * 9);
    return { ...fx, reach: [n === 2 ? 0 : k, k, up, 0.7], lift: 0.12 * k * Math.max(0, Math.sin(won * 9)) };
  }
  const h = hitT(w, i) + alpha / 60, wind = 0.5;
  if (n === 0 || b.ai[i] === AI.approach || h !== h || h >= STRIKE.after) return fx;
  if (n === 1) return { ...fx, move: 'practise', t: h < 0 ? CUT.meets + (CUT.meets - CUT.from) * Math.max(-1, h / wind) : CUT.meets + (CUT.back - CUT.meets) * (h / STRIKE.after) };
  // the shield, or both hands, drawn back and thrown out
  const out = h < 0 ? smooth((h + 0.12) / 0.12) : 1 - smooth(h / STRIKE.after), back = h < 0 ? smooth((h + wind) / 0.3) * (1 - out) : 0;
  return { ...fx, reach: [out + 0.3 * back, n === 3 ? out + 0.3 * back : 0.2, 0.1 + 0.5 * back, 0.5], stoop: 0.35 * out - 0.2 * back };
}
