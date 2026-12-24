/**
 * The well that feeds a pylon of the academy's shield: a ball on a stone foot in the pylons' own bronze and enamel, ringed by
 * six glass shields on hinges. Broken, the shields have fallen open, unevenly, and the ball is dull. Hands on it swing them
 * up one after another; closed, they meet in a ring, the ball burns white over their tops, and its light runs down a
 * short channel to the pylon. Only the ball and the channel are lit: a well holds nothing, so nothing in it may look like a level.
 * why: design/2026-12-23-the-shield-wells-look
 */
import * as THREE from 'three';
import { canvasTex } from '../world/kit-lights';
import { PITCH } from './camera3d';
import { Build, ENAMEL, GOLD, METAL, STONE, STONES, col, haloTex, smooth, type Rgb, type V3 } from './shield-line';

const BRONZE = col(0x8a7040), PIN = col(0x9a8a66), GEM = col(0x2a6a54), DARK = col(0x14201f);
/** The stone foot's radius, and the ball's radius and height, u. */
const FOOT = 1.95, BALL = { r: 0.5, up: 1.42 };
/** The shields: how many, u out and up their hinges are, u tall, half their width at the hinge and at the widest, how far they bulge out, and u every other one stands further in, so they overlap. */
const SHIELD = { n: 6, out: 1.42, up: 0.62, tall: 1.58, foot: 0.62, wide: 0.89, bulge: 0.2, nested: 0.07 } as const;
/** How far each has fallen open, in turns of its hinge from upright (rad), from the south-east round by the south: those at the back lean, so they show. */
const FALLEN = [1.24, 1.38, 1.16, 0.9, 0.62, 0.98] as const;
/** The order they swing up in, and how far in they lean when closed (rad). */
const ORDER = [0, 3, 1, 4, 2, 5] as const, CLOSED = -0.07;
/** Half the channel's width inside its lips, u. */
const BED = 0.13;
const DULL = new THREE.Color(0x4d4a48), WHITE = new THREE.Color(0xfff6e4);

/** A shield's half width at the share `t` of its height: broad from low down to the shoulder, so closed they meet edge to edge, then drawn in to a point. */
const half = (t: number): number => (t < 0.3 ? SHIELD.foot + (SHIELD.wide - SHIELD.foot) * Math.sin((t / 0.3) * Math.PI / 2) : t < 0.58 ? SHIELD.wide : SHIELD.wide * Math.max(0, 1 - ((t - 0.58) / 0.42) ** 1.7));
/** A point of the closed shield, from its hinge: x out from the well, y up, z along the ring. `lift`: u out from its face. */
function plate(s: number, t: number, lift = 0): V3 {
  const r = SHIELD.out + SHIELD.bulge * Math.sin(Math.PI * Math.min(1, t * 1.1)) + lift, a = s / (SHIELD.out + SHIELD.bulge);
  return [r * Math.cos(a) - SHIELD.out, t * SHIELD.tall, r * Math.sin(a)];
}

