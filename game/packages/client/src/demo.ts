/**
 * Spell demos for screenshots (client only, like ?script=1 but for chosen spells): seat 0 and
 * seat 1 stand still and cast one spell each, over and over, at the dummies (seat 1 lags 37 ticks).
 *
 *   ?spell=arcane,fire/force          seat 0's spell: elements joined by , or + (an unescaped + arrives as a space)
 *   &spell2=water+cold/force          seat 1's (optional)
 *
 * Casts: force (held about 1.5 s, so channels and charges show), tap (Force clicked: an uncharged missile), area (the ring: aimed at yourself), place, self, weapon,
 * swing (force, held while the aim goes 3 u to either side), drag (a Place drawn left to right across the target), hold (the Area button held and never let go: the
 * placement preview), holddrag (held while dragging, never let go), burstheld / ringheld (Shift+RMB held and never let
 * go, at the target or on yourself: the burst's preview), guard or parry (Weapon cast, then Space held to block).
 * wait does nothing for a cycle (?spell=shield+earth/place;wait;wait keeps one wall up to watch it break).
 * A target after @ overrides where the seat aims: ?spell=shield+earth/drag@0,-2
 * Your hands, with nothing queued: strike, heavy, special, channel (Special held), retreat, block, on their
 * own or after a slash (?spell=sigil+cold/weapon;heavy and ?spell=sigil+cold/weapon;/heavy are the same).
 * Pure integer maths on the tick, so a given --ms shows the same moment.
 */
import { rules, type Element } from '@wizard-sim/rules';
import { AIM_UNIT, ARMS, BTN, EL, elementId, quantize, blowKey, type PlayerInput, type World } from '@wizard-sim/sim';

export interface Demo { els: number[]; cast: string; at?: [number, number]; seq?: Demo[] }

/** Several spells joined by ; take turns, one per cycle: ?spell=sigil/self;arcane/force */
export function parseDemo(s: string | null): Demo | null {
  if (!s) return null;
  if (s.includes(';')) {
    const seq = s.split(';').map(parseOne).filter((d): d is Demo => !!d);
    return seq.length ? { ...seq[0], seq } : null;
  }
  return parseOne(s);
}
function parseOne(s: string): Demo | null {
  // a bare hands word (wait, heavy, block...) is a cast with nothing queued, as if written /heavy
  const [q, c0 = HANDS.includes(s.split('@')[0]) ? s : 'force'] = s.split('/');
  const [cast, at] = c0.split('@');
  const xy = at ? at.split(',').map(Number) : null;
  // the keys pressed: 'ice' is pressed as Water then Cold (they combine in the queue)
  const els = q.split(/[+ ,]/).filter((e) => (rules.ALL as readonly string[]).includes(e)).flatMap((e) => rules.runesOf(e as Element).map((r) => elementId(r)));
  return els.length || HANDS.includes(cast) ? { els, cast, at: xy && xy.length === 2 && xy.every(Number.isFinite) ? [xy[0], xy[1]] : undefined } : null;
}

/** Casts that work with nothing queued: your hands (weapon moves and the guard's gestures). */
const HANDS = ['weapon', 'wait', 'strike', 'heavy', 'pilot', 'arms', 'special', 'channel', 'block', 'retreat'];
/** Ticks per demo cycle (the help panel's previews loop on it too). */
export const PERIOD = 170;
/** Where seat i aims: the middle dummy for seat 0, the left one for seat 1. */
const TARGET = [[0, -5], [-6, -4]] as const;

