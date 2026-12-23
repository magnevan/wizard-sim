import * as THREE from 'three';
import { glassLayers, LOOKS } from './force-field';
import { premulMaterial } from './particles';
import { knobUniforms } from './knobs3d';

export const wardKnobs = knobUniforms('3d.ward', { uKLook: [0, { min: 0, max: 4, step: 1, help: 'elemental wards: 0 as now, 1 arc over the head, 2 shimmering outline, 3 ring round the shoulders, 4 ring at the feet' }] });

const vertexShader = /* glsl */ `
#include <skinning_pars_vertex>
uniform vec3 origin;
uniform vec4 center;
uniform vec4 state, coat;
uniform float outer;
varying vec3 vWorld, vN0, vN, shell;
varying vec4 vWall, vCoat;
varying float vIntro;
void main(){
  vWall = vec4(state.x,0.,0.,-1.);
  vCoat = coat;
  vIntro = 1.-smoothstep(0.,.38,state.y);
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec3 n = normalize(normalMatrix*objectNormal);
  vN = n;
  vN0 = normalize(n*mat3(viewMatrix));
  vWorld = (modelMatrix*vec4(transformed,1.)).xyz - origin;
  shell = (vWorld-center.xyz)/vec3(.65,center.w,.65);
  vWorld += vN0*(.035+.018*state.z+outer);
  gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
  if (outer > 0.) {
    // set back behind the whole body, so only what stands past its silhouette shows (less near the floor, which would hide it)
    float back = clamp(.06+.75*(vWorld.y-center.y+center.w),.06,1.2)*(1.+3.*outer);
    vec4 q = projectionMatrix*(viewMatrix*vec4(vWorld,1.)+vec4(0.,0.,-back,0.));
    gl_Position.z = q.z/q.w*gl_Position.w;
  }
}`;

// The pane's fine detail lives on top of broader features that survive at game distance.
// Work in the pane's coordinates, with one turn covering about nine wall units.
const worn = (ids: number[]) => /* glsl */ `
vec4 worn(float id, float k, float u, float y, float rim, vec4 pane) {
  float t = uTime;
  vec2 p = vec2(u,y);
  ${ids.includes(1) ? /* glsl */ `
  if (id == 1.) {
    // Nested hot fronts, drawn up inside a slower, dark red outer current.
    vec2 q = p*vec2(1.42,.59)-vec2(0.,t*1.65);
    float curl = vnoise(q*.85)-.5;
    q.x += curl*1.15+.21*sin(3.*q.y+u);
    float flow = .73*vnoise(q)+.27*vnoise(q*2.3-vec2(0.,t));
    float fuel = flow+.22*(1.-y/4.45)+.09*rim+.056*k;
    float flame = smoothstep(.59,.69,fuel);
    float core = smoothstep(.78,.89,fuel);
    float crest = exp(-abs(fuel-.72)*32.);
    vec3 c = mix(vec3(.125,.001,.002),vec3(1.07,.041,.001),flame);
    c += vec3(1.5,.53,.015)*core + vec3(1.1,.35,.012)*crest;
    return vec4(c*(.64+.33*flame),.78+.21*flame)+pane*.10;
  }` : ''}
  ${ids.includes(2) ? /* glsl */ `
  if (id == 2.) {
    vec2 q = p*1.7 + .19*vnoise(p*3.);
    float veins = exp(-10.*cellEdge(q));
    float frost = smoothstep(.28,.74,fbm(p*1.5)+rim*.38);
    vec3 c = mix(vec3(.044,.16,.37),vec3(.57,.89,1.),frost);
    return vec4(c*.65+veins*vec3(.68,.91,1.),.66+.23*frost)+pane*.32;
  }` : ''}
  ${ids.includes(3) ? /* glsl */ `
  if (id == 3.) {
    vec2 q = p*vec2(1.37,1.06)+vec2(0.,t*1.94);
    q.y += .55*sin(u*3.+t)+.48*vnoise(q*.82);
    float fold = vnoise(q+.24*sin(q.yx*2.));
    float foam = exp(-abs(fold-.53)*24.);
    float lip = smoothstep(.49,.58,fold);
    vec3 c = mix(vec3(.005,.038,.215),vec3(.006,.35,.65),lip);
    return vec4(c+vec3(.48,.98,1.)*foam,.78+.18*foam)+pane*.68;
  }` : ''}
  ${ids.includes(4) ? /* glsl */ `
  if (id == 4.) {
    float s = floor(t*9.);
    float path = y+.76*sin(u*1.8+t*3.)+.53*boltKink(u*5.,s);
    float d = abs(mod(path,2.45)-1.225);
    vec3 arc = vec3(.56,.12,1.6)*exp(-d*4.)+vec3(2.1,1.8,2.6)*exp(-d*20.);
    return vec4(vec3(.067,.009,.25)+arc,.66)+pane*.96;
  }` : ''}
  ${ids.includes(5) ? /* glsl */ `
  if (id == 5.) {
    float strand = sin(u*2.1+y*1.9-t*2.);
    float bloom = pow(abs(strand),9.);
    return vec4(vec3(.004,.28,.048)+vec3(.21,.77,.038)*bloom,.71)+pane*.83;
  }` : ''}
  ${ids.includes(6) ? /* glsl */ `
  if (id == 6.) {
    // Cut the wall's marks deeper, bringing the inscription around the waist.
    float x = u*1.1+.45*sin(t*.55);
    vec2 local = vec2(mod(x+1.,2.)-1.,y-2.83);
    float d = wardMark(local/vec2(1.13,1.42),mod(floor((x+1.)/2.),5.));
    float stroke = 1.-smoothstep(.047,.112,d);
    vec3 c = vec3(.18,.001,.145)+vec3(1.1,.016,.41)*exp(-d*5.);
    return vec4(c+vec3(1.3,.63,1.)*stroke,.76+.24*stroke)+pane*.18;
  }` : ''}
  // Steam rolls over a smoky backing. Keep clear gaps between the banks.
  float cloud = smoothstep(.18,.53,pane.a);
  return vec4(mix(vec3(.062,.049,.075),pane.rgb,cloud),.48+cloud*.36);
}`;

