// What a scene leaves behind when the next one is built (kit-scene.ts clear).
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { disposeKit } from '../src/world/kit-render';

it("lets go of the shade's picture round a building, also in a copy, and of no shared material", () => {
  const gone: string[] = [], heard = <T extends THREE.Texture | THREE.Material | THREE.BufferGeometry>(name: string, x: T): T => { (x as THREE.EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => gone.push(name)); return x; };
  const wall = new THREE.Mesh(heard('wall', new THREE.BufferGeometry()), heard('stone', new THREE.MeshBasicMaterial()));
  const shade = new THREE.Mesh(heard('plane', new THREE.BufferGeometry()), heard('shade', new THREE.MeshBasicMaterial({ alphaMap: heard('picture', new THREE.Texture()) })));
  shade.userData.contact = true;
  disposeKit(new THREE.Group().add(wall, shade).clone());
  expect(gone.sort()).toEqual(['picture', 'plane', 'shade', 'wall']);
});
