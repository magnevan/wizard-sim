/**
 * The shade on the ground round a building's foot: the sky its walls hide from the ground beside them, darkest
 * against the wall and gone about a metre out. A soft picture of the footprint (every volume standing on the ground)
 * laid on the ground under the building, in the same space as volumeGroup's meshes (mesh.ts).
 * why: code/2026-12-09-building-contact-shade
 */
import * as THREE from 'three';
import { M } from './mesh';
import { walkSolids } from './arcade';
import { placedOpenings } from './openings';
import { roofLift } from './trim';
import { shell, wound, type Building, type Pt } from './model';

/**
 * How far out the shade reaches and its dark core, in metres; how dark it is at most (0..1, against the wall); how
 * much of that the wide shade beyond the seam has (kept light: in a small court the walls' shade would otherwise
 * swallow the sunlit middle); its colour, a warm brown that reads on warm paving.
 */
const REACH = 0.8, CORE = 0.25, DARK = 0.8, WIDE = 0.4, TONE = 0x2b1c12;
/** How far past the wall line the dark seam stands: about a plinth's reach (the outer rings start further out, GROW). */
const SEAM = 0.12, GROW = 0.35;
/** Metres per pixel of the shade's picture, and the most pixels it may have across; metres across one blot of the noise that breaks its outer edge. */
const RES = 0.06, MAX = 1024, BLOT = 0.7;

/** A hash of two integers, 0..1. */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Each ground-standing volume's footprint, in metres. */
const footprints = (doc: Building): Pt[][] => doc.volumes.filter((v) => v.poly.length >= 3 && v.base <= 0.05).map((v) => v.poly.map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]));

/**
 * The parts of a building's plan whose walls stand on the ground, in metres: each ground-standing volume's
 * footprint, or where it has an arcade or passages only what stands in the way (arcade.ts walkSolids), so the seam
 * at the walls' foot rings an arcade's piers rather than running across its open arches.
 */
export function groundSolids(doc: Building): Pt[][] {
  return doc.volumes.filter((v) => v.poly.length >= 3 && v.base <= 0.05).flatMap((v) => walkSolids(v, doc) ?? [v.poly.map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell])]);
}

/** Each door at the ground, as the stretch of wall it stands in (m, plan): nothing grows across it. */
export function groundDoors(doc: Building): [Pt, Pt][] {
  return doc.volumes.filter((v) => v.poly.length >= 3 && v.base <= 0.05 && v.openings?.some((o) => o.kind === 'door' && !o.hidden)).flatMap((v) => {
    const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]);
    return placedOpenings(v, doc, shell(v, doc.cell, doc.volumes, roofLift(v, doc)).walls).flatMap((list, i) => list.filter((q) => q.o.kind === 'door' && q.o.sill < 0.1).map((q): [Pt, Pt] => {
      const a = poly[i], b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, at = (t: number): Pt => [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l];
      return [at(q.shape[0][0]), at(q.shape[1][0])];
    }));
  });
}

/**
 * The shade as a mesh lying on y 0, or null when no volume stands on the ground. Dispose its geometry, material and
 * map with it. Its userData.solids are the plan pieces whose feet its seam rings (groundSolids), in metres in the
 * same space, and its userData.doors the doors among them (groundDoors).
 */
