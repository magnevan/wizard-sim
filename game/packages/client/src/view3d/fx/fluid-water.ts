/**
 * Water for the fluid spells. Fire and mist are the air's own density drawn as a volume; water drawn that way reads as
 * fog, since its edge fades where a real jet tears. So here the air only steers: the water is thousands of drops with a
 * speed of their own, drawn stretched along their flight into one small picture of how thick the water is, and that
 * picture cut at a level. Close drops melt into one sheet, further out it splits into strands, then into single drops.
 *
 * A drop's place is kept from the box's low corner: half floats are too coarse for the map's own coordinates.
 */
import * as THREE from 'three';
import { leaned } from './lean';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { DEPTH } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

const MOVE = (side: number): string => /* glsl */ `
layout(location = 0) out vec4 oA;   // place (xyz), seconds left (w; 0: none)
layout(location = 1) out vec4 oB;   // speed (xyz), how white (w; 1.5: it has bounced once; from 2 on it lies on the floor)
uniform sampler2D tA, tB, tWind; uniform float uTick, uJet, uWall; uniform vec3 uMoved, uDirWas, uNozWas;
#define FALL 15.0   // (u/s2: a little more than real, as the spell is quick)
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); float k = float(c.x + c.y * ${side});
  vec4 A = texelFetch(tA, c, 0), B = texelFetch(tB, c, 0);
  float r1 = rnd(k, uTick + 1.0), r2 = rnd(k, uTick + 2.0), r3 = rnd(k, uTick + 3.0), r4 = rnd(k, uTick + 4.0), r5 = rnd(k, uTick + 5.0);
  if (A.w <= 0.0) {
    oA = oB = vec4(0.0);
    if (uBl.w > 0.0 && (uOn <= 0.0 || rnd(k, 8.0) < 0.6)) {   // (while its caster also sprays, some are kept for the jet)
      // a nova or burst: thrown up and out from its front, here more, there less
      float a0 = r2 * 2.0 - 1.0, q = a0 * uBlA.y * 6.0, pl = 0.6 * vnoise3(vec3(q, uTime * 5.0, 3.0)) + 0.4 * vnoise3(vec3(q * 2.7, uTime * 11.0, 8.0));
      if (r1 > (1.0 - exp(-uDt * 40.0)) * smoothstep(0.3, 0.5, pl)) return;
      if (uLine > 0.0) {   // out of a crack: up, falling to both sides
        vec3 f = vec3(cos(uBlA.x), 0.0, sin(uBlA.x)), s = vec3(-f.z, 0.0, f.x) * a0;
        float at = uBl.z - 1.3 * r3; if (at < 0.0) return;
        s *= (0.3 + 0.7 * smoothstep(0.0, 1.4, at)) * (0.6 + 0.8 * vnoise3(vec3(at * 1.6, step(0.0, a0) * 9.0, 4.0)));
        oB = vec4(s * (0.8 + 1.6 * r4) + f * 0.8 + vec3(0.0, 1.5 + 4.0 * r5 * pl, 0.0), step(0.55, r4) * 0.9);
        oA = vec4(vec3(uBl.x, uFloor + 0.1, uBl.y) + f * at + s * uLine * 0.6 - uOrg, 1.2);
        return;
      }
      float a = uBlA.x + a0 * uBlA.y; vec3 way = vec3(cos(a), 0.0, sin(a));
      oB = vec4(way * uBlA.z * (0.6 + 0.6 * pl + 0.14 * r4) + vec3(0.0, r5 * (1.0 + 6.0 * pl * pl), 0.0), step(0.62, vnoise3(vec3(q * 5.0, uTime * 11.0, 20.0))) * 0.9);
      oA = vec4(vec3(uBl.x, uFloor, uBl.y) + way * uBl.z * (0.76 + 0.24 * r3) + vec3(0.0, 0.08 + uBlA.w * 0.55 * r5 * (0.3 + pl), 0.0) - uOrg, 1.2);
      return;
    }
    if (uOn <= 0.0 || r1 > 1.0 - exp(-uDt * 9.0)) return;
    // the jet: thick here and thin there across the fan, and that keeps changing, so what leaves together flies on as a
    // strand of its own length, parted from the next further out. A third is laid between them and gone sooner: one sheet near the hand
    float seat = r2 * 2.0 - 1.0, fill = step(0.66, r5);
    float beat = 0.6 * vnoise3(vec3(seat * 4.2, uTime * 6.0, 5.0)) + 0.4 * vnoise3(vec3(seat * 10.0, uTime * 15.0, 1.0));
    if (fill < 0.5 && beat < 0.4 + 0.12 * seat * seat + 0.08 * r3) return;
    float when = rnd(k, uTick + 6.0), a = (seat + (vnoise3(vec3(seat * 7.0, uTime * 9.0, 13.0)) - 0.5) * 0.3) * uHalf * 0.95;
    vec3 d = normalize(mix(uDirWas, uDir, when)); d = vec3(d.x * cos(a) - d.z * sin(a), 0.0, d.x * sin(a) + d.z * cos(a));
    float go = uSpeed * (0.78 + 0.4 * beat + 0.05 * r4) * (1.0 - 0.14 * seat * seat);
    // thrown so that it comes down where the spell ends, each strand a little nearer or further
    float lands = uReach * (0.66 + 0.36 * vnoise3(vec3(seat * 6.0, uTime * 7.0, 17.0)) + 0.1 * r3) * (uWall < 50.0 ? 1.6 : 1.0) / go;   // (against a wall: on into it)
    vec3 v0 = d * go; v0.y = (uFloor - uNoz.y) / lands + 0.5 * FALL * lands;
    oB = vec4(v0, fill < 0.5 ? step(0.6, vnoise3(vec3(seat * 24.0, uTime * 9.0, 30.0))) * 0.9 : 0.0);
    oA = vec4(mix(uNozWas, uNoz, when) + v0 * uDt * (1.0 - when) + vec3(r3 - 0.5, r4 - 0.5, r2 - 0.5) * 0.12 - uOrg, fill > 0.5 ? lands * (0.4 + 0.35 * r3) : 1.2);
    oA.xyz -= uDir * max(0.0, dot(oA.xyz + uOrg - uNoz, uDir) - uWall + 0.02);   // (born this side of a wall close by, so it is thrown back)
    return;
  }
  vec3 p = A.xyz - uMoved, v = B.xyz; float white = B.w;
  A.w -= uDt;
  if (white >= 2.0) { oA = vec4(p + v * uDt, A.w); oB = vec4(v * exp(-uDt * 7.0), white); return; }
  vec3 w = p + uOrg; float far = length(w.xz - uNoz.xz) / uReach, end = smoothstep(0.8, 1.08, far);
  // it flies by its own weight; the air only leans on it
  v.xz = mix(v.xz, at(tWind, p / CELL, WN, WT).xz, 1.0 - exp(-uDt * 0.6 * (1.0 - end)));
  v.y -= uDt * FALL;
  if (uJet < 0.5) v.xz *= exp(-uDt * 9.0 * smoothstep(0.7, 1.1, far));   // (a nova or burst is spent where it ends)
  if (rnd(k, 3.0) < 0.2 * end) white = max(white, 0.8);
  // off a body: turned back and aside, thrown up, white
  vec3 away; float b = inBody(w - vec3(0.0, 0.4, 0.0), away), into = -dot(v, away);
  if (b > 0.25 && into > 0.0) {
    v += away * into * (1.1 + 0.3 * r1); v *= 0.5;
    v += (vec3(r2 - 0.5, 0.15 + 0.5 * r3 * r3, r4 - 0.5) * 0.7) * min(into, 14.0);
    white = 0.55 + 0.45 * r5; A.w = r1 < 0.4 ? 0.1 : min(A.w, 0.9);
  }
  // off the wall that cuts the jet short: back and aside, white
  float ahead = dot(w - uNoz, uDir), on = dot(v, uDir);
  if (uJet > 0.5 && on > 0.0 && ahead <= uWall && ahead + on * uDt > uWall) {
    v += -uDir * on * (1.1 + 0.25 * r1); v = v * 0.5 + vec3(r2 - 0.5, 0.1 + 0.6 * r3 * r3, r4 - 0.5) * 0.45 * min(on, 14.0);
    v -= uDir * max(0.0, dot(v, uDir) + 0.5); white = 0.55 + 0.45 * r5; A.w = r1 < 0.3 ? 0.1 : min(A.w, 0.9);
  }
  p += v * uDt;
  if (p.y + uOrg.y < uFloor + 0.05 && v.y < 0.0) {
    p.y = uFloor - uOrg.y + 0.05;
    // it lands: some of it leaps up once more, the rest runs on along the floor, drawn out, and is gone
    float go = length(v.xz);
    if (white < 1.2 && r1 < 0.22) { v = vec3(v.x * 0.16 + (r3 - 0.5) * 2.2, 1.4 + 2.4 * r2, v.z * 0.16 + (r4 - 0.5) * 2.2); white = 1.5; A.w = 0.8; }
    else { v = vec3(v.x * 0.22, 0.0, v.z * 0.22); white = 2.0 + 0.9 * min(1.0, go / 16.0); A.w = 0.1 + 0.26 * r2 * r2; }
  }
  oA = vec4(p, A.w); oB = vec4(v, white);
}`;

