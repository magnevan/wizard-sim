/**
 * The ward line's fight, drawn in grey (sim flame.ts): the well under the first pylon, the log cart that sinks and chars
 * as it burns, tongues of flame while it is alight (lower while it is stamped on), a bar over it for how much has burned,
 * and a volley: the stretch it will land on tinted from the shout (each archer's share of it), the ground each pane
 * shelters marked safe, then its arrows, which stop at the glass, or burst on a pane right in front of the archers. The ditch gets a dark floor, so it reads as one. All of it is read from w.flame, so a
 * rollback needs nothing undone. The pylons and the ditch are the scene's.
 * In the opening (the same fight at its dark pylon) the ditch is the map's gully, and the cart rolls onto the road as the glass comes.
 */
import * as THREE from 'three';
import { CART, FLAME, FLAME_PHASE, cartComing, flameOn, hauling, type FlameSite, FS, FW, MAX_WALLS, T, WALL, archerShare, arrowsOf, muzzled, shelter, stamping, warnTicks, type World } from '@wizard-sim/sim';

const TRUNKS = 9, FLAMES = 14, BAR = 5;
/** Arrows drawn in a rank, how fast they fall (u a tick), how far they come from the north for each u they fall, and ticks they stay in the ground. */
const PER_RANK = 40, FALL = 0.45, LEAN = 1.1, STUCK = 40;
/** u south of the line the tint and the arrows reach: the whole stretch. */
const DEPTH = 18;
const WOOD = new THREE.Color(0x8a8378), CHAR = new THREE.Color(0x26211e);
/** The ditch's two lengths, x from and to, either side of the causeway, and how far its floor lies below the lawn, u. */
const DITCH = [[-42, -34], [-22, 42]] as const, DITCH_DEEP = 3.2;
/** The ropes on the pylon: at most this many, how far out and how high on its lying arm they are tied, and how high a goblin holds them, u. */
const ROPES = 4, TIED = [2.5, 0.75] as const, HANDS = 1;
/** The well's lamp and vessels, lit; and how many vessels stand round it. */
const LAMP = 0xfff2d8, VESSELS = 6;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class FlameView {
  private group = new THREE.Group();
  private cart = new THREE.Group();
  private trunks = new THREE.Group();
  private bar = new THREE.Group();
  private flames: THREE.Mesh[] = [];
  private wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.95, emissive: 0xff5a10, emissiveIntensity: 0 });
  private fill: THREE.Mesh;
  private light = new THREE.PointLight(0xff7a20, 0, 16, 1.4);
  private well = new THREE.Group();
  private core = new THREE.MeshBasicMaterial({ color: LAMP });
  private vessels: THREE.MeshBasicMaterial[] = [];
  private zone: THREE.Mesh[] = [];
  private tint = new THREE.MeshBasicMaterial({ color: 0xff3a20, transparent: true, opacity: 0, depthWrite: false });
  private safe: THREE.InstancedMesh;
  private ditch: THREE.Mesh[] = [];
  private feed: THREE.Mesh;
  private arrows: THREE.InstancedMesh;
  private ropes: THREE.Mesh[] = [];

  constructor(parent: THREE.Object3D, readonly site: FlameSite) {
    const w = CART[1] - CART[0];
    for (let n = 0; n < TRUNKS; n++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(2.6 + (n % 3) * 0.5, 0.5, 0.55), this.wood);
      t.position.set(-w / 2 + 1.5 + ((n * 5) % TRUNKS) * ((w - 3) / (TRUNKS - 1)), 0.55 + (n % 3) * 0.36, ((n * 7) % 5 - 2) * 0.28);
      t.rotation.set(0, ((n * 11) % 7 - 3) * 0.22, ((n * 3) % 5 - 2) * 0.08);
      t.castShadow = true;
      this.trunks.add(t);
    }
    for (const x of [-2.4, 2.4]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 14).rotateX(Math.PI / 2), this.wood);
      wheel.position.set(x, 0.7, 0.95);
      this.trunks.add(wheel);
    }
    const flame = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, depthWrite: false });
    const tongue = new THREE.ConeGeometry(0.34, 1.6, 6).translate(0, 0.8, 0);
    for (let n = 0; n < FLAMES; n++) {
      const m = new THREE.Mesh(tongue, flame);
      m.position.set(-w / 2 + 0.6 + n * ((w - 1.2) / (FLAMES - 1)), 0.6, ((n * 5) % 3 - 1) * 0.5);
      this.flames.push(m);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(BAR + 0.14, 0.34, 0.1), new THREE.MeshBasicMaterial({ color: 0x14100e }));
    this.fill = new THREE.Mesh(new THREE.BoxGeometry(1, 0.22, 0.12).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xff5a1a }));
    this.fill.position.set(-BAR / 2, 0, 0.02);
    // a flame beside it: what the bar counts is how much has burned
    const mark = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 8), new THREE.MeshBasicMaterial({ color: 0xff8a2a }));
    mark.position.set(-BAR / 2 - 0.55, 0.15, 0);
    this.bar.add(back, this.fill, mark);
    this.bar.position.set(0, 0.5, 2);
    this.light.position.y = 2;
    this.cart.add(this.trunks, ...this.flames, this.bar, this.light);

    // no water in it: a low stone socket with a dead lamp, and round it small vessels that light one after another
    const stone = new THREE.MeshStandardMaterial({ color: 0x8b877f, roughness: 0.9 }), socket = new THREE.MeshStandardMaterial({ color: 0x34332f, roughness: 0.8 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.22, 24), stone), dish = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 20), socket);
    base.position.y = 0.11; dish.position.y = 0.24;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), this.core);
    lamp.position.y = 0.42;
    this.well.add(base, dish, lamp);
    const cup = new THREE.CylinderGeometry(0.15, 0.12, 0.42, 10);
    for (let n = 0; n < VESSELS; n++) {
      const a = (n / VESSELS) * Math.PI * 2, m = new THREE.Mesh(cup, new THREE.MeshBasicMaterial());
      m.position.set(Math.cos(a) * 0.86, 0.43, Math.sin(a) * 0.86);
      this.vessels.push(m.material);
      this.well.add(m);
    }
    // its feed to the pylon, lit once it is steady
    const dx = site.pylon - site.well[0], dy = FLAME.lineY + 1 - site.well[1], long = Math.hypot(dx, dy);
    this.feed = new THREE.Mesh(new THREE.BoxGeometry(long, 0.06, 0.28).translate(long / 2, 0, 0), this.core);
    this.feed.rotation.y = -Math.atan2(dy, dx);
    this.feed.position.y = 0.06;
    this.well.add(this.feed);

    const [a, b] = FLAME.stretch;
    const share = new THREE.PlaneGeometry((b - a) / FLAME.archers.length, DEPTH).rotateX(-Math.PI / 2);
    this.zone = FLAME.archers.map(() => new THREE.Mesh(share, this.tint));
    this.arrows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 1.3, 0.09).translate(0, 0.65, 0), new THREE.MeshStandardMaterial({ color: 0x4a3826 }), PER_RANK * FLAME.ranks);
    this.arrows.frustumCulled = false;
    const rope = new THREE.CylinderGeometry(0.07, 0.07, 1, 6).rotateZ(Math.PI / 2).translate(0.5, 0, 0), hemp = new THREE.MeshStandardMaterial({ color: 0xa8843f, roughness: 1 });
    if (!site.grey) for (let n = 0; n < ROPES; n++) { const m = new THREE.Mesh(rope, hemp); m.castShadow = true; this.ropes.push(m); }
    const shade = new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.55, depthWrite: false });
    this.safe = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade, MAX_WALLS);
    this.safe.frustumCulled = false;
    const dark = new THREE.MeshBasicMaterial({ color: 0x10181c });
    if (site.grey) for (const [x0, x1] of DITCH) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 6).rotateX(-Math.PI / 2), dark);
      m.userData.x = (x0 + x1) / 2;
      this.ditch.push(m);
    }
    this.group.add(this.cart, this.well, ...this.zone, this.arrows, this.safe, ...this.ditch, ...this.ropes);
    parent.add(this.group);
  }

  hide(): void { this.group.visible = false; }

  dispose(): void { this.group.removeFromParent(); this.group.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); }); }

  sync(w: World, now: number, world: (x: number, y: number) => THREE.Vector3): void {
    const f = w.flame, t = now / 1000, o = this.site;
    this.group.visible = flameOn(w);
    if (!f || !flameOn(w)) return;
    // every place here is counted from the fight's origin, as in FLAME
    const ground = (x: number, y: number): THREE.Vector3 => world(o.x + x, o.y + y);
    const coming = cartComing(w);
    const burned = f.wedge[FW.burned], lit = !!f.wedge[FW.lit];
    this.cart.visible = coming !== undefined;
    this.cart.position.copy(ground((CART[0] + CART[1]) / 2, FLAME.lineY - (coming ?? 0)));
    let stamped = false;
    if (lit) for (let i = 0; i < w.bodies.kind.length; i++) if (f.tag[i] && stamping(w, i)) stamped = true;
    // ash: what is left lies flat and black
    this.trunks.scale.y = 1 - 0.85 * burned;
    this.wood.color.copy(WOOD).lerp(CHAR, Math.min(1, burned * 1.4));
    this.wood.emissiveIntensity = lit ? (stamped ? 0.15 : 0.35 + 0.1 * Math.sin(t * 9)) : 0;
    this.flames.forEach((m, n) => {
      m.visible = lit;
      m.scale.setScalar(stamped ? 0.35 : 0.8 + 0.35 * Math.sin(t * 11 + n * 2.3));
    });
    this.light.intensity = lit ? (stamped ? 5 : 16 + 3 * Math.sin(t * 13)) : 0;
    this.bar.visible = burned > 0 && burned < 1;
    this.fill.scale.x = Math.max(0.001, BAR * burned);

    this.well.position.copy(ground(o.well[0], o.well[1]));
    for (const m of this.ditch) m.position.copy(ground(m.userData.x as number, 3)).add(new THREE.Vector3(0, -DITCH_DEEP, -6));
    const steady = f.state[FS.phase] !== FLAME_PHASE.well, hands = Math.min(1, f.state[FS.hands] / T(FLAME.hands));
    // hands on it light its vessels one after another; the lamp only flickers until all are lit
    this.core.color.setHex(LAMP).multiplyScalar(steady ? 1.8 : Math.sin(t * 17) * Math.sin(t * 5.3) > 0.4 ? 0.4 : 0.12);
    this.vessels.forEach((m, n) => m.color.setHex(LAMP).multiplyScalar(steady ? 1.5 : 0.14 + 1.36 * Math.max(0, Math.min(1, hands * VESSELS - n))));
    this.haul(w, t, ground);
    this.feed.visible = steady;
    this.volley(w, ground);
  }

  /** The ropes from the pylon's lying arms to the goblins hauling on them, jerking as they pull. */
  private haul(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    let n = 0;
    const b = w.bodies, o = this.site, x = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < b.kind.length && n < this.ropes.length; i++) {
      if (!hauling(w, i)) continue;
      const side = b.x[i] - o.x < o.pylon ? -1 : 1, m = this.ropes[n++], a = ground(o.pylon + side * TIED[0], FLAME.lineY), to = ground(b.x[i] - o.x, b.y[i] - o.y);
      a.y += TIED[1] + 0.06 * Math.sin(t * 9 + n * 2); to.y += HANDS + 0.09 * Math.sin(t * 9 + n * 2);
      to.sub(a);
      m.position.copy(a); m.scale.set(to.length(), 1, 1); m.quaternion.setFromUnitVectors(x, to.normalize());
    }
    this.ropes.forEach((m, k) => { m.visible = k < n; });
  }

  /** The ground behind every piece of a pane out on the stretch (not one over at the archers), marked while a volley is on its way. */
  private markSafe(w: World, ground: (x: number, y: number) => THREE.Vector3, on: boolean): void {
    const wl = w.walls, m = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3();
    this.safe.visible = on;
    if (!on) return;
    let n = 0;
    for (let k = 0; k < MAX_WALLS; k++) {
      if (wl.owner[k] < 0 || (wl.type[k] !== WALL.barrier && wl.type[k] !== WALL.curtain)) continue;
      const x = (wl.x1[k] + wl.x2[k]) / 2 - this.site.x, y1 = wl.y1[k] - this.site.y, y2 = wl.y2[k] - this.site.y, wide = Math.abs(wl.x2[k] - wl.x1[k]);
      if (wide < 0.01 || x < FLAME.stretch[0] || x > FLAME.stretch[1] || Math.max(y1, y2) + FLAME.shade < FLAME.lineY) continue;
      const p = ground(x, (y1 + y2) / 2 + FLAME.shade / 2);
      p.y += 0.09;
      this.safe.setMatrixAt(n++, m.compose(p, q, size.set(wide, 1, FLAME.shade)));
    }
    this.safe.count = n;
    this.safe.instanceMatrix.needsUpdate = true;
  }

  /** Arrow n of archer `by`'s, loosed flat at the pane right in front of them; gone once it has struck. */
  private close(w: World, by: number, n: number, since: number, ground: (x: number, y: number) => THREE.Vector3): THREE.Matrix4 {
    const pane = muzzled(w, by), [x, y] = FLAME.archers[by];
    if (pane < 0 || since > 0) return HIDE;
    const at = (w.walls.y1[pane] + w.walls.y2[pane]) / 2 - this.site.y + since * FALL;
    if (at < y) return HIDE;
    const p = ground(x + (((n * 7) % 5) / 4 - 0.5) * 1.1, y);
    p.y += 1 + ((n * 3) % 4) * 0.15; p.z += at - y;
    return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), new THREE.Vector3(1, 1, 1));
  }

  private volley(w: World, ground: (x: number, y: number) => THREE.Vector3): void {
    const v = w.flame!.state[FS.volley], [a, b] = FLAME.stretch, land = v - warnTicks(w), span = T(FLAME.rankSpan);
    this.tint.opacity = !v || land > span ? 0 : land >= 0 ? 0.24 : 0.08 + 0.14 * Math.max(0, 1 + land / T(FLAME.warn));
    const due = this.tint.opacity > 0;
    this.zone.forEach((m, n) => {
      const [x0, x1] = archerShare(n);
      m.position.copy(ground((x0 + x1) / 2, DEPTH / 2)).y += 0.05;
      m.visible = due && arrowsOf(w, n, FLAME.ranks - 1) === 'land';
    });
    this.markSafe(w, ground, due);
    this.arrows.visible = v > 0;
    if (!v) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.atan(LEAN)), one = new THREE.Vector3(1, 1, 1);
    for (let r = 0; r < FLAME.ranks; r++) {
      const since = land - (span * r) / (FLAME.ranks - 1);
      for (let n = 0; n < PER_RANK; n++) {
        const k = r * PER_RANK + n, x = a + ((n + ((r * 7 + n * 3) % 5) / 5) / PER_RANK) * (b - a), y = 0.6 + ((n * 37 + r * 53) % 100) / 100 * (DEPTH - 1);
        const by = Math.min(FLAME.archers.length - 1, Math.floor(((x - a) / (b - a)) * FLAME.archers.length)), how = arrowsOf(w, by, r);
        if (how !== 'land') { this.arrows.setMatrixAt(k, how === 'burst' ? this.close(w, by, n, since, ground) : HIDE); continue; }
        const up = Math.max(0, -since * FALL);
        // the arrow comes down from the north on a slant: one bound for sheltered ground stops at the glass
        const pane = shelter(w, x + this.site.x, y + this.site.y);
        if (since > STUCK || up > 24 || (pane >= 0 && y - up * LEAN > w.walls.y1[pane] - this.site.y - 0.6)) { this.arrows.setMatrixAt(k, HIDE); continue; }
        const p = ground(x, y);
        p.y += up; p.z -= up * LEAN;
        this.arrows.setMatrixAt(k, m.compose(p, q, one));
      }
    }
    this.arrows.instanceMatrix.needsUpdate = true;
  }
}
