import * as THREE from 'three';
import { afterEach, expect, test } from 'vitest';
import { MOOD, moodLit } from '../src/world/mood';

const was = MOOD.local;
afterEach(() => { MOOD.local = was; });

const shader = (m: THREE.Material): string => {
  const sh = { uniforms: {}, vertexShader: '#include <common>', fragmentShader: '#include <common>\n#include <lights_fragment_end>' };
  m.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return sh.fragmentShader;
};

test('a shared material that was let go of and is used again takes the lamps\' light once', () => {
  MOOD.local = true;
  const m = new THREE.MeshStandardMaterial(); moodLit(m);
  const once = shader(m), key = m.customProgramCacheKey();
  expect(once).toContain('lampLight(mdW');
  m.dispose(); moodLit(m);
  expect(shader(m)).toBe(once); expect(m.customProgramCacheKey()).toBe(key);
  // (and with another change laid over it in between)
  const over = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => over.call(m, sh, r);
  m.dispose(); moodLit(m);
  expect(shader(m)).toBe(once);
});
