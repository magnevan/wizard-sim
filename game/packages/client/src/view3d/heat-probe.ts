/**
 * What the F8 heat map (heat-map.ts) asks the graphics card about the frame that stands on the screen, drawn again and again:
 *
 * - `time`: the card's milliseconds for one square of it (a timer query round the frame drawn with everything outside the square cut
 *   off), or for all of it, or for none of it (what a frame costs before its first pixel: the triangles, the full-screen copies).
 *   Kinds of thing can be left out of the drawing. The sun's shadow map is left as it is, since it has no place on the screen.
 *   While the card has less to do than the processor sending it off, such a clock runs through its idling too, and one square is far
 *   less work than a frame's worth of orders. So each timing follows some work of no use (`weigh`), and the frame lies ready when its turn comes.
 * - `paints`: how many times each pixel is painted, by everything or by one kind of thing.
 * - `owners`: which draw call painted each pixel last.
 * - `edges`: how many triangles' edges run through each pixel: the frame drawn once for its depth, a hair further off, and then again
 *   as lines. An edge where a leaf card is see-through isn't drawn, so cards count for less than they are.
 *
 * The last three are counted in a stencil buffer, so they need no shaders of their own (compiling a second set freezes the game for
 * seconds) and follow every moving, cut-out and see-through surface exactly. A pixel a shader throws away (the gaps in a leaf
 * card) costs time and isn't counted. why: code/2026-12-31-heat-map
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CATEGORY_LABEL, type Category } from '../census';
import { pixels, type Square } from '../heat-grid';
import { prof } from '../profiler';
import type { FxStage } from './fx/stage';

/** The view's frame drawn again as it stands (View3D.again). */
export interface ProbeView {
  readonly renderer: THREE.WebGLRenderer;
  again(draw: (stage: FxStage, world: THREE.Scene, cam: THREE.PerspectiveCamera, fxCam: THREE.PerspectiveCamera) => void): void;
}

/** One draw call of the frame. */
export interface Draw { kind: string; name: string; triangles: number; /** What lies behind it shows through. */ clear: boolean }

type TimerExt = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
type Mode = { is: 'count'; kind: string | null } | { is: 'owner'; byte: 0 | 1 } | { is: 'depth' } | { is: 'lines'; clear: boolean };

/** What a thing drawn is, in words a player would use. */
export function kindOf(o: THREE.Object3D, m: THREE.Material, stage: Pick<FxStage, 'scene' | 'distort' | 'through'>): string {
  const key = String(m.customProgramCacheKey?.() ?? '');
  if (key.startsWith('fall-') || ((m as THREE.ShaderMaterial).uniforms?.fRise && (m as THREE.ShaderMaterial).uniforms.fCol)) return 'waterfall';
  if (m.name === 'river') return 'river';
  let top: THREE.Object3D = o, cat: Category | undefined, name = o.name;
  for (let p: THREE.Object3D | null = o; p; p = p.parent) { top = p; cat ??= p.userData.cat as Category | undefined; name ||= p.name; }
  if (stage.through.includes(top as THREE.Scene)) return 'lake water';
  if (top === stage.scene || top === stage.distort) return name ? `effect ${name.split('.').slice(0, 2).join(' ')}` : 'spell effects';
  return CATEGORY_LABEL[cat ?? 'other'];
}

