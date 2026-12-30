/**
 * King Sverre and Yrsa, drawn: which model each is, and what each of their moves plays (sim oath-king.ts, oath-sword.ts). The knights and
 * the levy move by oathBodyFx too. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { ARCH, DOOR_IS, HANDS, MARCH, MAX_DOORS, MOVE, OATH, OATH_LAND, OATH_PHASE, SLAB_MOVE, bringsDoor, carriesDoor, doorNow, goesUp, hornNow, inHonour, kingNow, landDrum, marchNow, marches, moment, oathKneels, oathNow, slabNow, type OathNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';
import { hash } from './fx/math';
import { toCamera } from './moment-view';
import { LOWERED, PERCH } from './oath-army';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = readonly [number, number];
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));

/** Per door: which way its fork points, 1 levelled outwards, 0 upright, -1 inwards, eased from frame to frame (OathView). */
export const LEVELS = new Float64Array(MAX_DOORS);
/** Whoever carries a door stands this far (u) to the right of its middle, so that the fork goes by its edge; and s to get there from under it. */
const BESIDE = 0.62, STEPS = 0.25;
/** The left forearm's place in the strap (art/model-pose.ts LivePose.hold). */
const STRAP = [0.42, 1.2, -0.2] as const;
/** A door's carrier: his left arm in the strap on its back, and the fork in his right hand, which goes with it: drawn back, thrust, and round with him when the forks turn on somebody inside. `u`: DoorNow.fork. */
function bears(k: number, u: number): Pick<BodyFx, 'hold' | 'twist'> {
  const l = LEVELS[k], m = Math.abs(l), thrust = u <= 1 ? -0.38 * u : 0.5 * Math.sin((u - 1) * Math.PI);
  return { twist: 16 + (l < 0 ? 62 * m : 0), hold: { left: STRAP, right: l < 0 ? [0.1 - m * (0.5 + thrust), 1.12, 0.6 - 0.06 * m] : [0.1 + m * (0.08 + thrust), 1.08 + 0.1 * m, 0.6] } };
}
/** How fast (s, half-life) she settles from one clip into the next: her cloak hangs a little differently at the end of a clip than at the start of the one after it. */
const SETTLES = 0.22;
export const LOOKS = { king: 'oath-king', yrsa: 'oath-yrsa' } as const;
/** His blows: each clip's blow lands on the second the fight has it land (SWORD's `winds`), and starts with the move. why: code/2026-12-29-the-oaths-bodies-are-posed-by-script */
const BLOWS: Readonly<Record<number, string>> = { [MOVE.over]: 'chop', [MOVE.round]: 'sweep', [MOVE.cut]: 'cut', [MOVE.back]: 'back', [MOVE.cleave]: 'cleave' };
/** s into the chop at which his sword stands upright. */
const RAISED = 0.3;
/** The horn (s since he raised it, hornNow): it is at his mouth from `up` to `out`; when she sinks to one knee, when she gets up, and how long it all is. `short`: the blast that brings the hands. */
const HORN = { up: 0.62, out: 2.3, sinks: 1.9, stands: 3.1, all: 5, short: { up: 0.38, out: 0.82 } } as const;
/** s of their one-shot clips. */
const LASTS = { stagger: 1.4, horncall: 3, horn: 1.25, leap: 1.5, push: 1.1, hurl: 1.7, death: 2.5, brace: 1, shove: 1.2, kneeldown: 1, kneelup: 1.3 } as const;
/** How far (radians) her cloak swings out behind as she shoves. */
const CLOAK = 0.5;
/** s before they shove that her lunge starts, so that her shield meets the doors as they go. */
const LUNGE = 0.45;
/** The knights' `kneelup` clip, which they also go down by: s at which they are down, and stand, and how long going down takes. */
const KNEEL = { down: 0.4, up: 1.45, takes: 0.7 } as const;

