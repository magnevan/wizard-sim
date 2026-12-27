import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { dumpScene, type Scene } from '../map-editor/ops';
import type { CompileWorker, Compiled } from '../map-editor/compile-worker';
import { SceneStore } from '../map-editor/store';

const base = (): Scene => ({
  schema: 1, name: 't', G: 2,
  terraces: [{ id: 't-plaza', glyph: 'P', name: 'the plaza', h: 0, mat: 'plaza', edge: 'parapet' }, { id: 't-up', glyph: 'U', name: 'up', h: 2, mat: 'paving', edge: 'parapet' }],
  corners: ['UUUU', 'PPPP', 'PPPP'],
  objects: [],
});
const worker = { compile: async (s: Scene): Promise<Compiled> => ({ G: s.G, size: [0, 0], floors: [], instances: [], pieces: {}, errors: [], warnings: [], findings: [] }) } as unknown as CompileWorker;

let dir = '';
afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });
async function open() {
  dir = mkdtempSync(join(tmpdir(), 'map-store-'));
  writeFileSync(join(dir, 't.scene.json'), dumpScene(base()));
  const events: [string, unknown][] = [];
  const s = new SceneStore('t', dir, worker, (e, d) => events.push([e, d]));
  await s.load();
  const file = () => readFileSync(join(dir, 't.scene.json'), 'utf8'), draftFile = join(dir, 't.draft.json');
  return { s, events, file, draftFile };
}
const paint = { op: 'paint', terrace: 'U', at: [[0, 2]] } as const;

describe('map editor store: draft and save', () => {
  it('edits go to the draft; the scene file changes only on save', async () => {
    const { s, file, draftFile } = await open();
    const before = file();
    await s.apply({ ops: [paint], author: 'user', label: 'paint' });
    expect(file()).toBe(before);
    expect(existsSync(draftFile)).toBe(true);
    expect(s.draft()).toMatchObject({ dirty: true, changed: { corners: 1 }, edits: [{ author: 'user', label: 'paint' }] });
    const r = await s.save();
    expect(r).toMatchObject({ saved: true, edits: 1 });
    expect(JSON.parse(file()).corners[2]).toBe('UPPP');
    expect(existsSync(draftFile)).toBe(false);
    expect(s.draft().dirty).toBe(false);
  });

  it('a restarted server picks the draft up again', async () => {
    const { s } = await open();
    await s.apply({ ops: [paint], author: 'claude', label: 'paint' });
    const again = new SceneStore('t', dir, worker, () => undefined);
    await again.load();
    expect(again.scene.corners[2]).toBe('UPPP');
    expect(again.draft()).toMatchObject({ dirty: true, edits: [{ author: 'claude' }] });
  });

  it('reading a scene lays no paving; changing it does', async () => {
    dir = mkdtempSync(join(tmpdir(), 'map-store-'));
    writeFileSync(join(dir, 't.scene.json'), dumpScene(base()));
    const laid: string[] = [];
    const s = new SceneStore('t', dir, worker, () => undefined, (n) => laid.push(n));
    await s.load();
    expect(laid).toEqual([]);
    await s.apply({ ops: [paint], author: 'user' });
    expect(laid).toEqual(['t']);
    await s.undo();
    expect(laid).toEqual(['t', 't']);
    await s.external(dumpScene({ ...base(), corners: ['UUUU', 'UPPP', 'PPPP'] }));
    expect(laid).toHaveLength(3);
    await s.apply({ ops: [paint], author: 'user' });
    // a restarted server lays the unsaved edits it finds, and nothing once they are discarded
    const again = new SceneStore('t', dir, worker, () => undefined, (n) => laid.push(n));
    await again.load();
    expect(laid).toHaveLength(5);
    await again.discard();
    expect(laid).toHaveLength(6);
    await new SceneStore('t', dir, worker, () => undefined, (n) => laid.push(n)).load();
    expect(laid).toHaveLength(6);
  });

  it('undoing back to the saved scene leaves nothing unsaved', async () => {
    const { s, draftFile } = await open();
    await s.apply({ ops: [paint], author: 'user' });
    await s.undo();
    expect(s.draft().dirty).toBe(false);
    expect(existsSync(draftFile)).toBe(false);
  });

  it('discard puts the saved scene back, and undo brings the draft back', async () => {
    const { s, file } = await open();
    const before = file();
    await s.apply({ ops: [paint], author: 'user' });
    expect(await s.discard()).toMatchObject({ discarded: true });
    expect(s.scene.corners[2]).toBe('PPPP');
    expect(s.draft().dirty).toBe(false);
    await s.undo();
    expect(s.scene.corners[2]).toBe('UPPP');
    expect(s.draft().dirty).toBe(true);
    expect(file()).toBe(before);
  });

  it('a scene file changed on disk is taken when clean, and kept apart from unsaved changes', async () => {
    const { s, events } = await open();
    const other = { ...base(), corners: ['UUUU', 'UPPP', 'PPPP'] };
    await s.external(dumpScene(other));
    expect(s.scene.corners[1]).toBe('UPPP');
    expect(s.draft().dirty).toBe(false);
    await s.apply({ ops: [paint], author: 'user' });
    await s.external(dumpScene({ ...other, corners: ['UUUU', 'UUPP', 'PPPP'] }));
    expect(s.scene.corners).toEqual(['UUUU', 'UPPP', 'UPPP']);   // the draft stands
    expect(s.saved.corners[1]).toBe('UUPP');
    expect(events.some(([e, d]) => e === 'map:draft' && !!(d as { notice?: string }).notice)).toBe(true);
  });
});

