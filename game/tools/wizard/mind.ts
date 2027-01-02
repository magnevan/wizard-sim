/**
 * A wizard that thinks ahead. Before each spell, and a few times a second for its feet, it tries its ideas in a copy of the world, sees how
 * each has gone some seconds later, and does the best. What it can't do is what makes it play like a person: it acts on what it saw a moment
 * ago, sees only what the screen shows, thinks of a few ideas at a time, judges them roughly, and points and presses like a hand (Skill).
 * It plays the made fights (challenge room) and the bench's packs. The copy rolls with luck of its own, and no later group ever comes in it: a
 * thought that knew of them would leave the last goblin alive to keep them away. What an enemy has begun, it reads better than a person does.
 */
import { firstFoe,
  ARCH, BIND, BTN, EL, KIND, MAX_SEATS, NO_INPUT, N_EL, PHASE, PLACES, challengeNow, bindingsHeld, createWorld, freeBindings, mineBlock, mineLeft, quantize, restore, snapshotInto, step, type PlayerInput, type Snapshot, type World,
} from '../../packages/sim/src';
import { OFF_HAND, carries } from '../../packages/sim/src/gear';
import { guardDown } from '../../packages/sim/src/guards';
import { elementName } from '../../packages/sim/src/elements';
import { rules } from '@wizard-sim/rules';
import { strawNow } from '../../packages/sim/src/straw';
import { pieceWants } from '../../packages/sim/src/set-piece';
import { twistWants } from '../../packages/sim/src/twists';
import { mineDetour, mineFar, mineStep } from './mine-way';
import { walledOff } from '../../packages/sim/src/indoors';
import { clearWay } from '../../packages/sim/src/nav';
import { PILOTS, newMem, pilot, type Mem, type Pilot } from '../packs/bench';

export interface Skill {
  /** Ticks between something happening and the wizard acting on it. */
  react: number;
  /** Ticks for each rune key, and the pause between one spell and thinking of the next. */
  press: number; pause: number;
  /** Ticks to bring the cursor nine tenths of the way to somewhere else. It is a mouse player's: there is one cursor, it walks where it points, and to walk while it aims a spell is to walk at what it aims at. */
  hand: number;
  /** How far off it points, u at 10 u away (one standard deviation), drifting about twice a second. */
  aim: number;
  /** How many spells it thinks of each time, how many ways to walk, and how many ticks ahead it looks. */
  ideas: number; ways: number; ahead: number;
  /** Ticks between two thoughts about where to walk. */
  feet: number;
  /** How badly it misjudges an idea: 0 always takes the best. In the same terms as `worth`: `care` is a health bar. */
  doubt: number;
  /** How wrong it is, before it has tried them, about what each spell does to each kind of enemy; same terms. Unlike `doubt`, it is wrong the same way every time, and half as wrong once it has cast the spell at that kind, a third after two. Left out: it knows. */
  green?: number;
  /** What losing a whole health bar is worth to it, against beating enemies: more is a more careful player. */
  care: number;
  /** What a rune in hand is worth to it, so that a small gain isn't bought with the last ones; same terms. */
  thrift: number;
  /** How much better a change of feet must look before it bothers (walking and turning are work for a hand), same terms. */
  calm: number;
  /** Knows only of enemies the screen shows. */
  screen: boolean;
  /** Makes ready before a fight that waits to be walked up to: a ward, and an aura this often. */
  ready: number;
  /** Ticks it goes on with a beam or a spray. */
  beam: number;
  /** How far a Blink takes it, u (left out: a hop of 6); how far from the nearest enemy it is content to stand, u; and how much it minds each rune short of three in an attack, same terms as `worth`. */
  leap?: number; room?: number; big?: number;
  /** How much it minds having its back to a wall with enemies near: what every way out being shut within 6 u would cost it, same terms as `worth`. Its feet look about a second ahead, too short to see a corner coming. (What enemies can't walk through counts as shut, so its own barrier too.) */
  pinned?: number;
  /** It wasn't told of a fight's own rule (twistWants), to see what heeding it is worth. */
  deaf?: number;
  /** How much it minds each enemy round it beyond the first (all of it within 2 u, none from 7 u), and what a ward still up is worth: same terms as `worth`. */
  mob?: number; guard?: number;
  /** Share of the enemies' shots in the air it never notices, of every kind alike: most are arrows, which are small, and there is much else to look at. */
  overlook?: number;
  /** Attacks with any mix of runes, not only with the ones written down in `ideas`: to find out which are strong. */
  mix?: boolean;
  /** Blinks into a group with elements (an act of its own, 'charge': a ban on 'blink' leaves it), which go off where it lands with CASTING.blinkCharge on and on the spot it left otherwise, and knows a shorter Blink than `leap` as well. */
  charge?: boolean;
  /** Spells it may not cast, to see what they are worth: a kind ('blink', 'ward', 'ring'), one spell ('shoot FLA', runes as in `used`), or all with a rune ('L'). */
  ban?: readonly string[];
  /** The only spells it may cast, said the same way: a small repertoire. */
  only?: readonly string[];
  /** Keeps these up all through the fight, by their runes as in `used` ('S' or 'SE', 'GF'; '' for none), and thinks of no others of that kind: what they are worth over a whole fight is more than it can look ahead. */
  ward?: string; aura?: string; weapon?: string; turret?: string;
  /** Carries a guard of these runes ('SE') and holds it up towards whoever is near whenever its hands are free or swinging, unless it is walking away. */
  shield?: string;
  /** In a mine that comes down: beats the crowd before it goes on (`crowd`), goes on whoever is about, under a ward (`wall`), never touches the rock (`never`), or weighs them (left out). */
  mine?: 'crowd' | 'wall' | 'never';
  /** Goes another way than the shortest in a mine, for what lies there (mine-way.ts). */
  detour?: 'long' | 'pocket' | 'both';
  /** Ticks between two bouts of blows; left out: as long as between spells. */
  swing?: number;
}
const PLAYER = { react: 15, press: 5, hand: 11, pause: 200, aim: 0.9, ideas: 14, ways: 6, ahead: 180, feet: 40, doubt: 0.12, care: 3, thrift: 0.1, calm: 0.12, screen: true, ready: 1, beam: 210, leap: 18, room: 16, big: 0.2, pinned: 0.6, mob: 0.08, guard: 0.3, overlook: 0.9 } as const satisfies Skill;

