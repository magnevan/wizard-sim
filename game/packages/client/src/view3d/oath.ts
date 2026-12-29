/**
 * The oath, drawn (sim doors.ts, oath-king.ts): the doors the dead carry, with the forks between them and the fire or ice on them, King
 * Sverre's crown and horn, Yrsa's plume and white cloak, the gravestones her knights hold before them, and the dark behind his door. The bodies themselves are the
 * dead's own models (bodies.ts). Read from the world each frame.
 *
 * Which side is dangerous is told by its forks: on the front they are levelled and drawn back before they thrust, everywhere else
 * they stand upright. why: design/2026-12-29-doors-the-dead-carry
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, DOORS, DOOR_IS, FORM, MAX_DOORS, OATH_PHASE, SIDES, carriesDoor, doorNow, doorsNow, fellNow, formNow, hornNow, oathNow, oathSite, squareHalf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { moodLit } from '../world/mood';
import { BodyBurn } from './fx/body-burn';
import type { Glow } from './fx/lights';
import { hash } from './fx/math';
import { MAX } from './fx/statuses';
import type { BodyFx } from './fx/infusion';
import { model, type Model } from '../art/model-pose';
import { toCamera } from './moment-view';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = readonly [number, number];
/** A door: u wide, high and thick, and u off the ground as it is carried. */
const WIDE = 2.24, HIGH = 2.4, THICK = 0.16, LIFT = 0.55;
/** Paint, worn down to the wood: each door comes from somebody's house. */
const PAINTS = ['#8a4638', '#4f747a', '#a5814f', '#66794f', '#7d5640', '#b7a683', '#56668a'].map((c) => new THREE.Color(c));
const CHAR = new THREE.Color('#1d1512'), WET = new THREE.Color('#3b4650'), ICED = new THREE.Color('#cfe4ec'), GOLD = '#ffc53a', STONE = '#b9b4a6', PLUME = '#f6f1e4', BONE = '#e6dcc0', FIRE = '#ff8a30';
/** Forks to a door, u long, and u up that they are held. */
const FORKS = 2, LONG = 4.2, HELD = 1.55;
/** s the doors of a fallen square lie there, the last of them sinking into the ground. */
const LIES = 9, SINKS = 1.5;
const TAU = Math.PI * 2;
/** u from the top of Yrsa's head to where her cloak hangs from. */
const NECK = 0.95;
const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

