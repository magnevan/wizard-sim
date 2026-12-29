/**
 * Cheats: the Tools panel's edits to a running world (spawn, heal, runes, waves). Each is one Cheat, applied by
 * applyCheat. In a match it travels in its player's input (cheatInput: a flag, what to do, for whom), so every peer runs
 * it on the same tick, and rollback, a rejoin and a match log all carry it. The ones that stay on (infinite runes, god
 * mode, runes given or taken, items worn: world.ts Cheats) are world state. why: code/2026-12-22-cheats-in-the-input
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { devClearEnemies, devHeal, devRefillRunes, devRestartRun, devSkipLull, devSpawnAlly, devSpawnDummy, devSpawnEnemy, devStartWave, devStopWaves } from './dev';
import { EL, KEYED_EL, N_EL } from './elements';
import { WEAR_OFF, wear } from './worn';
import { AIM_UNIT, BTN, HELD_BUTTONS, quantize, type PlayerInput } from './input';
import { grant } from './survive';
import { comeBack } from './quiet';
import { setTired } from './tired';
import { FOE_STATS, MOVES, STOPS, TUNE_STEPS, moves, placeAt } from './trip';
import { CHEAT, KIND, MAX_SEATS, N_PU, PU, TEAM, concMax, runeCap, runesOf, runeMax, type World } from './world';

/** What a cheat can do. Their order is their number on the wire. */
export const CHEATS = [
  'spawn', 'ally', 'clear', 'refill', 'heal', 'infinite', 'finite', 'god', 'mortal',
  'give', 'take', 'allRunes', 'noRunes', 'usualRunes', 'wave', 'skipLull', 'stopWaves', 'newRun', 'powerUp', 'dummy',
  'gmReset', 'gmSkip', 'gmScale', 'gmReplay', 'gmAdd', 'gmTune', 'gmHelp', 'gmHelpAt', 'tire', 'back', 'wear',
] as const;
export interface Cheat {
  do: (typeof CHEATS)[number];
  /** The seat it is for; missing, every seat (one still empty too, so a player who joins later has it). */
  who?: number;
  /** The game master's (gm...): GM_ARG. give, take: the element; spawn: the enemy (ARCH); wave: its number; powerUp: PU; tire: how tired, percent; wear: which of WEARS to put on, plus WEAR_OFF to take it off. 0 to 255, but for the game master's. */
  arg?: number;
  /** spawn, ally, dummy: where; back: where they had walked to (world u). */
  x?: number;
  y?: number;
}

/** Is it a game master's move? Those are for no seat in particular. */
const isGm = (what: Cheat['do']): boolean => what.startsWith('gm');
/** What a game master's move says: a byte, and what is past it goes where the seat would (cheatInput). gmReset, gmSkip: the stop's place in STOPS, or `spot`. */
export const GM_ARG = {
  /** gmScale, gmReplay: the stop, and how big it should stand. */
  stop: (stop: number, by: number): number => (stop << 3) | (Math.max(MOVES.least, Math.min(MOVES.most, by)) - MOVES.least),
  /** gmReset, gmSkip: the crew added at a spot. */
  spot: (spot: number): number => 128 | spot,
  /** gmAdd: the crew (trip.ts CREWS), and the spot by the road (addSpots). */
  add: (crew: number, spot: number): number => (crew << 5) | spot,
  /** gmHelp: the stop, gmHelpAt: the spot an added crew waits at; and what a runner fetches (trip.ts HELP). */
  help: (at: number, help: number): number => (at << 3) | help,
  /** gmTune: which of FOES, which of FOE_STATS, and how many steps. */
  tune: (foe: number, stat: number, by: number): number => (foe * FOE_STATS.length + stat) * (2 * TUNE_STEPS + 1) + by + TUNE_STEPS,
} as const;
/** Makes the game master's move in a cheat (trip.ts moves). False: it can't be made now, and nothing changed. */
function gmMove(w: World, what: Cheat['do'], arg: number): boolean {
  const one = what === 'gmReset' || what === 'gmSkip', at = one && arg & 128 ? arg & 31 : undefined, id = STOPS[one ? arg : arg >> 3]?.id ?? '', by = (arg & 7) + MOVES.least;
  switch (what) {
    case 'gmReset': return moves.reset(w, at ?? id);
    case 'gmSkip': return moves.skip(w, at ?? id);
    case 'gmScale': return moves.scale(w, id, by);
    case 'gmReplay': return moves.replay(w, id, by);
    case 'gmAdd': return moves.add(w, arg >> 5, arg & 31);
    case 'gmTune': { const steps = 2 * TUNE_STEPS + 1, k = Math.floor(arg / steps); return moves.tune(w, Math.floor(k / FOE_STATS.length), k % FOE_STATS.length, (arg % steps) - TUNE_STEPS); }
    case 'gmHelp': return arg >> 3 < STOPS.length && moves.help(w, arg >> 3, arg & 7);
    case 'gmHelpAt': return moves.help(w, placeAt(w, arg >> 3), arg & 7);
    default: return false;
  }
}

