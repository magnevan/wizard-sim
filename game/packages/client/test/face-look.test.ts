import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TRIP_FOLK } from '../src/view3d/villagers';
import { FACES, type Face, blinkAt, facePictures, faceFor, liveFace, mouthAt, nowSays, restFace, saysFor, type Talker } from '../src/art/face-look';

const ASSETS = fileURLToPath(new URL('../../../content/assets/', import.meta.url));

describe('the measured faces', () => {
  it('were measured on the models as they are now (else: python3 tools/faces/make.py <slug>, and look at it)', () => {
    const stale = Object.entries(FACES).filter(([slug, f]) => createHash('sha1').update(readFileSync(`${ASSETS}models/${slug}.glb`)).digest('hex').slice(0, 12) !== f.model).map(([slug]) => slug);
    expect(stale).toEqual([]);
  });
  it('each have a picture for every look with paint of its own', () => {
    const drawn = new Set(facePictures()), looks = readdirSync(`${ASSETS}models`).filter((n) => n.includes('~') && n.endsWith('.jpg')).map((n) => n.slice(0, -4));
    for (const [slug, f] of Object.entries(FACES)) if (f.eyes || f.lips) for (const look of [slug, ...looks.filter((l) => l.startsWith(`${slug}~`))]) expect(drawn.has(look) && existsSync(`${ASSETS}faces/${look}.webp`), look).toBe(true);
  });
  it('are everybody who lives along the roads, but these', () => {
    // innkeeper, ingrid: new models with closed mouths, not measured yet; the two goblins only nod
    const still = ['innkeeper', 'raider-hooded', 'raider-goggles', 'ingrid'];
    expect(TRIP_FOLK.filter((slug) => !FACES[slug.split('~')[0]])).toEqual(still);
  });
  it('have lids over lower lids, and the mouth between eyes and chin', () => {
    for (const [slug, f] of Object.entries(FACES)) {
      expect(f.chin, slug).toBeGreaterThan(f.mouth[1]);
      for (const e of f.eyes ?? []) { expect(e.up[2], slug).toBeLessThan(e.low[2]); expect(e.low[2], slug).toBeLessThan(f.mouth[1]); }
    }
  });
});

describe('a mouth that says a line', () => {
  it('opens on its vowels, shuts on m and at the end', () => {
    const at = (text: string, k: number) => mouthAt(text, (k + 0.5) / 13)[0];
    expect(at('mama', 1)).toBeGreaterThan(0.7);
    expect(at('mama', 2)).toBeLessThan(at('mama', 1) - 0.2);
    expect(mouthAt('Go home.', saysFor('Go home.') + 0.01)).toEqual([0, 1]);
    expect(mouthAt('Go home.', -1)).toEqual([0, 1]);
  });
  it('is narrow for an o and wide for an i', () => { expect(mouthAt('ooo', 1.5 / 13)[1]).toBeLessThan(mouthAt('iii', 1.5 / 13)[1]); });
});

describe('who talks and blinks', () => {
  const person = (who: number, x: number): Talker & { face: Face } => {
    const root = new THREE.Object3D(), face = faceFor('war-lord')!;   // (his picture isn't needed: only his chin moves)
    root.position.x = x; root.updateMatrixWorld(true);
    return { who, root, head: new THREE.Object3D(), face };
  };
  it('is the one nearest to where the words come from, and nobody once they stop', () => {
    const a = person(1, 0), b = person(2, 0.8), said = { key: 'a', text: 'aaaaaaaaaaaaaaaaaaaaaaaa', x: 0.7, z: 0, body: -1 };
    const frame = (s: typeof said | null, t: number) => { nowSays(s, t); for (const p of [a, b]) liveFace(p, 'idle', t, false); };
    frame(said, 10); frame(said, 10.1); frame(said, 10.5);
    expect(b.face.move.y).toBeGreaterThan(0.5); expect(a.face.move.y).toBe(0); expect(b.head!.quaternion.x).toBeGreaterThan(0);
    frame(null, 10.6);
    expect(b.face.move.y).toBe(0);
  });
  it('leaves a far one, a sleeper and a frozen one alone', () => {
    const far = person(3, 9), said = { key: 'b', text: 'aaaaaaaaaaaaaaaa', x: 0, z: 0, body: -1 };
    for (const t of [20, 20.1, 20.4]) { nowSays(said, t); liveFace(far, 'idle', t, false); }
    expect(far.face.move.y).toBe(0);
    const asleep = person(4, 0), ice = person(5, 0);
    for (const t of [30, 30.1, 30.4]) { nowSays({ ...said, key: 'c' }, t); liveFace(asleep, 'sleep', t, false); }
    expect(asleep.face.move.x).toBe(1); expect(asleep.face.move.y).toBe(0);
    for (const t of [40, 40.1, 40.4]) { nowSays({ ...said, key: 'd' }, t); liveFace(ice, 'idle', t, true); }
    expect(ice.face.move.y).toBe(0);
    nowSays(null, 50);
  });
  it('is the body whose words they are, however near another stands; and no faceless body calls from behind a door', () => {
    const near = { ...person(6, 0), body: 7 }, right = { ...person(7, 1), body: 8 }, bones = { ...person(8, 0), body: 9, face: undefined };
    const frames = (body: number, all: Talker[]) => { for (const t of [60, 60.1, 60.4]) { nowSays({ key: `e${body}`, text: 'aaaaaaaaaaaaaaaa', x: 0, z: 0, body }, t); for (const p of all) { p.head!.quaternion.identity(); liveFace(p, 'idle', t, false); } } nowSays(null, 61); };
    frames(8, [near, right]);
    expect(near.face.move.y).toBe(0); expect(right.face.move.y).toBeGreaterThan(0.5);
    frames(-1, [bones]);
    expect(bones.head!.quaternion.x).toBe(0);
  });
  it('shuts the eyes of whoever is said to be asleep, whatever the move, and gives a copy back with a face at rest', () => {
    const p = person(9, 0); nowSays(null, 70); liveFace(p, 'cower', 70, false, true);
    expect(p.face.move.x).toBe(1);
    restFace(p); expect(p.face.move.toArray()).toEqual([0, 0, 1]);
  });
  it('blinks a few times a minute, and not everybody at once', () => {
    const shut = (who: number) => Array.from({ length: 3000 }, (_, i) => (blinkAt(i * 0.02, who) > 0.9 ? 1 : 0));
    const a = shut(1), b = shut(2), starts = a.filter((v, i) => v && !a[i - 1]).length;
    expect(starts).toBeGreaterThan(12); expect(starts).toBeLessThan(35); expect(a).not.toEqual(b);
  });
});
