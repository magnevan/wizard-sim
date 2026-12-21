/**
 * How the effects are drawn into a frame. The world renders into an HDR, multisampled target whose depth is kept as a
 * texture; the effects then draw into the same target, depth-tested against the world in hardware and softened near it
 * with that depth texture (no feedback loop: with multisampling, drawing goes to the target's renderbuffers and the
 * texture is the resolved copy). Last, three's OutputPass tone-maps the target to the screen with the renderer's own
 * tone mapping (the kit's ACES), so a flame's HDR core rolls off into white the way the sun's highlights do.
 *
 * A host (a lab, the 3D game view) owns the renderer, the world scene and the camera, and calls
 * `render()` once a frame instead of `renderer.render()`.
 */
import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { prof } from '../../profiler';
import { loadTiming } from '../../load-timing';
import { optOn } from '../../dev-options';

/** Uniforms every effect reads, shared by reference: the world's resolved depth, the target's size and the camera's range. */
export const FX_U = {
  uDepth: { value: null as THREE.Texture | null },
  uRes: { value: new THREE.Vector2(1, 1) },
  uNear: { value: 0.5 },
  uFar: { value: 500 },
};

/**
 * The haze pass: each pixel of the frame read from a little way off, by the offset (in pixels, xy) the distortion
 * meshes drew there; light bending round something hot.
 */
