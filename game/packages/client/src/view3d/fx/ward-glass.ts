import * as THREE from 'three';
import { glassLayers, LOOKS } from './force-field';
import { premulMaterial } from './particles';

const vertexShader = /* glsl */ `
uniform vec4 state, strike, coat;
varying vec3 vWorld, vN0, vN, shell;
varying vec4 vWall, vCoat;
varying float vIntro;
void main(){
  vWall = vec4(state.x,0.,0.,-1.);
  vCoat = coat;
  vIntro = 1.-smoothstep(0.,.38,state.y);
  shell = position;
  float d = length(position-strike.xyz);
  float wave = (d-strike.w*6.)*6.;
  float bend = .13*exp(-wave*wave-strike.w*4.);
  vec3 p = position*(1.+bend+.065*sin(16.*state.y)*vIntro);
  // Round shoulders, tucked crown and a slightly flared hem.
  p.xz *= 1.-.16*p.y+.11*pow(abs(p.y),2.);
  vWorld = (modelMatrix*vec4(p,1.)).xyz;
  vN0 = normalize(vec3(position.x,.01,position.z));
  vN = normalize(normalMatrix*normal);
  gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.);
}`;

const fragment = (ids: number[]) => /* glsl */ `
${glassLayers(ids)}
uniform vec4 state, strike, extras;
uniform vec3 dye;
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
  float power = max(.6,vCoat.y);
  vec4 layer = coatOf(vCoat.x,vCoat.y,u,y,y-4.45,y,5.,seed);
  vec4 second = coatOf(vCoat.z,vCoat.w,u,y,y-4.45,y,5.,seed+3.);
  layer = layer*(1.-second.a*.6)+second*.6;
  ${ids.length > 2 ? 'layer += coatOf(extras.x,extras.y,u,y,y-4.45,y,5.,seed+6.)*.45;' : ''}
  ${ids.length > 3 ? 'layer += coatOf(extras.z,extras.w,u,y,y-4.45,y,5.,seed+9.)*.36;' : ''}
  layer *= (.32+.61*rim+.19*sky)*power;
  // Refract the highlight along fine fractures as the last charges go.
  float crack = (1.-smoothstep(.0,.045,cellEdge(vec2(u,y)*1.25)))*smoothstep(.5,.85,vnoise(vec2(u,y)))*
                (1.-smoothstep(.28,.73,hold))*(1.-lightSkin);
  float band = exp(-abs(incidence-.42)*19.);
  float lip = exp(-abs(incidence-.29)*14.);
  float catchLight = pow(.5+.5*sin(u*1.9+y*1.2-uTime*2.),4.);
  float shine = crack*.8+edge*1.7+shock*1.6+flash*3.+glint*1.65+sky*(.11+.27*rim);
  float grain = vnoise(shell.xy*5.+shell.z*2.+uTime*.7);
  float weak = 1.-smoothstep(.02,.55,hold);
  float live = mix(1.,(.52+.48*smoothstep(.2,.58,grain))*(.78+.22*sin(uTime*32.)),weak);
  float a = .065+rim*1.2+band*.7+lip*.46+shine*.6;
  vec3 col = dye*(.046+rim*(.16+.19*grain)+band*.28+lip*(1.+catchLight))+mix(dye,vec3(1.),.72)*shine;
  col += mix(dye,vec3(1.),.76)*lip*(.36+catchLight*1.5);
  // A slow double thread of Life travels from hem to shoulders.
  float lift = h-fract(age*.47)*1.6+.3+.09*sin(u*1.4+age*2.);
  float mend = state.w*(exp(-abs(lift)*32.)+.4*exp(-abs(lift+.09)*45.));
  col += vec3(.57,1.,.19)*mend*(.32+rim);
  float scale = mix((.75+.25*hold)*live,.73*hold,lightSkin);
  gl_FragColor = vec4(col+layer.rgb,min(1.,a+layer.a))*max(scale,min(1.,flash+shock));
}`;

export function surface(ids: number[]) {
  const uniforms = {
    ...Object.assign({}, ...LOOKS.filter((l) => ids.includes(l.id)).map((l) => l.uniforms)),
    // The fire curtain's off-pane volume stays on walls. Use its heated glass here.
    uCFMode: { value: 8 },
    uCcN: { value: 0 },
    extras: { value: new THREE.Vector4() },
    state: { value: new THREE.Vector4() },
    strike: { value: new THREE.Vector4() },
    coat: { value: new THREE.Vector4() },
    dye: { value: new THREE.Vector3() },
    uTime: { value: 0 },
  };
  return premulMaterial(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: fragment(ids) }));
}
