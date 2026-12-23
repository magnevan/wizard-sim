/**
 * The battery's well: a round plinth with an engraved disc, three curved arms, and a fire crystal hung between them that
 * is really four shards fitted together. Built in code, because the shards and the arms move one by one.
 *
 * It is a view given its state (sim battery-waves.ts crystalState) and holds none of its own: the same state at the same time
 * draws the same picture, so a rollback redraws it. It taps magic, not water, so nothing here
 * may look like liquid. why: design/2026-12-22-battery-crystal, code/2026-12-22-battery-crystal
 */
import * as THREE from 'three';
import { WELL, type CrystalState } from '@wizard-sim/sim';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex } from './kit-lights';

/** u: the plinth's radius and height, the arms' height over the disc, the crystal's radius, its middle and its two points over the disc. */
const R = 1.95, FOOT = 0.9, ARM = 7.3, GIRTH = 0.94, MID = 4.05, UP = 2.55, DOWN = 2.75;
const V = THREE.Vector3, TAU = Math.PI * 2;

/* ---------- the paint: one picture for the stone, the enamel, the gilt and the disc ---------- */

/** The picture's parts (u0, v0, u1, v1, from the foot up). */
const AT = { disc: [0, 0.5, 0.5, 1], enamel: [0.5, 0.5, 0.75, 1], gold: [0.76, 0.76, 0.99, 0.99], badge: [0.76, 0.51, 0.99, 0.74], stone: [0, 0, 1, 0.25], cope: [0, 0.27, 1, 0.48] } as const;
type Part = keyof typeof AT;
const N = 1024;
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** Draws in one part of the picture, 0..w across and 0..h down, `w` px wide. */
function inPart(x: CanvasRenderingContext2D, p: Part, draw: (w: number, h: number) => void): void {
  const [u0, v0, u1, v1] = AT[p], w = (u1 - u0) * N, h = (v1 - v0) * N;
  x.save(); x.beginPath(); x.rect(u0 * N, (1 - v1) * N, w, h); x.clip(); x.translate(u0 * N, (1 - v1) * N); draw(w, h); x.restore();
}
/** The eight-pointed star, rings and glyphs of the disc: gilt on the painting, light on the glow. */
function engraving(x: CanvasRenderingContext2D, s: number, ink: string, fill: string): void {
  const c = s / 2;
  x.strokeStyle = ink; x.fillStyle = fill;
  for (const [r, l] of [[0.93, 0.045], [0.68, 0.018], [0.61, 0.012]]) { x.lineWidth = l * c; x.beginPath(); x.arc(c, c, r * c, 0, TAU); x.stroke(); }
  for (const [n, long, wide, off] of [[8, 0.42, 0.1, TAU / 16], [8, 0.6, 0.12, 0]] as const) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + off;
      x.beginPath(); x.moveTo(c + Math.cos(a) * long * c, c + Math.sin(a) * long * c);
      x.lineTo(c + Math.cos(a + TAU / 16) * wide * c * 1.5, c + Math.sin(a + TAU / 16) * wide * c * 1.5); x.lineTo(c, c);
      x.lineTo(c + Math.cos(a - TAU / 16) * wide * c * 1.5, c + Math.sin(a - TAU / 16) * wide * c * 1.5); x.closePath(); x.fill();
    }
  }
  const r = dice(11);
  x.lineWidth = 0.02 * c; x.lineCap = 'round';
  for (let i = 0; i < 24; i++) {   // the glyphs: a stem with a bar, a hook or an eye, no two alike
    x.save(); x.translate(c, c); x.rotate((i / 24) * TAU); x.translate(0, -0.795 * c);
    const q = 0.055 * c;
    x.beginPath(); x.moveTo(0, -q); x.lineTo(0, q);
    if (r() < 0.6) { x.moveTo(-q * 0.7, -q * 0.2); x.lineTo(q * 0.7, q * (r() - 0.5)); }
    if (r() < 0.6) { x.moveTo(0, -q); x.lineTo(q * 0.8, -q * 0.4); }
    if (r() < 0.5) { x.moveTo(q * 0.5, q * 0.6); x.arc(0, q * 0.6, q * 0.5, 0, TAU); }
    x.stroke(); x.restore();
  }
}
/** A gilt leaf from (0, 0) up to its tip at length l. */
function leaf(x: CanvasRenderingContext2D, px: number, py: number, a: number, l: number): void {
  x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0);
  x.quadraticCurveTo(l * 0.38, -l * 0.45, 0, -l); x.quadraticCurveTo(-l * 0.38, -l * 0.45, 0, 0); x.fill(); x.restore();
}
const GILT = '#e9ab45', SHEEN = '#6b3c0e';
/** The arm's gilt: a stem with paired leaves, a lotus at its foot, a band along each edge. */
function vine(x: CanvasRenderingContext2D, w: number, h: number): void {
  x.lineWidth = w * 0.03;
  x.beginPath(); for (let k = 0; k <= 60; k++) x.lineTo(w / 2 + Math.sin((k / 60) * TAU * 3) * w * 0.05, h - (k / 60) * h); x.stroke();
  for (let k = 0; k < 11; k++) {
    const y = h * (0.97 - k * 0.088), l = w * (0.34 - k * 0.012);
    leaf(x, w / 2, y, 0.95, l); leaf(x, w / 2, y, -0.95, l);
  }
  for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) leaf(x, w / 2, h * 0.985, a, w * 0.42);
  x.fillRect(0, 0, w * 0.14, h); x.fillRect(w * 0.86, 0, w * 0.14, h);
}
const paint = canvasTex(N, N, (x) => {
  const r = dice(5);
  inPart(x, 'gold', (w, h) => {
    x.fillStyle = '#e2a040'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { x.fillStyle = r() < 0.5 ? 'rgba(130,70,20,0.12)' : 'rgba(255,226,150,0.16)'; x.fillRect(r() * w, r() * h, 3 + r() * 26, 1 + r() * 3); }
  });
  inPart(x, 'enamel', (w, h) => {   // up the arm: deep blue between gilt edges, a stem with paired leaves
    const g = x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#141d55'); g.addColorStop(0.5, '#243489'); g.addColorStop(1, '#141d55');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = x.strokeStyle = GILT; vine(x, w, h);
  });
  inPart(x, 'badge', (w, h) => {   // the lotus on the shield
    x.fillStyle = '#1b2a78'; x.fillRect(0, 0, w, h); x.fillStyle = GILT;
    for (const [a, l] of [[-1.25, 0.34], [1.25, 0.34], [-0.75, 0.46], [0.75, 0.46], [-0.35, 0.52], [0.35, 0.52], [0, 0.6]]) leaf(x, w / 2, h * 0.72, a, l * w);
    x.fillRect(w * 0.3, h * 0.76, w * 0.4, h * 0.05);
  });
  for (const [p, n, base] of [['stone', 14, ['#d2a878', '#c89c6c', '#dab488', '#bf9264']], ['cope', 18, ['#e6c596', '#dcb884', '#ecd0a6', '#d4ae7a']]] as const) inPart(x, p, (w, h) => {
    x.fillStyle = '#7c5a3c'; x.fillRect(0, 0, w, h);
    const rows = p === 'stone' ? 2 : 1;
    for (let j = 0; j < rows; j++) for (let i = -1; i < n; i++) {
      const bw = w / n, bh = h / rows, bx = (i + (j % 2) * 0.5) * bw + 2, by = j * bh + 2;
      x.fillStyle = base[Math.floor(r() * 4)]; x.fillRect(bx, by, bw - 4, bh - 4);
      x.fillStyle = 'rgba(255,240,206,0.35)'; x.fillRect(bx, by, bw - 4, 5); x.fillStyle = 'rgba(80,44,20,0.25)'; x.fillRect(bx, by + bh - 11, bw - 4, 7);
      for (let k = 0; k < 40; k++) { x.fillStyle = r() < 0.5 ? 'rgba(96,60,32,0.16)' : 'rgba(255,238,204,0.18)'; x.fillRect(bx + r() * (bw - 14), by + r() * (bh - 10), 2 + r() * 9, 2 + r() * 4); }
    }
  });
  inPart(x, 'disc', (w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, '#33479f'); g.addColorStop(1, '#17225f');
    x.fillStyle = g; x.fillRect(0, 0, w, w); engraving(x, w, GILT, '#f0b852');
  });
});
/** What of it gives light: the disc's engraving, warmest under the crystal; and a little of the gilt, so the arms keep their gold edges in the shade. */
const glow = canvasTex(N, N, (x) => {
  x.fillStyle = '#000'; x.fillRect(0, 0, N, N);
  inPart(x, 'gold', (w, h) => { x.fillStyle = SHEEN; x.fillRect(0, 0, w, h); });
  inPart(x, 'enamel', (w, h) => { x.fillStyle = x.strokeStyle = SHEEN; vine(x, w, h); });
  inPart(x, 'disc', (w) => {
    engraving(x, w, '#ff8a1c', '#ffb23c');
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w * 0.36);
    g.addColorStop(0, 'rgba(255,244,190,1)'); g.addColorStop(0.3, 'rgba(255,176,60,0.6)'); g.addColorStop(1, 'rgba(255,120,20,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  });
});
for (const t of [paint, glow]) if (t) t.anisotropy = 8;

/* ---------- the materials: what changes is in these uniforms, so a copy the camera's fade makes (fade.ts) follows it ---------- */

const U = {
  /** each shard's fire, 0 out to 1 */ wHeat: { value: new THREE.Vector4(1, 1, 1, 1) },
  /** the light in the gaps between them; the flare over all; the ember left in each */ wGap: { value: 0 }, wFlare: { value: 0 }, wEmber: { value: 0 },
  /** the disc's light */ wDisc: { value: 1 },
};
const BODY = new THREE.MeshStandardMaterial({ map: paint, emissive: 0xffffff, emissiveMap: glow, roughness: 0.5, metalness: 0.12 });
BODY.onBeforeCompile = (sh) => {
  sh.uniforms.wDisc = U.wDisc;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float wDisc;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vEmissiveMapUv.x < 0.5) totalEmissiveRadiance *= wDisc;');
};
BODY.customProgramCacheKey = () => 'battery-well-body';
/**
 * Fire glass. Lit, there is a light inside it: brightest where the eye looks through the crystal's heart, deep red at its
 * edges, and a few facets catch the sun. Out, it is a dark dull red with a faint ember in each shard. A broken face is
 * rough and darker than the outside.
 */
const GLASS = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x3c070b, emissive: 0xffffff, roughness: 0.5, metalness: 0 });
GLASS.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aShard;\nattribute vec3 aHome;\nvarying vec4 vShard;\nvarying vec3 vSelf, vHeart, vUp, vEye;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vShard = aShard; vSelf = position;
vHeart = (modelViewMatrix * vec4(position - aHome, 1.0)).xyz; vUp = (modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; vEye = (modelViewMatrix * vec4(position, 1.0)).xyz;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec4 wHeat; uniform float wGap, wFlare, wEmber;
varying vec4 vShard;   // which shard; 1 on a broken face; the facet's own tone; 0 at its middle, 1 on its rim
varying vec3 vSelf, vHeart, vUp, vEye;   // from the shard's own middle; and as the eye sees them: the whole crystal's heart, its long way, this point`)
    .replace('#include <emissivemap_fragment>', `
{
  int k = int(vShard.x + 0.5);
  float heat = k == 0 ? wHeat.x : k == 1 ? wHeat.y : k == 2 ? wHeat.z : wHeat.w;
  // how near the line of sight passes the heart: across the crystal, and along it
  vec3 ray = normalize(vEye), up = normalize(vUp), d = ray * dot(ray, vHeart) - vHeart;
  float along = dot(d, up), core = exp(-dot(d - up * along, d - up * along) * 7.0 - along * along * 0.42);
  float rim = smoothstep(1.0 - max(0.07, 1.5 * fwidth(vShard.w)), 1.0, vShard.w), tone = vShard.z;
  vec3 fire = mix(vec3(0.045, 0.001, 0.001), vec3(0.34, 0.010, 0.002), tone);
  fire += vec3(0.95, 0.20, 0.012) * core * (0.35 + 0.65 * tone) + vec3(0.5, 0.26, 0.09) * smoothstep(0.86, 0.95, tone);
  totalEmissiveRadiance = fire * heat + vec3(0.42, 0.075, 0.005) * rim * (0.05 + 0.55 * heat);
  totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.55, 0.060, 0.002) * (0.25 + 0.75 * tone) * max(wGap, 0.5 * heat), vShard.y);
  totalEmissiveRadiance += vec3(0.55, 0.055, 0.003) * wEmber * exp(-dot(vSelf, vSelf) * 6.0);
  totalEmissiveRadiance += (vec3(0.5, 0.08, 0.002) * wFlare + vec3(0.5, 0.5, 0.12) * wFlare * wFlare) * (0.3 + 0.9 * tone + 0.6 * rim);
}`);
};
GLASS.customProgramCacheKey = () => 'battery-well-glass';
const softTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgba(255,255,255,${(Math.exp(-((i / 10) ** 2) * 5) - Math.exp(-5)) / (1 - Math.exp(-5))})`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});
/** Across the beam: a bright thread in a soft sleeve. */
const beamTex = canvasTex(4, 64, (x) => {
  const g = x.createLinearGradient(0, 0, 64, 0);
  for (const [k, a] of [[0, 0], [0.3, 0.16], [0.44, 0.75], [0.5, 1], [0.56, 0.75], [0.7, 0.16], [1, 0]]) g.addColorStop(k, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 4);
});
const light = (color: number, map: THREE.Texture | null) => ({ color, map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
/** The soft light round the crystal: drawn over the arms too, or it would end in a hard line where its flat picture meets them. */
const HALO = new THREE.SpriteMaterial({ ...light(0xff7a20, softTex), opacity: 0.3, depthTest: false });
const BEAM = new THREE.MeshBasicMaterial({ ...light(0xffb440, beamTex), side: THREE.DoubleSide, forceSinglePass: true });
const WAVE = new THREE.MeshBasicMaterial({ ...light(0xffc46a, beamTex), opacity: 0 });

/* ---------- the shapes ---------- */

const lerp = THREE.MathUtils.lerp;
/** A geometry's uv, 0..1, laid into a part of the picture. */
function into(g: THREE.BufferGeometry, p: Part, turns = 1): THREE.BufferGeometry {
  const uv = g.attributes.uv, [u0, v0, u1, v1] = AT[p];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(u0, u1, (uv.getX(i) * turns)), lerp(v0, v1, uv.getY(i)));
  return g.index ? g.toNonIndexed() : g;
}
const merged = (gs: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(gs.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }))!;
const hoop = (r: number, y: number, w: number) => into(new THREE.TorusGeometry(r, w, 8, 72).rotateX(Math.PI / 2).translate(0, y, 0), 'gold');

function plinthGeometry(): THREE.BufferGeometry {
  const gs = [
    into(new THREE.CylinderGeometry(R * 0.97, R, FOOT - 0.18, 72, 1, true).translate(0, (FOOT - 0.18) / 2, 0), 'stone'),
    into(new THREE.CylinderGeometry(R * 1.02, R * 1.02, 0.18, 72, 1, true).translate(0, FOOT - 0.09, 0), 'cope'),
    into(new THREE.RingGeometry(R * 0.965, R * 1.02, 72, 1).rotateX(-Math.PI / 2).translate(0, FOOT, 0), 'gold'),
    into(new THREE.CircleGeometry(R * 0.97, 72).rotateX(-Math.PI / 2).translate(0, FOOT + 0.01, 0), 'disc'),
    hoop(R * 0.99, FOOT, 0.045),
  ];
  // the lotus shield on its front (+z), a little proud of the stone
  const s = new THREE.Shape([[-0.36, 0.34], [0.36, 0.34], [0.36, -0.12], [0, -0.46], [-0.36, -0.12]].map(([a, b]) => new THREE.Vector2(a, b)));
  const plate = (k: number, z: number, p: Part) => {
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }).scale(k, k, 1).translate(0, FOOT * 0.62, z), q = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < q.count; i++) uv.setXY(i, 0.5 + q.getX(i) / (0.8 * k), (q.getY(i) - FOOT * 0.62 + 0.46 * k) / (0.8 * k));
    return into(g, p);
  };
  gs.push(plate(1, R * 0.98, 'gold'), plate(0.8, R * 0.98 + 0.03, 'badge'));
  return merged(gs);
}

/** An arm's middle line: how far out from the crystal's axis and how high over the disc, from its foot to its tip. */
const LINE = new THREE.CatmullRomCurve3([[1.46, 0], [1.38, 0.7], [1.3, 1.35], [1.5, 2.2], [1.8, 3.35], [1.7, 4.5], [1.18, 5.6], [0.62, 6.5], [0.3, ARM]].map(([r, h]) => new V(r, h, 0)), false, 'centripetal');
/**
 * One arm, its foot at the origin and leaning over +x's far side, as a band swept up LINE: enamel faces between gilt
 * edges, narrowing to a point. `wide`: across it (u, at the foot), `deep`: in its own plane.
 */
function armGeometry(wide: number, deep: number): THREE.BufferGeometry {
  const S = 44, gs: THREE.BufferGeometry[] = [], foot = LINE.getPoint(0);
  const ring = (t: number) => {
    const p = LINE.getPoint(t).sub(foot), d = LINE.getTangent(t), n = new V(-d.y, d.x, 0);   // n: toward the crystal
    const k = Math.pow(1 - t, 0.62) * (1 + 0.12 * Math.exp(-t * 14)) * (1 - 0.18 * Math.exp(-((t - 0.24) ** 2) * 60));
    return { p, n, w: Math.max(0.012, (wide / 2) * k), d: Math.max(0.012, (deep / 2) * k) };
  };
  const at = (r: ReturnType<typeof ring>, a: number, b: number) => r.p.clone().addScaledVector(r.n, a * r.d).add(new V(0, 0, b * r.w));
  const strip = (part: Part, a0: number, b0: number, a1: number, b1: number) => {
    const pos: number[] = [], uv: number[] = [];
    for (let i = 0; i < S; i++) {
      const r0 = ring(i / S), r1 = ring((i + 1) / S), q = [at(r0, a0, b0), at(r0, a1, b1), at(r1, a1, b1), at(r1, a0, b0)], t = [[0, i / S], [1, i / S], [1, (i + 1) / S], [0, (i + 1) / S]];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k].x, q[k].y, q[k].z); uv.push(t[k][0], t[k][1]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    gs.push(into(g, part));
  };
  // the four faces, sunk a little between the corners' gilt rails
  strip('enamel', 0.86, 0.84, 0.86, -0.84); strip('enamel', -0.86, -0.84, -0.86, 0.84);
  strip('enamel', -0.84, 0.86, 0.84, 0.86); strip('enamel', 0.84, -0.86, -0.84, -0.86);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const o = [[a, b], [a * 0.72, b], [a * 0.72, b * 0.72], [a, b * 0.72]];
    if (a * b > 0) o.reverse();
    for (let i = 0; i < 4; i++) strip('gold', o[i][0], o[i][1], o[(i + 1) % 4][0], o[(i + 1) % 4][1]);
  }
  return merged(gs);
}

/** A convex solid as its faces, each a loop of corners seen counter-clockwise from outside; `cut`: a broken face; `tone`: 0..1. */
interface Face { loop: THREE.Vector3[]; cut: boolean; tone: number }
/** The solid on the plane's under side (n · p <= d), closed with a broken face. */
export function clip(solid: Face[], n: THREE.Vector3, d: number): Face[] {
  const out: Face[] = [], rim: THREE.Vector3[] = [], side = (p: THREE.Vector3) => n.dot(p) - d, eps = 1e-6;
  for (const f of solid) {
    const loop: THREE.Vector3[] = [];
    f.loop.forEach((a, i) => {
      const b = f.loop[(i + 1) % f.loop.length], sa = side(a), sb = side(b);
      if (sa <= eps) loop.push(a);
      if ((sa < -eps && sb > eps) || (sa > eps && sb < -eps)) { const p = a.clone().lerp(b, sa / (sa - sb)); loop.push(p); rim.push(p); }
      else if (Math.abs(sa) <= eps) rim.push(a);
    });
    if (loop.length > 2) out.push({ ...f, loop });
  }
  const ends = rim.filter((p, i) => rim.findIndex((q) => q.distanceToSquared(p) < 1e-8) === i);
  if (ends.length > 2) {
    const c = ends.reduce((s, p) => s.add(p), new V()).divideScalar(ends.length), e = ends[0].clone().sub(c).normalize(), f = n.clone().normalize().cross(e);
    ends.sort((p, q) => Math.atan2(p.clone().sub(c).dot(f), p.clone().sub(c).dot(e)) - Math.atan2(q.clone().sub(c).dot(f), q.clone().sub(c).dot(e)));
    out.push({ loop: ends, cut: true, tone: 0.5 });
  }
  return out;
}
/** The whole crystal round its middle: a tall six-sided diamond, longer below, cut like a jewel: a ring of corners between its waist and each point. */
export function diamond(): Face[] {
  const tones = dice(23), out: Face[] = [], at = (r: number, y: number, k: number) => new V(Math.cos(k / 6 * TAU) * r, y, Math.sin(k / 6 * TAU) * r);
  for (const tall of [UP, -DOWN]) {
    const y = tall * 0.42, r = GIRTH * 0.6, point = new V(0, tall, 0), add = (loop: THREE.Vector3[], tone: number) => { out.push({ loop: tall > 0 ? loop : loop.reverse(), cut: false, tone }); };
    for (let k = 0; k < 6; k++) {
      const waist = at(GIRTH, 0, k), next = at(GIRTH, 0, k + 1), before = at(r, y, k - 0.5), after = at(r, y, k + 0.5);
      add([next, waist, after], 0.15 + 0.85 * tones());
      add([after.clone(), waist.clone(), before], 0.1 + 0.8 * tones());
      add([after.clone(), before.clone(), point.clone()], 0.2 + 0.7 * tones());
    }
  }
  return out;
}
/** The breaks: the lower half from the rest, the tip from what is left, and that in two. */
const BREAK = [[new V(0.3, 1, 0.16), -0.5], [new V(-0.42, 1, 0.2), 0.86], [new V(1, 0.25, 0.45), 0.02]].map(([n, d]) => ({ n: (n as THREE.Vector3).normalize(), d: d as number }));
/** The four shards that make the crystal: 0 the lower half, 1 the tip, 2 and 3 the two that lie between. */
export function shards(): Face[][] {
  const [low, tip, mid] = BREAK, up = (s: Face[], b: typeof low) => clip(s, b.n.clone().negate(), -b.d), whole = diamond();
  const rest = up(whole, low), waist = clip(rest, tip.n, tip.d);
  return [clip(whole, low.n, low.d), up(rest, tip), clip(waist, mid.n, mid.d), up(waist, mid)];
}
/** A shard's middle, in the whole crystal: what it turns about when it moves on its own. */
const middle = (s: Face[]): THREE.Vector3 => { const c = new V(); let n = 0; for (const f of s) for (const p of f.loop) { c.add(p); n++; } return c.divideScalar(n); };
function shardGeometry(faces: Face[], k: number, c: THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [], home: number[] = [], shard: number[] = [], col: number[] = [];
  const r = dice(31 + k), tri = (f: Face, tone: number, m: THREE.Vector3, ...ps: THREE.Vector3[]) => {
    const v = (f.cut ? 0.35 : 0.6) + 0.5 * tone;
    for (const p of ps) { pos.push(p.x - c.x, p.y - c.y, p.z - c.z); home.push(p.x, p.y, p.z); shard.push(k, f.cut ? 1 : 0, tone, p === m ? 0 : 1); col.push(v, v, v); }
  };
  for (const f of faces) {
    const m = f.loop.reduce((s, p) => s.add(p), new V()).divideScalar(f.loop.length), L = f.loop.length;
    if (!f.cut) { f.loop.forEach((a, i) => tri(f, f.tone, m, m, a, f.loop[(i + 1) % L])); continue; }
    // a broken face is chipped into the shard, never out of it: a ring of chips round a hollow, each its own tone
    const n = f.loop[0].clone().sub(m).cross(f.loop[1].clone().sub(m)).normalize(), chip = f.loop.map((a) => m.clone().lerp(a, 0.4 + 0.35 * r()).addScaledVector(n, -0.05 - 0.2 * r()));
    m.addScaledVector(n, -0.08 - 0.16 * r());
    f.loop.forEach((a, i) => {
      const b = f.loop[(i + 1) % L], ca = chip[i], cb = chip[(i + 1) % L];
      tri(f, r(), m, a, b, cb); tri(f, r(), m, a, cb, ca); tri(f, r(), m, m, ca, cb);
    });
  }
  const g = new THREE.BufferGeometry(), set = (n: string, a: number[], s: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  set('position', pos, 3); set('aHome', home, 3); set('aShard', shard, 4); set('color', col, 3);
  g.computeVertexNormals();   // (no corner is shared, so every facet is flat)
  return g;
}

/**
 * The three arms as one mesh, from the disc up: how far they lean open is its one morph (0 upright, 1 dead), so they cost
 * one draw. The lean is small enough for a straight line between the two to pass for the turn. The plinth stays a mesh of
 * its own: the paving's dark contact line is found from its outline (kit-contact.ts feetOf), which is only exact for a mesh no wider than the foot.
 */
function armsGeometry(): THREE.BufferGeometry {
  const foot = LINE.getPoint(0), stand = new THREE.Matrix4().makeTranslation(foot.x, 0, 0), side = armGeometry(0.62, 0.98), back = armGeometry(1.25, 0.5);
  const at = (lean: number) => merged(ARMS.map((a, i) => (i === 2 ? back : side).clone()
    .applyMatrix4(new THREE.Matrix4().makeRotationY(-a).multiply(stand).multiply(new THREE.Matrix4().makeRotationZ(-lean * (i === 2 ? 0.55 : 1))))));
  const g = at(0);
  g.morphAttributes.position = [at(LEAN).attributes.position];
  return g;
}

let made: { plinth: THREE.BufferGeometry; arms: THREE.BufferGeometry; shards: THREE.BufferGeometry[]; middles: THREE.Vector3[]; rest: Pose[]; beam: THREE.BufferGeometry; wave: THREE.BufferGeometry } | null = null;
function shapes(): NonNullable<typeof made> {
  if (made) return made;
  const s = shards(), middles = s.map(middle), beam = [0, Math.PI / 2].map((a) => new THREE.PlaneGeometry(1, 1).rotateY(a).toNonIndexed());
  return (made = { plinth: plinthGeometry(), arms: armsGeometry(), shards: s.map((f, k) => shardGeometry(f, k, middles[k])), middles, rest: restOf(s, middles), beam: merged(beam), wave: waveGeometry() });
}
/** A flat ring of radius 1, the beam's picture across it. */
function waveGeometry(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0.86, 1.06, 72, 1).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getZ(i)) - 0.86) / 0.2, 0.5);
  return g;
}
/** Geometry every well shares: a scene's disposal must leave it (kit-render.ts disposeKit). */
export const sharedWellGeometry = (): THREE.BufferGeometry[] => (made ? [made.plinth, made.arms, ...made.shards, made.beam, made.wave] : []);

/** s into the burst (all of it within WELL.burst): the flare's height and end, the first shard letting go, the arms' lean from and to. */
const OUT = { peak: 0.1, dark: 0.55, drop: 0.36, lean: 0.4, leant: 1.3 };
/** How strong the flare is, 0..1: held down, since the Fire that flies to each wizard after it is the bigger moment. */
const FLARE = 0.6;
/** u/s2 the shards fall at; how far open the arms lean (turns of a radian). */
const FALL = 32, LEAN = 0.2;
/** Each shard while it fails: which way it slips (u) and turns; when it lets go (s after the first) and when it rises (relit). */
const LOOSE: { slip: [number, number, number]; turn: [number, number, number]; drop: number; rise: number }[] = [
  { slip: [0.1, -0.42, 0.02], turn: [0.06, 0, 0.16], drop: 0, rise: 0.08 },
  { slip: [0.02, 0.34, 0.04], turn: [0.06, 0.16, -0.2], drop: 0.16, rise: 0.46 },
  { slip: [-0.42, 0, 0.1], turn: [0, -0.16, 0.17], drop: 0.06, rise: 0.2 },
  { slip: [0.42, 0.06, 0.1], turn: [0.05, 0.16, -0.15], drop: 0.1, rise: 0.32 },
];
/** The turn (radians) that shows its breaks to the game's camera. */
const FACE = 0.32;
/** The shards that are out together while it fails, one pair after another: neighbours, so it reads as half the crystal. */
const OUTS = [[0, 2], [1, 3], [1, 2], [0, 3]];
/** How long a shard takes to rise and close (of relit), and the whole crystal's last swell of light. */
const RISE = 0.34, WHOLE = 0.84;
/** Where the arms stand round the plinth (radians from +x toward +z): west, east, and north, behind the crystal from the game's camera. */
const ARMS = [Math.PI - 0.12, 0.12, Math.PI * 1.5];

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number): number => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** 0..1, the same for the same n and k. */
const rnd = (n: number, k: number): number => { const v = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
/**
 * How lit part k is at t while the well fails by f: like a lamp with a bad connection, it holds for a while, then cuts
 * out for one. The ground's feed lines read it too, so they stutter with the crystal.
 */
export function stutter(k: number, t: number, f: number): number {
  if (f <= 0) return 1;
  const slow = rnd(Math.floor(t * 1.3 + k * 0.37), k), quick = rnd(Math.floor(t * 11), k + 9);
  const cut = slow < 0.12 + 0.5 * f;
  return cut ? (quick < 0.22 ? 0.7 : 0.1) : quick < 0.16 * f ? 0.45 : 1;
}

/** u/s the crystal's power runs along the lines; s between two of the gasps in it, about; how far one strays from its beat (shares of that), and the s one lasts, from and to. */
const PACE = 9, GASP = { every: 1.25, stray: 0.2, from: 0.36, to: 0.68 };
/** Gasp n: its middle (s) and half its length. */
const gasp = (n: number): [number, number] => [(n + GASP.stray * rnd(n, 3)) * GASP.every, lerp(GASP.from, GASP.to, rnd(n, 7) ** 1.5) / 2];
/** What comes along the lines `s` u from the crystal at `t` while it gives out its last, 0 (nothing) to 1: it comes in uneven gulps. A lotus reads it where its line ends, so it chokes as the dark stretch gets there. */
export function supply(t: number, s: number): number {
  const at = t - s / PACE, n = Math.floor(at / GASP.every);
  let v = 1;
  for (let k = n - 1; k <= n + 1; k++) { const [mid, half] = gasp(k); v *= smooth(0.55 * half, half * 1.25, Math.abs(at - mid)); }
  return v;
}
/** The dark stretches of `supply` on the lines at `t`: each one's middle and half its length, u from the crystal. */
export function gasps(t: number): [number, number][] {
  const out: [number, number][] = [], n = Math.floor(t / GASP.every);
  for (let k = n + 1; k > n - 7; k--) { const [mid, half] = gasp(k); out.push([(t - mid) * PACE, half * PACE]); }
  return out;
}

/** The crystal's last effort at `q` (0..1, the burst at 1): how hard it pulls itself together, 0..1, in slow heaves, each one harder, the last cut short by the burst. */
export const heave = (q: number): number => (q <= 0 ? 0 : (0.5 - 0.5 * Math.cos(Math.PI * 5 * q ** 1.25)) * (0.55 + 0.45 * q));

/** A place and a turn. */
interface Pose { p: THREE.Vector3; q: THREE.Quaternion }
/**
 * Where the shards lie once it is dead, in the disc's space: the lower half stands on its point a little back from the middle, and the
 * other three lie round it, each on its face number `on` (the widest is 0). All of them are on the disc, so the well's
 * own collision keeps feet out of them; the places were searched for ones where nothing cuts into anything
 * (test/battery-well.test.ts holds that).
 */
function restOf(faces: Face[][], middles: THREE.Vector3[]): Pose[] {
  const area = (f: Face) => { const s = new V(); for (let i = 1; i + 1 < f.loop.length; i++) s.add(f.loop[i].clone().sub(f.loop[0]).cross(f.loop[i + 1].clone().sub(f.loop[0]))); return s; };
  const low = (k: number, q: THREE.Quaternion) => Math.min(...faces[k].flatMap((f) => f.loop.map((p) => p.clone().sub(middles[k]).applyQuaternion(q).y)));
  const lie = (k: number, on: number, x: number, z: number, turn: number): Pose => {
    const n = faces[k].map(area).sort((a, b) => b.lengthSq() - a.lengthSq())[on].normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(n, new V(0, -1, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), turn));
    return { p: new V(x, -low(k, q), z), q };
  };
  const stand = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.5, -0.1));
  return [{ p: new V(0, -low(0, stand) - 0.16, -0.35), q: stand }, lie(1, 2, -0.96, -0.73, 3.42), lie(2, 1, 0.52, 0.98, 1.3), lie(3, 1, -0.52, 1.05, -0.61)];
}

/** The light mesh's material as it is drawn now: the camera's fade (view3d/fade.ts) swaps in a copy while the well hides a wizard. */
const glowing = (o: THREE.Mesh): THREE.MeshBasicMaterial => o.material as THREE.MeshBasicMaterial;

const P = new V(), Q = new THREE.Quaternion(), HANG = new THREE.Quaternion(), E3 = new THREE.Euler(), E = new V();

/** One well: `group`'s parent is the ground at its middle, its front to +z. */
export class BatteryWell {
  readonly group = new THREE.Group();
  private readonly arms: THREE.Mesh;
  private readonly pieces: THREE.Mesh[] = [];
  private readonly beam: THREE.Mesh;
  private readonly halo: THREE.Sprite;
  private readonly wave: THREE.Mesh;

  constructor() {
    const S = shapes(), solid = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
    const lit = <T extends THREE.Object3D>(o: T): T => { o.raycast = () => {}; o.renderOrder = 2; return o; };
    // (its own middle is on the disc, so everything that moves is placed from there)
    this.group.name = 'battery-well'; this.group.position.y = FOOT;
    const plinth = solid(S.plinth, BODY); plinth.position.y = -FOOT;
    this.arms = solid(S.arms, BODY); this.group.add(plinth, this.arms);
    for (const g of S.shards) { const m = solid(g, GLASS); this.pieces.push(m); this.group.add(m); }
    this.beam = lit(new THREE.Mesh(S.beam, BEAM));
    this.halo = lit(new THREE.Sprite(HALO));
    this.wave = lit(new THREE.Mesh(S.wave, WAVE)); this.wave.position.y = 0.06 - FOOT;
    this.group.add(this.beam, this.halo, this.wave);
    // what moves has a name that keeps it out of the kit's batches (view3d/kit-batch.ts: spin...)
    for (const o of this.group.children) if (o !== plinth) o.name = 'spin-well';
    this.pose({ is: 'healthy', k: 0 }, 0);
  }

  /** Draw it in state `s` at `t` (s). */
  pose(s: CrystalState, t: number): void {
    // out: seconds since it gave out (long ago once dead); back: how far it is mended
    const S = shapes(), dead = s.is !== 'healthy' && s.is !== 'failing', out = s.is === 'burst' ? s.k * WELL.burst : 1e3, back = s.is === 'relit' ? clamp01(s.k) : dead ? 0 : 1;
    const flare = dead && back === 0 ? FLARE * smooth(0, OUT.peak, out) * (1 - smooth(OUT.peak, OUT.dark, out)) : 0;
    // the last light, between the shards as they part: warm and short, under the flare
    const spark = dead && back === 0 ? smooth(0.3, 0.45, out) * (1 - smooth(0.5, 0.8, out)) : 0;
    const swell = dead ? smooth(WHOLE, WHOLE + 0.05, back) * (1 - smooth(WHOLE + 0.05, 1, back)) : 0;
    // how loose the shards hang: more as it fails, thrown a little wider as it gives out, none once mended
    const f = dead ? (back > 0 ? 0 : 1) : (s.is === 'failing' ? s.k : 0);
    // straining, it heaves its shards together, holds them so into the burst, and lets go
    const q = s.is === 'failing' ? s.strain ?? 0 : 0, pull = heave(q), held = s.is === 'burst' ? 1 - smooth(0.04, 0.2, out) : pull;
    const slack = smooth(0, 0.5, f) * (0.84 + 0.16 * Math.sin(t * 2.3)) * (dead ? 1 + 0.35 * smooth(0.05, OUT.drop, out) : 1 + 0.45 * q) * (1 - 0.8 * held), tip = 0.1 * smooth(0, 0.3, f) + 0.1 * smooth(0.35, 1, f);
    const breath = 0.94 + 0.06 * Math.sin(t * 1.7), hangY = MID + 0.07 * Math.sin(t * 0.9) - 0.25 * smooth(0.3, 1, f);
    // it turns slowly; as it fails it hangs still, its gaps toward the game's camera, and it turns again once it is whole
    const still = dead ? 1 - smooth(0.7, 1, back) : smooth(0, 0.2, f), turn = t * 0.35, off = FACE - turn;
    HANG.setFromEuler(E3.set(0, turn + still * (Math.atan2(Math.sin(off), Math.cos(off)) + 0.1 * Math.sin(t * 0.7)), -tip));
    // (while it fails half of it is always out, another half every second and a half, so any glance shows it)
    const heats: number[] = [], pair = OUTS[Math.floor(t / 1.5) % OUTS.length];
    let seat = 0;
    for (let k = 0; k < 4; k++) {
      const m = this.pieces[k], L = LOOSE[k], rest = S.rest[k], j = 1 + 0.35 * Math.sin(t * (3.1 + k) + k * 2) + 0.5 * q * Math.sin(t * (27 + 3 * k) + k * 2);
      // hanging: its place in the crystal, slipped
      P.copy(S.middles[k]).add(E.set(L.slip[0], L.slip[1], L.slip[2]).multiplyScalar(slack * j)).applyQuaternion(HANG); P.y += hangY;
      Q.setFromEuler(E3.set(L.turn[0] * slack * j, L.turn[1] * slack * j, L.turn[2] * slack * j)).premultiply(HANG);
      let heat = dead ? 0 : breath * (f <= 0 ? 1 : pair.includes(k) ? 0 : 0.65 + 0.35 * stutter(k, t, f)) * (1 - 0.25 * f);
      if (q > 0) heat = lerp(heat * (1 - 0.6 * smooth(0, 0.15, q)), 1.15, pull);
      if (dead) {
        const up = smooth(L.rise, L.rise + RISE, back), since = out - OUT.drop - L.drop, high = Math.max(0.2, P.y - rest.p.y), down = Math.sqrt((2 * high) / FALL);
        const u = clamp01(since / down), after = since - down;
        const k1 = back > 0 ? 1 - up : u, y = back > 0 ? lerp(rest.p.y, P.y, up) : P.y - high * u * u;
        const hop = back === 0 && after > 0 && after < 0.2 ? 0.16 * Math.sin((after / 0.2) * Math.PI) : 0;
        m.position.set(lerp(P.x, rest.p.x, k1), y + hop + (back > 0 && L.rise > 0.1 ? 0.7 * Math.sin(up * Math.PI) : 0), lerp(P.z, rest.p.z, k1));
        m.quaternion.copy(Q).slerp(rest.q, k1);
        // its fire dies with the flare, and comes back as it closes on the one below
        heat = back > 0 ? smooth(L.rise + RISE * 0.45, L.rise + RISE, back) * breath : (1 - smooth(OUT.peak, OUT.dark, out)) * 0.8;
        if (k === 0) seat = up;
      } else { m.position.copy(P); m.quaternion.copy(Q); }
      heats.push(heat);
    }
    U.wHeat.value.set(heats[0], heats[1], heats[2], heats[3]);
    const mean = (heats[0] + heats[1] + heats[2] + heats[3]) / 4, rising = back > 0 && back < 1 && dead;
    U.wGap.value = rising ? 0.9 : dead ? 0.5 * (1 - smooth(OUT.peak, OUT.dark, out)) + 1.6 * spark : 0.16 * smooth(0, 0.2, f) + 0.7 * pull;
    U.wFlare.value = Math.min(0.9, flare * 1.3 + swell * 0.35 + 0.3 * pull * q);
    // each shard keeps an ember till the crystal is whole: slow, never quite out, so it asks to be lit
    const ember = dead ? smooth(OUT.dark, OUT.leant, out) * (1 - smooth(0.5, WHOLE, back)) : 0;
    U.wEmber.value = ember * (0.8 + 0.3 * Math.sin(t * 2.1));
    const pour = dead ? smooth(0.12, 0.5, back) : breath * lerp(1, q > 0 ? 0.6 * pull : 0.3 * (stutter(6, t, f) - 0.1), smooth(0, 0.2, f));
    U.wDisc.value = pour + flare * 0.8 + 0.4 * swell;
    // the light from its point down to the disc
    const low = dead ? lerp(0, hangY - DOWN, seat) : hangY - DOWN, tall = Math.max(0, low) + 0.5;
    this.beam.visible = pour > 0.02 && tall > 0.55;
    this.beam.scale.set(0.95, tall, 0.95); this.beam.position.y = tall / 2;
    glowing(this.beam).color.setHex(0xffb440).multiplyScalar(1.5 * pour);
    this.halo.position.y = this.pieces[0].position.y + 0.9;
    HALO.opacity = 0.14 * mean + 0.35 * pull * (0.4 + 0.6 * q) + 0.75 * flare + 0.3 * swell + 0.6 * spark; this.halo.visible = HALO.opacity > 0.01; HALO.depthTest = spark > 0;   // (the last light shows only between the shards)
    this.halo.scale.setScalar(6.5 + 3 * flare - 3.4 * spark);
    // one thin ring of light runs out over the paving as it gives out
    const run = dead && back === 0 ? clamp01((out - 0.08) / 0.55) : 0;
    this.wave.visible = run > 0 && run < 1;
    if (this.wave.visible) { const r = R * (1 + 0.95 * Math.sqrt(run)); this.wave.scale.set(r, 1, r); glowing(this.wave).opacity = 0.7 * (1 - run) ** 1.5; }
    // the arms lean open as it dies, and straighten as it is mended
    const lean = dead ? smooth(OUT.lean, OUT.leant, out) * (1 - smooth(0.15, 0.75, back)) : 0;
    this.arms.morphTargetInfluences![0] = lean;
    this.group.updateWorldMatrix(false, true);
  }
}
