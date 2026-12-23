/**
 * A mill's water wheel (kit.json `wheel` on a set piece), made in code: two rims with spokes and paddles between them on
 * a timber axle, turning (a node named "spin…", kit-render.ts findSpinners), and an A-frame out in the water that holds
 * the axle's far end; the near end runs back into the mill's wall. It stands on the river's surface: local +z faces out
 * over the river, the wall is behind it.
 * why: code/2026-12-23-mill-wheel
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** All in metres. */
export type WheelSpec = {
  /** the wheel's radius, and its width along the axle */
  r: number; width: number;
  /** the axle's height over the water */
  axle: number;
  /** how far behind the wheel's middle the axle runs, into the mill's wall */
  back: number;
  /** turns a minute (the river pushes it: slow) */
  rpm: number;
};

const SPOKES = 8, PADDLES = 16;
/** m: a timber's grain repeats over this length. */
const GRAIN = 1.6;

/** A timber sx by sy by sz m, its texture laid by size so the grain is one scale on all of them; `tone` darkens it in its vertices. */
function timber(sx: number, sy: number, sz: number, tone: number, at: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(sx, sy, sz), uv = g.getAttribute('uv') as THREE.BufferAttribute, n = g.getAttribute('normal');
  for (let i = 0; i < uv.count; i++) {
    const [w, h] = Math.abs(n.getX(i)) > 0.5 ? [sz, sy] : Math.abs(n.getY(i)) > 0.5 ? [sx, sz] : [sx, sy];
    // (the planks run along the texture's u: a face taller than wide takes it turned)
    const u = uv.getX(i) * w, v = uv.getY(i) * h;
    if (h > w) uv.setXY(i, v / GRAIN, u / GRAIN); else uv.setXY(i, u / GRAIN, v / GRAIN);
  }
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(uv.count * 3).fill(tone), 3));
  return g.applyMatrix4(at);
}
const place = (x: number, y: number, z: number, turn = 0): THREE.Matrix4 => new THREE.Matrix4().makeRotationZ(turn).setPosition(x, y, z);

/** The wheel, built at the size it stands (`M`: u per metre), wearing `wood`. */
export function millWheel(spec: WheelSpec, M: number, wood: THREE.Material): THREE.Group {
  const { r, width, axle, back, rpm } = spec, turning: THREE.BufferGeometry[] = [], frame: THREE.BufferGeometry[] = [];
  // round (local z along the axle): each spoke, rim piece and paddle set out at its angle
  const out = (a: number, d: number, z: number) => place(Math.cos(a) * d, Math.sin(a) * d, z, a);
  const rimW = 0.34, rimAt = r - 0.42, side = width / 2 - 0.06;
  for (const z of [-side, side]) {
    for (let i = 0; i < SPOKES; i++) turning.push(timber(rimAt - 0.1, 0.16, 0.1, 0.86, out((i / SPOKES) * Math.PI * 2, rimAt / 2, z)));
    for (let i = 0; i < PADDLES; i++) {
      const a = ((i + 0.5) / PADDLES) * Math.PI * 2, outer = rimAt + rimW / 2;
      turning.push(timber(rimW, 2 * outer * Math.tan(Math.PI / PADDLES), 0.12, 0.94 + 0.08 * (i % 3), out(a, rimAt, z)));
    }
  }
  for (let i = 0; i < PADDLES; i++) turning.push(timber(0.78, 0.07, width - 0.02, 0.72 + 0.09 * ((i * 5) % 4), out((i / PADDLES) * Math.PI * 2, r - 0.39, 0)));
  const ahead = width / 2 + 0.75, run = back + ahead;
  for (const t of [0, Math.PI / 4]) turning.push(timber(0.34, 0.34, run, 0.7, place(0, 0, (ahead - back) / 2, t)));   // (two square timbers crossed: an eight-sided axle)
  for (const t of [0, Math.PI / 4]) turning.push(timber(0.66, 0.66, width + 0.12, 0.62, place(0, 0, 0, t)));   // the hub
  // the A-frame: two legs that meet under the axle, a tie across them, a block on top that the axle runs in
  const fz = width / 2 + 0.45, foot = -1.2, top = axle + 0.1, lean = 0.75, len = Math.hypot(top - foot, lean), tilt = Math.atan2(lean, top - foot);
  for (const s of [-1, 1]) frame.push(timber(0.24, len, 0.24, 0.66, place((s * (lean + 0.3)) / 2 + s * 0.08, (top + foot) / 2, fz, s * tilt)));
  frame.push(timber(1.3, 0.16, 0.16, 0.74, place(0, axle * 0.42, fz + 0.03)), timber(0.72, 0.3, 0.36, 0.6, place(0, axle - 0.3, fz)));
  const mesh = (gs: THREE.BufferGeometry[]) => {
    const m = new THREE.Mesh(mergeGeometries(gs)!, wood); for (const q of gs) q.dispose();
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const g = new THREE.Group(), wheel = mesh(turning);
  wheel.name = 'spin-wheel'; wheel.userData = { axis: [0, 0, 1], rpm }; wheel.position.y = axle;
  g.add(wheel, mesh(frame)); g.scale.setScalar(M);
  return g;
}
