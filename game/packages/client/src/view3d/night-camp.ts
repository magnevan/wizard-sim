/**
 * The camp the party makes for the night (sim night-camp.ts), all of it laid out here since no scene knows where it will be: the hearth (campfire.ts lays its logs and burns them), a log to sit on
 * and a bedroll for each of the party, the bells and snares wherever they put them, the pot over the fire while somebody cooks, and the
 * fire's light on everything round it. That light is a number the world's lit materials read (world/mood.ts mdFire): a lamp more in the
 * scene would build every shader again. While somebody picks a place, all of it is a pale likeness under their cursor.
 */
import * as THREE from 'three';
import { HOLD, HOUR, MAX_SEATS, NIGHT, SIT, TRAPS, campAhead, campHolder, cook, fireOut, heldLaid, nightBed, nightFire, nightSeat, setsHere, trapAt, trapBy, type Laid, type World } from '@wizard-sim/sim';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tag } from '../census';
import { kitModel } from '../world/kit-render';
import { MOOD_U, moodLitAll } from '../world/mood';
import type { BodyFx } from './fx/infusion';

/** The fire's light in the evening and at night: beside the sky's, the same fire does more in the dark. */
const LIGHT = { dusk: 2.6, night: 6 };
/** u from a snare's loop to its stick. */
const HALF = 1.7;
/** u between two bells on a cord, about. */
const BELLS = 1.1;
/** How big the kit's mossy log is as a seat, u that one is lowered onto it, and u it lies behind them. */
const LOG = 0.42, SEAT_DOWN = -0.42, BEHIND = 0.35;
/** s to sit down on a log, or get up from it. */
const SITS = 0.7;
const mat = (color: number, rough = 1, metal = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const wool = (color: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 1, vertexColors: true });
const MATS = { wood: mat(0xa88454), rope: mat(0xdcc08a), cord: mat(0xf2e2b8), brass: new THREE.MeshStandardMaterial({ color: 0xf0b83a, roughness: 0.4, metalness: 0.15, emissive: 0x3a2806 }), soup: mat(0xb8642a, 0.5), ash: mat(0x6b655f), coal: mat(0x1d1a1a), rock: mat(0x8d8a86), iron: mat(0x3c3a44, 0.6, 0.2), wool: [0x8a3226, 0x2c4672, 0x47602f, 0x5c3a62].map(wool), linen: wool(0xb59f74), under: wool(0x2e241c), pillow: mat(0xc2ad82) };

