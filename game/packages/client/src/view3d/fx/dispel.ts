/**
 * The dispel's throw and the ward it breaks (docs/reference/spell-concepts/arcane/dispel-ally-1.jpg: panel 1, with panel
 * 5's panes): cast on an ally, a spark of cut magenta crystal flies from the caster's hand to them; where it strikes, a
 * thin shell of light shows round whoever held magic, cracks running over it from the blow, and bursts. A broken ward's
 * glass goes with it: rune-marked panes flung off, tumbling. The shards, the lifted ring and the shed motes are
 * arcane-nova.ts's, which keeps the records and says when (sim EV.dispel). Drawn as a function of the record and the clock.
 * why: code/2026-12-22-dispel-boil-full
 */
import * as THREE from 'three';
import { DISPELLED, EL } from '@wizard-sim/sim';
import type { SpellLights } from './lights';
import { premulMaterial } from './particles';
import { QuadBatch, type RGB, type V3 } from './quad-batch';
import { palOf } from './standins';

/** The spark's speed (u/s) and the least and most it flies for (s): the sim's dispel is instant, so it never lags far behind. */
const FLY = { speed: 40, min: 0.1, max: 0.2 };
/** The shell: seconds it holds cracking before it bursts, and its fading after; its radius and middle over the floor (u). */
export const DISPEL_SHELL = { hold: 0.2, fade: 0.1, r: 1.25, y: 1.0 };
/** The panes: how many, how long they fly (s). */
const PANE = { n: 6, life: 0.85 };

/** Ticks the spark takes to fly d u. */
export const flightTicks = (d: number): number => Math.round(60 * Math.max(FLY.min, Math.min(FLY.max, d / FLY.speed)));

/** A dispel to draw: where it struck and when (s), who from, and what it found. */
export interface DispelHit { x: number; y: number; t0: number; cast: number; src: number; sx: number; sy: number; found: number; el: number; seed: number }

const MAGENTA: RGB = [0.8, 0.01, 0.5], HOT: RGB = [1.5, 0.35, 1.2], ICE: RGB = [0.16, 0.42, 0.95];

/** Which way a quad is shaded. */
const GEM = 0, TAIL = 1, RAYS = 2, PANE_K = 3, HALO = 4;
const SHADE = /* glsl */ `
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
void shade(vec2 p, float k, float seed, out float cover, out float light) {
  cover = 0.0; light = 0.0;
  if (k < ${GEM}.5) {
    // a cut crystal: a long diamond, its facets lit unevenly, a white edge
    float d = abs(p.x) + abs(p.y), in1 = 1.0 - smoothstep(0.94, 1.0, d);
    float facet = p.x * p.y > 0.0 ? 0.35 : 0.0, inner = 1.0 - smoothstep(0.3, 0.36, d);
    cover = in1;
    light = in1 * (smoothstep(0.74, 0.92, d) * 1.1 + facet + inner * 0.9);
  } else if (k < ${TAIL}.5) {
    // the streak behind it: bright at the head (x = 1), thinning away
    float u = p.x * 0.5 + 0.5, w = 0.12 + 0.75 * u, y = abs(p.y) / w;
    float m = exp(-y * y * 3.0) * u;
    cover = m; light = exp(-y * y * 30.0) * u * u * u * 1.1;
  } else if (k < ${RAYS}.5) {
    // the blow: needles of uneven length out of a hot heart
    float r = length(p), th = atan(p.y, p.x), n = 13.0, i = floor((th / 6.2831853 + 0.5) * n);
    float len = 0.45 + 0.55 * fract(sin((i + seed) * 78.233) * 43758.5453), at = abs(fract((th / 6.2831853 + 0.5) * n) - 0.5) * 2.0;
    float ray = (1.0 - smoothstep(0.0, 0.5 * (1.0 - r / len), at)) * step(r, len);
    float heart = exp(-r * r * 22.0);
    cover = max(ray * (1.0 - r * 0.5), exp(-r * r * 7.0) * 0.55);
    light = ray * (1.0 - r) * 0.7 + heart * 1.3;
  } else if (k < ${PANE_K}.5) {
    // a kite of ward glass, its point toward where it came from (-y): clear in its body, a sheen across it, bright edges, a white rune
    float half_ = p.y > 0.25 ? mix(0.95, 0.3, (p.y - 0.25) / 0.72) : mix(0.0, 0.95, (p.y + 1.0) / 1.25);
    float e = min((half_ - abs(p.x)) * 0.8, 0.97 - p.y);
    if (e <= 0.0) return;
    float rim = 1.0 - smoothstep(0.05, 0.13, e), sheen = smoothstep(0.1, 0.0, abs(fract(p.x * 0.45 + p.y * 0.4 + seed * 0.37) - 0.5) - 0.1);
    vec2 q = (p - vec2(0.0, 0.18)) * vec2(1.15, 1.0);
    float v = mod(floor(seed), 3.0), d;
    if (v < 1.0) d = min(min(seg(q, vec2(-0.25, 0.0), vec2(0.0, 0.34)), seg(q, vec2(0.0, 0.34), vec2(0.25, 0.0))), min(seg(q, vec2(0.25, 0.0), vec2(0.0, -0.34)), seg(q, vec2(0.0, -0.34), vec2(-0.25, 0.0))));
    else if (v < 2.0) d = min(min(seg(q, vec2(0.2, 0.36), vec2(-0.16, 0.08)), seg(q, vec2(-0.16, 0.08), vec2(0.16, -0.08))), seg(q, vec2(0.16, -0.08), vec2(-0.2, -0.36)));
    else d = min(min(seg(q, vec2(0.0, -0.38), vec2(0.0, 0.38)), seg(q, vec2(0.0, 0.3), vec2(0.26, 0.06))), seg(q, vec2(0.0, 0.0), vec2(-0.26, 0.24)));
    float rune = 1.0 - smoothstep(0.05, 0.09, d);
    cover = 0.62 + 0.4 * rim + 0.4 * rune;
    light = rim * 0.75 + sheen * 0.22 + rune * 1.1;
  } else {
    float r = length(p);
    cover = exp(-r * r * 5.0) * (1.0 - smoothstep(0.8, 1.0, r)) * 0.8;
  }
}`;

