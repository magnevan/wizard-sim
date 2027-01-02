/** Straw as it is drawn in the harvest barn: bound sheaves leaned together in a stack, what lies loose on a floor, and the ash of a stack that has burnt down. In u, x and z on the ground and y up. */
import * as THREE from 'three';
import type { Rnd } from '../../world/building/dress';

const GRASS = ['#33521c', '#5b8128', '#8fae3c'].map((c) => new THREE.Color(c));
/** From a stack's foot to its top: the shade between the stalks, and the light on their tips. */
const DEEP = new THREE.Color('#8c6c32'), MID = new THREE.Color('#dcae4c'), TIP = new THREE.Color('#ffe69c'), TWINE = new THREE.Color('#8a6330');
/** u that one sheaf takes of a stack's length. */
const SHEAF = 1.5;

/** Triangles as they are added, each corner with a colour. */
class Strands {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private index: number[] = [];
  point(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color): number { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); return this.pos.length / 3 - 1; }
  tri(a: number, b: number, c: number): void { this.index.push(a, b, c); }
  /** A stalk from p by way of q to r, `wide` across, that catches the light as the surface it lies on does (n). */
  stalk(p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, wide: number, n: THREE.Vector3, from: THREE.Color, to: THREE.Color): void {
    const side = new THREE.Vector3().subVectors(r, p).cross(n).normalize().multiplyScalar(wide / 2), mid = from.clone().lerp(to, 0.6), at = (v: THREE.Vector3, k: number, c: THREE.Color): number => this.point(v.clone().addScaledVector(side, k), n, c);
    const a = at(p, -1, from), b = at(p, 1, from), c = at(q, -1, mid), d = at(q, 1, mid), e = at(r, 0, to);
    this.tri(a, b, d); this.tri(a, d, c); this.tri(c, d, e);
  }
  geometry(): THREE.BufferGeometry {
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)).setIndex(this.index);
  }
}

/** What all straw is drawn with; the colours are its corners'. */
export const strawMat = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });

