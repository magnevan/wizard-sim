/**
 * Faces that talk and blink: whoever's words are on the screen moves their mouth to them and nods a little, and everybody whose face is measured
 * blinks. How a face bends is face-glsl.ts; the measures and pictures are made by tools/faces (its README says how to add somebody).
 * why: design/2026-12-30-speakers-faces-move
 */
import * as THREE from 'three';
import DATA from '../../../../content/assets/faces/faces.json';
import { FACE_FRAG, FACE_VERT } from './face-glsl';

interface Eye { x: number[]; up: number[]; low: number[] }
/** A face's measures (tools/faces/make.py), all but `at` and `back` 0..1 across and down its picture. `model`: the .glb they were taken from. */
export interface FaceSpec { at: number[]; brow: number; chin: number; mouth: number[]; drop: number; back: number[]; model: string; eyes?: Eye[]; lid?: number[]; lips?: { x: number[]; y: number[] } }
export const FACES = DATA as Record<string, FaceSpec>;
const URLS = new Map(Object.entries(import.meta.glob<string>('../../../../content/assets/faces/*.webp', { eager: true, query: '?url', import: 'default' }))
  .map(([p, u]) => [p.split('/').pop()!.replace(/\.webp$/, ''), u]));
/** Every look with a picture of its face. */
export const facePictures = (): string[] => [...URLS.keys()];

const maps = new Map<string, THREE.Texture>();
const BLANK = new THREE.DataTexture(new Uint8Array(4), 1, 1);
function mapOf(slug: string): THREE.Texture {
  const url = URLS.get(slug);
  if (!url) return BLANK;
  let t = maps.get(slug);
  if (!t) { maps.set(slug, t = new THREE.TextureLoader().load(url)); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; }
  return t;
}

/** One person's face: how it is held (face-glsl.ts faceMove, faceMood), and the uniforms of its paint. */
export interface Face { move: THREE.Vector3; mood: THREE.Vector2; map: THREE.Texture | null; u: Record<string, { value: unknown }> }
const AWAY = [new THREE.Vector2(2, 3), new THREE.Vector2(2, 3)], NONE5 = [0, 0, 0, 0, 0];
/** The face of a look, or undefined if nobody has measured it. */
export function faceFor(slug: string): Face | undefined {
  const base = slug.split('~')[0], f = FACES[base];
  if (!f) return undefined;
  const move = new THREE.Vector3(0, 0, 1), mood = new THREE.Vector2(), map = f.eyes || f.lips ? mapOf(URLS.has(slug) ? slug : base) : null, eyes = f.eyes, lips = f.lips;
  return {
    move, mood, map, u: {
      faceMap: { value: map ?? BLANK }, faceAt: { value: new THREE.Vector4(f.at[0], f.at[1], f.at[2], f.back[0]) }, faceMove: { value: move }, faceMood: { value: mood },
      lidUp: { value: eyes ? [...eyes[0].up, ...eyes[1].up] : [...NONE5, ...NONE5] }, lidLow: { value: eyes ? [...eyes[0].low, ...eyes[1].low] : [...NONE5, ...NONE5] }, eyeX: { value: eyes ? eyes.map((e) => new THREE.Vector2(...e.x)) : AWAY },
      lid: { value: new THREE.Vector3(...(f.lid ?? [0, 0, 0])) }, lips: { value: lips?.y ?? NONE5 }, lipX: { value: lips ? new THREE.Vector2(...lips.x) : AWAY[0] }, mouthAt: { value: new THREE.Vector3(f.mouth[0], f.mouth[1], f.chin) }, browY: { value: f.brow }, jawZ: { value: f.back[1] }, jawDrop: { value: f.drop },
    },
  };
}
/** Starts fetching the picture of a look's face, so that it is there by the time somebody wears it. */
export function faceReady(slug: string): void { const f = FACES[slug.split('~')[0]]; if (f && (f.eyes || f.lips) && URLS.has(slug)) mapOf(slug); }
/** Puts the face into a material that model-pose.ts litLook made (its vFx is the rest position). */
export function wearFace(m: THREE.Material, f: Face): void {
  if (f.map) (m as THREE.Material & { faceMap?: THREE.Texture }).faceMap = f.map;   // (where newcomers.ts finds it, to send it to the graphics card ahead)
  const was = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r); Object.assign(sh.uniforms, f.u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${FACE_VERT}`).replace('vFx = transformed;', 'vFx = transformed; vFace = faceLips(transformed); transformed = faceJaw(vFace);');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${FACE_FRAG}\nvoid main() {`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec4 held = face(vFace); diffuseColor.rgb = mix(diffuseColor.rgb, pow(held.rgb, vec3(2.2)), held.a); }');
  };
  m.customProgramCacheKey = () => `${key()}|face`;
}

