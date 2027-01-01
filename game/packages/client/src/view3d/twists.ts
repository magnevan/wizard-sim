/**
 * What a rated fight with a rule of its own shows of it (sim twists.ts): the kegs goblins run with and how near one is to going off, the
 * stone and how far it is charged, the ground the next arrows come down on, runes that lie there, bones that are being called up, and the lights of a push, how long one still
 * shines on a wizard and which way the stone is.
 * Read from the world each frame, and nothing is kept between two. The hedge that closes is drawn as any other (fx/hedge.ts).
 */
import * as THREE from 'three';
import { KIND, MAX_BODIES, MAX_SEATS, SIM_HZ, SPOT, SPOTS, TWIST, callsBones, elementName, fuseOf, hasTwist, inMight, mightNext, stoneCharged, type World } from '@wizard-sim/sim';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tag } from '../census';
import { FILL_COLOR } from '../hud-style';

type Ground = (x: number, y: number) => THREE.Vector3;
type At = (i: number) => readonly [number, number];

/** Rings and discs on the ground drawn at once; u they lie over it. */
const RINGS = 96, LIFT = 0.07;
/** u from a goblin's feet to the keg over its head; u an arrow falls from, s before its mark's time that it is seen, and how many to a mark. */
const KEG_UP = 2.0, HIGH = 15, FALLS = 0.28, ARROWS = 5;
/** s before a rune on the ground is gone that it begins to flicker. */
const GOING = 3.5;
const RED = new THREE.Color('#ff4a1c'), GOLD = new THREE.Color('#ffd76a'), BONE = new THREE.Color('#8dffb0'), STONE = new THREE.Color('#9fd0ff'), LIGHT = new THREE.Color('#ffe08a'), MIGHT = new THREE.Color('#ffc64f');
/** u from a wizard to the mark that shows the way to a push's stone, and how near the stone it is no longer shown. */
const WAY = 2.1, THERE = 20;

/** A barrel lying across, with iron round it. */
function kegShape(): THREE.BufferGeometry {
  const half: [number, number][] = [[0, 0.34], [0.2, 0.34], [0.225, 0.27], [0.245, 0.18], [0.27, 0.05]], at = [...half, ...half.map(([x, y]): [number, number] => [x, -y]).reverse()];
  const g = new THREE.LatheGeometry(at.map(([x, y]) => new THREE.Vector2(x, y)), 14).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, c = new THREE.Color(Math.abs(y) > 0.18 && Math.abs(y) < 0.27 ? '#2c2b31' : '#d08a45');
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return g.rotateX(Math.PI / 2);
}
/** A bone with knobs at its ends, lying along x. */
function boneShape(): THREE.BufferGeometry {
  const knob = (x: number, z: number): THREE.BufferGeometry => new THREE.SphereGeometry(0.075, 7, 5).translate(x, 0, z);
  return mergeGeometries([new THREE.CylinderGeometry(0.042, 0.042, 0.4, 7).rotateZ(Math.PI / 2), knob(0.2, 0.05), knob(0.2, -0.05), knob(-0.2, 0.05), knob(-0.2, -0.05)]);
}
/** A skull that lies on the ground and looks along z. */
function skullShape(): THREE.BufferGeometry {
  const part = (g: THREE.BufferGeometry, col: string): THREE.BufferGeometry => { const n = g.attributes.position.count, c = new THREE.Color(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); return g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
  const ball = (r: number, x: number, y: number, z: number, col: string): THREE.BufferGeometry => part(new THREE.SphereGeometry(r, 9, 7).translate(x, y, z), col);
  return mergeGeometries([ball(0.19, 0, 0.17, 0, '#e6dcc4'), part(new THREE.BoxGeometry(0.2, 0.13, 0.17).translate(0, 0.06, 0.1).toNonIndexed(), '#d8ccb0').toNonIndexed(), ball(0.055, 0.075, 0.17, 0.155, '#2a2320'), ball(0.055, -0.075, 0.17, 0.155, '#2a2320')].map((g) => (g.index ? g.toNonIndexed() : g)));
}
/** A shaft of light, 1 high, that fades out at its top. */
function beamShape(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 0.8, 1, 14, 4, true).translate(0, 0.5, 0), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.fill((1 - p.getY(i)) ** 1.5, i * 3, i * 3 + 3);
  return g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
/** A standing stone, taller than a wizard, no two of its sides alike. */
function stoneShape(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.42, 0.72, 2.9, 7, 5).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 5.1 + y * 2.3) * Math.cos(z * 4.7 - y * 1.9);
    p.setXYZ(i, x * (1 + 0.16 * n) + 0.05 * y, y + 1.4 + (y > 1.4 ? 0.35 * x : 0), z * (0.8 + 0.14 * n));
  }
  g.computeVertexNormals();
  return g;
}