/** The shell: thin at its middle, bright at its edge, with cracks spreading over it from where the spark struck. */
const SHELL_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vP = position; vN = normalize(position); vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const SHELL_FRAG = /* glsl */ `
uniform vec3 uFrom; uniform float uCrack, uFade, uSeed;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
vec3 h3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p + uSeed) * 43758.5453); }
void main() {
  // the cracks: the borders between scattered points' cells
  vec3 q = normalize(vP) * 2.1, g = floor(q), f = q - g;
  float d1 = 9.0, d2 = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(float(x), float(y), float(z)), r = o + h3(g + o) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  float edge = sqrt(d2) - sqrt(d1);
  float away = acos(clamp(dot(normalize(vP), uFrom), -1.0, 1.0)) / 3.14159;
  float run = 1.0 - smoothstep(uCrack - 0.12, uCrack, away);
  float crack = (1.0 - smoothstep(0.03, 0.085, edge)) * run, glow = (1.0 - smoothstep(0.0, 0.3, edge)) * run;
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6);
  vec3 mag = vec3(0.95, 0.04, 0.62);
  float a = clamp(0.1 + 0.6 * rim + 0.75 * crack + 0.16 * glow, 0.0, 1.0) * uFade;
  vec3 c = mix(mag, vec3(1.5, 1.05, 1.4), clamp(crack + smoothstep(0.8, 1.05, rim), 0.0, 1.0));
  gl_FragColor = vec4(c * a, a * 0.85);
}`;

const hash = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** Shells drawn at once: a dispel's lasts a third of a second. */
const MAX_SHELLS = 4;

export class DispelThrow {
  readonly group = new THREE.Group();
  private readonly quads = new QuadBatch(SHADE, 'dispel.bits', 6);
  private readonly shells: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>[] = [];
  private readonly ball = new THREE.SphereGeometry(1, 40, 28);

  constructor() { this.shellAt(0); this.group.add(this.quads.mesh); }

