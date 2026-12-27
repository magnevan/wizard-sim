import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { expand } from '../src/world/building/features';
import { arcadeBays } from '../src/world/building/arcade';
import { groundDoors } from '../src/world/building/contact';
import { dress } from '../src/world/building/dress';
import { inLook, lookNames, lookOf, plainFor } from '../src/world/building/looks';
import { ridge, roofAt, wound, type Building } from '../src/world/building/model';
import { roofLift } from '../src/world/building/trim';
import { lookOptions } from '../src/lab/editor/looks-menu';

const KIT = join(__dirname, '../../../../tools/kit'), load = (n: string) => JSON.parse(readFileSync(join(KIT, 'buildings', `${n}.building.json`), 'utf8')) as Building;
const SHAPES = ['village-hut', 'village-hut-porch', 'village-farmhouse', 'village-barn', 'village-inn', 'village-townhouse', 'village-tallhouse', 'village-roundhouse', 'village-shed', 'village-smithy', 'village-woodshed', 'village-croft', 'village-porch', 'village-tower', 'village-corner', 'river-cottage', 'academy-lodge'];
const drawn = (doc: Building, look: string) => { const full = expand(plainFor(inLook(doc, look))); return full.volumes.flatMap((v) => dress(v, full, lookOf(look)!).map((p) => ({ v, p }))); };

