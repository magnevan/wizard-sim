/**
 * The lobby of the fights (sim lobby.ts): its walls, vaulted bays and lamps, the seven doors with the place seen through each, their signs and
 * steps, and what lies on the floor. The furniture is the kit's (tools/kit/scenes/lobby.scene.json). It lies in the group in sim u, y up.
 * why: design/2027-01-01-a-lobby-with-doors-to-the-fights
 */
import * as THREE from 'three';
import { CELL, LOBBY_DOORS, MAX_SEATS, awaited, doorAt, doorOpening, fightBehind, onStep, stepAt, type Challenge, type World } from '@wizard-sim/sim';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tag } from '../census';
import { howItBegins, seenThrough, type Seen } from '../fight-doors';
import { CUT, GLOW, PILLAR, Quads, flame, layWalls } from './indoor-walls';

const PLACES = import.meta.glob<string>('../../../../content/assets/fight-doors/*.webp', { eager: true, query: '?url', import: 'default' });
const placeUrl = (s: Seen): string => Object.entries(PLACES).find(([at]) => at.endsWith(`/${s}.webp`))![1];

/** u: how high the far wall stands, a bay's arch springs, and how far its band stands out of the wall. */
const WALL = 4.8, SPRING = 2.5, BAND = 0.4;
const STONE = 0xb39a80, TRIM = 0xcdb898, NAVY = 0x2a3272, GOLD = 0xe0ac48, WOOD = 0x6e4426, PIER = 0xa48f7c, SEAM = 0x7f6c5d, SHUT = 0x3c3230;
/** The opening of a door, u wide and high, the great one's first; and the light each place throws. */
const HOLE = [{ w: 3.6, h: 3.5 }, { w: 2.6, h: 2.8 }] as const;
const SHINE: Readonly<Record<Seen, number>> = { road: 0xffb648, bows: 0x8fd0ff, dead: 0xa47cff, brutes: 0xff7448, rule: 0x4fe0c4 };
/** The middle of the star on the floor and the corners of the practice floor, sim u. */
const STAR = { x: 0, y: -2.9, r: 4.1 }, FLOOR = [14.4, -11, 28.6, 15.6] as const;

const PORTAL = {
  vertex: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  // the place, a little astir, brighter at its edge and as the door opens
  fragment: `uniform sampler2D uPlace; uniform float uT, uOpen, uOn; uniform vec3 uShine; varying vec2 vUv;
void main() {
  vec2 q = vUv; float edge = min(min(q.x, 1. - q.x), 1. - q.y);
  q += .006 * vec2(sin(q.y * 11. + uT * 1.1), cos(q.x * 9. + uT * .8));
  vec3 c = texture2D(uPlace, mix(vec2(.5, .4) + (q - vec2(.5, .4)) * .94, q, 0.)).rgb;
  c = mix(c, uShine, .55 * smoothstep(.1, 0., edge));
  c = mix(c * 1.08, uShine * 1.5, uOpen * uOpen * .75);
  gl_FragColor = vec4(mix(vec3(.05, .04, .06), c, uOn), 1.);
  #include <colorspace_fragment>
}`,
} as const;

interface Door { pane: THREE.ShaderMaterial; glow: THREE.MeshBasicMaterial; sign: THREE.CanvasTexture; board: THREE.Mesh; leaves: THREE.Object3D | null; lamps: THREE.Mesh[]; step: { x: number; y: number; r: number }; shown: Challenge | null | undefined }

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };

