/**
 * "The spare sun", drawn (sim sun.ts): the pit with its fire and the stones of its lid, the mirrors and the light they throw, the high priest's platform, the
 * light he calls down and holds, the hoods his people throw away, and the burnt meadow. The bodies move by sun-people.ts. All of it is read from the world.
 */
import * as THREE from 'three';
import { HOLDS, MAX_BODIES, MAX_SEATS, MIRRORS, STOP_PHASE, SUN, SUN_PHASE, holdsSpade, hoodless, markerOf, stopsNow, sunNow, type SunNow, type World } from '@wizard-sim/sim';
import craneUrl from '../../../../content/assets/sun/crane.glb?url';
import daisUrl from '../../../../content/assets/sun/dais.glb?url';
import stoneUrl from '../../../../content/assets/sun/lid-stone.glb?url';
import maskUrl from '../../../../content/assets/sun/sun-mask.glb?url';
import mirrorUrl from '../../../../content/assets/sun/sun-mirror.glb?url';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';
import { landName } from '../world/land-look';
import { hash } from './fx/math';
import type { Glow } from './fx/lights';
import { groundSheet, layOver } from './ground-sheet';
import { FIRE, HALO, HAZE, MARK, SCORCH, Shaft } from './sun-light';
import { DAIS } from './sun-people';
import { hoodCloth } from './sun-hood';
import { clearOf } from '../world/relief-map';