const DROP_VERT = (side: number): string => /* glsl */ `
uniform sampler2D tA, tB; uniform vec3 uOrg, uNoz; uniform float uJet, uWide, uReach; in float aId;
out vec2 vQ; out vec3 vTint; out float vZ, vLong;
void main() {
  ivec2 c = ivec2(int(aId) % ${side}, int(aId) / ${side}); vec4 A = texelFetch(tA, c, 0), B = texelFetch(tB, c, 0);
  vQ = position.xy; float grain = fract(aId * 0.618), wide = uWide * (0.55 + 0.9 * grain * grain) * smoothstep(0.0, 0.08, A.w);
  vTint = vec3(1.0, min(B.w, 1.0), fract(aId * 0.381)); vZ = 0.0; vLong = 1.0;
  wide *= mix(1.0, 0.38 + 0.3 * grain, (1.0 - 0.8 * smoothstep(6.0, 15.0, length(B.xyz))) * step(0.5, B.w));   // (what is thrown up is finer than the stream)
  if (A.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 w = A.xyz + uOrg;
  if (B.w >= 2.0) {   // running out on the floor: flat, along the way it came
    vec2 f = length(B.xz) > 0.01 ? normalize(B.xz) : vec2(1.0, 0.0), s = vec2(-f.y, f.x); float fade = smoothstep(0.0, 0.22, A.w), long1 = 1.3 + 3.2 * (B.w - 2.0);
    wide *= 0.95; vec2 q = f * position.y * wide * long1 + s * position.x * wide;
    vec4 m = viewMatrix * vec4(w + vec3(q.x, 0.0, q.y), 1.0);
    vTint.xy = vec2(0.8 * fade, step(0.72, fract(aId * 0.733)) * 0.8); vLong = long1; vZ = -m.z; gl_Position = projectionMatrix * m; return;
  }
  // drawn out along its flight, never further back than the hand
  // (thinner and longer the further it has flown, as a strand is pulled out before it breaks)
  float go = length(B.xyz), far = uJet > 0.5 ? smoothstep(0.35, 1.0, length(w.xz - uNoz.xz) / uReach) : 0.5; wide *= 1.0 - 0.42 * far;
  float len = min(max(go * 0.034 * (1.0 + 0.5 * far), wide * 2.4), uJet > 0.5 ? length(w - uNoz) : 9.0);
  vec3 h = (viewMatrix * vec4(w, 1.0)).xyz, t = (viewMatrix * vec4(w - B.xyz / max(go, 1e-3) * len, 1.0)).xyz;
  vec2 ax = h.xy - t.xy; float l = length(ax); ax = l > 1e-4 ? ax / l : vec2(0.0, 1.0);
  vec3 m = mix(t, h, position.y * 0.5 + 0.5); m.xy += vec2(-ax.y, ax.x) * position.x * wide + ax * position.y * wide;
  vLong = 1.0 + 0.5 * l / max(wide, 1e-3); vZ = -m.z; gl_Position = projectionMatrix * vec4(m, 1.0);
}`;
const DROP_FRAG = /* glsl */ `
#include <packing>
${DEPTH}
in vec2 vQ; in vec3 vTint; in float vZ, vLong; out vec4 fxColor;
void main() {
  if (vZ > sceneZ() + 0.12) discard;
  // a drop's shape: round ahead, thinning behind (measured in its own half-widths; vLong: half its length)
  float y = max(0.0, abs(vQ.y * vLong) - vLong + 1.0), thin = mix(0.35, 1.0, smoothstep(-1.0, 0.6, vQ.y)), x = vQ.x / (vLong > 1.2 ? thin : 1.0), m = max(0.0, 1.0 - x * x - y * y) * (vLong > 1.2 ? thin : 1.0) * vTint.x;
  if (m <= 0.0) discard;
  fxColor = vec4(m, m * vTint.y, m * vTint.z, 1.0);
}`;

