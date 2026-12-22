import { describe, expect, it } from 'vitest';
import { tunables, type Element } from '@wizard-sim/sim';
import { rules } from '@wizard-sim/rules';
import { GROUP_HOW, howOf, piecesOf } from '../src/tune/guide';
import { noteIds, noteOf } from '../src/tune/notes';
import { CATALOGUE, badTokens, blast, reaches, spellSubject } from '../src/tune/reach';

describe('tuning notes', () => {
  it('every knob says what it does and what it reaches', () => {
    expect(tunables().filter((t) => !noteOf(t.id)).map((t) => t.id)).toEqual([]);
  });
  it('no note is left for a knob that is gone', () => {
    const ids = new Set(tunables().map((t) => t.id));
    expect(noteIds().filter((id) => !ids.has(id) && !id.startsWith('enemy.'))).toEqual([]); // enemy notes are written for every archetype
  });
  it('works with knobs that are there, and not itself', () => {
    const ids = new Set(tunables().map((t) => t.id));
    // an enemy note is written once for all: it may name a knob that only some enemies have
    expect(tunables().flatMap((t) => noteOf(t.id)!.works.filter((o) => o === t.id || (!ids.has(o) && !o.startsWith('enemy.'))).map((o) => `${t.id}: ${o}`))).toEqual([]);
  });
  it('every reach is made of tokens that match something', () => {
    expect(tunables().flatMap((t) => badTokens(noteOf(t.id)?.reach ?? '').map((x) => `${t.id}: ${x}`))).toEqual([]);
  });
});

describe('how it works', () => {
  const refs = (lines: readonly (readonly [string, string])[]): string[] => lines.flatMap(([, text]) => piecesOf(text)).flatMap((p) => (typeof p === 'string' ? [] : [p.id]));
  it('every spell, weapon and guard says how, in knobs that are there', () => {
    const ids = new Set(tunables().map((t) => t.id));
    expect(CATALOGUE.filter((s) => s.kind !== 'enemy' && !howOf(s).length).map((s) => s.name)).toEqual([]);
    expect([...CATALOGUE.flatMap((s) => refs(howOf(s)).filter((id) => !ids.has(id)).map((id) => `${s.name}: ${id}`)), ...refs(Object.values(GROUP_HOW).flat()).filter((id) => !ids.has(id))]).toEqual([]);
  });
  it('names only knobs that change the thing it is about', () => {
    expect(CATALOGUE.flatMap((s) => refs(howOf(s)).filter((id) => !reaches(noteOf(id)!.reach, s) && !noteOf(id)!.reach.split(' ').includes('you')).map((id) => `${s.name}: ${id}`))).toEqual([]);
  });
  it('every mix of two or three says what each other element adds, in knobs that change it', () => {
    const els = ['fire', 'water', 'cold', 'ice', 'steam', 'lightning', 'arcane', 'earth', 'life'] as Element[], casts = ['force', 'area', 'place', 'conjure'] as const;
    // what a queue can hold: neither cancelling nor merging into one rune
    const fits = (a: Element, b: Element): boolean => rules.addElement([a], b).kind === null;
    const pairs = els.flatMap((a, i) => els.slice(i + 1).filter((b) => fits(a, b)).map((b) => [a, b]));
    const mixes = [...pairs, ...pairs.flatMap(([a, b]) => els.slice(els.indexOf(b) + 1).filter((c) => fits(a, c) && fits(b, c)).map((c) => [a, b, c])), ...pairs.map((p) => ['sigil' as Element, ...p]), ...pairs.map((p) => ['shield' as Element, ...p])];
    const bad: string[] = [];
    for (const m of mixes) for (const c of casts) {
      const s = spellSubject(m, c);
      if (!s) continue;
      const lines = howOf(s);
      if (!m.includes('shield' as Element) && !m.includes('sigil' as Element) && lines.filter(([l]) => l.startsWith('+ ')).length !== m.length - 1) bad.push(`${m.join('+')}/${c}: lines`);
      for (const [l, t] of lines) if (/undefined/.test(l + t)) bad.push(`${m.join('+')}/${c}: ${l} ${t}`);
      for (const id of refs(lines)) if (!noteOf(id) || (!reaches(noteOf(id)!.reach, s) && !noteOf(id)!.reach.split(' ').includes('you'))) bad.push(`${m.join('+')}/${c}: ${id}`);
    }
    expect(bad).toEqual([]);
  });
  it('names a knob inside a formula, and shows the value alone in a sentence', () => {
    expect(piecesOf('{damage.fire} × 2, for {status.burn} s')).toEqual([{ id: 'damage.fire', named: true }, ' × 2, for ', { id: 'status.burn', named: false }, ' s']);
  });
});

describe('reach', () => {
  const turret = spellSubject(['sigil', 'fire'], 'force')!, spray = spellSubject(['fire'], 'force')!;
  it('a turret follows the spell it casts, an aura does not', () => {
    const r = noteOf('shapes.sprayRange')!.reach;
    expect(reaches(r, spray)).toBe(true);
    expect(reaches(r, turret)).toBe(true);
    expect(reaches(r, spellSubject(['sigil', 'fire'], 'self')!)).toBe(false);
  });
  it('steam answers to Water and Fire', () => {
    const steam = spellSubject(['water', 'fire'], 'force')!;
    expect(reaches('+fire', steam) && reaches('+water', steam)).toBe(true);
    expect(reaches('+cold', steam)).toBe(false);
  });
  it('sizes a blast radius', () => {
    expect(blast('you').size).toBe('wide');
    expect(blast('spell').things.length).toBe(CATALOGUE.filter((s) => s.kind === 'spell').length);
    expect(blast(noteOf('arms.pin')!.reach)).toMatchObject({ size: 'one', label: 'Frost spear' });
  });
});
