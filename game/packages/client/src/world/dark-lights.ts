/**
 * Point lights that don't reach a pixel cost it next to nothing. The spell lights are a fixed pool that sits at
 * intensity 0 until a spell asks (view3d/fx/lights.ts), and three works out every light in full on every lit pixel; here
 * its loop passes over a light that is off, and leaves out the surface's shading for one out of reach. Both add exactly
 * zero, so the picture is the same. Imported for its effect, before any material compiles.
 * why: code/2026-12-19-skip-dark-lights
 */
import * as THREE from 'three';

const INFO = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
const SHADE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** three's lights_fragment_begin with its point light loop skipping dark lights; unchanged if three's loop isn't as expected. */
export function skipDark(chunk: string): string {
  const at = chunk.indexOf(INFO), to = chunk.indexOf(SHADE, at);
  if (at < 0 || to < 0 || chunk.slice(at, to).includes('unroll_loop_end')) return chunk;
  return `${chunk.slice(0, at)}if ( pointLight.color != vec3( 0.0 ) ) {\n${chunk.slice(at, to)}if ( directLight.visible ) ${SHADE}\n}${chunk.slice(to + SHADE.length)}`;
}

/**
 * Keeps what the point lights gave apart from the sun's (`clPoints`, with CL_POINTS defined), so that the shade put on the sun's light after it
 * (kit-ground.ts cloudify: clouds, leaves, a wall's side away from the sun) leaves a spell's or a lamp's alone.
 */
export function keepPoints(chunk: string): string {
  const at = chunk.search(/#if \( NUM_SPOT_LIGHTS > 0 \)/);
  return at < 0 ? chunk : `${chunk.slice(0, at)}#define CL_POINTS\nvec3 clPoints = reflectedLight.directDiffuse;\n${chunk.slice(at)}`;
}

const C = THREE.ShaderChunk as unknown as Record<string, string>;
C.lights_fragment_begin = keepPoints(skipDark(C.lights_fragment_begin));