const add = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; o.raycast = () => {}; g.add(o); return o; };
const tube = (pts: readonly THREE.Vector3[], r: number, n = 14, closed = false): THREE.TubeGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...pts], closed), n, r, 6, closed);
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A cloth lying on the ground, `w` by `d` u, `h` u thick in the middle and down to the ground at its edges, creased, with a band of `trim` across each end. */
function cloth(w: number, d: number, h: number, seed: number, trim: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, d, 16, 22).rotateX(-Math.PI / 2), at = geo.getAttribute('position'), col = new Float32Array(at.count * 3), light = new THREE.Color(trim);
  for (let n = 0; n < at.count; n++) {
    const x = at.getX(n), z = at.getZ(n), u = (2 * x) / w, v = (2 * z) / d;
    const crease = Math.sin(x * 5 + z * 3.1 + seed) * Math.sin(z * 4.3 - x * 1.7 + seed * 2) * 0.035;
    at.setXYZ(n, x + 0.05 * Math.sin(z * 3 + seed) * Math.abs(u), 0.03 + h * (1 - Math.abs(u) ** 5) * (1 - Math.abs(v) ** 7) + crease * (1 - u * u), z + 0.05 * Math.sin(x * 4 + seed) * Math.abs(v));
    const band = Math.abs(Math.abs(v) - 0.78) < 0.07;
    col.set(band ? [light.r, light.g, light.b] : [1, 1, 1], n * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  return geo;
}
/** A bedroll, its head up the screen: a wool blanket over a bigger linen one on a dark hide, and a bundle for a pillow. */
function bedroll(k: number): THREE.Group {
  const g = new THREE.Group();
  add(g, cloth(1.85, 3.05, 0.03, k + 2, 0xffffff), MATS.under, 0, -0.01, 0);
  add(g, cloth(1.55, 2.75, 0.07, k, 0xffffff), MATS.linen, 0, 0, 0);
  add(g, cloth(1.5, 1.95, 0.24, k * 1.7 + 1, 0xd8c08a), MATS.wool[k % 4], 0, 0.02, 0.4).rotation.y = 0.05 * Math.sin(k * 2.3 + 1);
  add(g, new THREE.CapsuleGeometry(0.19, 0.6, 5, 12).rotateZ(Math.PI / 2).scale(1, 0.85, 1.25), MATS.pillow, 0, 0.2, -0.98).rotation.y = 0.12 * Math.cos(k * 1.9);
  return g;
}
/** How high the cord hangs, u, at a share of its length. */
const sag = (u: number): number => 1.15 + 0.3 * (2 * u - 1) ** 2;
/** Two stakes with a sagging cord of bells between them, along its own x; `stretch` gives it its length. */
function bellCord(): THREE.Group {
  const g = new THREE.Group(), most = Math.round(NIGHT.longest / BELLS);
  for (const x of [-1, 1]) add(g, new THREE.CylinderGeometry(0.1, 0.13, 1.7, 7).translate(0, 0.7, 0), MATS.wood, x, 0, 0).rotation.z = x * -0.085;
  add(g, tube(Array.from({ length: 9 }, (_, n) => v(n / 4 - 1, sag(n / 8), 0)), 0.045, 20), MATS.rope, 0, 0, 0);
  const cup = new THREE.LatheGeometry([[0.3, 0], [0.33, 0.03], [0.22, 0.13], [0.17, 0.3], [0.12, 0.38], [0, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)), 14).translate(0, -0.6, 0);
  const bell = mergeGeometries([cup, new THREE.SphereGeometry(0.09, 8, 6).translate(0, -0.62, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.2, 5).translate(0, -0.1, 0)])!;
  for (let n = 1; n < most; n++) add(g, bell, MATS.brass, 0, 0, 0).name = 'bell'; // (it swings from the cord)
  return g;
}
/** Draws a cord out to `half` u either side of its middle; with none, only its first post. */
function stretch(g: THREE.Object3D, half: number): void {
  const [left, right, rope, ...bells] = g.children, n = !half ? 0 : Math.max(3, Math.round((2 * half) / BELLS) - 1);
  left.position.x = -half; right.position.x = half; rope.scale.x = half || 1; right.visible = rope.visible = half > 0;
  bells.forEach((o, k) => { const u = (k + 1) / (n + 1); o.visible = k < n; o.position.set((2 * u - 1) * half, sag(u), 0); });
}
/** A loop of rope on the ground, its line up to a bent stick. */
function snareLoop(): THREE.Group {
  const g = new THREE.Group();
  add(g, tube(Array.from({ length: 10 }, (_, n) => { const a = (n / 10) * 2 * Math.PI; return v(Math.cos(a) * 0.75, 0.05, Math.sin(a) * (0.6 + 0.05 * Math.sin(n * 2.6))); }), 0.085, 40, true), MATS.cord, 0, 0, 0);
  add(g, tube([v(-HALF, 0, 0), v(-HALF + 0.02, 0.9, 0), v(-HALF + 0.35, 1.5, 0), v(-HALF + 0.95, 1.55, 0)], 0.08), MATS.wood, 0, 0, 0);
  add(g, tube([v(-HALF + 0.95, 1.55, 0), v(-0.72, 0.8, 0), v(-0.72, 0.06, 0)], 0.045), MATS.cord, 0, 0, 0);
  add(g, new THREE.SphereGeometry(0.15, 8, 6), MATS.cord, -0.73, 0.1, 0);
  add(g, new THREE.CylinderGeometry(0.07, 0.05, 0.5, 6), MATS.wood, 0.78, 0.2, 0).rotation.z = -0.3;
  return g;
}
/** A pot on a tripod of sticks, over the flames. */
function pot(): THREE.Group {
  const g = new THREE.Group(), top = v(0, 2.7, 0);
  for (let n = 0; n < 3; n++) { const a = (n / 3) * 2 * Math.PI + 0.5; add(g, tube([v(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.45), top.clone().add(v(-Math.cos(a) * 0.14, 0.24, -Math.sin(a) * 0.12))], 0.06, 2), MATS.wood, 0, 0, 0); }
  add(g, tube([top, v(0, 1.95, 0)], 0.025, 2), MATS.iron, 0, 0, 0);
  add(g, new THREE.LatheGeometry([[0, 0], [0.3, 0.04], [0.46, 0.24], [0.45, 0.46], [0.38, 0.56], [0.46, 0.62], [0.4, 0.62], [0.32, 0.55]].map(([x, y]) => new THREE.Vector2(x, y)), 18), MATS.iron, 0, 1.35, 0);
  add(g, new THREE.CircleGeometry(0.4, 18).rotateX(-Math.PI / 2), MATS.soup, 0, 1.88, 0);
  return g;
}
/** Stones in a ring round the fire. */
function hearth(): THREE.Group {
  const g = new THREE.Group();
  for (let n = 0; n < 11; n++) {
    const a = (n / 11) * 2 * Math.PI + 0.2 * Math.sin(n * 5.1), r = 1.12 + 0.07 * Math.sin(n * 3.7), o = add(g, new THREE.DodecahedronGeometry(0.24 + 0.05 * Math.sin(n * 7.3), 0), MATS.rock, Math.cos(a) * r, 0.09, Math.sin(a) * r);
    o.scale.y = 0.72; o.rotation.set(n, n * 2.1, 0);
  }
  return g;
}
/** What a night's fire leaves: a heap of ash with charred ends of wood in it. */
function ash(): THREE.Group {
  const g = new THREE.Group();
  add(g, new THREE.SphereGeometry(0.95, 18, 6, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.16, 0.95), MATS.ash, 0, 0.01, 0);
  for (let n = 0; n < 5; n++) { const a = n * 1.31 + 0.4, o = add(g, new THREE.CylinderGeometry(0.09, 0.12, 0.62 + 0.12 * Math.sin(n * 4), 7).rotateZ(Math.PI / 2 - 0.14), MATS.coal, Math.cos(a) * 0.42, 0.17, Math.sin(a) * 0.4); o.rotation.y = -a + 0.5 * Math.sin(n * 2.2); }
  return g;
}
/** A ring lying on the ground, `r` u wide each way. */
const ring = (r: number): THREE.Mesh => new THREE.Mesh(new THREE.RingGeometry(r - 0.09, r, 72).rotateX(-Math.PI / 2), GHOST);
/** How what isn't there yet is drawn: pale where it can be, red where it can't. */
const HELD = 0.5;
/** How strong it lies over what would be taken up: only a glow, for the cursor is still on what has just been set. */
const TAKES = 0.22;
const GHOST = new THREE.MeshBasicMaterial({ transparent: true, opacity: HELD, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); // (over something that stands there it lies just before it)
const FITS = new THREE.Color(0xffe9b8), NOT = new THREE.Color(0xff4a3a);
const ghostly = (g: THREE.Object3D): THREE.Object3D => { g.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = GHOST; o.castShadow = o.receiveShadow = false; } }); return g; };

