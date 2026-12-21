import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import wizMeta from '../../../../content/assets/models/wizard.json';
import { M, kitMat, loadKitArt, setupStage } from '../world/kit-render';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => Number(q.get(k) ?? d);

export async function foliageStage(size?: number[]) {
  const renderer = new THREE.WebGLRenderer({ antialias: !size, preserveDrawingBuffer: true });
  renderer.setPixelRatio(size ? 1 : Math.min(devicePixelRatio, 2));
  renderer.setSize(size?.[0] ?? innerWidth, size?.[1] ?? innerHeight);
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const sun = setupStage(renderer, scene);
  scene.background = new THREE.Color(0x2a2d33);
  await loadKitArt();

  // ---- the stage, in metres (the world group scales it to the kit's u) ----
  const world = new THREE.Group(); world.scale.setScalar(M); scene.add(world);
  const flat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92 });
  const stone = kitMat('ashlar') ?? flat(0xd8c8b0), smooth = kitMat('smooth-stone') ?? flat(0xe2d6c2), paving = kitMat(q.get('floor') ?? 'plaza') ?? flat(0xc9b9a4);
  const soil = kitMat('dirt') ?? flat(0x5a4636), lawn = kitMat('lawn') ?? flat(0x6f8f55);
  function box(m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m);
    b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); b.castShadow = b.receiveShadow = true; world.add(b); return b;
  }
  const WALL_Z = -4.4, WALL_H = 3;
  box(paving, -22, 22, -0.5, 0, WALL_Z, 14);                              // the court's floor
  box(stone, -22, 22, -0.5, WALL_H, -14, WALL_Z);                         // the terrace above, its face the retaining wall
  box(paving, -22, 22, WALL_H, WALL_H + 0.01, -14, WALL_Z - 0.3);
  box(smooth, -22, 22, WALL_H, WALL_H + 0.15, WALL_Z - 0.34, WALL_Z + 0.12);   // coping
  box(stone, -22, 22, WALL_H + 0.15, WALL_H + 0.95, WALL_Z - 0.28, WALL_Z - 0.02);   // parapet
  box(smooth, -22, 22, WALL_H + 0.95, WALL_H + 1.07, WALL_Z - 0.34, WALL_Z + 0.04);
  /** A stone trough against the wall, x0 to x1, with soil; returns its soil height. */
  function trough(x0: number, x1: number, depth = 0.9, h = 0.45) {
    box(smooth, x0, x1, 0, h, WALL_Z, WALL_Z + depth); box(smooth, x0 - 0.04, x1 + 0.04, h - 0.08, h + 0.02, WALL_Z, WALL_Z + depth + 0.04);
    box(soil, x0 + 0.08, x1 - 0.08, h, h + 0.03, WALL_Z + 0.04, WALL_Z + depth - 0.08); return h + 0.03;
  }
  function planter(x: number, z: number, s = 0.7, h = 0.6) {
    box(smooth, x - s / 2, x + s / 2, 0, h, z - s / 2, z + s / 2); box(smooth, x - s / 2 - 0.04, x + s / 2 + 0.04, h - 0.1, h + 0.02, z - s / 2 - 0.04, z + s / 2 + 0.04);
    box(soil, x - s / 2 + 0.07, x + s / 2 - 0.07, h, h + 0.03, z - s / 2 + 0.07, z + s / 2 - 0.07); return h + 0.03;
  }

  // ---- the wizard, for scale (1.74 m) ----
  let mixer: THREE.AnimationMixer | undefined;
  const wizard = new THREE.Group();
  const pending: Promise<unknown>[] = [];
  const modelUrls = import.meta.glob<string>('../../../../content/assets/models/wizard.glb', { eager: true, query: '?url', import: 'default' });
  if (q.get('wiz') !== '0') pending.push(new GLTFLoader().loadAsync(Object.values(modelUrls)[0]).then((g) => {
    const o = g.scene; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = true; });
    const show = new Set<string>(wizMeta.show ?? []), norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const hide = new Set((wizMeta.props ?? []).filter((pr) => !show.has(pr.name ?? '')).map((pr) => norm(pr.node)));
    o.traverse((c) => { if (hide.has(norm(c.name))) c.visible = false; });
    const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), k = 1.74 / s.y;
    o.scale.setScalar(k); o.position.y = -b.min.y * k;
    if (q.get('walk') === '1') {
      mixer = new THREE.AnimationMixer(o);
      mixer.clipAction(THREE.AnimationClip.findByName(g.animations, 'walk')!).play();
    }
    const holder = wizard; holder.add(o); holder.position.set(num('wx', -2), 0, num('wz', -1.6)); holder.rotation.y = 0.4; world.add(holder);
  }));

  // ---- the camera: the game's ----
  const PITCH = THREE.MathUtils.degToRad(num('pitch', 46)), YAW = THREE.MathUtils.degToRad(num('yaw', 0)), VIEW_H = num('view', 26);
  const cam = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.5, 500);
  const target = new THREE.Vector3(num('x', 0) * M, 1.2 * M, num('z', 0) * M);
  function frame(view = VIEW_H) {
    cam.aspect = size ? size[0] / size[1] : innerWidth / innerHeight; cam.updateProjectionMatrix();
    const dist = (view * Math.sin(PITCH)) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    const back = new THREE.Vector3(Math.sin(YAW), 0, Math.cos(YAW)).multiplyScalar(Math.cos(PITCH) * dist).add(new THREE.Vector3(0, Math.sin(PITCH) * dist, 0));
    cam.position.copy(target).add(back); cam.lookAt(target);
    sun.position.copy(target).add(new THREE.Vector3(-30, 40, 22)); sun.target.position.copy(target);
  }
  if (!size) addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); frame(); });
  frame();

  return { renderer, scene, sun, world, lawn, trough, planter, WALL_Z, WALL_H, pending, cam, target, frame, wizard, walk: (t: number) => mixer?.setTime(t) };
}
