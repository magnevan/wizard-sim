import { describe, expect, it } from 'vitest';
import { rules, type Element } from '@wizard-sim/rules';
import { EL, GUARD } from '@wizard-sim/sim';
import { helpModel, type HandsState } from '../src/help-model';

const bare: HandsState = { weapon: 0, uses: 0, guard: 0, wand: false };
const stats = (q: Element[], k: number) => helpModel(q, bare).rows[k].stats.map((x) => x.join(': ')).join(', ');
const titles = (q: Element[]) => helpModel(q, bare).rows.map((r) => r.title);

describe('help panel model: queue -> rows', () => {
  it('one row per cast gesture, in the panel order, with their keys', () => {
    const m = helpModel(['fire'], bare);
    expect(m.mode).toBe('spell');
    expect(m.rows.map((r) => r.slot)).toEqual(['force', 'conjure', 'area', 'place', 'self']);
    expect(m.rows.map((r) => r.keys.pad)).toEqual(['RT', 'LB+RT', 'LB+RT', 'LT', 'RB']);
    expect(m.rows[0].keys).toMatchObject({ mouse: 'R', shift: false });
    // the ring is the burst aimed at yourself (the ring merged into the burst); Place needs no hold
    expect(m.rows[2].keys).toMatchObject({ mouse: 'R', shift: true, note: 'ON YOU' });
    expect(m.rows[3].keys).toMatchObject({ mouse: 'L', shift: true, note: '' });
    expect(m.rows[4].keys.space).toBe(true);
    expect(m.rows[1].keys).toMatchObject({ mouse: 'R', shift: true });
    // rows that differ only in where you aim are neighbours: the ring has the keys of the row above it or the row below
    for (const [q, k] of [[['fire'], 1], [['shield'], 3], [['sigil', 'fire'], 3]] as [Element[], number][]) {
      const rows = helpModel(q, bare).rows;
      expect(rows[2].keys).toEqual({ ...rows[k].keys, note: 'ON YOU' });
    }
    // Shield's ring and Sigil's orbitals are Place on yourself
    for (const q of [['shield'], ['sigil', 'fire']] as const) expect(helpModel([...q], bare).rows[2].keys).toMatchObject({ mouse: 'L', shift: true, note: 'ON YOU' });
  });

  it('a queue of Sigil and more, without Shield, also makes a weather, last and on Shift + Space held', () => {
    for (const q of [['sigil', 'fire'], ['water', 'sigil', 'earth'], ['earth', 'fire', 'sigil'], ['sigil', 'arcane']] as Element[][]) expect(helpModel(q, bare).rows[5]).toMatchObject({ slot: 'world', costTag: 'Binding', keys: { shift: true, space: true, note: 'HOLD' } });
    for (const q of [['fire'], ['sigil'], ['shield', 'earth']] as Element[][]) expect(helpModel(q, bare).rows).toHaveLength(5);
    expect(titles(['sigil', 'earth', 'fire'])[5]).toBe('Meteors');
    expect(titles(['sigil', 'arcane', 'cold'])[5]).toBe('The Stillness');
  });

  it('Fire: the rules titles, short text, and a demo that queues Fire', () => {
    expect(titles(['fire'])).toEqual(['Flamethrower', 'Fire burst', 'Fire ring', 'Fire patch', 'Burn']);
    const m = helpModel(['fire'], bare);
    for (const r of m.rows) {
      expect(r.text.length).toBeGreaterThan(5);
      expect(r.text.length).toBeLessThan(110); // (two lines of the row)
      expect(r.demo.els).toEqual([EL.fire]);
      expect(r.look).toBe('fire');
    }
    // Fire on yourself: what it does to you, and a warning
    expect(m.rows[4].text).toMatch(/^You set yourself alight/);
    expect(m.rows.map((r) => !!r.hurts)).toEqual([false, false, false, false, true]);
  });

  it('Water + Cold make Ice, one rune with its own row: the names, and Caltrops described as spikes (not rain)', () => {
    expect(rules.addElement(rules.addElement([], 'water').queue, 'cold').queue).toEqual(['ice']);
    expect(titles(['ice'])).toEqual(['Shard stream', 'Ice burst', 'Ice ring', 'Caltrops', 'Impale']);
    const m = helpModel(['ice'], bare);
    expect(m.rows[3].text).toMatch(/spikes/i);
    expect(m.rows[3].text).not.toMatch(/rain/i);
  });

  it('Shield + Earth: walls and the Bulwark, whose preview conjures it and then blocks', () => {
    expect(titles(['shield', 'earth'])).toEqual(['Earth blink', 'Bulwark', 'Ring of stone', 'Stone arc', 'Stone armour']);
    const bulwark = helpModel(['shield', 'earth'], bare).rows[1];
    expect(bulwark.demo.seq?.map((d) => d.cast)).toEqual(['weapon', 'block']);
  });

  it('Sigil + Arcane: devices, and a conjured weapon is used on the next loop', () => {
    expect(titles(['sigil', 'arcane'])).toEqual(['Arcane beam turret', 'Arcane wand', 'Arcane orbitals', 'Arcane glyph', 'Opening', 'Clear sky']);
    const m = helpModel(['sigil', 'arcane'], bare);
    expect(m.rows[1].demo.seq?.map((d) => d.cast)).toEqual(['weapon', 'strike']);
    expect(m.rows[0].costTag).toBe('Binding');
  });

  it('stats: damage per element, reach, duration and hold', () => {
    expect(stats(['fire', 'fire'], 0)).toMatch(/Fire damage: \d+(\.\d)? a second/);
    expect(stats(['fire', 'fire'], 0)).toMatch(/Holding it: free for/);
    expect(stats(['fire', 'fire'], 3)).toMatch(/Lasts: 12 s/); // a fire patch: 12 s, however many Fire
    expect(stats(['earth'], 0)).toMatch(/Earth damage: 32, fully charged/);
    expect(stats(['earth'], 0)).toMatch(/Full charge/);
    expect(stats(['life'], 2)).toMatch(/Heals: 25.2/);
  });

  it('the arc counts its zaps: 0.5 a rune every 0.2 s, and the beam its reach', () => {
    expect(stats(['lightning'], 0)).toMatch(/Lightning damage: 17.5 a second/);
    expect(stats(['arcane', 'arcane'], 0)).toMatch(/Reach: 30 m/);
  });

  it('+1 rune: what one more rune of the lead element changes', () => {
    const scale = (q: Element[], k: number) => helpModel(q, bare).rows[k].scale;
    expect(scale(['fire'], 0)).toBe('One more Fire: damage ×2.2, reach +1 m, width +34%.');
    expect(scale(['arcane'], 2)).toBe('One more Arcane: damage ×2.2, radius +1.7 m.');
    expect(scale(['arcane'], 0)).toBe('One more Arcane: damage ×2.2.'); // a beam's runes buy power; upkeep pays for time
    expect(scale(['life'], 0)).toBe('One more Life: healing ×2.');
    expect(stats(['water'], 0)).toMatch(/Push: 18 m\/s/);
    expect(scale(['earth'], 0)).toMatch(/^One more Earth: damage ×2.2/);
    expect(scale(['lightning'], 0)).toMatch(/jumps \+1/);
    expect(scale(['shield', 'earth'], 3)).toMatch(/strength \+30 a piece, stands for \+3 s/); // the lead of a Shield spell is its material
    expect(scale(['sigil', 'fire'], 4)).toBe('One more Fire: damage ×2.2, radius +1 m.'); // a fire aura reaches further
    expect(scale(['lightning', 'lightning', 'lightning', 'lightning'], 2)).toMatch(/^4 is the most Lightning you can hold/);   // Cold and Water hold 5 since the Shard stream (five Ice fit)
    expect(scale(['fire', 'fire', 'fire', 'fire', 'fire'], 0)).toBe('Your queue is full. 5 runes is the most.');
    expect(scale(['shield'], 3)).toBe('A second Shield cancels the first. Add elements to make it stronger.');
    expect(scale(['fire'], 4)).toBe(''); // Self on yourself: nothing to compare
  });

  it('an empty queue shows your hands: the trident and the Tide shield', () => {
    const m = helpModel([], { weapon: EL.water, uses: 22, guard: GUARD.tide, wand: false });
    expect(m.mode).toBe('hands');
    expect(m.header).toBe('Tide trident (22 uses left) and Tide shield');
    expect(m.rows.map((r) => r.title)).toEqual(['Strike', 'Heavy', 'Sweep', 'Defend', 'Surge']);
    expect(m.rows.map((r) => r.demo.cast)).toEqual(['strike', 'heavy', 'special', 'block', 'retreat']);
    expect(m.rows[1].text).toMatch(/wave that shoves/);
  });

  it('empty hands: the staff, a hop back, and Defend says how to get a guard', () => {
    const m = helpModel([], bare);
    expect(m.header).toBe('Bare staff');
    expect(m.rows[3].idle).toBe(true);
    expect(m.rows[3].text).toMatch(/no shield/);
    expect(m.rows[4].title).toBe('Hop back');
  });

  it('held Specials (the wand\'s Siphon) are shown as holds', () => {
    const m = helpModel([], { weapon: EL.arcane, uses: 30, guard: 0, wand: false });
    expect(m.rows[2].title).toBe('Siphon');
    expect(m.rows[2].keys.note).toBe('HOLD');
    expect(m.rows[2].demo.cast).toBe('channel');
  });

  it('the key changes with the queue and the hands, so the panel redraws', () => {
    const a = helpModel(['fire'], bare).key, b = helpModel(['fire', 'fire'], bare).key, c = helpModel([], bare).key;
    expect(new Set([a, b, c]).size).toBe(3);
  });

  it('every cell of the rules gets a short text', () => {
    for (const a of rules.BASE as Element[]) for (const b of rules.BASE as Element[]) {
      const q = rules.addElement([a], b).queue;
      if (!q.length) continue;
      for (const r of helpModel(q, bare).rows) {
        expect(r.title.length).toBeGreaterThan(0);
        expect(r.text.length).toBeGreaterThan(5);
        expect(r.text.length).toBeLessThan(110);
        for (const t of [r.text, r.more, ...r.adds.map((x) => x.text)]) expect(t, `${q.join('+')} ${r.slot}`).not.toMatch(/undefined|NaN|\.\.|  /);
        for (const t of [r.text, ...r.adds.map((x) => x.text)]) expect(t, `${q.join('+')} ${r.slot}`).toMatch(/[.]$/);
      }
    }
  });

  it('says what each added element does', () => {
    const adds = (q: Element[], k: number) => helpModel(q, bare).rows[k].adds;
    expect(adds(['fire', 'earth'], 0)).toEqual([{ el: 'fire', text: 'Sets them alight.' }]);
    expect(adds(['fire'], 0)).toEqual([]);
  });

  it('says what the sim does where a mix differs from its parts', () => {
    const row = (q: Element[], k: number) => helpModel(q, bare).rows[k];
    const add = (q: Element[], k: number, el: Element) => row(q, k).adds.find((a) => a.el === el)?.text;
    expect(add(['sigil', 'earth', 'arcane'], 4, 'arcane')).toMatch(/hits cost you more/); // a Bulldoze's others are their own auras
    expect(add(['shield', 'earth', 'fire'], 3, 'fire')).toMatch(/friends too/); // coated rock bites whoever touches it
    expect(row(['sigil', 'lightning'], 0).text).not.toMatch(/jump/); // a turret's arc stops at its target
    expect(row(['sigil', 'lightning'], 0).stats.map((x) => x[0])).not.toContain('Jumps');
    expect(row(['sigil', 'life', 'lightning'], 3).text).toMatch(/healing bolt/);
    expect(add(['shield', 'life', 'earth'], 1, 'earth')).toBe('Protects you against blows, and a little against fire and cold.'); // a Leaf bites nobody back
    expect(add(['shield', 'earth', 'water'], 1, 'water')).toMatch(/against fire/);
    expect(add(['earth', 'cold'], 0, 'cold')).toMatch(/bursts into frost/);
    expect(add(['arcane', 'cold'], 0, 'cold')).not.toMatch(/bursts/);
  });

  it('wards say what they stop: each its own element, Ice also Cold, Steam its two parts, and Arcane nothing', () => {
    const ward = (q: Element[]) => helpModel(['shield', ...q], bare).rows[4];
    expect(ward([]).text).toBe('Blocks three quarters of all damage except Arcane.');
    expect(ward(['fire']).text).toMatch(/all fire damage/);
    expect(ward(['ice']).text).toMatch(/all ice and cold damage/);
    expect(ward(['steam']).text).toMatch(/all water and fire damage/);
    expect(ward(['arcane']).text).toMatch(/^Blocks nothing by itself/);
    expect(ward(['arcane']).stats).toEqual([]);
    expect(ward(['fire', 'arcane']).text).not.toMatch(/arcane/i);
  });
});

