/**
 * A building's volumes as three.js meshes (model.ts has the shapes). Flat-shaded triangles; three's x is the plan's x,
 * z its y, y is up, in the kit's units (kit-render's M per metre), so a building sits in a kit scene at the same scale.
 */
import * as THREE from 'three';
import { shell, type Building, type Face, type Volume } from './model';
import { colonnade } from './columns';
import { cutOpenings } from './openings';
import { roofParts } from './roofs';
import { roofLift, trimParts } from './trim';

/** Units per metre: the same as kit-render's M (not imported, to keep this module light). */
export const M = 1 / 0.6;

function geometry(faces: Face[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  for (const f of faces) {
    const p = f.pts.map((v) => [v[0] * M, v[2] * M, v[1] * M]);
    // Newell's normal: sound with points in a line along an edge
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) continue;
    nx /= l; ny /= l; nz /= l;
    if (nx * f.out[0] + ny * f.out[2] + nz * f.out[1] < 0) { p.reverse(); nx = -nx; ny = -ny; nz = -nz; }
    let tris: number[][] = [];
    if (f.concave) {
      // flattened onto its own plane and cut into triangles there
      const u = new THREE.Vector3(nx, ny, nz).cross(Math.abs(ny) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize(), w = new THREE.Vector3(nx, ny, nz).cross(u);
      tris = THREE.ShapeUtils.triangulateShape(p.map((q) => new THREE.Vector2(q[0] * u.x + q[1] * u.y + q[2] * u.z, q[0] * w.x + q[1] * w.y + q[2] * w.z)), []);
    } else for (let i = 1; i + 1 < p.length; i++) tris.push([0, i, i + 1]);
    for (const t of tris) {
      // each triangle wound to face the same way as the polygon, whichever way the cutter turned it
      const [a, b, c] = t.map((k) => p[k]), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const facing = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
      for (const k of facing < 0 ? [t[0], t[2], t[1]] : t) { pos.push(p[k][0], p[k][1], p[k][2]); nor.push(nx, ny, nz); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/**
 * One volume: a walls mesh (its openings cut out, openings.ts), a roof mesh and a mesh per course, pier set, roof extra
 * and opening set (userData.stone is its key), each
 * casting and taking shadow. Its group carries userData.vol (the id).
 */
export function volumeGroup(v: Volume, doc: Building, mats: { wall: THREE.Material; roof: THREE.Material; glass?: THREE.Material; frame?: THREE.Material; door?: THREE.Material; room?: THREE.Material; shelf?: THREE.Material }): THREE.Group {
  const s = shell(v, doc.cell, doc.volumes, roofLift(v, doc)), g = new THREE.Group(), col = v.colonnade ? colonnade(v, doc, s.walls) : null, cut = col ? { walls: col.walls, parts: [] } : cutOpenings(v, doc, s.walls);
  // a flat top is the block's own lid (a landing, a tower's deck), not roofing
  const parts: [Face[], THREE.Material, string?][] = [[cut.walls, mats.wall], [s.roof, v.roof.kind === 'flat' ? mats.wall : mats.roof], ...trimParts(v, doc).map((p): [Face[], THREE.Material, string] => [p.faces, mats.wall, p.key]),
    ...roofParts(v, doc).map((p): [Face[], THREE.Material, string] => [p.faces, p.roof ? mats.roof : mats.wall, p.key]),
    ...(col ? [[col.faces, mats.wall, 'k:columns'] as [Face[], THREE.Material, string]] : []),
    ...cut.parts.map((p): [Face[], THREE.Material, string] => [p.faces, (p.mat === 'wall' ? undefined : mats[p.mat]) ?? mats.wall, p.key])];
  for (const [faces, mat, stone] of parts) {
    if (!faces.length) continue;
    const m = new THREE.Mesh(geometry(faces), mat);
    m.castShadow = m.receiveShadow = true;
    if (stone) m.userData.stone = stone;
    g.add(m);
  }
  g.userData.vol = v.id;
  return g;
}
export function disposeGroup(g: THREE.Object3D) {
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
}
