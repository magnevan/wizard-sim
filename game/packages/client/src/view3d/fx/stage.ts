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
import { pixels, type Square } from '../../heat-grid';
import { prof } from '../../profiler';
import { loadTiming } from '../../load-timing';
import { painted } from '../../slices';
import { programsReady, type Prog } from './shader-wait';

/** Uniforms every effect reads, shared by reference: the world's resolved depth, the target's size and the camera's range. */
export const FX_U = {
  uDepth: { value: null as THREE.Texture | null },
  uRes: { value: new THREE.Vector2(1, 1) },
  uNear: { value: 0.5 },
  uFar: { value: 500 },
  /** The world as it was just drawn, before any effect (its light, not yet tone-mapped), for looks made of the ground under them. */
  uScene: { value: null as THREE.Texture | null },
  /** 1 while the grade's mask is drawn: a look that is ground, not a spell's light, leaves itself out, so it is graded with the ground. */
  uGraded: { value: 0 },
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
 * hues (stone, sand, rose paving) take in place of gCool and gLift (x 0: off), so stone shade stays warm-neutral. gCut 1: the frame
 * is a cut-out over the page (premultiplied, on a canvas with alpha), graded by its own colours and as see-through as it was.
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
  gCut: { value: 0 },
};

/** Draw a cut-out frame (gCut) with a grade of its own, and give the page's grade back: another view may be setting itself up meanwhile. */
export function drawGraded(preset: number, draw: () => void): void {
  const all = Object.values(GRADE).map((u) => u.value), was = all.map((v) => (typeof v === 'number' ? v : v.toArray()));
  setGrade(preset); GRADE.gCut.value = 1;
  draw();
  all.forEach((v, i) => { if (typeof v !== 'number') v.fromArray(was[i] as number[]); }); GRADE.gCut.value = 0;
}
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
  uniforms: { tOut: { value: null }, tFin: { value: null }, tMask: { value: null }, gWeary: { value: 0 }, ...GRADE },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tOut, tFin, tMask; uniform vec4 gA; uniform vec3 gWarm, gCool, gGreen, gLift; uniform vec4 gSplit, gTone; uniform vec2 gLawn; uniform vec3 gStoneCool, gStoneLift; uniform float gDebug, gCut, gWeary; varying vec2 vUv;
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
    // the tired edges: how far out a place is, in ellipses as wide and high as the view, their middle a little over its middle
    vec3 weary(vec3 c) {
      float on = min(gWeary, 1.0), ex = clamp(gWeary - 1.0, 0.0, 1.0); vec2 q = vUv - vec2(0.5, 0.55);
      float grey = on * clamp((length(q / mix(vec2(0.68, 0.74), vec2(0.58, 0.62), ex)) - mix(0.34, 0.28, ex)) / mix(0.62, 0.64, ex), 0.0, 1.0);
      c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * mix(0.85, 0.8, ex), grey);
      float d = length(q / mix(vec2(0.66, 0.74), vec2(0.6, 0.66), ex)); vec3 at = mix(vec3(0.5, 0.84, 1.18), vec3(0.38, 0.76, 1.12), ex);
      float dark = mix(0.38, 0.4, ex) * clamp((d - at.x) / (at.y - at.x), 0.0, 1.0) + mix(0.3, 0.24, ex) * clamp((d - at.y) / (at.z - at.y), 0.0, 1.0);
      return mix(c, vec3(0.043, 0.024, 0.063), on * dark);
    }
    void main() {
      vec4 src = texture2D(tOut, vUv); float cut = mix(1.0, src.a, gCut);
      vec3 c = src.rgb / max(cut, 1e-3), fin = texture2D(tFin, vUv).rgb; vec4 m = texture2D(tMask, vUv);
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
      if (gTone.x != 1.0) {
        // (near black the gain is held and grey makes up the rest: a shaded roof with only a trace of blue in it came out bright blue)
        float want = max(gTone.y + (l2 - gTone.y) * gTone.x, 0.0), gain = min(want / max(l2, 1e-4), 2.5);
        g = g * gain + max(want - l2 * gain, 0.0);
      }
      g += lift * (1.0 - smoothstep(0.0, 0.5, dot(g, Y)));
      float k = 1.0 - gA.z; vec3 over = max(g - k, 0.0);
      g = min(g, vec3(k)) + over / (1.0 + over / max(gA.z, 1e-3));
      // a faint glow over a dark place: the place keeps the grade's lift under it, or the glow would have a dark rim. Not where
      // the effect itself makes the colour, nor under a dark one that covers (smoke). why: code/2026-12-23-faint-glow-keeps-the-lift
      float faint = (1.0 - smoothstep(0.06, 0.4, hi)) * smoothstep(0.3, 0.8, hi / max(m.a, 1e-5));
      vec3 o = mix(c, mix(g, mix(c, max(c, g), faint), fx), gA.x);
      if (gWeary > 0.0) o = weary(clamp(o, 0.0, 1.0));
      gl_FragColor = vec4(gDebug > 1.5 ? abs(o - c) * 8.0 : gDebug > 0.5 ? vec3(fx) : o, 1.0) * cut;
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

/** What one step of handing shaders over compiles: `objects` as drawn in `scene` (`alone`: not their children), with `textures` uploads theirs, and without those in `but`. */
interface Group { scene: THREE.Scene; camera: THREE.Camera; objects: readonly THREE.Object3D[]; alone?: boolean; textures?: boolean; but?: ReadonlySet<THREE.Object3D> }
/**
 * handOver: how many programs may be unfinished before it hands over more, how often it looks (ms), how many it asks at
 * a look, how long before it goes on anyway (ms); and how many new materials of the world go at once.
 */
const HAND_OUT = 24, HAND_MS = 25, HAND_ASK = 8, HAND_WAIT = 500, HAND_MATS = 4;

/** The program three last compiled for a material. */
const wornProgram = (renderer: THREE.WebGLRenderer, m: THREE.Material): unknown => (renderer.properties.get(m) as { currentProgram?: unknown }).currentProgram;

/** The pictures the programs of `mesh`, already made, read: its materials' own and those put into their shaders. */
export function picturesIn(renderer: THREE.WebGLRenderer, mesh: THREE.Mesh): THREE.Texture[] {
  return [mesh.material].flat().flatMap((m) => [...Object.values(m), ...Object.values((renderer.properties.get(m) as { uniforms?: Record<string, THREE.IUniform> }).uniforms ?? {}).map((u) => u?.value)])
    .filter((v): v is THREE.Texture => !!(v as THREE.Texture | null)?.isTexture && !(v as THREE.Texture).isRenderTargetTexture && !!(v as THREE.Texture).image);
}

/** The lights that shine in a scene now. */
export function lightsOf(scene: THREE.Object3D): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  scene.traverseVisible((o) => { if ((o as THREE.Light).isLight) out.push(o); });
  return out;
}

