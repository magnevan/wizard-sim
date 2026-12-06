/**
 * A building's volumes as three.js meshes (model.ts has the shapes). Flat-shaded triangles; three's x is the plan's x,
 * z its y, y is up, in the kit's units (kit-render's M per metre), so a building sits in a kit scene at the same scale.
 */
import * as THREE from 'three';
import { shell, type Face, type Volume } from './model';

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
    for (let i = 1; i + 1 < p.length; i++) for (const v of [p[0], p[i], p[i + 1]]) { pos.push(v[0], v[1], v[2]); nor.push(nx, ny, nz); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** One volume: a walls mesh and a roof mesh, each casting and taking shadow. Its group carries userData.vol (the id). */
export function volumeGroup(v: Volume, cell: number, mats: { wall: THREE.Material; roof: THREE.Material }): THREE.Group {
  const s = shell(v, cell), g = new THREE.Group();
  // a flat top is the block's own lid (a landing, a tower's deck), not roofing
  for (const [faces, mat] of [[s.walls, mats.wall], [s.roof, v.roof.kind === 'flat' ? mats.wall : mats.roof]] as const) {
    const m = new THREE.Mesh(geometry(faces), mat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  g.userData.vol = v.id;
  return g;
}
export function disposeGroup(g: THREE.Object3D) {
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
}
