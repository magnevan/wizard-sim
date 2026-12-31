/**
 * The ground cache: the floors' painted colour (kit-ground.ts's lawn, earth and sand, kit-stones.ts's laid stones), baked
 * top down into a texture round the camera, so a frame reads one texel instead of running the ground's shader on every
 * pixel. Lighting, shadows, clouds and decals stay live; so do the wind's sheen on long grass (from a mask baked beside
 * the colour) and the grass parting round walkers (the shader runs in full where someone pushes it, but for the pass).
 *
 * The world is cut into tiles of T u; each lives in a slot of the texture (its tile coordinates mod the slots), and a
 * small table says which tile each slot holds now, so a pixel whose tile isn't baked (yet) runs the full shader instead.
 * Each frame bakes a few missing tiles nearest the view; a new scene bakes the whole window at once.
 *
 * Two pictures per tile, in one 8-bit texture (the cache's samplers count against the laid stones' shader, already at
 * its 16 texture units, so one sampler and the table in uniforms): colour in the lower half (square-root encoded over
 * 0..2, A the floor's height in 0.25 u steps, so a pixel under another floor never takes its colour) and aux in the
 * upper (RG a laid stone's bevel normal, B the sheen's strength or 1 on a laid stone, A wet sand), or on the meadow (R) how much the stamped
 * tufts lightened or darkened it, so the margin grass can take the lawn's colour without them.
 * why: code/2026-12-03-ground-cache
 */
import * as THREE from 'three';

/** The layer the baked floors are on (besides 0), so the bake's camera sees only them. */
export const BAKE_LAYER = 7;
/** u per tile. */
const T = 4;
/** Slots across and down: 72 x 52 u, room for the 30 u view (about 50 u wide at its far edge, 32 u deep) and a walk's worth round it (an even count). */
const NX = 18, NZ = 13;

/** A costly floor's material to the short one that only reads the cache (kit-render.ts triplanar). */
export const BAKED_ONLY = new WeakMap<THREE.Material, THREE.Material>();
/**
 * Draw a costly floor in two passes: the mesh itself in the short material, which leaves out every pixel the cache
 * doesn't hold, then a child in the floor's own material for just those (the depth test drops the rest, so it must draw
 * second: the short material is made first, and three sorts by material id). Only the child is baked from.
 * why: code/2026-12-18-cheaper-ground
 */
export function splitBaked(mesh: THREE.Mesh): void {
  const full = mesh.material as THREE.Material, short = BAKED_ONLY.get(full);
  if (!short) return;
  const rest = new THREE.Mesh(mesh.geometry, full);
  rest.name = 'ground-unbaked'; rest.receiveShadow = mesh.receiveShadow; rest.raycast = () => undefined;
  rest.layers.enable(BAKE_LAYER);
  mesh.material = short;
  mesh.add(rest);
}

/** A tile's x and z as one number, exact in a float for a world 8,000 u across; a slot that holds none reads -1. One number and not
 * two, since a phone may allow a vertex shader 256 vectors in all, and the standing grass reads this table there. */
const tileNo = (x: number, z: number): number => (Math.abs(x) < 1024 && Math.abs(z) < 1024 ? (z + 1024) * 2048 + x + 1024 : -1);
/** Uniforms every cached material shares (by reference). */
export const CACHE_U = {
  /** 0 draw (reading the cache), 1 bake the colour, 2 bake the aux picture. */
  grBkMode: { value: 0 },
  grBkOn: { value: 0 },
  grBkTex: { value: null as THREE.Texture | null },
  /** which tile each slot holds (slot s: number s % 4 of [s / 4]), as one number (tileNo) */
  grBkTab: { value: Array.from({ length: Math.ceil((NX * NZ) / 4) }, () => new THREE.Vector4()) },
  grBkN: { value: new THREE.Vector2(NX, NZ) }, grBkD: { value: new THREE.Vector2(56, 40) }, grBkT: { value: T },
  grBkSize: { value: new THREE.Vector2(1, 1) },
};

