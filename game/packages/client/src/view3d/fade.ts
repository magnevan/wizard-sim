/**
 * Hidden wizards: a piece of the scene standing between the camera and a wizard (any seat's, so a remote partner reads
 * as well as your own) gets a hole dithered through it, a soft circle round the wizard on screen, and closes again when
 * the wizard steps out from behind it. Only fragments nearer the camera than the wizard are cut, so the ground and
 * whatever stands behind stay whole. (Fading the whole piece instead loses the wizard: a 26 u hall turns to noise.)
 *
 * A building (building mode's, kit-buildings.ts) fades by its volumes besides: each vertex carries its volume's index
 * (place.ts mergeBuilding, `fadeVol`), and a volume a ray to a wizard passes through thins out, so the whole range in the
 * way goes, and leaves a short wall round a dim floor (fade-stub.ts), so its footprint stays readable.
 * Each volume eases in and out on its own, and its shadow goes with it. A building gets the circle only where its
 * volumes can't say: a part a ray meets outside the walls it went through (an eave, a volume past the 32 the shader
 * holds, one without a wall to take an outline from), or a gate passage's tunnel, ribs, lanterns and archivolts, marked
 * apart (`fadeVol` -2 - its volume), which stay drawn while a wizard stands in the passage, so the way still reads as a
 * gate, and go with the volume otherwise (a portal left hanging in the air past a faded hall reads as debris).
 *
 * A tree with anybody behind it (a wizard, an enemy who is after them, a villager or soldier) goes as a whole, down to a low
 * stump with a sawn top (tree-stump.ts), and comes back a moment after they have left. Its shadow stays on the ground. What is
 * hidden only by its foot or roots, which stay, gets the circle through them.
 *
 * A piece is found by rays from the camera to points on the wizard (feet, middle, head, either side within its body)
 * and on the ground just in front of it toward the camera, each ray ending short of its point, so a wall a visible
 * wizard stands beside never counts. A ray is tested against a piece's box, then its meshes (a big one through its
 * triangle index, ray-index.ts); a building's volumes are
 * tested by their walls' prisms (found once from their faces: the outline of a section through the wall, from foot to
 * top), so an eave or cornice reaching out over a wizard beside the wall doesn't count. A volume fades with the ones
 * that make its range with it (place.ts rangeLinks), all to the same ghost. Its materials are cloned the first time it's cut (kit pieces share theirs),
 * and the originals are handed back once the hole has closed. A solid piece is drawn twice: first the depth of the pixels
 * it keeps, in one small shader for all, then itself, with the program it always has, only where the depth is its own.
 * Glass, cut-out leaves, what moves its vertices and anything else out of the ordinary (cutsByDepth) gets the cut in a
 * copy of its shader instead.
 *
 * An enemy who is after the wizards gets the same circle through anything else but a tall building, which stays whole for them.
 * why: code/2026-12-15-building-volume-fade, design/2026-12-21-faded-building-walls, code/2026-12-25-cut-by-depth, design/2026-12-29-enemies-behind-trees, design/2026-12-30-trees-down-to-the-stump
 */
import * as THREE from 'three';
import { rayTag } from '@wizard-sim/sim';
import { onOption, opt } from '../dev-options';
import { stubOf } from './fade-stub';
import type { Occluder } from './kit-scene';
import { cutLevel, sawnFace, sawnMaterial, treePart, within, type CutLevel } from './tree-stump';
import { partsOf, RayIndex, type Part } from './ray-index';
import { programKey } from '../world/program-key';

/**
 * The fade's knobs, in one place; `?fadeKnobs=ghost=0.1,in=0.2` (Tune › URL options › Fade knobs) overrides any of them live.
 * ghost: the share of a faded volume's pixels kept (0 gone, 1 whole). low: how high (u) the short wall it leaves stands
 * round its floor (0: neither, the ground outside runs on). in, out: seconds a volume takes to fade out of the way and back.
 * stump: how high (u) a tree's stump stands (an old giant's twice as high). stay: seconds a tree stays gone after the last body behind it has left, so a crowd or a walk through a wood doesn't make it flicker.
 * hole: the circle's radius in wizard heights on screen. rate: how fast the circle opens and closes (per second).
 */
export const FADE_DEFAULTS = { ghost: 0, low: 1, in: 0.25, out: 0.6, stump: 0.6, stay: 0.5, hole: 1.1, rate: 6 };
export const FADE = { ...FADE_DEFAULTS };
type Knob = keyof typeof FADE_DEFAULTS;
/** Each knob's sensible range: an override outside it is clamped (a rate or time at 0 or below would never settle). */
const KNOB_RANGE: Record<Knob, [number, number]> = {
  ghost: [0, 1], low: [0, 10], in: [0.01, 10], out: [0.01, 10], stump: [0, 5], stay: [0, 10], hole: [0, 10], rate: [0.1, 100],
};
/** Reads `?fadeKnobs=` into FADE: the defaults, then each known `name=value`, clamped. */
export function readKnobs(): void {
  Object.assign(FADE, FADE_DEFAULTS);
  for (const part of (opt('fadeKnobs') ?? '').split(',')) {
    const [name, v] = part.split('='), k = name?.trim() ?? '', x = Number(v);
    if (!Object.prototype.hasOwnProperty.call(KNOB_RANGE, k) || v === undefined || !Number.isFinite(x)) continue;
    const [lo, hi] = KNOB_RANGE[k as Knob];
    FADE[k as Knob] = Math.min(hi, Math.max(lo, x));
  }
}
readKnobs();
onOption('fadeKnobs', readKnobs);

/** Sideways reach of the side rays (u): within a wizard's body (sim wizardRadius 0.45), so a wall beside it isn't met. */
const SIDE = 0.4;
/** How far in front of a wizard (u, toward the camera) the ground is kept in view. */
const FRONT = 1.2;
/** Where the rays from the camera go, round a wizard's feet: across (u), up (wizard heights), toward the camera (u). */
const RAYS: readonly [number, number, number][] = [[0, 0.07, 0], [0, 0.5, 0], [0, 0.95, 0], [-SIDE, 0.5, 0], [SIDE, 0.5, 0], [0, 0.03, FRONT]];
/**
 * The ground round a wizard on the camera's side (across, toward the camera, u): a building volume hiding any of it
 * fades too (with its range), so a range or tower standing just in front of the walkers doesn't fill that side of the
 * frame, unless a taller volume that it doesn't carry stands against it from behind (`backs`). Only buildings count; another piece there is
 * left whole (no circle).
 * why: code/2026-12-18-camera-side-ground
 */
