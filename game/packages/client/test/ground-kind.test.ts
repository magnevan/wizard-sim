import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { followGround, GROUND_U, groundGlsl, groundKey } from '../src/world/kit-ground';

const KINDS = ['grLand', 'grCountry', 'grWood', 'grBn'] as const, was = KINDS.map((k) => GROUND_U[k].value);
afterEach(() => KINDS.forEach((k, i) => { GROUND_U[k].value = was[i]; }));

describe('the ground shaders are written for the kind of ground the map has', () => {
  it('writes the kind in as constants, none of them a uniform too', () => {
    GROUND_U.grLand.value = 2; GROUND_U.grBn.value = 5;
    const code = groundGlsl();
    expect(code).toContain('grLand = 2.0');
    expect(code).toContain('grBn = 5.0');
    const uniforms = [...code.matchAll(/uniform\s+\w+\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((n) => n.trim()));
    expect(KINDS.filter((k) => uniforms.includes(k))).toEqual([]);
  });

  it('keys each kind apart', () => {
    const keys = [groundKey()];
    for (const [k, v] of [['grLand', 1], ['grCountry', 1], ['grWood', 1], ['grBn', 5]] as const) { GROUND_U[k].value = v; keys.push(groundKey()); }
    expect(new Set(keys).size).toBe(5);
  });

  it('compiles a material that outlives its map again, and only where the ground is in it', () => {
    const floor = new THREE.MeshBasicMaterial(), wall = new THREE.MeshBasicMaterial();
    floor.customProgramCacheKey = () => `floor-${groundKey()}|cl`;
    const root = new THREE.Group().add(new THREE.Mesh(undefined, floor), new THREE.Mesh(undefined, wall));
    followGround(root);
    const at = floor.version;
    followGround(root);
    expect(floor.version).toBe(at);
    GROUND_U.grLand.value = 1;
    followGround(root);
    expect(floor.version).toBe(at + 1);
    expect(wall.version).toBe(0);
  });
});