/** GLSL: where the cache holds world point p (u), as a uv, or x < 0 when its tile isn't baked. */
export const CACHE_GLSL = `
uniform float grBkMode, grBkOn, grBkT; uniform vec2 grBkN, grBkD, grBkSize; uniform sampler2D grBkTex; uniform vec4 grBkTab[${Math.ceil((NX * NZ) / 4)}];
vec2 grBkUv(vec2 p) {
  if (grBkOn < 0.5 || grBkMode > 0.5) return vec2(-1.0);
  // (the slot by hand, rounded from half a tile in: mod() of an exact multiple can come out as the divisor itself, 13 for
  // row 26, past the table, so that whole row of tiles misses. why: code/2026-12-18-cheaper-ground)
  vec2 tl = floor(p / grBkT), slot = tl - grBkN * floor((tl + 0.5) / grBkN);
  int s = int(slot.y * grBkN.x + slot.x);
  if (grBkTab[s >> 2][s & 3] != (tl.y + 1024.0) * 2048.0 + tl.x + 1024.0) return vec2(-1.0);
  vec2 tp = grBkT * grBkD;
  vec2 l = (p - tl * grBkT) * grBkD; l.y = tp.y - l.y;   // (the bake looks down with -z up its picture)
  // kept half a texel inside the tile, so the filter never reads the slot beside it (another tile)
  return (slot * tp + clamp(l, vec2(0.5), tp - 0.5)) / grBkSize;
}
// the colour at a uv from grBkUv (decoded), and its aux beside it
vec4 grBkColAt(vec2 uv) { vec4 a = textureLod(grBkTex, uv, 0.0); return vec4(a.rgb * a.rgb * 2.0, a.a); }
vec4 grBkAuxAt(vec2 uv) { return textureLod(grBkTex, uv + vec2(0.0, 0.5), 0.0); }
// does the colour's alpha say a floor at height y was baked there (y / 64 + 0.5, wrapped; nothing baked reads as -32 u)
bool grBkAt(float a, float y) { return abs(fract(a - y / 64.0) - 0.5) * 64.0 < 0.15; }
// what the bake writes: the colour encoded, and its height
vec4 grBkEnc(vec3 c, float y) { return vec4(sqrt(clamp(c * 0.5, 0.0, 1.0)), fract(y / 64.0 + 0.5)); }
`;

/**
 * The cache's density (texels per u, across and in depth) for a drawing buffer this tall: about the screen's own between
 * the target (h / 22 px a u across at 1080) and the near edge (h / 17), and in depth foreshortened by the camera's 46
 * degrees. Under it the ground goes soft; at 1080p, 57 x 40, about 67 MB.
 */
const densityFor = (h: number): [number, number] => [Math.max(24, Math.min(72, Math.round(h / 19))), Math.max(18, Math.min(52, Math.round(h / 27)))];

export class GroundCache {
  /** Off: every floor runs its shader (?groundbake=0, to compare). */
  enabled = true;
  /** Tiles baked a frame once the window is full (walking needs well under one). */
  budget = 6;
  private rt: THREE.WebGLRenderTarget | null = null;
  /** which tile each slot holds: x, z per slot */
  private tab = new Float64Array(NX * NZ * 2);
  private cam = new THREE.OrthographicCamera(-T / 2, T / 2, T / 2, -T / 2, 1, 2000);
  private fresh = true;
  /** Tiles baked in the last update (for the stats line). */
  baked = 0;

  constructor() {
    this.cam.layers.set(BAKE_LAYER);
    this.cam.up.set(0, 0, -1);
    this.invalidate();
  }

  /** Forget every baked tile (a new scene, a changed ground map). */
  invalidate(): void {
    this.tab.fill(-1e6);
    this.sync();
    this.fresh = true;
  }

