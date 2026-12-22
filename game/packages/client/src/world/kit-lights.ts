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
/** Each pane's light: a candle's bright core in the middle, warm amber toward the frame. */
const paneTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 38, 2, 32, 34, 40);
  g.addColorStop(0, '#fff6d8'); g.addColorStop(0.35, '#ffc866'); g.addColorStop(1, '#c8641c');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
/** The lantern's glass: lit from inside, bright enough to read in full sun. */
const GLASS = new THREE.MeshStandardMaterial({ color: 0x2a1a0c, emissive: 0xffffff, emissiveMap: paneTex, emissiveIntensity: 1.0, roughness: 0.3 });

/**
 * The glass of the road out of the infirmary, one material a lamp (from the well outward, k from 0): their lanterns are
 * dark until the road up opens (view3d/road-out.ts). why: code/2026-12-22-road-lamps
 */
export const ROAD_GLASS = [0, 1, 2, 3, 4, 5, 6].map(() => GLASS.clone());
/** Each road lamp's soft halo (a sprite, no light), so a lamp coming on reads from far off in daylight. */
export const ROAD_HALO = ROAD_GLASS.map(() => new THREE.SpriteMaterial({ map: glowTex, color: 0xffb45a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, visible: false }));
/** u: a road halo's width, and how far under its lantern's finial it sits. */
const HALO_U = 3.6, HALO_DOWN = 0.9;
/** A road lamp's place in that order (a and b either side of the road where it leaves the well, c on the way, 1 to 4 along it) by its piece's id in the compiled scene, or undefined for any other piece. */
export const roadLamp = (src: string | undefined): number | undefined => {
  const n = src?.match(/(?:^|\.)road-lamp-([abc1-4])$/);
  return n ? 'abc1234'.indexOf(n[1]) : undefined;
};

/** The lantern's iron and lit glass as materials of their own (a building's lamps: building/place.ts buildingMats). */
export const lanternIron = (): THREE.MeshStandardMaterial => IRON.clone();
export const lanternGlass = (): THREE.MeshStandardMaterial => GLASS.clone();
/**
 * The warm light a lantern throws on the wall behind it: the soft round glow added over the stone, no depth written, no
 * shadow (userData.noShadow: building/mesh.ts and place.ts leave its mesh out of the shadow map).
 */
export const lanternGlow = (): THREE.MeshBasicMaterial => {
  const m = new THREE.MeshBasicMaterial({ color: 0xff9a3c, map: glowTex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  m.userData.noShadow = true;
  return m;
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

/** Down the crystal's length: deep blue at its points, a pale glassy core through its middle. */
const coreTex = canvasTex(64, 4, (x) => {
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#0c2c96'); g.addColorStop(0.42, '#3f9cff'); g.addColorStop(0.55, '#7fd0ff'); g.addColorStop(0.68, '#3f9cff'); g.addColorStop(1, '#0c2c96');
  x.fillStyle = g; x.fillRect(0, 0, 4, 64);
});
/** A four-pointed glint (the sparkle on one facet). */
const glintTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 6);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(255,255,255,0.9)';
  x.beginPath(); x.moveTo(32, 0); x.lineTo(34, 30); x.lineTo(64, 32); x.lineTo(34, 34); x.lineTo(32, 64); x.lineTo(30, 34); x.lineTo(0, 32); x.lineTo(30, 30); x.closePath(); x.fill();
});
/** The well's crystal, its halo and its glint: their brightness follows the well (view3d/battery.ts, setWellLight). */
export const CRYSTAL = new THREE.MeshStandardMaterial({ color: 0x2a6cff, emissive: 0xffffff, emissiveMap: coreTex, emissiveIntensity: 0.75, roughness: 0.08, metalness: 0.35, flatShading: true });
export const CRYSTAL_HALO = new THREE.SpriteMaterial({ map: glowTex, color: 0x3fa8ff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
const GLINT = new THREE.SpriteMaterial({ map: glintTex, color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
/** The crystal's light at a well level from 0 (dry) to 1 (flowing); called with 1 when no battery is in play. */
export function setWellLight(level: number): void {
  CRYSTAL.emissiveIntensity = 0.08 + 0.67 * level; CRYSTAL_HALO.opacity = 0.35 * level; GLINT.opacity = 0.9 * level;
}
/** On top of a level, a pulse k from 0 to 1: the crystal and its halo flare, to show what to walk to. */
export function pulseWellLight(level: number, k: number): void {
  setWellLight(level);
  CRYSTAL.emissiveIntensity += 1.4 * k; CRYSTAL_HALO.opacity += 0.75 * k; GLINT.opacity = Math.max(GLINT.opacity, k);
}

/**
 * The crystal's profile (radius, height) as shares of the well model's width and height (battery-well.glb, 3.5 by
 * 3.34 units: its grey spike rises from 0.42 to 1.0 of the height, at most 0.5 units round at 0.66 to 0.78): a
 * six-sided column whose flat faces (0.87 of a ring's radius) stand just outside the spike, its foot down in the cradle's claws.
 */
const PROFILE: [number, number][] = [[0.12, 0.44], [0.168, 0.6], [0.178, 0.78], [0.16, 0.89], [0, 1.12]];
/**
 * The well's crystal over its model's grey spike, added to the set piece's group g, with a soft round halo and a glint
 * on one facet. y0 and h: the model's foot and height in g's space, w: its width.
 */
export function wellCrystal(g: THREE.Group, y0: number, h: number, w: number): void {
  const c = new THREE.Group();
  const geo = new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r * w, y0 + y * h)), 6);
  const m = new THREE.Mesh(geo, CRYSTAL); m.castShadow = true; c.add(m);
  if (glowTex) {
    c.add(halo(CRYSTAL_HALO, 0.55 * h, y0 + 0.8 * h));
    const s = halo(GLINT, 0.12 * h, y0 + 0.86 * h); s.position.x = 0.11 * w; s.position.z = 0.06 * w; c.add(s);
  }
  c.name = 'well-crystal';
  g.add(c);
}