const RING_VERT = /* glsl */ `
attribute vec4 aCol; attribute vec4 aLook;
varying vec2 vP; varying vec4 vCol; varying vec4 vLook;
void main() { vP = position.xz; vCol = aCol; vLook = aLook; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
/** aLook: how far the disc is filled from its middle (0 to 1), how strong the fill is, which share of the way round the rim is bright, and how broad the rim is. */
const RING_FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vCol; varying vec4 vLook;
void main() {
  float r = length(vP), e = fwidth(r) * 1.5, in1 = 1.0 - smoothstep(1.0 - e, 1.0, r); if (in1 <= 0.0) discard;
  float rim = smoothstep(1.0 - vLook.w - e, 1.0 - vLook.w, r), turn = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0), lit = step(turn, vLook.z);
  float fill = (1.0 - smoothstep(vLook.x - e, vLook.x + e, r)) * vLook.y + 0.10;
  float a = max(rim * mix(0.16, 0.95, lit), fill) * in1 * vCol.a;
  gl_FragColor = vec4(vCol.rgb, a);
  #include <colorspace_fragment>
}`;

export class TwistView {
  private readonly group = tag(new THREE.Group(), 'effects');
  private readonly rings: THREE.InstancedMesh; private readonly col: THREE.InstancedBufferAttribute; private readonly look: THREE.InstancedBufferAttribute;
  private readonly kegs: THREE.InstancedMesh; private readonly sparks: THREE.InstancedMesh; private readonly motes: THREE.InstancedMesh; private readonly arrows: THREE.InstancedMesh; private readonly bones: THREE.InstancedMesh; private readonly skulls: THREE.InstancedMesh; private readonly calls: THREE.InstancedMesh;
  private readonly beams: THREE.InstancedMesh; private readonly ways: THREE.InstancedMesh;
  private readonly stone: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly o = new THREE.Object3D(); private readonly c = new THREE.Color();
  private n = 0;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'twists';
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material, most: number, solid = false): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(geo, mat, most);
      m.frustumCulled = false; m.count = 0; m.raycast = () => {}; m.castShadow = m.receiveShadow = solid; this.group.add(m);
      return m;
    };
    const glow = (opacity = 1): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 4), 4); this.look = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 4), 4);
    plane.setAttribute('aCol', this.col); plane.setAttribute('aLook', this.look);
    this.rings = make(plane, new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), RINGS);
    this.rings.renderOrder = 3;
    this.kegs = make(kegShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true }), 16, true);
    this.sparks = make(new THREE.OctahedronGeometry(1), glow(), 64);
    this.motes = make(new THREE.OctahedronGeometry(1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, flatShading: true }), SPOTS);
    this.arrows = make(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 5), new THREE.MeshStandardMaterial({ color: '#d9c39a', roughness: 0.9 }), SPOTS * ARROWS, true);
    this.bones = make(boneShape(), new THREE.MeshStandardMaterial({ color: '#dccfb2', roughness: 0.9 }), SPOTS * 5, true);
    this.skulls = make(skullShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), SPOTS, true);
    this.calls = make(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2), glow(0.7), 24);
    this.beams = make(beamShape(), glow(0.3), 24); (this.beams.material as THREE.MeshBasicMaterial).vertexColors = true;
    this.ways = make(new THREE.ConeGeometry(0.32, 0.8, 3).rotateX(Math.PI / 2).scale(1, 0.15, 1), glow(0.75), MAX_SEATS);
    this.stone = new THREE.Mesh(stoneShape(), new THREE.MeshStandardMaterial({ color: '#565b66', roughness: 0.95, flatShading: true, emissive: STONE, emissiveIntensity: 0 }));
    this.stone.castShadow = this.stone.receiveShadow = true; this.group.add(this.stone);
  }

  private ring(at: THREE.Vector3, r: number, col: THREE.Color, a: number, fill = 0, strong = 0, round = 1, rim = 0.06): void {
    if (this.n >= RINGS) return;
    const o = this.o; o.position.set(at.x, at.y + LIFT, at.z); o.rotation.set(0, 0, 0); o.scale.set(r, 1, r); o.updateMatrix();
    this.rings.setMatrixAt(this.n, o.matrix); this.col.setXYZW(this.n, col.r, col.g, col.b, a); this.look.setXYZW(this.n++, fill, strong, round, rim);
  }
  private put(m: THREE.InstancedMesh, k: number, x: number, y: number, z: number, size: number, turn: readonly [number, number, number] = [0, 0, 0], col?: THREE.Color): void {
    if (k >= m.instanceMatrix.count) return;
    const o = this.o; o.position.set(x, y, z); o.rotation.set(...turn); o.scale.setScalar(size); o.updateMatrix(); m.setMatrixAt(k, o.matrix);
    if (col) m.setColorAt(k, col);
  }

  /** `now`: s of the world. `at`: where a body is drawn. */
  sync(w: World, now: number, alpha: number, at: At, ground: Ground): void {
    const q = w.twist, b = w.bodies, stone = hasTwist(w, 'stone'), might = hasTwist(w, 'might');
    if (!this.group.parent) this.parent.add(this.group);
    this.n = 0;
    let kegs = 0, sparks = 0, motes = 0, arrows = 0, bones = 0, skulls = 0, calls = 0, beams = 0, ways = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0) continue;
      if (q?.has[i]) {
        const [x, y] = at(i), p = ground(x, y), k = fuseOf(w, i), swell = 1 + 0.3 * k * (0.5 + 0.5 * Math.sin(now * 45)), run = Math.abs(Math.sin(now * 11 + i)), f = b.face[i] * Math.PI * 2;
        this.put(this.kegs, kegs++, p.x, p.y + KEG_UP + 0.07 * run, p.z, 1.4 * swell, [0, -f, 0.1 * Math.sin(now * 11 + i)], k > 0 ? this.c.setRGB(1 + 2 * k, 1, 1) : this.c.setRGB(1, 1, 1));
        for (let e = 0; e < 3; e++) { const s = (now * 3 + e / 3 + i * 0.37) % 1; this.put(this.sparks, sparks++, p.x + 0.16 * Math.sin(e * 2.1 + i + now * 9) * s, p.y + KEG_UP + 0.34 + 0.5 * s, p.z + 0.16 * Math.cos(e * 2.1 + now * 9) * s, 0.11 * (1 - s) * (1 + k), [s * 6, s * 5, 0], this.c.copy(s < 0.4 ? GOLD : RED)); }
        this.ring(p, TWIST.keg.reach, RED, k > 0 ? 0.9 : 0.35, k, 0.45);
      }
      const call = callsBones(w, i);
      if (call) {
        const [x, y] = at(i), p = ground(x, y), t = ground(call.x, call.y), d = Math.hypot(t.x - p.x, t.z - p.z) || 1, o = this.o;
        o.position.set((p.x + t.x) / 2, (p.y + 1.7 + t.y + 0.2) / 2, (p.z + t.z) / 2); o.lookAt(t.x, t.y + 0.2, t.z); o.scale.set(0.05 + 0.05 * call.k, 0.05 + 0.05 * call.k, Math.hypot(d, 1.5)); o.updateMatrix();
        if (calls < 24) { this.calls.setMatrixAt(calls, o.matrix); this.calls.setColorAt(calls++, BONE); }
        this.ring(t, 1.15, BONE, 0.95, call.k, 0.55, call.k, 0.12);
      }
    }
    for (const q of [w.twist, w.trades]) for (let k = 0; k < SPOTS; k++) {
      if (!q?.kind[k]) continue;
      const p = ground(q.x[k], q.y[k]), s = (q.st[k] + alpha) / SIM_HZ;
      if (q.kind[k] === SPOT.bones) {
        for (let e = 0; e < 5; e++) { const a = e * 2.4 + k, r = 0.22 + 0.16 * (e % 3); this.put(this.bones, bones++, p.x + Math.cos(a) * r, p.y + 0.06 + 0.05 * (e % 2), p.z + Math.sin(a) * r, 0.85 + 0.1 * (e % 3), [0, a * 1.7, 0.12 * (e % 2)]); }
        this.put(this.skulls, skulls++, p.x + 0.1 * Math.cos(k), p.y + 0.03, p.z - 0.1, 1, [-0.25, 0.9 * Math.sin(k * 2.3), 0.2 * Math.cos(k)]);
      }
      if (q.kind[k] === SPOT.mote) {
        const left = TWIST.motes.lies - s, dim = left < GOING && Math.sin(now * (14 - left * 2)) < -0.1 ? 0.25 : 1, up = Math.min(1, s / 0.3);
        this.c.set(FILL_COLOR[elementName(q.what[k])]);
        this.ring(p, 0.75, this.c, dim * up, 1, 0.25, 1, 0.16);
        this.put(this.motes, motes++, p.x, p.y + 0.7 + 0.1 * Math.sin(now * 3 + k), p.z, 0.46 * up * (0.4 + 0.6 * dim), [0, now * 2 + k, 0], this.c);
      }
      if (q.kind[k] === SPOT.light) {
        const great = q.what[k] === 2, size = great ? 1.5 : 1, beat = 0.5 + 0.5 * Math.sin(now * 2.4 + k), o = this.o;
        this.ring(p, TWIST.push.near * (great ? 1 : 0.7), LIGHT, 0.9, 1, 0.08 + 0.1 * beat, 1, 0.08);
        this.put(this.motes, motes++, p.x, p.y + 1 * size + 0.12 * beat, p.z, 0.42 * size, [0, now * 1.2 + k, 0], LIGHT);
        for (let e = 0; e < (great ? 6 : 2); e++) { const a = now * 1.7 + (e * Math.PI * 2) / (great ? 6 : 2); this.put(this.sparks, sparks++, p.x + Math.cos(a) * 0.95 * size, p.y + 0.9 * size + 0.25 * Math.sin(a * 2 + k), p.z + Math.sin(a) * 0.95 * size, 0.1 * size, [a, a, 0], LIGHT); }
        o.position.copy(p); o.rotation.set(0, 0, 0); o.scale.set(0.5 * size, great ? 9 : 4, 0.5 * size); o.updateMatrix(); this.beams.setMatrixAt(beams, o.matrix); this.beams.setColorAt(beams++, LIGHT);
      }
      if (q.kind[k] === SPOT.mark) {
        const v = TWIST.volleys, u = Math.min(1, s / v.falls);
        if (u < 1) this.ring(p, v.wide, RED, 0.9, u, 0.5, 1, 0.07);
        if (s > v.falls - FALLS) for (let e = 0; e < ARROWS; e++) {
          const a = e * 2.4 + k, r = e ? v.wide * (0.3 + 0.16 * e) : 0, down = Math.max(0, v.falls - s - 0.02 * e) / FALLS, sink = Math.max(0, s - v.falls - 0.7);
          this.put(this.arrows, arrows++, p.x + Math.cos(a) * r - down * 2, p.y + 0.42 + down * HIGH - sink * 3, p.z + Math.sin(a) * r - down * 4, 1, [0.26, 0, 0.13 + 0.05 * Math.sin(a)]);
        }
      }
    }
    if (q && hasTwist(w, 'push')) for (let s = 0; s < MAX_SEATS; s++) {
      if (!w.seats.active[s] || b.downed[s]) continue;
      const [x, y] = at(s), p = ground(x, y), dx = q.mid[0] - x, dy = q.mid[1] - y, d = Math.hypot(dx, dy) || 1, great = q.glow[s] === 2;
      if (q.lit[s]) {
        const k = q.lit[s] / (TWIST.push.light[great ? 'great' : 'small'][1] * SIM_HZ);
        this.ring(p, great ? 1.35 : 1.1, LIGHT, 1, 1, great ? 0.3 : 0.15, k, 0.14);
        for (let e = 0; e < (great ? 6 : 3); e++) { const u = (now * 0.9 + e / (great ? 6 : 3)) % 1, a = e * 2.4 + now; this.put(this.sparks, sparks++, p.x + Math.cos(a) * 0.7, p.y + 2.2 * u, p.z + Math.sin(a) * 0.7, 0.1 * (1 - u), [a, a, 0], LIGHT); }
      }
      if (d > THERE) this.put(this.ways, ways++, p.x + (dx / d) * WAY, p.y + 0.15, p.z + (dy / d) * WAY, 1, [0, Math.atan2(dx, dy), 0], STONE);
    }
    this.stone.visible = stone;
    if (q && stone) {
      const p = ground(q.mid[0], q.mid[1]), k = stoneCharged(w), held = Array.from({ length: MAX_SEATS }, (_, s) => s).some((s) => w.seats.active[s] && !b.downed[s] && Math.hypot(b.x[s] - q.mid[0], b.y[s] - q.mid[1]) <= TWIST.stone.near);
      this.stone.position.copy(p); this.stone.material.emissiveIntensity = 0.03 + 0.3 * k + (held ? 0.07 + 0.05 * Math.sin(now * 5) : 0);
      this.ring(p, TWIST.stone.near, held ? GOLD : STONE, 1, 0, 0, k, 0.08);
      for (let e = 0; e < (held ? 10 : 0); e++) { const s = (now * 0.8 + e * 0.1) % 1, a = e * 2.4, r = TWIST.stone.near * (1 - s) + 0.4; this.put(this.sparks, sparks++, p.x + Math.cos(a + s) * r, p.y + 0.3 + 2 * s, p.z + Math.sin(a + s) * r, 0.09, [s * 5, 0, 0], STONE); }
    }
    if (q && might) {
      const p = ground(q.mid[0], q.mid[1]), near = TWIST.might.near, in1 = Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s] && !b.downed[s] && inMight(w, b.x[s], b.y[s])), next = mightNext(w), left = next ? next.secs / TWIST.might.shows : 1;
      this.ring(p, near, MIGHT, 1, 1, in1.length ? 0.07 : 0.03 + 0.02 * Math.sin(now * 2.5), left, 0.09);
      if (next) this.ring(ground(next.x, next.y), near, MIGHT, 0.55 + 0.3 * Math.sin(now * 8), 1 - left, 0.18, 1, 0.05);
      for (let e = 0; e < 24; e++) { const u = (now * 0.5 + e * 0.381966) % 1, a = (e * Math.PI * 2) / 24, out = near * (e % 2 ? 1 : 0.35 + 0.05 * (e % 11)); this.put(this.sparks, sparks++, p.x + Math.cos(a) * out, p.y + 2 * u, p.z + Math.sin(a) * out, 0.15 * (1 - u), [a, a, 0], MIGHT); }
      for (const s of in1) { const [x, y] = at(s), f = ground(x, y); for (let e = 0; e < 5; e++) { const u = (now * 1.3 + e / 5) % 1, a = e * 2.4 + now * 2; this.put(this.sparks, sparks++, f.x + Math.cos(a) * 0.65, f.y + 2.3 * u, f.z + Math.sin(a) * 0.65, 0.14 * (1 - u), [a, a, 0], MIGHT); } }
    }
    for (const [m, n] of [[this.rings, this.n], [this.kegs, kegs], [this.sparks, sparks], [this.motes, motes], [this.arrows, arrows], [this.bones, bones], [this.skulls, skulls], [this.calls, calls], [this.beams, beams], [this.ways, ways]] as const) { m.count = Math.min(n, m.instanceMatrix.count); m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.col.needsUpdate = this.look.needsUpdate = true;
  }

  hide(): void { this.group.removeFromParent(); }
  /** Is there anything of it in this world: a fight's rule, or bones that a necromancer may call up? */
  static shows(w: World): boolean { return !!w.twist || !!w.trades?.kind.some((k) => k > 0); }
}
