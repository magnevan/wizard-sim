/**
 * A street lamp's iron lantern with warm glass, lit by day too. Built in code so the glow sits where the eye expects it
 * (the made lantern models' glass is painted into one atlas with their gilt). Shared geometry and stock materials, so
 * the batcher draws every lantern in one call per material (view3d/kit-batch.ts). why: code/2026-12-17-lit-lanterns
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** u per metre (kit-render.ts M; repeated here so this module has no import cycle with it). */
const UM = 1 / 0.6;

const IRON = new THREE.MeshStandardMaterial({ color: 0x24211f, roughness: 0.5, metalness: 0.6 });
const GILT = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.85 });

/** A canvas texture drawn once (null where there is no DOM: a Node test builds no lights' pictures). */
export function canvasTex(n: number, w: number, draw: (x: CanvasRenderingContext2D) => void): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = n;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** A soft round glow, white at its centre (halos: their material's colour tints it). */
const glowTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
/** That soft round glow as a picture, for others' puffs and halos. */
export const softDisc = (): THREE.Texture | null => glowTex;
const puffTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.8)'); g.addColorStop(0.75, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
/** A fuller one, for what hides what is behind it: dust, or light seen over sunlit snow. */
export const softPuff = (): THREE.Texture | null => puffTex;
/** Each pane's light: a candle's bright core in the middle, warm amber toward the frame. */
const paneTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 38, 2, 32, 34, 40);
  g.addColorStop(0, '#fff6d8'); g.addColorStop(0.35, '#ffc866'); g.addColorStop(1, '#c8641c');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
/** The same for a cover drawn over a lamp's glass (view3d/homecoming.ts). */
export const LAMP_PANE = paneTex;
/** The lantern's glass: lit from inside, bright enough to read in full sun. */
const GLASS = new THREE.MeshStandardMaterial({ color: 0x2a1a0c, emissive: 0xffffff, emissiveMap: paneTex, emissiveIntensity: 1.0, roughness: 0.3 });

/**
 * The glass of the road out of the infirmary, one material a lamp (from the well outward, k from 0): their lanterns are
 * dark until the road up opens (view3d/road-out.ts). why: code/2026-12-22-road-lamps
 */
export const INFIRMARY_LAMPS = 6;
/** And after them the west road's, `lamp-west-0` to 4, which go out towards the court (view3d/west-lamps.ts). */
export const ROAD_GLASS = Array.from({ length: INFIRMARY_LAMPS + 5 }, () => GLASS.clone());
/** Each road lamp's soft halo (a sprite, no light), so a lamp coming on reads from far off in daylight. */
export const ROAD_HALO = ROAD_GLASS.map(() => new THREE.SpriteMaterial({ map: glowTex, color: 0xffb45a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, visible: false }));
/** u: a road halo's width, and how far under its lantern's finial it sits. */
const HALO_U = 3.6, HALO_DOWN = 0.9;
/** A road lamp's place in that order (b where the road leaves the well, c on the way, 1 to 4 along it) by its piece's id in the compiled scene, or undefined for any other piece. */
export const roadLamp = (src: string | undefined): number | undefined => {
  const west = src?.match(/(?:^|\.)lamp-west-([0-4])$/);
  if (west) return INFIRMARY_LAMPS + Number(west[1]);
  const n = src?.match(/(?:^|\.)road-lamp-([bc1-4])$/);
  return n ? 'bc1234'.indexOf(n[1]) : undefined;
};

/** How much of the warm light behind a wall's lantern shows, and the one material all of it has in the scene built last. */
const WALL_GLOW = 0.8;
let wallGlow: THREE.MeshBasicMaterial | undefined;
/** `k` times its own strength, for every building's wall lanterns alike (view3d/homecoming.ts). */
export function setWallGlow(k: number): void { if (wallGlow) wallGlow.opacity = WALL_GLOW * k; }

/** The lantern's iron and lit glass as materials of their own (a building's lamps: building/place.ts buildingMats). */
export const lanternIron = (): THREE.MeshStandardMaterial => IRON.clone();
export const lanternGlass = (): THREE.MeshStandardMaterial => GLASS.clone();
/**
 * The warm light a lantern throws on the wall behind it: the soft round glow added over the stone, no depth written, no
 * shadow (userData.noShadow: building/mesh.ts and place.ts leave its mesh out of the shadow map).
 */
