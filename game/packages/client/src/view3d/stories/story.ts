/**
 * How a land's story plugs into the 3D view. A story keeps its own things to draw, how its people move and where the camera leans in one
 * file of this folder, and joins the list in index.ts; view3d.ts goes through that list and knows no story by name.
 * why: code/2026-12-31-stories-plug-into-the-view
 */
import type * as THREE from 'three';
import type { World } from '@wizard-sim/sim';
import type { Bodies3D } from '../bodies';
import type { Camera3D } from '../camera3d';
import type { BodyFx } from '../fx/infusion';
import type { Glow } from '../fx/lights';
import type { KitScene } from '../kit-scene';
import type { WadeView } from '../wade';

/** What a story draws with: the same for as long as the view lives. */
export interface StoryStage {
  readonly scene: THREE.Scene;
  /** The effects' scene, and what is seen through the water (fx/stage.ts). */
  readonly fx: THREE.Scene;
  readonly through: THREE.Scene[];
  readonly renderer: THREE.WebGLRenderer;
  readonly bodies: Bodies3D;
  readonly kit: KitScene;
  readonly camera: Camera3D;
  /** A light for this frame (fx/lights.ts). */
  readonly glow: Glow;
  /** Has a mesh's program made ahead of its first use (FirstUse.later). */
  readonly later: (mesh: THREE.Mesh) => void;
}

/** One frame of it. */
export interface StoryFrame {
  /** The share of a step past the last one, how many steps the view is ahead of it, and s since the last frame. */
  readonly alpha: number;
  readonly more: number;
  readonly dt: number;
  /** Where body i is drawn. */
  readonly at: (i: number) => [number, number];
  readonly ground: (x: number, y: number, out?: THREE.Vector3) => THREE.Vector3;
  /** On a land's road, or in the fights to rate, which are on the first one. */
  readonly onRoad: boolean;
  /** Water to wade in, where there is any. */
  readonly wade: WadeView | null;
}

/** How far the view leans (u) and how much further out it is (1: not at all). */
export interface Lean { x: number; y: number; pull: number }

/** Every part is left out by a story that has no use for it, and says for itself whether its story is in `w`: all stories are asked in every world. */
export interface StoryView {
  /** Body i as this story has it move; null for everybody else. The first story to answer has it. */
  bodyFx?(w: World, i: number, alpha: number, more: number, x: number, y: number): BodyFx | null;
  /** Where the view leans, with (cx, cy) the middle of what it holds. */
  lean?(w: World, cx: number, cy: number, dt: number): Lean;
  /** After each step of the world, while the scene is up. */
  afterStep?(w: World): void;
  /** Draws its things, or hides them. Only called while the scene is up. */
  sync?(w: World, f: StoryFrame): void;
  /** Another world of the same scene, at its first tick: what follows the clock begins again. */
  startOver?(): void;
}
export type Story = (s: StoryStage) => StoryView;