const HAZE = new THREE.ShaderMaterial({
  uniforms: { tColor: { value: null }, tOff: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'uniform sampler2D tColor, tOff; uniform vec2 uRes; varying vec2 vUv; void main() { vec2 o = clamp(texture2D(tOff, vUv).xy, -16.0, 16.0); gl_FragColor = texture2D(tColor, vUv + o / uRes); }',
  depthTest: false, depthWrite: false,
});

/**
 * The grade (experiment, off by default): after the tone map, in display values, x its strength (0: off, the
 * OutputPass alone), y saturation (1: as is), z a soft shoulder that rolls highlights off before white (0: none),
 * w how far light leans warm and shade cool (gWarm, gCool). Effects are left as they were: where the effects drew (a
 * mask of them alone, drawMask), the grade fades out, so spell colours stay exact. gDebug 1 shows that mask, 2 what the grade changed (x8).
 * gGreen: the lawn push. x how strongly hues between yellow-olive and green are turned toward green, y the most it turns
 * them (degrees), z their extra saturation (0.2: +20%). Warm hues (skin, wood, fire, stone) sit outside its band.
 * gSplit: where the warm/cool split turns (x shade end, y light end, by display luminance), and the greens split by light:
 * z degrees lit greens turn (negative: toward gold), w degrees shaded greens turn (positive: toward blue-green).
 * gTone: x contrast round y (1: as is), z shaded greens' extra saturation (negative: duller), w how far lit greens brighten and
 * shaded ones deepen (0: none; 0.35: +-17%). gLift: added to the darks. gLawn: x every green's value (1: as is; under 1 keeps
 * lit lawn from reading lime), y lit greens' extra saturation. gStoneCool, gStoneLift: the shade multiplier and lift that warm
 * hues (stone, sand, rose paving) take in place of gCool and gLift (x 0: off), so stone shade stays warm-neutral.
 */
export const GRADE = {
  gA: { value: new THREE.Vector4(0, 1, 0, 0) },
  gWarm: { value: new THREE.Vector3(1.04, 1.0, 0.93) },
  gCool: { value: new THREE.Vector3(0.94, 0.99, 1.08) },
  gGreen: { value: new THREE.Vector3(0, 0, 0) },
  gSplit: { value: new THREE.Vector4(0.2, 0.75, 0, 0) },
  gTone: { value: new THREE.Vector4(1, 0.5, 0, 0) },
  gLift: { value: new THREE.Vector3(0, 0, 0) },
  gLawn: { value: new THREE.Vector2(1, 0) },
  gStoneCool: { value: new THREE.Vector3(0, 0, 0) },
  gStoneLift: { value: new THREE.Vector3(0, 0, 0) },
  gDebug: { value: 0 },
};

/** Grade presets for `?grade=` (Tune › URL options › Colour grade): 0 off, 2 round 2 (greener lawns, cooler shade),
 * 3 golden (gold light, violet shade on cool hues while warm stone's shade stays grey-brown, lifted darks; made with
 * `?mood=golden` toward the Astra repaints). */
export function setGrade(preset: number): void {
  const g = GRADE;
  g.gSplit.value.set(0.2, 0.75, 0, 0); g.gTone.value.set(1, 0.5, 0, 0); g.gLift.value.set(0, 0, 0); g.gLawn.value.set(1, 0); g.gStoneCool.value.set(0, 0, 0); g.gStoneLift.value.set(0, 0, 0);
  if (preset <= 0) { g.gA.value.set(0, 1, 0, 0); g.gGreen.value.set(0, 0, 0); return; }
  if (preset > 2.5) {   // 3 golden, 4 golden strong (with ?mood=golden; why: code/2026-12-17-golden-grade)
    const strong = preset > 3.5;
    g.gA.value.set(1, 1, 0.15, 1);
    if (strong) { g.gWarm.value.set(1.08, 1.0, 0.84); g.gCool.value.set(0.92, 0.9, 1.17); }   // gold in the light, violet in the shade
    else { g.gWarm.value.set(1.07, 1.0, 0.85); g.gCool.value.set(0.93, 0.91, 1.15); }
    g.gGreen.value.set(0, 0, 0);
    // the lawn: the amber sun leaves lit grass olive, so lit greens turn back toward yellow-green and shaded ones toward blue-green
    // lit lawn reads lime from its brightness, not its hue, so every green is a little darker (gLawn)
    g.gSplit.value.set(0.18, 0.62, 8, strong ? 16 : 12);
    g.gTone.value.set(strong ? 0.88 : 0.9, 0.5, -0.05, strong ? 0.15 : 0);   // a little flatter, so the darks lift
    g.gLawn.value.set(strong ? 0.85 : 0.87, 0.05);
    if (strong) g.gLift.value.set(0.08, 0.055, 0.12); else g.gLift.value.set(0.07, 0.05, 0.11);   // and lift violet
    // warm stone in shade stays warm-neutral, as in the repaints, not lavender (why: code/2026-12-18-warm-stone-shade)
    g.gStoneCool.value.set(1.04, 0.96, 0.98); g.gStoneLift.value.set(0.085, 0.06, 0.065);   // (a grey-brown, not olive)
    return;
  }
  if (preset < 1.5) {   // round 1, as it was
    g.gA.value.set(1, 1.08, 0.12, 0.6); g.gWarm.value.set(1.04, 1.0, 0.93); g.gCool.value.set(0.94, 0.99, 1.08); g.gGreen.value.set(0, 0, 0); return;
  }
  g.gA.value.set(1, 1.04, 0.1, 0.85);
  g.gWarm.value.set(1.05, 1.0, 0.89);   // golden sun
  g.gCool.value.set(0.94, 0.93, 1.13);  // violet-blue shade
  g.gGreen.value.set(1, 9, 0.12);
}
const GRADE_MAT = new THREE.ShaderMaterial({
  uniforms: { tOut: { value: null }, tFin: { value: null }, tMask: { value: null }, ...GRADE },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tOut, tFin, tMask; uniform vec4 gA; uniform vec3 gWarm, gCool, gGreen, gLift; uniform vec4 gSplit, gTone; uniform vec2 gLawn; uniform vec3 gStoneCool, gStoneLift; uniform float gDebug; varying vec2 vUv;
    vec3 rgb2hsv(vec3 c) {
      vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
      vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
      vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
      float d = q.x - min(q.w, q.y);
      return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-6)), d / (q.x + 1e-6), q.x);
    }
    vec3 hsv2rgb(vec3 c) {
      vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
      return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
    }
    void main() {
      vec3 c = texture2D(tOut, vUv).rgb, fin = texture2D(tFin, vUv).rgb; vec4 m = texture2D(tMask, vUv);
      const vec3 Y = vec3(0.2126, 0.7152, 0.0722);
      // where the effects drew (their own picture on black, occluded by the world): by their brightest channel against
      // the frame's, so a faint blue or violet effect counts as much as a green one, and by their coverage
      float hi = max(max(m.r, m.g), m.b), fh = max(max(fin.r, fin.g), fin.b);
      float fx = max(smoothstep(0.004, 0.03, hi / (fh + 0.02)), smoothstep(0.02, 0.1, m.a));
      float l = dot(c, Y);
      vec3 g = max(mix(vec3(l), c, gA.y), 0.0);
      if (gGreen.x > 0.0) {
        // the lawn push: hues from olive (~50 deg) to green (~130 deg), weakest at the band's ends, need some colour to act
        vec3 h = rgb2hsv(min(g, 1.0)); float deg = h.x * 360.0;
        float band = smoothstep(42.0, 62.0, deg) * (1.0 - smoothstep(118.0, 140.0, deg)) * smoothstep(0.08, 0.22, h.y) * gGreen.x;
        h.x += band * gGreen.y * (1.0 - smoothstep(80.0, 112.0, deg)) / 360.0;   // olive turns, green stays green
        h.y = min(h.y * (1.0 + band * gGreen.z), 1.0);
        h.z *= 1.0 - 0.08 * band;   // deeper, not brighter: a lawn, not lime
        g = mix(g, hsv2rgb(h), step(0.001, band));
      }
      if (gSplit.z != 0.0 || gSplit.w != 0.0) {
        // greens split by light: lit lawn turns toward gold, shaded lawn toward blue-green (and duller by gTone.z)
        vec3 h = rgb2hsv(min(g, 1.0)); float deg = h.x * 360.0, lit = smoothstep(0.25, 0.6, l);
        float band = smoothstep(42.0, 62.0, deg) * (1.0 - smoothstep(150.0, 175.0, deg)) * smoothstep(0.08, 0.22, h.y);
        h.x = fract(h.x + band * mix(gSplit.w, gSplit.z, lit) / 360.0);
        h.y = min(h.y * (1.0 + band * (gTone.z * (1.0 - lit) + gLawn.y * lit)), 1.0);
        h.z *= (1.0 + gTone.w * band * (lit - 0.5)) * (1.0 + band * (gLawn.x - 1.0));
        g = mix(g, hsv2rgb(h), step(0.001, band));
      }
      vec3 cool = gCool, lift = gLift;
      if (gStoneCool.x > 0.0) {
        // warm hues (stone, sand, rose paving, and with them red cloth and skin): their shade keeps a warm-neutral cast instead of the violet one
        vec3 h = rgb2hsv(min(g, 1.0)); float deg = h.x * 360.0;
        float st = clamp(1.0 - smoothstep(45.0, 70.0, deg) + smoothstep(320.0, 340.0, deg), 0.0, 1.0) * smoothstep(0.04, 0.12, h.y);
        cool = mix(gCool, gStoneCool, st); lift = mix(gLift, gStoneLift, st);
      }
      g = mix(g, g * mix(cool, gWarm, smoothstep(gSplit.x, gSplit.y, l)), gA.w);
      float l2 = dot(g, Y);
      if (gTone.x != 1.0) g *= max(gTone.y + (l2 - gTone.y) * gTone.x, 0.0) / max(l2, 1e-4);
      g += lift * (1.0 - smoothstep(0.0, 0.5, dot(g, Y)));
      float k = 1.0 - gA.z; vec3 over = max(g - k, 0.0);
      g = min(g, vec3(k)) + over / (1.0 + over / max(gA.z, 1e-3));
      vec3 o = mix(c, mix(g, c, fx), gA.x);
      gl_FragColor = vec4(gDebug > 1.5 ? abs(o - c) * 8.0 : gDebug > 0.5 ? vec3(fx) : o, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
/** The world's depth into the grade's mask target, so the effects drawn there are hidden behind the world as on screen. */
const DEPTH_COPY = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'uniform sampler2D tDepth; varying vec2 vUv; void main() { gl_FragDepth = texture2D(tDepth, vUv).r; gl_FragColor = vec4(0.0); }',
  depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true, colorWrite: false,
});

