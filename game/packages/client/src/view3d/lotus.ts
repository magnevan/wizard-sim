/** The opening's fire battery. Local +X is downrange. One hinged shell repeated six times.
 * why: code/2026-12-19-lotus */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAST_ID, PHASE, type World } from '@wizard-sim/sim';

const tau = 2 * Math.PI;
const metal = (color: number, metalness = 0.42, roughness = 0.34) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
const gold = metal(0xdf8b24), bright = metal(0xffd66a), bronze = metal(0x63321e);
const blue = metal(0x101c54, 0.18), ruby = metal(0x921127, 0.22, 0.27);
const stone = [0xab7766, 0xb57b61, 0xba856c, 0x9f6955].map(c => metal(c, 0, 0.91));
const V = T.Vector3;
const polar = (r: number, h: number, a: number) => new V(r * Math.cos(a), h, r * Math.sin(a));

/** Bake ornaments into their rigid part, one draw per finish. */
class Part {
  private byFinish = new Map<T.Material, T.BufferGeometry[]>();
  add(mat: T.Material, g: T.BufferGeometry) {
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
  private petals: T.Group[] = [];
  private core = new T.Mesh(new T.SphereGeometry(0.69, 24, 16), sunlight());
  private glow = new T.Sprite(new T.SpriteMaterial({ map: plume ??= haze(), color: 0xff8e16, blending: T.AdditiveBlending, depthWrite: false }));
  private smoke = Array.from({ length: 9 }, () => new T.Sprite(new T.SpriteMaterial({ map: plume, color: 0x2b2022, depthWrite: false })));
  private sparks = Array.from({ length: 12 }, () => new T.Mesh(spark, ember));
  private last = -1;
  private open = 0.5;
  private flash = -100;

  constructor() {
    super();
    base ??= dais(); petal ??= shell();
    this.add(base.clone(), this.swivel, ...this.smoke, ...this.sparks);
    this.swivel.add(this.head);
    this.head.position.y = 1.78;
    this.core.position.y = 0.72;
    for (let i = 0; i < 3; i++) {
      const band = new T.Mesh(new T.TorusGeometry(0.695, 0.024, 5, 40), ember);
      band.rotation.set(0.72, i * tau / 3, 0);
      this.core.add(band);
    }
    this.glow.position.y = 1.42;
    const cup = new Part();
    cup.disk(bronze, 0.55, 0, 0.5, 0.83);
    cup.hoop(gold, 0.8, 0.23, 0.09);
    cup.hoop(bright, 0.7, 0.55, 0.05);
    this.head.add(cup.finish(), this.core, this.glow);
    for (let i = 0; i < 6; i++) {
      const socket = new T.Group(), leaf = petal.clone();
      socket.rotation.y = i * tau / 6;
      leaf.position.x = hinge;
      socket.add(leaf); this.head.add(socket); this.petals.push(leaf);
    }
  }

  pose(w: World, seat: number, live: boolean, repaired: boolean) {
    const s = w.seats, tick = w.clock[0], t = tick / 60 + this.position.x;
    const active = seat >= 0, failing = !active && live && !repaired;
    const cast = active && s.phase[seat] !== PHASE.idle ? s.castId[seat] : 0;
    const nova = cast === CAST_ID.area;
    if (tick < this.last || !active) this.flash = -100;
    if (nova) this.flash = tick;
    const target = failing ? 0.48 : tick - this.flash < 21 ? 1 : 0;
    const dt = this.last < 0 || tick < this.last ? 1 : (tick - this.last) / 60;
    this.last = tick;
    this.open += (target - this.open) * (1 - Math.exp(-dt * (nova ? 32 : 12)));
    this.swivel.rotation.y = active ? -tau * w.mode.possession!.face(w, seat) : Math.PI / 2;
    this.head.rotation.z = active ? -(1 - this.open) * (cast === CAST_ID.force ? 1.06 : cast === CAST_ID.place ? 0.74 : 0.36) : 0;
    for (const [i, leaf] of this.petals.entries()) leaf.rotation.z = -1.31 * this.open * (failing ? 1 + 0.63 * Math.sin(2.4 * i + this.position.x) : 1);
    const pulse = Math.max(0, Math.sin(t * 9) * Math.cos(t * 5));
    this.core.material.uniforms.heat.value = !live ? 0 : failing ? 0.25 + pulse * 0.75 : 1;
    this.core.material.uniforms.time.value = t * 2;
    this.core.children.forEach(band => { band.visible = live; });
    this.glow.visible = live;
    this.glow.scale.setScalar(failing ? 2.5 + pulse * 3 : cast || this.open > 0.65 ? 4 : 2);
    this.smoke.forEach((m, i) => {
      m.visible = failing;
      const a = (t * 0.61 + i / 9) % 1;
      m.position.set(a * 2.35 + Math.sin(i * 25 + t) * 0.32, 3.4 + a * 4.8, -a);
      m.scale.setScalar(1.32 + a * 2.6);
      m.material.opacity = 0.94 * (1 - a * a);
    });
    this.sparks.forEach((m, i) => {
      m.visible = failing || !!cast;
      const a = (t * 1.7 + i * 0.17) % 1;
      m.position.set(Math.sin(i * 37) * a * 1.7, 3.1 + a * (2.6 + Math.cos(i * 9)), Math.cos(i * 37) * a * 1.7);
      m.scale.setScalar((1 - a) * (1 + pulse * 2));
    });
  }
}