/** The picture of thickness cut into a surface: deep and clear where it's thick, white only where it is thrown or torn. */
const SURFACE = /* glsl */ `
uniform sampler2D tPic; uniform vec2 uTexel; in vec2 vUv; out vec4 fxColor;
float thick(vec2 d) { float x = texture(tPic, vUv + d * uTexel).x; return log(1.0 + 1.5 * x); }
void main() {
  // (four reads round the middle: one alone shows the small picture's squares as teeth along a thin strand)
  vec2 e = uTexel * 0.6; vec3 s = 0.25 * (texture(tPic, vUv + e).xyz + texture(tPic, vUv - e).xyz + texture(tPic, vUv + vec2(e.x, -e.y)).xyz + texture(tPic, vUv + vec2(-e.x, e.y)).xyz);
  if (s.x < 0.03) discard;
  float body = smoothstep(0.3, 0.44, s.x), skirt = smoothstep(0.03, 0.34, s.x) * 0.22;
  vec2 g = vec2(thick(vec2(1.3, 0.0)) - thick(vec2(-1.3, 0.0)), thick(vec2(0.0, 1.3)) - thick(vec2(0.0, -1.3)));
  vec3 n = normalize(vec3(-g * 1.7, 1.0));
  float deep = smoothstep(0.4, 3.2, s.x), li = dot(n, normalize(vec3(-0.45, 0.75, 0.5))), part = s.y / max(s.x, 1e-3), foam = max(smoothstep(0.36, 0.56, part), 0.36 * smoothstep(0.04, 0.34, part));   // (some white in it: froth; mostly white: foam)
  vec3 c = mix(vec3(0.16, 0.6, 0.84), vec3(0.03, 0.3, 0.58), deep) * (0.62 + 0.75 * clamp(li, 0.0, 1.0)) * (1.0 + 1.5 * clamp(s.z / s.x - 0.5, -0.25, 0.25));   // (each drop its own shade: lines along the flow also where it's thick)
  c += vec3(0.75, 0.95, 1.0) * smoothstep(0.84, 0.97, li) * 0.7;
  c = mix(c, mix(vec3(0.36, 0.7, 0.9), vec3(0.92, 1.04, 1.1), smoothstep(0.15, 0.7, li)), foam);
  float a = max(body * mix(mix(0.62, 0.86, deep), 0.94, foam), skirt);
  fxColor = vec4(mix(vec3(0.5, 0.78, 0.92), c, body) * a, a);
}`;

