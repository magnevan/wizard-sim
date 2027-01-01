/**
 * World spells: runes held on Shift + Space turn the weather for everybody in the fight with the caster, themselves too, for
 * WEATHER.lasts seconds. Nine weathers, one an element, and mixes by three rules: Earth's rocks carry the other runes, Arcane
 * gathers a weather closer in, and the rest go on side by side. Each takes a Sigil, bound until it ends; Shield makes none, and under a roof there is none.
 *
 * Weathers stack, whoever cast them: strengths are read from the runes over a body (`over`), each further rune adding less (`grow`).
 * Opposites meet as a new one comes and use each other up rune for rune (`meet`), a rune counting for the share of its time it has
 * left, and one of a clear sky's Arcane for WEATHER.clears. So a weak caster never undoes a strong one's weather, only wears it down.
 *
 * It touches the party, the soldiers beside it and the enemies who have noticed them (`underSky`, weather-acts.ts). A camp that hasn't, villagers and
 * animals are left alone, and so is a body out of the caster's reach. The Stillness alone is the whole world's: some steps don't run
 * (`standsStill`), as in a moment (moment.ts), so all that has a clock slows alike.
 * What each does to whom is weather-acts.ts.
 * why: design/2026-12-30-weather-over-the-fight, code/2026-12-30-the-stillness-skips-steps
 */
import { underRoof } from './indoors';
import { T, WEATHER } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import { BIND_CLICK, type PlayerInput } from './input';
import { possessed } from './possess';
import { EV, MAX_SEATS, MAX_SKIES, MAX_WAITS, WAIT, type World } from './world';

/** A strength given for one rune and for four, at n: n / (n + h) scaled through both, so each further rune adds less and it has an end it never reaches. */
export function grow(s: { readonly one: number; readonly four: number }, n: number): number {
  if (n <= 0) return 0;
  const q = Math.min(3.9, Math.max(1.001, s.four / s.one)), h = (4 * q - 4) / (4 - q);
  return (s.one * (1 + h) * n) / (n + h);
}

export const runesAt = (w: World, k: number, id: number): number => w.weather.runes[k * N_EL + id - 1];
/** Does weather k carry its other runes on rocks? */
const rocky = (w: World, k: number): boolean => runesAt(w, k, EL.earth) > 0;
/** Is weather k drawn in by Arcane? */
export const gathered = (w: World, k: number): boolean => !w.weather.clear[k] && runesAt(w, k, EL.arcane) > 0;
/** u from its caster that weather k reaches. */
export const skyReach = (w: World, k: number): number => WEATHER.reach * (gathered(w, k) ? WEATHER.gather : 1);
/** Is there any weather at all? */
export const anySky = (w: World): boolean => { for (let k = 0; k < MAX_SKIES; k++) if (w.weather.owner[k] >= 0) return true; return false; };

/** The runes of element `id` in weather k that make a weather of their own (Earth's rocks take the others with them); a clear sky's Arcane. */
export function skyRunes(w: World, k: number, id: number): number {
  if (w.weather.owner[k] < 0) return 0;
  if (id === EL.arcane) return w.weather.clear[k] ? runesAt(w, k, id) : 0;
  return id !== EL.earth && rocky(w, k) ? 0 : runesAt(w, k, id) * (gathered(w, k) ? WEATHER.gathered : 1);
}

/** The runes of element `id` in the weather over body i, everybody's together. */
export function over(w: World, i: number, id: number): number {
  const y = w.weather, b = w.bodies;
  let n = 0;
  for (let k = 0; k < MAX_SKIES; k++) {
    const by = y.owner[k];
    if (by < 0) continue;
    const r = skyRunes(w, k, id);
    if (r && len(b.x[i] - b.x[by], b.y[i] - b.y[by]) <= skyReach(w, k)) n += r;
  }
  return n;
}

// ---- Calling one ----------------------------------------------------------------------------------

/** Would these runes turn the weather here: a Sigil and some element, no Shield, under an open sky? why: design/2026-12-30-weather-over-the-fight */
export const makesSky = (w: World, i: number, els: Uint8Array): boolean =>
  !underRoof(w) && !possessed(w, i) && !els[EL.shield - 1] && els[EL.sigil - 1] > 0 && els.some((n, e) => n > 0 && e !== EL.sigil - 1);