/** The frame's cross-section: the share of the way in from its outer edge, and u out from the shield's face. */
const BAND = [[0, -0.03], [0, 0.03], [0.24, 0.085], [0.76, 0.085], [1, 0.03], [1, -0.03], [0.76, -0.085], [0.24, -0.085]] as const;
/** One shield's metal: its frame, a stud of enamel at its point, and its half of the hinge. */
function frame(): THREE.BufferGeometry {
  const g = new Build(true), line: [number, number][] = [], n = 20;
  for (let i = -3; i <= 3; i++) line.push([(i / 3) * SHIELD.foot, 0]);
  for (let i = 1; i <= n; i++) { const t = Math.sin((i / n) * Math.PI / 2); line.push([half(t), t]); }
  for (let i = n - 1; i >= 1; i--) { const t = Math.sin((i / n) * Math.PI / 2); line.push([-half(t), t]); }
  // a flat band with bevelled edges, bent along that line: smooth the long way, crisp across
  const mid = 0.45, bar = line.map(([s, t]) => {
    const si = s * 0.8, ti = mid + (t - mid) * (t < mid ? 0.76 : 0.78);
    return BAND.map(([e, lift]) => plate(s + (si - s) * e, t + (ti - t) * e, lift));
  });
  const L = line.length, B = BAND.length, at = (k: number, j: number): V3 => bar[(k + L) % L][j % B];
  const mean = (r: V3[], e: number): number => r.reduce((q, p) => q + p[e], 0) / B, heart = bar.map((r): V3 => [mean(r, 0), mean(r, 1), mean(r, 2)]);
  /** The way face j looks at k, away from the band's middle. */
  const normal = (k: number, j: number): V3 => {
    const a = at(k + 1, j), b = at(k - 1, j), p = at(k, j), q = at(k, j + 1), h = heart[(k + L) % L];
    const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const m: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = (Math.hypot(...m) || 1) * ([0, 1, 2].reduce((d, e) => d + m[e] * ((p[e] + q[e]) / 2 - h[e]), 0) < 0 ? -1 : 1);
    return [m[0] / l, m[1] / l, m[2] / l];
  };
  for (let k = 0; k < L; k++) for (let j = 0; j < B; j++) for (const [dk, dj] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
    g.vert(at(k + dk, j + dj), normal(k + dk, j), GOLD, ((k + dk) / L) * 0.5, 0.6 + 0.06 * dj);
  }
  // the stud
  const [cx, cy] = plate(0, 0.88, 0.05), disc = (r0: number, x0: number, r1: number, x1: number, c: Rgb) => {
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2, at = (a: number, r: number, x: number): V3 => [cx + x, cy + Math.sin(a) * r, Math.cos(a) * r];
      if (x1 >= x0 && x1 > 0) g.quad(at(a1, r0, x0), at(a0, r0, x0), at(a0, r1, x1), at(a1, r1, x1), c);
      else g.quad(at(a0, r0, x0), at(a1, r0, x0), at(a1, r1, x1), at(a0, r1, x1), c);
    }
  };
  for (const e of [1, -1]) { disc(0.19, 0, 0.17, 0.07 * e, GOLD); disc(0.17, 0.07 * e, 0.12, 0.07 * e, GOLD); disc(0.12, 0.07 * e, 0, 0.13 * e, GEM); }
  // its knuckle, with a strap up both faces
  barrel(g, 0, 0, -0.17, 0.17, 0.15, PIN);
  box(g, [0.05, 0, -0.1], [0.11, 0.24, 0.1], PIN); box(g, [-0.11, 0, -0.1], [-0.05, 0.24, 0.1], PIN);
  return g.mesh(METAL).geometry;
}
/** The half of a hinge that stays on the foot: a leaf bolted to the deck and a knuckle at each end of the pin. */
function leaf(): THREE.BufferGeometry {
  const g = new Build(true), low = 0.5 - SHIELD.up;
  for (const e of [-1, 1]) { const a = 0.2 * e, b = 0.4 * e; barrel(g, 0, 0, Math.min(a, b), Math.max(a, b), 0.15, PIN); box(g, [-0.3, low, Math.min(a, b)], [0.02, low + 0.08, Math.max(a, b)], GOLD); }
  barrel(g, 0, 0, -0.47, 0.47, 0.075, GOLD);
  return g.mesh(METAL).geometry;
}
/** A short round bar along z. */
function barrel(g: Build, x: number, y: number, z0: number, z1: number, r: number, c: Rgb): void {
  for (let i = 0, n = 14; i < n; i++) {
    const way = (k: number): V3 => [Math.cos((k / n) * Math.PI * 2), Math.sin((k / n) * Math.PI * 2), 0], p = (k: number, z: number): V3 => [x + way(k)[0] * r, y + way(k)[1] * r, z];
    for (const [k, z] of [[i, z0], [i + 1, z0], [i + 1, z1], [i, z0], [i + 1, z1], [i, z1]]) g.vert(p(k, z), way(k), c, 0.2 + (z - z0) * 0.1, 0.7);
    g.quad([x, y, z1], p(i, z1), p(i + 1, z1), [x, y, z1], c); g.quad([x, y, z0], p(i + 1, z0), p(i, z0), [x, y, z0], c);
  }
}
function box(g: Build, [x0, y0, z0]: V3, [x1, y1, z1]: V3, c: Rgb): void {
  g.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], c);
  g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c); g.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c);
  g.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c); g.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c);
}

