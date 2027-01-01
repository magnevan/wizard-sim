/**
 * The lobby of the fights (sim lobby.ts) as it lives: the doors with the place seen through each, their signs, steps and lamps, the fires,
 * and the light of it all. The hall itself is lobby-hall.ts, the doors' frames lobby-doors.ts, and the furniture the kit's
 * (tools/kit/scenes/lobby.scene.json). It lies in the group in sim u, y up. why: design/2027-01-01-a-lobby-with-doors-to-the-fights
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOBBY_DOORS, MAX_SEATS, awaited, doorAt, doorOpening, fightBehind, onStep, stepAt, type Challenge, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { howItBegins, seenThrough, type Seen } from '../fight-doors';
import { BodyBurn } from './fx/body-burn';
import { MAX } from './fx/statuses';
import { GLOW, flame } from './indoor-walls';
import { HOLE, PANE, STEP, framesFor, layFrame, layGreat, layLeaves, layStep } from './lobby-doors';
import { BOWL, HALL, LAID, Masonry, SAND, SHADED, STAR, clothPicture, hangings, layHall, sandPicture, shadePicture, starPicture, stuffs, type Bay } from './lobby-hall';

const PLACES = import.meta.glob<string>('../../../../content/assets/fight-doors/*.webp', { eager: true, query: '?url', import: 'default' });
const placeUrl = (s: Seen): string => Object.entries(PLACES).find(([at]) => at.endsWith(`/${s}.webp`))![1];

const NAVY = 0x1b2050, GOLD = 0xe0ac48, LAMPLIGHT = 0xff9a4a;
/** The light each place throws. */
const SHINE: Readonly<Record<Seen, number>> = { road: 0xffb648, bows: 0x8fd0ff, dead: 0xa47cff, brutes: 0xff7448, rule: 0x4fe0c4, street: 0x6f9cff, crossing: 0xff9cc8 };
/** A bowl's tongues of flame: u along x, u up, u toward the camera, height, radius. */
const FIRE = [[0, 0, 0, 1.75, 0.52], [0.36, 0, 0.1, 0.95, 0.32], [-0.36, 0, 0.12, 1.1, 0.34], [0.05, 0, 0.3, 0.8, 0.34]] as const;
/** How far what should be read from above leans to the eye, rad. */
const LEAN = -0.5;

const PORTAL = {
  vertex: `varying vec2 vUv, vLook; void main() { vUv = uv; vec4 at = modelMatrix * vec4(position, 1.); vec3 d = at.xyz - cameraPosition;
  vLook = d.xy / max(.1, -d.z) + vec2(0., 1.); gl_Position = projectionMatrix * viewMatrix * at; }`,
  // the place lies well behind the frame, so it slides as you walk past; a little astir, brighter at its edge and as the door opens
  fragment: `uniform sampler2D uPlace; uniform float uT, uOpen, uOn, uFlip; uniform vec3 uShine; varying vec2 vUv, vLook;
void main() {
  vec2 q = vUv; float edge = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y)), stir = sin(q.y * 11. + uT * 1.1) + sin(q.x * 9. - uT * .8);
  vec2 at = vec2(.5, .44) + (q - vec2(.5, .44)) * .76 + clamp(vLook * .16, -.11, .11) + .005 * vec2(stir, cos(q.x * 9. + uT * .8));
  if (uFlip > .5) at.x = 1. - at.x;
  vec3 c = texture2D(uPlace, clamp(at, .005, .995)).rgb;
  c = mix(c * .8, uShine * .95, .6 * smoothstep(.11 + .02 * stir, 0., edge));
  c = mix(c, uShine * 1.5, uOpen * uOpen * .75);
  gl_FragColor = vec4(mix(vec3(.05, .04, .06), c, uOn), 1.);
  #include <colorspace_fragment>
}`,
} as const;

