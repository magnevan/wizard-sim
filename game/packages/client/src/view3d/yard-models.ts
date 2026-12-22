/**
 * The guards' yard drill's models (the brass drum, a straw goblin): one small file, made by tools/sprites-3d/drill_props.py.
 * loadYard() fetches it and the sergeant once, as soon as a world with the drill is shown, so they are there before
 * anybody walks up to the yard; drillModels() is null until then.
 */
import type * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { model } from '../art/model-pose';

const URLS = import.meta.glob<string>('../../../../content/assets/yard/drill.glb', { eager: true, query: '?url', import: 'default' });

export type DrillMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
let asked = false, made: { drum: DrillMesh; straw: DrillMesh } | null = null;

export function loadYard(): void {
  if (asked) return;
  asked = true;
  model('sergeant');
  fetchDrill();
}

/** Tried again until it comes: without it a party would fight a drum they can't see. */
function fetchDrill(): void {
  new GLTFLoader().loadAsync(Object.values(URLS)[0]).then((g) => {
    made = { drum: g.scene.getObjectByName('drum') as DrillMesh, straw: g.scene.getObjectByName('straw') as DrillMesh };
  }).catch((e) => { console.warn('the yard drill has no models yet', e); setTimeout(fetchDrill, 5000); });
}

export const drillModels = (): typeof made => made;
