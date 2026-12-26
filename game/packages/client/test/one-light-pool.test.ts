import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LIGHT_BUDGET, SpellLights } from '../src/view3d/fx/lights';

const src = fileURLToPath(new URL('../src/', import.meta.url));

describe("the game's point lights", () => {
  it('are all made up front: one more in play would compile every lit shader again', () => {
    const made = readdirSync(src, { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/'))
      .filter((f) => f.endsWith('.ts') && !f.startsWith('lab/'))
      .filter((f) => /new (THREE\.)?(Point|Spot|RectArea|Hemisphere|Directional|Ambient)Light\(/.test(readFileSync(src + f, 'utf8')));
    // the pool; the lights the wizards carry at night, which a scene's mood puts in or takes out behind the loading screen; the sun and sky
    expect(made.sort()).toEqual(['view3d/fx/lights.ts', 'view3d/view3d.ts', 'world/stage-lights.ts']);
    for (const f of ['view3d/fx/lights.ts', 'view3d/view3d.ts']) expect(readFileSync(src + f, 'utf8').match(/new THREE\.\w+Light\(/g)).toEqual(['new THREE.PointLight(']);
    expect(readFileSync(`${src}world/stage-lights.ts`, 'utf8')).not.toMatch(/PointLight\(/);
  });

  it("give the world's things a light the frame after they ask, where they ask, and none once they stop", () => {
    const root = new THREE.Group(), pool = new SpellLights();
    root.position.set(10, 0, -4); root.add(pool.group);
    const lit = () => (pool.group.children as THREE.PointLight[]).filter((l) => l.intensity > 0);
    pool.begin(); pool.end();
    pool.glow(new THREE.Vector3(12, 2, 6), 0xff7a20, 16, 18, 1.4);
    pool.begin(); pool.add(1, 1, 1, 0xffffff, 3, 5); pool.end();
    expect(lit().map((l) => [...l.position.toArray(), l.intensity, l.distance, l.decay])).toEqual([[2, 2, 10, 16, 18, 1.4], [1, 1, 1, 3, 5, 2]]);
    pool.begin(); pool.end();
    expect(lit()).toEqual([]);
    expect(pool.group.children.length).toBe(LIGHT_BUDGET);
  });
});
