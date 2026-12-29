/** Items worn (worn.ts): two slots, what each does, ordinary and perfect, and how they come from a story's end and go along. */
import { describe, expect, it } from 'vitest';
import { BTN, CAMP_PRESS, CAMP_SAY, CASTING, EL, MAX_SEATS, NO_INPUT, N_EL, OWNS, SINK, STRUCT, WEAR, WEARS, aimWord, applyCheat, blinkCost, cheatInput, concMax, createWorld, hashWorld, jewelOf, keptOf, onwardCarry, onwardSeats, ownsWord, partyHas, pickWear, restore, rodAt, runeCap, runeMax, runeRate, runesOf, snapshot, step, wearNo, wears, wornBy, wornIn, type PlayerInput, type WearId, type World } from '../src';
import { energyLoad, energyUpkeep } from '../src/walls';
import { lingerLife } from '../src/world';
import { own, risesWith, settledConc } from '../src/worn';
import { room } from './trip-walk';

const on = (w: World, id: WearId, who?: number, level: number = OWNS.plain): boolean => applyCheat(w, { do: 'wear', who, arg: wearNo(id) * 4 + level });
const off = (w: World, id: WearId, who?: number): boolean => on(w, id, who, OWNS.none);
/** A road, with nobody on it but the party: a wizard has one rune of each element there. */
function arena(players = 1): World { const w = room(players, undefined, 3, 'trip4'); applyCheat(w, { do: 'clear' }); return w; }
const go = (w: World, input: Partial<PlayerInput> = {}, ticks = 1): void => { for (let t = 0; t < ticks; t++) step(w, [{ ...NO_INPUT, aimX: 200, ...input }]); };
/** Queues `els` and casts them with Force, held for `hold` ticks. */
function cast(w: World, els: number[], hold: number, buttons: number = BTN.force): void {
  for (const e of els) { go(w, { press0: e }); go(w); }
  go(w, { buttons }, hold); go(w, {}, 40); // (wound up, cast and over)
}
const held = (w: World, id: number): number => w.seats.runes[id - 1];
const pool = (w: World, id: number): [number, number] => [Math.floor(held(w, id)), runeMax(w, 0, id)];
const full = (w: World): void => { for (const id of [EL.fire, EL.cold, EL.lightning, EL.life]) w.seats.runes[id - 1] = runeMax(w, 0, id); };

