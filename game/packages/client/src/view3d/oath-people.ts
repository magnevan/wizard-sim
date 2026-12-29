/**
 * King Sverre and Yrsa, drawn: which model each is, how big, what is hung on it, and what each of their moves plays (sim oath-king.ts,
 * oath-sword.ts). Everything that has to change when one of them gets a model of their own is LOOKS, and what `dressed` hangs on them.
 * The knights and the levy move by oathBodyFx too. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, DOOR_IS, HANDS, MOVE, OATH_PHASE, carriesDoor, doorNow, hornNow, kingNow, oathNow, type World } from '@wizard-sim/sim';
import { moodLit } from '../world/mood';
import type { BodyFx } from './fx/infusion';
import { hash } from './fx/math';
import { toCamera } from './moment-view';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = readonly [number, number];
const TAU = Math.PI * 2, GOLD = '#ffc53a', PLUME = '#f6f1e4';
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const smooth = (k: number): number => k * k * (3 - 2 * k);

/** A clip, s into it at which its blow falls and at which it is over, and how far (radians) he is wound up against it and swings past. */
interface Swing { clip: string; hit: number; end: number; wound?: number; past?: number }
const CUT: Swing = { clip: 'attack0', hit: 0.625, end: 1.333 };
/** `dressed`: the model is a stand-in, and what makes it him or her is hung on it here. */
export const LOOKS = {
  king: {
    model: 'dead-knight', size: 1.35, dressed: true, sword: ['chipped-sword'] as readonly string[],
    swings: { [MOVE.over]: CUT, [MOVE.round]: { ...CUT, wound: 1.5, past: 2.2 }, [MOVE.cut]: CUT, [MOVE.back]: { ...CUT, wound: -0.9, past: -0.9 }, [MOVE.cleave]: CUT } as Readonly<Record<number, Swing>>,
  },
  yrsa: { model: 'dead-knight', size: 1.18, dressed: true },
} as const;
/** The horn (s since he raised it, hornNow): it is at his mouth by `up`, blown until `out`, and down again; when she sinks to one knee, how long that takes, and when she gets up; and how long it all is. */
const HORN = { up: 0.6, out: 2.3, sinks: 1.9, takes: 0.7, stands: 3.1, all: 5 } as const;
/** The knights' `kneelup` clip: s at which they are still down, and stand. */
const KNEEL = { down: 0.4, up: 1.45 } as const;
/** How far up the horn is: 0 at his side, 1 at his mouth; for the long call, or for the short blast that brings the hands. */
const hornUp = (t: number): number => smooth(t < 0 ? 0 : Math.min(clamp((t - 0.1) / (HORN.up - 0.1)), clamp((HORN.out + 0.7 - t) / 0.6)));
const blastUp = (t: number): number => smooth(t < 0 ? 0 : Math.min(clamp(t / 0.28), clamp((HANDS.blast - t) / 0.22)));