/** `input` (seat `seat`'s for the next tick) with the cheat in it. It takes the place of the tick's element presses and aim. */
export function cheatInput(w: World, seat: number, input: PlayerInput, c: Cheat): PlayerInput {
  const arg = c.arg ?? 0, at = c.x !== undefined && c.y !== undefined;
  return quantize({
    ...input,
    buttons: (input.buttons & HELD_BUTTONS) | BTN.cheat | (CHEATS.indexOf(c.do) << 8) | ((isGm(c.do) ? arg >> 8 : c.who === undefined ? 0 : c.who + 1) << 13),
    press0: arg & 15, press1: (arg >> 4) & 15,
    ...(at ? { aimX: (c.x! - w.bodies.x[seat]) / AIM_UNIT, aimY: (c.y! - w.bodies.y[seat]) / AIM_UNIT } : {}),
  });
}

/** The cheat in seat `seat`'s input, or null: none, or a number that means nothing. */
function cheatIn(w: World, seat: number, i: PlayerInput): Cheat | null {
  const what = CHEATS[(i.buttons >> 8) & 31], who = (i.buttons >> 13) & 7;
  if (!what || who > MAX_SEATS) return null;
  const gm = isGm(what);
  return {
    do: what, who: who && !gm ? who - 1 : undefined, arg: i.press0 | (i.press1 << 4) | (gm ? who << 8 : 0),
    x: w.bodies.x[seat] + i.aimX * AIM_UNIT, y: w.bodies.y[seat] + i.aimY * AIM_UNIT,
  };
}

/** First in the step: runs the cheats in this tick's inputs, and gives back the inputs without them. */
export function takeCheats(w: World, inputs: readonly PlayerInput[]): readonly PlayerInput[] {
  let out: PlayerInput[] | null = null;
  for (let s = 0; s < inputs.length; s++) {
    const i = inputs[s];
    if (!i || !(i.buttons & BTN.cheat)) continue;
    const c = w.seats.active[s] ? cheatIn(w, s, i) : null;
    if (c) applyCheat(w, c);
    out ??= inputs.slice();
    out[s] = { ...i, buttons: i.buttons & HELD_BUTTONS, press0: 0, press1: 0 };
  }
  return out ?? inputs;
}

/** Last in the step: infinite runes and god mode top their players up. */
export function holdCheats(w: World): void {
  const f = w.cheats.flags;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!f[s] || !w.seats.active[s]) continue;
    if (f[s] & CHEAT.infinite) devRefillRunes(w, s);
    if (f[s] & CHEAT.god) heal(w, s);
  }
}

const heal = (w: World, s: number): void => { if (w.bodies.kind[s] === KIND.wizard && w.bodies.team[s] === TEAM.players) devHeal(w, s); };

/** `f` with seat `s` as themselves: a battery's driver holds the defence's runes, and a cheat is about their own. */
function asThemselves(w: World, s: number, f: (driving: boolean) => void): void {
  const drive = w.battery?.drive, was = drive ? drive[s] : -1;
  if (drive) drive[s] = -1;
  f(was >= 0);
  if (drive) drive[s] = was;
}

/** Seat `s`'s runes of element `id` become `n` (as near as its cap allows); runes gained come full, runes lost are gone. */
function setRunes(w: World, s: number, id: number, n: number, driving: boolean): void {
  const k = s * N_EL + id - 1, had = runesOf(w, s, id);
  w.cheats.runes[k] = Math.round(Math.max(0, Math.min(runeCap(w, s, id), n)) - runesOf(w, s, id, true));
  if (driving) return; // the pools hold the defence's runes until they step away
  const more = runesOf(w, s, id) - had, seats = w.seats;
  if (id === EL.shield) seats.conc[s] = more > 0 ? concMax(w, s) : Math.min(seats.conc[s], concMax(w, s));
  else if (id !== EL.sigil) seats.runes[k] = Math.min(runeMax(w, s, id), seats.runes[k] + Math.max(0, more));
}

