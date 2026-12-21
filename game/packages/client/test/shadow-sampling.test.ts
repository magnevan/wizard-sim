import * as THREE from 'three';
import { expect, it } from 'vitest';
import { cloudify, softLawnShadow } from '../src/world/kit-ground';

it.each(['stone', 'lawn'])('keeps the %s sun filter independent of screen position', (surface) => {
  const mat = new THREE.MeshStandardMaterial();
  if (surface === 'lawn') mat.onBeforeCompile = softLawnShadow;
  cloudify(new THREE.Mesh(undefined, mat));
  const shader = { ...THREE.ShaderLib.standard, uniforms: {}, defines: {} };
  mat.onBeforeCompile(shader as never, undefined as never);
  const call = surface === 'lawn' ? 'GR_SHADOW' : 'CL_SHADOW';
  expect(shader.fragmentShader).toContain(`${call}( directionalShadowMap[ i ]`);
  expect(shader.fragmentShader).not.toContain('gl_FragCoord');
  expect(shader.fragmentShader).not.toContain('return getShadow(');
});
