import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BatterySite } from '@wizard-sim/sim';
import { freeze } from './kit-batch';

// Three frozen batches for the entire line. The glass takes its crowns with it, and lights them again one by one from the
// east as it comes back: each pylon is an equal run of its batch, so a draw range is how many are lit.
export function shieldPylons(site: BatterySite, ground: (x: number, y: number) => T.Vector3) {
  const feet: T.BufferGeometry[] = [], crowns: T.BufferGeometry[] = [], light: T.BufferGeometry[] = [];
  const [left, right] = site.gate, spans = Math.round((right - left) / 10);
  const gold = 0xffb738, blue = 0x12256f, ruby = 0xb31326;
  for (let i = spans; i >= 0; i--) { // from the east
    const p = ground(left + (right - left) * i / spans, site.wallY);
    function add(batch: T.BufferGeometry[], g: T.BufferGeometry, color: number, h: number) {
      const part = g.index ? g.toNonIndexed() : g;
      const c = new T.Color(color), rgb = new T.BufferAttribute(new Float32Array(part.attributes.position.count * 3), 3);
      for (let j = 0; j < rgb.count; j++) rgb.setXYZ(j, c.r, c.g, c.b);
      part.setAttribute('color', rgb);
      batch.push(part.translate(p.x, p.y + h, p.z));
    }
    const tier = (batch: T.BufferGeometry[], h: number, a: number, b: number, depth: number, color: number) =>
      add(batch, new T.CylinderGeometry(a, b, depth, 8), color, h);
    tier(feet, 0.15, 0.95, 1.13, 0.5, gold);
    tier(feet, 0.7, 0.67, 0.96, 0.65, blue);
    tier(feet, 1, 0.78, 0.81, 0.17, gold);
    tier(feet, 1.12, 0.54, 0.66, 0.18, 0x382024);
    tier(crowns, 2.15, 0.37, 0.57, 2.2, blue);
    tier(crowns, 3.32, 0.66, 0.43, 0.36, gold);
    tier(crowns, 3.6, 0.54, 0.67, 0.23, ruby);
    tier(crowns, 3.76, 0.66, 0.55, 0.12, gold);
    for (let j = 0; j < 4; j++) {
      const a = j * Math.PI / 2;
      add(crowns, new T.BoxGeometry(0.11, 2.1, 0.12).rotateX(-0.09).translate(0, 0, 0.47).rotateY(a), gold, 2.12);
      add(crowns, new T.OctahedronGeometry(1).scale(0.26, 0.88, 0.16).rotateX(0.31).translate(0, 0, 0.69).rotateY(a), gold, 4.07);
    }
    add(light, new T.OctahedronGeometry(1).scale(0.54, 1.06, 0.54), 0xfff5ad, 4.48);
    add(light, new T.TorusGeometry(0.79, 0.055, 5, 24).rotateX(Math.PI / 2), 0xffcf52, 4.48);
    add(light, new T.OctahedronGeometry(1).scale(0.18, 0.74, 0.15).translate(0, 0, 0.55), 0xffdb65, 2.18);
  }
  const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.34 });
  const group = new T.Group();
  const crown = new T.Mesh(mergeGeometries(crowns), metal);
  const glow = new T.Mesh(mergeGeometries(light), new T.MeshBasicMaterial({ vertexColors: true }));
  group.add(new T.Mesh(mergeGeometries(feet), metal), crown, glow);
  group.updateMatrixWorld(true);
  freeze(group);
  let lit = -1;
  return {
    group,
    /** Pylons whose foot is at x >= `from` are lit (Infinity: none). */
    power(from: number) {
      const n = Math.max(0, Math.min(spans + 1, Math.floor((right - from) / (right - left) * spans + 1e-6) + 1));
      if (n === lit) return;
      lit = n;
      for (const m of [crown, glow]) {
        const each = m.geometry.getAttribute('position').count / (spans + 1);
        m.geometry.setDrawRange(0, n * each);
        m.visible = n > 0;
      }
    },
  };
}
