/**
 * A land that has settled round what stands on it (?settled=0 draws it as it was laid): years of rain, feet, fallen leaves and moss, worked out
 * beforehand by tools/wilds/settle.mjs and read here as a file beside the page (settled/<scene>.bin, a dealt land's lands/<id>.bin). The ground's map
 * (kit-ground.ts buildGround) takes it in: worn earth and long grass into the maps it has, and the ground's rise and fall,
 * the leaves, the moss and the damp as two more bands. What stands there takes the ground's colour at its foot (SETTLED_FEET).
 * The floor anybody stands on stays level: the rise and fall is only how the light falls on it.
 * why: code/2026-12-26-land-that-settles
 */
import { optOn } from '../dev-options';
import { places } from '../lands';
import { isLand } from '../scenario-list';

export interface Settled { nx: number; ny: number; x0: number; y0: number; worn: Uint8Array; long: Uint8Array; slopeX: Uint8Array; slopeY: Uint8Array; leaves: Uint8Array; moss: Uint8Array; damp: Uint8Array }
const PLANES = ['worn', 'long', 'slopeX', 'slopeY', 'leaves', 'moss', 'damp'] as const;

/** The file's bytes read: a line of JSON, then the planes one after another, deflated. */
export async function readSettled(file: ArrayBuffer): Promise<Settled> {
  const bytes = new Uint8Array(file), end = bytes.indexOf(10), head = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end))) as { v: number; nx: number; ny: number; x0: number; y0: number; planes: string[] };
  const all = new Uint8Array(await new Response(new Blob([bytes.subarray(end + 1)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), n = head.nx * head.ny;
  if (head.v !== 1 || all.length !== n * PLANES.length || head.planes.join() !== PLANES.join()) throw new Error('not a settled land this version reads');
  const at = (k: number): Uint8Array => all.subarray(k * n, (k + 1) * n);
  return { nx: head.nx, ny: head.ny, x0: head.x0, y0: head.y0, worn: at(0), long: at(1), slopeX: at(2), slopeY: at(3), leaves: at(4), moss: at(5), damp: at(6) };
}

/** How long a load waits for the weather before the land is drawn without it (ms). */
const GIVE_UP = 15000;

let now: Settled | null = null;
/** The scene being built has settled so, or null. */
export const settledLand = (): Settled | null => now;
/** Get the scene's settled land ready for its build: none with the switch off, or for a scene that has none. */
export async function loadSettled(scene: string): Promise<void> {
  now = null;
  if (!optOn('settled')) return;
  try {
    for (const at of isLand(scene) ? places : [`${import.meta.env.BASE_URL}settled/`]) {
      const r = await fetch(`${at}${scene}.bin`, { signal: AbortSignal.timeout(GIVE_UP) });
      // (a dev server answers a file it doesn't have with the page itself)
      if (!r.ok || r.headers.get('content-type')?.includes('html')) continue;
      now = await readSettled(await r.arrayBuffer());
      return;
    }
  } catch (e) { console.warn(`[kit-settled] ${scene}: ${(e as Error).message}`); }
}

/** GLSL before main: where SETTLED_FEET looks besides the point itself (u), at uneven distances so that no two cross a step together. */
export const SETTLED_LOOKS = `const vec2 FT_LOOK[4] = vec2[4](vec2(0.42, 0.13), vec2(-0.17, 0.36), vec2(-0.5, -0.22), vec2(0.21, -0.55));\n`;

/**
 * GLSL for what stands on a settled land (kit-ground.ts cloudify): its lowest half unit takes the colour of the ground it
 * stands on, from the ground cache, and turns to the light as the ground does, along a ragged edge. Only where the cache holds a floor at
 * or just under it. Runs before the light, with `diffuseColor`, `normal` and `vViewPosition` in hand.
 */
export const SETTLED_FEET = /* glsl */ `if (grFeet > 0.5) {
  vec3 ftW = (cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
  vec2 ftUv = grBkUv(ftW.xz);
  if (ftUv.x >= 0.0) {
    vec4 ftC = grBkColAt(ftUv);
    float ftH = (fract(ftW.y / 64.0 + 0.5 - ftC.a + 0.5) - 0.5) * 64.0;   // how far over that floor
    // (the cache knows heights in steps of 0.25 u: over bent ground the fade broke off along every such step, so near the ground it is the mean of five looks round the point)
    if (ftH > -0.3 && ftH < 1.2) {
      float ftS = 0.0, ftM = 1.0;
      for (int i = 0; i < 4; i++) {
        vec2 u = grBkUv(ftW.xz + FT_LOOK[i]);
        if (u.x < 0.0) continue;
        float d = (fract(grBkColAt(u).a - ftC.a + 0.5) - 0.5) * 64.0;
        if (abs(d) < 0.6) { ftS += d; ftM += 1.0; }   // (not another floor)
      }
      ftH -= ftS / ftM;
    }
    float ftN = clN(ftW.xz * 1.7 + ftW.y * 0.6) * 0.6 + clN(ftW.xz * 5.3 + ftW.y * 3.1) * 0.4;
    float ftE = 0.09 + 0.55 * ftN * ftN;   // (a ragged edge and not a long fade: half ground, half stone, a low rock looked like glass)
    ftE *= 1.0 - 0.75 * smoothstep(0.3, 0.8, dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));   // (what faces up keeps its own colour: a pebble or a slab's end was all ground, and only its outline showed)
    float ftK = step(-0.15, ftH) * (1.0 - smoothstep(0.45 * ftE, ftE, ftH));
    diffuseColor.rgb = mix(diffuseColor.rgb, ftC.rgb * (0.82 + 0.3 * ftN), 0.92 * ftK);
    normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.7 * ftK));
  }
}`;
