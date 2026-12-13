import * as THREE from 'three';
import { sceneX, sceneZ } from '../scene-map';
import { premulMaterial } from './particles';
import type { StandinFrame } from './standins';

function outline() {
  return premulMaterial(new THREE.ShaderMaterial({
    uniforms: { origin: { value: new THREE.Vector3() }, floorY: { value: 0 }, age: { value: 0 }, light: { value: 1 } },
    vertexShader: `
      #include <skinning_pars_vertex>
      uniform vec3 origin;
      uniform float floorY;
      varying float h;
      varying vec3 normalV, eye;
      void main() {
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec3 p = (modelMatrix * vec4(transformed, 1.)).xyz - origin;
        h = p.y - floorY;
        normalV = normalize(normalMatrix * objectNormal);
        vec3 v = (viewMatrix * vec4(p, 1.)).xyz;
        eye = -v;
        gl_Position = projectionMatrix * vec4(v + normalV * .043, 1.);
      }`,
    fragmentShader: `
      uniform float age, light;
      varying float h;
      varying vec3 normalV, eye;
      void main() {
        float front = 3.2 * smoothstep(0., .23, age);
        float reveal = smoothstep(-.05, .04, front - h);
        float line = 1. - smoothstep(.25, .61, abs(dot(normalize(normalV),normalize(eye))));
        float sweep = 1. - smoothstep(.01,.16, abs(front - h));
        float intro = 1. - smoothstep(.23, .48, age);
        float a = max(line, max(sweep, .49 * intro)) * reveal;
        vec3 c = mix(vec3(.46,.006,.93), vec3(1.9,.89,3.2), max(sweep,line*line));
        gl_FragColor = vec4(c * light, min(light,1.)) * a;
      }`,
  }));
}

/** Share the rig and geometry with the posed wizard, as for the ward shell. */
export class DoubleLines {
  readonly group = new THREE.Group();
  private shells = new Map<number, { source: THREE.Mesh; mesh: THREE.Mesh; mat: THREE.ShaderMaterial }>();

  begin(): void { for (const s of this.shells.values()) s.mesh.visible = false; }

  draw(f: StandinFrame, seat: number, d: number, g: number, age: number, light: number): void {
    const source = f.wardMesh?.(d);
    if (!source || !light) return;
    let slot = this.shells.get(seat);
    if (slot?.source !== source) {
      slot?.mesh.removeFromParent();
      slot?.mat.dispose();
      const mesh = source.clone(false), mat = outline();
      mesh.name = 'sigil.double';
      mesh.material = mat;
      mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.castShadow = mesh.receiveShadow = false;
      slot = { source, mesh, mat };
      this.shells.set(seat, slot);
      this.group.add(mesh);
    }
    source.updateWorldMatrix(true, false);
    const { mesh, mat } = slot;
    mesh.visible = true;
    mesh.matrix.copy(source.matrixWorld);
    mesh.matrixWorldNeedsUpdate = true;
    mat.uniforms.origin.value.set(sceneX(0), 0, sceneZ(0));
    mat.uniforms.floorY.value = g;
    mat.uniforms.age.value = age;
    mat.uniforms.light.value = light;
    f.showDouble?.(d, age >= .23);
  }

  dispose(): void {
    for (const s of this.shells.values()) s.mat.dispose();
    this.shells.clear();
    this.group.clear();
  }
}
