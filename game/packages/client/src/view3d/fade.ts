/**
 * Hidden wizards: a piece of the scene standing between the camera and a wizard (any seat's, so a remote partner reads
 * as well as your own) gets a hole dithered through it, a soft circle round the wizard on screen, and closes again when
 * the wizard steps out from behind it. Only fragments nearer the camera than the wizard are cut, so the ground and
 * whatever stands behind stay whole. (Fading the whole piece instead loses the wizard: a 26 u hall turns to noise.)
 *
 * A building (building mode's, kit-buildings.ts) fades by its volumes besides: each vertex carries its volume's index
 * (place.ts mergeBuilding, `fadeVol`), and a volume a ray to a wizard passes through thins out to a ghost above a low
 * band at its foot, so the whole roof and upper wall of the range in the way go, and its footprint stays readable.
 * Each volume eases in and out on its own, and its shadow thins with it.
 *
 * A piece is found by rays from the camera to five points on the wizard (feet, middle, head, a little to each side)
 * and four on the ground round it,
 * tested against its box, then its meshes. Its materials are cloned the first time it's cut (kit pieces share theirs),
 * the clone's shader gets the cut, and the originals are handed back once the hole has closed.
 * why: code/2026-12-15-building-volume-fade
 */
import * as THREE from 'three';
import { onOption, opt } from '../dev-options';
import type { Occluder } from './kit-scene';

/**
 * The fade's knobs, in one place; `?fadeKnobs=ghost=0.1,in=0.2` (Tune › URL options › Fade knobs) overrides any of them live.
 * ghost: the share of a faded volume's pixels kept (0 gone, 1 whole). low: how high (u) its foot stays whole. soft: how
 * far (u) above that it thins to the ghost. in, out: seconds a volume takes to fade out of the way and back.
 * hole: the circle's radius in wizard heights on screen. rate: how fast the circle opens and closes (per second).
 */
export const FADE_DEFAULTS = { ghost: 0.12, low: 1.2, soft: 1.6, in: 0.25, out: 0.6, hole: 1.1, rate: 6 };
export const FADE = { ...FADE_DEFAULTS };
function readKnobs(): void {
  Object.assign(FADE, FADE_DEFAULTS);
  for (const part of (opt('fadeKnobs') ?? '').split(',')) {
    const [k, v] = part.split('='), x = Number(v);
    if (k && k in FADE && Number.isFinite(x)) (FADE as Record<string, number>)[k.trim()] = x;
  }
}
readKnobs();
onOption('fadeKnobs', readKnobs);

/** Sideways reach of the side rays (u): about a wizard's shoulders and staff. */
const SIDE = 0.9;
/** How far round a wizard (u) the ground is kept in view. */
const AROUND = 1.8;
/** Where the rays from the camera go, round a wizard's feet: across (u), up (wizard heights), along the view's depth (u). */
const RAYS: readonly [number, number, number][] = [[0, 0.07, 0], [0, 0.5, 0], [0, 0.95, 0], [-SIDE, 0.5, 0], [SIDE, 0.5, 0], [-AROUND, 0.03, 0], [AROUND, 0.03, 0], [0, 0.03, -AROUND], [0, 0.03, AROUND]];
/** At most this many holes (one per seat). */
const MAX_CUTS = 4;
/** A building's volumes past this many don't fade on their own (the circle still cuts them). */
const MAX_VOLS = 32;

/** Shared by every cut material: each hole's centre (device px), radius (px) and the wizard's depth (0..1); the ghost's knobs. */
const CUT = {
  cutN: { value: 0 },
  cutP: { value: Array.from({ length: MAX_CUTS }, () => new THREE.Vector4()) },
  cutGhost: { value: new THREE.Vector3() },
};

const CUT_DECL = `
uniform int cutN; uniform vec4 cutP[${MAX_CUTS}]; uniform float cutK;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);`;
const CUT_FRAG = `
  {
  float keep = 1.0;
  for (int i = 0; i < ${MAX_CUTS}; i++) {
    if (i >= cutN) break;
    vec4 c = cutP[i];
    if (gl_FragCoord.z >= c.w) continue;            // behind the wizard: whole
    float r = length(gl_FragCoord.xy - c.xy) / max(1.0, c.z * cutK);
    if (r >= 1.0) continue;
    keep = min(keep, mix(0.15, 1.0, smoothstep(0.55, 1.0, r)));   // mostly open in the middle, closing toward the rim
  }
  CUT_VOL
  ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
  if (keep < (BAYER[q.x + q.y * 4] + 0.5) / 16.0) discard;
  }`;