const fragment = (ids: number[]) => /* glsl */ `
${glassLayers(ids)}
${worn(ids)}
uniform vec4 state, strike, extras;
uniform vec3 dye, hues[4];
uniform float hueN;
uniform float outer;
${wardKnobs.glsl}
varying vec3 shell;
void main(){
  float hold = state.x, age = state.y, lightSkin = state.z;
  float h = shell.y*.5+.5;
  float u = atan(shell.x,shell.z)*1.45+5.;
  float y = h*4.45;
  float front = smoothstep(-.04,.32,age)*1.25-h+.045*sin(u*3.+age*7.);
  if(front<0.) discard;
  float incidence = abs(normalize(vN).z);
  float rim = exp(-incidence*incidence*mix(15.,4.,hold));
  float seed = 1.7;
  float d = length(shell-strike.xyz);
  float shock = exp(-abs(d-strike.w*6.)*14.-strike.w*4.);
  float flash = exp(-d*d*5.-strike.w*12.);
  float edge = exp(-front*23.);
  float sweep = dot(shell,vec3(.65,.58,.42))-.36*sin(uTime*.88);
  float sky = smoothstep(.0,.025,sweep)*(1.-smoothstep(.025,.27,sweep));
  float glint = pow(max(0.,dot(normalize(vN),normalize(vec3(-.74,.6,.32)))),48.);
  // Bake coat ids into the shader. Interpolated ids vary by a few ulps across
  // triangles, and a dynamic branch would compile every coat for each slot.
  float power = max(.6,vCoat.y);
  vec4 layer = coatOf(${ids[0] ?? 0}.0,vCoat.y,u,y,y-4.45,y,5.,seed);
  bool coated = vCoat.x > .5 && lightSkin < .5;
  if (coated) {
    layer = worn(${ids[0] ?? 0}.0,vCoat.y,u,y,rim,layer);
    ${ids.slice(1).map((id,j) => {
      const strength = ['vCoat.w','extras.y','extras.w'][j];
      const offset = (j+1)*3;
      return /* glsl */ `{
      vec4 accent = coatOf(${id}.0,${strength},u,y,y-4.45,y,5.,seed+${offset}.);
      float patches = smoothstep(.43,.7,vnoise(vec2(u*1.15,y*.8-uTime*.53)+${offset-3}.));
      layer = mix(layer,worn(${id}.0,${strength},u,y,rim,accent),patches*min(.85,2.*${strength}));
    }`;
    }).join('\n')}
  } else layer *= (.32+.61*rim+.19*sky)*power;
  // Refract the highlight along fine fractures as the last charges go.
  float crack = (1.-smoothstep(.0,.045,cellEdge(vec2(u,y)*1.25)))*smoothstep(.5,.85,vnoise(vec2(u,y)))*
                (1.-smoothstep(.28,.73,hold))*(1.-lightSkin);
  float lip = exp(-abs(incidence-.29)*14.);
  float shine = crack*.8+edge*1.7+shock*1.6+flash*3.+glint*1.65+sky*(.11+.27*rim);
  float grain = vnoise(shell.xy*5.+shell.z*2.+uTime*.7);
  float weak = 1.-smoothstep(.02,.55,hold);
  float live = mix(1.,(.52+.48*smoothstep(.2,.58,grain))*(.78+.22*sin(uTime*32.)),weak);
  float silhouette = 1.-smoothstep(.36,.85,incidence);
  if (coated) {
    float mantle = (.22+.78*silhouette)*(.76+.24*power);
    if (vCoat.x > 6.5) mantle *= .28+.72*silhouette;
    if (abs(vCoat.x-2.) < .5) mantle *= .44+.56*silhouette;
    layer *= mantle;
    float seam = exp(-abs(incidence-.25)*19.);
    layer.rgb *= 1.-.78*seam;
  }
  // A slow double thread of Life travels from hem to shoulders.
  float lift = h-fract(age*.47)*1.6+.3+.09*sin(u*1.4+age*2.);
  float mend = state.w*(exp(-abs(lift)*32.)+.4*exp(-abs(lift+.09)*45.));
  float scale = mix((.75+.25*hold)*live,.73*hold,lightSkin);
  // Preserve the seat fabric on broad faces. Concentrate colour in the folds
  // and along the grazing edge, with a moving reflection across the middle.
  float fresnel = pow(1.-clamp(incidence,0.,1.),2.);
  float border = 1.-smoothstep(.13,.53,incidence);
  float film = .18+.64*border+.32*fresnel;
  vec3 col;
  float a;
  if (coated) {
    col = layer.rgb*film + dye*(.64*border+.88*fresnel)
        + mix(dye,vec3(1.),.55)*(shine+.13*sky)+vec3(.48,.85,.08)*mend;
    a = layer.a*film*.56+.32*border+.35*shine;
  } else {
    col = dye*(.036+border*.92+fresnel*1.4)+vec3(1.,.86,.53)*(shine+lip*.65+.23*sky);
    a = .04+.46*border+.27*shine;
    if (lightSkin>.5) {
      col = dye*(.08+.83*border+shine)+layer.rgb*film*.48;
      a *= .64;
    }
  }
  if (coated && uKLook > .5) {
    // a mix's colours flow into each other round the body and up it
    float turn = fract(u/9.11+.9*h-uTime*.16)*max(1.,hueN), part = floor(turn);
    int from = int(part), to = int(mod(part+1.,max(1.,hueN)));
    vec3 tint = mix(hues[from],hues[to],smoothstep(.25,.75,turn-part));
    vec3 gold = vec3(1.,.69,.25), light = mix(tint,vec3(1.),.62);
    if (outer > .01) {
      // the shimmer: slow light and dark running round the outline, with a glint now and then
      float run = vnoise(vec2(u*1.3,y*1.1-uTime*1.1))*.65+vnoise(vec2(u*3.1+7.,y*2.6+uTime*1.7))*.35;
      float glow = smoothstep(.25,.75,run), hot = smoothstep(.62,.8,run);
      if (outer < .05) { col = mix(tint*1.25,light,.05+.5*hot)*(.8+.4*glow); a = .86+.14*glow; }
      else if (outer < .1) { a = (.55+.3*glow); col = tint*a*1.15; }
      else { a = (.2+.25*glow); col = tint*a*1.15; }
      col += light*(flash*1.4+shock);
    } else if (abs(uKLook-2.) > .5 || hueN < .5) {
      col = gold*(.036+border*.92+fresnel*1.4)+vec3(1.,.86,.53)*(shine+lip*.65+.23*sky);
      a = .04+.46*border+.27*shine;
    } else {
      col = light*(flash*2.+shock*1.2); a = .6*flash+.4*shock;
    }
    gl_FragColor = vec4(col,min(1.,a))*max(scale,min(1.,flash+shock));
    return;
  }
  gl_FragColor = vec4(col+layer.rgb,min(1.,a+layer.a))*max(scale,min(1.,flash+shock));
}`;

export function surface(ids: number[]) {
  const uniforms = {
    origin: { value: new THREE.Vector3() },
    center: { value: new THREE.Vector4() },
    ...Object.assign({}, ...LOOKS.filter((l) => ids.includes(l.id)).map((l) => l.uniforms)),
    // The fire curtain's off-pane volume stays on walls. Use its heated glass here.
    uCFMode: { value: 8 },
    uCcN: { value: 0 },
    extras: { value: new THREE.Vector4() },
    state: { value: new THREE.Vector4() },
    strike: { value: new THREE.Vector4() },
    coat: { value: new THREE.Vector4() },
    dye: { value: new THREE.Vector3() },
    hues: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    hueN: { value: 0 },
    outer: { value: 0 },
    ...wardKnobs.u,
    uTime: { value: 0 },
  };
  return premulMaterial(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: fragment(ids) }));
}
