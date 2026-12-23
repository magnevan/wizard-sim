/**
 * Where the sea is stormy: one map shared by today's water (kit-water.ts), which gives way there, and the stormy sea drawn in
 * its place (view3d/storm-sea.ts, which paints the map and sets the storm). Both ask stormAt, so one always takes over
 * where the other ends.
 */
import * as THREE from 'three';

const none = new THREE.DataTexture(new Uint8Array(4), 1, 1);
none.needsUpdate = true;

/** stMap: r how stormy a place may get, g calmed while goblins swim to the landings, b calmed round ice a wizard laid. stBox its box (scene x0, z0, 1 / width, 1 / depth), stK: the storm, 0 to 1, and how much of g counts. */
export const STORM_U = { stMap: { value: none as THREE.Texture }, stBox: { value: new THREE.Vector4(0, 0, 1, 1) }, stK: { value: new THREE.Vector2(0, 0) } };

/** Today's water is gone, and the stormy sea is all there, from here on up. */
export const STORM_FULL = 0.2;
/** And here even a whole triangle of today's water (3 u a side) lies inside that. */
export const STORM_GONE = 0.9;

export const STORM_GLSL = /* glsl */ `
uniform sampler2D stMap; uniform vec4 stBox; uniform vec2 stK;
/** How stormy the sea is at p (scene x, z), 0 to 1. */
float stormAt(vec2 p) { if (stK.x <= 0.0) return 0.0; vec3 m = textureLod(stMap, (p - stBox.xy) * stBox.zw, 0.0).rgb; return stK.x * m.r * (1.0 - stK.y * m.g) * (1.0 - m.b); }`;
