/**
 * The lobby's wizards: the game's own model, from the front, each doing its idles in the start court. The court is a
 * photograph (scripts/lobby-art.mjs), so this draws only the wizards and their shadows, on a canvas over it with the
 * same camera, light and grade (lobby-view.ts, mood.ts, the stage). It loads after the lobby is up, and the lobby works without it.
 * why: code/2026-12-22-lobby-stage
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import idlesUrl from '../../../content/assets/lobby/idles.glb?url';
import { instance, litLook, modelReady, pose, type Inst, type Model } from './art/model-pose';
import { TEAMS } from './art/px';
import { SPOTS, VIEW } from './lobby-view';
import { FxStage, GRADE, setGrade } from './view3d/fx/stage';
import { applyMood } from './world/mood';
import { setupStage } from './world/stage-lights';

/** World units per model unit (view3d/bodies.ts BODY_SCALE, which would bring the game's bodies along). */
const SCALE = 17 / 16;
/** How long a change of move takes to ease in (s), and the frames a second the wizards are drawn at. */
const EASE = 0.18, FPS = 30;
/** Seconds of standing between two idles: at least, and up to this much more. */
const REST = 2.5, REST_MORE = 4;

/**
 * What each seat does between standing still, in turn; the third sits on the trunk and dozes. `~` plays a move mirrored, so
 * the hand without the staff does it. The first is also the hello when somebody comes in.
 */
const IDLES: readonly (readonly string[])[] = [
  ['wave~', 'bow~', 'preen~'], ['wave~', 'scratch~', 'cheer~'], ['doze'], ['jump~', 'preen~', 'wave~'],
];

/** One wizard: what it is doing and since when (s). */
interface Actor { inst: Inst; spot: THREE.Group; move: string; from: number; rest: number; next: number; here: boolean }

const OTHER = (n: string): string => (n.startsWith('Left') ? `Right${n.slice(4)}` : n.startsWith('Right') ? `Left${n.slice(5)}` : n);
/** A clip with left and right changed over. */
function mirrored(c: THREE.AnimationClip): THREE.AnimationClip {
  const flip = (t: THREE.KeyframeTrack): THREE.KeyframeTrack => {
    const x = t.clone(), by = t.name.endsWith('.position') ? [-1, 1, 1] : [1, -1, -1, 1];
    x.name = OTHER(t.name); x.values = x.values.map((v, i) => v * by[i % by.length]);
    return x;
  };
  return new THREE.AnimationClip(`${c.name}~`, c.duration, c.tracks.map(flip));
}

export interface LobbyScene {
  /** Seats 0..n-1 are taken. */
  show(n: number): void;
  dispose(): void;
}

/** Draw the party on `canvas`; null if this browser can't. `still`: standing only, for people who asked for less motion. */
export async function lobbyScene(canvas: HTMLCanvasElement, still: boolean): Promise<LobbyScene | null> {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false }); } catch { return null; }
  const scene = new THREE.Scene(), stage = new FxStage(), sun = setupStage(renderer, scene);
  const mood = applyMood('golden', { renderer, scene, sun });
  scene.background = null; scene.fog = null;
  setGrade(mood.grade ?? 0); GRADE.gCut.value = 1;
  sun.position.set(...VIEW.sun).normalize().multiplyScalar(40);
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 20, far: 60 }); sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.set(-1.4, 0, -1.7); sun.position.add(sun.target.position);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.ShadowMaterial({ opacity: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const cam = new THREE.PerspectiveCamera(VIEW.fov, VIEW.w / VIEW.h, 1, 80);
  cam.position.set(...VIEW.cam); cam.lookAt(...VIEW.look);
  cam.setViewOffset(VIEW.w, VIEW.h, VIEW.shift + VIEW.drawn.x, VIEW.drawn.y, VIEW.drawn.w, VIEW.drawn.h);

  const stop = (): void => { setGrade(0); GRADE.gCut.value = 0; stage.dispose(); renderer.dispose(); renderer.forceContextLoss(); };
  let model: Model;
  try {
    const [m, idles] = await Promise.all([modelReady('wizard'), new GLTFLoader().loadAsync(idlesUrl)]);
    if (!m) { stop(); return null; }
    const clips = new Map([['walk', m.clips.get('walk')!]]);   // (a pose's guard arm is read off the walk)
    for (const c of idles.animations) { clips.set(c.name, c); clips.set(`${c.name}~`, mirrored(c)); }
    model = { ...m, clips };   // the game's own copy stays without them
  } catch (e) { console.warn('lobby: no wizards', e); stop(); return null; }

  const now = (): number => performance.now() / 1000;
  const actors: Actor[] = SPOTS.map((s) => {
    const inst = instance('wizard', model, litLook), spot = new THREE.Group();
    inst.root.scale.setScalar(SCALE);
    inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
    spot.position.set(s.x, 0, s.z); spot.visible = false; spot.add(inst.root); scene.add(spot);
    return { inst, spot, move: 'stand', from: 0, rest: 0, next: 0, here: false };
  });

  const act = (a: Actor, i: number, t: number): void => {
    const long = model.clips.get(a.move)!.duration, moves = IDLES[i];
    if (moves[0] === 'doze') { a.move = 'doze'; if (t - a.from > long) a.from = t; return; }
    if (still) return;
    if (a.move === 'stand') { if (t > a.rest) { a.move = moves[a.next++ % moves.length]; a.from = t; } else if (t - a.from > long) a.from = t; }
    else if (t - a.from > long) { a.move = 'stand'; a.from = t; a.rest = t + REST + Math.random() * REST_MORE; }
  };

  let drawn = 0, asked = 0, off = false;
  const draw = (): void => {
    asked = requestAnimationFrame(draw);
    const t = now(), w = canvas.clientWidth, h = canvas.clientHeight;
    if (t - drawn < 1 / FPS - 0.004 || !w || !h) return;
    drawn = t;
    const pr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); }
    actors.forEach((a, i) => {
      if (!a.here) return;
      act(a, i, t);
      pose(a.inst, model, {
        move: a.move, t: still && a.move !== 'doze' ? 0 : t - a.from, face: Math.PI / 2 + SPOTS[i].turn, flash: false, seat: TEAMS[i],
        guardUp: 1, hl: EASE, now: t, ...(a.move === 'doze' ? { props: [] } : {}),   // (guardUp: the left arm is the clip's, not held for a guard)
      }, `lobby:${i}`);
    });
    stage.render(renderer, scene, cam);
  };
  asked = requestAnimationFrame(draw);

  return {
    show(n) {
      actors.forEach((a, i) => {
        const here = i < n;
        // somebody new says hello; the ones already here when you came in start out of step
        if (here && !a.here) { a.move = 'stand'; a.from = now() - i; a.rest = now() + 0.4 + i * 0.9; a.next = 0; }
        a.here = a.spot.visible = here;
      });
    },
    dispose() { if (off) return; off = true; cancelAnimationFrame(asked); stop(); },
  };
}