describe('building looks', () => {
  it('names each look after its file', () => {
    expect(lookNames()).toEqual(readdirSync(join(KIT, 'looks')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort());
  });

  it('lists every look in the editor\'s Style menu, and keeps one whose file is gone', () => {
    const picked = (h: string) => [...h.matchAll(/value="([^"]*)" selected/g)].map((m) => m[1]);
    expect([...lookOptions().matchAll(/value="([^"]*)"/g)].map((m) => m[1])).toEqual(['', ...lookNames()]);
    expect(picked(lookOptions('dark-town'))).toEqual(['dark-town']);
    expect(picked(lookOptions('gone'))).toEqual(['gone']);
    expect(lookOptions(undefined, 'old-wood')).toContain('its own (old wood)');
  });

  it('dresses only: footprints and wall heights stay as the file has them', () => {
    for (const s of SHAPES) { const doc = load(s), plain = plainFor(inLook(doc, 'old-wood')); expect(plain.volumes.map((v) => [v.id, v.poly, v.base, v.top, v.steps])).toEqual(doc.volumes.map((v) => [v.id, v.poly, v.base, v.top, v.steps])); }
  });

  it('opens a wall only where a wizard can walk through it, on any building there is', () => {
    const wrong: string[] = [], bays = (d: Building) => expand(d).volumes.flatMap((v) => arcadeBays(v, d).map((b) => [v.id, b.wall, b.t0.toFixed(3), b.t1.toFixed(3)].join()));
    for (const f of readdirSync(join(KIT, 'buildings')).filter((n) => n.endsWith('.building.json'))) { const doc = load(f.slice(0, -14)); if (bays(doc).join(' ') !== bays(plainFor(inLook(doc, 'old-wood'))).join(' ')) wrong.push(f); }
    expect(wrong).toEqual([]);
    expect(new Set(bays(load('village-shed')).map((b) => b.split(',')[1]))).toEqual(new Set(['1', '2', '3']));
  });

  it('stands every shape in every look, sound and within reach of its walls', () => {
    const wrong: string[] = [];
    for (const s of SHAPES) for (const look of lookNames()) {
      const doc = load(s), parts = drawn(doc, look), faces = parts.reduce((n, { p }) => n + p.faces.length, 0), r = lookOf(look)!.roof, reach = Math.max(r.eave, r.verge) + 1;
      const xs = expand(plainFor(inLook(doc, look))).volumes.flatMap((v) => wound(v.poly).map((p) => [p[0] * doc.cell, p[1] * doc.cell])), x0 = Math.min(...xs.map((p) => p[0])), x1 = Math.max(...xs.map((p) => p[0])), y0 = Math.min(...xs.map((p) => p[1])), y1 = Math.max(...xs.map((p) => p[1]));
      const full = expand(plainFor(inLook(doc, look))), high = Math.max(...full.volumes.map((v) => ridge(v, full.cell, full.volumes))) + 1;
      if (faces < 200) wrong.push(`${s} in ${look}: only ${faces} faces`);
      if (doc.name.startsWith('village-') && faces > 16000) wrong.push(`${s} in ${look}: ${faces} faces`);
      let bad = 0, out = 0;
      for (const { p } of parts) for (const f of p.faces) for (const q of f.pts) { if (!q.every(Number.isFinite)) bad++; else if (q[0] < x0 - reach || q[0] > x1 + reach || q[1] < y0 - reach || q[1] > y1 + reach || q[2] > high || q[2] < -1) out++; }
      if (bad || out) wrong.push(`${s} in ${look}: ${bad} broken points, ${out} out of reach`);
    }
    expect(wrong).toEqual([]);
  });

  it('draws no broken point on any building there is, arches and gate passages included', () => {
    const wrong: string[] = [];
    readdirSync(join(KIT, 'buildings')).filter((f) => f.endsWith('.building.json')).forEach((f, i) => {
      const look = lookNames()[i % lookNames().length], bad = drawn(load(f.slice(0, -14)), look).reduce((n, { p }) => n + p.faces.filter((x) => !x.pts.every((q) => q.every(Number.isFinite))).length, 0);
      if (bad) wrong.push(`${f} in ${look}: ${bad} broken faces`);
    });
    expect(wrong).toEqual([]);
  });

  it('keeps walls, doors and shutters under the roof', () => {
    const through: string[] = [];
    for (const s of SHAPES.filter((n) => n.startsWith('village-'))) for (const look of lookNames()) {
      const full = expand(plainFor(inLook(load(s), look))), roofs = full.volumes.filter((v) => v.roof.kind !== 'flat').map((v) => ({ v, at: roofAt(v, full.cell, full.volumes, roofLift(v, full)) }));
      for (const { v, at } of roofs) for (const p of dress(v, full, lookOf(look)!)) if (!p.key.startsWith('r:')) for (const f of p.faces) for (const q of f.pts) if (q[2] > at([q[0], q[1]]) + 0.08) through.push(`${s} in ${look}: ${p.key} ${(q[2] - at([q[0], q[1]])).toFixed(2)} m at ${q.map((x) => x.toFixed(1))}`);
    }
    expect([...new Set(through)].slice(0, 12)).toEqual([]);
  });

  it('lays a house the same way every time', () => {
    expect(drawn(load('village-hut'), 'old-wood')).toEqual(drawn(load('village-hut'), 'old-wood'));
  });

  it('lays snow on every roof of a look that has it, in part of it, and on no other look', () => {
    const wrong: string[] = [], size = (faces: { pts: readonly (readonly number[])[] }[]) => faces.reduce((n, f) => { let a = 0; f.pts.forEach((p, i) => { const q = f.pts[(i + 1) % f.pts.length]; a += p[0] * q[1] - q[0] * p[1]; }); return n + Math.abs(a) / 2; }, 0);
    for (const s of SHAPES.filter((n) => n.startsWith('village-'))) for (const look of lookNames()) {
      const doc = load(s), full = expand(plainFor(inLook(doc, look)));
      for (const v of full.volumes.filter((x) => x.roof.kind !== 'flat')) {
        const snow = dress(v, full, lookOf(look)!).filter((p) => p.mat === 'snow' && p.key === 'r:roof').flatMap((p) => p.faces), ground = size([{ pts: v.poly.map((p) => [p[0] * doc.cell, p[1] * doc.cell]) }]), share = size(snow) / ground;
        if (lookOf(look)!.roof.snow && !(lookOf(look)!.roof.cover === 'turf' && v.poly.length >= 6) ? share < 0.1 || share > 1.6 : snow.length) wrong.push(`${s}/${v.id} in ${look}: ${share.toFixed(2)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('leans nothing across a window', () => {
    const across: string[] = [];
    for (const s of SHAPES.filter((n) => n.startsWith('village-'))) for (const name of lookNames()) {
      const full = expand(plainFor(inLook(load(s), name))), own = lookOf(name)!, lit = { ...own, openings: { ...own.openings, lit: 1 } }, bare = { ...lit, yard: undefined }, yard = { ...lit, yard: { ...own.yard!, wood: 0, stones: 0, lean: 1 } };
      for (const v of full.volumes) {
        const plain = dress(v, full, bare), was = new Set(plain.flatMap((p) => p.faces.map((f) => JSON.stringify(f.pts)))), panes = plain.filter((p) => p.mat === 'pane').flatMap((p) => p.faces);
        const boards = dress(v, full, yard).flatMap((p) => p.faces).filter((f) => !was.has(JSON.stringify(f.pts)));
        for (const g of panes) {
          const along = (q: readonly number[]) => q[0] * -g.out[1] + q[1] * g.out[0], off = (q: readonly number[]) => q[0] * g.out[0] + q[1] * g.out[1], t = g.pts.map(along), z = g.pts.map((q) => q[2]), at = off(g.pts[0]);
          if (boards.some((f) => { const u = f.pts.map(along), h = f.pts.map((q) => q[2]), d = off(f.pts[0]) - at; return d > 0 && d < 1 && Math.max(...u) > Math.min(...t) && Math.min(...u) < Math.max(...t) && Math.max(...h) > Math.min(...z); })) across.push(`${s} in ${name}: ${v.id}`);
        }
      }
    }
    expect([...new Set(across)]).toEqual([]);
  });

  it('keeps the door under a porch, with nothing stacked before it', () => {
    for (const name of lookNames()) {
      const full = expand(plainFor(inLook(load('village-porch'), name))), doors = groundDoors(full), own = lookOf(name)!, bare = { ...own, yard: undefined };
      expect(doors.length, name).toBe(1);
      const [[ax, ay], [bx]] = doors[0], x0 = Math.min(ax, bx), x1 = Math.max(ax, bx);
      for (const v of full.volumes) {
        const was = new Set(dress(v, full, bare).flatMap((p) => p.faces.map((f) => JSON.stringify(f.pts))));
        const before = dress(v, full, own).flatMap((p) => p.faces).filter((f) => !was.has(JSON.stringify(f.pts)) && f.pts.some((q) => q[0] > x0 && q[0] < x1 && q[1] > ay && q[1] < ay + 1.2));
        expect(before.length, `${v.id} in ${name}`).toBe(0);
      }
    }
  });
});