  /** Shell i, made when first needed (the first one up front, for the shader warm-up): an idle shell is still a node to walk. */
  private shellAt(i: number): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
    while (this.shells.length <= i) {
      const m = premulMaterial(new THREE.ShaderMaterial({ uniforms: { uFrom: { value: new THREE.Vector3(1, 0, 0) }, uCrack: { value: 0 }, uFade: { value: 0 }, uSeed: { value: 0 } }, vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG }));
      const s = new THREE.Mesh(this.ball, m);
      s.name = 'dispel.shell'; s.renderOrder = 5; s.frustumCulled = false; s.visible = false;
      this.shells.push(s); this.group.add(s);
    }
    return this.shells[i];
  }

  /** Draw every dispel at time t (s, the sim clock); `castAt` is where a seat's spells leave its hands as drawn. */
  draw(hits: readonly DispelHit[], t: number, cam: THREE.Camera, heightAt: (x: number, y: number) => number, lights: SpellLights | null, castAt?: (i: number) => [number, number, number] | null): void {
    this.quads.begin(cam);
    let n = 0;
    for (const h of hits) {
      const a = t - h.t0, mid: V3 = [h.x, heightAt(h.x, h.y) + DISPEL_SHELL.y, h.y];
      if (a < 0) { if (t >= h.cast) this.spark(h, 1 + a / Math.max(1e-3, h.t0 - h.cast), mid, castAt?.(h.src) ?? [h.sx, heightAt(h.sx, h.sy) + 1.35, h.sy], lights); continue; }
      const held = h.found !== DISPELLED.nothing;
      // the blow (only when it was thrown: on yourself nothing flies)
      if (h.t0 > h.cast && a < 0.16) this.quads.sprite({ at: this.toward(mid, h, 0.9), w: (held ? 1.0 : 0.8) * (0.7 + 0.5 * a / 0.16), color: HOT, a: 1 - (a / 0.16) ** 2, kind: RAYS, seed: h.seed % 17 });
      if (held && a < DISPEL_SHELL.hold + DISPEL_SHELL.fade && n < MAX_SHELLS) this.shell(this.shellAt(n++), h, a, mid);
      const b = a - DISPEL_SHELL.hold;
      if (!held || b < 0) continue;
      if (b < 0.2) {
        this.quads.sprite({ at: mid, w: 1.5 + 4 * b, color: HOT, a: (1 - b / 0.2) * 0.9, kind: RAYS, seed: h.seed % 23 });
        lights?.add(mid[0], mid[1] + 0.5, mid[2], 0xff58d0, 3.5 * (1 - b / 0.2), 5);
      }
      if (h.found === DISPELLED.wardBroken && b < PANE.life) this.panes(h, b, mid);
    }
    for (; n < this.shells.length; n++) this.shells[n].visible = false;
    this.quads.end();
  }

  /** The shell's surface on the side the spark came from, `k` of its radius out. */
  private toward(mid: V3, h: DispelHit, k: number): V3 {
    const dx = h.sx - h.x, dy = h.sy - h.y, L = Math.hypot(dx, dy) || 1;
    return [mid[0] + (dx / L) * DISPEL_SHELL.r * k, mid[1] + 0.2, mid[2] + (dy / L) * DISPEL_SHELL.r * k];
  }

  /** The spark in flight, q of the way. */
  private spark(h: DispelHit, q: number, mid: V3, from: V3, lights: SpellLights | null): void {
    const to = this.toward(mid, h, 1), e = clamp01(q), p: V3 = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + 0.25 * Math.sin(e * Math.PI), from[2] + (to[2] - from[2]) * e];
    const rot = this.quads.heading(from, to), gone = Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]), len = Math.min(2.6, gone);
    const back = (u: number): V3 => this.quads.off(p, -Math.cos(rot) * u, -Math.sin(rot) * u);
    this.quads.sprite({ at: p, w: 0.85, color: MAGENTA, a: 0.6, kind: HALO });
    if (len > 0.1) this.quads.sprite({ at: back(len / 2), w: len / 2, h: 0.34, color: MAGENTA, a: 1, kind: TAIL, rot });
    this.quads.sprite({ at: p, w: 0.52, h: 0.24, color: MAGENTA, a: 1, kind: GEM, rot });
    lights?.add(p[0], p[1], p[2], 0xff40c0, 2, 4);
  }

  private shell(m: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>, h: DispelHit, a: number, mid: V3): void {
    const b = a - DISPEL_SHELL.hold, u = m.material.uniforms, dx = h.sx - h.x, dy = h.sy - h.y, L = Math.hypot(dx, dy);
    m.visible = true;
    m.position.set(mid[0], mid[1], mid[2]);
    m.scale.setScalar(DISPEL_SHELL.r * (0.94 + 0.06 * Math.min(1, a / 0.05) + (b > 0 ? 1.6 * b : 0)));
    (u.uFrom.value as THREE.Vector3).set(L ? dx / L : 0, L ? 0.15 : 1, L ? dy / L : 0).normalize();
    u.uCrack.value = 0.15 + 1.1 * Math.min(1, a / (DISPEL_SHELL.hold * 0.75));
    u.uFade.value = Math.min(1, a / 0.03) * (b > 0 ? 1 - b / DISPEL_SHELL.fade : 1);
    u.uSeed.value = (h.seed % 97) * 0.31;
  }

  /** A broken ward's panes, b s after the shell burst: flung out over the screen, tumbling, sinking, going out. */
  private panes(h: DispelHit, b: number, mid: V3): void {
    const color: RGB = h.el === EL.shield || !h.el ? ICE : palOf(h.el).mid, q = b / PANE.life;
    for (let i = 0; i < PANE.n; i++) {
      const r = (k: number): number => hash(h.seed + i * 17, k);
      const th = ((i + 0.5 + 0.5 * (r(1) - 0.5)) / PANE.n) * Math.PI * 2 + 0.3, sp = 2.6 + 0.8 * r(2);
      const out = 0.85 + (sp / 3.2) * (1 - Math.exp(-3.2 * b)), v = Math.sin(th) * out + 0.9 * b - 2.4 * b * b;
      const tumble = Math.cos(b * (3 + 3 * r(3)) * (r(4) > 0.5 ? 1 : -1) + (r(5) - 0.5) * 0.8), size = 0.6 + 0.2 * r(6);
      // the whole pane keeps its depth in front of the wizard, so none is cut by their body
      const at = this.quads.clear(this.quads.off([mid[0], mid[1], mid[2]], Math.cos(th) * out * 1.1, v), size, mid[1] - DISPEL_SHELL.y);
      this.quads.sprite({ at, w: size * 0.72 * tumble, h: size, color, a: Math.min(1, b / 0.03) * (1 - clamp01((q - 0.55) / 0.45)), kind: PANE_K, rot: th - Math.PI / 2 + (r(7) - 0.5) * 1.2 * b, seed: i + r(8) * 0.9 });
    }
  }

  hide(): void { this.quads.mesh.visible = false; for (const s of this.shells) s.visible = false; }
  dispose(): void { this.quads.dispose(); this.ball.dispose(); for (const s of this.shells) s.material.dispose(); }
}