/** The longest a warm-up holds the picture (ms). */
const WARM_CAP_MS = 15_000;
/** A warm-up moves on once no program has become ready for this long (ms): what's left compiles as it first draws. */
const WARM_STALL_MS = 2000;
/**
 * The effect groups warmed in the background after the screen goes (named as Spells3D adds them), first to last: what
 * a fight opens with, then the elements, the heaviest (arcane, earth) last. Groups not listed follow.
 * why: code/2026-12-20-deferred-effects
 */
const LAZY_ORDER = ['standins', 'windup', 'statuses', 'guards', 'infusion', 'wave', 'floor', 'spray', 'weapons', 'arcnova', 'arcwave', 'field', 'lightning', 'life', 'water', 'spray.water', 'steam', 'steamcloud', 'cold', 'spray.cold', 'fog', 'ice', 'ice.ring', 'ice.bodies', 'spray.steam', 'sigil', 'earth', 'arcane'];
/** The background warm-up takes one group at a time, with this pause (ms) between two. */
const LAZY_PAUSE_MS = 250;
/** How often (ms) and how long (ms) the background warm-up waits for a group's programs: a cold cache takes about a minute for the heavy ones. */
const LAZY_ASK_MS = 250, LAZY_CAP_MS = 180_000;
/** Programs the last warm-up moved on from, still not ready (FxStage.warm's jobs add to it). */
let skipped = 0;