/** s into the moment he tears his door off (the king's clip `tears`): the horn leaves his hand, his sword goes into the ground, he turns to the door and back to the hollow, and it breaks loose and comes down on its foot. */
export const TEARS = { flung: 1.1, sword: 1.42, turns: [1.45, 1.95], torn: 3.02, back: [3.3, 3.9], down: 4.12 } as const;
/** s into it, `alpha` of a step past the last one, or -1: while everything stands still for it, or in the midst of play where it can't. */
export function tearsAt(w: World, alpha: number): number {
  const on = moment(w), now = oathNow(w);
  return on?.name === 'tears' ? on.t + alpha / 60 : now?.phase === OATH_PHASE.tears && now.stage === 2 ? (now.t + alpha) / 60 : -1;
}
/** Up onto his barrow from behind it: s before he blows that he comes, s it takes, u from behind, and u over the top that he comes down from. */
const UP = { early: 0.5, takes: 0.45, behind: 2.6, over: 0.45 } as const;
/** Into his doorway: s it takes, and u from and to, against where he stands on top. */
const IN = { takes: 0.36, from: 3.3, to: -0.2 } as const;
/** What he has about him: all of it, no sword while his hands are full, and nothing once the horn is gone too. */
const ALL = undefined, NO_SWORD = ['horn'], NOTHING: string[] = [];
const eased = (x: number): number => { const k = clamp(x); return k * k * (3 - 2 * k); };