/** What the king, his captain, her knights and the levy do beyond standing and walking. `more`: steps past the last one. */
export function oathBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (!w.oath) return null;
  const arch = w.bodies.arch[i], still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
  if (arch === ARCH.skeleton) {
    // both arms to the door: before it, over its head on the way in, and under it when it lies flat
    const k = carriesDoor(w, i), d = k < 0 ? null : doorNow(w, k);
    if (!d) return null;
    if (d.is === DOOR_IS.flat) return { ...still, stoop: 0.85 + 0.12 * Math.sin((d.t + more) / 5), reach: [1, 1, -0.9, 0.3], props: [] };
    return d.is === DOOR_IS.comes ? { ...still, reach: [1, 1, 1.2, 0.5], props: [] } : { ...still, stoop: 0.16, reach: [1, 1, 0.05, 0.55], props: [] };
  }
  const now = arch === ARCH.king || arch === ARCH.yrsa || arch === ARCH.oathKnight ? oathNow(w) : null, horn = hornNow(w), t = horn < 0 ? -1 : horn + more / 60;
  if (!now) return null;
  if (i === now.king) {
    const k = kingNow(w)!, s = k.t + more / 60, up = t >= 0 ? hornUp(t) : k.move === MOVE.hands ? blastUp(s) : 0, how = k.how, swing = LOOKS.king.swings[k.move];
    if (up) return { ...still, reach: [up, up, 0.62, 0.12], stoop: -0.16 * up, props: [] };
    if (!how || !swing || t >= 0) return { ...still, props: now.phase === OATH_PHASE.won ? [] : LOOKS.king.sword };
    const u = s / how.winds, v = clamp((s - how.winds) / how.after), wound = swing.wound ?? 0;
    // (slowly up, and down in the last of it)
    const at = s < how.winds ? swing.hit * (u < 0.75 ? 0.72 * smooth(u / 0.75) : 0.72 + 0.28 * ((u - 0.75) / 0.25) ** 2) : swing.hit + (swing.end - swing.hit) * v;
    const turn = s < how.winds ? (u < 0.75 ? -wound * smooth(u / 0.75) : -wound + wound * 1.4 * ((u - 0.75) / 0.25)) : wound * 0.4 + ((swing.past ?? 0) - wound * 0.4) * smooth(clamp(v * 2)) * (1 - smooth(clamp(v * 2 - 1)));
    return { ...still, move: swing.clip, t: at, turn, walk: 'legs', props: LOOKS.king.sword };
  }
  const k = now.allies.indexOf(i), down = (s: number): BodyFx => (s < HORN.takes ? { ...still, move: 'kneelup', t: KNEEL.up - (KNEEL.up - KNEEL.down) * (s / HORN.takes) } : { ...still, move: 'kneel', t: 0 });
  if (i === now.yrsa && t >= 0) {
    const turn = toCamera(w, i, t, HORN.all);
    return t < HORN.sinks ? { ...still, move: 'kneelup', t: 1.58, turn } : { ...(t < HORN.stands ? down(t - HORN.sinks) : { ...still, move: 'kneelup', t: Math.min(1.58, KNEEL.down + t - HORN.stands) }), turn };
  }
  return k >= 0 && now.knelt[k] >= 0 ? down(now.knelt[k] + more / 60) : null;
}

// ---- what hangs on them ----