/** What stands for a body of these kinds is drawn here alone. */
export const isDoor = (arch: number): boolean => arch === ARCH.door;
/** Whether body i stands behind a door it holds up: it is drawn with the door, as only its skull, hands and feet show. On its way in, under a door knocked flat, and once its door is gone, it is drawn as anybody. */
export const behindDoor = (w: World, i: number): boolean => { const k = w.oath && w.bodies.arch[i] === ARCH.skeleton ? carriesDoor(w, i) : -1; if (k < 0) return false; return doorNow(w, k)?.is === DOOR_IS.up; };
/** How much bigger than any other dead knight he is. */
export const KING_SIZE = 1.35;
/** And how much bigger the captain of those who keep him in is than her knights. */
export const YRSA_SIZE = 1.18;
/** The horn (s since he raised it, hornNow): it is at his mouth by `up`, blown until `out`, and down again; when she sinks to one knee, how long that takes, and when she gets up; and how long it all is. */
const HORN = { up: 0.6, out: 2.3, sinks: 1.9, takes: 0.7, stands: 3.1, all: 5 } as const;
/** The knights' `kneelup` clip: s at which they are still down, and stand. */
const KNEEL = { down: 0.4, up: 1.45 } as const;
/** How far up the horn is: 0 at his side, 1 at his mouth. */
const hornUp = (t: number): number => { const k = t < 0 ? 0 : Math.min(clamp((t - 0.1) / (HORN.up - 0.1)), clamp((HORN.out + 0.7 - t) / 0.6)); return k * k * (3 - 2 * k); };
/** What the king, his captain and her knights do beyond standing and walking, and whoever is under a door that lies flat. `more`: steps past the last one. */
export function oathBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (!w.oath) return null;
  const arch = w.bodies.arch[i], still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };
  if (arch === ARCH.skeleton) { const k = carriesDoor(w, i), d = k < 0 ? null : doorNow(w, k); return d?.is === DOOR_IS.flat ? { ...still, stoop: 0.85 + 0.12 * Math.sin((d.t + more) / 5), reach: [1, 1, -0.9, 0.3], props: [] } : null; }
  const now = arch === ARCH.king || arch === ARCH.yrsa || arch === ARCH.oathKnight ? oathNow(w) : null, horn = hornNow(w), t = horn < 0 ? -1 : horn + more / 60;
  if (!now) return null;
  if (i === now.king) {
    const up = hornUp(t);
    return { ...still, ...(up ? { reach: [up, up, 0.62, 0.12] as const, stoop: -0.16 * up } : {}), ...(now.phase === OATH_PHASE.open && t < 0 ? {} : { props: [] }) }; // (his sword only shows while he can be reached: it would stick out through the doors)
  }
  const k = now.allies.indexOf(i), down = (s: number): BodyFx => (s < HORN.takes ? { ...still, move: 'kneelup', t: KNEEL.up - (KNEEL.up - KNEEL.down) * (s / HORN.takes) } : { ...still, move: 'kneel', t: 0 });
  if (i === now.yrsa && t >= 0) {
    const turn = toCamera(w, i, t, HORN.all);
    return t < HORN.sinks ? { ...still, move: 'kneelup', t: 1.58, turn } : { ...(t < HORN.stands ? down(t - HORN.sinks) : { ...still, move: 'kneelup', t: Math.min(1.58, KNEEL.down + t - HORN.stands) }), turn };
  }
  return k >= 0 && now.knelt[k] >= 0 ? down(now.knelt[k] + more / 60) : null;
}