/** Joins the pieces that one material covers into one mesh each, but for those in `apart`. */
function joined(group: THREE.Group, apart: ReadonlySet<THREE.Object3D>): void {
  const sets = new Map<string, THREE.Mesh[]>();
  group.updateMatrixWorld(true);
  const seek = (o: THREE.Object3D): void => {
    if (apart.has(o)) return;
    if (o instanceof THREE.Mesh && !Array.isArray(o.material)) { const k = [o.material.uuid, Object.keys(o.geometry.attributes).sort(), o.castShadow, o.receiveShadow, o.renderOrder].join(); sets.set(k, [...(sets.get(k) ?? []), o]); }
    o.children.forEach(seek);
  };
  seek(group);
  const home = group.matrixWorld.clone().invert();
  for (const ms of sets.values()) {
    if (ms.length < 2) continue;
    const gs = ms.map((m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); return g.applyMatrix4(home.clone().multiply(m.matrixWorld)); });
    const one = new THREE.Mesh(mergeGeometries(gs)!, ms[0].material); one.castShadow = ms[0].castShadow; one.receiveShadow = ms[0].receiveShadow; one.renderOrder = ms[0].renderOrder; one.raycast = () => {};
    for (const g of gs) g.dispose();
    for (const m of ms) m.removeFromParent();
    group.add(one);
  }
}

interface Door { pane: THREE.ShaderMaterial; glows: THREE.MeshBasicMaterial[]; sign: THREE.CanvasTexture; leaves: THREE.Object3D | null; lamps: THREE.Object3D[]; lit: THREE.MeshStandardMaterial[]; step: { x: number; y: number; r: number }; shown: Challenge | null | undefined }

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };

/** Where the view may be aimed so that it stays in the hall (sim u): `half` u of it to each side, `deep` u from top to bottom. Nearer the doors it looks further up, so that their names show from the star, as far as
 * players `apart` u up and down the screen from their middle stay in it. */
export function heldInHall(at: { x: number; y: number }, half: number, deep: number, apart = 0): { x: number; y: number } {
  const side = Math.max(0, HALL.half + 2.5 - half), up = Math.min(3.2 * Math.max(0, Math.min(1, (3 - at.y) / 8)), Math.max(0, deep * 0.36 - apart)), to = (v: number, a: number, b: number): number => Math.max(a, Math.min(Math.max(a, b), v));
  return { x: to(at.x, -side, side), y: to(at.y - up, HALL.far - 7.5 + deep * 0.5, HALL.near - deep * 0.21) };
}

