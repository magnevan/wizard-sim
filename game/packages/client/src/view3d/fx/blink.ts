import * as THREE from 'three';
import { instance, model, pose } from '../../art/model-pose';
import { BODY_SCALE } from '../bodies';
import { knobUniforms } from './knobs3d';
import { premulMaterial } from './particles';
import type { Batch, RGB } from './standins-batch';
import type { Rec } from './standins-notes';

const K = knobUniforms('3d.shield.blink', {
  uKRim: [1, { min: 0, max: 2, help: 'Brightness at the glass edges' }],
  uKCracks: [1, { min: 0, max: 2, help: 'Gold in the departing silhouette' }],
});
const gold: RGB = [1, .36, .012], hot: RGB = [1, .94, .65];
const ramp = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);

// Bake one standing wizard, including staff, for all events. A replay can reconstruct
// its pose and facing without sampling the animated body at the moment of the jump.
function silhouette(): THREE.BufferGeometry | undefined {
  const m = model('wizard');
  if (!m) return;
  const blank = new THREE.MeshBasicMaterial();
  const inst = instance('wizard', m, () => blank);
  pose(inst, m, { move: 'walk', t: 0, face: 0, flash: false });
  inst.root.scale.setScalar(BODY_SCALE);
  inst.root.updateMatrixWorld(true);
  const points: number[] = [], indices: number[] = [], p = new THREE.Vector3();
  inst.root.traverseVisible(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry, n = g.attributes.position.count, base = points.length / 3;
    for (let i = 0; i < n; ++i) {
      o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld);
      points.push(p.x, p.y, p.z);
    }
    for (let i = 0; i < (g.index?.count ?? n); ++i) indices.push(base + (g.index?.getX(i) ?? i));
  });
  blank.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function pane(shell: boolean) {
  return premulMaterial(new THREE.ShaderMaterial({
    uniforms: { ...K.u, age: { value: 0 } },
    defines: shell ? { LANDING: 1 } : {},
    vertexShader: `
      uniform float age;
      varying vec3 vN, vEye, local;
      void main(){
        local = position;
        vec3 p = position;
        #ifdef LANDING
          float open = 1.-smoothstep(0.,.095,age);
          p.xz *= 1. + .46*open + .24*smoothstep(.11,.19,age);
        #else
          // The hem tucks in first. Opposite sides hinge toward the axis.
          float fold = smoothstep(.065,.235,age-.017*p.y);
          p.xz *= 1.-fold;
          p.y *= 1.-fold*fold;
          p.x += .54*sin(fold*3.14159)*position.z*p.y;
        #endif
        vec4 eye = modelViewMatrix*vec4(p,1.);
        vN = normalMatrix*normal;
        vEye = -eye.xyz;
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      ${K.glsl}
      uniform float age;
      varying vec3 vN, vEye, local;
      #ifndef LANDING
      float fracture(vec2 p){
        vec2 nearest = vec2(10.);
        for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
          vec2 offset = vec2(float(i),float(j));
          vec2 id = floor(p)+offset;
          vec2 d = offset+.5+.38*sin(mat2(45.7,82.1,19.3,38.4)*id)-fract(p);
          float r = length(d);
          nearest = vec2(min(nearest.x,r),min(nearest.y,max(nearest.x,r)));
        }
        float edge = nearest.y-nearest.x;
        return 1.-smoothstep(.018,.05+min(.13,fwidth(edge)),edge);
      }
      #endif
      void main(){
        vec3 n = normalize(vN);
        float rim = pow(1.-abs(dot(n,normalize(vEye))),2.);
        float shine = pow(max(0.,dot(n,normalize(vec3(-.6,.65,.5)))),16.);
        #ifdef LANDING
          float seam = abs(local.y-.82*sin(age*16.+local.x*1.4));
          float line = exp(-seam*48.)+.35*exp(-seam*10.);
          float fade = 1.-smoothstep(.105,.19,age);
          float fill = .12;
        #else
          float line = fracture(vec2(local.x+.67*local.z,local.y)*2.25)
            *smoothstep(.0,.085,age)*uKCracks;
          float fade = 1.-smoothstep(.21,.28,age);
          float fill = .58;
        #endif
        float light = uKRim*(rim*1.55+shine*.66);
        vec3 c = fill*vec3(.07,.21,.34)+light*vec3(1.3,1.18,.82)+line*vec3(1.32,.57,.04);
        gl_FragColor = vec4(c,min(1.,fill+light+line))*fade;
      }`,
  }));
}