/** A building's volume fade: its volume's amount, thinning from its foot up (cutGhost: ghost, low, soft). */
const VOL_DECL = `
uniform float cutVol[${MAX_VOLS}]; uniform float cutBase; uniform vec3 cutGhost;
varying float vFadeVol; varying float vCutY;`;
const VOL_FRAG = `
  int vi = int(vFadeVol + 0.5);
  if (vi >= 0 && vi < ${MAX_VOLS}) {
    float up = smoothstep(cutGhost.y, cutGhost.y + max(0.01, cutGhost.z), vCutY - cutBase);
    keep = min(keep, mix(1.0, cutGhost.x, cutVol[vi] * up));
  }`;

/** A faded volume's shadow: the same thinning, dithered in the light's view, so the ghost doesn't leave its shade behind. */
const SHADOW_FRAG = `
  {
  float keep = 1.0;
  ${VOL_FRAG}
  ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
  if (keep < (BAYER[q.x + q.y * 4] + 0.5) / 16.0) discard;
  }`;

interface Cutting {
  o: Occluder; k: { value: number }; mats: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
  /** a building's meshes' own shadow materials (mostly none), handed back with the rest */
  depth: Map<THREE.Mesh, THREE.Material | undefined>;
  /** a building's volumes: each one's eased amount (the shader's cutVol), and the linear ramp it is eased from */
  vol: { value: number[] } | null; lin: number[];
}

