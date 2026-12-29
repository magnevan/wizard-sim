/** Items worn (worn.ts): two slots, the Life stone, the Blink boots and the crown. */
import { describe, expect, it } from 'vitest';
import { BTN, CASTING, EL, MAX_SEATS, NO_INPUT, N_EL, WEARS, WEAR_OFF, applyCheat, blinkCost, cheatInput, cheatsOf, concMax, createWorld, hashWorld, jewelOf, restore, runeCap, runeMax, runesOf, snapshot, step, wears, wornBy, type PlayerInput, type WearId, type World } from '../src';

const at = (id: WearId): number => WEARS.findIndex((x) => x.id === id);
const on = (w: World, id: WearId, who?: number): boolean => applyCheat(w, { do: 'wear', who, arg: at(id) });
const off = (w: World, id: WearId, who?: number): boolean => applyCheat(w, { do: 'wear', who, arg: at(id) + WEAR_OFF });
/** The wilds' runes: one of each element. */
function arena(players = 1): World {
  const w = createWorld(3, players, { room: 'sanctum', dummies: false });
  for (let s = 0; s < MAX_SEATS; s++) for (const id of [EL.fire, EL.cold, EL.lightning, EL.life, EL.earth]) while (runesOf(w, s, id) > 1) applyCheat(w, { do: 'take', who: s, arg: id });
  return w;
}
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
    expect([wornBy(w, 0), wears(w, 0, 'crown'), wornBy(w, 1)]).toEqual([2, false, 0]);
    off(w, 'stone', 0); on(w, 'crown', 0);
    expect([wornBy(w, 0), wears(w, 0, 'crown')]).toEqual([2, true]);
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
    let blinks = 0;
    for (let k = 0; k < 4; k++) {
      const x = w.bodies.x[0], conc = w.seats.conc[0];
      w.seats.conc[0] = Math.min(conc, concMax(w, 0) - k * 30);
      cast(w, [EL.shield], 1);
      if (Math.abs(w.bodies.x[0] - x) > 1) blinks++;
      go(w, { buttons: BTN.clear }); go(w, { aimX: -200 }, 20); w.bodies.x[0] = 0;
    }
    expect(blinks).toBe(3);
  });

  it("a jewel of the crown gives a rune until its element's last rune is spent, and only that one goes dark", () => {
    const w = arena();
    on(w, 'crown', 0);
    expect([pool(w, EL.fire), pool(w, EL.cold), pool(w, EL.lightning), pool(w, EL.life)]).toEqual([[2, 2], [2, 2], [2, 2], [1, 1]]);
    cast(w, [EL.fire], 1, BTN.self);
    expect([jewelOf(w, 0, EL.fire), runeMax(w, 0, EL.fire)]).toEqual(['lit', 2]);
    go(w, {}, 60); w.seats.runes[EL.fire - 1] = 1;
    cast(w, [EL.fire], 1, BTN.self);
    expect([jewelOf(w, 0, EL.fire), jewelOf(w, 0, EL.cold), runeMax(w, 0, EL.fire)]).toEqual(['dark', 'lit', 1]);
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
    expect(jewelOf(w, 0, EL.fire)).toBe('dark');
    const v = arena();
    on(v, 'crown', 0);
    go(v, { press0: EL.fire }); go(v); go(v, { buttons: BTN.force }, 30);
    expect(jewelOf(v, 0, EL.fire)).toBe('lit');
    go(v, { buttons: BTN.force }, 300); v.seats.runes[EL.fire - 1] = 1; // (held past its natural end, upkeep eats into the other one)
    v.seats.runes[EL.cold - 1] = v.seats.runes[EL.life - 1] = 0; go(v, { buttons: BTN.force }, 5);
    expect(jewelOf(v, 0, EL.fire)).toBe('lit'); // (while it flows)
    go(v, {}, 3);
    expect(jewelOf(v, 0, EL.fire)).toBe('dark');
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

  it('are the same for every peer, through a rollback and into the next room', () => {
    const send = (w: World, id: WearId): void => { step(w, [cheatInput(w, 0, NO_INPUT, { do: 'wear', who: 1, arg: at(id) }), NO_INPUT]); };
    const a = arena(2), b = arena(2);
    for (const w of [a, b]) { send(w, 'crown'); send(w, 'boots'); }
    expect(hashWorld(a)).toBe(hashWorld(b));
    const s = snapshot(a);
    a.seats.runes[N_EL + EL.cold - 1] = 0; off(a, 'boots', 1);
    restore(a, s);
    expect(hashWorld(a)).toBe(hashWorld(b));
    const next = createWorld(3, 2, { room: 'sanctum', cheats: cheatsOf(a) });
    expect([wears(next, 1, 'crown'), wears(next, 1, 'boots'), wornBy(next, 0)]).toEqual([true, true, 0]);
  });
});
