import { EL } from '@wizard-sim/sim';
import * as THREE from 'three';
import { instance, model, pose } from '../../art/model-pose';
import { BODY_SCALE } from '../bodies';
import { knobUniforms } from './knobs3d';
import { premulMaterial } from './particles';
import type { Batch, RGB } from './standins-batch';
import { LIFE, type Rec } from './standins-notes';
import { DashTrail } from './dash-trail';

const K = knobUniforms('3d.shield.blink', {
  uKRim: [1, { min: 0, max: 2, help: 'Brightness at the glass edges' }],
  uKCracks: [1, { min: 0, max: 2, help: 'Gold in the departing silhouette' }],
});
/** s a returning player's figure takes to fade. */
const BACK_S = LIFE.back;
/** s a refused Blink's figure takes to get there: the way it goes catches the eye. */
const DART = .13;
/** u: nearer than this the figure isn't drawn in front of what hides it, or it would cover you as well. */
const NEAR = 3;
const gold: RGB = [1, .36, .012], hot: RGB = [1, .94, .65];
const ramp = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);

// Bake one standing wizard, including staff, for all events. A replay can reconstruct
// its pose and facing without sampling the animated body at the moment of the jump.
export function silhouette(move = 'walk', t = 0): THREE.BufferGeometry | undefined {
  const m = model('wizard');
  if (!m) return;
  const blank = new THREE.MeshBasicMaterial();
  const inst = instance('wizard', m, () => blank);
  pose(inst, m, { move, t, face: 0, flash: false });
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

function pane() {
  return premulMaterial(new THREE.ShaderMaterial({
    uniforms: { ...K.u, age: { value: 0 }, still: { value: 0 }, mark: { value: 0 }, pull: { value: 0 } },
    vertexShader: `
      uniform float age, still, mark, pull;
      varying vec3 vN, vEye, local;
      void main(){
        local = position;
        vec3 p = position;
        // The hem tucks in first. Opposite sides hinge toward the axis.
        float fold = smoothstep(.065,.235,age-.017*p.y)*(1.-still);
        p.xz *= 1.-fold;
        p.y *= 1.-fold*fold;
        p.x += .54*sin(fold*3.14159)*position.z*p.y;
        vec4 eye = modelViewMatrix*vec4(p,1.);
        vN = normalMatrix*normal;
        vEye = -eye.xyz;
        gl_Position = projectionMatrix*eye;
        // A refused Blink's figure is drawn where it stands, but sorted as if nearer: the brute that stopped it doesn't hide it.
        vec4 near = projectionMatrix*vec4(eye.xy,eye.z+pull,1.);
        gl_Position.z = mix(gl_Position.z,near.z/near.w*gl_Position.w,step(.01,pull));
      }`,
    fragmentShader: `
      ${K.glsl}
      uniform float age, still, mark;
      varying vec3 vN, vEye, local;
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
      void main(){
        vec3 n = normalize(vN);
        float rim = pow(1.-abs(dot(n,normalize(vEye))),2.);
        float shine = pow(max(0.,dot(n,normalize(vec3(-.6,.65,.5)))),16.);
        float line = fracture(vec2(local.x+.67*local.z,local.y)*2.25)
          *smoothstep(.0,.085,age)*uKCracks*(1.-still);
        float fade = mix(1.-smoothstep(.21,.28,age), 1.-smoothstep(0.,1.,age/${BACK_S.toFixed(2)}), still);
        float fill = .58;
        float light = uKRim*(rim*1.55+shine*.66);
        vec3 c = fill*vec3(.07,.21,.34)+light*vec3(1.3,1.18,.82)+line*vec3(1.32,.57,.04);
        // A refused Blink's figure has to be found in a panic, on pale stone too: smoked glass with a gold edge, holding before it fades.
        float edge = min(1.,rim*rim*2.4+shine*.3);
        vec3 dark = mix(vec3(.02,.012,.02),vec3(2.1,1.05,.14),edge); // (no colour of a player's robe)
        c = mix(c,dark,mark);
        fade = mix(fade,1.-smoothstep(.55,1.,age/${LIFE.ghost.toFixed(2)}),mark);
        gl_FragColor = vec4(c,min(1.,mix(fill,.94,mark)+light+line))*fade;
      }`,
  }));
}

/** What the first pane holds until a blink: the attributes a silhouette has (they are part of a program's key), no triangles. */
const BLANK = new THREE.BufferGeometry()
  .setAttribute('position', new THREE.Float32BufferAttribute([], 3))
  .setAttribute('normal', new THREE.Float32BufferAttribute([], 3));

export class Blink {
  readonly group = new THREE.Group();
  private body?: THREE.BufferGeometry;
  private readonly trail = new DashTrail();
  private readonly pool: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];

  /** The first pane is made with the effects, not at the first blink: the loading screen compiles it. why: code/2026-12-22-fight-programs */
  constructor() { this.add(BLANK); this.group.add(this.trail.group); }

  private add(geo: THREE.BufferGeometry): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const mesh = new THREE.Mesh(geo, pane());
    mesh.name = 'blink.echo';
    mesh.renderOrder = 4;
    mesh.visible = false;
    this.group.add(mesh);
    this.pool.push(mesh);
    return mesh;
  }

  /** `dark`: how dark the hour is (SpellLights.dark). */
  begin(dark = 0): void {
    for (const mesh of this.pool) mesh.visible = false;
    this.group.visible = false; // (nothing of it is walked while nobody Blinks)
    this.trail.dark = dark;
    this.trail.begin();
  }

  private glass(geo: THREE.BufferGeometry, age: number, x: number, h: number, z: number, face: number, still = 0, mark = 0, pull = 0): void {
    const mesh = this.pool.find(m => !m.visible) ?? this.add(geo);
    mesh.geometry = geo;
    this.group.visible = mesh.visible = true;
    mesh.material.uniforms.age.value = age; mesh.material.uniforms.still.value = still; mesh.material.uniforms.mark.value = mark; mesh.material.uniforms.pull.value = pull;
    mesh.material.depthWrite = mark > 0; // (one clean outline instead of every layer at once)
    mesh.position.set(x, h, z);
    mesh.rotation.y = face;
  }

  /** A player back after a dropped connection (sim quiet.ts): their figure fades where they were left. Where they stand now, a rim of light fades off them (standins-notes.ts backGlow). */
  back(b: Batch, r: Rec, t: number): void {
    this.body ??= silhouette();
    if (!this.body || t >= BACK_S) return;
    this.glass(this.body, t, r.x, b.ground(r.x, r.y), r.y, -r.r * Math.PI * 2, 1); // (the note's r: which way they face, in turns)
  }

  /** A Blink that was refused (sim cast.ts blinkShort): your figure darts from you to where it could have gone, and stands there for a moment. With no way at all it is on you, and gone sooner. */
  ghost(b: Batch, r: Rec, t: number): void {
    this.body ??= silhouette();
    if (r.r < .8) t += LIFE.ghost / 2; // (the note's r: how far it goes)
    if (!this.body || t >= LIFE.ghost) return;
    const k = ramp(t, 0, DART), x = r.x + (r.x2 - r.x) * k, y = r.y + (r.y2 - r.y) * k;
    this.glass(this.body, t, x, b.ground(x, y), y, -Math.atan2(r.y2 - r.y, r.x2 - r.x), 1, 1, r.r > NEAR ? 6 : 0);
  }

  draw(b: Batch, r: Rec, t: number): void {
    if (r.run) { this.group.visible = true; this.trail.draw(b, r, t); return; }
    const { x, y, x2, y2 } = r, g = b.glowBuf;
    if (t < .28) {
      this.body ??= silhouette();
      if (this.body) this.glass(this.body, t, x, b.ground(x,y), y, -Math.atan2(y2-y, x2-x));
    }
    // A lotus hides the departing silhouette. Carry its fire up around the returning wizard.
    if (r.look === EL.fire && t < .4) {
      const base = b.ground(x2, y2), k = t / .4;
      for (let i = 0; i < 24; i++) {
        const a = i * 2.4 + k, radius = .85 + .25 * Math.sin(i * 7);
        const px = x2 + radius * Math.cos(a), pz = y2 + radius * Math.sin(a);
        const h = base + .22 + (2 + i % 5) * k;
        b.blob(g, px, h, pz, .22, gold, 1 - k);
        b.blob(g, px, h, pz, .09, hot, 1 - k);
      }
    }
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
  }

  dispose(): void {
    this.body?.dispose();
    this.trail.dispose();
    for (const mesh of this.pool) mesh.material.dispose();
  }
}