/** The academy's star in its ring, laid in the floor. */
function starTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 512), navy = '#2f3a7c', gold = '#d9a949';
  g.translate(256, 256);
  const ring = (r: number, wide: number, col: string): void => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.lineWidth = wide; g.strokeStyle = col; g.stroke(); };
  ring(226, 34, navy); ring(246, 5, gold); ring(206, 5, gold);
  for (const [from, out] of [[1, 132], [0, 196]] as const) {
    g.beginPath();
    for (let k = 0; k < 8; k++) { const a = (k / 4) * Math.PI + (from ? Math.PI / 4 : 0) * (k % 2 ? 0 : 1), on = k % 2 ? 52 : out; if (k % 2) { const b = a + (from ? Math.PI / 4 : 0); g.lineTo(Math.cos(b) * on, Math.sin(b) * on); } else g.lineTo(Math.cos(a) * on, Math.sin(a) * on); }
    g.closePath(); g.fillStyle = navy; g.fill(); g.lineWidth = 5; g.strokeStyle = gold; g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** How far what should be read from above leans to the eye, rad. */
const LEAN = -0.62;
/** A fire as it is painted: tongues from orange to pale yellow. */
function fireTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 316);
  const tongue = (x: number, wide: number, high: number, bend: number, col: string): void => { const b = 292, t = b - high; g.fillStyle = col; g.beginPath(); g.moveTo(x, b); g.bezierCurveTo(x - wide, b, x - wide, b - high * 0.42, x - wide * 0.3 + bend * 0.4, b - high * 0.66); g.quadraticCurveTo(x + bend * 0.5, b - high * 0.82, x + bend, t); g.bezierCurveTo(x + wide * 0.35 + bend, b - high * 0.7, x + wide, b - high * 0.45, x + wide * 0.85, b - high * 0.24); g.quadraticCurveTo(x + wide * 0.6, b, x, b); g.fill(); };
  for (const [k, col] of ['#f2681c', '#ff9a2e', '#ffc94f', '#fff0b0'].entries()) { const s = 1 - k * 0.21; tongue(78, 50 * s, 150 * s, -20 * s, col); tongue(182, 48 * s, 130 * s, 22 * s, col); tongue(128, 78 * s, 268 * s, 14 * s, col); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Trodden sand, its edge a strip of wood. */
function sandTexture(wide: number, deep: number): THREE.CanvasTexture {
  const k = 32, [c, g] = canvas(Math.round(wide * k), Math.round(deep * k));
  g.fillStyle = '#c29a62'; g.fillRect(0, 0, c.width, c.height);
  let s = 7; const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 900; n++) { const r = 4 + rnd() * 26; g.fillStyle = rnd() < 0.5 ? 'rgba(226,190,132,0.10)' : 'rgba(112,74,40,0.08)'; g.beginPath(); g.ellipse(rnd() * c.width, rnd() * c.height, r * 1.7, r * 0.7, rnd() * 3, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class LobbyView {
  private readonly group = tag(new THREE.Group(), 'walls');
  private doors: Door[] = [];
  private readonly light = flame();
  private readonly places = new Map<Seen, THREE.Texture>();
  private glows: THREE.MeshBasicMaterial[] = [];
  private made = false;

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'lobby'; }

  private still(m: THREE.Mesh, shade = true): THREE.Mesh { m.raycast = () => {}; m.receiveShadow = shade; this.group.add(m); return m; }
  private flat(mat: THREE.Material, w: number, d: number, x: number, up: number, y: number): THREE.Mesh {
    const m = this.still(new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat)); m.rotation.x = -Math.PI / 2; m.position.set(x, up, y); return m;
  }
  /** Light lying on something, `size` u across. */
  private pool(mat: THREE.Material, size: number, x: number, up: number, y: number, flat: boolean, tall = size): void {
    const m = this.still(new THREE.Mesh(new THREE.PlaneGeometry(size, tall), mat), false);
    if (flat) m.rotation.x = -Math.PI / 2;
    m.position.set(x, up, y); m.renderOrder = 3;
  }
  private place(s: Seen): THREE.Texture {
    let t = this.places.get(s);
    if (!t) { t = new THREE.TextureLoader().load(placeUrl(s)); t.colorSpace = THREE.SRGBColorSpace; this.places.set(s, t); }
    return t;
  }

  private build(w: World): void {
    const lit = (color: number, rough = 1, more: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: rough, emissive: color, emissiveIntensity: GLOW, ...more });
    const walls = new Quads(), tops = new Quads(), parts = new Map<number, THREE.BufferGeometry[]>();
    layWalls(w.def, () => walls, tops, undefined, WALL);
    this.still(new THREE.Mesh(tops.build(), new THREE.MeshBasicMaterial({ color: CUT })), false);
    this.still(new THREE.Mesh(walls.build(), lit(STONE, 1, { vertexColors: true, emissiveIntensity: GLOW * 0.5 })));
    // (boxes and the like are gathered by colour, one mesh each)
    const put = (col: number, g: THREE.BufferGeometry, x: number, up: number, y: number): void => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); q.translate(x, up, y); (parts.get(col) ?? parts.set(col, []).get(col)!).push(q); };
    const box = (col: number, wide: number, high: number, deep: number, x: number, y: number, up = 0): void => put(col, new THREE.BoxGeometry(wide, high, deep).translate(0, high / 2, 0), x, up, y);
    const warm = new THREE.MeshBasicMaterial({ color: 0xff9a4a, map: this.light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 });
    this.glows.push(warm);

    // the piers between the bays, with the academy's cloth on each, and the arch over each bay
    const wallY = doorAt(w, 0).y, rows = w.def.terrain, rock = (x: number, y: number): boolean => rows[Math.floor((y + w.def.h / 2) / CELL)][Math.floor((x + w.def.w / 2) / CELL)] === '#';
    const bays: [number, number][] = [];
    for (let x = -w.def.w / 2 + CELL / 2, from = NaN; x < w.def.w / 2; x += CELL) { const shut = rock(x, wallY + 0.75); if (!shut && Number.isNaN(from)) from = x - CELL / 2; if (shut && !Number.isNaN(from)) { bays.push([from, x - CELL / 2]); from = NaN; } }
    const wide0 = bays[0][0], wide1 = bays.at(-1)![1];
    box(TRIM, wide1 - wide0 + 3, 0.35, 1.5, (wide0 + wide1) / 2, wallY - 0.55, WALL - 0.05); box(TRIM, wide1 - wide0 + 3, 0.25, 1.9, (wide0 + wide1) / 2, wallY - 1, WALL + 0.3);
    // (each pier is dressed in straight stone: the rock behind it is cut in cells, and steps)
    const pier = (from: number, to: number): void => {
      const mid = (from + to) / 2, thick = to - from, front = wallY + 2, course = 0.95, out = 0.015;
      box(PIER, thick, WALL + 0.02, 2.05, mid, front - 1.025);
      for (let c = 0; c * course < WALL; c++) {
        box(SEAM, thick + 2 * out, 0.05, 2.05, mid, front - 1.025 + out, c * course);
        for (let x = from + (c % 2 ? 1 : 2); x < to - 0.3; x += 2) box(SEAM, 0.05, Math.min(course, WALL - c * course), 0.03, x, front, c * course);
      }
    };
    pier(wide0 - 1.6, wide0); pier(wide1, wide1 + 1.6);
    bays.forEach(([x0, x1], k) => {
      const half = (x1 - x0) / 2, mid = (x0 + x1) / 2, rise = WALL - SPRING - 0.35, arch = new THREE.Shape();
      arch.moveTo(-half, SPRING); arch.absellipse(0, SPRING, half, rise, Math.PI, 0, true); arch.lineTo(half, SPRING); arch.lineTo(half - 0.45, SPRING); arch.absellipse(0, SPRING, half - 0.45, rise - 0.45, 0, Math.PI, false); arch.closePath();
      put(TRIM, new THREE.ExtrudeGeometry(arch, { depth: BAND, bevelEnabled: false, curveSegments: 20 }), mid, 0, wallY);
      if (k === bays.length - 1) return;
      const px = (x1 + bays[k + 1][0]) / 2, front = wallY + 2;
      pier(x1, bays[k + 1][0]);
      box(TRIM, bays[k + 1][0] - x1 + 0.3, 0.45, 0.35, px, front);
      box(NAVY, 1.15, 2.1, 0.08, px, front + 0.12, 0.95); box(GOLD, 1.35, 0.1, 0.14, px, front + 0.14, 3.02); box(GOLD, 1.15, 0.12, 0.1, px, front + 0.13, 0.95);
      put(GOLD, new THREE.OctahedronGeometry(0.28).scale(1, 1.25, 0.25), px, 2.1, front + 0.18);
      this.pool(warm, 5.5, px, 0.07, front + 1.6, true);
    });
    // a bowl of fire on each free pillar
    const fire = new THREE.MeshBasicMaterial({ map: fireTexture(), transparent: true, depthWrite: false, toneMapped: false });
    for (const m of w.def.markers) if (m.id.startsWith('pillar-')) {
      box(TRIM, 2.35, 0.4, 2.35, m.x, m.y); box(NAVY, 2.1, 0.34, 2.1, m.x, m.y, 1.9); box(GOLD, 2.14, 0.06, 2.14, m.x, m.y, 1.86); box(TRIM, 2.3, 0.28, 2.3, m.x, m.y, PILLAR - 0.16);
      put(GOLD, new THREE.CylinderGeometry(0.85, 0.4, 0.5, 18), m.x, PILLAR + 0.37, m.y); put(WOOD, new THREE.CylinderGeometry(0.7, 0.7, 0.06, 18), m.x, PILLAR + 0.61, m.y);
      const f = this.still(new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1).translate(0, 0.86, 0), fire), false); f.position.set(m.x, PILLAR + 0.66, m.y + 0.1); f.rotation.x = LEAN; f.renderOrder = 2;
      this.pool(warm, 3.4, m.x, PILLAR + 1.1, m.y + 0.6, false); this.pool(warm, 11, m.x, 0.07, m.y + 1.6, true);
    }

    // the floor: a star where everybody begins, a runner from there past the book to the great door, and sand under the dummies
    const star = new THREE.MeshStandardMaterial({ map: starTexture(), transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    const cloth = (col: number, wide: number, up: number): void => { const far = stepAt(w, 0), from = far.y + far.r, to = STAR.y - STAR.r; this.flat(lit(col, 1, { polygonOffset: true, polygonOffsetFactor: -1 }), wide, to - from, 0, up, (from + to) / 2); };
    cloth(GOLD, 2.9, 0.03); cloth(NAVY, 2.6, 0.034);
    // a rug under the cloaks and the arms: their splayed feet would show as a pale patch on the bare floor (kit-contact.ts)
    for (const [col, grow, up] of [[GOLD, 0.4, 0.045], [0x6a2f3c, 0, 0.06]]) this.flat(lit(col, 1, { polygonOffset: true, polygonOffsetFactor: -3 }), 7.6 + grow, 3.4 + grow, -24.4, up, -5.6);
    this.flat(star, STAR.r * 2, STAR.r * 2, STAR.x, 0.04, STAR.y);
    const [x0, y0, x1, y1] = FLOOR, wide = x1 - x0, deep = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    this.flat(new THREE.MeshStandardMaterial({ map: sandTexture(wide, deep), color: 0xffffff, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), wide, deep, cx, 0.035, cy);
    for (const [bw, bd, bx, by] of [[wide + 0.5, 0.25, cx, y0], [wide + 0.5, 0.25, cx, y1], [0.25, deep, x0, cy], [0.25, deep, x1, cy]]) box(WOOD, bw, 0.1, bd, bx, by);

    for (let d = 0; d < LOBBY_DOORS; d++) this.door(w, d, lit, put, box);
    for (const [col, gs] of parts) { const g = mergeGeometries(gs)!; for (const q of gs) q.dispose(); const m = this.still(new THREE.Mesh(g, lit(col, col === GOLD ? 0.45 : 1, col === GOLD ? { metalness: 0.35 } : {}))); m.castShadow = true; }
  }

  private door(w: World, d: number, lit: (c: number, r?: number, m?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial, put: (c: number, g: THREE.BufferGeometry, x: number, up: number, y: number) => void, box: (c: number, w: number, h: number, dp: number, x: number, y: number, up?: number) => void): void {
    const { x, y } = doorAt(w, d), { w: wide, h: high } = HOLE[d ? 1 : 0], at = y + 0.9, s = stepAt(w, d);
    // a stone frame for the great door, which takes any place; the small ones are strapped to sledges, as they were brought here
    if (!d) {
      for (const q of [-1, 1]) { box(TRIM, 0.95, high + 0.2, 1, x + q * (wide / 2 + 0.47), at); box(NAVY, 1.15, 0.3, 1.2, x + q * (wide / 2 + 0.47), at, high + 0.2); put(GOLD, new THREE.SphereGeometry(0.42, 16, 12), x + q * (wide / 2 + 0.47), high + 0.85, at); }
      box(TRIM, wide, 0.4, 0.8, x, at, high);
    } else {
      for (const q of [-1, 1]) { box(WOOD, 0.4, high + 0.35, 0.5, x + q * (wide / 2 + 0.2), at); box(GOLD, 0.48, 0.14, 0.58, x + q * (wide / 2 + 0.2), at, 0.7); box(GOLD, 0.48, 0.14, 0.58, x + q * (wide / 2 + 0.2), at, high - 0.5); }
      box(WOOD, wide + 1.3, 0.42, 0.6, x, at, high); box(WOOD, wide + 1.5, 0.16, 1.3, x, at + 0.1, 0);
    }
    const pane = new THREE.ShaderMaterial({ uniforms: { uPlace: { value: null }, uT: { value: 0 }, uOpen: { value: 0 }, uOn: { value: 0 }, uShine: { value: new THREE.Color() } }, vertexShader: PORTAL.vertex, fragmentShader: PORTAL.fragment });
    this.still(new THREE.Mesh(new THREE.PlaneGeometry(wide, high), pane), false).position.set(x, high / 2, at);
    let leaves: THREE.Object3D | null = null;
    if (!d) {
      const g = new THREE.Group(), wood = lit(SHUT), iron = lit(GOLD, 0.45);
      for (const q of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(wide / 2 - 0.04, high, 0.14).translate(0, high / 2, 0), wood); m.position.set(x + (q * wide) / 4, 0, at + 0.1); g.add(m); for (const up of [0.7, high - 0.8]) { const b = new THREE.Mesh(new THREE.BoxGeometry(wide / 2 - 0.1, 0.16, 0.05), iron); b.position.set(x + (q * wide) / 4, up, at + 0.2); g.add(b); } }
      for (const m of g.children) m.raycast = () => {};
      this.group.add(g); leaves = g;
    }
    // its step, with a lamp for each who may stand there, and the light from the door on it
    const ring = new THREE.MeshStandardMaterial({ color: 0xd9c4a0, roughness: 1, emissive: 0xd9c4a0, emissiveIntensity: GLOW, polygonOffset: true, polygonOffsetFactor: -2 });
    const rim = this.still(new THREE.Mesh(new THREE.RingGeometry(s.r - 0.22, s.r, 48), lit(NAVY, 1, { polygonOffset: true, polygonOffsetFactor: -3 }))), disc = this.still(new THREE.Mesh(new THREE.CircleGeometry(s.r, 48), ring));
    for (const m of [rim, disc]) { m.rotation.x = -Math.PI / 2; m.position.set(s.x, m === rim ? 0.055 : 0.045, s.y); }
    const glow = new THREE.MeshBasicMaterial({ color: 0xffffff, map: this.light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    this.pool(glow, s.r * 3, x, 0.08, y + 2.8, true);
    // (gold sockets in the rim's front, as many as there are wizards; sync puts them in the middle)
    const lamps = Array.from({ length: MAX_SEATS }, () => {
      const m = this.still(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 18), new THREE.MeshStandardMaterial({ color: 0x1b2050, roughness: 0.7 })), false);
      const edge = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 20), lit(GOLD, 0.45)); edge.rotation.x = Math.PI / 2; edge.position.y = 0.05; edge.raycast = () => {}; m.add(edge);
      m.position.y = 0.08;
      return m;
    });
    // its sign, leaning to the eye
    const [c] = canvas(640, 168), sign = new THREE.CanvasTexture(c); sign.colorSpace = THREE.SRGBColorSpace; sign.anisotropy = 4;
    const sw = d ? 4.6 : 6, board = this.still(new THREE.Mesh(new THREE.PlaneGeometry(sw, (sw * c.height) / c.width), new THREE.MeshBasicMaterial({ map: sign, transparent: true })), false);
    board.rotation.x = LEAN; board.position.set(x, high + (d ? 1.45 : 1.7), y + 2.3); board.renderOrder = 4;
    this.doors.push({ pane, glow, sign, board, leaves, lamps, step: s, shown: undefined });
  }

  /** The door's sign and place, for the fight behind it now. */
  private hang(q: Door, f: Challenge | undefined): void {
    q.shown = f ?? null;
    const c = q.sign.image as HTMLCanvasElement, g = c.getContext('2d')!, font = (px: number): string => `700 ${px}px 'Palatino Linotype', Palatino, Georgia, serif`;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = '#241a2e'; g.strokeStyle = '#d9a949'; g.lineWidth = 7; g.beginPath(); g.roundRect(5, 5, c.width - 10, c.height - 10, 20); g.fill(); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9bd';
    const name = f?.name ?? 'Any fight in the book';
    let px = 62; for (g.font = font(px); px > 34 && g.measureText(name).width > c.width - 50; px -= 2) g.font = font(px - 2);
    g.fillText(name, c.width / 2, 64, c.width - 40);
    g.fillStyle = '#d3bda0'; g.font = font(36); g.fillText(f ? howItBegins(f) : 'Read it to open this door', c.width / 2, 124, c.width - 40);
    q.sign.needsUpdate = true;
    if (q.leaves) q.leaves.visible = !f;
    const u = q.pane.uniforms;
    u.uOn.value = f ? 1 : 0;
    if (f) { const s = seenThrough(f); u.uPlace.value = this.place(s); (u.uShine.value as THREE.Color).setHex(SHINE[s]); q.glow.color.setHex(SHINE[s]); }
  }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.made) { const g = ground(w.starts[0][0], w.starts[0][1]); this.group.position.set(g.x - w.starts[0][0], g.y, g.z - w.starts[0][1]); this.build(w); this.made = true; }
    if (!this.group.parent) this.parent.add(this.group);
    const opening = doorOpening(w);
    this.doors.forEach((q, d) => {
      const f = fightBehind(w, d), all = awaited(w, d), party = all.length, here = all.filter((s) => onStep(w, s) === d).length, k = opening?.door === d ? opening.k : 0;
      if ((f ?? null) !== q.shown) this.hang(q, f);
      q.pane.uniforms.uT.value = t + d * 3; q.pane.uniforms.uOpen.value = k;
      q.glow.opacity = f ? 0.34 + 0.04 * Math.sin(t * 1.7 + d * 2) + 0.5 * k : 0;
      q.lamps.forEach((m, n) => {
        m.visible = n < party;
        const a = (n - (party - 1) / 2) * (0.7 / q.step.r); m.position.x = q.step.x + Math.sin(a) * (q.step.r - 0.11); m.position.z = q.step.y + Math.cos(a) * (q.step.r - 0.11);
        const mat = m.material as THREE.MeshStandardMaterial, lit = n < here;
        mat.color.setHex(lit ? 0xffb52e : 0x1b2050); mat.emissive.setHex(lit ? 0xffa21a : 0x000000); mat.emissiveIntensity = lit ? 0.9 : 0;
      });
    });
    for (const m of this.glows) m.opacity = 0.4 + 0.03 * Math.sin(t * 7) + 0.02 * Math.sin(t * 17.3);
  }

  hide(): void { this.group.removeFromParent(); }
  dispose(): void {
    this.hide(); this.light.dispose(); for (const t of this.places.values()) t.dispose(); for (const q of this.doors) q.sign.dispose();
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
}