/** Every level has the plans of the one player who was measured, and other hands and eyes: quicker than theirs, or slower. */
export const SKILLS = {
  /** No hand and no doubt: the best this way of thinking can do. (It waits between spells all the same: with its runes spent on small ones it loses more.) */
  best: { ...PLAYER, react: 0, press: 1, hand: 1, pause: 60, aim: 0, ideas: 99, ways: 13, feet: 15, doubt: 0, calm: 0.03, screen: false, overlook: 0 },
  /** The strongest with a person's hands and eyes: it sees late, its mouse travels, its keys take time and it knows what the screen shows. It thinks of any mix of runes and misjudges nothing. */
  master: { ...PLAYER, react: 12, press: 4, hand: 8, pause: 120, aim: 0.35, ideas: 99, ways: 13, feet: 20, doubt: 0, calm: 0.05, overlook: 0.3, mix: true, charge: true, big: 0, aura: 'G' },
  expert: { ...PLAYER, react: 12, press: 3, hand: 6, pause: 60, aim: 0.3, ideas: 24, ways: 10, feet: 20, doubt: 0.05, calm: 0.05, overlook: 0.3 },
  good: { ...PLAYER, react: 14, press: 4, hand: 9, pause: 120, aim: 0.6, ideas: 18, ways: 8, feet: 30, doubt: 0.1, calm: 0.08, overlook: 0.7 },
  /** Fitted to one player's replayed fights (played.json): slow and deliberate, with big spells, still feet and a Blink that takes it far away. */
  player: PLAYER,
  fair: { ...PLAYER, react: 21, press: 8, hand: 15, pause: 230, aim: 1.2, ideas: 8, ways: 4, ahead: 150, feet: 50, doubt: 0.3, ready: 0.6, overlook: 0.95 },
  new: { ...PLAYER, react: 27, press: 14, hand: 22, pause: 260, aim: 1.5, ideas: 4, ways: 3, ahead: 120, feet: 60, doubt: 0.6, ready: 0, overlook: 1 },
  /** `player` with one attack, the biggest it knows, its plain ward, Haste, heal and Blink, and nothing else: where it wins as often as `player`, the choice of spell doesn't matter. why: design/2027-01-01-a-fight-one-spell-solves */
  one: { ...PLAYER, only: ['burst LAF', 'shoot FLA', 'heal', 'ward', 'blink', 'aura G', 'blows'] },
} as const satisfies Record<string, Skill>;

/** Ways to play, whoever plays: what it keeps to, by what it may cast and how near it is content to be. Written `master+front`. Nobody has tuned one against another. */
export const STYLES: Readonly<Record<string, Partial<Skill>>> = {
  /** In a mine that comes down (Skill.mine, Skill.detour): only the rock, only the crowd, never the rock, and by the long way round, by the pocket, or by both. */
  rock: { mine: 'wall' }, crowd: { mine: 'crowd' }, patient: { mine: 'never' }, detour: { detour: 'long' }, pocket: { detour: 'pocket' }, greedy: { detour: 'both' },
  /** From afar: away again as soon as they come near. */
  kite: { room: 20, mob: 0.2, ban: ['ring', 'spray', 'shoot C', 'blows', 'charge'] },
  /** Among them, and stays: rings, blows, wards, walls and heals. */
  front: { room: 2, mob: 0, pinned: 0, ban: ['shoot', 'burst', 'place', 'blink', 'charge'] },
  /** As `front`, and goes on swinging what it has in hand between its spells. */
  sword: { room: 2, mob: 0, pinned: 0, ban: ['shoot', 'burst', 'place', 'blink', 'charge'], swing: 10 },
  /** With the weapon alone, infused, beside plain wards, heals and Blinks: what the weapon is worth, and how it looks. The others land few blows and win by their spells. (A two-handed maul or a bow holds no shield: `--set '{"shield":""}'`.) */
  arms: { room: 2, mob: 0, pinned: 0, pause: 20, swing: 4, weapon: 'GFL', shield: 'S', only: ['blows', 'heal', 'ward', 'blink'] },
  /** In with a Blink with elements, then as `front` until the next. They go off where it lands only with CASTING.blinkCharge on (`--trial new-combat`), otherwise on the spot it left. */
  charge: { room: 2, mob: 0, pinned: 0, ban: ['shoot', 'burst', 'place', 'blink'], charge: true },
};
/** The skill of `master`, or of `master+front`; undefined if there is none of that name. */
export function skillOf(who: string): Skill | undefined {
  const [level, style] = who.split('+'); if (!(level in SKILLS) || (style && !(style in STYLES))) return undefined;
  return { ...SKILLS[level as keyof typeof SKILLS], ...(style ? STYLES[style] : {}) };
}

/** The screen about the wizard, u: to either side, up and down (tools/challenges/README.md). */
const VIEW = { side: 21, up: 19, down: 10 };
const { fire, cold, lightning, arcane, earth, water, life, shield, sigil } = EL;
const LETTER: Record<number, string> = { [fire]: 'F', [cold]: 'C', [lightning]: 'L', [arcane]: 'A', [earth]: 'E', [water]: 'W', [life]: 'H', [shield]: 'S', [sigil]: 'G' };

/** What a player has found out, kept from one fight to the next: how often it has cast each spell at each kind of enemy, and whose first guesses they are. */
export interface Learned { who: number; tried: Map<string, number> }

/** Where a fight is that isn't one of the made ones: whether it still waits to be walked up to, where to go with nobody in sight, and the middle of it, which it doesn't go further than `r` u from (a fight walked away from begins again). */
export interface Ground { waits(): boolean; toward(): readonly [number, number] | undefined; middle(): readonly [number, number]; r: number }

/** An idea: runes, a button held for so long, at a body or at a spot (u from the wizard). */
interface Act { name: string; els: readonly number[]; button: number; hold: number; at: number; ox: number; oy: number }
/** What it is doing: part of the copy too, so a try can go on from here. */
interface Doing { act: Act | null; keys: number[]; key: number; hold: number; rest: number; way: number; side: 1 | -1; /** Where the cursor is, u from the wizard, and how long the button has waited for it. */ cx: number; cy: number; late: number; /** Its last act was a bout of blows. */ blows?: boolean }
const WAYS: readonly Pilot[] = [{}, { gap: 9 }, { aim: 'back', gap: 2.5 }, { aim: 'back' }, { gap: 2.5 }].map((q) => ({ ...PILOTS.person, casts: false, ...q }) as Pilot);
export const AWAY = WAYS.length, STAY = AWAY + 8;
const DROP = 100;

