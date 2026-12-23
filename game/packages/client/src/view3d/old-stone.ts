/**
 * An old ward stone: a worn, mossy slab lying in the ground, with two signs cut in it exactly as on the rune bar (the
 * HUD's own pictures). Lit, the signs glow; dark, they are only cut stone. Whoever stands on it is warded.
 */
import * as THREE from 'three';
import { OLD_STONE } from '@wizard-sim/sim';
import { hudUrl } from '../hud-style';

/** The slab: u wide, deep and up out of the ground (as good as flat: wizards stand on the ground it lies in), u its corners are rounded, and u of its top to a point of the mesh. */
export const SLAB = { ...OLD_STONE, h: 0.07, round: 0.45, step: 0.06 } as const;
/** The signs: u wide, u from the slab's middle to each side, u toward the camera, and u over the stone. */
const SIGN = { size: 1.62, side: 0.92, front: 0.55, up: 0.012 } as const;
const STONE = new THREE.Color(0x6b6860), DARK = new THREE.Color(0x26231e), MOSS = [new THREE.Color(0x2f4a10), new THREE.Color(0x56701c)] as const;

const pictures = new Map<string, THREE.Texture>();
function picture(name: string): THREE.Texture {
  let t = pictures.get(name);
  if (!t) { t = new THREE.TextureLoader().load(hudUrl(name)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; pictures.set(name, t); }
  return t;
}

const hash = (x: number, y: number): number => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), e = (v: number) => v * v * (3 - 2 * v), u = e(x - i), v = e(y - j), mix = (a: number, b: number, k: number) => a + (b - a) * k;
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
/** u from (x, y) in to the slab's edge (less than 0: off it), the edge a little uneven. */
function inside(x: number, y: number): number {
  const a = Math.max(0, Math.abs(x) - SLAB.w / 2 + SLAB.round), b = Math.max(0, Math.abs(y) - SLAB.d / 2 + SLAB.round);
  const out = a || b ? Math.hypot(a, b) : Math.max(Math.abs(x) - SLAB.w / 2, Math.abs(y) - SLAB.d / 2) + SLAB.round;
  return SLAB.round - out - 0.14 * noise(x * 1.6 + 9, y * 1.6 + 4) - 0.05 * noise(x * 5 + 2, y * 5 + 7);
}
/** The cracks: lines across it, bent by noise (a, b: where they cross its edges; how wide). */
const CRACKS = [[[-2.1, -0.9], [-0.6, -1.7], 0.09], [[2.1, -0.35], [0.1, -0.5], 0.075], [[0.1, -0.5], [0.05, 1.7], 0.07], [[0.6, -1.7], [2.1, -0.95], 0.08]] as const;
function crack(x: number, y: number): number {
  let k = 0;
  const qx = x + 0.3 * (noise(x * 2.1 + 3, y * 2.1) - 0.5), qy = y + 0.3 * (noise(x * 2.1, y * 2.1 + 8) - 0.5);
  for (const [[ax, ay], [bx, by], w] of CRACKS) {
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((qx - ax) * dx + (qy - ay) * dy) / (dx * dx + dy * dy)));
    k = Math.max(k, 1 - Math.hypot(qx - ax - t * dx, qy - ay - t * dy) / w);
  }
  return Math.max(0, k);
}

/** The slab's top and its sides, down into the ground, coloured point by point: worn stone, dark cracks, moss from the edges in. */
function slab(): THREE.Mesh {
  const nx = Math.round(SLAB.w / SLAB.step), ny = Math.round(SLAB.d / SLAB.step), g = new THREE.PlaneGeometry(SLAB.w, SLAB.d, nx, ny).rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getZ(i), e = inside(x, y), cut = crack(x, y), grain = noise(x * 6, y * 6) * 0.6 + noise(x * 15, y * 15) * 0.4;
    const rim = 1 - Math.max(0, Math.min(1, (e - 0.02) / 0.16)), lie = 0.012 * noise(x * 0.9 + 20, y * 0.9);
    p.setY(i, e < 0 ? -0.35 : SLAB.h - lie - 0.025 * rim * rim - 0.035 * cut);
    c.copy(STONE).multiplyScalar(0.68 + 0.62 * grain).lerp(DARK, Math.min(0.85, 1.3 * cut + 0.45 * rim));
    // moss: thick at the edges and in the cracks, a few cushions further in, none where feet and signs keep it clean
    const m = Math.max(0, Math.min(1, (noise(x * 1.9 + 31, y * 1.9 + 5) * 0.7 + noise(x * 7 + 1, y * 7) * 0.45 + 0.5 * cut - 0.26 - 0.62 * Math.min(1, Math.max(0, e) / 0.8)) * 4));
    c.lerp(MOSS[0].clone().lerp(MOSS[1], grain), 0.92 * m);
    if (m > 0.4 && e > 0) p.setY(i, p.getY(i) + 0.012 * m * grain);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  m.receiveShadow = true;
  return m;
}

export class OldStone {
  readonly group = new THREE.Group();
  private lit: THREE.MeshBasicMaterial[] = [];

  /** `signs`: the HUD's pictures cut in it, left to right. */
  constructor(signs: readonly [string, string]) {
    this.group.add(slab());
    const flat = new THREE.PlaneGeometry(SIGN.size, SIGN.size).rotateX(-Math.PI / 2);
    signs.forEach((name, n) => {
      const map = picture(name), x = n ? SIGN.side : -SIGN.side;
      // cut into the stone: its shape in shadow, a little larger than the light in it
      const cut = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false }));
      const glow = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
      const light = new THREE.Mesh(flat, glow);
      cut.scale.setScalar(1.07);
      cut.position.set(x, SLAB.h + SIGN.up, SIGN.front); light.position.set(x, SLAB.h + 2 * SIGN.up, SIGN.front);
      cut.renderOrder = 1; light.renderOrder = 2;
      this.lit.push(glow);
      this.group.add(cut, light);
    });
  }

  /** `k`: how lit the signs are, 0 (dark) to 1. */
  sync(k: number, t: number): void {
    for (const m of this.lit) { m.visible = k > 0.01; m.opacity = k; m.color.setScalar(1.15 + 0.2 * Math.sin(t * 1.9)); }
  }
}