/** A geometry in one colour, ready to be merged with others in theirs. */
export function inColour(g: THREE.BufferGeometry, colour: string): THREE.BufferGeometry {
  const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(colour), rgb = new Float32Array(q.attributes.position.count * 3);
  for (let i = 0; i < rgb.length; i += 3) { rgb[i] = c.r; rgb[i + 1] = c.g; rgb[i + 2] = c.b; }
  q.deleteAttribute('uv'); q.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  return q;
}
/** A long horn of an ox long dead, its mouthpiece in the origin, going out to +x and curling up, with three gold bands. */
function hornShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], n = 10, at = (k: number): [number, number, number] => { const u = k / n; return [1.75 * Math.sin(u * 1.35), 1.15 * (1 - Math.cos(u * 1.75)) - 0.16 * Math.sin(u * 3), 0.075 + 0.36 * u ** 1.7]; };
  for (let k = 0; k < n; k++) {
    const [x, y, r0] = at(k), [x2, y2, r1] = at(k + 1), l = Math.hypot(x2 - x, y2 - y), gold = k === 0 || k === 4 || k === n - 1, more = gold ? 0.045 : 0;
    parts.push(inColour(new THREE.CylinderGeometry(r1 + more, r0 + more, l * 1.06, 10, 1, !gold).rotateZ(Math.atan2(y2 - y, x2 - x) - Math.PI / 2).translate((x + x2) / 2, (y + y2) / 2, 0), gold ? '#d9a441' : k < 4 ? '#6d5642' : '#e4d6b4'));
  }
  const [x, y, r] = at(n), [px, py] = at(n - 1);
  parts.push(inColour(new THREE.CircleGeometry(r * 0.92, 12).rotateY(Math.PI / 2).rotateZ(Math.atan2(y - py, x - px)).translate(x + 0.05 * (x - px), y + 0.12 * (y - py) + 0.02, 0), '#2a1d16'));
  return mergeGeometries(parts)!;
}
/** Yrsa's cloak, hung from the neck in the origin to 1 below it, spread and folded, its outside to -x (she looks to +x); a collar of fur on it. */
function cloakShape(): THREE.BufferGeometry {
  const across = 14, down = 6, at: number[] = [], index: number[] = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) {
    const v = j / down, a = (i / across - 0.5) * (2.5 + 0.35 * v), r = 0.52 + 0.62 * Math.sqrt(v) + 0.07 * v * Math.cos(i * 2.6);
    at.push(-Math.cos(a) * r * (0.72 + 0.28 * v) - 0.08 * v, -v, Math.sin(a) * r * 1.12);
  }
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const k = j * (across + 1) + i; index.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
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
/** Seven points, as there are seven swords round the crown on the hillside. */
function crownShape(): THREE.BufferGeometry {
  const r = 0.44, parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(r, r * 0.94, 0.26, 14, 1, true).toNonIndexed(), new THREE.TorusGeometry(r * 0.97, 0.055, 6, 14).rotateX(Math.PI / 2).translate(0, -0.12, 0).toNonIndexed()];
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; parts.push(new THREE.ConeGeometry(0.13, 0.42, 4).translate(Math.cos(a) * r, 0.3, Math.sin(a) * r).toNonIndexed(), new THREE.IcosahedronGeometry(0.075, 0).translate(Math.cos(a) * r, 0.53, Math.sin(a) * r)); }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }))!;
}
/** u from the top of Yrsa's head to where her cloak hangs from. */
const NECK = 0.95;