/** The king in his second and third rounds. `more`: steps past the last one. */
function later(w: World, now: OathNow, more: number): BodyFx {
  const still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 }, clock = (w.clock[0] + more) / 60, t = (now.t + more) / 60, P = OATH_PHASE;
  const idle: BodyFx = { ...still, move: 'idle', t: clock % 5, loop: true, walk: 'whole', soft: SETTLES };
  if (now.phase === P.climbs && now.stage === 1) {
    const u = (t - OATH.climbs.within + UP.early) / UP.takes;
    // (through his doorway into the dark, from where he ran to)
    if (t < IN.takes) return { ...still, move: 'run', t: clock % 0.63, loop: true, turn: Math.PI, off: [0, IN.from - (IN.from + IN.to) * (t / IN.takes)] };
    if (u <= 0) return { ...idle, lift: -12 };
    const k = clamp(u);
    return { ...still, move: 'leap', t: 0.34 + 0.61 * k, soft: 0.02, off: [0, -UP.behind * (1 - k)], lift: PERCH + (1 - k) * -2.4 + 4 * UP.over * k * (1 - k) };
  }
  if (now.phase === P.climbs && now.stage === 2) return { ...still, move: 'horn', t, lift: PERCH };
  if (now.phase === P.march) {
    // (a stone he has let go says how long ago that was)
    const m = marchNow(w), last = Math.min(9, ...(m?.stones ?? []).map((q) => q.k)) * MARCH.stones.flies, s = m && m.throws >= 0 ? m.throws + more / 60 : MARCH.stones.winds + last + more / 60;
    return s < LASTS.hurl ? { ...still, move: 'hurl', t: s, lift: PERCH, props: NO_SWORD } : { ...idle, lift: PERCH, props: NO_SWORD };
  }
  if (now.phase === P.down) {
    const k = clamp(t / OATH.comes.leaps), does = kingNow(w)!;
    if (now.stage === 0) return { ...still, move: 'leap', t, soft: 0.05, lift: PERCH * (1 - k * k) + 4 * 1.1 * k * (1 - k) };
    if (now.shoving >= 0) return { ...still, move: 'push', t: now.shoving + more / 60 };
    if (BLOWS[does.move]) return { ...still, sidles: true, move: BLOWS[does.move], t: does.t + more / 60, walk: 'legs' };
    if (now.stage === 1 && OATH.comes.leaps + t < LASTS.leap) return { ...still, move: 'leap', t: OATH.comes.leaps + t, walk: 'legs' };
    return idle;
  }
  if (now.phase === P.tears) {
    const s = tearsAt(w, more);
    if (s < 0) return idle;
    const turn = Math.PI * (eased((s - TEARS.turns[0]) / (TEARS.turns[1] - TEARS.turns[0])) + eased((s - TEARS.back[0]) / (TEARS.back[1] - TEARS.back[0])));
    return { ...still, move: 'tears', t: s, turn, props: s < TEARS.flung ? ALL : s < TEARS.sword ? ['king-sword'] : NOTHING };
  }
  if (now.phase === P.ended) return { ...still, move: 'death', t: now.stage > 0 ? LASTS.death : Math.min(LASTS.death, t), props: NOTHING };
  const does = slabNow(w);
  if (!does) return idle;
  const s = does.t + more / 60, base = { ...still, props: NOTHING, soft: 0.06 };
  if (does.rushes) return { ...base, move: 'doorrush', t: clock % 1, loop: true, walk: 'legs' };
  if (does.move === SLAB_MOVE.hammer) return { ...base, move: 'hammer', t: s, walk: 'legs' };
  if (does.move === SLAB_MOVE.swing) return { ...base, move: 'doorswing', t: s, walk: 'legs' };
  return { ...base, move: 'doorstand', t: clock % 3, loop: true, walk: 'legs', soft: 0.12 };
}
/** One of the levy on the march: both hands on the fork, down with it as the block comes on. */
function carries(i: number): Pick<BodyFx, 'hold' | 'twist'> {
  const l = LOWERED[i];
  return { twist: 10 + 28 * l, hold: { right: [0.12 - 0.26 * l, 1.04 - 0.04 * l, 0.5 - 0.12 * l], left: [0.3 + 0.3 * l, 0.95 + 0.12 * l, 0.12 + 0.12 * l] } };
}
/** Thrown forward by the king's hand on its back, and catching itself; those before it get what is left of that. */
function stumbles(w: World, i: number, more: number): Pick<BodyFx, 'stoop'> {
  const q = marchNow(w)?.blocks.find((k) => k.shoved >= 0 && k.members.includes(i));
  if (!q) return {};
  const s = q.since + more / 60 - (q.shoved === i ? 0 : MARCH.shoves.first), u = clamp(s / 0.14) * (1 - eased((s - 0.3) / 0.7));
  return { stoop: (q.shoved === i ? 0.75 : 0.3) * u };
}
/** A drummer: his hands go up and come down by turns, high enough to be seen from the other end of the hollow. `beat`: s since he last struck; `odd`: which hand's turn it is. */
function drums(beat: number, odd: boolean, on: boolean): Pick<BodyFx, 'hold' | 'stoop'> {
  const u = clamp(beat / MARCH.drums.beat), up = (k: number): number => (k < 0.12 ? 0 : k < 0.62 ? eased((k - 0.12) / 0.5) : k < 0.8 ? 1 : 1 - ((k - 0.8) / 0.2) ** 2);
  const hand = (goes: boolean, side: number): [number, number, number] => { const h = on ? (goes ? up(u) : 0.12 * (1 - u)) : 0; return [0.62 - 0.4 * h, 1.12 + 1.05 * h, side * (0.24 + 0.16 * h)]; };
  return { stoop: on ? 0.14 + 0.1 * Math.exp(-beat * 8) : 0.3, hold: { right: hand(odd, 1), left: hand(!odd, -1) } };
}

/** A knight against the stone door: his weight behind his shield and his sword low at his side, clear of the door and of Yrsa: the one on her right turns outwards with it, and the other keeps it close. */
function braced(w: World, i: number, yrsa: number): Pick<BodyFx, 'stoop' | 'twist' | 'hold'> {
  const b = w.bodies, a = b.face[i] * Math.PI * 2, right = (b.x[i] - b.x[yrsa]) * -Math.sin(a) + (b.y[i] - b.y[yrsa]) * Math.cos(a) > 0;
  return { stoop: 0.3, twist: right ? 40 : -20, hold: { left: [1.1, 2.1, -0.5], right: [-0.4, 1.2, right ? 1.1 : 0.8] } };
}

