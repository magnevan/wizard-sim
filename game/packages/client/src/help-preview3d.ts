/**
 * The help panel's live preview (help-panel.ts): the chosen row's spell (or hands move) cast by a real wizard at a
 * dummy, over and over, in a small world of its own, drawn by the 3D game's own bodies (view3d/bodies.ts) and effects
 * (view3d/spells3d.ts), so it looks exactly as the cast does in play.
 *
 * The preview has its own World, scene, bodies and effects, and draws with the game's renderer into a box of the
 * canvas after the game's frame (FxStage.render's box), so it shares the game's compiled shaders and needs no second
 * WebGL context. It never touches the game's world. The one piece of sim module state a hit leaves behind (the hit
 * kind, hit.ts) is put back after every preview step; test/help-preview-isolation.test.ts checks the game's hash.
 *
 * It costs nothing while the panel is shut: help-panel.ts builds it as the panel opens, steps and draws it only while
 * open, and frees it a second after the panel shuts. While open it stays light: effects for seat 0 alone, a picture on the panel's own art grid, and a
 * fresh picture at most REDRAW_HZ times a second (the frames between show the last one again, since the game's frame
 * covers the box). why: code/2026-12-13-help-preview-shared-renderer
 */
import * as THREE from 'three';
import {
  KEYED_EL, KIND, MAX_SEATS, NO_INPUT, QUEUE_MAX, createWorld, devRefillRunes, hitKindNow, restore, setHitKind, snapshot, step,
  type PlayerInput, type Snapshot, type World,
} from '@wizard-sim/sim';
import { PERIOD, demoInput, type Demo } from './demo';
import { setupStage } from './lab/kit-render';
import { setLiveScope } from './art/model-pose';
import { Bodies3D } from './view3d/bodies';
import { Spells3D } from './view3d/spells3d';
import { FOV, PITCH } from './view3d/camera3d';
import { sceneX, sceneZ } from './view3d/scene-map';

/** Where the preview's wizard and its dummy stand (sim u): the Sanctum's middle dummy, with the wizard to its west. */
const WIZ: [number, number] = [-2.6, -5], DUMMY: [number, number] = [0, -5];
/** A Retreat preview: the wizard starts this much nearer the dummy, and the camera looks this far back (u). */
const RETREAT_START = 1.0, RETREAT_LOOK = 1.6;
/** Ground in view, top to bottom (u): the wizard, the dummy and a ring round either fit. */
const VIEW_H = 6.5;
/** Fresh pictures a second; the sim and the poses still step at 60. */
const REDRAW_HZ = 30;

/** What a preview copies from the player before each loop (their weapon and guard, for the hands' moves). */
export type Setup = (w: World) => void;

export class Preview3D {
  private scene = new THREE.Scene();
  private sun: THREE.DirectionalLight;
  private cam = new THREE.PerspectiveCamera(FOV, 2, 0.5, 200);
  private floor: THREE.Mesh;
  private world: World;
  private start: Snapshot;
  private bodies: Bodies3D;
  private spells: Spells3D;
  private demo: Demo | null = null;
  private setup: Setup | null = null;
  private framing: 'retreat' | null = null;
  private tick = 0;
  private loaded = false;
  private alpha = 0;
  /** When the last fresh picture was drawn (ms), and into which box. */
  private drawnAt = -1e9;
  private drawnBox = '';

