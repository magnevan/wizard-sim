import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { it } from 'vitest';
import { mergeBuilding, buildingGroup } from '../src/lab/building/place';
import { rangeOf } from '../src/lab/building/range';
import { setLibrary } from '../src/lab/building/trim';
import lib from '../../../../tools/kit/buildings/mouldings.json';

const noop = new Proxy({}, { get: (_t, k) => (k === 'canvas' ? {} : () => undefined), set: () => true });
(globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop }) };

it('campus cost', () => {
  setLibrary((lib as any).profiles ?? (lib as never));
  const mats = { wall: new THREE.MeshBasicMaterial(), roof: new THREE.MeshBasicMaterial(), trim: new THREE.MeshBasicMaterial() };
  const file = JSON.parse(readFileSync(join(__dirname, '../../../../tools/kit/buildings/range-academy.building.json'), 'utf8'));
  const doc = rangeOf(file, { length: 6, storeys: 3 } as never);
  for (let i = 0; i < 8; i++) mergeBuilding(buildingGroup(doc, mats as never));
}, 60000);