type Ground = (x: number, y: number) => THREE.Vector3;
/** Lays a cord of bells between its two ends, on whatever ground they stand. */
function string(o: THREE.Object3D, m: Laid, ground: Ground): void {
  const half = Math.hypot(m.hx, m.hy), y1 = ground(m.x - m.hx, m.y - m.hy).y, y2 = ground(m.x + m.hx, m.y + m.hy).y;
  stretch(o, half); o.position.copy(ground(m.x, m.y)); o.position.y = (y1 + y2) / 2;
  o.rotation.set(0, Math.atan2(-m.hy, m.hx), half ? Math.atan2(y2 - y1, 2 * half) : 0, 'YXZ');
}
/** Lays `o` at m, its front to the fire f. */
function face(o: THREE.Object3D, m: { x: number; y: number }, f: { x: number; y: number }, ground: Ground): void { o.position.copy(ground(m.x, m.y)); o.rotation.y = Math.atan2(m.x - f.x, m.y - f.y); }

export class NightCampView {
  private group = tag(new THREE.Group(), 'props');
  private traps: { what: number; o: THREE.Group }[] = [];
  private pot = pot();
  private ash = ash();
  private lit = 0;
  private t = 0;
  /** What is laid out here: the fire's place, and who has a bed. */
  private laid = '';
  /** The likeness of a camp, and of a bell and a snare, while one is held; made when first asked for. */
  private ghost: { root: THREE.Group; beds: THREE.Object3D[]; seats: THREE.Object3D[]; holds: Record<number, THREE.Object3D> } | null = null;
  /** Where the held camp was last drawn, and how far it still trails its place: the sim finds it a new one a few times a second. */
  private held: THREE.Vector3 | null = null;
  private trail = new THREE.Vector3();
  /** How far each has sat down, 0 to 1. */
  private sat = new Float32Array(MAX_SEATS);

