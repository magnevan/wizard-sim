/**
 * What a Blink that is run leaves behind (view3d/dash.ts has the body do it): the runner drawn out along the way in
 * the robe's colour, as a smear frame does; a few strides of them that hang a moment; and the dust of the way, rolling off to both
 * sides of it. Functions of the record and its age alone.
 */
import * as THREE from 'three';
import { silhouette } from './blink';
import { DASH, dashAt, dashPast, dashSecs } from './dash-time';
import { DustMesh, paramGrid } from './dust-mesh';
import { knobUniforms } from './knobs3d';
import { lies } from './lean';
import { premulMaterial } from './particles';
import { TEAMS } from '../../art/px';
import type { Batch } from './standins-batch';
import type { Rec } from './standins-notes';

const K = knobUniforms('3d.shield.dash', {
  uKSmear: [1, { min: 0, max: 2, help: 'Strength of the runner drawn out along the way' }],
  uKStrides: [0.7, { min: 0, max: 2, help: 'Strength of the strides that hang behind' }],
  uKRobe: [1, { min: 0, max: 1, help: "How much of the smear is the robe's colour; the rest is Shield's gold" }],
  uKDust: [1, { min: 0, max: 2, help: 'Size of the dust along the way' }],
});
/** Floor heights taken along the way, and s the smear's end takes after the runner's. */
const HEIGHTS = 9, TRAILS = 0.14;
/** u between two strides that hang, and s each does. */
const STRIDE = 4.2, HANGS = 0.26, MOST = 5;
/** Share of its brightness that a full night takes from each part: the dust is lit by the hour, the smear and the strides are half magic. */
const NIGHT = { dust: 0.85, smear: 0.65, strides: 0.6 };
/** s the dust lasts after the runner has gone by. */
const DUST_S = 0.6;

const FLOOR = `
uniform float uH[${HEIGHTS}];
float floorAt(float p){ float f = clamp(p,0.,1.)*${(HEIGHTS - 1).toFixed(1)}; int i = int(min(f,${(HEIGHTS - 2).toFixed(1)})); return mix(uH[i],uH[i+1],f-float(i)); }`;

const figure = (u: Record<string, THREE.IUniform>) => premulMaterial(new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: { ...K.u, ...u },
  vertexShader: `
    ${FLOOR}
    uniform vec2 uFrom, uWay; uniform float uD, uHead, uTail, uLean;
    out vec3 vN, vEye; out float vBack;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
    void main(){
      // the pose looks along +x; bent over its feet, as the body is
      vec3 p = position; float c = cos(uLean), s = sin(uLean);
      p = vec3(p.x*c+p.y*s, p.y*c-p.x*s, p.z);
      vec3 n = vec3(normal.x*c+normal.y*s, normal.y*c-normal.x*s, normal.z);
      // what faces back is drawn out behind, in strands of uneven length
      float back = smoothstep(.25,-.75,n.x), strand = .15+.85*noise(vec2(p.y*2.6,p.z*2.6)+7.);
      float k = back*strand, along = mix(uHead,uTail,k);
      vBack = k*step(.0001,uHead-uTail);
      float thin = 1.-.6*vBack;
      vec3 wp = vec3(uFrom.x,0.,uFrom.y)+vec3(uWay.x,0.,uWay.y)*(along*uD+p.x)+vec3(-uWay.y,0.,uWay.x)*p.z*thin;
      wp.y = floorAt(along+p.x/uD)+p.y*(1.-.22*vBack);
      vec3 wn = vec3(uWay.x*n.x-uWay.y*n.z,n.y,uWay.y*n.x+uWay.x*n.z);
      vec4 eye = viewMatrix*vec4(wp,1.);
      vN = (viewMatrix*vec4(wn,0.)).xyz; vEye = -eye.xyz;
      gl_Position = projectionMatrix*eye;
    }`,
  fragmentShader: `
    uniform float uFade, uDrawn, uKRobe, uD, uHead, uTail; uniform vec3 uRobe;
    in vec3 vN, vEye; in float vBack;
    out vec4 fxColor;
    void main(){
      vec3 n = normalize(vN);
      float rim = pow(1.-abs(dot(n,normalize(vEye))),1.6);
      float shine = pow(max(0.,dot(n,normalize(vec3(-.6,.65,.5)))),12.);
      float light = rim*1.1+shine*.5;
      vec3 glass = vec3(.05,.1,.2)*.5+light*vec3(1.3,1.1,.7);
      // the streaks are flat paint, the robe's colour with gold at their edges, thinning to nothing at the end; where the runner is nothing is drawn over them
      vec3 paint = mix(vec3(1.25,.62,.13),uRobe,uKRobe*(1.-.25*rim))+.12*shine;
      // (from a hand's breadth behind the body on, so the two join)
      float streak = smoothstep(0.,.35,vBack*(uHead-uTail)*uD)*pow(1.-vBack,.8)*.85;
      vec3 c = mix(glass,paint,uDrawn);
      float a = mix(min(1.,.42+light),streak,uDrawn)*uFade;
      if (a < .004) discard;
      fxColor = vec4(c*a,a);
    }`,
  side: THREE.DoubleSide,
  depthWrite: false,
}));

