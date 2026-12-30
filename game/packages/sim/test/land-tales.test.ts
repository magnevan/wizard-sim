/** A land's story (land-tales.ts): who is met on the way, what they and the villages say before it ends and after, and who has left by then. On the second road, with the story's markers put on it. */
import { describe, expect, it } from 'vitest';
import { ARCH, HAUL_PHASE, folkDoes, folkLine, KIND, markerOf, MAX_SEATS, NO_INPUT, step, stopLine, STOP_PHASE, stopPhase, STOPS, TALES, GOT, OWNS, POCKET, PRIZE, WEAR, giftWaits, giveStory, moment, packHas, restore, snapshot, wearNo, wears, type Room, type World } from '../src';
import { joinSeat, registerRoom, ROOMS } from '../src/world';
import { VILLAGER } from '../src/carried';
import { dealt, STOP_SLOTS } from '../src/trip-stops';
import { TROUBLES } from '../../../../tools/wilds/land-story.mjs';
import { room } from './trip-walk';

const ID = 'landb1000004' as Room;
let made = false;
const land = (): World => {
  room(1, undefined, 3, 'trip2');
  if (!made) { made = true;
    const def = ROOMS['trip2' as Room], at = (id: string) => def.markers.find((m) => m.id === id)!, b = at('barrow'), v = at('besieged'), way = at('way-1');
    const put = (id: string, m: { x: number; y: number }, x = 0, y = 0) => ({ id, x: m.x + x, y: m.y + y });
    registerRoom(ID, { ...def, id: ID, markers: [...def.markers, put('tale-taking', b), put('barrow-tied-0', b, 1.8, -7.4), put('barrow-tied-1', b, 4, -6.6), put('barrow-tied-2', b, -1.4, -7.6), put('barrow-tied-3', b, -4, -7), put('hanna', way), put('hanna-0', way, 1, 0), put('hanna-home', v, 0, 6), put('hanna-home-0', v, 0, 6), put('hanna-home-1', v, 2, 6), put('camp-fire', way)] } as never);
  }
  return room(1, undefined, 3, ID);
};
const mid = (w: World, id: string) => markerOf(w.def, STOPS.find((s) => s.id === id)!.at)!;
function hold(w: World, at: { x: number; y: number }, secs: number, each = (): void => {}): string[] {
  const said: string[] = [];
  for (let t = 0; t < secs * 60; t++) {
    w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.x[0] = at.x; w.bodies.y[0] = at.y; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); each();
    const l = folkLine(w, [0]) ?? stopLine(w, [0]), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text);
  }
  return said;
}
const beat = (w: World, id: string): void => { const k = STOPS.findIndex((s) => s.id === id) + 1; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.trip!.stop[i] === k) w.bodies.hp[i] = 0; };
const people = (w: World): number[] => Array.from(w.bodies.kind.keys()).filter((i) => w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.bystander);
const ended = (): { w: World; said: string[] } => { const w = land(), m = mid(w, 'barrow'); hold(w, m, 2); return { w, said: hold(w, { x: m.x + 1, y: m.y - 4 }, 60, () => { if (stopPhase(w, 'barrow') !== STOP_PHASE.won) beat(w, 'barrow'); }) }; };

