/**
 * Procedural foliage (docs/explorations/2026-11-24-procedural-foliage.md): plants grown in code as
 * volumes of small camera-facing cards. A plant is a few overlapping lobes (ellipsoids, cones, hanging strands); cards
 * sit on the lobes' outer surface and take the lobe's normal, so a bush lights like one soft mass, not like flat
 * leaves. A card's sprite is a grey value map (leaf clusters, blossoms, spikes: SPRITES below, drawn once to a canvas)
 * and its colour comes from a palette ramp looked up by light + sprite value + depth in the plant, so shadows turn
 * blue-green and lit tops yellow-green, as painted, and one sprite sheet serves every species and colour.
 * Everything is seeded: the same recipe and seed give the same plant.
 *
 * Units: recipes are in metres, y up, the plant's foot at the origin. Scale the returned group to the scene (kit: M).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lightCards } from './card-light';
import { marksTake } from './marked-model';
import { MARKED_GLSL, MARKS, MARKS_GLSL, MARKS_U } from './marks-glsl';
import { WEATHER } from './weather';
import { moodLit } from './mood';

/** Seconds, advanced by the page each frame: the wind. */
export const FOLIAGE_TIME = { value: 0 };

/** 1 draws the raw light on each card as grey, 2 its depth in the plant: for tuning the ramp. */
export const FOLIAGE_DEBUG = { value: 0 };

/**
 * The share of cards drawn (the Foliage display setting): the rest shrink to nothing in the vertex stage, picked by
 * their own random phase, and the kept ones grow by density^-1/4, so a thinned bush keeps most of its mass and outline
 * while drawing fewer, overlapping pixels (its cost is fill).
 */
export const FOLIAGE_DENSITY = { value: 1 };

/** Overgrowth groups a scene can hold (world/overgrowth.ts), and each group's level now (0 cut back, 1 fully grown): what the shaders read. */
export const OVER_MAX = 48;
export const OVERGROWTH = { value: new Float32Array(OVER_MAX).fill(1) };
/**
 * A blow on a vine that can't be cut, as it runs along every vine from where it landed: for each of the last two, where (x, z) and
 * which way (a unit), scene u; and s since it, how hard, u (0: over). `overTremor(p)`: how far it moves scene place p now.
 */
export const OVER_TREMOR = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] };
/** u/s it runs, how near the blow an arm springs back, and u it lasts for. */
export const TREMORS = { runs: 11, near: 2.6, fades: 9 } as const;
export const TREMOR_GLSL = `uniform vec4 uTremor[4];
vec3 overTremor(vec3 p) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec4 a = uTremor[i * 2], b = uTremor[i * 2 + 1];
    if (b.y <= 0.0) continue;
    float d = distance(p.xz, a.xy), arm = (1.0 - smoothstep(0.4, ${TREMORS.near.toFixed(1)}, d)) * exp(-3.4 * b.x) * cos(14.0 * b.x) * smoothstep(0.0, 0.05, b.x);
    float w = (d - ${TREMORS.runs.toFixed(1)} * b.x) / 1.3, run = exp(-w * w) * exp(-d / ${TREMORS.fades.toFixed(1)}) * smoothstep(0.8, 2.5, d) * sin(46.0 * b.x + d * 2.0);
    o += (vec3(a.z, 0.25, a.w) * arm + 0.5 * vec3(0.25 * a.w, 0.6, -0.25 * a.z) * run) * b.y;
  }
  return o;
}`;
/** How far (m) each group is thrown aside just now by a blow (shakeOvergrowth). */
export const OVER_SHAKE = { value: new Float32Array(OVER_MAX) };
/**
 * GLSL: how much of a vine stands (0 to 1) at its group's level `oL` for its lag `z`: drawing back all the way from full, or, for a
 * lag below 0, all at once as the level comes down through the quarter under -z (a loop of a knot, cut by one blow).
 */
export const OVER_STAND = 'float oT = aGrow.z < 0.0 ? smoothstep(-aGrow.z - 0.25, -aGrow.z, oL) : smoothstep(aGrow.z, 1.0, oL);';

export type Rnd = () => number;
export function rng(seed: number): Rnd {
  let a = (seed * 2654435761) >>> 0 || 0x9e3779b9;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const pick = <T>(r: Rnd, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(r() * xs.length))];

// ---------------------------------------------------------------------------------------------------------------
// palettes: eight stops from deepest shadow to brightest light (sRGB). Row order is the palette's index.
// ---------------------------------------------------------------------------------------------------------------
export const PALETTES = {
  hosta:    ['#16352c', '#1f4a33', '#2c5f36', '#3d7539', '#568a3e', '#759f45', '#98b452', '#c0cc6c'],   // the leafy base of beds and shrubs
  canopy:   ['#1a4230', '#22543a', '#2d653e', '#407844', '#608e41', '#8bad40', '#bcca50', '#ebdf79'],
  sakura:   ['#8a4a66', '#a85b78', '#c56f88', '#d98097', '#e2849a', '#e88fa2', '#ec9aab', '#f0a9b5'],   // cherry blossom, salmon in the sun
  lime:     ['#173434', '#20463b', '#315840', '#4a703f', '#6b903e', '#95ae41', '#bbca55', '#e4df78'],
  gold:     ['#16402c', '#27602c', '#47802a', '#74a02a', '#a3be30', '#cbd646', '#e6e868', '#f6f29a'],   // the sunlit yellow-green shrub
  green:    ['#123a2c', '#1b5430', '#2a7034', '#438c3a', '#63a642', '#86be50', '#abd464', '#d0e88a'],
  deep:     ['#0c2a24', '#123a2a', '#184a2e', '#205c32', '#2c7038', '#3f8842', '#5aa052', '#82ba6c'],   // cypress, topiary
  pink:     ['#7a2a64', '#a23e84', '#c4589e', '#dc74b4', '#ec90c6', '#f6acd6', '#fcc8e6', '#ffe4f4'],
  lilac:    ['#42307e', '#5c449c', '#785cb8', '#9478ce', '#ae94de', '#c8b0ec', '#decaf6', '#f2e6ff'],
  white:    ['#736988', '#9188a0', '#a89db0', '#bcb2be', '#d2c8c5', '#e0d6ce', '#efe4db', '#fff1e1'],   // its light end a warm blush, never paper white
  blue:     ['#28307c', '#38449c', '#4c5cb8', '#6478d0', '#8096e2', '#9eb2ee', '#bccaf6', '#dce4fc'],
  yellow:   ['#946a14', '#b8881a', '#d6a622', '#eac02e', '#f6d444', '#fbe264', '#fdec8c', '#fff6ba'],
  rose:     ['#7c1c3c', '#a42c4c', '#c8405e', '#e05c76', '#ee7c90', '#f69eac', '#fbc0c8', '#fee2e4'],
  bark:     ['#2a1c18', '#3c2a20', '#503828', '#664832', '#7c5a3e', '#94704e', '#ac8862', '#c4a27c'],
  // a pine's blue-green with its tips greyed by light, and an oak turning
  pine:     ['#1c3c34', '#214638', '#28523c', '#2c5b38', '#3d7043', '#588a4f', '#7da862', '#aeca82'],
  turning:  ['#2a2a1c', '#403c1e', '#5c5222', '#7a6826', '#967c2e', '#b09038', '#c6a446', '#dabc5e'],
  // a tree in violet bloom, seen as one mass: warmer than lilac, so its shade isn't blue
  mauve:    ['#33203c', '#4a2c56', '#663a70', '#844c8a', '#a0629e', '#b87ab2', '#cc94c4', '#deb0d4'],
  // lavender deeper than lilac, so it reads purple in full sun; ripe wheat; and
  // a sage green matched to the meadow lawn, so long grass on it is texture, not spots
  lavender: ['#3c2670', '#50348a', '#6844a2', '#8058b6', '#976cc6', '#ad84d4', '#c29ee0', '#d8bcec'],
  straw:    ['#5a4218', '#74581e', '#8e6e26', '#a88630', '#bea03e', '#d0b44e', '#e0c868', '#eedc8e'],
  sage:     ['#1c3020', '#2a4428', '#3a5830', '#4c6c38', '#608040', '#76944c', '#8ea85c', '#a8bc72'],
  // spruce under snow
  snowpine: ['#141f24', '#1c2c2e', '#27403a', '#3b5a4e', '#7d97a0', '#b7c8d8', '#d8e3ee', '#f0f5fa'],
  // hawthorn on chalk: grey-green, dusty in the sun
  thorn:    ['#1b2a1c', '#283b22', '#384e28', '#4c632e', '#647a36', '#7f9244', '#9cab5a', '#bcc47c'],
  // the meadow lawn's own olive and gold, for flower patches that grow out of it, not on it
  lawn:     ['#1e2a12', '#2c3c16', '#3e521c', '#546a22', '#6c822a', '#869834', '#a2ae44', '#bec45e'],
} as const;
export type Pal = keyof typeof PALETTES;
const PAL_NAMES = Object.keys(PALETTES) as Pal[];
const palRow = (p: Pal) => (PAL_NAMES.indexOf(p) + 0.5) / PAL_NAMES.length;

let palTex: THREE.DataTexture | null = null;
function paletteTexture(): THREE.DataTexture {
  if (palTex) return palTex;
  const w = 8, h = PAL_NAMES.length, data = new Uint8Array(w * h * 4);
  PAL_NAMES.forEach((n, y) => PALETTES[n].forEach((hex, x) => {
    const c = parseInt(hex.slice(1), 16), i = (y * w + x) * 4;
    data[i] = c >> 16; data[i + 1] = (c >> 8) & 255; data[i + 2] = c & 255; data[i + 3] = 255;
  }));
  palTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  palTex.colorSpace = THREE.SRGBColorSpace; palTex.magFilter = THREE.LinearFilter; palTex.minFilter = THREE.LinearFilter;
  palTex.wrapS = palTex.wrapT = THREE.ClampToEdgeWrapping; palTex.needsUpdate = true;
  return palTex;
}

// ---------------------------------------------------------------------------------------------------------------
// sprites: a 4 x 4 sheet of grey value maps with alpha. Grey = how light that part of the dab is; pure
// orange-yellow marks a blossom's eye (drawn in the accent colour whatever the palette).
// ---------------------------------------------------------------------------------------------------------------
export const SPRITES = {
  broadA: 0, broadB: 1, roundA: 2, roundB: 3,
  tuftA: 4, tuftB: 5, droopA: 6, droopB: 7,
  blossom: 8, trio: 9, dab: 10, daisy: 11,
  spike: 12, raceme: 13, buds: 14, grass: 15,
} as const;
export type Sprite = keyof typeof SPRITES | `pb${number}` | `pl${number}` | `ps${number}` | `pg${number}` | `pt${number}`;
const COLS = 8, ROWS = 12, CELL = 128;
/** A sprite's cell [column, row]: the code-drawn sixteen top left, painted blossoms pb0..15 top right, leaves and spikes below them, garden pg0..15 bottom left, trees pt0..15 bottom right. */
function cellOf(sp: Sprite): [number, number] {
  if (sp.startsWith('pg')) { const i = Number(sp.slice(2)); return [i % 4, 8 + Math.floor(i / 4)]; }
  if (sp.startsWith('pt')) { const i = Number(sp.slice(2)); return [4 + (i % 4), 8 + Math.floor(i / 4)]; }
  if (sp.startsWith('pb')) { const i = Number(sp.slice(2)); return [4 + (i % 4), Math.floor(i / 4)]; }
  if (sp.startsWith('ps')) { const i = Number(sp.slice(2)); return [4 + (i % 4), 4 + Math.floor(i / 4)]; }
  if (sp.startsWith('pl')) { const i = Number(sp.slice(2)); return [i % 4, 4 + Math.floor(i / 4)]; }
  const i = SPRITES[sp as keyof typeof SPRITES]; return [i % 4, Math.floor(i / 4)];
}
// painted sheets (Codex, made grey by tools/kit/foliage_sheets.py), used where they exist
const sheetUrls = import.meta.glob<string>('../../../../content/generated/textures/foliage-*.png', { eager: true, query: '?url', import: 'default' });
const sheetUrl = (name: string) => Object.entries(sheetUrls).find(([p]) => p.endsWith(`/foliage-${name}.png`))?.[1];
/** Which painted sheets exist: recipes choose painted sprites over the code-drawn ones when they do. */
export const PAINTED = { blossoms: !!sheetUrl('blossoms'), leaves: !!sheetUrl('leaves'), spikes: !!sheetUrl('spikes') };
const seq = (p: 'pb' | 'pl' | 'ps' | 'pg' | 'pt', a: number, b: number) => Array.from({ length: b - a }, (_, i) => `${p}${a + i}` as Sprite);
/** Blossom sprites: faces seen from the front (tilted in the shader), painted three-quarter and side views, and clusters. */
const BLOOM_FRONT: Sprite[] = PAINTED.blossoms ? seq('pb', 0, 4) : ['blossom', 'daisy'];
const BLOOM_TURNED: Sprite[] = PAINTED.blossoms ? seq('pb', 4, 12) : ['blossom'];
const BLOOM_BUNCH: Sprite[] = PAINTED.blossoms ? seq('pb', 12, 16) : ['trio', 'dab'];
const SPIKE_HANG: Sprite[] = PAINTED.spikes ? seq('ps', 12, 16) : ['raceme'];
/** Leaf sprites by habit. */
export const LEAF_BROAD: Sprite[] = PAINTED.leaves ? [...seq('pl', 0, 4), 'broadA'] : ['broadA', 'broadB'];
const LEAF_ROUND: Sprite[] = PAINTED.leaves ? seq('pl', 4, 8) : ['roundA', 'roundB'];
const LEAF_TUFT: Sprite[] = PAINTED.leaves ? [...seq('pl', 8, 12), 'tuftA'] : ['tuftA', 'tuftB'];
export const LEAF_DROOP: Sprite[] = PAINTED.leaves ? seq('pl', 12, 16) : ['droopA', 'droopB'];
/** The leaf sprites by habit, for recipes grown outside this file (world/overgrowth.ts). */
export const LEAVES = { broad: LEAF_BROAD, round: LEAF_ROUND, tuft: LEAF_TUFT, droop: LEAF_DROOP };
let loaded: Promise<unknown> = Promise.resolve();
/** Resolves when the painted sheets are in the atlas (a page waits on it before a screenshot). */
export const foliageReady = () => loaded;