/** The way's two rolls of dust as one low vault over it: wider and lower the longer ago the runner went by; the end, where they pull up, throws the most. */
const WAKE = `
${FLOOR}
uniform vec2 uFrom, uWay; uniform float uD, uT, uSecs, uSize, uLife;
void shape(vec2 q, out vec3 wp, out vec3 nrm, out float age){
  float over = 1.5, along = q.x*(uD+over)/uD, p = min(along,1.);
  float past = uT-(1.-pow(1.-p,.66667))*uSecs;
  age = past <= 0. ? 1. : clamp(past/uLife,0.,1.);
  float o = 1.-pow(1.-age,2.5), stop = smoothstep(1.-2.2/uD,1.,along);
  float end = smoothstep(0.,.9/uD,along)*(1.-smoothstep(1.,1.+over/uD,along)*.95);
  float lump = .7+.45*sin(along*uD*2.1+uFrom.x)*sin(along*uD*3.7+uFrom.y);
  float w = (.3+(.75+.6*stop)*o)*uSize*end, h = (.3+(.55+.45*stop)*o)*lump*uSize*end, th = 3.14159*q.y;
  vec2 side = vec2(-uWay.y,uWay.x);
  vec2 at = uFrom+uWay*along*uD+side*cos(th)*w;
  wp = vec3(at.x,floorAt(along)+sin(th)*h-.04,at.y);
  nrm = normalize(vec3(side.x*cos(th)*h,sin(th)*w+.001,side.y*cos(th)*h));
}`;

interface Set { smear: THREE.Mesh; strides: THREE.Mesh[]; wake: DustMesh; h: number[]; u: Record<string, THREE.IUniform>; us: Record<string, THREE.IUniform>[] }

export class DashTrail {
  readonly group = new THREE.Group();
  private geo?: THREE.BufferGeometry;
  private readonly grid = paramGrid(56, 10);
  private readonly sets: Set[] = [];
  private used = 0;
  /** How dark the hour is, 0 by day to 1 at night (SpellLights.dark). */
  dark = 0;

  /** The first set is made with the effects, not at the first dash: the loading screen compiles it. why: code/2026-12-22-fight-programs */
  constructor() { this.make(); }

  private make(): Set {
    const h = new Array<number>(HEIGHTS).fill(0), from = new THREE.Vector2(), way = new THREE.Vector2(1, 0), D = { value: 1 }, robe = new THREE.Color();
    const own = () => ({ uH: { value: h }, uFrom: { value: from }, uWay: { value: way }, uD: D, uHead: { value: 0 }, uTail: { value: 0 }, uLean: { value: DASH.lean }, uFade: { value: 0 }, uDrawn: { value: 0 }, uRobe: { value: robe } });
    const mesh = (u: Record<string, THREE.IUniform>, name: string) => {
      const m = lies(new THREE.Mesh(this.geo ?? BLANK, figure(u)));
      m.name = name; m.renderOrder = 4; m.frustumCulled = false; m.visible = false;
      this.group.add(m);
      return m;
    };
    const u = own(); u.uDrawn.value = 1;
    const us = Array.from({ length: MOST }, own);
    const wake = new DustMesh(WAKE, this.grid, { uH: { value: h }, uFrom: { value: from }, uWay: { value: way }, uD: D, uT: { value: 0 }, uSecs: { value: 0.1 }, uSize: { value: 1 }, uLife: { value: DUST_S } }, { freq: 1.9, body: 0.05, order: 2, side: THREE.DoubleSide });
    wake.mesh.name = 'dash.dust';
    wake.u.uOpacity.value = 0.75;
    this.group.add(wake.mesh);
    const s = { smear: mesh(u, 'dash.smear'), strides: us.map((o) => mesh(o, 'dash.stride')), wake, h, u, us };
    this.sets.push(s);
    return s;
  }