export function contactShade(doc: Building): THREE.Mesh | null {
  // (the soft shade under and round the whole footprint, roofed walks and passages too: the seam only at the walls)
  const polys = footprints(doc), walls = groundSolids(doc);
  if (!polys.length) return null;
  const xs = polys.flat().map((p) => p[0]), ys = polys.flat().map((p) => p[1]), pad = REACH * 2;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) + pad - x0, h = Math.max(...ys) + pad - y0;
  const res = Math.max(RES, Math.max(w, h) / MAX), cw = Math.ceil(w / res), ch = Math.ceil(h / res);
  const canvas = () => { const l = document.createElement('canvas'); l.width = cw; l.height = ch; return l; };
  const c = canvas();
  const g = c.getContext('2d')!;
  // an alpha map reads green: white where the shade is, on black
  g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch);
  // the footprint grown by `grow` m, whole in white on a canvas of its own (volumes that meet add no darker blot)
  const grown = (grow: number, of = polys) => {
    const l = canvas(), lg = l.getContext('2d')!;
    lg.fillStyle = lg.strokeStyle = '#fff'; lg.lineJoin = 'round'; lg.lineWidth = (2 * grow) / res;
    for (const pl of of) {
      lg.beginPath();
      pl.forEach((p, i) => (i ? lg.lineTo : lg.moveTo).call(lg, (p[0] - x0) / res, (p[1] - y0) / res));
      lg.closePath(); lg.fill(); if (grow > 0) lg.stroke();
    }
    return l;
  };
  // the outer shade: rings grown from GROW out to REACH (each the whole plan's union, so where two walls' bands meet
  // in a narrow court they never add up past WIDE), an even ramp out to nothing (a blur alone leaves a tail too
  // faint to see a metre out), then broken by blots of noise so its edge wanders in and out rather than running as an
  // even halo round the plan
  const outer = canvas(), og = outer.getContext('2d')!;
  og.fillStyle = '#000'; og.fillRect(0, 0, cw, ch);   // (opaque: multiplied below, a clear pixel would take the noise's grey)
  og.globalCompositeOperation = 'lighter';
  const RINGS = 4;   // (0.8 m of ramp: four steps of 0.15 m, each blurred into the next)
  for (let k = 0; k < RINGS; k++) { og.filter = `blur(${(0.15 / res).toFixed(1)}px)`; og.globalAlpha = WIDE / RINGS; og.drawImage(grown(GROW + ((REACH - GROW) * k) / (RINGS - 1)), 0, 0); }
  const nw = Math.ceil(w / BLOT) + 2, nh = Math.ceil(h / BLOT) + 2, noise = document.createElement('canvas');
  noise.width = nw; noise.height = nh;
  const ng = noise.getContext('2d')!, img = ng.createImageData(nw, nh);
  // (seeded by where the building stands in its own plan, so a building's shade is the same each build)
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) { const v = Math.round(255 * (0.25 + 0.75 * hash(i + Math.round(x0), j + Math.round(y0)))), q = (j * nw + i) * 4; img.data[q] = img.data[q + 1] = img.data[q + 2] = v; img.data[q + 3] = 255; }
  ng.putImageData(img, 0, 0);
  og.globalCompositeOperation = 'multiply'; og.filter = 'none'; og.globalAlpha = 1; og.imageSmoothingEnabled = true;
  og.drawImage(noise, -(BLOT / res), -(BLOT / res), (nw * BLOT) / res, (nh * BLOT) / res);
  // (only the edge: under the building and out to GROW the shade stays whole, so a roofed walk is evenly shaded)
  og.globalCompositeOperation = 'lighten'; og.filter = `blur(${(0.15 / res).toFixed(1)}px)`; og.globalAlpha = WIDE;
  og.drawImage(grown(GROW), 0, 0);
  g.globalCompositeOperation = 'lighter';
  g.drawImage(outer, 0, 0);
  // and the dark seam at the wall's foot, darkest right against it, never broken; only outside the footprint, so an
  // arcade's piers leave no dark blots along the roofed walk behind them
  const seam = canvas(), sg = seam.getContext('2d')!;
  sg.globalCompositeOperation = 'lighter';
  sg.filter = `blur(${(CORE / 2 / res).toFixed(1)}px)`; sg.globalAlpha = 0.5; sg.drawImage(grown(SEAM + CORE / 2, walls), 0, 0);
  sg.filter = `blur(${(0.05 / res).toFixed(1)}px)`; sg.globalAlpha = 0.35; sg.drawImage(grown(SEAM, walls), 0, 0);
  sg.filter = 'none'; sg.globalAlpha = 1; sg.globalCompositeOperation = 'destination-out';
  sg.drawImage(grown(0), 0, 0);
  g.drawImage(seam, 0, 0);
  g.filter = 'none'; g.globalAlpha = 1;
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
  m.userData.solids = walls; m.userData.doors = groundDoors(doc);
  return m;
}