/** Upload the textures of what is under `root` (sprite sheets, noise), which three otherwise does at their first draw. */
function upload(renderer: THREE.WebGLRenderer, root: THREE.Object3D): void {
  try { root.traverse((o) => {
    for (const m of [o as THREE.Mesh].flatMap((x) => x.material ?? [])) {
      for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) if ((u.value as THREE.Texture)?.isTexture) renderer.initTexture(u.value as THREE.Texture);
      const map = (m as THREE.MeshBasicMaterial).map;
      if (map) renderer.initTexture(map);
    }
  }); } catch { /* it is uploaded at its first draw instead */ }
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
  /** The world's picture copied, only with `samples` 0 and while an effect reads it: the effects then draw into the very texture they would read. */
  private rtScene: THREE.WebGLRenderTarget | null = null;
  /** MSAA samples on the world's picture (0, 2 or 4; the game's Edge smoothing setting). */
  samples = 4;
  /** Skip the effects' pass, their grade mask and the haze (the F7 panel's cost switches: cost-switches.ts). */
  noEffects = false;
  /** The picture's size against the canvas's pixels: below 1 draws into a smaller target, scaled up on output (the help preview). */
  resolution = 1;
  /**
   * Keep the picture in 4 bytes a sample (11, 11 and 10 bits of float) in place of 8: half the memory for the graphics card to go
   * through at every blend and every smoothed edge. It has no alpha, so not for a picture that is cut out over the page.
   * why: code/2026-12-31-the-picture-in-small-floats
   */
  compact = false;
  private get kind(): { type: THREE.TextureDataType; format: THREE.PixelFormat } { return this.compact ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType, format: THREE.RGBAFormat }; }
  /** Scale the picture up by the nearest pixel, not smoothly: a picture made to match pixel art. Read when the target is made. */
  pixelated = false;
  /**
   * How worn out the wizard at this screen looks to be: 0 not at all, 1 tired, 2 exhausted (view3d/weary-look.ts). The edges of the
   * frame lose their colour and go dark, last of all in the grade's pass, over the effects too; the middle stays as it was.
   */
  weary = 0;
  private out = new OutputPass();
  /** The grade's targets: the effects alone on black (the mask), and the tone-mapped frame. Made while grading, freed when it stops. */
  private rtMask: THREE.WebGLRenderTarget | null = null;
  /** Whether the frame has effects in it, so whether the mask is this frame's; without, the grade reads NO_MASK. */
  private masked = false;
  private rtOut: THREE.WebGLRenderTarget | null = null;
  private gradeQuad = new FullScreenQuad(GRADE_MAT);
  private depthQuad = new FullScreenQuad(DEPTH_COPY);
  /** The last picture drawn, for present(). */
  private last: THREE.WebGLRenderTarget | null = null;
  /** Shaders to compile at the next render (the first one, and after rewarm()). */
  private pending = true;
  /** The compile under way, while `hold` keeps the picture back. */
  private warming: Promise<void> | null = null;
  /** Which warm-up is the latest: one before it stops waiting. */
  private turn = 0;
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

  /** Shaders are compiling and the picture is held back, or the first frames after are drawing (only with `hold`). */
  get busy(): boolean { return this.hold && (this.pending || this.warming !== null || this.settle > 0); }

  /** The next render starts a warm-up. */
  get due(): boolean { return this.hold && this.pending; }

  /** Nothing is drawn yet: the programs are about to compile, or compiling. Drawing with them now would wait on each in turn. */
  get holding(): boolean { return this.hold && (this.pending || this.warming !== null); }

  /** Stop handing over and waiting: another scene is about to load, whose own warm-up (rewarm) hands over what is left. */
  stopWarm(): void { this.turn++; this.first.clear(); }

  /** What the next warm-up leaves out: meshes of the world whose shaders are made in play (far-shaders.ts). */
  later: ReadonlySet<THREE.Object3D> = new Set();

  /** Compile again at the next render: a new scene brought its own materials. */
  rewarm(): void { this.pending = true; }

  /**
   * Compile the effects' shaders now, with their own target bound so the programs match the ones drawn later, hidden
   * ones too, instead of each one the first time it shows (without `hold`: a held stage's go by handOver).
   */
  private warm(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    this.warmGrade(renderer);   // (first: it draws, which waits for its programs and for every one queued before them)
    for (const scene of [this.scene, this.distort]) { this.compileInto(renderer, camera, scene, scene.children); upload(renderer, scene); }
  }

  /**
   * In place of a warm-up, without `hold`: compile only what wears a material that `wants` picks, the world's and the effects', and wait
   * for it with the page free. For a page that knows what it will draw (recording/stage.ts); the rest compiles if it ever shows.
   */
  async warmOnly(renderer: THREE.WebGLRenderer, world: THREE.Scene, camera: THREE.Camera, fxCamera: THREE.Camera, wants: (m: THREE.Material) => boolean, ready: (done: number, of: number) => void): Promise<void> {
    this.pending = false;
    this.warmGrade(renderer);
    for (const [scene, cam] of [[world, camera], [this.scene, fxCamera], [this.distort, fxCamera]] as const) {
      const worn: THREE.Object3D[] = [];
      scene.traverse((o) => { if ([(o as THREE.Mesh).material ?? []].flat().some(wants)) worn.push(o); });
      this.compileInto(renderer, cam, scene, worn, undefined, true);
      const alone = { traverse: (f: (o: THREE.Object3D) => void) => worn.forEach(f) } as unknown as THREE.Object3D;
      upload(renderer, alone);
    }
    await programsReady([...(renderer.info.programs ?? [])] as unknown as Prog[], { told: { count: ready, note: () => {} }, names: new Map(), current: () => true });
  }

  /** The effects' programs have been handed over ahead of the first warm-up (warmEarly), or are being. */
  private early = false;

  /**
   * Hand the effects' programs to the driver while a scene still loads, once a page: they don't depend on the scene,
   * and the driver compiles on cores of its own. The next warm-up ends this and hands over what is left.
   * why: code/2026-12-22-load-overlap
   */
  async warmEarly(renderer: THREE.WebGLRenderer, camera: THREE.Camera): Promise<void> {
    if (this.early || !this.hold) return;
    this.early = true;
    const turn = this.turn;
    this.warmGrade(renderer);
    await this.handOver(renderer, this.effectGroups(camera), () => turn === this.turn);
  }

  /** Hand over the programs of some of the world's meshes now, ahead of the warm-up: they must be lit as they will be drawn. */
  warmFirst(renderer: THREE.WebGLRenderer, camera: THREE.Camera, world: THREE.Scene, meshes: readonly THREE.Object3D[]): void {
    if (!this.hold) return;
    this.compileInto(renderer, camera, world, meshes);
    this.first.clear();
    for (const o of meshes) for (const m of [(o as THREE.Mesh).material ?? []].flat()) this.first.set(m, wornProgram(renderer, m));
  }
  /** What warmFirst compiled, until the warm-up after it has gone over the same materials. */
  private readonly first = new Map<THREE.Material, unknown>();
  /** How many of warmFirst's programs the last warm-up had to make again, for other lights or haze: 0, or that work was wasted (scripts/loading-check.mjs). */
  madeAgain = 0;

  /**
   * Hand over the programs one mesh of the world's scene is drawn with, in play (newcomers.ts), its shadow's too, and give them back. `lights` are all
   * that count in the scene (lightsOf): three would look for them over the whole map each time.
   */
  compileWorn(renderer: THREE.WebGLRenderer, camera: THREE.Camera, world: THREE.Scene, mesh: THREE.Mesh, lights: readonly THREE.Object3D[]): Prog[] {
    world.traverseVisible = (f) => lights.forEach(f);
    const { material: worn } = mesh, { fog } = world, out: Prog[] = [];
    const add = (m: THREE.Material) => {
      mesh.material = m;
      this.compileInto(renderer, camera, world, [mesh], undefined, true);
      const p = (renderer.properties.get(m) as { currentProgram?: Prog }).currentProgram;
      if (p) out.push(p);
    };
    try {
      for (const m of [worn].flat()) add(m);
      world.fog = null;   // (the shadow map is drawn outside the scene, which is part of a program's key)
      if (mesh.castShadow) for (const m of [worn].flat()) add(mesh.customDepthMaterial ?? this.shadowOf(m));
    } finally { mesh.material = worn; world.fog = fog; delete (world as Partial<THREE.Scene>).traverseVisible; }
    return out;
  }

  /** What three draws `m`'s shadow with (WebGLShadowMap getDepthMaterial): its own such material is out of reach, but one like it shares its programs. */
  private shadowOf(m: THREE.Material & { map?: THREE.Texture | null; alphaMap?: THREE.Texture | null }): THREE.Material {
    const d = this.shadowLike;
    d.side = m.shadowSide ?? (m.side === THREE.FrontSide ? THREE.BackSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.DoubleSide);
    d.map = m.map ?? null; d.alphaMap = m.alphaMap ?? null; d.alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest;
    return d;
  }
  private readonly shadowLike = new THREE.MeshDepthMaterial();

  /** Hand over the program of one effect's mesh in play (first-use.ts). */
  compileSoon(renderer: THREE.WebGLRenderer, camera: THREE.Camera, mesh: THREE.Object3D): void { this.compileInto(renderer, camera, this.scene, [mesh], undefined, true); }

  /** The effects, each effect's group on its own. */
  private effectGroups(camera: THREE.Camera): Group[] {
    return [this.scene, this.distort, ...this.through].flatMap((scene) => scene.children.map((o) => ({ scene, camera, objects: [o], textures: true })));
  }

  /** The world's meshes, a few new materials at a time, then the rest (the same materials on other shapes, most of whose programs are made by then). */
  private worldGroups(world: THREE.Scene, camera: THREE.Camera): Group[] {
    const seen = new Set<THREE.Material>(), firsts: THREE.Object3D[] = [], groups: Group[] = [];
    world.traverse((o) => {
      if (this.later.has(o)) return;
      const mats = [(o as THREE.Mesh).material ?? []].flat();
      if (mats.some((m) => !seen.has(m))) { firsts.push(o); for (const m of mats) seen.add(m); }
    });
    for (let i = 0; i < firsts.length; i += HAND_MATS) groups.push({ scene: world, camera, objects: firsts.slice(i, i + HAND_MATS), alone: true });
    return [...groups, { scene: world, camera, objects: world.children, but: this.later }];
  }

  /**
   * Hand groups' programs to the driver one after another with the page free in between, and never many unfinished at
   * once: the graphics process takes them in one by one, and whatever the page asks or draws meanwhile waits behind
   * all it was given. Stops when `go` says so. why: code/2026-12-22-load-overlap
   */
  private async handOver(renderer: THREE.WebGLRenderer, groups: Group[], go: () => boolean, says?: (done: number) => void): Promise<Map<unknown, string>> {
    const names = new Map<unknown, string>();
    let out: Prog[] = [];
    for (const [i, g] of groups.entries()) {
      const known = new Set(renderer.info.programs);
      this.compileInto(renderer, g.camera, g.scene, g.objects, names, g.alone, g.but);
      if (g.textures) for (const o of g.objects) upload(renderer, o);
      const made = (renderer.info.programs ?? []).filter((p) => !known.has(p)) as unknown as Prog[];
      if (!made.length) continue;
      out.push(...made);
      says?.(i);
      await painted();
      // (a few effects never say they are ready until drawn, so it goes on after a while; at once in a hidden tab, whose timers are slow)
      const until = performance.now() + HAND_WAIT;
      while (go() && out.length >= HAND_OUT && performance.now() < until && document.visibilityState !== 'hidden') {
        const asked = out.splice(0, HAND_ASK), unready = asked.filter((p) => p.program && !p.isReady());
        out.push(...unready);
        if (unready.length) await new Promise((ok) => setTimeout(ok, HAND_MS));
      }
      if (!go()) break;
    }
    return names;
  }

  /**
   * Start compiling what `objects` wear (with `alone`, not their children; without those in `but`) as drawn into a target in `scene`, whose
   * lights and haze count. three compiles a scene; this stands in for one with only these in it.
   */
  private compileInto(renderer: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene, objects: readonly THREE.Object3D[], names?: Map<unknown, string>, alone = false, but?: ReadonlySet<THREE.Object3D>): void {
    const some = { traverse: (f: (o: THREE.Object3D) => void) => { for (const o of objects) if (alone) f(o); else o.traverse(but ? (c) => { if (!but.has(c)) f(c); } : f); }, traverseVisible: () => {} } as unknown as THREE.Object3D;
    const keep = renderer.getRenderTarget();
    renderer.setRenderTarget(this.anyTarget);   // (a program for a target differs from one for the canvas)
    try {
      for (const m of renderer.compile(some, camera, scene) as unknown as Set<THREE.Material>) names?.set((renderer.properties.get(m) as { currentProgram?: unknown }).currentProgram, m.name || m.type);
    } catch { /* a failed warm-up only costs the hitch */ } finally { renderer.setRenderTarget(keep); }
  }
  private readonly anyTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });

  /** Pictures of their own that effects draw before the frame, each into a target of its own (water-stream.ts); `eye` is the camera they are seen with. */
  readonly before = new Set<(renderer: THREE.WebGLRenderer, eye: THREE.Camera) => void>();

  /**
   * Water that is looked through (lake-water.ts), in the world's space: scenes drawn on the world before the effects, one after another, each
   * reading the picture so far (FX_U.uScene) and the world's depth (FX_U.uDepth). why: code/2026-12-29-a-lake-looked-through
   */
  readonly through: THREE.Scene[] = [];
  private drawThrough(renderer: THREE.WebGLRenderer, camera: THREE.Camera, size: THREE.Vector2): void {
    if (!this.through.some((s) => s.children.length)) return;
    prof.begin('water'); prof.gpuBegin('water');
    this.rt!.resolveDepthBuffer = false;   // (none of it writes depth: the texture goes on holding the world's)
    try {
      for (const s of this.through) if (s.children.length) { FX_U.uScene.value = this.samples ? this.rt!.texture : this.copyScene(renderer, size); renderer.render(s, camera); }
    } finally { this.rt!.resolveDepthBuffer = true; }
    prof.gpuEnd(); prof.end();
  }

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
    if (!this.rt || this.rt.width !== size.x || this.rt.height !== size.y || this.rt.samples !== this.samples || this.rt.texture.type !== this.kind.type || this.rt.texture.magFilter !== mag) {
      this.rt?.dispose();
      this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { ...this.kind, samples: this.samples, magFilter: mag, depthTexture: new THREE.DepthTexture(size.x, size.y) });
    }
    FX_U.uDepth.value = this.rt.depthTexture; FX_U.uRes.value.copy(size); FX_U.uNear.value = camera.near; FX_U.uFar.value = camera.far;
    if (this.hold && this.pending) {
      this.pending = false;
      loadTiming.enter('shaders', 'handing them to the graphics driver');
      const told = loadTiming.mine(), turn = ++this.turn, current = () => turn === this.turn;
      this.warmGrade(renderer);   // (it draws: before more is queued)
      this.early = true;
      const groups = [...this.worldGroups(world, camera), ...this.effectGroups(fxCamera)];
      const job = this.handOver(renderer, groups, current, (i) => told.count(i, groups.length, 'groups', 'handing shaders to the graphics driver')).then((names) =>
        // (the list is whole only now)
        programsReady([...(renderer.info.programs ?? [])] as unknown as Prog[], { told, names, current }),
      ).then(async () => {
        if (this.warming !== job) return;
        this.madeAgain = [...this.first].filter(([m, p]) => wornProgram(renderer, m) !== p).length;
        this.first.clear();
        if (this.madeAgain) console.warn(`[load] ${this.madeAgain} floor shaders were compiled twice: a light or a haze joined the scene after them (fx/lights.ts)`);
        told.enter('ground', 'the ground in view');
        await painted();
      }).finally(() => {
        if (this.warming !== job) return;
        this.warming = null; this.settle = 2;
      });
      this.warming = job;
    }
    // the canvas keeps the last frame drawn (or the page's background) meanwhile
    if (this.hold && this.warming) return;
    if (this.before.size && !this.noEffects) {
      prof.begin('small pictures'); prof.gpuBegin('small pictures');
      for (const draw of this.before) draw(renderer, fxCamera);
      prof.gpuEnd(); prof.end();
    }
    const auto = renderer.autoClear;
    renderer.setRenderTarget(this.rt);
    // the world pass, split for the profiler (F7): the scene's matrices first (three would do it inside render), then the
    // colour pass, out of which the sun's shadow map is timed on its own (timeShadows)
    prof.begin('world');
    if (prof.timing) {
      timeShadows(renderer);
      prof.begin('matrices'); world.updateMatrixWorld(); prof.end();
    }
    const autoM = world.matrixWorldAutoUpdate;
    if (prof.timing) world.matrixWorldAutoUpdate = false;
    prof.begin('colour pass'); prof.gpuBegin('colour pass');
    try {
      renderer.clear();
      renderer.render(world, camera);
    } finally { world.matrixWorldAutoUpdate = autoM; }
    prof.gpuEnd(); prof.end();
    prof.end();
    renderer.autoClear = false;
    const c0 = renderer.info.autoReset ? 0 : renderer.info.render.calls, t0 = renderer.info.autoReset ? 0 : renderer.info.render.triangles;
    if (this.pending) { this.pending = false; this.warm(renderer, fxCamera); }
    this.drawThrough(renderer, camera, size);
    // (with nothing to draw the pass would still resolve every sample again. why: code/2026-12-31-no-effects-no-pass)
    const fx = !this.noEffects, drawn = fx && draws(this.scene); this.masked = drawn;
    if (drawn) {
      prof.begin('effects'); prof.gpuBegin('effects');
      // three copies the target's depth into the texture after each render; the effects' is left out when none of them
      // writes depth, since the texture then already holds the same world. why: code/2026-12-18-rock-after-ground
      this.rt.resolveDepthBuffer = writesDepth(this.scene);
      // (with samples the texture is the resolved copy, left alone until the effects are done: as the depth is)
      if (this.samples || !readsScene(this.scene)) { 
        FX_U.uScene.value = this.samples ? this.rt.texture : null;
        // (the water wants its copy again next frame)
        if (this.samples || !this.through.some((s) => s.children.length)) { this.rtScene?.dispose(); this.rtScene = null; }
      }
      else FX_U.uScene.value = this.copyScene(renderer, size);
      try {
        renderer.render(this.scene, fxCamera);   // with autoReset (the default) the counters now hold the effects alone
      } finally { this.rt.resolveDepthBuffer = true; }
      prof.gpuEnd(); prof.end();
    } else if (!this.through.some((s) => s.children.length)) { this.rtScene?.dispose(); this.rtScene = null; }
    this.stats.calls = drawn ? renderer.info.render.calls - c0 : 0; this.stats.triangles = drawn ? renderer.info.render.triangles - t0 : 0;
    if (fx && GRADE.gA.value.x > 0) { this.maskTarget(renderer, size, mag); if (drawn) this.drawMask(renderer, fxCamera); }
    else if (fx && this.weary > 0) { this.freeMask(); this.outTarget(size, mag); }   // (no grade to keep off the effects)
    else this.freeGrade();
    let src = this.rt;
    if (fx && this.distort.children.some((c) => c.visible && c.children.some((m) => m.visible))) {
      prof.begin('haze'); prof.gpuBegin('haze');
      if (!this.rtOff || this.rtOff.width !== size.x || this.rtOff.height !== size.y || this.rtBent!.texture.type !== this.kind.type || this.rtBent!.texture.magFilter !== mag) {
        this.rtOff?.dispose(); this.rtBent?.dispose();
        this.rtOff = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
        this.rtBent = new THREE.WebGLRenderTarget(size.x, size.y, { ...this.kind, depthBuffer: false, magFilter: mag });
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
    if (this.settle > 0 && --this.settle > 0) loadTiming.detail('frame 2 of 2');
  }

  private copyScene(renderer: THREE.WebGLRenderer, size: THREE.Vector2): THREE.Texture {
    if (this.rtScene?.width !== size.x || this.rtScene.height !== size.y || this.rtScene.texture.type !== this.kind.type) {
      this.rtScene?.dispose();
      this.rtScene = new THREE.WebGLRenderTarget(size.x, size.y, { ...this.kind, depthBuffer: false });
      renderer.initRenderTarget(this.rtScene);
    }
    renderer.copyTextureToTexture(this.rt!.texture, this.rtScene.texture);
    renderer.setRenderTarget(this.rt);
    return this.rtScene.texture;
  }

  /**
   * The grade's mask: the effects again, alone on black, hidden behind the world by its depth. Drawn once the frame's
   * target is done with (leaving it resolves it), never by copying out of it mid-frame and drawing on: three discards a
   * multisampled target's colour when it resolves, so a target drawn into after a resolve is undefined on tiled GPUs
   * (why: code/2026-12-17-grade-mask-after-the-frame)
   */
  private drawMask(renderer: THREE.WebGLRenderer, fxCamera: THREE.Camera): void {
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(this.rtMask); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false);
    renderer.setClearColor(cc, ca);
    DEPTH_COPY.uniforms.tDepth.value = this.rt!.depthTexture; this.depthQuad.render(renderer);
    FX_U.uGraded.value = 1;
    try { renderer.render(this.scene, fxCamera); } finally { FX_U.uGraded.value = 0; }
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

  /** The grade's targets at this size, the mask's made on the card at once, so the first effect doesn't wait for it. */
  private maskTarget(renderer: THREE.WebGLRenderer, size: THREE.Vector2, mag: THREE.MagnificationTextureFilter): void {
    if (!this.rtMask || this.rtMask.width !== size.x || this.rtMask.height !== size.y || this.rtMask.texture.magFilter !== mag) {
      this.freeMask();
      this.rtMask = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, magFilter: mag, depthBuffer: true });
      renderer.initRenderTarget(this.rtMask);
    }
    this.outTarget(size, mag);
  }

  /** The target of the tone-mapped frame, at this size. */
  private outTarget(size: THREE.Vector2, mag: THREE.MagnificationTextureFilter): void {
    if (this.rtOut && this.rtOut.width === size.x && this.rtOut.height === size.y && this.rtOut.texture.magFilter === mag) return;
    this.rtOut?.dispose();
    this.rtOut = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, magFilter: mag, depthBuffer: false });
  }

  private freeMask(): void { this.rtMask?.dispose(); this.rtMask = null; }
  /** Free the grade's targets (the grade is off). */
  private freeGrade(): void { this.freeMask(); this.rtOut?.dispose(); this.rtOut = null; }

  /** The last picture again, tone-mapped into `box` (or the whole canvas), without drawing the world or the effects. */
  present(renderer: THREE.WebGLRenderer, box?: { x: number; y: number; w: number; h: number }): void {
    if (this.last) this.output(renderer, this.last, box);
  }

  private output(renderer: THREE.WebGLRenderer, src: THREE.WebGLRenderTarget, box?: { x: number; y: number; w: number; h: number }): void {
    const graded = GRADE.gA.value.x > 0, grading = (graded || this.weary > 0) && this.rtOut && this.rtOut.width === src.width && this.rtOut.height === src.height;
    if (grading) this.out.render(renderer, this.rtOut!, src, 0, false);
    renderer.setRenderTarget(null);
    if (box) { renderer.setViewport(box.x, box.y, box.w, box.h); renderer.setScissor(box.x, box.y, box.w, box.h); renderer.setScissorTest(true); }
    prof.begin('output'); prof.gpuBegin('output');
    if (grading) {
      GRADE_MAT.uniforms.tOut.value = this.rtOut!.texture; GRADE_MAT.uniforms.tFin.value = src.texture; GRADE_MAT.uniforms.tMask.value = this.masked && this.rtMask ? this.rtMask.texture : NO_MASK;
      GRADE_MAT.uniforms.gWeary.value = this.weary;
      this.gradeQuad.render(renderer);
    } else this.out.render(renderer, null as unknown as THREE.WebGLRenderTarget, src, 0, false);
    prof.gpuEnd(); prof.end();
    if (box) { const s = renderer.getSize(new THREE.Vector2()); renderer.setViewport(0, 0, s.x, s.y); renderer.setScissorTest(false); }
  }

  /** The size of the picture last drawn (px). */
  get size(): { width: number; height: number } { return { width: this.rt?.width ?? 1, height: this.rt?.height ?? 1 }; }

  /**
   * Cut every pass of `render` off outside `box` (fractions of the picture from its bottom left; one pixel at least), or draw all of it again (null).
   * For the heat map (view3d/heat-probe.ts), after a whole frame: the targets it cuts are the ones that frame made.
   */
  clip(renderer: THREE.WebGLRenderer, box: Square | null): void {
    for (const t of [this.rt, this.rtMask, this.rtOut, this.rtOff, this.rtBent]) {
      if (!t) continue;
      const p = box ? pixels(box, t.width, t.height) : { x: 0, y: 0, w: t.width, h: t.height };
      t.scissor.set(p.x, p.y, Math.max(1, p.w), Math.max(1, p.h)); t.scissorTest = !!box;
    }
    const c = renderer.getDrawingBufferSize(new THREE.Vector2()), k = renderer.getPixelRatio(), p = box ? pixels(box, c.x, c.y) : { x: 0, y: 0, w: c.x, h: c.y };
    renderer.setScissor(p.x / k, p.y / k, Math.max(1, p.w) / k, Math.max(1, p.h) / k); renderer.setScissorTest(!!box);
  }

  /** The world, its water and the effects into `target`, cleared, as `render` draws them over the picture it last made (whose colours and depth the water and the effects read). */
  drawInto(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, world: THREE.Scene, camera: THREE.Camera, fxCamera: THREE.Camera, over = false): void {
    const auto = renderer.autoClear;
    renderer.setRenderTarget(target); if (!over) renderer.clear();
    renderer.autoClear = false;
    try {
      renderer.render(world, camera);
      for (const s of this.through) if (s.children.length) renderer.render(s, camera);
      if (!this.noEffects) renderer.render(this.scene, fxCamera);
    } finally { renderer.autoClear = auto; }
  }

  dispose(): void { this.last = null; this.turn++; this.anyTarget.dispose(); this.rt?.dispose(); this.rtScene?.dispose(); this.rtOff?.dispose(); this.rtBent?.dispose(); this.quad.dispose(); this.out.dispose(); this.freeGrade(); this.gradeQuad.dispose(); this.depthQuad.dispose(); }
}