  /**
   * Let the bake see the scene's lights (call it when the scene gets one), though it draws none of their light: three
   * keys a program by how many lights there are, so with none the bake would need a second copy of every floor's shader,
   * which no warm-up compiles. why: code/2026-12-22-ground-programs
   */
  seeLights(scene: THREE.Scene): void {
    scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enable(BAKE_LAYER); });
  }

  private ensure(renderer: THREE.WebGLRenderer): void {
    const [dx, dz] = densityFor(renderer.getDrawingBufferSize(new THREE.Vector2()).y), D = CACHE_U.grBkD.value;
    if (this.rt && D.x === dx && D.y === dz) return;
    this.rt?.dispose();
    const w = NX * T * dx, h = 2 * NZ * T * dz;
    this.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, type: THREE.UnsignedByteType });
    D.set(dx, dz); CACHE_U.grBkSize.value.set(w, h);
    CACHE_U.grBkTex.value = this.rt.texture;
    this.invalidate();
  }

  /**
   * Bake what the view round (cx, cz) (scene u, the camera's target) needs and the cache lacks, nearest first. `quiet`
   * runs with the wind and the walkers held still while baking (the ground at rest); the host restores them.
   */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, cx: number, cz: number, viewH: number, quiet: () => () => void): void {
    this.baked = 0;
    CACHE_U.grBkOn.value = this.enabled ? 1 : 0;
    if (!this.enabled) return;
    this.ensure(renderer);
    // the view's ground (the target a third of the way down it, the far edge wider), and a tile round it
    const k = viewH / 30;
    const tx0 = Math.floor((cx - 31 * k) / T), tx1 = Math.floor((cx + 31 * k) / T);
    // (pulled far out the view needs more rows than there are: the far ones go, which fill the fewest pixels)
    const tz1 = Math.floor((cz + 17 * k) / T), tz0 = Math.max(Math.floor((cz - 29 * k) / T), tz1 - NZ + 1);
    const want: [number, number, number][] = [];
    for (let tz = tz0; tz <= tz1; tz++) for (let tx = tx0; tx <= Math.min(tx1, tx0 + NX - 1); tx++) {
      const s = this.slot(tx, tz);
      if (this.tab[s * 2] === tx && this.tab[s * 2 + 1] === tz) continue;
      want.push([tx, tz, ((tx + 0.5) * T - cx) ** 2 + ((tz + 0.5) * T - cz) ** 2]);
    }
    if (!want.length) { this.fresh = false; return; }
    want.sort((a, b) => a[2] - b[2]);
    const n = this.fresh ? want.length : Math.min(this.budget, want.length);
    this.fresh = false;
    // the bake: straight down onto each tile, into its slot, floors only, no shadow pass, no matrix updates
    const prevTarget = renderer.getRenderTarget(), autoClear = renderer.autoClear, shadow = renderer.shadowMap.autoUpdate;
    const bg = scene.background, mau = scene.matrixWorldAutoUpdate;
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    const restore = quiet();
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; scene.background = null; scene.matrixWorldAutoUpdate = false;
    renderer.setClearColor(0x000000, 0);
    const tpx = T * CACHE_U.grBkD.value.x, tpz = T * CACHE_U.grBkD.value.y, rt = this.rt!, auxY = NZ * tpz;
    rt.scissorTest = true;
    // (the floors' shaders sample the cache: bound while drawing into it, WebGL refuses every draw as a feedback loop)
    CACHE_U.grBkTex.value = null;
    for (let i = 0; i < n; i++) {
      const [tx, tz] = want[i], s = this.slot(tx, tz), sx = s % NX, sz = Math.floor(s / NX);
      this.cam.position.set((tx + 0.5) * T, 1000, (tz + 0.5) * T);
      this.cam.lookAt((tx + 0.5) * T, 0, (tz + 0.5) * T);
      this.cam.updateMatrixWorld();
      for (const [mode, y] of [[1, sz * tpz], [2, auxY + sz * tpz]] as const) {
        // (the target's own viewport, applied as it's bound: renderer.setViewport would move the canvas's)
        rt.viewport.set(sx * tpx, y, tpx, tpz); rt.scissor.set(sx * tpx, y, tpx, tpz);
        renderer.setRenderTarget(rt);
        renderer.clear(true, true, false);
        CACHE_U.grBkMode.value = mode;
        renderer.render(scene, this.cam);
      }
      this.tab[s * 2] = tx; this.tab[s * 2 + 1] = tz;
    }
    CACHE_U.grBkMode.value = 0;
    CACHE_U.grBkTex.value = rt.texture;
    rt.scissorTest = false;
    this.sync();
    this.baked = n;
    restore();
    renderer.setClearColor(cc, ca);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = autoClear; renderer.shadowMap.autoUpdate = shadow; scene.background = bg; scene.matrixWorldAutoUpdate = mau;
  }

  /** The table into its uniforms. */
  private sync(): void {
    const u = CACHE_U.grBkTab.value;
    for (let s = 0; s < NX * NZ; s++) u[s >> 2].setComponent(s & 3, tileNo(this.tab[s * 2], this.tab[s * 2 + 1]));
  }

  private slot(tx: number, tz: number): number { return (((tz % NZ) + NZ) % NZ) * NX + (((tx % NX) + NX) % NX); }

  dispose(): void { this.rt?.dispose(); this.rt = null; CACHE_U.grBkOn.value = 0; }
}