/** Five boards, two battens and a slanting one on the outside, hinges and a ring; its foot in the origin and its outside to +x, the boards painted white (each door has its own colour) and the rest in its own. */
function doorShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], c = new THREE.Color();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: THREE.ColorRepresentation, turn = 0): void => {
    const g = new THREE.BoxGeometry(d, h, w).toNonIndexed().rotateX(turn).translate(x, y, z);
    c.set(colour);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
    parts.push(g);
  };
  for (let k = 0; k < 5; k++) { const v = 0.8 + 0.2 * hash(k * 3.1), top = hash(k * 7.7) * 0.12; box(WIDE / 5 - 0.03, HIGH - top, THICK, 0, (HIGH - top) / 2, (k - 2) * (WIDE / 5), new THREE.Color(v, v, v)); }
  const out = THICK / 2 + 0.05;
  for (const y of [0.45, HIGH - 0.5]) { box(WIDE - 0.1, 0.27, 0.12, out, y, 0, '#8d7a66'); box(WIDE * 0.55, 0.1, 0.05, out + 0.08, y, -WIDE * 0.2, '#2b2a2c'); }
  box(WIDE * 1.05, 0.22, 0.09, out, HIGH / 2, 0, '#7d6b58', 0.68);
  box(0.24, 0.24, 0.09, out + 0.05, HIGH * 0.5, WIDE * 0.34, '#2b2a2c');
  return mergeGeometries(parts)!;
}
/** A geometry in one colour, ready to be merged with others in theirs. */
function inColour(g: THREE.BufferGeometry, colour: string): THREE.BufferGeometry {
  const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(colour), rgb = new Float32Array(q.attributes.position.count * 3);
  for (let i = 0; i < rgb.length; i += 3) { rgb[i] = c.r; rgb[i + 1] = c.g; rgb[i + 2] = c.b; }
  q.deleteAttribute('uv'); q.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  return q;
}
/** u off the ground that the carrier's chin is, and how much bigger than its own the skull is drawn, to be seen over the door. */
const CHIN = LIFT + HIGH - 0.02, SKULL = 1.3;
/** Whoever carries a door, behind it, its outside to +x and the ground in the origin: neck, ribs and hips, and its fingers over the door's edge. Its skull is the skeleton's own (skullOf), and its feet are apart (footShape), for they step. */
function carrierShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry): void => { parts.push(inColour(g, BONE)); };
  add(new THREE.CylinderGeometry(0.1, 0.1, 2.1, 6).translate(-0.5, CHIN - 1, 0));
  for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.4, 0.1, 0.78 - k * 0.08).translate(-0.48, CHIN - 0.3 - k * 0.26, 0));
  add(new THREE.BoxGeometry(0.34, 0.22, 0.56).translate(-0.5, CHIN - 1.6, 0));
  for (const e of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.62, 5).rotateX(e * 1.1).translate(-0.4, CHIN - 0.12, e * 0.5));
    for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.3, 0.12, 0.1).translate(-0.02, LIFT + HIGH + 0.02, e * (0.62 + k * 0.13)));
  }
  return mergeGeometries(parts)!;
}
/** The skull out of the skeleton's model as it stands there: every face that hangs on its head, chin in the origin, looking to +x. */
function skullOf(m: Model): { shape: THREE.BufferGeometry; map: THREE.Texture | null } | null {
  let skin: THREE.SkinnedMesh | null = null;
  m.scene.updateMatrixWorld(true);
  m.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skin ??= o as THREE.SkinnedMesh; });
  if (!skin) return null;
  const mesh = skin as THREE.SkinnedMesh, g = mesh.geometry, { skinIndex, skinWeight, uv } = g.attributes, head = mesh.skeleton.bones.map((q) => /^head/i.test(q.name)), v = new THREE.Vector3(), at: number[] = [], uvs: number[] = [];
  const onHead = (i: number): boolean => { let k = 0; for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j; return head[skinIndex.getComponent(i, k)]; };
  for (let t = 0, n = g.index ? g.index.count : g.attributes.position.count; t < n; t += 3) {
    const three = [t, t + 1, t + 2].map((q) => (g.index ? g.index.getX(q) : q));
    if (!three.every(onHead)) continue;
    for (const i of three) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld); at.push(v.x, v.y, v.z); uvs.push(uv.getX(i), uv.getY(i)); }
  }
  if (!at.length) return null;
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  shape.rotateY(Math.PI / 2).computeVertexNormals(); shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  shape.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2).scale(SKULL, SKULL, SKULL);
  const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  return { shape, map: mat.map ?? null };
}
/** The ice on a frozen door: what holds it to the ground, and what hangs off it; as the door stands, its outside to +x. */
function iceShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) { const z = (k / 8 - 0.5) * WIDE * 1.08, h = 0.7 + hash(k * 2.3) * 0.75; parts.push(inColour(new THREE.ConeGeometry(0.2 + hash(k * 4.1) * 0.12, h, 5).rotateZ(-0.35 * hash(k * 1.7)).translate(0.16, h / 2, z), k % 3 ? '#b9dbe8' : '#e8f6fa')); }
  for (let k = 0; k < 6; k++) { const z = (k / 5 - 0.5) * WIDE * 0.92, h = 0.45 + hash(k * 5.9) * 0.6; parts.push(inColour(new THREE.ConeGeometry(0.1, h, 5).rotateX(Math.PI).translate(0.2, LIFT + HIGH - h / 2 + 0.05, z), '#d5edf4')); }
  parts.push(inColour(new THREE.BoxGeometry(0.34, 0.16, WIDE * 1.02).translate(0.02, LIFT + HIGH + 0.03, 0), '#eef8fb'));
  return mergeGeometries(parts)!;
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
/** A bony shin and foot, its heel in the origin and its toes to +x. */
function footShape(): THREE.BufferGeometry {
  return mergeGeometries([new THREE.BoxGeometry(0.5, 0.13, 0.26).translate(0.14, 0.07, 0), new THREE.CylinderGeometry(0.075, 0.095, 0.8, 6).translate(-0.04, 0.45, 0)].map((g) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); return q; }))!;
}
/** A fork along +x, its butt in the origin. */
function forkShape(): THREE.BufferGeometry {
  const pole = new THREE.CylinderGeometry(0.05, 0.06, LONG - 0.7, 6).rotateZ(-Math.PI / 2).translate((LONG - 0.7) / 2, 0, 0).toNonIndexed(), parts: THREE.BufferGeometry[] = [pole];
  parts.push(new THREE.BoxGeometry(0.09, 0.09, 0.62).translate(LONG - 0.7, 0, 0).toNonIndexed());
  for (const z of [-0.27, 0, 0.27]) parts.push(new THREE.ConeGeometry(0.05, 0.8, 5).rotateZ(-Math.PI / 2).translate(LONG - 0.3, 0, z).toNonIndexed());
  const wood = new THREE.Color('#7a5a3a'), iron = new THREE.Color('#5c6068');
  parts.forEach((g, i) => { const c = i ? iron : wood; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, q) => [c.r, c.g, c.b][q % 3]), 3)); });
  return mergeGeometries(parts)!;
}
function crownShape(): THREE.BufferGeometry {
  const r = 0.44, parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(r, r * 0.94, 0.26, 14, 1, true).toNonIndexed(), new THREE.TorusGeometry(r * 0.97, 0.055, 6, 14).rotateX(Math.PI / 2).translate(0, -0.12, 0).toNonIndexed()];
  // (seven points, as there are seven swords round the crown on the hillside)
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; parts.push(new THREE.ConeGeometry(0.13, 0.42, 4).translate(Math.cos(a) * r, 0.3, Math.sin(a) * r).toNonIndexed(), new THREE.IcosahedronGeometry(0.075, 0).translate(Math.cos(a) * r, 0.53, Math.sin(a) * r)); }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }))!;
}
/** A gravestone, round at the top, its foot in the origin and its face to +x. */
function stoneShape(): THREE.BufferGeometry {
  const s = new THREE.Shape(), w = 0.72, h = 1.75;
  s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h); s.absarc(0, h, w, 0, Math.PI, false); s.lineTo(-w, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -0.12).rotateY(Math.PI / 2);
}