/**
 * Compile a scene's shaders and resolve when every program reports ready, when none has for WARM_STALL_MS, or at
 * WARM_CAP_MS. three's compileAsync asks every 10 ms with no end, and a program nothing draws yet may never report:
 * each ask is a round trip to the GPU process (about 290 a second, measured in the district, until something else
 * finishes those programs). Such programs only finish when drawn (with Chrome's shader cache warm, the settle frames
 * and the rehearsal do it in about a second; left to report, they took 80 s), so waiting on them is waste.
 * why: code/2026-12-16-frame-cost-by-map-size, code/2026-12-20-warm-stall
 */
function compiled(renderer: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera): Promise<void> {
  const waiting = renderer.compile(scene, cam) as unknown as Set<THREE.Material>, t0 = performance.now();
  let progress = t0, left = waiting.size;
  return new Promise((ok) => {
    const ask = () => {
      for (const m of waiting) {
        const p = (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram;
        if (!p || p.isReady()) waiting.delete(m);
      }
      const now = performance.now();
      if (waiting.size < left) { left = waiting.size; progress = now; }
      if (waiting.size && (now - t0 > WARM_CAP_MS || now - progress > WARM_STALL_MS)) { skipped += waiting.size; ok(); return; }
      if (!waiting.size) ok(); else setTimeout(ask, 10);
    };
    ask();
  });
}

export class FxStage {
  /**
   * Distortion: meshes here draw a screen offset in pixels (rg, added together; b only keeps a fragment from being
   * discarded), and the frame is bent by it before the tone map. Drawn with the effects' camera, depth-faded like them.
   */
  readonly distort = new THREE.Scene();
  private rtOff: THREE.WebGLRenderTarget | null = null;
  private rtBent: THREE.WebGLRenderTarget | null = null;
  private quad = new FullScreenQuad(HAZE);
  /** The effects: particle batches and ground decals go here, never in the world scene. */
  readonly scene = new THREE.Scene();
  private rt: THREE.WebGLRenderTarget | null = null;
  /** MSAA samples on the world's picture (0, 2 or 4; the game's Edge smoothing setting). */
  samples = 4;
  /** Skip the effects' pass, their grade mask and the haze (the F7 panel's cost switches: cost-switches.ts). */
  noEffects = false;
  /** The picture's size against the canvas's pixels: below 1 draws into a smaller target, scaled up on output (the help preview). */
  resolution = 1;
  /** Scale the picture up by the nearest pixel, not smoothly: a picture made to match pixel art. Read when the target is made. */
  pixelated = false;
  private out = new OutputPass();
  /** The grade's targets: the effects alone on black (the mask), and the tone-mapped frame. Made while grading, freed when it stops. */
  private rtMask: THREE.WebGLRenderTarget | null = null;
  private rtOut: THREE.WebGLRenderTarget | null = null;
  private gradeQuad = new FullScreenQuad(GRADE_MAT);
  private depthQuad = new FullScreenQuad(DEPTH_COPY);
  /** The last picture drawn, for present(). */
  private last: THREE.WebGLRenderTarget | null = null;
  /** Shaders to compile at the next render (the first one, and after rewarm()). */
  private pending = true;
  /** Whether the effects' shaders wait until after the loading screen (the `deferfx` option; only with `hold`). */
  private get deferred(): boolean { return this.hold && optOn('deferfx'); }
  /** The groups still to warm in the background, once the screen has gone (null: not listed yet). */
  private lazy: THREE.Object3D[] | null = null;
  private lazyBusy = false;
  private lazyNext = 0;
  private lazyStarted = 0;
  /** Groups warmed in the background so far, and the worst single stall one caused (ms), for the load's console line. */
  private lazyDone = 0;
  private lazyWorst = 0;
  private lazySkipped = 0;
  private tinyFx: THREE.WebGLRenderTarget | null = null;
  private tinyOff: THREE.WebGLRenderTarget | null = null;
  /** The compile under way, while `hold` keeps the picture back. */
  private warming: Promise<void> | null = null;
  /**
   * Hold the picture while shaders compile: at the next render the world's and the effects' shaders start compiling
   * (asynchronously where the GPU allows) and nothing is drawn until they're done, so the first frames and casts
   * don't hitch (the game's loading screen covers the wait: `busy`). Off (labs, shots, the bench), the effects'
   * shaders compile on the first frame without waiting and the world's as it draws.
   */
  hold = false;   // why: code/2026-12-03-loading-screen

  /**
   * Frames still to draw behind the screen after a warm-up: what compileAsync doesn't reach (the shadow map's depth
   * programs, the passes after the effects) compiles as they draw.
   */
  private settle = 0;
  /** When those frames began (performance.now), for the load's timing. */
  private settleAt = 0;

  /** Shaders are compiling and the picture is held back, or the first frames after are drawing (only with `hold`). */
  get busy(): boolean { return this.hold && (this.pending || this.warming !== null || this.settle > 0); }

  /** Compile again at the next render: a new scene brought its own materials. */
  rewarm(): void { this.pending = true; }

  /**
   * Compile shaders now, with the effects' own target bound so the programs match the ones drawn later: the world's
   * (`world`, as drawn), and every effect's, hidden ones too, instead of each one the first time it shows.
   */
  private warm(renderer: THREE.WebGLRenderer, camera: THREE.Camera, world?: THREE.Scene, worldCam?: THREE.Camera): Promise<void> {
    const jobs: Promise<unknown>[] = [];
    const compile = (scene: THREE.Scene, cam: THREE.Camera) => {
      try { jobs.push(compiled(renderer, scene, cam)); } catch { /* a failed warm-up only costs the hitch */ }
    };
    if (world && worldCam) compile(world, worldCam);
    for (const scene of this.deferred ? [] : [this.scene, this.distort]) {
      const hidden: THREE.Object3D[] = [];
      scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
      compile(scene, camera);
      for (const o of hidden) o.visible = false;
      // and upload their textures (sprite sheets, noise), which three otherwise does at their first draw
      scene.traverse((o) => {
        for (const m of [o as THREE.Mesh].flatMap((x) => x.material ?? [])) {
          for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) if ((u.value as THREE.Texture)?.isTexture) renderer.initTexture(u.value as THREE.Texture);
          const map = (m as THREE.MeshBasicMaterial).map;
          if (map) renderer.initTexture(map);
        }
      });
    }
    this.warmGrade(renderer);
    // a program that never reports ready (a lost context) mustn't hold the picture for good: past this, draw anyway
    const cap = new Promise<void>((ok) => setTimeout(ok, WARM_CAP_MS));
    return Promise.race([Promise.all(jobs).then(() => {}), cap]);
  }
  /**
   * Warm the next effect group in the background: compile its programs (asynchronously, so the game keeps drawing),
   * and once every one reports ready, draw it once into a tiny target with its hidden parts shown and never culled
   * (uploads its textures; the programs are linked, so the draw is cheap). A draw before that would block the frame
   * until the program links, a minute for the heavy ones on a cold cache, so a group that never reports is left to
   * its first real draw. One group at a time, with a pause.
   */
  private lazyWarm(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    if (!this.lazy) {
      const rank = (o: THREE.Object3D) => { const i = LAZY_ORDER.indexOf(o.name); return i < 0 ? LAZY_ORDER.length : i; };
      this.lazy = [...this.scene.children, ...this.distort.children].sort((a, b) => rank(a) - rank(b));
      this.lazyStarted = performance.now();
    }
    if (this.lazyBusy || performance.now() < this.lazyNext) return;
    const g = this.lazy.shift();
    if (!g) return;
    const scene = g.parent as THREE.Scene, isFx = scene === this.scene;
    this.lazyBusy = true;
    // only this group drawn: the others hidden, its own hidden parts shown and never culled (the draw's)
    const only = (): (() => void) => {
      const back: (() => void)[] = [];
      for (const c of scene.children) { const v = c.visible; c.visible = c === g; back.push(() => { c.visible = v; }); }
      g.traverse((o) => {
        if (!o.visible) { o.visible = true; back.push(() => { o.visible = false; }); }
        if (o.frustumCulled) { o.frustumCulled = false; back.push(() => { o.frustumCulled = true; }); }
      });
      return () => { for (const b of back) b(); };
    };
    const target = isFx ? (this.tinyFx ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4) })) : (this.tinyOff ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    let waiting: Set<THREE.Material>;
    const keep0 = renderer.getRenderTarget();
    renderer.setRenderTarget(target);   // the programs' keys follow the target they will draw into
    try { waiting = renderer.compile(g, camera, scene) as unknown as Set<THREE.Material>; } catch { waiting = new Set(); } finally { renderer.setRenderTarget(keep0); }
    const t0 = performance.now();
    const ask = () => {
      for (const m of waiting) {
        const p = (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram;
        if (!p || p.isReady()) waiting.delete(m);
      }
      const now = performance.now();
      if (waiting.size && now - t0 < LAZY_CAP_MS) { setTimeout(ask, LAZY_ASK_MS); return; }
      if (waiting.size) { this.lazyBusy = false; this.lazyNext = now + LAZY_PAUSE_MS; this.lazySkipped++; this.lazyFinished(); return; }
      this.drawWarm = () => {
        const keep = renderer.getRenderTarget(), t1 = performance.now(), un = only();
        try { renderer.setRenderTarget(target); renderer.render(scene, camera); } finally { un(); renderer.setRenderTarget(keep); }
        this.lazyWorst = Math.max(this.lazyWorst, performance.now() - t1);
        this.lazyDone++; this.lazyBusy = false; this.lazyNext = performance.now() + LAZY_PAUSE_MS;
        this.lazyFinished();
      };
    };
    ask();
  }
  private lazyFinished(): void {
    if (this.lazy!.length) return;
    console.log(`[load] effects warmed in the background: ${this.lazyDone} groups in ${Math.round(performance.now() - this.lazyStarted)} ms (${this.lazySkipped} never ready), the longest single draw ${Math.round(this.lazyWorst)} ms`);
  }
  /** The warm draw a group's compile has readied, for the next frame to run. */
  private drawWarm: (() => void) | null = null;
  /** Groups the background warm-up has still to do (0 once it's done, and while it hasn't begun). */
  get lazyLeft(): number { return (this.lazy?.length ?? 0) + (this.lazyBusy ? 1 : 0); }
  /** Draw calls and triangles of the effects alone in the last frame (renderer.info, for the lab's stats). */
  readonly stats = { calls: 0, triangles: 0 };

  /**
   * The world and its effects, tone-mapped to the screen. `box` (CSS px from the canvas's bottom left, as
   * renderer.setViewport takes it) draws into that part of the canvas only, leaving the rest as it was (a lab's film
   * strip); the camera's aspect should match it. `fxCamera` draws the effects when their space is the world's moved
   * (the game view: effects in sim space, the kit scene offset by the room's toScene); it must share `camera`'s lens.
   */
  render(renderer: THREE.WebGLRenderer, world: THREE.Scene, camera: THREE.PerspectiveCamera, box?: { x: number; y: number; w: number; h: number }, fxCamera: THREE.Camera = camera): void {
    const pr = renderer.getPixelRatio() * this.resolution;
    const size = box ? new THREE.Vector2(Math.max(1, Math.round(box.w * pr)), Math.max(1, Math.round(box.h * pr))) : renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(this.resolution).round();
    const mag = this.pixelated ? THREE.NearestFilter : THREE.LinearFilter;
    if (!this.rt || this.rt.width !== size.x || this.rt.height !== size.y || this.rt.samples !== this.samples || this.rt.texture.magFilter !== mag) {
      this.rt?.dispose();
      this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: this.samples, magFilter: mag, depthTexture: new THREE.DepthTexture(size.x, size.y) });
    }
    FX_U.uDepth.value = this.rt.depthTexture; FX_U.uRes.value.copy(size); FX_U.uNear.value = camera.near; FX_U.uFar.value = camera.far;
    if (this.hold && this.pending) {
      this.pending = false;
      renderer.setRenderTarget(this.rt);
      const started = performance.now();
      skipped = 0;
      const job = this.warm(renderer, fxCamera, world, camera).finally(() => {
        if (this.warming !== job) return;
        this.warming = null; this.settle = 2; this.settleAt = performance.now();
        loadTiming.add('shaders', this.settleAt - started, `${renderer.info.programs?.length ?? 0} programs, ${skipped} not ready when it moved on`);
      });
      this.warming = job;
      renderer.setRenderTarget(null);
    }
    // the canvas keeps the last frame drawn (or the page's background) meanwhile
    if (this.hold && this.warming) return;
    if (this.deferred && !this.busy) { const d = this.drawWarm; if (d) { this.drawWarm = null; d(); } else this.lazyWarm(renderer, fxCamera); }
    const auto = renderer.autoClear;
    renderer.setRenderTarget(this.rt);
    // the world pass, split for the profiler (F7): the scene's matrices first (three would do it inside render), then the
    // colour pass, out of which the sun's shadow map is timed on its own (timeShadows)
    prof.begin('world');
    if (prof.on) {
      timeShadows(renderer);
      prof.begin('matrices'); world.updateMatrixWorld(); prof.end();
    }
    const autoM = world.matrixWorldAutoUpdate;
    if (prof.on) world.matrixWorldAutoUpdate = false;
    prof.begin('colour pass'); prof.gpuBegin('colour pass');
    try {
      renderer.clear();
      renderer.render(world, camera);
    } finally { world.matrixWorldAutoUpdate = autoM; }
    prof.gpuEnd(); prof.end();
    prof.end();
    renderer.autoClear = false;
    const c0 = renderer.info.autoReset ? 0 : renderer.info.render.calls, t0 = renderer.info.autoReset ? 0 : renderer.info.render.triangles;
    if (this.pending) { this.pending = false; void this.warm(renderer, fxCamera); }
    const fx = !this.noEffects;
    if (fx) {
      prof.begin('effects'); prof.gpuBegin('effects');
      // three copies the target's depth into the texture after each render; the effects' is left out when none of them
      // writes depth, since the texture then already holds the same world. why: code/2026-12-18-rock-after-ground
      this.rt.resolveDepthBuffer = writesDepth(this.scene);
      try {
        renderer.render(this.scene, fxCamera);   // with autoReset (the default) the counters now hold the effects alone
      } finally { this.rt.resolveDepthBuffer = true; }
      prof.gpuEnd(); prof.end();
    }
    this.stats.calls = renderer.info.render.calls - c0; this.stats.triangles = renderer.info.render.triangles - t0;
    if (fx && GRADE.gA.value.x > 0) this.drawMask(renderer, size, mag, fxCamera);
    else this.freeGrade();
    let src = this.rt;
    if (fx && this.distort.children.some((c) => c.visible && c.children.some((m) => m.visible))) {
      prof.begin('haze'); prof.gpuBegin('haze');
      if (!this.rtOff || this.rtOff.width !== size.x || this.rtOff.height !== size.y || this.rtBent!.texture.magFilter !== mag) {
        this.rtOff?.dispose(); this.rtBent?.dispose();
        this.rtOff = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
        this.rtBent = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: mag });
      }
      const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
      renderer.setRenderTarget(this.rtOff); renderer.setClearColor(0x000000, 0); renderer.clear();
      renderer.render(this.distort, fxCamera);
      renderer.setClearColor(cc, ca);
      HAZE.uniforms.tColor.value = this.rt.texture; HAZE.uniforms.tOff.value = this.rtOff.texture; HAZE.uniforms.uRes.value.copy(size);
      renderer.setRenderTarget(this.rtBent); this.quad.render(renderer);
      src = this.rtBent!;
      prof.gpuEnd(); prof.end();
    }
    renderer.autoClear = auto;
    this.last = src;
    this.output(renderer, src, box);
    if (this.settle > 0 && --this.settle === 0) loadTiming.add('settle', performance.now() - this.settleAt);
  }

  /**
   * The grade's mask: the effects again, alone on black, hidden behind the world by its depth. Drawn once the frame's
   * target is done with (leaving it resolves it), never by copying out of it mid-frame and drawing on: three discards a
   * multisampled target's colour when it resolves, so a target drawn into after a resolve is undefined on tiled GPUs
   * (why: code/2026-12-17-grade-mask-after-the-frame)
   */
  private drawMask(renderer: THREE.WebGLRenderer, size: THREE.Vector2, mag: THREE.MagnificationTextureFilter, fxCamera: THREE.Camera): void {
    if (!this.rtMask || this.rtMask.width !== size.x || this.rtMask.height !== size.y || this.rtMask.texture.magFilter !== mag) {
      this.freeGrade();
      this.rtMask = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, magFilter: mag, depthBuffer: true });
      this.rtOut = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, magFilter: mag, depthBuffer: false });
    }
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(this.rtMask); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false);
    renderer.setClearColor(cc, ca);
    DEPTH_COPY.uniforms.tDepth.value = this.rt!.depthTexture; this.depthQuad.render(renderer);
    renderer.render(this.scene, fxCamera);
  }

  /**
   * Compile the grade's passes (mask depth, tone map into a target, the grade to the screen) by drawing each once with
   * the scissor shut, so switching the grade on doesn't hitch. Leaves the bound target and scissor as they were.
   */
  private warmGrade(renderer: THREE.WebGLRenderer): void {
    const keep = renderer.getRenderTarget(), sc = renderer.getScissor(new THREE.Vector4()), st = renderer.getScissorTest();
    const mask = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true }), out = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    for (const t of [mask, out]) { t.scissor.set(0, 0, 0, 0); t.scissorTest = true; }
    try {
      renderer.setRenderTarget(mask); this.depthQuad.render(renderer);
      this.out.render(renderer, out, mask, 0, false);
      renderer.setRenderTarget(null); renderer.setScissor(0, 0, 0, 0); renderer.setScissorTest(true);
      GRADE_MAT.uniforms.tOut.value = out.texture; GRADE_MAT.uniforms.tFin.value = mask.texture; GRADE_MAT.uniforms.tMask.value = mask.texture;
      this.gradeQuad.render(renderer);
    } catch { /* a failed warm-up only costs the hitch */ } finally {
      renderer.setScissor(sc); renderer.setScissorTest(st); renderer.setRenderTarget(keep);
      mask.dispose(); out.dispose();
    }
  }

  /** Free the grade's targets (the grade is off). */
  private freeGrade(): void { this.rtMask?.dispose(); this.rtOut?.dispose(); this.rtMask = this.rtOut = null; }

  /** The last picture again, tone-mapped into `box` (or the whole canvas), without drawing the world or the effects. */
  present(renderer: THREE.WebGLRenderer, box?: { x: number; y: number; w: number; h: number }): void {
    if (this.last) this.output(renderer, this.last, box);
  }

  private output(renderer: THREE.WebGLRenderer, src: THREE.WebGLRenderTarget, box?: { x: number; y: number; w: number; h: number }): void {
    const grading = GRADE.gA.value.x > 0 && this.rtOut && this.rtMask && this.rtOut.width === src.width && this.rtOut.height === src.height;
    if (grading) this.out.render(renderer, this.rtOut!, src, 0, false);
    renderer.setRenderTarget(null);
    if (box) { renderer.setViewport(box.x, box.y, box.w, box.h); renderer.setScissor(box.x, box.y, box.w, box.h); renderer.setScissorTest(true); }
    prof.begin('output'); prof.gpuBegin('output');
    if (grading) {
      GRADE_MAT.uniforms.tOut.value = this.rtOut!.texture; GRADE_MAT.uniforms.tFin.value = src.texture; GRADE_MAT.uniforms.tMask.value = this.rtMask!.texture;
      this.gradeQuad.render(renderer);
    } else this.out.render(renderer, null as unknown as THREE.WebGLRenderTarget, src, 0, false);
    prof.gpuEnd(); prof.end();
    if (box) { const s = renderer.getSize(new THREE.Vector2()); renderer.setViewport(0, 0, s.x, s.y); renderer.setScissorTest(false); }
  }

  dispose(): void { this.last = null; this.rt?.dispose(); this.rtOff?.dispose(); this.rtBent?.dispose(); this.tinyFx?.dispose(); this.tinyOff?.dispose(); this.quad.dispose(); this.out.dispose(); this.freeGrade(); this.gradeQuad.dispose(); this.depthQuad.dispose(); }
}