type Uniforms = Record<string, THREE.IUniform>;

/** The drops: moved once a step (move), drawn whenever `mesh` is. */
export class WaterDrops {
  readonly mesh: THREE.Mesh;
  private readonly at: THREE.WebGLRenderTarget[];
  private readonly mat: THREE.RawShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly drops: THREE.Mesh;
  private readonly scene = new THREE.Scene();
  private readonly pic = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly own = { tA: { value: null as THREE.Texture | null }, tB: { value: null as THREE.Texture | null }, uDirWas: { value: new THREE.Vector3(1, 0, 0) }, uNozWas: { value: new THREE.Vector3() }, uWide: { value: 0.1 } };
  private readonly S: Uniforms;
  private was = false;

  /** `S`, `head`: the fluid's uniforms and the shader code that reads its air and bodies. `side`: drops along one edge of their square. */
  constructor(S: Uniforms, head: string, side: number, res: () => number) {
    this.S = S;
    this.at = [0, 1].map(() => new THREE.WebGLRenderTarget(side, side, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }));
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...S, ...this.own }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: head + MOVE(side),
    });
    this.quad = new FullScreenQuad(this.mat);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: side * side }, (_, i) => i), 1)); g.instanceCount = side * side;
    this.drops = new THREE.Mesh(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...S, ...this.own }, vertexShader: DROP_VERT(side), fragmentShader: DROP_FRAG, side: THREE.DoubleSide,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    }));
    this.drops.frustumCulled = false; this.scene.add(this.drops);
    const texel = { value: new THREE.Vector2() }, lay = premulMaterial(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { tPic: { value: this.pic.texture }, uTexel: texel }, fragmentShader: SURFACE,
      vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    }));
    lay.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lay); this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.mesh.onBeforeRender = (r, _s, cam) => {
      if (FX_U.uGraded.value) return;   // the grade's mask: the same picture again
      const keep = r.getRenderTarget(), auto = r.autoClear, col = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), W = keep?.width ?? r.domElement.width, H = keep?.height ?? r.domElement.height;
      this.pic.setSize(Math.max(1, Math.round(W * res())), Math.max(1, Math.round(H * res()))); texel.value.set(1 / this.pic.width, 1 / this.pic.height);
      const px = FX_U.uRes.value, was = px.clone(); px.set(this.pic.width, this.pic.height);
      r.setRenderTarget(this.pic); r.setClearColor(0, 0); r.autoClear = false; r.clear(true, false, false); r.render(this.scene, leaned(cam, S.uLean.value));
      px.copy(was); r.setRenderTarget(keep); r.setClearColor(col, a); r.autoClear = auto;
    };
  }

  /** One step, after the air's own; `runes` 1..5 sets how broad the drops are. */
  move(r: THREE.WebGLRenderer, runes: number): void {
    const o = this.own, { uDir, uNoz, uOn } = this.S, on = uOn.value > 0;
    // (a jet that has just begun comes from where the hand is, not where it last was)
    if (!on || !this.was) { o.uDirWas.value.copy(uDir.value); o.uNozWas.value.copy(uNoz.value); }
    this.was = on; o.uWide.value = 0.062 + 0.013 * runes;
    [o.tA.value, o.tB.value] = this.at[0].textures;
    r.setRenderTarget(this.at[1]); this.quad.render(r); this.at.reverse();
    [o.tA.value, o.tB.value] = this.at[0].textures;
    o.uDirWas.value.copy(uDir.value); o.uNozWas.value.copy(uNoz.value);
  }

  /** Its shaders (FluidFlame.shaders). */
  get shaders(): THREE.Material[] { return [this.mat, this.drops.material as THREE.Material, this.mesh.material as THREE.Material]; }

  clear(r: THREE.WebGLRenderer): void {
    const col = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 0);
    for (const t of this.at) { r.setRenderTarget(t); r.clear(true, false, false); }
    r.setClearColor(col, a); this.was = false;
  }

  dispose(): void {
    for (const t of [...this.at, this.pic]) t.dispose();
    this.mat.dispose(); this.quad.dispose();
    for (const m of [this.mesh, this.drops]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }
}