/** A stack `wide` by `long` (along z) about 0, `high` at the crowns of its sheaves. */
export function stackGeometry(wide: number, long: number, high: number, rnd: Rnd): THREE.BufferGeometry {
  const s = new Strands(), n = Math.max(2, Math.round(long / SHEAF)), each = long / n, v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  for (let k = 0; k < n; k++) {
    // a sheaf stands on its cut ends, drawn in by its twine and spread again over it, and leans on the one behind
    const z0 = -long / 2 + (k + 0.5) * each, tall = high * (0.84 + 0.2 * rnd()), lean = -0.3 - 0.2 * rnd(), turn = rnd() * 6, rx = (wide / 2) * (1.08 + 0.1 * rnd()), rz = each * 0.82;
    const girth = (u: number): number => (u < 0.62 ? 1.1 - 0.26 * Math.sin((u / 0.62) * Math.PI / 2) : 0.84 + 0.42 * ((u - 0.62) / 0.38) - 1.0 * ((u - 0.62) / 0.38) ** 2.4);
    const on = (a: number, u: number, out = 0): THREE.Vector3 => { const g = girth(u) * (1 + 0.07 * Math.sin(a * 5 + turn) + 0.04 * Math.sin(a * 11 + turn * 2)) + out; return v(Math.cos(a) * rx * g + 0.05 * Math.sin(u * 5 + turn), u * tall, z0 + Math.sin(a) * rz * g + lean * u * u * tall * 0.6); };
    const normal = (a: number, u: number): THREE.Vector3 => v(Math.cos(a), u > 0.62 ? 0.3 + 1.6 * (u - 0.62) : 0.42, Math.sin(a)).normalize();
    const tone = (u: number, a: number): THREE.Color => DEEP.clone().lerp(MID, Math.min(1, 0.25 + u * 1.1)).multiplyScalar(0.72 + 0.16 * Math.sin(a * 13 + turn));
    // its body, dark: what shows between the stalks
    const A = 20, U = 8, ring: number[][] = [];
    for (let q = 0; q <= U; q++) ring.push(Array.from({ length: A }, (_, e) => { const a = (e / A) * 2 * Math.PI, u = q / U; return s.point(on(a, u, -0.05), normal(a, u), tone(u, a)); }));
    for (let q = 0; q < U; q++) for (let e = 0; e < A; e++) { const f = (e + 1) % A; s.tri(ring[q][e], ring[q + 1][e], ring[q + 1][f]); s.tri(ring[q][e], ring[q + 1][f], ring[q][f]); }
    const cap = s.point(on(0, 1, -girth(1)).add(v(0, 0.08, 0)), v(0, 1, 0), MID); for (let e = 0; e < A; e++) s.tri(ring[U][e], cap, ring[U][(e + 1) % A]);
    // its stalks: below the twine they spread to the ground, above it they bend over and out
    for (let q = 0; q < 300; q++) {
      const a = rnd() * 2 * Math.PI, low = rnd() < 0.5, bright = MID.clone().lerp(TIP, rnd() * 0.9).multiplyScalar(0.82 + 0.3 * rnd());
      const u0 = low ? 0.56 + 0.1 * rnd() : 0.52 + 0.12 * rnd(), u1 = low ? Math.max(0.01, u0 - 0.2 - 0.5 * rnd()) : Math.min(0.97, u0 + 0.12 + 0.34 * rnd()), b = a + (rnd() - 0.5) * 0.5, m = (a + b) / 2;
      s.stalk(on(a, u0, -0.01), on(m, (u0 + u1) / 2, 0.05 + 0.05 * rnd()), on(b, u1, 0.06 + 0.16 * rnd()), 0.05 + 0.05 * rnd(), normal(m, (u0 + u1) / 2), tone(0.45, a).lerp(bright, 0.45), bright);
    }
    // the ears over its crown
    for (let q = 0; q < 70; q++) {
      const a = rnd() * 2 * Math.PI, r = Math.sqrt(rnd()) * 0.5, p = on(a, 0.9, r - 0.8), up = p.clone().add(v(Math.cos(a) * 0.3 * r * 2, 0.2 + 0.2 * rnd(), Math.sin(a) * 0.3 * r * 2 + 0.06)), tip = up.clone().add(v(Math.cos(a) * 0.3 + (rnd() - 0.5) * 0.25, 0.02 - 0.16 * rnd(), Math.sin(a) * 0.3 + (rnd() - 0.5) * 0.2));
      s.stalk(p, up, tip, 0.07 + 0.04 * rnd(), normal(a, 0.8), MID, TIP.clone().multiplyScalar(0.85 + 0.25 * rnd()));
    }
    // the twine, two turns of it
    for (const u of [0.58, 0.635]) { const N = 20; for (let e = 0; e < N; e++) { const a = (e / N) * 2 * Math.PI, b = ((e + 1) / N) * 2 * Math.PI, o = [[a, -0.02], [b, -0.02], [b, 0.02], [a, 0.02]].map(([t, d]) => s.point(on(t, u + d, 0.09), normal(t, u), TWINE)); s.tri(o[0], o[3], o[2]); s.tri(o[0], o[2], o[1]); } }
    // and loose stalks round its foot
    for (let q = 0; q < 46; q++) { const a = rnd() * 2 * Math.PI, p = on(a, 0.01, 0.02 + 0.22 * rnd()).setY(0.03 + 0.04 * rnd()), t = rnd() * 2 * Math.PI, d = v(Math.cos(t), 0, Math.sin(t)).multiplyScalar(0.2 + 0.25 * rnd()); s.stalk(p, p.clone().add(d), p.clone().addScaledVector(d, 1.9), 0.05, v(0, 1, 0), MID, TIP); }
  }
  return s.geometry();
}

/** Loose straw on a floor: `n` stalks, each where `at` puts it. */
export function litterGeometry(n: number, at: () => [x: number, z: number], rnd: Rnd): THREE.BufferGeometry {
  const s = new Strands(), up = new THREE.Vector3(0, 1, 0);
  for (let q = 0; q < n; q++) {
    const [x, z] = at(), t = rnd() * 2 * Math.PI, l = 0.09 + 0.17 * rnd(), p = new THREE.Vector3(x, 0.035 + 0.03 * rnd(), z), bend = (rnd() - 0.5) * 0.9, c = MID.clone().lerp(TIP, rnd()).multiplyScalar(0.5 + 0.4 * rnd());
    const m = p.clone().add(new THREE.Vector3(Math.cos(t) * l, 0.02, Math.sin(t) * l)), e = m.clone().add(new THREE.Vector3(Math.cos(t + bend) * l, -0.02, Math.sin(t + bend) * l));
    s.stalk(p, m, e, 0.024 + 0.016 * rnd(), up, c, c);
  }
  return s.geometry();
}