describe('worn items', () => {
  it('go in two slots: a third stays off until one comes off', () => {
    const w = arena();
    on(w, 'stone', 0); on(w, 'boots', 0); on(w, 'crown', 0);
    expect([wornBy(w, 0), wears(w, 0, 'crown'), wornBy(w, 1)]).toEqual([2, 0, 0]);
    off(w, 'stone', 0); on(w, 'crown', 0);
    expect([wornBy(w, 0), wears(w, 0, 'crown')]).toEqual([2, OWNS.plain]);
  });

  it('the Life stone gives a full Life rune and takes it along again', () => {
    const w = arena();
    expect(pool(w, EL.life)).toEqual([1, 1]);
    on(w, 'stone', 0);
    expect(pool(w, EL.life)).toEqual([2, 2]);
    off(w, 'stone', 0);
    expect([held(w, EL.life), runeMax(w, 0, EL.life)]).toEqual([1, 1]);
  });

  it('the rune controls still give and take one at a time with an item on', () => {
    const w = arena();
    on(w, 'stone', 0);
    applyCheat(w, { do: 'give', who: 0, arg: EL.life });
    expect(runeMax(w, 0, EL.life)).toBe(3);
    applyCheat(w, { do: 'take', who: 0, arg: EL.life });
    expect(runeMax(w, 0, EL.life)).toBe(2);
  });

  it('the boots take 10 off a Blink, for whoever wears them, so three fit in a full bar', () => {
    const w = arena(2);
    on(w, 'boots', 0);
    expect([blinkCost(w, 0), blinkCost(w, 1)]).toEqual([CASTING.blinkCost - 10, CASTING.blinkCost]);
    const x0 = w.bodies.x[0], y0 = w.bodies.y[0];
    let blinks = 0;
    for (let k = 0; k < 4; k++) {
      const x = w.bodies.x[0], conc = w.seats.conc[0];
      w.seats.conc[0] = Math.min(conc, concMax(w, 0) - k * 30);
      cast(w, [EL.shield], 1);
      if (Math.abs(w.bodies.x[0] - x) > 1) blinks++;
      go(w, { buttons: BTN.clear }); go(w, { aimX: -200 }, 20); w.bodies.x[0] = x0; w.bodies.y[0] = y0;
    }
    expect(blinks).toBe(3);
  });

  it("a jewel of the crown gives a rune until its element's last rune is spent twice, and only that one goes dark", () => {
    const w = arena();
    on(w, 'crown', 0);
    expect([pool(w, EL.fire), pool(w, EL.cold), pool(w, EL.lightning), pool(w, EL.life)]).toEqual([[2, 2], [2, 2], [2, 2], [1, 1]]);
    cast(w, [EL.fire], 1, BTN.self);
    expect([jewelOf(w, 0, EL.fire), runeMax(w, 0, EL.fire)]).toEqual(['lit', 2]);
    const last = (): void => { go(w, {}, 60); w.seats.runes[EL.fire - 1] = 1; cast(w, [EL.fire], 1, BTN.self); };
    last(); expect([jewelOf(w, 0, EL.fire), runeMax(w, 0, EL.fire)]).toEqual(['dim', 2]);
    last(); expect([jewelOf(w, 0, EL.fire), jewelOf(w, 0, EL.cold), runeMax(w, 0, EL.fire)]).toEqual(['dark', 'lit', 1]);
    go(w, {}, 1200);
    expect(pool(w, EL.fire)).toEqual([1, 1]);
  });

  it('queueing the last rune and letting it go again spends nothing', () => {
    const w = arena();
    on(w, 'crown', 0);
    for (let k = 0; k < 2; k++) { go(w, { press0: EL.fire }); go(w); }
    expect([Math.floor(held(w, EL.fire)), jewelOf(w, 0, EL.fire)]).toEqual([0, 'lit']);
    go(w, { buttons: BTN.clear }); go(w);
    expect([pool(w, EL.fire), jewelOf(w, 0, EL.fire)]).toEqual([[2, 2], 'lit']);
  });

  it('a beam spends its runes once it flows, however much came back while it did', () => {
    const w = arena();
    on(w, 'crown', 0);
    cast(w, [EL.fire, EL.fire], 100);
    expect(jewelOf(w, 0, EL.fire)).toBe('dim');
    const v = arena();
    on(v, 'crown', 0);
    go(v, { press0: EL.fire }); go(v); go(v, { buttons: BTN.force }, 30);
    expect(jewelOf(v, 0, EL.fire)).toBe('lit');
    go(v, { buttons: BTN.force }, 300); v.seats.runes[EL.fire - 1] = 1; // (held past its natural end, upkeep eats into the other one)
    v.seats.runes[EL.cold - 1] = v.seats.runes[EL.life - 1] = 0; go(v, { buttons: BTN.force }, 5);
    expect(jewelOf(v, 0, EL.fire)).toBe('lit'); // (while it flows)
    go(v, {}, 3);
    expect(jewelOf(v, 0, EL.fire)).toBe('dim');
  });

  it('a spell let go early gives its rune back, and the jewel with it', () => {
    const w = arena();
    on(w, 'crown', 0);
    cast(w, [EL.fire, EL.fire], 20);
    expect([jewelOf(w, 0, EL.fire), runeMax(w, 0, EL.fire), held(w, EL.fire) > 1.5]).toEqual(['lit', 2, true]);
    const u = arena();
    on(u, 'crown', 0); u.seats.runes[EL.fire - 1] = 1.6;
    cast(u, [EL.fire], 20); // (0.6 left, and most of the one paid back)
    expect([jewelOf(u, 0, EL.fire), held(u, EL.fire) > 1.2]).toEqual(['lit', true]);
    const v = arena();
    on(v, 'crown', 0);
    cast(v, [EL.arcane, EL.fire, EL.fire], 1, BTN.weapon); // (a burst, not charged)
    expect([jewelOf(v, 0, EL.fire), held(v, EL.fire) >= 1]).toEqual(['lit', true]);
  });

  it('All runes gives an item its rune on top of the full size', () => {
    const w = arena(), most = runeCap(w, 0, EL.life);
    on(w, 'stone', 0); applyCheat(w, { do: 'allRunes', who: 0 });
    expect(runeMax(w, 0, EL.life)).toBe(most + 1);
    off(w, 'stone', 0);
    expect(runeMax(w, 0, EL.life)).toBe(most);
  });

  it('infinite runes keep every jewel lit', () => {
    const w = arena();
    on(w, 'crown', 0); applyCheat(w, { do: 'infinite', who: 0 }); full(w);
    cast(w, [EL.fire, EL.fire], 30);
    expect(jewelOf(w, 0, EL.fire)).toBe('lit');
  });

  it('are the same for every peer, through a rollback', () => {
    const send = (w: World, id: WearId): void => { step(w, [cheatInput(w, 0, NO_INPUT, { do: 'wear', who: 1, arg: wearNo(id) * 4 + 1 }), NO_INPUT]); };
    const a = arena(2), b = arena(2);
    for (const w of [a, b]) { send(w, 'crown'); send(w, 'boots'); }
    expect(hashWorld(a)).toBe(hashWorld(b));
    const s = snapshot(a);
    a.seats.runes[N_EL + EL.cold - 1] = 0; off(a, 'boots', 1);
    restore(a, s);
    expect(hashWorld(a)).toBe(hashWorld(b));
  });
});