  constructor(private parent: THREE.Object3D) { this.group.name = 'night-camp'; }

  /** All of it, once a frame: the camp that stands, and the likeness of what somebody here is about to put down. */
  draw(w: World, t: number, dt: number, local: (s: number) => boolean, ground: Ground): void {
    this.ease(w, dt);
    if (nightFire(w)) this.sync(w, t, ground); else this.strike();
    this.preview(w, local, ground);
  }

  /** Nothing of it, in a room without nights. */
  hide(): void { this.strike(); if (this.ghost) this.ghost.root.visible = false; }

  /** No camp stands. One may still be held (preview). */
  private strike(): void { this.group.removeFromParent(); MOOD_U.mdFire.value.w = 0; this.lit = 0; }

  private lay(w: World, ground: Ground): void {
    const f = nightFire(w)!, stones = hearth();
    this.group.clear(); this.traps = [];
    stones.position.copy(ground(f.x, f.y)); this.group.add(stones);
    const model = (name: string, m: { x: number; y: number }, size: number, turn: number): void => {
      const o = kitModel(name);
      if (!o) return;
      const g = new THREE.Group(); // (the model's own turn stays its own)
      g.add(o); g.position.copy(ground(m.x, m.y)); g.rotation.y = turn; g.scale.setScalar(size); this.group.add(g);
    };
    for (let s = 0; s < MAX_SEATS; s++) {
      if (!w.seats.active[s]) continue;
      const bed = nightBed(w, s), at = nightSeat(w, s), o = bedroll(s);
      face(o, bed, f, ground); o.rotation.y += Math.PI; // (feet to the fire)
      this.group.add(o);
      const far = Math.hypot(at.x - f.x, at.y - f.y), k = 1 + BEHIND / far;
      model('mossy-log', { x: f.x + (at.x - f.x) * k, y: f.y + (at.y - f.y) * k }, LOG, Math.atan2(at.x - f.x, at.y - f.y));
    }
    for (const o of [this.pot, this.ash]) { o.position.copy(ground(f.x, f.y)); this.group.add(o); }
    moodLitAll(this.group);
  }