/** The volume a ray met, from the face it hit: a building's vertices carry `fadeVol` (place.ts mergeBuilding). */
function volOf(h: THREE.Intersection): number {
  const a = (h.object as THREE.Mesh).geometry?.getAttribute('fadeVol');
  return a && h.face ? Math.round(a.getX(h.face.a)) : -1;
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
  /** Pieces cut last frame (for the Stats panel). */
  count = 0;

  constructor(private occluders: readonly Occluder[]) {}

  /**
   * Once a frame, before rendering: `targets` are the wizards' feet (scene u) and heights; `size` the drawing buffer in
   * device px.
   */
  update(cam: THREE.Camera, targets: readonly { x: number; y: number; z: number; h: number }[], dt: number, size: THREE.Vector2): void {
    // each covering piece, with the building volumes the rays went through
    const covering = new Map<Occluder, Set<number>>();
    cam.getWorldPosition(this.from);
    CUT.cutN.value = 0;
    CUT.cutGhost.value.set(FADE.ghost, FADE.low, FADE.soft);
    if (this.enabled) {
      const right = new THREE.Vector3(1, 0, 0);
      for (const t of targets) {
        // the wizard's feet, middle, head and sides, and the ground round them (a range whose ridge hides only their
        // feet still hides where they stand)
        for (const [dx, dy, dz] of RAYS) {
          this.to.set(t.x, t.y + dy * t.h, t.z + dz).addScaledVector(right, dx);
          const far = this.dir.subVectors(this.to, this.from).length() - 0.3;
          this.dir.normalize();
          this.rc.set(this.from, this.dir); this.rc.far = far;
          for (const o of this.occluders) {
            if (!this.rc.ray.intersectBox(o.box, this.hit) || this.hit.distanceTo(this.from) > far) continue;
            this.hits.length = 0;
            this.rc.intersectObject(o.obj, true, this.hits);
            if (!this.hits.length) continue;
            const vols = covering.get(o) ?? new Set<number>();
            covering.set(o, vols);
            for (const h of this.hits) { const v = volOf(h); if (v >= 0) vols.add(v); }
          }
        }
        // the hole: round the wizard's middle, sized by its height on screen, cutting only what's nearer than its front
        if (CUT.cutN.value >= MAX_CUTS) continue;
        this.a.set(t.x, t.y, t.z).project(cam); this.b.set(t.x, t.y + t.h, t.z).project(cam);
        const px = (v: THREE.Vector3) => [(v.x + 1) / 2 * size.x, (v.y + 1) / 2 * size.y];
        const [fx, fy] = px(this.a), [hx, hy] = px(this.b), tall = Math.hypot(hx - fx, hy - fy);
        this.a.set(t.x, t.y + t.h * 0.5, t.z + 0.6).project(cam);   // depth of the wizard's front
        CUT.cutP.value[CUT.cutN.value++].set((fx + hx) / 2, (fy + hy) / 2, tall * FADE.hole, this.a.z * 0.5 + 0.5);
      }
    }
    const k = Math.min(1, dt * FADE.rate), kin = Math.min(1, dt / Math.max(0.01, FADE.in)), kout = Math.min(1, dt / Math.max(0.01, FADE.out));
    for (const o of covering.keys()) if (!this.cutting.has(o.obj)) this.cutting.set(o.obj, this.start(o));
    let n = 0;
    for (const [obj, f] of this.cutting) {
      const vols = covering.get(f.o);
      f.k.value += ((vols ? 1 : 0) - f.k.value) * k;
      // a volume eases toward gone while a ray goes through it, and back after: in and out at their own pace, as a
      // smoothstep of a linear ramp so it starts and lands softly
      let open = false;
      if (f.vol) for (let i = 0; i < MAX_VOLS; i++) {
        const lin = f.lin[i], next = vols?.has(i) ? Math.min(1, lin + kin) : Math.max(0, lin - kout);
        f.lin[i] = next;
        f.vol.value[i] = next * next * (3 - 2 * next);
        if (next > 0) open = true;
      }
      if (!vols && f.k.value < 0.03 && !open) { this.end(f); this.cutting.delete(obj); continue; }
      n++;
    }
    this.count = n;
  }

  private start(o: Occluder): Cutting {
    const mats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>(), k = { value: 0 };
    let isBuilding = false;
    o.obj.traverse((x) => { if ((x as THREE.Mesh).isMesh && (x as THREE.Mesh).geometry.getAttribute('fadeVol')) isBuilding = true; });
    const vol = isBuilding ? { value: new Array<number>(MAX_VOLS).fill(0) } : null, base = { value: o.box.min.y };
    const cut = (m: THREE.Material, byVol: boolean): THREE.Material => {
      const c = m.clone(), prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
      // a kit material may carry a shader patch of its own (decals, laid stones, triplanar stone): run it first
      c.onBeforeCompile = (sh, r) => {
        prev.call(m, sh, r);
        Object.assign(sh.uniforms, CUT, { cutK: k }, byVol ? { cutVol: vol, cutBase: base } : {});
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${CUT_DECL}${byVol ? VOL_DECL : ''}`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${CUT_FRAG.replace('CUT_VOL', byVol ? VOL_FRAG : '')}`);
        if (byVol) VERT(sh);
      };
      c.customProgramCacheKey = () => `${key()}|cut${byVol ? 'v' : ''}`;
      return c;
    };
    const VERT = (sh: { vertexShader: string }) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fadeVol; varying float vFadeVol; varying float vCutY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFadeVol = fadeVol; vCutY = (modelMatrix * vec4(transformed, 1.0)).y;');
    };
    // the shadow pass draws a volume's shadow thinned as the volume is
    const shadow = (): THREE.Material => {
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      d.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { cutVol: vol, cutBase: base, cutGhost: CUT.cutGhost });
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${CUT_DECL}${VOL_DECL}`)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${SHADOW_FRAG}`);
        VERT(sh);
      };
      d.customProgramCacheKey = () => 'cutv-shadow';
      return d;
    };
    const depth = new Map<THREE.Mesh, THREE.Material | undefined>();
    o.obj.traverse((x) => {
      const m = x as THREE.Mesh;
      if (!m.isMesh) return;
      const byVol = !!m.geometry.getAttribute('fadeVol');
      mats.set(m, m.material);
      m.material = Array.isArray(m.material) ? m.material.map((t) => cut(t, byVol)) : cut(m.material, byVol);
      if (byVol && m.castShadow) { depth.set(m, m.customDepthMaterial); m.customDepthMaterial = shadow(); }
    });
    o.cut?.(true);   // a batched piece: drawn on its own (with these materials) while it's cut (kit-batch.ts)
    return { o, k, mats, depth, vol, lin: new Array<number>(MAX_VOLS).fill(0) };
  }

  private end(f: Cutting): void {
    for (const [m, orig] of f.mats) {
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) mt.dispose();
      m.material = orig;
    }
    for (const [m, orig] of f.depth) { m.customDepthMaterial?.dispose(); m.customDepthMaterial = orig; }
    f.o.cut?.(false);
  }
}
