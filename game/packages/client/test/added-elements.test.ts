import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EL, N_EL } from '@wizard-sim/sim';
import { extrasOf } from '../src/art/accent';
import { ARCANE, STEAM, addedEls, blowEls } from '../src/art/infuse';
import { inlayEls, inlaySpec, packInlay } from '../src/art/inlay';
import { AddedFx, type Bearer } from '../src/view3d/fx/added';

describe('added elements', () => {
  it('are read from the right wizard\'s block, whichever seat', () => {
    const els = new Uint8Array(4 * N_EL);
    els[3 * N_EL + EL.earth - 1] = 1; els[3 * N_EL + EL.fire - 1] = 2; els[2 * N_EL + EL.life - 1] = 1;
    expect(extrasOf(els, 3, EL.earth)).toEqual([EL.fire]);
    expect(extrasOf(els, 2)).toEqual([EL.life]);
    expect(extrasOf(els, 1)).toEqual([]);
  });
  it('show strongest first, without the lead, Water and Fire as Steam', () => {
    expect([ARCANE, STEAM]).toEqual([EL.arcane, EL.steam]);
    expect(addedEls(EL.earth, [EL.water, EL.fire, EL.arcane])).toEqual([EL.arcane, EL.steam]);
    expect(addedEls(EL.water, [EL.fire])).toEqual([EL.steam]);
    expect(addedEls(EL.life, [EL.life, EL.cold, EL.ice])).toEqual([EL.ice, EL.cold]);
    expect(addedEls(EL.earth, [])).toEqual([]);
  });
  it('give a blow one colour, Arcane only when it is alone', () => {
    expect(blowEls(EL.earth, [EL.arcane, EL.fire])).toEqual([EL.fire]);
    expect(blowEls(EL.earth, [EL.arcane])).toEqual([EL.arcane]);
    expect(blowEls(EL.earth, [])).toEqual([]);
  });
  it('pack into one number: four bits an element, strongest first', () => {
    expect(packInlay(EL.earth, [])).toBe(0);
    expect(packInlay(EL.life, [EL.lightning, EL.fire])).toBe(EL.lightning | (EL.fire << 4));
    expect(inlayEls(packInlay(EL.earth, [EL.arcane, EL.fire]))).toEqual([EL.arcane, EL.fire]);
    expect(inlayEls(0)).toEqual([]);
  });
  it('burn off each part that bears them, and nothing when nobody carries any', () => {
    const fx = new AddedFx(), mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.3), new THREE.MeshStandardMaterial());
    const gas = fx.group.children[0] as THREE.Mesh, boxes = () => (gas.geometry as THREE.InstancedBufferGeometry).instanceCount;
    const bears = (...els: number[]) => (i: number): Bearer[] => (i ? [] : [{ mesh, spec: inlaySpec(['bulwark core'])!, code: packInlay(EL.earth, els) }]);
    expect(fx.update(0, () => [])).toBe(false);
    expect(boxes()).toBe(0);
    expect(fx.update(1, bears(EL.fire, EL.arcane))).toBe(true);
    expect(boxes()).toBe(2);
    // Lightning is bolts, not gas
    fx.update(1, (i) => (i ? [] : [{ mesh, spec: inlaySpec(['prism glass'])!, code: packInlay(EL.arcane, [EL.lightning]) }]));
    expect(boxes()).toBe(0);
    expect(fx.group.children[1].visible).toBe(true);
    // the shares meet, in one and the same place for both
    fx.update(1, bears(EL.fire, EL.arcane));
    const kind = gas.geometry.getAttribute('aKind');
    expect(kind.getZ(0)).toBe(1); expect(kind.getY(1)).toBe(1);
    fx.dispose();
  });
  it('fits a part drawn at a different scale on each axis, and keeps to it as it grows', () => {
    const fx = new AddedFx(), mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    const half = (fx.group.children[0] as THREE.Mesh).geometry.getAttribute('aHalf');
    const bears = (i: number): Bearer[] => (i ? [] : [{ mesh, spec: inlaySpec(['ember'])!, code: packInlay(EL.earth, [EL.fire]) }]);
    mesh.scale.set(0.8, 0.8, 0.5); fx.update(0, bears);
    [0.4, 0.4, 0.25, 1].forEach((v, k) => expect(half.getComponent(0, k)).toBeCloseTo(v));
    mesh.scale.multiplyScalar(1.5); fx.update(1, bears);
    [0.6, 0.6, 0.375, 1.5].forEach((v, k) => expect(half.getComponent(0, k)).toBeCloseTo(v));
    fx.dispose();
  });
});