const BIT = new THREE.ShaderMaterial({
  uniforms: { v: { value: 1 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'uniform float v; void main() { gl_FragColor = vec4(v); }',
  depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  stencilWrite: true, stencilWriteMask: 0, stencilFunc: THREE.EqualStencilFunc,
});
/** Work of no use for the card, the same amount each time: what holds it while the frame behind it is sent off. */
const WEIGHT = new THREE.ShaderMaterial({
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'void main() { vec4 a = gl_FragCoord.xyxy * 0.01; for (int i = 0; i < 256; i++) a = fract(a.yzwx * a + 0.37); gl_FragColor = a; }',
  depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending,   // (added up, so that no card skips what the next one covers)
});
const WEIGHT_SIZE = 512;

/** A half float's bits as the whole number 0 to 255 they stand for. */
let whole: Uint8Array | null = null;

export class HeatProbe {
  /** Timer queries are there; without them a square is timed by waiting for the card, which is rougher. */
  readonly timers: boolean;
  /** Every draw call of the last `owners`, in order. */
  draws: Draw[] = [];
  private gl: WebGL2RenderingContext;
  private ext: TimerExt | null;
  /** How many times the useless work is drawn before each timing (weigh). */
  weight = 0;
  private scale: THREE.WebGLRenderTarget | null = null;
  private ballast = new FullScreenQuad(WEIGHT);
  private pool: WebGLQuery[] = [];
  private pending: { q: WebGLQuery; done: (ms: number) => void; bad?: boolean }[] = [];
  private leave: ReadonlySet<string> = new Set();
  private mode: Mode | null = null;
  private n = 0;
  private last: [THREE.Object3D, THREE.Material, unknown] | null = null;
  /** The card has just been waited on, whatever `pending` says. */
  private dry = false;
  private width = 1;
  private kinds = new Map<THREE.Object3D, Map<THREE.Material, string>>();
  private target: THREE.WebGLRenderTarget | null = null;
  private quad = new FullScreenQuad(BIT);
  private unhook: () => void;

  constructor(private view: ProbeView) {
    const R = view.renderer;
    this.gl = R.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
    this.timers = !!this.ext;
    let stage: FxStage | null = null;
    view.again((s) => { stage = s; this.width = s.size.width; });
    const inner = R.renderBufferDirect;
    const hook: typeof inner = (camera, scene, geometry, material, object, group) => {
      // (the shadow map draws with no scene; a full-screen pass is no thing in the picture)
      if (!(scene as THREE.Scene | null)?.isScene || (!this.mode && !this.leave.size) || (object as THREE.Mesh).geometry === undefined || !object.parent) return inner.call(R, camera, scene, geometry, material, object, group);
      let mine = this.kinds.get(object); if (!mine) this.kinds.set(object, (mine = new Map()));
      let kind = mine.get(material); if (!kind) mine.set(material, (kind = kindOf(object, material, stage!)));
      if (this.leave.has(kind)) return;
      const go = () => inner.call(R, camera, scene, geometry, material, object, group), mode = this.mode;
      if (!mode) { go(); return; }
      if (mode.is === 'depth') { behind(material, go); return; }
      if (mode.is === 'lines') {
        // (a see-through thing with two sides is drawn twice over, once a side, and lines have none; a depth-only draw is followed by its lit one)
        const again = this.last && this.last[0] === object && this.last[1] === material && this.last[2] === group;
        this.last = [object, material, group];
        if ((object as THREE.Mesh).isMesh && material.transparent === mode.clear && material.colorWrite && !again) lines(object as THREE.Mesh, geometry, material, go);
        return;
      }
      const { stencilWrite, stencilWriteMask, stencilFunc, stencilRef, stencilFuncMask, stencilFail, stencilZFail, stencilZPass } = material;
      const mark = mode.is === 'owner' || !mode.kind || mode.kind === kind;
      if (mode.is === 'owner' && !mode.byte) {
        let name = object.name; for (let p: THREE.Object3D | null = object.parent; p && !name; p = p.parent) name = p.name;
        this.draws.push({ kind, name: name || material.name, triangles: 0, clear: material.transparent });
      }
      const ref = mode.is !== 'owner' ? 0 : mode.byte ? (this.n + 1) >> 8 : (this.n + 1) & 255, t0 = R.info.render.triangles;
      this.n++;
      Object.assign(material, { stencilWrite: true, stencilWriteMask: 255, stencilFunc: THREE.AlwaysStencilFunc, stencilRef: ref, stencilFuncMask: 255, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: !mark ? THREE.KeepStencilOp : mode.is === 'owner' ? THREE.ReplaceStencilOp : THREE.IncrementStencilOp });
      try { go(); } finally { Object.assign(material, { stencilWrite, stencilWriteMask, stencilFunc, stencilRef, stencilFuncMask, stencilFail, stencilZFail, stencilZPass }); }
      if (mode.is === 'owner' && !mode.byte) this.draws[this.draws.length - 1].triangles = R.info.render.triangles - t0;
    };
    R.renderBufferDirect = hook;
    this.unhook = () => { if (R.renderBufferDirect === hook) R.renderBufferDirect = inner; };
  }

  /** The standing frame drawn once more with nothing of the profiler's round it (timer queries can't nest) and the shadow map left alone. */
  private draw(how: (stage: FxStage, world: THREE.Scene, cam: THREE.PerspectiveCamera, fxCam: THREE.PerspectiveCamera) => void): void {
    const { shadowMap } = this.view.renderer, auto = shadowMap.autoUpdate;
    shadowMap.autoUpdate = false;
    try { prof.quietly(() => this.view.again(how)); } finally { shadowMap.autoUpdate = auto; }
  }

  /** The frame as the player sees it, onto the canvas. */
  show(): void { this.draw((s, world, cam, fxCam) => s.render(this.view.renderer, world, cam, undefined, fxCam)); }

  /**
   * Time the frame inside `square` ('all' of it, 'none' of it), without the kinds in `leave`; `done` gets the ms, now or some frames on
   * (`poll`). 'none' is one pixel and 'all' a pixel's column short: with something cut off, Direct3D smooths the whole picture's edges
   * into a copy first, and with nothing left to draw it skips that, so all three must have the same kind of cut to be compared.
   */
  time(square: Square | 'all' | 'none', done: (ms: number) => void, leave: ReadonlySet<string> = new Set()): void {
    const R = this.view.renderer, { gl, ext } = this;
    const box = square === 'all' ? { x: 0, y: 0, w: 1 - 1 / this.width, h: 1 } : square === 'none' ? { x: 0, y: 0, w: 0, h: 0 } : square;
    this.leave = leave;
    const run = () => this.draw((s, world, cam, fxCam) => { s.clip(R, box); try { s.render(R, world, cam, undefined, fxCam); } finally { s.clip(R, null); } });
    try {
      const q = ext && (this.pool.pop() ?? gl.createQuery());
      if (ext && q) {
        // (three of them on a card that has run dry, so that it stays behind from here on)
        this.load(this.pending.length && !this.dry ? this.weight : 3 * this.weight); this.dry = false;
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        try { run(); } finally { gl.endQuery(ext.TIME_ELAPSED_EXT); }
        this.pending.push({ q, done });
      } else {
        const px = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        wait(); const t0 = performance.now(); run(); wait(); done(performance.now() - t0);
      }
    } finally { this.leave = new Set(); }
  }

  /** Time the useless work alone, drawn `times` over. Only with `timers`. */
  weigh(times: number, done: (ms: number) => void): void {
    const { gl, ext } = this, q = ext && (this.pool.pop() ?? gl.createQuery());
    if (!ext || !q) { done(NaN); return; }
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    try { this.load(times); } finally { gl.endQuery(ext.TIME_ELAPSED_EXT); }
    this.pending.push({ q, done });
  }

  private load(times: number): void {
    if (!times) return;
    const R = this.view.renderer, keep = R.getRenderTarget();
    this.scale ??= new THREE.WebGLRenderTarget(WEIGHT_SIZE, WEIGHT_SIZE, { depthBuffer: false });
    prof.quietly(() => { R.setRenderTarget(this.scale); for (let i = 0; i < times; i++) this.ballast.render(R); R.setRenderTarget(keep); });
  }

  /** Timings asked for that the card hasn't answered. */
  get waiting(): number { return this.pending.length; }

  /** Hand out the timings that have landed. When the card's clock was disturbed, those and all still under way are thrown away (NaN). */
  poll(): void {
    const { gl, ext } = this;
    if (!ext || !this.pending.length) return;
    const landed: { q: WebGLQuery; done: (ms: number) => void; bad?: boolean; ms: number }[] = [];
    while (this.pending.length && gl.getQueryParameter(this.pending[0].q, gl.QUERY_RESULT_AVAILABLE)) { const p = this.pending.shift()!; landed.push({ ...p, ms: (gl.getQueryParameter(p.q, gl.QUERY_RESULT) as number) / 1e6 }); }
    // (asked after the results, and asking clears it)
    const bad = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
    if (bad) for (const p of this.pending) p.bad = true;
    for (const p of landed) { this.pool.push(p.q); p.done(bad || p.bad ? NaN : p.ms); }
  }

  /** How many times each pixel is painted (0 to 255), by everything or by one kind. Rows from the bottom up. */
  paints(kind: string | null = null): { width: number; height: number; n: Uint8Array } { return this.count({ is: 'count', kind }); }

  /** How many edges run through each pixel (0 to 255), of solid things or of see-through ones, whose layers add up. three keeps the lines' index of each geometry until the land goes. */
  edges(clear: boolean): { width: number; height: number; n: Uint8Array } { return this.count({ is: 'lines', clear }); }

  /** Which draw painted each pixel last: 0 for none, else its place in `draws` plus one. Rows from the bottom up. */
  owners(): { width: number; height: number; n: Uint16Array } {
    this.draws = [];
    const low = this.count({ is: 'owner', byte: 0 }), n = Uint16Array.from(low.n);
    if (this.draws.length > 255) { const high = this.count({ is: 'owner', byte: 1 }).n; for (let i = 0; i < n.length; i++) n[i] |= high[i] << 8; }
    return { ...low, n };
  }

  private count(mode: Mode): { width: number; height: number; n: Uint8Array } {
    const R = this.view.renderer, keep = R.getRenderTarget(), auto = R.autoClear, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha();
    let t!: THREE.WebGLRenderTarget;
    this.draw((stage, world, cam, fxCam) => {
      const { width, height } = stage.size;
      if (!this.target || this.target.width !== width || this.target.height !== height) {
        this.target?.dispose();
        this.target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true });
      }
      t = this.target; this.mode = mode.is === 'lines' ? { is: 'depth' } : mode; this.n = 0; this.last = null;
      const { autoClearColor, autoClearDepth, autoClearStencil } = R;
      try {
        stage.drawInto(R, t, world, cam, fxCam);
        // (a scene with a background clears by itself)
        if (mode.is === 'lines') { this.mode = mode; R.autoClearColor = R.autoClearDepth = R.autoClearStencil = false; stage.drawInto(R, t, world, cam, fxCam, true); }
      } finally { this.mode = null; Object.assign(R, { autoClearColor, autoClearDepth, autoClearStencil }); }
      // the stencil's eight bits, added up as numbers in the colour
      R.setRenderTarget(t); R.setClearColor(0x000000, 0); R.autoClear = false; R.clear(true, false, false);
      try { for (let b = 0; b < 8; b++) { BIT.uniforms.v.value = BIT.stencilRef = BIT.stencilFuncMask = 1 << b; this.quad.render(R); } }
      finally { R.autoClear = auto; R.setClearColor(cc, ca); }
    });
    if (!whole) { whole = new Uint8Array(65536); for (let i = 0; i < 256; i++) whole[THREE.DataUtils.toHalfFloat(i)] = i; }
    const px = new Uint16Array(t.width * t.height * 4), n = new Uint8Array(t.width * t.height);
    this.dry = true;
    R.readRenderTargetPixels(t, 0, 0, t.width, t.height, px);
    R.setRenderTarget(keep);
    for (let i = 0; i < n.length; i++) n[i] = whole[px[i * 4]];
    return { width: t.width, height: t.height, n };
  }

  /** Free the target and the queries, and let go of the renderer. Timings still under way are never handed out. */
  dispose(): void {
    this.unhook(); this.target?.dispose(); this.scale?.dispose(); this.quad.dispose(); this.ballast.dispose(); this.kinds.clear();
    for (const q of [...this.pool, ...this.pending.map((p) => p.q)]) this.gl.deleteQuery(q);
    this.pool = []; this.pending = [];
  }
}