const NEAR: readonly [number, number][] = [[0, 4], [-5, 3], [5, 3], [0, 8], [-9, 6], [9, 6]];
/** Where the rays to an enemy or a villager go, up its body (its heights): fewer than a wizard's, since there can be many. */
const FOE_RAYS = [0.3, 0.8] as const;
/** At most this many enemies are shown through what hides them; the caller picks which. */
export const MAX_FOES = 8;
/** At most this many villagers and soldiers have the trees before them cleared; the caller picks which. */
export const MAX_FOLK = 8;
/** At most this many holes: one per seat, whoever speaks, whoever leads the way, a group come to a wizard, and the enemies. */
const MAX_CUTS = 7 + MAX_FOES;
/** u round everybody shown that a frame's rays stay within (NEAR reaches furthest). */
const AROUND = 10;
/** A building's volumes past this many don't fade on their own: the circle cuts them instead. */
const MAX_VOLS = 32;

/** Somebody to be shown through what hides them: their feet (scene u) and height. */
export interface Shown { x: number; y: number; z: number; h: number }

/** Shared by every cut material: each hole's centre (device px), radius (px) and the wizard's depth (0..1); the ghost knob. */
const CUT = {
  cutN: { value: 0 },
  /** how many of them, the first ones, aren't an enemy's: the only ones a tall building opens for */
  cutW: { value: 0 },
  cutP: { value: Array.from({ length: MAX_CUTS }, () => new THREE.Vector4()) },
  cutGhost: { value: 0 },
};
/** The height of the short walls every faded building leaves (the low knob). */
const STUB_LOW = { value: 0 };

const CUT_DECL = `
uniform int cutN; uniform int cutW; uniform int cutFoes; uniform vec4 cutP[${MAX_CUTS}]; uniform float cutK;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);`;
/** A tree's: `x` how far its wood above the level `y` (world) is gone. */
const TREE_DECL = `
uniform vec2 cutTree; varying float vCutY;`;
const CUT_FRAG = `
  {
  float keep = 1.0;
  CUT_HOLE
  CUT_VOL
  if (vCutY > cutTree.y) keep = min(keep, 1.0 - cutTree.x);
  ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
  if (keep < (BAYER[q.x + q.y * 4] + 0.5) / 16.0) discard;
  }`;
/** The circle round each wizard, as wide as the piece's cutK (on a building: 0 unless a ray met a part no volume fade takes). */
const HOLE_FRAG = `
  for (int i = 0; i < ${MAX_CUTS}; i++) {
    if (cutK < 0.02) break;
    if (i >= (cutFoes == 1 ? cutN : cutW)) break;
    vec4 c = cutP[i];
    if (gl_FragCoord.z >= c.w) continue;            // behind the wizard: whole
    float r = length(gl_FragCoord.xy - c.xy) / max(1.0, c.z * cutK);
    if (r >= 1.0) continue;
    keep = min(keep, mix(0.15, 1.0, smoothstep(0.55, 1.0, r)));   // mostly open in the middle, closing toward the rim
  }`;
/** A building's volume fade: its volume's amount, down to the ghost. */
const VOL_DECL = `
uniform float cutVol[${MAX_VOLS}]; uniform float cutGate[${MAX_VOLS}]; uniform float cutGhost;
varying float vFadeVol;`;
const VOL_FRAG = `
  int vi = int(floor(vFadeVol + 0.5));
  if (vi >= 0 && vi < ${MAX_VOLS}) {
    keep = min(keep, mix(1.0, cutGhost, cutVol[vi]));
  } else if (vi <= -2 && -vi - 2 < ${MAX_VOLS}) {
    // a gate passage's parts (-2 - its volume): gone with the volume, unless a wizard stands in it (cutGate)
    keep = min(keep, mix(1.0, cutGhost, cutGate[-vi - 2]));
  }`;

/**
 * A faded volume's shadow: whole, or gone once the volume is more than half faded. A dithered shadow would cast the
 * dither's pattern as a hatched line across whatever it falls on (the ground, a neighbouring tower).
 */
const SHADOW_FRAG = `
  {
  float keep = 1.0;
  ${VOL_FRAG}
  if (keep < 0.5) discard;
  }`;

interface Cutting {
  /** the meshes that draw the depth of what is kept (depthMesh) */
  marks: THREE.Mesh[];
  o: Occluder; k: { value: number }; mats: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
  /** a building's meshes' own shadow materials (mostly none), handed back with the rest */
  depth: Map<THREE.Mesh, THREE.Material | undefined>;
  /** a building's volumes: each one's eased amount (the shader's cutVol), and the linear ramp it is eased from */
  vol: { value: number[] } | null; lin: number[];
  /** each volume's gate passage: its eased amount (cutGate) and ramp, faded with the volume only while no wizard stands in it; and its box */
  gate: { value: number[] }; glin: number[]; gates: (THREE.Box3 | undefined)[] | undefined;
  /** a building's short walls and floor, in the scene only while it's cut */
  stub: THREE.Mesh | null;
  /** a tree's: its wood's cut (cutTree), its leaves' (all of them, at any height), its ramp, how long it still stays gone (s), its leaves, and the sawn top of its stump */
  tree: { wood: { value: THREE.Vector2 }; crown: { value: THREE.Vector2 }; lin: number; stay: number; leaves: THREE.Mesh[]; top: THREE.Mesh | null } | null;
}

/** A building volume as the fade tests it: its box, its wall's outline (world x, z; convex, anticlockwise) and its range. */
interface Vol { box: THREE.Box3; hull: [number, number][]; links: number[] }
/** A building's parts outside its volumes' walls, by volume (-1: past MAX_VOLS): their box and triangles (world), indexed. */
interface Outer { v: number; box: THREE.Box3; tri: RayIndex }
/** A building's volumes by index, and its parts outside their walls (eaves, cornices, volumes with no outline or past MAX_VOLS). */
interface Vols { vols: (Vol | undefined)[]; outer: Outer[]; gates: (THREE.Box3 | undefined)[] }
/** How far (u) round a gate passage's parts a wizard still counts as in it (its archivolts stand on both faces). */
const GATE = 1;
/** How far (u) a corner may stand outside its volume's wall outline and still count as the wall's. */
const OUTSIDE = 0.05;
/**
 * Where a volume's wall outline may be taken, as shares of its wall height (its box when unknown; a spire stretches the box): above the plinth and steps, below the eaves. The
 * smallest section wins, so a string course, sill or hood that juts out at one of them doesn't widen the wall.
 */
