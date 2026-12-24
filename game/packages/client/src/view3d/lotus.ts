/** The opening's fire battery. Local +X is downrange. One hinged shell repeated six times.
 * why: code/2026-12-19-lotus */
import { freeze } from './kit-batch';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAST_ID, PHASE, type World } from '@wizard-sim/sim';

const tau = 2 * Math.PI;
const metal = (color: number, metalness = 0.42, roughness = 0.34) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
const gold = metal(0xdf8b24), bright = metal(0xffd66a), bronze = metal(0x63321e);
const blue = metal(0x101c54, 0.18), ruby = metal(0x921127, 0.22, 0.27);
const paving = metal(0xffffff, 0, 0.91);
paving.vertexColors = true;
const stone = [0xab7766, 0xb57b61, 0xba856c, 0x9f6955].map(c => metal(c, 0, 0.91));
const V = T.Vector3;
const polar = (r: number, h: number, a: number) => new V(r * Math.cos(a), h, r * Math.sin(a));

/** Bake ornaments into their rigid part, one draw per finish. */
class Part {
  private byFinish = new Map<T.Material, T.BufferGeometry[]>();
  add(mat: T.Material, g: T.BufferGeometry) {
    if (mat instanceof T.MeshStandardMaterial && stone.includes(mat)) {
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) mat.color.toArray(colors, i);
      g.setAttribute('color', new T.BufferAttribute(colors, 3));
      mat = paving;
    }
    if (!this.byFinish.has(mat)) this.byFinish.set(mat, []);
    this.byFinish.get(mat)!.push(g.index ? g.toNonIndexed() : g);
  }
  disk(mat: T.Material, r: number, y: number, h: number, top = r) {
    this.add(mat, new T.CylinderGeometry(top, r, h, 48).translate(0, y, 0));
  }
  hoop(mat: T.Material, r: number, y: number, width: number) {
    this.add(mat, new T.TorusGeometry(r, width, 6, 64).rotateX(Math.PI / 2).translate(0, y, 0));
  }
  bead(mat: T.Material, p: T.Vector3, r: number) {
    this.add(mat, new T.SphereGeometry(r, 10, 7).translate(p.x, p.y, p.z));
  }
  wire(mat: T.Material, ps: T.Vector3[], r: number) {
    this.add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(ps), ps.length * 2, r, 5));
  }
  sun(p: T.Vector3, az: number, size: number) {
    this.bead(gold, p, size * 0.31);
    for (let j = 0; j < 12; j++) {
      const a = j * tau / 12, h = size * (j % 3 ? 0.64 : 1);
      this.add(bright, new T.ConeGeometry(size * 0.1, h, 4).translate(0, h * 0.56, 0)
        .rotateX(a).rotateY(-az).translate(p.x, p.y, p.z));
    }
  }
  finish() {
    const group = new T.Group();
    for (const [m, gs] of this.byFinish) {
      const mesh = new T.Mesh(mergeGeometries(gs), m);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

function dais() {
  const b = new Part();
  b.disk(bronze, 5.36, 0, 0.06);
  for (let j = 0; j < 7; j++) {
    const r = 1.5 + j * 0.55, n = 12 + 4 * j;
    for (let i = 0; i < n; i++) {
      const a = (i + j * 0.37) * tau / n;
      b.add(stone[(i * i + i * 7 + j * 3 + Math.floor(i / 3)) % 4],
        new T.RingGeometry(r, r + 0.532, 4, 1, a, tau / n - 0.022 / r).rotateX(-Math.PI / 2).translate(0, 0.043, 0));
    }
  }
  for (const r of [2.04, 3.69, 4.79, 5.33]) b.hoop(gold, r, 0.05, 0.034);
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16;
    b.add(bright, new T.OctahedronGeometry(0.18).scale(1.7, 0.24, 0.72).translate(4.79, 0.074, 0).rotateY(a));
  }
  b.disk(bronze, 1.9, 0.19, 0.32, 1.8);
  b.disk(blue, 1.8, 0.62, 0.66, 1.68);
  for (let i = 0; i < 20; i++) b.sun(polar(1.755, 0.6, i * tau / 20), i * tau / 20, 0.27);
  b.disk(gold, 1.75, 1.04, 0.2, 1.49);
  b.disk(bronze, 1.49, 1.22, 0.21, 1.25);
  for (const [r, y] of [[1.85, 0.16], [1.8, 0.32], [1.7, 0.94], [1.48, 1.14], [1.23, 1.32]]) b.hoop(gold, r, y, 0.075);
  b.disk(bronze, 0.86, 1.5, 0.55);
  b.hoop(bright, 0.88, 1.49, 0.06);
  for (let j = 0; j < 16; j++) b.bead(gold, polar(1.16, 1.335, j * tau / 16), 0.08);
  return b.finish();
}

const hinge = 0.66;
function shell() {
  const b = new Part();
  const point = (t: number, u: number) => {
    const r = hinge * (1 - t) + 0.12 * t + 1.04 * Math.sin(Math.PI * t);
    return polar(r, t * 2.94, u * 0.49).sub(new V(hinge, 0, 0));
  };
  const g = new T.PlaneGeometry(1, 1, 10, 20), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const p = point(Math.floor(i / 11) / 20, (i % 11) / 5 - 1);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  b.add(ruby, g);
  for (const u of [-1, 0, 1]) b.wire(gold, Array.from({ length: 17 }, (_, i) => point(i / 16, u)), u ? 0.054 : 0.025);
  for (const sign of [-1, 1]) {
    for (const t of [0.28, 0.47, 0.66]) {
      b.wire(bright, Array.from({ length: 7 }, (_, i) => point(t + i * i / 180, sign * i * 0.115)), 0.015);
    }
  }
  b.sun(point(0.45, 0), 0, 0.46);
  b.bead(gold, new V(), 0.14);
  return b.finish();
}

let base: T.Group, petal: T.Group;
const ember = new T.MeshBasicMaterial({ color: 0xffee74 });
const spark = new T.SphereGeometry(0.045, 5, 4);
function haze() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!, grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#fff0');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
let plume: T.CanvasTexture | undefined;

/** A white heart through amber glass, with arcing filaments just inside the surface. */
function sunlight() {
  return new T.ShaderMaterial({
    uniforms: { heat: { value: 1 }, time: { value: 0 } },
    vertexShader: `
      varying vec3 n;
      void main() {
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float heat, time;
      varying vec3 n;
      void main() {
        vec3 p = normalize(n);
        float vein = abs(sin(7. * p.y + time + 1.6 * sin(p.x * 6. + p.z * 4. + time)));
        float rays = pow(abs(cos(6. * atan(p.y, p.x))), 18.);
        float core = pow(max(0., p.z), 7.);
        float light = core * (1. + rays) + 0.34 * (1. - smoothstep(0., 0.19, vein));
        vec3 fire = vec3(1.7, 0.12, 0.002) + light * vec3(1., 1.6, 0.62);
        gl_FragColor = vec4(mix(vec3(0.09,0.016,0.005), fire, heat), 1.);
      }`,
  });
}

export class Lotus extends T.Group {
  private swivel = new T.Group();
  private head = new T.Group();
  private petals: T.InstancedMesh[] = [];
  private transform = new T.Object3D();
  private core = new T.Mesh(new T.SphereGeometry(0.69, 24, 16), sunlight());
  private glow = new T.Sprite(new T.SpriteMaterial({ map: plume ??= haze(), color: 0xff8e16, blending: T.AdditiveBlending, depthWrite: false }));
  // Billboard the nine puffs in view space, with age controlling each puff's opacity.
  private smoke = new T.InstancedMesh(new T.PlaneGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { plume: { value: plume }, tint: { value: new T.Color(0x2b2022) } },
    vertexShader: `
      varying vec2 vUv;
      varying float opacity;
      void main() {
        vUv = uv;
        float age = instanceMatrix[2].z;
        opacity = 0.94 * (1. - age * age);
        vec4 center = modelViewMatrix * instanceMatrix[3];
        center.xy += position.xy * instanceMatrix[0].x;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      uniform sampler2D plume;
      uniform vec3 tint;
      varying vec2 vUv;
      varying float opacity;
      void main() {
        gl_FragColor = vec4(tint, opacity * texture2D(plume, vUv).a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), 9);
  private sparks = new T.InstancedMesh(spark, ember, 12);
  private last = -1;
  private open = 0.5;
  private vent = 0;
  private flash = -100;
  private fanned = -100;

  constructor() {
    super();
    base ??= dais(); petal ??= shell();
    this.matrixAutoUpdate = false;
    const platform = base.clone();
    freeze(platform);
    this.add(platform, this.swivel, this.smoke, this.sparks);
    this.smoke.boundingSphere = new T.Sphere(new V(1, 6, 0), 6);
    this.sparks.boundingSphere = new T.Sphere(new V(0, 5, 0), 4);
    this.swivel.matrixAutoUpdate = this.head.matrixAutoUpdate = false;
    this.swivel.add(this.head);
    this.head.position.y = 1.78;
    this.head.updateMatrix();
    this.core.position.y = 0.72;
    const bands = Array.from({ length: 3 }, (_, i) =>
      new T.TorusGeometry(0.695, 0.024, 5, 40).rotateY(i * tau / 3).rotateX(0.72));
    this.core.add(new T.Mesh(mergeGeometries(bands), ember));
    this.glow.position.y = 1.42;
    const cup = new Part();
    cup.disk(bronze, 0.55, 0, 0.5, 0.83);
    cup.hoop(gold, 0.8, 0.23, 0.09);
    cup.hoop(bright, 0.7, 0.55, 0.05);
    const rigid = cup.finish();
    rigid.add(this.core);
    for (const part of petal.children as T.Mesh[]) {
      const leaves = new T.InstancedMesh(part.geometry, part.material, 6);
      leaves.castShadow = leaves.receiveShadow = true;
      leaves.boundingSphere = new T.Sphere(new V(), 4);
      rigid.add(leaves);
      this.petals.push(leaves);
    }
    freeze(rigid);
    this.head.add(rigid, this.glow);
  }

  /**
   * `gutter`: how far the crystal has failed, 0..1: a lotus someone drives dims and stutters with it, and smokes. `fed`:
   * what reaches it from the crystal now, 0..1: starved, its petals shiver and its heart goes out for a moment. `shut`: it closes, whoever is in it.
   */
  pose(w: World, seat: number, live: boolean, repaired: boolean, gutter = 0, fed = 1, shut = false) {
    const s = w.seats, tick = w.clock[0], t = tick / 60 + this.position.x;
    const active = seat >= 0, failing = !active && live && !repaired && !shut;
    const cast = active && s.phase[seat] !== PHASE.idle ? s.castId[seat] : 0;
    const nova = cast === CAST_ID.area;
    if (tick < this.last || !active) this.flash = -100;
    if (nova) this.flash = tick;
    // a fan leaves by the three petals that face the aim, thrown wide, as the flamethrower does
    if (tick < this.last || !active) this.fanned = -100;
    if (cast === CAST_ID.conjure) this.fanned = tick;
    const fan = tick - this.fanned < 21;
    // starved, a lotus falls half open and smokes, as it stood before anyone took it
    const choke = active && live ? gutter * 0.95 : 0, sags = !shut && (failing || (choke > 0.5 && !cast)), starved = shut ? 0 : 1 - fed;
    const target = sags ? 0.48 : tick - this.flash < 21 ? 1 : 0;
    const dt = this.last < 0 || tick < this.last ? 1 : (tick - this.last) / 60;
    this.last = tick;
    this.open += (target - this.open) * (1 - Math.exp(-dt * (nova ? 32 : 12)));
    const firing = cast === CAST_ID.force;
    if (firing) {
      this.flash = -100;
      this.open = 0;
    }
    this.vent = firing || fan ? 1 : this.vent * Math.exp(-dt * 16);
    const yaw = active ? -tau * w.mode.possession!.face(w, seat) : Math.PI / 2;
    const pitch = active ? -(1 - this.open) * (firing || fan ? 0.48 : cast === CAST_ID.place ? 0.74 : 0.36) : 0;
    if (yaw !== this.swivel.rotation.y) {
      this.swivel.rotation.y = yaw;
      this.swivel.updateMatrix();
    }
    if (pitch !== this.head.rotation.z) {
      this.head.rotation.z = pitch;
      this.head.updateMatrix();
    }
    const m = this.transform;
    for (let i = 0; i < 6; i++) {
      const angle = i * tau / 6;
      m.position.set(hinge * Math.cos(angle), 0, -hinge * Math.sin(angle));
      // The swivel keeps petals 5, 0 and 1 facing downrange.
      const spread = i === 5 || i < 2 ? Math.max(this.open, this.vent) : this.open;
      // (each petal on its own beat, and all of them a little looser while nothing comes)
      const shiver = starved * (0.1 + 0.09 * Math.sin(t * 41 + i * 2.1) + 0.05 * Math.sin(t * 67 + i * 4.7));
      m.rotation.set(0, angle, -1.31 * spread * (sags ? 1 + 0.63 * Math.sin(2.4 * i + this.position.x) : 1) - shiver);
      m.updateMatrix();
      for (const leaves of this.petals) leaves.setMatrixAt(i, m.matrix);
    }
    for (const leaves of this.petals) leaves.instanceMatrix.needsUpdate = true;
    const pulse = Math.max(0, Math.sin(t * 9) * Math.cos(t * 5));
    this.core.material.uniforms.heat.value = !live || (shut && this.open < 0.1) ? 0 : failing ? 0.25 + pulse * 0.75 : (1 - choke * (0.85 - pulse * 0.6)) * (1 - 0.85 * starved);
    this.core.material.uniforms.time.value = t * 2;
    this.core.children.forEach(band => { band.visible = live; });
    this.glow.visible = live && !shut;
    this.glow.scale.setScalar(failing ? 2.5 + pulse * 3 : (cast || this.open > 0.65 ? 4 : 2) * (1 - choke * (0.7 - pulse * 0.7)) * (1 - 0.6 * starved));
    m.rotation.set(0, 0, 0);
    this.smoke.visible = failing || choke > 0.2;
    if (this.smoke.visible) {
      for (let i = 0; i < this.smoke.count; i++) {
        const a = (t * 0.61 + i / 9) % 1;
        m.position.set(a * 2.35 + Math.sin(i * 25 + t) * 0.32, 3.4 + a * 4.8, -a);
        m.scale.set((1.32 + a * 2.6) * (1 + 0.4 * choke), (1.32 + a * 2.6) * (1 + 0.4 * choke), a);
        m.updateMatrix();
        this.smoke.setMatrixAt(i, m.matrix);
      }
      this.smoke.instanceMatrix.needsUpdate = true;
    }
    this.sparks.visible = failing || !!cast || choke > 0.2;
    if (this.sparks.visible) {
      for (let i = 0; i < this.sparks.count; i++) {
        const a = (t * 1.7 + i * 0.17) % 1;
        m.position.set(Math.sin(i * 37) * a * 1.7, 3.1 + a * (2.6 + Math.cos(i * 9)), Math.cos(i * 37) * a * 1.7);
        m.scale.setScalar((1 - a) * (1 + pulse * 2));
        m.updateMatrix();
        this.sparks.setMatrixAt(i, m.matrix);
      }
      this.sparks.instanceMatrix.needsUpdate = true;
    }
    m.scale.setScalar(1);
  }
}
