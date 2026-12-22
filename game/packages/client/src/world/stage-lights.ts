/** The lit stage every 3D view starts from; on its own, so the lobby's wizards (lobby-scene.ts) don't bring the kit's art along. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Lights, environment and the sun (move the sun with its target to follow the camera). */
export function setupStage(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.DirectionalLight {
  renderer.shadowMap.enabled = true;
  // three dropped PCFSoft and swaps it for PCF at the first shadow render, which changes every program's key: any
  // shader compiled before then (the warm-up) would compile again
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene.background = new THREE.Color(0x1d2027);
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  // the map is made: the generator's and the room's own buffers aren't needed again (the map is the scene's to free)
  pmrem.dispose(); room.dispose();
  scene.environmentIntensity = 0.35;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a5048, 0.9));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 }); sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  return sun;
}
