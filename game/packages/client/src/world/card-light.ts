/**
 * Light worked out once a leaf or grass card corner, in the vertex stage, instead of at every pixel of every card (foliage.ts,
 * kit-ground.ts marginGrass).
 * A card has one normal and one shadow lookup for its whole face, so its light hardly changes across it; the pixels only
 * look up their sprite and palette. It gives what three's Lambert fragment gives a white surface, with the game's cloud,
 * leaf and contact shade (kit-ground.ts cloudify) and the baked lamps (mood.ts) put in at the marks below.
 * why: code/2026-12-18-light-per-leaf-card
 */
import * as THREE from 'three';

/** Where cloudify puts its shadow function, and its shade on `reflectedLight`, in a vertex shader that has them. */
export const CARD_LIGHT_PARS = '// card light: functions';
export const CARD_LIGHT_SHADE = '// card light: shade';

/** What a fragment-stage chunk needs to compile in the vertex stage: no pixel to turn the shadow's lookups by. */
export const inVertex = (glsl: string): string => glsl.replaceAll('gl_FragCoord', 'vec4(0.0)');

/** What three passes a material's onBeforeCompile, with the compile parameters used here. */
type Shader = { vertexShader: string; fragmentShader: string; envMap?: unknown; envMapPMREM?: boolean; envMapMaxLod?: number };

/**
 * Light the cards in the vertex stage of a Lambert shader. `finish`: GLSL run last, with `reflectedLight` (what a white
 * surface reflects), `normal` (view space), `fSky0` (the sky's irradiance before any shade) and `vViewPosition` in hand,
 * to write the material's own varyings. `albedo`: GLSL for the surface's colour, which only decides how cloudify fills
 * its shade (dark ground takes more sky, pale ground less). The fragment stage is left with no light of its own.
 */
export function lightCards(sh: Shader, finish: string, albedo = 'vec3(1.0)'): void {
  const env = !!sh.envMap && !!sh.envMapPMREM;   // the scene's environment, where the mood has one
  sh.vertexShader = sh.vertexShader
    // the fragment stage's shadow chunk declares all the vertex one does but the matrix, and the map and its lookup too
    .replace('#include <shadowmap_pars_vertex>', `#include <lights_pars_begin>
      ${inVertex(THREE.ShaderChunk.shadowmap_pars_fragment)}
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
      #endif
      ${env ? 'uniform float envMapIntensity; uniform mat3 envMapRotation; uniform samplerCube envMap;' : ''}
      ${CARD_LIGHT_PARS}`)
    .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      {
        vec3 normal = normalize(transformedNormal);
        vec4 diffuseColor = vec4(${albedo}, 1.0);
        ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
        IncidentLight directLight;
        #if NUM_POINT_LIGHTS > 0
          for (int k = 0; k < NUM_POINT_LIGHTS; k++) {
            if (pointLights[k].color == vec3(0.0)) continue;   // (off: world/dark-lights.ts)
            getPointLightInfo(pointLights[k], -vViewPosition, directLight);
            reflectedLight.directDiffuse += saturate(dot(normal, directLight.direction)) * directLight.color * RECIPROCAL_PI;
          }
        #endif
        #define CL_POINTS
        vec3 clPoints = reflectedLight.directDiffuse;   // (apart from the sun's: world/dark-lights.ts)
        #if NUM_DIR_LIGHTS > 0
          #pragma unroll_loop_start
          for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
            getDirectionalLightInfo(directionalLights[ i ], directLight);
            #if defined(USE_SHADOWMAP) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
            if (receiveShadow) directLight.color *= getShadow( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, directionalLightShadows[ i ].shadowIntensity, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, vDirectionalShadowCoord[ i ] );
            #endif
            reflectedLight.directDiffuse += saturate(dot(normal, directLight.direction)) * directLight.color * RECIPROCAL_PI;
          }
          #pragma unroll_loop_end
        #endif
        vec3 fSky0 = getAmbientLightIrradiance(ambientLightColor);
        #if NUM_HEMI_LIGHTS > 0
          for (int k = 0; k < NUM_HEMI_LIGHTS; k++) fSky0 += getHemisphereLightIrradiance(hemisphereLights[k], normal);
        #endif
        reflectedLight.indirectDiffuse = fSky0 * RECIPROCAL_PI;
        ${env ? `reflectedLight.indirectDiffuse += textureLod(envMap, envMapRotation * inverseTransformDirection(normal, viewMatrix), ${(sh.envMapMaxLod ?? 0).toFixed(1)}).rgb * envMapIntensity;` : ''}
        ${CARD_LIGHT_SHADE}
        ${finish}
      }`);
  for (const chunk of ['begin', 'maps', 'end']) sh.fragmentShader = sh.fragmentShader.replace(`#include <lights_fragment_${chunk}>`, '');
}
