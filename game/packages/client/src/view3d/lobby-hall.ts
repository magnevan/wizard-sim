/**
 * The hall the lobby stands in (lobby.ts): its walls and arches, the beams left of its roof, the lamps, and what is laid in its floor.
 * Everything is built of the game's own building stone, timber and slate (world/building), in sim u, the floor at 0 and z up.
 * why: design/2027-01-01-a-lobby-with-doors-to-the-fights
 */
import * as THREE from 'three';
import { dice } from '../world/building/dress';
import { ironLantern, lanternIron } from '../world/kit-lights';
import type { Masonry, Stuff } from './masonry';

/** The hall's floor, sim u: half its width, its far wall (the doors') and its near one. */
export const HALL = { half: 29, far: -16, near: 18 } as const;
/** u: how high the walls stand, and the near one, which would hide the floor; how thick they are; how deep a bay goes in behind its arch; where an arch springs. */
const HIGH = 6.6, NEAR = 0.45, THICK = 1.5, DEEP = 1.9, SPRING = 2.9;
/** The practice floor's corners. */
export const SAND = [14.4, -10.6, 28.85, 15.6] as const;
/** How high the pillars' bowls stand, and what is laid flat lies over the kit's floor; how wide a pillar's foot is, which covers the hole that floor has for it. */
export const BOWL = 2.15, LAID = 0.02, FOOT = 1.12;

const BANNERS = import.meta.glob<string>('../../../../content/generated/textures/banner-*.png', { eager: true, query: '?url', import: 'default' });
/** The cloth on each pier, from the left: the eight runes. */
const CLOTHS = ['water', 'life', 'shield', 'cold', 'star', 'arcane', 'fire', 'earth'];

/** A bay of the far wall: where its arch stands. */
export interface Bay { x: number; half: number; rise: number }