  /** The likeness of what somebody here is about to put down; or, over something already set, of what they would take up. */
  private preview(w: World, local: (s: number) => boolean, ground: Ground): void {
    const ahead = campAhead(w), n = w.night, holder = campHolder(w), s = n ? n.hold.findIndex((h, i) => h > HOLD.camp && local(i)) : -1;
    const by = n && s < 0 ? Array.from(n.hold, (_, i) => (local(i) ? trapBy(w, i) : -1)).find((k) => k >= 0) : undefined, takes = by === undefined ? undefined : trapAt(w, by);
    // (somebody else's camp shows once they have asked for it)
    const camp = ahead && !nightFire(w) && (holder < 0 || local(holder)) ? ahead : undefined;
    if (!camp && s < 0 && !takes) { if (this.ghost) this.ghost.root.visible = false; this.held = null; return; }
    if (!this.ghost) {
      const root = new THREE.Group(), beds = Array.from({ length: MAX_SEATS }, (_, k) => ghostly(bedroll(k))), seats = beds.map(() => ghostly(new THREE.Group().add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.7, 9).rotateZ(Math.PI / 2).translate(0, 0.3, 0)))));
      const fire = ghostly(hearth()), bell = ghostly(bellCord()), snare = ghostly(snareLoop());
      fire.add(new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.7, 9).translate(0, 0.85, 0), GHOST), ring(NIGHT.room));
      snare.add(ring(NIGHT.catches));
      root.add(fire, bell, snare, ...beds, ...seats); root.traverse((o) => { o.renderOrder = 4; o.raycast = () => {}; o.position.y += 0; });
      this.ghost = { root, beds, seats, holds: { [HOLD.camp]: fire, [HOLD.bell]: bell, [HOLD.snare]: snare } };
      this.parent.add(tag(root, 'props'));
    }
    const g = this.ghost, up = (o: THREE.Object3D): void => { o.position.y += 0.08; };
    g.root.visible = true;
    const what = camp ? HOLD.camp : takes ? (takes.bell ? HOLD.bell : HOLD.snare) : n!.hold[s], at = camp ?? takes ?? heldLaid(w, s), fits = camp ? camp.fits : !!takes || setsHere(w, s);
    GHOST.color.copy(fits ? FITS : NOT); GHOST.opacity = takes ? TAKES : HELD;
    const now = camp ? ground(at.x, at.y).clone() : null;
    if (now && this.held && now.distanceTo(this.held) < 6) this.trail.add(this.held).sub(now).multiplyScalar(0.75); else this.trail.set(0, 0, 0);
    this.held = now; g.root.position.copy(this.trail);
    for (const [k, o] of Object.entries(g.holds)) { o.visible = +k === what; if (o.visible) { if (camp) o.position.copy(ground(at.x, at.y)); else if (what === HOLD.bell) string(o, at as Laid, ground); else face(o, at, nightFire(w) ?? at, ground); if (!takes) up(o); } }
    for (let k = 0; k < MAX_SEATS; k++) {
      g.beds[k].visible = g.seats[k].visible = !!camp && fits && w.seats.active[k] === 1;
      if (!g.beds[k].visible) continue;
      face(g.beds[k], nightBed(w, k), at, ground); g.beds[k].rotation.y += Math.PI; up(g.beds[k]);
      face(g.seats[k], nightSeat(w, k), at, ground);
    }
  }

  private sync(w: World, t: number, ground: Ground): void {
    const f = nightFire(w)!, laid = `${f.x},${f.y},${w.seats.active.join()}`;
    if (this.laid !== laid) { this.laid = laid; this.lay(w, ground); }
    if (!this.group.parent) this.parent.add(this.group);
    const dt = Math.min(0.1, Math.max(0, t - this.t)), out = fireOut(w);
    this.t = t;
    this.pot.visible = cook(w) >= 0 && !out; this.ash.visible = out;
    for (let k = 0; k < TRAPS; k++) {
      const m = trapAt(w, k), what = m ? (m.bell ? HOLD.bell : HOLD.snare) : HOLD.none, had = this.traps[k];
      if (had && had.what !== what) { had.o.removeFromParent(); delete this.traps[k]; }
      if (!m) continue;
      if (!this.traps[k]) { const o = m.bell ? bellCord() : snareLoop(); moodLitAll(o); this.group.add(o); this.traps[k] = { what, o }; }
      const o = this.traps[k].o;
      if (m.bell) string(o, m, ground); else face(o, m, f, ground);
      o.children.forEach((c, q) => { if (c.name === 'bell') c.rotation.x = m.sprung ? 0.8 * Math.sin(t * 17 + q * 1.3) * Math.max(0, 1 - w.night!.state[1] / 200) : 0; });
    }
    this.lit = Math.max(0, Math.min(1, this.lit + dt));
    const at = ground(f.x, f.y), hour = w.day?.pos[0] ?? HOUR.dusk;
    MOOD_U.mdFire.value.set(at.x, at.y + 1.3, at.z, out ? 0 : this.lit * (hour < HOUR.dark ? LIGHT.night : LIGHT.dusk) * (0.92 + 0.05 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 15.7 + 1.3)));
  }

  /** How far everybody has sat down by the fire, eased. */
  private ease(w: World, dt: number): void { for (let s = 0; s < MAX_SEATS; s++) this.sat[s] = Math.max(0, Math.min(1, this.sat[s] + (w.night?.sit[s] === SIT.sits ? dt : -dt * 1.6) / SITS)); }

  /** Wizard i on their log by the fire, or null. */
  bodyFx(w: World, i: number, now: number): BodyFx | null {
    const k = i < MAX_SEATS && nightFire(w) ? this.sat[i] : 0;
    if (!k) return null;
    const e = k * k * (3 - 2 * k), breath = 0.5 - 0.5 * Math.cos(now * 1.7 + i * 1.3);
    // (hands out to the warmth, or in the lap; now and then they look aside, at the others)
    const warm = 0.5 + 0.5 * Math.sin(now * 0.31 + i * 2.1), aside = Math.sin(now * 0.43 + i * 1.9) ** 3;
    return { lift: SEAT_DOWN * e, lean: 0, away: [0, 1], flash: 0, seated: e, stoop: (0.16 + 0.05 * breath) * e, reach: [0.75 * e, 0.75 * e, -0.75 + 0.55 * warm * warm, 0.25], glance: 0.45 * aside * e };
  }
}
