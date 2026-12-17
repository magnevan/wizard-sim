/**
 * Lit pieces seen by day: a street lamp's iron lantern with warm glass, and the battery well's crystal. Built in code
 * so the glow sits where the eye expects it (the made lantern models' glass is painted into one atlas with their gilt,
 * and the well's crystal is grey in its model's texture). Shared geometry and stock materials, so the batcher draws
 * every lantern in one call per material (view3d/kit-batch.ts). why: code/2026-12-17-lit-lanterns
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** u per metre (kit-render.ts M; repeated here so this module has no import cycle with it). */
const UM = 1 / 0.6;

const IRON = new THREE.MeshStandardMaterial({ color: 0x24211f, roughness: 0.5, metalness: 0.6 });
const GILT = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.85 });
/** The lantern's glass: a candle's warm light behind it, bright enough to read lit in full sun. */
const GLASS = new THREE.MeshStandardMaterial({ color: 0xffb860, emissive: 0xff8a28, emissiveIntensity: 1.0, roughness: 0.3 });

/**
 * The iron lantern's measures (m): the glass's width and height, the frame's bars, the cap's overhang and height. The
 * whole lantern is about a fifth of the lamp's height, as the repaints draw it (astra/2026-12-17c/B-11-pair.jpg).
 */
export const LANTERN = { glass: 0.3, tall: 0.4, bar: 0.04, base: 0.07, cap: 0.42, capTall: 0.2 };

const unitBox = new THREE.BoxGeometry(1, 1, 1);
/** A four-sided pyramid of unit base and height, its sides square to the box's. */
const roof = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
const knob = new THREE.SphereGeometry(0.5, 10, 8);

type Parts = Record<'iron' | 'glass' | 'gilt', THREE.BufferGeometry[]>;
function part(into: THREE.BufferGeometry[], geo: THREE.BufferGeometry, sx: number, sy: number, sz: number, x: number, y: number, z: number) {
  into.push(geo.clone().scale(sx, sy, sz).translate(x, y, z));
}
/** The lantern's parts merged into one geometry per material, from its foot (built once: three meshes a lamp). */
let lanternGeo: Record<keyof Parts, THREE.BufferGeometry> | null = null;
function lanternGeometry(): Record<keyof Parts, THREE.BufferGeometry> {
  if (lanternGeo) return lanternGeo;
  const L = LANTERN, w = L.glass * UM, h = L.tall * UM, b = L.bar * UM, base = L.base * UM, P: Parts = { iron: [], glass: [], gilt: [] };
  // a stepped collar sunk over the post's top, so lantern and post read as one casting, and a gilt band under the glass
  part(P.iron, unitBox, w * 0.45, base * 1.4, w * 0.45, 0, -base * 0.2, 0);
  part(P.iron, unitBox, w * 0.75, base * 0.5, w * 0.75, 0, base * 0.35, 0);
  part(P.gilt, unitBox, w + b * 2, base * 0.45, w + b * 2, 0, base * 0.8, 0);            // the floor plate
  const gy = base + h / 2;
  part(P.glass, unitBox, w, h, w, 0, gy, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(P.iron, unitBox, b, h, b, sx * w / 2, gy, sz * w / 2);
  const top = base + h, c = L.cap * UM;
  part(P.iron, unitBox, c, b, c, 0, top + b / 2, 0);                                       // the brim
  part(P.iron, roof, c * 0.9, L.capTall * UM, c * 0.9, 0, top + b, 0);                     // the cap
  part(P.gilt, knob, b * 2.2, b * 2.2, b * 2.2, 0, top + b + L.capTall * UM + b * 0.6, 0);
  const one = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => g.index ? g.toNonIndexed() : g).map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }))!;
  lanternGeo = { iron: one(P.iron), glass: one(P.glass), gilt: one(P.gilt) };
  return lanternGeo;
}

/**
 * A street lamp's lantern standing on its post's top at y0 (u, the group's own space): an iron base, four corner bars
 * round lit glass, a pyramid cap with a brim, and a gilt knob.
 */
export function ironLantern(g: THREE.Group, y0: number): void {
  const G = lanternGeometry();
  for (const [k, m] of [['iron', IRON], ['glass', GLASS], ['gilt', GILT]] as const) {
    const o = new THREE.Mesh(G[k], m);
    o.position.y = y0; o.castShadow = k !== 'glass'; o.receiveShadow = true;   // (the glass casts none: it is lit)
    g.add(o);
  }
}

/** The battery well's crystal and its halo: their brightness follows the well (view3d/battery.ts wellLight). */
export const CRYSTAL = new THREE.MeshStandardMaterial({ color: 0x2f9cff, emissive: 0x1a6cff, emissiveIntensity: 0.8, roughness: 0.15, metalness: 0.0, flatShading: true });
let haloTex: THREE.Texture | null = null;
function haloTexture(): THREE.Texture {
  if (haloTex) return haloTex;
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d')!, gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}
export const CRYSTAL_HALO = new THREE.SpriteMaterial({ color: 0x3fa8ff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });

/**
 * The well's crystal over its model's grey spike (battery-well.glb: the spike rises from 0.42 to 1.0 of the model's
 * height and is at most 0.5 of its 3.5-wide units round, at 0.66 of its height), added to the set piece's group g: a
 * long six-sided bipyramid whose waist covers the spike, and a soft halo round it. y0 and h: the model's foot and
 * height in g's space, w: its width.
 */
export function wellCrystal(g: THREE.Group, y0: number, h: number, w: number): void {
  if (!CRYSTAL_HALO.map) CRYSTAL_HALO.map = haloTexture();
  // the lower point reaches down into the cradle's claws (to 0.45 of the height), so no grey shows under it
  const c = new THREE.Group(), k = w / 3.5, r = 0.72 * k, half = 1.2 * (h / 3.34), waist = y0 + 0.75 * h, low = waist - (y0 + 0.45 * h);
  const up = new THREE.Mesh(new THREE.CylinderGeometry(0, r, half, 6), CRYSTAL), down = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.5, low, 6), CRYSTAL);
  up.position.y = waist + half / 2; down.position.y = waist - low / 2;
  up.castShadow = down.castShadow = true;
  const halo = new THREE.Sprite(CRYSTAL_HALO);
  halo.scale.setScalar(half * 3.2); halo.position.y = waist + half * 0.2; halo.renderOrder = 2;
  halo.raycast = () => {};   // light, not a thing: the cursor, the ground's height and the fades look through it
  c.add(up, down, halo); c.name = 'well-crystal';
  g.add(c);
}
