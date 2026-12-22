// Who is drawn up on a ramp (view3d/flight-foot.ts): whoever the sim has on its paving, and nobody beside it.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BODY, STRUCT } from '@wizard-sim/sim';
import { onFlight, type FlightRun } from '../src/view3d/flight-foot';

const WORLD = join(__dirname, '../src/world'), ROOMS = join(__dirname, '../../../content/generated/rooms');
/** Every kit scene the sim walks on: the ones with a room file. */
const scenes = readdirSync(WORLD).map((f) => /^kit-(.+)\.json$/.exec(f)?.[1]).filter((s): s is string => !!s && existsSync(join(ROOMS, `${s}.room.json`)));

describe('on a flight or beside it', () => {
  it('the paving counts, head to foot, and the walls either side of it do not', () => {
    const f: FlightRun = { x: 10, y: 4, x2: 10, y2: 8, dx: -1, dy: 0, len: 6 }; // four wide, down to the west
    expect([onFlight(f, 10, 6), onFlight(f, 4, 6), onFlight(f, 7, 4.1)]).toEqual([true, true, true]);
    expect([onFlight(f, 10.1, 6), onFlight(f, 3.9, 6), onFlight(f, 7, 3.9), onFlight(f, 7, 8.7)]).toEqual([false, false, false, false]);
  });

  it.each(scenes)('%s: a wizard is on a flight as drawn along all its paving, and never pressed to its outside', (scene) => {
    const flights = (JSON.parse(readFileSync(join(WORLD, `kit-${scene}.json`), 'utf8')).instances as ({ p: string; src: string } & FlightRun)[]).filter((i) => i.p === 'connector.flight');
    const reach = BODY.wizardRadius + STRUCT.wallThickness, wrong: string[] = [];
    for (const f of flights) {
      const w = Math.hypot(f.x2 - f.x, f.y2 - f.y), ux = (f.x2 - f.x) / w, uy = (f.y2 - f.y) / w;
      for (let d = 0.25; d < f.len; d += 0.5) for (const [across, on] of [[-reach, false], [0.25, true], [w - 0.25, true], [w + reach, false]] as const) {
        // rounded as the drawing rounds it (kit-scene.ts heightAt)
        const x = Math.round((f.x + f.dx * d + ux * across) * 4) / 4, z = Math.round((f.y + f.dy * d + uy * across) * 4) / 4;
        if (onFlight(f, x, z) !== on) wrong.push(`${f.src} at ${d}, ${across}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
