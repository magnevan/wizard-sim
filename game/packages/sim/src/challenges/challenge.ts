import type { Element } from '@wizard-sim/rules';
import type { PostDoor } from '../post';
import type { Act, Door, Hall, Thing } from './set-piece';
import type { TwistKind } from '../twists';

/**
 * What a rated fight is (challenge.ts plays it, the client's challenge-panel.ts asks about it): plain data, so that making one
 * needs no other code. How to make one, and what a guess is for: tools/challenges/README.md.
 * why: design/2026-12-28-fights-to-rate
 */

/** The places a fight can have of its own, each drawn by a file of that name in the client's view3d/places/. */
export type OwnPlace = 'post' | 'cistern' | 'barn' | 'mine';

/** The enemies a fight can have, by the names players use. */
export type Foe = 'goblin' | 'archer' | 'brute' | 'shieldbearer' | 'grabber' | 'shaman' | 'wheel bearer' | 'fire pots' | 'drummer' | 'war drum' | 'ballista' | 'brute with rider' | 'beekeeper'
  | 'powder goblin' | 'skeleton' | 'dead knight' | 'necromancer' | 'cultist' | 'cult bruiser' | 'cult priest' | 'shade' | 'follower' | 'tall shade'
  | 'crossbowman' | 'roper' | 'door woman' | 'fencer' | 'captain' | 'apprentice' | 'wizard' | 'master wizard';
/**
 * Where a fight can be: open, level ground along the first road through the wilds (the trip room, which this one is made from), as the
 * place its fights count from. About 13 u to every side are free but for what stands there; challenge.test.ts holds every fight to what is.
 */
export const PLACES = {
  /** A lawn among old trees, some 20 u wide, open to the west only. */
  glade: [244, -54],
  /** The goblins' camp: palisade, huts, a table, and a fire at 6, 3. */
  camp: [160, 19],
  /** The village's street, with houses and tables north of it. */
  village: [-257, -14],
  /** The street of the dark town, open to both ends. */
  town: [-6, -57],
  /** Where the woodcutters pile their planks, beside the road. */
  timber: [255, 68],
  /** A track meets the road: the most open of them. */
  crossroads: [183, 83],
  /** Turf beside the road, under trees. */
  verge: [-74, -51],
  /** Empty, level land south of everything, as wide as a fight could want: for a place under ground (Challenge.dark), where nobody sees it. */
  deep: [-120, 76],
} as const satisfies Record<string, readonly [x: number, y: number]>;

/** Who, and where they stand or come in: u from the place's middle, x to the right and y down the screen. A shaman without an element holds glass and looses bolts; a necromancer casts cold. */
export type Foes = readonly [who: Foe, x: number, y: number, element?: 'fire' | 'cold' | 'life' | 'shield'];

/** From one corner to the other, or a line's two ends, in the fight's own u. */
export type Box = readonly [x1: number, y1: number, x2: number, y2: number];

export interface Group {
  readonly who: readonly Foes[];
  /**
   * They come when at most this many of those before still stand, or this many s after the fight began, whichever is first. With neither they come once all are beaten; the first group has neither. They walk
   * in: put them 23 u or more to the side of where the wizards begin, off the screen.
   */
  readonly left?: number;
  readonly at?: number;
  /** Or, in a push or a mine (Challenge.push, Challenge.mine), once a wizard is this far to the right of the place's middle, u, and not before. */
  readonly past?: number;
  /** They come once nobody who sends more (Challenge.sends) stands, whoever else does, through the gate of the fight's water (Challenge.water). */
  readonly next?: true;
  /** They come up the hatch of the fight's guard post (Challenge.post), wherever it says they stand, after it has rattled for a while. */
  readonly hatch?: true;
}

/** How a fight looks, plays and why, on the scales the player answers on (1 to 5). */
export interface Guess {
  /** How hard it looks before it starts, and how hard it turns out: 1 trivial, 2 easy, 3 fair, 4 hard, 5 deadly. */
  readonly looks: number;
  readonly hard: number;
  /** 1 dull, 2 so-so, 3 fine, 4 fun, 5 great. */
  readonly fun: number;
  /** The choice it should force on the player, in a sentence or two, said to them. */
  readonly choice: string;
  /** What the guess rests on: other fights they rated, what the scripted wizards did. */
  readonly why: string;
}

/** What a fight can ask of a wizard (tools/fights/measure.ts counts each in a filmed fight), and what it can feel like. */
export type Pressure = 'close' | 'far' | 'room' | 'escape' | 'react' | 'cover' | 'helped' | 'grows' | 'habit';
export const FEELINGS = ['Powerful', 'Clever', 'Tested', 'Stretched', 'Powerless', 'Relieved'] as const;
export type Feeling = (typeof FEELINGS)[number];

