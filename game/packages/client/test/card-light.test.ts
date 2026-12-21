import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CARD_LIGHT_PARS, CARD_LIGHT_SHADE } from '../src/world/card-light';
import { Foliage, rng } from '../src/world/foliage';
import { cloudify, footGrass } from '../src/world/kit-ground';

// the sprites and palettes are painted on canvases, which node has none of; their pictures don't matter here
const ctx: unknown = new Proxy(() => ctx, { get: (_, k) => (k === 'data' ? new Uint8ClampedArray(1 << 22) : k === Symbol.toPrimitive ? () => 0 : ctx), set: () => true });
beforeAll(() => { vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }); vi.stubGlobal('Image', class {}); });
afterAll(() => { vi.unstubAllGlobals(); });

/** A card mesh's shader after the game's changes, from three's own Lambert source. */
function compiled(cloudy: boolean) {
  const F = new Foliage(rng(1)); F.card([0, 1, 0], [0, 1, 0], 0.2, 'leaf', 'green', 1);
  const g = F.build(), mat = (g.children[0] as THREE.Mesh).material as THREE.Material;
  if (cloudy) cloudify(g);
  const sh = { ...THREE.ShaderLib.lambert, uniforms: {}, defines: {} };
  mat.onBeforeCompile(sh as never, undefined as never);
  return sh;
}

describe('the leaf cards are lit in the vertex stage', () => {
  it('has three\'s light there and none in the fragment stage', () => {
    const sh = compiled(false);
    expect(sh.vertexShader).toContain('ReflectedLight reflectedLight');
    expect(sh.vertexShader).toContain('vFl = vec4(');
    expect(sh.fragmentShader).toContain('vFl.rgb');
    expect(sh.fragmentShader).not.toMatch(/#include <lights_fragment_/);
  });
  it('takes the clouds\' shade and soft shadow there too', () => {
    const sh = compiled(true);
    expect(sh.vertexShader).toContain('cloudShade(clW)');
    expect(sh.vertexShader).toContain('CL_SHADOW( directionalShadowMap[ i ]');
    expect(sh.vertexShader).not.toContain(CARD_LIGHT_PARS);
    expect(sh.vertexShader).not.toContain(CARD_LIGHT_SHADE);
    expect(sh.vertexShader).not.toContain('gl_FragCoord');
    expect(sh.fragmentShader).not.toContain('cloudShade(');
  });
  it('lights the edge and foot grass there as well', () => {
    const mesh = footGrass(); cloudify(mesh);
    const sh = { ...THREE.ShaderLib.lambert, uniforms: {}, defines: {} };
    (mesh.material as THREE.Material).onBeforeCompile(sh as never, undefined as never);
    expect(sh.vertexShader).toContain('vMgL = reflectedLight');
    expect(sh.vertexShader).toContain('cloudShade(clW)');
    expect(sh.fragmentShader).toContain('* vMgL');
    expect(sh.fragmentShader).not.toContain('cloudShade(');
  });
});
