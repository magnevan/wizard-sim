import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOW_BUILDING } from '../src/view3d/kit-scene';

// The kiosk on the camera's side of every open road gate (tools/kit/road_gate.py) must stay standing when a wizard is
// behind it: it only does while it is a low building (kit-scene.ts LOW_BUILDING), which takes the dithered hole round
// the wizard instead of its volumes' whole fade. A taller kiosk would vanish whole again and leave its gate floating.
const FILE = join(__dirname, '../../../../tools/kit/buildings/gate-kiosk.building.json');
type Vol = { poly: number[][]; top: number; roof?: { pitch?: number; finial?: number; eave?: number } };

describe('the gate kiosk', () => {
  it('stands no taller than a low building, finial and all, so it never fades whole', () => {
    const doc = JSON.parse(readFileSync(FILE, 'utf8')) as { cell: number; volumes: Vol[] };
    let high = 0;
    for (const v of doc.volumes) {
      const xs = v.poly.map((p) => p[0] * doc.cell), ys = v.poly.map((p) => p[1] * doc.cell);
      const half = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + (v.roof?.eave ?? 0);
      const rise = v.roof ? half * Math.tan(((v.roof.pitch ?? 0) * Math.PI) / 180) + (v.roof.finial ?? 0) : 0;
      high = Math.max(high, v.top + rise);   // metres
    }
    expect(high / 0.6).toBeLessThanOrEqual(LOW_BUILDING);
  });
});
