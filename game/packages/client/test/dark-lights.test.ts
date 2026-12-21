import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { skipDark } from '../src/world/dark-lights';

describe('dark point lights', () => {
  it("are skipped in three's point light loop, and only there", () => {
    const c = THREE.ShaderChunk.lights_fragment_begin;
    const loop = c.slice(c.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), c.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'));
    const at = ['if ( pointLight.color != vec3( 0.0 ) ) {', 'getPointLightInfo(', 'if ( directLight.visible ) RE_Direct(', '#pragma unroll_loop_end'].map((s) => loop.indexOf(s));
    expect(at.every((x, i) => x > (i ? at[i - 1] : -1))).toBe(true);
    expect(c.split('if ( directLight.visible )').length).toBe(2);
    expect((c.match(/\{/g) ?? []).length).toBe((c.match(/\}/g) ?? []).length);
  });
  it('leaves a loop it does not know alone', () => {
    expect(skipDark('void f() {}')).toBe('void f() {}');
  });
});