describe('the story a land tells', () => {
  it('names only stops and crowds there are, and a trouble the generator deals', () => {
    const ids = STOPS.map((s) => s.id);
    for (const [name, t] of Object.entries(TALES)) {
      expect(Object.keys(TROUBLES)).toContain(name);
      for (const id of [t.ends, ...t.over, ...Object.keys(t.packs), ...Object.keys(t.others), ...Object.keys(t.before), ...Object.keys(t.after)]) expect(ids).toContain(id);
      for (const [id, o] of Object.entries(t.others)) for (const n in o.who) expect(STOPS.find((s) => s.id === id)!.who[Number(n)]).toBeDefined();
      for (const [id, p] of Object.entries(t.packs)) for (const n of p.who) expect(STOPS.find((s) => s.id === id)!.who[n]).toBeDefined();
    }
  });
  it('has somebody by the road who says who was taken, and is gone from there once it is over', () => {
    const w = land(), c = mid(w, 'calm-cart'); hold(w, { x: c.x, y: c.y - 40 }, 3); const said = hold(w, { x: c.x, y: c.y - 3 }, 25);
    expect(said[0]).toBe('Hanna: They took my brother off this cart. They left the flour. Who leaves the flour?');
    expect(said.some((s) => /Jory/.test(s))).toBe(true);
  });
  it('has the taken caught and alive at the end of it; they say who they are and go home', () => {
    const w = land(), m = mid(w, 'barrow'); hold(w, m, 2);
    expect(people(w)).toHaveLength(3); expect(people(w).map((i) => folkDoes(w, i)!.does)).toEqual([12, 12, 11]);
    expect(ended().said).toContain('Jory: He asked my name and wrote it down. Is Hanna all right?');
  });
  it('has whoever the goblins got away with on their sledge tied up there too', () => {
    const w = land(), m = mid(w, 'barrow'); w.trip!.haul[0] = HAUL_PHASE.gone; hold(w, m, 3);
    expect(people(w)).toHaveLength(4);
    // (the same person as on the sledge, and nobody else there looks like her)
    expect(people(w).filter((i) => folkDoes(w, i)!.who === VILLAGER)).toHaveLength(1);
    const kept = land(); hold(kept, m, 3); expect(people(kept).filter((i) => folkDoes(kept, i)!.who === VILLAGER)).toHaveLength(0);
  });
  it('has them whisper to a wizard who comes close before the fight is won, one at a time, and whoever was on the sledge says so', () => {
    const w = land(), m = mid(w, 'barrow'); w.trip!.haul[0] = HAUL_PHASE.gone; hold(w, m, 3);
    const said = hold(w, { x: m.x + 1, y: m.y - 5 }, 30); expect(stopPhase(w, 'barrow')).not.toBe(STOP_PHASE.won);
    for (const who of ['Jory: Did Hanna send you?', 'Solvei: Nothing touches him', 'Halla: They brought me on the sledge.']) expect(said.filter((s) => s.startsWith(who)), who).toHaveLength(1);
    // (Jory's feet and Idunn's goat come up once in the fight; what Solvei knows about him comes again)
    const later = Array.from({ length: 4 }, () => { hold(w, { x: m.x, y: m.y + 12 }, 8); return hold(w, { x: m.x + 1, y: m.y - 5 }, 30); }).flat(); expect(stopPhase(w, 'barrow')).not.toBe(STOP_PHASE.won);
    for (const who of ['Jory', 'Idunn']) expect([...said, ...later].filter((s) => s.startsWith(`${who}:`)), who).toHaveLength(1); expect(later.some((s) => s.startsWith('Solvei: Nothing touches him'))).toBe(true);
    const far = land(); expect(hold(far, { x: m.x, y: m.y + 12 }, 6).filter((s) => /^(Jory|Solvei|Idunn|Halla)/.test(s))).toEqual([]);
  });
  it('has one who calls the dead, at the stones: a knight leads them in the village, and goblins who signed get up in the last round', () => {
    const w = land(), v = mid(w, 'besieged'), who = (id: string) => w.bodies.arch.filter((_, i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.trip!.stop[i] === STOPS.findIndex((s) => s.id === id) + 1);
    hold(w, { x: v.x, y: v.y + 14 }, 4);
    expect(who('besieged')).toContain(ARCH.deadKnight); expect(who('besieged')).not.toContain(ARCH.necromancer);
    const u = land(), m = mid(u, 'barrow'), k = STOPS.findIndex((s) => s.id === 'barrow') + 1, seen = new Set<number>();
    hold(u, m, 2); hold(u, { x: m.x + 1, y: m.y - 4 }, 40, () => { for (let i = MAX_SEATS; i < u.bodies.kind.length; i++) if (u.bodies.kind[i] === KIND.enemy && u.trip!.stop[i] === k) { seen.add(u.bodies.arch[i]); if (u.bodies.arch[i] !== ARCH.necromancer) u.bodies.hp[i] = 0; } });
    expect(seen).toContain(ARCH.swarmer); expect(seen).toContain(ARCH.deadKnight);
  });
  it('has those of a camp gone too that was laid already when he fell, but for the few who pack up', () => {
    const w = land(), m = mid(w, 'barrow'), c = mid(w, 'diggers'), k = STOPS.findIndex((s) => s.id === 'diggers') + 1, left = (): number => w.bodies.kind.filter((kind, i) => i >= MAX_SEATS && kind === KIND.enemy && w.trip!.stop[i] === k).length;
    hold(w, { x: c.x, y: c.y + 45 }, 2); const all = left();
    hold(w, m, 2); hold(w, { x: m.x + 1, y: m.y - 4 }, 60, () => { if (stopPhase(w, 'barrow') !== STOP_PHASE.won) beat(w, 'barrow'); });
    hold(w, { x: c.x, y: c.y + 45 }, 2); expect(all).toBeGreaterThan(2); expect(left()).toBe(2);
  });
  it('ends everywhere: the dead lie down in the village, its people talk of it, and the two are together again', () => {
    const { w } = ended(), v = mid(w, 'besieged');
    hold(w, { x: v.x, y: v.y + 45 }, 3);
    expect(stopPhase(w, 'besieged')).toBe(STOP_PHASE.won);
    const said = hold(w, { x: v.x, y: v.y + 3 }, 60);
    expect(said.join('\n')).toMatch(/Look who came walking down the road/); expect(said.join('\n')).toMatch(/Jory: I was tied to a post/);
    const c = mid(w, 'calm-cart'); expect(hold(w, c, 5).join()).not.toMatch(/Hanna/);
  });
  it('leaves a few packing up who say so, fight only if you start it, and run once half of them are down', () => {
    const { w } = ended(), m = mid(w, 'diggers'), k = STOPS.findIndex((s) => s.id === 'diggers') + 1;
    const left = (): number[] => Array.from(w.bodies.kind.keys()).filter((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.trip!.stop[i] === k && w.bodies.hp[i] > 0);
    hold(w, { x: m.x, y: m.y + 40 }, 2);
    const near = Array.from({ length: 64 }, (_, q) => ({ x: m.x + Math.cos(q) * (4 + q / 5), y: m.y + Math.sin(q) * (4 + q / 5) })).find((p) => { const d = left().map((i) => Math.hypot(w.bodies.x[i] - p.x, w.bodies.y[i] - p.y)); return Math.min(...d) > 6 && Math.min(...d) < 9; })!, said = hold(w, near, 6);
    expect(left()).toHaveLength(2); expect(said.some((t) => TALES.taking.packs.diggers.says.some((q) => t === `Goblin: ${q}`))).toBe(true);
    expect(stopPhase(w, 'diggers')).toBe(STOP_PHASE.laid);
    w.bodies.hp[left()[0]] = 0; const one = left()[0]; w.bodies.hp[one] -= 1;
    const far = (): number => Math.hypot(w.bodies.x[one] - near.x, w.bodies.y[one] - near.y), from = far(), cry = hold(w, near, 5);
    expect(cry).toContain('Goblin: Fill it in yourself, then!'); expect(far()).toBeGreaterThan(from + 5);
    hold(w, near, 25); expect(left()).toEqual([]); expect(stopPhase(w, 'diggers')).toBe(STOP_PHASE.won);
  });
  it('is over for a fight that was lost before the end, too', () => {
    const w = land(), v = mid(w, 'besieged'), m = mid(w, 'barrow'), k = STOPS.findIndex((s) => s.id === 'besieged') + 1;
    hold(w, { x: v.x, y: v.y + 9 }, 3); expect(stopPhase(w, 'besieged')).toBe(STOP_PHASE.fight);
    for (let t = 0; t < 3600 && stopPhase(w, 'besieged') !== STOP_PHASE.laid; t++) { w.bodies.hp[0] = 0; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); }
    expect(stopPhase(w, 'besieged')).toBe(STOP_PHASE.laid);
    hold(w, m, 2); hold(w, { x: m.x + 1, y: m.y - 4 }, 60, () => { if (stopPhase(w, 'barrow') !== STOP_PHASE.won) beat(w, 'barrow'); });
    hold(w, { x: v.x, y: v.y + 45 }, 2); expect(stopPhase(w, 'besieged')).toBe(STOP_PHASE.won);
    expect(w.bodies.kind.some((kind, i) => i >= MAX_SEATS && kind === KIND.enemy && w.trip!.stop[i] === k)).toBe(false);
  });
  it('has nobody say another\'s words, and falls silent if he falls while she talks', () => {
    const w = land(), c = mid(w, 'calm-cart'); hold(w, { x: c.x, y: c.y + 45 }, 3); const said = hold(w, c, 3); expect(said.join()).toMatch(/Hanna: They took my brother/);
    w.trip!.stops[STOPS.findIndex((s) => s.id === 'barrow') * STOP_SLOTS] = STOP_PHASE.won;
    hold(w, c, 0.1); expect(hold(w, c, 6).join()).not.toMatch(/Hanna/);
    const { w: u } = ended(), v = mid(u, 'besieged'); hold(u, { x: v.x, y: v.y + 45 }, 3); const all = hold(u, { x: v.x, y: v.y + 3 }, 90);
    expect(all.filter((t) => /^Hanna: I was tied|^Jory: Look who/.test(t))).toEqual([]);
    expect(all.join('\n')).toMatch(/They lay down/); expect(all.join('\n')).toMatch(/Look who came/); expect(all.join('\n')).not.toMatch(/camp/);
  });
  it('leaves other lands as they were', () => {
    const w = room(1, undefined, 3, 'trip2'), m = mid(w, 'barrow'); hold(w, m, 2);
    expect(people(w)).toEqual([]);
    hold(w, m, 60, () => beat(w, 'barrow')); hold(w, mid(w, 'besieged'), 1);
    expect(stopPhase(w, 'besieged')).not.toBe(STOP_PHASE.won);
  });

  describe('gives the party its item (story-gift.ts)', () => {
    const page = wearNo('page'), store = (v: number): World => { const w = land(); w.items!.own[page] = v; return w; };
    it('from the one it is about, who says so, as the world stands still for it', () => {
      const w = land(), m = mid(w, 'barrow'); let stood = '';
      hold(w, m, 2);
      const said = hold(w, { x: m.x + 1, y: m.y - 4 }, 60, () => { if (stopPhase(w, 'barrow') !== STOP_PHASE.won) beat(w, 'barrow'); stood = moment(w)?.name ?? stood; });
      expect(said.some((s) => /^Jory: I tore out the page/.test(s))).toBe(true);
      expect([stood, wears(w, 0, 'page') > 0, w.items!.got[GOT.count], giftWaits(w)]).toEqual(['gift', true, 1, false]);
      const had = snapshot(w); giveStory(w); expect(w.items!.got[GOT.count]).toBe(1); restore(w, had);
    });
    it('also to a party that goes on without being thanked, and to everybody who is there', () => {
      const w = land(); w.trip!.stops[STOPS.findIndex((s) => s.id === 'barrow') * STOP_SLOTS] = STOP_PHASE.won;
      joinSeat(w, 1); expect(giftWaits(w)).toBe(true); giveStory(w);
      expect([wears(w, 0, 'page') > 0, wears(w, 1, 'page') > 0, wears(w, 2, 'page') > 0, moment(w)]).toEqual([true, true, false, undefined]);
    });
    it('perfect by the luck of the land, better for who has an ordinary one; who gets nothing better gets a thing to use once, and coins if they carry them all', () => {
      const was = [WEAR.chance, WEAR.again], coins = (w: World) => packHas(w, 'coin');
      const first = dealt(land().def.id, 'once') % 4, [kind, next, , last] = [0, 1, 2, 3].map((q) => ((first + q) % 4) + 1), all = 15, bit = (k: number) => 1 << (k - 1), prizeOf = (k: number) => [PRIZE.flask, PRIZE.salts, PRIZE.chalk, PRIZE.bottle][k - 1];
      const after = (had: number, chance: number, again: number, once = 0): unknown[] => {
        [WEAR.chance, WEAR.again] = [chance, again];
        const w = store(had), n = coins(w); w.items!.once[0] = once; w.trip!.stops[STOPS.findIndex((s) => s.id === 'barrow') * STOP_SLOTS] = STOP_PHASE.won; giveStory(w);
        return [w.items!.own[page], w.items!.prize[0], coins(w) - n, ...(w.items!.once[0] ? [w.items!.once[0]] : [])];
      };
      try {
        expect(after(OWNS.none, 0, 1)).toEqual([OWNS.plain, PRIZE.plain, 0]);
        expect(after(OWNS.none, 1, 0)).toEqual([OWNS.perfect, PRIZE.perfect, 0]);
        expect(after(OWNS.plain, 0, 1)).toEqual([OWNS.perfect, PRIZE.perfect, 0]);
        expect(after(OWNS.plain, 1, 0)).toEqual([OWNS.plain, prizeOf(kind), 0, bit(kind)]);
        expect(after(OWNS.perfect, 1, 1, all - bit(kind))).toEqual([OWNS.perfect, prizeOf(kind), 0, all]);
        expect(after(OWNS.perfect, 1, 1, bit(kind))).toEqual([OWNS.perfect, prizeOf(next), 0, bit(kind) | bit(next)]);
        expect(after(OWNS.perfect, 1, 1, all - bit(last))).toEqual([OWNS.perfect, prizeOf(last), 0, all]);
        expect(after(OWNS.perfect, 1, 1, all)).toEqual([OWNS.perfect, PRIZE.other, WEAR.coins, all]);
        expect(after(OWNS.perfect * OWNS.lent, 0, 1)).toEqual([OWNS.plain | (OWNS.perfect * OWNS.lent), PRIZE.plain, 0]);
      } finally { [WEAR.chance, WEAR.again] = was; }
    });
    it('is perfect in about a tenth of all lands, and in a quarter for who has one', () => {
      const all = Array.from({ length: 4000 }, (_, q) => dealt(`landb${q.toString(16)}`, 'perfect') / 2 ** 32), share = (c: number) => all.filter((v) => v < c).length / all.length;
      expect(share(WEAR.chance)).toBeCloseTo(0.1, 1); expect(share(WEAR.again)).toBeCloseTo(0.25, 1);
    });
  });
});