interface Pose { x: number; y: number; face: number }

export class OathView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly doors: THREE.InstancedMesh;
  private readonly forks: THREE.InstancedMesh;
  private readonly stones: THREE.InstancedMesh;
  private readonly carriers: THREE.InstancedMesh;
  /** Their skulls, once the skeleton's model has loaded. */
  private skulls: THREE.InstancedMesh | null = null;
  private readonly ice: THREE.InstancedMesh;
  private readonly horn: THREE.Mesh;
  private readonly cloak: THREE.Mesh;
  private readonly waves: THREE.Mesh[] = [];
  private readonly feet: THREE.InstancedMesh;
  private readonly crown: THREE.Mesh;
  private readonly plume = new THREE.Group();
  private readonly dark: THREE.Mesh;
  private readonly gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private readonly burn = new BodyBurn(MAX, this.gas);
  private readonly o = new THREE.Object3D();
  private readonly c = new THREE.Color();
  /** Each door's pose at the last two ticks, so that they glide between them as bodies do. */
  private was = new Map<number, Pose>();
  private is = new Map<number, Pose>();
  private tick = -1;

  constructor(private readonly parent: THREE.Object3D, fx: THREE.Object3D, private readonly glow: Glow) {
    this.group.name = 'oath';
    const lit = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92, ...o }); moodLit(m); return m; };
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh => { const i = new THREE.InstancedMesh(g, m, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.raycast = () => {}; i.count = 0; return i; };
    this.doors = many(doorShape(), lit({ vertexColors: true }), MAX_DOORS * 2); this.doors.setColorAt(0, CHAR);
    this.forks = many(forkShape(), lit({ vertexColors: true }), MAX_DOORS * FORKS);
    this.stones = many(stoneShape(), lit({ color: STONE }), 6);
    this.carriers = many(carrierShape(), lit({ vertexColors: true }), MAX_DOORS);
    this.ice = many(iceShape(), lit({ vertexColors: true, roughness: 0.3, emissive: '#24424e', emissiveIntensity: 0.6 }), MAX_DOORS);
    this.feet = many(footShape(), lit({ color: BONE }), MAX_DOORS * 2);
    this.crown = new THREE.Mesh(crownShape(), lit({ color: GOLD, metalness: 0.35, roughness: 0.35, emissive: '#7a4a00', emissiveIntensity: 0.55, side: THREE.DoubleSide }));
    const white = lit({ color: PLUME, emissive: '#5a564c', emissiveIntensity: 0.4 });
    this.horn = new THREE.Mesh(hornShape(), lit({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
    this.cloak = new THREE.Mesh(cloakShape(), lit({ color: '#f3eee0', emissive: '#4c4a46', emissiveIntensity: 0.35, side: THREE.DoubleSide }));
    const wave = waveShape(), dust = dustMap();
    for (let k = 0; k < WAVES.n; k++) { const m = new THREE.Mesh(wave, new THREE.MeshBasicMaterial({ map: dust, color: '#f4ead2', transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.raycast = () => {}; this.waves.push(m); }
    for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 - k * 0.022, 0), white); m.position.set(0.12 - k * 0.2, 0.3 + Math.sin(k * 0.62) * 0.34 - k * 0.035, 0); m.scale.set(1.25, 1.1, 0.62); m.castShadow = true; this.plume.add(m); }
    this.dark = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1), new THREE.MeshBasicMaterial({ color: '#0b0709' }));
    for (const m of [this.crown, this.dark, this.horn, this.cloak, ...this.plume.children as THREE.Mesh[]]) m.raycast = () => {};
    this.crown.castShadow = this.horn.castShadow = this.cloak.castShadow = this.cloak.receiveShadow = true;
    this.group.add(this.doors, this.carriers, this.feet, this.forks, this.stones, this.ice, this.crown, this.horn, this.cloak, this.plume, this.dark, ...this.waves); fx.add(this.burn.mesh);
  }
  hide(): void { this.group.removeFromParent(); this.burn.count = 0; }

  /** `headAt`: the top of body i's head as it is posed (bodies.ts). */
  sync(w: World, alpha: number, drawnAt: (i: number) => At, headAt: (i: number) => THREE.Vector3 | null, ground: Ground): void {
    if (!this.group.parent) this.parent.add(this.group);
    const all = doorsNow(w), t = (w.clock[0] + alpha) / 60, now = oathNow(w)!, o = this.o;
    if (this.tick !== w.clock[0]) { this.was = this.tick === w.clock[0] - 1 ? this.is : new Map(); this.is = new Map(all.map((d) => [d.k, { x: d.x, y: d.y, face: d.face }])); this.tick = w.clock[0]; }
    const forms = [formNow(w, FORM.row), formNow(w, FORM.square)];
    if (!this.skulls) {
      const m = model('skeleton'), skull = m && skullOf(m);
      if (skull) { const mat = new THREE.MeshStandardMaterial({ map: skull.map, roughness: 0.9 }); moodLit(mat); this.skulls = new THREE.InstancedMesh(skull.shape, mat, MAX_DOORS); this.skulls.castShadow = this.skulls.receiveShadow = true; this.skulls.frustumCulled = false; this.skulls.raycast = () => {}; this.group.add(this.skulls); }
    }
    let n = 0, f = 0, burns = 0, held = 0, feet = 0, iced = 0;
    const light = new THREE.Vector3(); let lights = 0;
    for (const d of all) {
      if (d.is === DOOR_IS.ash) continue;
      const a = this.was.get(d.k), turn = a ? ((d.face - a.face + 1.5) % 1) - 0.5 : 0, near = a && Math.hypot(d.x - a.x, d.y - a.y) < 1.5;
      const x = near ? a.x + (d.x - a.x) * alpha : d.x, y = near ? a.y + (d.y - a.y) * alpha : d.y, face = (near ? a.face + turn * alpha : d.face) * TAU, cx = Math.cos(face), cy = Math.sin(face), g = ground(x, y).clone(), step = !d.frozen && (d.is === DOOR_IS.up || d.is === DOOR_IS.comes) ? Math.abs(Math.sin(t * 5.2 + d.k * 1.9)) * 0.07 : 0;
      // knocked flat it falls back over whoever holds it, and is heaved up again in its last half second; on its way in it is carried overhead
      const fallen = d.is === DOOR_IS.flat ? Math.min(clamp(d.t / 14), clamp((DOORS.flat * 60 - d.t) / 28)) : 0;
      o.rotation.set(0, -face, 0, 'YXZ'); o.scale.setScalar(1);
      if (d.is === DOOR_IS.comes) { o.position.set(g.x - cx * HIGH / 2, g.y + 2.35 + step, g.z - cy * HIGH / 2); o.rotation.z = -Math.PI / 2 + 0.08; }
      else { o.position.set(g.x + cx * fallen * 0.5, g.y + LIFT * (1 - fallen) + 0.12 * fallen + step, g.z + cy * fallen * 0.5); o.rotation.z = -0.06 - fallen * 1.46 + 0.03 * Math.sin(t * 2.3 + d.k); }
      this.c.copy(PAINTS[(d.k * 3) % PAINTS.length]).lerp(CHAR, clamp(d.burnt * 1.25)); if (d.frozen) this.c.lerp(ICED, 0.72); else if (d.soaked) this.c.lerp(WET, 0.6);
      o.updateMatrix(); this.doors.setMatrixAt(n, o.matrix); this.doors.setColorAt(n++, this.c);
      if (d.is === DOOR_IS.up) {
        o.rotation.set(0, -face, 0, 'YXZ'); o.position.set(g.x, g.y + step, g.z); o.updateMatrix(); this.carriers.setMatrixAt(held, o.matrix); if (d.frozen) this.ice.setMatrixAt(iced++, o.matrix);
        // (it looks about over the door's edge, unless it is frozen stiff)
        const nods = d.frozen ? 0 : Math.sin(t * 1.3 + d.k * 2.1);
        o.position.set(g.x - cx * 0.36, g.y + CHIN + step * 1.5, g.z - cy * 0.36); o.rotation.set(0, -face + nods * 0.28, -0.12 + 0.05 * Math.sin(t * 2.1 + d.k), 'YXZ'); o.updateMatrix(); this.skulls?.setMatrixAt(held, o.matrix); held++;
        o.rotation.set(0, -face, 0, 'YXZ');
        for (let k = 0; k < 2; k++) {
          const beat = d.frozen ? 0.4 : t * 5.2 + d.k * 1.9 + k * Math.PI, off = k ? 0.26 : -0.26, go = Math.sin(beat) * 0.18 - 0.12;
          o.position.set(g.x - cy * off + cx * go, g.y + Math.max(0, Math.cos(beat)) * 0.14, g.z + cx * off + cy * go); o.updateMatrix(); this.feet.setMatrixAt(feet++, o.matrix);
        }
      }
      if (d.burnt && burns + 3 <= MAX) {
        const big = clamp(d.burnt * 9) * (d.burnt > 0.9 ? 0.75 : 1);
        for (let k = 0; k < 3; k++) { const off = (k - 1) * WIDE * 0.32; this.gas.uP.value[burns].set(x - cy * off + cx * 0.12, g.y + 0.5 + (k % 2 ? 0.9 : 0.1), y + cx * off + cy * 0.12, (2.3 + (k % 2) * 0.8) * big); this.gas.uS.value[burns].set(1, 0, 0, 0); this.gas.uS2.value[burns].set(0, 0.62, d.k * 2.7 + k, 0); burns++; }
        light.add(g); lights++;
      }
      // forks: two between this door and the next
      const form = forms[d.form];
      if (d.is !== DOOR_IS.up || !form) continue;
      const front = Math.abs(((d.face - form.front + 2.5) % 1) - 0.5) < 0.1, back = front ? (form.fork <= 1 ? form.fork * 1.5 : -1.5 * Math.sin((form.fork - 1) * Math.PI)) : 0;
      for (let k = 0; k < FORKS; k++) {
        const off = (k ? 1 : -1) * (DOORS.wide / 2 - 0.13), px = g.x - cy * off, pz = g.z + cx * off, start = front ? -1.5 - back : -0.5;
        o.position.set(px + cx * start, g.y + (front ? HELD : 0.35) + step, pz + cy * start); o.rotation.set(0, -face, front ? -0.03 + 0.05 * Math.sin(t * 3 + d.k + k) : 1.38 + 0.05 * Math.sin(t * 2 + d.k * 2 + k), 'YXZ');
        o.updateMatrix(); this.forks.setMatrixAt(f++, o.matrix);
      }
    }
    // the square that fell open: its doors flat on the chalk, outwards
    const fell = fellNow(w), age = fell ? fell.t / 60 : LIES;
    if (fell && age < LIES) {
      const [hx, hy] = squareHalf(fell.n), sides = SIDES[fell.n];
      let k = 0;
      sides.forEach((count, side) => {
        for (let j = 0; j < count; j++, k++) {
          if (!(fell.mask & (1 << k)) || n >= MAX_DOORS * 2) continue;
          const face = (fell.a + side * 0.25) * TAU, out = side % 2 ? hy : hx, along = side % 2 ? hx : hy, off = (j - (count - 1) / 2) * ((2 * along) / count), skew = (hash(k * 5.3 + fell.n) - 0.5) * 0.5, x = fell.x + Math.cos(face) * out - Math.sin(face) * off, y = fell.y + Math.sin(face) * out + Math.cos(face) * off, g = ground(x, y);
          const down = clamp(age / 0.4) ** 2, sinks = clamp((age - (LIES - SINKS)) / SINKS) * 0.5;
          o.position.set(g.x, g.y + 0.1 - sinks, g.z); o.rotation.set(0, -face - skew * down, -down * (Math.PI / 2 - 0.05), 'YXZ'); o.updateMatrix();
          this.doors.setMatrixAt(n, o.matrix); this.doors.setColorAt(n++, this.c.copy(PAINTS[((k + 5) * 3) % PAINTS.length]));
        }
      });
    }
    this.doors.count = n; this.forks.count = f; this.carriers.count = held; this.feet.count = feet; this.ice.count = iced; this.ice.instanceMatrix.needsUpdate = true; if (this.skulls) { this.skulls.count = held; this.skulls.instanceMatrix.needsUpdate = true; } this.carriers.instanceMatrix.needsUpdate = this.feet.instanceMatrix.needsUpdate = true; this.doors.instanceMatrix.needsUpdate = this.forks.instanceMatrix.needsUpdate = true; if (this.doors.instanceColor) this.doors.instanceColor.needsUpdate = true;
    this.gas.uClock.value = t; this.burn.count = burns;
    if (lights) { light.divideScalar(lights); light.y += 3.4; this.glow(light, FIRE, (9 + 3 * lights) * (0.9 + 0.1 * Math.sin(t * 19)), 15, 1.5); }

    this.wear(this.crown, now.king >= 0 ? headAt(now.king) : null, now.king >= 0 ? w.bodies.face[now.king] : 0, KING_SIZE, 0.62);
    const yrsa = now.yrsa >= 0 ? headAt(now.yrsa) : null, looks = now.yrsa >= 0 ? w.bodies.face[now.yrsa] + (oathBodyFx(w, now.yrsa, alpha)?.turn ?? 0) / TAU : 0;
    this.wear(this.plume, yrsa, looks, 1.5, -0.1);
    // her cloak falls from her neck to the ground, and lies in folds round her as she kneels
    this.cloak.visible = !!yrsa;
    if (yrsa) { const foot = ground(...drawnAt(now.yrsa)).y, neck = yrsa.y - NECK; this.cloak.position.set(yrsa.x, neck, yrsa.z); this.cloak.rotation.set(0, -looks * TAU, 0); const low = clamp((3.2 - (neck - foot)) / 1.4); this.cloak.scale.set(1.12 + 0.25 * low, Math.max(0.4, neck - foot - 0.08), 1.12 + 0.2 * low); }
    this.blow(w, alpha, now.king, headAt, drawnAt, ground);
    let s = 0;
    for (const i of now.allies) {
      if (i === now.yrsa) continue;
      const [x, y] = drawnAt(i), face = w.bodies.face[i] * TAU, g = ground(x, y), push = now.shoves > 0 || now.winds > 0 ? 0.25 : 0;
      o.position.set(g.x + Math.cos(face) * (0.85 + push), g.y + 0.35, g.z + Math.sin(face) * (0.85 + push)); o.rotation.set(0, -face, -0.1, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); this.stones.setMatrixAt(s++, o.matrix);
    }
    this.stones.count = s; this.stones.instanceMatrix.needsUpdate = true;
    const door = oathSite(w).barrow, g = ground(door.x, door.y);
    this.dark.position.set(g.x, g.y + 1.55, g.z - 1.55);
  }
  /** The horn hangs at his side; he puts it to his mouth, and as he blows the chalk gets up round him in waves. */
  private blow(w: World, alpha: number, king: number, headAt: (i: number) => THREE.Vector3 | null, drawnAt: (i: number) => At, ground: Ground): void {
    const head = king >= 0 ? headAt(king) : null, t = hornNow(w) < 0 ? -1 : hornNow(w) + alpha / 60;
    this.horn.visible = !!head;
    const foot = head ? ground(...drawnAt(king)).clone() : null;
    if (head && foot) {
      const face = w.bodies.face[king] * TAU, cx = Math.cos(face), cy = Math.sin(face), up = hornUp(t), blows = t > HORN.up && t < HORN.out ? 0.035 * Math.sin(t * 34) : 0;
      // (at his side: along his left hip, its mouth back and up)
      const side = new THREE.Vector3(foot.x + cy * 1.15 - cx * 0.7, foot.y + 1.9, foot.z - cx * 1.15 - cy * 0.7), mouth = new THREE.Vector3(head.x + cx * 0.72, head.y - 0.62, head.z + cy * 0.72);
      this.horn.position.lerpVectors(side, mouth, up); this.horn.rotation.set(0, -face, (1 - up) * -0.5 + up * 0.28 + blows, 'YXZ'); this.horn.scale.setScalar(1.05 + 0.2 * up + blows);
    }
    for (let k = 0; k < this.waves.length; k++) {
      const m = this.waves[k], u = foot && t >= 0 ? (t - HORN.up - k * WAVES.every) / WAVES.lasts : -1;
      m.visible = u > 0 && u < 1;
      if (!m.visible || !foot) continue;
      const out = 1 - (1 - u) ** 2;
      m.position.set(foot.x, foot.y, foot.z); m.rotation.y = k * 1.9; m.scale.set(1.2 + WAVES.far * out, 0.7 + 0.9 * out, 1.2 + WAVES.far * out);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.75 * Math.min(1, u * 8) * (1 - u) ** 1.2;
    }
  }
  private wear(m: THREE.Object3D, at: THREE.Vector3 | null, face: number, size: number, up: number): void {
    m.visible = !!at;
    if (at) { m.position.set(at.x, at.y + up, at.z); m.rotation.set(0, -face * TAU, 0); m.scale.setScalar(size); }
  }
}

/** The view while the round is fought: pulled out so that the square and the way it goes are both in it, and leant to between the hollow's middle and the king. */
export class OathLook {
  private k = 0;
  private readonly at = { x: 0, y: 0 };
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const now = oathNow(w), e = 1 - Math.exp(-clamp(dt, 0, 0.1) * 1.4);
    if (!now) { this.k = 0; return { x: 0, y: 0, pull: 1 }; }
    const { mid, r } = oathSite(w), f = formNow(w, FORM.square), on = now.phase !== OATH_PHASE.waits && Math.hypot(cx - mid.x, cy - mid.y) < r + 6;
    this.k += ((on ? 1 : 0) - this.k) * e;
    this.at.x += ((f ? f.x - mid.x : 0) - this.at.x) * e; this.at.y += ((f ? f.y - mid.y : 0) - this.at.y) * e;
    return { x: (mid.x + this.at.x * GOES - cx) * LEANS * this.k, y: (mid.y + this.at.y * GOES - cy) * LEANS * this.k, pull: 1 + (PULLS - 1) * this.k };
  }
}
/** The share of the way there that the view leans, how far out it pulls, and how much of the king's way from the middle it goes with him. */
const LEANS = 0.5, PULLS = 1.28, GOES = 0.8;
