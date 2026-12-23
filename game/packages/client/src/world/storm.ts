/**
 * The harbor's own sea: one map shared by the kit's water (kit-water.ts), which isn't drawn there, and the sea drawn in its
 * place (view3d/storm-sea.ts, which paints the map and sets the storm). The map's edges lie where nobody can see them.
 */
import * as THREE from 'three';

const none = new THREE.DataTexture(new Uint8Array(4), 1, 1);
none.needsUpdate = true;

/**
 * stMap: r how wild a place may get, g calmed while goblins swim to the landings, b calmed round ice a wizard laid, a the bay's ice:
 * 1 under it, to 0 at ICE_FAR u from it. stBox: its box (scene x0, z0, 1 / width, 1 / depth). stK: the storm, 0 to 1; how much of g counts; how much of a; and 1 once this sea is there to be drawn.
 */
export const STORM_U = { stMap: { value: none as THREE.Texture }, stBox: { value: new THREE.Vector4(0, 0, 1, 1) }, stK: { value: new THREE.Vector4(0, 0, 0, 0) } };

/** u from the bay's ice within which the map knows how far off it is. */
export const ICE_FAR = 2;

export const STORM_GLSL = /* glsl */ `
uniform sampler2D stMap; uniform vec4 stBox, stK;
/** Is p (scene x, z) in the harbor's own sea, at least by u inside its edge? */
bool harborSea(vec2 p, float by) { vec2 q = (p - stBox.xy) * stBox.zw, e = by * stBox.zw; return stK.w > 0.5 && q.x > e.x && q.y > e.y && q.x < 1.0 - e.x && q.y < 1.0 - e.y; }
/** At p: x how wild the sea is, 0 to 1, y how free of ice the water is to move at all, z how near the outer landing it is, w how near the bay's ice (while there is any). */
vec4 seaAt(vec2 p) { vec4 m = textureLod(stMap, (p - stBox.xy) * stBox.zw, 0.0); float a = stK.z * m.a; return vec4(vec2(stK.x * m.r * (1.0 - stK.y * m.g), 1.0 - smoothstep(0.25, 1.0, a)) * (1.0 - m.b), m.g, a); }`;