/** Whether anything shown under `o` draws into the depth buffer (an ice spike, a frost missile). */
export function writesDepth(o: THREE.Object3D): boolean {
  if (!o.visible) return false;
  const m = o as THREE.Mesh & { count?: number };
  if (m.material && m.count !== 0 && m.geometry?.drawRange.count !== 0 && [m.material].flat().some((x) => x.visible && x.depthWrite)) return true;
  return o.children.some(writesDepth);
}

const shadowTimed = new WeakSet<THREE.WebGLRenderer>();
/**
 * Time the renderer's shadow map as its own profiler row ('shadow map', beside 'colour pass'), CPU and GPU. three draws
 * it inside renderer.render, through the public shadowMap.render, so that method is wrapped once per renderer; with the
 * profiler off the wrapper only passes the call on.
 */
function timeShadows(renderer: THREE.WebGLRenderer): void {
  if (shadowTimed.has(renderer)) return;
  shadowTimed.add(renderer);
  const sm = renderer.shadowMap, inner = sm.render.bind(sm);
  sm.render = (lights, scene, camera) => {
    if (!prof.on || !sm.enabled || !lights.length || (!sm.autoUpdate && !sm.needsUpdate)) return inner(lights, scene, camera);
    prof.aside('shadow map', () => inner(lights, scene, camera));
  };
}