type Ground = (x: number, y: number) => THREE.Vector3;
/** The pit, u: where the lid's stones rest and how deep, the shaft under them and how far down its fire lies; stones round the rim. */
const PIT = { ledge: 6.35, down: 1, shaft: 5.05, fire: 2.7, rocks: 36 } as const;
/** The lid: its stones, those that still lie there, and the turn (radians) the first is at. */
const LID = { stones: 8, laid: 5, first: 2.6 } as const;
/** u: the axle of a mirror's dish over the ground, and his heart; and how far down a broken dish hangs (radians). */
const AXLE = 2.1, HEART = 1.55, HANGS = 0.75;
/** u to either side of its middle that a shaft shows, at the dish and at him; the pit's light as it comes out of the ground and past him. */
const WIDE = [1.05, 0.8] as const, HELD = [0.22, 1.25] as const;
/** u from his middle that his hands are, held out, and how high. */
const HANDS = { out: 0.85, high: 1.75 } as const;
/** s that light which came down can still be seen; and u it comes from. */
const FALL = { s: 0.55, high: 11 } as const;
/** u from the pit that the picture's middle may be for it to be drawn; u of burnt and of yellow meadow. */
const SEEN = 90, BURNT = [10, 17.5] as const, BURNT_LAND = [20, 60] as const;
/** What yellow the meadow turns by the land it is on (what lies there is multiplied by it): green grass has far to go, a mountain's is half way there. */
const STRAW = { green: [2.3, 1.2, 0.35], dry: [1.35, 0.95, 0.5] } as const;
/** The wagon's mirror, once the wagon has been stopped, goes up to the pit when nobody is within this of it (u); and a hood by each of those who wait for the sun: u from them; the priest's crown and mask, which are wider: u from him, how large, and how high its middle lies. */
const WAGON = 46, LAID = 1.15, MASK = { off: 1.9, size: 2.45, up: 0.3 } as const;
/** rad that a hood lies turned to either side, so that one looks into it. */
const LIES = 0.8;
/** The spade that is held out: u ahead of whoever holds it, and up. */
const SPADE_AT = { ahead: 0.72, up: 1.22 } as const;
const UP = new THREE.Vector3(0, 1, 0), SPAN = 0.45, across = new THREE.Vector3(), along = new THREE.Vector3(), tilt = new THREE.Quaternion();
/** Lays a hood on the ground as the land lies there, clear of what is drawn of it: on a slope a level one goes half under the grass. */
function lay(o: THREE.Object3D, x: number, y: number, turn: number, ground: (x: number, y: number, out?: THREE.Vector3) => THREE.Vector3): void {
  across.copy(ground(x + SPAN, y)).sub(ground(x - SPAN, y)); along.copy(ground(x, y + SPAN)).sub(ground(x, y - SPAN));
  o.quaternion.setFromAxisAngle(UP, turn).premultiply(tilt.setFromUnitVectors(UP, along.cross(across).normalize()));
  o.position.copy(ground(x, y)); o.position.y += clearOf(o.position.x, o.position.z);
}
const clamp = (k: number): number => Math.max(0, Math.min(1, k)), smooth = (k: number): number => { const c = clamp(k); return c * c * (3 - 2 * c); };
const flat = (shader: { vertexShader: string; fragmentShader: string }, uniforms: Record<string, THREE.IUniform>, more: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial => new THREE.ShaderMaterial({ ...shader, uniforms, transparent: true, depthWrite: false, ...more });

interface Mirror { root: THREE.Group; dish: THREE.Group; whole?: THREE.Object3D; cracked?: THREE.Object3D; broken?: THREE.Object3D; shaft: Shaft; band: Shaft; feed: Shaft; hangs: number }
interface Hood { mesh: THREE.Mesh; i: number; t: number }

export class SunView {
  private readonly group = tag(new THREE.Group(), 'props');
  /** What of it can be anywhere on a land: hoods in the grass, the spade, the wagon's mirror. */ private readonly out = tag(new THREE.Group(), 'props');
  private readonly wagon = new THREE.Group(); private wagonGone = false; private readonly spade = new THREE.Group(); private readonly laid: THREE.Object3D[] = []; private readonly mask = new THREE.Group();
  private readonly mirrors: Mirror[] = [];
  private readonly pit = new THREE.Group(); private readonly stones: THREE.Group[] = []; private readonly plug = new THREE.Group();
  private readonly dais = new THREE.Group(); private readonly crane = new THREE.Group(); private arm: THREE.Object3D | null = null;
  private readonly fire = { uT: { value: 0 }, uDim: { value: 0 }, uR: { value: PIT.shaft } }; private readonly haze = { uT: { value: 0 }, uK: { value: 1 } };
  private readonly scorch = new THREE.Mesh(groundSheet(BURNT[1] * 2 + 4), flat(SCORCH, { uR: { value: new THREE.Vector2(...BURNT) }, uStraw: { value: new THREE.Vector3(1.75, 1.05, 0.45) } }, { polygonOffset: true, polygonOffsetFactor: -1, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor }));
  private readonly held = [new Shaft(false, 11), new Shaft(true, 12), new Shaft(false, 13)] as const;
  private readonly marks: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; shaft: Shaft; k: number; x: number; y: number; hit: number }[] = [];
  private readonly hoods: Hood[] = []; private readonly hoodGeo: THREE.BufferGeometry; private readonly hoodMat = new THREE.MeshStandardMaterial({ color: '#b98224', roughness: 0.95, side: THREE.DoubleSide, vertexColors: true });
  private readonly aura = new Shaft(false, 21, true); private readonly halo = this.glows(); private readonly knot = this.glows();
  /** Bits of a broken dish in the grass, by mirror. */ private readonly shards: THREE.InstancedMesh[] = [];
  private def: World['def'] | null = null; private t = -1; private spot = new THREE.Vector3();

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'spare-sun';
    const load = (url: string, use: (scene: THREE.Group) => void): void => { void modelLoader().loadAsync(url).then(({ scene }) => {
      scene.traverse((o) => { o.raycast = () => {}; const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; moodLit(m.material as THREE.Material); } });
      use(scene);
    }).catch((e) => console.warn(`no ${url} to draw`, e)); };
    const add = (s: Shaft): Shaft => { this.group.add(s.mesh); return s; };
    for (let k = 0; k < MIRRORS; k++) {
      const m: Mirror = { root: new THREE.Group(), dish: new THREE.Group(), shaft: add(new Shaft(false, k * 3)), band: add(new Shaft(true, k * 3 + 1)), feed: add(new Shaft(false, k * 3 + 2)), hangs: -1 };
      m.root.add(m.dish); this.mirrors.push(m); this.group.add(m.root);
    }
    load(mirrorUrl, (s) => { for (const m of this.mirrors) {
      const c = s.clone(); for (const o of [...c.children]) if (o.name.startsWith('dish')) {
        m.dish.position.copy(o.position); o.position.set(0, 0, 0); m.dish.add(o);
        if (o.name === 'dish') m.whole = o; else if (o.name === 'dish-cracked') m.cracked = o; else m.broken = o;
        o.traverse((q) => { const e = q as THREE.Mesh; const mat = e.material as THREE.MeshStandardMaterial | undefined; if (e.isMesh && mat?.name === 'brass' && o.name !== 'dish-broken') { const lit = mat.clone(); lit.emissive = new THREE.Color('#ffb03a'); lit.emissiveMap = mat.map; lit.emissiveIntensity = 1.5; moodLit(lit); e.material = lit; } });
      }
      m.root.add(c);
    } const c = s.clone(); for (const o of c.children) if (o.name.startsWith('dish')) o.visible = o.name === 'dish'; this.wagon.add(c); });
    load(stoneUrl, (s) => { for (const g of this.stones) g.add(s.clone()); });
    load(daisUrl, (s) => this.dais.add(s));
    load(maskUrl, (s) => { s.rotation.x = -Math.PI / 2 + 0.16; s.scale.setScalar(MASK.size); this.mask.add(s); });
    load(craneUrl, (s) => { this.crane.add(s); this.arm = s.getObjectByName('arm') ?? null; });
    this.digs();
    this.group.add(this.pit, this.dais, this.crane, this.scorch, add(this.held[0]).mesh, add(this.held[1]).mesh, add(this.held[2]).mesh, add(this.aura).mesh, this.halo, this.knot);
    for (let k = 0; k < MIRRORS; k++) { const s = this.breaks(k); this.shards.push(s); this.mirrors[k].root.add(s); }
    this.out.name = 'spare-sun-about'; this.spadeMade(); this.wagon.visible = this.spade.visible = false; this.out.add(this.wagon, this.spade);
    this.scorch.raycast = () => {}; this.scorch.renderOrder = -1;
    moodLit(this.hoodMat); this.hoodGeo = hoodCloth();
  }

  /** A spade as wide as both hands hold it: along x, its blade to +x. */
  private spadeMade(): void {
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5f36', roughness: 0.9 }), iron = new THREE.MeshStandardMaterial({ color: '#8d939c', roughness: 0.5, metalness: 0.3 });
    const put = (g: THREE.BufferGeometry, m: THREE.Material): void => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.raycast = () => {}; this.spade.add(o); };
    moodLit(wood); moodLit(iron);
    put(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 7).rotateZ(Math.PI / 2).translate(-0.15, 0, 0), wood); put(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 7).rotateX(Math.PI / 2).translate(-0.83, 0, 0), wood);
    put(new THREE.BoxGeometry(0.52, 0.045, 0.4).translate(0.78, 0, 0), iron); put(new THREE.CylinderGeometry(0.2, 0.2, 0.045, 12, 1, false, 0, Math.PI).translate(1.04, 0, 0), iron);
  }

  /** What lies and stands elsewhere on a land: the wagon's mirror till it is taken up to the pit, the spade in the hands that hold it out, hoods by those on the hill. */
  private about(w: World, drawnAt: (i: number) => readonly [number, number], ground: Ground, eye: THREE.Vector3): void {
    const m = markerOf(w.def, 'wagon-mirror');
    if (m) {
      const won = stopsNow(w).some((s) => s.id === 'haulers' && s.phase === STOP_PHASE.won), at = this.wagon.position;
      if (!won) this.wagonGone = false; else if (Math.hypot(eye.x - at.x, eye.z - at.z) > WAGON) this.wagonGone = true;
      this.wagon.visible = !this.wagonGone; for (const o of this.wagon.children[0]?.children ?? []) if (o.name.startsWith('dish')) o.visible = o.name === (won ? 'dish-cracked' : 'dish');
    }
    let i = MAX_SEATS; while (i < MAX_BODIES && !holdsSpade(w, i)) i++;
    this.spade.visible = i < MAX_BODIES;
    if (i < MAX_BODIES) { const [x, y] = drawnAt(i), a = w.bodies.face[i] * Math.PI * 2; this.spade.position.copy(ground(x + Math.cos(a) * SPADE_AT.ahead, y + Math.sin(a) * SPADE_AT.ahead)); this.spade.position.y += SPADE_AT.up; this.spade.rotation.y = -a + Math.PI / 2; }
    const over = !!w.trip && sunNow(w)!.phase === SUN_PHASE.won;
    if (over && !this.laid.length) for (let k = 0; k < 4; k++) {
      const p = markerOf(w.def, `calm-hill-${k}`); if (!p) break;
      const h = new THREE.Mesh(this.hoodGeo, this.hoodMat), a = k ? 2.4 + k * 0.5 : -2.5, off = k ? LAID : MASK.off, o = k ? h : this.mask, x = p.x + Math.cos(a) * off, y = p.y + Math.sin(a) * off; if (k) lay(h, x, y, LIES * Math.sin(k * 4.1), ground); else { o.position.copy(ground(x, y)); o.position.y += MASK.up; o.rotation.y = 0.5; } h.castShadow = h.receiveShadow = true; h.raycast = () => {}; this.laid.push(o); this.out.add(o);
    }
    for (const h of this.laid) h.visible = over;
  }

  /** A disc of light behind something, turned to the camera. */
  private glows(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flat(HALO, { uT: { value: 0 }, uK: { value: 0 }, uS: { value: 1 } }, { blending: THREE.AdditiveBlending })); m.raycast = () => {}; m.frustumCulled = false; m.visible = false; m.renderOrder = 2; return m;
  }
  private glowsAt(m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>, at: THREE.Vector3, size: number, k: number): void { m.visible = k > 0.004; m.position.copy(at); const u = m.material.uniforms; u.uK.value = k; u.uS.value = size; u.uT.value = this.t; }
  private breaks(seed: number): THREE.InstancedMesh {
    const g = new THREE.ConeGeometry(0.3, 0.05, 3).toNonIndexed(), mat = new THREE.MeshStandardMaterial({ color: '#8a6c3c', roughness: 0.5, flatShading: true }); g.computeVertexNormals(); moodLit(mat);
    const all = new THREE.InstancedMesh(g, mat, 9), o = new THREE.Object3D();
    for (let k = 0; k < 9; k++) { const r = (n: number): number => hash(seed * 31 + k * 7.3 + n), a = (r(1) - 0.5) * 2.4, d = 0.7 + 2 * r(2); o.position.set(Math.sin(a) * d, 0.1, 0.8 + Math.cos(a) * d); o.rotation.set(0.5 * (r(3) - 0.5), r(4) * 6, 0.5 * (r(5) - 0.5)); o.scale.set(0.6 + r(6), 1, 0.5 + 0.7 * r(7)); o.updateMatrix(); all.setMatrixAt(k, o.matrix); }
    all.castShadow = all.receiveShadow = true; all.raycast = () => {}; all.visible = false; return all;
  }

  /** The hole: earth down to the ledge, the old stone shaft, its fire, stones round the rim, and places for the lid's. */
  private digs(): void {
    const lit = (color: string, side: THREE.Side = THREE.FrontSide): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, side, vertexColors: true }); moodLit(m); return m; };
    // turned on a lathe from the meadow inwards; glowing from below, so the deeper the warmer
    const turned = (line: readonly (readonly [r: number, y: number, color: string])[], rough: number, seed: number): THREE.Mesh => {
      const N = 72, at: number[] = [], col: number[] = [], index: number[] = [], c = new THREE.Color();
      line.forEach(([r, y, color], k) => { for (let n = 0; n <= N; n++) { const a = ((n % N) / N) * Math.PI * 2, q = r + rough * (hash((n % N) * 1.7 + k * 31 + seed) - 0.5); at.push(Math.cos(a) * q, y + (k && k < line.length - 1 ? rough * 0.5 * (hash((n % N) * 2.9 + k * 17 + seed) - 0.5) : 0), Math.sin(a) * q); c.set(color).multiplyScalar(0.85 + 0.3 * hash((n % N) * 3.3 + k * 7)); col.push(c.r, c.g, c.b); if (k && n < N) { const p = (k - 1) * (N + 1) + n, o = p + N + 1; index.push(p, o, p + 1, p + 1, o, o + 1); } } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
      const m = new THREE.Mesh(g, lit('#ffffff', THREE.DoubleSide)); m.receiveShadow = true; m.raycast = () => {}; return m;
    };
    const earth = turned([[8.5, -0.02, '#5a4a30'], [7.8, 0.1, '#5f4a33'], [6.95, 0.02, '#5a4130'], [6.7, -0.45, '#6b4630'], [PIT.ledge, -PIT.down, '#80523a'], [PIT.shaft + 0.35, -PIT.down - 0.02, '#8a6a62']], 0.28, 1);
    const shaft = turned([[PIT.shaft + 0.35, -PIT.down, '#a08a8c'], [PIT.shaft, -PIT.down + 0.04, '#b79a92'], [PIT.shaft - 0.02, -1.6, '#c58a5c'], [PIT.shaft - 0.05, -PIT.fire, '#ff9a3c']], 0.05, 9);
    const fire = new THREE.Mesh(new THREE.CircleGeometry(PIT.shaft, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...FIRE, uniforms: this.fire })); fire.position.y = -PIT.fire;
    const haze = new THREE.Mesh(new THREE.CylinderGeometry(PIT.shaft + 1.2, PIT.shaft, 5, 40, 1, true), flat(HAZE, this.haze, { side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); haze.position.y = 1.4; haze.renderOrder = 2;
    // the old stones turned up out of it, all round the rim: broken blocks, each knocked out of shape its own way
    for (let kind = 0; kind < 3; kind++) {
      const geo = new THREE.IcosahedronGeometry(0.5, 1), p = geo.getAttribute('position'), n = PIT.rocks / 3, o = new THREE.Object3D(), c = new THREE.Color();
      for (let v = 0; v < p.count; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v), at = Math.round(x * 90) * 7 + Math.round(y * 90) * 131 + Math.round(z * 90) * 17 + kind * 53, q = 0.8 + 0.42 * hash(at); p.setXYZ(v, Math.max(-0.4, Math.min(0.42, x * q)), Math.max(-0.35, Math.min(0.33, y * q)), Math.max(-0.4, Math.min(0.4, z * q))); }
      geo.computeVertexNormals();
      const mat = lit('#ffffff'); mat.vertexColors = false; mat.flatShading = true;
      const all = new THREE.InstancedMesh(geo, mat, n);
      for (let k = 0; k < n; k++) {
        const u = k * 3 + kind, a = ((u + 0.7 * hash(u * 1.3)) / PIT.rocks) * Math.PI * 2, r = 7.3 + 0.55 * hash(u * 3 + 1), size = 0.9 + 0.95 * hash(u * 5 + 2);
        o.position.set(Math.cos(a) * r, 0.08 * size, Math.sin(a) * r); o.rotation.set(0.5 * (hash(u + 4) - 0.5), Math.PI / 2 - a + 0.7 * (hash(u + 9) - 0.5), 0.5 * (hash(u + 5) - 0.5)); o.scale.set(size * 1.45, size * 0.85, size); o.updateMatrix();
        all.setMatrixAt(k, o.matrix); all.setColorAt(k, c.set('#81779a').lerp(new THREE.Color('#8f8480'), hash(u + 7)).multiplyScalar(0.8 + 0.35 * hash(u + 2)));
      }
      all.castShadow = all.receiveShadow = true; all.raycast = () => {}; this.pit.add(all);
    }
    for (let k = 0; k < LID.stones; k++) { const g = new THREE.Group(); this.stones.push(g); this.pit.add(g); }
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.72, 20).translate(0, 0.36, 0), new THREE.MeshStandardMaterial({ color: '#8c7f92', roughness: 0.95 })); moodLit(plug.material); plug.castShadow = plug.receiveShadow = true; this.plug.add(plug);
    for (const m of [fire, haze, plug]) m.raycast = () => {};
    this.pit.add(earth, shaft, fire, haze, this.plug);
  }

  private place(w: World, ground: Ground): void {
    this.def = w.def;
    const at = (id: string): { x: number; y: number } => markerOf(w.def, id)!, pit = at('pit'), dais = at('dais');
    this.spot.copy(ground(pit.x, pit.y)); this.pit.position.copy(this.spot); this.scorch.position.copy(this.spot); layOver(this.scorch.geometry, this.spot);
    const land = !!markerOf(w.def, 'tale-cult'), [black, straw] = land ? BURNT_LAND : BURNT, wagon = markerOf(w.def, 'wagon-mirror');
    if (land) { this.scorch.geometry.dispose(); this.scorch.geometry = groundSheet(straw * 2 + 4); layOver(this.scorch.geometry, this.spot); }
    const burnt = (this.scorch.material as THREE.ShaderMaterial).uniforms; burnt.uR.value.set(black, straw); if (land) burnt.uStraw.value.set(...STRAW[landName() ? 'dry' : 'green']);
    if (wagon) { this.wagon.position.copy(ground(wagon.x, wagon.y)); this.wagon.rotation.y = 0.25; } for (const h of this.laid.splice(0)) h.removeFromParent(); this.wagonGone = false;
    this.dais.position.copy(ground(dais.x, dais.y));
    this.mirrors.forEach((m, k) => { const p = at(`mirror-${k}`); m.root.position.copy(ground(p.x, p.y)); m.root.rotation.y = Math.atan2(dais.x - p.x, dais.y - p.y); });
    const c = at('crane'); this.crane.position.copy(ground(c.x, c.y)); this.crane.rotation.y = Math.atan2(pit.x - c.x, pit.y - c.y);
  }

  hide(): void { this.group.removeFromParent(); this.out.removeFromParent(); this.forgets(); this.t = -1; }
  /** What it keeps of what happened, when the fight is another one. */
  private forgets(): void { for (const h of this.hoods) h.mesh.removeFromParent(); this.hoods.length = 0; for (const m of this.marks) m.k = m.hit = 0; for (const m of this.mirrors) m.hangs = -1; }

  sync(w: World, alpha: number, drawnAt: (i: number) => readonly [number, number], ground: Ground, eye: THREE.Vector3, glow: Glow): void {
    const q = sunNow(w)!, t = (w.clock[0] + alpha) / 60, dt = this.t < 0 || t < this.t ? 0 : Math.min(0.1, t - this.t);
    if (t < this.t - 5) this.forgets(); // (further back than a rollback goes: it is played from its start again)
    this.t = t;
    if (this.def !== w.def) this.place(w, ground);
    if (!this.out.parent) this.parent.add(this.out);
    this.throws(w, t, dt, drawnAt, ground); this.about(w, drawnAt, ground, eye);
    if (Math.hypot(eye.x - this.spot.x, eye.z - this.spot.z) > SEEN) { this.group.removeFromParent(); return; }
    if (!this.group.parent) this.parent.add(this.group);
    const [px, py] = q.priest >= 0 ? drawnAt(q.priest) : [0, 0], foot = ground(px, py).clone(), onDais = Math.hypot(foot.x - this.dais.position.x, foot.z - this.dais.position.z) < 2;
    if (onDais) foot.y += DAIS;
    const heart = foot.clone(); heart.y += HEART;
    this.lid(q, t, glow);
    this.shines(w, q, t, dt, heart, ground);
    this.holds(w, q, t, alpha, heart, ground);
    this.falls(q, t, dt, ground);
    this.aura.set(foot.clone().setY(foot.y + 1.6), foot.clone().setY(foot.y + 6.5), [1.5, 1], q.lit ? 0.5 : 0, t, [2, 4]);
    this.glowsAt(this.halo, heart.clone().setY(heart.y + 0.75), 3.4, q.lit ? 1 : 0);
    // (before him, or his own front would be the one thing that no light falls on)
    if (q.lit) glow(heart.clone().add(new THREE.Vector3(0, 1.6, 2.2)), 0xffc873, 34, 9, 1.6);
  }

  private lid(q: SunNow, t: number, glow: Glow): void {
    const open = LID.stones - LID.laid, k = q.lid;
    this.stones.forEach((g, n) => {
      // (the last stones come one after another from the side the crane stands on, and drop the last bit)
      const last = n - LID.laid, u = last < 0 ? 1 : smooth(k * (open + 0.6) - last), out = 1 - u;
      g.visible = last < 0 || k > 0.001 && u > 0.001; g.rotation.y = LID.first - (n / LID.stones) * Math.PI * 2;
      g.position.set(Math.sin(g.rotation.y) * out * 5, -PIT.down + out * 1.6, Math.cos(g.rotation.y) * out * 5);
    });
    const p = smooth((k - 0.9) / 0.1); this.plug.visible = p > 0.001; this.plug.position.y = -PIT.down + (1 - p) * 2;
    if (this.arm) this.arm.rotation.y = 0.12 * Math.sin(t * 0.4);
    this.fire.uT.value = this.haze.uT.value = t; this.fire.uDim.value = 0.5 * k; this.haze.uK.value = 1 - smooth(k * 1.1);
    if (k < 0.95) glow(this.spot.clone().setY(this.spot.y + 1.2), 0xff9a3a, 60 * (1 - k) * (0.92 + 0.08 * Math.sin(t * 3.1) * Math.sin(t * 1.3)), 17, 1.5);
  }

  private shines(w: World, q: SunNow, t: number, dt: number, heart: THREE.Vector3, ground: Ground): void {
    q.mirrors.forEach((s, k) => {
      const m = this.mirrors[k], up = s.body >= 0, from = m.root.position.clone(); from.y += AXLE;
      // hit, it swings a little on its axle; broken, it hangs forward
      m.hangs = m.hangs < 0 ? +!up : clamp(m.hangs + (up ? -dt : dt) / 0.5);
      const since = up ? (w.clock[0] - w.bodies.lastHit[s.body]) / 60 : 9, shakes = since >= 0 && since < 0.8 ? 0.09 * Math.sin(since * 38) * (1 - since / 0.8) : 0;
      const way = heart.clone().sub(from), l = way.length() || 1; way.divideScalar(l);
      m.dish.rotation.x = -Math.asin(way.y) + shakes + HANGS * smooth(m.hangs);
      this.shards[k].visible = !up;
      if (m.whole) { m.whole.visible = up && !s.cracked && s.whole > 0.5; m.cracked!.visible = up && !m.whole.visible; m.broken!.visible = !up; }
      if (!up) { m.shaft.hide(); m.band.hide(); m.feed.hide(); return; }
      const a = markerOf(w.def, `mirror-${k}`)!, d = Math.hypot(heart.x - from.x, heart.z - from.z) || 1, far = Math.min(1, s.reach / d), to = from.clone().lerp(heart, far), wide = WIDE[0] + (WIDE[1] - WIDE[0]) * far;
      from.addScaledVector(way, 0.35);
      m.shaft.set(from, to, [WIDE[0], wide], 1, t, [0.3, s.stopped ? 0.15 : 0.8]);
      const g0 = ground(a.x, a.y).clone(), g1 = g0.clone().lerp(ground(a.x + (heart.x - g0.x), a.y + (heart.z - g0.z)), far); g0.y += 0.07; g1.y = g0.y;
      m.band.set(g0, g1, [SUN.beam.wide + 0.25, SUN.beam.wide + 0.25], 1, t, [1.6, 0.5]);
      // (where it has its light from: out of the pit, thin)
      const out = this.spot.clone(); out.y -= 1; m.feed.set(out, from, [0.9, 0.7], 0.32, t, [1.5, 0.6]);
    });
  }

  private holds(w: World, q: SunNow, t: number, alpha: number, heart: THREE.Vector3, ground: Ground): void {
    const [near, band, past] = this.held;
    if (q.holds !== HOLDS.warns && q.holds !== HOLDS.on) { near.hide(); band.hide(); past.hide(); this.knot.visible = false; return; }
    const a = q.turn * Math.PI * 2, warns = q.holds === HOLDS.warns, k = warns ? 0.5 * clamp((q.holdT + alpha / 60) / SUN.holds.warns) : 1, dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const p = markerOf(w.def, 'pit')!, out = this.spot.clone(); out.y -= 1.2;
    // it narrows into his hands, and goes on from them
    const hands = heart.clone().addScaledVector(dir, HANDS.out); hands.y += HANDS.high - HEART;
    near.set(out, hands, [1.7, HELD[0]], k, t, [1.2, 0.1]); this.glowsAt(this.knot, hands, warns ? 0.6 + k : 1.5, 0.6 + 0.9 * k);
    if (warns) { band.hide(); past.hide(); return; }
    const r = Math.max(SUN.edge.r + 0.1, q.reach), end = this.spot.clone().addScaledVector(dir, r); end.y = ground(p.x + dir.x * r, p.y + dir.z * r).y + 0.5;
    const g0 = this.spot.clone().addScaledVector(dir, SUN.edge.r), g1 = end.clone(); g0.y += 0.07; g1.y -= 0.43;
    past.set(hands, end, HELD, 1.15, t, [0.1, 3.5]); band.set(g0, g1, [SUN.beam.wide + 0.25, SUN.beam.wide + 0.35], 1.25, t, [0.4, 2.2]);
  }

  private falls(q: SunNow, t: number, dt: number, ground: Ground): void {
    for (const m of this.marks) if (m.k > 0 && !q.marks.some((c) => c.x === m.x && c.y === m.y)) { m.hit = m.k > 0.9 ? 1 : 0; m.k = 0; }
    for (const c of q.marks) {
      let m = this.marks.find((n) => n.k > 0 && n.x === c.x && n.y === c.y) ?? this.marks.find((n) => n.k <= 0 && n.hit <= 0);
      if (!m) {
        const R = SUN.falls.r, mesh = new THREE.Mesh(groundSheet(R * 2 + 0.6), flat(MARK, { uK: { value: 0 }, uHit: { value: 0 }, uT: { value: 0 }, uR: { value: R } }, { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2 }));
        mesh.raycast = () => {}; m = { mesh, shaft: new Shaft(false, 30 + this.marks.length, true), k: 0, x: 0, y: 0, hit: 0 }; this.marks.push(m); this.group.add(mesh, m.shaft.mesh);
      }
      m.x = c.x; m.y = c.y; m.k = Math.max(1e-3, c.k); m.hit = 0;
    }
    for (const m of this.marks) {
      if (m.hit > 0 && m.k <= 0) m.hit = Math.max(0, m.hit - dt / FALL.s);
      m.mesh.visible = m.k > 0 || m.hit > 0; if (!m.mesh.visible) { m.shaft.hide(); continue; }
      const at = ground(m.x, m.y).clone(), u = m.mesh.material.uniforms; m.mesh.position.copy(at); layOver(m.mesh.geometry, at);
      u.uK.value = m.k; u.uHit.value = m.hit * m.hit; u.uT.value = t;
      const top = at.clone(); top.y += FALL.high; const R = SUN.falls.r;
      m.shaft.set(at, top, m.hit > 0 ? [R * (0.6 + 0.4 * m.hit), R * 0.8] : [R * 0.7, R * 0.4], m.hit > 0 ? 2.6 * m.hit : 0.5 * m.k * m.k, t, [1.1, FALL.high * 0.6]);
    }
  }

  /** The hoods: up off their heads, over, and down on the grass, where they lie till there are too many. */
  private throws(w: World, t: number, dt: number, drawnAt: (i: number) => readonly [number, number], ground: Ground): void {
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const h = hoodless(w, i);
      if (!h || h.t > 0.5 || this.hoods.some((o) => o.i === i && t - o.t < 1.5)) continue;
      const mesh = this.hoods.length < 14 ? new THREE.Mesh(this.hoodGeo, this.hoodMat) : this.hoods.shift()!.mesh, [x, y] = drawnAt(i);
      mesh.castShadow = mesh.receiveShadow = true; mesh.raycast = () => {}; this.out.add(mesh); mesh.position.copy(ground(x, y)); mesh.userData.at = [x, y]; this.hoods.push({ mesh, i, t });
    }
    void dt;
    for (const o of this.hoods) {
      const u = clamp((t - o.t) / 0.75), [x, y] = o.mesh.userData.at as [number, number], a = hash(o.i * 3.7 + Math.floor(o.t)) * Math.PI * 2, p = ground(x + Math.cos(a) * 1.3 * u, y + Math.sin(a) * 1.3 * u);
      o.mesh.visible = t >= o.t; if (u >= 1) { lay(o.mesh, x + Math.cos(a) * 1.3, y + Math.sin(a) * 1.3, LIES * Math.sin(a), ground); continue; }
      o.mesh.position.set(p.x, p.y + (1 - u) * 1.75 + 1.6 * 4 * u * (1 - u) * 0.6, p.z); o.mesh.rotation.set((1 - u) * 4.2, LIES * Math.sin(a), (1 - u) * 0.8, 'YXZ');
    }
  }
}