/** Grass in tufts, one at each of `at`. */
export function grassGeometry(at: readonly (readonly [x: number, z: number])[], rnd: Rnd): THREE.BufferGeometry {
  const s = new Strands(), n = new THREE.Vector3(0, 1, 0.25).normalize();
  for (const [x, z] of at) for (let q = 0; q < 6; q++) {
    const t = rnd() * 2 * Math.PI, h = 0.2 + 0.3 * rnd(), p = new THREE.Vector3(x + 0.18 * (rnd() - 0.5), 0, z + 0.18 * (rnd() - 0.5)), d = new THREE.Vector3(Math.cos(t), 0, Math.sin(t) * 0.6).multiplyScalar(0.06 + 0.16 * rnd());
    s.stalk(p, p.clone().addScaledVector(d, 0.5).setY(h * 0.7), p.clone().addScaledVector(d, 1.7).setY(h), 0.08, n, GRASS[0], GRASS[1].clone().lerp(GRASS[2], rnd()));
  }
  return s.geometry();
}

const COAL = ['#211d26', '#302a35', '#413944', '#544b55'].map((c) => new THREE.Color(c)), EMBER = ['#ff5a14', '#ff9a2e', '#ffc65a'].map((c) => new THREE.Color(c));
/** What a stack `wide` by `long` leaves: a bed of ash and charred stalks, and apart from it the embers that glow in it. */
export function ashGeometry(wide: number, long: number, rnd: Rnd): { ash: THREE.BufferGeometry; embers: THREE.BufferGeometry } {
  const ash = new Strands(), embers = new Strands(), up = new THREE.Vector3(0, 1, 0), pick = (of: THREE.Color[]): THREE.Color => of[Math.floor(rnd() * of.length)];
  const spot = (out: number): THREE.Vector3 => { const a = rnd() * 2 * Math.PI, r = Math.sqrt(rnd()) * out; return new THREE.Vector3(Math.cos(a) * r * wide * 0.62, 0, Math.sin(a) * r * long * 0.56); };
  // the bed: a low, ragged patch
  const N = 44, mid = ash.point(new THREE.Vector3(0, 0.05, 0), up, COAL[0]), rim = Array.from({ length: N }, (_, k) => { const a = (k / N) * 2 * Math.PI, g = 0.86 + 0.2 * rnd(); return [0.72, 1].map((r, q) => ash.point(new THREE.Vector3(Math.cos(a) * wide * 0.62 * g * r, q ? 0.012 : 0.045, Math.sin(a) * long * 0.56 * g * r), up, COAL[q ? 2 : 1])); });
  for (let k = 0; k < N; k++) { const [a, b] = rim[k], [c, d] = rim[(k + 1) % N]; ash.tri(mid, c, a); ash.tri(a, c, d); ash.tri(a, d, b); }
  for (let q = 0; q < 90 * long / 5; q++) {
    // flakes and clinkers
    const p = spot(1), t = rnd() * 2 * Math.PI, r = 0.1 + 0.2 * rnd(), c = pick(COAL), h = 0.03 + 0.06 * rnd(), o = Array.from({ length: 5 }, (_, k) => { const a = t + (k / 5) * 2 * Math.PI; return p.clone().add(new THREE.Vector3(Math.cos(a) * r * (0.6 + 0.5 * rnd()), h * 0.4, Math.sin(a) * r * (0.6 + 0.5 * rnd()))); });
    const top = ash.point(p.clone().setY(h), up, c.clone().multiplyScalar(1.35)), i = o.map((v, k) => { const a = t + (k / 5) * 2 * Math.PI; return ash.point(v, new THREE.Vector3(Math.cos(a), 0.9, Math.sin(a)).normalize(), c); });
    for (let k = 0; k < 5; k++) ash.tri(top, i[(k + 1) % 5], i[k]);
  }
  for (let q = 0; q < 46 * long / 5; q++) { const p = spot(1).setY(0.08), t = rnd() * 2 * Math.PI, d = new THREE.Vector3(Math.cos(t), 0.1, Math.sin(t)).multiplyScalar(0.2 + 0.2 * rnd()); ash.stalk(p, p.clone().add(d), p.clone().addScaledVector(d, 2), 0.05, up, COAL[1], COAL[3]); }
  for (let q = 0; q < 60 * long / 5; q++) { const p = spot(0.8).setY(0.1), t = rnd() * 2 * Math.PI, d = new THREE.Vector3(Math.cos(t), 0.06, Math.sin(t)).multiplyScalar(0.1 + 0.2 * rnd()); embers.stalk(p, p.clone().add(d), p.clone().addScaledVector(d, 2), 0.075, up, pick(EMBER), EMBER[0]); }
  return { ash: ash.geometry(), embers: embers.geometry() };
}