describe("map editor store: a save keeps the sim's room in step", () => {
  it('a renamed object keeps its pins', async () => {
    const { s } = await open();
    await s.apply({ ops: [{ op: 'add', kind: 'marker', id: 'gate-1', at: [1, 1] }], author: 'user' });
    s.pinOp({ op: 'add', note: 'move the gate', anchor: { x: 1, y: 1, obj: 'gate-1' }, author: 'user' });
    await s.apply({ ops: [{ op: 'rename', id: 'gate-1', to: 'gate-west' }], author: 'user' });
    expect(s.pins.map((p) => p.anchor.obj)).toEqual(['gate-west']);
  });

  it('edits made while the room exports are not held up by it', async () => {
    dir = mkdtempSync(join(tmpdir(), 'map-store-'));
    writeFileSync(join(dir, 't.scene.json'), dumpScene(base()));
    let release = () => undefined as void;
    const s = new SceneStore('t', dir, worker, () => undefined, undefined, () => new Promise((ok) => { release = () => ok({ files: [], ms: 0 }); }));
    await s.load();
    await s.apply({ ops: [paint], author: 'user' });
    const saving = s.save();
    await new Promise((r) => setTimeout(r, 10));
    await s.apply({ ops: [{ op: 'paint', terrace: 'U', at: [[1, 2]] }], author: 'user' });   // would hang if it queued behind the export
    release();
    expect(await saving).toMatchObject({ saved: true, room: { files: [] } });
  });

  it('a save runs afterSave once the file is written, and reports what it did as room', async () => {
    dir = mkdtempSync(join(tmpdir(), 'map-store-'));
    writeFileSync(join(dir, 't.scene.json'), dumpScene(base()));
    const seen: string[] = [];
    const s = new SceneStore('t', dir, worker, () => undefined, undefined, async (n) => { seen.push(JSON.parse(readFileSync(join(dir, `${n}.scene.json`), 'utf8')).corners[2]); return { files: ['x'], ms: 1 }; });
    await s.load();
    await s.apply({ ops: [paint], author: 'user', label: 'paint' });
    expect(await s.save()).toMatchObject({ saved: true, room: { files: ['x'] } });
    expect(seen).toEqual(['UPPP']);
  });

  it("an unchanged save of every scene that is a room leaves its file byte for byte (so its room's sceneHash holds) and exports nothing", async () => {
    const rooms = readdirSync(new URL('../../../content/generated/rooms/', import.meta.url)).filter((f) => f.endsWith('.room.json')).map((f) => f.replace('.room.json', ''));
    expect(rooms.length).toBeGreaterThan(0);
    dir = mkdtempSync(join(tmpdir(), 'map-store-'));
    const bad: string[] = [];
    for (const n of rooms) {
      const file = join(dir, `${n}.scene.json`);
      copyFileSync(new URL(`../../../../tools/kit/scenes/${n}.scene.json`, import.meta.url), file);
      const before = readFileSync(file), synced: string[] = [];
      const s = new SceneStore(n, dir, worker, () => undefined, undefined, async (x) => { synced.push(x); return null; });
      await s.load();
      const r = await s.save();
      if (r.saved || !readFileSync(file).equals(before) || synced.length) bad.push(`${n}: saved ${r.saved}, synced ${synced.join()}`);
    }
    expect(bad).toEqual([]);
  });

  it('the first save of an edited scene file rewrites only the edited lines, for every scene', async () => {
    const scenes = new URL('../../../../tools/kit/scenes/', import.meta.url);
    const names = readdirSync(scenes).filter((f) => f.endsWith('.scene.json') && !f.startsWith('zz-')).map((f) => f.replace('.scene.json', ''));
    expect(names).toContain('buildings');
    dir = mkdtempSync(join(tmpdir(), 'map-store-'));
    const bad: string[] = [];
    for (const n of names) {
      const file = join(dir, `${n}.scene.json`);
      writeFileSync(file, readFileSync(new URL(`${n}.scene.json`, scenes), 'utf8').replace(/\r\n/g, '\n'));
      const before = readFileSync(file, 'utf8').split('\n');
      const s = new SceneStore(n, dir, worker, () => undefined);
      await s.load();
      await s.apply({ ops: [{ op: 'add', kind: 'marker', id: 'zz-layout-test', at: [1, 1] }], author: 'user' });
      expect((await s.save()).saved).toBe(true);
      // the new object's line, and the comma now after the object before it
      const after = readFileSync(file, 'utf8').split('\n'), gone = before.filter((l) => !after.includes(l)), came = after.filter((l) => !before.includes(l));
      if (after.length !== before.length + 1 || gone.length > 1 || came.length > 2) bad.push(`${n}: ${before.length} lines became ${after.length}, ${gone.length} gone, ${came.length} new`);
      // and the edit undone and saved gives the file back byte for byte
      await s.undo();
      expect((await s.save()).saved).toBe(true);
      if (readFileSync(file, 'utf8') !== before.join('\n')) bad.push(`${n}: undone and saved, the file is not as it was`);
    }
    expect(bad).toEqual([]);
  });
});

describe("map editor store: pins with a picture", () => {
  it('a pin keeps its picture beside the scene, and a user reply brings it back as unseen', async () => {
    const { s } = await open();
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');
    const { pin } = s.pinOp({ op: 'add', note: 'too long a walk', author: 'user', anchor: { x: 1, y: 1, sim: [-2, 3] }, shot: `data:image/jpeg;base64,${jpeg}` }) as { pin: { id: string; shot?: string } };
    expect(pin.shot).toBe(`${pin.id}.jpg`);
    expect(readFileSync(s.shotPath(pin.id)).toString('base64')).toBe(jpeg);
    expect(s.pins[0].anchor.sim).toEqual([-2, 3]);
    s.pinOp({ op: 'seen', ids: [pin.id] });
    s.pinOp({ op: 'reply', id: pin.id, text: 'noted', author: 'walker' });
    expect(s.pins[0].seen).toBe(true);
    s.pinOp({ op: 'reply', id: pin.id, text: 'agreed, shorten it', author: 'user' });
    expect(s.pins[0].seen).toBe(false);
    expect(() => s.shotPath('p99')).toThrow(/no picture/);
  });
});