export class Blink {
  readonly group = new THREE.Group();
  private body?: THREE.BufferGeometry;
  private readonly sphere = new THREE.SphereGeometry(1, 40, 24);
  private readonly pool: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];

  begin(): void {
    for (const mesh of this.pool) mesh.visible = false;
  }

  private glass(geo: THREE.BufferGeometry, age: number, x: number, h: number, z: number, face: number): void {
    const shell = geo === this.sphere;
    let mesh = this.pool.find(m => !m.visible && m.geometry === geo);
    if (!mesh) {
      mesh = new THREE.Mesh(geo, pane(shell));
      mesh.name = shell ? 'blink.shell' : 'blink.echo';
      mesh.renderOrder = shell ? 5 : 4;
      if (shell) mesh.scale.set(1.12, 1.58, 1.12);
      this.group.add(mesh);
      this.pool.push(mesh);
    }
    mesh.visible = true;
    mesh.material.uniforms.age.value = age;
    mesh.position.set(x, h, z);
    mesh.rotation.y = face;
  }

  draw(b: Batch, r: Rec, t: number): void {
    const { x, y, x2, y2 } = r, g = b.glowBuf;
    const h = b.ground(x2, y2);
    if (t < .28) {
      this.body ??= silhouette();
      if (this.body) this.glass(this.body, t, x, b.ground(x,y), y, -Math.atan2(y2-y, x2-x));
    }
    if (t < .19) this.glass(this.sphere, t, x2, h+1.36, y2, 0);
    const trail = 1-ramp(t,0,.21);
    if (trail > 0) {
      b.strip(g,x,y,x2,y2,.22,gold,.16*trail);
      b.strip(g,x,y,x2,y2,.072,hot,.48*trail,hot,.78*trail,.105);
    }
    const flash = (.55+.45*ramp(t,.13,.24))*(1-ramp(t,.24,.36));
    const end = 1-ramp(t,.1,.41);
    for (const [a,z,radius,f] of [[x,y,.66-.57*ramp(t,.09,.25),flash],[x2,y2,1.03+.36*ramp(t,.06,.37),end]]) {
      b.circle(g,a,z,radius,.25,[.38,.105,.006],.78*f);
      b.circle(g,a,z,radius,.155,gold,f);
      b.circle(g,a,z,radius,.075,hot,f);
    }
    b.blob(g,x,b.ground(x,y)+.1,y,.48,hot,flash);
    // A handful of four-point reflections fly free as the shell breaks.
    for (let i=0; i<7; ++i) {
      const u = ramp(t,.105+.013*(i%3),r.life-.017*(i%4));
      if (u === 0 || u === 1) continue;
      const a = i*2.4, d = .87+u*(.7+.3*Math.sin(i));
      const px = x2+d*Math.cos(a), pz = y2+d*Math.sin(a);
      const py = h+.64+(i%3)*.71+1.45*u-1.62*u*u;
      const s = .33*Math.sin(Math.PI*Math.sqrt(u));
      b.blob(g,px,py,pz,s*1.25,gold,.85);
      const point = (dx: number, dy: number): [number,number,number] => [
        px+s*(dx*b.right.x+dy*b.up.x), py+s*(dx*b.right.y+dy*b.up.y), pz+s*(dx*b.right.z+dy*b.up.z),
      ];
      b.quad(g,point(-.26,0),point(0,1.45),point(.26,0),point(0,-1.45),hot,1);
      b.quad(g,point(-1,0),point(0,.23),point(1,0),point(0,-.23),hot,1);
    }
  }

  dispose(): void {
    this.body?.dispose();
    this.sphere.dispose();
    for (const mesh of this.pool) mesh.material.dispose();
  }
}