/** A mask with no effect in it: what the grade reads in a frame without any. */
const NO_MASK = new THREE.DataTexture(new Uint8Array(4), 1, 1); NO_MASK.needsUpdate = true;

/** Whether anything shown under `o` has something to draw. */
export function draws(o: THREE.Object3D): boolean {
  if (!o.visible) return false;
  const m = o as THREE.Mesh & { count?: number };
  if (m.material && m.count !== 0 && m.geometry?.drawRange.count !== 0 && (m.geometry as THREE.InstancedBufferGeometry)?.instanceCount !== 0 && [m.material].flat().some((x) => x.visible)) return true;
  return o.children.some(draws);
}

/** Whether anything shown under `o` draws into the depth buffer (an ice spike, a frost missile). */
export function writesDepth(o: THREE.Object3D): boolean {
  if (!o.visible) return false;
  const m = o as THREE.Mesh & { count?: number };
  if (m.material && m.count !== 0 && m.geometry?.drawRange.count !== 0 && [m.material].flat().some((x) => x.visible && x.depthWrite)) return true;
  return o.children.some(writesDepth);
}

/** Whether anything that would be drawn reads the world's picture (FX_U.uScene). */
export function readsScene(o: THREE.Object3D): boolean {
  if (!o.visible) return false;
  const m = o as THREE.Mesh & { count?: number };
  if (m.material && m.count !== 0 && [m.material].flat().some((x) => x.visible && (x as THREE.ShaderMaterial).uniforms?.uScene === FX_U.uScene)) return true;
  return o.children.some(readsScene);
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
    if (!prof.timing || !sm.enabled || !lights.length || (!sm.autoUpdate && !sm.needsUpdate)) return inner(lights, scene, camera);
    prof.aside('shadow map', () => inner(lights, scene, camera));
  };
}