/** The place for one more weather, or -1. */
export const freeSky = (w: World): number => w.weather.owner.indexOf(-1);

/** Seat i's weather comes, out of `els` (its Sigil only holds it), and meets what is there. */
export function callSky(w: World, i: number, els: Uint8Array): void {
  const y = w.weather, k = freeSky(w), b = w.bodies;
  if (k < 0) return;
  const only = els.every((n, e) => !n || e === EL.arcane - 1 || e === EL.sigil - 1);
  y.owner[k] = i; y.left[k] = T(WEATHER.lasts); y.clear[k] = only ? 1 : 0;
  for (let e = 0; e < N_EL; e++) y.runes[k * N_EL + e] = e === EL.sigil - 1 ? 0 : els[e];
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.weather, who: i, x: b.x[i], y: b.y[i], look: leadOf(w, k), amount: els.reduce((a, n, e) => a + (e === EL.sigil - 1 ? 0 : n), 0) });
  const rest = Array.from({ length: MAX_SKIES }, (_, j) => j).filter((j) => j !== k && y.owner[j] >= 0);
  const heat = (j: number): number[] => (rocky(w, j) ? [] : pile(j, [EL.fire])), wetCold = (j: number): number[] => (rocky(w, j) ? [] : pile(j, [EL.water, EL.cold, EL.ice]));
  meet(w, heat(k), rest.flatMap(wetCold)); meet(w, wetCold(k), rest.flatMap(heat));
  const clear = (j: number): number[] => (y.clear[j] ? pile(j, [EL.arcane]) : []), cloudy = (j: number): number[] => (y.clear[j] ? [] : pile(j, ALL));
  meet(w, clear(k), rest.flatMap(cloudy)); meet(w, cloudy(k), rest.flatMap(clear));
  for (const j of [...rest, k]) if (spent(w, j)) endSky(w, j);
}
const ALL = Array.from({ length: N_EL }, (_, e) => e + 1);
/** Where weather k's runes of these elements are. */
const pile = (k: number, ids: readonly number[]): number[] => ids.map((id) => k * N_EL + id - 1);

/** What the runes at place p are good for against others: fewer the longer they have been up, and a clear sky's more. */
const holdAt = (w: World, p: number): number => { const k = Math.floor(p / N_EL); return (w.weather.runes[p] * w.weather.left[k] * (w.weather.clear[k] ? WEATHER.clears : 1)) / T(WEATHER.lasts); };
/** Two sides of opposed runes use each other up: as much of each goes as the smaller side is good for, shared out over a side by what each part of it is. */
function meet(w: World, a: readonly number[], b: readonly number[]): void {
  const sum = (side: readonly number[]): number => side.reduce((n, p) => n + holdAt(w, p), 0), A = sum(a), B = sum(b), gone = Math.min(A, B);
  if (gone <= 0) return;
  for (const p of a) w.weather.runes[p] *= 1 - gone / A;
  for (const p of b) w.weather.runes[p] *= 1 - gone / B;
}
/** Is nothing left in weather k but Arcane that has nothing to gather, or less than a twentieth of a rune? */
function spent(w: World, k: number): boolean {
  let n = 0;
  for (let id = 1; id <= N_EL; id++) if (w.weather.clear[k] || id !== EL.arcane) n += runesAt(w, k, id);
  return n < 0.05;
}

/** The element weather k shows first: Earth's rocks, else the one with the most runes. */
export function leadOf(w: World, k: number): number {
  if (rocky(w, k)) return EL.earth;
  let best = 0, most = 0;
  for (let id = 1; id <= N_EL; id++) if (runesAt(w, k, id) > most && (id !== EL.arcane || w.weather.clear[k])) { best = id; most = runesAt(w, k, id); }
  return best;
}

export function endSky(w: World, k: number): void {
  const y = w.weather, by = y.owner[k];
  if (by < 0) return;
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.weatherEnds, who: by, x: w.bodies.x[by], y: w.bodies.y[by], look: leadOf(w, k) });
  y.owner[k] = -1; y.left[k] = 0; y.clear[k] = 0; y.runes.fill(0, k * N_EL, (k + 1) * N_EL);
}