/** Every later group of a made fight, marked as come (challenge.ts CAME). */
const ALL_CAME = 0x7fff00;
const shown = (w: World, i: number, me: number): boolean => { const dx = w.bodies.x[i] - w.bodies.x[me], dy = w.bodies.y[i] - w.bodies.y[me]; return Math.abs(dx) <= VIEW.side && dy >= -VIEW.up && dy <= VIEW.down; };
const foesOf = (w: World): number[] => { const b = w.bodies, f: number[] = []; for (let i = firstFoe(w); i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0) f.push(i); return f; };
/** Every mix of the runes that hurt, one of each at most, that loses none of them as it is pressed (Lightning cancels Earth). Water comes before Lightning, which spares it once it is Ice or Steam. */
const MIXES: readonly (readonly number[])[] = Array.from({ length: 63 }, (_, n) => [fire, cold, water, lightning, arcane, earth].filter((_, i) => (n + 1) >> i & 1)).filter((q) => { let queue: ReturnType<typeof elementName>[] = []; return q.every((e) => { const a = rules.addElement(queue, elementName(e)); queue = a.queue; return a.kind === null || a.kind === 'combine'; }); });
/** Those that are a short spray when sent off: Fire, Cold, Water or Steam alone (Ice flies). */
const isSpray = (els: readonly number[]): boolean => els.every((e) => e === fire || e === cold || e === water) && !(els.includes(cold) && els.includes(water));
/** What it carries into a group with a Blink. */
const CHARGES: readonly (readonly number[])[] = [[lightning, arcane, fire], [arcane, fire, earth], [lightning, arcane, cold], [cold, arcane, water], [fire, earth], [lightning, fire], [arcane, fire], [cold, earth, water], [lightning], [earth]];
const ATTACKS: ReadonlySet<string> = new Set(['shoot', 'spray', 'place', 'burst', 'ring', 'charge']);
const small: ReadonlySet<number> = new Set<number>([ARCH.swarmer, ARCH.skeleton]);

export class Mind {
  private top: number[] = []; private wasAt = [0, 0]; private held = 0;
  private copy: World; private r: number; private past: { at: number; snap: Snapshot }[] = []; private free: Snapshot[] = []; private did: PlayerInput[] = []; private base: Snapshot | null = null; private half: Snapshot[] = [];
  private s: Doing; private wx = 0; private wy = 0; private saw = new Map<number, [number, number]>(); private readied = 0; private aura: boolean; private seen: Map<number, [number, number, number, number]>[] = []; private stuck = 0;
  /** Ticks of the copy it has run, to see what a thought costs. */
  ticks = 0; used: Record<string, number> = {};
  /** `fresh` makes a world of the same layout, to think in. */
  constructor(private w: World, private k: Skill, seed: number, private me = 0, fresh: () => World = () => createWorld(1, 1, { room: 'challenge', checkpoint: w.mode.reached?.(w) }), private learned: Learned = { who: seed, tried: new Map() }, private ground?: Ground) {
    for (let e = 0; e <= N_EL; e++) this.top[e] = e ? w.seats.runes[me * N_EL + e - 1] : 0;
    this.copy = fresh(); this.r = (seed * 2654435761) >>> 0; this.s = { act: null, keys: [], key: 0, hold: 0, rest: 10, way: 0, side: this.rnd() < 0.5 ? 1 : -1, cx: 0, cy: 3, late: 0 }; this.aura = this.rnd() < k.ready;
  }
  private rnd(): number { this.r = (Math.imul(this.r, 1664525) + 1013904223) >>> 0; return this.r / 2 ** 32; }
  private banned(name: string, els: readonly number[]): boolean { const l = label(name, els), is = (q: string) => q === name || q === l || (q.length === 1 && l.split(' ')[1].includes(q)); return ((name === 'ward' || name === 'aura' || name === 'weapon' || name === 'turret') && this.k[name] !== undefined) || !!this.k.ban?.some(is) || !(this.k.only?.some(is) ?? true); }
  private turrets(w: World): boolean { return bindingsHeld(w, this.me).some((h) => h.kind === BIND.turret); }
  /** What it was told to keep up and hasn't got, if it can pay for it. */
  private due(): Act | null {
    const s = this.w.seats, me = this.me, n = me * N_EL;
    for (const [name, up, runes] of [['ward', s.ward[me], this.k.ward], ['aura', s.aura[me], this.k.aura], ['weapon', carries(this.w) ? s.weaponEls.subarray(n, n + N_EL).some((c) => c > 0) : s.weapon[me] || s.wand[me], this.k.weapon], ['shield', s.guard[me], this.k.shield], ['turret', this.k.turret && this.turrets(this.w), this.k.turret]] as const) if (runes && !up) {
      const els = [...runes].map((q) => Number(Object.keys(LETTER).find((e) => LETTER[+e] === q)));
      // (stone armour holds a Binding too, and every Sigil needs a free one)
      if ((name === 'ward' && !els.includes(earth) || freeBindings(this.w, me) > 0) && els.every((e) => (e === shield ? s.conc[me] > 50 : e === sigil || s.runes[n + e - 1] >= els.filter((q) => q === e).length))) {
        const b = this.w.bodies, f = foesOf(this.w).sort((p, q) => Math.hypot(b.x[p] - b.x[me], b.y[p] - b.y[me]) - Math.hypot(b.x[q] - b.x[me], b.y[q] - b.y[me]))[0], dx = f === undefined ? 0 : b.x[f] - b.x[me], dy = f === undefined ? 1 : b.y[f] - b.y[me], d = Math.hypot(dx, dy) || 1;
        return { name, els, button: name === 'weapon' || name === 'shield' ? BTN.weapon : name === 'turret' ? BTN.force : BTN.self, hold: name === 'turret' ? 12 : 3, at: -1, ox: dx / d * 3, oy: dy / d * 3 };
      }
    }
    return null;
  }
  private bell(): number { return Math.sqrt(-2 * Math.log(1 - this.rnd())) * Math.cos(2 * Math.PI * this.rnd()); }