describe('what each item does, ordinary and perfect', () => {
  const both = <V>(id: WearId, f: (w: World) => V): V[] => [OWNS.none, OWNS.plain, OWNS.perfect].map((level) => { const w = arena(); on(w, id, 0, level); return f(w); });

  it('the stone and the finger: a rune, and with a perfect one that element comes back faster', () => {
    for (const [id, el] of [['stone', EL.life], ['finger', EL.water]] as const) {
      expect(both(id, (w) => runeMax(w, 0, el))).toEqual([1, 2, 2]);
      const [none, plain, perfect] = both(id, (w) => { w.seats.runes.fill(0, 0, N_EL); return runeRate(w, 0, el, 0); });
      expect(plain).toBeCloseTo(none); expect(perfect).toBeCloseTo(none * WEAR.regen);
    }
  });
  it('the boots', () => expect(both('boots', (w) => blinkCost(w, 0))).toEqual([CASTING.blinkCost, CASTING.blinkCost - WEAR.blink, CASTING.blinkCost - WEAR.blinkPerfect]));
  it('the crown has a jewel of Earth only when perfect', () => {
    expect(both('crown', (w) => [EL.fire, EL.cold, EL.lightning, EL.earth].map((e) => runeMax(w, 0, e)))).toEqual([[1, 1, 1, 1], [2, 2, 2, 1], [2, 2, 2, 2]]);
  });
  it('the crown can be tuned to let each jewel be used up only once', () => {
    const was = WEAR.jewelUses; WEAR.jewelUses = 1;
    try {
      const w = arena(); on(w, 'crown', 0);
      w.seats.runes[EL.fire - 1] = 1; cast(w, [EL.fire], 1, BTN.self);
      expect(jewelOf(w, 0, EL.fire)).toBe('dark');
    } finally { WEAR.jewelUses = was; }
  });
  it('the rod gives its rune to what it is turned to, Lightning only when perfect', () => {
    const w = arena(2); on(w, 'rod', 0);
    expect([rodAt(w, 0), runeMax(w, 0, EL.water)]).toEqual([EL.water, 2]);
    expect(both('rod', (v) => { v.items!.rod[0] = 3; return runeMax(v, 0, EL.lightning); })).toEqual([1, 1, 2]);
  });
  it('the page: whoever its wearer heals up stands with more, and its wearer does, alone', () => {
    expect(both('page', (w) => risesWith(w, 0, SINK.aloneHp, true))).toEqual([SINK.aloneHp, WEAR.rise, WEAR.risePerfect]);
    const share = (level: number): number => {
      const w = arena(2), b = w.bodies; on(w, 'page', 0, level);
      b.x[1] = b.x[0] + 2; b.y[1] = b.y[0]; b.hp[1] = 0;
      for (let t = 0; t < 1500; t++) {
        step(w, [{ ...NO_INPUT, aimX: 64, press0: t % 40 === 0 ? EL.life : 0, buttons: t % 40 > 5 ? BTN.force : 0 }, NO_INPUT]);
        w.seats.runes[EL.life - 1] = 1;
        if (t > 20 && !b.downed[1]) return b.hp[1] / b.maxHp[1];
      }
      return -1;
    };
    expect(share(OWNS.none)).toBeLessThan(WEAR.rise);
    expect(share(OWNS.plain)).toBeGreaterThanOrEqual(WEAR.rise); expect(share(OWNS.plain)).toBeLessThan(WEAR.risePerfect);
    expect(share(OWNS.perfect)).toBeGreaterThanOrEqual(WEAR.risePerfect);
  });
  it('the cushion: only for who stands still, and sooner with a perfect one', () => {
    const after = (s: number, walks = 0) => both('cushion', (w) => { go(w, { moveX: 100 }); go(w, { moveX: walks }, s * 60 - 1); go(w, { moveX: walks }); return settledConc(w, 0); });
    expect(after(WEAR.sits)).toEqual([1, WEAR.conc, WEAR.conc]);
    expect(after(WEAR.sitsPerfect)).toEqual([1, 1, WEAR.conc]);
    expect(after(WEAR.sits, 100)).toEqual([1, 1, 1]);
  });
  it('the oil', () => expect(both('oil', (w) => [lingerLife(w, 0), lingerLife(w, 1), lingerLife(w, 20)])).toEqual([[1, 1, 1], [WEAR.lasts, 1, 1], [WEAR.lastsPerfect, 1, 1]]));
  it('the mirror: a ward is free, Life in one is not, and a ward still breaks when the Concentration is gone', () => {
    const ward = (els: number[], id?: WearId): World => { const w = arena(); if (id) on(w, id, 0); cast(w, els, 1, BTN.self); expect(energyLoad(w, 0)).toBeGreaterThan(0); return w; };
    expect(energyUpkeep(ward([EL.shield, EL.fire], 'mirror'), 0)).toBe(0);
    expect(energyUpkeep(ward([EL.shield, EL.life], 'mirror'), 0)).toBe(energyUpkeep(ward([EL.shield, EL.life]), 0));
    const w = ward([EL.shield], 'mirror');
    w.seats.conc[0] = STRUCT.reserve - 5; step(w, [NO_INPUT]);
    expect(energyLoad(w, 0)).toBe(0);
  });
});