// The rules' own cell text matches what the game builds (hands.ts, guards.ts), so the help panel
// needn't patch it (the final-pass review, 2026-11-06).
describe('the rules describe what the game builds', () => {
  const r = (q: Element[], cast: Parameters<typeof rules.resolve>[1]) => rules.resolve(q, cast);
  it('steam and ice have their own Area and Place text (the Ice sheet is not Rain)', () => {
    expect(r(['ice'], 'place').text).not.toMatch(/rain/i);
    expect(r(['ice'], 'place').text).toMatch(/ice/i);
    expect(r(['ice', 'water'], 'place').text).toMatch(/ice/i); // Ice leads Water: still the sheet
    expect(r(['water', 'fire'], 'place').text).toMatch(/steam/i);
    expect(r(['fire', 'fire', 'water'], 'place').text).toMatch(/steam/i);
    expect(r(['water', 'fire'], 'area').text).toMatch(/steam/i);
    expect(r(['ice'], 'area').text).toMatch(/freez/i);
  });
  it('Sigil conjures the weapons hands.ts builds', () => {
    expect(r(['sigil', 'arcane'], 'conjure').title).toBe('Arcane wand');
    expect(r(['sigil', 'arcane'], 'conjure').text).toMatch(/Siphon/);
    expect(r(['sigil', 'arcane'], 'conjure').text).not.toMatch(/hook|Yank/i);
    expect(r(['sigil', 'water'], 'conjure').title).toBe('Tide trident');
    expect(r(['sigil', 'life'], 'conjure').text).toMatch(/Mend/);
  });
  it('Shield conjures the guard its lead element picks (guards.ts), with its real Defend', () => {
    const guard = (q: Element[]) => r(q, 'conjure').title;
    expect(guard(['shield'])).toBe('Mirror buckler');
    expect(guard(['shield', 'earth'])).toBe('Bulwark');
    expect(guard(['shield', 'fire'])).toBe('Ember targe');
    expect(guard(['shield', 'cold'])).toBe('Rime kite');
    expect(guard(['shield', 'ice'])).toBe('Spike kite');
    expect(guard(['shield', 'lightning'])).toBe('Spark ring');
    expect(guard(['shield', 'water'])).toBe('Tide shield');
    expect(guard(['shield', 'arcane'])).toBe('Prism');
    expect(guard(['shield', 'life'])).toBe('Leaf aegis');
    expect(guard(['shield', 'earth', 'life'])).toBe('Leaf aegis'); // Life leads, as in spells
    expect(guard(['shield', 'water', 'cold', 'cold'])).toBe('Rime kite'); // the most runes of the sprays
    expect(r(['shield', 'earth'], 'conjure').text).not.toMatch(/swing to bash/);
  });
});