/** A sworn knight on the land (sim oath-land.ts): beaten he goes down on one knee, gets up, and takes his stone on his back; and so does he in the cutting before he gets up once more. */
function swornFx(w: World, i: number, more: number): BodyFx | null {
  const still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 }, up = goesUp(w).find((g) => g.i === i);
  // (the ends of two rows, their blades over the street: the wedding goes under them)
  if (inHonour(w, i)) return { ...still, hold: { right: [0.45, 2.5, 0.35] } };
  if (oathKneels(w, i)) return { ...still, move: 'kneel', t: 0 };
  if (!up) return null;
  const s = up.t + more / 60, rises = OATH_LAND.lifts - (KNEEL.up - KNEEL.down);
  if (s < KNEEL.takes) return { ...still, move: 'kneelup', t: KNEEL.up - (KNEEL.up - KNEEL.down) * (s / KNEEL.takes) };
  if (s < rises) return { ...still, move: 'kneel', t: 0 };
  if (s < OATH_LAND.lifts) return { ...still, move: 'kneelup', t: KNEEL.down + s - rises };
  return { ...still, stoop: 0.3 * clamp((s - OATH_LAND.lifts) / 0.4) };
}
/** What the king, his captain, her knights and the levy do beyond standing and walking. `more`: steps past the last one. */
export function oathBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (!w.oath) return null;
  const arch = w.bodies.arch[i], still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
  if (arch === ARCH.deadDrummer && w.bodies.down[i] <= 0) {
    const alone = landDrum(w);
    if (alone?.drummer === i) return { ...still, props: [], soft: 0.05, ...drums(alone.beat + (alone.on ? more / 60 : 0), Math.floor(w.clock[0] / Math.round(MARCH.drums.beat * 60)) % 2 === 0, alone.on) };
    const m = marchNow(w), k = m?.blocks.findIndex((q) => q.drummer === i) ?? -1;
    if (!m || k < 0) return null;
    const q = m.blocks[k], on = m.on && !q.halted, tick = w.clock[0] - Math.round(q.beat * 60);
    return { ...still, props: [], soft: 0.05, ...drums(q.beat + (on ? more / 60 : 0), Math.floor(tick / Math.round(MARCH.drums.beat * 60)) % 2 === 0, on) };
  }
  if (arch === ARCH.skeleton && marches(w, i)) return w.bodies.down[i] > 0 ? null : { ...still, props: [], ...carries(i), ...stumbles(w, i, more) };
  if (bringsDoor(w, i)) return { ...still, reach: [1, 1, 1.2, 0.5], props: [] };
  if (arch === ARCH.skeleton) {
    // his shield and his fork; both arms over his head on the way in, and under it when it lies flat
    const k = carriesDoor(w, i), d = k < 0 ? null : doorNow(w, k);
    if (!d) return null;
    const a = w.bodies.face[i] * Math.PI * 2, u = BESIDE * clamp((d.t + more) / 60 / STEPS);
    if (d.is === DOOR_IS.flat) return { ...still, stoop: 0.85 + 0.12 * Math.sin((d.t + more) / 5), reach: [1, 1, -0.9, 0.3], props: [] };
    return d.is === DOOR_IS.comes ? { ...still, reach: [1, 1, 1.2, 0.5], props: [] } : { ...still, stoop: 0.12, off: [-Math.sin(a) * u, Math.cos(a) * u], props: [], ...bears(k, d.fork) };
  }
  const sworn = arch === ARCH.oathKnight || arch === ARCH.oathSword || arch === ARCH.oathSpear || arch === ARCH.oathShield ? swornFx(w, i, more) : null;
  if (sworn) return sworn;
  const now = arch === ARCH.king || arch === ARCH.yrsa || arch === ARCH.oathKnight ? oathNow(w) : null, horn = hornNow(w), t = horn < 0 ? -1 : horn + more / 60;
  if (!now) return null;
  const clock = (w.clock[0] + more) / 60, loops = (move: string, s: number): BodyFx => ({ ...still, move, t: clock % s, loop: true, walk: 'whole', soft: SETTLES });
  if (i === now.king) {
    if (now.round > 1) return later(w, now, more);
    const k = kingNow(w)!, s = k.t + more / 60;
    if (t >= 0 && t < LASTS.horncall) return { ...still, move: 'horncall', t };
    if (t < 0 && k.move === MOVE.hands) return { ...still, sidles: true, move: 'horn', t: s, walk: 'legs' };
    if (t < 0 && BLOWS[k.move]) return { ...still, sidles: true, move: BLOWS[k.move], t: s, walk: 'legs' };
    // (thrown back with his ring, or it has just come down round him)
    if (now.shoves > 0) return { ...still, move: 'stagger', t: Math.min(LASTS.stagger, now.shoves * OATH.shove.takes) };
    if (now.phase === OATH_PHASE.open && (now.t + more) / 60 < LASTS.stagger) return { ...still, move: 'stagger', t: (now.t + more) / 60 };
    // (held at the way out, or on his way through it, he has his sword up: on a level it would go through his own doors)
    if (now.winds > 0 || now.dazed || now.phase === OATH_PHASE.through) return { ...still, move: 'chop', t: RAISED + 0.03 * Math.sin(clock * 2.4), walk: 'legs', soft: SETTLES, sidles: true };
    return { ...loops('idle', 5), sidles: true };
  }
  const k = now.allies.indexOf(i);
  if (arch === ARCH.yrsa && inHonour(w, i)) return { ...loops('keeps', 4), props: ['shield'] };
  if (i === now.yrsa) {
    const down = (s: number): BodyFx => (s < LASTS.kneeldown ? { ...still, move: 'kneeldown', t: s } : loops('kneel', 4));
    const on = moment(w);
    if (on?.name === 'dismissed') return { ...still, move: 'dismiss', t: on.t + more / 60, turn: toCamera(w, i, on.t + more / 60, on.s), props: ['shield'] };
    if (now.phase === OATH_PHASE.ended && now.stage > 0) return { ...loops('keeps', 4), props: ['shield'] };
    // (behind her shield, with him hammering at it)
    if (now.phase === OATH_PHASE.door && now.knelt[k] < 0) return { ...loops('bracehold', 2), walk: 'whole' };
    if (t >= 0) {
      const turn = toCamera(w, i, t, HORN.all), up = t - HORN.stands;
      return { ...(t < HORN.sinks || up >= LASTS.kneelup ? loops('idle', 4) : up < 0 ? down(t - HORN.sinks) : { ...still, move: 'kneelup', t: up, soft: SETTLES }), turn };
    }
    const knelt = now.knelt[k] + more / 60, up = knelt - OATH.kneels + LASTS.kneelup;
    if (now.knelt[k] >= 0) return up > 0 ? { ...still, move: 'kneelup', t: up, soft: SETTLES } : down(knelt);
    if (now.winds > 0 || now.shoves > 0) {
      const s = (now.shoves > 0 ? OATH.shove.winds + now.shoves * OATH.shove.takes : now.winds * OATH.shove.winds), lunge = s - OATH.shove.winds + LUNGE;
      // (these clips let the cloak hang; walking under them, her heels would come through it)
      const cloak = CLOAK * clamp(s / 0.25);
      return lunge < 0 ? { ...still, move: 'brace', t: Math.min(s, LASTS.brace), walk: 'legs', cloak } : lunge < LASTS.shove ? { ...still, move: 'shove', t: lunge, walk: 'legs', cloak } : { ...loops('bracehold', 2), walk: 'legs', cloak };
    }
    return loops('idle', 4);
  }
  if (k >= 0 && now.phase === OATH_PHASE.door && now.knelt[k] < 0) return { ...still, ...braced(w, i, now.yrsa) };
  if (k < 0 || now.knelt[k] < 0) return null;
  const s = now.knelt[k] + more / 60;
  return s < KNEEL.takes ? { ...still, move: 'kneelup', t: KNEEL.up - (KNEEL.up - KNEEL.down) * (s / KNEEL.takes) } : { ...still, move: 'kneel', t: 0 };
}