  begin(): void {
    this.used = 0;
    for (const s of this.sets) { s.smear.visible = s.wake.mesh.visible = false; for (const m of s.strides) m.visible = false; }
  }

  draw(b: Batch, r: Rec, t: number): void {
    const D = Math.hypot(r.x2 - r.x, r.y2 - r.y), secs = dashSecs(D), ux = (r.x2 - r.x) / D, uy = (r.y2 - r.y) / D;
    if (t < 0) return;
    if (!this.geo) {
      this.geo = silhouette('run', DASH.stride);
      if (this.geo) for (const s of this.sets) for (const m of [s.smear, ...s.strides]) m.geometry = this.geo;
    }
    const s = this.sets[this.used++] ?? this.make();
    const g0 = b.ground(r.x, r.y), g1 = b.ground(r.x2, r.y2);
    for (let i = 0; i < HEIGHTS; i++) { const p = i / (HEIGHTS - 1), g = b.ground(r.x + ux * D * p, r.y + uy * D * p), line = g0 + (g1 - g0) * p; s.h[i] = Number.isNaN(g) ? line : Math.max(g, line); }
    (s.u.uFrom.value as THREE.Vector2).set(r.x, r.y); (s.u.uWay.value as THREE.Vector2).set(ux, uy); s.u.uD.value = D;
    (s.u.uRobe.value as THREE.Color).set(TEAMS[Math.max(0, r.who) % TEAMS.length].main).multiplyScalar(1 - NIGHT.smear * this.dark);

    const head = dashAt(t, D), tail = dashAt(Math.max(0, t - TRAILS * 0.45) * secs / (secs + TRAILS * 0.55), D);
    if (this.geo && tail < 0.995 && K.k.uKSmear.v > 0) {
      // (a little behind the runner, who is there themselves)
      s.smear.visible = true;
      s.u.uHead.value = head - 0.15 / D; s.u.uTail.value = tail;
      s.u.uFade.value = K.k.uKSmear.v * Math.min(1, (1 - tail) * 4);
    }
    const n = Math.min(MOST, Math.floor((D - 1) / STRIDE) + 1);
    if (this.geo && K.k.uKStrides.v > 0) for (let i = 0; i < n; i++) {
      const p = i / n, age = t - dashPast(p, D);
      if (age < 0 || age > HANGS) continue;
      const m = s.strides[i], u = s.us[i], k = 1 - age / HANGS;
      m.visible = true;
      u.uHead.value = u.uTail.value = p;
      u.uFade.value = (1 - NIGHT.strides * this.dark) * K.k.uKStrides.v * (0.2 + 0.8 * (i + 1) / n) * k * k;
    }
    if (K.k.uKDust.v > 0 && t < secs + DUST_S) {
      const w = s.wake;
      w.mesh.visible = true;
      const k = 1 - NIGHT.dust * this.dark;
      (w.u.uLit.value as THREE.Color).setRGB(.5 * k, .37 * k, .23 * k); (w.u.uMid.value as THREE.Color).setRGB(.31 * k, .215 * k, .13 * k); (w.u.uShade.value as THREE.Color).setRGB(.17 * k, .11 * k, .065 * k);
      w.u.uT.value = t; w.u.uSecs.value = secs; w.u.uSize.value = K.k.uKDust.v; w.u.uClock.value = t; w.u.uSalt.value = (r.tick * 0.37) % 17;
    }
  }

  dispose(): void {
    this.geo?.dispose(); this.grid.dispose();
    for (const s of this.sets) { s.wake.dispose(); for (const m of [s.smear, ...s.strides]) (m.material as THREE.Material).dispose(); }
  }
}

/** What the meshes hold until a dash: the attributes a figure has (they are part of a program's key), no triangles. */
const BLANK = new THREE.BufferGeometry()
  .setAttribute('position', new THREE.Float32BufferAttribute([], 3))
  .setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