/** A mine that comes down behind the wizards while the rest run with them (mine.ts), laid in the fight's `rooms`, in the fight's own u. */
export interface MineWay {
  /** Where it begins, x; s after which its roof begins to come down, and up to what x it does so at once. */
  readonly from: number;
  readonly begins: number;
  readonly to: number;
  /** By where the last wizard is, up to what x: how fast the roof comes, u/s, and how many u they may be ahead of it before it hurries. */
  readonly roof: readonly (readonly [to: number, pace: number, lead: number])[];
  /** Rock across the way, from wall to wall: its left side, its right side, and from where to where down the screen; and what it can take. */
  readonly blocks: readonly { readonly at: readonly [x1: number, y1: number, x2: number, y2: number]; readonly holds: number }[];
  /** Holes that the crowd comes out of: where they stand once they are out, and the way that leads from there into the hole (one in the floor: 0, 0). */
  readonly burrows: readonly (readonly [x: number, y: number, dx: number, dy: number])[];
  /**
   * Who comes once the first wizard is past an x: s until the first wave, a wave every so many s after the one before is out, no more than `most` at once, out of which burrows, and the waves (the last three again and
   * again; none: a breath).
   */
  readonly stands: readonly { readonly past: number; readonly first?: number; readonly every: number; readonly most: number; readonly from: readonly number[]; readonly waves: readonly (readonly Foe[])[] }[];
  /** Past this x a wizard is out. */
  readonly out: number;
  /** Where its carts ran, corner by corner, straight along x or y; it stops nobody. */
  readonly track: readonly (readonly [x: number, y: number])[];
  /** Of the fight's things, those you have to walk back from: the picture says so with the seconds to them. */
  readonly deadEnds?: readonly string[];
}