/** Draw with the surface a hair further off, so that its own edges, drawn later, lie in front of it (also one that is pulled nearer in the game: lines aren't). */
function behind(m: THREE.Material, go: () => void): void {
  const { polygonOffset, polygonOffsetFactor, polygonOffsetUnits } = m;
  Object.assign(m, { polygonOffset: true, polygonOffsetFactor: (polygonOffset ? Math.max(0, polygonOffsetFactor) : 0) + 1, polygonOffsetUnits: (polygonOffset ? Math.max(0, polygonOffsetUnits) : 0) + 4 });
  try { go(); } finally { Object.assign(m, { polygonOffset, polygonOffsetFactor, polygonOffsetUnits }); }
}

/** Draw a mesh's triangles as lines, each adding one to the stencil. three looks at `wireframe` as it draws, so no program is made for it, but for flat-shaded see-through things with two sides. */
function lines(o: THREE.Mesh, geo: THREE.BufferGeometry, m: THREE.Material, go: () => void): void {
  const w = m as THREE.Material & { wireframe?: boolean }, { stencilWrite, stencilWriteMask, stencilFunc, stencilRef, stencilFuncMask, stencilFail, stencilZFail, stencilZPass, depthWrite, depthFunc } = m, was = w.wireframe;
  // (three doubles a plain mesh's range for the lines, two ends an edge, but not a batch's)
  const b = o as unknown as { isBatchedMesh?: boolean; _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array }, { _multiDrawStarts: starts, _multiDrawCounts: counts } = b;
  if (b.isBatchedMesh) { const k = 2 * lineBytes(geo) / (geo.index ? geo.index.array.BYTES_PER_ELEMENT : 1); b._multiDrawStarts = starts.map((x) => x * k); b._multiDrawCounts = counts.map((x) => x * 2); }
  Object.assign(m, { wireframe: true, depthWrite: false, depthFunc: depthFunc === THREE.EqualDepth ? THREE.LessEqualDepth : depthFunc, stencilWrite: true, stencilWriteMask: 255, stencilFunc: THREE.AlwaysStencilFunc, stencilRef: 0, stencilFuncMask: 255, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.IncrementStencilOp });
  try { go(); } finally {
    Object.assign(m, { depthWrite, depthFunc, stencilWrite, stencilWriteMask, stencilFunc, stencilRef, stencilFuncMask, stencilFail, stencilZFail, stencilZPass });
    if (was === undefined) delete w.wireframe; else w.wireframe = was;
    if (b.isBatchedMesh) { b._multiDrawStarts = starts; b._multiDrawCounts = counts; }
  }
}
/** Bytes of one number in the lines' index three makes of `geo` (WebGLGeometries' own rule). */
const lineBytes = (geo: THREE.BufferGeometry): number => (geo.attributes.position.count >= 65535 ? 4 : 2);

/** The mean of `n` in each square. */
export function perSquare(img: { width: number; height: number; n: ArrayLike<number> }, squares: readonly Square[]): number[] {
  return squares.map((s) => {
    const { x, y, w, h } = pixels(s, img.width, img.height);
    let sum = 0; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) sum += img.n[j * img.width + i];
    return sum / Math.max(1, w * h);
  });
}