describe('owning items', () => {
  /** What a page says for its player as they come in. */
  const tell = (w: World, s: number, word: number): void => step(w, Array.from({ length: MAX_SEATS }, (_, q) => (q === s ? { ...NO_INPUT, press0: CAMP_PRESS, press1: CAMP_SAY.owns, ...aimWord(word) } : NO_INPUT)));
  const word = (own: Partial<Record<WearId, number>>, worn: WearId[] = [], rod = 0): number => ownsWord({ own: WEARS.map((x) => own[x.id] ?? 0), worn: worn.map((id) => wearNo(id) + 1), rod });

  it('a player says what they own and wear, whatever it is, and their aim stays where it was', () => {
    const w = arena(2), aim = w.seats.aimX[1];
    tell(w, 1, word({ mirror: 2, stone: 1, rod: 2 }, ['mirror', 'rod'], 3));
    expect([wears(w, 1, 'mirror'), wears(w, 1, 'rod'), rodAt(w, 1), wears(w, 1, 'stone'), w.seats.aimX[1]]).toEqual([2, 2, EL.lightning, 0, aim]);
    expect(ownsWord(keptOf(w, 1))).toBe(word({ mirror: 2, stone: 1, rod: 2 }, ['mirror', 'rod'], 3));
  });
  it('somebody new in a seat has what they say, not what whoever sat there owned; what the Tools panel lent the seat stays', () => {
    const w = arena(2), told = w.items!.told;
    tell(w, 1, word({ stone: 2 }, ['stone'])); on(w, 'oil', 1); w.items!.spent[4] = 1;
    expect(told[1]).toBe(1);
    tell(w, 1, word({ crown: 1 }, ['crown']));
    expect([told[1], partyHas(w, wearNo('stone')), wears(w, 1, 'crown'), jewelOf(w, 1, EL.fire), partyHas(w, wearNo('oil'))]).toEqual([2, 0, 1, 'lit', 1]);
  });
  it('what the Tools panel lends lies over what is really theirs, and leaves it when it goes', () => {
    const w = arena();
    own(w, 0, wearNo('stone'), OWNS.plain); on(w, 'stone', 0, OWNS.perfect); on(w, 'oil', 0);
    expect([wears(w, 0, 'stone'), keptOf(w, 0).own[wearNo('stone')], keptOf(w, 0).worn]).toEqual([OWNS.perfect, OWNS.plain, [wearNo('stone') + 1, 0]]);
    off(w, 'stone', 0); off(w, 'oil', 0);
    expect([wears(w, 0, 'stone'), wears(w, 0, 'oil')]).toEqual([OWNS.plain, 0]);
  });
  it('a friend may wear what one of the party owns, for as long as they are together', () => {
    const w = arena(2);
    tell(w, 0, word({ boots: 2 })); pickWear(w, 1, wearNo('boots'));
    expect([wears(w, 0, 'boots'), wears(w, 1, 'boots'), blinkCost(w, 1)]).toEqual([0, 2, CASTING.blinkCost - WEAR.blinkPerfect]);
    w.seats.active[0] = 0;
    expect([wears(w, 1, 'boots'), wornBy(w, 1)]).toEqual([0, 0]);
  });
  it('a third one picked takes the place of the one worn longest, and the ladle needs none', () => {
    const w = arena(2);
    for (const id of ['stone', 'boots', 'oil', 'ladle'] as const) own(w, 1, wearNo(id), 1);
    expect([wornIn(w, 1, 0), wornIn(w, 1, 1), wears(w, 0, 'ladle')]).toEqual([wearNo('stone'), wearNo('boots'), 1]);
    pickWear(w, 1, wearNo('oil'));
    expect([wornIn(w, 1, 0), wornIn(w, 1, 1), runeMax(w, 1, EL.life)]).toEqual([wearNo('boots'), wearNo('oil'), 1]);
    pickWear(w, 1, wearNo('oil')); pickWear(w, 1, wearNo('ladle'));
    expect([wornIn(w, 1, 0), wornIn(w, 1, 1)]).toEqual([wearNo('boots'), -1]);
  });
  it('goes along to the next land with its owner, whatever seat they have there, and what the Tools panel lent is never kept', () => {
    const w = arena(2);
    tell(w, 1, word({ crown: 1 }, ['crown'])); on(w, 'oil', 1); w.items!.spent[4] = 2;
    const next = createWorld(5, 2, { room: 'trip4', party: { v: 1, pools: {}, road: onwardSeats(onwardCarry(w), [1, -1, -1, -1]) } });
    expect([wears(next, 0, 'crown'), wears(next, 0, 'oil'), jewelOf(next, 0, EL.fire), jewelOf(next, 0, EL.cold), next.items!.told[0], next.items!.told[1]]).toEqual([1, 1, 'dark', 'lit', 1, 0]);
    expect(ownsWord(keptOf(next, 0)) & 0xfffff).toBe(word({ crown: 1 }));
  });
  it('a list from another player that is no such list changes nothing', () => {
    const w = createWorld(5, 1, { room: 'trip4', party: { v: 1, pools: {}, road: [[], [], [], [], [7, 7, 7]] } });
    expect([...w.items!.own].some((v) => v)).toBe(false);
  });
  it('are nowhere but on the roads', () => { const w = createWorld(3, 1, { room: 'sanctum' }); on(w, 'stone', 0); expect([w.items, wears(w, 0, 'stone')]).toEqual([null, 0]); });
});