export interface Challenge {
  /** Lower-case words with dashes, never used again for another fight. */
  readonly id: string;
  /** What the player reads before the fight, so it gives nothing of the guess away. */
  readonly name: string;
  /** The day it was made, of a fight that is in no round (made.ts). */
  readonly made?: string;
  readonly place: keyof typeof PLACES;
  /** Where the wizards begin (default: the place's middle). */
  readonly start?: readonly [x: number, y: number];
  /** Rock walls, each a line from one point to the other: they stop feet and shots, and nothing breaks them. A Blink goes past them. */
  readonly rocks?: readonly (readonly [x1: number, y1: number, x2: number, y2: number])[];
  /** Its rocks are a building's walls: nothing anybody casts goes through them, a Blink neither. One shorter than 2 u is a pillar's side, which a Blink goes past. */
  readonly indoors?: true;
  /** Hedges of thorns, drawn the same way: they stop feet, shots and a Blink, and can be burnt or cut through as a ring of thorns can (thorns.ts), but what is gone stays gone. */
  readonly thorns?: readonly (readonly [x1: number, y1: number, x2: number, y2: number])[];
  /** Those of the first group keep their places until a wizard is this near one of them, u, or hurts one (default CHALLENGE.near, as on the roads). */
  readonly sees?: number;
  /** They come at once instead, as at a night's camp: there is no time to make ready. Only where the fight is about that. */
  readonly sudden?: true;
  /** Or you have this many s to make ready, and then they come, or sooner if a wizard goes near them or hurts one. */
  readonly ready?: number;
  /** You come from another fight: what is left of your Concentration, and the elements whose runes are spent (they come back as usual). */
  readonly spent?: { readonly conc: number; readonly runes: readonly Element[] };
  /** Its brutes throw the goblins beside them (hurl.ts). */
  readonly hurls?: true;
  /** A rule of this fight's own (twists.ts), and what the player is told of it, before they fight and over it. */
  readonly twist?: TwistKind | readonly TwistKind[];
  readonly rule?: string;
  /** Those who come later come in beside the screen of where the wizards are by then, on open ground, instead of at the same spots whatever happens. */
  readonly roams?: true;
  /** Once all the groups have come, these come every so many s for as long as a necromancer stands, one of them for each who does; from the other side each time. */
  readonly again?: { readonly every: number; readonly who: readonly Foes[] };
  /**
   * As long as one of `while` stands, more come every so many s from the beginning on: one of `groups` for each who does, in turn, from either side in turn, and none while `most` are about. Who sends them is so
   * the way to end it, and beating the small ones isn't. Needs a `rule` that says so. why: design/2027-01-02-more-come-while-they-stand
   */
  readonly sends?: { readonly while: Foe; readonly every: number; readonly most: number; readonly groups: readonly (readonly Foes[])[] };
  /**
   * The shaman of its hedge sings from outside the ring, with more health than others: whoever of the first group stands out there keeps their place until a wizard is near them or hurts one. Who comes later
   * crawls out of the thorns, across the ring from the wizards, and nobody more does once the shaman is down. With everybody inside beaten the thorns wither too.
   */
  readonly outside?: true;
  /**
   * A way to go, to the stone at its end, with runes that come back slower than usual: a light lets them come back faster for a while, a great one faster and for longer. Those of the first group who stand
   * farther than 25 u from where the wizards begin keep their places there, as `outside` has it. `flow`: one of these groups every so many s for as long as it lasts, the last three again and again, and none
   * while `most` are about.
   */
  readonly push?: {
    readonly stone: readonly [x: number, y: number];
    readonly lights: readonly (readonly [x: number, y: number, size: 'small' | 'great'])[];
    readonly flow: { readonly every: number; readonly most: number; readonly groups: readonly (readonly Foes[])[] };
  };
  /** What is this fight's own about its stone (TWIST.stone has the usual): s of standing there that charge it, and × your regen there. Its last three groups come again and again. */
  readonly stone?: { readonly needs: number; readonly runes: number };
  /**
   * A guard post whose doors wizards walk through and nobody else (post.ts): the fight is won when `help` comes, so many s after it began, or when everybody who comes is beaten. Each of `doors` is the line across its doorway
   * and a place on its inner side; `hatch` is where the groups marked so come up; `bell` is only something to see.
   */
  readonly post?: { readonly help: number; readonly doors: readonly PostDoor[]; readonly hatch: readonly [x: number, y: number]; readonly bell: readonly [x: number, y: number] };
  /**
   * A barn's stacks of straw (straw.ts), each the floor from one corner to the other: cover that burns, whoever lights it, and falls to ash. The fight is lost with fewer than `keep` of them left. Needs a `rule`
   * that says so.
   */
  readonly straw?: { readonly stacks: readonly (readonly [x0: number, y0: number, x1: number, y1: number])[]; readonly keep: number };
  /**
   * Chest-deep water in the whole of `in` but where a walkway is `dry`: waded, and frozen with Cold (cistern.ts). Who is sent (`sends`) rises from it, at those of `rises` near the wizards. Whoever sends them keeps to the first
   * of `posts`, those of the `next` group to the second, and `gate` is shut until that group comes. With the last who sends, the rest fall, and the fight is won.
   */
  readonly water?: {
    readonly in: Box; readonly dry: readonly Box[]; readonly rises: readonly (readonly [x: number, y: number])[];
    readonly posts: readonly [readonly [x: number, y: number], readonly [x: number, y: number]]; readonly gate: Box;
  };
  /** A ring of might (twists.ts): its places, and s it stays at each before it goes on to the next. With no `stays` it stays at the first. */
  readonly might?: { readonly at: readonly (readonly [x: number, y: number])[]; readonly stays?: number };
  /**
   * Rooms to fight in, with doors between them (set-piece.ts): their walls stop every spell and Blink, as `indoors`. `dark`: nothing but the rooms is to be seen, as under ground, so everybody has to be in them.
   * Things on the ground, made of plain shapes, and what happens and when: what is taken, what goes off at a time or when somebody falls, and what that does.
   */
  readonly rooms?: readonly Hall[];
  readonly doors?: readonly Door[];
  readonly dark?: true;
  /** It is night there (the client's world/hours.ts). Only how it looks. */
  readonly night?: true;
  /** A place of its own, drawn instead of the land it is at (the client's view3d/places.ts). Only how it looks: what is in the way there are its `rocks`. */
  readonly look?: OwnPlace;
  readonly things?: readonly Thing[];
  readonly acts?: readonly Act[];
  /**
   * A mine that comes down behind you (mine.ts): the fight is won by who gets out at its far end, and not by beating everybody. Needs `rooms`. Its first group keeps their places until the roof begins to fall;
   * whoever stands beyond the first screen comes in a group with `past`, before the wizards can see that place.
   */
  readonly mine?: MineWay;
  /** Times everybody's health. */
  readonly tough?: number;
  readonly groups: readonly Group[];
  /** What it is made to feel like, the pressure it is about and the one beside it, to hold against a film of it. */
  readonly aim?: { readonly feel: Feeling; readonly most: Pressure; readonly beside?: Pressure };
  /** One of several fights of one kind, each harder than the last: which kind, which step (from 1), and whether to begin there. `rest`: the kind is no longer offered as the next one, only picked. */
  readonly step?: { readonly of: string; readonly n: number; readonly first?: true; readonly rest?: true };
  /** How many wizards a made fight (made.ts) is made and guessed for, where it isn't one. A listed fight's round says it. */
  readonly players?: 2;
  readonly guess: Guess;
}

/** The fights of one round of building, and the day they were made. `players`: how many wizards they are made and guessed for (default 1). */
export interface Round { readonly made: string; readonly by: string; readonly players?: 2; readonly fights: readonly Challenge[] }
