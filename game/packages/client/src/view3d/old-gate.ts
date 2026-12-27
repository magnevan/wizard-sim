/**
 * The doors of the old gate and the light that opens them (sim hold.ts): it rises on the stone while somebody stands there, fills the groove
 * over the ground to the gate, up one side, round the arch and down the other, and runs back when they leave. Full, it flares and the doors swing in.
 */
import * as THREE from 'three';
import { gateNow, markerOf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { gateRock } from '../world/kit-render';
import { COFFER, GROOVE, LIGHT_STONE, OLD_GATE, cofferLid, doorLeaf } from '../world/old-gate';

/** Half the width of the groove, and of the glow round its light. */
const HALF = 0.22, GLOW = 0.75;
/** s the light flares before the doors move, s they take, and how far they swing (radians). */
const FLARE = 0.6, SWING = 2.2, WIDE = 1.35;

/** uv: u along the line from the stone to its end, and across it (-1 to 1). `up`: 1 on the gate, 0 on the ground. */
const VERT = 'attribute float up; varying vec2 vUv; varying float vUp; void main() { vUv = uv; vUp = up; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const HEAD = `uniform float t, lit, all, held, flare, full; varying vec2 vUv; varying float vUp;
  float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
  float wave() { return 0.5 + 0.5 * sin(vUv.x * 5.0 - t * 5.0) * sin(vUv.x * 2.3 - t * 2.1 + 1.7); }`;
/** The groove itself, cut in the ground with a worn kerb, and what runs in it. */
const CUT = `${HEAD} void main() {
  float a = abs(vUv.y), on = smoothstep(0.35, -0.05, vUv.x - lit) * step(0.001, lit);
  vec3 dark = vec3(0.012, 0.01, 0.014), kerb = vec3(0.16, 0.12, 0.09) * (0.75 + 0.5 * hash(floor(vUv.x * 1.6) + (vUv.y > 0.0 ? 7.0 : 0.0)));
  float edge = smoothstep(0.62, 0.7, a) * (1.0 - vUp);
  float gap = smoothstep(0.04, 0.0, abs(fract(vUv.x * 1.6) - 0.5) - 0.46);
  vec3 c = mix(dark, kerb * (0.55 + 0.45 * gap), edge);
  float core = 1.0 - smoothstep(0.1, mix(0.68, 1.0, vUp), a);
  c += on * (vec3(0.75, 0.24, 0.01) * smoothstep(1.0, 0.0, a) + vec3(0.85, 0.36, 0.035) * core * (0.7 + 0.5 * wave()) + vec3(0.9, 0.62, 0.22) * smoothstep(0.34, 0.0, a) * (0.55 + 0.6 * wave())) * (1.0 + flare);
  // (as it runs back sparks are left behind it for a while)
  float spark = step(0.72, hash(floor(vUv.x * 5.0) + floor(t * 6.0) * 0.37)) * (1.0 - on) * (1.0 - held) * smoothstep(5.0, 0.0, vUv.x - lit) * step(0.001, lit);
  c += spark * core * vec3(1.6, 0.75, 0.12);
  c *= mix(1.0, 0.42, on * (1.0 - held) * step(flare, 0.0) * (1.0 - full));
  gl_FragColor = vec4(c, mix(1.0 - smoothstep(0.92, 1.0, a), 1.0, vUp));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const HALO = `${HEAD} void main() {
  float a = abs(vUv.y), on = smoothstep(0.5, -0.1, vUv.x - lit) * step(0.001, lit), soft = (1.0 - a) * (1.0 - a), tip = exp(-abs(vUv.x - lit) * 1.6) * held;
  gl_FragColor = vec4(vec3(1.0, 0.42, 0.06) * soft * (on * (0.2 + 0.08 * wave()) + tip * 0.45) * (1.0 + 1.6 * flare), 1.0); }`;
/** On the stone's top and the ground round it. uv from its middle. */
const POOL = `${HEAD} void main() { float r = length(vUv), a = max(0.0, 1.0 - r);
  float ring = smoothstep(0.09, 0.0, abs(r - 0.42)) + smoothstep(0.3, 0.0, r);
  gl_FragColor = vec4(vec3(1.0, 0.56, 0.13) * (vUp > 0.5 ? (0.1 + all * 1.5) * (ring * 0.9 + a * 0.7) : a * a * 0.5 * all) * (0.9 + 0.1 * sin(t * 4.0)) * (1.0 + flare), 1.0); }`;

/** The line the groove follows: points, the way across it at each, and whether it is on the gate. */
interface Line { p: THREE.Vector3; across: THREE.Vector3; up: number }

export class OldGateView {
  private readonly group = tag(new THREE.Group(), 'props');
  private readonly u = { t: { value: 0 }, lit: { value: 0 }, all: { value: 0 }, held: { value: 0 }, flare: { value: 0 }, full: { value: 0 } };
  private readonly leaves: THREE.Mesh[] = [];
  private readonly glint: THREE.Mesh;
  private readonly lid = new THREE.Group();
  private long = 0; private built = ''; private lit = 0; private glow = 0; private last = 0;

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'old-gate';
    this.glint = this.pool(1);
  }
  private light(fragmentShader: string, add: boolean): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...(add ? { blending: THREE.AdditiveBlending } : { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) });
  }
  private pool(up: number): THREE.Mesh {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 2 - 1, uv.getY(k) * 2 - 1);
    g.setAttribute('up', new THREE.Float32BufferAttribute([up, up, up, up], 1));
    const m = new THREE.Mesh(g, this.light(POOL, true)); m.raycast = () => {}; m.renderOrder = 4;
    return m;
  }

  /** Everything that stands still, made once for the land it is in. Says whether it could: the rock's texture may still be on its way. */
  private build(w: World, ground: (x: number, y: number) => THREE.Vector3): boolean {
    const rock = gateRock();
    if (!rock) return false;
    this.clear();
    const s = markerOf(w.def, 'hold')!, a = markerOf(w.def, 'hold-door-0')!, b = markerOf(w.def, 'hold-door-1')!, mx = (a.x + b.x) / 2;
    const face = a.y + OLD_GATE.deep - OLD_GATE.sunk + 0.12, line: Line[] = [], flat = (x: number, y: number): THREE.Vector3 => { const g = ground(x, y).clone(); g.y += 0.035; return g; };
    // over the ground: from the stone's back towards the gate, aside beside the way in, and on to its foot
    const bend = new THREE.CatmullRomCurve3([[s.x, s.y - LIGHT_STONE.top - 0.1], [s.x, s.y - 2.1], [s.x - 0.5, s.y - 2.8], [mx - GROOVE + 0.6, s.y - 3.2], [mx - GROOVE, s.y - 4], [mx - GROOVE, face + 0.9], [mx - GROOVE, face]].map(([x, y]) => new THREE.Vector3(x, 0, y)), false, 'centripetal');
    for (const q of bend.getSpacedPoints(44)) line.push({ p: flat(q.x, q.z), across: new THREE.Vector3(), up: 0 });
    line.forEach((l, k) => { const d = line[Math.min(line.length - 1, k + 1)].p.clone().sub(line[Math.max(0, k - 1)].p).setY(0).normalize(); l.across.set(-d.z, 0, d.x); });
    // (its foot in the scene's own measure, which isn't the sim's)
    const foot = ground(mx, a.y).clone(), front = foot.z + face - a.y; foot.y = line[line.length - 1].p.y;
    // and up, over and down
    const on = (x: number, y: number, ax: number, ay: number): void => { line.push({ p: new THREE.Vector3(foot.x + x, foot.y + y, front), across: new THREE.Vector3(ax, ay, 0), up: 1 }); };
    for (let k = 0; k <= 6; k++) on(-GROOVE, (k / 6) * OLD_GATE.spring, 1, 0);
    for (let k = 1; k < 24; k++) { const q = Math.PI * (1 - k / 24); on(Math.cos(q) * GROOVE, OLD_GATE.spring + Math.sin(q) * GROOVE, -Math.cos(q), -Math.sin(q)); }
    for (let k = 6; k >= 0; k--) on(GROOVE, (k / 6) * OLD_GATE.spring, -1, 0);
    const ribbon = (half: number, off: number): THREE.BufferGeometry => {
      const pos: number[] = [], uv: number[] = [], up: number[] = [], index: number[] = [];
      let u = 0;
      line.forEach((l, k) => {
        if (k) u += l.p.distanceTo(line[k - 1].p);
        for (const q of [-1, 1]) { const wide = half * (l.up ? 1 : 1.5); pos.push(l.p.x + l.across.x * q * wide, l.p.y + l.across.y * q * wide + (l.up ? 0 : off), l.p.z + l.across.z * q * wide + (l.up ? off : 0)); uv.push(u, q); up.push(l.up); }
        if (k && l.up === line[k - 1].up) { const v = k * 2; index.push(v - 2, v - 1, v, v - 1, v + 1, v); }
      });
      this.long = u;
      return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('up', new THREE.Float32BufferAttribute(up, 1)).setIndex(index);
    };
    for (const [half, off, code, add] of [[HALF, 0, CUT, false], [GLOW, 0.3, HALO, true]] as const) { const m = new THREE.Mesh(ribbon(half, off), this.light(code, add)); m.raycast = () => {}; m.renderOrder = add ? 4 : 2; this.group.add(m); }
    const top = this.pool(1), round = this.pool(0), at = ground(s.x, s.y).clone(), c = markerOf(w.def, 'hold-chest')!;
    top.position.copy(at).setY(at.y + LIGHT_STONE.high + 0.03); top.scale.setScalar(LIGHT_STONE.top); round.position.copy(at).setY(at.y + 0.12); round.scale.setScalar(4.5);
    this.glint.position.copy(ground(c.x, c.y)); this.glint.position.y += 0.12; this.glint.position.z -= 1.2; this.glint.scale.setScalar(2.2);
    this.group.add(top, round, this.glint);
    // the coffer's lid, with the ring that is on the stone and on the doors
    const slab = new THREE.Mesh(cofferLid(), rock), ring = this.pool(1); slab.castShadow = slab.receiveShadow = true; slab.raycast = () => {};
    ring.position.y = COFFER.lid + 0.03; ring.scale.setScalar(COFFER.wide * 0.9); this.lid.add(slab, ring); this.lid.userData.at = ground(c.x, c.y - 1.2).clone(); this.group.add(this.lid);
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(doorLeaf(side), rock); m.position.set(foot.x + side * OLD_GATE.half, foot.y, foot.z - 0.12); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; this.leaves.push(m); this.group.add(m);
    }
    return true;
  }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const g = gateNow(w)!;
    if (this.built !== w.def.id) { if (!this.build(w, ground)) return; this.built = w.def.id; this.lit = g.lit; }
    if (!this.group.parent) this.parent.add(this.group);
    const dt = Math.min(0.1, Math.max(0, t - this.last)), since = g.opened < 0 ? -1 : t - g.opened / 60, near = 1 - Math.exp(-dt * 9);
    this.last = t;
    this.lit += (g.lit - this.lit) * (since > 0.3 ? 1 : near); if (g.lit === 0 && this.lit < 0.004) this.lit = 0;
    this.glow += ((g.held || since >= 0 ? 1 : Math.min(0.4, g.lit * 4)) - this.glow) * near;
    // (what is full stays lit, a little softer once the gate stands open)
    const flare = since < 0 ? 0 : Math.max(-0.35, 2.2 * Math.exp(-since * 1.6) - 0.35);
    this.u.t.value = t % 600; this.u.lit.value = this.lit * (this.long + 0.5); this.u.all.value = this.glow; this.u.held.value = g.held && since < 0 ? 1 : 0; this.u.flare.value = flare; this.u.full.value = since >= 0 ? 1 : 0;
    const q = since < 0 ? 0 : Math.min(1, Math.max(0, (since - FLARE) / SWING)), open = q * q * (3 - 2 * q) * WIDE;
    this.leaves.forEach((m, k) => { m.rotation.y = k ? -open : open; });
    // (its light swells as the lid goes, and is gone with what was in it)
    const took = g.chest < 0 ? 0 : (t - g.chest / 60) / 1.3;
    this.glint.visible = since >= 0 && took < 1; this.glint.scale.setScalar(2.2 * (1 + 1.6 * Math.sin(Math.min(1, took * 1.6) * Math.PI)) * Math.min(1, 3 * (1 - took)));
    // (pushed back off the coffer, to lean behind it)
    const p = g.chest < 0 ? 0 : Math.min(1, (t - g.chest / 60) / 0.7), off = p * p * (3 - 2 * p), at = this.lid.userData.at as THREE.Vector3;
    this.lid.position.set(at.x, at.y + COFFER.high - 0.12 * off, at.z - 0.95 * off); this.lid.rotation.x = -0.75 * off;
  }

  hide(): void { this.group.removeFromParent(); }

  /** (the rock's material is the kit's) */
  private clear(): void { const rock = gateRock(); this.group.remove(this.glint); this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); if (m.material !== rock) (m.material as THREE.Material).dispose(); }); this.lid.clear(); this.group.clear(); this.leaves.length = 0; }
  dispose(): void { this.hide(); this.clear(); this.glint.geometry.dispose(); (this.glint.material as THREE.Material).dispose(); }
}
