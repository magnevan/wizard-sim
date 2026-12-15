import * as THREE from 'three';
import { sceneX, sceneZ } from '../scene-map';
import { premulMaterial } from './particles';

function silhouette() {
  return premulMaterial(new THREE.ShaderMaterial({
    uniforms: { shift: { value: new THREE.Vector3() }, strength: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <skinning_pars_vertex>
      uniform vec3 shift;
      varying float rim;
      void main() {
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec3 p = (modelMatrix * vec4(transformed, 1.)).xyz + shift;
        vec4 eye = viewMatrix * vec4(p, 1.);
        rim = pow(1. - abs(dot(normalize(normalMatrix * objectNormal), normalize(eye.xyz))), 2.);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      varying float rim;
      uniform float strength;
      void main() {
        vec3 color = mix(vec3(.34,.09,.82), vec3(1.22,.84,1.95), rim);
        gl_FragColor = vec4(color, .88) * strength;
      }`,
  }));
}

/** Share the wearer's pose. Only the trail positions come from earlier ticks. */
export class HasteEchoes {
  readonly group = new THREE.Group();
  private slots: { source: THREE.Mesh; mesh: THREE.Mesh; material: THREE.ShaderMaterial }[] = [];
  private used = 0;

  begin() {
    for (const slot of this.slots) slot.mesh.visible = false;
    this.used = 0;
  }

  draw(source: THREE.Mesh, x: number, y: number, z: number, strength: number) {
    if (strength <= 0) return;
    let slot = this.slots[this.used];
    if (!slot || slot.source !== source) {
      if (slot) slot.mesh.removeFromParent();
      const material = slot?.material ?? silhouette();
      const mesh = source.clone(false);
      mesh.name = 'haste.echo';
      mesh.material = material;
      mesh.matrixAutoUpdate = mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = false;
      this.group.add(mesh);
      slot = this.slots[this.used] = { source, mesh, material };
    }
    this.used++;
    source.updateWorldMatrix(true, false);
    slot.mesh.matrix.copy(source.matrixWorld);
    slot.mesh.matrixWorldNeedsUpdate = true;
    slot.mesh.visible = true;
    slot.material.uniforms.shift.value.set(x - sceneX(0), y, z - sceneZ(0));
    slot.material.uniforms.strength.value = strength;
  }

  dispose() {
    for (const slot of this.slots) slot.material.dispose();
    this.slots.length = 0;
    this.group.clear();
  }
}
