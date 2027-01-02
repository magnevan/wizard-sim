import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { keepPoints, skipDark } from '../src/world/dark-lights';

describe('dark point lights', () => {
  it("are skipped in three's point light loop, and only there", () => {
    const c = THREE.ShaderChunk.lights_fragment_begin;
    const loop = c.slice(c.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), c.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'));
    const at = ['if ( pointLight.color != vec3( 0.0 ) ) {', 'getPointLightInfo(', 'if ( directLight.visible ) RE_Direct(', '#pragma unroll_loop_end'].map((s) => loop.indexOf(s));
    expect(at.every((x, i) => x > (i ? at[i - 1] : -1))).toBe(true);
    expect(c.split('if ( directLight.visible )').length).toBe(2);
    expect((c.match(/\{/g) ?? []).length).toBe((c.match(/\}/g) ?? []).length);
  });
  it("keep what they gave before the sun's shades are laid on, and after that loop alone", () => {
    const c = THREE.ShaderChunk.lights_fragment_begin, at = c.indexOf('vec3 clPoints = reflectedLight.directDiffuse;');
    expect(at).toBeGreaterThan(c.indexOf('getPointLightInfo(')); expect(at).toBeLessThan(c.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'));
    expect(c.split('#define CL_POINTS').length).toBe(2);
    expect(keepPoints('void f() {}')).toBe('void f() {}');
  });
  it('leaves a loop it does not know alone', () => {
    expect(skipDark('void f() {}')).toBe('void f() {}');
  });
});
