/**
 * King Sverre and Yrsa, drawn: which model each is, and what each of their moves plays (sim oath-king.ts, oath-sword.ts). The knights and
 * the levy move by oathBodyFx too. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { ARCH, DOOR_IS, HANDS, MAX_DOORS, MOVE, OATH, OATH_PHASE, carriesDoor, doorNow, hornNow, kingNow, oathNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';
import { hash } from './fx/math';
import { toCamera } from './moment-view';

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
const LASTS = { stagger: 1.4, horncall: 3, brace: 1, shove: 1.2, kneeldown: 1, kneelup: 1.3 } as const;
/** How far (radians) her cloak swings out behind as she shoves. */
const CLOAK = 0.5;
/** s before they shove that her lunge starts, so that her shield meets the doors as they go. */
const LUNGE = 0.45;
/** The knights' `kneelup` clip, which they also go down by: s at which they are down, and stand, and how long going down takes. */
const KNEEL = { down: 0.4, up: 1.45, takes: 0.7 } as const;

/** What the king, his captain, her knights and the levy do beyond standing and walking. `more`: steps past the last one. */
export function oathBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (!w.oath) return null;
  const arch = w.bodies.arch[i], still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
  if (arch === ARCH.skeleton) {
    // his shield and his fork; both arms over his head on the way in, and under it when it lies flat
    const k = carriesDoor(w, i), d = k < 0 ? null : doorNow(w, k);
    if (!d) return null;
    const a = w.bodies.face[i] * Math.PI * 2, u = BESIDE * clamp((d.t + more) / 60 / STEPS);
    if (d.is === DOOR_IS.flat) return { ...still, stoop: 0.85 + 0.12 * Math.sin((d.t + more) / 5), reach: [1, 1, -0.9, 0.3], props: [] };
    return d.is === DOOR_IS.comes ? { ...still, reach: [1, 1, 1.2, 0.5], props: [] } : { ...still, stoop: 0.12, off: [-Math.sin(a) * u, Math.cos(a) * u], props: [], ...bears(k, d.fork) };
  }
  const now = arch === ARCH.king || arch === ARCH.yrsa || arch === ARCH.oathKnight ? oathNow(w) : null, horn = hornNow(w), t = horn < 0 ? -1 : horn + more / 60;
  if (!now) return null;
  const clock = (w.clock[0] + more) / 60, loops = (move: string, s: number): BodyFx => ({ ...still, move, t: clock % s, loop: true, walk: 'whole', soft: SETTLES });
  if (i === now.king) {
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
  if (i === now.yrsa) {
    const down = (s: number): BodyFx => (s < LASTS.kneeldown ? { ...still, move: 'kneeldown', t: s } : loops('kneel', 4));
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
