import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial } from 'three';
import { EL } from '@wizard-sim/sim';
import { HASH, NOISE, RAMPS } from './glsl';

export type Point = [number, number, number];
type Sample = [Point, number, number]; // position, crest / heat, coverage

const vertexShader = /* glsl */ `
attribute vec3 surface;
varying vec3 data, pos;
void main(){
  pos=position;
  data=surface;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
}`;

const fragmentShader = /* glsl */ `
${HASH}
${NOISE}
${RAMPS}
uniform float time;
varying vec3 data,pos;
void main(){
  int el=int(data.x+.5);
  float h=data.y, alpha=data.z;
  vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
  float sun=clamp(dot(normal,normalize(vec3(-.4,.85,.35))),0.,1.);
  float rim=pow(1.-abs(dot(normal,normalize(cameraPosition-pos))),2.);
  vec3 flow=pos*3.5-vec3(time*1.6,time*5.,0.);
  float f=fbm3(flow);
  vec3 c;
  if(el==${EL.water}){
    float churn=fbm3(flow*2.+f*3.);
    float foam=smoothstep(1.01,1.29,.62*h+churn+.24*rim);
    c=mix(vec3(.029,.212,.305),vec3(.202,.578,.716),sun*.38+h*.28);
    c=mix(c,vec3(.81,.96,1.),foam);
    c+=vec3(.65,.88,.94)*smoothstep(.74,.95,sun*.7+f*.45)*rim;
    alpha*=.77+.23*max(foam,rim);
  }else if(el==${EL.fire}){
    float heat=h+.96*(f-.5);
    c=fireRamp(1.13-heat);
    alpha*=smoothstep(.02,.34,heat);
  }else if(el==${EL.earth}){
    c=mix(vec3(.033,.019,.012),vec3(.48,.32,.18),sun*sun)*(.52+f);
  }else if(el==${EL.ice}){
    c=mix(vec3(.005,.102,.162),vec3(.19,.61,.76),sun);
    c=mix(c,vec3(1.2,1.6,1.8),clamp(rim+.72*step(.83,sun)+.26*h,0.,1.));
  }else if(el==${EL.cold} || el==${EL.steam}){
    float frost=clamp(.55*h+f*.64+.35*sun,0.,1.);
    c=mix(el==${EL.cold}?vec3(.05,.21,.41):vec3(.43,.39,.34),vec3(.86,1.04,1.2),frost);
    alpha*=smoothstep(.24,.66,f+.38*h);
  }else if(el==${EL.life}){
    c=mix(vec3(.009,.31,.047),vec3(.115,.82,.18),smoothstep(.1,.65,h+f*.25));
    c=mix(c,vec3(2.,1.65,.53),smoothstep(.69,1.,h));
  }else if(el==${EL.lightning}){
    c=mix(vec3(.38,.17,.99),vec3(2.1,1.8,3.),smoothstep(.37,.89,h));
  }else if(el==${EL.sigil}){
    // light held in a drawn shape: amber where it turns away, so it keeps an outline on pale stone, white where it faces you
    float k=h-.42*rim+.12*(f-.5);
    c=mix(vec3(.4,.085,.002),vec3(1.35,.52,.03),smoothstep(.05,.45,k));
    c=mix(c,vec3(2.3,2.05,1.5),smoothstep(.6,.98,k));
  }else{
    c=mix(vec3(.22,.003,.32),vec3(1.22,.016,.75),smoothstep(.12,.58,h));
    c=mix(c,vec3(2.6,1.3,2.4),smoothstep(.65,1.,h));
  }
  gl_FragColor=vec4(c,alpha);
}`;

// Each patch shares edge vertices. Grow by adding pages so a crowd can't truncate a later player's move.
class Page {
  readonly geo = new BufferGeometry();
  readonly mesh: Mesh;
  readonly pos = new Float32BufferAttribute(new Float32Array(3 * 16384), 3);
  readonly data = new Float32BufferAttribute(new Float32Array(3 * 16384), 3);
  vertices = 0;
  indices = 0;
  constructor(mat: ShaderMaterial) {
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('surface', this.data);
    this.geo.setIndex(new Array(6 * this.pos.count).fill(0));
    this.mesh = new Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }
  finish() {
    this.mesh.visible = !!this.vertices;
    this.geo.setDrawRange(0, this.indices);
    if (!this.vertices) return;
    for (const a of [this.pos, this.data, this.geo.index!]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, a === this.geo.index ? this.indices : this.vertices * 3);
      a.needsUpdate = true;
    }
  }
}

export class WeaponSurface {
  readonly group = new Group();
  private mat = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { time: { value: 0 } },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });
  private pages: Page[] = [];
  private current = 0;
  constructor() {
    // one page from the start, so the loading screen's warm-up finds the material and builds its shader
    this.page().finish();
  }
  private page(): Page {
    const p = new Page(this.mat);
    this.pages.push(p);
    this.group.add(p.mesh);
    return p;
  }
  dispose() {
    this.mat.dispose();
    for (const p of this.pages) p.geo.dispose();
    this.group.clear();
    this.pages.length = 0;
  }
  begin(t: number) {
    this.mat.uniforms.time.value = t;
    this.current = 0;
    for (const p of this.pages) p.vertices = p.indices = 0;
  }
  finish() {
    for (const p of this.pages) p.finish();
  }
  patch(el: number, n: number, m: number, sample: (u: number, v: number) => Sample) {
    let p = this.pages[this.current];
    if (p && p.vertices + (n + 1) * (m + 1) > p.pos.count) p = this.pages[++this.current];
    p ??= this.page();
    const idx = p.geo.index!.array;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const [[x, h, y], heat, a] = sample(i / n, j / m),
          k = p.vertices++;
        p.pos.setXYZ(k, x, h, y);
        p.data.setXYZ(k, el, heat, a);
        if (i && j) {
          const start = k - m - 2;
          idx[p.indices++] = start;
          idx[p.indices++] = k - 1;
          idx[p.indices++] = k;
          idx[p.indices++] = start;
          idx[p.indices++] = k;
          idx[p.indices++] = start + 1;
        }
      }
  }
}
