/**
 * What can happen in a fight besides its enemies, as data, so that whoever makes one combines it without a line of code: things that lie or stand about (things),
 * what happens and when (acts), and rooms to fight in (rooms, doors). set-piece.ts plays it and the client's view3d/set-piece.ts draws it.
 * All places are u from the middle of the fight's place, x to the right and y down the screen. why: design/2027-01-01-set-pieces-as-data
 */
import type { Element } from '@wizard-sim/rules';
import type { Foe, Foes } from './challenge';

export type Spot = readonly [x: number, y: number];

// ---- what it looks like ----------------------------------------------------------------------------------------------------

export const SHAPES = ['ball', 'box', 'post', 'cone', 'gem', 'ring', 'disc'] as const;
/** One plain shape of a thing. A wizard is 1.8 u tall. */
export interface Part {
  readonly shape: (typeof SHAPES)[number];
  /** u: how wide, how high, how deep. A ring stands upright, as a hoop; a post is a cylinder, a disc a flat one. */
  readonly size: readonly [wide: number, high: number, deep: number];
  /** From the thing's own spot: to the right, up (of its foot) and down the screen. */
  readonly at?: readonly [x: number, up: number, y: number];
  /** As #rrggbb. */
  readonly color: string;
  /** Turned this many degrees about its own middle: forward, round, sideways. */
  readonly turn?: readonly [number, number, number];
  /** It gives light of its own colour. */
  readonly glows?: true;
}

/** Something on the ground. Without an act about it, it is only there to look at. */
export interface Thing {
  readonly id: string;
  readonly parts: readonly Part[];
  /** Where it is when the fight begins; with none it is somewhere only once an act puts it there. */
  readonly at?: readonly Spot[];
  /** A word or two over it, for a thing the player has to know: "Heart: 40 health". */
  readonly label?: string;
  /** How near counts as taking it or standing by it, u (default 1.2). */
  readonly near?: number;
  /** It is gone this many s after it was put there, and flickers before that. */
  readonly lies?: number;
  /** Once taken it is back in the same spot this many s later. */
  readonly again?: number;
  /** It stands in the way: a block this wide, u (1 to 4). Only for one that is there from the beginning and is never taken. */
  readonly solid?: number;
  readonly moves?: 'spins' | 'bobs' | 'floats';
}

// ---- what happens ----------------------------------------------------------------------------------------------------------

export type When =
  /** So many s after the fight has begun, and with `every` again and again. */
  | { readonly at: number; readonly every?: number }
  /** A wizard walks onto this thing, and it is gone. */
  | { readonly take: string }
  /** A wizard has stood by this thing for so many s, which a ring round it shows. They may step away: what was done of it stays. */
  | { readonly stand: string; readonly secs: number }
  /** One of these falls (or anybody); with `nth`, every nth of them. */
  | { readonly falls: Foe | 'any'; readonly nth?: number }
  /** At most this many enemies still stand, and all the fight's groups have come. With `times`, again once more than that have stood. */
  | { readonly left: number }
  /** A wizard has less than this share of their health left, 0 to 1. With `times`, again once nobody has been so low. */
  | { readonly hurt: number }
  /** So many s after the act with this id has happened. */
  | { readonly after: string; readonly secs: number };

/** Whom something is done to: `taker` is the wizard who took it, stood there or was hurt. */
export const WHOM = ['taker', 'wizards', 'foes', 'all'] as const;
type To = { readonly to?: (typeof WHOM)[number] };
/** What lasts for a while. `runes`: × how fast they come back. `harm`: × what they do to the other side. `taken`: × what they take. `pace`: × how fast they walk, and a wizard winds up. `mend`: health a second, below 0 to take it. */
export const BOONS = ['runes', 'harm', 'taken', 'pace', 'mend'] as const;
export type Boon = (typeof BOONS)[number];

export type Effect =
  /** So much health at once. */
  | ({ readonly do: 'heal'; readonly health: number } & To)
  /** Whole runes back at once: of these elements, or of all. */
  | ({ readonly do: 'refill'; readonly runes?: readonly Element[] } & To)
  /** A boon for so many s. A new one of the same kind takes the place of the last. */
  | ({ readonly do: 'boon'; readonly kind: Boon; readonly by: number; readonly secs: number } & To)
  /** These enemies come up out of the ground, after a ring has shown where for `warn` s (default 1.5). With `here`, their places count from where the act happened, and a wall between keeps them on that side. */
  | { readonly do: 'bring'; readonly who: readonly Foes[]; readonly warn?: number; readonly here?: true }
  /** A burst of fire, which a ring shows for `warn` s first (default 1.5): `harm` to everybody within `wide` u, enemies too. At `at`, or where the act happened. */
  | { readonly do: 'blast'; readonly harm: number; readonly wide: number; readonly at?: Spot; readonly warn?: number }
  /** A thing appears: at `at`, or where the act happened. */
  | { readonly do: 'put'; readonly thing: string; readonly at?: Spot }
  /** Every one of this thing goes. */
  | { readonly do: 'clear'; readonly thing: string }
  | { readonly do: 'open' | 'shut'; readonly door: string }
  /** A line over the fight for a few seconds. */
  | { readonly do: 'say'; readonly text: string }
  /** The fight is won, whoever still stands. With such an act in it, beating everybody doesn't win it. */
  | { readonly do: 'win' };

export interface Act {
  /** For `after`. */
  readonly id?: string;
  readonly when: When;
  /** How many times at the most (default: once for `at` without `every`, `left` and `hurt`, and every time for the others). */
  readonly times?: number;
  readonly does: readonly Effect[];
}

// ---- where -----------------------------------------------------------------------------------------------------------------

export const FLOORS = ['stone', 'wood', 'earth', 'tiles', 'carpet'] as const;
/** A room, from its upper left corner to its lower right one. Two that share a side have one wall between them, and where two lie over each other they are one. */
export interface Hall { readonly from: Spot; readonly to: Spot; readonly floor?: (typeof FLOORS)[number] }
/** An opening in a wall, its middle at `at`, `wide` u (default 3). */
export interface Door {
  readonly at: Spot;
  readonly wide?: number;
  /** For the acts that open or shut it. */
  readonly id?: string;
  /** It is shut when the fight begins. */
  readonly shut?: true;
  /** A wizard who stands here for a moment bars it, and opens it again. Enemies can break such a door; any other shut one holds. It is on the side it is barred from, 1 u from the door's middle or more, and at most 2.5 u past its end. */
  readonly bar?: Spot;
}