/** The walls with their arches, piers, cornice and beams, what stands on the pillars' feet, and the kerb of the sand. Gives where its lamps hang. */
export function layHall(q: Masonry, bays: readonly Bay[], pillars: readonly { x: number; y: number }[]): { x: number; y: number; up: number; on: 'pier' | 'beam' }[] {
  const { half, far, near } = HALL, lamps: { x: number; y: number; up: number; on: 'pier' | 'beam' }[] = [], rnd = dice('hall'), back = far - DEEP, out = half + THICK;
  // the bays' floor, and the long stones it meets the hall's paving at (that is the kit's: tools/kit/scenes/lobby.scene.json)
  for (const b of bays) {
    q.face('floor', [0, 0, 1], [b.x - b.half, back, LAID], [b.x + b.half, back, LAID], [b.x + b.half, far - 0.3, LAID], [b.x - b.half, far - 0.3, LAID]);
    q.course('trim', 'x', b.x - b.half, b.x + b.half, far - 0.32, far + 0.14, 0, 0.034, 1.5);
  }

  // the far wall: solid piers, and over each bay what is left of it above the arch
  const edge = [-half, ...bays.flatMap((b) => [b.x - b.half, b.x + b.half]), half];
  for (let k = 0; k < edge.length; k += 2) if (edge[k + 1] - edge[k] > 0.01) q.face('wall', [0, 1, 0], [edge[k], far, 0], [edge[k + 1], far, 0], [edge[k + 1], far, HIGH], [edge[k], far, HIGH]);
  for (const b of bays) {
    const x0 = b.x - b.half, x1 = b.x + b.half, n = 20, at = (k: number): [number, number] => [b.x - Math.cos((k / n) * Math.PI) * b.half, SPRING + Math.sin((k / n) * Math.PI) * b.rise], crown = SPRING + b.rise;
    for (let k = 0; k < n; k++) {
      const [p, pz] = at(k), [r, rz] = at(k + 1), a = ((k + 0.5) / n) * Math.PI;
      q.face('wall', [0, 1, 0], [p, far, pz], [r, far, rz], [r, far, HIGH], [p, far, HIGH]);
      q.face('shade', [Math.cos(a), 0, -Math.sin(a)], [p, far, pz], [r, far, rz], [r, back, rz], [p, back, pz]);
    }
    q.face('shade', [0, 1, 0], [x0, back, 0], [x1, back, 0], [x1, back, crown], [x0, back, crown]);
    for (const [x, o] of [[x0, 1], [x1, -1]]) q.face('shade', [o, 0, 0], [x, back, 0], [x, far, 0], [x, far, SPRING], [x, back, SPRING]);
    q.arch('trim', b.x, SPRING, b.half, b.rise, 0.5, far, 0.16, b.half > 4 ? 19 : 13);
  }
  // a pilaster on each pier, with a foot, a head where the arches spring from, and a lamp over the cloth
  const piers = [-half + 0.55, ...bays.slice(1).map((b, k) => (bays[k].x + bays[k].half + b.x - b.half) / 2), half - 0.55];
  piers.forEach((x, k) => {
    const end = k === 0 || k === piers.length - 1, w = end ? 0.55 : 0.78;
    q.box('trim', x - w - 0.14, x + w + 0.14, far, far + 0.5, 0, 0.5); q.box('wall', x - w, x + w, far, far + 0.3, 0.5, HIGH - 0.5); q.box('trim', x - w - 0.12, x + w + 0.12, far, far + 0.46, HIGH - 0.5, HIGH);
    q.box('trim', x - 0.38, x + 0.38, far + 0.3, far + 0.95, 4.02, 4.22); q.box('trim', x - 0.26, x + 0.26, far + 0.3, far + 0.66, 3.74, 4.02);
    lamps.push({ x, y: far + 0.64, up: 4.24, on: 'pier' });
  });
  // the cornice, all the way round: a band, blocks under a lip, and the walls' tops behind it
  const teeth = (along: 'x' | 'y', from: number, to: number, s0: number, s1: number): void => { const n = Math.round((to - from) / 0.9); for (let k = 0; k < n; k++) { const c = from + ((k + 0.5) / n) * (to - from); if (along === 'x') q.box('trim', c - 0.2, c + 0.2, s0, s1, HIGH, HIGH + 0.26); else q.box('trim', s0, s1, c - 0.2, c + 0.2, HIGH, HIGH + 0.26); } };
  const lip0 = HIGH + 0.26, lip1 = HIGH + 0.62;
  teeth('x', -half + 0.6, half - 0.6, far, far + 0.5); q.course('trim', 'x', -half, half, far - THICK, far + 0.72, lip0, lip1, 2.4); q.course('wall', 'x', -half, half, far - THICK - 0.2, far + 0.3, lip1, lip1 + 0.34, 2.4);
  for (const s of [-1, 1]) {
    const to = (u: number): [number, number] => (s < 0 ? [-half - THICK, -half + u] : [half - u, half + THICK]);
    q.face('wall', [-s, 0, 0], [s * half, far, 0], [s * half, near, 0], [s * half, near, HIGH], [s * half, far, HIGH]);
    const [f0, f1] = s < 0 ? [-half, -half + 0.2] : [half - 0.2, half]; q.course('trim', 'y', far + 0.3, near, f0, f1, 0, 0.5, 2.2);
    teeth('y', far + 0.9, near, ...(s < 0 ? [-half, -half + 0.5] : [half - 0.5, half]) as [number, number]);
    q.course('trim', 'y', far - THICK, near + THICK, ...to(0.72), lip0, lip1, 2.4); q.course('wall', 'y', far - THICK - 0.2, near + THICK - 0.2, ...to(0.3), lip1, lip1 + 0.34, 2.4);
    // where the wall is cut off at the near corner: a pier of dressed stone
    const [c0, c1] = s < 0 ? [-half - THICK - 0.12, -half + 0.35] : [half - 0.35, half + THICK + 0.12];
    q.box('trim', c0 - 0.14, c1 + 0.14, near - 0.14, near + THICK + 0.26, 0, 0.7); q.box('wall', c0, c1, near, near + THICK + 0.12, 0.7, HIGH); q.box('trim', c0 - 0.14, c1 + 0.14, near - 0.14, near + THICK + 0.26, lip1 + 0.34, lip1 + 0.8);
    q.box('wall', c0, c1, near, near + THICK + 0.12, HIGH, lip1 + 0.34);
    // the roof's tie beams, sawn off over the wall, each on its brace and a stone; a lamp hangs from every other one
    for (let k = 0; k < 6; k++) {
      const y = far + 6.6 + k * 5, x = (u: number): number => s * (half - u);
      q.box('trim', Math.min(x(0), x(0.62)), Math.max(x(0), x(0.62)), y - 0.4, y + 0.4, 3.5, 3.95); q.box('wall', Math.min(x(0), x(0.28)), Math.max(x(0), x(0.28)), y - 0.55, y + 0.55, 0.5, 3.5);
      q.timber([x(0.3), y, 3.95], [x(0.3), y, HIGH - 0.1], 0.42, 0.42, [0, 1, 0], '#8a5e40', rnd); q.timber([x(0.45), y, 4.3], [x(1.3), y, HIGH - 0.35], 0.34, 0.34, [0, 1, 0], '#8a5e40', rnd); q.timber([x(-0.9), y, HIGH + 0.1], [x(2), y, HIGH + 0.1], 0.56, 0.62, [0, 0, 1], '#9a6c48', rnd);
      if (k % 2) lamps.push({ x: x(1.5), y, up: 4.55, on: 'beam' });
    }
  }
  // the near wall, low, with a coping of long stones
  q.face('wall', [0, 1, 0], [-half, near + THICK, -2], [half, near + THICK, -2], [half, near + THICK, NEAR], [-half, near + THICK, NEAR]); q.face('wall', [0, -1, 0], [-half, near, 0], [half, near, 0], [half, near, NEAR], [-half, near, NEAR]);
  q.course('cope', 'x', -half + 0.5, half - 0.5, near - 0.14, near + THICK + 0.2, NEAR, NEAR + 0.25, 2.3);

  // the roofs of the aisles outside, falling away into the dark
  const falls = 12, drop = 6.5;
  q.face('slate', [0, 0.5, 1], [-out, near + THICK, 0.1], [out, near + THICK, 0.1], [out, near + THICK + falls, 0.1 - drop], [-out, near + THICK + falls, 0.1 - drop]);
  q.face('slate', [0, -0.5, 1], [-out - falls, far - THICK - falls, HIGH - drop], [out + falls, far - THICK - falls, HIGH - drop], [out, far - THICK, HIGH], [-out, far - THICK, HIGH]);
  for (const s of [-1, 1]) {
    q.face('slate', [s * 0.5, 0, 1], [s * out, far - THICK, HIGH], [s * out, near + THICK, HIGH], [s * (out + falls), near + THICK, HIGH - drop], [s * (out + falls), far - THICK - falls, HIGH - drop]);
    q.face('wall', [0, 1, 0], [s * out, near + THICK, HIGH - 0.1], [s * (out + falls), near + THICK, HIGH - drop - 0.1], [s * (out + falls), near + THICK, -8], [s * out, near + THICK, -8]);
    q.timber([s * out, near + THICK + 0.1, HIGH + 0.05], [s * (out + falls), near + THICK + 0.1, HIGH - drop + 0.05], 0.3, 0.5, [0, 0, 1], '#8a5e40', rnd);
  }

  // the pillars' feet: a stepped foot, an eight-sided shaft and a head for the bowl
  const eight = (of: Stuff, x: number, y: number, r0: number, r1: number, z0: number, z1: number): void => {
    const c = (r: number, k: number): [number, number] => [x + r * Math.cos(((k + 0.5) / 8) * 2 * Math.PI), y + r * Math.sin(((k + 0.5) / 8) * 2 * Math.PI)];
    for (let k = 0; k < 8; k++) { const a = ((k + 1) / 8) * 2 * Math.PI; q.face(of, [Math.cos(a), Math.sin(a), (r0 - r1) / (z1 - z0)], [...c(r0, k), z0], [...c(r0, k + 1), z0], [...c(r1, k + 1), z1], [...c(r1, k), z1]); }
    q.face(of, [0, 0, 1], ...Array.from({ length: 8 }, (_, k): [number, number, number] => [...c(r1, k), z1]));
  };
  for (const p of pillars) {
    eight('trim', p.x, p.y, FOOT, FOOT - 0.03, 0, 0.2); eight('trim', p.x, p.y, 0.8, 0.74, 0.2, 0.36); eight('wall', p.x, p.y, 0.62, 0.56, 0.36, 1.3); eight('trim', p.x, p.y, 0.58, 0.86, 1.3, 1.46); eight('trim', p.x, p.y, 0.86, 0.86, 1.46, 1.62);
  }

  // the sand's kerb: on three sides, for it runs to the wall
  const [x0, y0, x1, y1] = SAND, kerb = 0.42;
  for (const y of [y0 - kerb, y1]) q.course('trim', 'x', x0 - kerb, x1 + 0.1, y, y + kerb, 0, 0.2, 1.7);
  q.course('trim', 'y', y0, y1, x0 - kerb, x0, 0, 0.2, 1.7);
  return lamps;
}

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d')!]; };
const painted = (c: HTMLCanvasElement): THREE.CanvasTexture => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const roll = (seed: number): (() => number) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
/** Grain over a whole picture: flecks a little lighter and darker than what is under them. */
function grain(g: CanvasRenderingContext2D, n: number, r: number, by: number, rnd: () => number): void {
  const { width: w, height: h } = g.canvas;
  for (let k = 0; k < n; k++) { const a = r * (0.3 + rnd()); g.fillStyle = rnd() < 0.5 ? `rgba(255,240,215,${by * rnd()})` : `rgba(20,10,20,${by * rnd()})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, a, a * (0.3 + 0.5 * rnd()), rnd() * 3.1, 0, 7); g.fill(); }
}

/** Woven cloth `w` by `d` u: its field, two borders and a fringe at its ends. */
export function clothPicture(w: number, d: number, field: string, band: string, mark: (g: CanvasRenderingContext2D, px: number) => void): THREE.CanvasTexture {
  const px = Math.min(96, 1400 / Math.max(w, d)), [c, g] = canvas(w * px, d * px), rnd = roll(Math.round(w * 97 + d)), W = c.width, H = c.height, f = 0.16 * px;
  g.fillStyle = '#7d5f36'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += px * 0.07) for (const y of [0, H - f]) { g.fillStyle = rnd() < 0.5 ? '#e6cf9c' : '#c8a868'; g.fillRect(x, y, px * 0.045, f); }
  g.fillStyle = field; g.fillRect(0, f, W, H - 2 * f);
  const frame = (at: number, wide: number, col: string): void => { g.strokeStyle = col; g.lineWidth = wide * px; g.strokeRect(at * px, f + at * px, W - 2 * at * px, H - 2 * f - 2 * at * px); };
  frame(0.07, 0.14, band); frame(0.3, 0.05, band); frame(0.19, 0.06, 'rgba(0,0,0,0.25)');
  g.save(); g.beginPath(); g.rect(0, f, W, H - 2 * f); g.clip(); mark(g, px);
  // the weave, and wear down its middle where everybody walks
  for (let y = f; y < H - f; y += 3) { g.fillStyle = `rgba(0,0,0,${0.05 + 0.07 * rnd()})`; g.fillRect(0, y, W, 1.3); }
  for (let x = 0; x < W; x += 3) { g.fillStyle = `rgba(255,255,255,${0.03 * rnd()})`; g.fillRect(x, 0, 1.3, H); }
  grain(g, 500, px * 0.22, 0.06, rnd); g.restore();
  return painted(c);
}

/** Raked and trodden sand in its kerb, scuffed round each dummy, with straw lying about. */
export function sandPicture(dummies: readonly { x: number; y: number }[]): THREE.CanvasTexture {
  const [x0, y0, x1, y1] = SAND, px = 44, [c, g] = canvas((x1 - x0) * px, (y1 - y0) * px), rnd = roll(5), W = c.width, H = c.height;
  g.fillStyle = '#a97f54'; g.fillRect(0, 0, W, H);
  g.filter = 'blur(14px)'; grain(g, 420, px * 1.5, 0.035, rnd); g.filter = 'blur(1.6px)';
  // the rake's strokes, lying one over another
  for (let k = 0; k < 30; k++) {
    const x = rnd() * W, y = rnd() * H, a = (rnd() - 0.5) * 0.7 + (k % 3 ? 0 : 1.3), long = px * (2 + 3 * rnd()), bend = (rnd() - 0.5) * 60;
    g.save(); g.translate(x, y); g.rotate(a);
    for (let t = -4; t <= 4; t++) for (const [o, col] of [[0, 'rgba(70,40,22,0.07)'], [2.2, 'rgba(255,224,170,0.06)']] as const) { g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-long, t * 8 + o); g.quadraticCurveTo(0, t * 8 + bend + o, long, t * 8 + o); g.stroke(); }
    g.restore();
  }
  g.filter = 'none';
  for (const d of dummies) {
    const x = (d.x - x0) * px, y = (d.y - y0) * px, r = g.createRadialGradient(x, y, 0, x, y, px * 1.6);
    r.addColorStop(0, 'rgba(84,54,34,0.55)'); r.addColorStop(0.55, 'rgba(110,74,46,0.32)'); r.addColorStop(1, 'rgba(110,74,46,0)'); g.fillStyle = r; g.fillRect(x - px * 2, y - px * 2, px * 4, px * 4);
    for (let k = 0; k < 26; k++) { const a = rnd() * 6.3, q = px * (0.5 + 1.5 * rnd()), b = rnd() * 3.1, l = 5 + 8 * rnd(); g.strokeStyle = rnd() < 0.5 ? '#dcb868' : '#b98d42'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); g.lineTo(x + Math.cos(a) * q + Math.cos(b) * l, y + Math.sin(a) * q + Math.sin(b) * l); g.stroke(); }
  }
  // feet
  g.filter = 'blur(1.4px)';
  for (let k = 0; k < 130; k++) { const x = rnd() * W, y = rnd() * H, a = rnd() * 6.3; for (const s of [-1, 1]) { g.save(); g.translate(x + s * 7, y + s * 9); g.rotate(a); g.fillStyle = 'rgba(74,44,24,0.22)'; g.beginPath(); g.ellipse(0, 0, 5, 8.5, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,226,176,0.16)'; g.beginPath(); g.ellipse(1.6, 1.8, 5, 8.5, 0, 0, 7); g.fill(); g.restore(); } }
  g.filter = 'none';
  grain(g, 9000, 1.7, 0.22, rnd);
  // the kerb's shade
  for (const [a, b, e, f] of [[0, 0, 0, px], [0, H, 0, H - px * 0.7], [0, 0, px * 0.8, 0], [W, 0, W - px * 0.8, 0]]) { const s = g.createLinearGradient(a, b, e, f); s.addColorStop(0, 'rgba(40,20,24,0.5)'); s.addColorStop(1, 'rgba(40,20,24,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
  return painted(c);
}

/** The dark that lies along the walls and round what stands on the floor, over the whole hall. */
export function shadePicture(round: readonly { x: number; y: number; r: number }[]): THREE.CanvasTexture {
  const px = 10, top = HALL.far - DEEP, [c, g] = canvas(HALL.half * 2 * px, (HALL.near - top) * px), W = c.width, H = c.height;
  // (and a little of it everywhere: the paving is the daylight courts')
  g.fillStyle = 'rgba(52,30,62,0.3)'; g.fillRect(0, 0, W, H);
  const side = (a: number, b: number, e: number, f: number, by: number): void => { const s = g.createLinearGradient(a * px, b * px, e * px, f * px); s.addColorStop(0, `rgba(34,20,44,${by})`); s.addColorStop(0.4, `rgba(34,20,44,${by * 0.38})`); s.addColorStop(1, 'rgba(34,20,44,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); };
  side(0, 0, 0, 6.5, 0.85); side(0, H / px, 0, H / px - 2.6, 0.5); side(0, 0, 3.6, 0, 0.62); side(W / px, 0, W / px - 3.6, 0, 0.62);
  for (const p of round) { const x = (p.x + HALL.half) * px, y = (p.y - top) * px, r = g.createRadialGradient(x, y, p.r * 0.55 * px, x, y, p.r * 1.45 * px); r.addColorStop(0, 'rgba(34,20,44,0.62)'); r.addColorStop(1, 'rgba(34,20,44,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H); }
  return painted(c);
}
/** Where that picture lies: its middle (y) and its depth, u. */
export const SHADED = { y: (HALL.far - DEEP + HALL.near) / 2, deep: HALL.near - HALL.far + DEEP } as const;

/** The cloths on the piers and the lamps, each lamp on its bracket or its chain. */
export function hangings(group: THREE.Group, lamps: ReturnType<typeof layHall>): void {
  const chain = new THREE.CylinderGeometry(0.035, 0.035, 1, 6), iron = lanternIron(), loads = new THREE.TextureLoader();
  let k = 0;
  for (const l of lamps) {
    const g = new THREE.Group(); g.position.set(l.x, l.up, l.y); ironLantern(g, 0); group.add(g);
    if (l.on === 'beam') { const c = new THREE.Mesh(chain, iron); c.scale.y = HIGH - 0.2 - l.up - 1.2; c.position.y = 1.2 + c.scale.y / 2; g.add(c); continue; }
    const cloth = CLOTHS[k++], url = Object.entries(BANNERS).find(([at]) => at.endsWith(`/banner-${cloth}.png`))?.[1];
    if (!url) continue;
    const t = loads.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.78), new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.14 }));
    m.position.set(l.x, 2.32, HALL.far + 0.38); m.castShadow = m.receiveShadow = true; group.add(m);
  }
  group.traverse((o) => { o.raycast = () => {}; });
}
