import type { Emit, Ground } from './fluid';
import { hash } from './math';
import type { Batch } from './standins-batch';

/** Heat and wind for the wearer's fluid box. The floor feeds a low broken
 * circle at the edge of the spell. Four hotter updrafts pull it into arcs. */
export function fireAura(B: Batch, x: number, z: number, reach: number, power: number, cycle: number, t: number): Ground {
  const beat = 0.5 + 0.5 * Math.cos(2 * Math.PI * cycle);
  const rim = reach - 0.28, floor = B.ground(x, z);
  const emits: Emit[] = [];
  for (let i = 0; i < 4; i++) {
    // One current stays close to the hem. The others travel along the rim.
    const inner = i === 3, radius = inner ? 0.95 : rim;
    const angle = i * 2 * Math.PI / 3 + t * (inner ? 2.3 : 3.2 / rim);
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const px = x + radius * dx, pz = z + radius * dz;
    const lift = (inner ? 1.3 : 2.4) + 0.6 * Math.sin(5 * t + i * 4) + 0.5 * beat;
    const speed = inner ? 2 : 4;
    emits.push({
      a: [px - 0.55 * dz, floor + 0.12, pz + 0.55 * dx],
      b: [px, floor + 0.26, pz],
      r: inner ? 0.33 : 0.44,
      hot: Math.min(1, (0.91 + 0.09 * beat) * power),
      v: [-speed * dz, lift, speed * dx],
    });
  }

  // Embers give the boundary a few points of light between the updrafts.
  for (let j = 0; j < 10 * reach; j++) {
    const f = (t * (0.8 + hash(j) * 0.6) + hash(j + 43)) % 1;
    const a = j * 2.4 + f * 0.7, r = j % 3 ? rim - f * 0.35 : 0.85 + f * 0.55;
    const px = x + r * Math.cos(a), pz = z + r * Math.sin(a);
    const y = B.ground(px, pz) + 0.18 + f * (0.8 + hash(j + 33) * 1.45);
    const light = power * Math.sin(Math.PI * f);
    B.blob(B.glowBuf, px, y, pz, 0.13, [1.6, 0.3, 0.012], light * 0.6);
    B.blob(B.glowBuf, px, y, pz, 0.04, [3.2, 1.6, 0.08], light, 0.6);
  }

  return {
    x, z, emits, life: 0.64,
    // Leave room for the air to trail a running wizard.
    cell: Math.max(0.18, (reach + 2.6) / 32),
    at(px, pz) {
      const r = Math.sqrt((px - x) ** 2 + (pz - z) ** 2);
      const edge = 1 - Math.abs(r - rim) / 0.42;
      const hem = 0.82 - Math.abs(r - 0.95) / 0.32;
      return Math.max(0, edge, hem) * Math.min(1, power * (0.94 + 0.12 * beat));
    },
  };
}
