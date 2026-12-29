import * as THREE from 'three';
import { glassLayers, LOOKS } from './force-field';
import { premulMaterial } from './particles';

const vertexShader = /* glsl */ `
#include <skinning_pars_vertex>
uniform vec3 origin;
uniform vec4 center;
uniform vec3 state;
uniform vec4 coat;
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
  vWorld += vN0*(.035+.018*state.z);
  gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
}`;

/** The skin: the plain ward's gold glass, or the imbue's lighter one with a little of its element's coat (`id`, 0 for none). */
const fragment = (id: number) => /* glsl */ `
${glassLayers(id ? [id] : [])}
uniform vec3 state;
uniform vec4 strike;
uniform vec3 dye;
uniform float busy;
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
  float d = length(shell-strike.xyz);
  float shock = exp(-abs(d-strike.w*6.)*14.-strike.w*4.);
  float flash = exp(-d*d*5.-strike.w*12.);
  float edge = exp(-front*23.);
  float sweep = dot(shell,vec3(.65,.58,.42))-.36*sin(uTime*.88);
  float sky = smoothstep(.0,.025,sweep)*(1.-smoothstep(.025,.27,sweep));
  float glint = pow(max(0.,dot(normalize(vN),normalize(vec3(-.74,.6,.32)))),48.);
  // Bake the coat id into the shader. Interpolated ids vary by a few ulps across
  // triangles, and a dynamic branch would compile every coat for each slot.
  vec4 layer = coatOf(${id}.0,vCoat.y,u,y,y-4.45,y,5.,1.7)*(.32+.61*rim+.19*sky)*max(.6,vCoat.y);
  // Refract the highlight along fine fractures as the last charges go.
  float crack = (1.-smoothstep(.0,.045,cellEdge(vec2(u,y)*1.25)))*smoothstep(.5,.85,vnoise(vec2(u,y)))*
                (1.-smoothstep(.28,.73,hold))*(1.-lightSkin);
  float lip = exp(-abs(incidence-.29)*14.);
  float shine = crack*.8+edge*1.7+shock*1.6+flash*3.+glint*1.65+sky*(.11+.27*rim);
  float grain = vnoise(shell.xy*5.+shell.z*2.+uTime*.7);
  float weak = 1.-smoothstep(.02,.55,hold);
  float live = mix(1.,(.52+.48*smoothstep(.2,.58,grain))*(.78+.22*sin(uTime*32.)),weak);
  float scale = mix((.75+.25*hold)*live,.73*hold,lightSkin);
  // Preserve the seat fabric on broad faces. Concentrate colour in the folds
  // and along the grazing edge, with a moving reflection across the middle.
  float fresnel = pow(1.-clamp(incidence,0.,1.),2.);
  // A soldier's armour is all small folds, so there the glow keeps to the very edge; most of all on his face and pale beard.
  float border = 1.-smoothstep(mix(.13,.02,busy),mix(.53,.3,busy),incidence);
  float calm = 1.-busy*mix(.6,.88,smoothstep(.55,.66,h));
  fresnel *= calm; lip *= calm; border *= mix(1.,calm+.3,busy);
  float film = .18+.64*border+.32*fresnel;
  vec3 col = dye*(.036+border*.92+fresnel*1.4)+vec3(1.,.86,.53)*(shine+lip*.65+.23*sky);
  float a = .04+.46*border+.27*shine;
  if (lightSkin>.5) {
    col = dye*(.08+.83*border+shine)+layer.rgb*film*.48;
    a *= .64;
  }
  gl_FragColor = vec4(col+layer.rgb,min(1.,a+layer.a))*max(scale,min(1.,flash+shock));
}`;

export function surface(id: number) {
  const uniforms = {
    origin: { value: new THREE.Vector3() },
    center: { value: new THREE.Vector4() },
    ...Object.assign({}, ...LOOKS.filter((l) => l.id === id).map((l) => l.uniforms)),
    // The fire curtain's off-pane volume stays on walls. Use its heated glass here.
    uCFMode: { value: 8 },
    uCcN: { value: 0 },
    state: { value: new THREE.Vector3() },
    strike: { value: new THREE.Vector4() },
    coat: { value: new THREE.Vector4() },
    dye: { value: new THREE.Vector3() },
    busy: { value: 0 },
    uTime: { value: 0 },
  };
  return premulMaterial(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: fragment(id) }));
}