  constructor(renderer: THREE.WebGLRenderer) {
    this.sun = setupStage(renderer, this.scene);
    // a small box needs no 4096 shadow map
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x8f877b, roughness: 0.95 }));
    this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.world = createWorld(11, 1, { room: 'sanctum' });
    const b = this.world.bodies;
    // one dummy, in front of the wizard: the others would wander into view
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.dummy && (Math.abs(b.x[i] - DUMMY[0]) > 0.1 || Math.abs(b.y[i] - DUMMY[1]) > 0.1)) b.kind[i] = KIND.none;
    b.x[0] = WIZ[0]; b.y[0] = WIZ[1]; b.face[0] = 0;
    // every element's pool as deep as a queue, so any row can be cast
    const own = this.world.mode;
    this.world.mode = { ...own, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
    devRefillRunes(this.world, 0);
    this.start = snapshot(this.world);
    this.bodies = new Bodies3D(this.scene);
    this.spells = new Spells3D(this.scene, () => 0, { seats: 1 });
    this.spells.stage.pixelated = true;
    void this.spells.load().then(() => { this.loaded = true; });
  }

  /** The effects have loaded: the box can be drawn. */
  get ready(): boolean { return this.loaded; }

  /** Plays this demo from the start, after `setup` (re-run every loop). */
  play(demo: Demo, setup: Setup | null, framing: 'retreat' | null = null): void {
    this.demo = demo; this.setup = setup; this.framing = framing;
    this.reset();
  }

  private reset(): void {
    const clock = this.world.clock[0];
    restore(this.world, this.start);
    // time keeps going forward for the view (its effects and poses are keyed by sim time)
    this.world.clock[0] = clock + 1;
    this.setup?.(this.world);
    devRefillRunes(this.world, 0);
    if (this.framing === 'retreat') this.world.bodies.x[0] = WIZ[0] + RETREAT_START;
    // a fresh set of bodies, so the wizard doesn't glide back to its start; the effects forget the last loop
    this.bodies.dispose();
    this.bodies = new Bodies3D(this.scene);
    this.spells.reset();
    this.tick = 0;
  }

  /** n sim steps, the view told round each as the game's loop does. */
  steps(n: number, alpha: number): void {
    this.alpha = alpha;
    if (!this.demo || !this.loaded) return;
    const loop = PERIOD * (this.demo.seq?.length ?? 1);
    const inputs: PlayerInput[] = new Array(MAX_SEATS).fill(NO_INPUT);
    const kind = hitKindNow();
    for (let k = 0; k < n; k++) {
      if (this.tick >= loop) this.reset();
      inputs[0] = demoInput(this.world, this.tick, 0, this.demo);
      this.bodies.beforeStep(this.world);
      step(this.world, inputs);
      this.bodies.afterStep(this.world);
      this.spells.afterStep(this.world);
      this.tick++;
    }
    setHitKind(kind);
  }

  /**
   * Draws the preview into `box` (CSS px from the canvas's bottom left) of the renderer's canvas, one picture pixel to
   * every `px` CSS px (the panel's art scale), scaled up by the nearest pixel.
   */
  draw(renderer: THREE.WebGLRenderer, box: { x: number; y: number; w: number; h: number }, now: number, px = 1): void {
    if (!this.loaded || box.w < 8 || box.h < 8) return;
    const key = `${box.x},${box.y},${box.w},${box.h}`;
    // a little slack, so a 60 Hz display alternates rather than drifting
    if (key === this.drawnBox && now - this.drawnAt < 1000 / REDRAW_HZ - 4) { this.spells.stage.present(renderer, box); return; }
    this.drawnAt = now; this.drawnBox = key;
    this.spells.stage.resolution = 1 / (px * renderer.getPixelRatio());
    const w = this.world;
    const toScene = (x: number, y: number) => new THREE.Vector3(sceneX(x), 0, sceneZ(y));
    // the camera stays on the scene, between the wizard and the dummy (further back for a Retreat)
    const mx = (WIZ[0] + DUMMY[0]) / 2 - (this.framing === 'retreat' ? RETREAT_LOOK : 0);
    const look = toScene(mx, WIZ[1]).setY(0.9);
    this.cam.aspect = box.w / box.h; this.cam.updateProjectionMatrix();
    const dist = (VIEW_H * Math.sin(PITCH)) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.cam.position.set(look.x, look.y + Math.sin(PITCH) * dist, look.z + Math.cos(PITCH) * dist);
    this.cam.lookAt(look); this.cam.updateMatrixWorld();
    this.floor.position.copy(toScene(mx, WIZ[1]));
    this.sun.position.copy(look).add(new THREE.Vector3(-30, 40, 22)); this.sun.target.position.copy(look);
    // its own blend memory: seat 0 here would otherwise share the game's seat 0 wizard's
    setLiveScope('help|');
    try { this.bodies.update(w, this.alpha, now, toScene); } finally { setLiveScope(''); }
    this.spells.frame(w, w.clock[0] / 60, {
      alpha: this.alpha, localSeat: 0, cam: this.cam,
      castAt: (i) => { const p = this.bodies.castAt(i); return p ? [p.x - sceneX(0), p.y, p.z - sceneZ(0)] : null; },
    });
    this.spells.render(renderer, this.scene, this.cam, box);
  }

  /** Frees everything the preview made on the GPU and in the heap; it can't be drawn after. */
  dispose(): void {
    // the renderer keeps every geometry and material it has drawn until it is disposed, and the effects' own dispose()
    // misses some, #145: so every one left in the effects' scenes goes too, once (the bodies' models are shared)
    const left = new Set<THREE.BufferGeometry | THREE.Material>();
    const gone = (e: { target: unknown }) => left.delete(e.target as THREE.Material);
    for (const root of [this.spells.stage.scene, this.spells.stage.distort, this.spells.lightRoot]) root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) left.add(m.geometry);
      for (const x of m.material ? [m.material].flat() : []) left.add(x);
    });
    for (const x of left) x.addEventListener('dispose', gone);
    this.bodies.dispose();
    this.spells.dispose();
    for (const x of left) { x.removeEventListener('dispose', gone); x.dispose(); }
    this.floor.geometry.dispose(); (this.floor.material as THREE.Material).dispose();
    this.scene.environment?.dispose(); this.scene.environment = null;
    this.sun.shadow.dispose();
    this.loaded = false; this.demo = null; this.setup = null;
  }
}