const LEVELS = [0.22, 0.3, 0.38, 0.46];

/** The convex hull of points (x, z), anticlockwise (Andrew's monotone chain). */
function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], hi: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

/**
 * A building's volumes (world), by index, from its vertices' `fadeVol` (place.ts mergeBuilding); null for a piece
 * that isn't a building. A building stands still, so they're found once, when the fade is made (some 50 ms for a
 * 56k-corner building: a stall the first time a wizard walks up to it, if left till then).
 */
function volumesOf(obj: THREE.Object3D): Vols | null {
  const boxes: THREE.Box3[] = [], gates: THREE.Box3[] = [], meshes: THREE.Mesh[] = [], p = new THREE.Vector3();
  let links: number[][] = [], wall: number[] = [];
  obj.updateWorldMatrix(true, true);
  obj.traverse((x) => {
    if (x.userData.fadeLinks) links = x.userData.fadeLinks;
    if (x.userData.fadeWall) wall = x.userData.fadeWall;
    const m = x as THREE.Mesh;
    if (m.isMesh && m.geometry.getAttribute('fadeVol')) meshes.push(m);
  });
  if (!meshes.length) return null;
  // each mesh's corners in world space, and their volumes
  const parts = meshes.map((m) => {
    const fv = m.geometry.getAttribute('fadeVol'), pos = m.geometry.getAttribute('position'), idx = m.geometry.index;
    const w = new Float32Array(pos.count * 3), vol = new Int32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).toArray(w, i * 3);
      const v = (vol[i] = Math.round(fv.getX(i)));
      if (v >= 0 && v < MAX_VOLS) (boxes[v] ??= new THREE.Box3()).expandByPoint(p);
      else if (v <= -2 && -v - 2 < MAX_VOLS) (gates[-v - 2] ??= new THREE.Box3()).expandByPoint(p);   // a gate passage's parts
    }
    const n = idx ? idx.count : pos.count;
    const corner = idx ? Uint32Array.from({ length: n }, (_, k) => idx.getX(k)) : Uint32Array.from({ length: n }, (_, k) => k);
    return { w, vol, corner };
  });
  // each volume's outline: where its faces cross the level, a section through its walls
  const cutAt: [number, number][][][] = LEVELS.map(() => []);
  for (const { w, vol, corner } of parts) {
    for (let k = 0; k + 2 < corner.length; k += 3) {
      const v = vol[corner[k]], b = boxes[v];
      if (!b) continue;
      const h = wall[v] > 0 ? Math.min(wall[v], b.max.y - b.min.y) : b.max.y - b.min.y;
      const lo = Math.min(w[corner[k] * 3 + 1], w[corner[k + 1] * 3 + 1], w[corner[k + 2] * 3 + 1]);
      const hi = Math.max(w[corner[k] * 3 + 1], w[corner[k + 1] * 3 + 1], w[corner[k + 2] * 3 + 1]);
      for (let li = 0; li < LEVELS.length; li++) {
        const y = b.min.y + LEVELS[li] * h;
        if (y < lo || y > hi) continue;
        for (let e = 0; e < 3; e++) {
          const a = corner[k + e] * 3, c = corner[k + (e + 1) % 3] * 3, ay = w[a + 1], cy = w[c + 1];
          if ((ay - y) * (cy - y) > 0 || ay === cy) continue;
          const t = (y - ay) / (cy - ay);
          (cutAt[li][v] ??= []).push([w[a] + (w[c] - w[a]) * t, w[a + 2] + (w[c + 2] - w[a + 2]) * t]);
        }
      }
    }
  }
  const area = (h: [number, number][]) => h.reduce((s, [x, z], i) => { const [x2, z2] = h[(i + 1) % h.length]; return s + x * z2 - x2 * z; }, 0) / 2;
  const vols = boxes.map((box, v) => {
    if (!box) return undefined;
    const sections = cutAt.map((c) => hull(c[v] ?? [])).filter((h) => h.length >= 3 && Math.abs(area(h)) > 1e-6);
    const best = sections.reduce<[number, number][]>((m, h) => (!m.length || area(h) < area(m) ? h : m), []);
    return { box, hull: best, links: links[v] ?? [] };
  });
  // the parts outside the walls: a triangle with a corner out past its volume's outline, or of a volume without one
  const outside = (h: [number, number][], x: number, z: number) => {
    if (h.length < 3) return true;
    for (let i = 0; i < h.length; i++) {
      const [ax, az] = h[i], [bx, bz] = h[(i + 1) % h.length], ex = bx - ax, ez = bz - az;
      if (ex * (z - az) - ez * (x - ax) < -OUTSIDE * Math.hypot(ex, ez)) return true;
    }
    return false;
  };
  const outer = new Map<number, { v: number; box: THREE.Box3; tri: number[] }>();
  for (const { w, vol, corner } of parts) {
    const out = Uint8Array.from({ length: vol.length }, (_, i) => { const h = vols[vol[i]]?.hull; return !h || outside(h, w[i * 3], w[i * 3 + 2]) ? 1 : 0; });
    for (let k = 0; k + 2 < corner.length; k += 3) {
      if (!out[corner[k]] && !out[corner[k + 1]] && !out[corner[k + 2]]) continue;
      const v = vols[vol[corner[k]]] ? vol[corner[k]] : -1;
      let o = outer.get(v);
      if (!o) outer.set(v, (o = { v, box: new THREE.Box3(), tri: [] }));
      for (let e = 0; e < 3; e++) { const c = corner[k + e] * 3; o.tri.push(w[c], w[c + 1], w[c + 2]); o.box.expandByPoint(p.fromArray(w, c)); }
    }
  }
  const indexed = [...outer.values()].map(({ v, box, tri }) => ({ v, box, tri: new RayIndex({ pos: Float32Array.from(tri), corners: null, count: tri.length / 9, facing: 1 }) }));
  return { vols, outer: indexed, gates };
}

/**
 * Whether volume `w` stands against `v` from behind, seen from the camera (`toCam`: the level way to it): their boxes
 * meet or overlap in plan (within 0.5 u), `w` is the taller, and its middle lies further from the camera.
 */