export const lanternGlow = (): THREE.MeshBasicMaterial => {
  const m = new THREE.MeshBasicMaterial({ color: 0xff9a3c, map: glowTex, transparent: true, opacity: WALL_GLOW, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  m.userData.noShadow = true;
  return (wallGlow = m);
};

/**
 * The iron lantern's measures (m): the glass's width and height, the frame's bars, the floor plate, the cap's width
 * and height (a tall tapered roof over a flared brim) and the finial's. The whole lantern is about a fifth of the
 * lamp's height, as the repaints draw it (astra/2026-12-17c/B-11-pair.jpg).
 */
export const LANTERN = { glass: 0.3, tall: 0.4, bar: 0.025, base: 0.07, cap: 0.4, capTall: 0.3, finial: 0.14 };

const unitBox = new THREE.BoxGeometry(1, 1, 1);
/** A four-sided pyramid of unit base and height, its sides square to the box's. */
const roof = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
const spike = new THREE.ConeGeometry(0.5, 1, 8, 1).translate(0, 0.5, 0);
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
  part(P.iron, unitBox, w * 0.55, base * 2.0, w * 0.55, 0, -base * 0.5, 0);
  part(P.iron, unitBox, w * 0.75, base * 0.5, w * 0.75, 0, base * 0.35, 0);
  part(P.gilt, unitBox, w + b * 3, base * 0.45, w + b * 3, 0, base * 0.8, 0);
  const gy = base + h / 2;
  part(P.glass, unitBox, w, h, w, 0, gy, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(P.iron, unitBox, b * 1.2, h + base * 0.5, b * 1.2, sx * w / 2, gy - base * 0.2, sz * w / 2);   // corner bars, seated in the plate
  part(P.iron, unitBox, w + b, b * 0.8, w + b, 0, base + h - b * 0.4, 0);                                         // the head band
  const top = base + h, c = L.cap * UM, ct = L.capTall * UM;
  part(P.iron, unitBox, c, b, c, 0, top + b / 2, 0);                                     // the flared brim
  part(P.iron, roof, c * 0.8, ct, c * 0.8, 0, top + b, 0);                                // the tapered roof
  part(P.gilt, knob, b * 2.6, b * 2.6, b * 2.6, 0, top + b + ct * 0.92, 0);
  part(P.gilt, unitBox, b * 1.8, b * 0.6, b * 1.8, 0, top + b + ct * 0.92 + b * 0.9, 0);   // the finial's foot
  part(P.gilt, spike, b * 1.6, L.finial * UM, b * 1.6, 0, top + b + ct * 0.92 + b, 0);    // the finial
  const one = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => {
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    return g;
  }))!;
  lanternGeo = { iron: one(P.iron), glass: one(P.glass), gilt: one(P.gilt) };
  return lanternGeo;
}

/**
 * A street lamp's lantern standing on its post's top at y0 (u, the group's own space): an iron collar, a gilt plate,
 * thin corner bars round glass lit from a bright core, and a tapered roof with a gilt finial. No glow sprite: one a
 * lamp is a node and a draw call each, over the lamps' frame-cost budget; the lit panes carry it.
 */
export function ironLantern(g: THREE.Group, y0: number, road?: number): void {
  const G = lanternGeometry(), glass = road === undefined ? GLASS : ROAD_GLASS[road];
  for (const [k, m] of [['iron', IRON], ['glass', glass], ['gilt', GILT]] as const) {
    const o = new THREE.Mesh(G[k], m);
    o.position.y = y0; o.castShadow = k !== 'glass'; o.receiveShadow = true;   // (the glass casts none: it is lit)
    g.add(o);
  }
}

/** The halo of road lamp `road`, to stand at its lantern's glass (not on its piece: a piece with a sprite can't be parked by the batcher). */
export const roadHalo = (road: number, x: number, top: number, z: number): THREE.Sprite => {
  const s = halo(ROAD_HALO[road], HALO_U, top - HALO_DOWN);
  s.position.x = x; s.position.z = z;
  return s;
};

/** The street lamps' lit panes, all at once (they share one material): off for the armillary's silence. */
export function setStreetLamps(on: boolean): void { GLASS.emissiveIntensity = on ? 1 : 0; }

/** A halo sprite: light, not a thing, so the cursor, the ground's height and the fades look through it. */
function halo(m: THREE.SpriteMaterial, size: number, y: number): THREE.Sprite {
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size); s.position.y = y; s.renderOrder = 2;
  s.raycast = () => {};
  return s;
}

/** Geometry these pieces share between scenes: a scene's disposal must leave it (kit-render.ts disposeKit). */
export function sharedLightGeometry(): THREE.BufferGeometry[] {
  return lanternGeo ? Object.values(lanternGeo) : [];
}