export class LobbyView {
  private readonly group = tag(new THREE.Group(), 'walls');
  private doors: Door[] = [];
  private readonly light = flame();
  private readonly places = new Map<Seen, THREE.Texture>();
  private lamplight: THREE.MeshBasicMaterial[] = [];
  private bowls: { x: number; y: number }[] = [];
  private readonly gas = { uP: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uS: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uS2: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uClock: { value: 0 } };
  private readonly burn = new BodyBurn(MAX, this.gas);
  private made = false;
  private readonly brass = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.4, metalness: 0.4, emissive: GOLD, emissiveIntensity: GLOW });
  private readonly board = new THREE.MeshStandardMaterial({ color: 0x3a2430, roughness: 0.8 });
  private readonly bracket = new THREE.MeshStandardMaterial({ color: 0x2b2630, roughness: 0.6, metalness: 0.4 });
  private readonly mats = stuffs();
  /** The small doors' frames, and the places they were built for. */
  private frames = new THREE.Group();
  private framed = '';

  /** `fx`: what the effects are drawn in, for the fires. */
  constructor(private readonly parent: THREE.Object3D, private readonly fx: THREE.Object3D) { this.group.name = 'lobby'; }

  private still(m: THREE.Mesh, shade = true): THREE.Mesh { m.raycast = () => {}; m.receiveShadow = shade; this.group.add(m); return m; }
  private flat(mat: THREE.Material, w: number, d: number, x: number, up: number, y: number): THREE.Mesh {
    const m = this.still(new THREE.Mesh(new THREE.PlaneGeometry(w, d, Math.ceil(w / 6), Math.ceil(d / 6)), mat)); m.rotation.x = -Math.PI / 2; m.position.set(x, up, y); return m;
  }
  /** Light lying on something, `size` u across. */
  private pool(mat: THREE.Material, size: number, x: number, up: number, y: number, flat: boolean, tall = size): void {
    const m = this.still(new THREE.Mesh(new THREE.PlaneGeometry(size, tall), mat), false);
    if (flat) m.rotation.x = -Math.PI / 2;
    m.position.set(x, up, y); m.renderOrder = 3;
  }
  private shining(color: number, opacity: number): THREE.MeshBasicMaterial { return new THREE.MeshBasicMaterial({ color, map: this.light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity }); }
  private place(s: Seen): THREE.Texture {
    let t = this.places.get(s);
    if (!t) { t = new THREE.TextureLoader().load(placeUrl(s)); t.colorSpace = THREE.SRGBColorSpace; this.places.set(s, t); }
    return t;
  }

  /** The place seen through each door: no two alike while another suits the fight, too. */
  private seen(w: World): (Seen | undefined)[] {
    const shown = new Set<Seen>();
    return Array.from({ length: LOBBY_DOORS }, (_, d) => { const f = fightBehind(w, d); if (!f || !d) return f && seenThrough(f)[0]; const all = seenThrough(f), s = all.find((q) => !shown.has(q)) ?? all[0]; shown.add(s); return s; });
  }

  private build(w: World): void {
    const q = new Masonry(), mats = this.mats, pillars = w.def.markers.filter((m) => m.id.startsWith('pillar-')), dummies = w.def.markers.filter((m) => m.id.startsWith('dummy-'));
    const doors = Array.from({ length: LOBBY_DOORS }, (_, d) => doorAt(w, d)), bays: Bay[] = doors.map((m, d) => ({ x: m.x, half: d ? 3 : 5, rise: d ? 1.75 : 2.3 })).sort((a, b) => a.x - b.x);
    const lamps = layHall(q, bays, pillars), warm = this.shining(LAMPLIGHT, 0.4), near = this.shining(0xffc27a, 0.55);
    this.lamplight = [warm, near];
    hangings(this.group, lamps);
    for (const l of lamps) { this.pool(warm, 7, l.x, 0.06, l.on === 'pier' ? l.y + 1.1 : l.y, true); this.pool(near, 1.9, l.x, l.up + 0.6, l.on === 'pier' ? HALL.far + 0.44 : l.y + 0.3, false); }

    // the doors
    const balls = layGreat(q, doors[0].x), shut = new Masonry(); layLeaves(shut, doors[0].x);
    doors.forEach((_, d) => { const s = stepAt(w, d); layStep(q, s.x, s.y, s.r); });
    for (const b of balls) { const m = this.still(new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 16), mats.gold)); m.position.set(b.x, b.up, b.y); m.castShadow = true; }
    for (const m of q.meshes(mats)) this.group.add(m);
    const leaves = new THREE.Group(); leaves.add(...shut.meshes(mats)); this.group.add(leaves);
    for (let d = 0; d < LOBBY_DOORS; d++) this.door(w, d, d ? null : leaves);

    // a bowl of fire on each pillar
    const bronze = new THREE.MeshStandardMaterial({ color: 0x6e4a2c, metalness: 0.5, roughness: 0.5, emissive: 0x3a2212, emissiveIntensity: 0.5 }), coals = new THREE.MeshBasicMaterial({ color: 0xff7a22 });
    const dish = new THREE.LatheGeometry([[0.24, 0], [0.34, 0.03], [0.42, 0.12], [0.8, 0.34], [0.98, 0.58], [1.04, 0.6], [1.04, 0.68], [0.94, 0.68], [0.84, 0.56]].map(([r, y]) => new THREE.Vector2(r, y)), 28), rim = new THREE.TorusGeometry(1, 0.055, 8, 32);
    for (const p of pillars) {
      const b = this.still(new THREE.Mesh(dish, bronze)); b.position.set(p.x, BOWL - 0.55, p.y); b.castShadow = true;
      const r = this.still(new THREE.Mesh(rim, mats.gold)); r.rotation.x = Math.PI / 2; r.position.set(p.x, BOWL + 0.12, p.y);
      this.flat(coals, 1.2, 1.2, p.x, BOWL, p.y).geometry = new THREE.CircleGeometry(0.84, 20);
      this.pool(warm, 12, p.x, 0.065, p.y + 0.6, true); this.pool(near, 3.6, p.x, BOWL + 0.8, p.y + 0.2, false);
      this.bowls.push({ x: p.x, y: p.y });
    }
    this.fx.add(this.burn.mesh);

    // what lies on the floor: the dark along the walls, the star where everybody begins, a runner on to the great door, rugs, and the sand
    const round = [...pillars.map((p) => ({ x: p.x, y: p.y, r: 1.5 })), ...w.def.markers.filter((m) => m.id === 'book').map((m) => ({ x: m.x, y: m.y, r: 1.3 }))];
    const dark = this.flat(new THREE.MeshBasicMaterial({ map: shadePicture(round), transparent: true, depthWrite: false }), HALL.half * 2, SHADED.deep, 0, LAID + 0.006, SHADED.y); dark.renderOrder = -2;
    this.flat(new THREE.MeshStandardMaterial({ map: starPicture(), transparent: true, roughness: 0.55, depthWrite: false }), STAR.r * 2, STAR.r * 2, STAR.x, LAID + 0.012, STAR.y).renderOrder = -1;
    const cloth = (wide: number, deep: number, x: number, y: number, field: string, band: string, mark: (g: CanvasRenderingContext2D, px: number) => void): void => {
      const t = clothPicture(wide, deep, field, band, mark), side = new THREE.MeshStandardMaterial({ color: field, roughness: 1 }), top = new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
      const m = this.still(new THREE.Mesh(new THREE.BoxGeometry(wide, 0.044, deep), [side, side, top, side, side, side])); m.position.set(x, 0.022, y); m.castShadow = true;
    };
    const gem = (g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string): void => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - r * 1.3); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.3); g.lineTo(x - r, y); g.fill(); };
    /** A lattice with a flower in every other lozenge. */
    const lattice = (col: string) => (g: CanvasRenderingContext2D, px: number): void => {
      const { width: W, height: H } = g.canvas, nx = Math.max(2, Math.round((W / px - 0.9) / 0.95)), ny = Math.max(2, Math.round((H / px - 1.2) / 0.95)), x0 = 0.45 * px, y0 = 0.6 * px, sx = (W - 2 * x0) / nx, sy = (H - 2 * y0) / ny;
      g.strokeStyle = col; g.lineWidth = px * 0.035;
      for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
        const x = x0 + (k + 0.5) * sx, y = y0 + (j + 0.5) * sy;
        g.beginPath(); g.moveTo(x, y - sy / 2); g.lineTo(x + sx / 2, y); g.lineTo(x, y + sy / 2); g.lineTo(x - sx / 2, y); g.closePath(); g.stroke();
        if ((j + k) % 2) { gem(g, x, y, px * 0.1, col); continue; }
        for (let n = 0; n < 4; n++) gem(g, x + Math.cos(n * 1.5708) * px * 0.15, y + Math.sin(n * 1.5708) * px * 0.15, px * 0.07, col);
      }
    };
    const great = stepAt(w, 0), from = great.y + great.r + 0.1, to = STAR.y - STAR.r - 0.1;
    cloth(2.9, to - from, 0, (from + to) / 2, '#2c3570', '#cf9f48', lattice('rgba(207,159,72,0.5)'));
    cloth(8.8, 4, -22.2, -5.9, '#7c2b35', '#d2a04c', lattice('rgba(224,178,96,0.45)'));
    cloth(8.4, 5.6, -20, 6, '#3d4a35', '#cba258', lattice('rgba(214,180,110,0.4)'));
    joined(this.group, new Set([leaves, ...this.doors.flatMap((q) => q.lamps)]));
    const [x0, y0, x1, y1] = SAND;
    this.flat(new THREE.MeshStandardMaterial({ map: sandPicture(dummies), roughness: 1 }), x1 - x0, y1 - y0, (x0 + x1) / 2, 0.035, (y0 + y1) / 2);
  }

  private door(w: World, d: number, leaves: THREE.Object3D | null): void {
    const { x } = doorAt(w, d), { w: wide, h: high, sill } = HOLE[d ? 1 : 0], s = stepAt(w, d), arch = d ? 4.65 : 5.2;
    const pane = new THREE.ShaderMaterial({ uniforms: { uPlace: { value: null }, uT: { value: 0 }, uOpen: { value: 0 }, uOn: { value: 0 }, uFlip: { value: 0 }, uShine: { value: new THREE.Color() } }, vertexShader: PORTAL.vertex, fragmentShader: PORTAL.fragment });
    this.still(new THREE.Mesh(new THREE.PlaneGeometry(wide, high), pane), false).position.set(x, sill + high / 2, PANE);
    // the light from it: on its step, and on the wall of the bay behind it
    const glows = [this.shining(0xffffff, 0), this.shining(0xffffff, 0)];
    this.pool(glows[0], s.r * 3.1, x, STEP + 0.03, HALL.far + 1.9, true, s.r * 2.6); this.pool(glows[1], d ? 8 : 11, x, 2.6, HALL.far - 1.85, false, 6.5);
    // (gold sockets in the step's ring, as many as there are wizards; sync puts them in the middle)
    const lit = Array.from({ length: MAX_SEATS }, () => new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.5 }));
    const lamps = lit.map((mat) => {
      const m = this.still(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.07, 18), mat), false);
      const edge = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 8, 20), this.brass); edge.rotation.x = Math.PI / 2; edge.raycast = () => {}; m.add(edge);
      m.position.y = STEP + 0.02;
      return m;
    });
    // its sign: a board in a gilt frame, hung out from the wall over the arch and leaning to the eye
    const [c] = canvas(640, 168), sign = new THREE.CanvasTexture(c); sign.colorSpace = THREE.SRGBColorSpace; sign.anisotropy = 8;
    const sw = d ? 3.8 : 5.4, sh = (sw * c.height) / c.width, hung = new THREE.Group(); hung.position.set(x, arch + (d ? 1.02 : 0.72), HALL.far + 0.56); hung.rotation.x = LEAN; this.group.add(hung);
    const part = (g: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number): void => { const o = new THREE.Mesh(g, m); o.position.set(px, py, pz); o.raycast = () => {}; o.castShadow = o.receiveShadow = true; hung.add(o); };
    part(new THREE.BoxGeometry(sw + 0.1, sh + 0.1, 0.12), this.board, 0, 0, -0.08);
    for (const e of [-1, 1]) { part(new THREE.BoxGeometry(sw + 0.26, 0.11, 0.18), this.brass, 0, e * (sh / 2 + 0.04), -0.05); part(new THREE.BoxGeometry(0.11, sh + 0.1, 0.18), this.brass, e * (sw / 2 + 0.07), 0, -0.05); part(new THREE.BoxGeometry(0.1, 0.1, 0.8), this.bracket, e * sw * 0.36, sh / 2 - 0.1, -0.5); }
    part(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: sign }), 0, 0, 0);
    this.doors.push({ pane, glows, sign, leaves, lamps, lit, step: s, shown: undefined });
  }

  /** The small doors' frames, built anew when another place is seen through one of them. */
  private frame(w: World, seen: readonly (Seen | undefined)[]): void {
    if (this.framed === seen.slice(1).join()) return;
    this.framed = seen.slice(1).join();
    this.frames.removeFromParent(); for (const m of this.frames.children) (m as THREE.Mesh).geometry.dispose();
    const q = new Masonry(); framesFor(seen.slice(1)).forEach((f, d) => layFrame(q, f, doorAt(w, d + 1).x));
    this.frames = new THREE.Group(); this.frames.add(...q.meshes(this.mats)); this.group.add(this.frames);
  }

  /** The door's sign and place, for the fight behind it now. */
  private hang(q: Door, f: Challenge | undefined, s: Seen | undefined, flip: boolean): void {
    q.shown = f ?? null;
    const c = q.sign.image as HTMLCanvasElement, g = c.getContext('2d')!, font = (px: number): string => `700 ${px}px 'Palatino Linotype', Palatino, Georgia, serif`;
    g.fillStyle = '#241a2e'; g.fillRect(0, 0, c.width, c.height);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9bd';
    const name = f?.name ?? 'Any fight in the book';
    let px = 54; for (g.font = font(px); px > 42 && g.measureText(name).width > c.width - 50; px -= 2) g.font = font(px - 2);
    g.fillText(name, c.width / 2, 64, c.width - 40);
    g.fillStyle = '#d3bda0'; g.font = font(36); g.fillText(f ? howItBegins(f) : 'Read it to open this door', c.width / 2, 124, c.width - 40);
    q.sign.needsUpdate = true;
    if (q.leaves) q.leaves.visible = !f;
    const u = q.pane.uniforms;
    u.uOn.value = f ? 1 : 0;
    if (!s) return;
    u.uPlace.value = this.place(s); (u.uShine.value as THREE.Color).setHex(SHINE[s]); for (const m of q.glows) m.color.setHex(SHINE[s]);
    // (a second door to the same kind of place shows it the other way round)
    u.uFlip.value = flip ? 1 : 0;
  }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.made) { const g = ground(w.starts[0][0], w.starts[0][1]); this.group.position.set(g.x - w.starts[0][0], g.y, g.z - w.starts[0][1]); this.build(w); this.made = true; }
    if (!this.group.parent) this.parent.add(this.group);
    this.fire(t);
    const opening = doorOpening(w);
    if (this.doors.some((q, d) => (fightBehind(w, d) ?? null) !== q.shown)) {
      const seen = this.seen(w);
      this.frame(w, seen);
      this.doors.forEach((q, d) => this.hang(q, fightBehind(w, d), seen[d], d > 0 && seen.indexOf(seen[d], 1) < d));
    }
    this.doors.forEach((q, d) => {
      const all = awaited(w, d), party = all.length, here = all.filter((s) => onStep(w, s) === d).length, k = opening?.door === d ? opening.k : 0;
      q.pane.uniforms.uT.value = t + d * 3; q.pane.uniforms.uOpen.value = k;
      q.glows.forEach((m, n) => { m.opacity = q.shown ? (n ? 0.5 : 0.4) + 0.04 * Math.sin(t * 1.7 + d * 2) + 0.5 * k : 0; });
      q.lamps.forEach((m, n) => {
        m.visible = n < party;
        // (the great door's stand to both sides of the book, which hides the middle of its step)
        const off = n - (party - 1) / 2, a = off * (0.7 / q.step.r) + (d ? 0 : off < 0 ? -0.5 : 0.5); m.position.x = q.step.x + Math.sin(a) * (q.step.r - 0.27); m.position.z = q.step.y + Math.cos(a) * (q.step.r - 0.27);
        const mat = q.lit[n], on = n < here;
        mat.color.setHex(on ? 0xffb52e : NAVY); mat.emissive.setHex(on ? 0xffa21a : 0x000000); mat.emissiveIntensity = on ? 0.9 : 0;
      });
    });
    this.lamplight.forEach((m, n) => { m.opacity = (n ? 0.5 : 0.36) + 0.025 * Math.sin(t * 7) + 0.015 * Math.sin(t * 17.3); });
  }

  /** The flames in the bowls (the effects are drawn in sim u; the world's scene is set off from it). */
  private fire(t: number): void {
    this.gas.uClock.value = t;
    this.bowls.forEach((p, b) => FIRE.forEach(([dx, dy, dz, high, r], k) => {
      const n = b * FIRE.length + k;
      this.gas.uP.value[n].set(p.x + dx, this.group.position.y + BOWL + dy, p.y + dz, high); this.gas.uS.value[n].set(1, 0, 0, 0); this.gas.uS2.value[n].set(0, r, n * 2.7, 0);
    }));
    this.burn.count = this.bowls.length * FIRE.length;
  }

  hide(): void { this.group.removeFromParent(); this.burn.count = 0; }
  dispose(): void {
    this.hide(); this.burn.mesh.removeFromParent(); this.burn.dispose(); this.light.dispose(); for (const t of this.places.values()) t.dispose(); for (const q of this.doors) q.sign.dispose();
    this.group.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; o.geometry.dispose(); for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) { m.map?.dispose(); m.dispose(); } });
  }
}