/** Seat `s` puts an item on or takes it off; the runes it gives come full, the ones it takes along are gone. */
function wearNow(w: World, s: number, arg: number, driving: boolean): void {
  const had = Array.from({ length: KEYED_EL + 1 }, (_, id) => runeMax(w, s, id));
  if (!wear(w, s, arg & (WEAR_OFF - 1), arg < WEAR_OFF) || driving) return;
  for (let id = 1; id <= KEYED_EL; id++) {
    const k = s * N_EL + id - 1, now = runeMax(w, s, id);
    if (now !== had[id]) w.seats.runes[k] = Math.min(now, w.seats.runes[k] + Math.max(0, now - had[id]));
  }
}

/** False: a game master's move that couldn't be made, or a way back that wasn't open. */
export function applyCheat(w: World, c: Cheat): boolean {
  const arg = c.arg ?? 0, from = c.who ?? 0, to = c.who ?? MAX_SEATS - 1;
  const seats = (f: (s: number) => void): void => { for (let s = from; s <= to; s++) f(s); };
  const here = (f: (s: number) => void): void => seats((s) => { if (w.seats.active[s]) f(s); });
  const flag = (bit: number, on: boolean): void => seats((s) => { w.cheats.flags[s] = on ? w.cheats.flags[s] | bit : w.cheats.flags[s] & ~bit; });
  const every = (n: (s: number, id: number) => number): void => seats((s) => asThemselves(w, s, (d) => { for (let id = 1; id <= KEYED_EL; id++) setRunes(w, s, id, n(s, id), d); }));
  const inside = (v: number, size: number): number => Math.max(0.6 - size / 2, Math.min(size / 2 - 0.6, v));
  const x = inside(c.x ?? 0, w.dims.w), y = inside(c.y ?? 0, w.dims.h);
  switch (c.do) {
    case 'spawn': if (arg > 0 && arg < ARCHETYPES.length) devSpawnEnemy(w, arg, x, y); break;
    case 'ally': devSpawnAlly(w, ARCH.soldier, x, y); break;
    case 'dummy': devSpawnDummy(w, x, y); break;
    case 'clear': devClearEnemies(w); break;
    case 'refill': here((s) => devRefillRunes(w, s)); break;
    case 'heal': here((s) => heal(w, s)); break;
    case 'infinite': flag(CHEAT.infinite, true); here((s) => devRefillRunes(w, s)); break;
    case 'finite': flag(CHEAT.infinite, false); break;
    case 'god': flag(CHEAT.god, true); here((s) => heal(w, s)); break;
    case 'mortal': flag(CHEAT.god, false); break;
    case 'give': case 'take':
      if (arg >= 1 && arg <= KEYED_EL) seats((s) => asThemselves(w, s, (d) => setRunes(w, s, arg, runesOf(w, s, arg) + (c.do === 'give' ? 1 : -1), d)));
      break;
    case 'allRunes': every((s, id) => runeCap(w, s, id)); break;
    case 'noRunes': every(() => 0); break;
    case 'usualRunes': every((s, id) => runesOf(w, s, id, true)); break;
    case 'wave': devStartWave(w, Math.max(1, arg), 2); break;
    case 'skipLull': devSkipLull(w); break;
    case 'stopWaves': devStopWaves(w); break;
    case 'newRun': devRestartRun(w); break;
    case 'powerUp': if (w.run && arg > 0 && arg < N_PU) here((s) => grant(w, s, arg, arg === PU.deepEl ? EL.fire : 0)); break;
    case 'tire': here((s) => setTired(w, arg / 100, s)); break;
    case 'wear': seats((s) => asThemselves(w, s, (d) => wearNow(w, s, arg, d))); break;
    // (not the panel's: sent by a page that has its seat back after a drop, for that seat, client netplay.ts)
    case 'back': return c.who !== undefined && comeBack(w, c.who, x, y);
    default: if (!gmMove(w, c.do, arg)) return false; w.trip!.made[0]++;
  }
  return true;
}