  /** Its feet in the real world go by where it takes enemies to be: where it saw them `react` ticks ago, gone on as they went. */
  private asSeen<Q>(foes: number[], go: (foes: number[]) => Q): Q {
    const b = this.w.bodies, n = this.seen.length - 1; if (n < 1) return go(foes);
    const old = this.seen[0], f = foes.filter((i) => old.has(i)); if (!f.length) return go(foes);
    const real = f.map((i) => [b.x[i], b.y[i]]); for (const i of f) { const [x, y, vx, vy] = old.get(i)!; b.x[i] = x + vx * n / 60; b.y[i] = y + vy * n / 60; }
    const q = go(f); f.forEach((i, k) => { [b.x[i], b.y[i]] = real[k]; }); return q;
  }
  /** One tick of what `s` says, in any world. `ox`, `oy`: how far off the hand points (radians, share of the way). */
  private act(w: World, s: Doing, foes: number[], turn = 0, long = 0, saw?: Map<number, [number, number]>): PlayerInput {
    const b = w.bodies, me = this.me, k = this.k; let mx = 0, my = 0, buttons = 0, press0 = 0, ax = 0, ay = 0;
    if (s.way < AWAY) { const q = (saw ? this.asSeen(foes, (f) => pilot(w, WAYS[s.way], f, { ...idleMem, side: s.side, seat: me })) : pilot(w, WAYS[s.way], foes, { ...idleMem, side: s.side, seat: me })); mx = q.moveX; my = q.moveY; } else if (s.way < STAY) { const a = (s.way - AWAY) * Math.PI / 4; mx = 127 * Math.cos(a); my = 127 * Math.sin(a); }
    const a = s.act, go = Math.hypot(mx, my), points = a && a.button !== BTN.self && a.button !== 0; let walks = go > 25;
    if (points) {
      if (a.at >= 0) { const p = saw?.get(a.at); ax = (p ? p[0] : b.x[a.at]) - b.x[me]; ay = (p ? p[1] : b.y[a.at]) - b.y[me]; } else { ax = a.ox; ay = a.oy; }
      if (turn || long) { const c = Math.cos(turn), d = Math.sin(turn), m = 1 + long; [ax, ay] = [(ax * c - ay * d) * m, (ax * d + ay * c) * m]; }
    } else if (walks) { ax = mx / go * 5; ay = my / go * 5; } else { ax = s.cx; ay = s.cy; }
    // behind its shield: with nothing else to do it holds the shield up and turns to whoever is nearest, unless it is walking away
    let front = -1;
    if (k.shield && w.seats.guard[me] && !guardDown(w, me) && !w.seats.queueLen[me] && (!a || a.name === 'blows')) {
      let d = 4; const at = (i: number): readonly number[] => saw?.get(i) ?? [b.x[i], b.y[i]];
      for (const i of foes) { const p = at(i), q = Math.hypot(p[0] - b.x[me], p[1] - b.y[me]) - b.r[i]; if (q < d) { d = q; front = i; } }
      if (front >= 0) { const p = at(front), x = p[0] - b.x[me], y = p[1] - b.y[me]; if (!a && walks && mx * x + my * y < 0) front = -1; else if (!a) { ax = x; ay = y; } }
    }
    const glide = k.hand > 1 ? 1 - 0.1 ** (1 / k.hand) : 1; s.cx += (ax - s.cx) * glide; s.cy += (ay - s.cy) * glide;
    if (a) {
      if (s.keys.length) { if (s.key-- <= 0) { press0 = s.keys.shift()!; s.key = k.press - 1; } }
      // (the button waits for the cursor, but not for long)
      else if (points && !s.late && Math.hypot(ax - s.cx, ay - s.cy) > 0.8 + 0.1 * Math.hypot(ax, ay) && s.key > -30) s.key--;
      else if (s.hold > 0) { s.late = 1; buttons = a.name === 'blows' && s.hold % 12 > 3 ? 0 : a.button; s.hold--; } else { s.act = null; s.late = 0; s.key = 0; s.blows = a.name === 'blows'; s.rest = s.blows && k.swing !== undefined ? k.swing : a.button === BTN.self || a.name === 'blink' ? k.pause >> 1 : k.pause; }
    } else if (s.rest > 0) s.rest--;
    if (front >= 0) buttons |= BTN.self;
    // the hourglass: with nothing else to do and nobody close, it stands and lets its runes come back
    if (!a && carries(w) && w.gear!.off[me] === OFF_HAND.hourglass && !w.seats.queueLen[me] && w.seats.conc[me] > 45 && this.runes(w) < 5 && foes.length && foes.every((i) => Math.hypot(b.x[i] - b.x[me], b.y[i] - b.y[me]) > 4.5)) { buttons |= BTN.self; walks = false; }
    const far = Math.hypot(s.cx, s.cy); if ((points || front >= 0) && walks) walks = (mx * s.cx + my * s.cy) > 0.7 * go * far; if (far < 0.3) walks = false;
    return quantize({ ...NO_INPUT, buttons, press0, moveX: walks ? s.cx / far * 127 : 0, moveY: walks ? s.cy / far * 127 : 0, aimX: s.cx * 32, aimY: s.cy * 32 });
  }

  /** How things stand: what is left of them, whether it fell. */
  private worth(w: World): number {
    const b = w.bodies, me = this.me, k = this.k; let v = 0, near = 99, round = 0;
    for (const i of foesOf(w)) { const d = Math.hypot(b.x[i] - b.x[me], b.y[i] - b.y[me]); v -= 0.35 * b.hp[i] / 100 + 0.15; near = Math.min(near, d); round += Math.max(0, Math.min(1, (7 - d) / 5)); }
    if (k.mob) v -= k.mob * Math.max(0, round - 1);
    if (near < 99) v += k.guard && w.seats.ward[me] ? k.guard : 0;
    if (near < 99) v -= 0.03 * Math.max(0, near - (this.k.room ?? 8)); // out of reach nothing happens: come nearer
    if (this.ground) { const [x, y] = this.ground.middle(); v -= 0.05 * Math.max(0, Math.hypot(b.x[me] - x, b.y[me] - y) - this.ground.r); }
    if (w.mine && !this.k.deaf) v -= 0.05 * mineFar(w, b.x[me], b.y[me]); // (the roof is coming: on is always better)
    const goal = this.k.deaf || w.mine ? null : twistWants(w, me) ?? (w.piece ? pieceWants(w, challengeNow(w)!.fight, me) : null); if (goal) v -= 0.05 * Math.max(0, Math.hypot(b.x[me] - goal.x, b.y[me] - goal.y) - goal.near); // (a fight with a rule of its own: it was told)
    if (w.straw && !this.k.deaf) { const { left, burning, keep } = strawNow(w)!; v -= 0.12 * (8 - left + burning) + 0.5 * Math.max(0, keep + 1 - left + burning); } // (and that the straw is the harvest)
    if (this.k.pinned && near < 14) { let shut = 0; for (let q = 0; q < 8; q++) if (!clearWay(w, b.x[me], b.y[me], b.x[me] + 6 * Math.cos(q * Math.PI / 4), b.y[me] + 6 * Math.sin(q * Math.PI / 4))) shut++; v -= this.k.pinned * shut / 8; }
    return v - 0.8 * Math.max(0, 0.7 - Math.max(0, b.hp[me]) / b.maxHp[me]) + 0.001 * w.seats.conc[me] + this.k.thrift * this.runes(w);
  }
  private runes(w: World): number { let n = 0; for (const e of [fire, cold, lightning, arcane, earth, water, life]) n += Math.min(1, w.seats.runes[this.me * N_EL + e - 1]); return n; }
  /** Goes on in the copy for `n` ticks; what it lost on the way, and whether there is any point in going on. */
  private run(s: Doing, m: { mem: Mem | null }, n: number): { cost: number; over: boolean } {
    const w = this.copy, b = w.bodies, me = this.me; let cost = 0;
    for (let t = 0; t < n; t++) {
      const foes = foesOf(w); if (!foes.length) return { cost, over: true };
      if (!s.act && s.rest <= 0 && !m.mem && s.blows && this.k.swing !== undefined) { // (it takes it that it will go on swinging)
        const i = foes.reduce((p, q) => (Math.hypot(b.x[q] - b.x[me], b.y[q] - b.y[me]) < Math.hypot(b.x[p] - b.x[me], b.y[p] - b.y[me]) ? q : p), foes[0]);
        if (Math.hypot(b.x[i] - b.x[me], b.y[i] - b.y[me]) < 4) s.act = { name: 'blows', els: [], button: BTN.force, hold: 60, at: i, ox: 0, oy: 0 };
      }
      if (!s.act && s.rest <= 0 && !m.mem) m.mem = Object.assign(newMem(s.side, me), { rest: 0, warded: true });
      const i = m.mem ? mouse(pilot(w, PILOTS.person, foes, m.mem)) : this.act(w, s, foes), was = b.hp[me];
      step(w, SEATS.map((_, q) => (q === me ? i : NO_INPUT))); this.ticks++;
      if (b.hp[me] < was) cost += this.k.care * (was - Math.max(0, b.hp[me])) / b.maxHp[me];
      if (w.events.some((e) => e.who === me && e.text === 'downed')) return { cost: cost + 3, over: true };
    }
    return { cost, over: false };
  }
  private start(snap: Snapshot, luck: number): void { restore(this.copy, snap); this.copy.rng[0] = (this.copy.rng[0] ^ Math.imul(luck + 1, 2654435761)) >>> 0; if (this.copy.mode.id === 'challenge') this.copy.enc.state[1] |= ALL_CAME; this.copy.nav.timer[0] = 1e6; /* (enemies keep to the ways they know: a new field every 0.3 s is a third of the cost) */ }
  /** Tries each and gives the best: all of them half the way, the better half to the end, and the best three once more with other luck. */
  private best<Q>(ideas: Q[], doing: (q: Q) => Doing, ahead: number, lean: (q: Q) => number): Q {
    if (ideas.length < 2) return ideas[0];
    const luck = Math.floor(this.rnd() * 1e6), base = this.base!, cut = ahead >> 1;
    const tried = ideas.map((q, n) => { this.start(base, luck); const s = clone(doing(q)), m = { mem: null as Mem | null }, a = this.run(s, m, cut); if (!a.over) this.half[n] = snapshotInto(this.copy, this.half[n] ?? null); return { q, s, m, n, cost: a.cost, over: a.over, v: this.worth(this.copy) - a.cost + lean(q) }; }).sort((x, y) => y.v - x.v);
    const kept = tried.slice(0, Math.max(3, Math.ceil(ideas.length / 2)));
    for (const t of kept) if (!t.over) { restore(this.copy, this.half[t.n]); const a = this.run(t.s, t.m, ahead - cut); t.v = this.worth(this.copy) - t.cost - a.cost + lean(t.q); }
    kept.sort((x, y) => y.v - x.v);
    const last = kept.slice(0, 3); if (ideas.length > 3 && ahead > 90) for (const t of last) { this.start(base, luck + 77); const a = this.run(clone(doing(t.q)), { mem: null }, ahead); t.v = (t.v + this.worth(this.copy) - a.cost + lean(t.q)) / 2; }
    for (const t of last) t.v += this.k.doubt * this.bell();
    return last.sort((x, y) => y.v - x.v)[0].q;
  }