/** The glass between, inside the frame's inner edge. */
function pane(): THREE.BufferGeometry {
  const p: number[] = [], uv: number[] = [], at: number[] = [], across = 6, up = 10;
  for (let j = 0; j <= up; j++) for (let i = 0; i <= across; i++) {
    const t = 0.02 + (j / up) * 0.94, u = i / across;
    p.push(...plate((u * 2 - 1) * half(t) * 0.95, t)); uv.push(u, t);
    if (i < across && j < up) { const k = j * (across + 1) + i, l = k + across + 1; at.push(k, k + 1, l + 1, k, l + 1, l); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(at);
  return g;
}
/** Thick clear glass: a cool tint, deeper at the edges, with two slanting streaks of sky. */
const glassTex = canvasTex(128, 128, (x) => {
  x.clearRect(0, 0, 128, 128);
  const g = x.createRadialGradient(64, 64, 14, 64, 64, 86);
  g.addColorStop(0, 'rgba(140,186,206,0.3)'); g.addColorStop(1, 'rgba(78,132,162,0.66)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  for (const [at, w, a] of [[22, 18, 0.24], [50, 7, 0.17]]) {
    x.fillStyle = `rgba(236,246,250,${a})`;
    x.beginPath(); x.moveTo(at + 34, 0); x.lineTo(at + 34 + w, 0); x.lineTo(at + w - 6, 128); x.lineTo(at - 6, 128); x.fill();
  }
});

export class ShieldWell {
  /** In the world's scene, at the well. */
  readonly group = new THREE.Group();
  /** What burns white, in the effects' scene: the world's golden grade would turn it cream. */
  private fire = new THREE.Group();
  private shields: THREE.Group[] = [];
  /** The dark each fallen shield lays on the ground under it. */
  private shades: THREE.Mesh[] = [];
  private shade = new THREE.MeshBasicMaterial({ color: 0x1a2410, map: haloTex, transparent: true, opacity: 0.75, depthWrite: false });
  private dull = new THREE.MeshStandardMaterial({ color: DULL, roughness: 0.45, metalness: 0.4, emissive: WHITE, emissiveIntensity: 0 });
  private hot = new THREE.MeshBasicMaterial({ color: WHITE, depthWrite: false });
  private halo = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd998).multiplyScalar(1.7), map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  private glass = new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });

  /** `fx`: the effects' scene; (dx, dy): where the pylon stands, u from the well. */
  constructor(fx: THREE.Object3D, dx: number, dy: number) {
    const stone = new Build(), metal = new Build(true), long = Math.hypot(dx, dy) - 1.1, turn = -Math.atan2(dy, dx);
    stone.turn(0, 0, 0, [[FOOT, -0.3], [FOOT, 0.15], [FOOT - 0.08, 0.22], [1.5, 0.22]], 36, (_, k) => STONES[(Math.floor(k / 4) * 7 + 3) % 4]);
    metal.turn(0, 0, 0, [[1.62, 0.2], [1.62, 0.29], [1.57, 0.31]], 36, () => GOLD);
    metal.turn(0, 0, 0, [[1.57, 0.31], [1.54, 0.46]], 36, () => ENAMEL);
    metal.turn(0, 0, 0, [[1.54, 0.46], [1.5, 0.52], [1.22, 0.52]], 36, () => GOLD);
    metal.turn(0, 0, 0, [[1.22, 0.52], [0.62, 0.56]], 30, (_, k) => (k % 5 === 2 ? GOLD : ENAMEL));
    metal.turn(0, 0, 0, [[0.62, 0.56], [0.6, 0.68], [0.4, 0.76], [0.34, 0.88], [0.44, 1.06], [0.36, 1.1]], 20, (band) => (band === 2 ? BRONZE : GOLD));
    const way = new Build(true), kerb = new Build();
    for (const e of [-1, 1]) {
      const side = (l: [number, number][]) => (e > 0 ? l.map(([p, q]) => [-p, q] as [number, number]).reverse() : l);
      kerb.run(FOOT - 0.15, long, 0, 0, side([[-0.36, -0.2], [-0.36, 0.13], [-0.32, 0.17], [-0.2, 0.17]]), [STONES[0], STONES[2], STONES[2]]);
      way.run(FOOT - 0.5, long, 0, 0, side([[-0.21, 0], [-0.21, 0.2], [-BED, 0.2], [-BED, 0.02]]), [GOLD, GOLD, BRONZE]);
    }
    way.quad([1.6, 0.06, -BED], [1.6, 0.06, BED], [long, 0.06, BED], [long, 0.06, -BED], DARK);
    for (const m of [stone.mesh(STONE), metal.mesh(METAL), kerb.mesh(STONE), way.mesh(METAL)].map((m, n) => { if (n > 1) m.rotation.y = turn; return m; })) { m.castShadow = m.receiveShadow = true; this.group.add(m); }

    const ball = new THREE.SphereGeometry(BALL.r, 24, 16), dark = new THREE.Mesh(ball, this.dull);
    dark.position.y = BALL.up; dark.castShadow = true;
    this.group.add(dark);
    const rim = frame(), sheet = pane(), foot = leaf(), under = new THREE.PlaneGeometry(1, 2.5).rotateX(-Math.PI / 2);
    for (let n = 0; n < SHIELD.n; n++) {
      const a = ((n + 0.5) / SHIELD.n) * Math.PI * 2, out = SHIELD.out - (n & 1 ? SHIELD.nested : 0), round = new THREE.Group(), hinge = new THREE.Group(), metalwork = new THREE.Mesh(rim, METAL), stays = new THREE.Mesh(foot, METAL);
      round.position.set(Math.cos(a) * out, SHIELD.up, Math.sin(a) * out); round.rotation.y = -a;
      metalwork.castShadow = metalwork.receiveShadow = stays.castShadow = stays.receiveShadow = true;
      hinge.add(metalwork, new THREE.Mesh(sheet, this.glass));
      const dark = new THREE.Mesh(under, this.shade);
      dark.position.y = 0.05 - SHIELD.up; dark.renderOrder = 2; this.shades.push(dark);
      round.add(stays, hinge, dark); this.group.add(round); this.shields.push(hinge);
    }

    const lit = new THREE.Mesh(new THREE.SphereGeometry(BALL.r * 1.02, 24, 16), this.hot), glow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), this.halo);
    lit.position.y = BALL.up;
    // the halo faces the camera, which never turns
    glow.rotation.x = -PITCH; glow.position.set(0, BALL.up + Math.sin(PITCH) * 0.6, Math.cos(PITCH) * 0.6);
    const feed = new THREE.Mesh(new THREE.PlaneGeometry(long - 1.62, BED * 2).rotateX(-Math.PI / 2).translate((long + 1.62) / 2, 0.12, 0), this.hot);
    feed.rotation.y = turn;
    this.fire.add(feed, lit, glow);
    this.fire.visible = false;
    fx.add(this.fire);
  }

  /** `at`: the well's place in the world's scene; (x, y): in the sim. `hands`: how far it has been steadied, 0..1; `steady`: it is mended. t: s. */
  sync(at: THREE.Vector3, x: number, y: number, hands: number, steady: boolean, t: number): void {
    this.group.visible = true;
    this.group.position.copy(at);
    this.fire.position.set(x, at.y, y);
    this.fire.visible = steady;
    this.halo.opacity = 0.95 + 0.05 * Math.sin(t * 1.7);
    ORDER.forEach((k, n) => {
      const up = smooth((hands * (SHIELD.n + 0.6) - n) / 1.6);
      // (turning about the ring's tangent, which is its z)
      const lean = FALLEN[k] + (CLOSED - FALLEN[k]) * up, reach = SHIELD.tall * Math.max(0, Math.sin(lean)), shade = this.shades[k];
      this.shields[k].rotation.z = -lean;
      shade.visible = reach > 0.2; shade.position.x = reach * 0.6; shade.scale.x = Math.max(0.01, reach * 1.6);
    });
    // dead, it only flickers now and then
    this.dull.emissiveIntensity = steady ? 1 : 0.5 * hands * (0.4 + 0.6 * hands) + (Math.sin(t * 17) * Math.sin(t * 5.3) > 0.55 ? 0.1 : 0);
  }

  hide(): void { this.group.visible = false; this.fire.visible = false; }

  dispose(): void {
    this.fire.removeFromParent();
    this.fire.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); });
    for (const m of [this.dull, this.hot, this.halo, this.glass, this.shade]) m.dispose();
  }
}