// ---- The Stillness ----------------------------------------------------------------------------------

/** How fast time runs, 0 to 1. */
export function pace(w: World): number {
  let n = 0;
  for (let k = 0; k < MAX_SKIES; k++) n += skyRunes(w, k, EL.cold) / (gathered(w, k) ? WEATHER.gathered : 1);
  return 1 - Math.min(0.9, grow(WEATHER.still, n));
}
/** How many times as fast the party's runes come back as the slowed world runs: Arcane in the Stillness gives them their speed back. */
export function runesPace(w: World): number {
  let n = 0;
  for (let k = 0; k < MAX_SKIES; k++) if (skyRunes(w, k, EL.cold) > 0) n += runesAt(w, k, EL.arcane);
  return n ? 1 + Math.min(1, n * WEATHER.runesBack) * (1 / pace(w) - 1) : 1;
}

/** Does the next step stand still under the Stillness? For the view, which asks before it runs. */
export const willStandStill = (w: World): boolean => { const p = pace(w); return p < 1 && w.weather.slow[0] + p < 1; };

/** The Stillness's weathers run by the clock on the wall: they age in every step, the ones that stand still too. */
function ageStill(w: World): void { for (let k = 0; k < MAX_SKIES; k++) if (w.weather.owner[k] >= 0 && skyRunes(w, k, EL.cold) > 0 && --w.weather.left[k] <= 0) endSky(w, k); }

/**
 * Under the Stillness the world owes itself only a share of each step, and runs one when a whole one is due. In the others it stands
 * still, and what is pressed waits (`was`, `waits`), so no tap and no rune is lost. Null: this one stands still. Else what the seats do in it.
 */
export function throughStillness(w: World, given: readonly PlayerInput[]): readonly PlayerInput[] | null {
  const y = w.weather, p = pace(w);
  ageStill(w); // (after p, so that willStandStill knew)
  if (p < 1 && y.slow[0] + p < 1) {
    y.slow[0] += p; y.held[0]++; y.still[0] = 1;
    for (let s = 0; s < MAX_SEATS; s++) if (given[s]) { y.was[s] |= given[s].buttons; wait(w, s, given[s]); }
    return null;
  }
  y.slow[0] = p < 1 ? y.slow[0] + p - 1 : 0; y.still[0] = 0;
  if (p === 1 && !y.was.some((n) => n) && !y.waitN.some((n) => n)) return given;
  return given.map((g, s) => {
    if (!g) return g;
    const buttons = g.buttons | (y.was[s] & ~w.seats.prevButtons[s]); // (one let go of meanwhile was let go of: only a new press waits)
    y.was[s] = 0;
    if (!y.waitN[s]) return buttons === g.buttons ? g : { ...g, buttons };
    wait(w, s, g);
    const [p01, aimX, aimY] = y.waits.subarray(s * MAX_WAITS * WAIT, s * MAX_WAITS * WAIT + 3);
    y.waits.copyWithin(s * MAX_WAITS * WAIT, (s * MAX_WAITS + 1) * WAIT, (s + 1) * MAX_WAITS * WAIT); y.waitN[s]--;
    const press0 = p01 & 15, press1 = p01 >> 4;
    return { ...g, buttons, press0, press1, ...(press0 >= BIND_CLICK ? { aimX, aimY } : {}) }; // (a click on the HUD may say more in the aim's place)
  });
}
function wait(w: World, s: number, g: PlayerInput): void {
  const y = w.weather, n = y.waitN[s];
  if (!g.press0 && !g.press1 || n >= MAX_WAITS) return;
  y.waits.set([g.press0 | (g.press1 << 4), g.aimX, g.aimY, 0], (s * MAX_WAITS + n) * WAIT);
  y.waitN[s]++;
}

// ---- The Fog ----------------------------------------------------------------------------------

/** How near an enemy has to be to pick out body t in a fog, u; Infinity with none. */
export function fogSight(w: World, t: number): number { const n = over(w, t, EL.steam); return n > 0 ? 1 / grow(WEATHER.fog, n) : Infinity; }
/** Is there a fog anywhere? */
export const foggy = (w: World): boolean => { for (let k = 0; k < MAX_SKIES; k++) if (skyRunes(w, k, EL.steam) > 0) return true; return false; };