function backs(w: Vol, v: Vol, toCam: THREE.Vector3): boolean {
  const a = w.box, b = v.box, gap = 0.5;
  if (a.min.x > b.max.x + gap || b.min.x > a.max.x + gap || a.min.z > b.max.z + gap || b.min.z > a.max.z + gap) return false;
  if (a.max.y <= b.max.y + 0.5) return false;
  return ((a.min.x + a.max.x) / 2 - (b.min.x + b.max.x) / 2) * toCam.x + ((a.min.z + a.max.z) / 2 - (b.min.z + b.max.z) / 2) * toCam.z < 0;
}

/** Whether `w`, a building's volume `j`, stands up on `v` and goes with it: a turret on its roof, not the hall that a porch was grown from. */
const carries = (v: Vol, w: Vol, j: number): boolean => v.links.includes(j) && w.box.min.y > v.box.min.y + 0.5;

/**
 * Whether the segment from `o` along unit `d` for `far` passes through a volume's prism (its wall's outline, from its
 * foot to its top): the segment clipped by the outline's edges and the height slab (Cyrus-Beck).
 */
function throughPrism(o: THREE.Vector3, d: THREE.Vector3, far: number, v: Vol): boolean {
  let t0 = 0, t1 = far;
  const clip = (num: number, den: number): boolean => {   // keep where num + den * t >= 0
    if (Math.abs(den) < 1e-9) return num >= 0;
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    return t0 <= t1;
  };
  if (!clip(o.y - v.box.min.y, d.y) || !clip(v.box.max.y - o.y, -d.y)) return false;
  const h = v.hull, n = h.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const [ax, az] = h[i], [bx, bz] = h[(i + 1) % n], ex = bx - ax, ez = bz - az;
    // inside the anticlockwise hull (in x, z): cross(e, p - a) >= 0
    if (!clip(ex * (o.z - az) - ez * (o.x - ax), ex * d.z - ez * d.x)) return false;
  }
  return true;
}

/** The uniforms of a building's fading volumes, shared by its cut materials and their shadows; cutFoes: 1 where an enemy's circle cuts too; cutTree: a tree's own cut. */
interface VolUniforms { cutVol: { value: number[] }; cutGate: { value: number[] }; cutFoes: { value: 0 | 1 }; cutTree: { value: THREE.Vector2 } }

const volVertex = (sh: { vertexShader: string }) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fadeVol; varying float vFadeVol;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFadeVol = fadeVol;');
};

/** The height a tree is cut by: of the vertex as modelled, before a leaf card turns or sways. */
const treeVertex = (sh: { vertexShader: string }) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCutY;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutY = (modelMatrix * vec4(position, 1.0)).y;');
};

const none = () => ({ value: new Array<number>(MAX_VOLS).fill(0) });
/** What a mesh of no volume is cut with. */
const NO_VOLS: VolUniforms = { cutVol: none(), cutGate: none(), cutFoes: { value: 1 }, cutTree: { value: new THREE.Vector2() } };
/** The same on a building that has volumes elsewhere. */
const WHOLE: VolUniforms = { ...NO_VOLS, cutFoes: { value: 0 } };

/**
 * A copy of a piece's material that the circle (`k`) cuts and its building's volumes (`vol`) fade. A mesh of no volume
 * takes NO_VOLS: one program for both (without `fadeVol` a vertex reads 0, a volume that never fades there).
 */
function cutMaterial(m: THREE.Material, k: { value: number }, vol: VolUniforms): THREE.Material {
  const c = m.clone(), prev = m.onBeforeCompile, key = programKey(m);
  if (m.defines) c.defines = { ...m.defines };   // (three's copy sets a standard material's back to its own)
  // a kit material may carry a shader patch of its own (decals, laid stones, triplanar stone): run it first
  c.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    Object.assign(sh.uniforms, CUT, { cutK: k }, vol);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${CUT_DECL}${VOL_DECL}${TREE_DECL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${CUT_FRAG.replace('CUT_HOLE', HOLE_FRAG).replace('CUT_VOL', VOL_FRAG)}`);
    volVertex(sh); treeVertex(sh);
  };
  c.customProgramCacheKey = () => `${key()}|cut`;
  return c;
}

/**
 * The first of a cut piece's two drawings: only the depth of the pixels it keeps. The piece itself then draws where the
 * depth is its own (keptOnly), with the program it always has, so a cut needs no second copy of a wall's shader.
 * why: code/2026-12-25-cut-by-depth
 */
function keepDepth(m: THREE.Material, k: { value: number }, vol: VolUniforms): THREE.Material {
  const d = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, toneMapped: false, side: m.side });
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CUT, { cutK: k }, vol);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${CUT_DECL}${VOL_DECL}${TREE_DECL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${CUT_FRAG.replace('CUT_HOLE', HOLE_FRAG).replace('CUT_VOL', VOL_FRAG)}`);
    volVertex(sh); treeVertex(sh);
  };
  d.customProgramCacheKey = () => 'cut-depth';
  return d;
}
/** A copy of a piece's material, with its program, that draws only where keepDepth has left the piece's own depth. */
function keptOnly(m: THREE.Material): THREE.Material {
  const c = m.clone(), key = programKey(m);
  if (m.defines) c.defines = { ...m.defines };
  c.onBeforeCompile = (sh, r) => m.onBeforeCompile.call(m, sh, r);
  c.customProgramCacheKey = key;
  c.depthFunc = THREE.EqualDepth;
  return c;
}
/** A shader patch that moves a vertex (what it adds: three's own steps are still `#include`s when it runs). */
const MOVES = /\b(transformed|mvPosition|gl_Position)\b(\.\w+)?\s*[-+*/]?=[^=]/;
const byDepth = new WeakMap<THREE.Material, boolean>();
/** Whether `m` can be cut by depth: solid, and its vertices where a plain material would put them. The rest are cut in a copy of their shader (cutMaterial). */
function cutsByDepth(m: THREE.Material): boolean {
  let yes = byDepth.get(m);
  if (yes === undefined) {
    const s = m as THREE.MeshStandardMaterial;
    yes = !!(s.isMeshStandardMaterial || (m as THREE.Material as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.Material as THREE.MeshBasicMaterial).isMeshBasicMaterial)
      && !m.transparent && m.depthWrite && m.depthTest && m.depthFunc === THREE.LessEqualDepth && !m.alphaTest && !m.alphaToCoverage && !m.alphaHash && !m.polygonOffset && !s.displacementMap && m.visible && !m.clippingPlanes?.length;
    if (yes) {
      const lib = THREE.ShaderLib[s.isMeshStandardMaterial ? 'standard' : (m as THREE.Material as THREE.MeshLambertMaterial).isMeshLambertMaterial ? 'lambert' : 'basic'];
      const sh = { uniforms: { ...lib.uniforms }, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
      try { m.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer); yes = !MOVES.test(sh.vertexShader) && !/\bdiscard\b/.test(sh.fragmentShader); } catch { yes = false; }
    }
    byDepth.set(m, yes);
  }
  return yes;
}
/** The mesh that draws keepDepth for `m`, just before it; `null` when none of its materials is cut by depth. */
function depthMesh(m: THREE.Mesh, geo: THREE.BufferGeometry, k: { value: number }, vol: VolUniforms): THREE.Mesh | null {
  const mats = [m.material].flat();
  if (!mats.some(cutsByDepth)) return null;
  const skip = new THREE.MeshBasicMaterial({ visible: false }), of = mats.map((t) => (cutsByDepth(t) ? keepDepth(t, k, vol) : skip)), mat = Array.isArray(m.material) ? of : of[0];
  const inst = (m as THREE.InstancedMesh).isInstancedMesh ? m as THREE.InstancedMesh : null;
  const d = inst ? new THREE.InstancedMesh(geo, mat, 0) : new THREE.Mesh(geo, mat);
  if (inst) { (d as THREE.InstancedMesh).instanceMatrix = inst.instanceMatrix; (d as THREE.InstancedMesh).count = inst.count; }
  d.name = 'cut-depth';
  d.renderOrder = m.renderOrder - 0.5; d.frustumCulled = m.frustumCulled;
  d.matrixAutoUpdate = d.matrixWorldAutoUpdate = false; d.matrixWorld = m.matrixWorld;   // (it stands where the piece does)
  d.raycast = () => {};
  return d;
}