  /** The spells it could cast now. */
  private ideas(w: World): Act[] {
    const b = w.bodies, s = w.seats, me = this.me, f = foesOf(w), x = b.x[me], y = b.y[me], off = (i: number) => Math.hypot(b.x[i] - x, b.y[i] - y), near = [...f].sort((p, q) => off(p) - off(q)), o: Act[] = [];
    const free = freeBindings(w, me) > 0; // (Sigil is no rune in a pool: it holds a Binding)
    const has = (els: readonly number[]) => els.every((e) => (e === shield ? s.conc[me] > 50 : e === sigil ? free : s.runes[me * N_EL + e - 1] >= 1));
    const add = (name: string, els: readonly number[], button: number, hold: number, at: number, ox = 0, oy = 0) => { if (has(els) && !this.banned(name, els)) o.push({ name, els, button, hold, at, ox, oy }); };
    if (b.hp[me] < 0.85 * b.maxHp[me]) add('heal', [life], BTN.self, 3, -1);
    if (!s.ward[me]) add('ward', [shield], BTN.self, 3, -1);
    const back = near.filter((i) => !small.has(b.arch[i])), targets = [...new Set([near[0], back[0], back[1]].filter((i) => i !== undefined && off(i) < 20))];
    for (const t of targets) for (const els of this.k.mix ? MIXES.filter((q) => !isSpray(q)) : [[fire, lightning, arcane], [lightning, arcane, cold], [cold, arcane, water], [fire, arcane], [fire, earth], [earth], [arcane], [lightning, fire], [lightning], [cold, water], [cold]]) add('shoot', els, BTN.force, (els as readonly number[]).includes(earth) ? 40 : this.k.beam, t);
    if (near.length && off(near[0]) < 6) for (const els of this.k.mix ? MIXES.filter(isSpray) : [[fire], [water], [water, cold]]) add('spray', els, BTN.force, this.k.beam * 0.7, near[0]);
    // the spots with most of them round it, half a second on
    const at = f.map((i) => [b.x[i] + b.vx[i] * 0.5 - x, b.y[i] + b.vy[i] * 0.5 - y]).filter((c) => Math.hypot(c[0], c[1]) < 18), spots = at.map((c) => [at.filter((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 2.4).length, c[0], c[1]]).sort((p, q) => q[0] - p[0]);
    for (const c of spots.length ? [spots[0], spots.find((q) => Math.hypot(q[1] - spots[0][1], q[2] - spots[0][2]) > 4)] : []) if (c) {
      for (const els of this.k.mix ? MIXES : [[lightning, arcane, fire], [fire, arcane, earth], [fire, earth], [cold, earth, water], [arcane, water], [earth], [fire]]) add('place', els, BTN.area, 3, -1, c[1], c[2]);
      if (Math.hypot(c[1], c[2]) > 2.5) for (const els of this.k.mix ? MIXES : [[lightning, arcane, fire], [arcane, fire, earth], [lightning, arcane, cold], [arcane, water], [fire, arcane], [fire, earth], [arcane]]) add('burst', els, BTN.weapon, 50, -1, c[1], c[2]);
      if (this.k.charge && Math.hypot(c[1], c[2]) > 4) for (const els of CHARGES) add('charge', [...els, shield], BTN.force, 3, -1, c[1], c[2]);
      for (const els of [[sigil, fire], [sigil, cold], [sigil, lightning]]) add('glyph', els, BTN.area, 3, -1, c[1], c[2]);
    }
    if (near.length && off(near[0]) < 5) for (const els of this.k.mix ? MIXES : [[lightning, arcane, fire], [arcane, fire, earth], [cold, arcane, water], [arcane, water], [fire, arcane], [fire, earth], [fire], [earth], [cold], [water]]) add('ring', els, BTN.weapon, 40, -1);
    // its hands: the staff's blows, or those of what it has conjured
    const arm = s.weapon[me] || s.wand[me], mine = carries(w), reach = arm === arcane || arm === EL.ice || (arm === cold && !mine) ? 14 : mine && (arm === cold || arm === lightning) ? 5.5 : 4;
    // (the bow you carry is for one of them, near or far)
    if (near.length && off(near[0]) < reach) for (const t of mine && arm === EL.ice ? targets : [near[0]]) add('blows', [], BTN.force, mine && arm === EL.ice ? 180 : 60, t);
    if (!arm) for (const els of [[sigil], [sigil, fire], [sigil, cold], [sigil, lightning], [sigil, arcane], [sigil, earth], [sigil, water], [sigil, water, cold]]) add('weapon', els, BTN.weapon, 3, -1, 0, 3);
    if (near.length && off(near[0]) < 14 && !this.turrets(w)) { const d = off(near[0]) || 1; for (const els of [[sigil, fire], [sigil, cold], [sigil, lightning], [sigil, arcane], [sigil, water]]) add('turret', els, BTN.force, 12, -1, (b.x[near[0]] - x) / d * 3, (b.y[near[0]] - y) / d * 3); }
    if (!s.aura[me]) for (const els of [[sigil], [sigil, cold], [sigil, cold, lightning, arcane], [sigil, fire], [sigil, lightning], [sigil, arcane], [sigil, earth], [sigil, life]]) add('aura', els, BTN.self, 3, -1);
    if (!this.k.leap && near.length && off(near[0]) < 7) for (let q = 0; q < 6; q++) add('blink', [shield], BTN.force, 3, -1, 6 * Math.cos(q * Math.PI / 3), 6 * Math.sin(q * Math.PI / 3));
    if (this.k.leap && near.length && off(near[0]) < 9) for (const far of this.k.charge ? [this.k.leap, 11] : [this.k.leap]) for (let q = 0; q < 8; q++) add('blink', [shield], BTN.force, 3, -1, far * Math.cos(q * Math.PI / 4), far * Math.sin(q * Math.PI / 4));
    if (near.length) { const d = off(near[0]) || 1; for (const els of [[earth, shield], [shield]]) add('wall', els, BTN.area, 3, -1, (b.x[near[0]] - x) / d * 2.2, (b.y[near[0]] - y) / d * 2.2); }
    return o;
  }

  /** A spell and the kind of enemy it is meant for: the body it is aimed at, or the nearest to its spot. */
  private lesson(w: World, a: Act): string {
    const b = w.bodies, me = this.me, x = b.x[me] + a.ox, y = b.y[me] + a.oy; let i = a.at, d = 1e9;
    if (i < 0 && a.button !== BTN.self) for (const f of foesOf(w)) { const q = Math.hypot(b.x[f] - x, b.y[f] - y); if (q < d) { d = q; i = f; } }
    return `${label(a.name, a.els)} ${i < 0 ? '' : b.arch[i]}`;
  }
  /** How much better than it is it takes a spell to be. */
  private guess(lesson: string): number {
    let h = Math.imul(this.learned.who + 1, 2654435761); for (let i = 0; i < lesson.length; i++) h = Math.imul(h ^ lesson.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); const u = ((h ^ (h >>> 13)) >>> 0) / 2 ** 32, v = (Math.imul(h, 1664525) + 1013904223 >>> 0) / 2 ** 32;
    return (this.k.green ?? 0) * Math.sqrt(-2 * Math.log(1 - u)) * Math.cos(2 * Math.PI * v) / (1 + (this.learned.tried.get(lesson) ?? 0));
  }

  /** The world as it looked to it `react` ticks ago, run on to now with what it did since, and without those the screen didn't show. */
  private imagine(): void {
    const w = this.w, c = this.copy, me = this.me, t = w.clock[0], p = this.past[0];
    if (!this.k.react || !p) { this.base = snapshotInto(w, this.base); this.start(this.base, t); } else {
      this.start(p.snap, t); const own = this.did.slice(-(t - p.at)); for (const i of own) { step(c, SEATS.map((_, q) => (q === me ? i : NO_INPUT))); this.ticks++; }
      // (it knows its own state: where it is, its health, runes and Concentration)
      const a = w.bodies, b = c.bodies, n = me * N_EL; b.x[me] = a.x[me]; b.y[me] = a.y[me]; b.hp[me] = a.hp[me]; c.seats.conc[me] = w.seats.conc[me]; c.seats.runes.set(w.seats.runes.subarray(n, n + N_EL), n);
    }
    if (this.k.overlook) { const m = c.missiles; for (let i = 0; i < m.alive.length; i++) if (m.alive[i] && m.owner[i] !== me && this.misses(i, m.vx[i], m.vy[i])) m.alive[i] = 0; }
    if (this.k.screen) for (const i of foesOf(c)) if (!shown(c, i, me)) c.bodies.kind[i] = 0;
    this.base = snapshotInto(c, this.base);
  }

  /** Whether it overlooks a shot: the same answer for as long as it flies straight on. */
  private misses(slot: number, vx: number, vy: number): boolean { let h = Math.imul(this.learned.who + slot * 31 + 1, 2654435761); for (const q of [vx, vy]) h = Math.imul(h ^ Math.round(q * 64), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32 < this.k.overlook!; }

  /** Its next input; call once for every step of the world. */
  next(): PlayerInput {
    const w = this.w, b = w.bodies, s = w.seats, me = this.me, k = this.k, t = w.clock[0], every = foesOf(w), some = k.screen ? every.filter((i) => shown(w, i, me)) : every, foes = some.length ? some : every;
    if (k.react) { this.seen.push(new Map(foes.map((i) => [i, [b.x[i], b.y[i], b.vx[i], b.vy[i]]]))); if (this.seen.length > k.react + 1) this.seen.shift(); }
    if (k.react) { while (this.past.length > 1 && this.past[1].at <= t - k.react) this.free.push(this.past.shift()!.snap); if (t % 4 === 0) this.past.push({ at: t, snap: snapshotInto(w, this.free.pop() ?? null) }); }
    let input: PlayerInput = NO_INPUT;
    // (a fight with things to do or rooms to find the way through: with nobody near, straight there)
    if (w.mine && !k.deaf && !b.downed[me] && challengeNow(w)!.secs > 0) {
      const on = this.outward(foes);
      if (on) { this.done(on); return on; }
    }
    const way = w.piece && !w.mine && !k.deaf && !b.downed[me] && !this.s.act && !s.queueLen[me] && s.phase[me] === PHASE.idle && !foes.some((i) => Math.hypot(b.x[i] - b.x[me], b.y[i] - b.y[me]) < 12 && !walledOff(w, b.x[i], b.y[i], b.x[me], b.y[me])) ? pieceWants(w, challengeNow(w)!.fight, me) : null;
    if (way) {
      const dx = way.x - b.x[me], dy = way.y - b.y[me], d = Math.hypot(dx, dy);
      if (t % 30 === 0) { this.held = d > way.near && Math.hypot(b.x[me] - this.wasAt[0], b.y[me] - this.wasAt[1]) < 0.5 ? (this.rnd() - 0.5) * Math.PI : 0; this.wasAt = [b.x[me], b.y[me]]; }
      const a = Math.atan2(dy, dx) + this.held;
      input = quantize({ ...NO_INPUT, aimX: dx * 32, aimY: dy * 32, ...(d > way.near ? { moveX: Math.cos(a) * 127, moveY: Math.sin(a) * 127 } : {}) });
      this.done(input); return input;
    }
    if (foes.length && !b.downed[me]) {
      const wait = this.ground ? this.ground.waits() : challengeNow(w)?.secs === 0, idle = !this.s.act && this.s.rest <= 0 && s.phase[me] === PHASE.idle && !s.queueLen[me];
      if (!this.s.act && s.queueLen[me] && s.phase[me] === PHASE.idle && ++this.stuck > 45) { this.stuck = 0; input = quantize({ ...NO_INPUT, buttons: BTN.clear }); this.done(input); return input; }
      if (!wait && !this.readied) { this.readied = 3; if (k.ready && !this.banned('ward', [shield]) && !s.ward[me] && s.conc[me] > 50) this.ward(); }
      if (wait && k.ready && this.readied < 3) input = this.ready(idle);
      else {
        const walk = t % k.feet === 0;
        if (idle || walk) this.imagine();
        const seen = this.base ? (idle || walk ? foesHere(this.copyOf()) : foes) : foes;
        const due = idle && seen.length ? this.due() : null;
        if (due) { Object.assign(this.s, { act: due, keys: [...due.els], key: 0, late: 0, hold: due.hold }); const n = label(due.name, due.els); this.used[n] = (this.used[n] ?? 0) + 1; }
        else if (idle && seen.length) {
          const all = this.ideas(this.copy), few = all.length > k.ideas ? all.map((a) => ({ a, r: this.rnd() })).sort((p, q) => q.r - p.r).slice(0, k.ideas).map((q) => q.a) : all, wait: Act = { name: 'wait', els: [], button: 0, hold: 1, at: -1, ox: 0, oy: 0 }, lessons = new Map(few.map((a) => [a, this.lesson(this.copy, a)]));
          const q = this.best([wait, ...few], (a) => ({ ...this.s, act: a, keys: [...a.els], key: 0, late: 0, hold: a.hold }), k.ahead, (a) => (a === wait ? 0 : this.guess(lessons.get(a)!) + (ATTACKS.has(a.name) ? (this.k.big ?? 0) * Math.min(0, a.els.length - 3) : 0)));
          if (q.name === 'wait') this.s.rest = 15; else { Object.assign(this.s, { act: q, keys: [...q.els], key: 0, late: 0, hold: q.hold }); const n = label(q.name, q.els); this.used[n] = (this.used[n] ?? 0) + 1; const l = lessons.get(q)!; this.learned.tried.set(l, (this.learned.tried.get(l) ?? 0) + 1); }
        }
        if (walk && !seen.length) { // nobody in sight: go to where they must be, and round what is in the way
          const i = every.reduce((p, q) => (Math.hypot(b.x[q] - b.x[me], b.y[q] - b.y[me]) < Math.hypot(b.x[p] - b.x[me], b.y[p] - b.y[me]) ? q : p), every[0]), held = Math.hypot(b.x[me] - this.wasAt[0], b.y[me] - this.wasAt[1]) < 0.3;
          const [gx, gy] = this.ground?.toward() ?? [b.x[i], b.y[i]], to = Math.round(Math.atan2(gy - b.y[me], gx - b.x[me]) / (Math.PI / 4)) + (held ? this.s.side * (1 + Math.floor(this.rnd() * 3)) : 0); this.s.way = AWAY + ((to % 8) + 8) % 8;
        }
        if (walk) this.wasAt = [b.x[me], b.y[me]];
        if (walk && seen.length) {
          const all = shuffle(Array.from({ length: STAY + 1 }, (_, q) => q).filter((q) => q !== this.s.way), () => this.rnd()).slice(0, k.ways - 1);
          // (and, with a spell held, whether to let go of it and get out of there)
          const held = this.s.act && !this.s.keys.length && this.s.late && this.s.hold > 3 && k.feet < 60, cut = (q: number): Doing => ({ ...this.s, way: q % DROP, ...(q >= DROP ? { act: null, hold: 0, late: 0, key: 0, rest: Math.max(20, k.pause) } : {}) });
          const q = this.best([this.s.way, ...all, ...(held ? [this.s.way, ...all].map((v) => v + DROP) : [])], cut, 70, (v) => (v === this.s.way ? k.calm : v % DROP === STAY ? k.calm / 2 : 0));
          this.s = cut(q);
        }
        if (this.s.act && this.s.act.at >= 0 && !b.kind[this.s.act.at]) this.s.act = this.s.keys.length || s.queueLen[me] ? { ...this.s.act, at: foes.reduce((a, i) => (Math.hypot(b.x[i] - b.x[me], b.y[i] - b.y[me]) < Math.hypot(b.x[a] - b.x[me], b.y[a] - b.y[me]) ? i : a), foes[0]) } : null;
        // the hand: it follows the body it points at a little late, and wanders about it
        if (k.aim) { const a = 1 / 30; this.wx += -this.wx * a + this.bell() * Math.sqrt(2 * a); this.wy += -this.wy * a + this.bell() * Math.sqrt(2 * a); }
        if (t % 4 === 0) for (const i of foes) { const o = this.saw.get(i), g = k.react ? Math.min(1, 4 / (k.react * 0.6)) : 1; this.saw.set(i, o ? [o[0] + (b.x[i] - o[0]) * g, o[1] + (b.y[i] - o[1]) * g] : [b.x[i], b.y[i]]); }
        input = this.act(w, this.s, foes, this.wx * k.aim / 10, this.wy * k.aim / 10, this.saw);
      }
    } else if (!b.downed[me]) this.s = { ...this.s, act: null, keys: [], key: 0, late: 0, hold: 0, rest: 20 };
    if (b.downed[me]) input = { ...NO_INPUT, aimX: 32 };
    this.done(input); return input;
  }
  private clears = 0;
  /** In a mine: places of the world to go by on the way out, once past the first wall. */
  via: [x: number, y: number][] = [];
  private routed: unknown = null; private vias = 0;
  /** In a mine that comes down: on along the way out, and shooting what shuts it, while few are near or the roof is about to come down here. Null: it fights. */
  private outward(foes: number[]): PlayerInput | null {
    const w = this.w, b = w.bodies, s = w.seats, me = this.me, x = b.x[me], y = b.y[me];
    const left = mineLeft(w, x - PLACES[w.mine!.fight.place][0]), close = foes.filter((i) => Math.hypot(b.x[i] - x, b.y[i] - y) < 7 && !walledOff(w, b.x[i], b.y[i], x, y)).length, style = this.k.mine ?? 'both';
    // (to get on: with nobody much about, rather more where the way is open, or the roof coming. `crowd` beats everybody first, `wall` nobody)
    if (this.k.detour && this.routed !== w.mine!.fight) { this.routed = w.mine!.fight; this.via = mineDetour(w, this.k.detour); this.vias = this.via.length; }
    const block = w.mine!.fight.mine!.blocks.find(({ at }, k) => mineBlock(w, k).whole > 0 && PLACES[w.mine!.fight.place][0] + at[2] > x && PLACES[w.mine!.fight.place][1] + at[1] - 1 < y && PLACES[w.mine!.fight.place][1] + at[3] + 1 > y), shut = !!block && PLACES[w.mine!.fight.place][0] + block.at[0] - x < 9;
    const near = style === 'crowd' ? close > 0 : style === 'wall' ? false : close > (shut ? 2 : left > 14 ? 2 : 5) && !(mineBlock(w, 0).whole <= 0 && this.via.length > 0 && this.via.length === this.vias && left > 12), late = style === 'both' ? left < 10 : left < 2.5;
    if (this.clears) { // (what it has begun to shoot with it shoots)
      if (!this.s.act) this.clears = 0; else { const at = this.s.way; this.s.way = STAY; const i = this.act(w, this.s, []); this.s.way = at; return i; }
    }
    if ((near && !late) || this.s.act || s.queueLen[me] || s.phase[me] !== PHASE.idle) return null;
    if (style === 'wall' && !s.ward[me] && !this.s.rest) { this.ward(); return this.act(w, this.s, []); }
    if (mineBlock(w, 0).whole <= 0 && !(this.via.length > 2 && y < this.via[this.via.length - 1][1] - 12) && left < (this.via.length === this.vias && Math.hypot(this.via[0]?.[0] - x, this.via[0]?.[1] - y) < 4 ? 11 : 5)) this.via.length = 0; // (no time for it, or none left; well into a way round there is no turning back)
    const on = mineBlock(w, 0).whole > 0 ? undefined : this.via[0]; // (somewhere it was told to go first)
    if (on && Math.hypot(on[0] - x, on[1] - y) < 1.5) this.via.shift();
    let to = on ? { x: on[0], y: on[1], breaks: -1 } : mineStep(w, x, y);
    if (to && to.breaks >= 0 && walledOff(w, x, y, to.x - 0.6, to.y)) to = mineStep(w, x, y, false);
    if (!to) return null;
    if (!on && !close && left > 15 && this.runes(w) < 6) return quantize({ ...NO_INPUT, aimX: 32 }); // (there is time to let them come back)
    if (style === 'never' && to.breaks >= 0) return null;
    const dx = to.x - x, dy = to.y - y, d = Math.hypot(dx, dy);
    if (to.breaks >= 0 && d < 6) {
      if (this.s.rest > 0) { this.s.rest--; return quantize({ ...NO_INPUT, aimX: dx * 32, aimY: dy * 32 }); }
      const has = (els: readonly number[]): boolean => els.every((e) => s.runes[me * N_EL + e - 1] >= 1), els = [[fire, lightning, arcane], [cold, arcane, water], [fire, earth], [fire, arcane], [cold, water], [earth], [fire], [arcane], [cold]].find(has);
      if (!els) return quantize({ ...NO_INPUT, aimX: dx * 32, aimY: dy * 32 });
      this.clears = 1;
      Object.assign(this.s, { act: { name: 'shoot', els, button: BTN.force, hold: els.includes(earth) ? 40 : this.k.beam, at: -1, ox: dx, oy: dy }, keys: [...els], key: 0, late: 0, hold: els.includes(earth) ? 40 : this.k.beam });
      return quantize({ ...NO_INPUT, aimX: dx * 32, aimY: dy * 32 });
    }
    if (w.clock[0] % 30 === 0) { this.held = Math.hypot(x - this.wasAt[0], y - this.wasAt[1]) < 0.5 ? (this.rnd() - 0.5) * Math.PI : 0; this.wasAt = [x, y]; }
    const a = Math.atan2(dy, dx) + this.held;
    return quantize({ ...NO_INPUT, aimX: Math.cos(a) * 128, aimY: Math.sin(a) * 128, moveX: Math.cos(a) * 127, moveY: Math.sin(a) * 127 });
  }
  private copyOf(): World { restore(this.copy, this.base!); return this.copy; }
  private done(i: PlayerInput): void { this.did.push(i); if (this.did.length > 60) this.did.shift(); }
  private ward(): void { Object.assign(this.s, { act: { name: 'ward', els: [shield], button: BTN.self, hold: 3, at: -1, ox: 0, oy: 0 }, keys: [shield], key: 0, hold: 3 }); }
  /** Before a fight that waits for it: a ward, an aura, and every rune back. */
  private ready(idle: boolean): PlayerInput {
    const s = this.w.seats, me = this.me;
    if (idle) {
      const due = this.due();
      if (due && this.readied < 3) Object.assign(this.s, { act: due, keys: [...due.els], key: 0, late: 0, hold: due.hold });
      else if (this.readied === 0) { this.readied = 1; if (!this.banned('ward', [shield])) this.ward(); }
      else if (this.readied === 1) { this.readied = 2; const els = [[sigil, cold, lightning, arcane], [sigil, cold], [sigil, earth]][Math.floor(this.rnd() * 3)]; if (this.aura && !this.k.weapon && !this.k.turret && !this.banned('aura', els)) { Object.assign(this.s, { act: { name: 'aura', els, button: BTN.self, hold: 3, at: -1, ox: 0, oy: 0 }, keys: [...els], key: 0, hold: 3 }); } }
      else { let full = 0; for (const e of [fire, cold, lightning, arcane, earth, water, life]) if (s.runes[me * N_EL + e - 1] >= Math.max(1, this.top[e])) full++; if (full >= (this.aura ? 6 : 7)) this.readied = 3; }
    }
    const way = this.s.way; this.s.way = STAY; const i = this.act(this.w, this.s, []); this.s.way = way; return i;
  }
}
/** The bench's pilot walks one way and aims another. With a mouse, whoever aims a spell stands, or walks at what they aim at. */
export function mouse(i: PlayerInput): PlayerInput {
  const go = Math.hypot(i.moveX, i.moveY), far = Math.hypot(i.aimX, i.aimY); if (!(i.buttons & (BTN.force | BTN.weapon | BTN.area)) || go < 12) return i;
  return far > 10 && i.moveX * i.aimX + i.moveY * i.aimY > 0.7 * go * far ? quantize({ ...i, moveX: i.aimX / far * 127, moveY: i.aimY / far * 127 }) : { ...i, moveX: 0, moveY: 0 };
}
const SEATS = Array.from({ length: MAX_SEATS });
const idleMem = newMem();
const foesHere = foesOf;
const label = (name: string, els: readonly number[]) => `${name} ${els.map((e) => LETTER[e]).join('')}`;
const clone = (s: Doing): Doing => ({ ...s, keys: [...s.keys] });
function shuffle<Q>(a: Q[], rnd: () => number): Q[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