/** The crown and horn, the plume and cloak, and the chalk that gets up round him as he blows. */
export class OathPeople {
  readonly group = new THREE.Group();
  private readonly horn: THREE.Mesh;
  private readonly cloak: THREE.Mesh;
  private readonly crown: THREE.Mesh;
  private readonly plume = new THREE.Group();
  private readonly waves: THREE.Mesh[] = [];
  constructor() {
    const lit = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92, ...o }); moodLit(m); return m; };
    this.crown = new THREE.Mesh(crownShape(), lit({ color: GOLD, metalness: 0.35, roughness: 0.35, emissive: '#7a4a00', emissiveIntensity: 0.55, side: THREE.DoubleSide }));
    const white = lit({ color: PLUME, emissive: '#5a564c', emissiveIntensity: 0.4 });
    this.horn = new THREE.Mesh(hornShape(), lit({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
    this.cloak = new THREE.Mesh(cloakShape(), lit({ color: '#f3eee0', emissive: '#4c4a46', emissiveIntensity: 0.35, side: THREE.DoubleSide }));
    const wave = waveShape(), dust = dustMap();
    for (let k = 0; k < WAVES.n; k++) { const m = new THREE.Mesh(wave, new THREE.MeshBasicMaterial({ map: dust, color: '#f4ead2', transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.raycast = () => {}; this.waves.push(m); }
    for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 - k * 0.022, 0), white); m.position.set(0.12 - k * 0.2, 0.3 + Math.sin(k * 0.62) * 0.34 - k * 0.035, 0); m.scale.set(1.25, 1.1, 0.62); m.castShadow = true; this.plume.add(m); }
    for (const m of [this.crown, this.horn, this.cloak, ...this.plume.children as THREE.Mesh[]]) m.raycast = () => {};
    this.crown.castShadow = this.horn.castShadow = this.cloak.castShadow = this.cloak.receiveShadow = true;
    this.group.add(this.crown, this.horn, this.cloak, this.plume, ...this.waves);
  }
  sync(w: World, alpha: number, drawnAt: (i: number) => At, headAt: (i: number) => THREE.Vector3 | null, ground: Ground): void {
    const now = oathNow(w)!, turned = (i: number): number => w.bodies.face[i] + (oathBodyFx(w, i, alpha)?.turn ?? 0) / TAU;
    const king = LOOKS.king.dressed && now.king >= 0 ? headAt(now.king) : null, yrsa = LOOKS.yrsa.dressed && now.yrsa >= 0 ? headAt(now.yrsa) : null, looks = yrsa ? turned(now.yrsa) : 0;
    this.wear(this.crown, king, king ? turned(now.king) : 0, LOOKS.king.size, 0.62);
    this.wear(this.plume, yrsa, looks, 1.5, -0.1);
    // her cloak falls from her neck to the ground, and lies in folds round her as she kneels
    this.cloak.visible = !!yrsa;
    if (yrsa) { const foot = ground(...drawnAt(now.yrsa)).y, neck = yrsa.y - NECK; this.cloak.position.set(yrsa.x, neck, yrsa.z); this.cloak.rotation.set(0, -looks * TAU, 0); const low = clamp((3.2 - (neck - foot)) / 1.4); this.cloak.scale.set(1.12 + 0.25 * low, Math.max(0.4, neck - foot - 0.08), 1.12 + 0.2 * low); }
    this.blow(w, alpha, now.king, king, drawnAt, ground);
  }
  /** The horn hangs at his side; he puts it to his mouth, and as he blows the chalk gets up round him in waves. */
  private blow(w: World, alpha: number, king: number, head: THREE.Vector3 | null, drawnAt: (i: number) => At, ground: Ground): void {
    const t = hornNow(w) < 0 ? -1 : hornNow(w) + alpha / 60, does = kingNow(w)!, short = t < 0 && does.move === MOVE.hands ? does.t + alpha / 60 : -1;
    this.horn.visible = !!head;
    const foot = head ? ground(...drawnAt(king)).clone() : null;
    if (head && foot) {
      const face = w.bodies.face[king] * TAU, cx = Math.cos(face), cy = Math.sin(face), up = short >= 0 ? blastUp(short) : hornUp(t), blows = (t > HORN.up && t < HORN.out) || (short > 0.25 && short < HANDS.blast - 0.2) ? 0.035 * Math.sin(t * 34) : 0;
      // (at his side: along his left hip, its mouth back and up)
      const side = new THREE.Vector3(foot.x + cy * 1.15 - cx * 0.7, foot.y + 1.9, foot.z - cx * 1.15 - cy * 0.7), mouth = new THREE.Vector3(head.x + cx * 0.72, head.y - 0.62, head.z + cy * 0.72);
      this.horn.position.lerpVectors(side, mouth, up); this.horn.rotation.set(0, -face, (1 - up) * -0.5 + up * 0.28 + blows, 'YXZ'); this.horn.scale.setScalar(0.72 + 0.4 * up + blows);
    }
    for (let k = 0; k < this.waves.length; k++) {
      // (the short blast sends out one, and a small one)
      const m = this.waves[k], u = foot && t >= 0 ? (t - HORN.up - k * WAVES.every) / WAVES.lasts : short >= 0 && !k ? (short - 0.25) / 0.75 : -1, far = short >= 0 ? WAVES.far * 0.35 : WAVES.far;
      m.visible = u > 0 && u < 1;
      if (!m.visible || !foot) continue;
      const out = 1 - (1 - u) ** 2;
      m.position.set(foot.x, foot.y, foot.z); m.rotation.y = k * 1.9; m.scale.set(1.2 + far * out, 0.7 + 0.9 * out, 1.2 + far * out);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.75 * Math.min(1, u * 8) * (1 - u) ** 1.2;
    }
  }
  private wear(m: THREE.Object3D, at: THREE.Vector3 | null, face: number, size: number, up: number): void {
    m.visible = !!at;
    if (at) { m.position.set(at.x, at.y + up, at.z); m.rotation.set(0, -face * TAU, 0); m.scale.setScalar(size); }
  }
}