/** The shadow pass's material for a cut piece: a volume's shadow thins as the volume does. */
function cutShadow(vol: VolUniforms): THREE.Material {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, vol, { cutGhost: CUT.cutGhost });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${CUT_DECL}${VOL_DECL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${SHADOW_FRAG}`);
    volVertex(sh);
  };
  d.customProgramCacheKey = () => 'cutv-shadow';
  return d;
}

/** One triangle of no size with the same attributes as `g`: it draws nothing with the program `g` would. */
function emptyTriangle(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const Arr = a.array.constructor as Float32ArrayConstructor;
    out.setAttribute(name, new THREE.BufferAttribute(new Arr(3 * a.itemSize), a.itemSize, a.normalized));
  }
  return out;
}

export class Fader {
  enabled = true;
  private cutting = new Map<THREE.Object3D, Cutting>();
  private rc = new THREE.Raycaster();
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private hit = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private hits: THREE.Intersection[] = [];
  private front = new THREE.Vector3();
  /** each piece's building volumes, or null (volumesOf) */
  private vols = new Map<THREE.Object3D, Vols | null>();
  /** each other piece's meshes, with a triangle index for a big one (pieceMeets), made the first time a ray reaches the piece */
  private parts = new Map<THREE.Object3D, Part[]>();
  private local = new THREE.Ray();
  private inv = new THREE.Matrix4();
  private end3 = new THREE.Vector3();
  private world = new THREE.Vector3();
  /** the mesh pieceMeets is testing, for inReach */
  private hitMesh: THREE.Mesh | null = null;
  /** Whether a hit on hitMesh (its own space) lies within the ray's reach in the world, as Mesh.raycast counts it. */
  private inReach = (p: THREE.Vector3): boolean => {
    const d = this.world.copy(p).applyMatrix4(this.hitMesh!.matrixWorld).distanceTo(this.rc.ray.origin);
    return d >= this.rc.near && d <= this.rc.far;
  };
  /** What this frame's rays stay within. */
  private reach = new THREE.Box3();
  /** Pieces cut last frame (for the Stats panel). */
  count = 0;

  constructor(private occluders: readonly Occluder[]) {
    for (const o of occluders) this.vols.set(o.obj, o.hole ? null : volumesOf(o.obj));
  }

  /**
   * Once a frame, before rendering: `targets` are the wizards' feet (scene u) and heights; `size` the drawing buffer in
   * device px; `foes` the enemies to show, at most MAX_FOES of them; `folk` whoever only trees go for, at most MAX_FOLK.
   */
  update(cam: THREE.Camera, targets: readonly Shown[], dt: number, size: THREE.Vector2, foes: readonly Shown[] = [], folk: readonly Shown[] = []): void {
    const was = rayTag('fader');
    try { this.updateRays(cam, targets, dt, size, foes, folk); } finally { rayTag(was); }
  }

  /** The hole round somebody: about their middle, sized by their height on screen, cutting only what's nearer than their front. */
  private hole(cam: THREE.Camera, t: Shown, size: THREE.Vector2): void {
    if (CUT.cutN.value >= MAX_CUTS) return;
    this.a.set(t.x, t.y, t.z).project(cam); this.b.set(t.x, t.y + t.h, t.z).project(cam);
    const px = (v: THREE.Vector3) => [(v.x + 1) / 2 * size.x, (v.y + 1) / 2 * size.y];
    const [fx, fy] = px(this.a), [hx, hy] = px(this.b), tall = Math.hypot(hx - fx, hy - fy);
    this.a.set(t.x, t.y + t.h * 0.5, t.z + 0.6).project(cam);   // depth of their front
    CUT.cutP.value[CUT.cutN.value++].set((fx + hx) / 2, (fy + hy) / 2, tall * FADE.hole, this.a.z * 0.5 + 0.5);
  }

  private updateRays(cam: THREE.Camera, targets: readonly Shown[], dt: number, size: THREE.Vector2, foes: readonly Shown[], folk: readonly Shown[]): void {
    // each covering piece: the building volumes the rays went through, whether it needs the circle, and whether (a tree) it goes
    const covering = new Map<Occluder, { vols: Set<number>; hole: boolean; goes: boolean }>();
    const cover = (o: Occluder) => { let c = covering.get(o); if (!c) covering.set(o, (c = { vols: new Set(), hole: false, goes: false })); return c; };
    cam.getWorldPosition(this.from);
    CUT.cutN.value = 0;
    CUT.cutGhost.value = FADE.ghost;
    STUB_LOW.value = FADE.low;
    if (this.enabled) {
      const right = new THREE.Vector3(1, 0, 0);
      // only what stands between the camera and somebody shown: a wide land has over a thousand pieces
      this.reach.makeEmpty();
      for (const t of [...targets, ...foes, ...folk]) this.reach.expandByPoint(this.to.set(t.x, t.y, t.z)).expandByPoint(this.to.setY(t.y + t.h));
      this.reach.expandByScalar(AROUND).expandByPoint(this.from);
      const near = this.occluders.filter((o) => o.box.intersectsBox(this.reach));
      for (const t of targets) {
        // the wizard's feet, middle, head and sides, and the ground just in front of it (a range whose ridge hides only
        // their feet still hides where they stand)
        this.front.set(this.from.x - t.x, 0, this.from.z - t.z).normalize();
        for (const [dx, dy, dz] of RAYS) {
          this.to.set(t.x, t.y + dy * t.h, t.z).addScaledVector(right, dx).addScaledVector(this.front, dz);
          const far = this.dir.subVectors(this.to, this.from).length() - 0.3;
          this.dir.normalize();
          this.rc.set(this.from, this.dir); this.rc.far = far;
          for (const o of near) {
            if (!this.onPath(o.box, far)) continue;
            const vs = this.vols.get(o.obj);
            if (vs) {
              // a building: the volumes whose walls the ray passes through before the wizard, and their ranges
              for (let i = 0; i < vs.vols.length; i++) {
                const v = vs.vols[i];
                if (!v || !this.onPath(v.box, far)) continue;
                if (!throughPrism(this.from, this.dir, far, v)) continue;
                const c = cover(o);
                c.vols.add(i);
                for (const j of v.links) c.vols.add(j);
              }
              // a part the ray meets that none of those walls' volumes fade (an eave, a volume the shader can't hold):
              // the circle cuts it
              if (!covering.get(o)?.hole && this.meets(vs.outer, far, covering.get(o)?.vols)) cover(o).hole = true;
              continue;
            }
            if (o.tree) { this.treeMeets(o, far, dz === 0, covering, cover); continue; }
            if (covering.has(o)) continue;
            if (this.pieceMeets(o.obj, far)) cover(o);
          }
        }
        // the ground on the camera's side of the wizard: building volumes hiding it fade
        for (const [dx, dz] of NEAR) {
          this.to.set(t.x, t.y + 0.05, t.z).addScaledVector(right, dx).addScaledVector(this.front, dz);
          const far = this.dir.subVectors(this.to, this.from).length() - 0.3;
          this.dir.normalize();
          this.rc.set(this.from, this.dir); this.rc.far = far;
          for (const o of near) {
            const vs = this.vols.get(o.obj);
            if (!vs || !this.onPath(o.box, far)) continue;
            for (let i = 0; i < vs.vols.length; i++) {
              const v = vs.vols[i];
              if (!v || !this.onPath(v.box, far) || !throughPrism(this.from, this.dir, far, v)) continue;
              // one standing against a taller volume behind it stays: gone, it would bare that one's plain wall and the
              // empty floor where it stood (a turret on its own roof is no such volume: `carries`)
              if (vs.vols.some((w, j) => w && w !== v && !carries(v, w, j) && backs(w, v, this.front))) continue;
              const c = cover(o);
              c.vols.add(i);
              for (const j of v.links) c.vols.add(j);
            }
          }
        }
        this.hole(cam, t, size);
      }
      CUT.cutW.value = CUT.cutN.value;
      const some = (t: Shown, of: readonly Occluder[]) => {
        for (const up of FOE_RAYS) {
          this.to.set(t.x, t.y + up * t.h, t.z);
          const far = this.dir.subVectors(this.to, this.from).length() - 0.3;
          this.dir.normalize();
          this.rc.set(this.from, this.dir); this.rc.far = far;
          for (const o of of) {
            if (this.vols.get(o.obj) || !this.onPath(o.box, far)) continue;
            if (o.tree) this.treeMeets(o, far, true, covering, cover);
            else if (!covering.has(o) && this.pieceMeets(o.obj, far)) cover(o);
          }
        }
      };
      for (const t of foes.slice(0, MAX_FOES)) { some(t, near); this.hole(cam, t, size); }
      if (folk.length) { const trees = near.filter((o) => o.tree); for (const t of folk.slice(0, MAX_FOLK)) some(t, trees); }
    }
    const k = Math.min(1, dt * FADE.rate), kin = Math.min(1, dt / Math.max(0.01, FADE.in)), kout = Math.min(1, dt / Math.max(0.01, FADE.out));
    for (const o of covering.keys()) if (!this.cutting.has(o.obj)) this.cutting.set(o.obj, this.start(o));
    let n = 0;
    for (const [obj, f] of this.cutting) {
      if (f.stub) f.stub.visible = FADE.low > 0;
      const c = covering.get(f.o), vols = c?.vols;
      // the circle: round a wizard behind a piece, or on a building only where its volumes can't take the fade
      f.k.value += ((c && (f.vol || f.tree ? c.hole : true) ? 1 : 0) - f.k.value) * k;
      // a volume eases toward gone while a ray goes through it, and back after: in and out at their own pace, as a
      // smoothstep of a linear ramp so it starts and lands softly
      let open = false;
      if (f.vol) for (let i = 0; i < MAX_VOLS; i++) {
        const lin = f.lin[i], next = vols?.has(i) ? Math.min(1, lin + kin) : Math.max(0, lin - kout);
        f.lin[i] = next;
        f.vol.value[i] = next * next * (3 - 2 * next);
        const gb = f.gates?.[i], inGate = !!gb && targets.some((t) => t.x >= gb.min.x - GATE && t.x <= gb.max.x + GATE && t.z >= gb.min.z - GATE && t.z <= gb.max.z + GATE);
        const gl = f.glin[i], gn = vols?.has(i) && !inGate ? Math.min(1, gl + kin) : Math.max(0, gl - kout);
        f.glin[i] = gn;
        f.gate.value[i] = gn * gn * (3 - 2 * gn);
        if (next > 0 || gn > 0) open = true;
      }
      if (f.tree) {
        const t = f.tree;
        t.stay = c?.goes ? FADE.stay : Math.max(0, t.stay - dt);
        t.lin = c?.goes || t.stay > 0 ? Math.min(1, t.lin + kin) : Math.max(0, t.lin - kout);
        t.wood.value.x = t.crown.value.x = t.lin * t.lin * (3 - 2 * t.lin);
        for (const m of t.leaves) m.visible = t.lin < 1;
        if (t.lin > 0) open = true;
      }
      if (!c && f.k.value < 0.03 && !open) { this.end(f); this.cutting.delete(obj); continue; }
      n++;
    }
    this.count = n;
  }

  /** How far the gate passage that `p` (scene u) hangs in is faded, 0 to 1, for what is drawn on it apart from its building. */
  passageGone(p: THREE.Vector3): number {
    let gone = 0;
    for (const f of this.cutting.values()) f.gates?.forEach((box, i) => { if (f.gate.value[i] > gone && box?.containsPoint(p)) gone = f.gate.value[i]; });
    return gone;
  }

  /** Whether the current ray meets one of a building's parts outside its walls before `far`, of a volume not fading. */
  private meets(outer: readonly Outer[], far: number, fading: ReadonlySet<number> | undefined): boolean {
    for (const o of outer) {
      if ((o.v >= 0 && fading?.has(o.v)) || !this.onPath(o.box, far)) continue;
      if (o.tri.any(this.rc.ray, far)) return true;
    }
    return false;
  }

  /**
   * Whether the current ray meets the piece before `far`: what `rc.intersectObject(obj, true)` finds, a hit or none,
   * with a big mesh's triangles found through its index instead of tried one by one.
   */
  private pieceMeets(obj: THREE.Object3D, far: number): boolean {
    let parts = this.parts.get(obj);
    if (!parts) this.parts.set(obj, (parts = partsOf(obj)));
    for (const { obj: x, idx } of parts) {
      if (!x.layers.test(this.rc.layers)) continue;
      if (!idx) {
        this.hits.length = 0;
        x.raycast(this.rc, this.hits);
        if (this.hits.length) return true;
        continue;
      }
      // as Mesh.raycast: in the mesh's own space, a hit counted by its distance in the world
      const m = x as THREE.Mesh;
      if (m.material === undefined) continue;
      if (!this.onPath(idx.box, far)) continue;   // the mesh's world box
      this.inv.copy(m.matrixWorld).invert();
      this.local.copy(this.rc.ray).applyMatrix4(this.inv);
      this.end3.copy(this.rc.ray.direction).multiplyScalar(far).add(this.from).applyMatrix4(this.inv);
      const len = this.end3.distanceTo(this.local.origin) * (1 + 1e-6) + 1e-6;
      this.hitMesh = m;
      if (idx.tri.any(this.local, len, this.inReach)) return true;
    }
    return false;
  }

  /** Where each tree is cut, and what of its wood that goes through, found the first time a ray comes by it. */
  private levels = new Map<THREE.Object3D, CutLevel>();
  private levelOf(obj: THREE.Object3D): CutLevel {
    let at = this.levels.get(obj);
    if (!at || at.low !== FADE.stump) this.levels.set(obj, (at = cutLevel(obj, FADE.stump)));
    return at;
  }
  /**
   * What the current ray meets of a tree before `far`: over the level it is cut at, the tree goes; under it are its stump and roots, which
   * stay, so going would show nobody: they open in the circle, if the ray is to a body (`body`) and not to the ground before it.
   */
  private treeMeets(o: Occluder, far: number, body: boolean, covering: ReadonlyMap<Occluder, { hole: boolean; goes: boolean }>, cover: (o: Occluder) => { hole: boolean; goes: boolean }): void {
    const c = covering.get(o);
    if ((c?.goes && (c.hole || !body)) || !this.onPath(o.box, far)) return;
    const drop = this.rc.ray.direction.y, at = drop < 0 ? Math.min(far, Math.max(0, (this.levelOf(o.obj).y - this.from.y) / drop)) : far;
    this.rc.far = at;
    if (!c?.goes && at > 0 && this.pieceMeets(o.obj, at)) cover(o).goes = true;
    this.rc.near = at; this.rc.far = far;
    if (body && !c?.hole && at < far) {
      // (through the sawn face, or into the side of what is under it)
      const p = this.rc.ray.at(at, this.end3), top = this.levelOf(o.obj).loops.some((l) => within(l.p, p.x, p.z));
      if (top || this.pieceMeets(o.obj, far)) cover(o).hole = true;
    }
    this.rc.near = 0;
  }

  /** Whether the current ray meets `box` before `far` (a camera inside it, close in, counts). */
  private onPath(box: THREE.Box3, far: number): boolean {
    if (box.containsPoint(this.from)) return true;
    return !!this.rc.ray.intersectBox(box, this.hit) && this.hit.distanceTo(this.from) <= far;
  }

  private start(o: Occluder): Cutting {
    const mats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>(), k = { value: 0 };
    const vs = this.vols.get(o.obj)?.vols ?? null;
    const vol = vs ? { value: new Array<number>(MAX_VOLS).fill(0) } : null, gate = { value: new Array<number>(MAX_VOLS).fill(0) };
    const volU: VolUniforms | null = vol ? { cutVol: vol, cutGate: gate, cutFoes: WHOLE.cutFoes, cutTree: WHOLE.cutTree } : null, flat = vol ? WHOLE : NO_VOLS;
    const depth = new Map<THREE.Mesh, THREE.Material | undefined>();
    const marks: THREE.Mesh[] = [];
    const level = o.tree ? this.levelOf(o.obj) : null;
    const tree: Cutting['tree'] = o.tree ? { wood: { value: new THREE.Vector2(0, level!.y) }, crown: { value: new THREE.Vector2(0, -1e9) }, lin: 0, stay: 0, leaves: [], top: null } : null;
    o.obj.traverse((x) => {
      const m = x as THREE.Mesh;
      if (!m.isMesh) return;
      const part = tree && treePart(m);
      if (tree && !part) return;   // (a tree's shade on the ground and what casts its shadow stay as they are)
      if (part === 'crown') tree!.leaves.push(m);
      const plain = part ? { ...flat, cutTree: part === 'crown' ? tree!.crown : tree!.wood } : flat;
      const byVol = !!vol && !!m.geometry.getAttribute('fadeVol');   // a low building (hole) has no volumes, whatever its meshes carry
      mats.set(m, m.material);
      const mark = depthMesh(m, m.geometry, k, byVol ? volU! : plain);
      if (mark) { mark.userData.of = m; marks.push(mark); }
      const cut = (t: THREE.Material) => (cutsByDepth(t) ? keptOnly(t) : cutMaterial(t, k, byVol ? volU! : plain));
      m.material = Array.isArray(m.material) ? m.material.map(cut) : cut(m.material);
      if (byVol && m.castShadow) { depth.set(m, m.customDepthMaterial); m.customDepthMaterial = cutShadow(volU!); }
    });
    for (const d of marks) (d.userData.of as THREE.Mesh).add(d);   // (once the walk over the piece is done)
    const stub = vol ? stubOf(o.obj, vol, STUB_LOW) : null;
    if (tree) tree.top = sawnFace(o.obj, level!, (m) => cutMaterial(m, k, flat));
    o.cut?.(true);   // a batched piece: drawn on its own (with these materials) while it's cut (kit-batch.ts)
    return { marks, o, k, mats, depth, stub, tree, vol, lin: new Array<number>(MAX_VOLS).fill(0), gate, glin: new Array<number>(MAX_VOLS).fill(0), gates: this.vols.get(o.obj)?.gates };
  }

  /**
   * Put the programs cut pieces will need under `world` behind the loading screen, for the warm-up to compile: an empty
   * triangle for each material a piece can be cut in. It must be the world's root, which takes the haze (mood.ts).
   * Taken out by unwarm(), but their materials live as long as the fader: three deletes a program with its last
   * material, so the first cut, and every one after a moment with none, would compile it again mid-walk.
   * why: code/2026-12-22-shader-wait
   */
  warm(world: THREE.Object3D): void {
    this.warmed ??= this.warmers();
    if (this.warmed.parent !== world) world.add(this.warmed);
  }
  unwarm(): void { this.warmed?.removeFromParent(); }
  private warmed: THREE.Group | null = null;

  private warmers(): THREE.Group {
    const group = new THREE.Group(), seen = new Map<string, THREE.Object3D[]>(), k = { value: 0 };
    group.name = 'cut-warmers';
    for (const o of this.occluders) o.obj.traverse((x) => {
      const m = x as THREE.Mesh;
      const cutting = this.cutting.get(o.obj);
      if (!m.isMesh || (cutting && !cutting.mats.has(m))) return;   // (what stands in for a building being cut: added below)
      const casts = m.castShadow && !!this.vols.get(o.obj) && !!m.geometry.getAttribute('fadeVol');
      const inst = (m as THREE.InstancedMesh).isInstancedMesh ? m as THREE.InstancedMesh : null;
      // what of the mesh, besides its material, picks the program
      const sig = `${casts}${m.receiveShadow}|${inst ? `i${!!inst.instanceColor}` : ''}|${Object.entries(m.geometry.attributes).map(([n, a]) => n + a.itemSize).sort().join()}`;
      // (its own, if it is being cut already)
      for (const mat of [cutting?.mats.get(m) ?? m.material].flat()) {
        const tri = (key: string, dress: () => THREE.Material, colours: boolean, shadow: boolean) => {
          const others = seen.get(key);
          if (others) { others.push(m); return; }
          const geo = emptyTriangle(m.geometry), own = dress();
          const w = inst ? new THREE.InstancedMesh(geo, own, 1) : new THREE.Mesh(geo, own);
          if (inst?.instanceColor && colours) (w as THREE.InstancedMesh).setColorAt(0, new THREE.Color());
          w.frustumCulled = false; w.receiveShadow = m.receiveShadow; w.castShadow = shadow;
          if (shadow) w.customDepthMaterial = cutShadow(NO_VOLS);
          // (whose it is: as far off as the nearest of them. far-shaders.ts)
          seen.set(key, w.userData.standsFor = [m]);
          group.add(w);
        };
        if (!cutsByDepth(mat)) { tri(`${mat.uuid}|${sig}`, () => cutMaterial(mat, k, NO_VOLS), true, casts); continue; }
        // one cut by depth keeps the program it has: what is new is keepDepth's, the same for all, and its shadow's, which
        // three also picks by the wearer's sides and pictures (WebGLShadowMap getDepthMaterial)
        tri(`depth|${mat.side}|${!!inst}`, () => keepDepth(mat, k, NO_VOLS), false, false);
        const { map, alphaMap } = mat as THREE.MeshStandardMaterial;
        if (casts) tri(`shadow|${mat.side}|${mat.shadowSide}|${!!map}|${!!alphaMap}|${sig}`, () => keptOnly(mat), true, true);
      }
    });
    // and what stands in for a faded building's rooms, the same program for all
    for (const o of this.occluders) {
      const stub = this.vols.get(o.obj) ? stubOf(o.obj, NO_VOLS.cutVol, STUB_LOW) : null;
      if (!stub) continue;
      stub.removeFromParent();
      const w = new THREE.Mesh(emptyTriangle(stub.geometry), stub.material);
      w.frustumCulled = false;
      group.add(w);
      stub.geometry.dispose();
      break;
    }
    // and the sawn top of a tree's stump
    if (this.occluders.some((o) => o.tree)) {
      const face = new THREE.PlaneGeometry();
      face.setAttribute('color', new THREE.Float32BufferAttribute(12, 3));
      const w = new THREE.Mesh(emptyTriangle(face), cutMaterial(sawnMaterial(), k, NO_VOLS));
      w.frustumCulled = false;
      group.add(w);
    }
    return group;
  }

  /** Hands back every cut piece's own materials (the scene is being replaced). */
  dispose(): void {
    for (const f of this.cutting.values()) this.end(f);
    this.cutting.clear();
    this.unwarm();
    for (const w of (this.warmed?.children ?? []) as THREE.Mesh[]) {
      w.geometry.dispose(); (w.material as THREE.Material).dispose(); w.customDepthMaterial?.dispose();
      if ((w as THREE.InstancedMesh).isInstancedMesh) (w as THREE.InstancedMesh).dispose();
    }
    this.warmed = null;
  }

  private end(f: Cutting): void {
    for (const d of f.marks) { d.removeFromParent(); for (const t of [d.material].flat()) t.dispose(); }
    for (const [m, orig] of f.mats) {
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) mt.dispose();
      m.material = orig;
    }
    for (const [m, orig] of f.depth) { m.customDepthMaterial?.dispose(); m.customDepthMaterial = orig; }
    if (f.stub) { f.stub.removeFromParent(); f.stub.geometry.dispose(); (f.stub.material as THREE.Material).dispose(); }
    if (f.tree) {
      for (const m of f.tree.leaves) m.visible = true;
      if (f.tree.top) { f.tree.top.removeFromParent(); f.tree.top.geometry.dispose(); (f.tree.top.material as THREE.Material).dispose(); }
    }
    f.o.cut?.(false);
  }
}