let atlasTex: THREE.CanvasTexture | null = null;
/** The sprite sheet's canvas (also shown by the lab page). */
export function spriteCanvas(): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = ROWS * CELL;
  const ctx = cv.getContext('2d')!, r = rng(11);
  const g = (v: number, a = 1) => { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgba(${c},${c},${c},${a})`; };
  const EYE = 'rgb(255,190,0)';
  const cell = (i: number, draw: () => void) => {
    ctx.save(); ctx.beginPath(); ctx.rect((i % 4) * CELL + 1, Math.floor(i / 4) * CELL + 1, CELL - 2, CELL - 2); ctx.clip();
    ctx.translate((i % 4) * CELL + CELL / 2, Math.floor(i / 4) * CELL + CELL / 2); draw(); ctx.restore();
  };
  // one leaf from its stalk end, along +x after the turn: dark at the stalk, light at the tip, one half in shade, a pale rib
  const leaf = (x: number, y: number, ang: number, len: number, wid: number, v0: number, v1: number) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const gr = ctx.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, g(v0)); gr.addColorStop(1, g(v1));
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(len * 0.25, -wid, len * 0.7, -wid * 0.8, len, 0); ctx.bezierCurveTo(len * 0.7, wid * 0.8, len * 0.25, wid, 0, 0);
    ctx.fillStyle = gr; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(len * 0.25, wid, len * 0.7, wid * 0.8, len, 0); ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fill();
    ctx.strokeStyle = g(v1 + 0.12, 0.55); ctx.lineWidth = Math.max(1, wid * 0.09); ctx.beginPath(); ctx.moveTo(len * 0.1, 0); ctx.lineTo(len * 0.9, 0); ctx.stroke();
    ctx.restore();
  };
  const disc = (x: number, y: number, rx: number, ry: number, v: number, a = 1) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fillStyle = g(v, a); ctx.fill(); };
  // a rosette of broad pointed leaves: three rings, the inner ones lighter (they catch the light)
  const broad = () => {
    disc(0, 0, 34, 34, 0.2);
    const ring = (n: number, len: number, wid: number, v0: number, v1: number, from: number) => { const o = r() * 7; for (let i = 0; i < n; i++) { const a = o + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5; leaf(Math.cos(a) * from, Math.sin(a) * from, a, len * (0.85 + r() * 0.3), wid * (0.85 + r() * 0.3), v0 + (r() - 0.5) * 0.1, v1 + (r() - 0.5) * 0.14); } };
    ring(9, 52, 15, 0.22, 0.55, 6); ring(7, 38, 13, 0.36, 0.78, 3); ring(4, 24, 10, 0.55, 1.0, 0);
  };
  // a clump of small round leaves (box, privet): many little ovals, the upper ones lighter
  const round = () => {
    disc(0, 2, 44, 42, 0.2);
    const dots = Array.from({ length: 46 }, () => { const a = r() * 7, d = Math.sqrt(r()) * 50; return [Math.cos(a) * d, Math.sin(a) * d, r()]; }).sort((p, q) => q[1] - p[1] + (p[2] - q[2]) * 30);
    for (const [x, y, k] of dots) { const v = 0.3 + (1 - (y + 50) / 100) * 0.5 + (k - 0.5) * 0.3; ctx.save(); ctx.translate(x, y); ctx.rotate(r() * 7); disc(0, 0, 10 + k * 3, 7 + k * 2, v); disc(2, 2, 6, 4, v - 0.14, 0.6); ctx.restore(); }
  };
  // a tuft of fine upright leaves (cypress, yew): a fan of slim leaves from the foot
  const tuft = () => {
    disc(0, 14, 30, 36, 0.2);
    for (let i = 0; i < 30; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.3, k = r(); leaf((r() - 0.5) * 34, 46 - r() * 26, a, 44 + k * 34, 5.5 + r() * 3, 0.24 + k * 0.1, 0.5 + k * 0.5); }
  };
  // leaves hanging off a stem (ivy, a trailing vine): pointed, wide, tips down
  const droop = () => {
    for (let i = 0; i < 9; i++) { const t = i / 8, a = Math.PI / 2 + (i % 2 ? 1 : -1) * (0.35 + r() * 0.6); leaf((r() - 0.5) * 22, -50 + t * 62, a, 34 + r() * 14, 13 + r() * 5, 0.26 + r() * 0.12, 0.6 + r() * 0.4); }
  };
  const flower = (x: number, y: number, s: number, petals: number, pw: number, eye: number) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(r() * 7); ctx.scale(s, s);
    for (let i = 0; i < petals; i++) {
      ctx.save(); ctx.rotate((i / petals) * Math.PI * 2);
      const gr = ctx.createRadialGradient(8, 0, 2, 30, 0, 30); gr.addColorStop(0, g(0.42)); gr.addColorStop(0.55, g(0.82)); gr.addColorStop(1, g(1));
      ctx.beginPath(); ctx.ellipse(29, 0, 25, pw, 0, 0, 7); ctx.fillStyle = gr; ctx.fill(); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, eye, 0, 7); ctx.fillStyle = EYE; ctx.fill(); ctx.restore();
  };
  cell(SPRITES.broadA, broad); cell(SPRITES.broadB, broad); cell(SPRITES.roundA, round); cell(SPRITES.roundB, round);
  cell(SPRITES.tuftA, tuft); cell(SPRITES.tuftB, tuft); cell(SPRITES.droopA, droop); cell(SPRITES.droopB, droop);
  cell(SPRITES.blossom, () => flower(0, 0, 1.05, 5, 19, 10));
  cell(SPRITES.trio, () => { flower(-22, 18, 0.58, 5, 19, 10); flower(24, 12, 0.56, 5, 19, 10); flower(0, -24, 0.62, 5, 19, 10); });
  cell(SPRITES.dab, () => { disc(0, 0, 40, 38, 0.36); for (let i = 0; i < 20; i++) { const a = r() * 7, d = Math.sqrt(r()) * 42; flower(Math.cos(a) * d, Math.sin(a) * d, 0.26 + r() * 0.08, 4, 20, 7); } });
  cell(SPRITES.daisy, () => flower(0, 0, 1.05, 11, 8, 15));
  cell(SPRITES.spike, () => {   // an upright spike of florets (lavender, delphinium): light at the tip
    for (let i = 0; i < 130; i++) { const t = r(), w = 4 + 15 * Math.pow(1 - t, 0.7); disc((r() - 0.5) * 2 * w, 56 - t * 112, 6.5 - t * 2, 5 - t * 1.5, 0.4 + t * 0.5 + (r() - 0.5) * 0.25); }
  });
  cell(SPRITES.raceme, () => {  // a hanging bunch (wisteria): full at the top, a tip below
    for (let i = 0; i < 150; i++) { const t = Math.pow(r(), 0.8), w = 5 + 24 * Math.pow(1 - t, 0.8); disc((r() - 0.5) * 2 * w, -54 + t * 110, 8.5 - t * 3.5, 7 - t * 3, 0.5 + (1 - t) * 0.3 + (r() - 0.5) * 0.4); }
  });
  cell(SPRITES.buds, () => { for (let i = 0; i < 9; i++) { const a = r() * 7, d = Math.sqrt(r()) * 44; flower(Math.cos(a) * d, Math.sin(a) * d, 0.2 + r() * 0.1, 5, 19, 9); } });
  cell(SPRITES.grass, () => { for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 1.5, k = r(); leaf((r() - 0.5) * 20, 58, a, 60 + k * 50, 4 + r() * 2, 0.25, 0.55 + k * 0.45); } });
  // Each painted cell starts with a procedural equivalent, including while the image loads.
  const fallback = [
    [4, 0, [8, 8, 11, 8, 8, 8, 8, 8, 8, 8, 8, 8, 9, 9, 10, 10]],
    [0, 4, [0, 1, 0, 1, 2, 3, 2, 3, 4, 5, 4, 5, 6, 7, 6, 7]],
    [4, 4, [...Array(12).fill(12), 13, 13, 13, 13]],
    [0, 8, [0, 1, 0, 1, 4, 5, 0, 1, 9, 9, 10, 10, 11, 11, 12, 12]],
    [4, 8, [6, 7, 6, 7, 6, 7, 4, 5, 2, 3, 2, 3, 2, 3, 2, 3]],
  ] as const;
  for (const [x, y, ids] of fallback) ids.forEach((id, i) => {
    ctx.drawImage(cv, id % 4 * CELL, Math.floor(id / 4) * CELL, CELL, CELL,
      (x + i % 4) * CELL, (y + Math.floor(i / 4)) * CELL, CELL, CELL);
  });
  return cv;
}
function atlasTexture(): THREE.CanvasTexture {
  if (atlasTex) return atlasTex;
  const cv = spriteCanvas(), ctx = cv.getContext('2d')!;
  atlasTex = new THREE.CanvasTexture(cv);
  const tex = atlasTex, put = (name: string, x: number, y: number) => {
    const url = sheetUrl(name); if (!url) return Promise.resolve();
    return new Promise<void>((done) => { const im = new Image(); im.onload = () => { ctx.clearRect(x, y, 4 * CELL, 4 * CELL); ctx.drawImage(im, x, y, 4 * CELL, 4 * CELL); tex.needsUpdate = true; done(); }; im.onerror = () => done(); im.src = THREE.DefaultLoadingManager.resolveURL(url); });
  };
  loaded = Promise.all([put('blossoms', 4 * CELL, 0), put('leaves', 0, 4 * CELL), put('spikes', 4 * CELL, 4 * CELL), put('garden', 0, 8 * CELL), put('trees', 4 * CELL, 8 * CELL)]);
  atlasTex.colorSpace = THREE.NoColorSpace; atlasTex.anisotropy = 4; atlasTex.generateMipmaps = true;
  atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
  return atlasTex;
}

// ---------------------------------------------------------------------------------------------------------------
// the material: cards turned to the camera in the vertex stage; colour from the palette ramp in the fragment stage
// ---------------------------------------------------------------------------------------------------------------
/**
 * A card's light, worked out at its corners (card-light.ts): vFl.w how lit it is, for the palette ramp, and vFl.rgb the
 * scene's light on it, which multiplies the painted colour.
 */
const PLANT_LIGHT = `
        // how much light reaches this card (the material is white, so the lit colour is the light itself)
        // A card has one shadow sample for its whole face, so a cast shadow switches it on or off as a piece. Its light
        // therefore comes mostly from which way its lobe faces the sun (smooth, and still under a moving camera); the
        // shadow map takes away only part of that, so a card at a shadow's edge shifts a little instead of flashing.
        float fNdl = 1.0, fSh = 1.0;
        vec3 fOfSun = reflectedLight.directDiffuse;   // (without what spells and lamps give: the loop below adds those)
        #ifdef CL_POINTS
        fOfSun -= clPoints;
        #endif
        #if NUM_DIR_LIGHTS > 0
          fNdl = clamp(dot(normal, directionalLights[0].direction), 0.0, 1.0);
          float fSun = dot(fOfSun, vec3(0.3, 0.6, 0.1)) / max(dot(directionalLights[0].color, vec3(0.3, 0.6, 0.1)) * 0.3183, 0.0001);
          fSh = clamp(fSun / max(fNdl, 0.05), 0.0, 1.0);
        #endif
        float fLit = smoothstep(0.05, 0.8, fNdl * mix(1.0, fSh, 0.3));   // (the shadow's darkness itself comes with the scene's light below)
        // the painted colour is day's; the mood's sun and sky dim and tint it, and local light (the baked lamps, the spells'
        // and the carried point lights) adds to it, wrapped round the lobe so a bush lights as a soft mass
        vec3 fLight = mdPlant;
        #if NUM_DIR_LIGHTS > 0
        {
          // The scene's light, as the ground takes it: the sun as far as cast shadow, clouds, leaf shade and contact let it
          // through (kit-ground.ts cloudify has already cut reflectedLight), and the sky as shaded there, over what the same
          // card would get in open sun and sky. The ramp above gives the plant its form and hues; this gives it the scene's
          // light, so a bush in a cast shadow or under leaves goes as dark and as cool as the lawn beside it.
          // why: code/2026-12-17-foliage-takes-the-scene-light
          vec3 fS = directionalLights[0].color * 0.3183, fA = fSky0 * 0.3183;
          vec3 fVis = clamp(fOfSun / max(fS * max(fNdl, 0.05), vec3(1e-4)), 0.0, 1.6);   // sun let through (tinted)
          vec3 fSky = reflectedLight.indirectDiffuse * (0.65 + 0.35 * clamp(vFa.y, 0.0, 1.0));   // less sky deep in the plant, toward its foot
          // the lobe's turn from the sun is already in the ramp; only part of it again here, so the shade side stays soft
          vec3 fK = (fVis * mix(0.6, 1.0, fNdl) * fS + fSky) / max(fS + fA, vec3(1e-4));
          fK = mix(fK, max(fK, vec3(0.5)), vFa.z * 0.7);   // blossoms keep a floor in deep shade, but still drop
          fLight *= fK;
        }
        #endif
        #ifdef MOOD_LOCAL
          fLight += lampLight((cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz), vec3(0.0)) * 0.3183 * 0.7;
        #endif
        #if NUM_POINT_LIGHTS > 0
          for (int fI = 0; fI < NUM_POINT_LIGHTS; fI++) {
            if (pointLights[fI].color == vec3(0.0)) continue;   // (off: world/dark-lights.ts)
            IncidentLight fIn; getPointLightInfo(pointLights[fI], -vViewPosition, fIn);
            fLight += fIn.color * (0.4 + 0.6 * clamp(dot(normal, fIn.direction), 0.0, 1.0)) * 0.3183 * 0.7;
          }
        #endif
        vFl = vec4(fLight, fLit);`;
const cardMats: (THREE.MeshLambertMaterial | null)[] = [null, null];
/**
 * The cards' material; `over` the overgrowth variant (world/overgrowth.ts): each card also carries aGrow (its distance
 * along its vine m, the vine's length m, its lag, its group) and aRest (the height m it falls to), and as its group's
 * level falls the front draws back along the vine: cards near it brown, past it they drop to their rest and shrink away.
 */
function cardMaterial(over = false): THREE.MeshLambertMaterial {
  const have = cardMats[over ? 1 : 0];
  if (have) return have;
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.fTime = FOLIAGE_TIME; sh.uniforms.fDens = FOLIAGE_DENSITY; sh.uniforms.fWind = WEATHER.wind; sh.uniforms.fDebug = FOLIAGE_DEBUG; sh.uniforms.fMap = { value: atlasTexture() }; sh.uniforms.fPal = { value: paletteTexture() };
    if (!over) Object.assign(sh.uniforms, MARKS_U);
    if (over) { sh.uniforms.uOver = OVERGROWTH; sh.uniforms.uShake = OVER_SHAKE; sh.uniforms.uTremor = OVER_TREMOR; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aCorner; attribute vec2 aUv; attribute vec4 aA; attribute vec4 aB; attribute vec2 aC;
        uniform float fTime, fWind, fDens; uniform vec3 mdPlant; varying vec2 vFuv; varying vec3 vFa; varying vec3 vFb; varying float vFw; varying vec4 vFl;
        const vec2 FWIND = vec2(0.93, 0.37);   // the wind's heading over the ground (x, z)
        ${over ? `attribute vec4 aGrow; attribute float aRest; uniform float uOver[${OVER_MAX}]; uniform float uShake[${OVER_MAX}];\n${TREMOR_GLSL}` : `${MARKS_GLSL}\nvarying vec4 vFm;`}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // wind: the card's centre leans with slow gusts, more the further out on the plant it sits (aB.x), each on its own beat (aB.y)
        vFuv = aUv; vFa = vec3(aA.z, aA.w, aB.z);
        float oK = 1.0; vFw = 0.0;
        ${over ? `{
          // the vine's front (m along it) at its group's level: past it the card has been cut. Each vine draws back on its
          // own beat (its lag: higher goes sooner); at level 1 the front stands half a metre past the tip, so none browns.
          float oL = uOver[int(aGrow.w + 0.5)]; ${OVER_STAND}
          float oD = aGrow.x - (aGrow.y + 0.5) * oT;
          float oQ = clamp(oD / 0.6, 0.0, 1.0);                     // how far through its fall
          vFw = max(smoothstep(-0.5, 0.0, oD), oQ);                 // browning as the front nears, dead once past
          transformed.y = max(aRest, transformed.y - oQ * oQ * 2.4);
          transformed.xz += FWIND * oQ * 0.5;
          transformed += vec3(0.8, 0.2, 0.45) * uShake[int(aGrow.w + 0.5)] * (1.0 + 0.5 * sin(aB.y));   // a blow: each leaf by its own amount
          transformed += overTremor((modelMatrix * vec4(transformed, 1.0)).xyz) * (1.0 + 0.5 * sin(aB.y)) / length(modelMatrix[0].xyz) * mat3(modelMatrix) / length(modelMatrix[0].xyz);
          oK = 1.0 - smoothstep(0.5, 1.0, oQ);
        }` : ''}
        if (fDens < 0.999) oK *= aB.y * 0.159155 < fDens ? pow(fDens, -0.25) : 0.0;   // thinned (FOLIAGE_DENSITY)`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        // The wind. One direction for the whole scene; its strength is a field of gusts drifting downwind across the
        // world (three waves that never line up, so it has no beat), so plants side by side lean together and a gust
        // can be seen crossing a bed. A plant leans downwind and comes back; it does not swing both ways. On top, each
        // card flutters on its own, more in a gust. aB.x: how much this card gives (0 at a plant's foot).
        vec3 fWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
        ${over ? '' : `// what spells have done to it (spell-marks.ts): singed, most of its leaves are gone and the rest curled; and a blow bends it away
        vFm = marksAt(fWp); float fDie = fract(aB.y * 7.31), fOff = 0.42 + 0.3 * fract(aB.y * 3.17), fGone = smoothstep(fOff - 0.07, fOff + 0.07, vFm.r);   // (each leaf falls in its own time)
        vFm.a = fGone > 0.5 && fDie < 0.42 && aA.w < 0.9 ? 1.0 : 0.0;   // (a: this card is a bare twig now)
        oK *= mix(1.0, vFm.a > 0.5 ? 1.0 : 0.0, fGone);
        float fUp = max(0.0, fWp.y - textureLod(mkLow, fWp.xz / ${MARKS.side.toFixed(1)}, 0.0).r);   // (u over the ground: the higher, the further over)
        vec3 fBlow = blowAt(fWp.xz) * min(1.0, fUp * 0.85) * (1.0 - smoothstep(2.0, 7.0, fUp));
        mvPosition.xyz += (viewMatrix * vec4(fBlow.x * 1.15, -0.18 * fBlow.z, fBlow.y * 1.15, 0.0)).xyz; mvPosition.z += 0.9 * fBlow.z;   // (and toward the eye, or the ground would cut the cards that lean its way)`}
        float fAl = dot(fWp.xz, FWIND), fAc = dot(fWp.xz, vec2(-FWIND.y, FWIND.x));
        float fEnv = 0.42 + 0.3 * sin(fAl * 0.21 - fTime * 0.83 + 1.4 * sin(fAc * 0.13 + fTime * 0.11))
                          + 0.26 * sin(fAl * 0.078 - fTime * 0.31 + fAc * 0.05 + 1.7)
                          + 0.14 * sin(fAl * 0.47 - fTime * 1.57 + fAc * 0.29);
        fEnv = clamp(fEnv, 0.0, 1.0); fEnv *= fEnv;
        float fFlut = (sin(fTime * 4.3 + aB.y) * 0.6 + sin(fTime * 6.9 + aB.y * 2.3) * 0.4) * (0.25 + fEnv);
        float fPush = fWind * aB.x * (fEnv * 0.06 + fFlut * 0.007) * length(modelMatrix[0].xyz);
        mvPosition.xy += (viewMatrix * vec4(FWIND.x, -0.25 * fEnv, FWIND.y, 0.0)).xy * fPush;
        float fGust = fEnv * 0.7 + fFlut * 0.35;
        float fSc = length(modelMatrix[0].xyz) * aA.x * oK;
        float fRoll = aA.y + fWind * fGust * aB.x * 0.09;
        vec2 fC = vec2(aCorner.x * cos(fRoll) - aCorner.y * sin(fRoll), aCorner.x * sin(fRoll) + aCorner.y * cos(fRoll));
        vFb = vec3(fC, aC.y);
        // a tilted card: squashed along the way its normal leans on screen, as a disc turned from the eye would be
        vec3 fVn = normalize(normalMatrix * normal);
        float fLean = length(fVn.xy);
        if (aC.x > 0.0 && fLean > 0.001) { vec2 fAx = fVn.xy / fLean; fC += fAx * dot(fC, fAx) * (mix(1.0, max(0.34, abs(fVn.z)), aC.x) - 1.0); }
        ${over ? '' : `if (vFm.a > 0.5) {   // a twig: from inside the plant out along its leaf's own way
          vec2 fOut = normalize(fVn.xy + vec2(0.0, 0.55)); float fIn = step(0.0, aCorner.y);
          fC = fOut * mix(-1.5, 0.35, fIn) + vec2(-fOut.y, fOut.x) * sign(aCorner.x) * mix(0.075, 0.018, fIn);
        }`}
        mvPosition.xy += fC * fSc;
        mvPosition.z += fSc * aB.w;          // toward the eye, so a card stands clear of what it grows on
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D fMap; uniform sampler2D fPal; uniform float fDebug; varying vec2 vFuv; varying vec3 vFa; varying vec3 vFb; varying float vFw; varying vec4 vFl;${over ? '' : `\nvarying vec4 vFm;\n${MARKED_GLSL}`}`)
      .replace('#include <map_fragment>', `vec4 fTex = texture2D(fMap, vFuv);
        diffuseColor.a = clamp((fTex.a - 0.42) / max(fwidth(fTex.a), 0.0001) + 0.5, 0.0, 1.0);
        ${over ? '' : 'if (vFm.a > 0.5) diffuseColor.a = 1.0;'}
        if (diffuseColor.a < 0.02) discard;`)
      .replace('#include <opaque_fragment>', `{
        float fLit = vFl.w;   // how lit the card is, for the ramp (PLANT_LIGHT)
        float fEye = clamp((fTex.r - fTex.b) * 1.6, 0.0, 1.0) * (1.0 - vFb.z);
        // the ramp: light, the sprite's own value, and how deep in the plant the card sits (vFa.y: 0 buried, 1 crown)
        float fV = 0.48 + (fLit - 0.6) * 0.4 + (fTex.r - 0.55) * 0.75 + (vFa.y - 0.6) * 0.5;
        fV += dot(vFb.xy, vec2(-0.6, 0.8)) * 0.07;                          // each dab is lighter on its sunward side
        // blossoms hold their colour in shade, but still turn with the light: bright where the sun lands, deep under a neighbour
        float fBl = -0.06 + fTex.r * 0.50 + fLit * 0.18 + (vFa.y - 0.6) * 0.32 + dot(vFb.xy, vec2(-0.45, 0.9)) * 0.23;
        fV = mix(fV, fBl, vFa.z);
        vec3 fCol = texture2D(fPal, vec2(clamp(fV, 0.0, 1.0) * 0.875 + 0.0625, vFa.x)).rgb;
        fCol *= mix(vec3(0.86, 0.93, 1.1), vec3(1.1, 1.02, 0.88), fLit);   // cool shade, warm sun
        // blossoms in the same light as their leaves: never paper white, the sun's warmth on their lit side and the
        // sky's blue in their shade (why: code/2026-12-17-foliage-takes-the-scene-light)
        fCol = mix(fCol, fCol * mix(vec3(0.74, 0.8, 0.96), vec3(0.86, 0.83, 0.78), fLit), vFa.z);
        // plants sit a step under the scene's grade: greens less saturated, everything a little darker, so beds don't outshine the ground
        fCol = mix(vec3(dot(fCol, vec3(0.2126, 0.7152, 0.0722))), fCol, mix(0.9, 0.96, vFa.z)) * mix(0.88, 0.9, vFa.z);
        fCol = mix(fCol, vec3(0.84, 0.34, 0.018) * (0.55 + 0.6 * fLit), fEye);
        fCol = mix(fCol, vec3(0.56, 0.42, 0.22) * (0.5 + 0.5 * fTex.r + 0.3 * fLit), vFw * 0.85);   // an overgrowth's cut leaves wither
        ${over ? '' : 'fCol = vFm.a > 0.5 ? vec3(0.013, 0.012, 0.011) : marked(fCol, vFm);'}
        outgoingLight = fCol * vFl.rgb;
        ${over ? '' : 'outgoingLight = markedLit(outgoingLight, vFm);'}
        if (fDebug > 0.5) outgoingLight = vec3(fDebug > 1.5 ? vFa.y : fLit);
      }
      #include <opaque_fragment>`);
    lightCards(sh, PLANT_LIGHT);
    // Only the bench defines PLANT_SHADE: a cheaper pixel, over the same vertex stage (so its light is still paid for there).
    const shade = sh.defines?.PLANT_SHADE;
    if (shade) sh.fragmentShader = `uniform sampler2D fMap, fPal;
      varying vec2 vFuv; varying vec3 vFa;
      void main() {
        vec4 c = vec4(0.25, 0.55, 0.12, 1.);
        #if PLANT_SHADE < 3 || PLANT_SHADE == 4
          vec4 tex = texture2D(fMap, vFuv);
          c.a = clamp((tex.a - 0.42) / max(fwidth(tex.a), 0.0001) + 0.5, 0., 1.);
          if (c.a < 0.02) discard;
          #if PLANT_SHADE == 1
            float v = 0.48 + (tex.r - 0.55) * 0.75 + (vFa.y - 0.6) * 0.5;
            c.rgb = texture2D(fPal, vec2(clamp(v, 0., 1.) * 0.875 + 0.0625, vFa.x)).rgb;
          #endif
        #endif
        #if PLANT_SHADE == 4
          c = vec4(1.);   // overdraw count: one per leaf pixel that survives the cut-out, summed additively
        #endif
        gl_FragColor = c;
      }`;
  };
  m.customProgramCacheKey = () => (over ? 'foliage-cards-over-h' : 'foliage-cards-10');
  moodLit(m, true);
  return (cardMats[over ? 1 : 0] = m);
}
const barkMat = marksTake(new THREE.MeshStandardMaterial({ color: 0x6e4a34, roughness: 1 }), true), thornMat = marksTake(new THREE.MeshStandardMaterial({ color: 0x57504a, roughness: 1 }), true);
// a birch's bark (t-birch): chalk white, dark horizontal marks scattered up it and
// thickening into a dark rough foot; painted once into a canvas wrapped round the stem (u round it, v up it)
let birchTex: THREE.CanvasTexture | null = null;
function birchBark(): THREE.CanvasTexture {
  if (birchTex) return birchTex;
  const W = 64, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!, r = rng(9157);
  ctx.fillStyle = '#ece6da'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(190,180,160,${0.12 + r() * 0.15})`; ctx.fillRect(r() * W, r() * H, 6 + r() * 20, 2 + r() * 5); }   // soft grey bands
  for (let i = 0; i < 70; i++) {   // the marks: short dark dashes across the stem, more toward the foot
    const y = H * Math.pow(r(), 0.7), w = 4 + r() * 16, h = 1.5 + r() * 2.5 + (y / H) * 3;
    ctx.fillStyle = `rgba(${40 + r() * 20},${34 + r() * 16},${30 + r() * 12},${0.7 + r() * 0.3})`; ctx.fillRect(r() * W, y, w, h);
  }
  const g = ctx.createLinearGradient(0, H * 0.82, 0, H); g.addColorStop(0, 'rgba(60,50,42,0)'); g.addColorStop(1, 'rgba(60,50,42,0.85)');
  ctx.fillStyle = g; ctx.fillRect(0, H * 0.82, W, H * 0.18);   // the dark, rough foot (canvas y down: the stem's foot is at the bottom)
  birchTex = new THREE.CanvasTexture(cv); birchTex.colorSpace = THREE.SRGBColorSpace; birchTex.wrapS = THREE.RepeatWrapping;
  return birchTex;
}
const birchMat = marksTake(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), true);
// the bark of the woods' pine and oak: dark furrows running up the stem between lighter ridges, painted once like the birch's
let furrowTex: THREE.CanvasTexture | null = null;
function furrowedBark(): THREE.CanvasTexture {
  if (furrowTex) return furrowTex;
  const W = 128, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!, r = rng(4421);
  ctx.fillStyle = '#7d6552'; ctx.fillRect(0, 0, W, H); ctx.lineCap = 'round';
  const streak = (rgb: string, a: number, w: number) => {
    const x = r() * W, y = r() * H, len = 30 + r() * 80, bend = (r() - 0.5) * 14;
    ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = w;
    for (const ox of [-W, 0, W]) for (const oy of [-H, 0]) { ctx.beginPath(); ctx.moveTo(x + ox, y + oy); ctx.quadraticCurveTo(x + ox + bend, y + oy + len / 2, x + ox, y + oy + len); ctx.stroke(); }   // (drawn over each edge, so it wraps)
  };
  for (let i = 0; i < 50; i++) streak('104,82,66', 0.5, 5 + r() * 8);
  for (let i = 0; i < 46; i++) streak('56,41,34', 0.75, 2 + r() * 3.5);
  for (let i = 0; i < 40; i++) streak('168,142,114', 0.55, 1.5 + r() * 2.5);
  furrowTex = new THREE.CanvasTexture(cv); furrowTex.colorSpace = THREE.SRGBColorSpace; furrowTex.wrapS = furrowTex.wrapT = THREE.RepeatWrapping;
  return furrowTex;
}
const furrowMat = marksTake(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), true);
const twigMat = marksTake(new THREE.MeshStandardMaterial({ color: 0x6a5c52, roughness: 1 }), true);
/** The lobes that cast the plants' shadows: nothing of them shows, so a view may leave them out of its colour pass (view3d.ts). */
export const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
/** The soft dark patch under a plant: cool, for the lawns; or earth, for a wood's floor, where the cool one turns into blue discs in golden light. */
function contactMaterial(earth = false): THREE.Material {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const ctx = cv.getContext('2d')!, gr = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  if (earth) { gr.addColorStop(0, 'rgba(26,24,16,0.62)'); gr.addColorStop(0.4, 'rgba(26,25,16,0.46)'); gr.addColorStop(0.75, 'rgba(26,27,16,0.18)'); gr.addColorStop(1, 'rgba(26,28,16,0)'); }
  else { gr.addColorStop(0, 'rgba(20,24,40,0.7)'); gr.addColorStop(0.55, 'rgba(20,24,40,0.58)'); gr.addColorStop(0.8, 'rgba(22,28,46,0.32)'); gr.addColorStop(1, 'rgba(24,30,50,0)'); }   // dark out past the plant's edge, so it sits on the ground
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.userData.anyOrder = true;   // one dark tone, so overlapping patches look the same drawn in any order (kit-batch.ts merges them)
  return m;
}
let contactMat: THREE.Material | null = null, earthMat: THREE.Material | null = null;

/** The soft shade at a plant's foot is drawn before what lies on the ground (spell-marks.ts, glyphs): over burnt ground its blue would show as paint. */
const SHADE_ORDER = -0.5;

// ---------------------------------------------------------------------------------------------------------------
// the builder: recipes add cards, shadow lobes and contact shadows; build() makes the group
// ---------------------------------------------------------------------------------------------------------------
type V3 = [number, number, number];
export type CardOpt = { aspect?: number; roll?: number; sway?: number; glow?: number; lift?: number; flip?: boolean;
  /** 0 to 1: how far the card turns to face along its normal instead of the camera (a blossom seen at an angle is an oval) */
  tilt?: number };
export class Foliage {
  private pos: number[] = []; private nrm: number[] = []; private corner: number[] = []; private uv: number[] = [];
  private a: number[] = []; private b: number[] = []; private c: number[] = []; private idx: number[] = [];
  private stems: { x: number; y: number; z: number; h: number; r: number; pale: boolean }[] = [];
  /** Its wood is grey and weathered (a thorn's), not brown. */
  greyWood = false;
  /** Its wood has furrowed bark (the woods' pine and oak). */
  furrowed = false;
  private boles: THREE.BufferGeometry[] = [];
  private limbs: { p: V3; d: V3; len: number; r: number; taper: number }[] = [];
  private lobes: { c: V3; r: V3 }[] = []; private contacts: { x: number; z: number; y: number; rx: number; rz: number }[] = [];
  private og: number[] = []; private orest: number[] = [];
  cards = 0;
  /** Set while an overgrowth adds its cards (world/overgrowth.ts): [m along its vine, the vine's length m, lag, group]. */
  over: [number, number, number, number] | null = null;
  /** With `over`: the height (m) a cut card falls to. */
  rest = 0;
  constructor(readonly r: Rnd) {}

  /** One card: centre p (m), the normal it lights by, half-size s (m), its sprite and palette, ao 0 (buried) to 1 (crown). */
  card(p: V3, n: V3, s: number, sprite: Sprite, pal: Pal, ao: number, o: CardOpt = {}) {
    const base = this.pos.length / 3, [cc, cr] = cellOf(sprite), u0 = cc / COLS, v0 = 1 - (cr + 1) / ROWS;
    const nl = Math.hypot(n[0], n[1], n[2]) || 1, [ua, ub] = o.flip ? [u0 + 1 / COLS, u0] : [u0, u0 + 1 / COLS];
    const cs = [[-1, -1, ua, v0], [1, -1, ub, v0], [1, 1, ub, v0 + 1 / ROWS], [-1, 1, ua, v0 + 1 / ROWS]];
    const phase = this.r() * 6.283;
    for (const [cx, cy, u, v] of cs) {
      this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0] / nl, n[1] / nl, n[2] / nl); this.corner.push(cx * (o.aspect ?? 1), cy); this.uv.push(u, v);
      this.a.push(s, o.roll ?? 0, palRow(pal), Math.max(0, Math.min(1, ao))); this.b.push(o.sway ?? 1, phase, o.glow ?? 0, o.lift ?? 0.35); this.c.push(o.tilt ?? 0, pal === 'sakura' ? 1 : 0);   // cherry bunches show no golden eyes
      if (this.over) { this.og.push(...this.over); this.orest.push(this.rest); }
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); this.cards++;
  }
  /** A lobe that casts the plant's shadow (and shades the cards on its far side). */
  lobe(c: V3, r: V3) { this.lobes.push({ c, r }); }
  /** A bare woody stem (a tree's trunk), r at the foot; pale for a birch. */
  stem(x: number, y: number, z: number, h: number, r: number, pale = false) { this.stems.push({ x, y, z, h, r, pale }); }
  /** A branch: from p along d (a direction), len m, r at its foot, tapering (a birch's limbs into its crown). */
  limb(p: V3, d: V3, len: number, r: number, taper = 0.35) { this.limbs.push({ p, d, len, r, taper }); }
  /**
   * A trunk whose foot spreads into roots: one skin, so a root grows out of the stem, thins, bends and dives under the ground.
   * h: its height; rad: its radius above the foot; lean: how far its top stands aside; top: its radius there, as a part of rad.
   */
  bole(h: number, rad: number, lean: [number, number], top: number, nRoots: number) {
    const r = this.r, seg = 26, P: number[] = [], U: number[] = [], I: number[] = [], a0 = r() * 6.283;
    const rt = Array.from({ length: nRoots }, (_, i) => ({ a: a0 + (i + (r() - 0.5) * 0.55) * 6.283 / nRoots, reach: 1.5 + r() * 1.5, bend: (r() - 0.5) * 0.9, w: 0.2 + r() * 0.1 }));
    const ys = [-0.7, -0.25, 0.1, 0.4, 0.8, 1.35, 2.2, 3.6].map((k) => k * rad); ys.push(h * 0.55, h);
    ys.forEach((y, j) => {
      const low = Math.exp(-Math.max(y, -0.7 * rad) / (rad * 0.75)), t = Math.max(0, y) / h;   // 1 at the ground, 0 up the stem
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * 6.283; let out = 0;
        for (const k of rt) { let d = a - k.a - k.bend * low * 0.5; d = Math.atan2(Math.sin(d), Math.cos(d)); out = Math.max(out, k.reach * Math.exp(-(d * d) / (2 * k.w * k.w))); }
        const R = rad * (lerp(1, top, t) + low * (0.18 + out) + 0.05 * Math.sin(a * 5 + y * 3));
        P.push(lean[0] * y + Math.cos(a) * R, y, lean[1] * y + Math.sin(a) * R); U.push(i / seg * 2, y / 1.6 + (R / rad - 1) * 0.12);
        if (j && i < seg) { const b = j * (seg + 1) + i, c = b - seg - 1; I.push(c, b, c + 1, b, b + 1, c + 1); }
      }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    this.furrowed = true; this.boles.push(g);
  }
  /** A soft dark patch on the ground under the plant. */
  contact(x: number, z: number, rx: number, rz = rx, y = 0.012) { this.contacts.push({ x, z, y, rx, rz }); }

  build(): THREE.Group {
    const g = new THREE.Group();
    if (this.cards) {
      const geo = new THREE.BufferGeometry(), f = (xs: number[], n: number) => new THREE.Float32BufferAttribute(xs, n);
      geo.setAttribute('position', f(this.pos, 3)); geo.setAttribute('normal', f(this.nrm, 3)); geo.setAttribute('aCorner', f(this.corner, 2));
      geo.setAttribute('aUv', f(this.uv, 2)); geo.setAttribute('aA', f(this.a, 4)); geo.setAttribute('aB', f(this.b, 4)); geo.setAttribute('aC', f(this.c, 2)); geo.setIndex(this.idx);
      const over = this.og.length === this.cards * 16;
      if (over) { geo.setAttribute('aGrow', f(this.og, 4)); geo.setAttribute('aRest', f(this.orest, 1)); }
      geo.computeBoundingSphere(); geo.boundingSphere!.radius += 0.8;
      const m = new THREE.Mesh(geo, cardMaterial(over)); m.receiveShadow = true; m.userData.foliage = true; g.add(m);
      // an overgrowth's cards move with its level: kept out of the kit's batches (kit-batch.ts leaves meshes with a hook)
      if (over) m.onBeforeRender = () => {};
    }
    if (this.lobes.length) {
      const unit = new THREE.IcosahedronGeometry(1, 1), P: number[] = [], I: number[] = [], up = unit.getAttribute('position'), ui = unit.getIndex();
      for (const { c, r } of this.lobes) {
        const b = P.length / 3;
        for (let i = 0; i < up.count; i++) P.push(c[0] + up.getX(i) * r[0], c[1] + up.getY(i) * r[1], c[2] + up.getZ(i) * r[2]);
        if (ui) for (let i = 0; i < ui.count; i++) I.push(b + ui.getX(i)); else for (let i = 0; i < up.count; i++) I.push(b + i);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I);
      const m = new THREE.Mesh(geo, proxyMat); m.castShadow = true; m.userData.foliageProxy = true; g.add(m);
    }
    for (const t of this.stems) {
      if (t.pale && !birchMat.map) { birchMat.map = birchBark(); birchMat.needsUpdate = true; }
      const c = new THREE.Mesh(new THREE.CylinderGeometry(t.r * 0.6, t.r, t.h, 7), t.pale ? birchMat : barkMat); c.position.set(t.x, t.y + t.h / 2, t.z); c.castShadow = c.receiveShadow = true; g.add(c);
    }
    if (this.furrowed && !furrowMat.map) { furrowMat.map = furrowedBark(); furrowMat.needsUpdate = true; }
    if (this.limbs.length || this.boles.length) {
      const up = new THREE.Vector3(0, 1, 0);
      const segments = this.limbs.map(l => {
        const d = new THREE.Vector3(...l.d).normalize(), mid = new THREE.Vector3(...l.p).addScaledVector(d, l.len / 2);
        return new THREE.CylinderGeometry(l.r * l.taper, l.r, l.len, 7)
          .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)).translate(mid.x, mid.y, mid.z);
      });
      const wood = new THREE.Mesh(mergeGeometries([...segments, ...this.boles]), this.furrowed ? furrowMat : this.greyWood ? thornMat : this.limbs.some(l => l.taper > 0.35) ? barkMat : twigMat);
      wood.castShadow = wood.receiveShadow = true;
      g.add(wood);
    }
    for (const c of this.contacts) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(c.rx * 2, c.rz * 2), (contactMat ??= contactMaterial()));
      m.rotation.x = -Math.PI / 2; m.position.set(c.x, c.y, c.z); m.renderOrder = SHADE_ORDER; g.add(m);
    }
    return g;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// the shared lobe filler: cards over the outside of a clump of ellipsoids
// ---------------------------------------------------------------------------------------------------------------
type Lobe = { c: V3; r: V3 };
export type Bloom = { pal: Pal | Pal[]; sprites?: Sprite[]; amount?: number; size?: number; drifts?: number };
type Fill = { pal: Pal | Pal[]; sprites: Sprite[]; size: number; density?: number; floor?: number; bloom?: Bloom; sway?: number; aoLo?: number; upright?: boolean; lift?: number;
  /** how many dark core cards per surface card (default 1/3): fewer for low airy growth such as long grass */
  core?: number };

/**
 * Cover a clump of lobes with cards: points spread evenly over each ellipsoid, dropped where they fall inside a
 * neighbour (so the clump is one skin, not balls), below the floor, or mostly under the plant. Blossoms gather in
 * drifts: a few spots on the clump where they are thick, thinning away from them.
 */
function fill(F: Foliage, lobes: Lobe[], o: Fill) {
  const r = F.r, pals = Array.isArray(o.pal) ? o.pal : [o.pal], floor = o.floor ?? 0.02;
  let y0 = Infinity, y1 = -Infinity;
  for (const l of lobes) { y0 = Math.min(y0, Math.max(floor, l.c[1] - l.r[1])); y1 = Math.max(y1, l.c[1] + l.r[1]); }
  const bl = o.bloom, bpals = bl ? (Array.isArray(bl.pal) ? bl.pal : [bl.pal]) : [];
  const drifts: { p: V3; pal: Pal }[] = [];
  if (bl) for (let i = 0; i < (bl.drifts ?? Math.max(2, Math.round(lobes.length * 0.8))); i++) {
    const l = pick(r, lobes), a = r() * 6.283, e = 0.2 + r() * 0.9;
    drifts.push({ p: [l.c[0] + Math.cos(a) * Math.cos(e) * l.r[0], l.c[1] + Math.sin(e) * l.r[1], l.c[2] + Math.sin(a) * Math.cos(e) * l.r[2]], pal: bpals[i % bpals.length] });
  }
  lobes.forEach((l, li) => {
    const area = 4 * Math.PI * Math.pow((Math.pow(l.r[0] * l.r[1], 1.6) + Math.pow(l.r[0] * l.r[2], 1.6) + Math.pow(l.r[1] * l.r[2], 1.6)) / 3, 1 / 1.6);
    const n = Math.max(6, Math.round((o.density ?? 1) * area / (o.size * o.size * 1.15))), off = r() * 6.283, pal = pick(r, pals);
    // a dark core: what shows through the gaps between leaves is deep shade, never the stone behind
    for (let i = 0; i < n * (o.core ?? 1 / 3); i++) { const a = r() * 6.283, e = (r() - 0.25) * 1.6, k = 0.62; const p: V3 = [l.c[0] + Math.cos(a) * Math.cos(e) * l.r[0] * k, l.c[1] + Math.sin(e) * l.r[1] * k, l.c[2] + Math.sin(a) * Math.cos(e) * l.r[2] * k]; if (p[1] > floor) F.card(p, [0, 1, 0], o.size * 1.5, LEAF_ROUND[i % LEAF_ROUND.length], pal, 0.08, { roll: r() * 6.283, sway: 0.2, lift: 0 }); }
    for (let i = 0; i < n; i++) {
      const yy = 1 - ((i + 0.5) / n) * 2, rad = Math.sqrt(1 - yy * yy), th = i * 2.39996 + off;
      const d: V3 = [Math.cos(th) * rad + (r() - 0.5) * 0.25, yy + (r() - 0.5) * 0.25, Math.sin(th) * rad + (r() - 0.5) * 0.25];
      if (d[1] < -0.55) continue;                                           // nobody sees a bush's underside
      const k = 0.9 + r() * 0.16, p: V3 = [l.c[0] + d[0] * l.r[0] * k, l.c[1] + d[1] * l.r[1] * k, l.c[2] + d[2] * l.r[2] * k];
      if (p[1] < floor) continue;
      let crev = 9; for (const m of lobes) if (m !== l) crev = Math.min(crev, Math.hypot((p[0] - m.c[0]) / m.r[0], (p[1] - m.c[1]) / m.r[1], (p[2] - m.c[2]) / m.r[2]));
      if (crev < 0.82) continue;
      const fold = 0.5 + 0.5 * Math.min(1, Math.max(0, (crev - 0.82) / 0.4));   // darker in the fold where two masses meet
      const nq = Math.hypot(d[0] / l.r[0], d[1] / l.r[1], d[2] / l.r[2]) || 1, nrm: V3 = [d[0] / l.r[0] / nq, d[1] / l.r[1] / nq + 0.3, d[2] / l.r[2] / nq];
      const t = (p[1] - y0) / Math.max(0.05, y1 - y0), ao = lerp(o.aoLo ?? 0.12, 1, Math.pow(Math.max(0, t), 0.75)) * (0.8 + 0.2 * Math.max(0, d[1])) * fold + (r() - 0.5) * 0.14;
      const s = o.size * (0.75 + r() * 0.5);
      F.card(p, nrm, s, pick(r, o.sprites), r() < 0.25 ? pick(r, pals) : pal, ao, { roll: o.upright ? (r() - 0.5) * 0.7 : PAINTED.leaves ? (r() - 0.5) * 1.5 : r() * 6.283, sway: (o.sway ?? 1) * (0.3 + t), flip: r() < 0.5, lift: o.lift });
      if (bl && d[1] > -0.2) {
        let near = Infinity, np: Pal = bpals[0];
        for (const dr of drifts) { const dd = Math.hypot(p[0] - dr.p[0], p[1] - dr.p[1], p[2] - dr.p[2]); if (dd < near) { near = dd; np = dr.pal; } }
        const reach = Math.max(0.25, Math.max(...l.r) * 0.9);
        // fewer, larger florets (about half as many, half as large again): each reads as a flower at game camera, not speckle
        if (r() < (bl.amount ?? 0.5) * Math.exp(-(near * near) / (reach * reach)) * 0.75) {
          const bs = (bl.size ?? o.size * 0.6) * 1.5 * (0.8 + r() * 0.4), nn = Math.hypot(nrm[0], nrm[1], nrm[2]), out = bs * 0.5;
          blossom(F, [p[0] + (nrm[0] / nn) * out + (r() - 0.5) * o.size, p[1] + (nrm[1] / nn) * out + (r() - 0.5) * o.size * 0.6, p[2] + (nrm[2] / nn) * out + (r() - 0.5) * o.size],
            nrm, bs, np, ao + 0.2, (o.sway ?? 1) * (0.4 + t), (o.lift ?? 0.35) + 0.5, bl.sprites);
        }
      }
    }
    F.lobe(l.c, [l.r[0] * 0.8, l.r[1] * 0.8, l.r[2] * 0.8]);
  });
}

/**
 * One blossom at p on a surface facing n: a face turned its own way (n, knocked about), drawn as the oval a tilted
 * flower shows, or a painted three-quarter or side view, or a bunch.
 */
export function blossom(F: Foliage, p: V3, n: V3, s: number, pal: Pal, ao: number, sway: number, lift: number, only?: Sprite[]) {
  const r = F.r, nl = Math.hypot(n[0], n[1], n[2]) || 1, face: V3 = [n[0] / nl + (r() - 0.5) * 1.1, n[1] / nl + (r() - 0.5) * 0.9, n[2] / nl + (r() - 0.5) * 1.1];
  const k = r(), kind = only ? 3 : k < 0.42 ? 0 : k < 0.72 ? 1 : 2;
  const sprite = kind === 3 ? pick(r, only!) : kind === 0 ? pick(r, BLOOM_FRONT) : kind === 1 ? pick(r, BLOOM_TURNED) : pick(r, BLOOM_BUNCH);
  const size = s * (kind === 2 ? 1.25 : 1), roll = r() * 6.283, flip = r() < 0.5, tilt = kind === 1 ? 0.3 : kind === 2 ? 0.55 : 1;
  F.card(p, face, size, sprite, pal, ao, { roll, sway, flip, tilt, glow: 0.85, lift });
}

// ---------------------------------------------------------------------------------------------------------------
// recipes
// ---------------------------------------------------------------------------------------------------------------
const HOSTA = seq('pg', 0, 4), FERN = seq('pg', 4, 6), CROWN = seq('pg', 6, 8);
const HYDRANGEA = seq('pg', 8, 10), CUSHION = seq('pg', 10, 12), DAISY = seq('pg', 12, 14), LUPIN = seq('pg', 14, 16);

/** One planting station. Each card carries a whole spray, with its painted highlights kept uppermost. */
function mound(F: Foliage, [x, y, z]: V3, R: number, H: number, leaf: Pal, flower?: Pal, spike = false, amount = 1, sprigs = 0) {
  const r = F.r, start = r() * 6.283;
  F.lobe([x, y + H * 0.46, z], [R * 0.86, H * 0.47, R * 0.86]);
  // Low, cool rosettes skirt the edge. The inner tiers overlap at the centre and take the sun.
  for (const [count, radius, height, size] of [[7, 0.84, 0.34, 0.61], [5, 0.53, 0.61, 0.59], [3, 0.25, 0.79, 0.52]]) {
    for (let i = 0; i < count; i++) {
      const a = start + (i + r() * 0.32) * 6.283 / count + height * 4, u = Math.cos(a), v = Math.sin(a);
      const d = R * radius * (0.9 + r() * (0.2 + sprigs * 0.35)), t = height + (r() - 0.5) * (0.14 + sprigs * 0.24);
      const low = count === 7, sprites = low ? (i % 4 === 0 ? FERN : HOSTA) : CROWN;
      F.card([x + d * u, y + H * t, z + d * v], [radius * u, height + 0.3, radius * v], R * size * (0.9 + r() * 0.2),
        pick(r, sprites), low ? 'hosta' : leaf, 0.3 + height * 0.55, { roll: (r() - 0.5) * 0.48, flip: r() < 0.5, lift: low ? 0.45 : 0.25, sway: 0.45 });
    }
  }
  if (!flower) return;
  const sprites = spike ? LUPIN : flower === 'yellow' ? CUSHION : flower === 'white' ? DAISY : HYDRANGEA;
  const n = Math.round((spike ? 6 : sprites === DAISY ? 5 : 7) * amount);
  for (let i = 0; i < n; i++) {
    const a = start + i * 2.4, d = Math.sqrt(i / n), u = Math.cos(a) * d, v = Math.sin(a) * d;
    const size = R * (spike ? 0.86 : sprites === DAISY ? 0.42 : 0.34) * (0.85 + r() * 0.28);
    const h = H * (0.99 - d * d * 0.33 + r() * 0.17) + (spike ? size * 0.68 : 0);
    F.card([x + R * (spike ? (i - (n - 1) / 2) * 1.65 / n : u * 0.72), y + h, z + R * v * 0.72], [u, 1, v], size, pick(r, sprites), flower,
      0.87 - d * 0.29, { aspect: spike ? 0.58 : 1, roll: spike ? (i / n - 0.4) * -0.44 + (r() - 0.5) * 0.13 : (r() - 0.5) * 0.85, flip: r() < 0.5, glow: 0.86, lift: 0.48, sway: spike ? 1.3 : 0.65 });
  }
}

export type BushOpt = { r?: number; h?: number; pal?: Pal | Pal[]; sprites?: Sprite[]; leaf?: number; bloom?: Bloom; lobes?: number; at?: [number, number]; y?: number; density?: number;
  /** 0 to 1: loose sprigs standing out past the skin, and lobes less even, so the outline breaks up instead of
   *  reading as clusters of round lobes (t-shrubs) */
  sprigs?: number };
/** A shrub: a main mass with smaller ones crowding its foot. r: half its width, h: its height (m). */
export function bush(F: Foliage, o: BushOpt = {}) {
  const r = F.r, R = o.r ?? 0.6, H = o.h ?? R * 1.5, [x, z] = o.at ?? [0, 0], y = o.y ?? 0, leafS = o.leaf ?? 0.17, sg = o.sprigs ?? 0;
  // Custom leaf sizes and sprites use the fine-grained surface fill (including vine roots).
  if (o.leaf === undefined && !o.sprites && !o.bloom?.sprites && !o.bloom?.size && !o.bloom?.drifts && o.density === undefined && o.lobes === undefined) {
    const pals = Array.isArray(o.pal) ? o.pal : [o.pal ?? 'gold'];
    const flower = Array.isArray(o.bloom?.pal) ? pick(r, o.bloom.pal) : o.bloom?.pal;
    const leaf = pals.includes('gold') && !flower ? 'lime' : pals.includes('deep') ? 'deep' : pals.includes('green') ? 'hosta' : pick(r, pals);
    mound(F, [x, y, z], R, H, leaf, flower, false, o.bloom?.amount, sg);
    F.contact(x, z, R * 1.25, R * 1.25, y + 0.012);
    return;
  }
  const lobes: Lobe[] = [{ c: [x, y + H * 0.52, z], r: [R * 0.78, H * 0.5, R * 0.78] }], n = o.lobes ?? 4 + Math.floor(r() * 3) + Math.round(sg * 3), a0 = r() * 6.283;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283 + (r() - 0.5) * 0.7, d = R * (0.42 + r() * 0.3), rr = R * (0.36 + r() * 0.26) * (1 - sg * 0.25 * r()), hh = H * (0.22 + r() * 0.26);
    const lift = sg ? (r() - 0.3) * H * 0.35 * sg : 0;   // a ragged bush's masses sit at uneven heights, some higher up its flank
    lobes.push({ c: [x + Math.cos(a) * d, y + hh * (0.75 + r() * 0.5) + Math.max(0, lift), z + Math.sin(a) * d], r: [rr * (1 + (r() - 0.5) * sg * 0.5), hh, rr] });
  }
  fill(F, lobes, { pal: o.pal ?? 'gold', sprites: o.sprites ?? [...LEAF_BROAD, ...LEAF_BROAD, ...LEAF_ROUND], size: leafS, bloom: o.bloom, floor: y + 0.03, density: o.density });
  if (sg) {   // sprigs: short shoots of two or three leaves reaching out past the skin, most on the upper half
    const pals = Array.isArray(o.pal) ? o.pal : [o.pal ?? 'gold'];
    for (const l of lobes) for (let i = 0; i < Math.round(sg * 9 * Math.max(...l.r) / 0.3); i++) {
      const a = r() * 6.283, e = -0.1 + r() * 1.3, dir: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
      const base: V3 = [l.c[0] + dir[0] * l.r[0] * 0.95, l.c[1] + dir[1] * l.r[1] * 0.95, l.c[2] + dir[2] * l.r[2] * 0.95];
      if (base[1] < y + 0.08) continue;
      const reach = leafS * (1.2 + r() * 1.8), pal = pick(r, pals);
      for (let k = 1; k <= 2 + Math.floor(r() * 2); k++) {
        const t = (k / 3) * reach;
        F.card([base[0] + dir[0] * t, base[1] + dir[1] * t + 0.02 * k, base[2] + dir[2] * t], [dir[0], dir[1] + 0.4, dir[2]], leafS * (0.75 - k * 0.1) * (0.85 + r() * 0.3),
          pick(r, [...LEAF_BROAD, ...LEAF_DROOP]), pal, 0.65 + r() * 0.35, { roll: (r() - 0.5) * 1.6, sway: 1.3, flip: r() < 0.5 });
      }
    }
  }
  F.contact(x, z, R * 1.25, R * 1.25, y + 0.012);
}

export type BedOpt = { w: number; d?: number; h?: number; y?: number; pal?: Pal[]; blooms?: Pal[]; spikes?: Pal[]; back?: number; seedFlip?: boolean; spill?: number };
/** A row of distinct mounds, one cultivar per station. The front (+z) spills over the rim. */
export function bed(F: Foliage, o: BedOpt) {
  const r = F.r, w = o.w, d = o.d ?? 0.7, y = o.y ?? 0, H = o.h ?? 0.4;
  const blooms: Pal[] = o.blooms ?? ['blue', 'yellow', 'pink', 'white'], spikes: Pal[] = o.spikes ?? ['lavender', 'lilac'];
  const n = Math.max(1, Math.round(w / 0.74)), step = w / n, R = Math.min(step * 0.58, d * 0.56);
  let next = Math.floor(r() * blooms.length);
  const phase = Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const spike = spikes.length > 0 && (!blooms.length || (i + phase) % 3 === 0);
    const flower = spike ? pick(r, spikes) : blooms.length ? blooms[next++ % blooms.length] : undefined;
    const scale = n === 1 ? 1 : 0.82 + r() * 0.54;
    const x = (i + 0.5 + (n === 1 ? 0 : (r() - 0.5) * 0.32)) * step - w / 2, z = (r() - 0.5) * d * 0.32 + (spike ? -(o.back ?? 0.6) * d * 0.2 : (o.spill ?? 0.1) * 0.55);
    mound(F, [x, y, z], R * scale, H * scale * (0.88 + r() * 0.36), o.pal ? pick(r, o.pal) : 'hosta', flower, spike);
  }
  F.contact(0, d * 0.15, w * 0.56, d * 0.95, y + 0.012);
}
export type ConeOpt = { r?: number; h?: number; pal?: Pal; at?: [number, number]; y?: number; tiers?: number };
/** A clipped cone (cypress, a topiary spire): r at the foot, h tall (m), fine upright tufts, dark with a lit flank. */
export function cone(F: Foliage, o: ConeOpt = {}) {
  const r = F.r, R = o.r ?? 0.32, H = o.h ?? 1.5, [x, z] = o.at ?? [0, 0], y = o.y ?? 0, s = 0.085;
  for (let h = 0.04; h < H; h += s * 0.95) {
    const t = h / H, rad = R * (0.3 + 0.7 * Math.sin(Math.min(1, t * 2.2 + 0.25) * Math.PI / 2)) * Math.pow(1 - t, 0.75) + 0.015;
    const n = Math.max(3, Math.round((2 * Math.PI * rad) / (s * 1.1))), off = r() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * 6.283 + (r() - 0.5) * 0.3, k = 0.92 + r() * 0.14;
      F.card([x + Math.cos(a) * rad * k, y + h + (r() - 0.5) * s, z + Math.sin(a) * rad * k], [Math.cos(a), 0.45, Math.sin(a)], s * (0.85 + r() * 0.4), pick(r, LEAF_TUFT),
        o.pal ?? 'deep', 0.25 + 0.6 * t + (r() - 0.5) * 0.2, { roll: (r() - 0.5) * 0.8, sway: 0.25 + t * 0.9, flip: r() < 0.5, lift: 0.3 });
    }
  }
  for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4, rad = R * Math.pow(1 - t, 0.75) * 0.85 + 0.02; F.lobe([x, y + t * H, z], [rad, H / 6, rad]); }
  F.contact(x, z, R * 1.5, R * 1.5, y + 0.012);
}

export type CascadeOpt = { w: number; drop: number; pal?: Pal | Pal[]; bloom?: Bloom; crown?: number; thick?: number; clumps?: number };
/**
 * A vine spilling over a wall's top. Its frame: x along the wall, y up with 0 at the wall's top, +z out of its face.
 * A crown of leaf heaps on the top, and from it strands hang down the face: long where a clump is (one to three along
 * the run), short between, each strand a chain of cards that narrows to its tip and wanders a little.
 */
export function cascade(F: Foliage, o: CascadeOpt) {
  const r = F.r, w = o.w, pals = Array.isArray(o.pal) ? o.pal : [o.pal ?? 'gold'], crown = o.crown ?? 0.26, leafS = 0.13;
  const lobes: Lobe[] = [];
  // (crown 0: no heap on the top, the strands hang from under it: a vine over a balustrade, kit-render.ts vinePiece)
  for (let x = -w / 2 + crown * 0.6; crown > 0 && x < w / 2 - crown * 0.3; x += crown * (0.7 + r() * 1.1)) {
    const rr = crown * (0.45 + r() * 0.75); lobes.push({ c: [x, rr * 0.35, 0.05 + r() * 0.08], r: [rr, rr * 0.75, rr * 0.8] });
  }
  if (lobes.length) fill(F, lobes, { pal: pals, sprites: [...LEAF_BROAD, ...LEAF_DROOP], size: leafS, floor: -0.12, bloom: o.bloom ? { ...o.bloom, amount: (o.bloom.amount ?? 0.5) * 0.7 } : undefined, aoLo: 0.45 });
  // where the strands hang long
  const clumps = Array.from({ length: o.clumps ?? Math.max(2, Math.round(w / 0.9)) }, (_, i) => ({ x: (r() - 0.5) * w * 0.8, w: 0.3 + r() * 0.55, len: i ? 0.3 + r() * 0.55 : 0.85 + r() * 0.15 }));
  const bpals = o.bloom ? (Array.isArray(o.bloom.pal) ? o.bloom.pal : [o.bloom.pal]) : [];
  const drifts = o.bloom ? clumps.map((c, i) => ({ x: c.x + (r() - 0.5) * 0.3, y: -o.drop * c.len * (0.25 + r() * 0.4), pal: bpals[i % bpals.length], rad: 0.3 + r() * 0.3 })) : [];
  let hung = -Infinity;
  for (let x = -w / 2 + 0.05; x < w / 2; x += 0.055 + r() * 0.05) {
    let reach = 0.14 + r() * 0.2;
    for (const c of clumps) reach = Math.max(reach, c.len * Math.exp(-Math.pow((x - c.x) / c.w, 2)) * (0.75 + r() * 0.35));
    const L = o.drop * Math.min(1, reach), z0 = 0.1 + r() * (o.thick ?? 0.14), pal = pick(r, pals);
    // In a flowering drift every few strands carry a pendant in place of their lower leaves, with leaf between them.
    // Both kinds sample the same size, roll and flutter so the strand layout is independent of the sprite.
    const bunch = !o.bloom?.sprites && L > 0.32 && x - hung > 0.24 && drifts.find(d => Math.abs(x - d.x) < d.rad * (o.bloom?.amount ?? 0.5) * 0.75);
    if (bunch) hung = x;
    // a pendant is at most a metre long: on a tall wall it hangs somewhere down the strand, with leaf above and below,
    // and no loose blossoms open near a strand's tip
    const long = Math.min(L - 0.085, 0.55 + r() * 0.45), from = 0.085 + r() * (L - 0.085 - long) * 0.6;
    let px = x, drift = (r() - 0.5) * 0.06;
    for (let t = 0.02; t < L; t += leafS * (0.62 + r() * 0.3) * (bunch && t > from && t < from + long ? 1.3 : 1)) {
      const k = t / L, s = leafS * lerp(1.05, 0.55, Math.pow(k, 1.4)) * (0.85 + r() * 0.3);
      px += drift + (r() - 0.5) * 0.05; drift *= 0.93;
      const pendant = bunch && t > from && t < from + long, q = (t - from) / long;
      const nx = (r() - 0.5) * 0.6, sprites = r() < 0.7 ? LEAF_DROOP : LEAF_BROAD;
      const sprite = pick(r, pendant ? SPIKE_HANG : sprites), jitter = (r() - 0.5) * 0.2;
      const roll = r() - 0.5, flip = r() < 0.5;
      if (pendant) {
        F.card([x + (px - x) * 0.14, -t, z0 + 0.15], [nx, 0.5, 1], s, sprite, bunch.pal, 0.66 + jitter + q * 0.22,
          { aspect: 1.05 - q * 0.65, roll: roll * 0.13, sway: 0.5 + k, flip, glow: 0.82, lift: 0.8 });
      } else {
        F.card([px, -t, z0 * (1 - k * 0.5)], [nx, 0.55, 1], s, sprite, pal, lerp(0.85, 0.4, k) + jitter,
          { roll: roll * 0.9, sway: 0.4 + k * 2.2, flip, lift: 0.5 });
      }
      if (!pendant && k < 0.8) for (const d of drifts) if (r() < (o.bloom!.amount ?? 0.5) * Math.exp(-(Math.pow(px - d.x, 2) + Math.pow(-t - d.y, 2)) / (d.rad * d.rad))) {
        const bs = (o.bloom!.size ?? 0.09) * (o.bloom!.sprites ? 1 : 0.64) * (0.8 + r() * 0.45);
        const bp: V3 = [px + (r() - 0.5) * 0.12, -t + (r() - 0.5) * 0.1, z0 + 0.06];
        if (!o.bloom!.sprites && r() < 0.28) F.card(bp, [(r() - 0.5) * 0.6, 0.5, 1], bs * 1.7, pick(r, SPIKE_HANG), d.pal, 0.9, { roll: (r() - 0.5) * 0.35, sway: 0.6 + k * 2.4, glow: 0.85, lift: 1.1, flip: r() < 0.5 });
        else blossom(F, bp, [(r() - 0.5) * 0.8, 0.5, 1], bs, d.pal, 0.95, 0.4 + k * 2.2, 1.1, o.bloom!.sprites);
      }
    }
    if (L > 0.3) F.lobe([x, -L * 0.45, z0 * 0.6], [0.06, L * 0.5, 0.05]);
  }
}

export type ClimbOpt = { w: number; h: number; pal?: Pal | Pal[]; bloom?: Bloom;
  /** how far out of the face its root stands (m), clear of a plinth at the wall's foot; its stem leans back to the face over it */
  foot?: number };
/**
 * A climber trained up a wall from the ground (a wall's climber, kit-masonry climbSpots): its frame x along the wall, y up
 * from the foot, +z out of the face. A woody stem rises from a root that shows (a flared foot, a low leafy heap beside
 * it, a soft dark patch on the ground), splits low into a fan of arms pressed to the wall, up and out, and leaves cover
 * the arms in flat masses, thinning toward their tips, so the stone shows between them. Within w wide and h tall (m).
 */
export function climb(F: Foliage, o: ClimbOpt) {
  const r = F.r, W = Math.max(0.8, o.w), H = Math.max(1.2, o.h), z = 0.1, pals = Array.isArray(o.pal) ? o.pal : [o.pal ?? 'green'];
  const x0 = (r() - 0.5) * W * 0.3, fork = 0.7 + r() * 0.4, zf = z + (o.foot ?? 0);
  // the whole plant leans one way, so it reads as grown, not set out symmetrically
  const lean = (r() < 0.5 ? -1 : 1) * (0.18 + r() * 0.22);
  // the stem: from the root, out in the bed in front of the plinth, up and back onto the face above it, then up the face
  const knee = Math.max(0.45, (o.foot ?? 0) * 2.5 + 0.2), kx = x0 - lean * 0.25, sd: V3 = [kx - x0, knee + 0.05, z - zf], sl = Math.hypot(...sd);
  F.limb([x0, -0.05, zf], [sd[0] / sl, sd[1] / sl, sd[2] / sl], sl, 0.075);
  F.stem(kx, knee - 0.05, z, fork + 0.1 - knee + 0.05, 0.065);
  // the root: short limbs flaring down into the ground either side of the stem's foot
  for (const s of [-1, 1]) F.limb([x0, 0.18, zf], [s * (0.9 + r() * 0.4), -0.8, 0.35 + r() * 0.3], 0.32, 0.04);
  const lobes: Lobe[] = [];
  // the arms: from the fork up and out, pressed to the wall, bare wood for their first third, then leaf masses along
  // them that thin toward the tips; a fork of their own halfway, so they read as a plant trained on the wall, not a shape
  const arms = 4 + Math.floor(r() * 2);
  for (let i = 0; i < arms; i++) {
    const k = arms === 1 ? 0.5 : i / (arms - 1), a = Math.min(Math.PI - 0.2, Math.max(0.2, lerp(0.3, Math.PI - 0.3, k) + lean + (r() - 0.5) * 0.3));
    const reach = Math.min((W / 2) / Math.max(0.25, Math.abs(Math.cos(a))), (H - fork) / Math.max(0.25, Math.sin(a))) * (0.55 + r() * 0.45);
    const d: V3 = [Math.cos(a), Math.sin(a), 0], mid: V3 = [kx + d[0] * reach * 0.5, fork + d[1] * reach * 0.5, z];
    F.limb([kx, fork, z], d, reach * 0.9, 0.035);
    const b = a + (k < 0.5 ? -1 : 1) * (0.35 + r() * 0.25), e: V3 = [Math.cos(b), Math.sin(b), 0];
    F.limb(mid, e, reach * 0.45, 0.022);
    const leaf = (p: V3, rr: number) => lobes.push({ c: [p[0] + (r() - 0.5) * 0.1, p[1] + (r() - 0.5) * 0.1, z + 0.05], r: [rr * 1.15, rr * 0.8, 0.09] });
    for (let t = 0.32; t <= 1.001; t += 0.1 + r() * 0.05) leaf([kx + d[0] * reach * t + (r() - 0.5) * 0.2, fork + d[1] * reach * t + (r() - 0.5) * 0.2, z], lerp(0.27, 0.15, t) * (0.8 + r() * 0.4));
    for (let t = 0.25; t <= 1.001; t += 0.22) leaf([mid[0] + e[0] * reach * 0.45 * t, mid[1] + e[1] * reach * 0.45 * t, z], 0.17 * (0.8 + r() * 0.4));
  }
  // a small leafy tuft beside the foot, off to one side, so the root reads as rooted in the bed and still shows
  lobes.push({ c: [x0 + (lean < 0 ? 1 : -1) * 0.42, 0.12, zf + 0.1], r: [0.22, 0.13, 0.15] });
  // and side shoots leafing the stem's lower half, alternate sides up to the fork, so at the game camera the green runs
  // down to the ground and the plant never reads as a clump hung on the wall (walk-2026-12-18b gap 9; why:
  // code/2026-12-18-inlay-bands)
  for (let y = 0.3, s = lean < 0 ? -1 : 1; y < fork - 0.1; y += 0.24 + r() * 0.08, s = -s)
    lobes.push({ c: [kx + s * (0.14 + r() * 0.08), y, z + 0.06], r: [0.2 + r() * 0.06, 0.15, 0.1] });
  fill(F, lobes, { pal: pals, sprites: [...LEAF_BROAD, ...LEAF_ROUND, ...LEAF_DROOP], size: 0.11, floor: 0.04, bloom: o.bloom, aoLo: 0.55, sway: 0.5, density: 0.9 });
  F.contact(x0, zf + 0.25, 0.5, 0.35, 0.012);
}

export type TreeOpt = { h?: number; r?: number;
  /** colours of a round-headed fruit tree; a birch, a leaf tree and a wisteria take the canopy palette, a tree in pink bloom the cherry one */
  pal?: Pal | Pal[]; bloom?: Bloom; at?: [number, number]; y?: number;
  /** a birch: a tall pale stem with its bark marked, the crown high, narrow and loose, limbs showing into it */
  birch?: boolean;
  /** a thorn on a windy hill: a leaning, twisted trunk and flat plates of leaves all blown to one side */
  thorn?: boolean;
  /** a spruce laden with snow (snowPine) */
  snow?: boolean;
  /** how far the crown's masses spread out (1: as round as it is tall) and how flat they are (1: round); a wisteria's
   *  crown is wide and low */
  spread?: number; squash?: number;
  /** long flower bunches hanging from the crown's underside (a wisteria's long drooping clusters,
   *  t-wisteria): n of them, len [min, max] m long */
  hang?: { pal: Pal | Pal[]; n?: number; len?: [number, number]; size?: number } };
// A chain starts under the leaves. The lower florets overlap their neighbours and end in a fine pendant.
function raceme(F: Foliage, [x, y, z]: V3, length: number, width: number, pal: Pal) {
  const r = F.r, n = Math.max(1, Math.ceil(length / (2 * width))), step = length / n;
  const lean = (r() - 0.5) * 0.16;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * step, k = i / n;
    F.card([x + lean * t, y - t, z], [lean, 0.48, 1], step * 0.74, pick(r, SPIKE_HANG), pal, 0.61 + k * 0.28,
      { aspect: 0.72 - k * 0.47, roll: lean, glow: 0.8, lift: 0.6, sway: 0.5 + k, flip: r() < 0.5 });
  }
}

/** Each spreading crown sits on the end of a fork. The trunk bends above its planted foot. */
function spreadingTree(F: Foliage, [x, y, z]: V3, H: number, R: number, o: TreeOpt) {
  const r = F.r, span = R * (o.spread ?? 1), depth = R * (o.squash ?? 1);
  const angle = r() * Math.PI * 2, radius = 0.12 + R * 0.075;
  const joint = (a: number, d: number, h: number): V3 => [x + Math.cos(a) * d, y + h, z + Math.sin(a) * d];
  const branch = (p: V3, q: V3, size: number, taper: number) => {
    const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    F.limb(p, d, Math.hypot(...d) + size * 0.35, size, taper);
  };
  const knee = joint(angle, radius * 0.85, H * 0.23), fork = joint(angle + 2, R * 0.14, H * 0.46);
  branch([x, y - 0.03, z], knee, radius, 0.84);
  branch(knee, fork, radius * 0.88, 0.72);
  const lobes: Lobe[] = [];
  for (let i = 0; i < 5; i++) {
    const a = angle + i * Math.PI * 0.4 + r() * 0.3, d = span * (0.68 + r() * 0.17);
    const h = H - depth * (i % 2 ? 0.8 + r() * 0.2 : 0.5 + r() * 0.16);
    const elbow = joint(a - 0.33, d * 0.64, (H * 0.46 + h) / 2);
    const tip = joint(a, d, h), w = R * (0.36 + r() * 0.12);
    branch(fork, elbow, radius * 0.49, 0.67);
    branch(elbow, tip, radius * 0.34, 0.27);
    lobes.push({ c: tip, r: [w, depth * 0.29, w] });
  }
  const top = joint(angle + 1, R * 0.14, H - depth * 0.32);
  branch(fork, top, radius * 0.46, 0.3);
  lobes.push({ c: top, r: [R * 0.46, depth * 0.25, R * 0.46] });
  const flowering = o.bloom?.pal === 'pink' && !o.hang;
  fill(F, lobes, { pal: flowering ? 'sakura' : 'canopy', sprites: flowering ? BLOOM_BUNCH : [...CROWN, ...LEAF_BROAD.slice(0, -1)],
    size: R * 0.19, core: 0.19, density: 0.82, upright: true, aoLo: 0.26, floor: y });
  F.contact(x, z, span * 1.1, span * 1.1, y + 0.012);
  if (!o.hang) return;
  const { pal, len: [lo, hi] = [0.45, 1.1], size = 0.13, n = 60 } = o.hang;
  for (let i = 0; i < n; i += 4) {
    const l = lobes[i / 4 % 5], a = Math.atan2(l.c[2] - z, l.c[0] - x) + (r() - 0.5) * 2.6, tone = Array.isArray(pal) ? pick(r, pal) : pal;
    const length = lerp(lo, hi, r());
    for (let j = 0; j < Math.min(4, n - i); j++) {
      const t = a + j * 0.24;
      const start: V3 = [l.c[0] + l.r[0] * Math.cos(t) * 1.06, l.c[1] - l.r[1] * 0.1, l.c[2] + l.r[2] * Math.sin(t) * 1.06];
      const drop = Math.min(start[1] - y - 1, length * (1 - j * 0.12));
      if (drop > 0.15) raceme(F, start, drop, size * 1.25, tone);
    }
  }
}

/** A thorn tree: the wind has bent its trunk and combed its crown into flat plates on the lee side, the same way for every one on the hill. */
function thornTree(F: Foliage, [x, y, z]: V3, H: number, R: number) {
  const r = F.r, a = THORN_LEE + (r() - 0.5) * 0.5, c = Math.cos(a), s = Math.sin(a), thick = 0.13 + R * 0.05;
  const at = (out: number, h: number, side = 0): V3 => [x + c * out - s * side, y + h, z + s * out + c * side];
  const branch = (p: V3, q: V3, size: number, taper: number) => { const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; F.limb(p, d, Math.hypot(...d) + size * 0.35, size, taper); };
  F.greyWood = true;
  // the roots stand out on the side the wind comes from
  for (let i = 0; i < 4; i++) { const t = a + Math.PI + (i - 1.5) * 0.75; branch([x, y + 0.16, z], [x + Math.cos(t) * thick * 4.2, y - 0.05, z + Math.sin(t) * thick * 4.2], thick * 0.6, 0.35); }
  const bend = (r() - 0.5) * 0.35, k1 = at(R * 0.1, H * 0.2, bend), k2 = at(R * 0.42, H * 0.4, -bend * 0.7), fork = at(R * 0.62, H * 0.58, bend * 0.4);
  branch([x, y - 0.05, z], k1, thick, 0.86); branch(k1, k2, thick * 0.88, 0.84); branch(k2, fork, thick * 0.76, 0.76);
  const lobes: Lobe[] = [];
  // [u down the wind, height, to the side, how wide], a share of R and of H
  for (const [out, h, side, w] of [[0.35, 0.9, 0, 0.52], [0.95, 0.94, 0.38, 0.5], [0.9, 0.86, -0.45, 0.5], [1.5, 0.84, 0.05, 0.52], [1.95, 0.74, -0.2, 0.34], [0.1, 0.76, 0.42, 0.34], [1.35, 0.72, 0.6, 0.32]]) {
    const p = at(R * (out + (r() - 0.5) * 0.14), H * (h + (r() - 0.5) * 0.05), R * (side + (r() - 0.5) * 0.14)), q = R * w * (0.9 + r() * 0.25);
    branch(fork, p, thick * 0.42, 0.3);
    lobes.push({ c: p, r: [q, q * 0.24, q] });
  }
  fill(F, lobes, { pal: 'thorn', sprites: [...CROWN, ...LEAF_ROUND], size: R * 0.15, core: 0.16, density: 0.9, upright: true, aoLo: 0.24, floor: y });
  const [sx, , sz] = at(R * 0.9, 0); F.contact(sx, sz, R * 1.2, R * 0.9, y + 0.012);
}
/** A mountain spruce: skirts of boughs one over the other, dark beneath and laden with snow on top. */
function snowPine(F: Foliage, [x, y, z]: V3, H: number, R: number) {
  const r = F.r, lobes: Lobe[] = [], n = 6;
  F.greyWood = true;
  F.limb([x, y - 0.05, z], [0, 1, 0], H * 0.9, 0.1 + R * 0.06, 0.5);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), w = R * (1 - t * 0.86) * (0.92 + r() * 0.16);
    lobes.push({ c: [x + (r() - 0.5) * 0.08, y + H * (0.17 + 0.76 * t), z + (r() - 0.5) * 0.08], r: [w, H * (0.13 - 0.02 * t), w] });
  }
  fill(F, lobes, { pal: 'snowpine', sprites: [...CROWN, ...LEAF_TUFT], size: R * 0.17, core: 0.2, density: 1, upright: true, aoLo: 0.15, floor: y });
  F.contact(x, z, R * 1.05, R * 0.95, y + 0.012);
}
/** The way the wind blows over a hill of thorns: to the right of the picture and a little down it (radians, in x and z). */
const THORN_LEE = 0.25;

/** A tree: blossom, leaf and wisteria trees fork into separate crowns (spreadingTree); a birch or a clipped fruit tree is one round head on a bare stem. */
export function tree(F: Foliage, o: TreeOpt = {}) {
  const r = F.r, H = o.h ?? 3.2, R = o.r ?? 1.2, [x, z] = o.at ?? [0, 0], y = o.y ?? 0, b = !!o.birch, sp = o.spread ?? 1, sq = o.squash ?? 1;
  if (o.thorn) return thornTree(F, [x, y, z], H, R);
  if (o.snow) return snowPine(F, [x, y, z], H, R);
  if (!b && (o.hang || o.bloom?.pal === 'pink' || !o.bloom)) return spreadingTree(F, [x, y, z], H, R, o);
  const cy = y + H - R * (b ? 1.15 : 0.85) * sq;
  const lobes: Lobe[] = [{ c: [x, cy, z], r: b ? [R * 0.7, R * 1.15, R * 0.7] : [R * 0.8 * sp, R * 0.72 * sq, R * 0.8 * sp] }];
  for (let i = 0; i < (b ? 9 : 6); i++) {
    const a = (i / (b ? 9 : 6)) * 6.283 + r(), d = R * (0.5 + r() * 0.25) * sp, rr = R * (b ? 0.34 + r() * 0.2 : 0.42 + r() * 0.2);
    lobes.push({ c: [x + Math.cos(a) * d, cy + (r() - 0.45) * R * (b ? 1.5 : 0.6) * sq, z + Math.sin(a) * d], r: [rr, rr * (b ? 1.1 : 0.85) * sq, rr] });
  }
  fill(F, lobes, { pal: b ? 'canopy' : o.pal ?? 'green', sprites: b ? [...CROWN, ...LEAF_ROUND] : [...LEAF_BROAD, ...LEAF_ROUND], size: b ? 0.26 : 0.2, bloom: o.bloom, floor: y + 0.4, aoLo: b ? 0.14 : 0.2, density: b ? 0.58 : 1, upright: b });
  F.contact(x, z, R * 1.1 * sp, R * 1.1 * sp, y + 0.012);
  const stemR = b ? 0.07 + R * 0.03 : 0.09 + R * 0.05;
  F.stem(x, y, z, cy - y + (b ? R * 0.6 : 0), stemR, b);
  if (b) {   // limbs: a few dark branches leaving the upper stem and climbing out into the loose crown, where they show
    const n = 4 + Math.floor(r() * 3), a0 = r() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + (r() - 0.5) * 0.6, h0 = cy - R * (0.95 - 0.8 * (i / n)) + (r() - 0.5) * 0.2, out = 0.55 + r() * 0.35;
      F.limb([x, h0, z], [Math.cos(a) * out, 1, Math.sin(a) * out], R * (0.7 + r() * 0.45), stemR * (0.38 + r() * 0.15));
    }
  }
}

/** Their crown is made of boughs painted for them (foliage-trees.png), few and large: h the whole height, r how far it reaches (m). */
export type WoodTreeOpt = { h: number; r: number; pal?: Pal[] };
const PINE_FAN = seq('pt', 0, 4), PINE_SIDE = seq('pt', 4, 6), PINE_TIP = seq('pt', 6, 8), OAK_ROUND = seq('pt', 8, 12), OAK_WIDE = seq('pt', 12, 16);

/**
 * A pine: a bare foot, then whorls of drooping boughs that narrow to a tip. The camera never turns, so a bough on the left
 * is the leaning one and on the right the same turned round. From above, each whorl's cards lie over the one below.
 */
function pine(F: Foliage, o: WoodTreeOpt) {
  const r = F.r, H = o.h, R = o.r, foot = H * (0.31 + r() * 0.06), lean = (r() - 0.5) * 0.05, pal = pick<Pal>(r, o.pal ?? ['pine']);
  F.bole(H * 0.93, 0.13 + R * 0.075, [lean, 0], 0.36, 5);
  const rows = Math.max(6, Math.round((H - foot) / 0.95));
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1), y = lerp(foot, H * 0.93, t), rad = R * (0.16 + 0.84 * Math.pow(1 - t, 0.8)) * (0.88 + r() * 0.24), n = t > 0.85 ? 3 : t > 0.5 ? 5 : 7, a0 = r() * 6.283;
    const s = 0.34 + rad * 0.44;
    F.card([lean * y, y - s * 0.3, 0], [0, 0.4, 1], s * 0.95, pick(r, PINE_FAN), pal, 0.05 + t * 0.2, { sway: 0.2, lift: 0 });   // the dark within
    for (let k = 0; k < n; k++) {
      const a = a0 + (k + (r() - 0.5) * 0.5) * 6.283 / n, u = Math.cos(a), v = Math.sin(a), d = rad * (0.52 + r() * 0.16), side = Math.abs(u) > 0.62;
      // (painted hanging to the lower left from its upper right corner)
      F.card([lean * y + u * d, y - s * 0.42 + (r() - 0.5) * 0.22, v * d], [u, 0.75, v], s * (0.88 + r() * 0.24), pick(r, side ? PINE_SIDE : PINE_FAN), pal,
        0.38 + t * 0.4 + v * 0.1 + (r() - 0.5) * 0.12, { roll: side ? (r() - 0.5) * 0.25 : -u * 0.45, flip: side ? u > 0 : r() < 0.5, sway: 0.3 + t * 0.7, lift: 0.2 });
    }
    if (i % 2 === 0) F.lobe([0, y - s * 0.35, 0], [rad * 1.05, Math.max(s * 0.95, 1.05), rad * 1.05]);   // as wide as the boughs: what fades in front of a wizard is found by these too
  }
  F.card([lean * H, H * 0.955, 0], [0, 1, 0.6], 0.3 + R * 0.24, pick(r, PINE_TIP), pal, 1, { sway: 1, lift: 0.6 });
}

/** An oak: a short stem forking into limbs that show, each carrying its own cloud of small leaves, with gaps between them. */
function oak(F: Foliage, o: WoodTreeOpt) {
  const r = F.r, H = o.h, R = o.r, fork = H * (0.3 + r() * 0.06), stem = 0.12 + R * 0.085, a0 = r() * 6.283, pals: Pal[] = o.pal ?? ['canopy'], pal = pick(r, pals);
  F.bole(fork + 0.2, stem, [(r() - 0.5) * 0.16, (r() - 0.5) * 0.1], 0.72, 6);
  const lobes: Lobe[] = [], n = 5 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i + (r() - 0.5) * 0.4) * 6.283 / n, d = R * (0.56 + r() * 0.14), h = H * (0.6 + r() * 0.17), w = R * (0.36 + r() * 0.1);
    const to: V3 = [Math.cos(a) * d, h, Math.sin(a) * d], dir: V3 = [to[0], to[1] - fork, to[2]];
    F.limb([0, fork, 0], dir, Math.hypot(...dir), stem * 0.42, 0.4);
    lobes.push({ c: to, r: [w, w * 0.62, w] });
  }
  const top = R * (0.44 + r() * 0.08);
  lobes.push({ c: [(r() - 0.5) * R * 0.2, H - top * 0.62, (r() - 0.5) * R * 0.2], r: [top, top * 0.62, top] });
  F.limb([0, fork, 0], [0, 1, 0], H * 0.4, stem * 0.5, 0.4);
  for (const l of lobes) {
    const [x, y, z] = l.c, w = l.r[0], hue = r() < 0.2 ? pick(r, pals) : pal, up = (y / H - 0.5) * 0.5;
    F.card([x, y - w * 0.2, z], [0, 0.3, 1], w * 0.95, pick(r, OAK_WIDE), hue, 0.08, { sway: 0.3, lift: 0 });   // the dark within
    for (let k = 0; k < 7; k++) {
      const a = r() * 0.6 + k * 6.283 / 7, u = Math.cos(a), v = Math.sin(a);
      F.card([x + u * w * 0.62, y + (r() - 0.6) * w * 0.3, z + v * w * 0.62], [u, 0.7, v], w * (0.5 + r() * 0.12), pick(r, OAK_ROUND), hue, 0.42 + up + v * 0.08, { roll: (r() - 0.5) * 0.7, flip: r() < 0.5, sway: 0.7, lift: 0.2 });
    }
    F.card([x, y + w * 0.36, z], [0, 1, 0.2], w * 0.72, pick(r, OAK_WIDE), hue, 0.78 + up, { roll: (r() - 0.5) * 0.3, flip: r() < 0.5, sway: 0.8, lift: 0.4 });
    F.lobe(l.c, [w * 1.05, l.r[1] * 1.1, w * 1.05]);
  }
}

export type PatchOpt = { r?: number; h?: number; pal?: Pal[]; n?: number; spikes?: Pal[]; blooms?: Pal[]; bloom?: number;
  /** 0 to 1: how much of the dark core shows through (default 0.35; long grass less, so it lightens the lawn, not spots it) */
  core?: number };
/**
 * Ground cover on a lawn, over a disc r across (m); it stops nobody. Plain, it is a loose drift of grass tufts and low
 * leaf in `pal`, about h tall. With `blooms` or `spikes` it is a group of flower mounds on the hosta base, all in one
 * colour picked from the list (spires stand about a metre tall); `pal` and `core` then have no part in it.
 */
export function patch(F: Foliage, o: PatchOpt = {}) {
  const r = F.r, R = o.r ?? 1.2, H = o.h ?? 0.3, pals = o.pal ?? ['green', 'gold'], n = o.n ?? Math.round(5 + R * R * 4);
  const lobes: Lobe[] = [];
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * R * 0.8, rr = 0.18 + r() * 0.2, hh = H * (0.45 + r() * 0.9) * (1 - 0.35 * d / R);   // packed, so a drift is one mass
    lobes.push({ c: [Math.cos(a) * d, hh * 0.45, Math.sin(a) * d * 0.8], r: [rr, hh * 0.6, rr] });
  }
  if (o.spikes?.length || o.blooms?.length) {
    const spikes = o.spikes?.length ? o.spikes : undefined, flower = pick(r, spikes ?? o.blooms!);
    // A flowering drift has one colour. Leave room around each head for its rosette to show.
    const centres: V3[] = [];
    for (const { c, r: radii } of lobes) {
      if (centres.some(p => Math.hypot(p[0] - c[0], p[2] - c[2]) < 0.68)) continue;
      centres.push(c);
      const radius = Math.min(R, 0.32 + radii[0] * 0.5);
      mound(F, [c[0], 0, c[2]], radius, H * 0.7 + radii[1], 'hosta', flower, !!spikes, spikes ? 0.85 : (o.bloom ?? 1) * 0.45);
    }
  } else {
    fill(F, lobes, { pal: pals, sprites: [...LEAF_TUFT, ...LEAF_TUFT, ...LEAF_ROUND], size: 0.12, floor: 0.0,
      aoLo: o.core !== undefined ? 0.5 - o.core : 0.05, upright: true, sway: 1.4, core: o.core ?? 1 / 3 });
  }
  F.contact(0, 0, R * 0.9, R * 0.75, 0.012);
}

export type FieldOpt = { w: number; d: number; crop?: 'wheat' | 'greens' | 'beans'; row?: number };
/**
 * A worked field (the infirmary's farmland), w along x and d along z (m): straight rows of one crop with
 * bare earth between. Wheat stands knee high in gold; greens are low round heads; beans a taller leafy row with white
 * flowers. Each row is a chain of overlapping masses, so it reads as a row, not a hedge.
 */
export function field(F: Foliage, o: FieldOpt) {
  const r = F.r, crop = o.crop ?? 'wheat', gap = o.row ?? (crop === 'greens' ? 0.8 : 1.0), greens = crop === 'greens';
  // (t-fields) the wheat ripening unevenly into the lawn's olive, the rows'
  // ends ragged so a field frays at its edges instead of stopping on a line
  const H = crop === 'wheat' ? 0.7 : crop === 'beans' ? 0.85 : 0.3, pal: Pal[] = crop === 'wheat' ? ['straw', 'lawn', 'straw', 'gold'] : crop === 'beans' ? ['green', 'deep', 'sage'] : ['green', 'sage', 'sage'];
  for (let z = -o.d / 2 + gap / 2; z <= o.d / 2 - gap / 3; z += gap) {
    const lobes: Lobe[] = [], step = greens ? 0.5 : 1.1, x0 = -o.w / 2 + step / 2 + r() * 0.9, x1 = o.w / 2 - r() * 0.9;
    for (let x = x0; x < x1; x += step * (0.85 + r() * 0.3)) {
      const rr = greens ? 0.17 + r() * 0.05 : 0.2 + r() * 0.05, hh = H * (0.85 + r() * 0.3);
      lobes.push({ c: [x, hh * (greens ? 0.45 : 0.5), z + (r() - 0.5) * 0.05], r: [greens ? rr : step * 0.7, hh * 0.55, rr] });
    }
    fill(F, lobes, { pal, sprites: crop === 'greens' ? [...LEAF_BROAD, ...LEAF_ROUND] : [...LEAF_TUFT, ...LEAF_TUFT], size: crop === 'greens' ? 0.11 : 0.13,
      floor: 0.0, aoLo: 0.1, upright: crop !== 'greens', sway: crop === 'wheat' ? 1.6 : 0.8, density: crop === 'wheat' ? 0.8 : 1,
      bloom: crop === 'beans' ? { pal: 'white', amount: 0.3, size: 0.07 } : undefined });
    F.contact(0, z, o.w * 0.52, gap * 0.4, 0.012);
  }
}

/** A plant as data (kit.json's "grow"): which recipe, and its options. */
export type Recipe = ({ kind: 'bush' } & BushOpt) | ({ kind: 'bed' } & BedOpt) | ({ kind: 'cone' } & ConeOpt) | ({ kind: 'cascade' } & CascadeOpt) | ({ kind: 'tree' } & TreeOpt)
  | ({ kind: 'pine' } & WoodTreeOpt) | ({ kind: 'oak' } & WoodTreeOpt) | ({ kind: 'patch' } & PatchOpt) | ({ kind: 'field' } & FieldOpt) | ({ kind: 'climb' } & ClimbOpt);
/** Grow a recipe with a seed: a group in metres, its foot at the origin (a cascade: the wall's top, +z out of its face). */
export function grow(recipe: Recipe, seed: number): THREE.Group {
  const F = new Foliage(rng(seed));
  if (recipe.kind === 'bush') bush(F, recipe); else if (recipe.kind === 'bed') bed(F, recipe); else if (recipe.kind === 'cone') cone(F, recipe);
  else if (recipe.kind === 'cascade') cascade(F, recipe); else if (recipe.kind === 'tree') tree(F, recipe);
  else if (recipe.kind === 'pine') pine(F, recipe); else if (recipe.kind === 'oak') oak(F, recipe);
  else if (recipe.kind === 'patch') patch(F, recipe); else if (recipe.kind === 'field') field(F, recipe); else if (recipe.kind === 'climb') climb(F, recipe);
  return F.build();
}

/** A soft dark patch on the ground, r (m) wide each way from the origin: the shade under a tree; earth: on a wood's floor. */
export function groundShade(r: number, earth = false): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), earth ? (earthMat ??= contactMaterial(true)) : (contactMat ??= contactMaterial()));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = SHADE_ORDER;
  return m;
}