export function demoInput(w: World, tick: number, seat: number, d: Demo): PlayerInput {
  // seat 1 runs the same cycle 37 ticks behind, so one shot shows two moments of a spell
  const lag = tick - seat * 37;
  if (lag < 0) return quantize({ buttons: 0, press0: 0, press1: 0, moveX: 0, moveY: 0, aimX: 0, aimY: 0 });
  let ph = lag % PERIOD;
  if (d.seq) {
    // a sequence ending in `pilot` or `arms` plays it once, as long as it takes, after the others
    const n = d.seq.length, k = Math.floor(lag / PERIOD), last = d.seq[n - 1];
    if ((last.cast === 'pilot' || last.cast === 'arms') && k >= n - 1) { d = last; ph = lag - (n - 1) * PERIOD; }
    else d = d.seq[k % n];
  }
  const press0 = d.cast !== 'wait' && ph >= 6 && ph < 6 + d.els.length * 6 && (ph - 6) % 6 === 0 ? d.els[(ph - 6) / 6] : 0;
  const go = 10 + d.els.length * 6;
  let buttons = 0;
  if (d.cast === 'force' || d.cast === 'swing') buttons = ph >= go && ph < go + 90 ? BTN.force : 0;
  else if (d.cast === 'tap') buttons = ph >= go && ph < go + 2 ? BTN.force : 0;
  // the ring: aimed at yourself, Shift+RMB for elements, Shift+LMB (Place) for Shield's ring and Sigil's orbitals
  else if (d.cast === 'area') buttons = ph >= go && ph < go + 3 ? (d.els.some((e) => e === EL.shield || e === EL.sigil) ? BTN.area : BTN.weapon) : 0;
  else if (d.cast === 'place') buttons = ph >= go && ph < go + 24 ? BTN.area : 0;
  else if (d.cast === 'self') buttons = ph >= go && ph < go + 2 ? BTN.self : 0;
  else if (d.cast === 'world') buttons = lag === ph && ph >= go && ph < go + 125 ? BTN.world : 0; // the weather, called once
  else if (d.cast === 'weapon') buttons = ph >= go && ph < go + 2 ? BTN.weapon : 0;
  else if (d.cast === 'burstheld' || d.cast === 'ringheld') buttons = ph >= go ? BTN.weapon : 0; // the burst's preview: held, never let go
  else if (d.cast === 'drag') buttons = ph >= go && ph < go + 40 ? BTN.area : 0;
  else if (d.cast === 'hold' || d.cast === 'holddrag') buttons = ph >= go ? BTN.area : 0;
  // nothing queued: your hands. strike (RMB tap), heavy (RMB held 1 s), special (Shift+LMB), retreat (Shift+RMB), block (Space held)
  else if (d.cast === 'strike') buttons = ph >= go && ph < go + 2 ? BTN.force : 0;
  else if (d.cast === 'heavy') buttons = ph >= go && ph < go + 60 ? BTN.force : 0;
  // the weapon pilot's inputs (docs/decisions/design/2026-12-15-weapon-blow-timeline.md): three taps a Strike's rhythm
  // apart (the maul's slower), then RMB held past a full charge and let go
  else if (d.cast === 'pilot') {
    const gap = w.seats.weapon[seat] === EL.earth ? 88 : 50, hold = go + 3 * gap + 30;
    buttons = ([0, gap, 2 * gap].some((k) => ph >= go + k && ph < go + k + 2) || (ph >= hold && ph < hold + 90)) ? BTN.force : 0;
  }
  // every weapon's review inputs: three taps its Strike's rhythm apart, RMB held past a full charge, then the Special
  else if (d.cast === 'arms') {
    const el = w.seats.weapon[seat], rec = Math.round(((ARMS.strikeRecovery as Record<string, number>)[el ? blowKey(el) : 'staff'] ?? 0.6) * 60);
    const gap = rec + 4, hold = go + 3 * gap + 30, spec = hold + 90 + rec + 40;
    buttons = ([0, gap, 2 * gap].some((k) => ph >= go + k && ph < go + k + 2) || (ph >= hold && ph < hold + 90)) ? BTN.force : ph >= spec && ph < spec + 2 ? BTN.area : 0;
  }
  else if (d.cast === 'special') buttons = ph >= go && ph < go + 2 ? BTN.area : 0;
  else if (d.cast === 'channel') buttons = ph >= go && ph < go + 140 ? BTN.area : 0; // a held Special (Siphon, Mend)
  else if (d.cast === 'retreat') buttons = ph >= go && ph < go + 2 ? BTN.weapon : 0;
  else if (d.cast === 'block') buttons = ph >= go && ph < go + 140 ? BTN.self : 0;
  else if (d.cast === 'guard' || d.cast === 'parry') buttons = ph >= go + 30 ? BTN.self : ph >= go && ph < go + 2 ? BTN.weapon : 0;
  let [tx, ty] = d.at ?? TARGET[seat % 2];
  if (d.cast === 'swing') tx += 3 * Math.sin(Math.max(0, ph - go) / 20);
  if (d.cast === 'drag' || d.cast === 'holddrag') tx += -2 + 4 * Math.min(1, Math.max(0, (ph - go) / 36));
  if (d.cast === 'ringheld' || (d.cast === 'area' && ph >= go && ph < go + 6)) { tx = w.bodies.x[seat]; ty = w.bodies.y[seat]; } // on yourself through the release
  const dx = tx - w.bodies.x[seat], dy = ty - w.bodies.y[seat];
  return quantize({ buttons, press0, press1: 0, moveX: 0, moveY: 0, aimX: dx / AIM_UNIT, aimY: dy / AIM_UNIT });
}
