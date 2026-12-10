/**
 * The shade on the ground round a building's foot: the sky its walls hide from the ground beside them, darkest
 * against the wall and gone about a metre out. A soft picture of the footprint (every volume standing on the ground)
 * laid on the ground under the building, in the same space as volumeGroup's meshes (mesh.ts).
 * why: code/2026-12-09-building-contact-shade
 */
import * as THREE from 'three';
import { M } from './mesh';
import type { Building } from './model';

/** How far out the shade reaches and its dark core, in metres; how dark it is against the wall (0..1); its colour, a warm brown that reads on warm paving. */
const REACH = 2.0, CORE = 0.25, DARK = 0.62, TONE = 0x2b1c12;
/** How far past the wall line the full shade stands: about a plinth's or a pilaster's reach. */
const GROW = 0.6;
/** Metres per pixel of the shade's picture, and the most pixels it may have across. */
const RES = 0.06, MAX = 1024;

/** The shade as a mesh lying on y 0, or null when no volume stands on the ground. Dispose its geometry, material and map with it. */
export function contactShade(doc: Building): THREE.Mesh | null {
  const polys = doc.volumes.filter((v) => v.poly.length >= 3 && v.base <= 0.05).map((v) => v.poly.map((p): [number, number] => [p[0] * doc.cell, p[1] * doc.cell]));
  if (!polys.length) return null;
  const xs = polys.flat().map((p) => p[0]), ys = polys.flat().map((p) => p[1]), pad = REACH * 2;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) + pad - x0, h = Math.max(...ys) + pad - y0;
  const res = Math.max(RES, Math.max(w, h) / MAX), cw = Math.ceil(w / res), ch = Math.ceil(h / res);
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const g = c.getContext('2d')!;
  // an alpha map reads green: white where the shade is, on black
  g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch);
  // layers added together, each the footprint grown by some distance and softened a little: rings grown from GROW (the
  // foot of a plinth or pier, so the full dark is not hidden under it) out to REACH, an even ramp out to nothing (a
  // blur alone leaves a tail too faint to see a metre out), and one more at GROW for a darker seam. Each is drawn whole
  // in white on a canvas of its own, so volumes that meet add no darker blot
  g.globalCompositeOperation = 'lighter';
  const RINGS = 6, layers: [number, number, number][] = Array.from({ length: RINGS }, (_, k) => [GROW + ((REACH - GROW) * k) / (RINGS - 1), 0.15, 0.6 / RINGS]);
  layers.push([GROW, CORE / 2, 0.4]);
  for (const [grow, blur, a] of layers) {
    const l = document.createElement('canvas');
    l.width = cw; l.height = ch;
    const lg = l.getContext('2d')!;
    lg.fillStyle = lg.strokeStyle = '#fff'; lg.lineJoin = 'round'; lg.lineWidth = (2 * grow) / res;
    for (const pl of polys) {
      lg.beginPath();
      pl.forEach((p, i) => (i ? lg.lineTo : lg.moveTo).call(lg, (p[0] - x0) / res, (p[1] - y0) / res));
      lg.closePath(); lg.fill(); lg.stroke();
    }
    g.filter = `blur(${(blur / res).toFixed(1)}px)`;
    g.globalAlpha = a;
    g.drawImage(l, 0, 0);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  // canvas row 0 is the plan's lowest y, which is three's lowest z: the picture is not flipped
  t.flipY = false;
  const mat = new THREE.MeshBasicMaterial({ color: TONE, alphaMap: t, transparent: true, opacity: DARK, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const geo = new THREE.PlaneGeometry(cw * res * M, ch * res * M).rotateX(-Math.PI / 2);
  // after the turn the plane's uv v runs from +z (v 0) to -z (v 1); flipped so v 0 is the plan's lowest y, as the canvas is
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const m = new THREE.Mesh(geo, mat);
  m.position.set((x0 + (cw * res) / 2) * M, 0.004 * M, (y0 + (ch * res) / 2) * M);
  m.renderOrder = -1;
  // never picked: a click through it lands on the ground or the building, as without it
  m.raycast = () => {};
  m.userData.contact = true;
  return m;
}