/** How the mouth stands for each letter: how far open, how wide. */
const LETTERS: Readonly<Record<string, readonly [number, number]>> = { a: [1.15, 0.96], e: [0.8, 1.04], i: [0.62, 1.08], o: [1, 0.72], u: [0.7, 0.62], w: [0.3, 0.62], y: [0.5, 1.05], m: [0, 1], b: [0, 1], p: [0, 1], f: [0.08, 1], v: [0.08, 1], ' ': [0.12, 1] };
/** Letters a second, and how many a comma and a full stop take. A vowel counts for more than what stands round it. */
const PACE = 13, STOPS: Readonly<Record<string, number>> = { ',': 3, '.': 6, '!': 6, '?': 6, ':': 4 }, VOWEL = /[aeiouy]/, LOUD = 2.2;
/** s over which one letter's mouth goes into the next. */
const MELT = 0.035;
const lengthOf = (c: string): number => STOPS[c] ?? (c === "'" || c === '"' ? 0 : 1);
/** s that saying it takes. */
export const saysFor = (text: string): number => [...text].reduce((n, c) => n + lengthOf(c.toLowerCase()), 0) / PACE;
/** The mouth `t` s into saying `text`: how far open and how wide, [0, 1] shut. */
export function mouthAt(text: string, t: number): readonly [number, number] {
  let open = 0, wide = 0, sum = 0, at = 0;
  for (const letter of text) {
    const c = letter.toLowerCase(), len = lengthOf(c), mid = (at + len / 2) / PACE, off = Math.max(0, Math.abs(t - mid) - len / 2 / PACE + 0.03);
    at += len;
    if (!len || off > MELT * 5) continue;
    const [o, w] = STOPS[c] ? [0, 1] : LETTERS[c] ?? [0.2, 1.02], k = Math.exp(-(off * off) / (2 * MELT * MELT)) * (VOWEL.test(c) ? LOUD : 1);
    open += o * k; wide += w * k; sum += k;
  }
  return t < 0 || t > at / PACE || sum < 1e-4 ? [0, 1] : [open / sum, wide / sum];
}
const hash = (n: number): number => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** One blink in every stretch of this many s, now and then two. */
const BLINKS = 3.1;
/** Person `who`'s eyes at t s: 0 open to 1 shut. */
export function blinkAt(t: number, who: number): number {
  const one = (a: number): number => (a < 0 || a > 0.24 ? 0 : a < 0.07 ? a / 0.07 : a < 0.11 ? 1 : 1 - (a - 0.11) / 0.13);
  const k = Math.floor(t / BLINKS), at = t - k * BLINKS - 0.4 - hash(k + who * 17) * 2;
  return Math.max(one(at), hash(k * 3 + who) > 0.75 ? one(at - 0.32) : 0);
}

/** What is being said (captions.ts), by whoever stands at x, z (scene units): sim body `body`, or -1 for somebody who is only drawn. */
export interface Said { key: string; text: string; x: number; z: number; body: number }
const now = { said: null as Said | null, since: 0, clock: 0 };
/** Whoever stood nearest to where the words come from, in the frame before this one and so far in this. */
let talks: object | null = null, nearest: object | null = null, dist = Infinity;
/** u from there that somebody can stand and be the one who speaks. */
const NEAR = 1.3;
/** Once a frame, before anybody is posed: what is being said, or null; `clock` in s, one that runs on while a big moment holds the world still. */
export function nowSays(said: Said | null, clock: number): void {
  if (said?.key !== now.said?.key || clock < now.since) now.since = clock;
  now.said = said; now.clock = clock; talks = said ? nearest : null; nearest = null; dist = Infinity;
}

/** Moves in which the eyes are shut, and s into them that they close. */
const ASLEEP: Readonly<Record<string, number>> = { sleep: 0, death: 0.4 };
/** How far the head nods into an open vowel (radians): it reads from further off than any mouth. */
const NOD = 0.13;
const nod = new THREE.Quaternion(), SIDEWAYS = new THREE.Vector3(1, 0, 0);
/** What a posed copy of a model brings to it: `who` tells people apart; `body`: the sim body it shows now, if any (-1: one that is gone, or on its way off). */
export interface Talker { who: number; body?: number; root: THREE.Object3D; head: THREE.Object3D | undefined; face?: Face }
/** Can the words be this one's? A body's own are, and somebody only drawn may stand in for it; where the words come from a mere place, a body that has no face (a skeleton at the door) isn't who calls. */
const mayBe = (p: Talker, said: Said): boolean => p.body === undefined || (said.body >= 0 ? p.body === said.body : !!p.face);
/** A copy put away for the next one to wear. */
export function restFace(p: Talker | undefined): void { if (p) { p.body = undefined; p.face?.move.set(0, 0, 1); p.face?.mood.set(0, 0); } }
/** The face and the nod of somebody just posed, `t` s into `move`. `still`: frozen, or stood still; `asleep`: whatever the move. */
export function liveFace(p: Talker, move: string, t: number, still: boolean, asleep = false): void {
  const said = now.said, shut = asleep ? -1 : ASLEEP[move];
  if (said && p.head && shut === undefined && mayBe(p, said)) {
    const e = p.root.matrixWorld.elements, d = Math.hypot(e[12] - said.x, e[14] - said.z);
    if (d < NEAR && d < dist) { dist = d; nearest = p; }
  }
  const at = said && talks === p && shut === undefined && !still ? now.clock - now.since : -1, [open, wide] = at >= 0 && at < saysFor(said!.text) ? mouthAt(said!.text, at) : [0, 1];
  if (open > 0 && p.head) p.head.quaternion.multiply(nod.setFromAxisAngle(SIDEWAYS, NOD * Math.min(1, open)));
  if (!p.face || still) return;
  const talking = open > 0 || wide !== 1, seen = !p.face.map || !!p.face.map.image;   // (its picture not here yet: the painted face as it is)
  p.face.move.set(!seen ? 0 : shut !== undefined ? (t >= shut ? 1 : 0) : blinkAt(now.clock, p.who), seen ? open : 0, seen ? wide : 1);
  // a little more life in the mouth's corners while they talk, and the brows go up on the way into each sentence
  p.face.mood.set(talking && p.face.map && seen ? 0.1 : 0, talking && p.face.map && seen ? 0.5 * Math.max(0, Math.sin(at * 1.7)) : 0);
}