// ---- what hangs on them ----

/** A geometry in one colour, ready to be merged with others in theirs. */
export function inColour(g: THREE.BufferGeometry, colour: string): THREE.BufferGeometry {
  const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(colour), rgb = new Float32Array(q.attributes.position.count * 3);
  for (let i = 0; i < rgb.length; i += 3) { rgb[i] = c.r; rgb[i + 1] = c.g; rgb[i + 2] = c.b; }
  q.deleteAttribute('uv'); q.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  return q;
}
/** A wave of chalk dust, 1 u round: a band on the ground that rises at its rim. Its uv: round it, and from its inside to its top. */
const waveShape = (): THREE.BufferGeometry => new THREE.LatheGeometry([[0.55, 0.05], [0.85, 0.07], [0.98, 0.16], [1.04, 0.5], [1.06, 1.1]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
/** Its dust: thickest at the rim, torn all round. */
function dustMap(): THREE.DataTexture {
  const w = 128, h = 32, px = new Uint8Array(w * h * 4);
  const soft = (x: number, n: number, seed: number): number => { const u = (x / w) * n, i = Math.floor(u), f = u - i, k = f * f * (3 - 2 * f); return hash((i % n) * 3.7 + seed) * (1 - k) + hash(((i + 1) % n) * 3.7 + seed) * k; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = y / (h - 1), torn = 0.55 * soft(x, 9, 1 + Math.floor(v * 3)) + 0.45 * soft(x, 26, 7 + Math.floor(v * 6)), rim = Math.min(1, v / 0.45) * Math.min(1, (1 - v) / 0.5), o = (y * w + x) * 4;
    px[o] = px[o + 1] = px[o + 2] = 255; px[o + 3] = Math.round(255 * clamp(rim * (0.35 + 1.1 * torn) - 0.12));
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** The waves the horn sends out: how many, s between two and that each lasts, and u it goes. */
const WAVES = { n: 4, every: 0.42, lasts: 1.5, far: 7.5 } as const;
/** The chalk that gets up round him in waves as he blows. */
export class OathPeople {
  readonly group = new THREE.Group();
  private readonly waves: THREE.Mesh[] = [];
  constructor() {
    const wave = waveShape(), dust = dustMap();
    for (let k = 0; k < WAVES.n; k++) { const m = new THREE.Mesh(wave, new THREE.MeshBasicMaterial({ map: dust, color: '#f4ead2', transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.raycast = () => {}; this.waves.push(m); }
    this.group.add(...this.waves);
  }
  sync(w: World, alpha: number, drawnAt: (i: number) => At, ground: Ground): void {
    const king = oathNow(w)!.king, long = hornNow(w), does = kingNow(w)!, t = long < 0 ? -1 : long + alpha / 60, short = long < 0 && does.move === MOVE.hands ? does.t + alpha / 60 : -1;
    const foot = king >= 0 && (t >= 0 || short >= 0) ? ground(...drawnAt(king)).clone() : null;
    for (let k = 0; k < this.waves.length; k++) {
      // (the short blast sends out one, and a small one)
      const m = this.waves[k], u = !foot ? -1 : t >= 0 ? (t - HORN.up - k * WAVES.every) / WAVES.lasts : !k ? (short - HORN.short.up) / (HANDS.blast - HORN.short.up) : -1, far = short >= 0 ? WAVES.far * 0.35 : WAVES.far;
      m.visible = u > 0 && u < 1;
      if (!m.visible || !foot) continue;
      const out = 1 - (1 - u) ** 2;
      m.position.set(foot.x, foot.y, foot.z); m.rotation.y = k * 1.9; m.scale.set(1.2 + far * out, 0.7 + 0.9 * out, 1.2 + far * out);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.75 * Math.min(1, u * 8) * (1 - u) ** 1.2;
    }
  }
}
